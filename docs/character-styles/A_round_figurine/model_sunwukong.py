# -*- coding: utf-8 -*-
"""A-sunwukong · 孙悟空 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版）
展签：大师兄 · 金箍棒
骨架（briefs.md 风格 A）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.30 尺寸(0.62,0.72,0.52)；
头球心 y≈2.22 半径(0.52,0.50,0.48)；短臂短足；一律光滑图元（detail=2, flat=False）。
识别锚点：棕猴毛 #8a5a34 桃心脸 · 金色额箍 · 红甲 #c8442f 金甲片 #e0a832 · 金箍棒竖放手侧 · 咧嘴笑 · 身后长尾
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

FUR = '#8a5a34'   # 棕猴毛（锚点）
FACE = '#f5c9a0'  # 桃心脸 / 手心
RED = '#c8442f'   # 红甲
GOLD = '#e0a832'  # 金甲片 / 额箍
GOLD2 = '#c9922e' # 深金（箍棒两端）
BOOT = '#3d2a1e'  # 深色短靴
EYE = '#2a1a12'
WHITE = '#f7f2e8' # 牙齿 / 眼中高光
MOUTH = '#6b2b20'
TONGUE = '#e07a5f'
NOSE = '#eda877'

m = Model()

# ---- 腿柱 y 0→0.75（棕猴毛）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(FUR, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.75, 0.05), 0.21, sides=20)
    m.ball(BOOT, (0.27 * sx, 0.075, 0.14), (0.155, 0.075, 0.21), detail=1)

# ---- 身体：红甲椭球 + 金腰带 / 金腹甲 / 金肩甲
m.ball(RED, (0, 1.30, 0), (0.62, 0.72, 0.52))
m.torus(GOLD, (0, 1.02, 0), 0.57, 0.034, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)
m.ball(GOLD, (0, 1.42, 0.36), (0.30, 0.26, 0.20), metal=True)              # 金腹甲片
for sx in (-1, 1):
    m.ball(GOLD, (0.46 * sx, 1.76, 0.0), (0.17, 0.135, 0.15), metal=True)  # 金肩甲

# ---- 短臂（猴毛）：右手握棒，左手叉腰
m.rod(FUR, (0.46, 1.70, 0.08), (0.72, 1.44, 0.26), 0.115, sides=20)
m.rod(FUR, (0.72, 1.44, 0.26), (0.80, 1.31, 0.28), 0.10, sides=20)
m.ball(FACE, (0.80, 1.30, 0.28), 0.095, detail=1)
m.rod(FUR, (-0.46, 1.70, 0.08), (-0.74, 1.48, 0.14), 0.115, sides=20)
m.rod(FUR, (-0.74, 1.48, 0.14), (-0.62, 1.24, 0.15), 0.10, sides=20)
m.ball(FACE, (-0.60, 1.22, 0.16), 0.095, detail=1)

# ---- 金箍棒竖放手侧（金杆 + 深金箍两端 + 圆头）
m.rod(GOLD, (0.80, 0.24, 0.28), (0.80, 2.86, 0.28), 0.045, sides=20, metal=True)
m.rod(GOLD2, (0.80, 0.24, 0.28), (0.80, 0.46, 0.28), 0.062, sides=20)
m.rod(GOLD2, (0.80, 2.64, 0.28), (0.80, 2.86, 0.28), 0.062, sides=20)
m.ball(GOLD2, (0.80, 0.24, 0.28), 0.062, detail=1)
m.ball(GOLD2, (0.80, 2.86, 0.28), 0.062, detail=1)

# ---- 身后长尾（S 弯，自后腰渐细扬向肩后）
_tail = [(0.05, 1.02, -0.44), (0.30, 0.80, -0.66), (0.52, 1.06, -0.66), (0.58, 1.42, -0.50), (0.46, 1.70, -0.34)]
_tr = [0.072, 0.066, 0.060, 0.054, 0.048]
for a, b, r in zip(_tail, _tail[1:], _tr):
    m.rod(FUR, a, b, r, sides=16)
for p, r in zip(_tail[1:], _tr[1:]):
    m.ball(FUR, p, r, detail=1)

# ---- 头：棕猴毛球 + 桃心脸（额顶毛尖 / 鼓腮 / 尖下巴）+ 大圆耳
m.ball(FUR, (0, 2.22, 0), (0.52, 0.50, 0.48))
m.ball(FACE, (0, 2.14, 0.16), (0.38, 0.37, 0.40))
m.ball(FUR, (0, 2.54, 0.26), (0.09, 0.10, 0.14), detail=1)    # 额顶毛尖（桃心上缘）
m.ball(FACE, (0, 1.86, 0.36), (0.16, 0.12, 0.15), detail=1)   # 尖下巴
for sx in (-1, 1):
    m.ball(FACE, (0.22 * sx, 2.00, 0.36), (0.16, 0.14, 0.15), detail=1)   # 鼓腮
    m.ball(FUR, (0.54 * sx, 2.30, -0.04), (0.10, 0.17, 0.13), detail=1)  # 大圆耳
    m.ball(FACE, (0.585 * sx, 2.30, -0.02), (0.055, 0.11, 0.085), detail=1)

# ---- 咧嘴笑：大眼 + 高光 + 小鼻 + 张嘴大笑（白牙 + 舌头）
for sx in (-1, 1):
    m.ball(EYE, (0.155 * sx, 2.26, 0.495), (0.052, 0.062, 0.032), detail=1)
    m.ball(WHITE, (0.18 * sx, 2.29, 0.53), 0.015, detail=1)
m.ball(NOSE, (0, 2.15, 0.545), 0.038, detail=1)
m.ball(MOUTH, (0, 2.00, 0.50), (0.15, 0.095, 0.05), detail=1)
m.ball(WHITE, (0, 2.055, 0.53), (0.125, 0.03, 0.035), detail=1)  # 白牙
m.ball(TONGUE, (0, 1.975, 0.52), (0.08, 0.05, 0.035), detail=1)  # 舌头

# ---- 金色额箍（头上金环）
m.torus(GOLD, (0, 2.50, 0), 0.46, 0.032, rot=(1.5708, 0, 0), maj=36, mn=10, metal=True)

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
