import { contextBridge, ipcRenderer } from "electron";
import type {
  AgentTask,
  LeenFlowAPI,
  ProviderInput,
  Settings,
  TaskInput,
} from "../shared/types";

const api: LeenFlowAPI = {
  terminal:{
    start:(tree,shell)=>ipcRenderer.invoke('terminal:start',tree,shell),
    read:(tree,id)=>ipcRenderer.invoke('terminal:read',tree,id),
    write:(tree,id,data)=>ipcRenderer.invoke('terminal:write',tree,id,data),
    resize:(tree,id,cols,rows)=>ipcRenderer.invoke('terminal:resize',tree,id,cols,rows),
    stop:(tree,id)=>ipcRenderer.invoke('terminal:stop',tree,id),
  },
  index: {
    build: tree=>ipcRenderer.invoke('index:build',tree),
    query: (tree,kind,term)=>ipcRenderer.invoke('index:query',tree,kind,term),
    usages: (tree,id,offset)=>ipcRenderer.invoke('index:usages',tree,id,offset),
    clear: tree=>ipcRenderer.invoke('index:clear',tree),
  },
  git: {
    compare:(tree,path)=>ipcRenderer.invoke('git:compare',tree,path),
    sync:(tree,input)=>ipcRenderer.invoke('git:sync',tree,input),
    cancel:tree=>ipcRenderer.invoke('git:cancel',tree),
    status: tree=>ipcRenderer.invoke('git:status',tree),
    diff: (tree,path,staged)=>ipcRenderer.invoke('git:diff',tree,path,staged),
    action: (tree,input)=>ipcRenderer.invoke('git:action',tree,input),
  },
  bundle: {
    apply: (tree,targets)=>ipcRenderer.invoke('code:bundle',tree,targets),
    restore: (tree,id)=>ipcRenderer.invoke('code:bundle-restore',tree,id),
  },
  debug: {
    start: (tree,file,lines)=>ipcRenderer.invoke('debug:start',tree,file,lines),
    state: tree=>ipcRenderer.invoke('debug:state',tree),
    command: (tree,command,frame)=>ipcRenderer.invoke('debug:command',tree,command,frame),
  },
  runtime: {
    profiles: tree=>ipcRenderer.invoke('runtime:profiles',tree),
    log: tree=>ipcRenderer.invoke('runtime:log',tree),
    shells: tree=>ipcRenderer.invoke('runtime:shells',tree),
    environments: tree=>ipcRenderer.invoke('runtime:environments',tree),
    start: (tree,input)=>ipcRenderer.invoke('runtime:start',tree,input),
    jobs: tree=>ipcRenderer.invoke('runtime:jobs',tree),
    stop: (tree,id)=>ipcRenderer.invoke('runtime:stop',tree,id),
  },
  visitSite: url => ipcRenderer.invoke('leisure:visit', url),
  checkRelease: () => ipcRenderer.invoke('app:check-release'),
  getState: () => ipcRenderer.invoke("app:state"),
  compareModels: (input) => ipcRenderer.invoke('task:compare', input),
  importKnowledge: () => ipcRenderer.invoke('knowledge:import'),
  exportSource: input => ipcRenderer.invoke('code:export',input),
  sourceStamp: (tree,file) => ipcRenderer.invoke('code:stamp',tree,file),
  importCodeFiles: () => ipcRenderer.invoke('code:import'),
  chooseCodeProject: (scope,recent) => ipcRenderer.invoke('code:folder',scope,recent),
  recentCodeProjects: scope=>ipcRenderer.invoke('code:recent',scope),
  refreshProject: tree=>ipcRenderer.invoke('code:refresh',tree),
  projectChange: (tree,change)=>ipcRenderer.invoke('code:change',tree,change),
  projectAccess:(tree,kind)=>ipcRenderer.invoke('code:access',tree,kind),
  projectSave:(...args)=>ipcRenderer.invoke('code:save',...args),
  projectSearch:(tree,query)=>ipcRenderer.invoke('code:search',tree,query),
  projectLog:tree=>ipcRenderer.invoke('code:log',tree),
  cancelProjectScan: () => ipcRenderer.invoke('code:cancel-scan'),
  closeCodeProject: tree => ipcRenderer.invoke('code:close',tree),
  openProjectFile: (tree,file) => ipcRenderer.invoke('code:open',tree,file),
  setInvoice: (task,step,index,amount)=>ipcRenderer.invoke('usage:invoice',task,step,index,amount),
  askFile: input => ipcRenderer.invoke('task:file',input),
  saveMcpPlugin: (input) => ipcRenderer.invoke("plugin:save-mcp", input),
  deletePlugin: (id) => ipcRenderer.invoke("plugin:delete", id),
  setPluginEnabled: (id, enabled) =>
    ipcRenderer.invoke("plugin:enabled", id, enabled),
  refreshPlugin: (id) => ipcRenderer.invoke("plugin:refresh", id),
  cancelPluginConnection: (id) =>
    ipcRenderer.invoke("plugin:cancel-connection", id),
  importSkill: () => ipcRenderer.invoke("plugin:import-skill"),
  approveTool: (taskId, callId) =>
    ipcRenderer.invoke("task:approve-tool", taskId, callId),
  writeClipboardText: (text) =>
    ipcRenderer.invoke("clipboard:write-text", text),
  saveTemplate: (input) => ipcRenderer.invoke("template:save", input),
  deleteTemplate: (workspaceId, id) =>
    ipcRenderer.invoke("template:delete", workspaceId, id),
  organizeTask: (id, patch) => ipcRenderer.invoke("task:organize", id, patch),
  saveWorkspace: (input) => ipcRenderer.invoke("workspace:save", input),
  deleteWorkspace: (id) => ipcRenderer.invoke("workspace:delete", id),
  saveProject: (input) => ipcRenderer.invoke("project:save", input),
  deleteProject: (id) => ipcRenderer.invoke("project:delete", id),
  continueTask: (id, input) => ipcRenderer.invoke("task:continue", id, input),
  chooseBackground: () => ipcRenderer.invoke("appearance:background"),
  exportArtifact: (input) => ipcRenderer.invoke("artifact:export", input),
  saveProvider: (input: ProviderInput) =>
    ipcRenderer.invoke("provider:save", input),
  deleteProvider: (id: string) => ipcRenderer.invoke("provider:delete", id),
  testProvider: (id: string) => ipcRenderer.invoke("provider:test", id),
  updateSettings: (patch: Partial<Settings>) =>
    ipcRenderer.invoke("settings:update", patch),
  discover: () => ipcRenderer.invoke("discovery:scan"),
  recoverTeam: (source,from,feedback)=>ipcRenderer.invoke('task:recover',source,from,feedback),
  createTeam: input=>ipcRenderer.invoke('task:team',input),
  setAgentRule: (scope,id,rule)=>ipcRenderer.invoke('agent:rule',scope,id,rule),
  createAgentTask: (id,input,attached)=>ipcRenderer.invoke('task:agent',id,input,attached),
  createTask: (input: TaskInput) => ipcRenderer.invoke("task:create", input),
  startTask: (id: string) => ipcRenderer.invoke("task:start", id),
  approveStep: (taskId: string, providerId?: string) =>
    ipcRenderer.invoke("task:approve", taskId, providerId),
  cancelTask: (id: string) => ipcRenderer.invoke("task:cancel", id),
  deleteTask: (id: string) => ipcRenderer.invoke("task:delete", id),
  onTaskUpdated: (listener: (task: AgentTask) => void) => {
    const callback = (_event: Electron.IpcRendererEvent, task: AgentTask) =>
      listener(task);
    ipcRenderer.on("task:updated", callback);
    return () => ipcRenderer.removeListener("task:updated", callback);
  },
  openExternal: (url: string) => ipcRenderer.invoke("app:external", url),
};
contextBridge.exposeInMainWorld("leenflow", Object.freeze(api));
