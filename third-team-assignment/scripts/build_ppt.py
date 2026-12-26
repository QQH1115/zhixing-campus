# -*- coding: utf-8 -*-
"""生成《知行队-alpha冲刺答辩.pptx》（16:9，12 页，含演讲者备注）。"""
from pathlib import Path
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
OUT = ROOT / "知行队-alpha冲刺答辩.pptx"

INK = RGBColor(0x17, 0x3F, 0x3D)
DEEP = RGBColor(0x0F, 0x30, 0x31)
PAPER = RGBColor(0xF7, 0xF3, 0xEA)
CARD = RGBColor(0xFF, 0xFD, 0xF8)
ACCENT = RGBColor(0xE3, 0x6A, 0x3D)
ACCENT_DEEP = RGBColor(0xC9, 0x54, 0x2C)
GOLD = RGBColor(0xD7, 0xA3, 0x43)
TEAL = RGBColor(0x2B, 0x77, 0x6A)
MUTED = RGBColor(0x6E, 0x7F, 0x7A)
LINE = RGBColor(0xDD, 0xE5, 0xDF)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
CREAM = RGBColor(0xFF, 0xF8, 0xEC)
FONT = "Microsoft YaHei"
SERIF = "STZhongsong"

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]


def rgb(hexstr):
    return RGBColor.from_string(hexstr)


def set_bg(slide, color):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def shape(slide, kind, x, y, w, h, fill=None, line=None, line_width=1.0, radius=True):
    s = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid(); s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line; s.line.width = Pt(line_width)
    if s.has_text_frame:
        s.text_frame.text = ""
    try:
        s.shadow.inherit = False
    except Exception:
        pass
    return s


def rect(slide, x, y, w, h, fill, line=None, line_width=1.0):
    return shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h, fill=fill, line=line, line_width=line_width)


def text(slide, x, y, w, h, content, size=18, color=INK, bold=False, align=PP_ALIGN.LEFT,
         font=FONT, anchor=MSO_ANCHOR.TOP, line_spacing=1.08, margin=0, italic=False):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = anchor
    lines = str(content).split("\n")
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        p.space_after = Pt(0)
        p.space_before = Pt(0)
        run = p.add_run()
        run.text = line
        run.font.name = font
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
        # 明确东亚字体
        rPr = run._r.get_or_add_rPr()
        ea = rPr.find("{http://schemas.openxmlformats.org/drawingml/2006/main}ea")
        if ea is None:
            from pptx.oxml.ns import qn
            ea = rPr.makeelement(qn("a:ea"), {})
            rPr.append(ea)
        ea.set("typeface", font)
    return box


def bullets(slide, x, y, w, h, items, size=14, color=INK, bullet_color=ACCENT, spacing=1.18, gap=6):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame; tf.clear(); tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = spacing
        p.space_after = Pt(gap)
        # bullet marker
        r = p.add_run(); r.text = "●  "; r.font.name = FONT; r.font.size = Pt(max(6, size - 6)); r.font.color.rgb = bullet_color
        rPr = r._r.get_or_add_rPr(); ea = rPr.makeelement("{http://schemas.openxmlformats.org/drawingml/2006/main}ea", {}); rPr.append(ea); ea.set("typeface", FONT)
        # support **bold** prefixes
        segs = item.split("**")
        for j, seg in enumerate(segs):
            rr = p.add_run(); rr.text = seg; rr.font.name = FONT; rr.font.size = Pt(size); rr.font.bold = (j % 2 == 1); rr.font.color.rgb = color
            rPr = rr._r.get_or_add_rPr(); ea = rPr.makeelement("{http://schemas.openxmlformats.org/drawingml/2006/main}ea", {}); rPr.append(ea); ea.set("typeface", FONT)
    return box


def pic(slide, filename, x, y, w, h, card=True):
    path = ASSETS / filename if not Path(filename).is_absolute() else Path(filename)
    iw, ih = Image.open(path).size
    scale = min(w / iw, h / ih)
    pw, ph = iw * scale, ih * scale
    px, py = x + (w - pw) / 2, y + (h - ph) / 2
    if card:
        rect(slide, x, y, w, h, WHITE, LINE, 0.75)
    return slide.shapes.add_picture(str(path), Inches(px), Inches(py), width=Inches(pw), height=Inches(ph))


def header(slide, kicker, title, subtitle=None, dark=False):
    c_text = CREAM if dark else DEEP
    c_muted = rgb("B5C7C0") if dark else MUTED
    c_teal = rgb("E9AE78") if dark else TEAL
    shape(slide, MSO_SHAPE.RECTANGLE, 0, 0, 13.333, 0.08, ACCENT)
    shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, 0.55, 0.36, 0.23, 0.23, ACCENT)
    text(slide, 0.86, 0.34, 7.5, 0.32, kicker, 10.5, c_teal, True)
    text(slide, 0.55, 0.71, 11.9, 0.6, title, 28, c_text, True, font=FONT)
    if subtitle:
        text(slide, 0.57, 1.31, 12.0, 0.35, subtitle, 12.5, c_muted)


