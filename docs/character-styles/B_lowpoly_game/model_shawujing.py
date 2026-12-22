# -*- coding: utf-8 -*-
"""B-shawujing · 沙僧 ×「B 低多边形游戏风」3D 原型（3 头身敦实低模）
展签：三师弟 · 降妖宝杖
骨架（briefs.md 风格 B，四人统一）：总高≈3.6；腿=低边圆柱 flat=True sides=8；
身体椭球 detail=1 flat=True 心 y≈1.9 尺寸(0.56,0.75,0.45)；头 detail=1 flat=True 球心 y≈2.9 半径≈0.42；
全部硬边低模、大色块、少量金色点缀（金发环/杖环/月牙刃用低边 torus/path flat=True）。
识别锚点：月牙铲（长柄拄地、金月牙刃） · 深肤 #c98a63 · 深黑发髻+短须 #3d3540 · 青蓝甲 #2f4a5a/#1f2a33 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

SKIN = '#c98a63'   # 深肤
HAIR = '#3d3540'   # 深黑发髻 + 短须 + 剑眉
ARMOR = '#2f4a5a'  # 青蓝甲（甲身/衣袖）
DEEP = '#1f2a33'   # 深蓝（战裙/战裤/肩甲）
GOLD = '#e8b84a'   # 金饰（腰环/发环/杖环/月牙刃）
WOOD = '#6b4a34'   # 铲柄深木
BEAD = '#7a4a2e'   # 念珠（深褐）
BOOT = '#2b2320'   # 皂靴
INK = '#241d18'    # 坚毅眉眼/抿唇

m = Model()

# ---- 腿：低边圆柱 flat sides=8（深蓝战裤）+ 方台皂靴
for sx in (-1, 1):
    m.rod(DEEP, (0.21 * sx, 0.02, 0.06), (0.21 * sx, 1.25, 0.06), 0.17, sides=8, flat=True)
    m.box(BOOT, (0.23 * sx, 0.08, 0.16), (0.30, 0.16, 0.30))

# ---- 身体：青蓝甲低边椭球（心 y=1.9）+ 深蓝战裙（低边钟形）+ 金腰带（低边水平 torus）
m.ball(ARMOR, (0, 1.9, 0), (0.56, 0.75, 0.45), detail=1, flat=True)
m.lathe(DEEP, (0, 0, 0), [(0.02, 1.02), (0.44, 1.02), (0.54, 1.30), (0.46, 1.62), (0.02, 1.62)],
        sections=12, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 1.66, 0), 0.56, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 双肩甲（低边扁球）
for sx in (-1, 1):
    m.ball(DEEP, (0.50 * sx, 2.28, 0), (0.14, 0.08, 0.16), detail=1, flat=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.24 * _math.cos(a), 2.02 + 0.20 * _math.sin(a), 0.46), 0.055, detail=1, flat=True)

# ---- 双臂（青蓝衣袖 sides=8）：右手拄铲柄，左手捻胸前念珠
m.rod(ARMOR, (0.50, 2.35, 0.02), (0.72, 2.05, 0.14), 0.15, sides=8, flat=True)
m.rod(ARMOR, (0.72, 2.05, 0.14), (0.80, 1.88, 0.24), 0.125, sides=8, flat=True)
m.ball(SKIN, (0.84, 1.82, 0.25), 0.10, detail=1, flat=True)   # 右手（握柄）
m.rod(ARMOR, (-0.50, 2.35, 0.02), (-0.66, 2.10, 0.14), 0.15, sides=8, flat=True)
m.rod(ARMOR, (-0.66, 2.10, 0.14), (-0.26, 2.00, 0.36), 0.125, sides=8, flat=True)
m.ball(SKIN, (-0.18, 1.99, 0.42), 0.095, detail=1, flat=True)  # 左手（捻珠）

# ---- 降妖宝杖·月牙铲：深木长柄拄地（sides=8）+ 双金环 + 金月牙刃（低边弧管，双尖朝上，顶 y≈3.6）
m.rod(WOOD, (0.86, 0.0, 0.25), (0.86, 3.20, 0.25), 0.055, sides=8, flat=True)
for y in (2.06, 3.02):
    m.torus(GOLD, (0.86, y, 0.25), 0.075, 0.02, rot=(1.5708, 0, 0), maj=12, mn=6, flat=True, metal=True)
pts = [(0.86 + 0.30 * _math.cos(_math.radians(a)), 3.44 + 0.30 * _math.sin(_math.radians(a)), 0.25)
       for a in range(150, 391, 40)]
m.path(GOLD, pts, 0.05, sides=6, flat=True, metal=True)

# ---- 头：深肤低边球 + 双耳 + 坚毅眉眼（剑眉/睁目/抿唇）+ 八字短须 + 下巴短须
m.ball(SKIN, (0, 2.9, 0), 0.42, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(SKIN, (0.45 * sx, 2.86, 0), (0.06, 0.11, 0.07), detail=1, flat=True)
    m.box(INK, (0.21 * sx, 2.93, 0.38), (0.14, 0.05, 0.05))                           # 睁目
    m.box(HAIR, (0.23 * sx, 3.03, 0.365), (0.19, 0.04, 0.045), rot=(0, 0, 0.25 * sx))  # 剑眉（内端压低）
    m.box(HAIR, (0.12 * sx, 2.72, 0.40), (0.16, 0.035, 0.04), rot=(0, 0, -0.35 * sx))  # 八字须
m.box(INK, (0, 2.76, 0.40), (0.14, 0.045, 0.05))    # 抿唇
m.box(HAIR, (0, 2.66, 0.36), (0.20, 0.10, 0.10))    # 下巴短须

# ---- 深黑发髻：低边发壳 + 顶髻 + 金发环
m.ball(HAIR, (0, 2.99, -0.08), (0.44, 0.40, 0.40), detail=1, flat=True)
m.ball(HAIR, (0, 3.36, -0.10), 0.15, detail=1, flat=True)
m.torus(GOLD, (0, 3.30, -0.10), 0.15, 0.025, rot=(1.5708, 0, 0), maj=12, mn=6, flat=True, metal=True)

# ---- 导出 / 校验 / 渲染
st = m.stats()
m.export_glb('models/shawujing.glb')
info = validate_glb('models/shawujing.glb')
png = render_character(m, 'shawujing', 'renders')
print('shawujing parts=%d triangles=%d size=%s min=%s max=%s' %
      (st['parts'], st['triangles'], st['size'], st['min'], st['max']))
print('glb bytes=%d nodes=%d meshes=%d materials=%d triangles=%d' %
      (info['bytes'], info['nodes'], info['meshes'], info['materials'], info['triangles']))
print('main render: %s' % png)
