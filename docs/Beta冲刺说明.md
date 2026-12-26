# 知行 · Beta 冲刺说明（v1.1.0-beta.1）

> 对应作业：[团队第四次作业—beta冲刺](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16789)  
> 版本：v1.1.0-beta.1（2026-12-25 最终验证）  
> 团队：知行队（一人小组）｜成员：邱启涵（3124005284）  
> 变更基线：v1.0.0-alpha.1（13 个 MCP 工具、37 项自动化测试）

## 1. Beta 冲刺改了什么

Beta 不是“再加一个页面”，而是针对 Alpha 复盘里两个具体短板做闭环：

1. **笔记只能新增和搜索，不能修改/删除** → 补齐笔记全生命周期（`update_note`、`delete_note`），并让本地中文引擎可直接理解修改标题/正文/标签和删除笔记。
2. **学习数据分散在任务、专注、笔记、计划里，用户看不到回顾** → 新增只读工具 `get_study_report`，一句话生成过去 N 天的学习报告，把“记录”变成“反馈”；这也是发布会里最容易被观众感知的留存功能。

同时保持原有 13 个工具向后兼容；工具总数 13 → **16**，测试 37 → **40**（40/40 通过）。**数据库表结构没有变更**：笔记仍使用 `notes` 表，学习报告直接对现有表做只读汇总，因此旧数据无需迁移。

## 2. Alpha 后仍存在的问题、探索思路与解决过程

| 编号 | Alpha 后存在的问题 | 探索思路 | 最终解决过程 | 验证 / 结果 |
|---|---|---|---|---|
| B-01 | 笔记只有 `save_note`/`search_notes`；记错字、标签不合适、内容过时都无法修改；旧笔记无法删除 | 是否新增表/软删除？比对后认为直接复用 `notes` 并补两工具成本最小、无需迁移 | `Store.updateNote()` 白名单字段（title/content/tags）校验并 `updated_at` 更新；`Store.deleteNote()` 先查存在再 DELETE；MCP 注册 `update_note`、`delete_note`（Zod 校验、删除设破坏性）；本地引擎解析“把笔记 #1 的标题改为…/内容为…/标签改为…”与“删除笔记 #1”；action-format 增加标签与摘要 | MCP 笔记全生命周期用例通过；本地 Agent 新增 1 项“标题/内容/标签修改 + 删除 + 重复删除错误”通过 |
| B-02 | 用户看不到学习回报：不知道本周完成几项、专注多久、哪些逾期 | 是否另建统计表？统计可由现有记录推导，额外表会增加一致性负担，选择**只读聚合** | `Store.getStudyReport({days,now})` 按北京时间窗口统计：完成任务/高优先级完成、完成专注分钟与次数、中断次数、新增笔记、生成计划、活跃天数、待办和逾期；无记录也给出下一步建议；`get_study_report` 注册为只读 MCP 工具（1–90 天） | MCP 新增报告增量测试（完成任务/专注/笔记后数字对应增加、边界 0/91 被拒绝）；本地 Agent 报告意图与 7/30 天范围测试通过 |
| B-03 | 新增工具会使 LLM 工具定义、工具标签、帮助文字、README 与测试预期不一致 | 工具 schema 统一从 `tools/list` 产生，不手写第二份 | LLM Agent 无需改代码即自动获得 16 个工具定义；`action-format` 增加 3 工具标签/摘要；帮助语更新；`http`/`llm`/`mcp` 测试中的 13 更新为 16；`package.json`、health、MCP client/server 版本升到 `1.1.0-beta.1` | HTTP health `tools=16`；LLM mock 测试 tools 数组长度 16；MCP `tools/list` 16 项；全部 40 项通过 |
| B-04 | 前端只显示“16 个 MCP 工具已就绪”，未为新功能做专门卡片；用户可能不知道怎么说 | 是否新建 UI 面板/报告卡片？Beta 优先保证能力与自然语言直达，同时避免引入双份状态 | 不改前端结构：通过对话返回学习报告正文、工具轨迹与备注；在帮助示例中加入“生成我的学习报告”“修改/删除笔记”；真实无头 Edge E2E 截图记录完整交互 | 浏览器实测：更新笔记 #1 标题→工具轨迹“更新笔记”；生成报告→“完成 1 项任务、专注 25 分钟、新增 1 条笔记、生成 1 份计划”；控制台 0 错误 |
| B-05 | 依赖真实 LLM Key 的生成质量/时延仍未评测；管理端仍为原型；提醒/云部署未做 | 不把不可验证的事写成“已完成” | 仅用本地 mock 验证 Function Calling（现为 16 tools，两轮循环/降级/不重复副作用）；其他事项保留在 Beta 总结与后续规划中，作为诚实边界 | 博客与总结如实列出；不伪造真实 Key 测试 |

