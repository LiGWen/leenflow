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
  Workspace,
  Project,
  TaskInput,
  PromptTemplate,
  TemplateInput,
} from "../shared/types";
import { readPeriods, reservePeriod, settlePeriod, type PeriodEntry } from './period-budget';
import {charge, type Meter} from '../shared/usage';
import { retainTasks } from "../shared/retention";
import { fields, promptLimit } from "../shared/templates";
import {
  isLoopbackUrl,
  validateProvider,
  validateSettings,
  text,
} from "./validation";

interface StoredProvider extends Provider {
  encryptedKey?: string;
}
interface StoreData {
  version: 2;
  workspaces: Workspace[];
  projects: Project[];
  providers: StoredProvider[];
  settings: Settings;
  tasks: AgentTask[];
  periods?: PeriodEntry[];
  templates: PromptTemplate[];
  agentRules?: (import('../shared/types').AgentRule & import('../shared/types').AgentProject & {revision:string})[];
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
  locale: "zh-CN",
  theme: "default",
  backgroundImage: "",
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
      version: 2,
      workspaces: [
        {
          id: "default",
          name: "Personal",
          createdAt: new Date().toISOString(),
        },
      ],
      projects: [],
      providers: [],
      settings: { ...defaults },
      tasks: [],
      templates: [],
    };
    if (existsSync(this.file)) {
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as StoreData;
        if (
          ![1, 2].includes(Number(parsed.version)) ||
          !Array.isArray(parsed.providers) ||
          !Array.isArray(parsed.tasks)
        )
          throw new Error("配置结构无效");
        const defaultWorkspaces = this.data.workspaces;
        this.data = {
          ...parsed,
          version: 2,
          workspaces: parsed.workspaces ?? defaultWorkspaces,
          projects: parsed.projects ?? [],
        };
        if (
          !Array.isArray(this.data.workspaces) ||
          !this.data.workspaces.length ||
          !Array.isArray(this.data.projects)
        )
          throw new Error("工作空间数据无效");
        this.data.workspaces.forEach((w) => {
          text(w.id, "工作空间 ID", 100);
          text(w.name, "工作空间名称", 80);
        });
        this.data.projects.forEach((p) => {
          text(p.id, "项目 ID", 100);
          text(p.name, "项目名称", 80);
          if (!this.data.workspaces.some((w) => w.id === p.workspaceId))
            throw new Error("项目归属无效");
        });
        if (
          this.data.workspaces.length > 50 ||
          this.data.projects.length > 300 ||
          new Set(this.data.workspaces.map((w) => w.id)).size !==
            this.data.workspaces.length ||
          new Set(this.data.projects.map((p) => p.id)).size !==
            this.data.projects.length
        )
          throw new Error("工作空间或项目重复或超出限制");
        this.data.periods = readPeriods(parsed.periods);
        const saved = parsed.templates ?? [];
        if (
          !Array.isArray(saved) ||
          saved.length > 100 ||
          new Set(saved.map((t) => t.id)).size !== saved.length
        )
          throw new Error("模板列表无效");
        this.data.templates = saved.map((t) =>
          this.cleanTemplate(t, text(t.id, "模板 ID", 100)),
        );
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
          ? retainTasks(parsed.tasks, true).map((task) => {
              task.workspaceId ??= this.data.workspaces[0].id;
              if (
                !this.data.workspaces.some((w) => w.id === task.workspaceId) ||
                (task.projectId &&
                  !this.data.projects.some(
                    (p) =>
                      p.id === task.projectId &&
                      p.workspaceId === task.workspaceId,
                  ))
              )
                throw new Error("任务归属无效");
              if (!Array.isArray(task.steps) || typeof task.prompt !== "string")
                throw new Error("任务结构无效");
              if (task.locale) validateSettings({ locale: task.locale });
              task.turns ??= [];
              if (
                !Array.isArray(task.turns) ||
                task.turns.length > 49 ||
                task.turns.some(
                  (turn) =>
                    !Array.isArray(turn.steps) ||
                    typeof turn.prompt !== "string",
                )
              )
                throw new Error("对话结构无效");
              if (
                ["ready", "running", "awaiting-approval"].includes(task.status)
              ) {
                task.status = "cancelled";
                task.error =
                  "上次退出时任务未完成，未自动重发请求。请创建新任务重试。";
                for (const call of task.toolCalls ?? [])
                  if (["awaiting-approval", "running"].includes(call.status)) {
                    call.status = "cancelled";
                    call.completedAt = new Date().toISOString();
                  }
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
  agentRule(scope: import('../shared/types').AgentProject, id: string) {
    return this.data.agentRules?.find(r=>r.workspaceId===scope.workspaceId && r.projectId===(scope.projectId || undefined) && r.id===id);
  }
  setAgentRule(scope: import('../shared/types').AgentProject, id:string, rule:import('../shared/types').AgentRule|null) {
    const {workspaceId, projectId}=this.resolveScope({workspaceId:scope.workspaceId,projectId:scope.projectId,prompt:'-',mode:'confirm',localOnly:true,preferredProviderId:''});
    if(!scope.workspaceId || typeof id!=='string'|| !/^[\w-]{1,100}$/.test(id)) throw Error('角色无效。');
    const previous=this.data.agentRules;
    const current=this.agentRule(scope,id);
    const next=(previous??[]).filter(r=>r!==current);
    if(rule!==null){
      const {model,local,plugins}=rule;
      if(rule.id!==id || typeof local!=='boolean'||typeof model!=='string'||model.length>100||!Array.isArray(plugins)||plugins.length>8||new Set(plugins).size!==plugins.length||plugins.some(x=>typeof x!=='string'|| !/^[\w-]{1,100}$/.test(x))) throw Error('角色权限无效。');
      if(next.filter(r=>r.workspaceId===workspaceId&&r.projectId===projectId).length>=80)throw Error('角色数量超过上限。');
      next.push({workspaceId,projectId,id,local,model,plugins:[...plugins],revision:randomUUID()});
    }
    this.data.agentRules=next;
    try{this.persist();}catch(error){this.data.agentRules=previous;throw error;}
  }
  templates(): PromptTemplate[] {
    return structuredClone(this.data.templates);
  }
  private cleanTemplate(input: TemplateInput, id: string): PromptTemplate {
    if (!this.data.workspaces.some((w) => w.id === input.workspaceId))
      throw new Error("工作空间不存在。");
    const body = text(input.body, "模板内容", promptLimit);
    if (fields(body).length > 12)
      throw new Error("每个模板最多使用 12 种变量。");
    return {
      id,
      workspaceId: input.workspaceId,
      name: text(input.name, "模板名称", 80),
      body,
    };
  }
  private replaceTemplates(templates: PromptTemplate[]) {
    const previous = this.data.templates;
    this.data.templates = templates;
    try {
      this.persist();
    } catch (error) {
      this.data.templates = previous;
      throw error;
    }
  }
  saveTemplate(input: TemplateInput): PromptTemplate {
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new Error("模板参数无效。");
    const templates = this.data.templates;
    if (
      input.id !== undefined &&
      !templates.some(
        (t) => t.id === input.id && t.workspaceId === input.workspaceId,
      )
    )
      throw new Error("此工作空间中没有该模板。");
    if (input.id === undefined && templates.length >= 100)
      throw new Error("最多保存 100 个模板。");
    const next = this.cleanTemplate(input, input.id ?? randomUUID());
    this.replaceTemplates([next, ...templates.filter((t) => t.id !== next.id)]);
    return { ...next };
  }
  deleteTemplate(workspaceId: string, id: string) {
    const remaining = this.data.templates.filter(
      (t) => t.workspaceId !== workspaceId || t.id !== id,
    );
    if (remaining.length === this.data.templates.length)
      throw new Error("此工作空间中没有该模板。");
    this.replaceTemplates(remaining);
  }
  reserveRequest(meter:Meter,estimate?:number) {
    const policy=this.data.settings.policy;
    if(!policy?.daily&&!policy?.monthly) return ()=>{};
    const previous=this.data.periods;
    const rows=readPeriods(previous);
    const entry=reservePeriod(rows,policy,estimate);
    this.data.periods=[...rows,entry];
    try{this.persist();}catch(error){this.data.periods=previous;throw error;}
    meter.periodId=entry.id;
    return ()=>{
      const pending=this.data.periods;
      this.data.periods=settlePeriod(pending??[],meter);
      try{this.persist();}catch(error){this.data.periods=pending;throw error;}
    };
  }
  setInvoice(taskId:string,stepId:string,index:number,value:unknown){
    const task=this.task(taskId);
    const invoice=charge(value);
    if(!['completed','failed','cancelled'].includes(task.status)||!Number.isSafeInteger(index)||index<0||(!invoice&&value!==null))throw Error('请核对账单金额、币种和任务状态。');
    const step=[...(task.turns??[]),task].flatMap(r=>r.steps).find(s=>s.id===stepId);
    const meter=step?.requests?.[index];
    if(!meter)throw Error('未找到对应请求。');
    if(invoice)meter.invoice=invoice;else delete meter.invoice;
    const previous=this.data.tasks;
    const periods=this.data.periods;
    this.data.periods=settlePeriod(periods??[],meter);
    this.data.tasks=previous.map(t=>t.id===taskId?task:t);
    try{this.persist();}catch(error){this.data.tasks=previous;this.data.periods=periods;throw error;}
  }
  organizeTask(id: string, patch: { title?: string; pinned?: boolean }) {
    const task = this.data.tasks.find((t) => t.id === id);
    if (!task || !["completed", "failed", "cancelled"].includes(task.status))
      throw new Error("只能整理已结束的对话。");
    if (
      !patch ||
      typeof patch !== "object" ||
      Array.isArray(patch) ||
      !Object.keys(patch).length ||
      Object.keys(patch).some((k) => k !== "title" && k !== "pinned")
    )
      throw new Error("对话参数无效。");
    const next = { ...task };
    if ("title" in patch) next.title = text(patch.title, "对话标题", 100);
    if ("pinned" in patch) {
      if (typeof patch.pinned !== "boolean") throw new Error("置顶状态无效。");
      if (
        patch.pinned &&
        !task.pinned &&
        this.data.tasks.filter((item) => item.pinned).length >= 30
      )
        throw new Error("最多置顶 30 个对话。");
      next.pinned = patch.pinned;
    }
    const previous = this.data.tasks;
    this.data.tasks = previous.map((t) => (t.id === id ? next : t));
    try {
      this.persist();
    } catch (error) {
      this.data.tasks = previous;
      throw error;
    }
  }
  workspaces(): Workspace[] {
    return structuredClone(this.data.workspaces);
  }
  projects(): Project[] {
    return structuredClone(this.data.projects);
  }
  private scopeHasActive(workspaceId: string, projectId?: string): boolean {
    return this.data.tasks.some(
      (t) =>
        t.workspaceId === workspaceId &&
        (!projectId || t.projectId === projectId) &&
        ["ready", "running", "awaiting-approval"].includes(t.status),
    );
  }
  saveWorkspace(input: { id?: string; name: string }): Workspace {
    if (!input || typeof input !== "object")
      throw new Error("工作空间参数无效。");
    const name = text(input.name, "工作空间名称", 80);
    const old = input.id
      ? this.data.workspaces.find((w) => w.id === input.id)
      : undefined;
    if (input.id && !old) throw new Error("工作空间不存在。");
    if (!old && this.data.workspaces.length >= 50)
      throw new Error("最多 50 个工作空间。");
    const workspace = {
      id: old?.id ?? randomUUID(),
      name,
      createdAt: old?.createdAt ?? new Date().toISOString(),
    };
    this.data.workspaces = old
      ? this.data.workspaces.map((w) => (w.id === old.id ? workspace : w))
      : [...this.data.workspaces, workspace];
    this.persist();
    return structuredClone(workspace);
  }
  deleteWorkspace(id: string): void {
    if (!this.data.workspaces.some((w) => w.id === id))
      throw new Error("工作空间不存在。");
    if (this.data.workspaces.length <= 1)
      throw new Error("至少保留一个工作空间。");
    if (this.scopeHasActive(id))
      throw new Error("请先取消工作空间中的活动任务。");
    this.data.agentRules = this.data.agentRules?.filter(r=>r.workspaceId!==id);
    this.data.templates = this.data.templates.filter(
      (t) => t.workspaceId !== id,
    );
    this.data.workspaces = this.data.workspaces.filter((w) => w.id !== id);
    this.data.projects = this.data.projects.filter((p) => p.workspaceId !== id);
    this.data.tasks = this.data.tasks.filter((t) => t.workspaceId !== id);
    this.persist();
  }
  saveProject(input: {
    id?: string;
    workspaceId: string;
    name: string;
    description: string;
  }): Project {
    if (!input || typeof input !== "object") throw new Error("项目参数无效。");
    if (!this.data.workspaces.some((w) => w.id === input.workspaceId))
      throw new Error("工作空间不存在。");
    const name = text(input.name, "项目名称", 80);
    if (
      typeof input.description !== "string" ||
      input.description.length > 2000
    )
      throw new Error("项目描述无效。");
    const old = input.id
      ? this.data.projects.find((p) => p.id === input.id)
      : undefined;
    if (input.id && !old) throw new Error("项目不存在。");
    if (old && old.workspaceId !== input.workspaceId)
      throw new Error("不能直接改变项目归属。");
    if (!old && this.data.projects.length >= 300)
      throw new Error("最多 300 个项目。");
    const project = {
      id: old?.id ?? randomUUID(),
      workspaceId: input.workspaceId,
      name,
      description: input.description.trim(),
      createdAt: old?.createdAt ?? new Date().toISOString(),
    };
    this.data.projects = old
      ? this.data.projects.map((p) => (p.id === old.id ? project : p))
      : [...this.data.projects, project];
    this.persist();
    return structuredClone(project);
  }
  deleteProject(id: string): void {
    const project = this.data.projects.find((p) => p.id === id);
    if (!project) throw new Error("项目不存在。");
    if (this.scopeHasActive(project.workspaceId, id))
      throw new Error("请先取消项目中的活动任务。");
    this.data.agentRules = this.data.agentRules?.filter(r=>r.projectId!==id);
    this.data.projects = this.data.projects.filter((p) => p.id !== id);
    this.data.tasks = this.data.tasks.filter((t) => t.projectId !== id);
    this.persist();
  }
  resolveScope(input: TaskInput): { workspaceId: string; projectId?: string } {
    const workspaceId = input.workspaceId ?? this.data.workspaces[0].id;
    if (!this.data.workspaces.some((w) => w.id === workspaceId))
      throw new Error("工作空间不存在。");
    if (
      input.projectId &&
      !this.data.projects.some(
        (p) => p.id === input.projectId && p.workspaceId === workspaceId,
      )
    )
      throw new Error("项目不属于此工作空间。");
    return { workspaceId, projectId: input.projectId || undefined };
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
    // Prevent a late completion from restoring a conversation whose scope was deleted.
    const scope = this.resolveScope({ ...task, preferredProviderId: "" });
    task = { ...task, ...scope };
    const index = this.data.tasks.findIndex((item) => item.id === task.id);
    if (index >= 0) this.data.tasks[index] = structuredClone(task);
    else this.data.tasks.unshift(structuredClone(task));
    this.data.tasks = retainTasks(this.data.tasks);
    this.persist();
  }
  deleteTask(id: string): void {
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    this.persist();
  }
}
