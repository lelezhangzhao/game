# -*- coding: utf-8 -*-
"""A-shawujing · 沙悟净 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版）
展签：三师弟 · 降妖宝杖
骨架（briefs.md 风格 A）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.30 尺寸(0.62,0.72,0.52)；
头球心 y≈2.22 半径(0.52,0.50,0.48)；短臂短足；一律光滑图元（detail=2, flat=False）。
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
DARK = '#1f2a33'   # 深蓝战裙 / 腿
GOLD = '#d9a24a'   # 金饰（腰带/肩甲/箍环）
BEAD = '#ddd2c0'   # 骨白念珠（九珠原型示意）
BOOT = '#2a232b'   # 深色短靴
BLADE = '#cfd6de'  # 月牙铲刃（银灰）
SHAFT = '#6b4a30'  # 铲杆深褐
EYE = '#241c22'
WHITE = '#f7f2e8'  # 眼中高光
LIP = '#8a5240'

m = Model()

# ---- 腿柱粗短（深蓝裤）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(DARK, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.75, 0.05), 0.24, sides=20)
    m.ball(BOOT, (0.27 * sx, 0.075, 0.16), (0.16, 0.075, 0.21), detail=1)

# ---- 身体：青蓝甲椭球（心 y=1.30）+ 深蓝战裙下摆 + 金腰带 + 领口金缘 + 金肩甲
m.ball(ARMOR, (0, 1.30, 0), (0.62, 0.72, 0.52))
m.lathe(DARK, (0, 0, 0), [(0.02, 0.74), (0.50, 0.74), (0.55, 0.94), (0.48, 1.14), (0.02, 1.14)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD, (0, 0.94, 0), 0.552, 0.026, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.06, 0), 0.575, 0.034, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.76, 0), 0.43, 0.028, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
for sx in (-1, 1):
    m.ball(GOLD, (0.46 * sx, 1.76, 0.0), (0.17, 0.13, 0.15), metal=True)

# ---- 胸前念珠（9 颗骨白珠圈，九珠原型示意）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.22 * _math.cos(a), 1.44 + 0.20 * _math.sin(a), 0.50), 0.05, detail=1)

# ---- 短臂（青蓝衣袖）：右手握铲杆，左手抚胸前念珠
m.rod(ARMOR, (0.50, 1.68, 0.06), (0.70, 1.48, 0.20), 0.125, sides=20)
m.rod(ARMOR, (0.70, 1.48, 0.20), (0.76, 1.33, 0.26), 0.105, sides=20)
m.ball(SKIN, (0.76, 1.30, 0.26), 0.10, detail=1)   # 右手（杆穿掌）
m.rod(ARMOR, (-0.50, 1.68, 0.06), (-0.70, 1.50, 0.14), 0.125, sides=20)
m.rod(ARMOR, (-0.70, 1.50, 0.14), (-0.32, 1.42, 0.42), 0.105, sides=20)
m.ball(SKIN, (-0.28, 1.40, 0.44), 0.095, detail=1)

# ---- 降妖宝杖：深褐长杆拄地 + 杆底铜帽 + 杆顶金箍 + 银月牙铲刃（凹口朝上，中粗两端尖）
m.rod(SHAFT, (0.76, 0.0, 0.26), (0.76, 2.58, 0.26), 0.045, sides=20)
m.ball(GOLD, (0.76, 0.04, 0.26), 0.052, detail=1, metal=True)
m.torus(GOLD, (0.76, 2.46, 0.26), 0.058, 0.016, rot=(1.5708, 0, 0), maj=16, mn=8, metal=True)
m.ball(SHAFT, (0.76, 2.58, 0.26), 0.07, detail=1)   # 刃座
# 月牙弧刃：圆心 (0.76, 2.92, 0.26) R=0.36，θ 212°→328° 下半弧（凹口朝上）
_cx, _cy, _R = 0.76, 2.92, 0.36
_pts = []
for k in range(9):
    th = _math.radians(212.0 + (328.0 - 212.0) * k / 8.0)
    _pts.append((_cx + _R * _math.cos(th), _cy + _R * _math.sin(th), 0.26))
_rs = [0.012, 0.030, 0.045, 0.054, 0.058, 0.054, 0.045, 0.030, 0.012]
for a, b, r in zip(_pts, _pts[1:], _rs):
    m.rod(BLADE, a, b, r, sides=16, metal=True)
# 两端尖角上翘
for p, d in ((_pts[0], (-0.62, 0.78)), (_pts[-1], (0.62, 0.78))):
    ln = _math.hypot(*d)
    m.rod(BLADE, p, (p[0] + d[0] / ln * 0.09, p[1] + d[1] / ln * 0.09, 0.26), 0.011, sides=10, metal=True)

# ---- 头：深肤球 + 深黑发帽 + 顶髻（金髻环）+ 鬓角 + 大耳 + 额前发际
m.ball(SKIN, (0, 2.22, 0), (0.52, 0.50, 0.48))
m.ball(HAIR, (0, 2.30, -0.12), (0.50, 0.48, 0.44))
m.ball(HAIR, (0, 2.80, -0.06), 0.09, detail=1)   # 顶髻（总高≈2.89）
m.torus(GOLD, (0, 2.72, -0.06), 0.10, 0.015, rot=(1.5708, 0, 0), maj=16, mn=8, metal=True)
for sx in (-1, 1):
    m.ball(HAIR, (0.50 * sx, 2.34, 0.02), (0.07, 0.12, 0.09), detail=1)   # 鬓角
    m.ball(SKIN, (0.53 * sx, 2.18, 0), (0.05, 0.10, 0.06), detail=1)      # 耳
m.rod(HAIR, (-0.34, 2.44, 0.30), (0, 2.50, 0.34), 0.024, sides=12)
m.rod(HAIR, (0, 2.50, 0.34), (0.34, 2.44, 0.30), 0.024, sides=12)

# ---- 坚毅表情：压目粗眉 + 圆睁眼高光 + 阔鼻 + 抿嘴 + 唇上髭
for sx in (-1, 1):
    m.rod(HAIR, (0.34 * sx, 2.345, 0.35), (0.14 * sx, 2.375, 0.45), 0.023, sides=12)
    m.ball(EYE, (0.16 * sx, 2.27, 0.49), (0.052, 0.06, 0.034), detail=1)
    m.ball(WHITE, (0.185 * sx, 2.30, 0.515), 0.014, detail=1)
m.ball(SKIN, (0, 2.17, 0.50), (0.055, 0.06, 0.05), detail=1)             # 阔鼻
m.rod(LIP, (-0.10, 2.08, 0.50), (0.10, 2.08, 0.50), 0.018, sides=12)     # 抿嘴
m.rod(HAIR, (-0.13, 2.15, 0.485), (0.13, 2.15, 0.485), 0.020, sides=12)  # 唇上髭

# ---- 短须：下巴须团 + 两颊须
m.ball(HAIR, (0, 1.96, 0.34), (0.26, 0.15, 0.22))
for sx in (-1, 1):
    m.ball(HAIR, (0.30 * sx, 2.06, 0.28), (0.13, 0.10, 0.16), detail=1)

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