def footer(slide, n, dark=False):
    c = rgb("8EB1A8") if dark else rgb("91A29C")
    text(slide, 0.56, 7.08, 8.5, 0.25, "知行 · 校园学习智能体｜Alpha 冲刺答辩｜知行队（一人小组）邱启涵", 9, c)
    text(slide, 11.9, 7.08, 0.85, 0.25, f"{n:02d} / 12", 9, c, align=PP_ALIGN.RIGHT)


def notes(slide, content):
    slide.notes_slide.notes_text_frame.text = content


def table(slide, x, y, w, h, rows, col_widths, font_size=11.5, header_size=11.5, row_heights=None, first_col_bold=False):
    r, c = len(rows), len(rows[0])
    gf = slide.shapes.add_table(r, c, Inches(x), Inches(y), Inches(w), Inches(h))
    tbl = gf.table
    total = sum(col_widths)
    for i, cw in enumerate(col_widths):
        tbl.columns[i].width = Inches(w * cw / total)
    if row_heights:
        for i, rh in enumerate(row_heights):
            tbl.rows[i].height = Inches(rh)
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            cell = tbl.cell(ri, ci)
            cell.margin_left = cell.margin_right = Inches(0.08)
            cell.margin_top = cell.margin_bottom = Inches(0.035)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            tf = cell.text_frame; tf.clear(); tf.word_wrap = True
            p = tf.paragraphs[0]; p.space_after = Pt(0)
            run = p.add_run(); run.text = str(val)
            run.font.name = FONT; run.font.size = Pt(header_size if ri == 0 else font_size)
            run.font.bold = ri == 0 or (first_col_bold and ci == 0)
            run.font.color.rgb = WHITE if ri == 0 else INK
            rPr = run._r.get_or_add_rPr(); ea = rPr.makeelement("{http://schemas.openxmlformats.org/drawingml/2006/main}ea", {}); rPr.append(ea); ea.set("typeface", FONT)
            cell.fill.solid()
            if ri == 0:
                cell.fill.fore_color.rgb = INK
            else:
                cell.fill.fore_color.rgb = WHITE if ri % 2 == 1 else rgb("F1F6F3")
    return tbl


def pill(slide, x, y, w, h, label, fill, color=INK, size=11.5, bold=True):
    rect(slide, x, y, w, h, fill)
    text(slide, x + 0.05, y + 0.01, w - 0.1, h - 0.02, label, size, color, bold, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


# =====================================================================
# 01 封面
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, DEEP)
# decorative circles
for (x, y, d, col, lw) in [(9.9, -1.2, 5.2, rgb("23524F"), 1.2), (10.8, 3.7, 4.0, rgb("23524F"), 1.0), (-1.2, 5.5, 3.6, rgb("23524F"), 0.8)]:
    shape(s, MSO_SHAPE.OVAL, x, y, d, d, None, col, lw)
shape(s, MSO_SHAPE.RECTANGLE, 0, 0, 0.13, 7.5, ACCENT)
pic(s, "logo.png", 0.82, 0.78, 0.78, 0.78, card=False)
text(s, 1.72, 0.84, 5.0, 0.28, "知行队 · ALPHA SPRINT DEFENSE", 11, rgb("E9AE78"), True)
text(s, 1.72, 1.16, 5.0, 0.3, "团队第三次作业｜冲刺答辩", 12, rgb("B5C7C0"))
text(s, 0.84, 2.08, 8.0, 0.5, "14 天，把“设计得完整”", 22, rgb("E9AE78"), True)
text(s, 0.84, 2.66, 10.0, 0.8, "推进到“能运行、能验证”", 40, CREAM, True)
text(s, 0.88, 3.68, 7.6, 0.45, "知行 · 校园学习智能体｜v1.0.0-alpha.1", 22, WHITE, True)
text(s, 0.9, 4.36, 6.8, 0.75, "一个既“能说”也会“做”的校园学习智能体\nMCP 工具执行 · 本地/LLM 双引擎 · 学习计划自动排期", 14, rgb("D4E2DC"))
text(s, 0.9, 6.32, 6.6, 0.4, "知行队（一人小组）｜邱启涵 · 3124005284｜2026.12", 12.5, rgb("C9D8D3"))
for i, (num, lab, x) in enumerate([("44/44", "故事点完成", 8.55), ("13", "MCP 工具", 10.15), ("37/37", "测试通过", 11.72)]):
    rect(s, x, 2.28, 1.42, 1.48, rgb("1D4C49"), rgb("3C6B66"), 0.75)
    text(s, x + 0.05, 2.48, 1.32, 0.55, num, 25 if i != 1 else 31, ACCENT if i != 1 else rgb("F1B27C"), True, align=PP_ALIGN.CENTER)
    text(s, x + 0.04, 3.17, 1.34, 0.32, lab, 10.5, rgb("C7DAD3"), align=PP_ALIGN.CENTER)
