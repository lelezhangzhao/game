# -*- coding: utf-8 -*-
"""C-tangseng · 唐僧 ×「C 彩绘木雕戏偶」3D 原型
展签：取经之主 · 九环锡杖
骨架（briefs.md 风格 C，四人统一 4.5 头身修长）：总高≈4.6（高冠至≈4.8）；细长腿 r≈0.13；
身体 lathe 层叠长袍 心 y≈2.2 尺寸(0.42,0.95,0.34)；小头球心 y≈3.7 半径≈0.30。
木雕彩绘：主体平滑（flat=False）+ 衣纹金缘/赭石带 lathe 层叠 + 福田格金条；
凤眼·红颊彩绘脸；配色朱砂红/石青/赭石/金；石青飘带 path 曲线管（戏偶分节感）。
识别锚点：光头+金色五佛冠 · 红袈裟 #b23a3a 金缘 #e8b84a · 九环锡杖(金杆+顶串小金环) ·
金色头光 · 胸前念珠 · 肤 #ffd9b8 · 平静慈眉
2026-12-22 回炉（五官与质感硬标准）：凤眼白眼片+黑瞳+白高光、红颊彩绘、彩绘嘴线（件数只增不减）；
锡杖放大约 1.3 倍；木雕衣纹 lathe 层叠加密（赭石/石青带+描金勾边）；冠/袍描金勾边件；飘带加描金伴带层次。
"""
import math as _math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

ROBE = '#b23a3a'   # 朱砂红袈裟
GOLD = '#e8b84a'   # 金缘 / 金饰（显式 metal=True）
SKIN = '#ffd9b8'   # 肤色
AZURE = '#2f5a6a'  # 石青（内裙下摆 / 飘带）
OCHRE = '#9c5a2e'  # 赭石（僧裤 / 腰绦 / 衣纹带）
BEAD = '#7a4a2e'   # 念珠
INK = '#4a3328'    # 凤眼墨线
EYEW = '#f5efdd'   # 凤眼白眼片（彩绘暖白）
PUPIL = '#241a12'  # 黑瞳
HILITE = '#ffffff'  # 白高光点
BROW = '#6b4a34'   # 慈眉
LIP = '#a3543e'    # 唇色
BLUSH = '#d95848'  # 红颊彩绘
GEM = '#c03028'    # 冠前宝珠
SHOE = '#6b2a20'   # 深红僧鞋

m = Model()

# ---- 细长腿 r=0.13（赭石僧裤）+ 小僧鞋
for sx in (-1, 1):
    m.rod(OCHRE, (0.17 * sx, 0.02, 0.03), (0.17 * sx, 1.02, 0.03), 0.13, sides=20)
    m.ball(SHOE, (0.18 * sx, 0.06, 0.15), (0.10, 0.05, 0.13), detail=1)

# ---- 石青内裙下摆（y 0.96→1.25 露边）
m.lathe(AZURE, (0, 0, 0), [(0.05, 0.96), (0.50, 0.96), (0.54, 1.04), (0.52, 1.25), (0.05, 1.25)],
        sections=36, rot=(-_math.pi / 2, 0, 0))

# ---- 朱砂红袈裟主体：lathe 层叠长袍 y 1.18→3.24（心≈2.2）
m.lathe(ROBE, (0, 0, 0), [(0.05, 1.18), (0.56, 1.18), (0.58, 1.35), (0.50, 1.62), (0.43, 1.88),
                           (0.41, 2.12), (0.43, 2.42), (0.41, 2.72), (0.33, 2.95), (0.18, 3.08),
                           (0.12, 3.22), (0.05, 3.24)],
        sections=36, rot=(-_math.pi / 2, 0, 0))

