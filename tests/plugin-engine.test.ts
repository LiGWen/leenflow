import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AppStore } from "../electron/store";
import {
  TaskEngine,
  type Completion,
  conversationContext,
} from "../electron/task-engine";
import { PluginManager } from "../electron/plugins";
import { toolCompletion } from "../electron/tool-completion";
import type { AgentTask } from "../shared/types";

const dirs: string[] = [];
afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);
function setup(mode: "auto" | "confirm" = "confirm") {
  const dir = mkdtempSync(join(tmpdir(), "lf-plugin-engine-"));
  dirs.push(dir);
  const store = new AppStore(dir, {
    available: () => true,
    encrypt: (s) => s,
    decrypt: (s) => s,
  });
  const provider = store.saveProvider({
    name: "Local",
    kind: "openai-compatible",
    baseUrl: "http://127.0.0.1:1234",
    model: "test",
    enabled: true,
  });
  const call = vi.fn(async () => "tool answer");
  const plugins = {
    snapshot: vi.fn((ids: string[]) => ids.map((id) => ({ id, revision: 1 }))),
    skills: vi.fn(() => []),
    tools: vi.fn(() => [
      {
        pluginId: "mcp",
        pluginName: "MCP",
        tool: {
          name: "lookup",
          description: "lookup",
          inputSchema: { type: "object" },
        },
      },
    ]),
    list: vi.fn(() => [
      {
        id: "mcp",
        kind: "mcp",
        name: "MCP",
        url: "http://127.0.0.1/mcp",
        enabled: true,
        tools: [],
        revision: 1,
        hasToken: false,
      },
    ]),
    call,
  } as unknown as PluginManager;
  let iteration = 0;
  const complete = vi.fn(async (_p, _k, _m, _t, _x, _s, onChunk) => {
    if (iteration++ === 0)
      return {
        text: "",
        calls: [{ id: "c1", name: "lf_tool_0", arguments: { query: "hello" } }],
        native: {},
      };
    onChunk("answer");
    return { text: "answer", calls: [], native: {} };
  }) as unknown as typeof toolCompletion;
  const textComplete = vi.fn(async () => "text") as unknown as Completion;
  const updates: AgentTask[] = [];
  const engine = new TaskEngine(
    store,
    (t) => updates.push(t),
    textComplete,
    plugins,
    complete,
  );
  const task = engine.create({
    prompt: "hello",
    mode,
    localOnly: true,
    preferredProviderId: provider.id,
    pluginIds: ["mcp"],
  });
  return {
    store,
    engine,
    task,
    call,
    complete,
    plugins,
    textComplete,
    updates,
  };
}
const wait = async (fn: () => boolean) =>
  vi.waitFor(() => expect(fn()).toBe(true));
