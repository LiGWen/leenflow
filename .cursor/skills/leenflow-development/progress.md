# 灵流研发进度

## 0.2.17 · 2026-12-29 · Git 逐块处理和逐文件暂存

- 基线 b2d037e。ConflictEditor 从当前受限源文件识别标准 Git 与 diff3 标记，可定位、取任意一边或两边；保留编辑缓冲需要用户保存，不直接写入。GitService 暂存前后核对普通源文件摘要与过滤器，冲突未消除时拒绝手动暂存。
- 315 项测试、完整桌面、Windows 打包（146.4 MiB）与打包态编程回归通过；桌面实测暂存单一文件、拉取真实冲突、并排对比、采用传入块后磁盘保持未修改、明确保存并暂存。首次桌面等待拉取提示超时，延长测试等待并增加临时仓库诊断后，启用及关闭可选语言验证的流程均通过。
- v0.2.16 已公开。两种 Mac 架构打包态的终端和跨文件语义引用通过。verify-release.ps1 0.2.16 核对三个安装包摘要与匿名分段下载通过。

## 0.2.16 · 2026-12-29 · 工程索引增量更新与 JS/TS 分析

- 基线 31e38bc。SemanticIndex 使用独立线程和纯内存语言服务，按定义定位引用与直接依赖，重建时复用未变文件。其他语言仍为词法候选。新旧目录、关闭、取消与授权由 ProjectIndex 统一处理。
- 313 项测试通过（JDK 21、Python 3.12）；完整桌面、Windows 构建、打包态启动及别名引用和反向依赖实测通过。修正测试夹具文件数与说明文字误匹配。Mac 脚本增加跨文件引用断言，待双架构验证。
- v0.2.15 已公开，双 Mac 的打包程序 Bash 回归、Windows 云端回归通过。curl 连接超时后改用系统 HttpClient 复核 SHA256SUMS、三个 GitHub 摘要及匿名分段响应 206:32，全部匹配。

## 0.2.15 · 2026-12-29 · Git 同步和 Mac 终端

- 基线 d831f70。GitService 增加独立授权、取消、审计的同名分支拉推；临时本机仓库实测拒绝、脏目录保护、合并、中止、并排查看、选传入版本、删除冲突和提交后推送。未测试真实 HTTPS 远程。修错流程新增磁盘摘要复核。
- Windows 同一 JDK 21 和 Python 3.12 下 312 项测试通过，完整桌面、安装包构建和打包程序启动通过。针对 Mac posix_spawnp failed 增加 postinstall 和打包程序 Bash 实测，待云端双架构确认。

## 0.2.14 · 2026-12-29 · 单文件修错

- 基线 d0d95a2。RepairPanel 和 shared/repair.ts 串联命令返回码、审核诊断、文件提案、写入与相同命令复验；最多三轮，不自动跳过授权。测试使用本机模拟模型。
- 311 项测试、完整桌面、Windows 构建与打包态启动和编程回归通过，实测失败命令、提案、写盘、验证成功和撤销。v0.2.11 三平台包经 verify-release.ps1 校验摘要与匿名分段下载通过。

## 0.2.13 · 2026-12-29 · 多语言断点

- 基线 2f8a74e。LineDebug 增加 Java 单文件编译/jdb、Python pdb；授权后执行，支持暂停位置、单步与停止。初测发现 pdb 的入口提示干扰断点判断，已改用固定 -c 断点参数。
- 使用 JDK 21、Python 3.12，LEENFLOW_VERIFY_LANGUAGES=1 下 309 项测试全过，完整桌面、Windows 构建和打包程序启动及编程空间验证通过；真实断点命中和单步已验证，非完整 DAP。

## 0.2.12 · 2026-12-29 · 终端与本地索引

- 基线 cbce57a。node-pty 与 xterm 提供单个独立授权的交互终端；ProjectIndex 读授权目录内支持文件，提供本地词法查询和定位，非全语言语义索引。
- 306 项测试通过、1 可选跳过；完整桌面回归、Windows 安装包构建、打包态启动及编程回归通过（143.6 MiB）。真实输入、输出、终止及未打开文件检索均已测。Mac 另验。

## 0.2.11 · 2026-12-29 · 编辑器与源文件

- 基线 5e2f5c2。默认 Monaco、配置高亮、字号与换行、YAML 格式化、统一 8 MiB 源文件和细分错误。保存前仍完整校验，轮询先比较元数据。代码另存走独立原生窗口，普通生成内容导出限额不变。
- npm test 304 通过，1 可选跳过；类型、构建、完整 test:desktop、Windows 独立目录 dist:win、test:packaged、smoke-studio.mjs --packaged 均通过。临时配置验证 properties 多色高亮、三种宽度、大文件、TS 诊断与保存。Mac 分发另查。

## 0.2.10 · 2026-12-29 · 许可及分发验收

