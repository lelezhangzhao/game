#!/usr/bin/env python3
"""生成《一路向西》Android 启动图标（师徒四人西行厚涂插画）。

用法：python3 app/scripts/gen-icons.py [--res app/android/app/src/main/res]
依赖：Pillow；源图默认 app/assets/logo.png（1024 圆角方形母版）。
说明：android/ 不入库，重新 cap add android 后重跑本脚本即可恢复图标。
"""
import argparse
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

BG_COLOR = (107, 28, 18, 255)   # 深朱砂 #6b1c12，adaptive 背景与外圈底色
DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FG_SCALE = 2.25  # adaptive foreground = 108dp，相对于 legacy 48dp
ART_RATIO = 64 / 108  # adaptive 前景里画面占 108dp 画布的 64dp，完整落在 72dp 可视区
ROUND_RATIO = 0.889   # 圆形图标里画面直径占比（与 adaptive 圆形遮罩一致）


def load_master(path):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    if w != h:
        side = min(w, h)
        im = im.crop(((w - side) // 2, (h - side) // 2, (w + side) // 2, (h + side) // 2))
    return im


def legacy_icon(master, size):
    """传统圆角方形图标（Android 7.x / 桌面快捷方式）。"""
    return master.resize((size, size), Image.LANCZOS)


def round_icon(master, size):
    """圆形图标：深朱砂底 + 完整画面居中。"""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((0, 0, size - 1, size - 1), fill=BG_COLOR)
    side = int(round(size * ROUND_RATIO))
    art = master.resize((side, side), Image.LANCZOS)
    im.alpha_composite(art, ((size - side) // 2, (size - side) // 2))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    im.putalpha(mask)
    return im


def foreground(px):
    """adaptive icon 前景：透明画布，画面居中缩放并带轻微落影。"""
    side = int(round(px * ART_RATIO))
    art = _MASTER.resize((side, side), Image.LANCZOS)
    x = (px - side) // 2
    y = (px - side) // 2
    shadow = Image.new("RGBA", (side, side), (10, 4, 2, 255))
    shadow.putalpha(art.getchannel("A").point(lambda a: int(a * 0.35)))
    layer = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    layer.alpha_composite(shadow, (x, y + max(1, int(px * 0.012))))
    layer = layer.filter(ImageFilter.GaussianBlur(radius=max(1, px * 0.02)))
    layer.alpha_composite(art, (x, y))
    return layer


def main():
    global _MASTER
    ap = argparse.ArgumentParser()
    ap.add_argument("--res", default=os.path.join(os.path.dirname(__file__), "..", "android",
                                                  "app", "src", "main", "res"))
    ap.add_argument("--source", default=os.path.join(os.path.dirname(__file__), "..", "assets", "logo.png"))
    args = ap.parse_args()
    res = os.path.abspath(args.res)
    if not os.path.isdir(res):
        sys.exit("res 目录不存在：" + res + "（先 npx cap add android）")
    source = os.path.abspath(args.source)
    if not os.path.isfile(source):
        sys.exit("图标源文件不存在：" + source)
    _MASTER = load_master(source)

    for dens, base in DENSITIES.items():
        folder = os.path.join(res, "mipmap-" + dens)
        os.makedirs(folder, exist_ok=True)
        legacy_icon(_MASTER, base).save(os.path.join(folder, "ic_launcher.png"))
        round_icon(_MASTER, base).save(os.path.join(folder, "ic_launcher_round.png"))
        fg = int(round(base * FG_SCALE))
        foreground(fg).save(os.path.join(folder, "ic_launcher_foreground.png"))

    colors = os.path.join(res, "values", "ic_launcher_background.xml")
    with open(colors, "w", encoding="utf-8") as fh:
        fh.write('<?xml version="1.0" encoding="utf-8"?>\n'
                 '<resources>\n'
                 '    <color name="ic_launcher_background">#6B1C12</color>\n'
                 '</resources>\n')

    n = len(glob.glob(os.path.join(res, "mipmap-*", "ic_launcher*.png")))
    print("icons generated:", n, "files ->", res)


if __name__ == "__main__":
    main()