notes(s, "【建议 0:00–0:25】各位老师同学好，我们是知行队，一人小组，我是邱启涵。今天汇报 14 天 Alpha 冲刺：从上一阶段的设计推进到可运行、可验证的 v1.0.0-alpha.1。核心数字：44 个故事点全部完成，13 个 MCP 工具，37 项测试通过。")

# =====================================================================
# 02 目标与范围
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "01 / SPRINT GOAL & SCOPE", "冲刺目标：把设计推进到可运行的 Alpha", "没有停在文档里——Alpha 的每个目标都对应可执行工具、界面与验证证据")
rect(s, 0.56, 1.85, 6.45, 1.8, DEEP)
text(s, 0.86, 2.05, 1.5, 0.3, "SPRINT GOAL", 10.5, rgb("E9AE78"), True)
text(s, 0.86, 2.42, 5.85, 1.0, "交付 v1.0.0-alpha.1：不配 API Key 也能\n完成核心场景；每个“能说”都有“会做”的证据。", 18, CREAM, True, line_spacing=1.25)
for i, (n, v, lab, w) in enumerate([("14", "天", "冲刺周期", 1.95), ("44", "SP", "Sprint Backlog", 1.95), ("37", "项", "自动化测试", 1.95)]):
    x = 0.56 + i * 2.15
    rect(s, x, 3.88, 1.95, 1.12, CARD, LINE)
    text(s, x + 0.12, 3.98, 0.85, 0.55, n, 29, ACCENT, True)
    text(s, x + 0.2 + (0.5 if len(n) == 2 else 0.36), 4.14, 0.4, 0.3, v, 11, MUTED, True)
    text(s, x + 0.13, 4.57, 1.7, 0.28, lab, 10.5, MUTED)
text(s, 0.56, 5.25, 6.0, 0.3, "范围内（Alpha 承诺）", 12, TEAL, True)
for i, (lab, w) in enumerate([("13 个 MCP 工具", 1.62), ("本地 + LLM 双引擎", 1.85), ("SQLite 7 张表", 1.58), ("响应式用户端", 1.52), ("测试 + Vlog + PPT", 1.72)]):
    x = 0.56 + sum([1.62, 1.85, 1.58, 1.52, 1.72][:i]) + i * 0.1
    pill(s, x, 5.62, w, 0.42, lab, rgb("E3F0EB"), TEAL, 10.8)
text(s, 0.56, 6.24, 6.0, 0.58, "范围外：多用户/公网部署 · 管理端真实接入 · 系统推送\n课表导入 · 笔记编辑删除 · 真实 LLM 质量评测 · Modao/Axure 迁移", 10.3, MUTED, line_spacing=1.45)
rect(s, 7.38, 1.85, 5.4, 4.97, CARD, LINE)
text(s, 7.66, 2.06, 4.8, 0.3, "DEFINITION OF DONE", 10.5, TEAL, True)
dod = ["代码/文档进入仓库（不含 .env、data、node_modules）", "对应 MCP 工具或界面入口可实际运行", "有自动化测试或可重复的浏览器/脚本验证", "错误分支有可读中文提示，不泄露 Key/堆栈", "同步更新 README / 设计说明 / Release Notes"]
for i, item in enumerate(dod):
    yy = 2.57 + i * 0.74
    shape(s, MSO_SHAPE.OVAL, 7.66, yy + 0.03, 0.27, 0.27, TEAL)
    text(s, 7.66, yy + 0.035, 0.27, 0.22, "✓", 10, WHITE, True, align=PP_ALIGN.CENTER)
    text(s, 8.07, yy, 4.42, 0.6, item, 12.3, INK, line_spacing=1.2)
text(s, 7.66, 6.43, 4.8, 0.25, "只有同时满足，才算 Done——不悄悄降低完成标准。", 10.5, ACCENT_DEEP, True)
footer(s, 2); notes(s, "【建议 0:25–0:55】这次 Alpha 的 Sprint Goal 是交付 v1.0.0-alpha.1：不配任何 API Key 也能运行核心场景；13 个 MCP 工具、SQLite 7 表、双引擎、响应式前端。范围外我们明确不做多用户、推送、管理端真实接入等。每个 Backlog 必须满足右侧 DoD 才算完成。")

