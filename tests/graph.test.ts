import { it, expect, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseGraph, members, type TeamInput } from "../shared/graph";
import { TaskEngine, type Completion } from "../electron/task-engine";
import { AppStore } from "../electron/store";
import { defaultPolicy } from "../shared/routing";
const first = { member: 1, title: "a", instruction: "draft", after: [] };
const second = { ...first, member: 2, title: "b" };
const graph = JSON.stringify([first, second, { ...first, after: [1, 2] }]);
const roster = ["one", "two"].map((id) => ({
  id,
  name: id,
  role: "Review",
  local: true,
  model: "",
}));
const input: TeamInput = {
  members: roster,
  prompt: "Task",
  preferredProviderId: "",
  mode: "auto",
  localOnly: false,
};
it("accepts ordered DAGs but rejects cycles, unknown agents, permissions and duplicate members", () => {
  expect(parseGraph("```json\n" + graph + "\n```", 2)).toHaveLength(3);
  for (const patch of [
    { after: [2] },
    { after: [1, 1] },
    { after: [0] },
    { member: 3 },
    { member: 1 },
    { pluginIds: ["x"] },
    { providerId: "remote" },
  ])
    expect(() =>
      parseGraph(JSON.stringify([first, { ...second, ...patch }]), 2),
    ).toThrow();
  expect(() => members([roster[0], roster[0]])).toThrow();
});
let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});
function setup(complete: Completion) {
  dir = mkdtempSync(join(tmpdir(), "lf-team-"));
  const store = new AppStore(dir, {
    available: () => false,
    encrypt: () => "",
    decrypt: () => "",
  });
  store.saveProvider({
    name: "test",
    kind: "openai-compatible",
    model: "model",
    baseUrl: "http://localhost:9090",
    enabled: true,
  });
  const engine = new TaskEngine(store, () => {}, complete);
  return { store, engine };
}
it('replaces only pending work, preserving approvals and invalidating stale branches', async () => {
  const tail = [{...second, title:'new', after:[2]}, {...first, title:'finish', after:[3,1]}];
  const calls: {assignment?:string; references: {title:string}[]}[] = [];
  const {engine, store} = setup(async (_p, _k, messages, _signal, emit) => {
    const data = JSON.parse(messages[1].content);
    calls.push(data);
    const result = messages[0].content.includes('plan v1') ? graph :
      data.assignment.includes('checkpoint v1') ? JSON.stringify(tail) :
      data.assignment.includes('review v1') ? '[]' : 'done';
    emit(result); return result;
  });
  const t = engine.createTeam({...input, adjustPlan:true, adaptive:true});
  engine.start(t.id);
  await vi.waitFor(()=>expect(store.task(t.id).status).toBe('completed'));
  const steps = store.task(t.id).steps;
  expect(steps.map(s=>s.title)).toEqual(['AI 规划','a','b','中途调整','new','finish','总控复核','汇总交付']);
  expect(calls[3].references.map(r=>r.title)).toEqual(['a','b']);
  expect(calls[4].references.map(r=>r.title)).toEqual(['b']);
  expect(calls[7].references.map(r=>r.title)).toEqual(['a','b','new','finish']);
  const redo = engine.recover(t.id, steps[1].id, '');
  expect(redo.steps).toHaveLength(4);
  expect(redo.steps[3].status).toBe('pending');
  const branch = engine.recover(t.id, steps[4].id, '');
  expect(branch.steps[3].reused).toBe(true);
  expect(branch.steps[6].status).toBe('pending');
  engine.start(branch.id);
  expect(store.task(branch.id).steps[4].status).toBe('awaiting-approval');
  expect(calls).toHaveLength(8);
});
it.each(['[]', 'KEEP', '[{"member":2,"title":"bad","instruction":"x","after":[3]}]', '[{"member":1,"title":"x","instruction":"x","after":[],"model":"x"}]'])('bounds checkpoint output %s', async output=>{
  const {engine, store} = setup(async (_p, _k, messages, _signal, emit) => {
    const result = messages[0].content.includes('plan v1') ? graph : messages[1].content.includes('checkpoint v1') ? output : 'done';
    emit(result); return result;
  });
  const t = engine.createTeam({...input, adjustPlan:true});
  engine.start(t.id);
  const valid = output === '[]' || output === 'KEEP';
  await vi.waitFor(()=>expect(store.task(t.id).status).toBe(valid?'completed':'failed'));
  expect(store.task(t.id).steps).toHaveLength(valid ? (output === 'KEEP' ? 6 : 5) : 4);
});
it('validates bounded corrections and rebuilds only the affected adaptive branch', async()=>{
  const correction=JSON.stringify([{...second,title:'verify',after:[1,3]}]);
  const {engine,store}=setup(async(_p,_k,messages,_s,emit)=>{
    const text=messages[0].content.includes('plan v1')?graph:messages[1].content.includes('review v1')?correction:'done';
    emit(text); return text;
  });
  const t=engine.createTeam({...input,adaptive:true});
  engine.start(t.id);
  await vi.waitFor(()=>expect(store.task(t.id).status).toBe('completed'));
  const steps=store.task(t.id).steps;
  expect(steps).toHaveLength(7);
  expect(steps[4].review).toBe(true);
  expect(steps[5].depends).toEqual([steps[1].id,steps[3].id]);
  const replay=engine.recover(t.id,steps[5].id,'');
  expect(replay.steps[4].reused).toBe(true);
  expect(replay.steps[5].status).toBe('pending');
  const redo=engine.recover(t.id,steps[1].id,'');
  expect(redo.steps).toHaveLength(5);
  expect(redo.steps[4].status).toBe('pending');
  expect(redo.mode).toBe('confirm');
});
it('fails on attempts to add unauthorized operations in a review',async()=>{
  const {engine,store}=setup(async(_p,_k,messages,_s,emit)=>{
    const answer=messages[0].content.includes('plan v1')?graph:JSON.stringify([{...first,after:[1],pluginIds:['x'] }]);emit(answer);return answer;
  });
  const task=engine.createTeam({...input,adaptive:true});engine.start(task.id);
  await vi.waitFor(()=>expect(store.task(task.id).status).toBe('failed'));
  expect(store.task(task.id).steps.at(-1)).toMatchObject({review:true,status:'failed'});
});
it("runs independent assignments concurrently, then review and final merge", async () => {
  let active = 0,
    peak = 0;
  const counts: number[] = [];
  const { engine, store } = setup(async (_p, _k, msg, _s, emit) => {
    if (msg[0].content.includes("plan v1")) {
      emit(graph);
      return graph;
    }
    counts.push(JSON.parse(msg[1].content).references.length);
    peak = Math.max(++active, peak);
    await Promise.resolve();
    active--;
    emit("done");
    return "done";
  });
  const task = engine.createTeam(input);
  expect(task.localOnly).toBe(true);
  engine.start(task.id);
  await vi.waitFor(() => expect(store.task(task.id).status).toBe("completed"));
  expect(peak).toBe(2);
  expect(counts).toEqual([0, 0, 2, 3]);
});
it("stops at invalid output or budget and never grants tools", async () => {
  let calls = 0;
  const { engine, store } = setup(async (_p, _k, _m, _s, emit) => {
    const output = ++calls === 1 ? "invalid" : graph;
    emit(output);
    return output;
  });
  expect(() => engine.createTeam({ ...input, pluginIds: ["x"] })).toThrow();
  const t = engine.createTeam(input);
  engine.start(t.id);
  await vi.waitFor(() => expect(store.task(t.id).status).toBe("failed"));
  store.updateSettings({ policy: { ...defaultPolicy, calls: 1 } });
  const next = engine.createTeam(input);
  engine.start(next.id);
  await vi.waitFor(() => expect(store.task(next.id).error).toMatch(/次数/));
  expect(calls).toBe(2);
});
it("branches from a failed node with no inherited charges or automatic calls", async () => {
  let calls = 0;
  const { engine, store } = setup(async (_p, _k, _msg, _signal, emit) => {
    if (++calls === 3) throw Error("offline");
    const result = calls === 1 ? graph : "private-output";
    emit(result);
    return result;
  });
  store.updateSettings({ policy: { ...defaultPolicy, calls: 10 } });
  const t = engine.createTeam(input);
  engine.start(t.id);
  await vi.waitFor(() => expect(store.task(t.id).status).toBe("failed"));
  const original = store.task(t.id);
  expect(() => engine.recover(t.id, "invalid", "")).toThrow();
  const next = engine.recover(t.id, original.steps[2].id, "");
  expect(next.steps[1].reused).toBe(true);
  expect(next.steps[1].requests).toBeUndefined();
  expect(next.steps[3].status).toBe("pending");
  engine.start(next.id);
  expect(store.task(next.id).steps[2].status).toBe("awaiting-approval");
  expect(store.task(t.id)).toEqual(original);
  expect(calls).toBe(3);
  expect(() => engine.recover(next.id, "", "again")).toThrow();
  const replan = engine.recover(t.id, "", "shorter");
  expect(replan.prompt).toContain("shorter");
  expect(replan.steps).toHaveLength(1);
  expect(replan.mode).toBe("confirm");
  expect(replan.steps[0].instruction).not.toContain("private-output");
});
it('requires a fresh team when a role was rebound after execution', () => {
  const {engine, store} = setup(async () => '');
  const team = engine.createTeam({...input, mode:'confirm'});
  engine.start(team.id);
  engine.cancel(team.id);
  engine.setAgentRule({workspaceId:team.workspaceId!}, 'one', {id:'one', model:store.providers()[0].id, plugins:[], local:true});
  expect(() => engine.recover(team.id, '', 'new')).toThrow(/成员模型已更改/);
});
it("cancels all pending nodes while awaiting approval", () => {
  const { engine, store } = setup(async () => "");
  const t = engine.createTeam({ ...input, mode: "confirm" });
  engine.start(t.id);
  engine.cancel(t.id);
  expect(store.task(t.id).status).toBe("cancelled");
  expect(() => engine.approve(t.id)).toThrow();
});
