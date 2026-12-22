import { describe, expect, it, vi } from "vitest";
import { toolCompletion, type ToolExchange } from "../electron/tool-completion";
import type { Provider } from "../shared/types";
import type { Fetcher } from "../electron/providers";
const tools = [
  {
    name: "lf_tool_0",
    description: "test",
    inputSchema: { type: "object", properties: {} },
  },
];
const provider: Provider = {
  id: "p",
  name: "local",
  baseUrl: "http://127.0.0.1/v1",
  model: "test",
  enabled: true,
  local: true,
  hasApiKey: false,
  kind: "openai-compatible",
};
const messages = [
  { role: "system" as const, content: "system" },
  { role: "user" as const, content: "hello" },
];
const json = (value: unknown): Fetcher =>
  vi.fn(
    async () =>
      new Response(JSON.stringify(value), {
        headers: { "Content-Type": "application/json" },
      }),
  ) as unknown as Fetcher;
describe("三类模型工具协议", () => {
  it.each(["openai-compatible", "anthropic", "gemini"] as const)(
    "%s 原生工具请求与结果回传",
    async (kind) => {
      const p = { ...provider, kind };
      const response =
        kind === "anthropic"
          ? {
              stop_reason: "tool_use",
              content: [
                { type: "text", text: "plan" },
                {
                  type: "tool_use",
                  id: "c",
                  name: "lf_tool_0",
                  input: { q: "x" },
                },
              ],
            }
          : kind === "gemini"
            ? {
                candidates: [
                  {
                    finishReason: "STOP",
                    content: {
                      role: "model",
                      parts: [
                        {
                          functionCall: {
                            id: "c",
                            name: "lf_tool_0",
                            args: { q: "x" },
                          },
                          thoughtSignature: "signature-retained",
                        },
                      ],
                    },
                  },
                ],
              }
            : {
                choices: [
                  {
                    finish_reason: "tool_calls",
                    message: {
                      role: "assistant",
                      content: "plan",
                      tool_calls: [
                        {
                          id: "c",
                          type: "function",
                          function: {
                            name: "lf_tool_0",
                            arguments: '{"q":"x"}',
                          },
                        },
                      ],
                    },
                  },
                ],
              };
      const first = json(response);
      const result = await toolCompletion(
        p,
        "",
        messages,
        tools,
        [],
        new AbortController().signal,
        () => undefined,
        first,
      );
      expect(result.calls).toEqual([
        { id: "c", name: "lf_tool_0", arguments: { q: "x" } },
      ]);
      const exchange: ToolExchange = {
        calls: result.calls,
        native: result.native,
        results: [{ id: "c", name: "lf_tool_0", content: "RESULT_MARKER" }],
      };
      const final = json(
        kind === "anthropic"
          ? {
              content: [{ type: "text", text: "done" }],
              stop_reason: "end_turn",
            }
          : kind === "gemini"
            ? {
                candidates: [
                  {
                    content: { role: "model", parts: [{ text: "done" }] },
                    finishReason: "STOP",
                  },
                ],
              }
            : {
                choices: [
                  {
                    message: { role: "assistant", content: "done" },
                    finish_reason: "stop",
                  },
                ],
              },
      );
      const done = await toolCompletion(
        p,
        "",
        messages,
        tools,
        [exchange],
        new AbortController().signal,
        () => undefined,
        final,
      );
      expect(done.text).toBe("done");
      const request = JSON.parse(
        String(vi.mocked(final).mock.calls[0][1]?.body),
      );
      expect(JSON.stringify(request)).toContain("RESULT_MARKER");
      if (kind === "gemini")
        expect(JSON.stringify(request)).toContain("signature-retained");
      expect(vi.mocked(final).mock.calls[0][1]?.redirect).toBe("error");
    },
  );
  it("拒绝未知工具、重复ID、非对象参数、空输出及输出上限", async () => {
    const call = {
      id: "c",
      type: "function",
      function: { name: "lf_tool_0", arguments: "{}" },
    };
    for (const message of [
      {
        content: "",
        tool_calls: [
          { ...call, function: { name: "unknown", arguments: "{}" } },
        ],
      },
      { content: "", tool_calls: [call, call] },
      {
        content: "",
        tool_calls: [
          { ...call, function: { ...call.function, arguments: "[]" } },
        ],
      },
      { content: "" },
      { content: "x".repeat(200001) },
    ]) {
      await expect(
        toolCompletion(
          provider,
          "",
          messages,
          tools,
          [],
          new AbortController().signal,
          () => undefined,
          json({ choices: [{ message, finish_reason: "stop" }] }),
        ),
      ).rejects.toThrow();
    }
  });
  it("HTTP错误/响应错误不泄漏服务端文本", async () => {
    const fetcher = vi.fn(
      async () => new Response("SECRET_MESSAGE", { status: 401 }),
    ) as unknown as Fetcher;
    await expect(
      toolCompletion(
        provider,
        "",
        messages,
        tools,
        [],
        new AbortController().signal,
        () => undefined,
        fetcher,
      ),
    ).rejects.not.toThrow("SECRET_MESSAGE");
  });
  it("取消前不发送请求", async () => {
    const abort = new AbortController();
    abort.abort();
    const fetcher = json({});
    await expect(
      toolCompletion(
        provider,
        "",
        messages,
        tools,
        [],
        abort.signal,
        () => undefined,
        fetcher,
      ),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
