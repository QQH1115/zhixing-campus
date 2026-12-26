# 「知行」校园学习智能体 —— Agent 说明文档

> 课程：广东工业大学 · 计科24级56班  
> 作业：[构建一个能说会做的智能体](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16760)  
> 项目定位：一个能自然语言对话、也能真正调用工具完成学业事务的 MCP 智能体  
> 版本：v1.1.0-beta.1（2026-12-25 验证；Beta 新增 `update_note`、`delete_note`、`get_study_report`，工具总数 16，自动化测试 40 项）

---

## 1. 项目概述

面向大学生“任务多、截止日期散、知道该做却排不出时间”的日常，知行把「说」和「做」连成一条完整的执行链：

1. 用户用一句自然语言表达目标；
2. Agent 理解意图，选择需要调用的工具；
3. 通过 **MCP（Model Context Protocol）** 调用真实工具，操作 SQLite 或外部 API；
4. 把工具执行轨迹、结果卡片和任务看板反馈给用户；
5. 对话与任务上下文落库，下一轮可以说“完成它”“把它的截止时间改到周五”。

核心亮点：

- **真正的 MCP 工具服务**：官方 `@modelcontextprotocol/sdk`，`tools/list` 返回 16 个工具，默认 `stdio` 独立子进程通信。
- **双引擎**：配置 LLM Key 时使用 OpenAI 兼容的 Function Calling 自主决策；无 Key 时使用本地中文规划引擎完成全部核心工具调用。
- **可执行的学习计划**：不是简单列出待办，而是按截止时间/优先级/每日可投入时长把任务切成具体时间块并落库。
- **多轮与长期记忆**：会话消息、`last_task_id`/`last_plan_id` 上下文、常用城市、称呼、默认学习时长都会持久化。
- **可检查、可复现**：37 个自动化测试 + 真实无头浏览器端到端流程 + 真实 stdio 子进程验证 + 演示截图与逐轮对话记录。

---

## 2. 需求描述

### 2.1 问题背景

大学生常见的学业事务包括：记下作业/实验报告/组会、知道截止时间但不会拆解复习、零散笔记记了找不到、出门前想查天气、开始学习时容易拖延。通用聊天机器人可以“给出建议”，却很少替用户把任务真正写进清单、排进日程、把专注计时启动起来。

因此本项目选择一个具体、真实、可验证的切口：**校园学习任务与执行助理**。

### 2.2 用户与使用场景

| 用户 | 典型场景 | 期望结果 |
|---|---|---|
| 本科生（个人使用） | 课上听到“下周一交实验报告” | 一句话记成待办，自动得到正确的截止时间与优先级 |
| 期末复习者 | 有几项任务，不知道今晚先做什么 | 生成按天、按时间块拆分的学习计划，并知道哪些任务更紧急 |
| 容易忘事的同学 | 打开页面看到一堆待办 | 右侧看板按截止时间与优先级排序，可直接勾选完成/删除 |
| 正在备考的同学 | 想立刻开始但拖延 | 说“开始 25 分钟番茄钟，复习高数”，页面立即倒计时并绑定任务 |
| 需要整理灵感的同学 | 想到一个公式要点 | “记笔记：……”保存，几天后“搜索笔记 泰勒”找回 |

### 2.3 功能需求

| 编号 | 需求 | 说明 | 验收标准 |
|---|---|---|---|
| FR-01 | 自然语言对话 | 接收中文自然语言，返回结构化回复与工具执行轨迹 | 在输入框发送一句话后得到中文回复；工具调用有可读轨迹 |
| FR-02 | 添加任务 | 从句子中提取标题、截止时间、优先级、课程 | 说“明天下午3点前提交软件工程实验报告，优先级高”后任务标题为“提交软件工程实验报告”，截止时间为次日 15:00，优先级高 |
| FR-03 | 查看与筛选任务 | 查看未完成/已完成/全部任务 | 任务看板与 `list_tasks` 工具结果一致，按状态筛选正常 |
| FR-04 | 修改/完成/删除任务 | 按编号或标题修改截止时间、优先级、标题、状态；删除需明确表达 | “把它的优先级改为高”“完成任务 #1”“删除任务 #1”均改变数据库并可复查 |
| FR-05 | 生成学习计划 | 结合未完成任务、截止时间、优先级、每日时长与时段生成按天计划 | 计划包含 `day_plans[].blocks[]`（开始/结束时间、任务、分钟数），页面上显示计划卡；写入 `plans` 表 |
| FR-06 | 笔记保存与检索 | 自动起标题，按标题/正文/标签检索 | “记笔记：泰勒……”后“搜索笔记 泰勒”能找到；结果带摘要 |
| FR-07 | 天气查询 | 通过外部 API 查询今天/明天天气、降雨概率并给建议 | 返回城市、温度、体感、全天范围、天气描述、降水概率、风速及中文建议；外部接口失败有可理解提示 |
| FR-08 | 番茄专注计时 | 解析分钟数、可绑定任务，前端倒计时、结束记录 | 回复确认绑定任务；右侧圆环从 25:00 开始读秒；结束/完成写回 `focus_sessions` |
| FR-09 | 多轮记忆 | 记住上下文中的“它/这个任务/刚才那个”；刷新后仍能恢复对话 | 添加任务后说“完成它”能命中该任务；刷新页面后消息与工具轨迹仍在 |
| FR-10 | 长期偏好 | 记住常用城市、称呼、默认每日学习时长，并用于后续行为 | “记住我常住深圳”后不指定城市天气查深圳；“以后默认每天学习 3 小时”后未指定时长的计划按 3 小时生成 |
| FR-11 | 可视化前端 | 对话区 + 任务看板 + 计划/天气卡片 + 专注计时器 | 桌面 1440/1024、平板 820、手机 390 宽度无横向溢出；控制台无报错 |
| FR-12 | 可扩展的 LLM 模式 | 任意 OpenAI 兼容 Chat Completions 接口，Function Calling 调用同一批 MCP 工具 | 有 Key 时 `mode=llm`，工具定义来自 `tools/list`；无 Key 时 `mode=local`；接口失败可安全降级 |

