import { afterEach, expect, it } from "vitest";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AppStore } from "../electron/store";
import { TaskEngine } from "../electron/task-engine";
import { appendPrompt, expand, fields, promptLimit } from "../shared/templates";
import { LOCALES, type AgentTask, type TaskStep } from "../shared/types";
import { retainTasks } from "../shared/retention";
import { historyMatches, transcript } from "../src/history";
import { libraryText } from "../src/library-i18n";

const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "lf-library-"));
  dirs.push(dir);
  const open = () =>
    new AppStore(dir, {
      available: () => false,
      encrypt: () => "",
      decrypt: () => "",
    });
  return { store: open(), open, dir };
}
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
const template = {
  workspaceId: "default",
  name: "Guide",
  body: "Hello {{ name }}",
};
it("stores explicitly saved templates independently of disabled history, keeping only known fields", () => {
  const { store, open, dir } = setup();
  const saved = store.saveTemplate({ ...template, ...{ other: "discard" } });
  saved.name = "changed";
  expect(open().templates()).toEqual([{ ...template, id: saved.id }]);
  expect(readFileSync(join(dir, "leenflow.json"), "utf8")).not.toContain(
    "discard",
  );
  store.saveTemplate(saved);
  expect(open().templates()).toEqual([saved]);
  store.deleteTemplate(saved.workspaceId, saved.id);
  expect(open().templates()).toEqual([]);
});
it("rejects cross-workspace changes and cascades only owned templates", () => {
  const { store, open } = setup();
  const workspaceId = store.saveWorkspace({ name: "Other" }).id;
  const saved = store.saveTemplate(template);
  const other = store.saveTemplate({ ...template, workspaceId });
  expect(() => store.saveTemplate({ ...saved, workspaceId })).toThrow();
  expect(() => store.deleteTemplate(workspaceId, saved.id)).toThrow();
  expect(() =>
    store.saveTemplate({ ...template, workspaceId: "unknown" }),
  ).toThrow();
  store.deleteWorkspace("default");
  expect(open().templates()).toEqual([other]);
});
it.each([
  { name: " " },
  { body: " " },
  { body: "x".repeat(promptLimit + 1) },
  { id: "missing" },
  { body: Array.from({ length: 13 }, (_, i) => `{{v${i}}}`).join("") },
])("rejects invalid template #%#", (patch) => {
  const { store } = setup();
  expect(() => store.saveTemplate({ ...template, ...patch })).toThrow();
});
it("uses one field per name, with no code execution or second substitution", () => {
  const body = "{{ 主题 }} {{主题}} {{__proto__}} {{foo()}}";
  expect(fields(body)).toEqual(["主题", "__proto__"]);
  expect(
    expand(
      body,
      new Map([
        ["主题", "$&{{__proto__}}"],
        ["__proto__", "ok"],
      ]),
    ),
  ).toEqual({
    text: "$&{{__proto__}} $&{{__proto__}} ok {{foo()}}",
    missing: false,
    overflow: false,
  });
  expect(expand(body, new Map([["主题", " "]])).missing).toBe(true);
});
it("bounds repeats and refuses overlong combinations without truncation", () => {
  const big = "x".repeat(promptLimit);
  expect(expand("{{a}}".repeat(3000), new Map([["a", big]]))).toMatchObject({
    text: "",
    overflow: true,
  });
  expect(appendPrompt("", big)).toBe(big);
  expect(appendPrompt("hello", big)).toBeNull();
  expect(appendPrompt("one", "two")).toBe("one\n\ntwo");
});
it.each(LOCALES)("provides usable localized templates in %s", (locale) => {
  expect(fields(libraryText(locale, "notesBody"))).toHaveLength(1);
  expect(fields(libraryText(locale, "reviewBody"))).toHaveLength(2);
  expect(fields(libraryText(locale, "translateBody"))).toHaveLength(2);
});
const task: AgentTask = {
  id: "x",
  title: "Find me",
  prompt: "now",
  createdAt: "2026-12-26T00:00:00Z",
  updatedAt: "2026-12-26T00:00:00Z",
  steps: [],
  status: "completed",
  mode: "confirm",
  localOnly: true,
  turns: [
    {
      id: "old",
      createdAt: "2026-12-24",
      status: "completed",
      prompt: "prior",
      steps: [
        {
          providerName: "Local",
          model: "blue",
          output: "Answer-only",
          instruction: "private",
        } as TaskStep,
      ],
    },
  ],
  toolCalls: [
    { arguments: "audit-only" } as NonNullable<AgentTask["toolCalls"]>[number],
  ],
};
it("keeps metadata when continuing and reopening; rejects active and invalid changes", () => {
  const { store, open } = setup();
  store.updateSettings({ persistHistory: true });
  store.saveTask(task);
  for (const patch of [
    { title: "   " },
    { title: "x".repeat(101) },
    { pinned: "yes" },
    { mode: "auto" },
    {},
  ])
    expect(() =>
      store.organizeTask(task.id, patch as { title: string }),
    ).toThrow();
  store.organizeTask(task.id, { title: "new", pinned: true });
  expect(open().task("x")).toMatchObject({
    title: "new",
    pinned: true,
    updatedAt: task.updatedAt,
  });
  const p = store.saveProvider({
    name: "Local",
    kind: "openai-compatible",
    baseUrl: "http://localhost:3000",
    model: "x",
    enabled: true,
  });
  const engine = new TaskEngine(store, () => {});
  const result = engine.continue(task.id, {
    mode: "confirm",
    prompt: "again",
    preferredProviderId: p.id,
    localOnly: true,
  });
  expect(result).toMatchObject({ pinned: true, title: "new" });
  expect(() => store.organizeTask(task.id, { title: "no" })).toThrow();
  store.updateSettings({ persistHistory: false });
  expect(open().tasks()).toEqual([]);
});
it("searches older turns, opts in to answer bodies and omits audit data", () => {
  expect(historyMatches([task], "answer-only", false, false)).toHaveLength(0);
  for (const q of ["blue", "prior", "ANSWER-only"])
    expect(historyMatches([task], q, true, false)[0].round).toBe(0);
  expect(historyMatches([task], "audit-only", true, false)).toEqual([]);
  expect(historyMatches([task], "private", true, false)).toEqual([]);
  const pinned = { ...task, id: "p", pinned: true };
  expect(
    historyMatches([task, pinned], "", false, true).map((m) => m.task.id),
  ).toEqual(["p"]);
});
it("preserves pinned and active tasks across the finished history limit", () => {
  const records = Array.from({ length: 102 }, (_, i) => ({
    ...task,
    id: String(i),
    pinned: i === 0,
    updatedAt: new Date(i * 1000).toISOString(),
  }));
  const retained = retainTasks([...records, { ...task, status: "running" }]);
  expect(retained).toHaveLength(101);
  expect(retained.map((t) => t.id)).toContain("0");
  expect(retained.map((t) => t.id)).not.toContain("1");
  expect(retained[0].status).toBe("running");
  expect(retainTasks(retained, true)).toHaveLength(100);
  expect(retainTasks(retained, true).some((t) => t.id === "0")).toBe(true);
});
it("exports prompts, turn states and responses only, as plain text", () => {
  const result = transcript(task, "en");
  expect(result.name).toBe("LeenFlow-2026-12-26.txt");
  expect(result.content).toMatch(/prior[\s\S]+Answer-only[\s\S]+now/);
  expect(result.content).not.toMatch(/audit-only|private/);
});
