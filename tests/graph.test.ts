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
it("cancels all pending nodes while awaiting approval", () => {
  const { engine, store } = setup(async () => "");
  const t = engine.createTeam({ ...input, mode: "confirm" });
  engine.start(t.id);
  engine.cancel(t.id);
  expect(store.task(t.id).status).toBe("cancelled");
  expect(() => engine.approve(t.id)).toThrow();
});
