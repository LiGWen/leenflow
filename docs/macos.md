# macOS 安装包

版本：0.1.4 开发预览。更新：2026-12-26。

本版请查看 [release-0.1.4 的 macOS 构建](https://github.com/LiGWen/leenflow/actions/workflows/macos.yml?query=branch%3Arelease-0.1.4)。确认运行成功且 DMG 文件名与版本、芯片匹配后再下载，勿混用旧版校验和。

历史：0.1.3 提交 `d7bbc00` 的 [双架构构建](https://github.com/LiGWen/leenflow/actions/runs/50961045449) 已成功。仅供旧版使用：[Apple 芯片](https://github.com/LiGWen/leenflow/actions/runs/50961045449/artifacts/17506906601) · [Intel](https://github.com/LiGWen/leenflow/actions/runs/50961045449/artifacts/17507400172)。

## 0.1.2 历史构建（2026-12-22）

[此轮成功构建](https://github.com/LiGWen/leenflow/actions/runs/50948413983) 的 Apple 芯片和 Intel 两个任务均已通过：137项测试、DMG/ZIP构建、原生打包App启动、沙箱/IPC、归档完整性和产物上传。对应提交 `df7f5e9`，前次成功验证 `834f9ec` 的运行 `50947790505` 也保留了两版产物。最新Windows工作流 `50948414234` 同样成功。

下载入口：[Apple 芯片 arm64](https://github.com/LiGWen/leenflow/actions/runs/50948413983/artifacts/17501273091) · [Intel x64](https://github.com/LiGWen/leenflow/actions/runs/50948413983/artifacts/17500853131)。Actions下载通常需要登录GitHub，产物保留30天。尚未创建GitHub Release。

首次测试曾因Mac的 `/var` 与 `/private/var` 路径别名比较失败，现已改为比较realpath并通过重跑；并非将失败跳过。没有Developer ID签名/公证；完整用户安装流程仍待实机验收。

本机额外下载了前次成功运行 `50947790505` 的Apple芯片产物，位于 `release/macos-arm64-download/`，DMG/ZIP的SHA-256均与该次CI清单一致。这与上面的最新运行产物来自不同构建，不应混用校验清单。Intel产物在GitHub已完整上传，但本机下载因网络超时未完成，已删除残缺归档；请使用上面的Intel下载入口。

## 选择版本

- Apple 芯片（M系列）：`LeenFlow-0.1.4-mac-arm64.dmg`。
- Intel 芯片：`LeenFlow-0.1.4-mac-x64.dmg`。
- 同时提供同名 `.zip` 归档；解压后包含 `LeenFlow.app`，不要拆分应用包。
- 在「关于本机」查看芯片类型。最低系统版本以 Electron 45 的官方支持范围为准；本轮构建与自动启动验证安排在 macOS 15 上，不宣称已覆盖其他系统。

## 获取和安装

GitHub Actions 的 **macOS desktop** 工作流在 `release-*`、main/master 推送或拉取请求时运行，也可手动运行。构建成功后，在该次运行的 Artifacts 下载 `LeenFlow-macOS-arm64` 或 `LeenFlow-macOS-x64`，解开最外层 Actions 归档即可得到 DMG、ZIP 和 SHA-256 清单。

双击DMG，将 `LeenFlow.app` 拖到「应用程序」，推出磁盘映像后从应用程序启动。当前包未使用 Developer ID 签名或 Apple 公证，Gatekeeper 可能阻止启动；请先核实来源和校验和，按 Apple 官方对可信应用的安全审批方式操作，不要关闭系统安全保护或使用批量移除隔离属性的命令。正式公开发行前应配置签名、公证并执行干净系统验收。

这是 Actions 临时构建产物（保留30天），不等于 GitHub Release 长期下载。当前构建状态以实际 Actions 结果为准，配置提交不等于包已成功生成。

## 在 Mac 本地构建

需要 Node.js 22.12+、Git 和 macOS 开发工具。`npm ci` 下载当前机器架构的 Electron；不要从 Windows 复制 `node_modules`，也不要使用另一CPU架构的 Electron 目录。

```sh
npm ci
npm test
npm run dist:mac
npm run test:packaged:mac
```

`dist:mac` 默认构建本机CPU架构，生成 `release/LeenFlow-0.1.4-mac-<arch>.dmg` 与 `.zip`。`pack:mac` 只生成 `.app` 目录。GitHub 工作流使用 Apple 芯片和 Intel 原生 runner 分别执行，避免复用 `electronDist` 指向的错误平台/CPU二进制。

## 验证与权限

- 工作流执行离线测试、类型检查、构建；随后检查 Mach-O CPU、DMG/ZIP 完整性，并启动打包App验证版本、隔离配置、preload、受限IPC、沙箱与发现界面。
- Windows上的本轮测试不能代替macOS运行结果。完整DMG拖拽安装、升级/卸载、Keychain、代理、Finder启动后的PATH及本机发现覆盖仍需Mac实机验收。
- 不提供额外工程文件、终端、远程控制或插件执行权限；不为测试读取任何真实第三方凭据。
