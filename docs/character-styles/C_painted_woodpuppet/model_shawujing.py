# -*- coding: utf-8 -*-
"""C-shawujing · 沙僧 ×「C 彩绘木雕戏偶」3D 原型（4.5 头身修长）
展签：三师弟 · 降妖宝杖
骨架（briefs.md 风格 C）：总高≈4.6（发髻红缨至≈4.55）；细长腿 r≈0.13；身体 lathe 层叠长袍
心 y≈2.2 尺寸(0.42,0.95,0.34)（lathe 截面用 scale(1,0.82,1) 压扁 z 向）；小头球心 y≈3.7 半径≈0.30。
木雕彩绘感：主体平滑 + 衣纹甲片 lathe 层叠 + 甲裙金缘/金铆钉；脸部彩绘色块（凤眼、红颊）；
配色浓烈（朱砂红/石青/赭石/金）；飘带用 path 曲线管。
识别锚点（A 节沙僧行）：深肤 #c98a63 · 深黑发髻+短须 #3d3540 · 青蓝甲 #2f4a5a/#1f2a33 ·
长柄月牙铲拄地 · 坚毅表情 · 念珠；按参考图 C 神将气质重绘：威严站姿、金缘彩绘、华丽发饰。
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

SKIN = '#c98a63'    # 深肤（锚点）
SKIN2 = '#b5795a'   # 鼻影
HAIR = '#3d3540'    # 深黑发髻 + 短须（锚点）
ARMOR = '#2f4a5a'   # 青蓝甲（锚点）
ARMOR_D = '#1f2a33' # 深蓝（绷腿 / 衬裙 / 战靴）
GOLD = '#e8b84a'    # 金缘 / 金饰
GOLD2 = '#c9922e'   # 深金（护腕 / 月牙铲刃）
OCHRE = '#9c5a2e'   # 赭石（护膝带 / 铲柄 / 飘带）
RED = '#b23a3a'     # 朱砂红（徽记 / 红缨）
BEAD = '#7a4a2e'    # 念珠
INK = '#2a1a12'     # 凤眼墨线
BLUSH = '#d95848'   # 红颊彩绘
MOUTH = '#5a2f24'   # 坚毅直唇

SQ = (1.0, 0.82, 1.0)   # lathe 压扁比：x/z ≈ 0.42/0.34
LAT = dict(sections=26, scale=SQ)

m = Model()

# ---- 细长腿 r≈0.13（深蓝绷腿 + 赭石护膝带）+ 深蓝战靴（金口沿 + 上翘金云头）
for sx in (-1, 1):
    m.rod(ARMOR_D, (0.15 * sx, 0.50, 0), (0.15 * sx, 1.58, 0), 0.128, 0.112, sides=16)
    m.rod(OCHRE, (0.15 * sx, 1.28, 0), (0.15 * sx, 1.52, 0), 0.136, 0.126, sides=16)
    m.rod(ARMOR_D, (0.15 * sx, 0.15, -0.03), (0.15 * sx, 0.13, 0.21), 0.10, 0.088, sides=14)
    m.torus(GOLD, (0.15 * sx, 0.30, 0), 0.118, 0.02, rot=(1.5708, 0, 0),
            maj=18, mn=7, metal=True)
    m.ball(ARMOR_D, (0.15 * sx, 0.15, 0.24), 0.085)
    m.ball(GOLD, (0.15 * sx, 0.19, 0.30), 0.045, detail=1, metal=True)

# ---- lathe 层叠青蓝甲长袍（心 y≈2.2）：深蓝衬裙→青蓝甲裙→金下缘→赭石衣纹带→青蓝上甲→金腰带→青蓝胸甲→深蓝领
m.lathe(ARMOR_D, (0, 1.50, 0), [(0.435, 0), (0.44, 0.06), (0.415, 0.16), (0.38, 0.20)], **LAT)
m.lathe(ARMOR, (0, 1.60, 0), [(0.425, 0), (0.39, 0.12), (0.325, 0.32), (0.30, 0.52)], **LAT)
m.lathe(GOLD, (0, 1.60, 0), [(0.425, 0), (0.43, 0.035), (0.418, 0.06)], metal=True, **LAT)
m.lathe(OCHRE, (0, 2.06, 0), [(0.315, 0), (0.322, 0.05), (0.308, 0.10)], **LAT)
m.lathe(ARMOR, (0, 2.14, 0), [(0.312, 0), (0.318, 0.12), (0.30, 0.26)], **LAT)
m.lathe(GOLD, (0, 2.42, 0), [(0.335, 0), (0.345, 0.03), (0.33, 0.07)], metal=True, **LAT)
m.lathe(ARMOR, (0, 2.47, 0), [(0.325, 0), (0.335, 0.10), (0.31, 0.22), (0.185, 0.36)], **LAT)
m.lathe(GOLD, (0, 2.47, 0), [(0.325, 0), (0.335, 0.045)], metal=True, **LAT)
m.lathe(ARMOR_D, (0, 2.80, 0), [(0.235, 0), (0.19, 0.10), (0.15, 0.16)], **LAT)

# ---- 甲裙金铆钉（6 枚，彩绘木雕铆钉感）
for k in range(6):
    a = math.radians(30.0 + 60.0 * k)
    m.ball(GOLD, (0.33 * math.cos(a), 1.95, 0.27 * math.sin(a)), 0.028, detail=1, metal=True)

# ---- 胸前念珠（10 颗 + 金顶坠，锚点）
for i in range(10):
    a = math.radians(i * 36.0)
    m.ball(BEAD, (0.185 * math.cos(a), 2.60 + 0.13 * math.sin(a), 0.276), 0.046, detail=1)
m.ball(GOLD, (0, 2.47, 0.30), 0.05, detail=1, metal=True)
m.ball(RED, (0, 2.62, 0.272), (0.072, 0.088, 0.03), detail=1)  # 胸甲朱砂徽记

# ---- 双臂（青蓝甲袖 + 金兽面肩甲 + 金护腕 + 深肤手）：右手握月牙铲，左手托念珠
for sx in (-1, 1):
    m.ball(GOLD, (0.30 * sx, 2.86, 0.01), (0.145, 0.105, 0.15), metal=True)
m.rod(ARMOR, (0.29, 2.80, 0.02), (0.575, 2.53, 0.14), 0.093, 0.08, sides=14)
m.rod(ARMOR, (0.575, 2.53, 0.14), (0.76, 2.36, 0.24), 0.078, 0.066, sides=14)
m.rod(GOLD2, (0.70, 2.44, 0.21), (0.76, 2.36, 0.24), 0.072, sides=14, metal=True)
m.ball(SKIN, (0.77, 2.31, 0.25), 0.072)
m.rod(ARMOR, (-0.29, 2.80, 0.02), (-0.57, 2.55, 0.10), 0.093, 0.08, sides=14)
m.rod(ARMOR, (-0.57, 2.55, 0.10), (-0.24, 2.50, 0.29), 0.078, 0.066, sides=14)
m.rod(GOLD2, (-0.45, 2.52, 0.18), (-0.26, 2.50, 0.28), 0.07, sides=14, metal=True)
m.ball(SKIN, (-0.11, 2.50, 0.315), 0.068)

# ---- 长柄月牙铲拄地（锚点）：赭石木柄 + 三道金箍 + 顶端深金月牙刃（弧形渐细管）
m.rod(OCHRE, (0.75, 0.0, 0.25), (0.75, 3.95, 0.25), 0.046, sides=16)
m.rod(GOLD, (0.75, 0.0, 0.25), (0.75, 0.16, 0.25), 0.056, sides=14, metal=True)
m.rod(GOLD, (0.75, 2.88, 0.25), (0.75, 3.02, 0.25), 0.052, sides=14, metal=True)
m.rod(GOLD, (0.75, 3.75, 0.25), (0.75, 3.95, 0.25), 0.056, sides=14, metal=True)
m.ball(GOLD, (0.75, 3.95, 0.25), 0.075, detail=1, metal=True)  # 铲座
_cres = [((0.44, 4.07, 0.25), (0.58, 3.97, 0.25), 0.016, 0.042),
         ((0.58, 3.97, 0.25), (0.75, 3.92, 0.25), 0.042, 0.058),
         ((0.75, 3.92, 0.25), (0.92, 3.97, 0.25), 0.058, 0.042),
         ((0.92, 3.97, 0.25), (1.06, 4.07, 0.25), 0.042, 0.016)]
for p, q, r1, r2 in _cres:
    m.rod(GOLD2, p, q, r1, r2, sides=14, metal=True)
for p, r in (((0.58, 3.97, 0.25), 0.042), ((0.75, 3.92, 0.25), 0.058), ((0.92, 3.97, 0.25), 0.042)):
    m.ball(GOLD2, p, r, detail=1, metal=True)

# ---- 颈 + 小头（深肤）+ 双耳
m.rod(SKIN, (0, 2.85, 0), (0, 3.50, 0), 0.095, sides=14)
m.ball(SKIN, (0, 3.70, 0), (0.30, 0.30, 0.28))
for sx in (-1, 1):
    m.ball(SKIN, (0.30 * sx, 3.68, 0.02), (0.03, 0.06, 0.04), detail=1)

# ---- 深黑发髻（锚点）：发盔 + 后发 + 高髻 + 金额带 + 金发簪 + 朱缨（总高≈4.55）
m.ball(HAIR, (0, 3.78, -0.055), (0.305, 0.29, 0.285))
m.ball(HAIR, (0, 3.62, -0.14), (0.27, 0.26, 0.22))
m.torus(GOLD, (0, 3.86, -0.03), 0.283, 0.036, rot=(1.5708, 0, 0), maj=24, mn=8, metal=True)
m.ball(RED, (0, 3.86, 0.25), 0.034, detail=1)  # 额带前朱砂宝珠
m.ball(HAIR, (0, 4.10, -0.06), (0.105, 0.095, 0.09), detail=1)
m.rod(GOLD, (-0.17, 4.11, -0.06), (0.17, 4.11, -0.06), 0.016, sides=10, metal=True)
for sx in (-1, 1):
    m.ball(GOLD, (0.175 * sx, 4.11, -0.06), 0.028, detail=1, metal=True)
m.rod(RED, (0, 4.16, -0.06), (0, 4.38, -0.06), 0.035, 0.02, sides=10)
m.ball(GOLD, (0, 4.42, -0.06), 0.035, detail=1, metal=True)

# ---- 脸部彩绘：坚毅凤眼（外角上挑）+ 剑眉 + 红颊 + 鼻 + 坚毅直唇
for sx in (-1, 1):
    m.rod(INK, (0.075 * sx, 3.72, 0.258), (0.215 * sx, 3.755, 0.185), 0.013, sides=10)
    m.rod(HAIR, (0.065 * sx, 3.80, 0.25), (0.21 * sx, 3.815, 0.182), 0.016, sides=10)
    m.ball(BLUSH, (0.17 * sx, 3.60, 0.195), (0.055, 0.042, 0.02), detail=1)
m.ball(SKIN2, (0, 3.67, 0.285), 0.022, detail=1)
m.rod(MOUTH, (-0.065, 3.565, 0.256), (0.065, 3.565, 0.256), 0.014, sides=12)

# ---- 短须（锚点）：髭须两撇 + 下颌短须 + 颊须
for sx in (-1, 1):
    m.rod(HAIR, (0.025 * sx, 3.585, 0.268), (0.145 * sx, 3.565, 0.235), 0.013, sides=10)
    m.ball(HAIR, (0.20 * sx, 3.52, 0.10), (0.055, 0.06, 0.05), detail=1)
m.ball(HAIR, (0, 3.42, 0.12), (0.09, 0.075, 0.06), detail=1)

# ---- 赭石飘带（path 曲线管，木偶分节感）：自肩后绕袍而下
m.path(OCHRE, [(-0.28, 2.82, -0.14), (-0.58, 2.60, -0.38), (-0.70, 2.10, -0.52),
                (-0.62, 1.60, -0.44), (-0.50, 1.26, -0.32)], 0.036, sides=12)
m.path(OCHRE, [(0.28, 2.82, -0.14), (0.58, 2.60, -0.38), (0.70, 2.10, -0.52),
               (0.62, 1.60, -0.44), (0.50, 1.26, -0.32)], 0.036, sides=12)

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
