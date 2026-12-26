# 期末团队总结提交材料（知行队 · 一人小组）

对应作业：[软工实践团队总结（16791）](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16791)  
作业信息：2026-12-21 08:00 发布，**截止 2026-12-27 23:59**（读取页面时显示剩余约 2 天 11 小时，尚未截止）。  
团队：知行队（一人小组）｜成员：邱启涵（3124005284）  
最终版本：**v1.1.0-beta.1**（16 个 MCP 工具、40 项测试、7 张 SQLite 表）

## 一、材料清单

| 文件 | 用途 |
|---|---|
| `博客园随笔_团队总结.md` | **要提交的期末团队总结博客**；标题：`落地——知行队2026秋软工实践团队总结`；含学期回顾、投入产出、软工故事、技术/非技术收获、致谢、组员回顾引用、团队协作记录、部署方式与地址、最终仓库链接 |
| `组员学期回顾_邱启涵.md` | 组员个人的学期回顾（本文唯一成员）；建议**先单独发布**，把 URL 引用进团队总结 |
| `assets/cover.png` | 自定封面（1600×900，关键词“落地”+真实产品截图）——上传并设为博客封面/首图 |
| `assets/prototype-user-workbench.png` | 第二次作业高保真原型（学工故事配图） |
| `assets/architecture.png` | 系统总体架构图（设计→实现配图） |
| `assets/progress-curve.png` | Alpha 实际进度曲线（44 SP 燃尽） |
| `assets/beta-study-report.png` | Beta “一句话学习报告”真实浏览器截图 |
| `assets/beta-plan-card.png` | Beta 可执行学习计划卡真实截图 |
| `assets/beta-test-output.png` | 实际 `npm test` 输出：40/40 通过 |
| `scripts/build_cover.mjs` | 重新生成封面（可选） |

完整提交包：`../release/第五次团队作业提交材料.zip`（即期末团队总结材料包）。最新源码/文档：`../release/zhixing-campus-agent-v1.1.0-beta.1.zip`。

## 二、发布前必须做的事

### 1. 先发布组员学期回顾（获取 URL）

1. 博客园新建 Markdown 随笔，标题：`邱启涵的学期回顾：从“写完”到“跑通、测过、说清”`；
2. 复制 `组员学期回顾_邱启涵.md` 正文（含顶部 5 行信息表）；
3. 发布，复制文章 URL（后面要填到团队总结中）。

> 作业要求“每个小组提交一个博客，并在小组提交的博客里面引用每个组员的学期回顾”。本组只有一名成员，单独发布并在团队总结中引用 + 摘录即可。若你不想单独发布，可将组员回顾正文放到团队总结的“四、组员学期回顾”章节，但建议按上面方式保留独立引用。

### 2. 发布期末团队总结（本次要提交的博客）

1. 博客园新建 Markdown 随笔，标题：**`落地——知行队2026秋软工实践团队总结`**；
2. 复制 `博客园随笔_团队总结.md` 正文；顶部 5 行信息表放在最前面；
3. 全文确认链接并按需替换：
   - GitHub / Pages 链接已按实际仓库 `https://github.com/QQH1115/zhixing-campus`、`https://QQH1115.github.io/zhixing-campus/...` 填好；
   - `请替换为组员学期回顾博客URL` → 第一步得到的组员回顾 URL（正文中有两处：组员回顾引用段与最终链接表）；
4. 上传以下 **7 张图**到博客园/图床，并把正文相对路径替换为公开 URL：

   | 正文相对路径 | 本地文件 |
   |---|---|
   | `assets/cover.png` | `fifth-team-assignment/assets/cover.png` |
   | `assets/prototype-user-workbench.png` | `fifth-team-assignment/assets/prototype-user-workbench.png` |
   | `assets/architecture.png` | `fifth-team-assignment/assets/architecture.png` |
   | `assets/progress-curve.png` | `fifth-team-assignment/assets/progress-curve.png` |
   | `assets/beta-study-report.png` | `fifth-team-assignment/assets/beta-study-report.png` |
   | `assets/beta-plan-card.png` | `fifth-team-assignment/assets/beta-plan-card.png` |
   | `assets/beta-test-output.png` | `fifth-team-assignment/assets/beta-test-output.png` |

5. 在博客园随笔编辑页**把 `cover.png` 设置为文章封面/首图**（不要用系统默认首图）；标题可按编辑页字段单独填写（如正文保留 H1 也可）；
6. 预览确认图片/表格/代码块显示正常，发布；
7. 把团队总结 URL 提交到 16791 作业页面。

