import type { ConnectionResult, Provider } from "../shared/types";

export type Fetcher = typeof fetch;
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}
const MAX_RESPONSE = 2_000_000;

export function endpoint(provider: Provider, path: string): string {
  const base = provider.baseUrl.replace(/\/+$/, "");
  // Preserve custom API roots (for example /api/paas/v4); only append a
  // conventional version to a bare origin. Users can supply exact API roots.
  const hasPath = new URL(base).pathname !== "/";
  if (provider.kind === "gemini")
    return `${hasPath ? base : `${base}/v1beta`}/${path}`;
  return `${hasPath ? base : `${base}/v1`}/${path}`;
}

function headers(provider: Provider, key: string): Record<string, string> {
  if (!provider.local && !key)
    throw new Error(
      "此云端连接尚未配置 API Key，请先在“模型与连接”中保存密钥。",
    );
  const result: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.kind === "anthropic") {
    result["anthropic-version"] = "2023-06-01";
    if (key) result["x-api-key"] = key;
  } else if (provider.kind === "gemini") {
    if (key) result["x-goog-api-key"] = key;
  } else if (key) result.Authorization = `Bearer ${key}`;
  return result;
}

async function checkResponse(response: Response): Promise<void> {
  if (response.ok) return;
  await response.body?.cancel();
  const statuses: Record<number, string> = {
    400: "请求参数或模型名称不被服务支持",
    401: "API Key 无效或已过期",
    403: "账户权限、地区或模型访问受限",
    404: "服务地址或模型不存在，请检查 API 地址和模型名称",
    429: "请求频率过高或账户额度不足",
  };
  throw new Error(
    `连接返回 HTTP ${response.status}：${statuses[response.status] ?? "模型服务暂时不可用，请稍后重试"}。`,
  );
}