- 为避免改写 v0.2.9 标签，将许可证和最终文档改动独立发版。固定 Prettier LICENSE 纳入 extraResources，打包态验证许可证存在，README 明确运行工作台与编译工程对语言环境的不同要求。
- 本轮 `npm test` 301 项通过、1 项可选跳过；`dist:win -- --config.directories.output=release/0.2.10`（含类型检查与构建）、`test:packaged` 和 `smoke-studio.mjs --packaged` 全通过。Windows 未签名安装包约 138.9 MiB，未做干净系统安装。
- v0.2.8 已公开三平台安装包和校验文件，`scripts/verify-release.ps1 0.2.8` 验证资产摘要及三个匿名 Range 下载均通过。v0.2.7 失败项已请求重试，v0.2.9 构建中；旧标签不移动。

## 0.2.9 分发复核 · 2026-12-29

- 主线新增 README 能力边界、补 Prettier 安装包许可和打包态许可证断言，未移动原 v0.2.9 标签。重新本地打包及 `test:packaged`、`LEENFLOW_TEST_OUTPUT=release/0.2.9 node scripts/smoke-studio.mjs --packaged` 全部通过，打包态验证真实 TS worker 诊断、Node 调试、Git 状态、命令、AI 清单写盘及恢复。
- `scripts/verify-release.ps1 0.2.5` 通过：三个公开资产摘要与 SHA256SUMS 一致，匿名读取均 206/32 字节。旧 0.2.2、0.2.4、0.2.6 已通过 GitHub API 请求只重试失败任务（保留成功产物），后续仍需检查发布结果。

## 0.2.9 · 2026-12-29 · 受限 Git 管理

- `electron/git.ts`、`shared/git.ts`、`src/GitPanel.tsx` 提供原生确认读取状态、字面路径 diff、最近提交、取消暂存、已有暂存提交和创建分支。拒绝可执行配置、禁 hooks、禁止全局凭据、限制输出和超时；暂存因 clean 过滤器风险保留在明确授权命令面板，远程与合并未可视化。
- `npm test` 29 文件 301 项通过、1 项可选测试跳过；完整 `test:desktop`、类型检查/构建、Windows 独立目录打包及 `test:packaged` 通过。单测真实 Git 初始化、修改差异、禁用 pre-commit、提交和分支及 fsmonitor 配置拒绝；桌面验证原生批准读取临时仓库。未签名 Windows 包 138.9 MiB。Mac 人工安装与真实远程认证待验证。
- 公开发布快照：v0.2.5 三平台及校验文件已公开；v0.2.4、v0.2.6 的 Windows/Intel Mac 构建成功，Apple 芯片任务取消导致发布跳过；v0.2.7/v0.2.8 仍在构建。最终以 GitHub Actions 和 Release 复核，不能把已推送等同于已发布。

## 0.2.8 · 2026-12-29 · 多文件审核写入

- 新增 `shared/code-bundle.ts`、`electron/code-bundle.ts`、`src/CodeTaskPanel.tsx`：最多 8 个已打开保存文件、逐次模型确认、JSON 清单校验、差异审核、原生写入确认、冲突保护及会话恢复。不是自主执行代理，不新建文件或自动运行命令。
- `npm test` 28 文件 300 项通过、1 项可选本机环境测试跳过；完整 `test:desktop`（含类型检查和构建）、Windows 独立目录打包及 `test:packaged` 通过。桌面模拟模型实测提案、审核、写盘和恢复原内容。Windows 未签名包 138.9 MiB。真实模型 JSON 遵循率、干净系统安装与 Mac 人工验收待验证。

## 0.2.7 · 2026-12-29 · 本地代码智能

- Monaco 接本地 JS/TS/JSON/HTML/CSS 语言 worker，已打开文件创建隔离虚拟 URI 模型，释放时销毁；不读磁盘、不装通用 LSP。`src/code-intelligence.ts` 固定 Prettier 插件和安全虚拟路径，编辑器快捷格式化及页面按钮。
- 类型检查、构建通过；格式化和路径 2 项单测通过。桌面真实 TypeScript worker 用 `const broken: string = 123` 验证错误标记。发布范围预计 297 项通过、1 项可选语言环境测试跳过（工作区另有后续多文件 3 项）。本轮全套 `test:desktop`、独立输出 `dist:win`、`test:packaged` 通过，Windows 未签名包 138.9 MiB；无完整工程索引、Java/Python LSP 或 AI Tab。

## 0.2.6 · 2026-12-29 · Node 断点调试

- 基于 `45f5429`；主进程启动可信 PATH 的独立 Node.js，使用本次随机回环 inspector 提供首行暂停、行断点、单步、局部变量、调用栈及停止。仅 JS，不包含 DAP / Java / Python / 条件断点或表达式执行。目录失效时终止调试。基础模块与临时项目真实调试、拒绝授权测试通过。
- 本轮新增 2 项调试单测；发布范围基于 293 项增加至 295 项（工作区另有后续多文件 3 项，不计入此标签）。`npm run test:desktop` 在真实 Electron 测试首行、断点、继续、输出和停止；Windows 独立输出打包及 `test:packaged` 通过（未签名 136.5 MiB）；Mac 与干净系统安装待验收。可选 `LEENFLOW_VERIFY_LANGUAGES=1 npx vitest run tests/languages.test.ts` 实际验证 Java 编译与 Java/Python/Node 运行通过；本机选择 JDK 21 目录解决 Java 8 默认运行时不匹配。