### 2.4 非功能需求

| 类别 | 要求 | 实现要点 |
|---|---|---|
| 易用性 | 打开即用、无需注册、中文界面、明确的状态反馈 | 默认无 Key 可运行；左侧模式指示、执行轨迹、操作 toast、禁用发送按钮防重复提交 |
| 可复现性 | 课程演示不能因外部模型/网络波动而完全不可用 | 本地规则引擎覆盖核心流程；天气/LLM 失败有降级与提示；演示脚本使用独立临时数据库 |
| 数据持久化 | 刷新或重启后不丢任务、笔记、对话、偏好 | SQLite WAL 模式，7 张业务/会话表；前端 localStorage 只保存会话 ID、称呼与专注恢复信息 |
| 安全性 | 本地工具不能执行任意文件/命令；防止注入 | 不提供 shell/文件工具；SQL 全部参数绑定；输出转义；严格 CSP；限制请求体大小与输入长度；HTTP 仅监听 `127.0.0.1` |
| 可靠性 | 外部请求有超时；LLM 执行后中断不能重复写数据 | 天气 8s 超时、LLM 45s 超时；LLM 失败保留 `partialActions`，不自动重跑本地引擎 |
| 可维护性 | 模块职责清晰、核心算法可单测 | 纯函数日历解析与排期；Store / MCP Server / MCP Client / Agent / HTTP 分层；37 个测试 |
| 可访问性 | 键盘可操作、语义化标签、减少动效偏好 | 原生 button/form/label、`:focus-visible`、`aria-label`、`aria-live`、`prefers-reduced-motion` |

### 2.5 范围边界

- **包含**：单用户本地 Web 应用、16 个 MCP 工具、本地/LLM 双引擎、前端看板与卡片、自动化测试、文档与演示材料。
- **不包含**：多用户注册登录与云端部署、系统推送/短信提醒、课程表自动导入、日历双向同步、团队协作、原生移动 App。
- 语音输入/输出是浏览器 Web Speech API 的渐进增强，不支持的浏览器会隐藏或提示，不影响核心功能。

---

## 3. 业务流描述

### 3.1 总体业务流

```mermaid
flowchart TD
    A[用户输入自然语言] --> B[POST /api/chat]
    B --> C[AgentService 校验 & 保存用户消息]
    C --> D{配置了 LLM Key<br/>且未强制本地?}
    D -- 是 --> E[LLM Agent<br/>系统提示 + 历史 + MCP 工具定义]
    E --> F{模型返回 tool_calls?}
    F -- 是 --> G[逐个调用 MCP tools/call]
    G --> H[工具结果回填为 role=tool]
    H --> E
    F -- 否 --> I[最终自然语言回复]
    D -- 否 --> J[LocalAgent<br/>意图路由 + 中文槽位解析]
    J --> K[调用 MCP tools/call]
    E -. 接口失败且未执行工具 .-> J
    E -. 接口失败但工具已执行 .-> L[保留已执行动作<br/>不自动重试]
    I --> M[更新会话上下文、保存助手消息]
    K --> M
    L --> M
    M --> N[返回回复、动作轨迹、计划/天气/专注数据、任务快照]
    N --> O[前端渲染气泡、执行轨迹、卡片、看板、计时器]
```

### 3.2 主链路：自然语言 → 任务

以“帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高”为例（本地模式）：

```mermaid
sequenceDiagram
    participant U as 用户/浏览器
    participant A as AgentService
    participant L as LocalAgent
    participant C as MCP Client
    participant M as MCP Server
    participant D as SQLite

    U->>A: POST /api/chat {sessionId, message}
    A->>D: 保存 user 消息，读取 session context
    A->>L: run(text, context, now)
    L->>L: 优先级提取 + 时间解析 + 标题清理
    Note over L: 标题“提交软件工程实验报告”<br/>截止 2026-12-22T07:00:00Z（北京时间15:00）<br/>优先级 high
    L->>C: callTool("add_task", {...})
    C->>M: JSON-RPC tools/call（stdio 或 InMemoryTransport）
    M->>M: Zod 参数校验
    M->>D: INSERT tasks
    D-->>M: row(id, title, due_at, ...)
    M-->>C: content[text=JSON] 
    C-->>L: {ok:true, data:{task}}
    L-->>A: reply + actions + context{last_task_id}
    A->>D: 保存 assistant 消息（含 actions）与 context
    A-->>U: reply、actions、tasks、stats、modeInfo
    U->>U: 渲染“执行轨迹”气泡，更新右侧待办与进度
```

本地引擎的意图判定优先级为：问候/帮助 → 长期偏好 → 笔记（保存/搜索）→ 学习计划 → 天气 → 专注 → 添加任务 → 查看任务 → 完成 → 删除 → 修改 → 兜底。先判断“记笔记/查笔记”和“计划”，可避免“记笔记：学习计划……”被误判为生成计划。

### 3.3 学习计划业务流

