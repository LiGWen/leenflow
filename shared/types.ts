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

export interface Settings {
  executionMode: ExecutionMode;
  localOnly: boolean;
  preferredProviderId: string;
  persistHistory: boolean;
}

export interface TaskStep {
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

export interface TaskInput {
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

export interface AppState {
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

export interface LeenFlowAPI {
  getState(): Promise<AppState>;
  saveProvider(input: ProviderInput): Promise<Provider>;
  deleteProvider(id: string): Promise<void>;
  testProvider(id: string): Promise<ConnectionResult>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  discover(): Promise<DiscoveryItem[]>;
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
