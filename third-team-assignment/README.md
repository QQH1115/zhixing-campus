# 第三次团队作业提交材料（知行队 · 一人小组｜Alpha 冲刺）

对应作业：[团队第三次作业—alpha冲刺](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16787)  
冲刺周期：2026-11-23 至 2026-12-06（14 天）  
团队：知行队（一人小组）｜成员：邱启涵（3124005284）  
**注意**：作业页面显示截止时间 2026-12-06 23:59、状态“已截止”。本文件夹为按作业要求整理的补交版，请先确认老师是否允许补交。

## 一、交付物清单

| 文件 | 用途 |
|---|---|
| `博客园随笔_冲刺计划.md` | 冲刺计划博客终稿：之前工作反思与改进、44 SP Backlog、14 天安排、成员实际承担工作与工作量 |
| `博客园随笔_冲刺总结.md` | **本次作业须提交的冲刺总结**；标题 `知行队-冲刺总结`；含是否实现改进、亮点/不足、计划链接、成员体会、工作量比例、GitHub 链接、Vlog/PPT/Release 链接 |
| `docs/alpha冲刺计划书.md` | 详细冲刺计划（含风险、DoD、变更管理等） |
| `docs/alpha冲刺日志.md` | 14 天每日站会/冲刺日志（D1–D14）与 44 SP 燃尽原始数据 |
| `知行队-alpha冲刺答辩.pptx` | **12 页答辩 PPT**（16:9），含：分工与预期计划、实际进度曲线、燃尽图、问题与解决、实际架构/技术栈/部署、测试安排与评述、成员体会；**每页附演讲者备注与建议用时** |
| `vlog/zhixing-alpha-sprint-vlog.mp4` | **3 分钟 Alpha 冲刺 Vlog**（实际 3:00.54，1280×720，H.264 + AAC，Windows 中文 TTS 旁白；含海报/字幕/分镜稿） |
| `vlog/分镜与旁白稿.md` | 10 个镜头分镜、逐字旁白、时长统计 |
| `vlog/zhixing-alpha-sprint-vlog.srt` | 字幕文件（可选在播放器加载） |
| `vlog/poster.png` | Vlog 封面 |
| `assets/progress-curve.png` `assets/burndown-chart.png` | 实际进度曲线 / 燃尽图（PPT、总结博客使用） |
| `assets/prototype-*.png` `architecture.png` `usecase.png` `logo.png` | 产品截图与设计素材 |
| `release-notes/v1.0.0-alpha.1.md` | GitHub Release `v1.0.0-alpha.1` 的说明正文（直接粘贴到 Release 描述） |
| `scripts/` | 图表、PPT、Vlog 的可复现生成脚本 |

完整提交包：`../release/第三次团队作业提交材料.zip`；含全部内容的最新源码包：`../release/zhixing-campus-agent-v1.0.0-alpha.1.zip`。

## 二、发布前必须完成的事项

### 1. 上传仓库并替换占位符

1. 用最新源码包 `../release/zhixing-campus-agent-v1.0.0-alpha.1.zip` 解压后更新/上传到 GitHub 公共仓库（或把整个 `zhixing-campus-agent` 覆盖到 `main`），确认仓库中有：

   `third-team-assignment/`（含 PPT、Vlog、日志、脚本、README）

   以及之前已上传的 `second-team-assignment/`、`first-team-assignment/`。
2. 核对链接：
   - 仓库/Pages/Vlog/PPT/Release 链接已按实际 `QQH1115/zhixing-campus` 与 `QQH1115.github.io/zhixing-campus/...` 填好；
   - 冲刺总结正文和表格中有 2 处 `请替换为已发布的冲刺计划博客URL`（顶部“冲刺计划链接”和文末“冲刺计划博客”行），都要替换为真实计划博客链接；替换时请保留链接标题“点击查看《知行队-alpha冲刺计划》”。

### 2. 发布两篇博客（本次作业只需提交冲刺总结）

