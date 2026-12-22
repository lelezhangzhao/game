# -*- coding: utf-8 -*-
"""B-sunwukong · 孙悟空 ×「B 低多边形游戏风」3D 原型（3 头身敦实，回炉 v2）
展签：大师兄 · 金箍棒
骨架（briefs.md 风格 B v2）：总高≈3.6；腿=低边圆柱 flat=True sides=8；身体椭球 detail=1 flat=True
心 y≈1.88 尺寸(0.56,0.74,0.45)；头 detail=1 flat=True 球心 y≈2.82 半径≈0.46。
五官硬标准 v2：白眼片×2+黑瞳×2+白高光×2+粉腮红×2+咧嘴白牙嘴件，全部 flat=True 贴头面；
猴毛分层：发帽层+桃心刘海+鼓腮；金箍棒放大约 1.3 倍；零件≥40；红甲金甲片方盒层次（肩甲/腹甲/腰带/裙甲）。
识别锚点：棕猴毛 #8a5a34 桃心脸 · 金色额箍（低边 torus flat=True）· 红甲 #c8442f 金甲片 #e0a832 ·
金箍棒竖放手侧 · 咧嘴笑 · 身后长尾
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

FUR = '#8a5a34'    # 棕猴毛（锚点）
FURDK = '#734a28'  # 发帽层深棕（毛分层）
FACE = '#f5c9a0'   # 桃心脸 / 手
RED = '#c8442f'    # 红甲
GOLD = '#e0a832'   # 金甲片 / 额箍 / 箍棒金杆
GOLD2 = '#c9922e'  # 深金（箍棒两端）
BOOT = '#3d2a1e'   # 方头短靴
EYE = '#2a1a12'
WHITE = '#f7f2e8'  # 白眼片 / 牙 / 高光
MOUTH = '#6b2b20'
TONGUE = '#e07a5f'
NOSE = '#eda877'
BLUSH = '#f0977e'  # 粉腮红片
SNOUT = '#f0c9a8'  # 口鼻区浅肤（与脸毛色差拉大，桃心脸更明显）

m = Model()

# ---- 腿：低边圆柱（sides=8 flat）+ 方头短靴（大色块方盒）
for sx in (-1, 1):
    m.rod(FUR, (0.22 * sx, 0.02, 0.04), (0.22 * sx, 1.55, 0.04), 0.22, sides=8, flat=True)
    m.box(BOOT, (0.24 * sx, 0.09, 0.10), (0.30, 0.18, 0.44))

# ---- 身体：红甲椭球（detail=1 flat 心 y=1.88）+ 红颈柱 + 裙甲层（轮廓起伏，反雪人感）
m.ball(RED, (0, 1.88, 0), (0.56, 0.74, 0.45), detail=1, flat=True)
m.rod(RED, (0, 2.18, 0), (0, 2.52, 0), 0.17, sides=8, flat=True)
m.box(RED, (0, 1.48, 0.28), (0.46, 0.26, 0.18))            # 红裙甲层（下腹前片）
m.box(RED, (0, 1.48, -0.24), (0.44, 0.24, 0.14))            # 后腰甲片

# ---- 金甲片方盒层次：金腰带（低边 torus）/ 金腹甲 / 金肩甲
m.torus(GOLD, (0, 1.60, 0), 0.54, 0.05, rot=(1.5708, 0, 0), maj=12, mn=5, flat=True, metal=True)
m.box(GOLD, (0, 1.96, 0.40), (0.36, 0.30, 0.12), metal=True)              # 金腹甲
for sx in (-1, 1):
    m.box(GOLD, (0.50 * sx, 2.18, 0.02), (0.24, 0.18, 0.28), metal=True)   # 金肩甲
    m.box(GOLD2, (0.50 * sx, 2.10, 0.16), (0.18, 0.08, 0.10), metal=True) # 肩甲前搭扣

# ---- 臂（低边圆柱）：右手握棒，左手叉腰；方盒手
m.rod(FUR, (0.52, 2.04, 0.06), (0.78, 1.80, 0.22), 0.13, sides=8, flat=True)
m.rod(FUR, (0.78, 1.80, 0.22), (0.90, 1.68, 0.28), 0.115, sides=8, flat=True)
m.box(FACE, (0.90, 1.64, 0.30), (0.15, 0.15, 0.15))
m.rod(FUR, (-0.52, 2.04, 0.06), (-0.80, 1.84, 0.14), 0.13, sides=8, flat=True)
m.rod(FUR, (-0.80, 1.84, 0.14), (-0.68, 1.60, 0.18), 0.115, sides=8, flat=True)
m.box(FACE, (-0.66, 1.56, 0.20), (0.15, 0.15, 0.15))

# ---- 金箍棒竖放手侧（放大约 1.3 倍：r 0.05→0.065，端箍 0.075→0.098）
m.rod(GOLD, (0.94, 0.16, 0.30), (0.94, 3.58, 0.30), 0.065, sides=8, flat=True, metal=True)
m.rod(GOLD2, (0.94, 0.16, 0.30), (0.94, 0.40, 0.30), 0.098, sides=8, flat=True)
m.rod(GOLD2, (0.94, 3.34, 0.30), (0.94, 3.58, 0.30), 0.098, sides=8, flat=True)

# ---- 身后长尾（S 弯低边折管 sides=6，自后腰渐细扬向肩后）
_tail = [(0.06, 1.26, -0.54), (0.38, 0.98, -0.84), (0.66, 1.30, -0.84), (0.74, 1.78, -0.62), (0.60, 2.14, -0.42)]
_tr = [0.095, 0.085, 0.075, 0.065, 0.055]
for a, b, r in zip(_tail, _tail[1:], _tr):
    m.rod(FUR, a, b, r, sides=6, flat=True)
for p, r in zip(_tail[1:], _tr[1:]):
    m.ball(FUR, p, r, detail=1, flat=True)

# ---- 头：棕猴毛低边球（心 y=2.82 r≈0.46）+ 口鼻区浅肤方块（桃心脸色差拉大）+ 发帽层（毛分层深棕）
m.ball(FUR, (0, 2.82, 0), (0.46, 0.46, 0.44), detail=1, flat=True)
m.ball(SNOUT, (0, 2.70, 0.16), (0.36, 0.34, 0.37), detail=1, flat=True)    # 口鼻区浅肤（桃心脸）
m.ball(FURDK, (0, 2.98, -0.05), (0.43, 0.38, 0.38), detail=1, flat=True)  # 发帽层（盖头顶）

# ---- 桃心刘海（额前三件：中央尖锥 + 两片斜盒）+ 额顶毛尖
m.cone(FURDK, (0, 3.00, 0.34), 0.075, 0.16, rot=(-1.2217, 0, 0), sides=5, flat=True)  # 中央尖
for sx in (-1, 1):
    m.box(FURDK, (0.13 * sx, 3.02, 0.27), (0.12, 0.09, 0.06), rot=(0, 0, 0.5 * -sx))  # 斜片
m.cone(FURDK, (0, 3.30, 0.14), 0.085, 0.16, rot=(-1.5708, 0, 0), sides=5, flat=True)  # 额顶毛尖

# ---- 下巴 / 鼓腮（猴毛分层，口鼻区浅肤） / 大圆耳
m.ball(SNOUT, (0, 2.50, 0.26), (0.13, 0.10, 0.12), detail=1, flat=True)   # 尖下巴
for sx in (-1, 1):
    m.ball(SNOUT, (0.19 * sx, 2.66, 0.30), (0.13, 0.11, 0.12), detail=1, flat=True)  # 鼓腮
    m.ball(FUR, (0.46 * sx, 2.92, -0.03), (0.075, 0.15, 0.11), detail=1, flat=True)   # 大圆耳
    m.ball(FACE, (0.475 * sx, 2.92, 0.01), (0.04, 0.10, 0.07), detail=1, flat=True)

# ---- 五官件（硬标准 v2，全部 flat=True 贴头面；眉眼加大一号）
for sx in (-1, 1):
    m.ball(WHITE, (0.165 * sx, 2.90, 0.38), (0.105, 0.125, 0.055), detail=1, flat=True)  # 白眼片加大
    m.ball(EYE, (0.165 * sx, 2.90, 0.425), (0.07, 0.088, 0.038), detail=1, flat=True)   # 黑瞳加大
    m.ball(WHITE, (0.19 * sx, 2.945, 0.455), 0.017, detail=1, flat=True)                # 白高光点加大
    m.box(BLUSH, (0.225 * sx, 2.70, 0.355), (0.10, 0.07, 0.04))                         # 粉腮红片加大
m.box(NOSE, (0, 2.76, 0.42), (0.07, 0.06, 0.05))                    # 小鼻
# 咧嘴白牙件（上唇+白牙排+嘴角，提升萌感）
m.box(MOUTH, (0, 2.60, 0.40), (0.26, 0.07, 0.06))                  # 上唇
m.box(WHITE, (0, 2.545, 0.425), (0.24, 0.075, 0.05))               # 白牙排
m.box(TONGUE, (0, 2.50, 0.41), (0.14, 0.05, 0.045))                # 舌头
for sx in (-1, 1):
    m.box(MOUTH, (0.115 * sx, 2.555, 0.41), (0.05, 0.055, 0.05))    # 嘴角上扬块

# ---- 金色额箍（低边 torus flat=True，识别锚点）
m.torus(GOLD, (0, 3.00, 0), 0.455, 0.05, rot=(1.5708, 0, 0), maj=12, mn=5, flat=True, metal=True)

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