```mermaid
flowchart LR
    A[用户：帮我制定 3 天复习计划，每天 2 小时] --> B[解析 days=3, hours=2, 时段偏好]
    B --> C[从 MCP 取未完成任务]
    C --> D[过滤已删除/已完成项]
    D --> E[按逾期/截止时间/优先级排序]
    E --> F[按每日容量切成 30~60 分钟时间块]
    F --> G[合并同任务连续时间块]
    G --> H{计划结束时间晚于任务截止?}
    H -- 是 --> I[写入 warnings 提示]
    H -- 否 --> J[形成 day_plans]
    I --> J
    J --> K[保存 plans 表并返回 plan 对象]
    K --> L[前端渲染时间块卡片；回复只做摘要]
```

算法细节见 4.5。

### 3.4 多轮记忆与指代消解

```mermaid
stateDiagram-v2
    [*] --> 新任务: “记一下：复习线性代数”
    新任务 --> 待办: 写入任务，context.last_task_id=id
    待办 --> 待办: “把它的优先级改为高”
    待办 --> 待办: “把它的截止时间改到周五下午5点”
    待办 --> 进行中: “标记为进行中”
    待办 --> 已完成: “完成它”/“完成任务 #id”
    已完成 --> 待办: “重新打开”/看板取消勾选
    待办 --> 已删除: “删除任务 #id”
    进行中 --> 已完成
    进行中 --> 已删除
```

- **短期记忆 1：消息历史**。`messages` 表按 `session_id + id` 保存 user/assistant 消息、模式、工具动作 JSON。刷新页面从 `/api/session/:id` 恢复；LLM 模式取最近 24 条消息进入提示（读取 30 条，过滤后取 24 条）。
- **短期记忆 2：会话上下文**。`sessions.context_json` 保存 `last_task_id`、`last_plan_id`。本地引擎在用户只说“它/这个任务”时优先用 `last_task_id`。
- **长期记忆**：`preferences` 表保存 `city`、`name`、`daily_hours` 等，不随新会话清空；使用“记住……”即写入，后续天气/计划自动读取。

### 3.5 LLM 模式业务循环

```mermaid
sequenceDiagram
    participant A as AgentService
    participant L as LlmAgent
    participant O as OpenAI兼容接口
    participant C as MCP Client
    participant M as MCP Server
    A->>L: run(history, context, now)
    L->>C: get_preferences（只读）
    L->>O: messages + tools(16个，来自 tools/list)
    O-->>L: assistant(tool_calls=[add_task,...])
    L->>C: callTool(name, arguments)
    C->>M: tools/call
    M-->>C: 结果 JSON
    C-->>L: {ok,data}
    L->>O: 追加 assistant tool_calls + role=tool 结果
    O-->>L: assistant(content=最终回复)
    L-->>A: reply + actions + new context + usage
```

- 最大工具轮数由 `LLM_MAX_STEPS` 控制，默认 6；每轮把所有 `tool_calls` 逐个执行并回填，不会只执行第一个。
- 只有白名单内的 MCP 工具能被执行，模型不能访问文件/命令行。
- **失败降级策略**：
  - 尚未有任何工具副作用（如接口超时/HTTP 500）：自动回退本地引擎，`mode=local-fallback`，页面显示提示条与回复标签；
  - 已经执行了至少一个工具（`partialActions` 非空）后接口失败：不回退本地，保留已执行动作并如实告知用户、附上执行摘要，`mode=llm-error`，避免重复添加/重复删除。

---

## 4. 实现说明

### 4.1 技术选型

| 层次 | 选择 | 原因 |
|---|---|---|
| 运行时 | Node.js ≥ 22.13，ES Modules（无 TypeScript 构建步骤） | 前后端同语言、零编译、课程演示部署简单；内置 `fetch`、`node:sqlite`、`node:test` |
| MCP | `@modelcontextprotocol/sdk` 1.32.3 + `zod` 4.6.7 | 官方 SDK 负责 JSON-RPC、生命周期、stdio 传输、工具参数校验；不手写不可靠的协议实现 |
| 数据库 | `node:sqlite`（DatabaseSync）+ WAL + busy_timeout | 无需额外安装数据库文件/服务，适合本地单用户；参数化查询 |
| Web 服务 | Node 原生 `http` | 无需 Express 等框架，路由少且可控；零生产依赖膨胀 |
| 前端 | 原生 HTML / CSS / JS，无框架、无外部 CDN | 离线可运行，加载快，便于展示交互动效与响应式细节 |
| LLM（可选） | OpenAI 兼容 `/chat/completions` + `tools` Function Calling | 同一套代码适配 DeepSeek、OpenAI、通义、Kimi、Ollama 等 |
| 天气 | wttr.in JSON 接口 | 免 Key，便于课程演示；`WEATHER_API_BASE` 可换镜像 |
| 语音 | 浏览器 `SpeechRecognition/webkitSpeechRecognition`、`speechSynthesis` | 无需云端语音服务；不支持时隐藏/提示，权限由用户授权 |
| 测试 | `node:test` + `assert/strict`；浏览器为 `playwright-core` + 本机 Edge（仅开发依赖） | 核心测试零额外运行时；端到端测试能验证真实 DOM 与截图 |

### 4.2 架构分层

```mermaid
flowchart TB
    subgraph 表现层[表现层 public/]
      UI1[对话气泡 + 执行轨迹]
      UI2[学习计划 / 天气结果卡片]
      UI3[待办看板 + 进度 + 番茄钟]
      UI4[语音输入 / 朗读]
    end

    subgraph 接入层[接入层 src/app.js]
      H1[REST API /api/chat /api/tasks ...]
      H2[静态资源 + CSP/安全头]
    end

    subgraph 编排层[编排层 src/agent.js]
      AG[AgentService<br/>校验/持久化/模式选择/降级/上下文]
    end

    subgraph 决策层[决策层]
      LA[LocalAgent<br/>规则 NLU + 意图路由]
      LLM[LlmAgent<br/>Function Calling 循环]
    end

    subgraph 协议层[协议层]
      MC[McpToolClient]
      MS[McpServer<br/>16 tools + Zod schema]
    end

    subgraph 能力层[能力层]
      DB[(SQLite Store)]
      CAL[中文时间解析]
      PLAN[排期算法]
      WEATHER[wttr.in 客户端]
    end

    UI1 & UI2 & UI3 & UI4 --> H1
    H1 --> AG
    AG --> LA
    AG --> LLM
    LA --> MC
    LLM --> MC
    MC -->|tools/call| MS
    MS --> DB
    MS --> WEATHER
    LA --> CAL
    MS --> PLAN
```