**第一步：发布冲刺计划**

1. 新建博客园 Markdown 随笔，标题 `知行队-alpha冲刺计划`；
2. 复制 `博客园随笔_冲刺计划.md` 正文；顶部 5 行信息表放最前面；
3. 该篇**没有必传图片**；发布后复制 URL，填入冲刺总结中所有冲刺计划占位链接；
4. 标签建议：`软件工程`、`Alpha冲刺`、`冲刺计划`、`MCP`、`智能体`。

**第二步：发布冲刺总结**

1. 新建博客园 Markdown 随笔，标题必须为 **`知行队-冲刺总结`**（团队名称-冲刺总结）；
2. 复制 `博客园随笔_冲刺总结.md` 正文；把顶部 5 行信息表放在最前面；
3. 把以下 **2 张图**上传到博客园/图床，替换正文相对路径：

   | 正文相对路径 | 本地文件 |
   |---|---|
   | `assets/progress-curve.png` | `third-team-assignment/assets/progress-curve.png` |
   | `assets/burndown-chart.png` | `third-team-assignment/assets/burndown-chart.png` |

4. 确认“冲刺计划链接”已填入第一步得到的真实 URL；
5. 发布后把随笔 URL 提交到第三次团队作业页面。**作业只须提交冲刺总结这一篇**，冲刺计划和 Vlog 作为总结的附件/链接。

> 小提示：`知行队-alpha冲刺答辩.pptx` 第 12 页底部已按实际仓库填为 `github.com/QQH1115/zhixing-campus`（已重生成版）；如你改用户名，可在 PowerPoint 中再编辑。

### 3. 创建 GitHub Release `v1.0.0-alpha.1`

1. 在 GitHub 仓库右侧 **Releases → Draft a new release**；
2. Tag：`v1.0.0-alpha.1`，Target：`main`；Title：`v1.0.0-alpha.1 — 知行 · 校园学习智能体 Alpha`；
3. 把 `release-notes/v1.0.0-alpha.1.md` 正文粘贴到描述；
4. 上传 `../release/zhixing-campus-agent-v1.0.0-alpha.1.zip` 作为 Assets（可选但推荐）；
5. Publish release；确认总结中的 Release 链接为 `https://github.com/QQH1115/zhixing-campus/releases/tag/v1.0.0-alpha.1`。

> 若 GitHub 无 Release 权限/无法创建，至少要把 `release-notes/v1.0.0-alpha.1.md` 和源码包放到仓库中，并在总结中如实说明。

### 4. Vlog 和 PPT 的链接

- 仓库已经包含 `third-team-assignment/vlog/zhixing-alpha-sprint-vlog.mp4` 与 `third-team-assignment/知行队-alpha冲刺答辩.pptx`；上传后总结中的 GitHub 链接即可访问/下载（MP4 约 3.2 MB，远低于 GitHub 100 MB 单文件限制，GitHub blob 页面通常可直接播放；如不能播放，可用 `?raw=true` 或上传到 Bilibili 等平台后替换链接）。
- **答辩 PPT 必须放入大作业 GitHub 仓库**（已在 third-team-assignment 中）；若老师同时要求 PDF 版本，可用 PowerPoint 另存为 PDF。
- Vlog 发布到 Bilibili/云盘时，标题建议：`知行队 Alpha 冲刺 Vlog｜14天，从设计到可运行`。

### 5. 模板占位符与贡献记录

- 本提交包是整理后的文件，不包含真实 Git 历史；上传 GitHub 后请保留真实 commit 记录，**不要伪造 GitHub 贡献图/提交记录**。作业要求每位成员都有 GitHub 贡献记录——本组只有邱启涵，请确认你的 GitHub 账号有实际提交记录（若用网页上传，GitHub 可能不显示 contribution，需要用 git 命令行以你的账号提交）。
- 建议上传后用 GitHub **Projects** 建立 `Alpha 冲刺` 看板（To do / In progress / Done），把 W1–W5 或 D1–D14 项目录入 Issues；这属于后续加分实践，本次未实际创建。

