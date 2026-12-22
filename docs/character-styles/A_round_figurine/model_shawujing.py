# -*- coding: utf-8 -*-
"""A-shawujing · 沙悟净 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版 · 回炉版）
展签：三师弟 · 降妖宝杖
骨架（briefs.md 风格 A 更新）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.26 尺寸(0.62,0.70,0.52)；
头球心 y≈2.14 半径(0.58,0.55,0.54)（头占身高≈42%）；短臂短足；一律光滑图元（detail=2, flat=False）。
五官硬标准：白眼片×2+黑瞳×2+白高光点×2+粉腮红×2+坚毅抿嘴；月牙铲×1.3；零件≥40；发髻/须分层。
识别锚点：深肤 #c98a63 · 深黑发髻+短须 #3d3540 · 青蓝甲 #2f4a5a/#1f2a33 · 长柄月牙铲拄地 · 坚毅表情 · 念珠
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

SKIN = '#c98a63'   # 深肤（锚点）
HAIR = '#3d3540'   # 深黑发髻 + 短须（锚点）
ARMOR = '#2f4a5a'  # 青蓝甲（锚点）
DARK = '#1f2a33'   # 深蓝战裙 / 腿 / 腹甲
GOLD = '#e8b84a'   # 金饰（硬标准首选金）
GOLD2 = '#e0a832'  # 深金（肩甲/腹甲）
BEAD = '#ddd2c0'   # 骨白念珠
BOOT = '#2a232b'   # 深色短靴
BLADE = '#d7dfe6'  # 月牙铲刃（银灰 metal）
SHAFT = '#6b4a30'  # 铲杆深褐
EYE = '#1d1418'    # 黑瞳（深肤上高对比）
WHITE = '#f7f2e8'  # 白眼片
HL = '#ffffff'     # 白高光点
BLUSH = '#dd7a5e'  # 粉腮红（深肤上提亮）
LIP = '#7a3b30'    # 坚毅抿嘴

m = Model()

# ---- 腿柱粗短（深蓝）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(DARK, (0.27 * sx, 0.02, 0.06), (0.27 * sx, 0.74, 0.06), 0.24, sides=20)
    m.ball(BOOT, (0.28 * sx, 0.08, 0.18), (0.17, 0.08, 0.24), detail=1)

# ---- 身体：青蓝甲椭球（心 y=1.26）+ 深蓝战裙 + 三道金边（裙缘/腰带/领口）
m.ball(ARMOR, (0, 1.26, 0), (0.62, 0.70, 0.52))
m.lathe(DARK, (0, 0, 0), [(0.02, 0.74), (0.50, 0.74), (0.56, 0.96), (0.49, 1.16), (0.02, 1.16)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 0.78, 0), 0.53, 0.028, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.10, 0), 0.585, 0.035, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.78, 0), 0.45, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)

# ---- 青蓝甲层次：肩甲（蓝座+金帽）×2 + 深色腹甲 + 胸前金环宝珠
for sx in (-1, 1):
    m.ball(ARMOR, (0.50 * sx, 1.70, 0), (0.20, 0.16, 0.18), detail=1)
    m.ball(GOLD2, (0.50 * sx, 1.77, 0), (0.16, 0.12, 0.14), detail=1, metal=True)
m.ball(DARK, (0, 1.36, 0.34), (0.30, 0.24, 0.20), detail=1)
m.torus(GOLD2, (0, 1.40, 0.52), 0.16, 0.025, maj=24, mn=8, metal=True)
m.ball('#8a2f28', (0, 1.40, 0.53), 0.07, detail=1)

# ---- 胸前念珠（9 颗骨白珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.26 * _math.cos(a), 1.46 + 0.26 * _math.sin(a), 0.50), 0.055, detail=1)

# ---- 短臂（青蓝衣袖）：右手握铲杆，左手抚胸前念珠
m.rod(ARMOR, (0.50, 1.68, 0.02), (0.70, 1.44, 0.22), 0.13, sides=20)
m.rod(ARMOR, (0.70, 1.44, 0.22), (0.84, 1.30, 0.30), 0.105, sides=20)
m.ball(SKIN, (0.84, 1.29, 0.30), 0.105, detail=1)
m.rod(ARMOR, (-0.50, 1.68, 0.02), (-0.68, 1.46, 0.14), 0.13, sides=20)
m.rod(ARMOR, (-0.68, 1.46, 0.14), (-0.32, 1.42, 0.46), 0.105, sides=20)
m.ball(SKIN, (-0.30, 1.44, 0.50), 0.095, detail=1)

# ---- 降妖宝杖 ×1.3：深褐长杆拄地 + 底金帽 + 杆顶金箍 + 座 + 银月牙铲刃（凹口朝上，中粗两端尖）
m.rod(SHAFT, (0.84, 0.0, 0.30), (0.84, 2.54, 0.30), 0.058, sides=20)
m.ball(GOLD, (0.84, 0.05, 0.30), 0.065, detail=1, metal=True)
m.torus(GOLD, (0.84, 2.42, 0.30), 0.075, 0.02, rot=(1.5708, 0, 0), maj=16, mn=8, metal=True)
m.ball(SHAFT, (0.84, 2.56, 0.30), 0.09, detail=1)
_cx, _cy, _R = 0.84, 3.02, 0.47
_pts = []
for k in range(9):
    th = _math.radians(212.0 + (328.0 - 212.0) * k / 8.0)
    _pts.append((_cx + _R * _math.cos(th), _cy + _R * _math.sin(th), 0.30))
_rs = [0.016, 0.040, 0.058, 0.071, 0.075, 0.071, 0.058, 0.040, 0.016]
for a, b, r in zip(_pts, _pts[1:], _rs):
    m.rod(BLADE, a, b, r, sides=16, metal=True)
for p, d in ((_pts[0], (-0.62, 0.78)), (_pts[-1], (0.62, 0.78))):
    ln = _math.hypot(*d)
    m.rod(BLADE, p, (p[0] + d[0] / ln * 0.117, p[1] + d[1] / ln * 0.117, 0.30), 0.014, sides=10, metal=True)

# ---- 头（心 y=2.14 r(0.58,0.55,0.54)）：深肤脸盘 + 深黑发帽 + 顶髻（金髻环）+ 刘海 + 鬓角 + 大耳
m.ball(HAIR, (0, 2.14, 0), (0.58, 0.55, 0.54))
m.ball(SKIN, (0, 2.10, 0.14), (0.46, 0.42, 0.44))
m.ball(HAIR, (0, 2.74, -0.10), 0.11, detail=1)   # 顶髻
m.torus(GOLD, (0, 2.70, -0.10), 0.115, 0.02, rot=(1.5708, 0, 0), maj=16, mn=8, metal=True)
m.rod(HAIR, (-0.30, 2.42, 0.32), (0, 2.48, 0.36), 0.038, sides=12)   # 刘海
m.rod(HAIR, (0, 2.48, 0.36), (0.30, 2.42, 0.32), 0.038, sides=12)
for sx in (-1, 1):
    m.ball(HAIR, (0.50 * sx, 2.00, 0.12), (0.10, 0.18, 0.12), detail=1)      # 鬓角
    m.ball(SKIN, (0.60 * sx, 2.14, -0.02), (0.055, 0.11, 0.075), detail=1)   # 大耳

# ---- 五官件（深肤高对比）：白眼片×2 + 黑瞳×2 + 白高光×2 + 粉腮红×2 + 坚毅抿嘴 + 压眉 + 阔鼻
for sx in (-1, 1):
    m.ball(WHITE, (0.19 * sx, 2.21, 0.50), (0.105, 0.115, 0.055), detail=1)
    m.ball(EYE, (0.19 * sx, 2.225, 0.555), 0.05, detail=1)
    m.ball(HL, (0.155 * sx, 2.25, 0.59), 0.02, detail=1)
    m.ball(BLUSH, (0.42 * sx, 2.05, 0.325), (0.095, 0.06, 0.035), detail=1)
    m.rod(HAIR, (0.36 * sx, 2.27, 0.35), (0.14 * sx, 2.32, 0.49), 0.03, sides=12)  # 压目粗眉
m.ball(SKIN, (0, 2.11, 0.55), (0.065, 0.07, 0.06), detail=1)   # 阔鼻
m.rod(LIP, (-0.10, 2.00, 0.545), (0.10, 2.00, 0.545), 0.025, sides=12)   # 坚毅抿嘴

# ---- 短须分层：唇上髭（两撇下垂）+ 下巴须团 + 两颊须
for sx in (-1, 1):
    m.rod(HAIR, (0.16 * sx, 2.07, 0.50), (0.03 * sx, 2.09, 0.555), 0.03, sides=10)
    m.rod(HAIR, (0.16 * sx, 2.07, 0.50), (0.21 * sx, 2.02, 0.44), 0.026, sides=10)
    m.ball(HAIR, (0.28 * sx, 1.94, 0.28), (0.13, 0.09, 0.15), detail=1)   # 颊须
m.ball(HAIR, (0, 1.86, 0.32), (0.26, 0.17, 0.22), detail=1)               # 下巴须团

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