# =====================================================================
# 03 分工与预期计划
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "02 / TEAM & PLAN", "团队分工与预期计划", "一人小组，100% 责任到人：邱启涵（3124005284）承担产品、架构、开发、测试与交付")
rows = [["角色 / 工作包", "负责范围", "工作量"], ["计划与项目管理", "Sprint Backlog、每日站会/日志、范围与变更", "10%"], ["数据与 MCP", "SQLite 7 表、MCP Server/Client、13 工具、Zod 校验", "25%"], ["本地规划 / LLM", "时间解析、排期算法、LocalAgent、Function Calling、降级", "25%"], ["前端与交互", "对话/轨迹、计划/天气卡、看板、番茄钟、语音、响应式", "20%"], ["测试与交付", "37 项测试、stdio/E2E、README/设计文档、Vlog/PPT", "20%"]]
table(s, 0.56, 1.83, 7.1, 3.65, rows, [1.35, 4.35, 0.8], font_size=11.2, header_size=11.2, row_heights=[0.45, 0.64, 0.64, 0.64, 0.64, 0.64], first_col_bold=True)
rect(s, 0.56, 5.76, 7.1, 0.82, rgb("FBE8DC"), rgb("F1C7B0"), 0.75)
text(s, 0.78, 5.91, 6.7, 0.5, "一人小组 = 全部角色 + 全部产出；不虚构成员工号、队友沟通照片或代码贡献。", 12, ACCENT_DEEP, True, anchor=MSO_ANCHOR.MIDDLE)
rect(s, 7.95, 1.83, 4.82, 4.75, CARD, LINE)
text(s, 8.22, 2.03, 4.2, 0.3, "EXPECTED PLAN · 14 DAYS", 10.5, TEAL, True)
text(s, 8.22, 2.42, 4.2, 0.35, "W1｜11/23–11/29 · 打通骨架", 15, DEEP, True)
bullets(s, 8.22, 2.88, 4.2, 1.25, ["D1–D3：Sprint 基线、SQLite Store", "D4–D6：时间解析、MCP stdio、13 工具", "D7：周复盘 + 排期修复"], size=11.3, gap=3)
text(s, 8.22, 4.3, 4.2, 0.35, "W2｜11/30–12/06 · 可运行 Alpha", 15, DEEP, True)
bullets(s, 8.22, 4.76, 4.2, 1.55, ["D8–D10：LLM 循环、失败策略、能力扩展", "D11–D12：前端联动、无头 Edge E2E、37 测试", "D13–D14：文档/Vlog/PPT、Release、冲刺评审"], size=11.3, gap=3)
footer(s, 3); notes(s, "【建议 0:55–1:20】分工方面，本组为一人小组，我承担全部角色，工作量 100%。左侧是实际工作包的拆分。右侧是 14 天的预期计划：第一周打通 SQLite、时间解析、MCP 和工具骨架，第二周完成 LLM 循环、前端 E2E、文档和发布。")

# =====================================================================
# 04 实际进度曲线
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "03 / ACTUAL PROGRESS", "实际进度曲线：核心闭环优先，D13 提前完成", "计划累计完成度 vs 实际累计完成度（按故事点折算）；数据来自 14 天冲刺日志")
pic(s, "progress-curve.png", 0.56, 1.86, 8.25, 4.85)
rect(s, 9.05, 1.86, 3.72, 1.28, DEEP)
text(s, 9.28, 2.04, 3.25, 0.65, "D13 · 100%", 28, ACCENT if False else rgb("F1B27C"), True)
text(s, 9.28, 2.67, 3.25, 0.27, "比 14 天计划提前 1 天燃尽", 11, rgb("C9DCD5"))
rect(s, 9.05, 3.33, 3.72, 1.52, CARD, LINE)
text(s, 9.26, 3.5, 3.3, 0.3, "曲线告诉我们的两件事", 11, TEAL, True)
bullets(s, 9.25, 3.9, 3.34, 0.9, ["D4–D11 多数时间领先理想线", "D7 放慢 1 SP 是为暴露并修复排期问题"], size=10.8, gap=2)
rect(s, 9.05, 5.03, 3.72, 1.68, rgb("FBE8DC"), rgb("F1C7B0"), 0.75)
text(s, 9.25, 5.2, 3.35, 0.3, "不是“赶工”，是“证据前置”", 11, ACCENT_DEEP, True)
text(s, 9.25, 5.58, 3.34, 0.9, "每个 Feature 同时写测试/验证脚本；\n冒烟失败当天修，避免最后一周堆积风险。", 10.8, INK, line_spacing=1.35)
footer(s, 4); notes(s, "【建议 1:20–1:55】这是实际进度曲线：橙色实际累计完成度在 D4 到 D11 多数时间领先理想线，D13 达到 100%，比 14 天计划提前 1 天。D7 放慢是为了周复盘并集中修复排期与时间解析问题；测试前置让后续联调没有集中爆雷。")

# =====================================================================
# 05 燃尽图
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "04 / BURNDOWN", "燃尽图：44 SP 如何走到 0", "Sprint Backlog 初始 44 故事点；D13（12/05）剩余 0 SP，D14 用于评审与收口")
pic(s, "burndown-chart.png", 0.56, 1.86, 8.25, 4.85)
for i, (day, val, desc, col) in enumerate([("D7", "23 SP", "周复盘，仅燃尽 1 SP；暴露排期问题", TEAL), ("D8", "16 SP", "单日完成 7 SP，风险前置收敛", ACCENT), ("D13", "0 SP", "全部 44 SP Done，提前 1 天", TEAL)]):
    y = 1.86 + i * 1.27
    rect(s, 9.05, y, 3.72, 1.15, CARD, LINE)
    shape(s, MSO_SHAPE.RECTANGLE, 9.05, y + 0.14, 0.08, 0.86, col)
    text(s, 9.28, y + 0.15, 0.55, 0.33, day, 14, col, True)
    text(s, 9.9, y + 0.13, 1.0, 0.4, val, 19, DEEP, True)
    text(s, 9.28, y + 0.59, 3.28, 0.45, desc, 10.6, MUTED)
