import { _electron as electron } from "playwright-core";
import { mkdtemp, rm, stat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const { version } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
const executablePath = join(
  process.cwd(),
  process.env.LEENFLOW_TEST_OUTPUT ?? "release",
  "win-unpacked",
  "LeenFlow.exe",
);
const profile = await mkdtemp(join(tmpdir(), "leenflow-packaged-"));
let app;
try {
  app = await electron.launch({
    executablePath,
    args: [`--user-data-dir=${profile}`],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
    timeout: 30000,
  });
  const window = await app.firstWindow();
  await window.waitForFunction(() => Boolean(globalThis.leenflow));
  const state = await window.evaluate(() => globalThis.leenflow.getState());
  assert.equal(state.version, version);
  await window
    .getByRole("heading", { name: "你好，今天想完成什么？", exact: true })
    .waitFor();
  const paths = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    userData: app.getPath("userData"),
  }));
  assert.equal(paths.packaged, true);
  assert.equal(paths.userData.toLowerCase(), profile.toLowerCase());
  await window.getByRole("button", { name: "本机发现", exact: true }).click();
  await window.getByRole("button", { name: "开始发现", exact: true }).click();
  await window.getByText("Ollama", { exact: true }).waitFor();
  const license = await readFile(join(process.cwd(), process.env.LEENFLOW_TEST_OUTPUT ?? 'release', 'win-unpacked', 'resources', 'licenses', 'prettier.txt'), 'utf8');
  assert.match(license, /MIT/);
  const installer = await stat(
    join(process.cwd(), process.env.LEENFLOW_TEST_OUTPUT ?? "release", `LeenFlow-${version}-x64-setup.exe`),
  );
  assert.ok(installer.size > 10_000_000);
  console.log(
    `PASS: packaged EXE starts, isolated test profile, preload, state IPC, discovery UI. Installer ${(installer.size / 1024 / 1024).toFixed(1)} MiB`,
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
