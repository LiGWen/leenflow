import { updateMeter } from '../shared/usage';
import type { Provider } from "../shared/types";import { endpoint, type ChatMessage, type Fetcher } from "./providers";
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}
export interface ModelToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}
export interface ToolExchange {
  calls: ModelToolCall[];
  results: { id: string; name: string; content: string; isError?: boolean }[];
  native: unknown;
}
export interface ToolCompletionResult {
  text: string;
  calls: ModelToolCall[];
  native: unknown;
}
const obj = (v: unknown): v is Record<string, any> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const invalid = () => new Error("模型工具响应格式无效或超出限制，任务已停止。");
export async function toolCompletion(
  provider: Provider,
  key: string,
  messages: ChatMessage[],
  tools: ToolDefinition[],
  exchanges: ToolExchange[],
  signal: AbortSignal,
  onChunk: (text: string) => void,
  fetcher: Fetcher = fetch,
  meter?: import('../shared/usage').Meter,
): Promise<ToolCompletionResult> {
  signal.throwIfAborted();
  if (!provider.local && !key) throw new Error("云端模型尚未配置API Key。");
  if (
    tools.length > 64 ||
    exchanges.length > 8 ||
    JSON.stringify(exchanges).length > 250000
  )
    throw invalid();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  let body: object, url: string;
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  if (provider.kind === "anthropic") {
    headers["anthropic-version"] = "2023-06-01";
    if (key) headers["x-api-key"] = key;
    const history: unknown[] = messages.filter((m) => m.role !== "system");
    for (const exchange of exchanges)
      history.push(
        { role: "assistant", content: exchange.native },
        {
          role: "user",
          content: exchange.results.map((r) => ({
            type: "tool_result",
            tool_use_id: r.id,
            content: r.content,
            ...(r.isError ? { is_error: true } : {}),
          })),
        },
      );
    url = endpoint(provider, "messages");
    body = {
      model: provider.model,
      max_tokens: 4096,
      stream: false,
      system,
      messages: history,
      tools: tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.inputSchema,
      })),
    };
  } else if (provider.kind === "gemini") {
    if (key) headers["x-goog-api-key"] = key;
    const contents: unknown[] = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    for (const exchange of exchanges)
      contents.push(exchange.native, {
        role: "user",
        parts: exchange.results.map((r) => ({
          functionResponse: {
            id: r.id,
            name: r.name,
            response: { content: r.content, isError: Boolean(r.isError) },
          },
        })),
      });
    url = endpoint(
      provider,
      `models/${encodeURIComponent(provider.model.replace(/^models\//, ""))}:generateContent`,
    );
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { maxOutputTokens: 4096 },
      tools: [
        {
          functionDeclarations: tools.map((t) => ({
            name: t.name,
            description: t.description,
            parametersJsonSchema: t.inputSchema,
          })),
        },
      ],
    };
  } else {
    if (key) headers.Authorization = `Bearer ${key}`;
    const history: unknown[] = [...messages];
    for (const exchange of exchanges)
      history.push(
        exchange.native,
        ...exchange.results.map((r) => ({
          role: "tool",
          tool_call_id: r.id,
          content: r.content,
        })),
      );
    url = endpoint(provider, "chat/completions");
    body = {
      model: provider.model,
      stream: false,
      messages: history,
      tools: tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
        },
      })),
    };
  }
  let response: Response;
  const combined = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
  try {
    response = await fetcher(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      signal: combined,
      credentials: "omit",
    });
  } catch {
    throw new Error(
      signal.aborted
        ? "模型请求已取消。"
        : "模型工具请求失败或超时，请核查网络和工具协议支持。",
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `模型工具请求返回 HTTP ${response.status}，请核查权限、额度和工具协议支持。`,
    );
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    await response.body?.cancel();
    throw invalid();
  }
  const reader = response.body?.getReader();
  if (!reader) throw invalid();
  let raw = "",
    bytes = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      combined.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2000000) throw invalid();
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  let json: any;
  try {
    json = JSON.parse(raw);
  } catch {
    throw invalid();
  }
  if (!obj(json) || json.error) throw invalid();
  if(meter)updateMeter(meter,provider.kind,json);
  let text = "",
    native: unknown;
  const calls: ModelToolCall[] = [];
  const add = (id: unknown, name: unknown, args: unknown) => {
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        throw invalid();
      }
    }
    if (
      typeof id !== "string" ||
      !id ||
      id.length > 200 ||
      calls.some((c) => c.id === id) ||
      typeof name !== "string" ||
      !tools.some((t) => t.name === name) ||
      !obj(args) ||
      JSON.stringify(args).length > 32768 ||
      calls.length >= 8
    )
      throw invalid();
    calls.push({ id, name, arguments: args });
  };
  if (provider.kind === "anthropic") {
    if (
      !Array.isArray(json.content) ||
      ["max_tokens", "refusal", "pause_turn"].includes(json.stop_reason)
    )
      throw invalid();
    native = json.content;
    for (const part of json.content) {
      if (!obj(part)) throw invalid();
      if (part.type === "text" && typeof part.text === "string")
        text += part.text;
      else if (part.type === "tool_use") add(part.id, part.name, part.input);
      else if (!["thinking", "redacted_thinking"].includes(part.type))
        throw invalid();
    }
  } else if (provider.kind === "gemini") {
    const candidate = json.candidates?.[0];
    if (
      json.promptFeedback?.blockReason ||
      !candidate ||
      ![undefined, "STOP"].includes(candidate.finishReason) ||
      !obj(candidate.content) ||
      !Array.isArray(candidate.content.parts)
    )
      throw invalid();
    native = candidate.content;
    for (const [index, part] of candidate.content.parts.entries()) {
      if (!obj(part)) throw invalid();
      if (part.functionCall)
        add(
          part.functionCall.id ?? `gemini_${exchanges.length}_${index}`,
          part.functionCall.name,
          part.functionCall.args ?? {},
        );
      else if (typeof part.text === "string" && !part.thought)
        text += part.text;
      else if (!part.thought) throw invalid();
    }
  } else {
    const choice = json.choices?.[0],
      message = choice?.message;
    if (
      !obj(message) ||
      ![undefined, "stop", "tool_calls"].includes(choice.finish_reason) ||
      (message.content !== null &&
        message.content !== undefined &&
        typeof message.content !== "string")
    )
      throw invalid();
    text = message.content ?? "";
    native = { ...message, role: "assistant" };
    if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls))
      throw invalid();
    for (const call of message.tool_calls ?? []) {
      if (call.type !== "function" || !obj(call.function)) throw invalid();
      add(call.id, call.function.name, call.function.arguments);
    }
  }
  if (text.length > 200000 || (!text.trim() && !calls.length)) throw invalid();
  signal.throwIfAborted();
  if (text) onChunk(text);
  return { text, calls, native };
}