rect(s, 9.05, 5.72, 3.72, 0.99, DEEP)
text(s, 9.26, 5.86, 3.3, 0.3, "Sprint Review", 10.5, rgb("E9AE78"), True)
text(s, 9.26, 6.16, 3.3, 0.38, "44 / 44 SP Done · 100%", 16, CREAM, True)
footer(s, 5); notes(s, "【建议 1:55–2:25】燃尽图从 44 SP 出发。D7 只燃尽 1 SP，因为我把时间用于第一周复盘和修复排期时间槽；D8 单日完成 7 SP，把高风险问题前置收敛。D13 剩余归零，D14 用于冲刺评审。")

# =====================================================================
# 06 冲刺日志
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "05 / DAILY SCRUM LOG", "14 天冲刺日志：每天 10 分钟站会", "一人小组的个人站会：昨天完成 / 今天计划 / 阻塞；细节会后即时处理并留痕")
phases = [
    ("D1–D3", "11/23–11/25", "基线与持久化", ["冻结范围与 DoD", "SQLite 7 表/会话/偏好核对", "测试用临时库，不污染正式数据"], TEAL),
    ("D4–D7", "11/26–11/29", "时间解析 + MCP", ["“下周一”解析回归测试", "MCP stdio 往返 / EPERM 回退", "周复盘；修复时间槽 19:00 重复"], GOLD),
    ("D8–D10", "11/30–12/02", "双引擎 + 扩展", ["LLM 两轮 Function Calling", "失败回退 / 不重复副作用", "排期收口；笔记/天气/专注联调"], ACCENT),
    ("D11–D14", "12/03–12/06", "前端 + 发布", ["无头 Edge E2E；37/37 测试", "4 视口无溢出；控制台 0 错误", "Release Notes、Vlog、PPT；评审"], TEAL),
]
for i, (day, date, title, items, col) in enumerate(phases):
    x = 0.56 + i * 3.1
    rect(s, x, 1.86, 2.9, 3.95, CARD, LINE)
    shape(s, MSO_SHAPE.RECTANGLE, x, 1.86, 2.9, 0.09, col)
    text(s, x + 0.2, 2.12, 2.5, 0.35, day, 24, col, True)
    text(s, x + 0.2, 2.57, 2.5, 0.25, date, 10.3, MUTED)
    text(s, x + 0.2, 2.95, 2.5, 0.35, title, 15, DEEP, True)
    bullets(s, x + 0.2, 3.48, 2.52, 2.1, items, size=10.9, gap=4, bullet_color=col)
rect(s, 0.56, 6.0, 12.18, 0.64, DEEP)
text(s, 0.82, 6.12, 11.7, 0.4, "关键决策：每日只回答三个问题；遇到阻塞当场记下，会后 30 分钟内解决并补一条回归证据。", 12.5, CREAM, True, anchor=MSO_ANCHOR.MIDDLE)
footer(s, 6); notes(s, "【建议 2:25–2:50】这是四段式的日志摘要。D1 到 D3 冻结范围、核对 SQLite；D4 到 D7 解决时间解析、MCP 协议与 EPERM 回退；D8 到 D10 完成 LLM 与扩展能力；D11 到 D14 前端 E2E、文档和发布。我把每日站会压缩成 10 分钟的三个问题。")

