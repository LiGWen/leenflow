import { execFileSync } from 'node:child_process';
import { _electron as electron } from "playwright-core";
import { mkdtemp, rm, writeFile, readFile, mkdir, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32 } from "node:zlib";
import assert from "node:assert/strict";

// Minimal self-contained fixtures. Do not open any user documents during tests.
function zip(entries) {
  const files = [],
    directory = [];
  let offset = 0;
  for (const [name, xml] of Object.entries(entries)) {
    const body = Buffer.from(xml),
      filename = Buffer.from(name),
      header = Buffer.alloc(30),
      record = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc32(body), 14);
    header.writeUInt32LE(body.length, 18);
    header.writeUInt32LE(body.length, 22);
    header.writeUInt16LE(filename.length, 26);
    record.writeUInt32LE(0x02014b50);
    record.writeUInt16LE(20, 4);
    header.copy(record, 6, 4, 30);
    record.writeUInt32LE(offset, 42);
    directory.push(record, filename);
    files.push(header, filename, body);
    offset += header.length + filename.length + body.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}
function samplePdf() {
  const stream = "BT /F1 12 Tf 30 60 Td (Bookstore PDF) Tj ET";
  const parts = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  parts.forEach((part, i) => {
    xref += `${String(pdf.length).padStart(10, "0")} 00000 n \n`;
    pdf += `${i + 1} 0 obj\n${part}\nendobj\n`;
  });
  return (
    pdf +
    xref +
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`
  );
}
const profile = await realpath(await mkdtemp(join(tmpdir(), "lf-studio-")));
const seen = [];
const server = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (req.url !== "/v1/chat/completions") {
    res.writeHead(404).end();
    return;
  }
  const request = JSON.parse(body);
  seen.push(request);
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const result = request.messages.at(-1).content.includes('BUILD_REPAIR:')
    ? '```json\n'+JSON.stringify({files:[{path:'src/components/demo.ts',text:'const score = 77;'}]})+'\n```'
    : request.messages.at(-1).content.includes('BUNDLE_TASK')
    ? '```json\n'+JSON.stringify({files:[{path:'src/components/demo.ts',text:'const score = 88;'}]})+'\n```'
    : request.messages.at(-1).content.includes("REVISE_THE_CODE")
    ? "```ts filename=demo.ts\nconst score = 99;\n```"
    : request.model + " Bookstore";
  res.write(
    `data: ${JSON.stringify({ choices: [{ delta: { content: result } }] })}\n\n`,
  );
  res.end(
    'data: {"choices":[],"usage":{"prompt_tokens":9,"completion_tokens":4,"total_tokens":13,"cost_usd":0.002}}\n\ndata: [DONE]\n\n',
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let app;
try {
  const packaged = process.argv.includes("--packaged");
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
  page.setDefaultTimeout(7000);
  await page.locator("#prompt").waitFor();
  assert.equal(
    await app.evaluate(({ app }) => app.getPath("userData")),
    profile,
  );
  const ids = await page.evaluate(async (port) => {
    const api = window.leenflow;
    const st = await api.getState();
    if (st.tasks.length || st.providers.length)
      throw Error("Isolated profile required");
    const ids = [];
    for (const model of ["Notebook", "Summarizer", "Reader"]) {
      const p = await api.saveProvider({
        name: model,
        kind: "openai-compatible",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        model,
        enabled: true,
      });
      ids.push(p.id);
    }
    await api.updateSettings({ localOnly: true });
    return ids;
  }, server.address().port);
  await page.reload();
  await page.locator("#prompt").waitFor();
  await page.setViewportSize({ width: 1024, height: 800 });
  const nav = (id) => page.locator(`[data-page="${id}"]`).click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shots = process.argv.includes("--shots");
  if (shots) await mkdir("release", { recursive: true });
  const shot = async (id) => {
    if (shots) await page.screenshot({ path: `release/ui-0.1.5-${id}.png` });
  };
  await nav("compare");
  const compare = page.locator(".compare-page");
  await compare.locator("textarea").fill("整理读书会的分工");
  for (const c of await compare.locator("input").all()) await c.check();
  assert.equal(seen.length, 0);
  await compare.locator(".compare-send").click();
  await compare.locator(".compare-answer .status.completed").nth(2).waitFor();
  assert.equal(seen.length, 3);
  assert.equal(new Set(seen.map((r) => r.model)).size, 3);
  assert.equal(new Set(seen.map((r) => JSON.stringify(r.messages))).size, 1);
  await shot("compare");
  await nav("usage");
  assert.equal(await page.locator(".usage-group").count(), 3);
  assert.ok(
    (await page.locator(".usage-group").first().innerText()).includes("0.002"),
  );
  await nav("plugins");
  const filter = page.locator(".catalog-toolbar");
  await filter.locator("input").fill("NO-SUCH-PLUGIN");
  assert.equal(await page.locator(".plugin-card").count(), 0);
  await button("重置").click();
  await filter.locator("select").first().selectOption("skill");
  assert.ok((await page.locator(".plugin-card").count()) >= 2);
  await page
    .locator(".plugin-card")
    .first()
    .getByRole("button", { name: "启用", exact: true })
    .click();
  await page
    .locator(".plugin-card")
    .first()
    .getByText("已启用", { exact: true })
    .waitFor();
  await nav("flow");
  const flow = page.locator(".flow-page");
  await flow.locator("textarea").fill("周末读书会");
  await button("插件节点").click();
  await button("包含关键词").click();
  const nodes = flow.locator(".flow-node");
  await nodes.nth(2).locator(".flow-handle").dragTo(nodes.nth(1));
  await nodes.nth(1).getByLabel("包含关键词").fill("Bookstore");
  await nodes.nth(0).locator("select").selectOption(ids[0]);
  await nodes.nth(0).locator("input").fill("写一份提纲");
  await nodes.nth(2).locator("select").first().selectOption(ids[1]);
  await nodes.nth(2).locator("select").last().selectOption({ index: 1 });
  await nodes.nth(2).locator("input").fill("检查内容");
  await shot("flow");
  await flow.locator(".flow-preview").click();
  await flow.locator(".flow-run").click();
  await flow.locator(".flow-review .primary").click();
  assert.equal(seen.length, 3);
  await button("确认并执行这一步").click();
  await page.locator(".conversation-heading .completed").waitFor();
  await nav("flow");
  await flow
    .locator(".flow-review pre")
    .getByText("Notebook Bookstore", { exact: false })
    .or(
      flow
        .locator(".flow-review pre")
        .filter({ hasText: "Notebook Bookstore" }),
    )
    .first()
    .waitFor();
  await flow.locator(".flow-run").click();
  await flow.locator(".flow-review .primary").click();
  assert.equal(seen.length, 4);
  await button("确认并执行这一步").click();
  await page.locator(".conversation-heading .completed").waitFor();
  assert.equal(seen.length, 5);
  assert.ok(
    seen.at(-1).messages.some((m) => m.content.includes("Notebook Bookstore")),
  );
  await nav("flow");
  await flow
    .locator(".flow-review pre")
    .filter({ hasText: "Summarizer Bookstore" })
    .waitFor();
  const pick = async (name, data) => {
    const file = join(profile, name);
    await writeFile(file, data);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
    }, file);
    await button("导入文件").click();
  };
  await nav("knowledge");
  const knowledge = page.locator(".knowledge-page");
  for (const [name, data] of [
    ["notes.md", "Bookstore notes"],
    [
      "office.docx",
      zip({
        "word/document.xml":
          '<w:document xmlns:w="urn:word"><w:p><w:t>Bookstore Word</w:t></w:p></w:document>',
      }),
    ],
    [
      "sheet.xlsx",
      zip({
        "xl/sharedStrings.xml": "<sst><si><t>Bookstore Excel</t></si></sst>",
        "xl/worksheets/sheet1.xml":
          '<worksheet><row><c r="A1" t="s"><v>0</v></c></row></worksheet>',
      }),
    ],
    ["demo.pdf", samplePdf()],
  ]) {
    await pick(name, data);
    await knowledge
      .locator(".doc-row")
      .filter({ hasText: name })
      .waitFor({ timeout: 18000 });
  }
  await knowledge.locator("input[type=search]").fill("Bookstore");
  assert.equal(await knowledge.locator(".doc-hit").count(), 4);
  await knowledge.locator(".doc-hit").first().click();
  await knowledge.locator("textarea").fill("总结活动");
  await knowledge.locator(".stage-text .studio-row button").first().click();
  await shot("knowledge");
  await knowledge.locator(".stage-text .studio-row button").first().click();
  const prompt = page.locator("#prompt");
  assert.match(await prompt.inputValue(), /Bookstore notes/);
  assert.doesNotMatch(await prompt.inputValue(), /Bookstore Word/);
  assert.equal(seen.length, 5);
  await nav("code");
  const code = page.locator('.code-page');
  await pick('server.properties','# 本地开发配置\nserver.port=8080\nspring.application.name=灵流\nlogging.level.root=INFO\nfeature.enabled=true\n');
  const configHost=code.locator('.monaco-host[data-language=properties]');
  await configHost.locator('.view-line').first().waitFor();
  await page.waitForFunction(()=>new Set([...document.querySelectorAll('.monaco-host .view-line span[class]')].map(e=>getComputedStyle(e).color)).size>=3);
  await code.getByLabel('编辑器字号').selectOption('16');
  await button('隐藏目录').click();
  for(const width of [940,1024,1440]){
    await page.setViewportSize({width,height:810});
    assert.ok(await code.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await shot(`editor-${width}`);
  }
  await button('显示目录').click();
  await code.locator('.editor-controls .icon-button').click();
  await pick('large.txt','abcde\n'.repeat(334000));
  await code.locator('.editor-status').filter({hasText:'大文件'}).waitFor();
  await code.locator('.editor-controls .icon-button').click();
  await page.setViewportSize({width:1024,height:800});
  await pick("hello.ts", "const greeting = 1;");
  await code.locator('.monaco-host[data-language=typescript] .view-lines').waitFor();
  await code.locator('.code-toggle').click();
  await code.locator(".source-editor").fill("const greeting = 2;");
  await code.locator('.take-snapshot').click();
  await code.locator('.code-toggle').click();
  await code.locator('.monaco-host .view-lines').waitFor();
  await code.locator('.monaco-host .view-lines').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('const broken: string = 123;');
  await code.locator('.monaco-editor .squiggly-error').first().waitFor({timeout:15000});
  console.log('PASS: local TypeScript worker reports a real type mismatch.');
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('const scratch = 3;');
  await code.locator('.restore-snapshot:enabled').waitFor();
  await code.locator('.code-toggle').click();
  assert.equal(await code.locator('.source-editor').inputValue(),'const scratch = 3;');
  await code.locator('.restore-snapshot').click();
  assert.equal(await code.locator('.source-editor').inputValue(),'const greeting = 2;');
  await button("修改差异").click();
  assert.equal(await code.locator(".added").count(), 1);
  assert.equal(await code.locator(".removed").count(), 1);
  await shot("code");
  const dest = join(profile, "second.ts");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, dest);
  await code.locator(".code-diff input").check();
  await button("另存为…").click();
  await code.getByText("文件已保存").waitFor();
  assert.equal(await readFile(dest, "utf8"), "const greeting = 2;");
  assert.equal(
    await readFile(join(profile, "hello.ts"), "utf8"),
    "const greeting = 1;",
  );
  await code.locator("textarea").last().fill("解释代码");
  await code.locator(".stage-text button").first().click();
  await code.locator(".stage-text button").first().click();
  await page.locator('.banner.error[role=alert]').waitFor();
  await nav("chat");
  assert.match(await prompt.inputValue(), /Bookstore notes/);
  assert.equal(seen.length, 5);
  await nav("knowledge");
  await knowledge.locator("textarea").fill("Where is the Bookstore?");
  await knowledge.locator(".match-docs").click();
  assert.equal(await knowledge.locator(".doc-hit input:checked").count(), 4);
  await knowledge
    .locator(".doc-hit")
    .filter({ hasText: "office.docx" })
    .click();
  await knowledge.locator(".stage-text button").first().click();
  await knowledge.locator(".prepare-file").click();
  await knowledge.locator(".approve-file").waitFor();
  assert.equal(seen.length, 5);
  await knowledge.locator(".approve-file").click();
  await knowledge.locator(".file-answer .markdown").first().waitFor();
  assert.equal(seen.length, 6);
  assert.match(seen.at(-1).messages.at(-1).content, /Bookstore PDF/);
  assert.doesNotMatch(seen.at(-1).messages.at(-1).content, /Bookstore Word/);
  await nav("code");
  const folder = join(profile, "sample");
  const nested = join(folder, "src", "components");
  await mkdir(nested, { recursive: true });
  await writeFile(join(nested,'library.ts'),'export function sumValues(){return 1}');
  await writeFile(join(nested,'caller.ts'),"import {sumValues as alias} from './library';\nconst total=alias();");
  await writeFile(join(nested, "demo.ts"), "const score = 1;");
  await writeFile(join(nested, "debug.js"), 'const score = 41;\nconsole.log("DESKTOP_DEBUG_OK",score+1);');
  if(process.env.LEENFLOW_VERIFY_LANGUAGES){
    await writeFile(join(nested,'demo.py'),'x = 3\nx += 1\nprint("PY_OK", x)\n');
    await writeFile(join(nested,'Demo.java'),'public class Demo {\npublic static void main(String[] args) {\n int x = 3;\n x++;\n System.out.println("JAVA_OK" + x);\n}\n}');
  }
  await writeFile(join(nested, "secrets.json"), "{}");
  execFileSync('git',['init','-q'],{cwd:folder});
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
  }, folder);
  await code.locator(".project-browser button").first().click();
  await code.locator(".project-tree").waitFor();
  assert.equal(await code.locator(".project-tree button").count(), process.env.LEENFLOW_VERIFY_LANGUAGES?6:4);
  await code.locator(".project-tree summary").first().click();
  await code.locator(".project-tree summary").nth(1).click();
  await code.locator(".project-tree button").filter({hasText:'demo.ts'}).click();
  await code.getByLabel("demo.ts", { exact: true }).waitFor();
  await code.locator('.studio-sheet > textarea').last().fill("REVISE_THE_CODE");
  await code.locator(".stage-text button").first().click();
  await code.locator(".prepare-file").click();
  await code.locator(".approve-file").waitFor();
  assert.equal(seen.length, 6);
  await code.locator(".approve-file").click();
  await code.locator(".preview-proposal").click();
  assert.equal(
    await code.locator(".source-editor").inputValue(),
    "const score = 1;",
  );
  assert.match(await code.locator(".code-diff .added").innerText(), /99/);
  await code.locator(".apply-proposal").click();
  assert.equal(
    await code.locator(".source-editor").inputValue(),
    "const score = 99;",
  );
  assert.equal(
    await readFile(join(nested, "demo.ts"), "utf8"),
    "const score = 1;",
  );
  assert.equal(await code.locator(".code-diff button").isDisabled(), true);
  await code.locator('.restore-snapshot').click();
  assert.equal(await code.locator('.source-editor').inputValue(),'const score = 1;');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await code.locator('.source-editor').fill('const score = 42;');
  await page.keyboard.press('Control+s');
  await code.locator('[data-save-source]:disabled').waitFor();
  await code.locator('.project-savebar input:enabled').waitFor();
  assert.equal(await readFile(join(nested,'demo.ts'),'utf8'),'const score = 42;');
  const gitPanel=code.locator('.git-panel');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await gitPanel.getByRole('button',{name:'读取 / 刷新 Git 状态',exact:true}).click();
  const tracked=gitPanel.locator('li').filter({hasText:'src/components/demo.ts'});
  await tracked.waitFor();
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;let left=2;dialog.showMessageBox=async()=>{if(!--left)dialog.showMessageBox=original;return {response:1}}});
  await tracked.getByRole('button',{name:'暂存此文件',exact:true}).click();
  await tracked.getByRole('button',{name:'取消暂存',exact:true}).waitFor();
  assert.equal(execFileSync('git',['diff','--cached','--name-only'],{cwd:folder,encoding:'utf8'}).trim(),'src/components/demo.ts');
  console.log('PASS: approved Git status and single source staging in a disposable repository.');
  const debug=code.locator('.debug-panel');
  await debug.locator('select').selectOption({label:'src/components/debug.js'});
  await debug.locator('input').fill('2');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await debug.getByRole('button',{name:'启动调试',exact:true}).click();
  await debug.locator('[role=status]').filter({hasText:'已暂停'}).waitFor();
  await debug.getByRole('button',{name:'继续',exact:true}).click();
  await debug.locator('[role=status]').filter({hasText:'已暂停'}).waitFor();
  await debug.getByRole('button',{name:'继续',exact:true}).click();
  await debug.locator('.runtime-output').filter({hasText:'DESKTOP_DEBUG_OK 42'}).waitFor();
  await debug.getByRole('button',{name:'停止调试',exact:true}).click();
  console.log('PASS: native Node debugging, entry pause, breakpoint, continue and stop.');
  const pty=code.locator('.terminal-panel');
  const allowDialog=()=>app.evaluate(({dialog})=>{const prev=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=prev;return {response:1,checkboxChecked:false}}});
  if(process.env.LEENFLOW_VERIFY_LANGUAGES)for(const [name,line] of [['demo.py',2],['Demo.java',4]]){
    await debug.locator('select').selectOption({label:'src/components/'+name});await debug.locator('input').fill(String(line));
    await allowDialog();await debug.getByRole('button',{name:'启动调试'}).click();
    await debug.locator('button').filter({hasText:`:${line} · ${name}`}).waitFor({timeout:15000});
    await debug.getByRole('button',{name:'单步跳过'}).click();await debug.locator('button').filter({hasText:`:${line+1} · ${name}`}).waitFor();
    await debug.getByRole('button',{name:'继续'}).click();await debug.locator('[role=status]').filter({hasText:'未运行'}).waitFor();
    console.log('PASS: desktop breakpoint and step in '+name);
  }
  await allowDialog();await pty.getByRole('button',{name:'启动终端'}).click();
  await pty.locator('.xterm').waitFor();
  await pty.locator('.xterm').click();await page.keyboard.type('echo LF_PTY_INPUT');await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('.terminal-panel .xterm-rows')?.textContent?.split('LF_PTY_INPUT').length>=3,undefined,{timeout:15000});
  await pty.getByRole('button',{name:'停止终端'}).click();await pty.getByText('终端已结束').waitFor();
  const idx=code.locator('.index-panel');await idx.locator('summary').click();await allowDialog();await idx.getByText('构建本地索引').click();
  await idx.getByLabel('索引关键字').fill('score');await idx.getByText('查找索引').click();await idx.locator('button').filter({hasText:'debug.js:1'}).waitFor();
  await idx.getByLabel('索引类型').selectOption('definition');
  await idx.getByLabel('索引关键字').fill('sumValues');await idx.getByText('查找索引').click();
  await idx.getByRole('button',{name:'查看语义引用',exact:true}).click({timeout:15000});
  await idx.locator('button').filter({hasText:'caller.ts:2'}).waitFor({timeout:15000});
  await idx.getByLabel('索引类型').selectOption('dependents');
  await idx.getByLabel('索引关键字').fill('library.ts');await idx.getByText('查找索引').click();
  await idx.locator('button').filter({hasText:'caller.ts:1'}).waitFor({timeout:15000});
  await idx.getByText('停止并清除').click();
  console.log('PASS: interactive PTY, unopened file index, semantic alias references and dependents.');
  const runtime = code.locator('.runtime-panel:not(.repair-panel):not(.terminal-panel):not(.debug-panel):not(.code-task-panel):not(.git-panel)');
  await runtime.waitFor();
  await runtime.locator('.runtime-command').fill('echo LF_DESKTOP_RUNTIME');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:0,checkboxChecked:false}}});
  await runtime.locator('form button').click();
  await runtime.locator('form button:enabled').waitFor();
  assert.equal(await runtime.locator('[role=tab]').count(),0);
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await runtime.locator('form button').click();
  await runtime.locator('.runtime-output').filter({hasText:'LF_DESKTOP_RUNTIME'}).waitFor();
  await runtime.locator('[role=tab]').filter({hasText:'done'}).waitFor();
  console.log('PASS: native command denial, authorized shell execution and rendered output.');
  await writeFile(join(folder,'package.json'), JSON.stringify({scripts:{build:'echo PROFILE_BUILD_OK'}}));
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await runtime.locator('.run-profiles > button').click();
  await runtime.getByRole('button',{name:'npm run build',exact:true}).click();
  assert.match(await runtime.locator('.runtime-command').inputValue(),/npm.*run.*build/);
  assert.equal(await runtime.locator('[role=tab]').count(),1);
  console.log('PASS: project scripts detected only on approval; profile selection does not execute.');
  const bundle=code.locator('.code-task-panel');
  await bundle.locator('label').filter({hasText:'src/components/demo.ts'}).locator('input').check();
  await bundle.locator('textarea').fill('BUNDLE_TASK');
  await bundle.locator('.stage-text > .studio-row button').first().click();
  await bundle.locator('.prepare-file').click();
  await bundle.locator('.approve-file').click();
  await bundle.locator('.preview-bundle').click();
  await bundle.locator('.added').filter({hasText:'88'}).waitFor();
  await bundle.locator('label').filter({hasText:'我已审核全部差异'}).locator('input').check();
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await bundle.getByRole('button',{name:'确认应用到项目',exact:true}).click();
  await bundle.locator('li').filter({hasText:'saved'}).waitFor();
  assert.equal(await readFile(join(nested,'demo.ts'),'utf8'),'const score = 88;');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await bundle.getByRole('button',{name:'恢复本次写入前快照',exact:true}).click();
  await bundle.getByRole('button',{name:'恢复本次写入前快照',exact:true}).waitFor({state:'detached'});
  assert.equal(await readFile(join(nested,'demo.ts'),'utf8'),'const score = 42;');
  console.log('PASS: approved model bundle, explicit diff review, project write and conflict-safe session restore.');
  const repair=code.locator('.repair-panel');
  await writeFile(join(folder,'check.cjs'),`const fs=require('node:fs');if(!fs.readFileSync('src/components/demo.ts','utf8').includes('77')){console.error('Expected 77');process.exit(1)}console.log('BUILD_OK')`);
  await repair.getByLabel('验证命令').fill('node check.cjs');
  await allowDialog();await repair.getByText('开始验证与修复').click();
  await repair.getByText('确认发送修复请求').waitFor();assert.equal(seen.length,8);
  await repair.getByText('确认发送修复请求').click();
  await repair.locator('.added').filter({hasText:'77'}).waitFor();
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;let left=2;dialog.showMessageBox=async()=>{if(!--left)dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
  await repair.getByText('应用修复并重新验证').click();
  await repair.getByRole('status').filter({hasText:'验证通过'}).waitFor({timeout:15000});
  assert.equal(await readFile(join(nested,'demo.ts'),'utf8'),'const score = 77;');
  await allowDialog();await repair.getByText('撤销上一轮修复').click();await repair.getByText('已恢复',{exact:true}).waitFor();
  assert.equal(await readFile(join(nested,'demo.ts'),'utf8'),'const score = 42;');
  console.log('PASS: failing project check, approved repair, recheck and undo.');
  const gitFixture=(cwd,...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',...args],{cwd,encoding:'utf8'});
  const remote=join(profile,'remote.git'),clone=join(profile,'other');
  gitFixture(profile,'init','-q','--bare','-b','main',remote);
  gitFixture(folder,'branch','-M','main');gitFixture(folder,'config','core.autocrlf','false');
  gitFixture(folder,'remote','add','origin',remote);gitFixture(folder,'add','--','src/components/demo.ts','src/components/debug.js','src/components/library.ts','src/components/caller.ts','package.json','check.cjs');
  await writeFile(join(folder,'.git','info','exclude'),'secrets.json\n*.java\n*.py\n');gitFixture(folder,'commit','-qm','initial');
  const syncAction=async(name,expected)=>{
    await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;let left=2;dialog.showMessageBox=async()=>{if(!--left)dialog.showMessageBox=original;return {response:1,checkboxChecked:false}}});
    await gitPanel.getByRole('button',{name,exact:true}).click();
    await gitPanel.locator('[role=status]').filter({hasText:expected}).waitFor({timeout:20000}).catch(async error=>{
      console.log('Git fixture status:',gitFixture(folder,'status','--porcelain'),await gitPanel.locator('[role=status]').allTextContents(),await page.locator('[role=alert],.toast').allTextContents());throw error;
    });
    await gitPanel.locator('button:enabled').filter({hasText:'读取 / 刷新 Git 状态'}).waitFor();
  };
  await syncAction('推送当前分支','已推送');gitFixture(profile,'clone','-q',remote,clone);
  for(const [cwd,value] of [[folder,'ours'],[clone,'theirs']]){
    await writeFile(join(cwd,'src','components','debug.js'),`console.log('${value}');\n`);gitFixture(cwd,'commit','-qam',value);
  }
  gitFixture(clone,'push','-q');await syncAction('拉取并合并','合并出现冲突');
  await app.evaluate(({dialog})=>{const original=dialog.showMessageBox;dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:1}}});
  await gitPanel.getByRole('button',{name:'并排对比双方'}).click();
  await gitPanel.locator('pre').filter({hasText:"console.log('ours')"}).waitFor();
  await gitPanel.locator('pre').filter({hasText:"console.log('theirs')"}).waitFor();
  await gitPanel.getByRole('button',{name:'打开冲突编辑器'}).click();
  const conflict=code.locator('.conflict-editor');
  await conflict.getByRole('button',{name:'采用传入块'}).click();
  assert.match(await readFile(join(nested,'debug.js'),'utf8'),/<<<<<<< HEAD/);
  await code.locator('[data-save-source]').click();
  await code.locator('[data-save-source]:disabled').waitFor();
  await syncAction('已手动解决并保存，暂存','已暂存解决结果');
  assert.match(await readFile(join(nested,'debug.js'),'utf8'),/theirs/);
  console.log('PASS: Git push, conflicting pull and resolve incoming file in disposable repos.');
  await code.locator('.file-tabs button').first().click();
  assert.equal(await code.locator('.source-editor').inputValue(),'const greeting = 2;');
  await nav("usage");
  const firstGroup = page.locator(".usage-group").first();
  await firstGroup.locator("summary").click();
  const invoice = firstGroup.locator("form").first();
  await invoice.locator("select").selectOption("CNY");
  await invoice.locator("input").fill("0.51");
  await invoice.locator("button").first().click();
  await firstGroup.locator("dd").filter({ hasText: "CNY 0.51" }).waitFor();
  await invoice.locator("button").last().click();
  await firstGroup
    .locator("dd")
    .filter({ hasText: "CNY 0.51" })
    .waitFor({ state: "detached" });
  console.log(
    "PASS: document Q&A with exclusions, project tree, AI proposal and explicit acceptance, manual invoice and reset.",
  );
  for (const locale of ["en", "de", "fr", "ja", "ko", "es", "zh-TW", "zh-CN"]) {
    await page.locator(".lf-topbar select").selectOption(locale);
    await page.waitForFunction(
      (l) => document.documentElement.lang === l,
      locale,
    );
    await page.setViewportSize({ width: 940, height: 720 });
    for (const view of [
      "compare",
      "knowledge",
      "flow",
      "code",
      "usage",
      "plugins",
    ]) {
      await nav(view);
      assert.ok(
        await page
          .locator(".page-content:visible")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `${view} overflow: ${locale}`,
      );
    }
  }
  await nav('knowledge');
  page.once('dialog', d=>d.accept());
  await knowledge.locator('.save-library').click();
  await knowledge.locator('.clear-library:enabled').waitFor();
  await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;});
  await page.reload();
  await page.locator('#prompt').waitFor();
  await nav('knowledge');
  assert.equal(await knowledge.locator('.doc-row').count(),4);
  page.once('dialog', d=>d.accept());
  await knowledge.locator('.clear-library').click();
  await knowledge.locator('.clear-library:disabled').waitFor();
  await page.reload();
  await page.locator('#prompt').waitFor();
  await nav('knowledge');
  assert.equal(await knowledge.locator('.doc-row').count(),0);
  page.once('dialog', d=>d.accept());
  await knowledge.locator('.text-drop').evaluate(el=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.items.add(new File(['from drop'],'dragged.md'));
    el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
  });
  await knowledge.locator('.doc-row').filter({hasText:'dragged.md'}).waitFor();
  assert.equal(seen.length,9);
  console.log('PASS: library explicit persistence, reload, removal, text drop.');
  console.log(
    "PASS: 3-way compare, reported usage, catalog, drag/condition/plugin approvals, PDF/DOCX/XLSX/MD, reviewed draft, source diff/save, 8 locales.",
  );
} finally {
  await app?.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; });
  await app?.close();
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
