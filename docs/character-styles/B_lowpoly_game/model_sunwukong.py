# -*- coding: utf-8 -*-
"""B-sunwukong · 孙悟空 ×「B 低多边形游戏风」3D 原型（3 头身敦实）
展签：大师兄 · 金箍棒
骨架（briefs.md 风格 B）：总高≈3.6；腿=低边圆柱 flat=True sides=8；身体椭球 detail=1 flat=True
心 y≈1.9 尺寸(0.56,0.75,0.45)；头 detail=1 flat=True 球心 y≈2.9 半径≈0.42；全部硬边低模、大色块、少量金色点缀。
识别锚点：棕猴毛 #8a5a34 桃心脸 · 金色额箍（低边 torus flat=True）· 红甲 #c8442f 金甲片 #e0a832 ·
金箍棒竖放手侧 · 咧嘴笑 · 身后长尾
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

FUR = '#8a5a34'   # 棕猴毛（锚点）
FACE = '#f5c9a0'  # 桃心脸 / 手
RED = '#c8442f'   # 红甲
GOLD = '#e0a832'  # 金甲片 / 额箍 / 箍棒金杆
GOLD2 = '#c9922e' # 深金（箍棒两端）
BOOT = '#3d2a1e'  # 方头短靴
EYE = '#2a1a12'
WHITE = '#f7f2e8' # 牙
MOUTH = '#6b2b20'
TONGUE = '#e07a5f'
NOSE = '#eda877'

m = Model()

# ---- 腿：低边圆柱（sides=8 flat）+ 方头短靴（大色块方盒）
for sx in (-1, 1):
    m.rod(FUR, (0.22 * sx, 0.02, 0.04), (0.22 * sx, 1.55, 0.04), 0.22, sides=8, flat=True)
    m.box(BOOT, (0.24 * sx, 0.09, 0.10), (0.30, 0.18, 0.44))

# ---- 身体：红甲椭球（detail=1 flat）+ 红颈柱 + 金腰带（低边 torus）/ 金腹甲 / 金肩甲（方盒）
m.ball(RED, (0, 1.90, 0), (0.56, 0.75, 0.45), detail=1, flat=True)
m.rod(RED, (0, 2.20, 0), (0, 2.56, 0), 0.17, sides=8, flat=True)
m.torus(GOLD, (0, 1.60, 0), 0.54, 0.05, rot=(1.5708, 0, 0), maj=12, mn=5, flat=True, metal=True)
m.box(GOLD, (0, 1.98, 0.42), (0.36, 0.30, 0.12), metal=True)
for sx in (-1, 1):
    m.box(GOLD, (0.50 * sx, 2.18, 0.02), (0.22, 0.17, 0.26), metal=True)

# ---- 臂（低边圆柱）：右手握棒，左手叉腰；方盒手
m.rod(FUR, (0.52, 2.06, 0.06), (0.78, 1.82, 0.22), 0.13, sides=8, flat=True)
m.rod(FUR, (0.78, 1.82, 0.22), (0.88, 1.70, 0.29), 0.115, sides=8, flat=True)
m.box(FACE, (0.88, 1.66, 0.30), (0.15, 0.15, 0.15))
m.rod(FUR, (-0.52, 2.06, 0.06), (-0.80, 1.86, 0.14), 0.13, sides=8, flat=True)
m.rod(FUR, (-0.80, 1.86, 0.14), (-0.68, 1.62, 0.18), 0.115, sides=8, flat=True)
m.box(FACE, (-0.66, 1.58, 0.20), (0.15, 0.15, 0.15))

# ---- 金箍棒竖放手侧（低边金杆 + 深金箍两端加粗）
m.rod(GOLD, (0.92, 0.16, 0.30), (0.92, 3.58, 0.30), 0.05, sides=8, flat=True, metal=True)
m.rod(GOLD2, (0.92, 0.16, 0.30), (0.92, 0.38, 0.30), 0.075, sides=8, flat=True)
m.rod(GOLD2, (0.92, 3.36, 0.30), (0.92, 3.58, 0.30), 0.075, sides=8, flat=True)

# ---- 身后长尾（S 弯低边折管 sides=6，自后腰渐细扬向肩后）
_tail = [(0.06, 1.26, -0.54), (0.38, 0.98, -0.84), (0.66, 1.30, -0.84), (0.74, 1.78, -0.62), (0.60, 2.14, -0.42)]
_tr = [0.095, 0.085, 0.075, 0.065, 0.055]
for a, b, r in zip(_tail, _tail[1:], _tr):
    m.rod(FUR, a, b, r, sides=6, flat=True)
for p, r in zip(_tail[1:], _tr[1:]):
    m.ball(FUR, p, r, detail=1, flat=True)

# ---- 头：棕猴毛低边球 + 桃心脸 + 额顶毛尖锥 + 尖下巴 / 鼓腮 / 大圆耳
m.ball(FUR, (0, 2.90, 0), (0.42, 0.42, 0.40), detail=1, flat=True)
m.ball(FACE, (0, 2.83, 0.14), (0.32, 0.31, 0.34), detail=1, flat=True)
m.cone(FUR, (0, 3.24, 0.20), 0.10, 0.18, rot=(-1.5708, 0, 0), sides=5, flat=True)  # 额顶毛尖
m.ball(FACE, (0, 2.56, 0.26), (0.13, 0.10, 0.12), detail=1, flat=True)              # 尖下巴
for sx in (-1, 1):
    m.ball(FACE, (0.19 * sx, 2.72, 0.30), (0.13, 0.11, 0.12), detail=1, flat=True)   # 鼓腮
    m.ball(FUR, (0.45 * sx, 3.00, -0.03), (0.075, 0.15, 0.11), detail=1, flat=True)  # 大圆耳
    m.ball(FACE, (0.475 * sx, 3.00, 0.00), (0.04, 0.10, 0.07), detail=1, flat=True)

# ---- 咧嘴笑：方盒大眼 + 小鼻 + 张嘴大笑（深色方口 + 白牙方 + 舌头方，大色块）
for sx in (-1, 1):
    m.box(EYE, (0.135 * sx, 2.97, 0.44), (0.10, 0.13, 0.05))
m.ball(NOSE, (0, 2.78, 0.46), 0.045, detail=1, flat=True)
m.box(MOUTH, (0, 2.62, 0.38), (0.26, 0.18, 0.07))
m.box(WHITE, (0, 2.665, 0.42), (0.22, 0.055, 0.055))
m.box(TONGUE, (0, 2.575, 0.40), (0.15, 0.06, 0.05))

# ---- 金色额箍（低边 torus flat=True，识别锚点）
m.torus(GOLD, (0, 3.08, 0), 0.41, 0.045, rot=(1.5708, 0, 0), maj=12, mn=5, flat=True, metal=True)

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
