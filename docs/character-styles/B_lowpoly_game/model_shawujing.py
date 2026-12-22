# -*- coding: utf-8 -*-
"""B-shawujing · 沙僧 ×「B 低多边形游戏风」3D 原型（3 头身敦实低模·回炉版）
展签：三师弟 · 降妖宝杖
骨架（briefs.md 风格 B 回炉版）：总高≈3.6；腿=低边圆柱 flat=True sides=8；
身体椭球 detail=1 flat=True 心 y≈1.88 尺寸(0.56,0.74,0.45)；头 detail=1 flat=True 球心 y≈2.82 半径≈0.46。
五官硬标准：白眼片×2+黑瞳×2+白高光点×2+粉腮红×2+坚毅抿嘴（深肤上拉对比，全 flat=True）；
道具放大 1.3 倍：月牙铲（深木长柄+双金环+金月弧刃双尖朝上）；零件 ≥40；
发髻分层（发帽+刘海+顶髻+金发环）+ 须分层（髭+颊须+下巴须）；方盒肩甲/腹甲层次+金边。
识别锚点：月牙铲 · 深肤 #c98a63 · 深黑发髻+短须 #3d3540 · 青蓝甲 #2f4a5a/#1f2a33 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

SKIN = '#c98a63'   # 深肤
HAIR = '#3d3540'   # 深黑发髻/须/剑眉
ARMOR = '#2f4a5a'  # 青蓝甲（甲身/衣袖）
DEEP = '#1f2a33'   # 深蓝（战裙/战裤/肩甲/护颈）
GOLD = '#e8b84a'   # 金饰（金边/腰环/发环/杖环/月牙刃）
WOOD = '#6b4a34'   # 铲柄深木
BEAD = '#7a4a2e'   # 念珠（深褐）
BOOT = '#2b2320'   # 皂靴
EYEW = '#fdf6ea'   # 白眼片
PUPIL = '#1d1512'  # 黑瞳
SPARK = '#ffffff'  # 白高光点
BLUSH = '#e0705e'  # 粉腮红（深肤上拉对比）
LIP = '#7a3a2a'    # 坚毅抿嘴

m = Model()

# ---- 腿：低边圆柱 flat sides=8（深蓝战裤）+ 方台皂靴
for sx in (-1, 1):
    m.rod(DEEP, (0.21 * sx, 0.02, 0.06), (0.21 * sx, 1.25, 0.06), 0.17, sides=8, flat=True)
    m.box(BOOT, (0.23 * sx, 0.08, 0.16), (0.30, 0.16, 0.30))

# ---- 身体：青蓝甲低边椭球（心 y=1.88）+ 深蓝战裙（低边钟形）+ 金腰带（低边水平 torus）
m.ball(ARMOR, (0, 1.88, 0), (0.56, 0.74, 0.45), detail=1, flat=True)
m.lathe(DEEP, (0, 0, 0), [(0.02, 1.02), (0.44, 1.02), (0.54, 1.30), (0.46, 1.60), (0.02, 1.60)],
        sections=12, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 1.66, 0), 0.56, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 护颈（深蓝方领）+ 腹甲层次：青蓝方片腹甲 + 上下金边条
m.box(DEEP, (0, 2.50, 0.12), (0.40, 0.18, 0.32))
m.box(ARMOR, (0, 1.98, 0.40), (0.42, 0.46, 0.14))
m.box(GOLD, (0, 2.23, 0.40), (0.44, 0.05, 0.15), metal=True)
m.box(GOLD, (0, 1.73, 0.40), (0.44, 0.05, 0.15), metal=True)

# ---- 方盒肩甲×2（深蓝方台）+ 顶沿金边条
for sx in (-1, 1):
    m.box(DEEP, (0.52 * sx, 2.36, 0), (0.30, 0.16, 0.34))
    m.box(GOLD, (0.52 * sx, 2.46, 0), (0.32, 0.05, 0.36), metal=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.25 * _math.cos(a), 2.02 + 0.21 * _math.sin(a), 0.47), 0.06, detail=1, flat=True)

# ---- 双臂（青蓝衣袖 sides=8）：右手拄铲柄，左手捻胸前念珠
m.rod(ARMOR, (0.50, 2.32, 0.02), (0.74, 2.02, 0.14), 0.15, sides=8, flat=True)
m.rod(ARMOR, (0.74, 2.02, 0.14), (0.84, 1.84, 0.24), 0.125, sides=8, flat=True)
m.ball(SKIN, (0.92, 1.80, 0.25), 0.11, detail=1, flat=True)    # 右手（握柄）
m.rod(ARMOR, (-0.50, 2.32, 0.02), (-0.68, 2.06, 0.14), 0.15, sides=8, flat=True)
m.rod(ARMOR, (-0.68, 2.06, 0.14), (-0.26, 1.98, 0.36), 0.125, sides=8, flat=True)
m.ball(SKIN, (-0.18, 1.98, 0.44), 0.10, detail=1, flat=True)   # 左手（捻珠）

# ---- 降妖宝杖·月牙铲（放大 1.3 倍）：深木长柄拄地 + 双金环 + 金月弧刃（双尖朝上，顶 y≈3.9）
m.rod(WOOD, (0.88, 0.0, 0.25), (0.88, 3.35, 0.25), 0.07, sides=8, flat=True)
for y in (2.02, 3.10):
    m.torus(GOLD, (0.88, y, 0.25), 0.10, 0.026, rot=(1.5708, 0, 0), maj=12, mn=6, flat=True, metal=True)
pts = [(0.88 + 0.39 * _math.cos(_math.radians(a)), 3.52 + 0.39 * _math.sin(_math.radians(a)), 0.25)
       for a in range(150, 391, 30)]
m.path(GOLD, pts, 0.065, sides=6, flat=True, metal=True)

# ---- 头：深肤低边球（心 y=2.82 r=0.46）+ 双耳
m.ball(SKIN, (0, 2.82, 0), 0.46, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(SKIN, (0.47 * sx, 2.82, 0), (0.06, 0.12, 0.07), detail=1, flat=True)

# ---- 五官件（全 flat=True，深肤上拉对比）：白眼片+黑瞳+白高光+粉腮红+剑眉+坚毅抿嘴
for sx in (-1, 1):
    m.ball(EYEW, (0.18 * sx, 2.88, 0.40), (0.105, 0.075, 0.05), detail=1, flat=True)   # 白眼片
    m.ball(PUPIL, (0.17 * sx, 2.88, 0.45), 0.055, detail=1, flat=True)                  # 黑瞳
    m.ball(SPARK, (0.185 * sx, 2.91, 0.49), 0.02, detail=1, flat=True)                   # 白高光点
    m.ball(BLUSH, (0.30 * sx, 2.72, 0.34), (0.075, 0.045, 0.04), detail=1, flat=True)    # 粉腮红
    m.box(HAIR, (0.23 * sx, 3.02, 0.40), (0.20, 0.045, 0.05), rot=(0, 0, 0.22 * sx))    # 剑眉（外端上挑）
m.box(LIP, (0, 2.68, 0.43), (0.18, 0.04, 0.05))                                        # 坚毅抿嘴（平直薄唇）

# ---- 发髻分层：发帽层 + 额前刘海件×3 + 顶髻 + 金发环
m.ball(HAIR, (0, 2.90, -0.05), (0.48, 0.45, 0.44), detail=1, flat=True)                  # 发帽层
for x, rz in ((-0.15, 0.30), (0.0, -0.12), (0.15, 0.30)):
    m.box(HAIR, (x, 3.09, 0.38), (0.11, 0.055, 0.06), rot=(0, 0, rz))                    # 刘海件
m.ball(HAIR, (0, 3.36, -0.05), 0.16, detail=1, flat=True)                               # 顶髻
m.torus(GOLD, (0, 3.28, -0.05), 0.16, 0.028, rot=(1.5708, 0, 0), maj=12, mn=6, flat=True, metal=True)  # 金发环

# ---- 须分层：髭（上唇两撇）+ 颊须 + 下巴短须
for sx in (-1, 1):
    m.box(HAIR, (0.13 * sx, 2.62, 0.42), (0.15, 0.04, 0.045), rot=(0, 0, -0.30 * sx))   # 髭
    m.box(HAIR, (0.33 * sx, 2.54, 0.28), (0.17, 0.15, 0.10), rot=(0, 0, 0.18 * sx))     # 颊须
m.box(HAIR, (0, 2.44, 0.36), (0.22, 0.11, 0.11))                                        # 下巴短须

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