## 3. 新功能说明与示例

### 3.1 笔记全生命周期

新增 MCP 工具：

| 工具 | 关键参数（Zod） | 返回 | 语义 |
|---|---|---|---|
| `update_note` | `id` 正整数；`title` 1–80；`content` 1–5000；`tags` ≤8 个、每个 ≤20 字；至少一个可更新字段 | `{note}`（返回更新后的完整笔记） | 只修改传入字段；空标题/空正文/不存在 id 返回可读 `isError` |
| `delete_note` | `id` 正整数 | `{deleted:true, note}` | 破坏性；仅在用户明确要求删除时调用；重复删除返回“笔记 #id 不存在” |

自然语言示例（本地模式即可）：

```text
记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。
把笔记 #1 的标题改为 高数复习提纲
修改笔记 #1 内容为 特征值与特征向量是期末考试重点。
把笔记 #1 标签改为 线代、期末
删除笔记 #1
```

实际界面（1440×980，无头 Edge，临时数据库）：

- 输入“把笔记 #1 的标题改为 高数复习提纲” → 工具轨迹：`更新笔记 · 已更新笔记 #1「高数复习提纲」`；知行回复“已更新笔记 #1「高数复习提纲」。”
- 标签修改实测返回 note.tags `['线代','期末']`；删除后再次删除得到“笔记没有删除成功：笔记 #1 不存在”，不抛出未捕获异常。

### 3.2 一句话学习报告

新增只读 MCP 工具 `get_study_report`：

- 参数：`days` 整数 1–90，默认 7；时间窗口按 **北京时间自然日**（含今天）。
- 返回：`{report, summary}`。`report` 字段：`days, from, to, tasks_completed, high_priority_completed, focus_minutes, focus_sessions, focus_interrupted, notes_created, plans_created, active_days, open_tasks, overdue_tasks`；`summary` 是包含数字与下一步建议的中文摘要。
- 口径：`tasks_completed` 取 `completed_at` 在窗口内的状态为 completed 的任务；专注只统计 `status='completed'` 且 `started_at` 在窗口内的 `minutes`；`notes_created`/`plans_created` 按创建时间；`active_days` 是上述记录的北京时间日期去重数量；`overdue_tasks` 为 `todo/doing` 且 `due_at < now`。
- 零数据时不会返回空白：提示“过去 N 天还没有学习记录”，并给出先完成一项任务/开一个番茄钟的建议。
- 该工具只读、无外部请求、无写入，LLM 模式下也由模型自主选择调用。

实际对话（来自 `fourth-team-assignment/evidence/beta-ui-transcript.md`）：

```text
问：生成我的学习报告
答：学习报告 · 近 7 天（2026-12-19 至 2026-12-25）
    过去 7 天：完成 1 项任务（高优先级 1 项），完成专注 25 分钟（1 次），
    新增 1 条笔记，生成 1 份学习计划。目前还有 1 项待办，暂无逾期。

问：看看最近 30 天的学习情况
答：学习报告 · 近 30 天（2026-11-26 至 2026-12-25）
    （同上口径，统计窗口扩大到 30 天）
```

## 4. 代码与数据层变更清单

| 文件 | 变更 |
|---|---|
| `src/db.js` | 提取 `normalizeNoteTags`；新增 `updateNote`、`deleteNote`、`getStudyReport`；导入 `dateKey/startOfShanghaiDay` 用于北京自然日窗口 |
| `src/mcp-server.js` | 注册 `update_note`、`delete_note`（destructiveHint:true）、`get_study_report`（readOnlyHint:true）；版本 `1.1.0-beta.1` |
| `src/local-agent.js` | 新增笔记修改/删除解析、学习报告意图与天数解析、帮助文字；未改原有 13 工具路径 |
| `src/action-format.js` | 新增三工具标签与执行摘要 |
| `src/app.js` / `src/mcp-client.js` | health/客户端版本号更新为 `1.1.0-beta.1` |
| `package.json` | 版本 `1.1.0-beta.1` |
| `tests/mcp.test.js` | 工具清单 13→16；笔记生命周期覆盖更新/删除/错误；新增学习报告增量/边界测试 |
| `tests/agent-local.test.js` | 新增“修改笔记标题/内容/标签并删除”和“学习报告 7/30 天”两项 |
| `tests/http.test.js` / `tests/llm.test.js` | 工具数量预期 13→16 |
| `README.md` / `docs/Agent说明文档.md` | 版本、工具表、计数、Beta 更新说明同步 |