### 4.3 代码结构

| 文件 | 职责 |
|---|---|
| `src/calendar.js` | 北京时间转换；中文日期（今天/明天/后天/N天后/周几/下周几/月日/全日期）与时刻（上午/下午/晚上/几点/半/分）解析；标题中时间词剔除；`formatDue` 相对日期 |
| `src/db.js` | `Store`：任务 CRUD、笔记、计划、专注、偏好、会话上下文、消息；SQL 全部 prepared statement 参数绑定 |
| `src/planner.js` | 纯函数 `buildStudyPlan`：排序、估时、每日时间槽、合并相邻时间块、超期与未排入 warnings |
| `src/weather.js` | `fetchWeather`：wttr.in JSON 请求、超时、字段归一化、天气码/英文描述中文映射、学习出行建议 |
| `src/task-match.js` | `matchTasksByHint` 标题归一化精确/模糊匹配；`extractTaskId` 从“任务3/#3/第3个”提取编号 |
| `src/mcp-server.js` | `createZhixingMcpServer` 注册 16 个工具；`guarded` 统一把业务错误转 `isError`；stderr 日志；stdio 入口 |
| `src/mcp-client.js` | `McpToolClient`：子进程启动、环境变量传递、`listTools`、`callTool` 解析 content JSON、关闭；EPERM 时回退 InMemoryTransport |
| `src/local-agent.js` | 中文规则引擎：优先级/课程提取、标题清理、多意图路由、任务定位、回复模板、上下文维护、计划/天气摘要 |
| `src/llm-agent.js` | 系统提示构建、历史转换、OpenAI 兼容请求、工具调用循环、usage 统计、部分失败标记 |
| `src/agent.js` | `AgentService`：会话 ID 清洗、消息校验、模式决策、失败降级、消息/上下文落库、看板统计 |
| `src/app.js` | HTTP 路由、JSON 体限制、安全响应头、静态文件防穿越、错误码映射 |
| `src/runtime.js` / `src/server.js` | 依赖组装；监听端口、启动横幅、SIGINT/SIGTERM 优雅关闭 |
| `public/index.html` `styles.css` `app.js` | 单页 UI、设计系统、状态管理、API 调用、语音、番茄钟持久化 |
| `scripts/demo.js` | 命令行自动演示（临时数据库）；`scripts/visual-check.js` | 无头 Edge 真实交互与截图 |

### 4.4 MCP 工具清单（13）

| 工具 | 输入（Zod 校验） | 返回（content[0].text 解析后） | 设计要点 |
|---|---|---|---|
| `add_task` | `title`(1–200), `due_at?` ISO/null, `priority? high/medium/low`, `course?` | `{task}` | 标题只保留要做的事，时间由 Agent 解析 |
| `list_tasks` | `status? open/todo/doing/completed/all`, `course?`, `query?`, `limit? 1–500` | `{tasks,count}` | open 含 todo+doing；按紧急度排序 |
| `get_task` | `id` | `{task}` | 不存在时 `isError:true` |
| `update_task` | `id` + 任意 `title/due_at/priority/status/course` | `{task}` | 只更新传入字段；status=completed 时写 completed_at |
| `delete_task` | `id` | `{deleted:true, task}` | 注解 `destructiveHint:true`；仅明确删除时由 Agent 调用 |
| `generate_study_plan` | `days? 1–14`, `hours_per_day? 0.5–12`, `start_date? YYYY-MM-DD`, `focus? auto/morning/afternoon/evening`, `title?` | `{plan}` 含 `day_plans/unscheduled/warnings/empty/note` | 取 open 任务，保存到 `plans` 表 |
| `get_weather` | `city?`, `when? today/tomorrow` | `{weather, used_default_city}` | 城市优先用户偏好，再默认 `广州`；外部 API 超时/失败转为工具错误 |
| `save_note` | `title?`, `content`(1–5000), `tags?` ≤8 | `{note}` | 自动标题为正文首行去尾部标点，最多 28 字加省略号；标签数组 |
| `search_notes` | `query?`, `limit? 1–20` | `{notes,count}` | 标题/正文/标签 LIKE 检索，空查询返回最近笔记 |
| `start_focus` | `task_id?`, `task_title?`, `minutes? 1–180` | `{focus{...,task}}` | 可按标题匹配；匹配多项时返回候选要求指定编号 |
| `finish_focus` | `id`, `completed?` | `{focus}` | 写结束时间与 completed/interrupted；已完成不重复改写 |
| `set_preference` | `key`（字母开头标识符）, `value string/number/boolean` | `{preference}` | 长期记忆，不随会话清空 |
| `get_preferences` | `{}` | `{preferences}` | 供计划/天气/前端称呼读取 |

所有工具 `annotations` 均声明只读/破坏性/幂等/是否访问外网等提示；工具 schema 由 Zod 生成 JSON Schema，LLM 模式的 `tools` 数组直接来自 `tools/list`，不另写一份。

### 4.5 本地引擎实现细节

#### 4.5.1 中文时间解析

