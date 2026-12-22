# -*- coding: utf-8 -*-
"""A-tangseng · 唐僧 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版）
展签：取经之主 · 九环锡杖
骨架（briefs.md 风格 A 更新版）：总高≈2.9；腿粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.30；
头球心 y≈2.22 半径(0.52,0.50,0.48)；短臂短足；一律光滑图元（detail=2, flat=False）。
识别锚点：光头+金色五佛冠 · 红袈裟 #b23a3a 金缘 #e8b84a · 九环锡杖(金杆+顶端串挂小金环) ·
金色头光(头后上方立式细环) · 胸前念珠 · 肤 #ffd9b8 · 平静慈眉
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
BLUSH = '#f0a58c'  # 腮红
GEM = '#c03028'    # 冠前宝珠

m = Model()

# ---- 腿柱粗短 y 0→0.72 r=0.24（素色僧裤）+ 短足僧鞋
for sx in (-1, 1):
    m.rod(PANTS, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.72, 0.05), 0.24, sides=20)
    m.ball(SHOE, (0.27 * sx, 0.075, 0.20), (0.16, 0.075, 0.21), detail=1)

# ---- 身体：红袈裟椭球（心 y=1.30）+ 外张下摆（钟形袍）+ 三道金缘（下摆/腰间/领口）
m.ball(ROBE, (0, 1.30, 0), (0.62, 0.72, 0.52))
m.lathe(ROBE, (0, 0, 0), [(0.02, 0.72), (0.52, 0.72), (0.57, 0.96), (0.51, 1.20), (0.02, 1.20)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 0.745, 0), 0.52, 0.028, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 0.96, 0), 0.578, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.76, 0), 0.435, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)

# ---- 胸前念珠（9 颗深褐珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.21 * _math.cos(a), 1.42 + 0.20 * _math.sin(a), 0.49), 0.048, detail=1)

# ---- 短臂（红袈裟衣袖）：右手收掌握锡杖，左手捻胸前念珠
m.rod(ROBE, (0.55, 1.66, 0.05), (0.66, 1.44, 0.20), 0.13, sides=20)
m.rod(ROBE, (0.66, 1.44, 0.20), (0.70, 1.32, 0.28), 0.115, sides=20)
m.ball(SKIN, (0.70, 1.30, 0.28), 0.105, detail=1)  # 右手收掌（杖杆穿掌）
m.rod(ROBE, (-0.55, 1.66, 0.05), (-0.68, 1.46, 0.18), 0.13, sides=20)
m.rod(ROBE, (-0.68, 1.46, 0.18), (-0.12, 1.28, 0.42), 0.115, sides=20)
m.ball(SKIN, (-0.10, 1.27, 0.45), 0.095, detail=1)

# ---- 九环锡杖：金杆拄地 + 顶珠 + 顶端串挂 4 个小金环（九环示意，朝向错开）
m.rod(GOLD, (0.70, 0.0, 0.28), (0.70, 2.66, 0.28), 0.042, sides=20, metal=True)
m.ball(GOLD, (0.70, 2.70, 0.28), 0.055, detail=1, metal=True)
for k, y in enumerate((2.20, 2.34, 2.48, 2.62)):
    m.torus(GOLD, (0.70, y, 0.28), 0.10, 0.015, rot=(0, k * _math.pi / 4, 0), maj=18, mn=8, metal=True)

# ---- 头：光头（肤）+ 双耳 + 平静慈眉（闭目/眉/微笑/腮红）
m.ball(SKIN, (0, 2.22, 0), (0.52, 0.50, 0.48))
for sx in (-1, 1):
    m.ball(SKIN, (0.53 * sx, 2.18, 0), (0.05, 0.10, 0.06), detail=1)
    m.ball(BLUSH, (0.30 * sx, 2.11, 0.372), (0.075, 0.05, 0.028), detail=1)
    # 闭目（浅弧两口）
    m.rod(INK, (0.31 * sx, 2.21, 0.385), (0.21 * sx, 2.232, 0.44), 0.016, sides=10)
    m.rod(INK, (0.21 * sx, 2.232, 0.44), (0.11 * sx, 2.21, 0.47), 0.016, sides=10)
    # 慈眉
    m.rod(BROW, (0.34 * sx, 2.29, 0.37), (0.14 * sx, 2.31, 0.462), 0.013, sides=10)
# 微笑
m.rod(LIP, (-0.09, 2.07, 0.45), (0.0, 2.098, 0.46), 0.015, sides=12)
m.rod(LIP, (0.0, 2.098, 0.46), (0.09, 2.07, 0.45), 0.015, sides=12)

# ---- 金色五佛冠（毗卢帽式：宽檐 + 圆顶 + 前宝珠 + 五佛点 + 顶珠）冠顶珠至 y≈2.86
m.lathe(GOLD, (0, 0, 0), [(0.02, 2.40), (0.50, 2.40), (0.50, 2.44), (0.41, 2.52),
                           (0.39, 2.62), (0.27, 2.70), (0.08, 2.76), (0.02, 2.76)],
        sections=32, rot=(-1.5708, 0, 0), metal=True)
m.ball(GOLD, (0, 2.81, 0), 0.05, detail=1, metal=True)
m.ball(GEM, (0, 2.52, 0.41), 0.055, detail=1)
for x in (-0.28, -0.14, 0.0, 0.14, 0.28):
    z = _math.sqrt(0.37 ** 2 - x ** 2) + 0.02
    m.ball(GOLD, (x, 2.58, z), 0.035, detail=1, metal=True)

# ---- 金色头光：头后正上方立式细圆环（z=-0.60，在冠半径 0.50 之外，无穿插）
m.torus(GOLD, (0, 2.88, -0.60), 0.22, 0.018, maj=32, mn=8, metal=True)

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
