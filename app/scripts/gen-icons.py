#!/usr/bin/env python3
"""生成《西游 · 八十一难》Android 启动图标（朱砂方印 + 纸色「难」）。

用法：python3 app/scripts/gen-icons.py [--res app/android/app/src/main/res]
依赖：Pillow + 系统中文字体（Noto Serif CJK。
说明：android/ 不入库，重新 cap add android 后重跑本脚本即可恢复图标。
"""
import argparse
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ACCENT = (168, 50, 42, 255)   # 朱砂 #a8322a
PAPER = (246, 243, 234, 255)  # 纸色 #f6f3ea
FONT_CANDIDATES = [
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
]

DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FG_SCALE = 2.25  # adaptive foreground = 108dp，相对于 legacy 48dp


def draw_glyph(draw, box, size, color=PAPER):
    """在 box=(x,y,w,h) 内居中绘制「难」。"""
    x, y, w, h = box
    font = ImageFont.truetype(pick_font_path(), int(h * 0.86), index=pick_font_index())
    l, t, r, b = font.getbbox("难")
    gw, gh = r - l, b - t
    draw.text((x + (w - gw) / 2 - l, y + (h - gh) / 2 - t), "难", font=font, fill=color)


_FONT_PATH = None
_FONT_INDEX = 0


def pick_font_path():
    return _FONT_PATH or FONT_CANDIDATES[0]


def pick_font_index():
    return _FONT_INDEX


def resolve_font():
    global _FONT_PATH, _FONT_INDEX
    for path in FONT_CANDIDATES:
        if not os.path.exists(path):
            continue
        for idx in range(0, 5):
            try:
                font = ImageFont.truetype(path, 40, index=idx)
            except Exception:
                break
            if font.getbbox("难")[2] > 0:
                _FONT_PATH, _FONT_INDEX = path, idx
                return
    raise SystemExit("未找到可用中文字体（Noto Serif/Sans CJK）")


def legacy_icon(size, rounded):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = int(size * 0.22) if rounded else int(size * 0.12)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=r, fill=ACCENT)
    # 内纸线方框（阴文印的边）
    inset = max(2, int(size * 0.1))
    lw = max(1, int(size * 0.028))
    d.rounded_rectangle(
        (inset, inset, size - 1 - inset, size - 1 - inset),
        radius=max(2, int(r * 0.5)), outline=PAPER, width=lw,
    )
    draw_glyph(d, (int(size * 0.2), int(size * 0.18), int(size * 0.6), int(size * 0.6)), size)
    return im


def round_icon(size):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((0, 0, size - 1, size - 1), fill=ACCENT)
    inset = max(2, int(size * 0.09))
    lw = max(1, int(size * 0.024))
    d.ellipse((inset, inset, size - 1 - inset, size - 1 - inset), outline=PAPER, width=lw)
    draw_glyph(d, (int(size * 0.24), int(size * 0.22), int(size * 0.52), int(size * 0.52)), size)
    return im


def foreground(px):
    """adaptive icon 前景：透明画布，字形限制在中心安全区（≈61%）。"""
    im = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    side = int(px * 0.42)
    draw_glyph(d, ((px - side) // 2, (px - side) // 2 + int(px * 0.01), side, side), px)
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--res", default=os.path.join(os.path.dirname(__file__), "..", "android",
                                                  "app", "src", "main", "res"))
    args = ap.parse_args()
    res = os.path.abspath(args.res)
    if not os.path.isdir(res):
        sys.exit("res 目录不存在：" + res + "（先 npx cap add android）")
    resolve_font()

    for dens, base in DENSITIES.items():
        folder = os.path.join(res, "mipmap-" + dens)
        os.makedirs(folder, exist_ok=True)
        legacy_icon(base, rounded=True).save(os.path.join(folder, "ic_launcher.png"))
        round_icon(base).save(os.path.join(folder, "ic_launcher_round.png"))
        fg = int(round(base * FG_SCALE))
        foreground(fg).save(os.path.join(folder, "ic_launcher_foreground.png"))

    colors = os.path.join(res, "values", "ic_launcher_background.xml")
    with open(colors, "w", encoding="utf-8") as fh:
        fh.write('<?xml version="1.0" encoding="utf-8"?>\n'
                 '<resources>\n'
                 '    <color name="ic_launcher_background">#A8322A</color>\n'
                 '</resources>\n')

    n = len(glob.glob(os.path.join(res, "mipmap-*", "ic_launcher*.png")))
    print("icons generated:", n, "files ->", res)


if __name__ == "__main__":
    main()
