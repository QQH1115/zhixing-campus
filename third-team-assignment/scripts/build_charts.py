# -*- coding: utf-8 -*-
"""生成 Alpha 冲刺 PPT / 博客使用的进度曲线与燃尽图（Pillow 绘制，2x 超采样）。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
OUT.mkdir(parents=True, exist_ok=True)
S = 2
W, H = 1400, 800
BG = "#fbf8f1"
INK = "#173f3d"
DEEP = "#0f3031"
MUTED = "#6e7f7a"
GRID = "#dbe4df"
TEAL = "#2b776a"
ORANGE = "#e36a3d"
GOLD = "#d7a343"
FONT = r"C:\Windows\Fonts\msyh.ttc"
BOLD = r"C:\Windows\Fonts\msyhbd.ttc"


def font(size, bold=False):
    return ImageFont.truetype(BOLD if bold else FONT, size * S)


def sc(v):
    return int(round(v * S))


def draw_base(title, subtitle, source):
    img = Image.new("RGB", (W * S, H * S), BG)
    d = ImageDraw.Draw(img)
    # subtle top accent + brand
    d.rectangle((sc(0), sc(0), sc(W), sc(8)), fill=INK)
    d.rounded_rectangle((sc(60), sc(44), sc(86), sc(70)), radius=sc(8), fill=ORANGE)
    d.text((sc(98), sc(47)), "知行 · ALPHA SPRINT", font=font(15, True), fill=TEAL)
    d.text((sc(60), sc(94)), title, font=font(40, True), fill=DEEP)
    d.text((sc(62), sc(154)), subtitle, font=font(17), fill=MUTED)
    d.text((sc(62), sc(756)), source, font=font(13), fill="#8b9b95")
    d.text((sc(W - 220), sc(756)), "知行队（一人小组）· 邱启涵", font=font(13), fill="#8b9b95")
    return img, d


DAYS = [f"{m}/{d}" for m, d in [(11, 23), (11, 24), (11, 25), (11, 26), (11, 27), (11, 28), (11, 29), (11, 30), (12, 1), (12, 2), (12, 3), (12, 4), (12, 5), (12, 6)]]
ACTUAL_REMAIN = [44, 42, 38, 32, 28, 24, 23, 16, 13, 9, 5, 2, 0, 0]
IDEAL_REMAIN = [44 * (13 - i) / 13 for i in range(14)]
ACTUAL_DONE = [(44 - x) / 44 * 100 for x in ACTUAL_REMAIN]
IDEAL_DONE = [min(100, (i / 13) * 100) for i in range(14)]


def chart(kind):
    if kind == "progress":
        img, d = draw_base("实际进度曲线", "计划累计完成度 vs 实际累计完成度 · 以故事点（SP）折算百分比", "数据来源：Alpha 冲刺日志 · 冲刺周期 2026-11-23 至 2026-12-06")
        series = [(IDEAL_DONE, "计划累计完成度", TEAL, True, False), (ACTUAL_DONE, "实际累计完成度", ORANGE, False, True)]
        ymax, unit, ticks = 100, "%", [0, 20, 40, 60, 80, 100]
        title_leg = "完成度 (%)"
    else:
        img, d = draw_base("Alpha 冲刺燃尽图", "Sprint Backlog 初始 44 故事点 · 理想燃尽 vs 实际剩余", "数据来源：Alpha 冲刺日志 · 12/05 剩余 0 SP，提前 1 天完成 44 SP")
        series = [(IDEAL_REMAIN, "理想燃尽", TEAL, True, False), (ACTUAL_REMAIN, "实际剩余", ORANGE, False, True)]
        ymax, unit, ticks = 44, " SP", [0, 10, 20, 30, 40, 44]
        title_leg = "剩余故事点 (SP)"

    left, right, top, bottom = 108, 64, 235, 690
    x0, x1 = sc(left), sc(W - right)
    y0, y1 = sc(bottom), sc(top)
    # grid + y labels
    for t in ticks:
        yy = y0 - (y0 - y1) * t / ymax
        d.line((x0, yy, x1, yy), fill=GRID, width=sc(1))
        label = f"{int(t)}"
        bb = d.textbbox((0, 0), label, font=font(14))
        d.text((x0 - 16 - (bb[2] - bb[0]), yy - 11), label, font=font(14), fill=MUTED)
    d.text((sc(34), sc(212)), title_leg, font=font(13, True), fill=MUTED)
    # x labels (every day small, alternate bigger? all 14 rotated? 14 labels fit at 14px across 1200px, each 60px)
    for i, lab in enumerate(DAYS):
        xx = x0 + (x1 - x0) * i / (len(DAYS) - 1)
        d.line((xx, y0, xx, y0 + 5), fill=MUTED, width=sc(1))
        bb = d.textbbox((0, 0), lab, font=font(13))
        d.text((xx - (bb[2] - bb[0]) / 2, y0 + 13), lab, font=font(13), fill=MUTED)
    # axis
    d.line((x0, y0, x1, y0), fill="#b8c7c0", width=sc(1.5))
    d.line((x0, y1, x0, y0), fill="#b8c7c0", width=sc(1.5))
    # series
    for values, label, color, dashed, dots in series:
        points = [(x0 + (x1 - x0) * i / (len(DAYS) - 1), y0 - (y0 - y1) * v / ymax) for i, v in enumerate(values)]
        if dashed:
            for a, b in zip(points, points[1:]):
                # draw dashed line pieces
                dx, dy = b[0] - a[0], b[1] - a[1]
                length = (dx * dx + dy * dy) ** 0.5
                n = max(1, int(length / sc(18)))
                for k in range(n):
                    t0, t1 = k / n, min(1, (k + 0.56) / n)
                    d.line((a[0] + dx * t0, a[1] + dy * t0, a[0] + dx * t1, a[1] + dy * t1), fill=color, width=sc(3))
        else:
            d.line(points, fill=color, width=sc(4), joint="curve")
        if dots:
            for px, py in points:
                r = sc(5.5)
                d.ellipse((px - r, py - r, px + r, py + r), fill=color, outline="#fffdf8", width=sc(2))
    # legend
    lx, ly = sc(910), sc(100)
    for i, (values, label, color, dashed, dots) in enumerate(series):
        yy = ly + i * sc(34)
        if dashed:
            for k in range(3):
                d.line((lx + k * 22, yy + 12, lx + k * 22 + 13, yy + 12), fill=color, width=sc(4))
        else:
            d.line((lx, yy + 12, lx + 54, yy + 12), fill=color, width=sc(4))
            d.ellipse((lx + 22, yy + 6, lx + 34, yy + 18), fill=color, outline="#fffdf8", width=sc(2))
        d.text((lx + 70, yy - 2), label, font=font(15, True), fill=INK)
    # milestone annotations
    if kind == "progress":
        # target line at 100
        d.line((x0, y1, x1, y1), fill=GOLD, width=sc(1))
        # fill area for actual
        pts = [(x0 + (x1 - x0) * i / (len(DAYS) - 1), y0 - (y0 - y1) * v / ymax) for i, v in enumerate(ACTUAL_DONE)]
        overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        od.polygon(pts + [(x1, y0), (x0, y0)], fill=(227, 106, 61, 20))
        img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
        d = ImageDraw.Draw(img)
        # redraw series on top
        pts = [(x0 + (x1 - x0) * i / (len(DAYS) - 1), y0 - (y0 - y1) * v / ymax) for i, v in enumerate(ACTUAL_DONE)]
        d.line(pts, fill=ORANGE, width=sc(4), joint="curve")
        for px, py in pts:
            r = sc(5.5); d.ellipse((px - r, py - r, px + r, py + r), fill=ORANGE, outline="#fffdf8", width=sc(2))
    else:
        # Actual zero annotation
        px = x0 + (x1 - x0) * 12 / 13
        d.text((px - sc(150), y0 - sc(48)), "12/05 剩余 0 SP", font=font(14, True), fill=ORANGE)
        # finish flag
        r = sc(8); d.ellipse((x1 - r, y0 - r, x1 + r, y0 + r), outline=ORANGE, width=sc(3))
    img = img.resize((W, H), Image.LANCZOS)
    out = OUT / ("progress-curve.png" if kind == "progress" else "burndown-chart.png")
    img.save(out, optimize=True)
    print("saved", out, out.stat().st_size)


if __name__ == "__main__":
    chart("progress")
    chart("burndown")
