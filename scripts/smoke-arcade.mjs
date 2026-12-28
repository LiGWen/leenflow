import { _electron as electron } from "playwright-core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const profile = await mkdtemp(join(tmpdir(), "lf-games-"));
const packaged = process.argv.includes("--packaged");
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
  page.setDefaultTimeout(7000);
  await page.locator("#prompt").waitFor();
  assert.equal(
    await app.evaluate(({ app }) => app.getPath("userData")),
    profile,
  );
  const requests = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const trigger = page.locator(".game-trigger");
  const dialog = page.locator("dialog.arcade");
  const tab = (id) => dialog.locator(`[data-game="${id}"]`).click();
  const shot = async (id) => {
    if (process.argv.includes("--shots"))
      await page.screenshot({ path: `release/ui-0.1.7-${id}.png` });
  };
  await page.setViewportSize({ width: 940, height: 720 });
  await page.locator('[data-view="everyday"]').click();
  assert.equal(await page.locator('[data-page="flow"]').count(), 0);
  await page.locator(".setup-actions button").first().click();
  await btn("Ollama").click();
  assert.equal(
    await page.locator(".modal input[type=url]").inputValue(),
    "http://127.0.0.1:11434/v1",
  );
  await page.keyboard.press("Escape");
  await page.locator('[data-view="develop"]').click();
  await page.locator(".code-page").waitFor();
  await page.locator('[data-view="pro"]').click();
  await page.locator("#prompt").fill("保留这个草稿");
  await trigger.click();
  await dialog.locator('[data-section="games"]').click();
  await dialog.locator('[data-point="112"]').click();
  assert.equal(await dialog.locator('[data-stone="2"]').count(), 1);
  await btn("撤销").click();
  assert.equal(await dialog.locator('[data-stone="1"]').count(), 0);
  await btn("本地双人").click();
  for (const i of [110, 95, 111, 96, 112, 97, 113, 98, 114]) {
    await dialog.locator(`[data-point="${i}"]`).click();
  }
  assert.equal(await dialog.locator(".winning").count(), 5);
  await shot("five");
  await tab("boxes");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await btn("下一关").click();
  await btn("7").click();
  await shot("boxes");
  await tab("gems");
  await btn("开始游戏").click();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await dialog.locator('.star-field i:not([data-gem="0"])').nth(3).waitFor();
  await shot("gems");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.locator("#prompt").inputValue(), "保留这个草稿");
  await trigger.click();
  await btn("继续游戏").waitFor();
  await tab("five");
  assert.equal(await dialog.locator(".winning").count(), 5);
  await btn("返回工作台").click();
  for (const lang of ["de", "fr", "ja", "ko", "es", "zh-TW", "en", "zh-CN"]) {
    await page.locator(".lf-topbar select").selectOption(lang);
    await page.waitForFunction(
      (l) => document.documentElement.lang === l,
      lang,
    );
    await trigger.click();
    for (const id of ["boxes", "gems", "five"]) {
      await tab(id);
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `${lang} ${id} overflow`,
      );
    }
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(requests, []);
  assert.equal(
    await page.evaluate(
      async () => (await window.leenflow.getState()).tasks.length,
    ),
    0,
  );
  await app.evaluate(({ net }) => {
    net.fetch = async (url) => {
      if (
        url !== "https://api.github.com/repos/LiGWen/leenflow/releases/latest"
      )
        throw Error("Unexpected URL");
      return Response.json({
        tag_name: "v1.2.3",
        draft: false,
        prerelease: false,
      });
    };
  });
  await page.locator(".lf-sidebar footer button").click();
  await btn("检查更新").click();
  await page.getByText("LeenFlow v1.2.3").waitFor();
  await btn("跳过此版本").click();
  await page.locator('[data-page="chat"]').click();
  await app.evaluate(async ({ dialog, BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    dialog.showMessageBoxSync = () => {
      globalThis.confirmedClose = true;
      return 0;
    };
    await new Promise((resolve) => {
      win.webContents.once("will-prevent-unload", () => resolve());
      win.close();
    });
  });
  assert.equal(await app.evaluate(() => globalThis.confirmedClose), true);
  assert.equal(await page.locator("#prompt").inputValue(), "保留这个草稿");
  console.log(
    "PASS: workspace views, setup, offline games, undo, win, level changes, pause, draft protection, 8 locales.",
  );
} finally {
  await app?.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });
  await app?.close();
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