# =====================================================================
# 07 问题与解决
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "06 / PROBLEMS & SOLUTIONS", "遇到的问题，以及怎么解决", "四个真实缺陷/风险，对应四次代码修复与测试补充")
problems = [
    ("01", "“下周一”被解析成“本周一”", "现象：周前缀/量词清理吞掉“下”，标题残留“一个任务：”。", "修复：解析前保留周前缀、清理计量词与标签；固定时钟回归测试。", "证据：6 项日历测试 · 跨周/跨年/时刻边界", TEAL),
    ("02", "学习计划多个时间块都从 19:00 开始", "现象：每个时间槽偏移未累加，同一任务被重复/错时展示。", "修复：槽起点加 b×blockMinutes；相邻同任务合并；超期/未排入 warnings。", "证据：4 项排期测试 · 首晚 19:00–20:30 + 20:30–21:00", GOLD),
    ("03", "受限环境 MCP 子进程 spawn EPERM", "现象：Windows 沙箱禁止创建 Node 管道，MCP Server 无法启动。", "修复：自动回退官方 InMemoryTransport，仍走完整 initialize/tools/list/tools/call。", "证据：真实 stdio fallback=false；回退环境 13 工具全通过", ACCENT),
    ("04", "LLM 调用工具后断连会重复副作用", "现象：如果直接回退本地重跑原消息，会重复添加任务/重复执行。", "修复：错误携带 partialActions；无副作用才回退本地；有副作用保留结果不自动重试。", "证据：LLM 模拟 3 项测试 · 500 回退 & 断连后任务仅 1 条", TEAL),
]
for i, (num, title, phen, fix, evid, col) in enumerate(problems):
    x = 0.56 + (i % 2) * 6.18
    y = 1.84 + (i // 2) * 2.42
    rect(s, x, y, 5.98, 2.2, CARD, LINE)
    shape(s, MSO_SHAPE.OVAL, x + 0.22, y + 0.22, 0.52, 0.52, col)
    text(s, x + 0.22, y + 0.29, 0.52, 0.3, num, 13, WHITE, True, align=PP_ALIGN.CENTER)
    text(s, x + 0.88, y + 0.25, 4.9, 0.4, title, 14.8, DEEP, True)
    text(s, x + 0.92, y + 0.78, 4.85, 0.34, phen, 10.8, MUTED)
    text(s, x + 0.92, y + 1.12, 4.85, 0.52, fix, 11.1, INK, True, line_spacing=1.3)
    pill(s, x + 0.92, y + 1.72, 4.8, 0.32, evid, rgb("E3F0EB") if col != GOLD else rgb("FBF1D9"), TEAL if col != GOLD else rgb("8A641F"), 9.7)
footer(s, 7); notes(s, "【建议 2:50–3:35】四个真实问题。第一，下周一被解析成本周一：通过保留周前缀、清理标签和固定时钟测试修复。第二，排期的时间块都从 19:00 开始：槽偏移累加并合并同任务块。第三，Windows 沙箱 MCP 子进程 EPERM：自动回退 InMemoryTransport，真实 stdio 另在非受限环境验证。第四，LLM 已调用工具后断连：partialActions 保护，有副作用不回退重试。")

# =====================================================================
# 08 架构与技术栈
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "07 / ARCHITECTURE & STACK", "实际架构：分层 + 双引擎 + 真实 MCP 工具层", "从浏览器到 SQLite 的每一层都有明确职责；所有写路径统一经过 13 个 MCP 工具")
pic(s, "architecture.png", 0.56, 1.82, 5.15, 4.95)
text(s, 6.05, 1.85, 6.6, 0.3, "ACTUAL IMPLEMENTATION", 10.5, TEAL, True)
stack = [
    ("01 表现层", "原生 HTML5 + CSS3 + ES2020 单页 · 响应式 · 语音 Text/Speech API", "无框架 · 无 CDN"),
    ("02 接入 / 编排", "Node.js ≥ 22.13 HTTP 服务 → AgentService → LocalAgent / LlmAgent", "REST · 安全头 · 会话持久化"),
    ("03 协议层", "Official @modelcontextprotocol/sdk 1.32.3 + Zod 4.6.7 · 13 tools", "stdio · InMemory 回退"),
    ("04 能力 / 数据", "node:sqlite WAL + 日历解析 + 排期 + wttr.in + 可选 OpenAI 兼容 LLM", "7 表 · 参数绑定 · 超时"),
]
for i, (t, d, tag) in enumerate(stack):
    y = 2.3 + i * 0.92
    rect(s, 6.05, y, 6.7, 0.77, CARD, LINE)
    text(s, 6.23, y + 0.12, 1.38, 0.3, t, 12.2, DEEP, True)
    text(s, 7.62, y + 0.09, 4.95, 0.33, d, 10.6, INK)
    text(s, 7.62, y + 0.41, 4.95, 0.27, tag, 9.3, TEAL, True)
rect(s, 6.05, 6.05, 6.7, 0.62, DEEP)
text(s, 6.25, 6.15, 6.3, 0.4, "默认独立子进程 stdio；受限沙箱回退同协议 InMemoryTransport。", 11.5, CREAM, True, anchor=MSO_ANCHOR.MIDDLE)
footer(s, 8); notes(s, "【建议 3:35–4:10】实际架构分四层：原生前端；Node HTTP + AgentService 编排；官方 MCP SDK 的协议层，13 个工具由 Zod 校验；能力与数据层是 SQLite WAL、时间解析、排期、天气与可选 LLM。LocalAgent 与 LlmAgent 都只依赖 MCP Client，写路径统一，不各写一套业务。")