## 0.2.5 · 2026-12-29 · 项目运行配置

- 基于 `ff21f4e` 建立 release-0.2.5。`shared/project-runtime.ts` 提供常见根清单识别和受限命令模板，`electron/project-runtime.ts` 原生确认后读取有界 package.json scripts，选择模板不执行。没有自动运行清单、安装运行时或解析任意项目配置。
- `npm test` 25 文件 293 项、`npm run test:desktop`（含类型检查和构建）、Windows 独立输出打包及 `test:packaged` 全部通过；新增桌面验证批准识别且点击配置不启动进程。Windows 未签名包 136.5 MiB。未实际编译所有列出的语言工程，模板依赖本机工具和项目插件；Mac 与云端发布状态另查 Actions。

## 0.2.4 · 2026-12-29 · 本地命令与工具发现

- 接续 `eef9b5e` 的未完成代码；确认 v0.2.3 发布运行 52284131344 成功且三平台安装包和校验文件已公开。未改写旧版本标签。
- `electron/runtime.ts`、`shared/runtime.ts`、`src/RuntimePanel.tsx` 提供逐次原生确认的非交互命令、并行任务、输出、停止进程树、PATH 工具发现、工具目录优先级和会话审计。关闭/刷新目录撤销任务及待确认授权。不是 PTY 或隔离沙箱；详细范围见 `docs/ide.md`。
- 本轮 `npm test` 24 文件 289 项通过；`npm run test:desktop`（含类型检查和构建）全套通过，新增真实桌面拒绝/批准命令和输出断言；`npm run dist:win -- --config.directories.output=release/0.2.4` 及指定输出的 `test:packaged` 通过。Windows 未签名安装包 136.5 MiB。未做干净系统安装、macOS 人工验收和真实付费模型验证。线上构建以当前标签 Actions 为准。

## 编程空间版本记录

- 0.2.3：`electron/project-edit.ts` 处理目录授权、冲突与写入，`src/LocalFiles.tsx` 和 `ProjectBrowser.tsx` 集成。284 项单测通过，桌面测试在临时项目验证 Ctrl+S。具体范围见 `docs/ide.md`。

## 0.2.2 · 调整未执行的分工、复核和周期预算

- 从 `56f0621` 建立 `release-0.2.2`，将原标签后的补充功能独立发版；保留原 `v0.2.1`。前两项结果可触发一次尾部重排、删减或新增，重建时按原规划、调整、复核分阶段校验，改绑角色需要重新创建。图片需求只对用户标记的连接加权，不发送图像。
- 22 文件 282 项单测、类型检查、构建和全套 `npm run test:desktop` 通过。团队回归改用按目标等待单个终态快照，避免模拟服务执行中提前检查请求数；覆盖中途删减、交付复核、预算及基准队列。使用模拟连接，未核验付费账单。
- Windows x64 `release/0.2.2/LeenFlow-0.2.2-x64-setup.exe` 136.5 MiB，未签名。指定 `LEENFLOW_TEST_OUTPUT=release/0.2.2` 后 `test:packaged` 和团队 `--packaged` 回归通过，未测试全新系统安装。
- `v0.1.9` 三包校验表和匿名分段读取已通过。`v0.2.1` 发布运行 52257252897 第三次仅重跑 Apple 芯片任务和发布，已成功，公开页显示三包及校验表。

## 0.2.1 补充构建 · 2026-12-28

- 基线 `d2f7427`（原 `v0.2.1` 标签不动）。补齐按项目的角色约束、四类基准和批量待审批、专项加权与上下文配置、速度与性价比、独立日/月预算、结果复核、修订节点和选择性恢复。配置与具体限制见 `docs/agents.md`。
- Windows 本机 `npm test` 22 文件 275 项通过；`npm run test:desktop`（含类型检查、构建）、`npm run dist:win -- --config.directories.output=release/agent-revision`、在 `LEENFLOW_TEST_OUTPUT=release/agent-revision` 下 `npm run test:packaged` 和 `node scripts/smoke-agents.mjs --packaged` 通过。新界面把算术成绩和总成绩同时展示，已将桌面断言分开定位。未签名 Windows x64 补充安装包约 136.5 MiB，独立于原标签包。使用临时配置与模拟请求，未验证付费服务、真实账单和干净系统安装。
- 公开下载复核：`v0.1.8`、`v0.2.0` 三份安装包各自的 GitHub SHA-256 与校验表相符，且均可匿名读取前 32 字节。`v0.1.9`、`v0.2.1` 的 Apple 芯片机器发生容量不足；是否发布必须再查对应 Release。

