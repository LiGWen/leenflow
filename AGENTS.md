# LeenFlow 开发约定

## 研发接续记录

继续开发、修复问题、优化界面、测试或打包灵流前，先阅读项目 Skill：`.cursor/skills/leenflow-development/SKILL.md`，按需读取同目录的 `progress.md` 与 `backlog.md`。完成功能或问题修复后更新记录；历史验证不等于当前改动已通过验证。

## 开发约束

- 产品面向普通用户，默认使用清晰中文；不能将未实现的功能包装成可用能力。
- `src/` 为无 Node.js 权限的渲染进程；所有桌面能力通过 `shared/types.ts` 的受限协议暴露。
- 不向界面返回 API Key，不在日志中记录凭据、请求头或任务原文。使用系统安全存储。
- 云端连接强制 HTTPS；HTTP 仅用于本机回环。网络请求禁止跨地址重定向。
- “仅本机”以实际服务地址判定，不能信任界面传入的 `local` 标记；本机代理内部转发无法由本软件保证。
- 自动模式只自动执行已授权范围内的操作。添加文件、终端、浏览器、MCP 工具时，必须先实现独立授权、取消和审计机制。
- 检测到工具文件不代表可调用，不读取其他软件的登录凭据或密钥。
- 修改后运行 `npm run typecheck`、`npm test`、`npm run build`；改 Electron 通信时运行 `npm run test:desktop`。
- Windows 安装包通过 `npm run dist:win` 生成。签名凭据和模型密钥不得提交到仓库。
- 第一版不兼容任意 VS Code 插件，不承诺“所有 AI 自动接入”或“绝对最优模型”。
