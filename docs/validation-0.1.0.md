# 0.1.0 当次验证结果

验证环境：Windows 11 x64（10.0.22631），Node.js 22.22.2，Electron 45.8.2。
日期：2026-12-21。

## 已通过

- `npm run typecheck`：主进程、预加载脚本、界面和测试 TypeScript 检查通过。
- `npm test`：51 项离线测试通过，覆盖地址验证、密钥保存、历史持久化、规则推荐、三类模型接口格式、流式分帧、确认授权、取消、接收地址变更阻止、本机发现等。
- `npm run build`：Electron 主进程与预加载脚本、React 界面构建通过。
- `node scripts/smoke.mjs`：启动真实 Electron，验证沙箱/进程隔离、API 状态、连接测试、逐步确认、本机 SSE 输出；通过页面表单保存连接和测试连接，点击创建任务与确认；检查 1440、1024、940 宽度无横向溢出。
- Windows NSIS 安装程序已生成：`release/LeenFlow-0.1.0-x64-setup.exe`，约 118.2 MiB。
- `node scripts/smoke-packaged.mjs`：启动打包后的 `release/win-unpacked/LeenFlow.exe`，验证 packaged 状态、独立测试配置目录、预加载通信和本机发现界面。
- 浏览器只读界面检查：工作台、模型连接页可显示；浏览器中不开放桌面操作。
- `npm audit --omit=dev`：0 个已知漏洞。构建期仍有 10 个 moderate 告警，见 `dependency-notes.md`。

## 网络与打包说明

GitHub 二进制下载出现中断。开发用 Electron 通过文档列出的中国镜像下载，并按 Electron 包自带校验文件校验；构建重用 `node_modules/electron/dist`，避免重复下载。NSIS 工具通过 electron-builder 镜像取得。未关闭 TLS 或文件校验。

## 尚未验证

- 真实云端账户的生成质量、模型访问权限、费用、地区可达性与系统代理的具体环境兼容性。
- 全新、没有开发环境的 Windows 机器上的安装、卸载、升级流程；当次验证为打包 EXE 启动，不等于完成安装程序的全流程验收。
- 长时间运行、大量历史、异常断电、无障碍读屏完整体验。
- 数字签名与 SmartScreen 信誉。目前无签名证书，安装包属于开发预览。

以上测试没有使用真实 API Key，也没有产生付费模型调用；测试服务输出不代表真实模型能力。