- 时区固定为 **Asia/Shanghai（UTC+8）**，不随服务器本地时区变化；存储使用 UTC ISO 字符串，展示按北京时间。
- 支持：`今天/明日/明晚/今晚`、`后天/大后天`、`N天后`（含“两/三”等中文数字）、`周五/星期五/礼拜天`、`下周一/本周日`、`本周末`、`12月25日/号`、`2026-12-25`；时刻 `下午3点/15:30/上午10点/晚上8点半/三点` 等。
- 默认时刻规则：没写具体时刻时，早上/上午 09:00，中午 12:00，下午 15:00，傍晚 18:00，晚上/今晚/明晚 20:00，其余 23:59（适合作为截止）。
- 只写“下午3点”等且今天已过 → 自动顺延到明天；“12月20日”等已过去的月日 → 视为下一年。
- `stripTimeExpressions` 会把时间词、其前后的“前/之前/截止”等词从任务标题中剔除，并对“周五前交高数作业”这类尾随动作词做清理。

#### 4.5.2 意图识别与槽位

- 添加类触发词：`添加/新建/创建/新增/记录/记一下/记下/提醒我/安排一下/设置提醒/加一条待办` 等；也支持没有动词的待办陈述“明天下午3点前提交概率论作业”（同时出现时间+行动词、非疑问、非“已经完成”回顾）。
- 优先级：`优先级高/高优先级/很重要/紧急/加急` → high；`优先级低/不紧急/有空再做` → low；显式“优先级改为高/调低”支持修改。
- 课程：`课程：软件工程` 或 `【软件工程】`。
- 查看：`查看/看看/列出/我有哪些任务/今天要做什么/完成了哪些任务`；自动判断 open/completed/all。
- 完成：`完成/做完/搞定/划掉/打勾/标记为已完成`，支持“完成它”“我把高数作业做完了”“把实验报告标记为已完成”。
- 修改：`改到/改为/改成/推迟到/延期/调整到/移到/提前`、`优先级…`、`改名为/重命名为`、`标记为进行中/重新打开`、`取消截止时间`。
- 删除：`删除/删掉/删了/移除`，必须用户明确表达。定位不到/匹配多项时不会瞎改，会返回候选或提示。
- 上下文定位：显式编号（`任务 3`/`#3`/`第3个`）> 标题精确/模糊 > `context.last_task_id`。

#### 4.5.3 计划排期

1. 任务排序：逾期优先 → 有截止优先且越早越前 → 高/中/低优先级 → id；
2. 估时：高优先级 90 分钟，中 60 分钟，低 45 分钟；36 小时内截止的任务额外 +30 分钟（不超过 90）；
3. 每日容量：`round(hours_per_day*60/5)*5` 分钟；拆成 1–4 个时段，每段取 5 分钟整数倍；工作日晚 19:00 开始，周末默认 09:00；偏好 morning/afternoon/evening 可覆盖；
4. 顺序填充时间槽，跨槽/跨日的同一任务可继续；**相邻且同一任务的时间块合并**（如 60+30→90 分钟）；
5. 排不下的任务进入 `unscheduled` 并提示增加天数/时长；时间块结束晚于该任务截止时写入 warnings；
6. 结果写入 `plans` 表（`content_json` 存完整 JSON），同时由 MCP 返回给前端渲染卡片。

### 4.6 数据模型

SQLite 表（`src/db.js` 自动迁移创建）：

| 表 | 关键字段 | 用途 |
|---|---|---|
| `tasks` | `id, title, due_at, priority, status(todo/doing/completed), course, created_at, updated_at, completed_at` | 任务，索引 `(status,due_at)` |
| `notes` | `id, title, content, tags_json, created_at, updated_at` | 笔记 |
| `plans` | `id, title, start_date, days, hours_per_day, content_json, created_at` | 每次生成的学习计划 |
| `focus_sessions` | `id, task_id FK, minutes, status, started_at, ended_at` | 番茄专注记录，删除任务时 task_id 置空 |
| `preferences` | `key PK, value, updated_at` | 长期偏好 |
| `sessions` | `id PK, context_json, created_at, updated_at` | 会话及短期指代上下文 |
| `messages` | `id, session_id FK, role, content, mode, actions_json, created_at` | 对话历史与工具执行轨迹，`session_id` 外键级联 |

前端 `localStorage` 仅保存：`zhixing_session_id`（当前会话 ID）、`zhixing_user_name`（称呼）、`zhixing_active_focus`（进行中的专注，用于刷新后恢复；超时/过期会清理）。

### 4.7 HTTP API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 服务状态、模式、MCP 工具列表（名称/标题） |
| POST | `/api/chat` | `{sessionId,message}` → 回复、轨迹、计划/天气/专注数据、任务快照、统计、模式信息 |
| GET | `/api/session/:id` | 恢复会话消息、上下文、看板、统计、模式 |
| GET | `/api/tasks?status=open&limit=100` | 查询任务（看板手动筛选） |
| POST | `/api/tasks` | 手动快速添加任务（REST 同样走 MCP `add_task`） |
| PATCH | `/api/tasks/:id` | 修改字段（看板勾选完成/恢复/改标题等） |
| DELETE | `/api/tasks/:id` | 删除任务（走 MCP `delete_task`） |
| POST | `/api/focus/:id/finish` | 前端番茄钟结束/完成时写回状态 |
| GET | `/api/notes?query=` | 查询笔记（辅助接口） |
| GET | `/api/preferences` | 前端称呼读取 |

请求体 JSON 上限 64KB；聊天消息 1–2000 字；不合法的 JSON/空消息/超长消息返回 400；不存在的接口或任务返回 404；未捕获异常返回 500 且不泄露堆栈到响应（仅服务端日志）。

### 4.8 前端实现说明

