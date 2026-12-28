import { _electron as electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import sharp from "sharp";

// Real Electron renderer + preload + IPC + local HTTP SSE, without external AI calls.
const profile = await mkdtemp(join(tmpdir(), "leenflow-smoke-"));
const { version } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
const requests = [];
const server = createServer((request, response) => {
  if (request.url === "/v1/models") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "smoke-model" }] }));
    return;
  }
  if (request.url === "/v1/chat/completions" && request.method === "POST") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push(JSON.parse(body));
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      response.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: "灵流桌面端集成测试" } }] })}\n\n`,
      );
      setTimeout(() => {
        response.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: "成功。\n\n核心修改点：生成示例文件。\n\n```typescript filename=example.ts\nexport const answer = 42;\n```" } }] })}\n\n`,
        );
        response.end("data: [DONE]\n\n");
      }, 220);
    });
    return;
  }
  response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
let desktop;
try {
  desktop = await electron.launch({
    args: [".", `--user-data-dir=${profile}`],
    env: {
      ...process.env,
      LEENFLOW_SMOKE_PROFILE: profile,
      ELECTRON_RUN_AS_NODE: "",
    },
    timeout: 30000,
  });
  const window = await desktop.firstWindow();
  await window.waitForFunction(() => Boolean(globalThis.leenflow));
  await window.waitForSelector("#root > *");
  const info = await window.evaluate(async () => {
    const state = await globalThis.leenflow.getState();
    return {
      version: state.version,
      tasks: state.tasks.length,
      nodeExposed: typeof globalThis.require !== "undefined",
    };
  });
  assert.equal(info.version, version);
  assert.equal(info.nodeExposed, false);
  const backgroundFile = join(profile, "background.png");
  const exportedFile = join(profile, "exported.txt");
  await writeFile(
    backgroundFile,
    await sharp({
      create: { width: 16, height: 16, channels: 3, background: "#678888" },
    })
      .png()
      .toBuffer(),
  );
  await desktop.evaluate(
    ({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [paths.backgroundFile],
      });
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: paths.exportedFile,
      });
    },
    { backgroundFile, exportedFile },
  );
  const imageCheck = await window.evaluate(async () => {
    const api = globalThis.leenflow;
    const image = await api.chooseBackground();
    if (!image?.startsWith("data:image/jpeg;base64,"))
      throw new Error("Image reencoding failed");
    await api.updateSettings({ backgroundImage: image, theme: "custom" });
    const saved = await api.exportArtifact({
      name: "../../example.txt",
      content: "Generated export test",
    });
    await api.updateSettings({ theme: "default", backgroundImage: "" });
    return { saved, theme: (await api.getState()).settings.theme };
  });
  assert.equal(imageCheck.saved, true);
  assert.equal(imageCheck.theme, "default");
  assert.equal(await readFile(exportedFile, "utf8"), "Generated export test");
  await desktop.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
    dialog.showSaveDialog = async () => ({ canceled: true });
  });
  const canceled = await window.evaluate(async () => ({
    image: await globalThis.leenflow.chooseBackground(),
    saved: await globalThis.leenflow.exportArtifact({
      name: "cancel.txt",
      content: "Must not overwrite",
    }),
  }));
  assert.equal(canceled.image, null);
  assert.equal(canceled.saved, false);
  assert.equal(await readFile(exportedFile, "utf8"), "Generated export test");
  await desktop.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, exportedFile);
  const result = await window.evaluate(async (url) => {
    const api = globalThis.leenflow;
    const provider = await api.saveProvider({
      name: "离线集成测试",
      kind: "openai-compatible",
      baseUrl: url,
      model: "smoke-model",
      enabled: true,
    });
    const connection = await api.testProvider(provider.id);
    if (!connection.ok) throw new Error("Connection failed");
    const task = await api.createTask({
      prompt: "用一句话介绍灵流",
      mode: "confirm",
      preferredProviderId: provider.id,
      localOnly: true,
    });
    await api.startTask(task.id);
    const awaiting = (await api.getState()).tasks.find(
      (item) => item.id === task.id,
    );
    if (awaiting.status !== "awaiting-approval")
      throw new Error("Confirmation gate missing");
    await api.approveStep(task.id);
    const finished = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        unsubscribe();
        reject(new Error("Task timeout"));
      }, 10000);
      const unsubscribe = api.onTaskUpdated((update) => {
        if (
          update.id === task.id &&
          ["completed", "failed"].includes(update.status)
        ) {
          clearTimeout(timer);
          unsubscribe();
          resolve(update);
        }
      });
    });
    const waitForTask = (taskId) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          unsubscribe();
          reject(new Error("Task timeout"));
        }, 10000);
        const unsubscribe = api.onTaskUpdated((update) => {
          if (
            update.id === taskId &&
            ["completed", "failed"].includes(update.status)
          ) {
            clearTimeout(timer);
            unsubscribe();
            resolve(update);
          }
        });
      });
    const followUp = await api.continueTask(task.id, {
      prompt: "请根据刚才的回答继续解释",
      mode: "confirm",
      preferredProviderId: provider.id,
      localOnly: true,
    });
    if (followUp.turns.length !== 1)
      throw new Error("Conversation history missing");
    await api.startTask(task.id);
    const followAwaiting = (await api.getState()).tasks.find(
      (t) => t.id === task.id,
    );
    if (followAwaiting.status !== "awaiting-approval")
      throw new Error("Follow-up confirmation missing");
    const waiting = waitForTask(task.id);
    await api.approveStep(task.id);
    const continued = await waiting;
    const workspace = await api.saveWorkspace({ name: "Smoke workspace" });
    const project = await api.saveProject({
      workspaceId: workspace.id,
      name: "Smoke project",
      description: "Isolated test",
    });
    const scoped = await api.createTask({
      prompt: "hello",
      mode: "confirm",
      preferredProviderId: provider.id,
      localOnly: true,
      workspaceId: workspace.id,
      projectId: project.id,
    });
    if (scoped.projectId !== project.id) throw new Error("Task scope missing");
    await api.cancelTask(scoped.id);
    await api.deleteWorkspace(workspace.id);
    if (!(await api.getState()).tasks.some((t) => t.id === task.id))
      throw new Error("Cross-workspace history deleted");
    await api.deleteProvider(provider.id);
    await api.deleteTask(task.id);
    return continued;
  }, `http://127.0.0.1:${port}/v1`);
  assert.equal(result.status, "completed", result.error);
  assert.ok(result.steps[0].output.includes("灵流桌面端集成测试成功。"));
  assert.equal(result.turns.length, 1);
  assert.ok(
    requests[1].messages.some(
      (m) =>
        m.role === "assistant" && m.content.includes("灵流桌面端集成测试成功"),
    ),
  );
  assert.ok(
    requests[1].messages.some(
      (m) => m.role === "user" && m.content.includes("用一句话介绍灵流"),
    ),
  );
  const layout = await window.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: innerWidth,
    text: document.body.innerText,
  }));
  assert.ok(layout.text.includes("灵流"));
  assert.ok(layout.scrollWidth <= layout.width + 1, "Desktop layout overflows");
  await window.getByRole("button", { name: "模型与连接", exact: true }).click();
  await window.getByRole("button", { name: "添加连接", exact: true }).click();
  await window.getByLabel("连接名称", { exact: true }).fill("界面连接测试");
  await window.getByLabel("API 服务地址").fill(`http://127.0.0.1:${port}/v1`);
  await window.getByLabel("模型名称", { exact: true }).fill("smoke-model");
  await window.getByRole("button", { name: "保存连接", exact: true }).click();
  await window
    .getByRole("heading", { name: "界面连接测试", exact: true })
    .waitFor();
  await window.getByRole("button", { name: "测试连接", exact: true }).click();
  await window.getByRole("status").filter({ hasText: "连接成功" }).waitFor();
  await window.getByRole("button", { name: "新建对话", exact: true }).click();
  await window.getByLabel("描述你的任务").fill("写一段产品介绍");
  await window.getByRole("button", { name: "发送", exact: true }).click();
  await window
    .getByRole("button", { name: "确认并执行这一步", exact: true })
    .waitFor();
  await window
    .getByRole("button", { name: "确认并执行这一步", exact: true })
    .click();
  await window
    .locator(".step-output")
    .filter({ hasText: "灵流桌面端集成测试成功。" })
    .waitFor();
  await window.waitForFunction(() =>
    document.querySelector(".status.completed"),
  );
  const artifact = window.locator(".artifact-card").first();
  await artifact.waitFor();
  assert.equal(await artifact.locator("details").getAttribute("open"), null);
  await artifact.locator("summary").click();
  assert.equal(
    await artifact.locator("pre").innerText(),
    "export const answer = 42;",
  );
  await artifact
    .getByRole("button", { name: "另存为… example.ts", exact: true })
    .click();
  await window.getByRole("status").filter({ hasText: "文件已保存" }).waitFor();
  assert.equal(
    await readFile(exportedFile, "utf8"),
    "export const answer = 42;",
  );
  await artifact
    .getByRole("button", { name: "侧栏查看 example.ts", exact: true })
    .click();
  const drawer = window.getByRole("dialog");
  await drawer
    .getByRole("heading", { name: "example.ts", exact: true })
    .waitFor();
  assert.equal(
    await drawer.locator("pre").innerText(),
    "export const answer = 42;",
  );
  assert.ok((await drawer.innerText()).includes("尚未修改"));
  await drawer.getByRole("button", { name: "复制", exact: true }).click();
  await drawer.getByRole("status").filter({ hasText: "已复制" }).waitFor();
  await window.screenshot({
    path: join(process.cwd(), "release", `ui-${version}-artifact.png`),
  });
  assert.equal(
    await desktop.evaluate(({ clipboard }) => clipboard.readText()),
    "export const answer = 42;",
  );
  await desktop.evaluate(({ dialog }) => {
    dialog.showSaveDialog = async () => ({ canceled: true });
  });
  await drawer.getByRole("button", { name: "另存为…", exact: true }).click();
  assert.equal(
    await readFile(exportedFile, "utf8"),
    "export const answer = 42;",
  );
  await drawer.getByRole("button", { name: "关闭", exact: true }).focus();
  await window.keyboard.press("Shift+Tab");
  assert.equal(
    await window.evaluate(() =>
      Boolean(document.activeElement?.closest("dialog[open]")),
    ),
    true,
  );
  await window.keyboard.press("Escape");
  assert.equal(await window.getByRole("dialog").count(), 0);
  assert.equal(
    await artifact
      .getByRole("button", { name: "侧栏查看 example.ts", exact: true })
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await desktop.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, exportedFile);
  const clipboardBoundary = await window.evaluate(async () => {
    try {
      await globalThis.leenflow.writeClipboardText({ path: "arbitrary" });
      return false;
    } catch {
      return true;
    }
  });
  assert.equal(clipboardBoundary, true);
  await artifact
    .getByRole("button", { name: "复制 example.ts", exact: true })
    .click();
  await window.getByRole("status").filter({ hasText: "已复制" }).waitFor();
  assert.equal(
    await desktop.evaluate(({ clipboard }) => clipboard.readText()),
    "export const answer = 42;",
  );
  await window
    .getByRole("button", { name: "侧栏查看 example.ts", exact: true })
    .first()
    .focus();
  await window.keyboard.press("Control+k");
  assert.equal(await window.getByRole("dialog").count(), 1);
  const quick = window.getByRole("dialog");
  await quick.getByRole("combobox").fill("写一段产品介绍");
  assert.equal(await quick.getByRole("option").count(), 1);
  await quick.getByRole("combobox").fill("不存在的搜索xyz");
  assert.equal(await quick.getByRole("option").count(), 0);
  await quick.getByRole("combobox").fill("产品介绍");
  await window.keyboard.press("ArrowDown");
  await window.keyboard.press("Enter");
  await window
    .getByRole("heading", { name: "写一段产品介绍", exact: true })
    .waitFor();
  assert.equal(await window.getByRole("dialog").count(), 0);
  await window.getByLabel("描述你的任务").fill("请继续解释上一轮的核心修改点");
  await window.getByRole("button", { name: "发送", exact: true }).click();
  await window
    .getByRole("button", { name: "确认并执行这一步", exact: true })
    .click();
  await window.waitForFunction(
    () =>
      document.querySelectorAll(".conversation-round").length === 2 &&
      document.querySelector(".status.completed"),
  );
  assert.ok(
    requests
      .at(-1)
      .messages.some(
        (m) => m.role === "assistant" && m.content.includes("核心修改点"),
      ),
  );
  await window.getByRole("button", { name: "任务看板", exact: true }).click();
  await window
    .getByRole("heading", { name: "任务看板", exact: true })
    .waitFor();
  assert.equal(await window.locator(".task-board-card").count(), 1);
  await window.getByLabel("搜索任务和模型").fill("不存在的任务xyz");
  assert.equal(await window.locator(".task-board-card").count(), 0);
  await window.getByLabel("搜索任务和模型").fill("smoke-model");
  assert.equal(await window.locator(".task-board-card").count(), 1);
  await window.getByLabel("结束状态").selectOption("failed");
  assert.equal(await window.locator(".task-board-card").count(), 0);
  await window.getByLabel("结束状态").selectOption("all");
  await window.locator(".board-open").first().click();
  await window
    .getByRole("heading", { name: "写一段产品介绍", exact: true })
    .waitFor();
  const requestCount = requests.length;
  const button = (name) => window.getByRole("button", { name, exact: true });
  const prompt = window.locator("#prompt");
  await button("置顶对话").click();
  await button("取消置顶").waitFor();
  await button("重命名").click();
  await window.getByRole("dialog").locator("input").fill("归档示例");
  await button("保存").click();
  await window.getByRole("heading", { name: "归档示例" }).waitFor();
  await button("导出对话文本").click();
  await window.getByRole("status").filter({ hasText: "文件已保存" }).waitFor();
  assert.match(
    await readFile(exportedFile, "utf8"),
    /归档示例[\s\S]+产品介绍[\s\S]+请继续解释/,
  );
  await button("复用问题 1").click();
  assert.equal(await prompt.inputValue(), "写一段产品介绍");
  await prompt.fill("未发送的追问");
  assert.equal(await prompt.inputValue(), "未发送的追问");
  await window.locator(".composer-controls input[type=checkbox]").check();
  await button("新建对话").click();
  assert.equal(await prompt.inputValue(), "");
  await prompt.fill("独立草稿");
  await button("提示词库").click();
  const library = window.getByRole("dialog");
  await button("用草稿创建").click();
  assert.equal(await library.locator("textarea").inputValue(), "独立草稿");
  await library.getByLabel("名称").fill("本地复盘");
  await library
    .locator("textarea")
    .fill("总结 {{项目名称}}，列出 {{项目名称}} 的进展");
  await button("保存").click();
  await library.getByRole("heading", { name: "本地复盘" }).waitFor();
  assert.equal(await button("填入输入框").isDisabled(), true);
  await library.getByLabel("项目名称").fill("示例");
  assert.equal(
    await library.locator("pre").innerText(),
    "总结 示例，列出 示例 的进展",
  );
  await window.screenshot({
    path: join(process.cwd(), "release", `ui-${version}-library.png`),
  });
  await button("填入输入框").click();
  assert.equal(
    await prompt.inputValue(),
    "独立草稿\n\n总结 示例，列出 示例 的进展",
  );
  await button("对话记录").click();
  await window.getByLabel("仅置顶").check();
  await window.getByLabel("搜索对话").fill("桌面端集成测试");
  await window.locator(".history-list .empty-state").waitFor();
  await window.getByLabel("搜索回答正文").check();
  await window.locator(".history-list article button").first().click();
  await window.waitForFunction(
    () =>
      document.activeElement ===
      document.querySelectorAll(".conversation-round")[1],
  );
  assert.equal(await prompt.inputValue(), "未发送的追问");
  assert.equal(
    await window.locator(".composer-controls input[type=checkbox]").isChecked(),
    true,
  );
  await button("新建对话").click();
  assert.ok((await prompt.inputValue()).startsWith("独立草稿"));
  assert.equal(
    requests.length,
    requestCount,
    "Draft or template sent a request without consent",
  );
  await prompt.fill("");
  console.log(
    "PASS: scoped drafts, templates, variable preview, history pin/rename/body match/jump and real transcript export",
  );
  const boardPending = await window.evaluate(async () => {
    const api = globalThis.leenflow;
    const provider = (await api.getState()).providers[0];
    const task = await api.createTask({
      prompt: "看板取消测试",
      mode: "confirm",
      preferredProviderId: provider.id,
      localOnly: true,
    });
    await api.startTask(task.id);
    return task.id;
  });
  await window.getByRole("button", { name: "任务看板", exact: true }).click();
  await window
    .getByRole("button", { name: "取消任务 看板取消测试", exact: true })
    .click();
  await window.waitForFunction(
    async (id) =>
      (await globalThis.leenflow.getState()).tasks.find((t) => t.id === id)
        ?.status === "cancelled",
    boardPending,
  );
  await window
    .locator(".board-done .task-board-card")
    .filter({ hasText: "看板取消测试" })
    .waitFor();
  await window.screenshot({
    path: join(process.cwd(), "release", `ui-${version}-board.png`),
  });
  for (const width of [1440, 1024, 940]) {
    await window.setViewportSize({ width, height: 900 });
    assert.equal(
      await window.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
      `Board overflow at ${width}`,
    );
  }
  await window
    .getByRole("button", { name: "新建工作空间", exact: true })
    .click();
  await window
    .getByRole("dialog")
    .getByLabel("名称", { exact: true })
    .fill("界面工作空间");
  await window
    .getByRole("dialog")
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await window.waitForFunction(
    () =>
      document.querySelector("#workspace-select")?.selectedOptions[0]
        ?.textContent === "界面工作空间",
  );
  assert.equal(await window.locator(".recent-conversations button").count(), 0);
  await window.locator(".new-conversation").click();
  assert.equal(await prompt.inputValue(), "");
  await button("会议纪要").click();
  await library.getByLabel("会议记录").waitFor();
  assert.equal(await library.getByText("本地复盘").count(), 0);
  await window.keyboard.press("Escape");
  await prompt.fill("另一个空间的草稿");
  await window.getByRole("button", { name: "快速切换", exact: false }).click();
  assert.equal(
    await window.getByRole("dialog").getByRole("option").count(),
    0,
    "Quick switch leaked another workspace's conversation",
  );
  await window.keyboard.press("Escape");
  await window.getByRole("button", { name: "任务看板", exact: true }).click();
  assert.equal(await window.locator(".task-board-card").count(), 0);
  await window.getByRole("button", { name: "新建项目", exact: true }).click();
  await window
    .getByRole("dialog")
    .getByLabel("名称", { exact: true })
    .fill("示例项目");
  await window
    .getByRole("dialog")
    .getByLabel("描述", { exact: true })
    .fill("仅用于分类，不读取本机目录");
  await window
    .getByRole("dialog")
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await window.getByRole("button", { name: "示例项目", exact: true }).waitFor();
  await window
    .getByRole("button", { name: "重命名 示例项目", exact: true })
    .click();
  await window
    .getByRole("dialog")
    .getByLabel("名称", { exact: true })
    .fill("重命名项目");
  await window
    .getByRole("dialog")
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await window
    .getByRole("button", { name: "重命名项目", exact: true })
    .waitFor();
  await window.locator(".new-conversation").click();
  assert.equal(await prompt.inputValue(), "");
  await prompt.fill("项目草稿");
  await button("全部项目").click();
  assert.equal(await prompt.inputValue(), "另一个空间的草稿");
  await button("重命名项目").click();
  assert.equal(await prompt.inputValue(), "项目草稿");
  const configText = await readFile(join(profile, "leenflow.json"), "utf8");
  assert.ok(configText.includes("本地复盘"));
  assert.doesNotMatch(
    configText,
    /项目草稿|未发送的追问|另一个空间的草稿|独立草稿/,
  );
  const originalWorkspace = await window.evaluate(
    async () => (await globalThis.leenflow.getState()).workspaces[0].id,
  );
  await window.locator("#workspace-select").selectOption(originalWorkspace);
  await window
    .getByRole("button", { name: "设置", exact: false })
    .last()
    .click();
  const themeNames = [
    "默认",
    "炫黑",
    "科技",
    "可爱",
    "清新",
    "炫酷",
    "黑金",
    "护眼",
    "自定义图片",
  ];
  const themeIds = [
    "default",
    "dark",
    "technology",
    "cute",
    "fresh",
    "cool",
    "black-gold",
    "eye-care",
    "custom",
  ];
  for (let i = 0; i < themeNames.length; i++) {
    await window
      .getByRole("button", { name: themeNames[i], exact: true })
      .click();
    await window.waitForFunction(
      (theme) => document.documentElement.dataset.theme === theme,
      themeIds[i],
    );
  }
  await window
    .getByRole("button", { name: "选择本机图片", exact: true })
    .click();
  assert.ok(
    await window
      .evaluate(() => globalThis.leenflow.getState())
      .then(
        (s) => s.settings.theme === "custom" && !s.settings.backgroundImage,
      ),
  );
  await desktop.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [path],
    });
  }, backgroundFile);
  await window
    .getByRole("button", { name: "选择本机图片", exact: true })
    .click();
  await window.waitForFunction(
    () => document.documentElement.dataset.theme === "custom",
  );
  await window.waitForFunction(() =>
    document
      .querySelector(".lf-app")
      ?.getAttribute("style")
      ?.includes("data:image/jpeg;base64,"),
  );
  assert.ok(
    (await window.locator(".lf-app").getAttribute("style")).includes(
      "data:image/jpeg;base64,",
    ),
  );
  await window.getByRole("button", { name: "清除图片", exact: true }).click();
  await window.waitForFunction(
    () => document.documentElement.dataset.theme === "default",
  );
  const languageTests = [
    ["en", "Settings"],
    ["ja", "設定"],
    ["ko", "설정"],
    ["es", "Ajustes"],
    ["fr", "Paramètres"],
    ["de", "Einstellungen"],
    ["zh-TW", "設定"],
    ["zh-CN", "设置"],
  ];
  for (const [locale, label] of languageTests) {
    await window.locator(".lf-topbar select").selectOption(locale);
    await window.waitForFunction(
      (language) => document.documentElement.lang === language,
      locale,
    );
    await window.getByRole("heading", { name: label, exact: true }).waitFor();
    await window.locator(".lf-sidebar nav button").first().click();
    await window.locator(".draft-strip button").first().click();
    await window.locator(".template-library[open]").waitFor();
    assert.equal(await window.locator(".template-list button").count(), 7);
    assert.ok(
      await window
        .locator(".template-library")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      `Library overflow ${locale}`,
    );
    await window.keyboard.press("Escape");
    await window.locator('.lf-sidebar nav [data-page="board"]').click();
    await window.locator(".task-board-page h1").waitFor();
    assert.equal(await window.locator(".board-lane").count(), 4);
    await window.keyboard.press("Control+k");
    await window.getByRole("dialog").getByRole("combobox").waitFor();
    await window.keyboard.press("Escape");
    await window.locator(".lf-sidebar footer button").click();
    await window.getByRole("heading", { name: label, exact: true }).waitFor();
    assert.ok(await window.locator(".lf-sidebar").innerText());
    assert.equal(
      await window.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
      `Language overflow ${locale}`,
    );
  }
  await window.getByRole("button", { name: "默认", exact: true }).click();
  await window
    .getByRole("button", { name: "新建工作空间", exact: true })
    .click();
  await window.getByRole("dialog").waitFor();
  await window.keyboard.press("Escape");
  assert.equal(await window.getByRole("dialog").count(), 0);
  await window.getByRole("button", { name: "新建对话", exact: true }).click();
  await window.screenshot({
    path: join(process.cwd(), "release", `ui-${version}-default.png`),
  });
  for (const width of [1440, 1024, 940]) {
    await window.setViewportSize({ width, height: 900 });
    assert.equal(
      await window.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
      `Layout overflow at ${width}`,
    );
  }
  const config = await desktop.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(),
  );
  assert.equal(config.sandbox, true);
  assert.equal(config.contextIsolation, true);
  assert.equal(config.nodeIntegration, false);
  console.log(
    "PASS: Electron sandbox/preload, approval/SSE/context, scope CRUD, task board search/filter/cancel, Ctrl+K keyboard/scope isolation, artifact drawer/focus/copy/export, clipboard validation, background, nine appearances, eight languages and layout",
  );
  console.log(JSON.stringify(info));
} finally {
  await desktop?.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; });
  await desktop?.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