async function limitedText(
  response: Response,
  maximum = MAX_RESPONSE,
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("服务返回了空响应。");
  const decoder = new TextDecoder();
  let output = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
      if (output.length > maximum)
        throw new Error("服务返回内容超出安全长度限制。");
    }
    return output + decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function testConnection(
  provider: Provider,
  key: string,
  fetcher: Fetcher = fetch,
): Promise<ConnectionResult> {
  const url = endpoint(provider, "models");
  const response = await fetcher(url, {
    headers: headers(provider, key),
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  await checkResponse(response);
  let json: { data?: { id: string }[]; models?: { name: string }[] };
  try {
    json = JSON.parse(await limitedText(response));
  } catch {
    throw new Error(
      "模型列表不是有效 JSON，请检查是否填入了网页地址而非 API 地址。",
    );
  }
  const models =
    provider.kind === "gemini"
      ? json.models?.map((m) => m.name.replace(/^models\//, ""))
      : json.data?.map((m) => m.id);
  if (!Array.isArray(models) || !models.every((m) => typeof m === "string"))
    throw new Error(
      "模型列表格式不受支持。部分服务不提供模型列表，可核对配置后直接执行任务。",
    );
  const found = models.includes(provider.model);
  return {
    ok: true,
    models: models.slice(0, 300),
    message: found
      ? "连接成功，已在服务列表中找到该模型。"
      : "连接成功，但列表中未找到所填模型；请核对名称或模型访问权限。",
  };
}

export function parseSSEEvent(raw: string): string | null {
  const data = raw
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  return !data || data === "[DONE]" ? null : data;
}

import {updateMeter, type Meter} from '../shared/usage';
function extractChunk(provider: Provider, payload: string, meter?:Meter): string {
  let json: any;
  try {
    json = JSON.parse(payload);
  } catch {
    throw new Error("模型流式响应格式异常，请确认该服务兼容所选 API。");
  }
  if(meter)updateMeter(meter,provider.kind,json);
  if (json.error || json.type === "error")
    throw new Error(
      "模型服务在生成过程中报告错误，请检查模型权限、余额或服务状态。",
    );
  if (provider.kind === "anthropic") {
    if (
      json.type === "message_delta" &&
      json.delta?.stop_reason === "max_tokens"
    )
      throw new Error(
        "输出达到模型令牌上限，结果可能不完整。请缩小任务范围后重试。",
      );
    return json.type === "content_block_delta" &&
      json.delta?.type === "text_delta"
      ? String(json.delta.text ?? "")
      : "";
  }
  if (provider.kind === "gemini") {
    if (
      json.candidates?.some(
        (candidate: any) => candidate.finishReason === "MAX_TOKENS",
      )
    )
      throw new Error(
        "输出达到模型令牌上限，结果可能不完整。请缩小任务范围后重试。",
      );
    if (
      json.promptFeedback?.blockReason ||
      json.candidates?.some((candidate: any) =>
        ["SAFETY", "RECITATION", "PROHIBITED_CONTENT"].includes(
          candidate.finishReason,
        ),
      )
    )
      throw new Error("请求或输出被模型服务的内容规则拦截。");
    return (json.candidates?.[0]?.content?.parts ?? [])
      .filter((part: any) => !part.thought)
      .map((part: any) => (typeof part.text === "string" ? part.text : ""))
      .join("");
  }
  const choice = json.choices?.[0];
  if (choice?.finish_reason === "length")
    throw new Error(
      "输出达到模型令牌上限，结果可能不完整。请缩小任务范围后重试。",
    );
  if (choice?.finish_reason === "content_filter")
    throw new Error("输出被模型服务的内容规则拦截。");
  return typeof choice?.delta?.content === "string" ? choice.delta.content : "";
}

export async function streamCompletion(
  provider: Provider,
  key: string,
  messages: ChatMessage[],
  signal: AbortSignal,
  onChunk: (text: string) => void,
  fetcher: Fetcher = fetch,
  meter?:Meter,
): Promise<string> {
  let url: string;
  let body: object;
  if (provider.kind === "anthropic") {
    url = endpoint(provider, "messages");
    body = {
      model: provider.model,
      max_tokens: 4096,
      stream: true,
      system: messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n"),
      messages: messages.filter((m) => m.role !== "system"),
    };
  } else if (provider.kind === "gemini") {
    url =
      endpoint(
        provider,
        `models/${encodeURIComponent(provider.model.replace(/^models\//, ""))}:streamGenerateContent`,
      ) + "?alt=sse";
    body = {
      systemInstruction: {
        parts: messages
          .filter((m) => m.role === "system")
          .map((m) => ({ text: m.content })),
      },
      contents: messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
      generationConfig: { maxOutputTokens: 4096 },
    };
  } else {
    url = endpoint(provider, "chat/completions");
    body = { model: provider.model, stream: true, messages,
      ...(new URL(provider.baseUrl).hostname==='api.openai.com'?{stream_options:{include_usage:true}}:{}) };
  }
  const response = await fetcher(url, {
    method: "POST",
    headers: headers(provider, key),
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
    redirect: "error",
  });
  await checkResponse(response);
  if (!response.headers.get("content-type")?.includes("text/event-stream")) {
    await response.body?.cancel();
    throw new Error(
      "此服务未返回 SSE 流式响应，请检查接口类型及流式生成支持。",
    );
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("模型返回了空响应。");
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";
  const processEvent = (event: string) => {
    const data = parseSSEEvent(event);
    if (data === null) return;
    const chunk = extractChunk(provider, data, meter);
    if (output.length + chunk.length > 200000)
      throw new Error("本次输出达到 20 万字符限制，已停止生成。");
    output += chunk;
    if (chunk) onChunk(chunk);
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Normalize after joining chunks, including CRLF split across transport frames.
      buffer = buffer.replace(/\r\n/g, "\n");
      if (buffer.length > MAX_RESPONSE)
        throw new Error("模型响应事件过大，已停止读取。");
      let end: number;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        processEvent(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) processEvent(buffer);
    if (!output.trim())
      throw new Error(
        "模型未返回文本内容，可能只输出了内部推理或该模型不支持文本响应。",
      );
    return output;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