- **信息架构**：左侧深浅对比的墨绿侧栏（品牌、导航、每日一句、模式与 MCP 工具数），中间对话卡，右侧学习看板（今日进度、待办清单、番茄钟）。
- **视觉设计**：宣纸米色底 + 细微点阵纹理、墨绿主色、朱砂橙强调、金色标签、宋体标题；徽标「知」与“说/做”环绕标签呼应“能说会做”。
- **对话渲染**：用户气泡靠右；知行气泡附模式标签（本地规划/云端思考/本地兜底/云端中断）、可朗读；每个工具动作显示“执行轨迹”行（工具名 + 摘要 + 成功/失败）；回复后可点建议追问。
- **结果卡片**：`generate_study_plan` 结果渲染为深色标题栏 + 统计（天数/任务数/分钟）+ 每日时间块格（空日显示留白）；`get_weather` 渲染淡蓝天气卡（大号温度、天气、体感/范围、降水/风速标签）。这些卡片在刷新后由消息 `actions_json` 中保存的结构化结果重绘。
- **任务看板**：统计 open/due_today/completed，完成率进度条；待办/已完成切换；项卡显示截止（今天/明天/已逾期色）、优先级、课程；悬停显示删除；勾选/取消/删除后重新拉取统计；手动“快速添加”隐藏表单（标题、datetime-local、优先级）。
- **番茄钟**：`start_focus` 返回后按 `started_at` 计算剩余；`setInterval(500ms)` 更新时间和 SVG 环；刷新从 localStorage 恢复；到 0 自动 `finish_focus(completed:true)`；手动结束为 interrupted；按钮/标签随状态变化。
- **输入体验**：textarea 自动增高，Enter 发送，Shift+Enter 换行，中文 IME `compositionstart/end` 防止选词回车误发送；发送中禁用按钮避免并发；Ctrl/Cmd+K 聚焦输入框；Esc 关闭快速添加。
- **响应式**：1440/1024/820/390 宽度检查通过；<=1040 侧栏收起为图标栏；<=900 改为顶栏 + 单列；<=640 建议卡单列、天气卡换行、发送按钮收为箭头。
- **可访问性**：语义化按钮/表单/标签、`aria-label`、`aria-pressed`、`aria-selected`、`aria-live`、`:focus-visible`；`prefers-reduced-motion` 下关闭长动画。

### 4.9 安全与可靠性

