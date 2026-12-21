import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  safeStorage,
  session,
  shell,
} from "electron";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AppStore } from "./store";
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
  "https://github.com/LiGWen/leenflow/issues",
]);

async function initialize(): Promise<void> {
  const store = new AppStore(app.getPath("userData"), {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: (value) => safeStorage.encryptString(value).toString("base64"),
    decrypt: (value) => safeStorage.decryptString(Buffer.from(value, "base64")),
  });
  // Electron net uses Chromium's system proxy configuration; model requests stay out of the renderer.
  const fetcher: Fetcher = (input, init) =>
    net.fetch(input instanceof URL ? input.href : input, init as RequestInit);
  engine = new TaskEngine(
    store,
    (task) => {
      if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send("task:updated", task);
    },
    (provider, key, messages, signal, onChunk) =>
      streamCompletion(provider, key, messages, signal, onChunk, fetcher),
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
  handle("app:state", () => ({
    providers: store.providers(),
    settings: store.settings(),
    tasks: store.tasks(),
    version: app.getVersion(),
    platform: process.platform,
    secureStorageAvailable: store.secureStorageAvailable(),
  }));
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
  handle("task:create", (input) => engine!.create(input));
  handle("task:start", (value) => engine!.start(id(value)));
  handle("task:approve", (value, providerId) =>
    engine!.approve(
      id(value),
      providerId === undefined ? undefined : id(providerId),
    ),
  );
  handle("task:cancel", (value) => engine!.cancel(id(value)));
  handle("task:delete", (value) => engine!.delete(id(value)));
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
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    mainWindow.webContents.on("will-navigate", (event) =>
      event.preventDefault(),
    );
    mainWindow.webContents.on("will-attach-webview", (event) =>
      event.preventDefault(),
    );
    mainWindow.once("ready-to-show", () => mainWindow?.show());
    mainWindow.on("closed", () => {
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
app.on("before-quit", () => engine?.shutdown());
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
