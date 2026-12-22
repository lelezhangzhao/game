# -*- coding: utf-8 -*-
"""C-zhubajie · 猪八戒 ×「C 彩绘木雕戏偶」3D 原型（4.5 头身修长）
展签：二师兄 · 九齿钉耙
骨架（briefs.md 风格 C）：总高≈4.6（华丽僧冠至≈4.7）；细长腿 r≈0.13；身体 lathe 层叠长袍
心 y≈2.2 尺寸(0.42,0.95,0.34)（lathe 截面用 scale(1,0.82,1) 压扁 z 向）；小头球心 y≈3.7 半径≈0.30。
木雕彩绘感：主体平滑 + 衣纹甲片 lathe 层叠；脸部彩绘色块（凤眼、红颊）；配色浓烈（朱砂红/石青/赭石/金）；
飘带用 path 曲线管。
识别锚点（A 节八戒行）：粉猪皮 #e8a8a0 大耳猪鼻圆肚 · 小僧帽 · 蓝甲 #4a6a8a 深蓝 #26323f ·
钉耙扛肩 · 憨笑 · 念珠；按参考图 C 神像/戏偶气质重绘：华丽蓝金僧冠 + 露腹圆肚 + 云头履 + 威严憨态站姿。
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

PINK = '#e8a8a0'    # 粉猪皮（锚点）
PINK_D = '#d68f8a'  # 深粉（鼻基环 / 肚脐）
BLUE = '#4a6a8a'    # 蓝甲（锚点）
DBLUE = '#26323f'   # 深蓝（锚点：衬裙 / 肩甲 / 僧冠）
AZUR = '#2f5a6e'   # 石青（束腰衣纹）
GOLD = '#e0a832'   # 金饰
GOLD2 = '#c9922e'  # 深金
OCHRE = '#9c5a30'  # 赭石（飘带）
RED = '#b23a3a'    # 朱砂红（冠缨 / 宝珠）
WOOD = '#7a5836'   # 耙杆木色
BOOT = '#43301f'   # 赭褐云头履
BEAD = '#4a2e1e'   # 念珠（深褐）
EYE = '#2a1a12'
BROW = '#6b4a34'
WHITE = '#f7f2e8'
CHEEK = '#d96a4a'  # 红颊
MOUTH = '#7a2f22'
NOSTRIL = '#7a3b35'

SQ = (1.0, 0.82, 1.0)   # lathe 压扁比：x/z ≈ 0.42/0.34
LAT = dict(sections=26, scale=SQ)

m = Model()

# ---- 细长腿 r≈0.13（深蓝裤）+ 赭褐云头履（金口沿 + 上翘金云头）
for sx in (-1, 1):
    m.rod(DBLUE, (0.15 * sx, 0.50, 0), (0.15 * sx, 1.60, 0), 0.128, 0.112, sides=16)
    m.rod(BOOT, (0.15 * sx, 0.32, 0), (0.15 * sx, 0.64, 0), 0.138, 0.122, sides=16)
    m.torus(GOLD, (0.15 * sx, 0.615, 0), 0.128, 0.026, rot=(1.5708, 0, 0),
            maj=20, mn=7, metal=True)
    m.rod(BOOT, (0.15 * sx, 0.15, -0.03), (0.15 * sx, 0.13, 0.22), 0.10, 0.088, sides=14)
    m.ball(BOOT, (0.15 * sx, 0.185, 0.26), 0.085, detail=2)
    m.ball(GOLD, (0.15 * sx, 0.245, 0.315), 0.048, detail=1, metal=True)  # 上翘云头

# ---- lathe 层叠长袍（心 y≈2.2）：深蓝衬裙→蓝甲下袍→粉皮圆肚（露腹）→石青束腰→金腰带→蓝甲胸甲→深蓝领
m.lathe(DBLUE, (0, 1.50, 0), [(0.435, 0), (0.44, 0.06), (0.415, 0.16), (0.38, 0.20)], **LAT)
m.lathe(AZUR, (0, 1.58, 0), [(0.438, 0), (0.441, 0.035), (0.432, 0.07)], **LAT)   # 衬裙石青描边
m.lathe(BLUE, (0, 1.60, 0), [(0.43, 0), (0.40, 0.12), (0.355, 0.32), (0.33, 0.50)], **LAT)
m.lathe(DBLUE, (0, 1.90, 0), [(0.386, 0), (0.39, 0.05), (0.38, 0.10)], **LAT)    # 下袍深蓝纹带
m.ball(PINK, (0, 2.08, 0.13), (0.295, 0.285, 0.185))          # 圆肚（锚点：粉皮露腹）
m.ball(PINK_D, (0, 2.03, 0.315), 0.026, detail=1)             # 肚脐
m.lathe(AZUR, (0, 2.28, 0), [(0.335, 0), (0.345, 0.05), (0.33, 0.10)], **LAT)
m.lathe(GOLD, (0, 2.40, 0), [(0.34, 0), (0.35, 0.03), (0.335, 0.07)], metal=True, **LAT)
m.ball(RED, (0, 2.44, 0.295), 0.04, detail=1)                 # 带扣宝珠
m.lathe(BLUE, (0, 2.46, 0), [(0.33, 0), (0.34, 0.10), (0.315, 0.22), (0.19, 0.36)], **LAT)
m.lathe(GOLD, (0, 2.55, 0), [(0.337, 0), (0.341, 0.035), (0.331, 0.075)], metal=True, **LAT)  # 胸甲描金勾边
m.ball(GOLD, (0, 2.62, 0.285), (0.085, 0.085, 0.025), metal=True)  # 胸甲金徽
m.ball(RED, (0, 2.62, 0.30), 0.035, detail=1)                 # 徽心朱珠
m.lathe(DBLUE, (0, 2.80, 0), [(0.235, 0), (0.19, 0.10), (0.15, 0.16)], **LAT)
m.lathe(AZUR, (0, 2.90, 0), [(0.185, 0), (0.16, 0.06), (0.135, 0.10)], **LAT)  # 领口石青缘
m.rod(PINK, (0, 2.95, 0), (0, 3.48, 0), 0.095, sides=14)      # 粉皮颈

# ---- 深蓝兽面肩甲（金钉）+ 双臂（右手低握耙杆，左手搭圆肚）+ 金护腕
for sx in (-1, 1):
    m.ball(DBLUE, (0.30 * sx, 2.86, 0.01), (0.15, 0.11, 0.155))
    m.ball(GOLD, (0.30 * sx, 2.955, 0.01), 0.045, detail=1, metal=True)
m.rod(BLUE, (0.29, 2.80, 0.02), (0.58, 2.60, 0.14), 0.093, 0.08, sides=14)
m.rod(BLUE, (0.58, 2.60, 0.14), (0.586, 1.98, 0.291), 0.078, 0.066, sides=14)
m.rod(GOLD2, (0.585, 2.09, 0.262), (0.586, 1.98, 0.291), 0.08, sides=14, metal=True)
m.ball(PINK, (0.60, 1.97, 0.30), 0.07)                        # 右手握杆
m.rod(BLUE, (-0.29, 2.80, 0.02), (-0.57, 2.62, -0.06), 0.093, 0.08, sides=14)
m.rod(BLUE, (-0.57, 2.62, -0.06), (-0.30, 2.20, 0.27), 0.078, 0.066, sides=14)
m.rod(GOLD2, (-0.349, 2.276, 0.21), (-0.30, 2.20, 0.27), 0.078, sides=14, metal=True)
m.ball(PINK, (-0.28, 2.19, 0.29), 0.07)                       # 左手搭肚

# ---- 胸前念珠（11 颗深褐珠圈，贴甲面 U 形下垂）
for k in range(11):
    t = -1.2 + 0.24 * k
    m.ball(BEAD, (0.148 * math.sin(t), 3.32 - 0.44 * math.cos(t),
                  0.145 + 0.05 * math.cos(t)), 0.03, detail=1)

# ---- 九齿钉耙扛肩：木杆自右手斜过右肩扬向头侧上方，金箍包顶端 + 底端金帽
m.rod(WOOD, (0.52, 1.62, 0.42), (0.92, 3.85, -0.40), 0.058, sides=16)
m.rod(GOLD2, (0.866, 3.53, -0.30), (0.92, 3.85, -0.40), 0.072, sides=16, metal=True)
m.ball(GOLD, (0.52, 1.62, 0.42), 0.075, detail=1, metal=True)
m.ball(GOLD, (0.92, 3.85, -0.40), 0.075, detail=1, metal=True)

# ---- 耙头（识别度放大约 1.3 倍）：金月牙横梁 + 九齿扇形上扬
_p0 = (0.478, 3.724, -0.53)
_p1 = (0.92, 3.88, -0.40)
_p2 = (1.362, 3.724, -0.53)
m.rod(GOLD, _p0, _p1, 0.058, sides=14, metal=True)
m.rod(GOLD, _p1, _p2, 0.058, sides=14, metal=True)
for p in (_p0, _p1, _p2):
    m.ball(GOLD, p, 0.058, detail=1, metal=True)
for i in range(9):
    t = i / 8.0
    u = 1.0 - t
    px = u * u * _p0[0] + 2 * t * u * _p1[0] + t * t * _p2[0]
    py = u * u * _p0[1] + 2 * t * u * _p1[1] + t * t * _p2[1]
    pz = u * u * _p0[2] + 2 * t * u * _p1[2] + t * t * _p2[2]
    m.rod(GOLD, (px, py, pz), (px + (t - 0.5) * 0.55, py + 0.34, pz + 0.075),
          0.032, 0.013, sides=10, metal=True)

# ---- 赭石飘带（path 曲线管，双带自肩后绕袍而下）
m.path(OCHRE, [(-0.28, 2.82, -0.14), (-0.58, 2.62, -0.38), (-0.72, 2.15, -0.52),
               (-0.66, 1.65, -0.46), (-0.52, 1.28, -0.34)], 0.034, sides=12)
m.path(OCHRE, [(0.28, 2.82, -0.14), (0.58, 2.62, -0.38), (0.72, 2.15, -0.52),
               (0.66, 1.65, -0.46), (0.52, 1.28, -0.34)], 0.034, sides=12)
# 内层描金细带 + 带尾金坠（飘带加层次）
m.path(GOLD, [(-0.24, 2.80, -0.10), (-0.52, 2.60, -0.33), (-0.64, 2.15, -0.45),
              (-0.58, 1.68, -0.40), (-0.46, 1.34, -0.29)], 0.016, sides=10, metal=True)
m.ball(GOLD, (-0.44, 1.30, -0.27), 0.032, detail=1, metal=True)
m.path(GOLD, [(0.24, 2.80, -0.10), (0.52, 2.60, -0.33), (0.64, 2.15, -0.45),
              (0.58, 1.68, -0.40), (0.46, 1.34, -0.29)], 0.016, sides=10, metal=True)
m.ball(GOLD, (0.44, 1.30, -0.27), 0.032, detail=1, metal=True)

# ---- 小头（球心 y=3.7 r≈0.30）：粉猪皮 + 大耳（外张）+ 猪鼻（短粗筒 + 基环 + 双鼻孔）
m.ball(PINK, (0, 3.70, 0), (0.30, 0.29, 0.29))
for sx in (-1, 1):
    m.ball(PINK, (0.335 * sx, 3.78, -0.03), (0.065, 0.16, 0.12), rot=(0, 0, -0.35 * sx))
    m.ball(PINK_D, (0.35 * sx, 3.78, 0.015), (0.032, 0.115, 0.07), rot=(0, 0, -0.35 * sx),
           detail=1)
m.rod(PINK, (0, 3.62, 0.20), (0, 3.62, 0.38), 0.085, 0.09, sides=16)
for sx in (-1, 1):
    m.torus(GOLD, (0.35 * sx, 3.665, -0.02), 0.03, 0.009, rot=(0, 1.5708, 0),
            maj=12, mn=6, metal=True)                          # 耳垂描金环
m.torus(PINK_D, (0, 3.62, 0.24), 0.088, 0.014, maj=22, mn=8)
for sx in (-1, 1):
    m.ball(NOSTRIL, (0.038 * sx, 3.635, 0.375), 0.02, detail=1)

# ---- 脸部彩绘：凤眼（白圈 + 上挑黑睛）+ 眉 + 红颊 + 憨笑（咧嘴白牙 + 小獠牙）
for sx in (-1, 1):
    m.ball(WHITE, (0.095 * sx, 3.76, 0.252), (0.075, 0.05, 0.028), detail=1)
    m.ball(EYE, (0.10 * sx, 3.765, 0.272), (0.036, 0.026, 0.02), rot=(0, 0, 0.3 * sx),
           detail=1)
    m.ball(WHITE, (0.088 * sx, 3.782, 0.287), 0.013, detail=1)  # 瞳上白高光（硬标准）
    m.rod(BROW, (0.05 * sx, 3.85, 0.245), (0.16 * sx, 3.88, 0.20), 0.014, sides=10)
    m.ball(CHEEK, (0.16 * sx, 3.60, 0.225), (0.055, 0.045, 0.02), detail=1)
    m.cone(WHITE, (0.10 * sx, 3.46, 0.245), 0.02, 0.07, rot=(-1.35, 0, 0), sides=10)
m.ball(MOUTH, (0, 3.50, 0.235), (0.105, 0.048, 0.03))
m.box(WHITE, (0, 3.525, 0.262), (0.15, 0.032, 0.03))
m.rod(MOUTH, (-0.115, 3.50, 0.243), (0, 3.547, 0.258), 0.015, sides=10)  # 彩绘上翘嘴线
m.rod(MOUTH, (0, 3.547, 0.258), (0.115, 3.50, 0.243), 0.015, sides=10)

# ---- 华丽僧冠（小僧帽锚点的戏偶化：金口沿 + 深蓝穹顶 + 前朱珠 + 双层金翅 + 朱缨顶珠，顶至≈4.66）
m.torus(GOLD, (0, 3.97, 0), 0.205, 0.05, rot=(1.5708, 0, 0), maj=22, mn=9, metal=True)
m.lathe(GOLD, (0, 3.99, 0), [(0.268, 0), (0.272, 0.045)], metal=True, **LAT)
m.lathe(DBLUE, (0, 4.00, 0), [(0.262, 0), (0.285, 0.05), (0.245, 0.13), (0.15, 0.21),
                              (0.045, 0.265)], scale=(1.0, 0.86, 1.0), sections=26)
m.torus(GOLD, (0, 4.10, 0), 0.252, 0.02, rot=(1.5708, 0, 0), maj=22, mn=7,
        metal=True)                                            # 冠身描金环
for a in (0.785, 2.356, 3.927, 5.498):                         # 穹顶描金竖筋×4
    m.rod(GOLD2, (0.27 * math.cos(a), 4.03, 0.232 * math.sin(a)),
          (0.10 * math.cos(a), 4.235, 0.086 * math.sin(a)), 0.014, sides=8, metal=True)
m.ball(RED, (0, 4.10, 0.24), 0.048, detail=1)                 # 冠前朱珠
for sx in (-1, 1):
    m.rod(GOLD2, (0.26 * sx, 4.06, -0.04), (0.46 * sx, 4.32, -0.07), 0.028, 0.016,
          sides=12, metal=True)
    m.ball(GOLD, (0.32 * sx, 4.14, -0.05), (0.09, 0.03, 0.06), rot=(0, 0, 0.5 * sx),
           metal=True)
    m.ball(GOLD, (0.40 * sx, 4.24, -0.06), (0.12, 0.036, 0.075), rot=(0, 0, 0.5 * sx),
           metal=True)
    m.ball(GOLD2, (0.46 * sx, 4.32, -0.07), 0.03, detail=1, metal=True)
m.rod(GOLD2, (0, 4.22, 0), (0, 4.50, 0), 0.02, sides=10, metal=True)
m.ball(RED, (0, 4.55, 0), (0.05, 0.068, 0.05), detail=1)      # 朱缨
m.ball(GOLD, (0, 4.635, 0), 0.028, detail=1, metal=True)      # 缨顶金珠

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