# ---- 衣纹金缘 / 赭石带（lathe 层叠彩绘纹）
m.torus(GOLD, (0, 1.20, 0), 0.565, 0.025, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 下摆金缘
m.lathe(OCHRE, (0, 0, 0), [(0.05, 1.55), (0.505, 1.55), (0.525, 1.63), (0.505, 1.71), (0.05, 1.71)],
        sections=36, rot=(-_math.pi / 2, 0, 0))  # 赭石衣纹带
m.lathe(OCHRE, (0, 0, 0), [(0.05, 1.98), (0.455, 1.98), (0.465, 2.10), (0.445, 2.16), (0.05, 2.16)],
        sections=36, rot=(-_math.pi / 2, 0, 0))  # 赭石腰绦
m.torus(GOLD, (0, 1.96, 0), 0.44, 0.025, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 腰绦上金缘
m.torus(GOLD, (0, 1.33, 0), 0.575, 0.022, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 下摆第二道描金勾边
m.lathe(OCHRE, (0, 0, 0), [(0.05, 2.42), (0.44, 2.42), (0.445, 2.50), (0.425, 2.56), (0.05, 2.56)],
        sections=36, rot=(-_math.pi / 2, 0, 0))  # 赭石衣纹带（层叠加密）
m.torus(GOLD, (0, 2.57, 0), 0.427, 0.02, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 带下描金勾边
m.lathe(AZURE, (0, 0, 0), [(0.05, 2.62), (0.425, 2.62), (0.43, 2.70), (0.415, 2.75), (0.05, 2.75)],
        sections=36, rot=(-_math.pi / 2, 0, 0))  # 石青衣纹带（层叠加密）
m.torus(GOLD, (0, 2.76, 0), 0.417, 0.02, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 带下描金勾边
m.torus(GOLD, (0, 2.98, 0), 0.32, 0.022, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 领口金缘

# ---- 福田格金条（中竖条 ×3 + 斜挂袈裟缘 ×2）
m.rod(GOLD, (0, 3.02, 0.30), (0, 2.35, 0.42), 0.04, sides=14, metal=True)
m.rod(GOLD, (0, 2.35, 0.42), (0, 1.75, 0.47), 0.04, sides=14, metal=True)
m.rod(GOLD, (0, 1.75, 0.47), (0, 1.22, 0.555), 0.04, sides=14, metal=True)
m.rod(GOLD, (-0.26, 2.88, 0.215), (0.28, 2.12, 0.30), 0.045, sides=14, metal=True)
m.rod(GOLD, (-0.18, 2.55, 0.385), (0.14, 2.30, 0.395), 0.04, sides=14, metal=True)

# ---- 胸前念珠（10 颗 + 金顶坠）
for i in range(10):
    a = _math.radians(i * 36.0)
    m.ball(BEAD, (0.19 * _math.cos(a), 2.50 + 0.13 * _math.sin(a), 0.39), 0.05, detail=1)
m.ball(GOLD, (0, 2.30, 0.40), 0.045, detail=1, metal=True)

# ---- 双臂（红袈裟衣袖 + 金肘关节球 + 肤手）：右手握锡杖，左手托念珠
for sx in (-1, 1):
    m.ball(ROBE, (0.33 * sx, 2.94, 0.02), 0.09, detail=1)
    m.rod(GOLD, (0.10 * sx, 3.02, 0.155), (0.30 * sx, 2.97, 0.06), 0.02, sides=10, metal=True)  # 肩线描金勾边
m.rod(ROBE, (0.34, 2.92, 0.06), (0.60, 2.55, 0.16), 0.075, sides=20)
m.rod(ROBE, (0.60, 2.55, 0.16), (0.74, 2.30, 0.26), 0.06, sides=20)
m.ball(GOLD, (0.60, 2.55, 0.16), 0.055, detail=1, metal=True)
m.ball(SKIN, (0.74, 2.28, 0.27), 0.07, detail=1)
m.rod(ROBE, (-0.34, 2.92, 0.06), (-0.60, 2.55, 0.14), 0.075, sides=20)
m.rod(ROBE, (-0.60, 2.55, 0.14), (-0.18, 2.42, 0.34), 0.06, sides=20)
m.ball(GOLD, (-0.60, 2.55, 0.14), 0.055, detail=1, metal=True)
m.ball(SKIN, (-0.16, 2.42, 0.36), 0.07, detail=1)

# ---- 九环锡杖（识别度放大约 1.3 倍）：金杆拄地 + 杖镦 + 顶珠 + 顶端串挂 5 大金环（九环示意）
m.rod(GOLD, (0.74, 0.0, 0.28), (0.74, 4.18, 0.28), 0.058, sides=20, metal=True)
m.rod(GOLD, (0.74, 0.0, 0.28), (0.74, 0.12, 0.28), 0.078, sides=16, metal=True)  # 杖镦
m.ball(GOLD, (0.74, 4.26, 0.28), 0.078, detail=1, metal=True)
for k, y in enumerate((3.44, 3.60, 3.76, 3.92, 4.08)):
    m.torus(GOLD, (0.74, y, 0.28), 0.156, 0.024, rot=(0, k * _math.pi / 3, 0), maj=20, mn=8, metal=True)

# ---- 颈 + 小头（肤）+ 双耳
m.rod(SKIN, (0, 3.22, 0.01), (0, 3.44, 0.01), 0.085, sides=16)
m.ball(SKIN, (0, 3.70, 0), (0.30, 0.30, 0.28), detail=2)
for sx in (-1, 1):
    m.ball(SKIN, (0.30 * sx, 3.68, 0.02), (0.03, 0.06, 0.04), detail=1)

# ---- 彩绘脸（硬标准：凤眼片+瞳+高光，件数只增）：白眼片+黑瞳+白高光+凤眼墨线 / 慈眉 / 白毫 / 红颊 / 鼻 / 彩绘嘴线
for sx in (-1, 1):
    m.ball(EYEW, (0.148 * sx, 3.715, 0.243), (0.088, 0.05, 0.034), rot=(0, 0.2 * sx, 0.16 * sx), detail=1)  # 凤眼白眼片（外角上挑）
    m.ball(PUPIL, (0.152 * sx, 3.722, 0.265), 0.03, detail=1)    # 黑瞳
    m.ball(HILITE, (0.176 * sx, 3.744, 0.278), 0.013, detail=1)  # 白高光点
    m.rod(INK, (0.075 * sx, 3.715, 0.265), (0.215 * sx, 3.752, 0.188), 0.012, sides=10)  # 凤眼墨线（彩绘勾边）
    m.rod(BROW, (0.06 * sx, 3.795, 0.255), (0.20 * sx, 3.805, 0.19), 0.012, sides=10)   # 慈眉
    m.ball(BLUSH, (0.185 * sx, 3.60, 0.185), (0.055, 0.04, 0.02), detail=1)            # 红颊彩绘
m.ball(GOLD, (0, 3.79, 0.262), 0.018, detail=1, metal=True)  # 白毫
m.ball(SKIN, (0, 3.66, 0.285), 0.022, detail=1)  # 鼻
m.rod(LIP, (-0.05, 3.555, 0.262), (0, 3.575, 0.268), 0.012, sides=12)  # 彩绘嘴线
m.rod(LIP, (0, 3.575, 0.268), (0.05, 3.555, 0.262), 0.012, sides=12)

# ---- 金色五佛冠（毗卢帽式华丽高冠，冠顶≈4.78）：宽檐+三层台+圆顶+宝珠顶
m.lathe(GOLD, (0, 0, 0), [(0.02, 3.79), (0.34, 3.79), (0.34, 3.85), (0.03, 3.85)],
        sections=36, rot=(-_math.pi / 2, 0, 0), metal=True)  # 宽檐
m.ball(GEM, (0, 3.83, 0.335), 0.045, detail=1)  # 檐前宝珠
m.lathe(GOLD, (0, 0, 0), [(0.02, 3.85), (0.295, 3.85), (0.28, 3.98)], sections=36,
        rot=(-_math.pi / 2, 0, 0), metal=True)  # 一层台
for x in (-0.20, -0.10, 0.0, 0.10, 0.20):  # 五佛点
    z = _math.sqrt(max(0.29 ** 2 - x ** 2, 0.01)) + 0.01
    m.ball(GOLD, (x, 3.92, z), 0.028, detail=1, metal=True)
m.lathe(GOLD, (0, 0, 0), [(0.02, 3.98), (0.26, 3.98), (0.245, 4.12)], sections=36,
        rot=(-_math.pi / 2, 0, 0), metal=True)  # 二层台
m.lathe(GOLD, (0, 0, 0), [(0.02, 4.12), (0.22, 4.12), (0.19, 4.26)], sections=36,
        rot=(-_math.pi / 2, 0, 0), metal=True)  # 三层台
for x in (-0.12, 0.0, 0.12):  # 三层红宝
    z = _math.sqrt(max(0.205 ** 2 - x ** 2, 0.01)) + 0.01
    m.ball(GEM, (x, 4.19, z), 0.03, detail=1)
m.lathe(GOLD, (0, 0, 0), [(0.02, 4.26), (0.155, 4.26), (0.10, 4.40), (0.05, 4.50), (0.02, 4.50)],
        sections=36, rot=(-_math.pi / 2, 0, 0), metal=True)  # 圆顶
for sx in (-1, 1):
    m.ball(GOLD, (0.33 * sx, 3.82, 0.02), 0.04, detail=1, metal=True)  # 檐侧扣珠
m.rod(GOLD, (0, 4.50, 0), (0, 4.68, 0), 0.02, sides=12, metal=True)  # 顶针
m.ball(GOLD, (0, 4.72, 0), 0.055, detail=1, metal=True)  # 顶宝珠
# ---- 冠体描金勾边（宽檐缘 + 三层层台缘水平金环）
m.torus(GOLD, (0, 3.82, 0), 0.348, 0.018, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 宽檐缘勾边
m.torus(GOLD, (0, 3.97, 0), 0.282, 0.018, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 一层台勾边
m.torus(GOLD, (0, 4.11, 0), 0.247, 0.016, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 二层台勾边
m.torus(GOLD, (0, 4.25, 0), 0.202, 0.016, rot=(_math.pi / 2, 0, 0), maj=28, mn=8, metal=True)  # 三层台勾边

# ---- 金色头光：头后立式细圆环（z=-0.52，避开冠/头/飘带）
m.torus(GOLD, (0, 4.05, -0.52), 0.28, 0.02, maj=32, mn=8, metal=True)

# ---- 石青飘带（path 曲线管，木偶分节感）：冠后垂落两侧 + 描金细伴带（层次）
m.path(AZURE, [(0.40, 3.98, -0.12), (0.68, 3.66, -0.06), (0.82, 3.05, 0.02),
               (0.68, 2.35, 0.08), (0.55, 1.60, 0.10)], 0.042, sides=20)
m.path(AZURE, [(-0.40, 3.98, -0.12), (-0.68, 3.66, -0.06), (-0.82, 3.05, 0.02),
               (-0.68, 2.35, 0.08), (-0.55, 1.60, 0.10)], 0.042, sides=20)
m.path(GOLD, [(0.30, 4.14, -0.10), (0.52, 3.80, -0.02), (0.62, 3.18, 0.07),
              (0.50, 2.50, 0.13), (0.42, 1.80, 0.15)], 0.024, sides=16, metal=True)
m.path(GOLD, [(-0.30, 4.14, -0.10), (-0.52, 3.80, -0.02), (-0.62, 3.18, 0.07),
              (-0.50, 2.50, 0.13), (-0.42, 1.80, 0.15)], 0.024, sides=16, metal=True)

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
