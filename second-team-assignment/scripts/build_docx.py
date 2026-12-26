# -*- coding: utf-8 -*-
"""把第二次团队作业的设计说明书 Markdown 构建为排版好的 Word 文档。

用法示例：
  python build_docx.py --input docs/知行队_系统设计说明书.md --output 知行队_系统设计说明书.docx --subtitle 系统设计说明书 --en "System Design Description"
"""
from pathlib import Path
import re
import argparse
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
MD = ROOT / "docs" / "软件需求规格说明书.md"
OUT = ROOT / "软件需求规格说明书.docx"
ASSETS = ROOT / "assets"
COVER = {
    "subtitle": "系统设计说明书",
    "en": "System Design Description",
    "version": "V1.0（第二次团队作业）",
    "date": "2026 年 12 月 25 日",
}

INK = RGBColor(0x17, 0x3F, 0x3D)
INK_DEEP = RGBColor(0x0F, 0x30, 0x31)
ACCENT = RGBColor(0xE3, 0x6A, 0x3D)
MUTED = RGBColor(0x6E, 0x7F, 0x7A)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
FONT = "Microsoft YaHei"
MONO = "Consolas"


def set_run_font(run, name=FONT, size=None, bold=None, color=None, italic=None):
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), name)
    rfonts.set(qn("w:hAnsi"), name)
    rfonts.set(qn("w:eastAsia"), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=70, bottom=70, left=90, right=90):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = tcPr.first_child_found_in("w:tcMar")
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for m, v in (("top", top), ("bottom", bottom), ("start", left), ("end", right), ("left", left), ("right", right)):
        node = tcMar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tcMar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color="B7CAC4", sz=4):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tblPr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = borders.find(qn(f"w:{edge}"))
        if element is None:
            element = OxmlElement(f"w:{edge}")
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), str(sz))
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_row_cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    cant = OxmlElement("w:cantSplit")
    trPr.append(cant)


def set_repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    tblHeader.set(qn("w:val"), "true")
    trPr.append(tblHeader)


def add_page_field(paragraph, instr):
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    run._r.append(fld_begin)
    run2 = paragraph.add_run()
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = f" {instr} "
    run2._r.append(instr_text)
    run3 = paragraph.add_run()
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    run3._r.append(fld_sep)
    run4 = paragraph.add_run("1")
    set_run_font(run4, size=8.5, color=MUTED)
    run5 = paragraph.add_run()
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run5._r.append(fld_end)


def inline_tokens(text):
    pattern = re.compile(r"(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))")
    pos = 0
    for m in pattern.finditer(text):
        if m.start() > pos:
            yield ("text", text[pos:m.start()])
        token = m.group(0)
        if token.startswith("**"):
            yield ("bold", token[2:-2])
        elif token.startswith("`"):
            yield ("code", token[1:-1])
        else:
            mm = re.match(r"\[([^\]]+)\]\([^)]+\)", token)
            yield ("link", mm.group(1) if mm else token)
        pos = m.end()
    if pos < len(text):
        yield ("text", text[pos:])


def add_inline(paragraph, text, size=10.5, color=None, bold_all=False):
    for kind, value in inline_tokens(text):
        if kind == "bold":
            run = paragraph.add_run(value)
            set_run_font(run, size=size, bold=True, color=color or INK_DEEP)
        elif kind == "code":
            run = paragraph.add_run(value)
            set_run_font(run, MONO, size=max(size - 1, 8.5), color=INK)
            run.font.highlight_color = None
        elif kind == "link":
            run = paragraph.add_run(value)
            set_run_font(run, size=size, color=ACCENT, bold=bold_all)
            run.underline = True
        else:
            run = paragraph.add_run(value)
            set_run_font(run, size=size, color=color, bold=bold_all)


def strip_md(text):
    out = []
    for kind, value in inline_tokens(text):
        out.append(value)
    return "".join(out)


