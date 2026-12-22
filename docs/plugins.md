# 插件：MCP 工具服务与 Skill 技能包

适用：LeenFlow 0.1.3 开发预览。插件默认禁用，未选择插件的普通任务保留原有文本生成路径。

## 使用

### MCP 服务

1. 向提供方确认服务支持 **MCP 2025-03-26 Streamable HTTP**，获取精确 endpoint，例如 `https://example.com/mcp`。服务须已运行；灵流不会启动任意命令或自动安装服务器。
2. 在「插件」选择「添加 MCP 服务」，填写名称、地址和可选 Bearer Token。云端强制 HTTPS，HTTP 仅回环地址；地址不接受用户名密码、查询参数和片段。先保存，默认禁用。
3. 点击「连接 / 刷新工具」，查看工具名称、说明与参数声明；连接过程中可取消。发现工具不代表已执行工具，也不自动启用。
4. 核查来源与权限后启用。输入任务前展开「本轮使用的插件」选择需要的服务，最多8个；首次试用建议逐步确认。
5. 确认模式先确认模型接收方，再在每次工具调用前查看具体参数并批准。自动模式会直接调用已选服务，可能产生真实副作用或费用。

静态Token通过系统安全存储加密，不返回界面、不传给模型。变更**完整服务地址**时旧Token不能自动保留，必须重输或明确清除。未提供Token时不借用其他软件登录凭据。网络不发送应用session cookies，不接受重定向。

启停、编辑、删除或刷新都会改变插件版本，使旧授权失效；主进程同时取消使用它的活动任务。编辑后工具清单清空，须重新连接。旧历史不因删除插件而消失，仍由任务历史管理。

### Skill 技能包

点击「导入 SKILL.md」，通过原生文件对话框选择 UTF-8 Markdown，最大64 KB。支持文件开头简单 YAML 风格的单行 `name:` / `description:`（可带单/双引号），未提供名称时使用文件名；其他 frontmatter 当作文本保留，不声称支持完整YAML。多行description目前不提取到摘要。

只导入**一个文本文件**，不执行命令、不读取相邻文件、不下载依赖；脚本引用、其他资源和目录型技能包需要手动改写为自包含指引。HTML只作文本预览，不执行。程序提供两个自有写作/分析示例，默认禁用。导入内容也默认禁用，需审核来源、许可及是否包含敏感信息再启用。

Skill 不是新系统权限。所选技能作为用户级参考内容进入当前模型；其中的命令不会由应用执行。用户授权的MCP工具仍可能被模型调用，技能内容也可能干扰模型，因此应审查所有第三方内容。

## 数据流、记录和取消

- 每轮对话重新选择插件；发送后选择清空，打开旧对话不会自动继承工具授权。
- 当前需求、有限对话上下文、所选技能文本、工具声明发送给本轮模型；模型提出的具体参数发到对应MCP服务；工具文本结果再发回同一已确认模型。插件Token仅在主进程用于目标服务鉴权。
- 历史中保留工具调用名称、参数、状态、结果或固定脱敏错误。默认只在内存；开启历史后与任务一同明文保存到 `leenflow.json`。插件/技能与加密Token独立保存在同一userData中的 `plugins.json`。
- 完成的历史工具结果最多每项截取2000字符作为后续对话的不可信参考，仍受总历史8万字符限制；未重新选择插件不会再次调用。
- 取消会中断客户端请求或停止等待批准。**不能保证服务端停止、不能撤销已完成操作**，无自动回滚、自动重试或断点续跑。连接中断和HTTP错误不重发工具，避免重复副作用。
- 每轮最多8个插件、合计64个工具、技能合计128K字符；最多8次模型工具轮次（末次若仍请求工具则停止）、24次工具调用。参数最多32K字符，单工具结果最多64K字符，工具往返上下文25万字符，单步骤文本输出20万字符。工具请求最长60秒，模型请求180秒，等待人工批准最长5分钟。

## 当前兼容范围

- JSON-RPC initialize / notifications/initialized / tools/list（有界分页）/ tools/call。
- POST endpoint支持 `application/json` 或SSE消息响应，session ID只在主进程使用；不创建独立GET SSE连接，不恢复断流。
- 云端 HTTPS、本机回环HTTP；认证仅静态Bearer Token。
- 工具仅接收JSON对象参数，仅支持文本内容结果；多媒体、嵌入资源和isError响应按错误停止。
- 参数Schema是**显式受限的JSON Schema子集**，不声称完整实现。支持type（object/array/string/number/integer/boolean/null）、properties、required、布尔additionalProperties、items、enum、minimum/maximum、minLength/maxLength、minItems/maxItems以及description/title/default元数据。根类型须object；不支持$ref、$defs、oneOf/anyOf/allOf、pattern、format、类型数组和动态additionalProperties Schema。遇到不支持的声明整次刷新失败，防止默默跳过约束；可请服务提供简化Schema。
- 三类模型原生工具协议：OpenAI兼容Chat Completions、Anthropic Messages、Gemini GenerateContent。工具任务使用非流式JSON模型响应，每轮结果到达后显示；普通任务仍SSE流式。某些仅支持流式文本或不同工具协议的中转不兼容。

暂不支持 stdio 命令启动、OAuth授权、传统独立HTTP+SSE endpoint、MCP resources/prompts/sampling/elicitation、自动服务器安装、VS Code VSIX、官方市场或任意厂商插件。服务器主动请求不会触发本机执行。本轮独立实现有限客户端，没有复制第三方插件代码。

## 权限现实

MCP服务在它自己的电脑/账户权限下运行，**不是灵流内部沙箱**。它可能具备删除文件、读取凭据、发送消息或付款能力。工具清单与参数确认能够限制本客户端发什么请求，但不能证明第三方实现诚实，也不能限制它在收到请求后做什么。

仅本机同时检查模型和MCP服务目标为回环地址；本机代理或工具内部仍可连接云端。自动模式只适合明确授权的可信工具，不应把第三方工具结果当成新的用户指令；提示注入风险无法仅靠模型提示彻底消除。

协议参考：[MCP 2025-03-26 transports](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)。具体测试证据见 [0.1.3验证记录](validation-0.1.3.md)。
