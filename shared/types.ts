import type { Plugin, PluginInput, PluginSnapshot, ToolAudit } from "./plugins";

export type ExecutionMode = "auto" | "confirm";
export type TaskStatus =
  | "ready"
  | "running"
  | "awaiting-approval"
  | "completed"
  | "failed"
  | "cancelled";
export type StepStatus =
  | "pending"
  | "running"
  | "awaiting-approval"
  | "completed"
  | "failed"
  | "cancelled";
export type ProviderKind = "openai-compatible" | "anthropic" | "gemini";

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  local: boolean;
  enabled: boolean;
}

export interface ProviderInput {
  id?: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
  enabled: boolean;
}

export const LOCALES = [
  "zh-CN",
  "zh-TW",
  "en",
  "ja",
  "ko",
  "es",
  "fr",
  "de",
] as const;
export type Locale = (typeof LOCALES)[number];
export const THEMES = [
  "default",
  "dark",
  "technology",
  "cute",
  "fresh",
  "cool",
  "black-gold",
  "eye-care",
  "custom",
] as const;
export type Theme = (typeof THEMES)[number];
export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
}
export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  createdAt: string;
}
export interface ConversationTurn {
  toolCalls?: ToolAudit[];
  id: string;
  prompt: string;
  steps: TaskStep[];
  status: TaskStatus;
  createdAt: string;
}

export interface Settings {
  policy?: import('./routing').Policy;
  executionMode: ExecutionMode;
  localOnly: boolean;
  preferredProviderId: string;
  persistHistory: boolean;
  locale: Locale;
  theme: Theme;
  backgroundImage: string;
}

