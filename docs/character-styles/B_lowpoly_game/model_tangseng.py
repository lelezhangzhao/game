# -*- coding: utf-8 -*-
"""B-tangseng · 唐僧 ×「B 低多边形游戏风」3D 原型（3 头身敦实低模）
展签：取经之主 · 九环锡杖
骨架（briefs.md 风格 B，四人统一）：总高≈3.6；腿=低边圆柱 flat=True sides=8；
身体椭球 detail=1 flat=True 心 y≈1.9 尺寸(0.56,0.75,0.45)；头 detail=1 flat=True 球心 y≈2.9 半径≈0.42；
全部硬边低模、大色块、少量金色点缀（金缘/锡杖环用低边 torus flat=True）。
识别锚点：光头+金色五佛冠（层叠方台） · 红袈裟 #b23a3a 金缘 #e8b84a · 九环锡杖（金杆+顶端小环） ·
金色头光（低边立环） · 胸前念珠 · 肤 #ffd9b8 · 平静慈眉
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

ROBE = '#b23a3a'   # 红袈裟
GOLD = '#e8b84a'   # 金缘 / 金饰
SKIN = '#ffd9b8'   # 肤色
PANTS = '#e8d8b4'  # 米色僧裤
SHOE = '#7a2e26'   # 深红僧鞋
BEAD = '#7a4a2e'   # 念珠（深褐）
INK = '#4a3328'    # 闭目线
BROW = '#6b4a34'   # 慈眉
LIP = '#a3543e'    # 微笑唇
GEM = '#c03028'    # 冠前宝珠

m = Model()

# ---- 腿：低边圆柱 flat sides=8（素色僧裤）+ 方台僧鞋
for sx in (-1, 1):
    m.rod(PANTS, (0.21 * sx, 0.02, 0.06), (0.21 * sx, 1.25, 0.06), 0.17, sides=8, flat=True)
    m.box(SHOE, (0.23 * sx, 0.08, 0.16), (0.30, 0.16, 0.30))

# ---- 身体：红袈裟低边椭球（心 y=1.9）+ 外张下摆（低边钟形袍）+ 三道金缘（低边水平 torus）
m.ball(ROBE, (0, 1.9, 0), (0.56, 0.75, 0.45), detail=1, flat=True)
m.lathe(ROBE, (0, 0, 0), [(0.02, 1.02), (0.44, 1.02), (0.54, 1.30), (0.46, 1.62), (0.02, 1.62)],
        sections=12, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 1.33, 0), 0.55, 0.032, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)
m.torus(GOLD, (0, 1.70, 0), 0.56, 0.032, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)
m.torus(GOLD, (0, 2.52, 0), 0.30, 0.030, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.24 * _math.cos(a), 2.05 + 0.21 * _math.sin(a), 0.44), 0.055, detail=1, flat=True)

# ---- 双臂（红袈裟低边衣袖 sides=8）：右手收掌握锡杖，左手捻胸前念珠
m.rod(ROBE, (0.50, 2.35, 0.02), (0.72, 2.05, 0.12), 0.15, sides=8, flat=True)
m.rod(ROBE, (0.72, 2.05, 0.12), (0.76, 1.96, 0.22), 0.125, sides=8, flat=True)
m.ball(SKIN, (0.80, 1.90, 0.24), 0.10, detail=1, flat=True)  # 右手（杖杆穿掌）
m.rod(ROBE, (-0.50, 2.35, 0.02), (-0.66, 2.10, 0.14), 0.15, sides=8, flat=True)
m.rod(ROBE, (-0.66, 2.10, 0.14), (-0.26, 2.02, 0.36), 0.125, sides=8, flat=True)
m.ball(SKIN, (-0.18, 2.00, 0.42), 0.095, detail=1, flat=True)

# ---- 九环锡杖：金杆拄地（低边圆柱 sides=8）+ 顶珠 + 顶端串挂 4 个小金环（九环示意，朝向错开）
m.rod(GOLD, (0.82, 0.0, 0.24), (0.82, 3.24, 0.24), 0.05, sides=8, flat=True, metal=True)
m.ball(GOLD, (0.82, 3.32, 0.24), 0.075, detail=1, flat=True, metal=True)
for k, y in enumerate((2.58, 2.72, 2.86, 3.00)):
    m.torus(GOLD, (0.82, y, 0.24), 0.13, 0.02, rot=(0, k * _math.pi / 4, 0),
            maj=12, mn=6, flat=True, metal=True)

# ---- 头：光头（肤，低边球）+ 双耳 + 平静慈眉（闭目方条/眉方条/微笑方条）
m.ball(SKIN, (0, 2.9, 0), 0.42, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(SKIN, (0.45 * sx, 2.86, 0), (0.06, 0.11, 0.07), detail=1, flat=True)
    m.box(INK, (0.21 * sx, 2.93, 0.38), (0.17, 0.04, 0.05))      # 闭目
    m.box(BROW, (0.23 * sx, 3.02, 0.365), (0.19, 0.035, 0.045))   # 慈眉
m.box(LIP, (0, 2.76, 0.40), (0.16, 0.04, 0.05))                   # 微笑

# ---- 金色五佛冠（低边层叠方台）：宽檐方台 + 两层收方 + 顶方珠 + 前宝珠 + 五佛点（冠顶至 y≈3.60）
m.box(GOLD, (0, 3.26, 0), (0.74, 0.10, 0.74), metal=True)   # 宽檐
m.box(GOLD, (0, 3.36, 0), (0.58, 0.12, 0.58), metal=True)   # 中台
m.box(GOLD, (0, 3.46, 0), (0.40, 0.10, 0.40), metal=True)   # 上台
m.box(GOLD, (0, 3.56, 0), (0.18, 0.10, 0.18), metal=True)   # 顶方珠
m.box(GEM, (0, 3.40, 0.30), (0.14, 0.14, 0.10))             # 冠前宝珠
for x in (-0.20, -0.10, 0.0, 0.10, 0.20):
    m.box(GOLD, (x, 3.33, 0.27), (0.07, 0.07, 0.06), metal=True)  # 五佛点

# ---- 金色头光：头后低边立式细圆环（z=-0.64，冠檐之外，无穿插）
m.torus(GOLD, (0, 3.0, -0.64), 0.34, 0.03, maj=20, mn=8, flat=True, metal=True)

# ---- 导出 / 校验 / 渲染
st = m.stats()
m.export_glb('models/tangseng.glb')
info = validate_glb('models/tangseng.glb')
png = render_character(m, 'tangseng', 'renders')
print('tangseng parts=%d triangles=%d size=%s min=%s max=%s' %
      (st['parts'], st['triangles'], st['size'], st['min'], st['max']))
print('glb bytes=%d nodes=%d meshes=%d materials=%d triangles=%d' %
      (info['bytes'], info['nodes'], info['meshes'], info['materials'], info['triangles']))
print('main render: %s' % png)