- **工具白名单**：MCP 只暴露业务工具，无 shell、无文件读写、无任意 URL 抓取，模型无法越权执行代码。
- **SQL 注入**：所有查询参数绑定，动态 SET 仅来自固定字段白名单；LIKE 查询只作为参数值。
- **XSS**：前端所有用户/模型/工具文本经过 `escapeHtml` 再插入模板；不发 `innerHTML` 未转义数据；工具返回可在 `data-prompt` 属性处转义。
- **路径穿越**：静态文件解析后必须位于 `public/` 目录下，否则 403；URL 解码失败 400。
- **安全头**：CSP（`default-src 'self'`、脚本仅 self、禁止 frame 嵌入）、`X-Content-Type-Options`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`。
- **输入约束**：任务标题 200 字、消息 2000 字、专注 1–180 分钟、计划 1–14 天、每日 0.5–12 小时、笔记 5000 字等；所有 MCP 输入经 Zod 校验。
- **外部超时**：天气默认 8 秒、LLM 默认 45 秒，超时转可理解错误；外部异常不导致进程崩溃。
- **并发与持久化**：SQLite WAL + `busy_timeout=5000` 支持 Web 进程与 MCP 子进程对同一库读写；会话、消息均落库。
- **降级安全**：LLM 有副作用后的失败不重试；MCP stdio 在受限 Windows 沙箱 `spawn EPERM` 时回退到官方 InMemoryTransport，不绕过工具协议。

### 4.10 加分项对照

| 加分项 | 是否实现 | 具体说明 |
|---|---|---|
| 多轮对话记忆 | ✅ | `messages` 全量会话历史；`context.last_task_id/last_plan_id` 指代消解；偏好长期记忆；刷新恢复 |
| 语音输入/输出 | ✅（渐进增强） | 麦克风按钮使用浏览器 SpeechRecognition 中文识别填入输入框；每条回复有“朗读/停止”按钮，使用 `speechSynthesis`（zh-CN）；Edge/Chrome 支持，无权限/不支持时有提示 |
| 与外部 API 或数据库交互 | ✅ | wttr.in 天气 API（外部 HTTP，含超时与中文建议）；SQLite 7 张表持久化 |
| 简洁前端界面 | ✅ | 原生响应式单页；对话/执行轨迹/学习计划卡/天气卡/待办看板/番茄钟；无外部 CDN |

### 4.11 测试与验证

#### 自动化测试（`npm test`，37 个通过）

| 测试文件 | 数量 | 覆盖内容 |
|---|---|---|
| `tests/calendar.test.js` | 6 | 中文日期/时刻、默认小时、跨年、已过时刻顺延、标题剔除、相对日期色调 |
| `tests/planner.test.js` | 4 | 排序、时间块不重叠、连续块合并、容量不足、空任务、开始日期/晚间偏好 |
| `tests/mcp.test.js` | 7 | 官方 SDK MCP 往返：13 工具清单、任务 CRUD、错误分支、笔记、偏好、天气（本地 mock 外部 HTTP）、计划、专注 |
| `tests/agent-local.test.js` | 11 | 自然语言添加、无动词陈述、列表/完成、上下文“它”修改/取消截止、标题模糊定位/删除、计划、偏好用于计划/天气、笔记、番茄钟、兜底、消息持久化 |
| `tests/llm.test.js` | 3 | 模拟 OpenAI 接口的两轮 Function Calling（13 工具定义来自 MCP）、HTTP 失败回退本地、工具执行后断连不重复写 |
| `tests/http.test.js` | 6 | 健康检查/静态资源/安全头、404/405/路径穿越、聊天与持久化、400 校验、看板 REST CRUD、偏好与专注结束接口 |

#### 真实服务/浏览器验证

- **真实 stdio MCP**（在非受限进程环境验证）：`fallback used: false`，`tools via stdio: 13`，`add_task` 与 `list_tasks` 往返成功；
- **真实无头 Edge**（1440×980）：添加 3 个任务 → 2 天/3 天计划 → 笔记保存/检索 → 明日广州天气 → 25 分钟番茄钟绑定任务；页面摘要显示 `toolCount:13, taskCount:3, planCards:1, weatherCards:1, timerRunning:true`；浏览器控制台错误 0；1440/1024/820/390 宽度 `scrollWidth == clientWidth`；
- **使用示例记录**：`docs/screenshots/demo-transcript.json` 为无头浏览器逐轮实际问答，截图 01–05 均由该流程生成。

#### 真实 LLM 说明

没有真实厂商 Key，因此未对真实模型的回答质量/时延做评测；通过 mock 的 OpenAI 兼容服务验证了请求格式、工具 schema 数量、tool 消息回填、最终回复与失败策略。填写真实 Key 后可直接使用，无需改代码；若接口协议有差异，可调整 `LLM_BASE_URL`/`LLM_MODEL`。

### 4.12 已知不足与改进方向

1. 本地引擎是规则+词槽，能稳定覆盖作业演示场景，但对复杂口语、多任务并列句、跨段长文理解有限；LLM 模式可缓解，需要用户自备 Key。
2. 计划是静态排期建议，不感知用户已有课表/真实空闲时间，也不是系统提醒/推送；后续可导入 ICS 或接入通知。
3. 单用户本地应用，无鉴权/多租户/限流；若要公网部署需补齐。
4. 天气接口为第三方免费服务，非官方 SLA，可能超时或描述翻译有边界。
5. 当前未实现编辑/删除笔记、重复任务自动识别、日历导出、计划完成情况跟踪。
6. 语音依赖浏览器与系统语音包；部分浏览器/环境可能没有中文语音或麦克风权限。

---

## 5. 使用示例（功能演示）

### 5.1 启动

```bash
npm install
npm start
# 打开 http://127.0.0.1:3000
```

首次体验建议在本地模式（不配 Key）。也可以 `npm run demo` 在终端自动跑完整对话。

### 5.2 示例一：一句话添加带截止时间和优先级的任务

**输入**

> 帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高

**实际回复（2026-12-21 12:00 北京时间对话记录）**

```text
已记下 #1「提交软件工程实验报告」。
截止时间：12月22日 周二 15:00（高优先级）。
```

**页面反馈**：知行气泡上方出现执行轨迹“添加任务 · 已添加 #1「提交软件工程实验报告」· 明天 15:00”；右侧待办清单新增该任务，带橙色高优先级标记，进度统计变为 1 项待办。

![首页](screenshots/01-home.png)

演示中还添加了：

```text
[用户] 帮我添加一个任务：后天晚上8点前完成高数第三章习题，优先级中
[知行] 已记下 #2「完成高数第三章习题」。
       截止时间：12月23日 周三 20:00（中优先级）。

[用户] 提醒我下周一上午10点开组会
[知行] 已记下 #3「开组会」。
       截止时间：12月28日 周一 10:00（中优先级）。
```

可以验证：`提醒我下周一…` 没有被错误解析成“本周一”或丢掉“下”字；任务标题不含时间词。

### 5.3 示例二：根据待办生成可执行学习计划

**输入**

> 帮我制定 3 天复习计划，每天 2 小时

**实际回复**

```text
已生成《3天学习计划》：2026-12-21 至 2026-12-23，每天约 2 小时，共排入 210 分钟。
安排思路：按截止时间和优先级排序，先做更紧急的任务，任务之间预留了休息切换时间。2 天里已排入 3 项任务，其余时段留白。
完整时间块见下方计划卡；如果觉得太松或太满，可以对我说“把每天时长改成 3 小时”。
```

**执行轨迹**：`生成学习计划 · 生成 3 天学习计划 · 已排 210 分钟`

**下方计划卡实际时间块**

| 日期 | 时间 | 任务 | 时长 |
|---|---|---|---|
| 12月21日 周一 | 19:00–20:30 | 提交软件工程实验报告 | 90 分钟 |
| 12月21日 周一 | 20:30–21:00 | 完成高数第三章习题 | 30 分钟 |
| 12月22日 周二 | 19:00–19:30 | 完成高数第三章习题 | 30 分钟 |
| 12月22日 周二 | 19:30–20:30 | 开组会 | 60 分钟 |
| 12月23日 周三 | — | 留白 · 休息或自由安排 | — |

![学习计划卡片](screenshots/02-study-plan.png)

说明：高优先级且更早截止的“实验报告”被排在周一晚第一个完整时段；同任务连续的 60+30 分钟合并为 90 分钟；周三有剩余容量则留白，不强行塞满。

### 5.4 示例三：笔记保存与检索

```text
[用户] 记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。
[知行] 已收进笔记库：「泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示」。之后说“搜索笔记 关键词”就能找到。

[用户] 搜索笔记 泰勒
[知行] 找到 1 条与「泰勒」相关的笔记：
       #1「泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示」
       泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。
