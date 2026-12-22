import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type {
  Plugin,
  PluginInput,
  PluginSnapshot,
  McpPlugin,
  SkillPlugin,
  McpTool,
} from "../shared/plugins";
import type { SecretStorage } from "./store";
import type { Fetcher } from "./providers";
import { isLoopbackUrl, text, validateBaseUrl } from "./validation";
import { McpClient } from "./mcp";
type Stored = Plugin & { encryptedToken?: string };
const obj = (v: unknown): v is Record<string, any> =>
  !!v && typeof v === "object" && !Array.isArray(v);
// A deliberately small, fail-closed JSON Schema subset. Unsupported keywords cannot silently authorize arguments.
const allowedSchema = new Set([
  "type",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "enum",
  "description",
  "title",
  "default",
  "minimum",
  "maximum",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
]);
function schemaCheck(
  schema: unknown,
  depth = 0,
): asserts schema is Record<string, any> {
  if (
    !obj(schema) ||
    depth > 8 ||
    Object.keys(schema).some((k) => !allowedSchema.has(k)) ||
    ![
      "object",
      "array",
      "string",
      "number",
      "integer",
      "boolean",
      "null",
    ].includes(schema.type)
  )
    throw new Error("工具参数 Schema 超出当前支持范围。");
  if (schema.properties !== undefined) {
    if (!obj(schema.properties) || Object.keys(schema.properties).length > 64)
      throw new Error("工具参数结构无效。");
    for (const item of Object.values(schema.properties))
      schemaCheck(item, depth + 1);
  }
  if (
    schema.required !== undefined &&
    (!Array.isArray(schema.required) ||
      schema.required.some(
        (v: unknown) =>
          typeof v !== "string" || !Object.hasOwn(schema.properties ?? {}, v),
      ))
  )
    throw new Error("工具必填参数无效。");
  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties !== "boolean"
  )
    throw new Error("暂不支持动态参数Schema。");
  if (schema.type === "array") {
    if (!schema.items) throw new Error("数组参数须声明items。");
    schemaCheck(schema.items, depth + 1);
  }
  if (
    schema.enum !== undefined &&
    (!Array.isArray(schema.enum) ||
      !schema.enum.length ||
      schema.enum.length > 100)
  )
    throw new Error("工具枚举无效。");
  for (const k of [
    "minimum",
    "maximum",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
  ])
    if (
      schema[k] !== undefined &&
      (typeof schema[k] !== "number" || !Number.isFinite(schema[k]))
    )
      throw new Error("工具参数边界无效。");
}
function safeJson(value: unknown, depth = 0): void {
  if (depth > 10) throw new Error("工具参数嵌套过深。");
  if (Array.isArray(value)) {
    for (const item of value) safeJson(item, depth + 1);
  } else if (obj(value)) {
    if (
      Object.keys(value).some((key) =>
        ["__proto__", "constructor", "prototype"].includes(key),
      )
    )
      throw new Error("工具参数包含不安全字段。");
    for (const item of Object.values(value)) safeJson(item, depth + 1);
  } else if (
    !["string", "number", "boolean"].includes(typeof value) &&
    value !== null
  )
    throw new Error("工具参数必须为JSON值。");
}
export function validateToolArguments(
  schema: Record<string, any>,
  value: unknown,
  depth = 0,
): void {
  if (depth === 0) safeJson(value);
  if (depth > 10) throw new Error("工具参数嵌套过深。");
  const bad = () => {
    throw new Error("工具参数不符合已授权的Schema。");
  };
  if (
    obj(value) &&
    Object.keys(value).some((key) =>
      ["__proto__", "constructor", "prototype"].includes(key),
    )
  )
    bad();
  if (
    schema.enum &&
    !schema.enum.some(
      (v: unknown) => JSON.stringify(v) === JSON.stringify(value),
    )
  )
    bad();
  switch (schema.type) {
    case "object":
      if (!obj(value)) return bad();
      if ((schema.required ?? []).some((k: string) => !Object.hasOwn(value, k)))
        bad();
      for (const [k, v] of Object.entries(value)) {
        if (Object.hasOwn(schema.properties ?? {}, k))
          validateToolArguments(schema.properties[k], v, depth + 1);
        else if (schema.additionalProperties === false) bad();
      }
      break;
    case "array":
      if (
        !Array.isArray(value) ||
        value.length > (schema.maxItems ?? 1000) ||
        value.length < (schema.minItems ?? 0)
      )
        return bad();
      for (const v of value) validateToolArguments(schema.items, v, depth + 1);
      break;
    case "string":
      if (
        typeof value !== "string" ||
        value.length > (schema.maxLength ?? 32000) ||
        value.length < (schema.minLength ?? 0)
      )
        bad();
      break;
    case "number":
    case "integer":
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (schema.type === "integer" && !Number.isInteger(value)) ||
        value < (schema.minimum ?? -Infinity) ||
        value > (schema.maximum ?? Infinity)
      )
        bad();
      break;
    case "boolean":
      if (typeof value !== "boolean") bad();
      break;
    case "null":
      if (value !== null) bad();
      break;
    default:
      bad();
  }
}
function skill(name: string, content: string): SkillPlugin {
  if (
    typeof content !== "string" ||
    Buffer.byteLength(content, "utf8") > 65536 ||
    !content.trim() ||
    content.includes("\0")
  )
    throw new Error("技能必须为非空 UTF-8 Markdown，最大 64 KB。");
  let description = "";
  const front = content
    .replace(/^\uFEFF/, "")
    .match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (front) {
    const field = (key: string) =>
      front[1]
        .match(new RegExp(`^${key}:\\s*([^\\r\\n]+)$`, "m"))?.[1]
        ?.trim()
        .replace(/^['"]|['"]$/g, "");
    name = field("name") ?? name.replace(/\.md$/i, "");
    description = field("description") ?? "";
    if (["|", ">", "|-", ">-"].includes(description)) description = "";
  }
  return {
    id: randomUUID(),
    kind: "skill",
    name: text(name, "技能名称", 80),
    description: description.slice(0, 1000),
    content,
    enabled: false,
    revision: 1,
  };
}
export class PluginManager {
  private data: Stored[] = [];
  private file: string;
  private clients = new Map<string, { revision: number; client: McpClient }>();
  constructor(
    directory: string,
    private secrets: SecretStorage,
    private fetcher: Fetcher = fetch,
  ) {
    mkdirSync(directory, { recursive: true });
    this.file = join(directory, "plugins.json");
    if (existsSync(this.file)) {
      try {
        const raw = JSON.parse(readFileSync(this.file, "utf8"));
        if (
          raw.version !== 1 ||
          !Array.isArray(raw.plugins) ||
          raw.plugins.length > 100
        )
          throw new Error();
        this.data = raw.plugins.map((p: Stored) => {
          text(p.id, "插件ID", 100);
          text(p.name, "插件名称", 80);
          if (
            typeof p.enabled !== "boolean" ||
            !Number.isSafeInteger(p.revision) ||
            p.revision < 1
          )
            throw new Error();
          if (p.kind === "skill") {
            skill(p.name, p.content);
            return { ...p };
          }
          if (p.kind !== "mcp" || !Array.isArray(p.tools)) throw new Error();
          validateBaseUrl(p.url);
          this.checkTools(p.tools);
          return { ...p, hasToken: Boolean(p.encryptedToken) };
        });
        if (new Set(this.data.map((p) => p.id)).size !== this.data.length)
          throw new Error();
      } catch {
        throw new Error(
          "插件配置无法读取，请先备份 plugins.json 并检查，未自动覆盖。",
        );
      }
    } else {
      this.data = [
        skill(
          "清晰写作",
          "先确认受众和目的，给出简明结构与可直接使用的正文。区分事实与建议，不虚构来源。",
        ),
        skill(
          "审慎分析",
          "区分已知事实、假设和缺失信息。说明证据、比较标准与不确定性；精确计算应使用已授权工具复核。",
        ),
      ];
      this.persist();
    }
  }
  private persist(): void {
    const temp = `${this.file}.tmp`;
    writeFileSync(
      temp,
      JSON.stringify({ version: 1, plugins: this.data }, null, 2),
      { mode: 0o600, flush: true },
    );
    renameSync(temp, this.file);
  }
  list(): Plugin[] {
    return structuredClone(
      this.data.map(({ encryptedToken: _secret, ...p }) => p),
    );
  }
  private get(id: string): Stored {
    const p = this.data.find((p) => p.id === id);
    if (!p) throw new Error("插件不存在。");
    return p;
  }
  private replace(p: Stored): Plugin {
    this.data = this.data.map((old) => (old.id === p.id ? p : old));
    this.clients.delete(p.id);
    this.persist();
    return this.list().find((old) => old.id === p.id)!;
  }
  saveMcp(input: PluginInput): Plugin {
    if (
      !obj(input) ||
      typeof input.enabled !== "boolean" ||
      (input.clearToken !== undefined && typeof input.clearToken !== "boolean")
    )
      throw new Error("插件配置无效。");
    const url = validateBaseUrl(input.url),
      name = text(input.name, "插件名称", 80);
    if (
      input.token !== undefined &&
      (typeof input.token !== "string" ||
        input.token.length > 8192 ||
        /[\r\n\x00-\x1f]/.test(input.token))
    )
      throw new Error("Token 格式无效。");
    const old = input.id ? this.get(text(input.id, "插件ID", 100)) : undefined;
    if (old && old.kind !== "mcp") throw new Error("插件类型不可修改。");
    if (
      old?.encryptedToken &&
      old.kind === "mcp" &&
      old.url !== url &&
      !input.token &&
      !input.clearToken
    )
      throw new Error("接收地址已改变，请重新输入或清除旧Token。");
    let encryptedToken = input.clearToken ? undefined : old?.encryptedToken;
    if (input.token?.trim()) {
      if (!this.secrets.available())
        throw new Error("系统安全存储不可用，拒绝保存Token。");
      encryptedToken = this.secrets.encrypt(input.token.trim());
    }
    const p: Stored = {
      id: old?.id ?? randomUUID(),
      kind: "mcp",
      name,
      url,
      enabled: input.enabled,
      hasToken: Boolean(encryptedToken),
      encryptedToken,
      tools: [],
      revision: (old?.revision ?? 0) + 1,
    };
    if (!old) {
      if (this.data.length >= 100) throw new Error("最多100个插件。");
      this.data.push(p);
      this.persist();
      return this.list().find((item) => item.id === p.id)!;
    }
    return this.replace(p);
  }
  delete(id: string): void {
    this.get(id);
    this.data = this.data.filter((p) => p.id !== id);
    this.clients.delete(id);
    this.persist();
  }
  setEnabled(id: string, enabled: boolean): Plugin {
    if (typeof enabled !== "boolean") throw new Error("启用状态无效。");
    const p = this.get(id);
    return this.replace({ ...p, enabled, revision: p.revision + 1 });
  }
  importSkill(name: string, content: string): Plugin {
    if (this.data.length >= 100) throw new Error("最多100个插件。");
    const p = skill(name, content);
    this.data.push(p);
    this.persist();
    return structuredClone(p);
  }
  private checkTools(tools: McpTool[]): void {
    if (
      tools.length > 64 ||
      new Set(tools.map((t) => t.name)).size !== tools.length
    )
      throw new Error("工具数量或名称无效。");
    for (const t of tools) {
      if (
        !/^[a-zA-Z0-9_.-]{1,64}$/.test(t.name) ||
        typeof t.description !== "string" ||
        t.description.length > 4000 ||
        JSON.stringify(t.inputSchema).length > 16000
      )
        throw new Error("工具声明无效。");
      schemaCheck(t.inputSchema);
      if (t.inputSchema.type !== "object")
        throw new Error("工具根参数必须是对象。");
    }
  }
  private token(p: Stored): string {
    try {
      return p.encryptedToken ? this.secrets.decrypt(p.encryptedToken) : "";
    } catch {
      throw new Error("无法解密插件Token，请重新保存。");
    }
  }
  async refresh(
    id: string,
    signal = new AbortController().signal,
  ): Promise<Plugin> {
    const p = this.get(id);
    if (p.kind !== "mcp") throw new Error("技能不需要网络连接。");
    const client = new McpClient(p.url, this.token(p), this.fetcher);
    const refreshSignal = AbortSignal.any([
      signal,
      AbortSignal.timeout(60_000),
    ]);
    await client.initialize(refreshSignal);
    const tools = await client.tools(refreshSignal);
    this.checkTools(tools);
    signal.throwIfAborted();
    if (this.get(id).revision !== p.revision)
      throw new Error("连接期间插件已改变，请重试。");
    const result = this.replace({ ...p, tools, revision: p.revision + 1 });
    this.clients.set(id, { revision: result.revision, client });
    return result;
  }
  private selected(snapshots: PluginSnapshot[], localOnly: boolean): Plugin[] {
    if (!Array.isArray(snapshots) || snapshots.length > 8)
      throw new Error("插件授权无效。");
    return snapshots.map((snap) => {
      const p = this.get(snap.id);
      if (!p.enabled || p.revision !== snap.revision)
        throw new Error("插件已改变或禁用，请重新授权。");
      if (localOnly && p.kind === "mcp" && !isLoopbackUrl(p.url))
        throw new Error("仅本机模式禁止云端MCP。");
      const { encryptedToken: _token, ...publicPlugin } = p;
      return publicPlugin;
    });
  }
  snapshot(ids: string[], localOnly: boolean): PluginSnapshot[] {
    if (
      !Array.isArray(ids) ||
      ids.length > 8 ||
      new Set(ids).size !== ids.length
    )
      throw new Error("最多选择8个不同插件。");
    const snaps = ids.map((id) => ({ id, revision: this.get(id).revision }));
    const selected = this.selected(snaps, localOnly);
    if (selected.some((p) => p.kind === "mcp" && !p.tools.length))
      throw new Error("请先连接插件并获取工具清单。");
    if (
      selected.reduce(
        (n, p) => n + (p.kind === "skill" ? p.content.length : 0),
        0,
      ) > 131072 ||
      selected.reduce(
        (n, p) => n + (p.kind === "mcp" ? p.tools.length : 0),
        0,
      ) > 64
    )
      throw new Error("所选技能或工具合计过多。");
    return snaps;
  }
  skills(snapshots: PluginSnapshot[]): SkillPlugin[] {
    return this.selected(snapshots, false).filter(
      (p): p is SkillPlugin => p.kind === "skill",
    );
  }
  tools(
    snapshots: PluginSnapshot[],
    localOnly: boolean,
  ): { pluginId: string; pluginName: string; tool: McpTool }[] {
    return this.selected(snapshots, localOnly).flatMap((p) =>
      p.kind === "mcp"
        ? p.tools.map((tool) => ({
            pluginId: p.id,
            pluginName: p.name,
            tool: structuredClone(tool),
          }))
        : [],
    );
  }
  async call(
    snapshots: PluginSnapshot[],
    pluginId: string,
    name: string,
    args: Record<string, unknown>,
    localOnly: boolean,
    signal: AbortSignal,
  ): Promise<string> {
    const p = this.selected(snapshots, localOnly).find(
      (p) => p.id === pluginId,
    );
    if (!p || p.kind !== "mcp") throw new Error("未授权插件。");
    const tool = p.tools.find((t) => t.name === name);
    if (!tool || !obj(args) || JSON.stringify(args).length > 32768)
      throw new Error("工具或参数未获授权。");
    validateToolArguments(tool.inputSchema, args);
    let connection = this.clients.get(p.id);
    if (!connection || connection.revision !== p.revision) {
      const client = new McpClient(
        p.url,
        this.token(this.get(p.id)),
        this.fetcher,
      );
      await client.initialize(signal);
      connection = { revision: p.revision, client };
      this.selected(snapshots, localOnly);
      this.clients.set(p.id, connection);
    }
    signal.throwIfAborted();
    this.selected(snapshots, localOnly);
    return connection.client.call(name, args, signal);
  }
}
