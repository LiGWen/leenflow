import { BrowserWindow, WebContentsView, dialog, session } from "electron";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Locale } from "../shared/types";
import { leisureText, webAddress, type BrowserState } from "../shared/leisure";

// One user-controlled window, independent of the assistant and its task tools.
export class LeisureBrowser {
  private win?: BrowserWindow;
  private navigate?: (url: URL) => void;
  private asking = false;
  constructor(
    private directory: string,
    private locale: () => Locale,
  ) {}
  close() {
    this.win?.destroy();
  }
  private async approve(owner: BrowserWindow, url: URL) {
    if (this.asking || owner.isDestroyed()) return false;
    this.asking = true;
    const t = (key: Parameters<typeof leisureText>[1]) =>
      leisureText(this.locale(), key);
    try {
      const answer = await dialog.showMessageBox(owner, {
        type: "question",
        message: t("choose"),
        detail: url.origin,
        buttons: [t("cancel"), t("open")],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return answer.response === 1 && !owner.isDestroyed();
    } finally {
      this.asking = false;
    }
  }
  async visit(owner: BrowserWindow, raw: unknown) {
    const url = webAddress(raw);
    if (!url) throw new Error("Invalid HTTPS address");
    if (!(await this.approve(owner, url))) return false;
    if (!this.win) this.create();
    if (this.win!.isMinimized()) this.win!.restore();
    this.win!.show();
    this.navigate!(url);
    return true;
  }
  private create() {
    const toolbar = join(this.directory, "../build/browser.html");
    const prefs = {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      devTools: false,
      spellcheck: false,
    };
    const win = (this.win = new BrowserWindow({
      width: 1180,
      height: 820,
      minWidth: 620,
      minHeight: 400,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        ...prefs,
        preload: join(this.directory, "browser.cjs"),
      },
    }));
    const bar = win.webContents;
    bar.setWindowOpenHandler(() => ({ action: "deny" }));
    bar.on("will-navigate", (e) => e.preventDefault());
    const isolated = session.fromPartition(`leisure-${randomUUID()}`, {
      cache: false,
    });
    isolated.setPermissionRequestHandler((_wc, _p, done) => done(false));
    isolated.setPermissionCheckHandler(() => false);
    isolated.setDevicePermissionHandler(() => false);
    isolated.on("will-download", (e) => e.preventDefault());
    const view = new WebContentsView({
      webPreferences: {
        ...prefs,
        session: isolated,
        disableDialogs: true,
        navigateOnDragDrop: false,
        autoplayPolicy: "user-gesture-required",
      },
    });
    const page = view.webContents;
    const history = page.navigationHistory;
    win.contentView.addChildView(view);
    const resize = () => {
      const [width, height] = win.getContentSize();
      view.setBounds({ x: 0, y: 80, width, height: Math.max(0, height - 80) });
    };
    win.on("resize", resize);
    resize();
    let ready = false,
      failed = false,
      origin = "",
      pending = "";
    const visits: string[] = [];
    const update = () => {
      if (!ready || bar.isDestroyed() || page.isDestroyed()) return;
      bar.send("leisure:state", {
        url: webAddress(page.getURL())?.href ?? pending,
        busy: page.isLoadingMainFrame(),
        back: history.canGoBack(),
        forward: history.canGoForward(),
        error: failed,
        visits,
        locale: this.locale(),
      } satisfies BrowserState);
    };
    const fail = () => {
      failed = true;
      update();
    };
    const navigate = (this.navigate = (url: URL) => {
      if (page.isDestroyed()) return;
      origin = url.origin;
      pending = url.href;
      failed = false;
      void page.loadURL(url.href).catch((e) => {
        if (e.code !== "ERR_ABORTED") fail();
      });
      update();
    });
    const request = async (raw: unknown, fromSite = false) => {
      const url = webAddress(raw);
      if (!url) return fail();
      try {
        if (
          (!fromSite && url.origin === origin) ||
          (await this.approve(win, url))
        )
          navigate(url);
      } catch {
        fail();
      }
    };
    // Disallow automatic redirects, local protocols and popups. A new site needs a new decision.
    isolated.webRequest.onBeforeRequest((details, done) => {
      const url = webAddress(details.url);
      const main = details.resourceType === "mainFrame";
      const media =
        !main &&
        (details.url.startsWith("blob:https://") ||
          details.url.startsWith("data:"));
      done({ cancel: !media && (!url || (main && url.origin !== origin)) });
    });
    isolated.webRequest.onHeadersReceived((details, done) => {
      const redirect = [301, 302, 303, 307, 308].includes(details.statusCode);
      if (redirect && details.resourceType === "mainFrame") fail();
      done({ cancel: redirect });
    });
    page.setWindowOpenHandler(({ url, disposition }) => {
      if (
        ["foreground-tab", "background-tab"].includes(disposition) &&
        webAddress(url)
      )
        void request(url, true);
      return { action: "deny" };
    });
    page.on("will-frame-navigate", (e) => {
      const url = webAddress(e.url);
      if (!url || (e.isMainFrame && url.origin !== origin)) {
        e.preventDefault();
        if (e.isMainFrame && url) void request(url.href);
      }
    });
    page.on("will-redirect", (e) => e.preventDefault());
    page.on("will-attach-webview", (e) => e.preventDefault());
    page.on("will-prevent-unload", (e) => e.preventDefault());
    page.on("did-start-loading", update);
    page.on("did-stop-loading", update);
    page.on("did-fail-load", (_, code, _desc, _url, main) => {
      if (main && code !== -3) fail();
    });
    page.on("render-process-gone", fail);
    page.on("did-navigate", (_, raw) => {
      const url = webAddress(raw);
      if (url) {
        origin = url.origin;
        pending = url.href;
        failed = false;
        visits.unshift(
          `${new Date().toLocaleTimeString(this.locale())} · ${origin}`,
        );
        visits.splice(30);
      }
      update();
    });
    page.on("did-navigate-in-page", update);
    bar.ipc.on("leisure:toolbar", (event, command, raw) => {
      if (
        event.senderFrame !== bar.mainFrame ||
        event.senderFrame.url !== pathToFileURL(toolbar).href ||
        page.isDestroyed()
      )
        return;
      switch (command) {
        case "ready":
          ready = true;
          update();
          break;
        case "go":
          void request(raw);
          break;
        case "stop":
          page.stop();
          update();
          break;
        case "reload":
          failed = false;
          page.reload();
          break;
        case "back":
        case "forward": {
          const index =
            history.getActiveIndex() + (command === "back" ? -1 : 1);
          if (index < 0 || index >= history.length()) break;
          const target = webAddress(history.getEntryAtIndex(index)?.url);
          if (target) {
            origin = target.origin;
            history.goToIndex(index);
          }
          break;
        }
      }
    });
    win.on("closed", () => {
      this.win = undefined;
      this.navigate = undefined;
      ready = false;
      if (!page.isDestroyed()) page.close();
      isolated.webRequest.onBeforeRequest((_details, done) =>
        done({ cancel: true }),
      );
      isolated.webRequest.onHeadersReceived(null);
      void isolated.closeAllConnections();
      void isolated.clearStorageData();
    });
    void win.loadFile(toolbar).catch(() => {
      if (!win.isDestroyed()) win.destroy();
    });
  }
}
