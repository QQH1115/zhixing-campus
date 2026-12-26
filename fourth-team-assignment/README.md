# 第四次团队作业提交材料（知行队 · 一人小组｜Beta 冲刺）

对应作业：[团队第四次作业—beta冲刺](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16789)  
团队：知行队（一人小组）｜成员：邱启涵（3124005284）  
版本：**v1.1.0-beta.1**（基线 v1.0.0-alpha.1）  
**注意**：作业页面显示截止 **2026-12-20 23:59、状态“已截止”**。本次 Beta 增量代码与验收整理于 **2026-12-25**，本目录为如实标注的补交版；请先确认老师是否允许补交。

## 一、交付物清单

| 文件 | 用途 |
|---|---|
| `../docs/Beta冲刺说明.md` | **Beta 说明文档**：Alpha 后问题、探索思路、解决过程、新工具/字段口径、变更清单、测试证据与边界 |
| `../README.md` `../docs/Agent说明文档.md` | 更新到 16 个 MCP 工具、40 项测试、v1.1.0-beta.1 |
| `../src/db.js` `../src/mcp-server.js` `../src/local-agent.js` `../src/action-format.js` 等 | Beta 真实代码改动：`update_note`、`delete_note`、`get_study_report`，版本/health 更新 |
| `../tests/*.js` | 40 项自动化测试（新增笔记生命周期、学习报告增量/边界、本地 Agent 2 项） |
| `博客园随笔_beta冲刺.md` | **本次作业唯一需要提交的博客终稿**，标题 **`知行队-beta冲刺`** |
| `assets/beta-study-report.png` | 杀手级功能：“一句话学习报告”真实浏览器截图 |
| `assets/beta-note-update.png` | Beta 新增：笔记标题修改（工具轨迹“更新笔记”）真实浏览器截图 |
| `assets/beta-plan-card.png` | 特色功能：3 天可执行学习计划卡（Beta 16 工具版）真实浏览器截图 |
| `assets/beta-test-output.png` | **自动化单元测试截图**（由实际 `npm test` 输出渲染，40 个 ✔） |
| `evidence/npm-test-output.txt` | 实际 `npm test` 输出原文（40 pass / 0 fail / 0 skipped） |
| `evidence/stdio-check.txt` | 真实 stdio MCP：16 工具、`add_task`/`save_note`/`update_note`/`get_study_report` 往返 |
| `evidence/beta-ui-check.json` `beta-ui-transcript.md` | 无头 Edge 真实浏览器验收结果与逐轮对话 |
| `docs/Beta发布会演示脚本.md` | sale 软件用：60 秒电梯演讲、7 分钟演示节奏、现场检查清单、Q&A 速答 |
| `release-notes/v1.1.0-beta.1.md` | GitHub Release 描述正文 |
| `scripts/capture-beta.mjs` `capture-test-evidence.mjs` | 复现浏览器验收/测试截图的脚本 |

完整提交包：`../release/第四次团队作业提交材料.zip`；最新源码包（含 Beta 代码/测试/文档）：`../release/zhixing-campus-agent-v1.1.0-beta.1.zip`（内容同 `zhixing-campus-agent-v1.0.0.zip` 的最新构建）。

## 二、发布前必须做的事

### 1. 上传最新代码/文档到 GitHub

- 解压 `release/zhixing-campus-agent-v1.1.0-beta.1.zip`，覆盖/更新你的 GitHub 仓库 `main`（或直接用 Git 提交真实变更）；
- 确认 `src/db.js`、`src/mcp-server.js`、`src/local-agent.js`、`src/action-format.js`、`src/app.js`、`src/mcp-client.js`、`tests/`、`README.md`、`docs/Beta冲刺说明.md`、`docs/Agent说明文档.md`、`fourth-team-assignment/` 都是最新版；
- 确认 `fourth-team-assignment/` 里有 `docs/`、`assets/`、`evidence/`、`scripts/`、`release-notes/` 与博客稿。

### 2. 创建 GitHub Release `v1.1.0-beta.1`

1. GitHub 仓库 → Releases → Draft a new release；
2. Tag：`v1.1.0-beta.1`，Target：`main`；
3. Title：`v1.1.0-beta.1 — 知行 · 校园学习智能体 Beta`；
4. 描述粘贴 `release-notes/v1.1.0-beta.1.md` 正文；
5. 附件上传 `release/zhixing-campus-agent-v1.1.0-beta.1.zip`（推荐）；
6. Publish。若无法创建 Release，请在仓库中保留该 release-notes 文件并在博客中如实说明。

### 3. 发布博客

1. 博客园新建 **Markdown** 随笔，标题必须为 **`知行队-beta冲刺`**（团队名称-beta冲刺）；
2. 复制 `博客园随笔_beta冲刺.md` 正文；顶部 5 行信息表保留在最前面；
3. 确认全文 GitHub 链接均为实际仓库 `https://github.com/QQH1115/zhixing-campus`（已按实际仓库填好）；
4. 上传以下 **4 张图**到博客园/图床并替换正文相对路径：

   | 正文相对路径 | 本地文件 |
   |---|---|
   | `assets/beta-study-report.png` | `fourth-team-assignment/assets/beta-study-report.png` |
   | `assets/beta-note-update.png` | `fourth-team-assignment/assets/beta-note-update.png` |
   | `assets/beta-plan-card.png` | `fourth-team-assignment/assets/beta-plan-card.png` |
   | `assets/beta-test-output.png` | `fourth-team-assignment/assets/beta-test-output.png` |