describe("插件任务执行与授权", () => {
  it("拒绝非法插件列表、重复选择和无插件运行时的授权", () => {
    const { engine, task, store } = setup();
    const base = {
      prompt: "hello",
      mode: "auto" as const,
      localOnly: true,
      preferredProviderId: "",
    };
    expect(() => engine.create({ ...base, pluginIds: ["a", "a"] })).toThrow();
    expect(() =>
      engine.create({
        ...base,
        pluginIds: Array.from({ length: 9 }, (_, i) => String(i)),
      }),
    ).toThrow();
    const plain = new TaskEngine(store, () => undefined);
    expect(() => plain.create({ ...base, pluginIds: ["mcp"] })).toThrow();
    engine.cancel(task.id);
  });
  it("模型持续调用工具时达到轮次上限停止且不发送末轮工具", async () => {
    const { engine, task, store, complete, call } = setup("auto");
    vi.mocked(complete).mockResolvedValue({
      text: "",
      calls: [{ id: "call", name: "lf_tool_0", arguments: {} }],
      native: {},
    });
    engine.start(task.id);
    await wait(() => store.task(task.id).status === "failed");
    expect(call).toHaveBeenCalledTimes(7);
    expect(store.task(task.id).error).toContain("8 轮");
  });
  it("重启取消未完成工具状态且不重发；历史工具结果仅作有限不可信参考", () => {
    const { store, task, engine } = setup();
    store.updateSettings({ persistHistory: true });
    const current = store.task(task.id);
    current.status = "awaiting-approval";
    current.toolCalls = [
      {
        id: "audit",
        taskId: task.id,
        pluginId: "mcp",
        pluginName: "test",
        toolName: "read",
        status: "awaiting-approval",
        arguments: "{}",
        createdAt: new Date().toISOString(),
      },
    ];
    store.saveTask(current);
    const reopened = new AppStore(dirs.at(-1)!, {
      available: () => true,
      encrypt: (s) => s,
      decrypt: (s) => s,
    });
    expect(reopened.task(task.id).status).toBe("cancelled");
    expect(reopened.task(task.id).toolCalls![0].status).toBe("cancelled");
    current.turns = [
      {
        id: "old",
        prompt: "previous",
        steps: [],
        status: "completed",
        createdAt: "",
        toolCalls: [
          {
            ...current.toolCalls[0],
            status: "completed",
            result: "untrusted fact",
          },
        ],
      },
    ];
    expect(
      conversationContext(current).some(
        (m) =>
          m.content.includes("untrusted fact") &&
          m.content.includes("untrusted reference"),
      ),
    ).toBe(true);
    engine.cancel(task.id);
  });
  it("确认模式在工具调用前暂停，绑定task/call身份后继续并发送结果", async () => {
    const { engine, task, store, call, complete } = setup();
    engine.start(task.id);
    engine.approve(task.id);
    await wait(
      () => store.task(task.id).toolCalls?.[0]?.status === "awaiting-approval",
    );
    const id = store.task(task.id).toolCalls![0].id;
    expect(call).not.toHaveBeenCalled();
    expect(() => engine.approveTool("other-task", id)).toThrow();
    engine.approveTool(task.id, id);
    expect(() => engine.approveTool(task.id, id)).toThrow();
    await wait(() => store.task(task.id).status === "completed");
    expect(call).toHaveBeenCalledOnce();
    expect(store.task(task.id).toolCalls![0].result).toBe("tool answer");
    expect(vi.mocked(complete).mock.calls[1][4][0].results[0].content).toBe(
      "tool answer",
    );
  });
  it("自动模式仅执行所选快照内工具并保留审计", async () => {
    const { engine, task, store, call } = setup("auto");
    engine.start(task.id);
    await wait(() => store.task(task.id).status === "completed");
    expect(call).toHaveBeenCalledWith(
      [{ id: "mcp", revision: 1 }],
      "mcp",
      "lookup",
      { query: "hello" },
      true,
      expect.any(AbortSignal),
    );
    expect(store.task(task.id).toolCalls![0].status).toBe("completed");
  });
  it("等待工具确认期间取消不执行，旧确认失效", async () => {
    const { engine, task, store, call } = setup();
    engine.start(task.id);
    engine.approve(task.id);
    await wait(
      () => store.task(task.id).toolCalls?.[0]?.status === "awaiting-approval",
    );
    const id = store.task(task.id).toolCalls![0].id;
    engine.cancel(task.id);
    await wait(
      () => store.task(task.id).toolCalls?.[0]?.status === "cancelled",
    );
    expect(call).not.toHaveBeenCalled();
    expect(() => engine.approveTool(task.id, id)).toThrow();
  });
  it("禁用/编辑插件立即取消使用它的活动任务", async () => {
    const { engine, task, store, call } = setup();
    engine.start(task.id);
    engine.approve(task.id);
    await wait(
      () => store.task(task.id).toolCalls?.[0]?.status === "awaiting-approval",
    );
    engine.revokePlugin("mcp");
    expect(store.task(task.id).status).toBe("cancelled");
    expect(call).not.toHaveBeenCalled();
  });
  it("纯技能指引进入当前消息，不启用工具执行；后续轮默认不继承授权", async () => {
    const { engine, task, store, plugins, textComplete, complete } =
      setup("auto");
    vi.spyOn(plugins, "tools").mockReturnValue([]);
    vi.spyOn(plugins, "skills").mockReturnValue([
      {
        id: "skill",
        kind: "skill",
        name: "writing",
        description: "write",
        content: "Use short sentences",
        enabled: true,
        revision: 1,
      },
    ]);
    engine.start(task.id);
    await wait(() => store.task(task.id).status === "completed");
    expect(complete).not.toHaveBeenCalled();
    expect(
      vi
        .mocked(textComplete)
        .mock.calls[0][2].some((m) =>
          m.content.includes("Use short sentences"),
        ),
    ).toBe(true);
    const next = engine.continue(task.id, {
      prompt: "next",
      mode: "auto",
      localOnly: true,
      preferredProviderId: "",
    });
    expect(next.plugins).toEqual([]);
  });
  it("工具确认期间模型连接禁用，拒绝继续向工具或模型发起请求", async () => {
    const { engine, task, store, call, complete } = setup();
    engine.start(task.id);
    engine.approve(task.id);
    await wait(
      () => store.task(task.id).toolCalls?.[0]?.status === "awaiting-approval",
    );
    const provider = store.providers()[0];
    store.saveProvider({ ...provider, enabled: false });
    engine.approveTool(task.id, store.task(task.id).toolCalls![0].id);
    await wait(() => store.task(task.id).status === "failed");
    expect(call).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledOnce();
  });
  it("执行中的MCP请求接收取消信号，取消后不发送下一轮模型", async () => {
    const { engine, task, store, plugins, complete } = setup("auto");
    let received: AbortSignal | undefined;
    vi.spyOn(plugins, "call").mockImplementation(
      async (_s, _p, _n, _a, _l, signal) => {
        received = signal;
        return await new Promise<string>((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          }),
        );
      },
    );
    engine.start(task.id);
    await wait(() => Boolean(received));
    engine.cancel(task.id);
    expect(received!.aborted).toBe(true);
    await wait(() => store.task(task.id).status === "cancelled");
    expect(complete).toHaveBeenCalledOnce();
  });
  it("拒绝模型伪造的未知工具而不发送MCP请求", async () => {
    const { engine, task, store, complete, call } = setup("auto");
    vi.mocked(complete).mockResolvedValue({
      text: "",
      calls: [{ id: "c", name: "not_allowed", arguments: {} }],
      native: {},
    });
    engine.start(task.id);
    await wait(() => store.task(task.id).status === "failed");
    expect(call).not.toHaveBeenCalled();
  });
});