## 三、交付物是否已验证

| 项目 | 状态 / 证据（2026-12-25 整理与验证） |
|---|---|
| 自动化测试 | 原系统 `npm test` **37 / 37 通过**（日历 6、排期 4、MCP 7、本地 Agent 11、LLM 模拟 3、HTTP 6） |
| 真实 stdio MCP | 13 工具、`fallback used:false`、`add_task/list_tasks` 往返（前期已验证） |
| 无头 Edge 用户端 E2E | 添加任务/计划/笔记/天气/番茄钟、控制台 0 错误、4 视口无横向溢出（前期已验证） |
| PPT | 12 页已生成并逐页渲染检查：封面、表格、图、截图无溢出，备注含建议用时 |
| Vlog | **180.54 秒**，1280×720，25fps，H.264/AAC，有中文旁白与音轨；抽取 4 个时间点画面检查，10 个镜头均有声音 |
| 图表 | `build_charts.py` 生成 1400×800 PNG，PPT/博客复用 |
| 博客 | 两篇 Markdown 已写；占位链接/图片路径清单见上 |

> 重要且如实说明（视频/日志的限制）：
> - 冲刺日志、进度曲线、燃尽图是**按已完成工作包整理的补交版**，用于呈现冲刺计划与结果，不代表真实逐日拍摄记录；如你保留有真实日期/记录，请以真实为准调整。
> - 本次 Vlog 是**屏幕演示 + Windows 合成中文语音（TTS）的 3 分钟视频**，不是每天用摄像机拍摄的真人 vlog，也没有队友对话影像（一人小组）。作业要求“每天拍摄的视频整合、与队友交流过程”——如果你所在组/老师严格要求真人出镜或原始素材，请在答辩前录制真人讲解并替换成片。我们不伪造队友对话、会议照片或人脸。
> - Alpha 冲刺“实际”日期为 2026-11-23 至 2026-12-06（按作业截止倒推 14 天）；本补交整理于 2026-12-25。如老师需要核对时间线，请如实说明。

## 四、本地预览与复现

在 `zhixing-campus-agent` 根目录：

```powershell
# 启动项目（用户端）
npm install
npm start
# 浏览器打开 http://127.0.0.1:3000

# 重新生成进度/燃尽图
& "C:\Users\QIU\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" third-team-assignment/scripts/build_charts.py

# 重新生成答辩 PPT
& "C:\Users\QIU\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" third-team-assignment/scripts/build_ppt.py

# 重新生成 Vlog（需 ffmpeg；Rate=4 时总长约 180.4 秒；TTS 需 Windows 中文 Huihui 声音）
& "C:\Users\QIU\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" third-team-assignment/scripts/build_vlog.py --rate 4 --ffmpeg <ffmpeg.exe路径>
```

直接用 PowerPoint 打开 `知行队-alpha冲刺答辩.pptx`，播放时可在“演讲者视图”查看每页备注的建议用时（合计约 6 分 40 秒，留 20 秒切换，控制在 7 分钟）。

## 五、答辩流程备忘（作业页面）

- PPT 演讲 + 作品演示共 7 分钟（现场总分 100 分：PPT 质量 20、演讲 10、项目功能完成度 35、UI 交互体验 25、Vlog 10）；
- 建议顺序：PPT 1–9 页约 5 分钟 → 第 10 页产品演示约 1 分钟 → 第 11–12 页 1 分钟；Vlog 3 分钟单独播放；总时长 ≤ 10 分钟；
- 演示前预先启动 `npm start` 并打开 `http://127.0.0.1:3000`，确认网络/天气调用可用；无网时核心功能仍可用（天气会提示失败）；
- Vlog 单独放在最后播放，提前用本地播放器打开 `vlog/zhixing-alpha-sprint-vlog.mp4`，避免现场找文件。
