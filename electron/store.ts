import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type {
  AgentTask,
  Provider,
  ProviderInput,
  Settings,
} from "../shared/types";
import {
  isLoopbackUrl,
  validateProvider,
  validateSettings,
} from "./validation";

interface StoredProvider extends Provider {
  encryptedKey?: string;
}
interface StoreData {
  version: 1;
  providers: StoredProvider[];
  settings: Settings;
  tasks: AgentTask[];
}
export interface SecretStorage {
  available(): boolean;
  encrypt(value: string): string;
  decrypt(value: string): string;
}
const defaults: Settings = {
  executionMode: "confirm",
  localOnly: false,
  preferredProviderId: "",
  persistHistory: false,
};

export class AppStore {
  private data: StoreData;
  private file: string;
  constructor(
    private directory: string,
    private secrets: SecretStorage,
  ) {
    mkdirSync(directory, { recursive: true });
    this.file = join(directory, "leenflow.json");
    this.data = {
      version: 1,
      providers: [],
      settings: { ...defaults },
      tasks: [],
    };
    if (existsSync(this.file)) {
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as StoreData;
        if (
          parsed.version !== 1 ||
          !Array.isArray(parsed.providers) ||
          !Array.isArray(parsed.tasks)
        )
          throw new Error("配置结构无效");
        this.data = parsed;
        this.data.settings = {
          ...defaults,
          ...validateSettings(parsed.settings),
        };
        this.data.providers = parsed.providers.map((p) => {
          const clean = validateProvider(p);
          return {
            id: p.id,
            name: clean.name,
            kind: clean.kind,
            baseUrl: clean.baseUrl,
            model: clean.model,
            enabled: clean.enabled,
            local: isLoopbackUrl(clean.baseUrl),
            hasApiKey: Boolean(p.encryptedKey),
            encryptedKey: p.encryptedKey,
          };
        });
        this.data.tasks = this.data.settings.persistHistory
          ? parsed.tasks.slice(0, 100).map((task) => {
              if (["running", "awaiting-approval"].includes(task.status)) {
                task.status = "cancelled";
                task.error =
                  "上次退出时任务未完成，未自动重发请求。请创建新任务重试。";
                for (const step of task.steps)
                  if (!["completed", "failed"].includes(step.status))
                    step.status = "cancelled";
              }
              return task;
            })
          : [];
      } catch {
        // Never silently overwrite damaged settings or stored credentials.
        throw new Error(
          `配置文件无法读取，请先备份并移走 ${this.file} 后重新启动。`,
        );
      }
    }
  }
  secureStorageAvailable(): boolean {
    return this.secrets.available();
  }
  private persist(): void {
    const temp = join(this.directory, "leenflow.json.tmp");
    const disk = {
      ...this.data,
      tasks: this.data.settings.persistHistory ? this.data.tasks : [],
    };
    writeFileSync(temp, JSON.stringify(disk, null, 2), {
      encoding: "utf8",
      mode: 0o600,
      flush: true,
    });
    renameSync(temp, this.file);
  }
  providers(): Provider[] {
    return this.data.providers.map(
      ({ encryptedKey: _secret, ...provider }) => ({ ...provider }),
    );
  }
  provider(id: string): Provider {
    const provider = this.providers().find((item) => item.id === id);
    if (!provider) throw new Error("连接不存在，请重新选择模型。");
    return provider;
  }
  apiKey(id: string): string {
    const provider = this.data.providers.find((item) => item.id === id);
    if (!provider) throw new Error("连接不存在。");
    if (!provider.encryptedKey) return "";
    try {
      return this.secrets.decrypt(provider.encryptedKey);
    } catch {
      throw new Error("无法解密 API Key，请在当前系统账户下重新保存密钥。");
    }
  }
  saveProvider(raw: ProviderInput): Provider {
    const input = validateProvider(raw);
    const previous = input.id
      ? this.data.providers.find((p) => p.id === input.id)
      : undefined;
    if (input.id && !previous) throw new Error("要编辑的连接不存在。");
    if (!previous && this.data.providers.length >= 100)
      throw new Error("最多保存 100 个模型连接。");
    if (
      previous?.encryptedKey &&
      new URL(previous.baseUrl).origin !== new URL(input.baseUrl).origin &&
      !input.apiKey &&
      !input.clearApiKey
    ) {
      throw new Error(
        "服务地址的接收方已改变，请重新输入 API Key，或明确清除原密钥，防止将旧密钥发送给另一服务。",
      );
    }
    let encryptedKey = input.clearApiKey ? undefined : previous?.encryptedKey;
    if (input.apiKey) {
      if (!this.secrets.available())
        throw new Error(
          "系统安全存储不可用，无法保存 API Key。请先修复系统凭据存储。",
        );
      encryptedKey = this.secrets.encrypt(input.apiKey);
    }
    const provider: StoredProvider = {
      id: previous?.id ?? randomUUID(),
      name: input.name,
      kind: input.kind,
      baseUrl: input.baseUrl,
      model: input.model,
      enabled: input.enabled,
      local: isLoopbackUrl(input.baseUrl),
      hasApiKey: Boolean(encryptedKey),
      encryptedKey,
    };
    this.data.providers = previous
      ? this.data.providers.map((p) => (p.id === provider.id ? provider : p))
      : [...this.data.providers, provider];
    this.persist();
    const { encryptedKey: _secret, ...publicProvider } = provider;
    return publicProvider;
  }
  deleteProvider(id: string): void {
    this.data.providers = this.data.providers.filter((p) => p.id !== id);
    if (this.data.settings.preferredProviderId === id)
      this.data.settings.preferredProviderId = "";
    this.persist();
  }
  settings(): Settings {
    return { ...this.data.settings };
  }
  updateSettings(patch: Partial<Settings>): Settings {
    const validated = validateSettings(patch);
    if (
      validated.preferredProviderId &&
      !this.data.providers.some((p) => p.id === validated.preferredProviderId)
    )
      throw new Error("默认连接不存在。");
    this.data.settings = { ...this.data.settings, ...validated };
    this.persist();
    return this.settings();
  }
  tasks(): AgentTask[] {
    return structuredClone(this.data.tasks);
  }
  task(id: string): AgentTask {
    const task = this.data.tasks.find((item) => item.id === id);
    if (!task) throw new Error("任务不存在。");
    return structuredClone(task);
  }
  saveTask(task: AgentTask): void {
    const index = this.data.tasks.findIndex((item) => item.id === task.id);
    if (index >= 0) this.data.tasks[index] = structuredClone(task);
    else this.data.tasks.unshift(structuredClone(task));
    // Keep active tasks even when completed history exceeds its limit.
    const active = this.data.tasks.filter((t) =>
      ["ready", "running", "awaiting-approval"].includes(t.status),
    );
    const finished = this.data.tasks.filter(
      (t) => !["ready", "running", "awaiting-approval"].includes(t.status),
    );
    this.data.tasks = [...active, ...finished.slice(0, 100)].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    this.persist();
  }
  deleteTask(id: string): void {
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    this.persist();
  }
}
