import { _electron as electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const profile = await mkdtemp(join(tmpdir(), "lf-plugin-smoke-"));
const toolRequests = [];
const modelRequests = [];
const server = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const json = body ? JSON.parse(body) : {};
  res.setHeader("Content-Type", "application/json");
  if (req.url === "/mcp") {
    if (json.method === "notifications/initialized") {
      res.writeHead(202).end();
      return;
    }
    let result;
    if (json.method === "initialize") {
      result = {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "offline-smoke", version: "1" },
      };
    } else if (json.method === "tools/list") {
      result = {
        tools: [
          {
            name: "get_note",
            description: "Retrieve an offline test note",
            inputSchema: {
              type: "object",
              properties: { topic: { type: "string" } },
              required: ["topic"],
              additionalProperties: false,
            },
          },
        ],
      };
    } else if (json.method === "tools/call") {
      toolRequests.push(json.params);
      result = { content: [{ type: "text", text: "OFFLINE_TOOL_RESULT" }] };
    } else {
      res.writeHead(400).end();
      return;
    }
    res.end(JSON.stringify({ jsonrpc: "2.0", id: json.id, result }));
    return;
  }
  if (req.url === "/v1/chat/completions") {
    modelRequests.push(json);
    const hasResult = json.messages.some((m) => m.role === "tool");
    res.end(
      JSON.stringify({
        choices: [
          {
            finish_reason: hasResult ? "stop" : "tool_calls",
            message: hasResult
              ? { role: "assistant", content: "PLUGIN_TASK_DONE" }
              : {
                  role: "assistant",
                  content: "",
                  tool_calls: [
                    {
                      id: "smoke-call",
                      type: "function",
                      function: {
                        name: "lf_tool_0",
                        arguments: '{"topic":"test"}',
                      },
                    },
                  ],
                },
          },
        ],
      }),
    );
    return;
  }
  res.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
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
  const skillPath = join(profile, "SKILL.md");
  await writeFile(
    skillPath,
    "---\nname: smoke-writing\ndescription: Desktop import test\n---\nUse the marker SKILL_CONTEXT_MARKER in your guidance.",
    "utf8",
  );
  await desktop.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [path],
    });
  }, skillPath);
  const setup = await window.evaluate(async (base) => {
    const api = globalThis.leenflow;
    const skill = await api.importSkill();
    if (!skill || skill.enabled)
      throw new Error("Imported skill must start disabled");
    await api.setPluginEnabled(skill.id, true);
    let plugin = await api.saveMcpPlugin({
      name: "Offline MCP",
      url: `${base}/mcp`,
      enabled: false,
    });
    plugin = await api.refreshPlugin(plugin.id);
    if (plugin.tools.length !== 1) throw new Error("Tool discovery failed");
    await api.setPluginEnabled(plugin.id, true);
    const provider = await api.saveProvider({
      name: "Offline tools",
      kind: "openai-compatible",
      baseUrl: base,
      model: "test-tools",
      enabled: true,
    });
    await api.updateSettings({ persistHistory: true });
    return { pluginId: plugin.id, skillId: skill.id, providerId: provider.id };
  }, base);
  await desktop.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  });
  assert.equal(
    await window.evaluate(() => globalThis.leenflow.importSkill()),
    null,
  );
  // Reload through the actual app state and inspect the rendered management page.
  await window.reload();
  await window.getByRole("button", { name: "插件", exact: true }).click();
  await window.getByText("Offline MCP", { exact: true }).waitFor();
  await window.getByText("smoke-writing", { exact: true }).first().waitFor();
  for (const width of [940, 1024, 1440]) {
    await window.setViewportSize({ width, height: 900 });
    assert.equal(
      await window.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
  }
  for (const locale of ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "fr", "de"]) {
    await window.locator(".lf-topbar select").selectOption(locale);
    await window.waitForFunction(
      (l) => document.documentElement.lang === l,
      locale,
    );
    assert.equal(
      await window
        .locator(".plugins-page h1")
        .innerText()
        .then((s) => s.trim().length > 0),
      true,
    );
  }
  await window.locator(".lf-topbar select").selectOption("zh-CN");
  await window
    .getByRole("button", { name: "添加 MCP 服务", exact: true })
    .click();
  await window
    .getByRole("dialog")
    .getByLabel("名称", { exact: true })
    .fill("UI added MCP");
  await window
    .getByRole("dialog")
    .getByLabel("MCP 服务地址", { exact: true })
    .fill(`${base}/mcp`);
  await window
    .getByRole("dialog")
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await window.getByText("UI added MCP", { exact: true }).waitFor();
  await window
    .getByRole("button", { name: "添加 MCP 服务", exact: true })
    .click();
  await window.keyboard.press("Escape");
  assert.equal(await window.getByRole("dialog").count(), 0);
  const taskId = await window.evaluate(
    async ({ pluginId, skillId, providerId }) => {
      const api = globalThis.leenflow;
      const task = await api.createTask({
        prompt: "Find my test note",
        mode: "confirm",
        localOnly: true,
        preferredProviderId: providerId,
        pluginIds: [pluginId, skillId],
      });
      await api.startTask(task.id);
      await api.approveStep(task.id);
      return task.id;
    },
    setup,
  );
  await window.waitForFunction(async (id) => {
    const task = (await globalThis.leenflow.getState()).tasks.find(
      (t) => t.id === id,
    );
    return task?.toolCalls?.[0]?.status === "awaiting-approval";
  }, taskId);
  assert.equal(toolRequests.length, 0, "MCP tool ran before approval");
  await window.reload();
  // Open the actual conversation through the task-board's existing recent list.
  await window
    .getByRole("button", { name: "Find my test note", exact: true })
    .click();
  await window.getByText("get_note", { exact: true }).first().waitFor();
  const pending = await window.evaluate(
    async (id) =>
      (await globalThis.leenflow.getState()).tasks.find((t) => t.id === id)
        .toolCalls[0],
    taskId,
  );
  await assert.rejects(
    window.evaluate(
      ({ id }) => globalThis.leenflow.approveTool("wrong-task", id),
      pending,
    ),
  );
  await window
    .getByRole("button", { name: "批准本次工具调用", exact: true })
    .click();
  await window.waitForFunction(
    async (id) =>
      (await globalThis.leenflow.getState()).tasks.find((t) => t.id === id)
        ?.status === "completed",
    taskId,
  );
  await window.getByText("PLUGIN_TASK_DONE", { exact: true }).waitFor();
  assert.equal(toolRequests.length, 1);
  assert.equal(toolRequests[0].name, "get_note");
  assert.ok(
    modelRequests[0].messages.some((m) =>
      m.content?.includes("SKILL_CONTEXT_MARKER"),
    ),
  );
  assert.ok(
    modelRequests[1].messages.some(
      (m) => m.role === "tool" && m.content.includes("OFFLINE_TOOL_RESULT"),
    ),
  );
  await window.locator(".plugin-picker summary").click();
  await window
    .locator(".plugin-picker")
    .getByRole("checkbox", { name: "Offline MCP MCP", exact: true })
    .check();
  assert.equal(await window.locator(".plugin-picker input:checked").count(), 1);
  await window.getByRole("button", { name: "新建对话", exact: true }).click();
  assert.equal(await window.locator(".plugin-picker input:checked").count(), 0);
  await window
    .getByRole("button", { name: "Find my test note", exact: true })
    .click();
  const disk = JSON.parse(
    await readFile(join(profile, "leenflow.json"), "utf8"),
  );
  assert.equal(disk.tasks[0].toolCalls[0].status, "completed");
  // Revocation cancels a second waiting task and makes the approval unusable.
  const cancelled = await window.evaluate(async ({ pluginId, providerId }) => {
    const api = globalThis.leenflow;
    const task = await api.createTask({
      prompt: "Second note",
      mode: "auto",
      localOnly: true,
      preferredProviderId: providerId,
      pluginIds: [pluginId],
    });
    // Start in confirm to test revocation without a tool side effect.
    await api.cancelTask(task.id);
    const next = await api.continueTask(task.id, {
      prompt: "Second note",
      mode: "confirm",
      localOnly: true,
      preferredProviderId: providerId,
      pluginIds: [pluginId],
    });
    await api.startTask(next.id);
    await api.approveStep(next.id);
    return next.id;
  }, setup);
  await window.waitForFunction(
    async (id) =>
      (await globalThis.leenflow.getState()).tasks.find((t) => t.id === id)
        ?.toolCalls?.[0]?.status === "awaiting-approval",
    cancelled,
  );
  await window.evaluate(
    (id) => globalThis.leenflow.setPluginEnabled(id, false),
    setup.pluginId,
  );
  await window.waitForFunction(
    async (id) =>
      (await globalThis.leenflow.getState()).tasks.find((t) => t.id === id)
        ?.status === "cancelled",
    cancelled,
  );
  assert.equal(toolRequests.length, 1);
  await window.evaluate(async ({ pluginId, skillId }) => {
    await globalThis.leenflow.deletePlugin(pluginId);
    await globalThis.leenflow.deletePlugin(skillId);
  }, setup);
  console.log(
    "Plugin desktop smoke passed: import, discovery, management UI, skill context, tool approval, native tool result, audit, cancellation and revocation.",
  );
} finally {
  if (desktop) await desktop.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
