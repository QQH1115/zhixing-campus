# -*- coding: utf-8 -*-
"""生成《知行队 Alpha 冲刺 Vlog》：Pillow 幻灯片 + Windows 中文 TTS + ffmpeg。

用法：
  python build_vlog.py --ffmpeg <ffmpeg.exe> [--rate 1] [--skip-video]
输出：vlog/zhixing-alpha-sprint-vlog.mp4、vlog/分镜与旁白稿.md、vlog/poster.png、字幕 srt
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse, json, math, os, subprocess, sys, wave

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
VLOG = ROOT / "vlog"
WORK = VLOG / "_work"
SLIDES = WORK / "slides"
AUDIO = WORK / "audio"
SEGMENTS = WORK / "segments"
TTS_PS1 = Path(__file__).resolve().parent / "tts.ps1"
W, H = 1280, 720

FONT = r"C:\Windows\Fonts\msyh.ttc"
BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
SERIF = r"C:\Windows\Fonts\simsun.ttc"
INK = "#173f3d"; DEEP = "#0f3031"; PAPER = "#f7f3ea"; CARD = "#fffdf8"
ACCENT = "#e36a3d"; GOLD = "#d7a343"; TEAL = "#2b776a"; MUTED = "#6e7f7a"; LINE = "#dce6e0"
CREAM = "#fff8ec"


def font(size, bold=False, serif=False):
    return ImageFont.truetype(SERIF if serif else (BOLD if bold else FONT), size)


def wrapped_lines(draw, text, fnt, max_width):
    lines = []
    for para in str(text).split("\n"):
        cur = ""
        for ch in para:
            if draw.textlength(cur + ch, font=fnt) <= max_width or not cur:
                cur += ch
            else:
                lines.append(cur)
                cur = ch
        lines.append(cur)
    return lines


def draw_text(draw, xy, text, fnt, fill=INK, width=1000, gap=8, line_height=1.32):
    x, y = xy
    lh = fnt.size * line_height
    for line in wrapped_lines(draw, text, fnt, width):
        draw.text((x, y), line, font=fnt, fill=fill)
        y += lh + gap * 0
    return y


def round_card(draw, box, fill=CARD, outline=LINE, radius=24, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def add_image_fit(img, filename, box, outline=True):
    path = ASSETS / filename
    pic = Image.open(path).convert("RGB")
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    scale = min(bw / pic.width, bh / pic.height)
    nw, nh = int(pic.width * scale), int(pic.height * scale)
    pic = pic.resize((nw, nh), Image.LANCZOS)
    px, py = x0 + (bw - nw) // 2, y0 + (bh - nh) // 2
    if outline:
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((x0, y0, x1, y1), radius=18, fill="#fffdf8", outline=LINE, width=2)
    img.paste(pic, (px, py), pic if pic.mode == "RGBA" else None)
    return (px, py, px + nw, py + nh)


def base(light=True, page=1, total=10):
    bg = PAPER if light else DEEP
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 7), fill=ACCENT)
    if light:
        d.rounded_rectangle((58, 38, 80, 60), radius=7, fill=ACCENT)
        d.text((92, 38), "知行 · ALPHA SPRINT VLOG", font=font(14, True), fill=TEAL)
        d.text((58, 674), "知行队（一人小组）· 邱启涵 · 3124005284 · 2026.12", font=font(13), fill="#8c9d97")
        d.text((W - 120, 674), f"{page:02d} / {total:02d}", font=font(13), fill="#8c9d97")
    else:
        d.rounded_rectangle((64, 44, 92, 72), radius=8, fill=ACCENT)
        d.text((102, 48), "知行 · ALPHA SPRINT VLOG", font=font(14, True), fill="#e9ae78")
    return img, d


def title_block(d, title, subtitle=None, y=66, light=True):
    d.text((58, y + 22), title, font=font(39, True), fill=DEEP if light else CREAM)
    if subtitle:
        d.text((61, y + 80), subtitle, font=font(17), fill=MUTED if light else "#c6dad4")


def chip(d, x, y, label, fill="#e3f0eb", color=TEAL, size=14, padx=14, pady=7, radius=10):
    f = font(size, True)
    tw = d.textlength(label, font=f)
    d.rounded_rectangle((x, y, x + tw + padx * 2, y + size + pady * 2 + 2), radius=radius, fill=fill)
    d.text((x + padx, y + pady - 1), label, font=f, fill=color)
    return x + tw + padx * 2 + 10


SLIDES_DATA = [
    {"id": 1, "title": "知行队 · Alpha 冲刺 Vlog", "dark": True, "narration": "大家好，我是知行队的邱启涵。这是一人小组的 Alpha 冲刺 Vlog。十四天，我们要把知行校园学习智能体，从上一阶段的设计，推进到真正能运行、能验证的 Alpha 版本。"},
    {"id": 2, "title": "冲刺计划：先打通可运行闭环", "subtitle": "Sprint Goal · v1.0.0-alpha.1 ｜ 2026-11-23 至 2026-12-06", "narration": "冲刺从十一月二十三日到十二月六日，计划四十四个故事点。我们只承诺可运行闭环：十三个 MCP 工具、本地与云端双引擎、响应式前端，以及真实的测试证据；多用户、公网和推送等明确放在范围外。"},
    {"id": 3, "title": "分工与 14 天节奏：一人小组，100% 责任到人", "subtitle": "邱启涵 · 3124005284 ｜ 产品、架构、开发、测试、交付全部角色", "narration": "一人小组，全部工作由我承担，工作量百分之百。第一周打通 SQLite、时间解析、MCP 与工具骨架；第二周完成 LLM 循环、前端端到端测试、文档与发布。每天十分钟个人站会，只回答三个问题：昨天完成了什么，今天做什么，有什么阻塞。"},
    {"id": 4, "title": "实际进度曲线：核心闭环优先，D13 提前完成", "subtitle": "计划累计完成度 vs 实际累计完成度 · 按故事点折算", "narration": "这是实际进度曲线。橙色是实际累计完成度，绿色虚线是计划。从第四天到第十一天，实际进度多数时间领先计划；第七天我放慢一天做周复盘、修复排期问题；最终在第十三天达到百分之百，比十四天计划提前一天。"},
    {"id": 5, "title": "燃尽图：44 SP 如何走到 0", "subtitle": "D13（12/05）剩余 0 SP · D14 用于冲刺评审与文档收口", "narration": "燃尽图从四十四个故事点出发。第七天还剩二十三个点，第八天单日完成七个点，把高风险问题提前收敛；到第十三天剩余归零。整个过程不是靠最后赶工，而是核心闭环优先、测试前置，失败当天修。"},
    {"id": 6, "title": "开发过程与每日协作：把沟通写进日志", "subtitle": "每天 10 分钟个人站会：昨天完成 / 今天计划 / 阻塞 · 细节会后立即处理", "narration": "每天冲刺日志都记录完成、阻塞和下一步。一人小组没有队友对话素材，我用站会日志、设计决策记录、提交说明和测试证据替代多人沟通，让每个决定都能追溯。比如第四天修复下周一的解析；第五天遇到沙箱里 MCP 子进程无法启动，就用 InMemoryTransport 回退。"},
    {"id": 7, "title": "遇到问题，以及怎么解决", "subtitle": "四个真实缺陷/风险 → 四次代码修复 + 回归证据", "narration": "这是四个真实问题。第一，下周一被解析成本周一，我们用固定时钟回归测试解决；第二，学习计划时间块都从十九点开始，修复槽偏移并合并相邻任务；第三，MCP 子进程在沙箱报 EPERM，自动回退官方 InMemoryTransport；第四，LLM 执行工具后断连，保留 partialActions，不自动重试，避免重复写入。"},
    {"id": 8, "title": "产品演示：一句话到看板、到可执行计划", "subtitle": "用户端真实交互：添加任务后的回复/轨迹/看板同步 + 3 天学习计划卡", "narration": "产品演示分两步。左边，一句“明天下午三点前提交实验报告，优先级高”，知行解析标题、截止时间和优先级，调用 MCP 工具写入任务，回复、执行轨迹和右侧看板同步更新。右边，说“制定三天复习计划，每天两小时”，系统按截止时间和优先级生成时间块，合并连续任务，并给出计划卡。"},
    {"id": 9, "title": "部署与测试：让证据说话", "subtitle": "本地三步启动 · 37 项自动化测试 · 真实 stdio · 无头 Edge 端到端", "narration": "部署只要三步：npm install，npm start，打开本机三千端口。不配置 Key 也能用本地规划引擎；配置任意 OpenAI 兼容 Key 后可使用云端 Function Calling。测试三十七项全部通过；真实 stdio 验证十三个工具；无头 Edge 验证完整流程，控制台零错误，四个视口没有横向溢出。"},
    {"id": 10, "title": "知行合一，学以致用", "dark": True, "narration": "Alpha 还只是起点。下一步，我们会用真实的大模型 Key 做场景评测，补齐管理端和提醒能力，再考虑公网部署。十四天，我们最大的收获是：把每个假设交给可重复的测试。知行合一，学以致用。谢谢观看。"},
]


def render_slide(item):
    page = item["id"]
    dark = item.get("dark", False)
    img, d = base(light=not dark, page=page, total=len(SLIDES_DATA))
    if page == 1:
        # cover
        for (x, y, r, c) in [(1010, -140, 330, "#23524f"), (1120, 420, 260, "#23524f"), (-120, 560, 230, "#23524f")]:
            d.ellipse((x - r, y - r, x + r, y + r), outline=c, width=2)
        d.rounded_rectangle((0, 0, 14, H), fill=ACCENT)
        d.text((76, 140), "14 天，把“设计得完整”", font=font(25, True), fill="#e9ae78")
        d.text((74, 193), "推进到“能运行、能验证”", font=font(51, True), fill=CREAM)
        d.text((78, 282), "知行 · 校园学习智能体｜v1.0.0-alpha.1", font=font(27, True), fill="#ffffff")
        d.text((80, 342), "一个既“能说”也会“做”的校园学习智能体", font=font(19), fill="#d4e2dc")
        d.text((80, 380), "MCP 工具执行 · 本地/LLM 双引擎 · 学习计划自动排期", font=font(19), fill="#d4e2dc")
        for i, (num, lab) in enumerate([("44/44", "故事点完成"), ("13", "MCP 工具"), ("37/37", "测试通过")]):
            x = 834 + i * 140
            round_card(d, (x, 140, x + 122, 272), fill="#1d4c49", outline="#3c6b66", radius=20)
            d.text((x + 61 - d.textlength(num, font=font(26, True)) / 2, 170), num, font=font(26, True), fill="#f1b27c" if i != 2 else ACCENT)
            d.text((x + 61 - d.textlength(lab, font=font(12)) / 2, 224), lab, font=font(12), fill="#c7dad3")
        d.text((80, 636), "知行队（一人小组）｜邱启涵 · 3124005284｜2026.12", font=font(17), fill="#c9d8d3")
        d.text((78, 588), "团队第三次作业 · Alpha 冲刺答辩", font=font(16), fill="#e9ae78")
        return img
    if page == 10:
        for (x, y, r, c) in [(1080, -100, 300, "#23524f"), (1190, 520, 220, "#23524f")]:
            d.ellipse((x - r, y - r, x + r, y + r), outline=c, width=2)
        d.text((80, 112), "“把每个假设交给可重复的测试。”", font=font(37, True), fill=CREAM)
        round_card(d, (80, 230, 830, 480), fill="#1d4c49", outline="#3c6b66", radius=26)
        d.text((108, 252), "成员过程体会 · 邱启涵（3124005284）", font=font(17, True), fill="#e9ae78")
        draw_text(d, (108, 300), "真正让项目从“设计得像”变成“跑得通”的，不是再加一个页面，而是把每个假设交给测试。十分钟站会、每个修复对应一条回归证据、每次失败如实告诉用户——这就是知行合一，学以致用。", font(23), fill="#edf4ef", width=680)
        d.text((924, 272), "知行合一", font=font(51, True, serif=True), fill=ACCENT)
        d.text((924, 352), "学以致用", font=font(51, True, serif=True), fill=ACCENT)
        d.text((956, 496), "谢谢观看 · 欢迎提问", font=font(21, True), fill=CREAM)
        d.text((972, 540), "知行队（一人小组）·邱启涵", font=font(15), fill="#b5c7c0")
        d.text((80, 566), "GitHub 仓库 / 冲刺计划 / 冲刺总结 / Vlog 链接详见博客", font=font(17), fill="#c9dcd5")
        d.text((80, 602), "Release：v1.0.0-alpha.1", font=font(17), fill="#e9ae78")
        return img
    title_block(d, item["title"], item.get("subtitle"))
    if page == 2:
        round_card(d, (58, 182, 724, 336), fill=DEEP, outline=DEEP, radius=26)
        d.text((88, 204), "SPRINT GOAL", font=font(15, True), fill="#e9ae78")
        draw_text(d, (88, 244), "交付 v1.0.0-alpha.1：不配 API Key 也能完成核心场景；\n每个“能说”都有“会做”的证据。", font(25, True), fill=CREAM, width=610)
        for i, (n, lab) in enumerate([("14 天", "冲刺周期"), ("44 SP", "Sprint Backlog"), ("13 个", "MCP 工具"), ("37 项", "自动化测试")]):
            x = 58 + i * 187
            round_card(d, (x, 358, x + 174, 474), radius=18)
            d.text((x + 18, 372), n, font=font(28, True), fill=ACCENT)
            d.text((x + 19, 424), lab, font=font(13), fill=MUTED)
        d.text((58, 510), "范围内（Alpha 承诺）", font=font(17, True), fill=TEAL)
        x = 58
        for lab in ["13 个 MCP 工具", "本地 + LLM 双引擎", "SQLite 7 表", "响应式用户端", "测试 + Vlog + PPT"]:
            x = chip(d, x, 550, lab, size=15)
        d.text((58, 616), "范围外：多用户/公网 · 管理端真实接入 · 系统推送 · 课表导入 · 笔记编辑删除 · 真实 LLM 质量评测", font=font(15), fill=MUTED)
    elif page == 3:
        round_card(d, (58, 188, 728, 630), radius=24)
        d.text((86, 208), "一人小组 · 工作量 100%", font=font(23, True), fill=DEEP)
        rows = [("计划与项目管理", "10%"), ("数据与 MCP", "25%"), ("本地规划 / LLM", "25%"), ("前端与交互", "20%"), ("测试与交付", "20%")]
        for i, (lab, pct) in enumerate(rows):
            y = 256 + i * 66
            d.rounded_rectangle((86, y, 700, y + 54), radius=11, fill="#f1f6f3")
            d.text((104, y + 12), lab, font=font(19, True), fill=INK)
            d.text((602, y + 11), pct, font=font(22, True), fill=ACCENT)
        round_card(d, (756, 188, 1222, 630), radius=24)
        d.text((784, 208), "W1 · 11/23–11/29｜打通骨架", font=font(22, True), fill=DEEP)
        for i, t in enumerate(["D1–D3：Sprint 基线、SQLite Store", "D4–D6：时间解析、MCP stdio、13 工具", "D7：周复盘 + 排期修复"]):
            d.text((790, 257 + i * 42), "●  " + t, font=font(18), fill=INK)
        d.text((784, 404), "W2 · 11/30–12/06｜可运行 Alpha", font=font(22, True), fill=DEEP)
        for i, t in enumerate(["D8–D10：LLM 循环、失败策略、扩展能力", "D11–D12：前端联动、无头 Edge E2E、37 测试", "D13–D14：文档/Vlog/PPT、Release、评审"]):
            d.text((790, 453 + i * 42), "●  " + t, font=font(18), fill=INK)
    elif page == 4:
        add_image_fit(img, "progress-curve.png", (58, 180, 920, 590))
        round_card(d, (944, 180, 1222, 338), fill=DEEP, outline=DEEP, radius=22)
        d.text((968, 200), "D13 · 100%", font=font(37, True), fill="#f1b27c")
        d.text((970, 262), "比 14 天计划提前 1 天", font=font(17), fill="#c9dcd5")
        round_card(d, (944, 354, 1222, 590), radius=22)
        d.text((968, 374), "曲线告诉我们的两件事", font=font(18, True), fill=TEAL)
        draw_text(d, (968, 416), "D4–D11 多数时间领先理想线；\nD7 放慢 1 SP，是为了暴露并修复排期问题。", font(17), fill=INK, width=232, line_height=1.45)
        d.text((968, 526), "不是赶工，是证据前置。", font=font(17, True), fill=ACCENT)
    elif page == 5:
        add_image_fit(img, "burndown-chart.png", (58, 180, 920, 590))
        for i, (day, val, desc) in enumerate([("D7", "23 SP", "周复盘，仅燃尽 1 SP"), ("D8", "16 SP", "单日完成 7 SP"), ("D13", "0 SP", "44 SP 全部 Done")]):
            y = 180 + i * 108
            round_card(d, (944, y, 1222, y + 95), radius=18)
            d.text((964, y + 18), day, font=font(20, True), fill=TEAL if i != 1 else ACCENT)
            d.text((1032, y + 12), val, font=font(26, True), fill=DEEP)
            d.text((965, y + 58), desc, font=font(14), fill=MUTED)
        round_card(d, (944, 514, 1222, 590), fill=DEEP, outline=DEEP, radius=18)
        d.text((966, 532), "Sprint Review", font=font(14, True), fill="#e9ae78")
        d.text((966, 555), "44 / 44 SP · 100%", font=font(20, True), fill=CREAM)
    elif page == 6:
        phases = [("D1–D3", "基线与持久化", ["冻结范围与 DoD", "SQLite 7 表/会话/偏好", "测试不污染正式库"], TEAL),
                  ("D4–D7", "时间解析 + MCP", ["“下周一”回归测试", "MCP stdio / EPERM 回退", "周复盘；修时间槽重复"], GOLD),
                  ("D8–D10", "双引擎 + 扩展", ["LLM 两轮 Function Calling", "失败回退/不重复副作用", "排期收口；多工具联调"], ACCENT),
                  ("D11–D14", "前端 + 发布", ["无头 Edge E2E；37/37 测试", "4 视口无溢出；0 错误", "文档、Release、Vlog、PPT"], TEAL)]
        for i, (day, title, items, col) in enumerate(phases):
            x = 58 + i * 296
            round_card(d, (x, 190, x + 274, 470), radius=22)
            d.rectangle((x, 190, x + 274, 198), fill=col)
            d.text((x + 20, 212), day, font=font(26, True), fill=col)
            d.text((x + 20, 256), title, font=font(19, True), fill=DEEP)
            for j, it in enumerate(items):
                d.text((x + 20, 304 + j * 46), "● " + it, font=font(14.5), fill=INK)
        round_card(d, (58, 500, 1222, 636), fill=DEEP, outline=DEEP, radius=20)
        d.text((84, 518), "一人小组的协作方式：每日 10 分钟个人站会 → 日志记录 → 细节会后立即处理 → 测试/文档留痕", font=font(18, True), fill=CREAM)
        d.text((84, 560), "没有队友对话素材，用站会日志、ADR 决策记录、提交说明和测试证据，替代多人沟通，让每个决定都能追溯。", font=font(16), fill="#c9dcd5")
    elif page == 7:
        cards = [("01", "“下周一”解析错", "保留周前缀；清理量词/标签；固定时钟回归", "6 项日历测试", TEAL),
                 ("02", "时间块都从 19:00 开始", "槽偏移累加 b×blockMinutes；相邻同任务合并", "4 项排期测试", GOLD),
                 ("03", "MCP 子进程 spawn EPERM", "自动回退官方 InMemoryTransport，协议完整", "真实 stdio fallback=false", ACCENT),
                 ("04", "LLM 执行工具后断连重复写入", "保留 partialActions；有副作用不回退、不重试", "LLM 模拟 3 项测试", TEAL)]
        for i, (num, title, fix, evid, col) in enumerate(cards):
            x = 58 + (i % 2) * 592
            y = 188 + (i // 2) * 226
            round_card(d, (x, y, x + 570, y + 202), radius=22)
            d.ellipse((x + 20, y + 20, x + 68, y + 68), fill=col)
            d.text((x + 30, y + 26), num, font=font(22, True), fill=WHITE if False else "#ffffff")
            d.text((x + 86, y + 22), title, font=font(21, True), fill=DEEP)
            draw_text(d, (x + 88, y + 72), fix, font(17), fill=INK, width=448)
            d.rounded_rectangle((x + 88, y + 148, x + 534, y + 184), radius=10, fill="#e3f0eb" if col != GOLD else "#fbf1d9")
            d.text((x + 104, y + 154), evid, font=font(15, True), fill=TEAL if col != GOLD else "#8a641f")
    elif page == 8:
        add_image_fit(img, "prototype-user-workbench.png", (58, 184, 628, 607))
        add_image_fit(img, "prototype-user-plan.png", (652, 184, 1222, 607))
        d.text((64, 624), "① 标题 / 截止 / 高优先级正确解析 · 轨迹 · 看板同步", font=font(16, True), fill=TEAL)
        d.text((658, 624), "② 3 天复习计划卡：19:00–20:30 报告，20:30–21:00 线代", font=font(16, True), fill=TEAL)
    elif page == 9:
        round_card(d, (58, 188, 510, 630), radius=24)
        d.text((84, 208), "测试与验证证据", font=font(23, True), fill=DEEP)
        for i, (num, lab) in enumerate([("37/37", "自动化测试全部通过"), ("13", "真实 stdio · MCP 工具"), ("0", "无头 Edge 控制台错误"), ("4/4", "1440/1024/820/390 视口无横向溢出")]):
            y = 262 + i * 82
            d.text((86, y), num, font=font(31, True), fill=ACCENT if i % 2 == 0 else TEAL)
            d.text((210, y + 8), lab, font=font(17, True), fill=INK)
        round_card(d, (536, 188, 1222, 630), radius=24)
        d.text((562, 208), "部署：本地三步启动", font=font(23, True), fill=DEEP)
        steps = [("①", "npm install", "安装 MCP SDK、Zod 与开发依赖"), ("②", "npm start", "启动 Node HTTP + MCP Server，默认 127.0.0.1:3000"), ("③", "打开浏览器", "不配 Key 用本地规划引擎；.env 可启用云端 LLM"), ("④", "npm test", "37 项自动化测试；原型由静态服务器 / GitHub Pages 预览")]
        for i, (n, cmd, desc) in enumerate(steps):
            y = 264 + i * 82
            d.ellipse((564, y, 602, y + 38), fill=TEAL)
            d.text((572, y + 5), n, font=font(20, True), fill="#ffffff")
            d.text((620, y - 1), cmd, font=font(23, True), fill=ACCENT_DEEP if False else ACCENT)
            d.text((620, y + 34), desc, font=font(15.5), fill=MUTED)
        d.text((562, 600), "原型在线预览：GitHub Pages → second-team-assignment/prototype/", font=font(15), fill=TEAL)
    return img


def tts(text, out_wav, rate):
    txt = WORK / f"{out_wav.stem}.txt"
    txt.write_text(text, encoding="utf-8")
    cmd = ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(TTS_PS1), str(txt), str(out_wav), str(rate)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def wav_duration(path):
    with wave.open(str(path), "rb") as w:
        return w.getnframes() / w.getframerate()


def fmt_time(sec):
    h = int(sec // 3600); m = int(sec % 3600 // 60); s = int(sec % 60); ms = int(round((sec - int(sec)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ffmpeg", required=False, default=os.environ.get("FFMPEG", "ffmpeg"))
    ap.add_argument("--rate", type=int, default=1)
    ap.add_argument("--skip-video", action="store_true")
    args = ap.parse_args()
    for d in (VLOG, WORK, SLIDES, AUDIO, SEGMENTS):
        d.mkdir(parents=True, exist_ok=True)
    # 1) slides
    for item in SLIDES_DATA:
        im = render_slide(item)
        im.save(SLIDES / f"slide{item['id']:02d}.png", optimize=True)
    # 2) TTS
    durations = []
    for item in SLIDES_DATA:
        wav = AUDIO / f"slide{item['id']:02d}.wav"
        tts(item["narration"], wav, args.rate)
        dur = wav_duration(wav)
        durations.append(dur)
        print(f"slide {item['id']:02d}: audio {dur:.2f}s, chars {len(item['narration'])}")
    total_audio = sum(durations)
    pad = 0.6
    total_video = total_audio + pad * len(durations)
    print(f"TOTAL audio={total_audio:.2f}s  video with paddings={total_video:.2f}s  target=180s")
    # 3) script md + srt
    md = ["# 知行队 Alpha 冲刺 Vlog · 分镜与旁白稿", "", "> 目标时长：约 3 分钟（实际见文末统计）｜旁白：Windows 中文语音 Huihui（TTS）｜成片：`zhixing-alpha-sprint-vlog.mp4`", "", "| 镜头 | 标题 | 旁白 |", "|---|---|---|"]
    srt = []
    t = 0.0
    for i, (item, dur) in enumerate(zip(SLIDES_DATA, durations), 1):
        md.append(f"| {i:02d} | {item['title']} | {item['narration']} |")
        start = t; end = t + dur + pad
        srt.append(f"{i}\n{fmt_time(start)} --> {fmt_time(end)}\n{item['narration']}\n")
        t = end
    md += ["", f"统计：旁白共 {sum(len(x['narration']) for x in SLIDES_DATA)} 字，旁白总时长 {total_audio:.2f} 秒；加片尾停顿后成片约 {total_video:.1f} 秒（TTS 语速参数 Rate={args.rate}）。", "", "说明：视频素材为项目真实截图、测试结果与补交版冲刺日志；没有真实每日拍摄素材/队友对话素材（一人小组），以屏幕演示 + 旁白呈现，不伪造人脸/会议记录。"]
    (VLOG / "分镜与旁白稿.md").write_text("\n".join(md), encoding="utf-8")
    (VLOG / "zhixing-alpha-sprint-vlog.srt").write_text("\n".join(srt), encoding="utf-8")
    Image.open(SLIDES / "slide01.png").save(VLOG / "poster.png", optimize=True)
    if args.skip_video:
        return
    # 4) per-slide segments and concat
    seg_paths = []
    for i, dur in enumerate(durations, 1):
        out = SEGMENTS / f"seg{i:02d}.mp4"
        extra = dur + pad
        cmd = [args.ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-framerate", "25", "-i", str(SLIDES / f"slide{i:02d}.png"),
               "-i", str(AUDIO / f"slide{i:02d}.wav"), "-filter_complex",
               f"[0:v]fade=t=in:st=0:d=0.25,fade=t=out:st={max(0, extra-0.3):.2f}:d=0.3[v];[1:a]apad=pad_dur={pad}[a]",
               "-map", "[v]", "-map", "[a]", "-t", f"{extra:.2f}", "-r", "25", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
               "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", str(out)]
        subprocess.run(cmd, check=True)
        seg_paths.append(out)
    concat_file = WORK / "concat.txt"
    concat_file.write_text("\n".join(f"file '{p.as_posix()}'" for p in seg_paths), encoding="utf-8")
    final = VLOG / "zhixing-alpha-sprint-vlog.mp4"
    subprocess.run([args.ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(concat_file),
                    "-c", "copy", "-movflags", "+faststart", str(final)], check=True)
    print("FINAL", final, final.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
