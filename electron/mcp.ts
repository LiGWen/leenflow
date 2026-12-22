import { randomUUID } from "node:crypto";
import type { Fetcher } from "./providers";
import type { McpTool } from "../shared/plugins";
import { validateBaseUrl } from "./validation";
const object = (v: unknown): v is Record<string, any> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const fail = () =>
  new Error("MCP 响应无效或服务不支持当前协议，请核查可信服务配置。");

export class McpClient {
  private session = "";
  constructor(
    private url: string,
    private token: string,
    private fetcher: Fetcher = fetch,
  ) {
    validateBaseUrl(url);
  }
  private async rpc(
    method: string,
    params: object,
    signal: AbortSignal,
    notification = false,
  ): Promise<any> {
    signal.throwIfAborted();
    const id = randomUUID();
    const requestSignal = AbortSignal.any([
      signal,
      AbortSignal.timeout(60_000),
    ]);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-03-26",
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.session) headers["Mcp-Session-Id"] = this.session;
    let response: Response;
    try {
      response = await this.fetcher(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          ...(notification ? {} : { id }),
          method,
          params,
        }),
        signal: requestSignal,
        redirect: "error",
        credentials: "omit",
      });
    } catch {
      throw new Error(
        signal.aborted
          ? "MCP 请求已取消。"
          : "MCP 连接失败或超时，请检查地址、代理和证书。",
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        `MCP 返回 HTTP ${response.status}，请核查权限和服务状态；请求不会自动重试。`,
      );
    }
    if (notification) {
      await response.body?.cancel();
      if (response.status !== 202 && response.status !== 204) throw fail();
      return;
    }
    const session = response.headers.get("mcp-session-id");
    if (method === "initialize" && session) {
      if (!/^[\x21-\x7e]{1,256}$/.test(session)) {
        await response.body?.cancel();
        throw fail();
      }
      this.session = session;
    }
    const type = response.headers.get("content-type") ?? "";
    if (
      !type.includes("application/json") &&
      !type.includes("text/event-stream")
    ) {
      await response.body?.cancel();
      throw fail();
    }
    const reader = response.body?.getReader();
    if (!reader) throw fail();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let buffer = "",
      bytes = 0;
    const parse = (raw: string): { done: boolean; value?: unknown } => {
      let msg: unknown;
      try {
        msg = JSON.parse(raw);
      } catch {
        throw fail();
      }
      if (!object(msg) || msg.jsonrpc !== "2.0") throw fail();
      // Never honor server-initiated sampling, command, roots or elicitation requests.
      if (typeof msg.method === "string") {
        if ("id" in msg) throw fail();
        return { done: false };
      }
      if (msg.id !== id || !("result" in msg) || "error" in msg) throw fail();
      return { done: true, value: msg.result };
    };
    try {
      for (;;) {
        requestSignal.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 1_000_000) throw fail();
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");
        if (type.includes("text/event-stream")) {
          let end: number;
          while ((end = buffer.indexOf("\n\n")) >= 0) {
            const event = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const data = event
              .split("\n")
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trimStart())
              .join("\n");
            if (data) {
              const found = parse(data);
              if (found.done) return found.value;
            }
          }
        }
      }
      buffer += decoder.decode();
      if (!type.includes("text/event-stream")) {
        const found = parse(buffer);
        if (found.done) return found.value;
      } else if (buffer.trim()) {
        const data = buffer
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data) {
          const found = parse(data);
          if (found.done) return found.value;
        }
      }
      throw fail();
    } catch (e) {
      if (signal.aborted) throw new Error("MCP 请求已取消。");
      if (e instanceof Error && e.message === fail().message) throw e;
      throw fail();
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }
  async initialize(signal: AbortSignal): Promise<void> {
    const result = await this.rpc(
      "initialize",
      {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "LeenFlow", version: "0.1.3" },
      },
      signal,
    );
    if (
      !object(result) ||
      result.protocolVersion !== "2025-03-26" ||
      !object(result.capabilities) ||
      !object(result.capabilities.tools)
    )
      throw fail();
    await this.rpc("notifications/initialized", {}, signal, true);
  }
  async tools(signal: AbortSignal): Promise<McpTool[]> {
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    const seen = new Set<string>();
    for (let page = 0; page < 8; page++) {
      const result = await this.rpc(
        "tools/list",
        cursor ? { cursor } : {},
        signal,
      );
      if (!object(result) || !Array.isArray(result.tools)) throw fail();
      for (const tool of result.tools) {
        if (
          !object(tool) ||
          !/^[a-zA-Z0-9_.-]{1,64}$/.test(tool.name) ||
          seen.has(tool.name) ||
          typeof (tool.description ?? "") !== "string" ||
          (tool.description ?? "").length > 4000 ||
          !object(tool.inputSchema) ||
          tool.inputSchema.type !== "object" ||
          JSON.stringify(tool.inputSchema).length > 16000
        )
          throw fail();
        seen.add(tool.name);
        tools.push({
          name: tool.name,
          description: tool.description ?? "",
          inputSchema: tool.inputSchema,
        });
        if (tools.length > 64) throw fail();
      }
      if (result.nextCursor === undefined) return tools;
      if (
        typeof result.nextCursor !== "string" ||
        !result.nextCursor ||
        result.nextCursor.length > 1024 ||
        result.nextCursor === cursor
      )
        throw fail();
      cursor = result.nextCursor;
    }
    throw fail();
  }
  async call(
    name: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<string> {
    const result = await this.rpc(
      "tools/call",
      { name, arguments: args },
      signal,
    );
    if (
      !object(result) ||
      result.isError ||
      !Array.isArray(result.content) ||
      result.content.length > 64 ||
      result.content.some(
        (part: unknown) =>
          !object(part) ||
          part.type !== "text" ||
          typeof part.text !== "string",
      )
    )
      throw new Error("工具返回错误或不支持的非文本结果，任务已停止。");
    const text = result.content
      .map((part: { text: string }) => part.text)
      .join("\n");
    if (text.length > 65_536)
      throw new Error("工具结果超过 64K 字符限制，已停止。");
    return text || "[Tool completed without text.]";
  }
}