**无数据库迁移**：`notes`、`tasks`、`focus_sessions`、`plans` 等表结构未改，旧 `data/zhixing.db` 可直接运行 Beta。`get_study_report` 是纯 SELECT；`update_note`/`delete_note` 都是单条参数化 SQL，未新增显式多语句事务。

## 5. 测试与验证

### 5.1 自动化测试（实际运行）

```text
> zhixing-campus-agent@1.1.0-beta.1 test
> node --test --test-isolation=none tests
ℹ tests 40
ℹ pass 40
ℹ fail 0
ℹ skipped 0
```

| 套件 | 数量 | 本次新增/加强 |
|---|---:|---|
| `tests/calendar.test.js` 日历解析 | 6 | 未改（全部回归通过） |
| `tests/planner.test.js` 学习计划排期 | 4 | 未改（全部回归通过） |
| `tests/mcp.test.js` MCP 工具 | 8 | 断言 16 个工具；扩展笔记生命周期；新增学习报告增量/边界测试 |
| `tests/agent-local.test.js` 本地 Agent | 13 | 新增笔记修改/删除、学习报告 7/30 天 2 项 |
| `tests/llm.test.js` LLM 模拟循环 | 3 | 断言模型拿到的 tools 数 16；其余降级/不重复断言保留 |
| `tests/http.test.js` HTTP 接口 | 6 | health 与 chat 的 `modeInfo.tools` 断言更新为 16 |
| **合计** | **40** | **40 / 40 通过，0 失败/跳过** |

截图与原始输出：

- `fourth-team-assignment/assets/beta-test-output.png`（将实际 `npm test` 输出渲染为终端截图；共 40 个 ✔）
- `fourth-team-assignment/evidence/npm-test-output.txt`（实际输出原文）
- `fourth-team-assignment/evidence/stdio-check.txt`（真实 stdio MCP：16 工具、add/note/update/report 往返）

### 5.2 真实 stdio MCP 与浏览器

- 真实 stdio 子进程：`tools/list` 返回 16 个工具；`add_task`、`save_note`、`update_note`、`get_study_report` 真实往返成功。
- 无头 Edge（真实 `src/server.js`，独立临时数据库，`MCP_TRANSPORT=memory`）：1440×980，添加 2 任务、记笔记、修改标题/标签、生成 3 天计划、完成任务 #1、通过 API 完成 25 分钟专注、生成 7/30 天学习报告；页面 `toolCount=16`、`statOpen=1`、`statDone=1`、`planCards=1`；控制台 **0 错误**、`scrollWidth==clientWidth`。
- 过程产物：`fourth-team-assignment/evidence/beta-ui-check.json`、`beta-ui-transcript.md`、`assets/beta-note-update.png`、`assets/beta-study-report.png`。

### 5.3 如何复现

```powershell
cd zhixing-campus-agent
npm.cmd test
node fourth-team-assignment/scripts/capture-beta.mjs
node fourth-team-assignment/scripts/capture-test-evidence.mjs
```

`capture-beta.mjs` 使用 `os.tmpdir()` 临时数据库并在结束时清理，不读写正式 `data/zhixing.db`。

## 6. Beta 的边界与未解决问题

以下问题在 Beta 中**没有**被伪装成已完成：

1. 真实 LLM 厂商 Key 的生成质量、时延、成本仍未评测（仅 mock 协议验证）；
2. 管理端仍是第二次作业的静态高保真原型，没接真实工具开关/备份/日志；
3. 学习计划仍不读真实课表/日历、不提供系统级推送；`plans` 没有完成进度字段；
4. 公网部署、多用户鉴权/限流、笔记全文检索高级排序未做；
5. 一人小组没有队友多人评审；原 Vlog 为合成语音屏幕演示，不是当天真人拍摄素材。

这些边界在 `fourth-team-assignment/博客园随笔_beta冲刺.md` 的“Alpha 后仍存在的问题”“不足与后续”中如实说明，并进入后续迭代清单。