# =====================================================================
# 09 部署与测试
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "08 / DEPLOYMENT & QUALITY", "部署流程与测试工作", "本地三步启动，37 项测试 + 真实 stdio + 无头浏览器证据")
rect(s, 0.56, 1.84, 5.55, 4.86, CARD, LINE)
text(s, 0.84, 2.03, 5.0, 0.3, "部署流程", 15, DEEP, True)
steps = [("① 环境", "Node.js ≥ 22.13，Windows 10/11 已验证（Node 26.13）"), ("② 安装", "npm install（MCP SDK、Zod、devDependencies）"), ("③ 启动", "npm start → http://127.0.0.1:3000"), ("④ 可选", "复制 .env.example → .env 配置 LLM；AGENT_MODE=local 可强制本地"), ("⑤ 发布", "静态原型：GitHub Pages；正式：Release v1.0.0-alpha.1 源码包")]
for i, (lab, desc) in enumerate(steps):
    y = 2.55 + i * 0.74
    pill(s, 0.85, y, 0.86, 0.38, lab, rgb("E3F0EB"), TEAL, 10.2)
    text(s, 1.86, y + 0.02, 4.0, 0.55, desc, 11.1, INK, line_spacing=1.25)
text(s, 0.86, 6.27, 4.9, 0.28, "默认仅监听 127.0.0.1；不提交 .env、data/、node_modules。", 10.1, MUTED)
rect(s, 6.35, 1.84, 6.4, 4.86, CARD, LINE)
text(s, 6.62, 2.03, 5.8, 0.3, "测试安排、工具与评述", 15, DEEP, True)
trows = [["测试类型", "工具", "数量 / 结果"], ["日历解析", "node:test", "6 项 · 通过"], ["计划排期", "node:test", "4 项 · 通过"], ["MCP 工具契约", "官方 MCP SDK + mock API", "7 项 · 通过"], ["本地 Agent", "临时 SQLite + mock API", "11 项 · 通过"], ["LLM 循环/降级", "mock OpenAI HTTP", "3 项 · 通过"], ["HTTP 接口", "原生 fetch", "6 项 · 通过"], ["端到端", "Playwright Core + 本机 Edge", "E2E / 0 错误"]]
table(s, 6.62, 2.52, 5.82, 2.95, trows, [1.35, 2.25, 1.35], font_size=10.2, header_size=10.4, row_heights=[0.35] + [0.325] * 7, first_col_bold=True)
rect(s, 6.62, 5.66, 5.82, 0.78, rgb("E3F0EB"))
text(s, 6.82, 5.77, 5.5, 0.55, "总计 37/37 通过；真实 stdio：13 工具、fallback=false\n无头 Edge：1440/1024/820/390 无横向溢出，控制台 0 错误", 10.8, INK, True, line_spacing=1.28)
footer(s, 9); notes(s, "【建议 4:10–4:55】部署就是 Node 22+ 下 npm install、npm start、打开 127.0.0.1:3000；不需要 API Key，也可通过 .env 配置云端模型。测试分七类：日历 6、排期 4、MCP 7、本地 Agent 11、LLM 模拟 3、HTTP 6，共 37 项全通过；另有真实 stdio 与无头 Edge 全流程，控制台 0 错误。")

# =====================================================================
# 10 产品演示
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "09 / PRODUCT HIGHLIGHTS", "产品亮点：一句话到看板、到可执行计划", "左：添加任务后的回复/执行轨迹/看板同步；右：3 天学习计划卡")
pic(s, "prototype-user-workbench.png", 0.56, 1.85, 6.05, 4.42)
pic(s, "prototype-user-plan.png", 6.8, 1.85, 6.0, 4.42)
text(s, 0.56, 6.36, 6.05, 0.34, "① 任务解析：标题「提交软件工程实验报告」· 明天15:00 · 高优先级", 10.9, TEAL, True)
text(s, 6.8, 6.36, 6.0, 0.34, "② 计划卡：19:00–20:30 实验报告 + 20:30–21:00 线代，次日继续", 10.9, TEAL, True)
footer(s, 10); notes(s, "【建议 4:55–5:25】这是用户端真实交互截图，左边是一句话添加任务后：回复、执行轨迹、看板同步更新；右边是 3 天学习计划卡，按截止与优先级把任务切成具体时间块，空日留白。所有展示都由真实原型交互产生，不是静态拼图。")

# =====================================================================
# 11 不足与下一步
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, PAPER)
header(s, "10 / LIMITATIONS & NEXT", "不足与 Beta Backlog：把边界说清楚", "Alpha 已可运行，但仍有明确、可执行的改进空间")
rect(s, 0.56, 1.84, 5.95, 4.86, CARD, LINE)
text(s, 0.84, 2.03, 5.3, 0.3, "目前不足（如实说明）", 15, ACCENT_DEEP, True)
bullets(s, 0.86, 2.5, 5.3, 3.7, ["本地规则覆盖有限；真实 LLM Key 的生成质量/时延未评测", "管理端仍为高保真原型：未接真实工具开关、备份、日志", "计划不读取真实课表/日历，无系统推送提醒", "不支持笔记编辑删除、重复任务识别、计划完成度跟踪", "一人小组缺少同伴评审；未做公网多用户、鉴权、限流", "原型为 HTML 交互原型，未使用 Modao/Axure 文件"], size=11.6, gap=10)
rect(s, 6.78, 1.84, 5.95, 4.86, DEEP)
text(s, 7.06, 2.03, 5.3, 0.3, "Beta Backlog（下一阶段）", 15, rgb("F1B27C"), True)
beta = [("P0", "真实 LLM Key 评测：8 类场景、时延/成本/失败样例"), ("P0", "管理端真实接入：模型设置、工具启停、日志、备份恢复"), ("P1", "计划完成度、学习提醒、ICS 导出、笔记编辑删除"), ("P1", "公网部署 + 多用户鉴权/限流/HTTPS/密钥管理"), ("P2", "持续治理：GitHub Projects、真实 commit/Release 记录")]
for i, (pri, desc) in enumerate(beta):
    y = 2.55 + i * 0.78
    pill(s, 7.06, y, 0.55, 0.36, pri, ACCENT if pri == "P0" else rgb("2D5E59"), WHITE, 10.5)
    text(s, 7.77, y - 0.01, 4.65, 0.6, desc, 11.9, CREAM, line_spacing=1.25)
