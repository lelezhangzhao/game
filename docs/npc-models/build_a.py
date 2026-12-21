#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""渲染 A 版角色：按组生成 SVG/PNG 与组内总览图，供 3 个 Agent 并行使用。

    python3 build_a.py --group g1
    python3 build_a.py --group g2 --only yinjiangjun,huangfengguai
"""
import argparse
import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from gen_a import render_svg  # noqa: E402
import cairosvg  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

GROUPS = {'g1': 'specs_g1', 'g2': 'specs_g2', 'g3': 'specs_g3'}
CORE = ('tangseng', 'sunwukong', 'zhubajie', 'shawujing')
OUT_ROOT = '/tmp/a_render'
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'


def load(group):
    mod = importlib.import_module(GROUPS[group])
    reg = dict(mod.ALL)
    for p in mod.SPECS:
        if p.get('members'):
            p['_members'] = [reg[m] for m in p['members'] if m in reg]
    return mod.SPECS, reg


def ink_ratio(png_path):
    im = Image.open(png_path).convert('RGBA')
    a = im.getchannel('A')
    hist = a.histogram()
    solid = sum(hist[40:])
    return solid / float(im.width * im.height)


def render_one(p, outdir, view=None, tag=None):
    name = p['id'] + (('_' + tag) if tag else '')
    svg = render_svg(p, 'u_' + name, view=view)
    open(os.path.join(outdir, name + '.svg'), 'w').write(svg)
    png = os.path.join(outdir, name + '.png')
    cairosvg.svg2png(bytestring=svg.encode('utf-8'), write_to=png,
                     output_width=380, output_height=400)
    return png


def sheet(items, out):
    cols, tw, th = 5, 250, 272
    rows = max(1, (len(items) + cols - 1) // cols)
    img = Image.new('RGBA', (cols * tw, rows * th), (244, 237, 224, 255))
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 20)
    for i, (name, png) in enumerate(items):
        x, y = (i % cols) * tw, (i // cols) * th
        im = Image.open(png).convert('RGBA').resize((238, 250))
        img.alpha_composite(im, (x + 6, y))
        d.text((x + 8, y + 250), name, font=font, fill=(40, 30, 30, 255))
    img.convert('RGB').save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--group', required=True, choices=list(GROUPS))
    ap.add_argument('--only', default='')
    args = ap.parse_args()

    specs, _ = load(args.group)
    only = set(x for x in args.only.split(',') if x)
    outdir = os.path.join(OUT_ROOT, args.group)
    os.makedirs(outdir, exist_ok=True)
    items, bad = [], []
    for p in specs:
        if p.get('hidden'):
            continue
        if only and p['id'] not in only:
            continue
        png = render_one(p, outdir)
        ratio = ink_ratio(png)
        if ratio < 0.03:
            bad.append((p['id'], ratio))
        items.append((p['name'], png))
        if p['id'] in CORE:
            for v in ('front', 'side', 'back'):
                render_one(p, outdir, view=v, tag=v)
    if items:
        sheet(items, os.path.join(outdir, 'sheet_%s.png' % args.group))
    print('group=%s rendered=%d blank=%s' % (args.group, len(items), bad or 'none'))


if __name__ == '__main__':
    main()
