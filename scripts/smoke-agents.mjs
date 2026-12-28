import { _electron as electron } from "playwright-core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createServer } from "node:http";
const profile = await mkdtemp(join(tmpdir(), "lf-agents-"));
const packaged = process.argv.includes("--packaged");
const requests = [];
const service = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    requests.push(JSON.parse(body));
    const content = body.includes("LeenFlow benchmark 1")
      ? "43"
      : "agent-result";
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      `data: ${JSON.stringify({ choices: [{ delta: { content } }], usage: { prompt_tokens: 30, completion_tokens: 6, total_tokens: 36, cost_usd: 0.01 } })}\n\ndata: [DONE]\n\n`,
    );
  });
});
await new Promise((resolve) => service.listen(0, "127.0.0.1", resolve));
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
  page.setDefaultTimeout(9000);
  await page.locator("#prompt").waitFor();
  assert.equal(
    await app.evaluate(({ app }) => app.getPath("userData")),
    profile,
  );
  const model = await page.evaluate(
    (baseUrl) =>
      window.leenflow.saveProvider({
        name: "Local agent",
        kind: "openai-compatible",
        baseUrl,
        model: "smoke-model",
        enabled: true,
      }),
    `http://127.0.0.1:${service.address().port}/v1`,
  );
  const center = page.locator(".agent-center");
  const tab = (id) => center.locator(`[data-hub="${id}"]`).click();
  const open = () => page.locator("[data-page=agents]").click();
  const button = (name) => center.getByRole("button", { name, exact: true });
  await page.reload();
  await open();
  assert.equal(await center.locator("[data-person]").count(), 19);
  await tab("memory");
  await center.locator("[data-memory]").fill("我喜欢短文");
  await button("保存").click();
  await center.locator("article").waitFor();
  await page.reload();
  await open();
  await center.locator("[data-person=writer]").click();
  await center.locator("[data-goal]").fill("写一个小故事");
  await center.locator("select").selectOption("auto");
  assert.equal(await center.locator("input:checked").count(), 0);
  await center.getByText("我喜欢短文", { exact: true }).click();
  assert.equal(await center.locator("select").inputValue(), "confirm");
  await center.locator("[data-agent-send]").click();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.status ===
      "awaiting-approval",
  );
  assert.equal(requests.length, 0);
  await page.evaluate(async () => {
    const api = window.leenflow;
    await api.approveStep((await api.getState()).tasks[0].id);
  });
  await page.getByText("agent-result", { exact: true }).first().waitFor();
  assert.match(JSON.stringify(requests[0]), /我喜欢短文/);
  await open();
  await tab("teams");
  await center.locator('input[placeholder="名称"]').fill("Team");
  for (const n of ["总控智能体", "写作专家", "数据分析师"])
    await center.getByText(n, { exact: true }).click();
  await button("保存").click();
  await center.locator("article").waitFor();
  await page.locator("[data-page=usage]").click();
  await page.locator("[data-strategy]").selectOption("cheap");
  await page.locator(".routing-panel form button").click();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).settings.policy?.strategy === "cheap",
  );
  await page.locator("[data-benchmark]").click();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.status ===
      "awaiting-approval",
  );
  assert.equal(requests.length, 1);
  await page.evaluate(async () => {
    const api = window.leenflow;
    await api.approveStep((await api.getState()).tasks[0].id);
  });
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.status === "completed",
  );
  await page.locator("[data-page=usage]").click();
  await page.locator(".routing-panel").getByText(/1\/1/).waitFor();
  assert.equal(requests.length, 2);
  assert.doesNotMatch(JSON.stringify(requests[1]), /我喜欢短文/);
  console.log(
    "PASS: routing policy and approved benchmark without private context",
  );
  console.log(
    "PASS: agent presets, persistent memory, explicit attach, model approval, team setup.",
  );
} finally {
  await app?.close();
  service.close();
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
