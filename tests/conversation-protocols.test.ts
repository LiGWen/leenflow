import { describe, expect, it, vi } from "vitest";
import type { Provider } from "../shared/types";
import { streamCompletion, type Fetcher } from "../electron/providers";

describe("多轮上下文协议互通", () => {
  it.each(["anthropic", "gemini", "openai-compatible"] as const)(
    "%s 保留历史角色和原文",
    async (kind) => {
      const provider: Provider = {
        id: "test",
        name: "test",
        kind,
        baseUrl: "http://127.0.0.1:9999",
        model: "test",
        local: true,
        enabled: true,
        hasApiKey: false,
      };
      const event =
        kind === "anthropic"
          ? {
              type: "content_block_delta",
              delta: { type: "text_delta", text: "ok" },
            }
          : kind === "gemini"
            ? { candidates: [{ content: { parts: [{ text: "ok" }] } }] }
            : { choices: [{ delta: { content: "ok" } }] };
      const fetcher = vi.fn(
        async () =>
          new Response(`data: ${JSON.stringify(event)}\n\n`, {
            headers: { "Content-Type": "text/event-stream" },
          }),
      ) as unknown as Fetcher;
      await streamCompletion(
        provider,
        "",
        [
          { role: "system", content: "rules" },
          { role: "user", content: "first" },
          { role: "assistant", content: "previous reply" },
          { role: "user", content: "follow up" },
        ],
        new AbortController().signal,
        () => {},
        fetcher,
      );
      const body = JSON.parse(
        vi.mocked(fetcher).mock.calls[0][1]!.body as string,
      );
      if (kind === "gemini") {
        expect(body.contents.map((m: { role: string }) => m.role)).toEqual([
          "user",
          "model",
          "user",
        ]);
        expect(body.contents[1].parts[0].text).toBe("previous reply");
      } else {
        expect(
          body.messages
            .filter((m: { role: string }) => m.role !== "system")
            .map((m: { role: string }) => m.role),
        ).toEqual(["user", "assistant", "user"]);
        expect(
          body.messages.some(
            (m: { content: string }) => m.content === "previous reply",
          ),
        ).toBe(true);
      }
    },
  );
});
