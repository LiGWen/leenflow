# Orca 参考研究与灵流 0.1.2 取舍

研究日期：2026-12-21。参考仓库：https://github.com/stablyai/orca 。固定研究修订：`cd607be613de9d45917685d9f023bf8fd6b30143`。本文记录的是该修订 README 与源码的静态阅读结果，未安装或运行 Orca，也未验证其全部产品能力。

## 已阅读的实现

- `src/renderer/src/components/dashboard/board/AgentKanbanBoard.tsx`：将真实执行状态投影为看板列，提供搜索和打开任务入口。
- `src/renderer/src/components/artifacts/ArtifactDetailDrawer.tsx`：生成内容的右侧独立查看区，标题、关闭和焦点恢复。
- `src/renderer/src/components/artifacts/ArtifactPreview.tsx`：通过 Electron webview 加载分享地址，并处理加载、超时和清理。
- `src/renderer/src/components/file-actions/quick-open/use-quick-open-interaction.ts`：快速打开时用交互代次识别已失效的异步操作，避免工作区切换后的迟到结果。
- README：介绍聊天/终端、Agent 编排、远程、Git、生成内容等产品能力；这些是上游功能说明，不是灵流已具备的能力。

## 本轮采用

1. **真实状态看板**：灵流的 ready / awaiting-approval / running / completed / failed / cancelled 映射为可视化分组。状态由任务引擎决定，不提供拖拽修改状态。
2. **快速切换**：`Ctrl+K` 打开当前工作空间/项目内的本地对话搜索。搜索标题、用户消息和模型名称；限制渲染数量，支持键盘选择，不发起模型请求。搜索同步完成，无异步文件打开流程，因此不移植上游代次控制逻辑。
3. **生成内容侧栏**：折叠文件卡片之外提供独立查看，原生模态对话框管理焦点，支持复制和现有受限另存为。内容始终按文本显示，不执行 HTML、脚本或代码。

以上均根据灵流现有数据与权限接口独立实现，没有复制 Orca 的源码、图片、商标、UI 资源或依赖，也没有把参考仓库并入本项目。

## 本轮暂缓

- 上游 webview/在线分享预览：会增加网络和嵌入内容权限。灵流只显示转义文本。
- CLI Agent、终端、工程编辑、Git/worktree、远程服务器、移动端、插件执行：需要独立的权限模型、审计、取消及错误恢复，不能直接启用。
- 多 Agent 编排：当前仍是已有规则规划器和有限并发执行，没有新增任意任务图或后台工作进程。

## 许可

上游固定修订的 `LICENSE` 是 MIT，版权声明为 `Copyright (c) 2026 Lovecast Inc.`。若后续复制上游代码或其重要部分，须保留完整版权和 MIT 许可文本，并明确修改和来源。本轮只借鉴交互思想并独立实现，不将上游许可证当作灵流整个项目的许可证；灵流仍为 `UNLICENSED`。现有 Anthropic 研发 Skill 的许可记录仍见 `third-party-skills.md`。