标签建议：`软件工程`、`团队总结`、`学期回顾`、`知行`、`MCP`。

### 3. 更新 GitHub 仓库与最终交付

1. 用 `../release/zhixing-campus-agent-v1.1.0-beta.1.zip` 更新 GitHub 仓库 `main`，确认包含：`fifth-team-assignment/`、`fourth-team-assignment/`、`third-team-assignment/`、`second-team-assignment/`、`first-team-assignment/`、`src/`、`tests/`、`docs/`、`README.md`；
2. 若之前尚未创建 Beta Release：Tag `v1.1.0-beta.1`，标题 `v1.1.0-beta.1 — 知行 · 校园学习智能体 Beta`，描述用 `fourth-team-assignment/release-notes/v1.1.0-beta.1.md`，附件上传最新源码包；
3. 确认团队总结中的 GitHub/Release/说明文档链接都是真实可打开的（用无痕窗口点一遍）；
4. 最终版本说明已写在团队总结第 6 节；**本项目为本地单用户应用，没有公网常驻服务器**。如老师检查，按 README/总结里的 `npm install → npm start → http://127.0.0.1:3000` 本机运行即可。不要宣称不存在的公网地址。

## 三、发布前检查清单

- [ ] 作业页面状态未截止（写稿时显示 2026-12-27 23:59）；如已过截止，先确认老师是否接受补交。
- [ ] `组员学期回顾` 已单独发布，团队总结中两处组员链接已替换；
- [ ] 团队总结标题正确：`落地——知行队2026秋软工实践团队总结`；
- [ ] 7 张图已上传，正文相对路径全部替换；文章封面为 `cover.png`，非默认首图；
- [ ] GitHub / Pages 链接均指向实际仓库 `QQH1115/zhixing-campus`（含代码块里的 clone 地址）；
- [ ] GitHub 最新代码、文档、截图、README 已上传；
- [ ] 团队总结第 6.2 节命令真实可用：`npm install`、`npm start`、`http://127.0.0.1:3000`、`npm test`（40/40）；
- [ ] 团队总结末尾已给出 GitHub 仓库、Release、**部署方式与地址**（本地 `127.0.0.1:3000`）、系统/数据库设计 PDF 链接。

## 四、关于数据与如实说明

- **代码量**：约 7,900 行（`src/` 3,167 + `public/` 3,601 + `tests/` 1,013 + `scripts/` 164，含空行/注释、前端样式与测试）。这是仓库文本行统计，非严格 LOC 工具；若要写“有效代码行”，可自行用 cloc/SLOC 重新统计。
- **工时表**：个人智能体 12h、第一次团队 10h、第二次团队 24h、Alpha 38h、Beta 18h、期末总结 4h，合计 106h；实际周均约 7.6h（按 14 周）、预计 8h——**为按留存记录的个人估算，不是系统打卡**。如你记得真实时间不同，请直接修改 `博客园随笔_团队总结.md` 和 `组员学期回顾_邱启涵.md` 中对应表格。
- **一人小组**：没有队友、团队合影、现场编程照片、多人 code review；团队总结已如实写明，用作品截图、架构图、进度图、测试输出作为过程证据，不伪造照片或队友。
- **服务器**：本地单用户项目，无公网常驻部署；最终可运行地址是本机 `http://127.0.0.1:3000`。若课程检查要求公网可访问，需要你另行将 Node 应用部署到可写磁盘的服务器（并补鉴权/HTTPS/密钥管理），本项目不声称已做。
- **Vlog**：Alpha Vlog 是 TTS + 屏幕演示的补交成片，不是每天实拍；没有真人答辩现场照片。团队总结未拿它冒充现场合影。
- **Beta 补交时间**：Beta 增量实际验证于 2026-12-25，已在团队总结里程碑表中分开标注；不伪造到 Beta 截止日之前。
- **GitHub 贡献/Release**：真实提交与贡献记录需要你用本人账号完成，文件整理包不包含真实 Git 历史。

## 五、可选：重新生成封面

```powershell
cd zhixing-campus-agent
node fifth-team-assignment/scripts/build_cover.mjs
```

生成 `fifth-team-assignment/assets/cover.png`（1600×900），依赖 `playwright-core` 与本机 Edge。不改动其他交付物。