text(s, 7.06, 6.3, 5.3, 0.28, "不把“未实现”说成“未来会做”；每项进入下一轮评审。", 10.3, rgb("C9DCD5"))
footer(s, 11); notes(s, "【建议 5:25–6:00】Alpha 的不足我们明确列出：本地规则有限、真实 LLM Key 未评测、管理端只是原型、计划不读真实课表、无系统提醒、无公网多用户、原型非 Modao。Beta Backlog 以 P0/P1 列出：真实 Key 评测、管理端真实接入，再到计划提醒、部署。每项进入下一轮评审，不把没实现的说成未来一定做。")

# =====================================================================
# 12 成员体会与结语
# =====================================================================
s = prs.slides.add_slide(BLANK); set_bg(s, DEEP)
shape(s, MSO_SHAPE.RECTANGLE, 0, 0, 13.333, 0.08, ACCENT)
for (x, y, d, col) in [(10.2, -1.1, 4.8, rgb("23524F")), (11.9, 4.8, 3.2, rgb("23524F"))]:
    shape(s, MSO_SHAPE.OVAL, x, y, d, d, None, col, 1.0)
text(s, 0.72, 0.48, 8.0, 0.3, "11 / REFLECTION & THANK YOU", 10.5, rgb("E9AE78"), True)
text(s, 0.72, 1.08, 11.8, 0.8, "“把每个假设交给可重复的测试。”", 32, CREAM, True)
rect(s, 0.72, 2.15, 7.6, 2.45, rgb("1D4C49"), rgb("3C6B66"), 0.75)
text(s, 0.98, 2.33, 7.1, 0.3, "成员过程体会 · 邱启涵（3124005284）", 11.5, rgb("E9AE78"), True)
text(s, 0.98, 2.75, 7.06, 1.62, "真正让项目从“设计得像”变成“跑得通”的，不是再加一个页面，而是把每一个假设交给测试。10 分钟站会、每个修复对应一条回归证据、每次失败都如实告诉用户——这就是“知行合一，学以致用”。", 14.5, rgb("EDF4EF"), line_spacing=1.45)
text(s, 0.74, 5.0, 4.0, 0.3, "交付链接（详见博客冲刺总结）", 10.5, rgb("E9AE78"), True)
links = ["GitHub：github.com/QQH1115/zhixing-campus", "冲刺计划 / 总结：博客园「知行队」系列", "Vlog：third-team-assignment/vlog/zhixing-alpha-sprint-vlog.mp4", "Release：v1.0.0-alpha.1"]
for i, line in enumerate(links):
    text(s, 0.76, 5.38 + i * 0.33, 8.0, 0.28, line, 10.6, rgb("C9DCD5"))
text(s, 9.2, 2.6, 3.3, 1.8, "知行合一\n学以致用", 40, ACCENT, True, font=SERIF, align=PP_ALIGN.CENTER, line_spacing=1.15)
text(s, 9.2, 4.75, 3.3, 0.6, "谢谢观看 · 欢迎提问", 15, CREAM, True, align=PP_ALIGN.CENTER)
text(s, 9.2, 5.5, 3.3, 0.3, "知行队（一人小组）｜邱启涵", 10.5, rgb("B5C7C0"), align=PP_ALIGN.CENTER)
footer(s, 12, dark=True); notes(s, "【建议 6:00–6:40】最后是我的过程体会：真正让项目从“设计得像”变成“跑得通”的是测试与可验证性。14 天里，10 分钟站会、每个修复配一条回归证据、每次失败都如实告诉用户，这比多写一个页面更重要。谢谢大家，欢迎提问。")

prs.core_properties.title = "知行队-alpha冲刺答辩"
prs.core_properties.author = "知行队 · 邱启涵（3124005284）"
prs.core_properties.subject = "团队第三次作业—alpha冲刺答辩"
prs.core_properties.keywords = "Alpha冲刺, MCP, 知行, 校园学习智能体, 软件工程"
prs.save(OUT)
print("saved", OUT, OUT.stat().st_size)
