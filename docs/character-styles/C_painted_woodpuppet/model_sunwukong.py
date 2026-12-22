# -*- coding: utf-8 -*-
"""C-sunwukong · 孙悟空 ×「C 彩绘木雕戏偶」3D 原型（4.5 头身修长）
展签：大师兄 · 金箍棒
骨架（briefs.md 风格 C）：总高≈4.6（高冠至≈4.75）；细长腿 r≈0.13；身体 lathe 层叠长袍
心 y≈2.2 尺寸(0.42,0.95,0.34)（lathe 截面用 scale(1,0.82,1) 压扁 z 向）；小头球心 y≈3.7 半径≈0.30。
木雕彩绘感：主体平滑 + 衣纹甲片 lathe 层叠；脸部彩绘色块（凤眼、红颊、桃形白眼圈、额间火纹）；
配色浓烈（朱砂红/石青/赭石/金）；飘带用 path 曲线管。
识别锚点（A 节悟空行）：棕猴毛 #8a5a34 桃心脸 · 金色额箍 · 红甲 #c8442f 金甲片 #e0a832 ·
金箍棒竖放手侧 · 咧嘴笑 · 身后长尾；按参考图 C 神将气质重绘：凤翅紫金冠 + 锁子黄金甲 + 虎皮裙 + 云头履。
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

FUR = '#8a5a34'    # 棕猴毛（锚点）
FACE = '#f5c9a0'   # 桃心脸 / 手
FACE2 = '#e8a878'  # 鼻
RED = '#c8442f'    # 红甲 / 战袍（锚点）
GOLD = '#e0a832'   # 金甲片 / 额箍 / 金箍棒（锚点）
GOLD2 = '#c9922e'  # 深金
AZUR = '#2f5a6e'   # 石青
AZUR_D = '#22434f' # 深石青（衬裙 / 领）
PURPLE = '#5a3a6e' # 紫金冠
TIGER = '#c9a24a'  # 虎皮裙
STRIPE = '#43301f' # 虎纹 / 战靴
EYE = '#2a1a12'
WHITE = '#f7f2e8'
CHEEK = '#d96a4a'  # 红颊
MOUTH = '#7a2f22'

SQ = (1.0, 0.82, 1.0)   # lathe 压扁比：x/z ≈ 0.42/0.34
LAT = dict(sections=26, scale=SQ)

m = Model()

# ---- 细长腿 r≈0.13（朱红战裤）+ 云头履（深褐靴身 + 金口沿 + 上翘金云头）
for sx in (-1, 1):
    m.rod(RED, (0.15 * sx, 0.50, 0), (0.15 * sx, 1.60, 0), 0.128, 0.112, sides=16)
    m.rod(STRIPE, (0.15 * sx, 0.32, 0), (0.15 * sx, 0.64, 0), 0.138, 0.122, sides=16)
    m.torus(GOLD, (0.15 * sx, 0.615, 0), 0.128, 0.026, rot=(1.5708, 0, 0),
            maj=20, mn=7, metal=True)
    m.rod(STRIPE, (0.15 * sx, 0.15, -0.03), (0.15 * sx, 0.13, 0.22), 0.10, 0.088, sides=14)
    m.ball(STRIPE, (0.15 * sx, 0.185, 0.26), 0.085, detail=2)
    m.ball(GOLD, (0.15 * sx, 0.245, 0.315), 0.048, detail=1, metal=True)  # 上翘云头

# ---- lathe 层叠长袍（心 y≈2.2）：石青衬裙→朱红袍→石青衣纹→朱红上袍→虎皮裙→金腰带→锁子黄金甲→石青领
m.lathe(AZUR_D, (0, 1.50, 0), [(0.435, 0), (0.44, 0.06), (0.415, 0.16), (0.38, 0.20)], **LAT)
m.lathe(RED, (0, 1.60, 0), [(0.425, 0), (0.39, 0.12), (0.325, 0.32), (0.30, 0.52)], **LAT)
m.lathe(AZUR, (0, 2.06, 0), [(0.315, 0), (0.322, 0.05), (0.308, 0.10)], **LAT)
m.lathe(RED, (0, 2.14, 0), [(0.312, 0), (0.318, 0.12), (0.30, 0.26)], **LAT)
m.lathe(TIGER, (0, 2.10, 0), [(0.318, 0), (0.335, 0.18), (0.33, 0.34)], **LAT)
# 虎皮裙竖纹（赭褐细条，8 道）
for k in range(8):
    a = 0.3927 * (2 * k + 1)  # 22.5° + k*45°
    m.rod(STRIPE, (0.30 * math.cos(a), 2.11, 0.246 * math.sin(a)),
          (0.345 * math.cos(a), 2.44, 0.283 * math.sin(a)), 0.02, sides=8)
m.lathe(GOLD, (0, 2.42, 0), [(0.335, 0), (0.345, 0.03), (0.33, 0.07)], metal=True, **LAT)
m.ball(RED, (0, 2.46, 0.30), 0.04, detail=1)  # 带扣宝珠
m.lathe(GOLD, (0, 2.47, 0), [(0.325, 0), (0.335, 0.10), (0.31, 0.22), (0.185, 0.36)],
        metal=True, **LAT)
m.ball(AZUR, (0, 2.60, 0.272), (0.075, 0.09, 0.03), detail=1)  # 胸甲石青徽记
m.lathe(AZUR_D, (0, 2.80, 0), [(0.235, 0), (0.19, 0.10), (0.15, 0.16)], **LAT)
m.rod(RED, (0, 2.85, 0), (0, 3.48, 0), 0.095, sides=14)  # 颈

# ---- 双臂（右手竖握金箍棒，左手叉腰）+ 金护腕 + 兽面金肩甲
for sx in (-1, 1):
    m.ball(GOLD, (0.30 * sx, 2.86, 0.01), (0.145, 0.105, 0.15), metal=True)
m.rod(RED, (0.29, 2.80, 0.02), (0.575, 2.53, 0.155), 0.093, 0.08, sides=14)
m.rod(RED, (0.575, 2.53, 0.155), (0.83, 2.31, 0.24), 0.078, 0.066, sides=14)
m.rod(GOLD2, (0.735, 2.365, 0.215), (0.83, 2.31, 0.24), 0.082, sides=14, metal=True)
m.ball(FACE, (0.855, 2.27, 0.25), 0.068)
m.rod(RED, (-0.29, 2.80, 0.02), (-0.565, 2.57, -0.10), 0.093, 0.08, sides=14)
m.rod(RED, (-0.565, 2.57, -0.10), (-0.38, 2.34, 0.13), 0.078, 0.066, sides=14)
m.rod(GOLD2, (-0.475, 2.42, 0.03), (-0.38, 2.34, 0.13), 0.08, sides=14, metal=True)
m.ball(FACE, (-0.355, 2.33, 0.165), 0.068)

# ---- 金箍棒竖放手侧（金杆 + 两端深金箍，通高过冠）
m.rod(GOLD, (0.86, 0.14, 0.25), (0.86, 4.32, 0.25), 0.045, sides=14, metal=True)
m.rod(GOLD2, (0.86, 0.14, 0.25), (0.86, 0.44, 0.25), 0.066, sides=14)
m.rod(GOLD2, (0.86, 4.02, 0.25), (0.86, 4.32, 0.25), 0.066, sides=14)

# ---- 身后长尾（赭石猴毛 S 弯，自袍后腰扬至肩后渐细）
_tail = [(0.10, 2.32, -0.26), (0.42, 2.05, -0.58), (0.72, 2.28, -0.62),
         (0.85, 2.68, -0.46), (0.72, 3.05, -0.26)]
_tr = [0.075, 0.066, 0.056, 0.046, 0.036]
for i, (a, b) in enumerate(zip(_tail, _tail[1:])):
    m.rod(FUR, a, b, _tr[i], _tr[i + 1], sides=14)
for p, r in zip(_tail[1:], _tr[1:]):
    m.ball(FUR, p, r)

# ---- 石青飘带（path 曲线管，双带自肩后绕袍而下）
m.path(AZUR, [(-0.28, 2.82, -0.14), (-0.58, 2.62, -0.38), (-0.72, 2.15, -0.52),
              (-0.66, 1.65, -0.46), (-0.52, 1.28, -0.34)], 0.034, sides=12)
m.path(AZUR, [(0.28, 2.82, -0.14), (0.58, 2.62, -0.38), (0.72, 2.15, -0.52),
              (0.66, 1.65, -0.46), (0.52, 1.28, -0.34)], 0.034, sides=12)

# ---- 小头（球心 y=3.7 r≈0.30）：棕猴毛 + 桃心脸 + 尖下巴 + 大圆耳
m.ball(FUR, (0, 3.72, 0), (0.30, 0.30, 0.29))
m.ball(FACE, (0, 3.66, 0.075), (0.245, 0.27, 0.215))
m.ball(FACE, (0, 3.47, 0.15), (0.105, 0.075, 0.09))
for sx in (-1, 1):
    m.ball(FUR, (0.285 * sx, 3.80, -0.02), (0.055, 0.105, 0.075))
    m.ball(FACE, (0.30 * sx, 3.80, -0.005), (0.028, 0.065, 0.045), detail=1)

# ---- 脸部彩绘：桃形白眼圈 + 凤眼 + 红颊 + 火焰眉心 + 鼻 + 咧嘴笑（白牙）
for sx in (-1, 1):
    m.ball(WHITE, (0.095 * sx, 3.77, 0.252), (0.072, 0.058, 0.028), detail=1)
    m.ball(EYE, (0.098 * sx, 3.775, 0.272), (0.034, 0.026, 0.02), rot=(0, 0, 0.32 * sx), detail=1)
    m.ball(CHEEK, (0.155 * sx, 3.60, 0.225), (0.055, 0.045, 0.02), detail=1)
m.ball(RED, (0, 3.95, 0.175), (0.05, 0.06, 0.018), detail=1)   # 额间火纹
m.ball(FACE2, (0, 3.68, 0.292), 0.036, detail=1)
m.ball(MOUTH, (0, 3.515, 0.235), (0.105, 0.048, 0.028))
m.box(WHITE, (0, 3.535, 0.262), (0.15, 0.032, 0.03))

# ---- 金色额箍（识别锚点，紧贴发际）
m.torus(GOLD, (0, 3.845, 0), 0.272, 0.045, rot=(1.5708, 0, 0), maj=26, mn=9, metal=True)

# ---- 凤翅紫金冠：金口沿 + 紫金穹顶 + 前珠 + 双层金凤翅 + 朱缨
m.torus(GOLD, (0, 3.98, 0), 0.205, 0.052, rot=(1.5708, 0, 0), maj=22, mn=9, metal=True)
m.lathe(GOLD, (0, 4.00, 0), [(0.268, 0), (0.272, 0.045)], metal=True, **LAT)
m.lathe(PURPLE, (0, 4.00, 0), [(0.262, 0), (0.285, 0.05), (0.245, 0.13), (0.15, 0.21), (0.045, 0.265)],
        scale=(1.0, 0.86, 1.0), sections=26)
m.ball(RED, (0, 4.12, 0.245), 0.048, detail=1)  # 冠前宝珠
for sx in (-1, 1):
    m.rod(GOLD2, (0.27 * sx, 4.06, -0.04), (0.55 * sx, 4.46, -0.08), 0.03, 0.018,
          sides=12, metal=True)
    m.ball(GOLD, (0.35 * sx, 4.17, -0.05), (0.115, 0.036, 0.075), rot=(0, 0, 0.52 * sx),
           metal=True)
    m.ball(GOLD, (0.43 * sx, 4.29, -0.06), (0.165, 0.042, 0.095), rot=(0, 0, 0.52 * sx),
           metal=True)
    m.ball(GOLD2, (0.55 * sx, 4.46, -0.08), 0.035, detail=1, metal=True)
m.rod(GOLD2, (0, 4.22, 0), (0, 4.58, 0), 0.02, sides=10, metal=True)
m.ball(RED, (0, 4.62, 0), (0.05, 0.068, 0.05), detail=1)   # 朱缨
m.ball(GOLD, (0, 4.71, 0), 0.028, detail=1, metal=True)   # 缨顶金珠

# ---- 导出 / 校验 / 渲染
st = m.stats()
m.export_glb('models/sunwukong.glb')
info = validate_glb('models/sunwukong.glb')
png = render_character(m, 'sunwukong', 'renders')
print('sunwukong parts=%d triangles=%d size=%s min=%s max=%s' %
      (st['parts'], st['triangles'], st['size'], st['min'], st['max']))
print('glb bytes=%d nodes=%d meshes=%d materials=%d triangles=%d' %
      (info['bytes'], info['nodes'], info['meshes'], info['materials'], info['triangles']))
print('main render: %s' % png)