## 0.2.1 执行图、按节点恢复和重规划

- `release-0.2.1` 基于 `f3600e6`。`src/agents/ExecutionGraph.tsx` 展示真实状态与费用，`electron/team.ts` 重建并校验计划。重试仅复用不受影响的成功输出，修订规划仅附带上轮步骤标题及状态。恢复创建单独的逐步批准任务。
- `npm test` 19 文件 266 项通过；`npm run test:desktop`（含类型检查和构建）、`dist:win`、`test:packaged`、`node scripts/smoke-agents.mjs --packaged` 全部通过。本机 Windows x64 未签名安装包 136.5 MiB。模拟模型验证了图中边数、点击重跑、确认次数、复用免重复记账、重规划与取消。未调用付费模型；线上的三平台状态以各自 Release 为准。
- 0.1.8 发布任务 52254675929 成功，公开 SHA256SUMS 和三份安装包摘要相符，三文件 Range 请求成功。

## 0.2.0 动态规划与协作

- `release-0.2.0` 基于 `2664f8d`。`electron/team.ts` 和 `shared/graph.ts` 提供成员约束、依赖校验、最多双并发、汇总与取消，团队无插件。首轮类型检查发现测试替身返回 void，已改为字符串。
- 19 文件 265 项通过；`npm run test:desktop` 含类型检查、构建、模拟规划、逐步审批、依赖交接和汇总通过。`dist:win`、`test:packaged` 与团队解包版回归通过。

## 0.1.9 主动测试与路由

- `release-0.1.9` 基于 `28cf20e`。`shared/routing.ts` 同项目同连接样本、保守处理缺失指标，`src/RoutingPanel.tsx` 单独审批基准测试。`electron/task-engine.ts` 在普通调用与工具轮次复核上限。软预算不是账单上限。详见 `docs/agents.md`。
- 18 文件 261 项单测及 `npm run test:desktop`（含构建和类型检查）通过。模拟连接验证切换策略、批准后才发送、不泄露前轮记忆。`dist:win`、`test:packaged` 及智能体 `--packaged` 通过，未签名 Windows 包 136.5 MiB。

## 0.1.8 智能体中心与长期记忆

- `release-0.1.8` 基于 `5e88c9d`。`src/agents` 新增 19 个预设和自定义角色、按项目和角色保存的记忆、团队名单。角色导入不带授权，附带参考资料或插件时强制确认。明文存储异常时拒绝覆盖。见 `docs/agents.md`。
- `npm test` 17 文件 259 项通过。`npm run test:desktop`（含类型检查和构建）、`dist:win`、`test:packaged` 和智能体 `--packaged` 通过，Windows x64 未签名包 136.5 MiB。`scripts/smoke-agents.mjs` 使用隔离配置、回环模拟服务，测试重载记忆、默认未勾选、强制审批和团队配置。

## 0.1.7 娱乐

- `release-0.1.7` 基于 `ca701ad`。`src/leisure/` 集成浏览导航、行情代码、本地播放队列、小说阅读；`src/games/Arcade.tsx` 统一入口。`electron/leisure-browser.ts` 单独临时会话，`electron/browser-toolbar.ts` 与 `build/browser.html` 提供本地工具栏。网页无工作台桥接，浏览不是模型工具，用户确认才打开。说明见 `docs/release-0.1.7.md`。
- 2026-12-28 本地 `npm test` 16 文件 256 项通过，`npm run typecheck`、`npm run test:desktop`（含构建、八种语言和主题）、`npm run dist:win`、`npm run test:packaged` 和 studio / arcade / leisure 三组 `--packaged` 均通过。未签名 Windows x64 安装包 136.5 MiB。新桌面测试使用临时配置、模拟确认与内存站点、静音 WAV 和测试文本，不代表第三方网站播放、登录、实盘行情或干净系统安装验收。云端分发与校验文件以 GitHub 对应版本为准。

## 0.1.6 桌面体验与离线游戏

- `release-0.1.6` 基于 `efd2e85`；`ebbcb6e` 合入主分支历史演示资料。`src/games/` 三个独立游戏、工作模式、连接引导与预设、退出保护、版本检查、多文件标签、本机 Monaco、内存快照和按项目主动保存知识库，详见 `docs/release-0.1.6.md`。
- 本机 15 个文件 220 项测试、`npm run test:desktop`（包含 build、typecheck）、`npm run dist:win` 和 `npm run test:packaged` 通过。`node scripts/smoke-studio.mjs --packaged` 与 `node scripts/smoke-arcade.mjs --packaged` 通过。本机未签名安装包 136.5 MiB。桌面回归使用隔离配置和模拟服务。发布状态及云端校验值看对应 GitHub Release，不能用本机结果代替。
- 发布约定：每个完成版本在回归通过后推送版本分支和匹配版本标签，核对三份公开安装包及校验文件；主分支只做无冲突的快进同步。不得重写已发布的标签。

## 0.1.5 工作台（历史）

