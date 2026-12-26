# 第二次团队作业提交材料（知行队 · 一人小组）

对应作业：[第二次团队作业（原型设计+概要设计）](https://edu.cnblogs.com/campus/gdgy/Class56-Grade2024-CS/homework/16784)  
团队：知行队（一人小组）｜成员：邱启涵（3124005284）  
作业页面显示截止时间 **2026-11-22 23:59**、状态 **“已截止”**。本文件夹为按该作业要求整理的补交版材料，提交前请先确认老师是否接受补交。

## 一、交付物清单

| 文件/目录 | 用途 |
|---|---|
| `博客园随笔_第二次团队作业.md` | 最终博客正文：原型设计 40% + 概要设计 40% + 团队协作记录 20% + 交付链接 |
| `知行队_系统设计说明书.pdf` | **39 页**正式系统设计说明书（含架构、部署、用例、活动、状态、类图、时序、协作图与原型截图共 15 张图） |
| `知行队_数据库设计说明书.pdf` | **21 页**正式数据库设计说明书（含 ER 图、7 张表字典、ORM、DDL） |
| `知行队_系统设计说明书.docx` / `知行队_数据库设计说明书.docx` | 可编辑 Word 版本 |
| `docs/*.md` | 两份说明书的 Markdown 源（含 Mermaid 源图引用） |
| `prototype/index.html` | **高保真原型导航首页**（用户端 / 管理端入口） |
| `prototype/user/` | 可交互用户端原型（复用正式前端 + `mock-api.js` 纯前端模拟） |
| `prototype/admin/` | 可交互管理端原型（6 页运维中心） |
| `assets/prototype-*.png` | 原型截图（首页、用户端工作台/计划、管理端概览/模型/工具/日志） |
| `assets/usecase.png` `activity-task-plan.png` `class-diagram.png` `sequence-plan.png` `sequence-llm.png` `collaboration-llm.png` `deployment.png` `state-task.png` `er-diagram.png` `architecture.png` | 设计图（博客/说明书用） |
| `diagrams_src/*.mmd` | Mermaid 图源，可修改后重新渲染 |
| `scripts/` | `render-diagrams.mjs`、`capture-prototype.mjs`、`build_docx.py`，可复现图/截图/Word |

完整打包：`../release/第二次团队作业提交材料.zip`；含全部文件的最新源码包：`../release/zhixing-campus-agent-v1.0.0.zip`。

## 二、发布前必须做的 3 件事

### 1. 上传 GitHub 并启用原型在线链接

1. 使用 `../release/zhixing-campus-agent-v1.0.0.zip` 解压后上传到 GitHub 公共仓库（或覆盖之前上传的同名项目），确保仓库包含 `second-team-assignment/`；直接上传时不要遗漏 `prototype/`、`assets/` 和两份 PDF。
2. 仓库 → **Settings → Pages**：Source 选 `Deploy from a branch`，Branch 选 `main`，目录选 `/(root)`，Save。
3. 等 1–2 分钟，在**无痕窗口**打开：

   `https://QQH1115.github.io/zhixing-campus/second-team-assignment/prototype/index.html`

   应看到“知行 · 高保真交互原型”导航页；分别点击“进入用户端原型”“进入管理端原型”应可交互。
4. 若无法启用 GitHub Pages，可把 `prototype/` 文件夹拖到任意静态托管（Netlify Drop、Vercel、对象存储等），将得到的新网址替换博客中的“原型在线预览”链接。

> 实际 GitHub 仓库为 `https://github.com/QQH1115/zhixing-campus`（用户名 `QQH1115`、仓库名 `zhixing-campus`），博客/指南中的链接已按实际仓库更新。如以后改名或换用户名，再全文替换相应地址。

### 2. 替换博客中的占位地址与图片

打开 `博客园随笔_第二次团队作业.md`：

1. 确认全文 GitHub 链接均以 `https://github.com/QQH1115/zhixing-campus` 开头、Pages 链接为 `https://QQH1115.github.io/zhixing-campus/...`（已填好）；
2. 把以下 **12 张**图片上传到博客园或图床，再把正文对应相对路径替换为公开 URL：

   | 正文相对路径 | 本地文件 | 放置位置 |
   |---|---|---|
   | `assets/prototype-home.png` | `assets/prototype-home.png` | 文首原型导航 |
   | `assets/prototype-user-workbench.png` | `assets/prototype-user-workbench.png` | 用户端·添加任务 |
   | `assets/prototype-user-plan.png` | `assets/prototype-user-plan.png` | 用户端·学习计划卡 |
   | `assets/prototype-admin-overview.png` | `assets/prototype-admin-overview.png` | 管理端·运营概览 |
   | `assets/prototype-admin-model.png` | `assets/prototype-admin-model.png` | 管理端·模型与密钥 |
   | `assets/prototype-admin-tools.png` | `assets/prototype-admin-tools.png` | 管理端·MCP 工具 |
   | `assets/architecture.png` | `assets/architecture.png` | 总体架构 |
   | `assets/usecase.png` | `assets/usecase.png` | 用例图 |
   | `assets/class-diagram.png` | `assets/class-diagram.png` | 核心类图 |
   | `assets/sequence-llm.png` | `assets/sequence-llm.png` | LLM Function Calling 时序图 |
   | `assets/collaboration-llm.png` | `assets/collaboration-llm.png` | 对象协作图 |
   | `assets/er-diagram.png` | `assets/er-diagram.png` | 数据库 ER 图 |

   `assets/` 里其余图片（activity、sequence-plan、deployment、state、admin-logs、prototype-admin-logs 等）供说明书或可选展示使用，不必全部上传到博客。
3. 上传后可在博客园“预览”里检查 12 张图片、表格、关系图是否显示。

### 3. 发布博客并提交

1. 博客园新建 Markdown 随笔，标题：`知行队第二次团队作业——原型设计+概要设计`；
2. 复制 `博客园随笔_第二次团队作业.md` 正文（包含顶部 5 行信息表）；若标题已单独填写，可删除正文里的 `# 知行队第二次团队作业——原型设计+概要设计` 一行，保持信息表在最前面；
3. 标签建议：`软件工程`、`团队作业`、`原型设计`、`概要设计`、`MCP`、`智能体`；
4. 摘要建议：`知行队第二次团队作业：用户端+管理端高保真原型、系统设计与数据库设计说明书（含UML与ER图）、每周开发计划与分工。`；
5. 发布后复制随笔 URL，提交到第二次团队作业页面；该作业已截止，如入口关闭请联系老师确认补交方式。

## 三、本地预览（不发布也能看原型）

原型是纯静态页面。在仓库根目录（`zhixing-campus-agent`）打开终端，任选其一：

```powershell
# 方式 A：用 Python 自带静态服务器（Windows 已装 Python 时可用）
python -m http.server 8080
# 浏览器打开：http://127.0.0.1:8080/second-team-assignment/prototype/index.html

# 方式 B：用 Node 静态服务器（需网络安装 serve）
npx serve .
# 按终端提示的端口访问 /second-team-assignment/prototype/index.html
```

也可直接双击 `prototype/index.html` 用浏览器打开（页面会加载上级 `public/` 的样式与脚本，file:// 下 localStorage 可能被禁用，但不影响查看与交互）；推荐用本地静态服务器。

原型数据为内存模拟，刷新页面重置；不会修改正式应用 `data/zhixing.db`。用户端原型复用 `public/` 的样式与脚本，所以 `public/` 文件夹需保留在仓库根目录。

## 四、已验证内容（2026-12-25，Windows，Node 26.13，本机 Edge）

- `capture-prototype.mjs` 无头 Edge 实测：
  - 用户端添加任务回复正确，`taskItems=4`；计划卡 `planCards=1`；天气卡 `weatherCards=1`；番茄钟运行 `timerRunning=true`；
  - 管理端 6 页切换；工具开关 `13→12→13`；备份行 `4→5`；LOCAL 日志筛选 3 行；切到本地模式状态显示“未启用”；设置保存回显“称呼：小知”；
  - 3 个入口（导航/用户端/管理端）390×844 视口 `scrollWidth==clientWidth`，无横向溢出；浏览器控制台 **0 错误**。
- 系统 `npm test` 37 / 37 通过（与第一次作业相同的自动化测试，代码未破坏）。
- 两份 PDF 由 Word 经 LibreOffice 转换：System 39 页，Database 21 页，渲染抽查封面/目录/图/数据字典/DDL 正常。
- 说明：作业要求的“专用原型工具如 Axure 或 Modao”未实际使用（原型为可交互 HTML 高保真原型）；如果老师严格要求墨刀/Axure 文件，需要将原型录入/导入对应工具并替换博客的在线链接。此点已在博客与系统设计说明书中如实写明。

## 五、脚本复现（可选）

在 `zhixing-campus-agent` 目录下运行：

```powershell
# 1) 重建原型截图（启动内部静态服务器 + 无头 Edge）
node second-team-assignment/scripts/capture-prototype.mjs

# 2) 重新渲染 UML/ER 图（需要本机 Edge；mermaid 包通过 MERMAID_JS 指定）
#    临时安装：npm install --prefix ..\.diagram-tools mermaid@11
node second-team-assignment/scripts/render-diagrams.mjs

# 3) 重新生成 Word（之后用 Word/LibreOffice 导出 PDF）
$py = "C:\Users\QIU\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py second-team-assignment/scripts/build_docx.py --input second-team-assignment/docs/知行队_系统设计说明书.md --output second-team-assignment/知行队_系统设计说明书.docx --subtitle "系统设计说明书" --en "System Design Description"
& $py second-team-assignment/scripts/build_docx.py --input second-team-assignment/docs/知行队_数据库设计说明书.md --output second-team-assignment/知行队_数据库设计说明书.docx --subtitle "数据库设计说明书" --en "Database Design Description"
```

普通提交不需要运行这些脚本，使用已生成的 PDF/DOCX/PNG 即可。
