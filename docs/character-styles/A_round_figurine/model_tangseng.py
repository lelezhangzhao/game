# -*- coding: utf-8 -*-
"""A-tangseng · 唐僧 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版 · 回炉版）
展签：取经之主 · 九环锡杖
骨架（briefs.md 风格 A 更新版）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.26
尺寸(0.62,0.70,0.52)；头球心 y≈2.14 半径(0.58,0.55,0.54)（头占身高≈42%）；短臂短足。
五官硬标准：白眼片×2 + 弯月黑瞳弧×2 + 白高光点×2 + 粉腮红片×2 + 小嘴件 + 慈眉 + 睫毛线（闭目慈眉）。
锡杖放大约 1.3 倍；佛冠/头顶分层加件；袈裟金缘环带四道层次；零件 ≥40。
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

ROBE = '#b23a3a'   # 红袈裟
GOLD = '#e8b84a'   # 金缘 / 金饰
SKIN = '#ffd9b8'   # 肤色
SKIN2 = '#ffe2c0'  # 头顶亮件（光头层次）
NOSE = '#f2c39e'   # 鼻件（略深肤）
PANTS = '#e8d8b4'  # 米色僧裤
SHOE = '#7a2e26'   # 深红僧鞋
BAND = '#7a2e26'   # 冠带 / 冠檐红缘
BEAD = '#7a4a2e'   # 念珠（深褐）
INK = '#4a3328'    # 弯月黑瞳 / 睫毛
WHITE = '#ffffff'  # 白眼片 / 白高光
BROW = '#6b4a34'   # 慈眉
LIP = '#a3543e'    # 小嘴件
BLUSH = '#f0a58c'  # 粉腮红片
GEM = '#c03028'    # 冠前宝珠

m = Model()

# ---- 腿柱粗短 y 0→0.72 r=0.24（素色僧裤）+ 短足僧鞋
for sx in (-1, 1):
    m.rod(PANTS, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.72, 0.05), 0.24, sides=20)
    m.ball(SHOE, (0.27 * sx, 0.075, 0.20), (0.16, 0.075, 0.21), detail=1)

# ---- 身体：红袈裟椭球（心 y=1.26）+ 外张下摆（钟形袍）
m.ball(ROBE, (0, 1.26, 0), (0.62, 0.70, 0.52))
m.lathe(ROBE, (0, 0, 0), [(0.02, 0.70), (0.52, 0.70), (0.565, 0.94), (0.50, 1.18), (0.02, 1.18)],
        sections=32, rot=(-1.5708, 0, 0))

# ---- 袈裟金缘环带四道层次（下摆底 / 摆中 / 腰间 / 领口）
m.torus(GOLD, (0, 0.715, 0), 0.52, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 0.94, 0), 0.565, 0.032, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.20, 0), 0.50, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.torus(GOLD, (0, 1.70, 0), 0.40, 0.03, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)

# ---- 胸前念珠（9 颗深褐珠圈）
for i in range(9):
    a = _math.radians(i * 40.0)
    m.ball(BEAD, (0.20 * _math.cos(a), 1.44 + 0.19 * _math.sin(a), 0.48), 0.05, detail=1)

# ---- 短臂（红袈裟衣袖）：右手收掌握锡杖，左手捻胸前念珠
m.rod(ROBE, (0.56, 1.62, 0.05), (0.68, 1.42, 0.18), 0.13, sides=20)
m.rod(ROBE, (0.68, 1.42, 0.18), (0.70, 1.32, 0.26), 0.115, sides=20)
m.ball(SKIN, (0.70, 1.30, 0.27), 0.11, detail=1)   # 右手收掌（杖杆穿掌）
m.rod(ROBE, (-0.56, 1.62, 0.05), (-0.68, 1.40, 0.16), 0.13, sides=20)
m.rod(ROBE, (-0.68, 1.40, 0.16), (-0.14, 1.26, 0.40), 0.115, sides=20)
m.ball(SKIN, (-0.12, 1.25, 0.43), 0.095, detail=1)  # 左手捻珠

# ---- 九环锡杖（放大约 1.3 倍）：金杆拄地 + 顶珠 + 顶端串挂 4 个小金环（朝向错开）
m.rod(GOLD, (0.70, 0.0, 0.28), (0.70, 2.72, 0.28), 0.055, sides=20, metal=True)
m.ball(GOLD, (0.70, 2.79, 0.28), 0.07, detail=1, metal=True)
for k, y in enumerate((2.16, 2.32, 2.48, 2.64)):
    m.torus(GOLD, (0.70, y, 0.28), 0.13, 0.022, rot=(0, k * _math.pi / 4, 0), maj=18, mn=8, metal=True)

# ---- 头：光头（肤）+ 头顶亮件（光头层次，防裸球）+ 双耳
m.ball(SKIN, (0, 2.14, 0), (0.58, 0.55, 0.54))
m.ball(SKIN2, (0, 2.33, 0), (0.50, 0.35, 0.46))
for sx in (-1, 1):
    m.ball(SKIN, (0.585 * sx, 2.10, 0), (0.055, 0.105, 0.065), detail=1)

# ---- 五官件（闭目慈眉 expr：弯月眼 + 睫毛线 + 白眼片/高光 + 腮红 + 小嘴 + 慈眉 + 鼻）
for sx in (-1, 1):
    m.ball(WHITE, (0.24 * sx, 2.13, 0.485), (0.13, 0.045, 0.015), detail=1)      # 白眼片（弯月底）
    m.rod(INK, (0.145 * sx, 2.115, 0.495), (0.24 * sx, 2.175, 0.50), 0.017, sides=10)   # 弯月黑瞳弧
    m.rod(INK, (0.24 * sx, 2.175, 0.50), (0.335 * sx, 2.115, 0.478), 0.017, sides=10)
    m.ball(WHITE, (0.30 * sx, 2.16, 0.482), 0.016, detail=1)                      # 白高光点
    m.rod(INK, (0.35 * sx, 2.10, 0.465), (0.395 * sx, 2.075, 0.43), 0.012, sides=10)    # 睫毛线
    m.rod(BROW, (0.13 * sx, 2.245, 0.472), (0.33 * sx, 2.27, 0.442), 0.015, sides=10)  # 慈眉
    m.ball(BLUSH, (0.32 * sx, 2.03, 0.44), (0.095, 0.06, 0.03), detail=1)         # 粉腮红片
m.ball(NOSE, (0, 2.065, 0.525), 0.022, detail=1)                                   # 鼻件
m.rod(LIP, (-0.075, 1.995, 0.50), (0.0, 2.025, 0.508), 0.017, sides=12)           # 小嘴件（微笑）
m.rod(LIP, (0.0, 2.025, 0.508), (0.075, 1.995, 0.50), 0.017, sides=12)

# ---- 金色五佛冠（分层：宽檐 + 檐上红缘 + 冠体 + 前宝珠 + 五佛点 + 顶珠 + 双冠带）
m.lathe(GOLD, (0, 0, 0), [(0.02, 2.42), (0.56, 2.42), (0.56, 2.46), (0.46, 2.55),
                           (0.44, 2.64), (0.30, 2.72), (0.09, 2.78), (0.02, 2.78)],
        sections=32, rot=(-1.5708, 0, 0), metal=True)
m.torus(BAND, (0, 2.45, 0), 0.545, 0.026, rot=(1.5708, 0, 0), maj=28, mn=8)
m.ball(GOLD, (0, 2.84, 0), 0.06, detail=1, metal=True)     # 冠顶珠
m.ball(GEM, (0, 2.55, 0.44), 0.06, detail=1)              # 冠前宝珠
for x in (-0.30, -0.15, 0.0, 0.15, 0.30):                  # 五佛点
    z = _math.sqrt(0.42 ** 2 - x ** 2) + 0.02
    m.ball(GOLD, (x, 2.61, z), 0.038, detail=1, metal=True)
for sx in (-1, 1):                                          # 双冠带
    m.rod(BAND, (0.55 * sx, 2.44, 0.02), (0.52 * sx, 2.26, 0.14), 0.03, sides=12)

# ---- 金色头光：头后正上方立式细圆环（z=-0.62 在冠檐 0.56 之外，无穿插）
m.torus(GOLD, (0, 2.90, -0.62), 0.20, 0.018, maj=32, mn=8, metal=True)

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
