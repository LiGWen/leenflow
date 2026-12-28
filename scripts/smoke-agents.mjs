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
    const content = body.includes("LeenFlow plan v1")
      ? JSON.stringify([
          { member: 2, title: "Draft", instruction: "write", after: [] },
          {
            member: 3,
            title: "Analyze",
            instruction: "independent",
            after: [],
          },
          { member: 1, title: "Review", instruction: "check", after: [1, 2] },
        ])
      : body.includes('LeenFlow checkpoint v1')
        ? '[]'
      : body.includes("LeenFlow review v1")
        ? JSON.stringify([{member:2,title:'Correct',instruction:'check contradictions',after:[1,3]}])
      : body.includes("LeenFlow benchmark 1")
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
            process.env.LEENFLOW_TEST_OUTPUT ?? "release",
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
  await button('编辑').click();
  await center.locator('form button.primary').click();
  await center.locator('[data-goal]').waitFor();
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
  await page.locator('.routing-panel').getByText(/测试答对 \/ 总数 1\/1/).waitFor();
  await page.locator('.routing-panel').getByText(/算术 1\/1/).waitFor();
  assert.equal(requests.length, 2);
  assert.doesNotMatch(JSON.stringify(requests[1]), /我喜欢短文/);
  await open();
  await tab("teams");
  await center.locator("[data-team-goal]").fill("Write a brief");
  await center.locator("[data-collaborate]").click();
  const approve = async () => {
    await page.waitForFunction(
      async () =>
        (await window.leenflow.getState()).tasks[0]?.status ===
        "awaiting-approval",
    );
    await page.locator(".approval-card button.primary").click();
  };
  await approve();
  await page.waitForFunction(
    async () => (await window.leenflow.getState()).tasks[0]?.steps.length === 5,
  );
  assert.equal(requests.length, 3);
  for (let i = 0; i < 4; i++) await approve();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.status === "completed",
  );
  assert.equal(requests.length, 7);
  assert.doesNotMatch(JSON.stringify(requests[4]), /agent-result/);
  assert.match(JSON.stringify(requests[5]), /agent-result/);
  assert.equal(
    JSON.parse(requests[6].messages.at(-1).content).references.length,
    3,
  );
  await page.locator('[data-node="1"]').click();
  assert.equal(await page.locator(".team-graph path").count(), 7);
  await page.locator("[data-replay]").click();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.steps[1]?.status ===
      "awaiting-approval",
  );
  assert.equal(requests.length, 7);
  const rerun = await page.evaluate(
    async () => (await window.leenflow.getState()).tasks[0],
  );
  assert.equal(rerun.steps[2].reused, true);
  assert.equal(rerun.steps[2].requests, undefined);
  for (let i = 0; i < 3; i++) await approve();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.status === "completed",
  );
  assert.equal(requests.length, 10);
  await page.locator(".node-info input").fill("Use a new structure");
  await page.locator("[data-replan]").click();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.steps[0]?.status ===
      "awaiting-approval",
  );
  assert.equal(requests.length, 10);
  await approve();
  await page.waitForFunction(
    async () =>
      (await window.leenflow.getState()).tasks[0]?.steps[1]?.status ===
      "awaiting-approval",
  );
  assert.match(JSON.stringify(requests[10]), /Use a new structure/);
  await page.evaluate(async () => {
    const api = window.leenflow;
    await api.cancelTask((await api.getState()).tasks[0].id);
  });
  await open();
  await tab('teams');
  await center.locator('[data-team-goal]').fill('Revise a brief');
  await center.locator('[data-adaptive]').check();
  await center.locator('[data-team-mode]').selectOption('auto');
  await center.locator('[data-collaborate]').click();
  // Poll from Node: a Promise returned by an async browser predicate can be
  // treated as truthy before the IPC state snapshot has arrived.
  async function waitForTeam(prompt) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const task = await page.evaluate(async (goal) =>
        (await window.leenflow.getState()).tasks.find(t => t.team && t.prompt === goal), prompt);
      if (task && ['completed', 'failed', 'cancelled'].includes(task.status)) {
        assert.equal(task.status, 'completed', task.error);
        return task;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.fail('Team did not finish within 15 seconds');
  }
  const reviewed = await waitForTeam('Revise a brief');
  assert.ok(reviewed.adaptive);
  assert.equal(reviewed.steps.length, 7);
  assert.ok(reviewed.steps.every((s) => s.status === 'completed' && s.requests?.length === 1));
  assert.equal(requests.length, 18);
  await page.locator('.team-graph [data-node="6"]').waitFor();
  assert.equal(await page.locator('.team-graph [data-node]').count(),7);
  assert.equal(JSON.parse(requests[16].messages.at(-1).content).references.length,2);
  assert.equal(JSON.parse(requests[17].messages.at(-1).content).references.length,4);
  await page.locator('[data-page=usage]').click();
  await page.locator('[data-period=daily]').fill('1.5');
  await page.locator('[data-period=monthly]').fill('10');
  await page.locator('.routing-panel form button').click();
  await page.waitForFunction(async()=> (await window.leenflow.getState()).settings.policy?.monthly===10);
  await page.locator('[data-probe]').selectOption('coding');
  await page.locator('[data-pick-model]').check();
  await page.locator('[data-batch]').click();
  await page.waitForFunction(async()=> (await window.leenflow.getState()).tasks[0]?.status==='awaiting-approval');
  assert.equal(requests.length,18);
  await approve();
  await page.waitForFunction(async()=> (await window.leenflow.getState()).tasks[0]?.status==='completed');
  assert.equal(requests.length,19);
  assert.match(JSON.stringify(requests.at(-1)),/LeenFlow programming/);
  await open();
  await tab('teams');
  await center.locator('[data-team-goal]').fill('Drop unnecessary work');
  await center.locator('[data-adjust-plan]').check();
  await center.locator('[data-adaptive]').uncheck();
  await center.locator('[data-team-mode]').selectOption('auto');
  await center.locator('[data-collaborate]').click();
  const adjusted = await waitForTeam('Drop unnecessary work');
  assert.equal(adjusted.steps.length, 5);
  assert.ok(adjusted.adjustPlan && adjusted.steps[3].checkpoint);
  assert.equal(requests.length, 24);
  assert.equal(JSON.parse(requests[23].messages.at(-1).content).references.length, 2);
  console.log('PASS: checkpoint removes unneeded work before synthesis');
  console.log('PASS: adaptive review, scoped corrections, period limits and approved benchmark queue');
  console.log(
    "PASS: execution graph, branch replay, approved replan and cancel",
  );
  console.log(
    "PASS: approved dynamic team plan, dependency-only handoff and synthesis",
  );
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
