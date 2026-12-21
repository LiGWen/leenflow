# 开发期依赖风险记录

检查日期：2026-12-21。此文件只记录当次自动扫描结果，不代表完整安全审计。

## 本轮处理

- 升级至 Electron 45、Vite 8、electron-vite 6、Vitest 5。
- 构建依赖中的 `tar` 固定到 8.1.12 或兼容的更新版本。
- `minimatch` 7+ 的依赖固定到 11.0.20 或兼容的更新版本。
- `semver` 7+ 的依赖固定到 7.8.6 或兼容的更新版本。
- 这些跨主版本覆盖需要通过类型检查、测试和 Windows 打包验证，不可只依赖扫描结果。

## 尚待上游修复的构建工具告警

`npm audit` 当前报告 10 个 moderate 条目，源于 electron-builder 26 的旧版 `glob` 依赖及其传播路径：`@electron/asar`、`@electron/universal`、`app-builder-lib`、`dmg-builder`、`electron-builder`、`electron-builder-squirrel-windows`、`electron-winstaller`、`glob`、`rimraf`、`temp`。

直接把 `glob` 7 替换成 15 会破坏回调接口；把 asar 3 替换成 ESM-only 的 asar 4 也需要确认构建工具接口兼容性。本轮保留稳定打包工具链并如实记录，没有使用全局强制替换隐藏告警。

这些依赖仅用于构建，不打入应用运行时依赖；仍然应避免使用不可信构建输入，且不能将本版本视为正式发布就绪。正式分发前需重评告警并升级兼容的修复版本。

当次 `npm audit --omit=dev` 为 **0 个已知漏洞**。这不意味着整个软件不存在漏洞。
