export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}
export interface McpPlugin {
  id: string;
  kind: "mcp";
  name: string;
  url: string;
  enabled: boolean;
  hasToken: boolean;
  tools: McpTool[];
  revision: number;
}
export interface SkillPlugin {
  id: string;
  kind: "skill";
  name: string;
  description: string;
  content: string;
  enabled: boolean;
  revision: number;
}
export type Plugin = McpPlugin | SkillPlugin;
export interface PluginInput {
  id?: string;
  name: string;
  url: string;
  token?: string;
  clearToken?: boolean;
  enabled: boolean;
}
export interface PluginSnapshot {
  id: string;
  revision: number;
}
export interface ToolAudit {
  destination?: string;
  id: string;
  taskId: string;
  pluginId: string;
  pluginName: string;
  toolName: string;
  status:
    "awaiting-approval" | "running" | "completed" | "failed" | "cancelled";
  arguments: string;
  result?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
}