export interface TaskStep {
  checkpoint?: boolean;
  review?: boolean;
  reused?:boolean;
  agent?:string;
  kind?:'plan'|'work'|'summary';
  depends?:string[];
  requests?: import('./usage').Meter[];
  id: string;
  title: string;
  instruction: string;
  reason: string;
  providerId: string;
  providerName: string;
  connectionFingerprint?: string;
  model: string;
  local: boolean;
  status: StepStatus;
  output: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface AgentTask {
  adjustPlan?: boolean;
  adaptive?: boolean;
  agentScope?: { id: string; revision: string };
  originId?:string;
  team?:import('./graph').Assignment[];
  policy?: import('./routing').Policy;
  pinned?: boolean;
  plugins?: PluginSnapshot[];
  toolCalls?: ToolAudit[];
  workspaceId?: string;
  projectId?: string;
  locale?: Locale;
  turns?: ConversationTurn[];
  id: string;
  title: string;
  prompt: string;
  mode: ExecutionMode;
  localOnly: boolean;
  status: TaskStatus;
  steps: TaskStep[];
  createdAt: string;
  updatedAt: string;
  error?: string;
}

export interface AgentRule {
  id: string;
  local: boolean;
  model: string;
  plugins: string[];
}
export type AgentProject = { workspaceId: string; projectId?: string };
export interface TaskInput {
  pluginIds?: string[];
  workspaceId?: string;
  projectId?: string;
  locale?: Locale;
  prompt: string;
  mode: ExecutionMode;
  preferredProviderId: string;
  localOnly: boolean;
}

export interface DiscoveryItem {
  id: string;
  name: string;
  category: "local-service" | "cli";
  status: "connected" | "detected" | "unavailable";
  detail: string;
  baseUrl?: string;
  models: string[];
}

export interface PromptTemplate {
  id: string;
  workspaceId: string;
  name: string;
  body: string;
}
export type TemplateInput = Omit<PromptTemplate, "id"> & { id?: string };

export interface AppState {
  templates: PromptTemplate[];
  plugins: Plugin[];
  workspaces: Workspace[];
  projects: Project[];
  providers: Provider[];
  settings: Settings;
  tasks: AgentTask[];
  version: string;
  platform: string;
  secureStorageAvailable: boolean;
}

export interface ConnectionResult {
  ok: boolean;
  message: string;
  models: string[];
}

export interface ComparisonInput {
  workspaceId: string;
  projectId?: string;
  locale: Locale;
  localOnly: boolean;
  prompt: string;
  recipients: Pick<Provider, 'id' | 'kind' | 'model' | 'name' | 'baseUrl'>[];
}

export interface LeenFlowAPI {
  terminal: import('./terminal').TerminalAPI;
  index: import('./project-index').IndexAPI;
  git: import('./git').GitAPI;
  bundle: import('./code-bundle').BundleAPI;
  debug: import('./debug').DebugAPI;
  runtime: import('./runtime').RuntimeAPI & import('./project-runtime').ProjectRuntimeAPI;
  visitSite(url: string): Promise<boolean>;
  checkRelease(): Promise<string|null>;
  compareModels(input: ComparisonInput): Promise<string[]>;
  importKnowledge(): Promise<import('./knowledge').KnowledgeDocument | null>;
  exportSource(input: {name:string;content:string;hasBom?:boolean}): Promise<boolean>;
  sourceStamp(tree:string,file:string): Promise<string>;
  importCodeFiles(): Promise<import('./knowledge').CodeFile[]>;
  chooseCodeProject(scope?:string,recentId?:string): Promise<import('./knowledge').ProjectTree | null>;
  recentCodeProjects(scope:string):Promise<{id:string;name:string}[]>;
  refreshProject(tree:string):Promise<import('./knowledge').ProjectTree>;
  projectChange(tree:string,change:import('./knowledge').EntryChange):Promise<import('./knowledge').ProjectTree|null>;
  projectAccess(tree:string,kind:'save'|'search'|'auto'):Promise<boolean>;
  projectSave(tree:string,file:string,revision:string,text:string,auto:boolean):Promise<string>;
  projectSearch(tree:string,query:string):Promise<{id:string;line:number;preview:string;path:string}[]>;
  projectLog(tree:string):Promise<string[]>;
  cancelProjectScan(): Promise<void>;
  closeCodeProject(treeId: string): Promise<void>;
  openProjectFile(treeId:string, fileId:string): Promise<import('./knowledge').CodeFile>;
  setInvoice(task:string, step:string, index:number, amount:import('./usage').Charge|null):Promise<void>;
  askFile(input: TaskInput): Promise<string>;
  saveTemplate(input: TemplateInput): Promise<PromptTemplate>;
  deleteTemplate(workspaceId: string, id: string): Promise<void>;
  organizeTask(
    id: string,
    patch: { title?: string; pinned?: boolean },
  ): Promise<void>;
  saveMcpPlugin(input: PluginInput): Promise<Plugin>;
  deletePlugin(id: string): Promise<void>;
  setPluginEnabled(id: string, enabled: boolean): Promise<Plugin>;
  refreshPlugin(id: string): Promise<Plugin>;
  cancelPluginConnection(id: string): Promise<void>;
  importSkill(): Promise<Plugin | null>;
  approveTool(taskId: string, callId: string): Promise<void>;
  getState(): Promise<AppState>;
  writeClipboardText(text: string): Promise<void>;
  saveWorkspace(input: { id?: string; name: string }): Promise<Workspace>;
  deleteWorkspace(id: string): Promise<void>;
  saveProject(input: {
    id?: string;
    workspaceId: string;
    name: string;
    description: string;
  }): Promise<Project>;
  deleteProject(id: string): Promise<void>;
  continueTask(id: string, input: TaskInput): Promise<AgentTask>;
  chooseBackground(): Promise<string | null>;
  exportArtifact(input: { name: string; content: string }): Promise<boolean>;
  saveProvider(input: ProviderInput): Promise<Provider>;
  deleteProvider(id: string): Promise<void>;
  testProvider(id: string): Promise<ConnectionResult>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  discover(): Promise<DiscoveryItem[]>;
  recoverTeam(source:string,from:string,feedback:string):Promise<AgentTask>;
  setAgentRule(scope: AgentProject, id: string, rule: AgentRule|null): Promise<void>;
  createAgentTask(id: string, input: TaskInput, attached: boolean): Promise<AgentTask>;
  createTeam(input:import('./graph').TeamInput):Promise<AgentTask>;
  createTask(input: TaskInput): Promise<AgentTask>;
  startTask(id: string): Promise<void>;
  approveStep(taskId: string, providerId?: string): Promise<void>;
  cancelTask(id: string): Promise<void>;
  deleteTask(id: string): Promise<void>;
  onTaskUpdated(listener: (task: AgentTask) => void): () => void;
  openExternal(url: string): Promise<void>;
}

declare global {
  interface Window {
    leenflow?: LeenFlowAPI;
  }
}
