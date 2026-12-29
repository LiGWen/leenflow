import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  safeStorage,
  session,
  shell,
  nativeImage,
  clipboard,
} from "electron";
import { open, writeFile } from "node:fs/promises";
import { LeisureBrowser } from './leisure-browser';
import { checkRelease } from './releases';
import { desktopText } from '../shared/desktop';
import { validateArtifact } from "./artifacts";
import {checkSize} from './source-file';
import { ProjectEdit } from './project-edit';
import { GitService } from './git';
import { CodeBundle } from './code-bundle';
import { Debugger } from './debug';
import { ProjectRuntime } from './project-runtime';
import { Runtime } from './runtime';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { importKnowledge, importCodeFiles } from './knowledge';
import {TerminalService} from './terminal';
import {ProjectIndex} from './project-index';
import { ProjectAccess } from './project-tree';
import { validateClipboardText } from "./clipboard";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AppStore } from "./store";
import { PluginManager } from "./plugins";
import { toolCompletion } from "./tool-completion";
import { TaskEngine } from "./task-engine";
import { discoverLocal } from "./discovery";
import { streamCompletion, testConnection, type Fetcher } from "./providers";
import { text } from "./validation";

const directory = fileURLToPath(new URL(".", import.meta.url));
let mainWindow: BrowserWindow | null = null;
let engine: TaskEngine | undefined;
if (!app.isPackaged && process.env.LEENFLOW_SMOKE_PROFILE)
  app.setPath("userData", process.env.LEENFLOW_SMOKE_PROFILE);
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.setAppUserModelId("com.leen.leenflow");
app.on("second-instance", () => {
  if (mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.focus();
});

const externalUrls = new Set([
  "https://github.com/LiGWen/leenflow",
  "https://github.com/LiGWen/leenflow/releases/latest",
  "https://github.com/LiGWen/leenflow/issues",
]);

async function initialize(): Promise<void> {
  const secrets = {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: (value: string) =>
      safeStorage.encryptString(value).toString("base64"),
    decrypt: (value: string) =>
      safeStorage.decryptString(Buffer.from(value, "base64")),
  };
  const store = new AppStore(app.getPath("userData"), secrets);
  // Electron net uses Chromium's system proxy configuration; model requests stay out of the renderer.
  const fetcher: Fetcher = (input, init) =>
    net.fetch(input instanceof URL ? input.href : input, init as RequestInit);
  const plugins = new PluginManager(app.getPath("userData"), secrets, fetcher);
  engine = new TaskEngine(
    store,
    (task) => {
      if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send("task:updated", task);
    },
    (provider, key, messages, signal, onChunk, _fetcher, meter) =>
      streamCompletion(provider, key, messages, signal, onChunk, fetcher, meter),
    plugins,
    (provider, key, messages, tools, exchanges, signal, onChunk, _fetcher, meter) =>
      toolCompletion(
        provider,
        key,
        messages,
        tools,
        exchanges,
        signal,
        onChunk,
        fetcher, meter,
      ),
  );

  const rendererUrl = !app.isPackaged
    ? process.env.ELECTRON_RENDERER_URL
    : undefined;
  const allowedRendererFile = join(directory, "../dist/index.html");
  const allowedSender = (event: Electron.IpcMainInvokeEvent) => {
    if (
      !mainWindow ||
      event.sender !== mainWindow.webContents ||
      event.senderFrame !== mainWindow.webContents.mainFrame
    )
      throw new Error("拒绝未知来源的桌面请求。");
    const url = event.senderFrame.url;
    if (
      new URL(url).protocol === "file:" &&
      fileURLToPath(url) !== resolve(allowedRendererFile)
    )
      throw new Error("页面来源无效。");
    if (
      rendererUrl
        ? new URL(url).origin !== new URL(rendererUrl).origin
        : new URL(url).protocol !== "file:"
    )
      throw new Error("页面来源无效。");
  };
  const handle = (channel: string, action: (...args: any[]) => unknown) =>
    ipcMain.handle(channel, (event, ...args) => {
      allowedSender(event);
      return action(...args);
    });
  const id = (value: unknown) => text(value, "ID", 100);
  const leisure = new LeisureBrowser(directory, () => store.settings().locale);
  handle('leisure:visit', (url: unknown) => leisure.visit(mainWindow!, url));
  handle("app:state", () => ({
    templates: store.templates(),
    plugins: plugins.list(),
    workspaces: store.workspaces(),
    projects: store.projects(),
    providers: store.providers(),
    settings: store.settings(),
    tasks: store.tasks(),
    version: app.getVersion(),
    platform: process.platform,
    secureStorageAvailable: store.secureStorageAvailable(),
  }));
  const connectingPlugins = new Map<string, AbortController>();
  app.on("will-quit", () => {
    for (const controller of connectingPlugins.values()) controller.abort();
  });
  handle("plugin:save-mcp", (input) => {
    const refreshId = input?.id ? id(input.id) : undefined;
    if (refreshId) {
      engine!.revokePlugin(refreshId);
      connectingPlugins.get(refreshId)?.abort();
    }
    return plugins.saveMcp(input);
  });
  handle("plugin:delete", (value) => {
    const pluginId = id(value);
    connectingPlugins.get(pluginId)?.abort();
    engine!.revokePlugin(pluginId);
    return plugins.delete(pluginId);
  });
  handle("plugin:enabled", (value, enabled) => {
    const pluginId = id(value);
    if (!enabled) connectingPlugins.get(pluginId)?.abort();
    engine!.revokePlugin(pluginId);
    return plugins.setEnabled(pluginId, enabled);
  });
  handle("plugin:refresh", async (value) => {
    const pluginId = id(value);
    if (connectingPlugins.has(pluginId)) throw new Error("该插件正在连接。");
    engine!.revokePlugin(pluginId);
    const controller = new AbortController();
    connectingPlugins.set(pluginId, controller);
    try {
      return await plugins.refresh(pluginId, controller.signal);
    } finally {
      connectingPlugins.delete(pluginId);
    }
  });
  handle("plugin:cancel-connection", (value) =>
    connectingPlugins.get(id(value))?.abort(),
  );
  let importing = false;
  const withPicker = async <T>(action: (win: BrowserWindow) => Promise<T>) => {
    if (importing || !mainWindow) throw new Error('请先完成当前导入。');
    importing = true;
    try { return await action(mainWindow); } finally { importing = false; }
  };
  handle('knowledge:import', () => withPicker(importKnowledge));
  handle('code:export', input=>withPicker(async win=>{
    const {name} = validateArtifact({name:input?.name,content:''});
    if(typeof input.content!=='string'||input.content.includes('\0'))throw Error('源文件内容无效。');
    const content=(input.hasBom===true?'\ufeff':'')+input.content;
    checkSize(Buffer.byteLength(content));
    const result=await dialog.showSaveDialog(win,{title:'源文件另存为 / Save source as',defaultPath:name});
    if(result.canceled||!result.filePath)return false;
    await writeFile(result.filePath,content,{encoding:'utf8',flush:true});
    return true;
  }));
  handle('code:import', () => withPicker(importCodeFiles));
  const project=new ProjectAccess();
  const edit=new ProjectEdit(project);
  const terminal=new TerminalService(project,edit,async(title,detail)=>(await dialog.showMessageBox(mainWindow!,{type:'warning',title,message:title,detail,buttons:['取消 / Cancel','启动终端 / Start terminal'],defaultId:0,cancelId:0})).response===1);
  handle('terminal:start',(tree,shell)=>terminal.start(id(tree),shell));
  handle('terminal:read',(tree,session)=>terminal.read(id(tree),id(session)));
  handle('terminal:write',(tree,session,text)=>terminal.write(id(tree),id(session),text));
  handle('terminal:resize',(tree,session,cols,rows)=>terminal.resize(id(tree),id(session),cols,rows));
  handle('terminal:stop',(tree,session)=>terminal.stop(id(tree),id(session)));
  const index=new ProjectIndex(project,edit,async(title,detail)=>(await dialog.showMessageBox(mainWindow!,{type:'question',title,message:title,detail,buttons:['取消 / Cancel','读取 / Read'],defaultId:0,cancelId:0})).response===1,join(app.getAppPath().replace(/\.asar$/,'.asar.unpacked'),'electron','semantic-worker.cjs'));
  handle('index:build',tree=>index.build(id(tree)));
  handle('index:query',(tree,kind,term)=>index.query(id(tree),kind,term));
  handle('index:usages',(tree,file,offset)=>index.usages(id(tree),id(file),offset));
  handle('index:clear',tree=>index.dispose(id(tree)));
  const runtime = new Runtime(project, async (title, detail) => (await dialog.showMessageBox(mainWindow!, {
    type: 'warning', title, message: title, detail,
    buttons: ['取消 / Cancel', '运行 / Run'], defaultId: 0, cancelId: 0,
  })).response === 1);
  const projectRuntime = new ProjectRuntime(project, async (title,detail)=>(await dialog.showMessageBox(mainWindow!,{type:'question',title,message:title,detail,buttons:['取消 / Cancel','读取 / Read'],defaultId:0,cancelId:0})).response===1);
  handle('runtime:profiles',tree=>projectRuntime.profiles(id(tree)));
  const debuggerService = new Debugger(project,async(title,detail)=>{
    const tree=project.activeId();
    const approved=(await dialog.showMessageBox(mainWindow!,{type:'warning',title,message:title,detail,buttons:['取消 / Cancel','启动 / Start'],defaultId:0,cancelId:0})).response===1;
    edit.event(tree,approved?'批准调试':'拒绝调试',title);return approved;
  });
  handle('debug:start',(tree,file,lines)=>debuggerService.start(id(tree),id(file),lines));
  handle('debug:state',tree=>debuggerService.state(id(tree)));
  handle('debug:command',(tree,command,frame)=>debuggerService.command(id(tree),command,frame));
  const bundle = new CodeBundle(edit, async(title,detail)=>(await dialog.showMessageBox(mainWindow!,{type:'warning',title,message:title,detail,buttons:['取消 / Cancel','应用 / Apply'],defaultId:0,cancelId:0})).response===1);
  handle('code:bundle',(tree,targets)=>bundle.apply(id(tree),targets));
  handle('code:bundle-restore',(tree,snapshot)=>bundle.restore(id(tree),id(snapshot)));
  const git = new GitService(project,async(title,detail)=>(await dialog.showMessageBox(mainWindow!,{type:'warning',title,message:title,detail,buttons:['取消 / Cancel','允许 / Allow'],defaultId:0,cancelId:0})).response===1);
  handle('git:cancel',tree=>{project.directory(id(tree));git.dispose()});
  handle('git:compare',async(tree,path)=>{
    const key=id(tree);const result=await git.compare(key,path);
    edit.event(key,'Git',result?'对比冲突':'取消对比');return result;
  });
  handle('git:sync',async(tree,input)=>{
    const key=id(tree);
    try {const result=await git.sync(key,input);edit.event(key,'Git',result);return result}
    catch(error){try{edit.event(key,'Git','操作失败或中止')}catch{}throw error}
  });
  handle('git:status',tree=>git.status(id(tree)));
  handle('git:diff',(tree,path,staged)=>git.diff(id(tree),path,staged===true));
  handle('git:action',async(tree,input)=>{
    const key=id(tree);
    try{const done=await git.action(key,input);edit.event(key,'Git',done?input.kind:'已取消');return done}
    catch(error){try{edit.event(key,'Git','本地操作失败或中止')}catch{}throw error}
  });
  app.on('will-quit', () => {terminal.dispose();index.dispose();runtime.dispose();debuggerService.dispose();bundle.dispose();git.dispose()});
  handle('runtime:shells', tree => runtime.shells(id(tree)));
  handle('runtime:environments', tree => runtime.environments(id(tree)));
  handle('runtime:start', (tree, input) => runtime.start(id(tree), input));
  handle('runtime:jobs', tree => runtime.jobs(id(tree)));
  handle('runtime:stop', (tree, job) => runtime.stop(id(tree), id(job)));
  handle('runtime:log', tree => runtime.log(id(tree)));
  const recentPath=join(app.getPath('userData'),'recent-folders.json');
  type Recent={scope:string;id:string;path:string};
  const recent:Recent[]=await readFile(recentPath,'utf8').then(raw=>{const rows=JSON.parse(raw);return Array.isArray(rows)?rows.filter(r=>typeof r?.path==='string'&&typeof r.id==='string').slice(0,40):[]}).catch(()=>[]);
  handle('code:recent',scope=>recent.filter(r=>r.scope===scope).map(r=>({id:r.id,name:basename(r.path)})));
  const confirmProject=async(win:BrowserWindow,detail:string)=>(await dialog.showMessageBox(win,{type:'warning',title:'LeenFlow',message:'确认项目操作 / Confirm project operation',detail,buttons:['取消 / Cancel','允许 / Allow'],defaultId:0,cancelId:0})).response===1;
  let scan:AbortController|undefined;
  handle('code:folder',(scope='',recentId?:string)=>withPicker(async win=>{
    if(typeof scope!=='string'||scope.length>256)throw Error('项目范围无效。');
    const controller=scan=new AbortController();
    try {
      const previous=recent.find(r=>r.id===recentId&&r.scope===scope);
      const selected=await dialog.showOpenDialog(win,{properties:['openDirectory'],defaultPath:previous?.path});
      if(selected.canceled || !selected.filePaths.length || controller.signal.aborted)return null;
      terminal.dispose();index.dispose();runtime.dispose();debuggerService.dispose();bundle.dispose();git.dispose();
      const tree=await project.list(selected.filePaths[0],controller.signal);
      edit.reset();const path=project.directory(tree.id);
      recent.splice(0,recent.length,{scope,id:randomUUID(),path},...recent.filter(r=>r.path!==path||r.scope!==scope).slice(0,39));
      await writeFile(recentPath,JSON.stringify(recent),{mode:0o600}).catch(()=>{});
      return tree;
    }catch{
      if(controller.signal.aborted)return null;
      throw Error('无法打开项目目录，请重新选择。');
    }finally{scan=undefined;}
  }));
  handle('code:cancel-scan',()=>{scan?.abort();edit.cancel()});
  handle('code:close',tree=>{const key=id(tree);terminal.dispose(key);index.dispose(key);runtime.dispose(key);debuggerService.dispose(key);bundle.dispose(key);git.dispose();project.close(key)});
  handle('code:open',async(tree,file)=>(await edit.read(id(tree),id(file))).file);
  handle('code:stamp',async(tree,file)=>{
    try {return (await project.resolve(id(tree),id(file))).stamp}
    catch {throw Error('文件已变化或不可访问。')}
  });
  const refresh=async(tree:string)=>{
    terminal.dispose(tree);index.dispose(tree);runtime.dispose(tree);debuggerService.dispose(tree);bundle.dispose(tree);git.dispose();
    const next=await project.list(project.directory(tree),new AbortController().signal);
    edit.reset();return next;
  };
  handle('code:refresh',tree=>withPicker(()=>refresh(id(tree))));
  handle('code:access',(tree,kind)=>withPicker(async win=>{
    const label=kind==='save'?'允许手动保存已打开的项目文件 / Save opened project files':kind==='auto'?'允许自动写入已打开的项目文件 / Auto-save opened files':kind==='search'?'读取目录内支持的源文件以本地搜索 / Search supported source files':'';
    if(!label||!await confirmProject(win,`${label}\n${project.directory(id(tree))}\n仅限本次目录会话 / This folder session only`))return false;
    edit.grant(tree,kind);return true;
  }));
  handle('code:log',tree=>edit.history(id(tree)));
  handle('code:search',(tree,query)=>edit.find(id(tree),query));
  handle('code:save',(tree,file,revision,body,auto)=>edit.save(id(tree),id(file),revision,body,auto));
  handle('code:change',(tree,change)=>withPicker(async win=>{
    if(!await edit.change(id(tree),change,d=>confirmProject(win,d),p=>shell.trashItem(p)))return null;
    return refresh(tree);
  }));
  handle('usage:invoice',(task,step,index,amount)=>store.setInvoice(id(task),id(step),index,amount));
  handle('task:file',input=>engine!.askFile(input));
  handle('task:compare', input => engine!.compare(input));
  let importingSkill = false;
  handle("plugin:import-skill", async () => {
    if (importingSkill) throw new Error("请先完成当前技能导入。");
    importingSkill = true;
    try {
      const result = await dialog.showOpenDialog(mainWindow!, {
        title: "Import SKILL.md / 导入技能指引",
        properties: ["openFile"],
        filters: [{ name: "Skill Markdown", extensions: ["md"] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = await open(result.filePaths[0], "r");
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > 65_536)
          throw new Error("请选择小于 64 KB 的技能 Markdown 文件。");
        // Bound the read even if another process grows the selected file.
        const bytes = Buffer.alloc(65_537);
        let length = 0;
        while (length < bytes.length) {
          const read = await file.read(
            bytes,
            length,
            bytes.length - length,
            length,
          );
          if (!read.bytesRead) break;
          length += read.bytesRead;
        }
        if (length > 65_536) throw new Error("技能文件过大。");
        let content: string;
        try {
          content = new TextDecoder("utf-8", { fatal: true }).decode(
            bytes.subarray(0, length),
          );
        } catch {
          throw new Error("技能文件须为 UTF-8 文本。");
        }
        return plugins.importSkill(
          basename(result.filePaths[0]).replace(/\.md$/i, ""),
          content,
        );
      } finally {
        await file.close();
      }
    } finally {
      importingSkill = false;
    }
  });
  handle("task:approve-tool", (taskId, callId) =>
    engine!.approveTool(id(taskId), id(callId)),
  );
  handle("clipboard:write-text", (value) =>
    clipboard.writeText(validateClipboardText(value)),
  );
  handle("template:save", (input) => store.saveTemplate(input));
  handle("template:delete", (workspace, value) =>
    store.deleteTemplate(id(workspace), id(value)),
  );
  handle("task:organize", (value, patch) =>
    store.organizeTask(id(value), patch),
  );
  handle("workspace:save", (input) => store.saveWorkspace(input));
  handle("workspace:delete", (value) => store.deleteWorkspace(id(value)));
  handle("project:save", (input) => store.saveProject(input));
  handle("project:delete", (value) => store.deleteProject(id(value)));
  let choosingImage = false;
  handle("appearance:background", async () => {
    if (choosingImage) return null;
    choosingImage = true;
    try {
      const result = await dialog.showOpenDialog(mainWindow!, {
        title: "Select background image / 选择背景图片",
        properties: ["openFile"],
        filters: [
          { name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] },
        ],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = await open(result.filePaths[0], "r");
      let bytes: Buffer;
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > 6_000_000)
          throw new Error("请选择小于 6 MB 的图片。");
        bytes = Buffer.alloc(stat.size);
        let offset = 0;
        while (offset < bytes.length) {
          const read = await file.read(
            bytes,
            offset,
            bytes.length - offset,
            offset,
          );
          if (!read.bytesRead) break;
          offset += read.bytesRead;
        }
        bytes = bytes.subarray(0, offset);
      } finally {
        await file.close();
      }
      const isPng = bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isJpeg =
        bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isWebp =
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP";
      if (!isPng && !isJpeg && !isWebp)
        throw new Error("仅支持 PNG、JPEG 或 WebP 图片。");
      const image = nativeImage.createFromBuffer(bytes);
      if (image.isEmpty()) throw new Error("无法读取图片。");
      const size = image.getSize();
      if (size.width > 16_384 || size.height > 16_384)
        throw new Error("图片尺寸过大。");
      const resized =
        size.width > 2560 || size.height > 2560
          ? image.resize(
              size.width >= size.height ? { width: 2560 } : { height: 2560 },
            )
          : image;
      return `data:image/jpeg;base64,${resized.toJPEG(85).toString("base64")}`;
    } finally {
      choosingImage = false;
    }
  });
  let exporting = false;
  handle("artifact:export", async (input) => {
    const artifact = validateArtifact(input);
    if (exporting) throw new Error("请先完成当前保存。");
    exporting = true;
    try {
      const result = await dialog.showSaveDialog(mainWindow!, {
        title: "Save generated content / 保存生成内容",
        defaultPath: artifact.name,
        buttonLabel: "Save / 保存",
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, artifact.content, {
        encoding: "utf8",
        flush: true,
      });
      return true;
    } finally {
      exporting = false;
    }
  });
  handle("provider:save", (input) => store.saveProvider(input));
  handle("provider:delete", (value) => store.deleteProvider(id(value)));
  handle("provider:test", (value) => {
    const provider = store.provider(id(value));
    return testConnection(provider, store.apiKey(provider.id), fetcher);
  });
  handle("settings:update", (patch) => store.updateSettings(patch));
  let discovering: ReturnType<typeof discoverLocal> | undefined;
  handle("discovery:scan", () => {
    discovering ??= discoverLocal(fetcher).finally(() => {
      discovering = undefined;
    });
    return discovering;
  });
  handle('task:recover',(source,from,feedback)=>engine!.recover(id(source),from===''?'':id(from),feedback));
  handle('task:team',input=>engine!.createTeam(input));
  handle('agent:rule',(scope, agent, rule)=>engine!.setAgentRule(scope,id(agent),rule));
  handle('task:agent',(agent,input,attached)=>engine!.createAgent(id(agent),input,attached));
  handle("task:create", (input) => engine!.create(input));
  handle("task:continue", (value, input) => engine!.continue(id(value), input));
  handle("task:start", (value) => engine!.start(id(value)));
  handle("task:approve", (value, providerId) =>
    engine!.approve(
      id(value),
      providerId === undefined ? undefined : id(providerId),
    ),
  );
  handle("task:cancel", (value) => engine!.cancel(id(value)));
  handle("task:delete", (value) => engine!.delete(id(value)));
  let checking: Promise<string|null> | undefined;
  handle('app:check-release', () => {
    if (!checking) checking = checkRelease(app.getVersion(), (url, init) => net.fetch(String(url), init))
      .catch(() => { throw Error('无法检查更新'); })
      .finally(() => { checking = undefined; });
    return checking;
  });
  handle("app:external", async (url) => {
    if (!externalUrls.has(url))
      throw new Error("仅允许打开项目主页和问题反馈页面。");
    await shell.openExternal(url);
  });

  session.defaultSession.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on("will-download", (event) => event.preventDefault());

  const createWindow = async () => {
    mainWindow = new BrowserWindow({
      width: 1440,
      height: 960,
      minWidth: 940,
      minHeight: 680,
      show: false,
      title: "灵流 LeenFlow",
      icon: join(directory, "../build/icon.png"),
      backgroundColor: "#f8faf8",
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(directory, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    mainWindow.webContents.on('will-prevent-unload', event => {
      if (!mainWindow) return;
      const locale = store.settings().locale;
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'warning', message: desktopText(locale, 'quit'),
        buttons: [desktopText(locale, 'stay'), desktopText(locale, 'leave')],
        defaultId: 0, cancelId: 0, noLink: true,
      });
      // Electron cancels the renderer's veto only after explicit confirmation.
      if (choice === 1) event.preventDefault();
    });
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    mainWindow.webContents.on("will-navigate", (event) =>
      event.preventDefault(),
    );
    mainWindow.webContents.on("will-attach-webview", (event) =>
      event.preventDefault(),
    );
    mainWindow.once("ready-to-show", () => mainWindow?.show());
    mainWindow.webContents.on('did-start-loading',()=>{scan?.abort();project.close();});
    mainWindow.on("closed", () => {
      scan?.abort();project.close();
      leisure.close();
      mainWindow = null;
    });
    if (rendererUrl) await mainWindow.loadURL(rendererUrl);
    else await mainWindow.loadFile(join(directory, "../dist/index.html"));
  };
  await createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
}

if (lock)
  void app
    .whenReady()
    .then(initialize)
    .catch((error) => {
      dialog.showErrorBox(
        "灵流启动失败",
        error instanceof Error ? error.message : "未知错误",
      );
      app.quit();
    });
app.on("will-quit", () => engine?.shutdown());
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
