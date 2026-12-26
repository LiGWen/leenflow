# 灵流 LeenFlow

把零散的会议记录整理成行动清单，下次开会还能沿用同一套提问。灵流是一款多模型 AI 桌面工作台，你可以接入本机或云端模型，按项目管理对话，在发送前确认内容交给谁。

**0.1.4 开发预览** · [产品介绍](docs/0.1.4/product.md) · [下载安装](docs/0.1.4/install.md) · [使用教程](docs/0.1.4/guide.md) · [对应源码](https://github.com/LiGWen/leenflow/tree/release-0.1.4)

[![灵流 0.1.4 宣传片：用会议纪要模板整理读书会分工，确认模型、查找回答、查看任务看板和选择插件。点击获取中文旁白版。](docs/0.1.4/media/LeenFlow-0.1.4.gif)](https://github.com/LiGWen/leenflow/raw/refs/heads/main/docs/0.1.4/media/LeenFlow-0.1.4.mp4)

**从一段笔记到一份行动清单** · 49 秒，真实应用界面，示例数据与模拟模型回复。上方为全片静音字幕版。[下载中文旁白 MP4](https://github.com/LiGWen/leenflow/raw/refs/heads/main/docs/0.1.4/media/LeenFlow-0.1.4.mp4) · [跟着视频操作](docs/0.1.4/guide.md)

## 安装灵流

[Windows x64](https://github.com/LiGWen/leenflow/actions/runs/51927048497/artifacts/17903653167) · [Mac · Apple 芯片](https://github.com/LiGWen/leenflow/actions/runs/51927048502/artifacts/17904680348) · [Mac · Intel](https://github.com/LiGWen/leenflow/actions/runs/51927048502/artifacts/17904505262)

登录 GitHub 后下载并解压。以上是 0.1.4 的临时构建包，Windows 未签名，macOS 未经 Developer ID 签名和 Apple 公证。请先查看[安装与校验步骤、链接过期处理](docs/0.1.4/install.md)。灵流不附带模型或云端额度。

## 第一次使用

1. **选一个模型。** 在「本机发现」导入已启动的 Ollama 或 LM Studio 模型，或在「模型与连接」添加自己的云端接口。
2. **试一次会议纪要。** 在工作台打开「会议纪要」，粘贴记录，预览后点「填入输入框」。选择「逐步确认」，发送后核对接收模型，再批准执行。
3. **留住结果。** 对话结束后点「导出对话文本」保存到电脑。默认退出后不保留历史，置顶也不例外。下次可以用「提示词库」复用整理规则。

还可以用灵流[解释代码、比较方案、润色文案](docs/0.1.4/product.md)，或在[任务看板](docs/0.1.4/guide.md#任务看板)查看哪些步骤需要确认。外部工具默认禁用；启用并选用后可能实际修改数据或产生费用。

## 开发与版本

此首页介绍 [release-0.1.4](https://github.com/LiGWen/leenflow/tree/release-0.1.4)。**`main` 中的应用源码仍为 0.1.0**，请切到对应版本再构建。

[0.1.4 开发说明](https://github.com/LiGWen/leenflow/blob/release-0.1.4/README.md) · [版本记录](https://github.com/LiGWen/leenflow/blob/release-0.1.4/CHANGELOG.md) · [验证范围](https://github.com/LiGWen/leenflow/blob/release-0.1.4/docs/validation-0.1.4.md) · [0.1.0 原开发文档](docs/development-0.1.0.md)
