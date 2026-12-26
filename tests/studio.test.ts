import { afterEach, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectAccess } from "../electron/project-tree";
import { AppStore } from "../electron/store";
import { TaskEngine } from "../electron/task-engine";
import { questionHits } from "../shared/knowledge";
import { summarize, updateMeter, type Meter } from "../shared/usage";
import { replacement } from "../src/FileAssistant";
import { evaluateFlow } from "../src/studio";

const dirs: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "lf-studio-test-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
function setup() {
  const dir = temp();
  const open = () =>
    new AppStore(dir, {
      available: () => false,
      encrypt: () => "",
      decrypt: () => "",
    });
  const store = open();
  const p = store.saveProvider({
    name: "Fixture",
    model: "example",
    baseUrl: "http://127.0.0.1:8912/v1",
    kind: "openai-compatible",
    enabled: true,
  });
  const complete = vi.fn(async () => "");
  const engine = new TaskEngine(store, () => {}, complete);
  const input = {
    mode: "auto" as const,
    prompt: "write code and then write a report",
    localOnly: true,
    preferredProviderId: p.id,
  };
  return { store, engine, open, input, complete, p };
}
it("lists supported nested sources, with revocable IDs and no native path or body in the listing", async () => {
  const dir = temp();
  for (const folder of ["src/ui", "node_modules/pkg", ".git"])
    mkdirSync(join(dir, folder), { recursive: true });
  for (const file of [
    "src/ui/app.ts",
    ".git/config.js",
    "node_modules/pkg/lib.ts",
    "secrets.json",
    ".env.ts",
    "image.png",
  ])
    writeFileSync(join(dir, file), "PRIVATE BODY");
  const access = new ProjectAccess();
  const tree = await access.list(dir, new AbortController().signal);
  expect(tree.files.map((f) => f.parts)).toEqual([["src", "ui", "app.ts"]]);
  expect(JSON.stringify(tree)).not.toContain("PRIVATE BODY");
  expect(JSON.stringify(tree)).not.toContain(tmpdir());
  const file = tree.files[0];
  expect((await access.resolve(tree.id, file.id)).path).toBe(
    realpathSync.native(join(dir, "src", "ui", "app.ts")),
  );
  await expect(access.resolve(tree.id, "../app.ts")).rejects.toThrow();
  access.close(tree.id);
  await expect(access.resolve(tree.id, file.id)).rejects.toThrow();
});
it("cancels listing without issuing a tree", async () => {
  const control = new AbortController();
  control.abort();
  await expect(
    new ProjectAccess().list(temp(), control.signal),
  ).rejects.toThrow();
});
it("matches Chinese questions to excerpts and marks fallback text", () => {
  const docs = [
    { name: "a", text: "没有相关内容" },
    { name: "b", text: "本月租金：3500 元" },
  ];
  expect(questionHits(docs, "本月租金是多少？")[0].name).toBe("b");
  expect(questionHits(docs, "summary")[0].score).toBe(0);
});
it("requires explicit confirmation and never brings plugins into file Q&A", () => {
  const { store, engine, input, complete } = setup();
  const task = store.task(engine.askFile({ ...input, pluginIds: ["ignore"] }));
  expect(task.status).toBe("awaiting-approval");
  expect(task.steps).toHaveLength(1);
  expect(task.plugins).toEqual([]);
  expect(complete).not.toHaveBeenCalled();
  expect(() => engine.askFile({ ...input, preferredProviderId: "" })).toThrow();
});
it("rejects duplicate comparison destinations before sending anything", () => {
  const { engine, input, p, complete } = setup();
  expect(() =>
    engine.compare({
      ...input,
      recipients: [p, p],
      locale: "en",
      workspaceId: "default",
    }),
  ).toThrow();
  expect(complete).not.toHaveBeenCalled();
});
it("stops the workflow on an unmatched keyword", () => {
  expect(
    evaluateFlow(
      "abc",
      [{ kind: "condition", text: "xyz", id: "1", model: "", plugin: "" }],
      {},
      [],
    ).state,
  ).toBe("blocked");
});
it("accepts a complete single matching code block but not partial, multiple or wrong-file proposals", () => {
  const block = "```ts filename=src/app.ts\nconst n = 1;\n```";
  expect(replacement(block, "app.ts")).toBe("const n = 1;");
  for (const bad of [
    block.slice(0, -3),
    block + "\n" + block,
    block.replace("app.ts", "other.ts"),
  ])
    expect(replacement(bad, "app.ts")).toBeUndefined();
});
it("does not infer the currency, count snapshots twice, or confuse a missing value with zero", () => {
  const m: Meter = {};
  updateMeter(m, "anthropic", { message: { usage: { input_tokens: 3 } } });
  for (const output_tokens of [1, 4])
    updateMeter(m, "anthropic", { usage: { output_tokens, cost: 1 } });
  expect(m).toEqual({ input: 3, output: 4 });
  updateMeter(m, "gemini", {
    usageMetadata: { totalTokenCount: 9, cost_cny: 0 },
  });
  expect(m.reported).toEqual({ currency: "CNY", amount: 0 });
  expect(m.total).toBe(9);
});
it("keeps original and invoice charges separate, persists only with history and validates edits", () => {
  const { store, engine, input, open } = setup();
  const task = engine.create(input);
  const step = task.steps[0];
  const change = (value: unknown) =>
    store.setInvoice(task.id, step.id, 0, value);
  expect(() => change(null)).toThrow();
  task.status = "completed";
  step.requests = [
    { usd: 0.002 },
    { reported: { currency: "EUR", amount: 2 } },
    {},
  ];
  store.saveTask(task);
  expect(() => change({ amount: -1, currency: "USD" })).toThrow();
  expect(() => change({ amount: 1, currency: "???" })).toThrow();
  expect(() => store.setInvoice(task.id, step.id, 3, null)).toThrow();
  change({ amount: 1, currency: "CNY" });
  expect(open().tasks()).toHaveLength(0);
  store.updateSettings({ persistHistory: true });
  const group = summarize(open().tasks())[0];
  expect(group.costs).toEqual([
    ["CNY", 1],
    ["EUR", 2],
  ]);
  expect(group.covered).toBe(2);
  change(null);
  expect(summarize(open().tasks())[0].costs[0]).toEqual(["USD", 0.002]);
});
