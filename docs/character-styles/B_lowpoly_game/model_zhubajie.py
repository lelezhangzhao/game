# -*- coding: utf-8 -*-
"""B-zhubajie · 猪八戒 ×「B 低多边形游戏风」3D 原型（3 头身敦实低模）
展签：二师兄 · 九齿钉耙
骨架（briefs.md 风格 B，四人统一）：总高≈3.6；腿=低边圆柱 flat=True sides=8；
身体椭球 detail=1 flat=True 心 y≈1.9 尺寸(0.56,0.75,0.45)；头 detail=1 flat=True 球心 y≈2.9 半径≈0.42；
全部硬边低模、大色块、少量金色点缀（金带/金箍用低边 torus flat=True）。
识别锚点：粉猪皮 #e8a8a0 大耳猪鼻圆肚 · 小僧帽（深蓝八棱） · 蓝甲 #4a6a8a 深蓝 #26323f ·
钉耙扛肩（方盒横梁+锥齿） · 憨笑 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

PINK = '#e8a8a0'    # 粉猪皮（锚点）
PINK_D = '#d68f8a'  # 深粉（鼻基环/肚脐）
BLUE = '#4a6a8a'    # 蓝甲
DBLUE = '#26323f'   # 深蓝（肩甲/战裙/僧帽/裤）
GOLD = '#e8b84a'   # 金饰（B 系列统一金色）
WOOD = '#7a5836'    # 耙杆木色
BEAD = '#7a4a2e'    # 念珠（深褐）
SHOE = '#1a222e'    # 深色短靴
INK = '#4a3328'     # 闭目线
BROW = '#6b4a34'    # 眉
LIP = '#a3543e'     # 嘴
WHITE = '#f7f2e8'   # 獠牙
BLUSH = '#f0938a'   # 腮红
NOSTRIL = '#7a3b35' # 鼻孔

m = Model()

# ---- 腿：低边圆柱 flat sides=8（深蓝裤）+ 方头短靴
for sx in (-1, 1):
    m.rod(DBLUE, (0.24 * sx, 0.02, 0.06), (0.24 * sx, 1.12, 0.06), 0.18, sides=8, flat=True)
    m.box(SHOE, (0.26 * sx, 0.09, 0.18), (0.34, 0.18, 0.34))

# ---- 身体：蓝甲低边椭球（心 y=1.9）+ 深蓝十棱战裙 + 腰间金带（低边 torus）
m.ball(BLUE, (0, 1.9, 0), (0.56, 0.75, 0.45), detail=1, flat=True)
m.lathe(DBLUE, (0, 0, 0), [(0.02, 1.00), (0.44, 1.02), (0.55, 1.34), (0.46, 1.60), (0.02, 1.60)],
        sections=10, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 1.08, 0), 0.49, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 粉皮圆肚（露腹）+ 肚脐
m.ball(PINK, (0, 1.60, 0.18), (0.36, 0.40, 0.33), detail=1, flat=True)
m.ball(PINK_D, (0, 1.42, 0.50), 0.032, detail=1, flat=True)

# ---- 深蓝肩甲（低边椭球）+ 金甲钉
for sx in (-1, 1):
    m.ball(DBLUE, (0.52 * sx, 2.32, 0), (0.20, 0.15, 0.18), detail=1, flat=True)
    m.ball(GOLD, (0.56 * sx, 2.42, 0.12), 0.04, detail=1, flat=True, metal=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.24 * _math.cos(a), 2.20 + 0.19 * _math.sin(a), 0.46), 0.055, detail=1, flat=True)

# ---- 双臂（蓝甲低边衣袖 sides=8）：右手前握耙杆，左手搭圆肚
m.rod(BLUE, (0.50, 2.30, 0.02), (0.70, 2.02, 0.16), 0.14, sides=8, flat=True)
m.rod(BLUE, (0.70, 2.02, 0.16), (0.66, 1.82, 0.28), 0.115, sides=8, flat=True)
m.ball(PINK, (0.66, 1.80, 0.30), 0.10, detail=1, flat=True)
m.rod(BLUE, (-0.50, 2.30, 0.02), (-0.70, 2.00, 0.16), 0.14, sides=8, flat=True)
m.rod(BLUE, (-0.70, 2.00, 0.16), (-0.30, 1.78, 0.42), 0.115, sides=8, flat=True)
m.ball(PINK, (-0.20, 1.74, 0.48), 0.10, detail=1, flat=True)

# ---- 九齿钉耙扛肩：木杆（低边 sides=8）自右手过右肩扬向头后上方 + 底端金帽 + 顶端金箍
m.rod(WOOD, (0.64, 1.68, 0.36), (0.82, 3.30, -0.40), 0.055, sides=8, flat=True)
m.ball(GOLD, (0.64, 1.68, 0.36), 0.068, detail=1, flat=True, metal=True)
m.rod(GOLD, (0.80, 3.12, -0.32), (0.82, 3.32, -0.41), 0.064, sides=8, flat=True, metal=True)

# ---- 耙头：金方盒横梁 + 两端金球 + 九齿锥齿（外倾成扇，中间高两边低）
m.box(GOLD, (0.82, 3.30, -0.40), (0.80, 0.11, 0.11), metal=True)
m.ball(GOLD, (0.42, 3.30, -0.40), 0.055, detail=1, flat=True, metal=True)
m.ball(GOLD, (1.22, 3.30, -0.40), 0.055, detail=1, flat=True, metal=True)
for i in range(9):
    s = (i - 4) / 4.0
    m.cone(GOLD, (0.82 + 0.34 * s, 3.355, -0.40), 0.034, 0.19 - 0.045 * abs(s),
           rot=(-1.5708, 0, -0.38 * s), sides=6, flat=True, metal=True)

# ---- 头：粉猪皮低边球 + 大耳（外张）+ 八棱猪鼻（短粗筒 + 基环 + 双鼻孔）
m.ball(PINK, (0, 2.9, 0), 0.42, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(PINK, (0.50 * sx, 2.99, -0.05), (0.09, 0.22, 0.16), rot=(0, 0, -0.35 * sx),
           detail=1, flat=True)
m.rod(PINK, (0, 2.80, 0.36), (0, 2.80, 0.57), 0.14, sides=8, flat=True)
m.torus(PINK_D, (0, 2.80, 0.385), 0.14, 0.02, maj=8, mn=6, flat=True)
for sx in (-1, 1):
    m.ball(NOSTRIL, (0.05 * sx, 2.82, 0.555), 0.022, detail=1, flat=True)

# ---- 憨笑：闭目方条 + 眉方条 + 咧嘴 + 腮红 + 小獠牙（锥齿上指）
for sx in (-1, 1):
    m.box(INK, (0.16 * sx, 2.98, 0.39), (0.17, 0.04, 0.05))
    m.box(BROW, (0.18 * sx, 3.06, 0.375), (0.19, 0.035, 0.045))
    m.ball(BLUSH, (0.26 * sx, 2.80, 0.315), (0.07, 0.05, 0.03), detail=1, flat=True)
    m.cone(WHITE, (0.12 * sx, 2.63, 0.30), 0.026, 0.085, rot=(-1.5708, 0, 0), sides=6, flat=True)
m.box(LIP, (0, 2.70, 0.355), (0.22, 0.045, 0.05))

# ---- 小僧帽：深蓝八棱瓜皮帽（低边 lathe）+ 金带 + 顶珠，帽顶珠至 y≈3.55
m.lathe(DBLUE, (0, 0, 0), [(0.02, 3.14), (0.44, 3.16), (0.46, 3.22), (0.38, 3.32),
                           (0.24, 3.42), (0.08, 3.48), (0.02, 3.48)],
        sections=8, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 3.19, 0), 0.455, 0.028, rot=(1.5708, 0, 0), maj=8, mn=6, flat=True, metal=True)
m.ball(GOLD, (0, 3.50, 0), 0.045, detail=1, flat=True, metal=True)

# ---- 导出 / 校验 / 渲染
st = m.stats()
m.export_glb('models/zhubajie.glb')
info = validate_glb('models/zhubajie.glb')
png = render_character(m, 'zhubajie', 'renders')
print('zhubajie parts=%d triangles=%d size=%s min=%s max=%s' %
      (st['parts'], st['triangles'], st['size'], st['min'], st['max']))
print('glb bytes=%d nodes=%d meshes=%d materials=%d triangles=%d' %
      (info['bytes'], info['nodes'], info['meshes'], info['materials'], info['triangles']))
print('main render: %s' % png)
