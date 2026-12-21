import { _electron as electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

// Real Electron renderer + preload + IPC + local HTTP SSE, without external AI calls.
const profile = await mkdtemp(join(tmpdir(), "leenflow-smoke-"));
const server = createServer((request, response) => {
  if (request.url === "/v1/models") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "smoke-model" }] }));
    return;
  }
  if (request.url === "/v1/chat/completions" && request.method === "POST") {
    request.resume();
    request.on("end", () => {
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      response.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: "灵流桌面端集成测试成功。" } }] })}\n\n`,
      );
      response.end("data: [DONE]\n\n");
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
  assert.equal(info.version, "0.1.0");
  assert.equal(info.nodeExposed, false);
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
    await api.deleteProvider(provider.id);
    await api.deleteTask(task.id);
    return finished;
  }, `http://127.0.0.1:${port}/v1`);
  assert.equal(result.status, "completed", result.error);
  assert.equal(result.steps[0].output, "灵流桌面端集成测试成功。");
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
  await window
    .getByRole("button", { name: "发起新任务", exact: false })
    .click();
  await window.getByLabel("描述你的任务").fill("写一段产品介绍");
  await window.getByRole("button", { name: "开始任务", exact: true }).click();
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
    "PASS: real Electron startup, sandbox, preload IPC, model test, approval gate, local SSE completion, cleanup, layout",
  );
  console.log(JSON.stringify(info));
} finally {
  await desktop?.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
