import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  AgentTask,
  Provider,
  ProviderInput,
  TaskInput,
} from "../shared/types";
import {
  isLoopbackUrl,
  validateBaseUrl,
  validateProvider,
  validateSettings,
  validateTaskInput,
} from "../electron/validation";
import { AppStore, type SecretStorage } from "../electron/store";
import {
  createPlan,
  planActions,
  recommendProvider,
} from "../electron/planner";
import {
  endpoint,
  parseSSEEvent,
  streamCompletion,
  testConnection,
  type Fetcher,
} from "../electron/providers";
import { TaskEngine, type Completion } from "../electron/task-engine";
import { discoverLocal } from "../electron/discovery";

const folders: string[] = [];
const secrets: SecretStorage = {
  available: () => true,
  encrypt: (s) => Buffer.from(`encrypted:${s}`).toString("base64"),
  decrypt: (s) =>
    Buffer.from(s, "base64")
      .toString()
      .replace(/^encrypted:/, ""),
};
function store() {
  const folder = mkdtempSync(join(tmpdir(), "leenflow-test-"));
  folders.push(folder);
  return { store: new AppStore(folder, secrets), folder };
}
const input: ProviderInput = {
  name: "Local",
  kind: "openai-compatible",
  baseUrl: "http://127.0.0.1:11434/v1",
  model: "qwen-coder",
  enabled: true,
};
function provider(patch: Partial<Provider> = {}): Provider {
  return { id: "local", ...input, local: true, hasApiKey: false, ...patch };
}
const taskInput: TaskInput = {
  prompt: "帮我写一篇文章",
  mode: "confirm",
  preferredProviderId: "",
  localOnly: false,
};
const message = [{ role: "user" as const, content: "你好" }];
const sse = (content: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`;
function fetchResponse(
  body: string,
  headers: Record<string, string> = { "Content-Type": "text/event-stream" },
): Fetcher {
  return vi.fn(
    async () => new Response(body, { headers }),
  ) as unknown as Fetcher;
}
async function until(check: () => boolean) {
  await vi.waitFor(() => expect(check()).toBe(true), {
    timeout: 3000,
    interval: 10,
  });
}
afterEach(() => {
  for (const folder of folders.splice(0))
    rmSync(folder, { force: true, recursive: true });
});

describe("输入与地址验证", () => {
  it.each([
    "http://localhost:1234/v1",
    "http://127.0.0.1:11434",
    "http://127.4.5.6",
    "http://[::1]:1234",
  ])("识别本机回环 %s", (url) => {
    expect(isLoopbackUrl(url)).toBe(true);
    expect(validateBaseUrl(url)).toBeTruthy();
  });
  it.each([
    "https://api.example.com",
    "https://localhost.example.com",
    "https://192.168.1.2",
    "bad",
  ])("不把远程地址当本机 %s", (url) => expect(isLoopbackUrl(url)).toBe(false));
  it.each([
    "http://api.example.com",
    "file:///c:/secret",
    "https://user:pass@api.example.com",
    "https://api.example.com?key=secret",
    "https://api.example.com/#x",
  ])("拒绝不安全地址 %s", (url) =>
    expect(() => validateBaseUrl(url)).toThrow(),
  );
  it("拒绝未知接口类型与超长提示词", () => {
    expect(() =>
      validateProvider({ ...input, kind: "unknown" as never }),
    ).toThrow();
    expect(() =>
      validateTaskInput({ ...taskInput, prompt: "a".repeat(24001) }),
    ).toThrow();
  });
  it("拒绝换行密钥及无效设置", () => {
    expect(() => validateProvider({ ...input, apiKey: "x\r\ny" })).toThrow();
    expect(() => validateSettings({ executionMode: "bad" as never })).toThrow();
    expect(() => validateSettings({ localOnly: "yes" as never })).toThrow();
  });
  it("标准化合法连接与白名单设置", () => {
    expect(
      validateProvider({
        ...input,
        name: "  test  ",
        baseUrl: "http://localhost:1234/v1/",
      }).name,
    ).toBe("test");
    expect(validateSettings({ persistHistory: true })).toEqual({
      persistHistory: true,
    });
  });
});

describe("配置与密钥保存", () => {
  it("不向渲染进程返回密钥，磁盘不含明文密钥", () => {
    const { store: s, folder } = store();
    const p = s.saveProvider({ ...input, apiKey: "secret-test-value" });
    expect(p.hasApiKey).toBe(true);
    expect(JSON.stringify(s.providers())).not.toContain("secret-test-value");
    expect(JSON.stringify(p)).not.toContain("encryptedKey");
    expect(readFileSync(join(folder, "leenflow.json"), "utf8")).not.toContain(
      "secret-test-value",
    );
    expect(s.apiKey(p.id)).toBe("secret-test-value");
  });
  it("编辑时保留密钥，允许清除密钥", () => {
    const { store: s } = store();
    const p = s.saveProvider({ ...input, apiKey: "key" });
    s.saveProvider({ ...p, apiKey: "", name: "changed" });
    expect(s.apiKey(p.id)).toBe("key");
    s.saveProvider({ ...p, clearApiKey: true });
    expect(s.apiKey(p.id)).toBe("");
  });
  it("安全存储不可用时拒绝保存密钥", () => {
    const { folder } = store();
    const s = new AppStore(folder, { ...secrets, available: () => false });
    expect(() => s.saveProvider({ ...input, apiKey: "key" })).toThrow(
      "安全存储",
    );
    expect(s.saveProvider(input).hasApiKey).toBe(false);
  });
  it("更换密钥接收方必须重新授权", () => {
    const { store: s } = store();
    const p = s.saveProvider({ ...input, apiKey: "key" });
    expect(() =>
      s.saveProvider({ ...p, baseUrl: "https://other.example.com" }),
    ).toThrow("接收方");
  });
  it("本机属性从地址推导而不是信任调用方", () => {
    const { store: s } = store();
    const p = s.saveProvider({
      ...input,
      baseUrl: "https://api.example.com",
      local: true,
    } as ProviderInput);
    expect(p.local).toBe(false);
  });
  it("默认不将任务写入磁盘", () => {
    const { store: s, folder } = store();
    s.saveProvider(input);
    s.saveTask(createPlan(taskInput, s.providers()));
    expect(
      JSON.parse(readFileSync(join(folder, "leenflow.json"), "utf8")).tasks,
    ).toEqual([]);
    expect(s.tasks()).toHaveLength(1);
  });
  it("历史可选保存，重启取消旧任务，关闭后清除磁盘历史", () => {
    const { store: s, folder } = store();
    s.saveProvider(input);
    s.updateSettings({ persistHistory: true });
    const t = createPlan(taskInput, s.providers());
    t.status = "running";
    t.steps[0].status = "running";
    s.saveTask(t);
    const reopened = new AppStore(folder, secrets);
    expect(reopened.tasks()[0].status).toBe("cancelled");
    reopened.updateSettings({ persistHistory: false });
    expect(
      JSON.parse(readFileSync(join(folder, "leenflow.json"), "utf8")).tasks,
    ).toEqual([]);
  });
  it("任务快照不会暴露可修改的内部引用", () => {
    const { store: s } = store();
    s.saveProvider(input);
    s.saveTask(createPlan(taskInput, s.providers()));
    s.tasks()[0].prompt = "tamper";
    expect(s.tasks()[0].prompt).toBe(taskInput.prompt);
  });
});

describe("任务规划和规则推荐", () => {
  it("简单需求单步执行，复合分析报告拆成两步", () => {
    expect(planActions("写一封邮件")).toHaveLength(1);
    expect(planActions("分析两种方案，然后写一份报告")).toHaveLength(2);
  });
  it("尊重手动选模", () =>
    expect(
      recommendProvider(
        [provider(), provider({ id: "cloud", local: false })],
        "coding",
        "cloud",
        false,
      ).provider.id,
    ).toBe("cloud"));
  it("仅本机时过滤云端连接", () => {
    expect(() =>
      recommendProvider([provider({ local: false })], "general", "", true),
    ).toThrow("本机");
  });
  it("代码需求优先匹配 coder 名称且禁用连接不会参与", () => {
    const choice = recommendProvider(
      [
        provider({ id: "general", model: "chat" }),
        provider({ id: "coder", model: "qwen-coder" }),
        provider({ id: "disabled", enabled: false }),
      ],
      "coding",
      "",
      false,
    );
    expect(choice.provider.id).toBe("coder");
    expect(choice.reason).toContain("规则");
  });
  it("没有连接或指定无效模型时拒绝创建", () => {
    expect(() => createPlan(taskInput, [])).toThrow();
    expect(() =>
      createPlan({ ...taskInput, preferredProviderId: "missing" }, [
        provider(),
      ]),
    ).toThrow();
  });
  it("规划记录接收方指纹用于执行前复核", () =>
    expect(
      createPlan(taskInput, [provider()]).steps[0].connectionFingerprint,
    ).toBe("openai-compatible|http://127.0.0.1:11434/v1"));
});

describe("模型服务适配", () => {
  it("保留自定义 API 路径并为裸域名补默认版本", () => {
    expect(
      endpoint(
        provider({ baseUrl: "https://api.example.com/api/paas/v4" }),
        "models",
      ),
    ).toBe("https://api.example.com/api/paas/v4/models");
    expect(
      endpoint(provider({ baseUrl: "https://api.example.com" }), "models"),
    ).toBe("https://api.example.com/v1/models");
  });
  it("解析 SSE 数据和结束标记", () => {
    expect(parseSSEEvent("event: text\ndata: hello\ndata: world")).toBe(
      "hello\nworld",
    );
    expect(parseSSEEvent("data: [DONE]")).toBeNull();
  });
  it("真实读取 OpenAI SSE 文本并回调", async () => {
    const fetcher = fetchResponse(sse("你好，灵流"));
    const chunks: string[] = [];
    expect(
      await streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        (c) => chunks.push(c),
        fetcher,
      ),
    ).toBe("你好，灵流");
    expect(chunks).toEqual(["你好，灵流"]);
    const init = vi.mocked(fetcher).mock.calls[0][1]!;
    expect(JSON.parse(init.body as string).stream).toBe(true);
    expect(init.redirect).toBe("error");
  });
  it("正确处理跨传输帧 UTF-8 和 CRLF", async () => {
    const bytes = new TextEncoder().encode(sse("你好").replace(/\n/g, "\r\n"));
    const fetcher = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              for (let i = 0; i < bytes.length; i++)
                controller.enqueue(bytes.slice(i, i + 1));
              controller.close();
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        ),
    ) as unknown as Fetcher;
    expect(
      await streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetcher,
      ),
    ).toBe("你好");
  });
  it("Anthropic 使用正确的鉴权和消息结构", async () => {
    const fetcher = fetchResponse(
      `data: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "Claude reply" } })}\n\n`,
    );
    const p = provider({
      kind: "anthropic",
      local: false,
      baseUrl: "https://api.anthropic.com",
    });
    expect(
      await streamCompletion(
        p,
        "test-key",
        [{ role: "system", content: "rules" }, ...message],
        new AbortController().signal,
        () => {},
        fetcher,
      ),
    ).toBe("Claude reply");
    const init = vi.mocked(fetcher).mock.calls[0][1]!;
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(
      "test-key",
    );
    expect(JSON.parse(init.body as string).system).toBe("rules");
  });
  it("Gemini 使用请求头密钥而非 URL 查询密钥", async () => {
    const fetcher = fetchResponse(
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini reply" }] } }] })}\n\n`,
    );
    const p = provider({
      kind: "gemini",
      model: "gemini-test",
      local: false,
      baseUrl: "https://generativelanguage.googleapis.com",
    });
    expect(
      await streamCompletion(
        p,
        "test-key",
        message,
        new AbortController().signal,
        () => {},
        fetcher,
      ),
    ).toBe("Gemini reply");
    const [url, init] = vi.mocked(fetcher).mock.calls[0];
    expect(String(url)).not.toContain("test-key");
    expect(String(url)).toContain(
      "v1beta/models/gemini-test:streamGenerateContent?alt=sse",
    );
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "test-key",
    );
  });
  it("云端缺少密钥时不发出请求", async () => {
    const fetcher = fetchResponse("");
    await expect(
      streamCompletion(
        provider({ local: false }),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetcher,
      ),
    ).rejects.toThrow("API Key");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("HTTP 鉴权错误不泄露响应正文", async () => {
    const fetcher = vi.fn(
      async () => new Response("secret-key-debug", { status: 401 }),
    ) as unknown as Fetcher;
    await expect(
      streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetcher,
      ),
    ).rejects.toThrow("401");
    try {
      await testConnection(provider(), "", fetcher);
    } catch (e) {
      expect(String(e)).not.toContain("secret-key-debug");
    }
  });
  it("拒绝伪造的非 SSE 响应、空响应和服务错误", async () => {
    await expect(
      streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetchResponse("{}", { "content-type": "application/json" }),
      ),
    ).rejects.toThrow("SSE");
    await expect(
      streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetchResponse("data: [DONE]\n\n"),
      ),
    ).rejects.toThrow("文本");
    await expect(
      streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetchResponse('data: {"error":{"message":"secret"}}\n\n'),
      ),
    ).rejects.toThrow("报告错误");
  });
  it("检测长度截断，避免把不完整输出标成完成", async () => {
    await expect(
      streamCompletion(
        provider(),
        "",
        message,
        new AbortController().signal,
        () => {},
        fetchResponse('data: {"choices":[{"finish_reason":"length"}]}\n\n'),
      ),
    ).rejects.toThrow("不完整");
  });
  it("模型列表测试区分连接成功和模型名称匹配", async () => {
    const fetcher = fetchResponse('{"data":[{"id":"other-model"}]}', {
      "content-type": "application/json",
    });
    const result = await testConnection(provider(), "", fetcher);
    expect(result.ok).toBe(true);
    expect(result.message).toContain("未找到");
  });
});