```

工具轨迹分别为“保存笔记”和“搜索笔记 · 找到 1 条笔记”。

### 5.5 示例四：调用外部天气 API 并给出建议

```text
[用户] 广州明天会下雨吗？
[知行] 广州明天天气：霾，14℃（体感 14℃，全天 8~16℃），降水概率 18%，湿度 53%，风速 6 km/h。
       天气比较适合学习与出行，学累了不妨到户外走一走。
```

页面同时出现天气小卡（14°、广州·明天·霾、降水 18%、风速 6 km/h）。

![天气查询](screenshots/03-weather.png)

> 天气为实时外部数据，上述数值是 2026-12-21 本次演示抓取时的结果；不同日期查询会变化。若接口不可用会显示“天气服务暂时不可用…”而不是编造数据。

### 5.6 示例五：番茄钟 + 任务绑定 + 看板

```text
[用户] 开始 25 分钟番茄钟，写实验报告
[知行] 好，25 分钟专注开始，任务是「提交软件工程实验报告」。右侧计时器已经启动，先放下手机，专心做这一件事吧。
```

执行轨迹两步：`查看任务 · 共 3 项` → `开始专注 · 开始 25 分钟专注 · 提交软件工程实验报告`。右侧计时器圆环显示 `24:59` 并开始读秒，标题为任务名，出现“结束本次专注”按钮。

![番茄钟](screenshots/04-focus-timer.png)

### 5.7 示例六：上下文与任务管理（命令行演示节选）

```text
[用户] 提醒我后天晚上8点前完成高数第三章习题
[知行] 已记下 #2「完成高数第三章习题」。截止时间：12月23日 周三 20:00（中优先级）。

[用户] 把实验报告标记为已完成
[知行] 太棒了！已完成 #1「提交软件工程实验报告」，给它画上一个勾。如果还有下一项，告诉我，我们接着推进。
[工具] 查看任务 ✓ → 更新任务 ✓

[用户] 查看我的待办
[知行] 你有 1 项未完成任务：
       1. #2「完成高数第三章习题」· 后天 20:00 · 中优先级
```

另一个“它”的连续上下文示例（自动化测试覆盖）：

```text
[用户] 记一下：复习线性代数
[知行] 已记下 #N「复习线性代数」。暂时没有截止时间……
[用户] 把它的优先级改为高
[知行] 已更新 #N「复习线性代数」：优先级设为高优先级。
[用户] 把它的截止时间改到周五下午5点
[知行] 已更新 #N「复习线性代数」：截止时间改为 12月25日 周五 17:00。
[用户] 把它的标题改为复习线性代数特征值
[知行] 已更新 #N「复习线性代数特征值」：标题改为「复习线性代数特征值」。
[用户] 把任务 #N 标记为进行中
[知行] 已更新 #N「复习线性代数特征值」：状态改为进行中。
```

### 5.8 示例七：手动看板操作

- 点输入区右上“＋ 快速添加”：展开小表单，输入标题、选择日期时间与优先级，提交后新任务进入待办，统计实时更新；
- 点任务左侧圆圈：切换完成，进度条和已完成数量更新，“待办/已完成”标签可分别查看；
- 点任务右侧删除图标：弹出确认，确认后删除并重排后续计划。

### 5.9 示例八：语音输入与朗读

1. 在 Edge/Chrome（支持 Web Speech API）点击输入框左侧麦克风，允许浏览器使用麦克风后说“明天下午三点前提交实验报告”，识别结果填入输入框，可编辑后发送；
2. 点击知行回复右上角“朗读”，由 `speechSynthesis` 以中文朗读；再次点击停止；
3. 浏览器不支持或麦克风未授权时会给出 toast 提示，不影响文字对话。

### 5.10 复现演示与测试

```bash
npm run demo   # 终端逐轮打印
npm test       # 40 项自动化测试
npm run visual-check  # 需先 npm start；使用本机 Edge 无头模式重新生成截图
```

本次实际执行记录：

```text
ℹ tests 37
ℹ pass 37
ℹ fail 0
```

浏览器摘要：`mode=本地规划引擎 · 已就绪, toolCount=13, open=3, taskCount=3, planCards=1, weatherCards=1, timerRunning=true`；控制台错误 0。

---

## 6. 个人分工与心得

本项目由 **邱启涵（3124005284）** 一人小组独立完成。

| 成员 | 学号 | 分工 | 心得 |
|---|---|---|---|
| 邱启涵 | 3124005284 | 选题与需求分析、数据层与 MCP 工具、双引擎、前端、测试、文档与演示 | 见下方心得 |

**心得：**

> 这次作业最大的收获，是真正分清了“会聊天”和“会做事”的差别。以前觉得智能体就是给大模型写一段提示词，动手之后才发现，要让它可靠地执行，关键在工具边界、参数校验、失败处理和记忆。我用 MCP 把任务、计划、笔记、天气和专注都做成标准工具，又保留了无 Key 也能演示的本地规划引擎，这让我对协议、工程和用户体验的关系有了更具体的理解。调试“下周一”被误解析成“本周一”时，我也体会到自然语言里看似小的细节会直接影响结果；最后的端到端测试和截图让整个项目从“看起来能跑”变成“能说明为什么能跑”。

完整的工作拆解与 GitHub 仓库地址占位见 [个人分工与心得.md](个人分工与心得.md)，上传与发布步骤见 [提交指南.md](提交指南.md)。

---

## 7. 参考资料

- 课程作业：[构建一个能说会做的智能体](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16760)
- MCP 官方文档：[modelcontextprotocol.io](https://modelcontextprotocol.io/docs/getting-started/intro)
- TypeScript SDK：[modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk)
- 天气数据：[wttr.in](https://wttr.in/)
- Node.js 内置 SQLite：[node:sqlite 文档](https://nodejs.org/api/sqlite.html)