- 发布约定：仅主动推送匹配 `v主.次.修订` 的版本标签才运行 `.github/workflows/release.yml`。标签名必须匹配 `package.json`。复用 Windows、macOS 两套只读构建，独立发布任务核对三份安装包和校验文件后才公开，普通分支推送不发布。不把二进制、签名或密钥提交到 Git。
- `release-0.1.5` 基于 `ab8758e`。新增模型对比、按连接汇总用量、逐节点确认工作流、插件搜索筛选、知识库和编程空间。具体权限、临时数据生命周期和验证方法见 `docs/release-0.1.5.md`。
- `electron/knowledge.ts`、`office.ts` 处理受限文件导入，`src/pdf.ts` 在本机提取 PDF，`src/LocalFiles.tsx` 提供预览、转入草稿和差异另存；`shared/usage.ts` 仅记录选定的数值指标。
- `f546e98` 之后补齐：`electron/project-tree.ts` 在原生选择后限量列目录，支持取消及关闭授权；`src/ProjectBrowser.tsx` 按文件标识打开源文件。`src/FileAssistant.tsx` 支持预览后逐次确认、不带插件的文档问答与代码建议；匹配的单一完整代码块可审核差异后接受到编辑器。`src/UsagePage.tsx`、`electron/store.ts` 支持逐笔账单补录和重置，按币种汇总，保留原始上报值。
- 补充版验证：`npm test` 13 个文件共 195 项，`npm run test:desktop`、`npm run dist:win`、`npm run test:packaged` 和 `node scripts/smoke-studio.mjs --packaged` 均通过。Windows x64 本地安装程序 135.3 MiB，SHA-256 `D35AED380D16CFF652B34CF10D489B2F8D74E7FB4E9CD5BAEB5BA59B16FD9E09`。桌面用例使用本地模拟模型和临时文档，不等于真实服务计费或全新系统安装验证。GitHub Windows 51932034189、macOS 51932034193 成功仅对应补充前的 `f546e98`。
- 以下为首版 `f546e98` 的历史结果：Windows 本机通过 `npm test`（186 项）、`npm run test:desktop`、`npm run dist:win`（含类型检查和构建）、`npm run test:packaged`、`node scripts/smoke-studio.mjs --packaged`。本地未签名 x64 安装程序 135.3 MiB，SHA-256 `DF1D2E86D0ED18F3A219797E76FBA77F65522E8D85DF5938A25CD0901572A967`，仅适用于本地该次构建。未在干净系统安装，云端产物另行核实。

## 2026-12-26 · 0.1.4 首页与用户资料

`main` 的 `1c1d4b1` 保留 0.1.4 隔离环境演示及中文旁白、安装资料、使用教程和产品说明。Windows 构建 51927048497、Mac 双架构构建 51927048502 均成功，旧开发说明见 `docs/development-0.1.0.md`。

## 0.1.4 提示词与对话整理（历史）

- 用户授权继续丰富灵流。基于 `d7bbc00` 创建 `release-0.1.4`，实现提交 `afb3a1d` 已推送；未修改 main 和旧分支。版本号 0.1.4，无新增 npm 依赖。
- `src/TemplateLibrary.tsx`、`shared/templates.ts`、`electron/store.ts`：工作空间模板、12种命名变量、填空预览、从草稿保存、显式明文存储；不执行表达式或自动发送。六个首页入口，八语言。
- `src/useDrafts.ts`：项目新对话和既有对话分别暂存草稿和发送选项，退出清除；不保存插件选择。`src/history.ts`、`shared/retention.ts`：置顶、重命名、回答检索定位、TXT 导出和统一保留上限。
- 本地 186 项测试、构建、桌面回归、Windows 打包和解包应用启动验证通过，未签名安装程序约118.6 MiB。测试覆盖输入焦点、草稿及模板隔离、预览不发送、对话整理、原生保存返回路径、插件回归。详见 `docs/validation-0.1.4.md`。CI 运行：macOS 51926852498、Windows 51926852580，实际状态看 Actions。
- 前版 `d7bbc00` Windows 50961045428 与 macOS 50961045449 已成功，不能作为本版通过依据。

## 0.1.3 插件功能（历史）

