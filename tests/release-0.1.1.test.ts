import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AppStore } from "../electron/store";
import {
  TaskEngine,
  conversationContext,
  type Completion,
} from "../electron/task-engine";
import { validateSettings, validateTaskInput } from "../electron/validation";
import { validateArtifact } from "../electron/artifacts";
import { createPlan } from "../electron/planner";
import {
  LOCALES,
  THEMES,
  type AgentTask,
  type TaskInput,
} from "../shared/types";
const folders: string[] = [];
const secrets = {
  available: () => true,
  encrypt: (s: string) => Buffer.from(s).toString("base64"),
  decrypt: (s: string) => Buffer.from(s, "base64").toString(),
};
const provider = {
  name: "local",
  kind: "openai-compatible" as const,
  baseUrl: "http://127.0.0.1:11434/v1",
  model: "local",
  enabled: true,
};
const input: TaskInput = {
  prompt: "first prompt",
  mode: "auto",
  preferredProviderId: "",
  localOnly: true,
};
function setup(completion?: Completion) {
  const folder = mkdtempSync(join(tmpdir(), "lf-011-"));
  folders.push(folder);
  const store = new AppStore(folder, secrets);
  const p = store.saveProvider(provider);
  const complete =
    completion ??
    vi.fn(async (_p, _k, _m, _s, chunk) => {
      chunk("reply");
      return "reply";
    });
  const engine = new TaskEngine(store, () => {}, complete);
  return { store, folder, p, engine, complete };
}
async function finish(store: AppStore, id: string) {
  await vi.waitFor(() => expect(store.task(id).status).toBe("completed"));
}
afterEach(() => {
  folders
    .splice(0)
    .forEach((folder) => rmSync(folder, { recursive: true, force: true }));
});
describe("0.1.1 数据迁移和分类", () => {
  it("迁移 v1 保留模型密钥与历史，并取消未发出的 ready 任务", () => {
    const { store, folder } = setup();
    const key = store.saveProvider({ ...provider, apiKey: "test-only-key" });
    store.updateSettings({ persistHistory: true });
    store.saveTask(createPlan(input, store.providers()));
    const file = join(folder, "leenflow.json");
    const raw = JSON.parse(readFileSync(file, "utf8"));
    raw.version = 1;
    delete raw.workspaces;
    delete raw.projects;
    delete raw.settings.locale;
    delete raw.settings.theme;
    delete raw.settings.backgroundImage;
    writeFileSync(file, JSON.stringify(raw));
    const next = new AppStore(folder, secrets);
    expect(next.apiKey(key.id)).toBe("test-only-key");
    expect(next.settings().locale).toBe("zh-CN");
    expect(next.tasks()[0].status).toBe("cancelled");
    expect(next.tasks()[0].workspaceId).toBe(next.workspaces()[0].id);
    expect(next.tasks()[0].turns).toEqual([]);
  });
  it("工作空间/项目按归属验证并隔离级联删除", () => {
    const { store, engine } = setup();
    const a = store.saveWorkspace({ name: "A" });
    const b = store.saveWorkspace({ name: "B" });
    const p = store.saveProject({
      workspaceId: a.id,
      name: "P",
      description: "desc",
    });
    expect(() =>
      engine.create({ ...input, workspaceId: b.id, projectId: p.id }),
    ).toThrow();
    const task = engine.create({
      ...input,
      workspaceId: a.id,
      projectId: p.id,
    });
    const other = engine.create({ ...input, workspaceId: b.id });
    expect(() => store.deleteWorkspace(a.id)).toThrow("活动");
    expect(() => store.deleteProject(p.id)).toThrow("活动");
    engine.cancel(task.id);
    store.deleteWorkspace(a.id);
    expect(store.tasks().map((t) => t.id)).toContain(other.id);
    expect(store.projects()).toEqual([]);
    expect(() => store.task(task.id)).toThrow();
  });
  it("保护最后空间并提供不可变 CRUD 快照", () => {
    const { store } = setup();
    expect(() => store.deleteWorkspace(store.workspaces()[0].id)).toThrow();
    const w = store.saveWorkspace({ name: "A" });
    w.name = "tampered";
    expect(store.workspaces().find((item) => item.id === w.id)?.name).toBe("A");
    const p = store.saveProject({
      workspaceId: w.id,
      name: "P",
      description: "test",
    });
    p.name = "tampered";
    expect(store.projects()[0].name).toBe("P");
    store.saveProject({
      id: p.id,
      workspaceId: w.id,
      name: "renamed",
      description: "",
    });
    expect(store.projects()[0].name).toBe("renamed");
    expect(() => store.deleteWorkspace("missing")).toThrow();
    expect(() =>
      store.saveProject({ workspaceId: "missing", name: "x", description: "" }),
    ).toThrow();
  });
  it("删除项目只删除该项目对话", () => {
    const { store, engine } = setup();
    const workspaceId = store.workspaces()[0].id;
    const p = store.saveProject({ workspaceId, name: "P", description: "" });
    const scoped = engine.create({ ...input, projectId: p.id });
    const free = engine.create(input);
    engine.cancel(scoped.id);
    store.deleteProject(p.id);
    expect(store.tasks().map((t) => t.id)).toEqual([free.id]);
  });
  it("不允许已删除范围被迟到的任务回写恢复", () => {
    const { store, engine } = setup();
    const w = store.saveWorkspace({ name: "temp" });
    const task = engine.create({ ...input, workspaceId: w.id });
    engine.cancel(task.id);
    store.deleteWorkspace(w.id);
    expect(() => store.saveTask(task)).toThrow();
  });
});
describe("0.1.1 连续对话", () => {
  it("追问保留 id 与项目，将历史按 user/assistant 传给模型", async () => {
    const { store, engine, complete } = setup();
    const first = engine.create(input);
    engine.start(first.id);
    await finish(store, first.id);
    const next = engine.continue(first.id, { ...input, prompt: "follow-up" });
    expect(next.id).toBe(first.id);
    expect(next.title).toBe(first.title);
    expect(next.turns).toHaveLength(1);
    engine.start(next.id);
    await finish(store, next.id);
    const calls = vi.mocked(complete).mock.calls;
    expect(calls[1][2].map((m) => m.role)).toEqual([
      "system",
      "user",
      "assistant",
      "user",
    ]);
    expect(calls[1][2][1].content).toBe("first prompt");
    expect(calls[1][2][2].content).toBe("reply");
    expect(calls[1][2].at(-1)?.content).toContain("follow-up");
  });
  it("追问逐步确认前不发送，且不能移到另一空间", async () => {
    const { store, engine, complete } = setup();
    const first = engine.create(input);
    engine.start(first.id);
    await finish(store, first.id);
    const w = store.saveWorkspace({ name: "other" });
    expect(() =>
      engine.continue(first.id, { ...input, workspaceId: w.id }),
    ).toThrow();
    engine.continue(first.id, { ...input, mode: "confirm" });
    engine.start(first.id);
    expect(store.task(first.id).status).toBe("awaiting-approval");
    expect(complete).toHaveBeenCalledTimes(1);
    expect(() => engine.continue(first.id, input)).toThrow();
    engine.approve(first.id);
    await finish(store, first.id);
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it("原仅本机限制无法通过追问解除或指定云端绕过", async () => {
    const { store, engine } = setup();
    const first = engine.create(input);
    engine.start(first.id);
    await finish(store, first.id);
    const cloud = store.saveProvider({
      ...provider,
      baseUrl: "https://api.example.com",
    });
    expect(() =>
      engine.continue(first.id, {
        ...input,
        localOnly: false,
        preferredProviderId: cloud.id,
      }),
    ).toThrow();
    expect(
      engine.continue(first.id, { ...input, localOnly: false }).localOnly,
    ).toBe(true);
  });
  it("取消后可追问，活动及超出轮数不能继续", () => {
    const { store, engine } = setup();
    const first = engine.create(input);
    expect(() => engine.continue(first.id, input)).toThrow();
    engine.cancel(first.id);
    const next = engine.continue(first.id, input);
    expect(next.turns?.[0].status).toBe("cancelled");
    engine.cancel(first.id);
    const capped = store.task(first.id);
    capped.turns = Array.from({ length: 49 }, (_, i) => ({
      id: String(i),
      prompt: "p",
      steps: [],
      status: "completed",
      createdAt: new Date().toISOString(),
    }));
    store.saveTask(capped);
    expect(() => engine.continue(first.id, input)).toThrow("50");
  });
  it("失败输出被保留，可发起下一轮", async () => {
    const complete: Completion = vi.fn(async (_p, _k, _m, _s, chunk) => {
      chunk("partial");
      throw new Error("failure");
    });
    const { store, engine } = setup(complete);
    const first = engine.create(input);
    engine.start(first.id);
    await vi.waitFor(() => expect(store.task(first.id).status).toBe("failed"));
    const next = engine.continue(first.id, input);
    expect(next.turns?.[0].steps[0].output).toBe("partial");
    expect(next.status).toBe("ready");
  });
  it("主题语言背景、项目与多轮历史跨重启保留且关闭历史后清除", async () => {
    const { store, folder, engine } = setup();
    store.updateSettings({
      persistHistory: true,
      locale: "ja",
      theme: "black-gold",
      backgroundImage: "data:image/jpeg;base64,AAAA",
    });
    const workspaceId = store.workspaces()[0].id;
    const project = store.saveProject({
      workspaceId,
      name: "Persisted",
      description: "test",
    });
    const task = engine.create({ ...input, projectId: project.id });
    engine.start(task.id);
    await finish(store, task.id);
    engine.continue(task.id, {
      ...input,
      prompt: "follow-up",
      projectId: project.id,
    });
    engine.start(task.id);
    await finish(store, task.id);
    const next = new AppStore(folder, secrets);
    expect(next.settings()).toMatchObject({
      locale: "ja",
      theme: "black-gold",
      backgroundImage: "data:image/jpeg;base64,AAAA",
    });
    expect(next.projects()[0].id).toBe(project.id);
    expect(next.task(task.id).turns?.[0].prompt).toBe(input.prompt);
    next.updateSettings({ persistHistory: false });
    expect(new AppStore(folder, secrets).tasks()).toEqual([]);
  });
  it("每个对话上下文最近10轮且字符总量不超过8万", () => {
    const { store } = setup();
    const task = createPlan(input, store.providers());
    task.turns = Array.from({ length: 15 }, (_, index) => ({
      id: String(index),
      prompt: `turn-${index}`,
      steps: [{ ...task.steps[0], output: "x".repeat(20000) }],
      status: "completed",
      createdAt: new Date().toISOString(),
    }));
    const messages = conversationContext(task);
    expect(messages.length).toBeLessThanOrEqual(20);
    expect(
      messages.reduce((n, m) => n + m.content.length, 0),
    ).toBeLessThanOrEqual(80000);
    expect(messages.at(-2)?.content).toBe("turn-14");
    expect(messages.every((m) => m.role !== "system")).toBe(true);
  });
  it("空回复占位也计入上下文上限", () => {
    const { store } = setup();
    const task = createPlan(input, store.providers());
    task.turns = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      prompt: "u".repeat(24000),
      steps: [],
      status: "cancelled",
      createdAt: "",
    }));
    expect(
      conversationContext(task).reduce((n, m) => n + m.content.length, 0),
    ).toBeLessThanOrEqual(80000);
  });
});
describe("0.1.1 设置与内容导出", () => {
  it.each(LOCALES)("接受语言 %s", (locale) =>
    expect(validateSettings({ locale }).locale).toBe(locale),
  );
  it.each(THEMES)("接受主题 %s", (theme) =>
    expect(validateSettings({ theme }).theme).toBe(theme),
  );
  it("拒绝无效语言主题、远程图片、SVG和超限内容", () => {
    expect(() => validateSettings({ locale: "bad" as never })).toThrow();
    expect(() => validateSettings({ theme: "bad" as never })).toThrow();
    for (const backgroundImage of [
      "https://example.com/x.png",
      "data:image/svg+xml;base64,AAAA",
      "x".repeat(8000001),
    ])
      expect(() => validateSettings({ backgroundImage })).toThrow();
    expect(() =>
      validateTaskInput({ ...input, locale: "bad" as never }),
    ).toThrow();
    expect(
      validateSettings({ backgroundImage: "data:image/jpeg;base64,AAAA" }),
    ).toBeTruthy();
  });
  it("导出仅使用安全建议文件名而非渲染路径", () => {
    expect(
      validateArtifact({ name: "../../src/example.ts", content: "test" }),
    ).toEqual({ name: "example.ts", content: "test" });
    expect(
      validateArtifact({ name: "C:\\temp\\CON.txt", content: "" }).name,
    ).toBe("artifact-CON.txt.txt");
    expect(() =>
      validateArtifact({ name: "x", content: "x".repeat(1000001) }),
    ).toThrow();
    expect(() => validateArtifact({ name: "", content: "test" })).toThrow();
    expect(() => validateArtifact(null)).toThrow();
  });
});
