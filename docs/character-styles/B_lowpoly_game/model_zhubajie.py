# -*- coding: utf-8 -*-
"""B-zhubajie · 猪八戒 ×「B 低多边形游戏风」3D 原型（回炉版）
展签：二师兄 · 九齿钉耙
骨架（briefs.md 风格 B 回炉版，四人统一）：总高≈3.6；腿=低边圆柱 flat=True sides=8；
身体椭球 detail=1 flat=True 心 y≈1.88 尺寸(0.56,0.74,0.45)；头 detail=1 flat=True 球心 y≈2.82 半径≈0.46。
五官与质感硬标准：白眼片×2+黑瞳×2+白高光×2+粉腮红×2+憨嘴白牙小獠牙（全 flat=True）；道具放大约 1.3 倍；
零件 ≥40；猪耳分层（外耳+内耳）；僧帽方台+金带顶珠；蓝甲方盒肩甲/腹甲层次。
识别锚点：粉猪皮 #e8a8a0 大耳猪鼻圆肚 · 小僧帽 · 蓝甲 #4a6a8a 深蓝 #26323f · 钉耙扛肩 · 憨笑 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

PINK = '#e8a8a0'    # 粉猪皮（锚点）
PINK_D = '#d68f8a'  # 深粉（内耳/鼻基环/肚脐）
BLUE = '#4a6a8a'    # 蓝甲
DBLUE = '#26323f'   # 深蓝（肩甲/腹甲/战裙/僧帽/裤）
GOLD = '#e8b84a'    # 金饰（硬标准指定色，metal=True）
WOOD = '#7a5836'    # 耙杆木色
BEAD = '#7a4a2e'    # 念珠（深褐）
SHOE = '#1a222e'    # 深色短靴
PUPIL = '#33202f'   # 黑瞳
BROW = '#6b4a34'    # 眉
LIP = '#a3543e'     # 嘴
WHITE = '#f7f2e8'   # 眼白/白牙/獠牙
BLUSH = '#f0938a'   # 腮红
NOSTRIL = '#7a3b35' # 鼻孔

m = Model()

# ---- 腿：低边圆柱 flat sides=8（深蓝裤）+ 方头短靴
for sx in (-1, 1):
    m.rod(DBLUE, (0.24 * sx, 0.02, 0.06), (0.24 * sx, 1.10, 0.06), 0.18, sides=8, flat=True)
    m.box(SHOE, (0.26 * sx, 0.09, 0.18), (0.34, 0.18, 0.34))

# ---- 身体：蓝甲低边椭球（心 y=1.88）+ 深蓝十棱战裙 + 腰间金带（低边 torus）
m.ball(BLUE, (0, 1.88, 0), (0.56, 0.74, 0.45), detail=1, flat=True)
m.lathe(DBLUE, (0, 0, 0), [(0.02, 0.98), (0.44, 1.00), (0.55, 1.30), (0.46, 1.58), (0.02, 1.58)],
        sections=10, flat=True, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 1.10, 0), 0.48, 0.034, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)

# ---- 粉皮圆肚（露腹）+ 肚脐 + 深蓝方盒腹甲层次（盖肚上沿）+ 腹甲金钉
m.ball(PINK, (0, 1.60, 0.18), (0.36, 0.40, 0.33), detail=1, flat=True)
m.ball(PINK_D, (0, 1.42, 0.50), 0.032, detail=1, flat=True)
m.box(DBLUE, (0, 1.98, 0.44), (0.44, 0.32, 0.16))
m.box(GOLD, (0, 1.98, 0.53), (0.44, 0.06, 0.04), metal=True)
for sx in (-1, 1):
    m.ball(GOLD, (0.15 * sx, 2.10, 0.54), 0.045, detail=1, flat=True, metal=True)

# ---- 深蓝方盒肩甲 + 金甲钉（外盖蓝甲肩头）
for sx in (-1, 1):
    m.box(DBLUE, (0.54 * sx, 2.30, 0), (0.22, 0.16, 0.26))
    m.ball(GOLD, (0.58 * sx, 2.40, 0.10), 0.045, detail=1, flat=True, metal=True)

# ---- 胸前念珠（9 颗深褐低边珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.24 * _math.cos(a), 2.18 + 0.19 * _math.sin(a), 0.46), 0.055, detail=1, flat=True)

# ---- 双臂（蓝甲低边衣袖 sides=8）：右手前握耙杆，左手搭圆肚
m.rod(BLUE, (0.50, 2.26, 0.02), (0.70, 1.98, 0.16), 0.14, sides=8, flat=True)
m.rod(BLUE, (0.70, 1.98, 0.16), (0.66, 1.80, 0.30), 0.115, sides=8, flat=True)
m.ball(PINK, (0.66, 1.78, 0.32), 0.10, detail=1, flat=True)
m.rod(BLUE, (-0.50, 2.26, 0.02), (-0.70, 2.00, 0.16), 0.14, sides=8, flat=True)
m.rod(BLUE, (-0.70, 2.00, 0.16), (-0.30, 1.78, 0.42), 0.115, sides=8, flat=True)
m.ball(PINK, (-0.20, 1.74, 0.48), 0.10, detail=1, flat=True)

# ---- 九齿钉耙扛肩（放大约 1.3 倍）：木杆（低边 sides=8）+ 底金帽 + 顶金箍
m.rod(WOOD, (0.66, 1.62, 0.38), (0.86, 3.34, -0.42), 0.07, sides=8, flat=True)
m.ball(GOLD, (0.66, 1.62, 0.38), 0.088, detail=1, flat=True, metal=True)
m.rod(GOLD, (0.84, 3.10, -0.33), (0.86, 3.36, -0.43), 0.082, sides=8, flat=True, metal=True)

# ---- 耙头：金方盒横梁（长 1.04）+ 两端金球 + 九齿锥齿扇形外倾
m.box(GOLD, (0.86, 3.36, -0.42), (1.04, 0.14, 0.14), metal=True)
m.ball(GOLD, (0.34, 3.36, -0.42), 0.072, detail=1, flat=True, metal=True)
m.ball(GOLD, (1.38, 3.36, -0.42), 0.072, detail=1, flat=True, metal=True)
for i in range(9):
    s = (i - 4) / 4.0
    m.cone(GOLD, (0.86 + 0.44 * s, 3.43, -0.42), 0.045, 0.25 - 0.07 * abs(s),
           rot=(-1.5708, 0, -0.38 * s), sides=6, flat=True, metal=True)

# ---- 头：粉猪皮低边球（心 y=2.82 r=0.46）+ 分层猪耳（外耳+内耳）+ 八棱猪鼻
m.ball(PINK, (0, 2.82, 0), 0.46, detail=1, flat=True)
for sx in (-1, 1):
    m.ball(PINK, (0.52 * sx, 2.93, -0.05), (0.09, 0.22, 0.16), rot=(0, 0, -0.35 * sx),
           detail=1, flat=True)                                   # 外耳
    m.ball(PINK_D, (0.47 * sx, 2.93, 0.02), (0.05, 0.14, 0.09), rot=(0, 0, -0.35 * sx),
           detail=1, flat=True)                                    # 内耳
m.rod(PINK, (0, 2.76, 0.40), (0, 2.76, 0.62), 0.145, sides=8, flat=True)   # 鼻筒
m.torus(PINK_D, (0, 2.76, 0.425), 0.145, 0.022, maj=8, mn=6, flat=True)    # 鼻基环
for sx in (-1, 1):
    m.ball(NOSTRIL, (0.05 * sx, 2.78, 0.60), 0.024, detail=1, flat=True)    # 鼻孔

# ---- 五官件（全 flat=True）：白眼片+黑瞳+白高光+眉+粉腮红+憨嘴+白牙+小獠牙
for sx in (-1, 1):
    m.ball(WHITE, (0.17 * sx, 2.95, 0.38), 0.068, detail=1, flat=True)      # 白眼片
    m.ball(PUPIL, (0.15 * sx, 2.95, 0.44), 0.032, detail=1, flat=True)      # 黑瞳
    m.ball(WHITE, (0.135 * sx, 2.965, 0.472), 0.012, detail=1, flat=True)   # 白高光点
    m.box(BROW, (0.19 * sx, 3.07, 0.36), (0.20, 0.035, 0.045))              # 眉
    m.ball(BLUSH, (0.28 * sx, 2.72, 0.33), (0.07, 0.05, 0.03), detail=1, flat=True)  # 腮红
    m.box(WHITE, (0.05 * sx, 2.56, 0.37), (0.055, 0.045, 0.04))             # 白牙
    m.cone(WHITE, (0.13 * sx, 2.52, 0.34), 0.024, 0.09,
           rot=(-1.5708, 0, 0.3 * sx), sides=6, flat=True)                  # 小獠牙
m.box(LIP, (0, 2.60, 0.37), (0.24, 0.05, 0.05))                             # 憨嘴

# ---- 小僧帽：深蓝层叠方台 + 金带（低边 torus）+ 顶珠，帽顶珠至 y≈3.57
m.box(DBLUE, (0, 3.20, 0), (0.80, 0.12, 0.80))   # 帽底层方台
m.box(DBLUE, (0, 3.32, 0), (0.62, 0.14, 0.62))   # 帽中层方台
m.box(DBLUE, (0, 3.44, 0), (0.42, 0.12, 0.42))   # 帽上层方台
m.torus(GOLD, (0, 3.26, 0), 0.40, 0.03, rot=(1.5708, 0, 0), maj=16, mn=6, flat=True, metal=True)
m.ball(GOLD, (0, 3.52, 0), 0.05, detail=1, flat=True, metal=True)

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