5. 标签建议：`软件工程`、`Beta冲刺`、`MCP`、`智能体`、`单元测试`；
6. 预览确认 4 图/表格/代码块正常后，`发布`，复制随笔 URL 提交到作业页面。**作业只要求 1 篇博客**（即本篇）；若老师允许补充，可在评论/答辩中贴出 `docs/Beta冲刺说明.md` 或 `docs/Beta发布会演示脚本.md`。

### 4. 答辩/发布会（如现场要求）

- 看 `docs/Beta发布会演示脚本.md`：60 秒电梯演讲、7 分钟演示顺序、现场检查清单与 Q&A；
- 演示前先 `npm start`，确认页面左下角**“16 个 MCP 工具已就绪”**、模式为本地规划引擎；`npm install`/`npm test` 提前完成，不在台上安装；
- 若被抽中现场体验：建议让同学说“帮我制定 2 天复习计划，每天 1.5 小时”或“生成我的学习报告”，便于 30 秒内看到反馈；
- 若没有真实 Key：明确说明当前是本地模式，真实 LLM 质量未评测；不要现场输入个人 Key。

## 三、已验证结果（2026-12-25，Windows，Node.js v26.13.1）

- `npm test`：**40 / 40 通过**，0 failed / 0 skipped；分组：日历 6、计划排期 4、MCP 8、本地 Agent 13、LLM 模拟 3、HTTP 6。
- 真实 stdio MCP：16 工具；`add_task`、`save_note`、`update_note`、`get_study_report` 往返成功。
- 无头 Edge 真实浏览器（真实 `src/server.js`，独立临时 SQLite，不碰 `data/zhixing.db`）：
  - 添加 2 个任务 → 记笔记 → 改标题/标签 → 3 天计划 → 完成任务 #1 → 25 分钟专注 → 7/30 天学习报告；
  - 页面 `toolCount=16`、`statOpen=1`、`statDone=1`、`planCards=1`、`scrollWidth=clientWidth=1440`、**控制台 0 错误**；
  - 截图 `beta-note-update.png`、`beta-study-report.png`、`beta-plan-card.png` 均由本轮实际运行产生。
- 旧 Alpha 能力回归：`tests/` 原 37 项测试仍全通过（仅把工具数量断言更新为 16）；数据库表结构不变。

## 四、如何复现

```powershell
cd zhixing-campus-agent
npm.cmd install
npm.cmd test

# 复现真实浏览器对话 + 截图（启动隔离临时数据库的 src/server.js）
node fourth-team-assignment/scripts/capture-beta.mjs

# 用实际 npm test 输出（evidence/npm-test-output.txt）重新渲染测试截图
node fourth-team-assignment/scripts/capture-test-evidence.mjs
```

`capture-beta.mjs` 使用系统临时目录里的 `beta-ui.db`，结束时清理，不读写正式 `data/zhixing.db`。`npm test` 同样使用测试临时数据库。

> 若重跑 `npm test`，请把实际输出重新保存到 `fourth-team-assignment/evidence/npm-test-output.txt`，再跑 `capture-test-evidence.mjs` 以保证测试截图与最新结果一致。

## 五、边界与如实说明

- **补交日期**：本次 Beta 实际实现/验证于 **2026-12-25**，作业截止 2026-12-20 23:59、已截止；不把补交工作伪造成 12 月 20 日前的冲刺记录。
- **一人小组**：无队友对话/多人评审，团队协作记录以代码变更、测试断言、工具轨迹、截图、版本号与文档为证据；不伪造对话、照片、贡献截图。
- **Vlog / 发布会**：Beta 本次没有新拍真人 Vlog；`third-team-assignment` 的 Alpha Vlog 是 TTS + 屏幕演示的补交成片，不能冒充真实日常拍摄素材。Beta 现场以实时演示（建议按 `docs/Beta发布会演示脚本.md`）为主。
- **未完成事项**：真实 LLM Key 质量/时延/成本评测、管理端真实后端、计划提醒/ICS、多用户/公网部署、计划进度跟踪均未实现，已在博客与 `docs/Beta冲刺说明.md` 明确列为后续方向。
- **旧交付物仍是 Alpha 快照**：`second-team-assignment/`、`third-team-assignment/` 中写到的“13 个工具 / 37 项测试”是当时 Alpha/设计阶段的历史记录，当前 Beta 以本 README、`docs/Beta冲刺说明.md` 与根 README 的 16 工具 / 40 测试为准，不追溯伪造旧文件。
- **GitHub**：真实提交记录、Release、贡献图需要你用本人账号完成；本目录是文件整理包，不包含真实 Git 历史。