def add_body_paragraph(doc, text, style=None, size=10.5, first_indent=True, color=None):
    p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    if first_indent:
        p.paragraph_format.first_line_indent = Cm(0.74)
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_after = Pt(3)
    add_inline(p, text, size=size, color=color)
    return p


def add_bullet(doc, text, level=0):
    if level == 0:
        p = doc.add_paragraph(style="List Bullet")
    else:
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Cm(0.75 + level * 0.55)
        p.paragraph_format.first_line_indent = Cm(-0.42)
        bullet_run = p.add_run("•  ")
        set_run_font(bullet_run, size=10.3, color=MUTED)
    p.paragraph_format.line_spacing = 1.45
    p.paragraph_format.space_after = Pt(2)
    add_inline(p, text, size=10.3)
    return p


def add_numbered(doc, text, level=0):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.6 + level * 0.55)
    p.paragraph_format.first_line_indent = Cm(-0.6 + (0 if level == 0 else level * 0.05))
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_after = Pt(2)
    add_inline(p, text, size=10.3)
    return p


def add_code_block(doc, lines):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.45)
    p.paragraph_format.right_indent = Cm(0.25)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.15
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), "F3F6F4")
    pPr.append(shd)
    for i, line in enumerate(lines):
        if i:
            p.add_run().add_break()
        run = p.add_run(line)
        set_run_font(run, MONO, size=8.6, color=RGBColor(0x22, 0x4A, 0x46))


def add_image(doc, alt, rel_path):
    png = (MD.parent / rel_path).resolve()
    if not png.exists():
        p = doc.add_paragraph(f"[图片缺失：{rel_path}]")
        return
    width_map = {
        "logo.png": 3.8,
        "mindmap.png": 15.6,
        "architecture.png": 11.2,
        "class-diagram.png": 16.2,
        "usecase.png": 13.8,
        "activity-task-plan.png": 11.2,
        "sequence-plan.png": 16.2,
        "sequence-llm.png": 16.2,
        "collaboration-llm.png": 8.8,
        "deployment.png": 12.6,
        "er-diagram.png": 13.6,
        "state-task.png": 11.2,
        "prototype-home.png": 14.0,
        "prototype-user-workbench.png": 14.0,
        "prototype-user-plan.png": 14.0,
        "prototype-admin-overview.png": 14.0,
        "prototype-admin-tools.png": 14.0,
        "prototype-admin-model.png": 14.0,
        "prototype-admin-logs.png": 14.0,
    }
    width = Cm(width_map.get(png.name, 15.0))
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    run = p.add_run()
    run.add_picture(str(png), width=width)
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(8)
    r = cap.add_run(f"图：{alt}")
    set_run_font(r, size=8.5, color=MUTED)


def add_table(doc, rows):
    if not rows:
        return
    cols = max(len(r) for r in rows)
    table = doc.add_table(rows=0, cols=cols)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    set_table_borders(table)
    # 设置表格宽度 100%（单位 dxa，A4 可用宽度约 9360）
    tblPr = table._tbl.tblPr
    tblW = tblPr.first_child_found_in("w:tblW")
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:w"), "5000")
    tblW.set(qn("w:type"), "pct")
    for ri, row in enumerate(rows):
        cells = table.add_row().cells
        if ri == 0:
            set_repeat_header(table.rows[-1])
        set_row_cant_split(table.rows[-1])
        for ci in range(cols):
            cell = cells[ci]
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            set_cell_margins(cell)
            text = row[ci] if ci < len(row) else ""
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.25
            if ri == 0:
                set_cell_shading(cell, "173F3D")
                add_inline(p, text, size=8.8, color=WHITE, bold_all=True)
            else:
                if ri % 2 == 0:
                    set_cell_shading(cell, "F5F8F6")
                add_inline(p, text, size=8.8, color=RGBColor(0x22, 0x39, 0x37))
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(2)
    spacer.paragraph_format.line_spacing = 1.0


