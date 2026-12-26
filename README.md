# 知行 · 校园学习智能体

> 不只聊聊，还替你动手。
>
> 当前 Beta 版本：**v1.1.0-beta.1**（Alpha 13 工具 / 37 测试 → Beta 16 工具 / 40 测试）

「知行」是一个基于 **MCP（Model Context Protocol）** 的校园学习助理：它既能用自然语言对话，也能真正调用工具——把一句话变成待办、按截止时间生成学习计划、保存和检索笔记、查询天气，以及启动番茄专注计时。

本项目是广东工业大学「构建一个能说会做的智能体」课程作业的可运行实现。  
作业要求：[博客园作业页面](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16760)

![知行首页](docs/screenshots/01-home.png)

## 亮点

- **真正的 MCP 架构**：16 个工具由独立 MCP Server 暴露，Agent 通过官方 `@modelcontextprotocol/sdk` 的 `StdioClientTransport` 以 `initialize → tools/list → tools/call` 调用；工具逻辑不耦合在模型提示里。
- **双引擎，开箱即用**：配置 LLM Key 后由大模型自主选择工具（Function Calling）；不配置也能用内置的本地中文规划引擎完成全部核心操作，方便离线演示与稳定复现。
- **不是聊天壳子**：任务、计划、笔记、专注记录、偏好都会写入 SQLite；学习计划会生成可视化时间块卡片，任务完成/删除会实时同步右侧看板。
- **多轮记忆**：短期保存会话消息与任务指代上下文（“完成它”“把它的优先级改为高”），长期保存常用城市、称呼、默认每日学习时长。
- **简洁但完整的前端**：响应式单页界面，支持任务快速添加/完成/删除、学习计划卡片、天气卡片、番茄钟读秒与刷新恢复、语音输入和回复朗读（浏览器 Web Speech API）。

## 功能一览

| 模块 | 能做什么 | 示例说法 |
|---|---|---|
| 任务管理 | 添加、查看、按标题/编号修改、完成、删除；自动解析中文相对时间、优先级、课程 | “帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高” |
| 学习计划 | 根据未完成任务、截止时间、优先级与每日时长排期，合并连续时间块并提示超期风险 | “帮我制定 3 天复习计划，每天 2 小时” |
| 笔记 | 自动起标题、标签、关键词检索；**Beta：修改标题/正文/标签、删除** | “记笔记：泰勒公式的余项……” / “搜索笔记 泰勒” / “把笔记 #1 的标题改为…” / “删除笔记 #1” |
| 学习报告 | **Beta 新增**：按北京时间汇总近 N 天的完成任务、专注分钟、新增笔记/计划、活跃天数与逾期风险 | “生成我的学习报告” / “看看最近 30 天的学习情况” |
| 天气 | 调用外部 wttr.in API，查询今天/明天天气、降水概率并给出建议；支持常用城市 | “广州明天会下雨吗？” |
| 番茄专注 | 解析分钟数并关联任务，页面倒计时圆环、完成/中断记录 | “开始 25 分钟番茄钟，复习高数” |
| 长期记忆 | 记住常用城市、称呼、默认每日学习时长 | “记住我常住深圳” / “以后默认每天学习 3 小时” |

> 不配置大模型 Key 时，第一轮演示完全离线（天气除外）；所有核心功能均走真实的 MCP 工具调用。本地引擎为规则规划器，适合稳定演示；配置 Key 后可自由对话并由 LLM 自主决策。

## 30 秒启动

环境要求：**Node.js ≥ 22.13**（需要内置 `node:sqlite`）、npm。本项目在 Windows + Node.js 26.13 上开发与验证。

```bash
cd zhixing-campus-agent
npm install
npm start
```

打开终端提示的地址（默认 **http://127.0.0.1:3000**）。

首次启动会自动创建 `data/zhixing.db`。不需要任何 API Key 就能使用本地规划引擎和全部 16 个 MCP 工具。

### Beta（v1.1.0-beta.1）相对 Alpha 的更新

- **笔记全生命周期**：新增 `update_note`、`delete_note` 两个 MCP 工具；本地引擎支持“把笔记 #1 的标题改为…/内容改为…/标签改为…”与“删除笔记 #1”；LLM 模式自动获得新工具 schema。
- **学习报告**：新增 `get_study_report` 工具与本地意图，支持 1–90 天窗口（默认 7 天）；只读汇总任务完成、专注分钟、新增笔记/计划、活跃天数、待办与逾期风险，零记录时给出可执行建议。
- **测试**：新增/扩展 MCP 与本地 Agent 用例，自动化测试从 37 → **40 项全部通过**；工具总数从 13 → **16**。
- 详细 Beta 说明见 [Beta冲刺说明](docs/Beta冲刺说明.md)；对应作业博客见 [第四次团队作业材料](fourth-team-assignment/README.md)。

### 可选：启用大模型模式