- 分支 `release-0.1.3`，从 `0e22428` 新建；版本 0.1.3，main/既有发布分支不改。
- 用户选择 MCP 工具插件 + Skill 技能包。实现 HTTP MCP 服务连接与工具清单、只读 Markdown 技能导入、独立插件配置和加密Token、三类模型原生工具轮次。
- 每轮重新选择、默认无插件；确认模式逐工具展示参数并暂停；取消、插件版本变化或禁用/删除使授权失效。工具调用参数与结果随任务明文历史设置保存。
- 任务工具执行上限8轮/24次，不自动重试。MCP服务可能产生真实副作用，客户端取消不保证服务端停止，不提供回滚或任意VSIX兼容。
- 新入口：`shared/plugins.ts`、`electron/plugins.ts`、`mcp.ts`、`tool-completion.ts`、`plugin-runner.ts`；`src/PluginsPage.tsx`、`TaskPlugins.tsx`、`plugin-i18n.ts`；`scripts/smoke-plugins.mjs`。
- 功能提交 `17cb974` 已推送 origin/release-0.1.3，主分支及旧发布分支未动。Windows工作流50960828901、macOS双原生50960828917已触发，记录时运行中，非已通过；最新状态看Actions。
- 本轮 typecheck/build、165项单测（11文件）、原有及插件真实桌面流程均通过；插件八语言/940~1440布局、表单与授权实际按钮已验证。新增导航造成侧栏压缩遮挡项目按钮，已修复且完整回归通过。Windows最终安装包约118.6MiB，dist:win与test:packaged通过，未签名；Mac待推送后原生CI；证据见 `docs/validation-0.1.3.md`。运行时audit0，完整audit7 high构建链plist，已记录未强制修复。下文0.1.2及以前记录是历史结果。


## macOS 分发补充（0.1.2）

- 从 `6beeeff` 开始新增 `dist:mac`/`pack:mac`/`test:packaged:mac`，不改版本号和业务权限。
- 新增双原生runner工作流 `.github/workflows/macos.yml`：macos-15 arm64、macos-15-intel x64，DMG/ZIP和校验和作为Actions产物保留30天，不自动创建Release。
- 增加ICNS图标生成和结构测试、打包App架构/完整性/启动脚本。Windows本地 `npm test` 137项通过，build/test:desktop/dist:win/test:packaged通过。
- `834f9ec` 与最新 `df7f5e9` 的Apple芯片/Intel两个Mac任务均已成功：137项测试、DMG/ZIP构建、原生App启动、归档校验和产物上传通过。最新运行 `https://github.com/LiGWen/leenflow/actions/runs/50948413983`；Windows工作流 `50948414234` 也成功。首次 `/var` 与 `/private/var` 临时路径别名断言已用realpath修正后重跑，不跳过隔离验证。
- 同时核查Windows CI发现构建器隐式发布索要GH_TOKEN（本地打包不受影响）；dist:win补 `--publish never`，不扩大工作流权限，不创建Release。
- 安装与签名边界见 `docs/macos.md`。没有Developer ID证书、公证凭据，未签名/公证；DMG安装升级、Keychain与Finder环境仍待Mac实机验收。
- 本机已下载 `834f9ec` 成功运行的Apple芯片DMG/ZIP到 `release/macos-arm64-download/` 并核对SHA-256一致；Intel产物已在Actions，但本地下载网络超时、残缺文件已删除。最新两架构下载链接均记入macos文档，不能把旧构建的校验和用于新产物。

业务代码起点：`5fc5e05`（0.1.1 文档与验证），前版功能 `a16fb2e`；本轮提交以 `git log` 为准。
仓库：`https://github.com/LiGWen/leenflow.git`，分支：`release-0.1.2`（`main` 和 `release-0.1.1` 未改动）。
阶段：`0.1.2` 开发预览完成本机验证和安装包构建；远程构建和正式分发验收需分别核实。

## 0.1.2 本轮进展

- 按用户要求创建 release-0.1.2，阅读 Orca 固定修订 `cd607be613de9d45917685d9f023bf8fd6b30143` 的 README、任务看板、生成内容侧栏、快速打开交互逻辑及 MIT 许可。独立实现适合当前权限的交互，没有复制上游代码、资产或引入依赖。详见 `docs/orca-reference.md`。
- 新增真实状态任务看板：范围过滤、搜索、结束状态筛选、步骤进度、打开与取消；不通过拖拽更改执行状态。
- 新增 Ctrl+K 快速切换：当前空间/项目内搜索标题、用户消息和模型，方向键/Enter/Esc；最多显示50项，不请求模型。
- 新增生成内容侧栏：安全文本、复制、原生另存为、Esc、原生模态焦点管理；八语言和主题适配，保留默认折叠卡片。
- 真实桌面回归发现旧 Clipboard API 被全局权限拒绝，修复全部复制入口为来源校验、限100万字符的只写文本IPC；没有读取剪贴板接口，仍拒绝其他浏览器权限。
- `npm test` 134 项 / 7 文件通过；typecheck/build/test:desktop/dist:win/test:packaged 通过。新增看板搜索/筛选/取消、快速切换范围与键盘、侧栏焦点/复制/导出取消、八语言新页面、940/1024/1440布局回归。
- 安装包 `release/LeenFlow-0.1.2-x64-setup.exe` 约118.5MiB；未签名，未上传GitHub Release。运行时audit 0，完整audit 10 moderate构建依赖条目。真实云端与干净系统升级仍待验收。
- 新工程入口：`src/TaskBoard.tsx`、`task-board.ts`、`QuickSwitch.tsx`、`conversation-search.ts`、`ArtifactDrawer.tsx`、`useModalDialog.ts`；剪贴板验证 `electron/clipboard.ts`。
- 验证与边界：`docs/validation-0.1.2.md`、`docs/release-0.1.2.md`。下文0.1.1及首版记录保留为历史，不能覆盖本节最新结果。

