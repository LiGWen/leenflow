import { _electron as electron } from "playwright-core";
import { mkdtemp, rm, stat, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

assert.equal(process.platform, "darwin", "Run this check on macOS.");
const { version } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
const arch = process.arch;
assert.ok(["arm64", "x64"].includes(arch));
const appDirectory = join(
  process.cwd(),
  "release",
  arch === "arm64" ? "mac-arm64" : "mac",
  "LeenFlow.app",
);
const executablePath = join(appDirectory, "Contents", "MacOS", "LeenFlow");
const binary = await readFile(executablePath);
// Native thin Mach-O header: catches accidentally packaging the other CPU's Electron.
assert.equal(binary.readUInt32LE(0), 0xfeedfacf);
assert.equal(
  binary.readUInt32LE(4),
  arch === "arm64" ? 0x0100000c : 0x01000007,
);
const artifacts = ["dmg", "zip"].map((ext) =>
  join(process.cwd(), "release", `LeenFlow-${version}-mac-${arch}.${ext}`),
);
for (const artifact of artifacts)
  assert.ok((await stat(artifact)).size > 10_000_000);
execFileSync("hdiutil", ["verify", artifacts[0]], { stdio: "inherit" });
execFileSync("unzip", ["-tq", artifacts[1]], { stdio: "inherit" });
const profile = await mkdtemp(join(tmpdir(), "leenflow-mac-packaged-"));
let desktop;
try {
  desktop = await electron.launch({
    executablePath,
    args: [`--user-data-dir=${profile}`],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
    timeout: 60000,
  });
  const window = await desktop.firstWindow();
  await window.waitForFunction(() => Boolean(globalThis.leenflow));
  const state = await window.evaluate(() => globalThis.leenflow.getState());
  assert.equal(state.version, version);
  assert.equal(state.platform, "darwin");
  assert.equal(state.tasks.length, 0);
  const info = await desktop.evaluate(({ app, BrowserWindow }) => ({
    packaged: app.isPackaged,
    userData: app.getPath("userData"),
    preferences:
      BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(),
  }));
  assert.equal(info.packaged, true);
  // macOS /var is a symlink to /private/var; compare canonical locations.
  assert.equal(await realpath(info.userData), await realpath(profile));
  assert.equal(info.preferences.sandbox, true);
  assert.equal(info.preferences.contextIsolation, true);
  assert.equal(info.preferences.nodeIntegration, false);
  await window
    .getByRole("heading", { name: "你好，今天想完成什么？", exact: true })
    .waitFor();
  await window.getByRole("button", { name: "本机发现", exact: true }).click();
  await window.getByRole("button", { name: "开始发现", exact: true }).click();
  await window.getByText("Ollama", { exact: true }).waitFor();
  const folder = await realpath(await mkdtemp(join(profile, 'project-')));
  await writeFile(join(folder, 'source.ts'), 'export const MacSymbol = 42;');
  await writeFile(join(folder, 'use.ts'), "import {MacSymbol} from './source';\nconst answer = MacSymbol;");
  await desktop.evaluate(({ dialog }, folder) => {
    const open = dialog.showOpenDialog, confirm = dialog.showMessageBox;
    dialog.showOpenDialog = async () => {
      dialog.showOpenDialog = open;
      return { canceled: false, filePaths: [folder] };
    };
    const expected = ['Interactive terminal', 'Local project index'];
    dialog.showMessageBox = async (_, options) => {
      const title = expected.shift();
      if (!expected.length) dialog.showMessageBox = confirm;
      return { response: options.title.includes(title) && options.detail.includes(folder) ? 1 : 0 };
    };
  }, folder);
  const stopped = await window.evaluate(async () => {
    const api = globalThis.leenflow;
    const tree = await api.chooseCodeProject('mac-smoke');
    try {
      const id = await api.terminal.start(tree.id, 'Bash');
      if (!id) throw Error('Terminal not started');
      try {
        await api.terminal.write(tree.id, id, "printf 'LF_PTY_%d\\n' $((32+10))\r");
        let text = '';
        for (let i = 0; i < 100 && !text.includes('LF_PTY_42'); i++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          text += (await api.terminal.read(tree.id, id)).data;
        }
        if (!text.includes('LF_PTY_42')) throw Error('No computed output from packaged Bash');
      } finally {
        await api.terminal.stop(tree.id, id);
      }
      await api.index.build(tree.id);
      const { hits } = await api.index.query(tree.id, 'definition', 'MacSymbol');
      const symbol = hits.find(h => h.path === 'source.ts');
      if (!symbol) throw Error('Missing source definition');
      const usages = await api.index.usages(tree.id, symbol.id, symbol.offset);
      if (!usages.hits.some(h => h.path === 'use.ts' && h.line === 2))
        throw Error('Missing cross-file reference in packaged index');
      await api.index.clear(tree.id);
      return (await api.terminal.read(tree.id, id)).closed;
    } finally {
      await api.closeCodeProject(tree.id);
    }
  });
  assert.equal(stopped, true);
  console.log(`PASS: macOS ${arch} packaged interactive Bash output and stop.`);
  console.log(
    `PASS: native macOS ${arch} packaged app starts; isolated profile, version, sandbox, preload, IPC and discovery UI. DMG/ZIP integrity checked.`,
  );
} finally {
  await desktop?.close();
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
