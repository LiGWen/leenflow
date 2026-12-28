import { validatePolicy } from '../shared/routing';
import { isIP } from "node:net";
import { promptLimit } from "../shared/templates";
import {
  LOCALES,
  THEMES,
  type ProviderInput,
  type Settings,
  type TaskInput,
} from "../shared/types";

export function isLoopbackUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return (
      host === "localhost" ||
      host === "::1" ||
      (isIP(host) === 4 && host.startsWith("127."))
    );
  } catch {
    return false;
  }
}

export function validateBaseUrl(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 2048)
    throw new Error("请输入有效的服务地址。");
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("服务地址格式不正确。");
  }
  if (url.username || url.password || url.search || url.hash)
    throw new Error("服务地址不能包含用户名、密码、查询参数或片段。");
  if (
    url.protocol !== "https:" &&
    !(url.protocol === "http:" && isLoopbackUrl(url.href))
  ) {
    throw new Error("远程服务必须使用 HTTPS；HTTP 仅用于本机回环地址。");
  }
  return url.href.replace(/\/+$/, "");
}

export function text(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Error(`${label}不能为空，且不能超过 ${max} 个字符。`);
  return value.trim();
}

export function validateProvider(value: ProviderInput): ProviderInput {
  if (!value || typeof value !== "object") throw new Error("模型配置无效。");
  if (!["openai-compatible", "anthropic", "gemini"].includes(value.kind))
    throw new Error("暂不支持这个接口类型。");
  if (typeof value.enabled !== "boolean") throw new Error("启用状态无效。");
  if (
    value.apiKey !== undefined &&
    (typeof value.apiKey !== "string" ||
      value.apiKey.length > 8192 ||
      /[\r\n]/.test(value.apiKey))
  )
    throw new Error("API Key 格式无效。");
  if (value.clearApiKey !== undefined && typeof value.clearApiKey !== "boolean")
    throw new Error("密钥清除选项无效。");
  return {
    id: value.id === undefined ? undefined : text(value.id, "配置 ID", 100),
    name: text(value.name, "连接名称", 80),
    kind: value.kind,
    baseUrl: validateBaseUrl(value.baseUrl),
    model: text(value.model, "模型名称", 200),
    apiKey: value.apiKey?.trim(),
    clearApiKey: value.clearApiKey,
    enabled: value.enabled,
  };
}

export function validateSettings(value: Partial<Settings>): Partial<Settings> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("设置无效。");
  const result: Partial<Settings> = {};
  if(value.policy!==undefined) result.policy=validatePolicy(value.policy);
  if (value.executionMode !== undefined) {
    if (value.executionMode !== "auto" && value.executionMode !== "confirm")
      throw new Error("执行模式无效。");
    result.executionMode = value.executionMode;
  }
  for (const key of ["localOnly", "persistHistory"] as const) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== "boolean") throw new Error("设置值无效。");
      result[key] = value[key];
    }
  }
  if (value.preferredProviderId !== undefined) {
    if (
      typeof value.preferredProviderId !== "string" ||
      value.preferredProviderId.length > 100
    )
      throw new Error("默认模型无效。");
    result.preferredProviderId = value.preferredProviderId;
  }
  for (const key of ["locale", "theme"] as const) {
    if (value[key] !== undefined) {
      const choices: readonly string[] = key === "locale" ? LOCALES : THEMES;
      if (typeof value[key] !== "string" || !choices.includes(value[key]!))
        throw new Error(`${key} 设置无效。`);
      (result as Record<string, unknown>)[key] = value[key];
    }
  }
  if (value.backgroundImage !== undefined) {
    if (
      typeof value.backgroundImage !== "string" ||
      value.backgroundImage.length > 8_000_000 ||
      (value.backgroundImage !== "" &&
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          value.backgroundImage,
        ))
    )
      throw new Error("背景图片格式无效。");
    result.backgroundImage = value.backgroundImage;
  }
  return result;
}

export function validateTaskInput(value: TaskInput): TaskInput {
  if (typeof value !== "object" || !value || Array.isArray(value))
    throw new Error("任务参数无效。");
  if (value.mode !== "auto" && value.mode !== "confirm")
    throw new Error("执行模式无效。");
  if (
    typeof value.localOnly !== "boolean" ||
    typeof value.preferredProviderId !== "string"
  )
    throw new Error("任务设置无效。");
  if (value.preferredProviderId.length > 100) throw new Error("模型 ID 过长。");
  if (
    value.locale !== undefined &&
    !(LOCALES as readonly string[]).includes(value.locale)
  )
    throw new Error("语言无效。");
  if (
    value.pluginIds !== undefined &&
    (!Array.isArray(value.pluginIds) ||
      value.pluginIds.length > 8 ||
      value.pluginIds.some(
        (id) => typeof id !== "string" || !id.trim() || id.length > 100,
      ) ||
      new Set(value.pluginIds).size !== value.pluginIds.length)
  )
    throw new Error("插件选择无效，最多选择 8 个不同插件。");
  return {
    pluginIds: value.pluginIds ? [...value.pluginIds] : [],
    workspaceId:
      value.workspaceId === undefined
        ? undefined
        : text(value.workspaceId, "工作空间", 100),
    projectId:
      value.projectId === undefined || value.projectId === ""
        ? undefined
        : text(value.projectId, "项目", 100),
    locale: value.locale,
    prompt: text(value.prompt, "任务内容", promptLimit),
    mode: value.mode,
    localOnly: value.localOnly,
    preferredProviderId: value.preferredProviderId,
  };
}