## 0.1.1 本轮进展

- 同一对话多轮追问与流式回复；历史按 user/assistant 角色发送；最多 50 轮、最近 10 轮/8 万字符上下文，不做额外付费摘要。
- 工作空间、项目新增/重命名/删除与对话过滤；活动范围禁止删除，级联删除隔离；v1 配置迁移保留连接、密钥和选择保存的历史，ready/running/awaiting-approval 重启统一取消。
- 安全 Markdown，代码/文件生成内容折叠，摘要单独可读；可复制与原生对话框另存为，未授予自动工程编辑权限。
- 八套内置主题及自定义本机图片；八语言界面资源和默认回复语言。模型返回、规则计划/推荐及部分主进程错误仍可能保留原文，尚未母语人工校对。
- 导入 Anthropic frontend-design / webapp-testing 的有许可固定版本适配 Skill；原生图片限制 PNG/JPEG/WebP、6 MB、最长边缩放 2560，仅本机保存。
- 101 项测试通过；typecheck/build/test:desktop/dist:win/test:packaged 全部通过。桌面覆盖追问上下文、确认、分类 CRUD、文件卡片/导出/取消、背景图片/清除、九种外观、八语言及 940/1024/1440 宽度。
- 运行时 audit 0；完整 audit 仍有 10 项 moderate 构建工具告警。
- 安装包：`release/LeenFlow-0.1.1-x64-setup.exe`，约 118.5 MiB；未签名、未发布 GitHub Release。真实云端、干净系统安装升级/卸载和完整无障碍验收仍未执行。
- 详细证据：`docs/validation-0.1.1.md`；版本说明：`docs/release-0.1.1.md`。

以下“已实现内容”章节保留首版历史说明，与上面的新版差异一起阅读。

## 用户目标与当前实际范围

用户希望做独立运行的 Windows `.exe`，供普通人和程序员使用；支持多模型、可视化编程、官方插件、可视化 Agent 任务、本机工具/模型发现、任务拆解和适配模型，提供自动执行与逐步确认。

当前交付的是多模型文本工作台，而非完整开发环境或任意电脑任务助手。用户已表示「现在还是有很多毛病」，截至本次记录尚未给出具体复现步骤。下一轮应优先接收并复现用户的问题，不以测试通过否定真实体验问题。

## 已实现内容

### 桌面与界面

- Electron + React + TypeScript，electron-vite 构建，Windows x64 NSIS 安装包。
- 中文工作台、最近任务、任务记录、模型与连接、本机发现、设置页。
- 任务输入、示例需求、自动/逐步确认、模型选择、仅本机选项、流式结果、复制结果和取消任务。
- 浏览器模式是只读预览，禁用真实桌面调用；不是一个独立 Web 服务。
- 初版图标和安装快捷方式，窗口标题为「灵流 LeenFlow」。

### 模型连接

- OpenAI 兼容 Chat Completions、Anthropic Messages、Gemini GenerateContent 的文本 SSE 流式适配。
- 连接新增/编辑/删除/启用、API 根地址和模型名配置、模型列表连接测试。
- 保留自定义 API 路径；远程 HTTPS，本机回环可 HTTP，拒绝重定向。
- 模型列表可访问不代表实际生成有权限；部分服务不支持列表接口。
- 当前不支持非 SSE 生成、图片/音视频输入、工具调用、OpenAI Responses 专用接口。

### 任务规划与运行

- 按关键词识别写作、代码建议、文本分析和普通任务。
- 部分复合需求拆为两步，其余单步；不是模型生成的任意任务图。
- 根据模型名称和任务类别规则推荐，尊重手动指定和已启用状态；并未评测能力、实时价格或延迟。
- 确认模式每次模型调用前暂停，可换模型；自动模式连续执行规划步骤。
- 校验执行前接收地址、接口类型和模型等配置，防止规划后意外更换接收方。
- 原始需求和先前步骤文本发送给当前步骤模型；不同步骤可涉及不同服务商。
- 最多 3 个任务并发、20 个待处理任务；单次请求 180 秒，输出上限 20 万字符。限制以源码为准。
- 已有任务状态与步骤状态、取消、错误显示；无自动换模型回退、自动重试或断点续跑。

### 本机发现

- 用户点击后请求 `127.0.0.1:11434` 的 Ollama 和 `127.0.0.1:1234` 的 LM Studio 模型列表，支持手动导入。
- 检查 PATH 和部分常见位置中的 Claude Code、Codex CLI、Gemini CLI、Cursor、Ollama 启动文件。
- 启动文件只表示可能已安装，未做版本/完整性/可调用性验证；不会执行程序、读取登录态或工具内部模型清单。
- 自定义端口通过连接页手动添加，不扫描整个磁盘，不保证发现全部 AI 工具或模型。
- 本机模型仍需现有本机服务提供推理；未内置模型推理引擎。