describe("任务执行状态与授权", () => {
  function setup(
    prompt = taskInput.prompt,
    mode: "auto" | "confirm" = "confirm",
    completion?: Completion,
  ) {
    const { store: s } = store();
    const p = s.saveProvider(input);
    const outputs: AgentTask[] = [];
    const complete =
      completion ??
      vi.fn(async (_p, _k, _m, _s, onChunk) => {
        onChunk("result");
        return "result";
      });
    const engine = new TaskEngine(s, (t) => outputs.push(t), complete);
    const task = engine.create({
      ...taskInput,
      prompt,
      mode,
      preferredProviderId: p.id,
    });
    return { s, p, engine, task, complete, outputs };
  }
  it("确认前不发请求，每一步都等待同意", async () => {
    const { engine, task, s, complete } = setup("分析两个方案，然后写一份报告");
    engine.start(task.id);
    expect(s.task(task.id).status).toBe("awaiting-approval");
    expect(complete).not.toHaveBeenCalled();
    engine.approve(task.id);
    await until(() => s.task(task.id).steps[0].status === "completed");
    await until(() => s.task(task.id).status === "awaiting-approval");
    expect(complete).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 5));
    engine.approve(task.id);
    await until(() => s.task(task.id).status === "completed");
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it("自动模式完成多个步骤并传递前序文本", async () => {
    const { engine, task, s, complete } = setup(
      "分析两个方案，然后写一份报告",
      "auto",
    );
    engine.start(task.id);
    await until(() => s.task(task.id).status === "completed");
    expect(complete).toHaveBeenCalledTimes(2);
    expect(vi.mocked(complete).mock.calls[1][2][1].content).toContain(
      "前序结果",
    );
  });
  it("取消会触发中止信号并保留已接收文本", async () => {
    const complete: Completion = vi.fn(async (_p, _k, _m, signal, onChunk) => {
      onChunk("partial");
      await new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted")), {
          once: true,
        }),
      );
      return "";
    });
    const { engine, task, s } = setup("写一篇文章", "auto", complete);
    engine.start(task.id);
    engine.cancel(task.id);
    await until(() => s.task(task.id).status === "cancelled");
    expect(s.task(task.id).steps[0].output).toBe("partial");
  });
  it("模型调用失败标记任务与步骤失败", async () => {
    const { engine, task, s } = setup(
      "写文章",
      "auto",
      vi.fn(async () => {
        throw new Error("API permission missing");
      }),
    );
    engine.start(task.id);
    await until(() => s.task(task.id).status === "failed");
    expect(s.task(task.id).steps[0].status).toBe("failed");
  });
  it("规划后更换接收方地址会阻止实际调用", async () => {
    const { engine, task, p, s, complete } = setup();
    s.saveProvider({ ...p, baseUrl: "http://127.0.0.1:2345/v1" });
    engine.start(task.id);
    engine.approve(task.id);
    await until(() => s.task(task.id).status === "failed");
    expect(complete).not.toHaveBeenCalled();
    expect(s.task(task.id).error).toContain("配置");
  });
  it("本机任务不能通过确认切换到云端", () => {
    const { s, engine, p } = setup();
    const cloud = s.saveProvider({
      ...input,
      name: "cloud",
      baseUrl: "https://api.example.com",
    });
    const task = engine.create({
      ...taskInput,
      localOnly: true,
      preferredProviderId: p.id,
    });
    engine.start(task.id);
    expect(() => engine.approve(task.id, cloud.id)).toThrow("本机");
  });
  it("确认时可以手动更换符合约束的模型", async () => {
    const { s, engine, task, complete } = setup();
    const other = s.saveProvider({
      ...input,
      name: "other",
      model: "other-model",
    });
    engine.start(task.id);
    engine.approve(task.id, other.id);
    await until(() => s.task(task.id).status === "completed");
    expect(vi.mocked(complete).mock.calls[0][0].id).toBe(other.id);
  });
  it("活动任务不能删除，取消后允许删除", () => {
    const { engine, task, s } = setup();
    expect(() => engine.delete(task.id)).toThrow("取消");
    engine.cancel(task.id);
    engine.delete(task.id);
    expect(s.tasks()).toHaveLength(0);
  });
});

describe("本机服务发现", () => {
  it("只请求预设回环端口，返回可导入模型", async () => {
    const fetcher = vi.fn(
      async (url: RequestInfo | URL) =>
        new Response(
          String(url).includes("11434")
            ? '{"models":[{"name":"qwen-test"}]}'
            : '{"data":[{"id":"local-test"}]}',
          { headers: { "content-type": "application/json" } },
        ),
    ) as unknown as Fetcher;
    const items = await discoverLocal(fetcher);
    expect(items.find((i) => i.id === "ollama")?.models).toEqual(["qwen-test"]);
    expect(items.find((i) => i.id === "lm-studio")?.status).toBe("connected");
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url] of vi.mocked(fetcher).mock.calls)
      expect(String(url)).toContain("127.0.0.1");
  });
  it("服务未启动时说明不能据此判断是否安装", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as Fetcher;
    const items = await discoverLocal(fetcher);
    expect(items[0].status).toBe("unavailable");
    expect(items[0].detail).toContain("不代表软件未安装");
  });
});
