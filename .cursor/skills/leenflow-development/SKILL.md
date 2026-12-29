---
name: leenflow-development
description: >-
  记录并接续灵流 LeenFlow 桌面应用的研发进度、实现范围、验证结果和待办。
  在继续开发灵流、修复问题、优化界面、接入模型或工具、测试打包、更新研发记录时使用。
---

# 灵流研发接续

## 先读取

1. 本文件：研发流程和约束。
2. [研发进度](progress.md)：已交付内容、工程入口、历史验证和提交基线。
3. [问题与优化清单](backlog.md)：用户反馈、未验证项和后续方向。
4. 仓库根目录的 `AGENTS.md`：开发约定。具体实现以当前源码为准。

本 Skill 属于项目，随 Git 仓库共享。它用于接续研发，不是灵流应用内部可安装的插件。

## 产品定位

- 0.2.17 的 ConflictEditor 只改内存，保存、暂存与提交分别授权。常规暂存仅接受单个普通源文件，检查过滤器、冲突标记和审批前后摘要。
- 0.2.16 的 SemanticIndex 在独立线程使用 TypeScript 编译器，只读授权快照，electron/semantic-worker.cjs 和 typescript 均需解包。不可加载项目插件或使用真实文件系统作为编译器宿主。
- 0.2.15 的 Git 同步仅支持 origin 同名分支，无凭据 HTTPS 或受信本机目录。macOS 安装依赖时通过 scripts/prepare-pty.mjs 修复 spawn-helper 权限，打包回归需实际启动 Bash。
- 0.2.14 的编译修错复用 runtime / askFile / bundle 原有授权，最多三次修改，不能从模型答复中执行命令。
- 0.2.13 的 LineDebug 接入单文件 Java、Python。设 LEENFLOW_VERIFY_LANGUAGES=1 且优先使用同一 JDK 的 java、javac、jdb 进行测试。
- 0.2.12 起另有 TerminalService 交互终端，独立整会话审批，和 ProjectIndex 内存词法索引；均需撤销、停止与打包实测。
- 0.2.11 起源文件上限在 shared/knowledge.ts 统一为 8 MiB，electron/source-file.ts 按字节检查；AI 输入、知识库和普通生成内容导出限额独立。默认 Monaco。
- 0.2.3–0.2.9 编程能力实际范围及限制以 `docs/ide.md` 为准，不能按旧聊天规划认定全部完成。`electron/runtime.ts` 是逐次原生授权、非 PTY、非沙箱命令；`debug.ts` 仅 Node JavaScript inspector；`CodeEditor.tsx` 本地 worker 不是通用 LSP；`code-bundle.ts` 仅审核现存文件且非事务；`git.ts` 仅受限本地操作。Mac 托管任务可能因容量取消，逐标签重试失败项，不移动标签。

- 中文名「灵流」，英文名 `LeenFlow`，面向普通用户和程序员的多模型 AI 桌面工作台。
- 目标包括可视化任务、可视化编程、模型与工具发现、任务拆解、模型推荐、自动/逐步确认模式和扩展接入。
- `0.2.2`（`v0.2.1` 标签之后的补充构建）：角色限制由 `electron/store.ts` 和 `electron/task-engine.ts` 校验；`shared/benchmarks.ts` 提供固定题；`electron/period-budget.ts` 管理日/月预登记和结算。所有模型请求都通过 `shared/usage.ts` 中 `measure` 的预约钩子，拒绝时不生成请求记录。`shared/graph.ts` 的 `adjustGraph` 只替换前两项之后的未执行任务并校验完整依赖图；复核修订只能引用前序结果，结果无效不得继续；恢复时重建依赖，不复用已失效的调整或审核。测试环境 `LEENFLOW_TEST_OUTPUT` 可指定独立解包输出目录。详见 `docs/agents.md`。
- `0.2.1` 起，`src/agents/ExecutionGraph.tsx` 与 `electron/team.ts` 提供依赖图和人工发起的恢复。恢复仅使用本项目原始任务，重新校验计划、限制和接收方，强制确认，不继承账单或工具授权。
- `0.2.0` 起，`shared/graph.ts`、`electron/team.ts` 只接收受限成员与依赖协议，自动最多双并行，跟进普通对话不得自动带上工具。`tests/graph.test.ts` 和 `scripts/smoke-agents.mjs` 覆盖。
- `0.1.9` 起，路由与验证见 `shared/routing.ts`、`src/RoutingPanel.tsx`、`tests/routing.test.ts`。按项目和连接指纹取历史；费用软预算与模型请求硬上限按轮生效。`scripts/verify-release.ps1 0.1.9` 核对公开资产。
- 从 `0.1.8` 起，智能体与记忆见 `src/agents`、`docs/agents.md`，使用 `scripts/smoke-agents.mjs`（可加 `--packaged`）测试。配置必须按项目隔离，记忆不可默认发送，导入角色不得授权插件或恢复接收模型。
- `0.1.7` 开发预览：娱乐面板、独立浏览窗口、本地播放器和阅读器，见 `docs/release-0.1.7.md`。`electron/leisure-browser.ts` 仅允许人手动发起浏览；网页使用独立的临时会话，不挂工作台预加载脚本。`build/browser.html` 是本地工具栏，需打入安装包。`scripts/smoke-leisure.mjs` 可加 `--packaged` 验证 Windows 解包程序。
- `0.1.6`：三种导航、离线小游戏、编辑器、更新检查与按项目主动保存知识库，见 `docs/release-0.1.6.md`。知识库还支持用户拖入单个 TXT/MD/CSV，确认后才读取。上一版见 `docs/release-0.1.5.md`。旧版能力和验证记录保留在 `progress.md`，历史通过不等于本轮通过。
- 本地文件从系统窗口选取，项目树只返回文件标识和相对目录，点击才读取。0.2.3 起项目原位保存、0.2.4 起手动命令、0.2.6 起 Node 调试、0.2.8 起审核后多文件写入各有独立授权；普通聊天仍无自动本机工具。文件问答逐次确认、不带插件。无 Skill 脚本自动运行或 VS Code 扩展兼容。外部 MCP 服务可能执行真实操作，默认禁用且逐轮选择。
- 已发现软件不等于可调用，规则推荐不等于最优选模，API 连接不等于聊天会员授权。