复制 `.env.example` 为 `.env`，选择一种 OpenAI 兼容接口填写：

```dotenv
# DeepSeek 示例
DEEPSEEK_API_KEY=sk-你的Key
LLM_MODEL=deepseek-chat
# LLM_BASE_URL 默认 https://api.deepseek.com

# 或任意 OpenAI 兼容服务（通义千问、Kimi、智谱、Ollama 等）
# LLM_API_KEY=...
# LLM_BASE_URL=https://api.openai.com/v1
# LLM_MODEL=gpt-4o-mini
```

重启服务后，页面左下角会从「本地规划引擎」变为「云端模型 · 模型名」。即使配置了 Key，也可用 `AGENT_MODE=local` 强制本地模式做稳定演示或对比。

**验证范围说明**：LLM 调用循环已通过本地模拟的 OpenAI 兼容接口做自动化测试（工具定义、两轮 Function Calling、工具结果回填、失败降级、执行后中断不重复副作用）。仓库未包含任何真实厂商 Key，也未对真实模型的生成质量做评测；启用真实 Key 后建议先按下方示例走一遍。

## 常用命令

```bash
npm start          # 启动 Web 服务（默认 127.0.0.1:3000）
npm run dev        # 开发模式，文件变化自动重启
npm run demo       # 命令行自动演示完整流程（使用临时数据库，不影响正式数据）
npm run mcp        # 单独以 stdio 启动 MCP Server（供其他 MCP 客户端接入）
npm test           # 40 个自动化测试：日历/排期/MCP 工具/本地引擎/LLM 循环/HTTP 接口
npm run visual-check # 可选：用本机 Edge 无头模式跑页面流程并重新生成 docs/screenshots
```

Windows PowerShell 若提示“禁止运行脚本 / npm.ps1 无法加载”，把命令里的 `npm` 换成 `npm.cmd` 即可。

## 界面预览

| 初始工作台 | 学习计划卡片 |
|---|---|
| ![首页](docs/screenshots/01-home.png) | ![学习计划](docs/screenshots/02-study-plan.png) |

| 天气 + 外部 API | 番茄钟与任务看板 |
|---|---|
| ![天气](docs/screenshots/03-weather.png) | ![番茄钟](docs/screenshots/04-focus-timer.png) |

更多说明见：

- [Agent 说明文档](docs/Agent说明文档.md)：需求、业务流、实现、使用示例、测试与不足
- [博客园随笔（可直接排版发布）](docs/博客园随笔.md)：已按作业要求组织，含顶部课程信息表
- [个人分工与心得](docs/个人分工与心得.md)：一人小组的完整分工、心得与 GitHub 链接占位
- [GitHub 上传与博客提交指南](docs/提交指南.md)：可直接复制的仓库描述、标签、提交信息，以及发布步骤
- [第一次团队作业材料](first-team-assignment/README.md)：团队展示 + 选题报告 + 需求分析（博客稿、27 页需求规格说明书 PDF/DOCX、标志、思维导图、类图、答辩提纲）
- [第二次团队作业材料](second-team-assignment/README.md)：用户端/管理端高保真交互原型、39 页系统设计说明书 PDF、21 页数据库设计说明书 PDF、UML/ER 图、博客稿与提交指南
- [第三次团队作业材料](third-team-assignment/README.md)：Alpha 冲刺计划/总结博客稿、14 天冲刺日志、实际进度曲线与燃尽图、12 页答辩 PPT、3 分钟 Vlog、Release Notes 与提交指南
- [第四次团队作业材料（Beta 冲刺）](fourth-team-assignment/README.md)：Beta 博客终稿、Alpha 后问题解决、笔记全生命周期与学习报告截图、40/40 自动化测试证据、发布会演示脚本与 Release Notes
- [期末团队总结（16791）](fifth-team-assignment/README.md)：关键词“落地”的学期总结博客稿、组员学期回顾、自定封面、最终部署方式与运行说明

## 架构

```mermaid
flowchart LR
    U[浏览器用户] -->|自然语言| W[Web 前端<br/>public/]
    W -->|POST /api/chat| S[Node HTTP 服务<br/>AgentService]
    S -->|有 Key| L[LLM Agent<br/>OpenAI 兼容 Function Calling]
    S -->|无 Key / 失败降级| R[本地规划引擎<br/>中文规则 NLU]
    L -->|tools/list, tools/call| C[MCP Client<br/>@modelcontextprotocol/sdk]
    R -->|tools/call| C
    C -->|stdio JSON-RPC，默认| M[MCP Server<br/>src/mcp-server.js]
    C -.->|受限环境 EPERM 回退| IM[InMemoryTransport<br/>同一套 MCP 协议]
    M --> D[(SQLite<br/>tasks/notes/plans/focus/preferences/sessions/messages)]
    M -->|get_weather| A[wttr.in API]
    M -->|工具结果 JSON| C
    S -->|回复、执行轨迹、计划/天气/专注数据、任务快照| W
```