def style_document(doc):
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = FONT
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    normal.paragraph_format.line_spacing = 1.5
    for name, size, color, before, after in [
        ("Heading 1", 17, INK, 16, 8),
        ("Heading 2", 14, INK, 14, 6),
        ("Heading 3", 12, INK_DEEP, 10, 4),
        ("Heading 4", 11, RGBColor(0x22, 0x4A, 0x46), 8, 3),
    ]:
        st = styles[name]
        st.font.name = FONT
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = color
        st.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.line_spacing = 1.25
    for name in ("List Bullet", "List Number"):
        if name in styles:
            st = styles[name]
            st.font.name = FONT
            st.font.size = Pt(10.3)
            st.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)


def add_cover(doc):
    logo = ASSETS / "logo.png"
    for _ in range(2):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(logo), width=Cm(4.4))

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(28)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run("知行 · 校园学习智能体")
    set_run_font(r, FONT, 28, True, INK_DEEP)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(6)
    r = p.add_run(COVER["subtitle"])
    set_run_font(r, FONT, 22, True, ACCENT)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(44)
    r = p.add_run(COVER["en"])
    set_run_font(r, "Georgia", 10.5, False, MUTED)

    info = [
        ("团 队 名 称", "知行队（一人小组）"),
        ("团 队 成 员", "邱启涵（3124005284）"),
        ("课 程", "广东工业大学 · 计算机学院 · 计科24级56班"),
        ("文 档 版 本", COVER["version"]),
        ("编 制 日 期", COVER["date"]),
    ]
    t = doc.add_table(rows=0, cols=2)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for k, v in info:
        cells = t.add_row().cells
        cells[0].width = Cm(4.2)
        cells[1].width = Cm(9.8)
        for idx, text in enumerate((k, v)):
            p = cells[idx].paragraphs[0]
            p.paragraph_format.space_after = Pt(3)
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if idx == 0 else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(text)
            set_run_font(r, FONT, 10.5, idx == 0, MUTED if idx == 0 else INK_DEEP)

    for _ in range(3):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("知行合一 · 学以致用")
    set_run_font(r, FONT, 11, False, ACCENT)
    r.add_break(WD_BREAK.PAGE)


def add_header_footer(doc):
    section = doc.sections[0]
    section.different_first_page_header_footer = True
    header = section.header
    hp = header.paragraphs[0]
    hp.paragraph_format.tab_stops.add_tab_stop(Cm(16.2), WD_TAB_ALIGNMENT.RIGHT)
    r = hp.add_run("知行 · 校园学习智能体｜" + COVER["subtitle"])
    set_run_font(r, FONT, 8.3, False, MUTED)
    r = hp.add_run("\t知行队 · 3124005284 邱启涵")
    set_run_font(r, FONT, 8.3, False, MUTED)
    # 页眉下边线
    pPr = hp._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "B7CAC4")
    pBdr.append(bottom)
    pPr.append(pBdr)

    footer = section.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run("第 ")
    set_run_font(r, FONT, 8.5, False, MUTED)
    add_page_field(fp, "PAGE")
    r = fp.add_run(" 页 / 共 ")
    set_run_font(r, FONT, 8.5, False, MUTED)
    add_page_field(fp, "NUMPAGES")
    r = fp.add_run(" 页")
    set_run_font(r, FONT, 8.5, False, MUTED)


