# 第三方研发 Skill

导入日期：2026-12-21。来源仓库：[anthropics/skills](https://github.com/anthropics/skills)，固定提交 `c82f95bc9d46711013adb11f692bcd915f559ce0`。

## frontend-design

- 上游：[原始 Skill](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design/SKILL.md)。
- 本地：`.cursor/skills/frontend-design/SKILL.md`，同目录保留上游 Apache 2.0 许可条款。
- 适配：保留设计计划、信息层级、字体与配色、减少装饰、明确动作标签、可访问性、截图复核原则；针对桌面对话、主题变量、文件卡片和真实权限边界重写简化，文件注明修改。

## webapp-testing

- 上游：[原始 Skill](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/webapp-testing/SKILL.md)。
- 本地：`.cursor/skills/webapp-testing/SKILL.md`，同目录保留 Apache 2.0 许可条款与 Anthropic, PBC 版权声明。
- 适配：采用先检查渲染结果再操作、语义选择器、等待可观察状态、截图和资源清理流程；使用已有 JavaScript `playwright-core` / Electron 测试，不导入或执行上游 Python 脚本，因此没有悬空脚本依赖。

## 本轮使用和限制

Skill 只用于 Cursor 研发，不打入应用运行权限系统，不提供自动安装插件或调用电脑工具。手动核查来源与许可证后，仅导入适配文字，不运行仓库中的远程脚本。外部 Skill 不覆盖本项目安全约束。

本轮应用重点：对话可读性、摘要与文件分离、配色变量、八主题一致性、键盘焦点、流式上下文及跨项目隔离回归。UI 具体实现仍以本项目代码为准，导入 Skill 不代表界面已经完成所有人工验收。