## 每轮研发流程

1. 确认 Git 根目录与远程为灵流项目；读取 `git status`、最近提交及用户现有改动。当前原聊天工作区可能仍指向另一个 Shopify 项目，不能在错误目录改动或提交。
2. 对照进度记录检查源码；文档可能过期，提交哈希仅用于追溯，不能替代检查。
3. 修复前收集复现步骤、实际/预期结果、影响版本与脱敏错误信息。用户没有明确描述的问题标记为「待复现」，不凭空补全症状或宣称已修复。
4. 优先修复实际阻塞、数据/授权问题和可复现缺陷，再做界面整理和功能扩展。用户本轮只要求记录时，不顺带修改业务代码。
5. 修改范围涉及什么，就补充相应回归测试；保留原有接口和数据兼容性，数据结构变化需考虑迁移。
6. 按下方要求验证，更新 `progress.md` 和 `backlog.md`，再按用户授权提交或推送。
7. 对用户报告已做事项、实际验证、未验证范围；区分本地提交、推送成功和线上构建成功。

## 安全和功能约束

- 渲染进程不得直接获得 Node.js、密钥、通用命令或任意文件访问能力；通信接口由 `shared/types.ts` 明确定义。
- API Key 只在主进程使用系统安全存储保存，不写进 Skill、截图、日志、测试数据或提交。
- 远程 HTTPS；HTTP 仅限回环地址；阻止请求重定向；保持执行前对模型、接收地址和本机限制的复核。
- 自动选模不能自动扩大电脑操作权限。新增文件、终端、浏览器、MCP 工具前，先实现权限、审计和取消机制。
- 本机检测在当前版本由用户点击触发，不读取第三方凭据，不执行发现的启动文件。
- 仅本机模式只能保证请求到回环地址，不能保证本机代理不转发云端。
- 插件市场、插件和服务调用均需分别核查许可与授权，不承诺所有官方插件兼容。
- 0.1.3 插件：`electron/plugins.ts` 管理独立 `plugins.json` 与安全凭据；`mcp.ts` 有界 HTTP JSON-RPC；`tool-completion.ts` 三协议原生工具轮次；`plugin-runner.ts` 授权/审计/取消。任何启停、编辑、刷新或删除都使版本快照失效，主进程撤销活动任务。不得自动重试有副作用工具。
- 插件默认禁用、任务默认空选择，每轮重新授权；取消客户端不保证服务端停止、无回滚。MCP 服务不受本应用沙箱约束。Skill 只当用户级参考文本，不执行脚本或读相邻文件。支持边界见 `docs/plugins.md`。
- Orca 参考修订与取舍在 `docs/orca-reference.md`；看板只映射真实执行状态，快速切换只搜索传入范围，侧栏只显示文本。复制通过有来源和大小校验的只写文本接口，不添加剪贴板读取或放开全局浏览器权限。

## 验证命令

在灵流仓库根目录执行，首次开发需 Node.js 22.12+ 和 `npm ci`。

- 常规代码改动：`npm run typecheck`、`npm test`、`npm run build`。
- 桌面通信、界面关键流程或任务执行改动：增加 `npm run test:desktop`。
- 分发改动：Windows `npm run dist:win` 后执行 `npm run test:packaged`；Mac在对应CPU原生机器执行 `npm run dist:mac` 和 `npm run test:packaged:mac`，或查看 `.github/workflows/macos.yml`。两个平台均禁止隐式发布（`--publish never`）。Mac安装和签名说明见 `docs/macos.md`，CI启动通过不等于Gatekeeper/拖拽安装验收。
- 提交前：`git diff --check`、检查暂存文件，确保未包含凭据、`node_modules/`、`release/`、`dist/`、`dist-electron/`。
- 仅文档改动：检查元数据、引用路径、记录真实性和 Git 差异即可；若另跑测试，记录实际命令和结果。

离线测试不等于真实云端兼容性验证；打包 EXE 启动不等于干净系统安装/卸载/升级验收。扫描历史和测试数只是当次快照，后续应重跑更新。

## 更新研发记录

每次有实质进展，在 `progress.md` 顶部更新日期、基线和阶段，并追加简短变更记录；在 `backlog.md` 更新问题状态、复现依据、修复提交和验证方式。

推荐单条记录字段：日期、需求/问题、涉及文件、实际变更、验证命令与结果、未验证项、关联提交。

暂时失败的过程不能覆盖后续成功的最终结果；同样不能用之前的成功结果声称新改动已验证。
