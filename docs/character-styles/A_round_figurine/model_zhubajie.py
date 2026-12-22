# -*- coding: utf-8 -*-
"""A-zhubajie · 猪八戒 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版 · 回炉版）
展签：二师兄 · 九齿钉耙
骨架（briefs.md 风格 A 更新）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y=1.26 尺寸(0.62,0.70,0.52)；
头球心 y=2.14 半径(0.58,0.55,0.54)（头占身高≈42%）；短臂短足；一律光滑图元（detail=2, flat=False）。
硬标准落实：五官件（白眼片×2+黑瞳×2+白高光点×2+粉腮红×2+憨嘴白牙小獠牙）；钉耙放大约1.3倍；零件≥40；
猪耳分层（外耳+内耳）；僧帽金带顶珠层次；蓝甲肩甲/腹甲层次（肩甲+甲裙+金腰带+金腹甲片）。
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

PINK = '#e8a8a0'    # 粉猪皮（锚点）
PINK_D = '#d68f8a'  # 深粉（内耳/鼻基环/肚脐）
BLUE = '#4a6a8a'    # 蓝甲
DBLUE = '#26323f'   # 深蓝（肩甲/僧帽/裤/甲裙）
GOLD = '#e8b84a'    # 金带金饰（帽带/腰带）
GOLD2 = '#e0a832'   # 金甲片/钉耙金件
WOOD = '#7a5836'    # 耙杆木色
BEAD = '#4a2e1e'    # 念珠（深褐）
SHOE = '#1a222e'    # 深色短靴
INK = '#2a1a12'     # 黑瞳
WHITE = '#f7f2e8'   # 白眼片/白牙/高光点
BROW = '#6b4a34'    # 眉
BLUSH = '#f0938a'   # 粉腮红
MOUTH = '#7a2e26'   # 口腔
TONGUE = '#e07a5f'  # 舌
NOSTRIL = '#7a3b35' # 鼻孔

m = Model()

# ---- 腿柱粗短 y 0→0.72 r=0.24（深蓝裤）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(DBLUE, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.72, 0.05), 0.24, sides=20)
    m.ball(SHOE, (0.27 * sx, 0.075, 0.17), (0.17, 0.08, 0.23), detail=1)

# ---- 身体：蓝甲椭球（心 y=1.26）+ 粉猪圆肚（露腹）+ 肚脐 + 深蓝领口（填颈缝）
m.ball(BLUE, (0, 1.26, 0), (0.62, 0.70, 0.52))
m.ball(PINK, (0, 1.05, 0.26), (0.40, 0.36, 0.33))
m.ball(PINK_D, (0, 1.00, 0.575), 0.028, detail=1)
m.ball(DBLUE, (0, 1.54, 0), (0.32, 0.20, 0.28))

# ---- 腰带 + 金腹甲片（挂带下垂）+ 双侧蓝甲裙 + 深蓝肩甲（甲胄层次）
m.torus(GOLD, (0, 0.80, 0), 0.53, 0.034, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.ball(GOLD2, (0, 0.88, 0.52), (0.15, 0.11, 0.085), metal=True)
for sx in (-1, 1):
    m.ball(BLUE, (0.36 * sx, 0.95, 0.12), (0.14, 0.20, 0.12))     # 甲裙
    m.ball(DBLUE, (0.48 * sx, 1.56, 0.02), (0.22, 0.16, 0.18))   # 肩甲

# ---- 胸前念珠（9 颗深褐珠贴体表下垂）
def _front(bx, by):
    t = (bx / 0.62) ** 2 + ((by - 1.26) / 0.35) ** 2
    zb = 0.52 * _math.sqrt(max(1.0 - t, 0.0)) if t < 1.0 else -1.0
    s = (bx / 0.40) ** 2 + ((by - 1.05) / 0.36) ** 2
    za = 0.26 + 0.33 * _math.sqrt(max(1.0 - s, 0.0)) if s < 1.0 else -1.0
    return max(zb, za)

for i in range(9):
    a = _math.radians(i * 40.0)
    bx, by = 0.21 * _math.cos(a), 1.38 + 0.21 * _math.sin(a)
    m.ball(BEAD, (bx, by, _front(bx, by) + 0.05), 0.048, detail=1)

# ---- 短臂（蓝甲衣袖）：右手低握耙杆，左手搭圆肚
m.rod(BLUE, (0.48, 1.56, 0.08), (0.66, 1.36, 0.22), 0.12, sides=20)
m.rod(BLUE, (0.66, 1.36, 0.22), (0.60, 1.26, 0.34), 0.10, sides=20)
m.ball(PINK, (0.60, 1.24, 0.36), 0.10, detail=1)
m.rod(BLUE, (-0.48, 1.56, 0.08), (-0.66, 1.32, 0.18), 0.12, sides=20)
m.rod(BLUE, (-0.66, 1.32, 0.18), (-0.36, 1.12, 0.44), 0.10, sides=20)
m.ball(PINK, (-0.26, 1.06, 0.52), 0.10, detail=1)

# ---- 九齿钉耙（放大约1.3倍）扛右肩：木杆 + 顶端金箍 + 底端金帽 + 顶球 + 顶梢
m.rod(WOOD, (0.58, 1.22, 0.37), (0.86, 3.10, -0.42), 0.062, sides=20)
m.rod(GOLD2, (0.821, 2.837, -0.310), (0.86, 3.10, -0.42), 0.074, sides=20, metal=True)
m.ball(GOLD2, (0.58, 1.22, 0.37), 0.075, detail=1, metal=True)
m.ball(GOLD2, (0.86, 3.10, -0.42), 0.075, detail=1, metal=True)
m.rod(GOLD2, (0.86, 3.10, -0.42), (0.86, 3.24, -0.42), 0.05, sides=14, metal=True)

# ---- 耙头（1.3倍）：金月牙横梁 + 9 齿扇形上扬
_p0 = (0.55, 2.92, -0.52)
_p1 = (0.86, 3.12, -0.40)
_p2 = (1.17, 2.92, -0.52)
m.rod(GOLD2, _p0, _p1, 0.058, sides=16, metal=True)
m.rod(GOLD2, _p1, _p2, 0.058, sides=16, metal=True)
for p in (_p0, _p1, _p2):
    m.ball(GOLD2, p, 0.058, detail=1, metal=True)
for i in range(9):
    t = i / 8.0
    u = 1.0 - t
    px = u * u * _p0[0] + 2 * t * u * _p1[0] + t * t * _p2[0]
    py = u * u * _p0[1] + 2 * t * u * _p1[1] + t * t * _p2[1]
    pz = u * u * _p0[2] + 2 * t * u * _p1[2] + t * t * _p2[2]
    m.rod(GOLD2, (px, py, pz), (px + (t - 0.5) * 0.50, py + 0.28, pz + 0.05),
          0.032, 0.013, sides=10, metal=True)

# ---- 头：粉猪皮球（心 y=2.14 r(0.58,0.55,0.54)）+ 猪耳分层（外耳+内耳）
m.ball(PINK, (0, 2.14, 0), (0.58, 0.55, 0.54))
for sx in (-1, 1):
    m.ball(PINK, (0.66 * sx, 2.26, -0.04), (0.10, 0.23, 0.16), rot=(0, 0, -0.25 * sx))
    m.ball(PINK_D, (0.685 * sx, 2.22, 0.06), (0.05, 0.14, 0.09), rot=(0, 0, -0.25 * sx))

# ---- 猪鼻（短粗筒 + 基环 + 双鼻孔）
m.rod(PINK, (0, 2.06, 0.50), (0, 2.06, 0.68), 0.16, sides=24)
m.torus(PINK_D, (0, 2.06, 0.52), 0.16, 0.017, maj=24, mn=8)
for sx in (-1, 1):
    m.ball(NOSTRIL, (0.055 * sx, 2.08, 0.655), 0.024, detail=1)

# ---- 五官件：白眼片×2 + 黑瞳×2 + 白高光点×2 + 眉×2 + 粉腮红×2
for sx in (-1, 1):
    m.ball(WHITE, (0.17 * sx, 2.26, 0.50), (0.075, 0.09, 0.045), detail=1)
    m.ball(INK, (0.175 * sx, 2.26, 0.55), 0.038, detail=1)
    m.ball(WHITE, (0.19 * sx, 2.285, 0.57), 0.016, detail=1)
    m.rod(BROW, (0.13 * sx, 2.36, 0.52), (0.26 * sx, 2.40, 0.45), 0.017, sides=10)
    m.ball(BLUSH, (0.33 * sx, 2.05, 0.42), (0.085, 0.055, 0.032), detail=1)

# ---- 憨笑嘴件：口腔 + 上排白牙 + 舌 + 小獠牙×2
m.ball(MOUTH, (0, 1.92, 0.47), (0.13, 0.075, 0.05), detail=1)
m.ball(WHITE, (0, 1.945, 0.49), (0.10, 0.026, 0.038), detail=1)
m.ball(TONGUE, (0, 1.895, 0.49), 0.045, detail=1)
for sx in (-1, 1):
    m.cone(WHITE, (0.125 * sx, 1.92, 0.45), 0.03, 0.10, rot=(-1.45, 0.22 * sx, 0), sides=10)

# ---- 小僧帽（深蓝瓜皮帽：宽檐+圆顶）+ 金带 + 上金缘 + 顶珠 + 小顶珠（层次）
m.lathe(DBLUE, (0, 0, 0), [(0.02, 2.46), (0.53, 2.48), (0.55, 2.54), (0.44, 2.66),
                           (0.30, 2.78), (0.10, 2.84), (0.02, 2.84)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 2.51, 0), 0.545, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 2.72, 0), 0.38, 0.022, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.ball(GOLD, (0, 2.88, 0), 0.05, detail=1, metal=True)
m.ball(GOLD, (0, 2.935, 0), 0.028, detail=1, metal=True)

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