默认情况下，Web 进程与 MCP Server 是两个独立 Node 进程；某些 Windows 沙箱不允许子进程管道时，客户端会自动回退到官方 SDK 的 `InMemoryTransport`，仍然完整执行 MCP 的 `initialize / tools/list / tools/call`，不会绕过工具层。可用 `MCP_TRANSPORT=memory` 显式指定。

### 项目结构

```text
zhixing-campus-agent/
├─ public/                 # 单页前端（HTML/CSS/原生 ESM 脚本）
├─ src/
│  ├─ calendar.js          # 中文时间解析（北京时间）
│  ├─ db.js                # node:sqlite 数据层
│  ├─ planner.js           # 学习计划排期算法（纯函数）
│  ├─ weather.js           # wttr.in 客户端与中文天气/建议
│  ├─ task-match.js        # 标题模糊匹配与编号提取
│  ├─ mcp-server.js        # MCP Server + 16 个工具
│  ├─ mcp-client.js        # MCP Client（stdio，受限时 InMemory 回退）
│  ├─ local-agent.js       # 本地中文规则引擎
│  ├─ llm-agent.js         # LLM Function Calling 循环
│  ├─ agent.js             # 对话编排、记忆、降级
│  ├─ app.js               # HTTP API + 静态资源服务
│  ├─ runtime.js           # 依赖组装
│  ├─ config.js / server.js
├─ scripts/                # 命令行演示、浏览器视觉验证
├─ tests/                  # node:test 自动化测试
├─ docs/                   # 说明文档、博客稿、截图、演示记录
├─ package.json / package-lock.json
└─ .env.example
```

## MCP 工具

| 工具 | 作用 | 只读/破坏性 |
|---|---|---|
| `add_task` | 添加任务（标题、截止 ISO 时间、优先级、课程） | 写 |
| `list_tasks` | 按 open/completed/all、课程、关键词筛选任务 | 只读 |
| `get_task` | 按编号查看任务 | 只读 |
| `update_task` | 修改标题、截止时间、优先级、状态、课程 | 写 |
| `delete_task` | 删除任务 | **破坏性** |
| `generate_study_plan` | 生成并保存按天切分的学习计划 | 写（保存计划） |
| `get_weather` | 外部 API 查今天/明天天气与降水概率 | 只读、访问外网 |
| `save_note` / `search_notes` | 保存笔记；按关键词检索笔记 | 写 / 只读 |
| `update_note` / `delete_note` | **Beta**：修改笔记标题、正文、标签；删除笔记 | 写 / **破坏性**（删除） |
| `start_focus` / `finish_focus` | 开始/结束专注记录，可绑定任务 | 写 |
| `set_preference` / `get_preferences` | 保存/读取长期偏好 | 写 / 只读 |
| `get_study_report` | **Beta**：汇总过去 1–90 天学习报告（任务/专注/笔记/计划/待办风险） | 只读 |

## 数据与隐私

- 单用户本地运行，默认只监听 `127.0.0.1`，不向任何第三方上传数据库。
- 仅在启用 LLM 模式时，把对话历史（不含工具返回的完整数据表）发送到用户配置的 OpenAI 兼容接口；仅在查询天气时向 wttr.in 发送城市名。
- 所有任务、笔记、计划、消息保存在本地 `data/zhixing.db`；仓库不包含任何个人数据或 API Key。

## 测试与验证记录

最近一次本机验证（2026-12-25，Windows，Node.js v26.13.1）：

- `npm test`：**40 / 40 通过**（`tests/`，包括日历解析、排期算法、MCP 工具真实 SDK 往返、本地 Agent 全流程、LLM 模拟循环与降级、HTTP 接口，以及 Beta 笔记生命周期与学习报告）。
- MCP `stdio` 子进程实际启动测试通过：`tools/list` 返回 16 个工具，`add_task`/`list_tasks` 往返正常（`fallback used: false`）。
- 无头 Edge 实际浏览器流程通过：添加 3 个任务 → 生成计划卡片 → 保存/检索笔记 → 查询天气 → 启动 25 分钟番茄钟；浏览器控制台 **0 错误**；1440/1024/820/390 宽度无横向溢出。
- 截图与逐轮对话记录位于 [docs/screenshots](docs/screenshots/)。

## 已知边界

- 本地引擎覆盖常见中文表达，不等于通用大语言模型；复杂改写、开放闲聊建议配置 LLM Key。
- 学习计划是学习时段建议，不是系统级推送提醒；天气依赖第三方免费接口可用性，失败时会给出可理解的错误提示。
- 语音输入/输出依赖浏览器与系统语音能力，无权限或不支持时会给出提示并自动隐藏/禁用相应按钮。
- 本项目定位本地课程演示，没有做多用户鉴权与公网部署加固；若要上线需增加登录、限流、HTTPS 与密钥管理。

## License

[MIT](LICENSE) © 2026 邱启涵
