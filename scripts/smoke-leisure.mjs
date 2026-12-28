import { _electron as electron } from "playwright-core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const profile = await mkdtemp(join(tmpdir(), "lf-rest-"));
const packaged = process.argv.includes("--packaged");
// Five seconds of silence; no external media or network requests.
function wav() {
  const samples = 40000,
    b = Buffer.alloc(44 + samples * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples * 2, 40);
  return b;
}
let app;
try {
  app = await electron.launch({
    ...(packaged
      ? {
          executablePath: join(
            process.cwd(),
            "release",
            "win-unpacked",
            "LeenFlow.exe",
          ),
        }
      : {}),
    args: [...(packaged ? [] : ["."]), `--user-data-dir=${profile}`],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "",
      LEENFLOW_SMOKE_PROFILE: profile,
    },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  await page.locator("#prompt").waitFor();
  assert.equal(
    await app.evaluate(({ app }) => app.getPath("userData")),
    profile,
  );
  const net = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) net.push(r.url());
  });
  const root = page.locator("dialog.arcade");
  const tab = (id) => root.locator(`[data-section="${id}"]`).click();
  const btn = (name) => root.getByRole("button", { name, exact: true });
  const shot = async (id) => {
    if (process.argv.includes("--shots"))
      await page.screenshot({ path: `release/ui-0.1.7-${id}.png` });
  };
  await page.setViewportSize({ width: 940, height: 680 });
  await page.locator(".game-trigger").click();
  await root.locator(".rest-sites").first().waitFor();
  await shot("browse");
  assert.equal(await root.locator(".rest-sites button").count(), 12);
  await tab("reader");
  const book = root.locator('input[accept*=".txt"]');
  await book.setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      '第一章 春天\n<img src="https://example.com/">\n' +
        "读书".repeat(1800) +
        "\n第二章 秋天\n后记",
    ),
  });
  await root.locator("article").waitFor();
  assert.equal(await root.locator("article img").count(), 0);
  await btn("添加书签").click();
  await root.getByLabel("章节目录").selectOption({ label: "第二章 秋天" });
  assert.match(await root.locator("article").innerText(), /后记/);
  await btn("纸张色").click();
  await root.getByLabel("字号").selectOption("24");
  await shot("reader");
  await btn("回到书签 · 1").click();
  assert.match(await root.locator("article").innerText(), /第一章/);
  await tab("player");
  await root
    .locator("input[multiple]")
    .setInputFiles(
      ["silence.wav", "next.wav"].map((name) => ({
        name,
        mimeType: "audio/wav",
        buffer: wav(),
      })),
    );
  const video = root.locator("video");
  await page.waitForFunction(
    () => document.querySelector("video")?.duration === 5,
  );
  await root.getByLabel("播放速度").selectOption("1.5");
  await btn("单曲循环").click();
  await btn("前进").click();
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.loop && !v.paused && v.playbackRate === 1.5;
  });
  await shot("media");
  await page.keyboard.press("Escape");
  await root.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("video").paused);
  await page.locator(".game-trigger").click();
  await btn("清空").click();
  assert.equal(await video.count(), 0);
  await tab("reader");
  assert.match(await root.locator("article").innerText(), /第一章/);
  await btn("清空").click();
  await tab("browse");
  assert.deepEqual(net, []);
  // Use a per-session HTTPS fixture in memory, including in the packaged EXE.
  await app.evaluate(({ app, dialog }) => {
    globalThis.prompts = [];
    globalThis.visited = [];
    dialog.showMessageBox = async (_win, options) => {
      globalThis.prompts.push(options.detail);
      return { response: globalThis.allow ? 1 : 0 };
    };
    app.on("session-created", (s) => {
      if (s.isPersistent()) return;
      s.protocol.handle("https", (request) => {
        globalThis.visited.push(request.url);
        return new Response(
          "<!doctype html><title>Test</title><p>Fixture</p>",
          { headers: { "Content-Type": "text/html" } },
        );
      });
    });
  });
  await btn("新华网 news.cn").click();
  await page.waitForFunction(
    () => !document.querySelector(".rest-sites button").disabled,
  );
  assert.deepEqual(await app.evaluate(() => globalThis.prompts), [
    "https://www.news.cn",
  ]);
  assert.deepEqual(await app.evaluate(() => globalThis.visited), []);
  assert.equal(
    await page.evaluate(async () => {
      try {
        await window.leenflow.visitSite("file:///a");
        return false;
      } catch {
        return true;
      }
    }),
    true,
  );
  await app.evaluate(() => {
    globalThis.allow = true;
  });
  await root.getByLabel("沪深、港股或美股代码").fill("600519");
  const newWindow = app.waitForEvent("window", {
    predicate: (p) => p.url().endsWith("browser.html"),
    timeout: 10000,
  });
  await btn("股票行情").click();
  const bar = await newWindow;
  bar.setDefaultTimeout(8000);
  await bar.waitForFunction(
    () => document.querySelector("select")?.options.length === 2,
  );
  assert.equal(
    await bar.locator("input").inputValue(),
    "https://quote.eastmoney.com/sh600519.html",
  );
  assert.equal(await bar.evaluate(() => typeof window.leenflow), "undefined");
  assert.deepEqual(
    await app.evaluate(async ({ BrowserWindow, session }) => {
      const win = BrowserWindow.getAllWindows().find((w) =>
        w.webContents.getURL().endsWith("browser.html"),
      );
      const wc = win.contentView.children.find(
        (c) => c.webContents && c.webContents !== win.webContents,
      ).webContents;
      return [
        wc.session !== session.defaultSession,
        wc.session.isPersistent(),
        await wc.executeJavaScript(
          "[typeof window.leenflow,typeof require,document.title]",
        ),
      ];
    }),
    [true, false, ["undefined", "undefined", "Test"]],
  );
  await bar.locator("input").fill("http://example.com");
  await bar.locator("input").press("Enter");
  await bar.locator("[role=status]").filter({ hasText: "拦截" }).waitFor();
  assert.equal(
    await app.evaluate(() =>
      globalThis.visited.some((url) => url.startsWith("http:")),
    ),
    false,
  );
  await bar.locator("input").fill("example.com/read?topic=test");
  await bar.locator("input").press("Enter");
  await bar.waitForFunction(
    () =>
      document.querySelector("strong")?.textContent === "https://example.com",
  );
  assert.equal(
    (await bar.locator("select").innerText()).includes("topic"),
    false,
  );
  await bar.locator("#back").click();
  await bar.waitForFunction(
    () =>
      document.querySelector("strong").textContent ===
      "https://quote.eastmoney.com",
  );
  await bar.locator("#forward").click();
  await bar.waitForFunction(
    () =>
      document.querySelector("strong").textContent === "https://example.com",
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().endsWith("browser.html"))
      .close(),
  );
  assert.equal(
    await page.evaluate(
      async () => (await window.leenflow.getState()).tasks.length,
    ),
    0,
  );
  await page.keyboard.press("Escape");
  for (const locale of ["en", "de", "es", "ja", "ko", "fr", "zh-TW", "zh-CN"]) {
    await page.locator(".lf-topbar select").selectOption(locale);
    await page.waitForFunction(
      (l) => document.documentElement.lang === l,
      locale,
    );
    await page.locator(".game-trigger").click();
    for (const id of ["reader", "player", "browse"]) {
      await tab(id);
      assert.ok(
        await root.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `${locale} ${id}`,
      );
    }
    await page.keyboard.press("Escape");
  }
  await page.locator(".lf-sidebar footer button").click();
  for (const [name, theme] of [
    ["炫黑", "dark"],
    ["科技", "technology"],
    ["可爱", "cute"],
    ["清新", "fresh"],
    ["炫酷", "cool"],
    ["黑金", "black-gold"],
    ["护眼", "eye-care"],
    ["默认", "default"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForFunction(
      (id) => document.documentElement.dataset.theme === id,
      theme,
    );
    await page.locator(".game-trigger").click();
    await root.locator(".rest-sites").first().waitFor();
    assert.ok(
      await root.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.keyboard.press("Escape");
  }
  console.log(
    "PASS: local book, chapters, bookmark, audio queue, pause, consent, isolated browser, history and locales.",
  );
} finally {
  await app?.close();
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
