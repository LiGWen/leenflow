# 0.1.3 验证记录

日期：2026-12-22。基线：`0e22428`，分支：`release-0.1.3`。

## 本轮范围

HTTP MCP 工具服务、Skill 文本导入、系统安全存储、插件可视化管理、三类模型原生工具调用、逐轮选择、逐工具确认、取消与授权撤销、审计和旧配置兼容。

## 实际执行结果

- `npm run typecheck`：通过；`npm test`：11个文件、165项全部通过。
- `npm run build`：通过，现有Electron45/React19/Vite8工具链，无新增npm依赖。
- `npm run test:desktop`：通过，保留原有对话/看板/快速切换/文件侧栏/剪贴板/分类/八语言/主题/940~1440布局回归；新增MCP初始化/发现、原生Skill导入及取消、管理页、八语言插件页、表单新增/Esc关闭、工具批准前不调用、真实按钮批准、原生工具结果回模型、明文审计与禁用撤销。
- 单元补充：Token不返界面且加密、完整URL变更密钥保护、HTTP与头注入拒绝、JSON/SSE响应和session、服务端请求拒绝、旧授权失效、刷新竞争、参数Schema、工具轮次限制、模型连接变更、取消与重启、三模型原生工具往返及Gemini签名字段保留。
- 桌面检查曾发现增加导航后侧栏flex压缩导致项目按钮被遮挡；修复非弹性区的收缩后重跑上述原有回归通过，没有跳过按钮操作。
- Windows：最终源码 `npm run dist:win` 与 `npm run test:packaged` 通过，`release/LeenFlow-0.1.3-x64-setup.exe` 约118.6 MiB；解包EXE启动、隔离profile、preload、state IPC和discovery UI通过，未签名，未进行完整安装/升级/卸载。
- macOS：提交 `17cb974` 后已触发原生arm64/x64工作流 [50960828917](https://github.com/LiGWen/leenflow/actions/runs/50960828917)，记录时运行中；本地无法运行，没有借用0.1.2结果。Windows工作流 [50960828901](https://github.com/LiGWen/leenflow/actions/runs/50960828901) 同时运行中，不能将触发成功当作云端通过。


## 后续构建结果（2026-12-26 复核）

功能提交及分支最新 `d7bbc00` 的两套工作流均已成功，最新结果为 [macOS 双架构](https://github.com/LiGWen/leenflow/actions/runs/50961045449) 和 [Windows](https://github.com/LiGWen/leenflow/actions/runs/50961045428)。仅代表自动化验证，未做手动安装或签名验收。

## 验证方法

- `npm run typecheck`、`npm test`、`npm run build`。
- `npm run test:desktop`：原有完整桌面流程 + 新 `scripts/smoke-plugins.mjs`。真实 Electron/preload/IPC，回环模拟 MCP 与模型，不使用真实服务密钥、不产生付费调用。
- `npm run dist:win`、`npm run test:packaged`：生成 0.1.3 Windows 安装包并检查解包程序启动。
- macOS 通过推送后原生 arm64/x64 CI；结果须单独核查，不能借用 0.1.2 的成功运行。

## 必须区分的边界

- 三模型原生协议通过离线响应测试不等于所有提供商、模型与中转工具协议兼容；需具体服务实测。
- 本轮不提供内置 MCP 服务器或运行时安装，外部服务必须已经可访问。认证仅静态 Bearer Token，无 OAuth/stdio。
- 外部服务可以有副作用；取消不等于撤销、无幂等重试/自动回滚。提示注入风险仍需用户判断来源和参数。
- 系统安全存储在测试中使用替身；真实 Windows/macOS 凭据保护、代理和干净系统升级/卸载尚需平台验收。
- 无代码签名、无 Apple 公证；本地打包成功不等于正式发行或发布 GitHub Release。
- 当次 `npm audit --omit=dev` 为 0；完整 `npm audit` 为 7 high 构建依赖传播条目（plist），dry-run未给出能消除此链的兼容升级，未强制修复。详见 `dependency-notes.md`。
