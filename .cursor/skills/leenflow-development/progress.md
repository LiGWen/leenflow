# 灵流研发进度

记录日期：2026-12-21。
业务代码基线：`ff23a67`（`feat: add LeenFlow v0.1.0 desktop preview`）。
仓库：`https://github.com/LiGWen/leenflow.git`，分支：`main`。
阶段：`0.1.0` 开发预览已交付，进入用户试用反馈与问题优化阶段，尚不具备正式发行条件。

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

- `src/App.tsx`：所有主要页面、连接表单和任务详情，体积较大，后续可逐步拆分。
- `src/styles.css`、`src/readability.css`：主体样式与可读性覆盖，后续整理时避免直接删除覆盖导致视觉回归。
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