### 数据与桌面权限

- 窗口启用沙箱和 context isolation，关闭 Node integration，预加载层只暴露受限接口。
- 主进程模型请求使用 Electron 网络栈和系统代理；尚无独立代理设置。
- API Key 通过 `safeStorage` 加密保存，不返回渲染进程；系统安全存储不可用时拒绝保存密钥。
- 保留密钥时更换接收域名须重新输入或清除原密钥。
- `userData` 下 `leenflow.json` 保存配置；默认仅会话任务，开启后明文保存历史，关闭后移除磁盘任务内容。
- 历史加载时 `running` 和 `awaiting-approval` 转为取消，不自动重发；`ready` 状态的恢复策略需单独核实，不能笼统声称所有未完成状态都取消。
- 当前无文件读写工具、终端、浏览器、付款、对外消息或插件执行权限。

## 工程入口

- `src/App.tsx`：主要页面、对话/分类/连接表单和设置。
- `src/MessageOutput.tsx`：安全 Markdown 与折叠生成内容；`src/i18n.ts` / `i18n-guidance.ts`：八种语言资源；`src/release.css`：主题变量与新版布局。
- `src/styles.css`、`src/readability.css`：0.1.0 历史样式，0.1.1 已不再导入；新界面样式以 `release.css` 为准。
- `shared/types.ts`：桌面与页面类型协议。
- `electron/main.ts`：窗口、网络注入、受限 IPC 与权限；`electron/preload.ts`：页面 API。
- `electron/providers.ts`：请求结构、鉴权、SSE 读取和响应限制。
- `electron/planner.ts`：规则拆解和模型推荐。
- `electron/task-engine.ts`：状态、确认、流式更新、取消、并发控制。
- `electron/store.ts`：配置、加密密钥、历史与重启处理；`electron/validation.ts`：输入验证。
- `electron/discovery.ts`：固定端口和有限路径检测。
- `tests/core.test.ts`：离线单元/集成测试。
- `scripts/smoke.mjs`：真实 Electron + 本机模拟接口 + 页面操作；`scripts/smoke-packaged.mjs`：打包 EXE 启动检查。
- `package.json`、`electron.vite.config.ts`：开发与构建；`.github/workflows/windows.yml`：Windows 自动构建流程，已配置但尚未在本轮核查远程运行状态。

## 已有验证证据

以下是首版当次结果，不是对未来修改的保证：

- `npm run typecheck` 通过；首次提交前复跑通过。
- `npm test` 51 项通过；首次提交前复跑通过。
- `npm run build` 和 `npm run dist:win` 通过。
- 真实 Electron 流程通过：安全隔离、连接测试、确认授权、本机 SSE；表单新增连接、按钮测试连接、创建任务、确认、输出。
- 1440、1024、940 宽度无横向溢出检查通过；不等于所有字体缩放和无障碍场景通过。
- `npm run test:packaged` 通过：打包 EXE 启动、测试配置隔离、preload、IPC、本机发现页面。
- 当次 `npm audit --omit=dev` 0 个已知漏洞；完整 audit 仍有 10 个 moderate 构建依赖条目，需正式发布前复核。
- 未用真实密钥、未产生付费模型调用；云端生成质量、权限、费用和代理仍待实测。
- 未做全新系统安装/卸载/升级、长期运行、断电恢复或完整读屏验收；未配置数字签名。

## 构建产物和运行提示

- 安装包：`release/LeenFlow-0.1.0-x64-setup.exe`，当次约 118.2 MiB。
- 解包程序：`release/win-unpacked/LeenFlow.exe`，须保留整个解包目录，不能只复制一个 EXE。
- 这些产物和 `node_modules/`、`dist/`、`dist-electron/` 已被忽略，不在 Git 提交内。
- `npm ci` 的 postinstall 安装 Electron；构建复用 `node_modules/electron/dist`。
- 曾遇 GitHub 二进制下载中断，按官方文档配置中国镜像后成功；未关闭 TLS 或文件校验。
- 终端开发时 `npm run dev`；开发依赖需要 Node.js 22.12+，安装后的用户无需开发运行环境。
- 代码签名、商标/域名查重、正式隐私文本和开源许可证尚未完成；当前 `UNLICENSED`。

## 研发记录

### 2026-12-21：首版开发与提交

- 从仅含 README 的仓库实现以上桌面文本工作台。
- 提交 `ff23a67` 已推送 `origin/main`，工作区当时干净。
- 本机安装包已生成；未上传 GitHub Release，不把代码推送等同安装包发布。

### 2026-12-21：研发 Skill 留档

- 用户要求先记录进度并提交，然后继续优化；本轮只新增研发接续记录与指引，不改变应用功能。
- 记录本阶段边界、证据和待办；本轮 `git diff --check` 与 `npm test` 通过，51 项测试全部通过。未修改业务代码，未重新构建安装包；推送结果以 Git 命令回执为准。
