# -*- coding: utf-8 -*-
"""B-tangseng · 唐僧 ×「B 低多边形游戏风」3D 原型 v2（3 头身敦实低模·回炉版）
展签：取经之主 · 九环锡杖
骨架（briefs.md 风格 B 更新版）：总高≈3.6；腿=低边圆柱 flat sides=8；身体椭球 detail=1 flat
心 y≈1.88 尺寸(0.56,0.74,0.45)；头 detail=1 flat 球心 y≈2.82 半径≈0.46。
五官硬标准：白眼片×2+黑瞳×2+白高光×2+粉腮红×2+小嘴+慈眉（全 flat 方块贴脸）；
道具放大约 1.3 倍（九环锡杖金杆+4 大金环）；零件≥40（本版 55 件）。
锚点：光头+金色五佛冠(层叠方台+宝珠+五佛点) · 红袈裟 #b23a3a 金缘环带 #e8b84a ·
金色头光低边立环 · 胸前念珠 · 肤 #ffd9b8
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

ROBE = '#b23a3a'   # 红袈裟
GOLD = '#e8b84a'   # 金缘 / 金饰（metal）
SKIN = '#ffd9b8'   # 肤色
PANTS = '#e8d8b4'  # 米色僧裤
SHOE = '#7a2e26'   # 深红僧鞋
BEAD = '#7a4a2e'   # 念珠（深褐）
EYEW = '#ffffff'   # 白眼片 / 高光
PUPIL = '#241811'  # 黑瞳
BLUSH = '#f0918c'  # 粉腮红
BROW = '#6b4a34'   # 慈眉
LIP = '#a3543e'    # 小嘴
GEM = '#c03028'    # 冠前宝珠

m = Model()

# ---- 腿：低边圆柱 flat sides=8（素色僧裤）+ 方台僧鞋
for sx in (-1, 1):
    m.rod(PANTS, (0.21 * sx, 0.02, 0.06), (0.21 * sx, 1.25, 0.06), 0.17, sides=8, flat=True)
    m.box(SHOE, (0.23 * sx, 0.08, 0.17), (0.30, 0.16, 0.32))

# ---- 身体：红袈裟低边椭球（心 y=1.88）+ 外张下摆（低边钟形袍）
m.ball(ROBE, (0, 1.88, 0), (0.56, 0.74, 0.45), detail=1, flat=True)
m.lathe(ROBE, (0, 0, 0), [(0.02, 0.98), (0.40, 0.98), (0.50, 1.26), (0.44, 1.62), (0.02, 1.62)],
        sections=12, flat=True, rot=(-1.5708, 0, 0))

# ---- 袈裟金缘环带 ×3（低边水平 torus：下摆 / 腰间 / 领口）
m.torus(GOLD, (0, 1.28, 0), 0.51, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)
m.torus(GOLD, (0, 1.66, 0), 0.565, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)
m.torus(GOLD, (0, 2.52, 0), 0.30, 0.032, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.24 * _math.cos(a), 2.02 + 0.20 * _math.sin(a), 0.45), 0.06, detail=1, flat=True)

# ---- 双臂（红袈裟低边衣袖 sides=8）：右手握锡杖，左手捻胸前念珠
m.rod(ROBE, (0.50, 2.32, 0.02), (0.72, 2.05, 0.14), 0.15, sides=8, flat=True)
m.rod(ROBE, (0.72, 2.05, 0.14), (0.85, 1.94, 0.20), 0.125, sides=8, flat=True)
m.ball(SKIN, (0.88, 1.92, 0.22), 0.105, detail=1, flat=True)  # 右手（杖杆穿掌）
m.rod(ROBE, (-0.50, 2.32, 0.02), (-0.66, 2.08, 0.14), 0.15, sides=8, flat=True)
m.rod(ROBE, (-0.66, 2.08, 0.14), (-0.26, 2.02, 0.34), 0.125, sides=8, flat=True)
m.ball(SKIN, (-0.16, 2.00, 0.42), 0.10, detail=1, flat=True)

# ---- 九环锡杖（×1.3 放大）：金杆低边圆柱 + 顶珠 + 顶端串挂 4 个大金环（朝向错开）
m.rod(GOLD, (0.88, 0.0, 0.24), (0.88, 3.30, 0.24), 0.065, sides=8, flat=True, metal=True)
m.ball(GOLD, (0.88, 3.42, 0.24), 0.10, detail=1, flat=True, metal=True)
for k, y in enumerate((2.55, 2.75, 2.95, 3.15)):
    m.torus(GOLD, (0.88, y, 0.24), 0.17, 0.03, rot=(0, k * _math.pi / 4, 0),
            maj=12, mn=6, flat=True, metal=True)

# ---- 头：光头（肤，低边球）+ 双耳
m.ball(SKIN, (0, 2.82, 0), 0.46, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(SKIN, (0.47 * sx, 2.80, 0), (0.06, 0.11, 0.07), detail=1, flat=True)

# ---- 五官件（全 flat 方块贴脸）：白眼片+黑瞳+白高光+粉腮红+小嘴+慈眉
for sx in (-1, 1):
    m.box(EYEW, (0.17 * sx, 2.86, 0.41), (0.19, 0.10, 0.07))          # 白眼片
    m.box(PUPIL, (0.16 * sx, 2.855, 0.455), (0.085, 0.09, 0.045))     # 黑瞳
    m.box(EYEW, (0.135 * sx, 2.885, 0.475), (0.04, 0.04, 0.04))       # 白高光点
    m.box(BLUSH, (0.30 * sx, 2.74, 0.345), (0.13, 0.075, 0.045))      # 粉腮红
    m.box(BROW, (0.21 * sx, 2.99, 0.375), (0.20, 0.035, 0.05))        # 慈眉
m.box(LIP, (0, 2.665, 0.425), (0.11, 0.05, 0.05))                      # 小嘴

# ---- 金色五佛冠（低边层叠方台）：宽檐→中台→上台→顶方珠 + 前宝珠 + 五佛点；冠顶至 y≈3.56
m.box(GOLD, (0, 3.14, 0), (0.78, 0.09, 0.78), metal=True)  # 宽檐
m.box(GOLD, (0, 3.26, 0), (0.60, 0.14, 0.60), metal=True)  # 中台
m.box(GOLD, (0, 3.38, 0), (0.44, 0.12, 0.44), metal=True)  # 上台
m.box(GOLD, (0, 3.50, 0), (0.22, 0.12, 0.22), metal=True)  # 顶方珠
m.box(GEM, (0, 3.28, 0.34), (0.16, 0.16, 0.12))            # 冠前宝珠
for x in (-0.20, -0.10, 0.0, 0.10, 0.20):
    m.box(GOLD, (x, 3.21, 0.33), (0.07, 0.07, 0.06), metal=True)  # 五佛点

# ---- 金色头光：头后低边立式细圆环（XY 平面，z=-0.66 冠檐之外无穿插）
m.torus(GOLD, (0, 3.0, -0.66), 0.34, 0.035, maj=20, mn=8, flat=True, metal=True)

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
