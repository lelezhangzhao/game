# -*- coding: utf-8 -*-
"""拼版：各风格四人卡页(sheet.png/三视图) + 三风格竖排总对比图。用法：python3 compose_sheets.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from xy3d import make_sheet, make_3view_sheet
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CHARS = [('tangseng', '唐僧', '取经之主 · 九环锡杖'),
         ('sunwukong', '孙悟空', '大师兄 · 金箍棒'),
         ('zhubajie', '猪八戒', '二师兄 · 九齿钉耙'),
         ('shawujing', '沙悟净', '三师弟 · 降妖宝杖')]
STYLES = [('A_round_figurine', 'A · 圆润国风手办'),
          ('B_lowpoly_game', 'B · 低多边形游戏风'),
          ('C_painted_woodpuppet', 'C · 彩绘木雕戏偶')]

sheets = []
for d, title in STYLES:
    rdir = os.path.join(ROOT, d, 'renders')
    items = [{'name': n, 'role': role, 'png': os.path.join(rdir, c + '.png')} for c, n, role in CHARS]
    if not all(os.path.exists(it['png']) for it in items):
        print('skip', d, '(renders not complete)')
        continue
    s = os.path.join(rdir, 'sheet.png')
    make_sheet(items, title + ' · 师徒四人', s)
    make_3view_sheet(items, title + ' 三视图', os.path.join(rdir, 'sheet_3view.png'))
    sheets.append(s)
    print('ok', s)

if len(sheets) == 3:
    ims = [Image.open(p) for p in sheets]
    w = max(i.width for i in ims)
    total = Image.new('RGB', (w, sum(i.height for i in ims) + 40), '#f4eddc')
    y = 20
    for i in ims:
        total.paste(i, ((w - i.width) // 2, y))
        y += i.height + 20
    out = os.path.join(ROOT, '师徒四人_三风格对比.png')
    total.save(out)
    print('ok', out)
