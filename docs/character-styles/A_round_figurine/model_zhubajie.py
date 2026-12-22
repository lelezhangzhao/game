# -*- coding: utf-8 -*-
"""A-zhubajie · 猪八戒 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版）
展签：二师兄 · 九齿钉耙
骨架（briefs.md 风格 A）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y=1.30 尺寸(0.62,0.72,0.52)；
头球心 y=2.22 半径(0.52,0.50,0.48)；短臂短足；一律光滑图元（detail=2, flat=False）。
识别锚点：粉猪皮 #e8a8a0 大耳猪鼻圆肚 · 小僧帽 · 蓝甲 #4a6a8a 深蓝 #26323f · 钉耙扛肩 · 憨笑 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

PINK = '#e8a8a0'    # 粉猪皮（锚点）
PINK_D = '#d68f8a'  # 深粉（鼻基环）
BLUE = '#4a6a8a'    # 蓝甲
DBLUE = '#26323f'   # 深蓝（肩甲/僧帽/裤）
GOLD = '#e0a832'    # 金饰
WOOD = '#7a5836'    # 耙杆木色
BEAD = '#4a2e1e'    # 念珠（深褐）
SHOE = '#1a222e'    # 深色短靴
INK = '#4a3328'     # 闭目线
BROW = '#6b4a34'    # 眉
LIP = '#a3543e'     # 嘴
WHITE = '#f7f2e8'   # 獠牙
BLUSH = '#f0938a'   # 腮红
NOSTRIL = '#7a3b35' # 鼻孔

m = Model()

# ---- 腿柱粗短 y 0→0.72 r=0.24（深蓝裤）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(DBLUE, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.72, 0.05), 0.24, sides=20)
    m.ball(SHOE, (0.27 * sx, 0.075, 0.17), (0.17, 0.08, 0.23), detail=1)

# ---- 身体：蓝甲椭球 + 粉皮圆肚（露腹）+ 肚脐 + 腰间金带（束于肚下）
m.ball(BLUE, (0, 1.30, 0), (0.62, 0.72, 0.52))
m.ball(PINK, (0, 1.08, 0.30), (0.40, 0.38, 0.34))
m.ball(PINK_D, (0, 1.02, 0.625), 0.026, detail=1)
m.torus(GOLD, (0, 0.76, 0), 0.515, 0.034, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)

# ---- 深蓝肩甲
for sx in (-1, 1):
    m.ball(DBLUE, (0.50 * sx, 1.82, 0.0), (0.21, 0.16, 0.18))

# ---- 胸前念珠（9 颗深褐珠圈，贴甲面下垂）
for i in range(9):
    a = _math.radians(i * 40.0)
    bx = 0.19 * _math.cos(a)
    by = 1.70 + 0.19 * _math.sin(a)
    t = (bx / 0.62) ** 2 + ((by - 1.30) / 0.72) ** 2
    bz = 0.52 * _math.sqrt(max(1.0 - t, 0.05)) + 0.035
    m.ball(BEAD, (bx, by, bz), 0.046, detail=1)

# ---- 短臂（蓝甲衣袖）：右手低握耙杆，左手搭圆肚
m.rod(BLUE, (0.50, 1.76, 0.08), (0.67, 1.56, 0.20), 0.125, sides=20)
m.rod(BLUE, (0.67, 1.56, 0.20), (0.61, 1.47, 0.29), 0.105, sides=20)
m.ball(PINK, (0.615, 1.44, 0.315), 0.10, detail=1)
m.rod(BLUE, (-0.50, 1.76, 0.08), (-0.68, 1.50, 0.20), 0.125, sides=20)
m.rod(BLUE, (-0.68, 1.50, 0.20), (-0.44, 1.30, 0.42), 0.105, sides=20)
m.ball(PINK, (-0.30, 1.235, 0.47), 0.10, detail=1)

# ---- 九齿钉耙扛肩：木杆自右手斜过右肩扬向头侧上方，金箍包顶端 + 底端金帽
m.rod(WOOD, (0.60, 1.38, 0.34), (0.80, 2.97, -0.35), 0.05, sides=20)
m.rod(GOLD, (0.784, 2.84, -0.293), (0.80, 2.97, -0.35), 0.058, sides=20, metal=True)
m.ball(GOLD, (0.60, 1.38, 0.34), 0.062, detail=1, metal=True)
m.ball(GOLD, (0.80, 2.97, -0.35), 0.062, detail=1, metal=True)
m.rod(GOLD, (0.80, 2.93, -0.35), (0.80, 3.03, -0.35), 0.05, sides=14, metal=True)

# ---- 耙头：金月牙横梁 + 九齿扇形上扬
_p0 = (0.56, 2.96, -0.42)
_p1 = (0.80, 3.05, -0.35)
_p2 = (1.04, 2.96, -0.42)
m.rod(GOLD, _p0, _p1, 0.045, sides=16, metal=True)
m.rod(GOLD, _p1, _p2, 0.045, sides=16, metal=True)
for p in (_p0, _p1, _p2):
    m.ball(GOLD, p, 0.045, detail=1, metal=True)
for i in range(9):
    t = i / 8.0
    u = 1.0 - t
    px = u * u * _p0[0] + 2 * t * u * _p1[0] + t * t * _p2[0]
    py = u * u * _p0[1] + 2 * t * u * _p1[1] + t * t * _p2[1]
    pz = u * u * _p0[2] + 2 * t * u * _p1[2] + t * t * _p2[2]
    m.rod(GOLD, (px, py, pz), (px + (t - 0.5) * 0.36, py + 0.21, pz + 0.05),
          0.022, 0.009, sides=10, metal=True)

# ---- 头：粉猪皮球 + 大耳（外张）+ 猪鼻（短粗筒 + 基环 + 双鼻孔）
m.ball(PINK, (0, 2.22, 0), (0.52, 0.50, 0.48))
for sx in (-1, 1):
    m.ball(PINK, (0.57 * sx, 2.34, -0.06), (0.10, 0.21, 0.16), rot=(0, 0, -0.30 * sx))
m.rod(PINK, (0, 2.14, 0.45), (0, 2.14, 0.62), 0.135, sides=24)
m.torus(PINK_D, (0, 2.14, 0.472), 0.135, 0.016, maj=24, mn=8)
for sx in (-1, 1):
    m.ball(NOSTRIL, (0.048 * sx, 2.16, 0.612), 0.021, detail=1)

# ---- 憨笑：弯月闭目 + 眉 + 腮红 + 微笑 + 小獠牙
for sx in (-1, 1):
    m.rod(INK, (0.12 * sx, 2.31, 0.452), (0.20 * sx, 2.352, 0.428), 0.017, sides=10)
    m.rod(INK, (0.20 * sx, 2.352, 0.428), (0.28 * sx, 2.31, 0.398), 0.017, sides=10)
    m.rod(BROW, (0.13 * sx, 2.41, 0.425), (0.25 * sx, 2.43, 0.378), 0.014, sides=10)
    m.ball(BLUSH, (0.30 * sx, 2.11, 0.375), (0.075, 0.05, 0.028), detail=1)
    m.cone(WHITE, (0.115 * sx, 1.975, 0.414), 0.026, 0.085, rot=(-1.5708, 0, 0), sides=10)
m.rod(LIP, (-0.11, 1.965, 0.412), (0, 2.00, 0.442), 0.017, sides=12)
m.rod(LIP, (0, 2.00, 0.442), (0.11, 1.965, 0.412), 0.017, sides=12)

# ---- 小僧帽（深蓝瓜皮小帽 + 金带 + 顶珠），帽顶珠至 y≈2.87
m.lathe(DBLUE, (0, 0, 0), [(0.02, 2.47), (0.46, 2.49), (0.48, 2.55), (0.40, 2.66),
                           (0.26, 2.76), (0.09, 2.82), (0.02, 2.82)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 2.53, 0), 0.478, 0.028, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.ball(GOLD, (0, 2.845, 0), 0.042, detail=1, metal=True)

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