def main():
    global MD, OUT, COVER
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--subtitle", default=COVER["subtitle"])
    parser.add_argument("--en", default=COVER["en"])
    parser.add_argument("--version", default=COVER["version"])
    parser.add_argument("--date", default=COVER["date"])
    args = parser.parse_args()
    MD = (Path.cwd() / args.input).resolve() if not Path(args.input).is_absolute() else Path(args.input)
    OUT = (Path.cwd() / args.output).resolve() if not Path(args.output).is_absolute() else Path(args.output)
    COVER = {"subtitle": args.subtitle, "en": args.en, "version": args.version, "date": args.date}
    text = MD.read_text(encoding="utf-8")
    lines = text.splitlines()
    # 从“## 目录”开始排正文（标题和题注在封面已体现）
    start = next(i for i, line in enumerate(lines) if line.startswith("## 目录"))
    body = lines[start:]

    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.1)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.3)
    section.right_margin = Cm(2.3)
    section.header_distance = Cm(1.0)
    section.footer_distance = Cm(1.0)
    style_document(doc)
    add_cover(doc)
    add_header_footer(doc)

    i = 0
    n = len(body)
    while i < n:
        line = body[i].rstrip()
        if not line.strip():
            i += 1
            continue
        if line.startswith("```"):
            code = []
            i += 1
            while i < n and not body[i].startswith("```"):
                code.append(body[i].rstrip())
                i += 1
            i += 1
            add_code_block(doc, code)
            continue
        m_img = re.match(r"!\[([^\]]*)\]\(([^)]+)\)\s*$", line.strip())
        if m_img:
            add_image(doc, m_img.group(1), m_img.group(2))
            i += 1
            continue
        if line.startswith("|"):
            rows = []
            while i < n and body[i].lstrip().startswith("|"):
                raw = body[i].strip()
                if not re.match(r"^\|?[\s:|-]+\|?$", raw):
                    cells = [c.strip() for c in raw.strip("|").split("|")]
                    rows.append(cells)
                i += 1
            add_table(doc, rows)
            continue
        if line.startswith("#### "):
            p = doc.add_heading(strip_md(line[5:].strip()), level=4)
            i += 1
            continue
        if line.startswith("### "):
            p = doc.add_heading(strip_md(line[4:].strip()), level=3)
            i += 1
            continue
        if line.startswith("## "):
            p = doc.add_heading(strip_md(line[3:].strip()), level=2)
            i += 1
            continue
        if line.startswith("# "):
            p = doc.add_heading(strip_md(line[2:].strip()), level=1)
            i += 1
            continue
        if line.strip() == "---":
            i += 1
            continue
        if line.startswith(">"):
            quote_lines = []
            while i < n and body[i].lstrip().startswith(">"):
                quote_lines.append(body[i].lstrip()[1:].strip())
                i += 1
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.5)
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.line_spacing = 1.4
            add_inline(p, " ".join(x for x in quote_lines if x).replace("  ", " "), size=10, color=MUTED)
            continue
        stripped = line.lstrip()
        indent_level = 1 if len(line) - len(stripped) >= 2 else 0
        if stripped.startswith("- "):
            add_bullet(doc, stripped[2:].strip(), level=indent_level)
            i += 1
            continue
        if re.match(r"^\d+\.\s+", stripped):
            add_numbered(doc, stripped.strip(), level=indent_level)
            i += 1
            continue
        # 普通段落：收集连续非空且非特殊结构的行
        para = [line.strip()]
        i += 1
        while i < n:
            nxt = body[i]
            if not nxt.strip():
                break
            nxt_stripped = nxt.lstrip()
            if (nxt_stripped.startswith(("#", "|", ">", "- ", "```", "---")) or re.match(r"^\d+\.\s+", nxt_stripped)
                    or re.match(r"!\[[^\]]*\]\([^)]+\)\s*$", nxt.strip())):
                break
            para.append(nxt.strip())
            i += 1
        add_body_paragraph(doc, "".join(para))

    props = doc.core_properties
    props.title = "知行 · 校园学习智能体 " + COVER["subtitle"]
    props.subject = "第二次团队作业：原型设计 + 概要设计"
    props.author = "知行队 · 邱启涵（3124005284）"
    props.keywords = COVER["subtitle"] + ", MCP, 智能体, 知行, 课程作业"
    props.comments = "广东工业大学 计科24级56班 2026 秋"
    doc.save(OUT)
    print(f"saved: {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
