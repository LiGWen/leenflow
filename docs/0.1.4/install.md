# 灵流 0.1.4 · 下载与安装

[返回首页](../../README.md) · [产品介绍](product.md) · [安装后连接模型](guide.md)

使用安装包不需要 Node.js、Python 或代码编辑器。请先登录 GitHub，选择与电脑匹配的包，**解压下载到的最外层 ZIP**。这些是 `release-0.1.4` 提交 `ab8758e` 的开发预览构建，不是正式签名发行版。

## Windows 10 / 11 · x64

1. 下载 [LeenFlow-Windows-x64](https://github.com/LiGWen/leenflow/actions/runs/51927048497/artifacts/17903653167)。也可从 [Windows 构建页](https://github.com/LiGWen/leenflow/actions/runs/51927048497) 底部的 **Artifacts**（构建产物）找到它。
2. 在资源管理器右键 ZIP，选「全部解压」。确认里面是 `LeenFlow-0.1.4-x64-setup.exe`，再双击运行，按安装向导完成安装。
3. 从开始菜单打开 LeenFlow。看到「工作台」后按[首次使用教程](guide.md)添加模型。提示没有连接时无需重装。

安装程序未签名，SmartScreen 可能提示未知发布者。请核实下载来源和版本；来源不明确或设备策略禁止时停止安装，保留系统安全保护。

## macOS · Apple 芯片或 Intel

点左上角苹果菜单 →「关于本机」。看到「芯片 Apple M…」选第一项，看到「处理器 Intel…」选第二项。

- [Apple 芯片 · arm64](https://github.com/LiGWen/leenflow/actions/runs/51927048502/artifacts/17904680348)：打开 `LeenFlow-0.1.4-mac-arm64.dmg`。
- [Intel · x64](https://github.com/LiGWen/leenflow/actions/runs/51927048502/artifacts/17904505262)：打开 `LeenFlow-0.1.4-mac-x64.dmg`。

1. 在[同一次 macOS 构建](https://github.com/LiGWen/leenflow/actions/runs/51927048502)中确认架构。解开外层 ZIP 后应有 DMG、应用 ZIP 和 SHA-256 校验清单。内层 ZIP 是备选格式，无需安装两次。
2. 校验下载完整性：打开「终端」，输入 `cd `（末尾留空格），把解压后的文件夹拖进终端，回车。Apple 芯片运行 `shasum -a 256 -c LeenFlow-mac-arm64-SHA256SUMS.txt`；Intel 运行 `shasum -a 256 -c LeenFlow-mac-x64-SHA256SUMS.txt`。保留原始文件名，确认清单中的两项均显示 `OK`。校验失败请停止安装并重新下载。校验和不代替开发者签名。
3. 打开对应 DMG，把 `LeenFlow.app` 拖到「应用程序」，推出磁盘映像，从「应用程序」启动。
4. 此预览版没有 Developer ID 签名和 Apple 公证，系统可能阻止启动。仅在确认来源可信时参考 [Apple 关于打开应用的说明](https://support.apple.com/zh-cn/102445)。请保留系统安全保护，受管理的设备请联系管理员。

## 下载或升级时遇到问题

- **链接打不开、看不到下载按钮**：确认已登录 GitHub，再打开上面的构建页，查看底部 Artifacts。下载 `Code → Download ZIP` 得到的是源码，不能当作安装包。
- **提示已过期**：这些下载有时限，Mac 构建保留 30 天。查看 [Windows 历次构建](https://github.com/LiGWen/leenflow/actions/workflows/windows.yml?query=branch%3Arelease-0.1.4) 或 [macOS 历次构建](https://github.com/LiGWen/leenflow/actions/workflows/macos.yml?query=branch%3Arelease-0.1.4)。选同分支成功且未过期的构建，核对文件名；没有可用包时需等待维护者重新构建。`main` 的安装包对应旧版。
- **已安装旧版**：先导出重要对话，另存未发送的草稿，完全退出再升级。升级、卸载及干净系统安装尚未做完整人工验收，置顶不能代替备份。
- **能打开但无法回答**：安装包不包含模型。请先[连接本机或云端服务](guide.md)，再用一句不含敏感信息的问题验证。

开发者可从 [0.1.4 源码](https://github.com/LiGWen/leenflow/tree/release-0.1.4)自行构建，另见 [Mac 构建说明](https://github.com/LiGWen/leenflow/blob/release-0.1.4/docs/macos.md)。
