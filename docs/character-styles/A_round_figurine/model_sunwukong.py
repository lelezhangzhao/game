# -*- coding: utf-8 -*-
"""A-sunwukong · 孙悟空 ×「A 圆润国风手办」3D 原型（2.5 头身 Q 版，v2 回炉）
展签：大师兄 · 金箍棒
骨架（briefs.md 风格 A v2）：总高≈2.9；腿柱粗短 y 0→0.72 r≈0.24；身体椭球心 y≈1.26 尺寸(0.62,0.70,0.52)；
头球心 y≈2.14 半径(0.58,0.55,0.54)（头占身高≈42%）；短臂短足；一律光滑图元（detail=2, flat=False）。
五官与质感硬标准：白眼片+黑瞳+白高光+粉腮红+咧嘴白牙小嘴；道具×1.3；零件≥40；
猴毛分层（发帽层+桃心刘海+鼓腮）；红甲金甲片层次（肩甲/腹甲/腰带/裙甲金缘）。
识别锚点：棕猴毛 #8a5a34 桃心脸 · 金色额箍 · 红甲 #c8442f 金甲片 #e0a832 · 金箍棒竖放手侧 · 咧嘴笑 · 身后长尾
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_shared'))
from xy3d import Model, render_character, validate_glb

FUR = '#8a5a34'   # 棕猴毛（锚点）
FACE = '#f5c9a0'  # 桃心脸 / 手
RED = '#c8442f'   # 红甲
GOLD = '#e0a832'  # 金甲片
GOLD2 = '#e8b84a' # 亮金（额箍/腰带/棒杆）
GOLD3 = '#c9922e' # 深金（棒两端箍）
BOOT = '#3d2a1e'  # 深色短靴
EYE = '#2a1a12'
WHITE = '#f7f2e8' # 白眼片 / 牙 / 高光
PINK = '#f0a58c'  # 粉腮红
MOUTH = '#6b2b20'
TONGUE = '#e07a5f'
NOSE = '#eda877'

m = Model()

# ---- 腿柱 y 0→0.74（棕猴毛 r≈0.24）+ 深色圆头短靴
for sx in (-1, 1):
    m.rod(FUR, (0.26 * sx, 0.02, 0.05), (0.26 * sx, 0.74, 0.05), 0.235, sides=20)
    m.ball(BOOT, (0.27 * sx, 0.08, 0.13), (0.165, 0.08, 0.22), detail=1)

# ---- 身体：红甲椭球（心 y≈1.26）+ 红裙甲 lathe + 裙甲金缘 + 金腰带 + 金腹甲 + 双金肩甲
m.ball(RED, (0, 1.26, 0), (0.62, 0.70, 0.52))
m.lathe(RED, (0, 0, 0), [(0.02, 0.72), (0.50, 0.72), (0.57, 0.96), (0.52, 1.20), (0.02, 1.20)],
        sections=32, rot=(-1.5708, 0, 0))
m.torus(GOLD2, (0, 0.74, 0), 0.53, 0.032, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)   # 裙甲金缘
m.torus(GOLD2, (0, 1.02, 0), 0.57, 0.036, rot=(1.5708, 0, 0), maj=28, mn=8, metal=True)   # 金腰带
m.ball(GOLD, (0, 1.34, 0.36), (0.30, 0.27, 0.22), metal=True)                              # 金腹甲片
for sx in (-1, 1):
    m.ball(GOLD, (0.47 * sx, 1.68, 0.0), (0.185, 0.15, 0.16), metal=True)                  # 金肩甲

# ---- 短臂：右手握棒（臂下垂微前），左手叉腰
m.rod(FUR, (0.47, 1.64, 0.08), (0.73, 1.42, 0.24), 0.115, sides=20)
m.rod(FUR, (0.73, 1.42, 0.24), (0.84, 1.30, 0.28), 0.10, sides=20)
m.ball(FACE, (0.86, 1.28, 0.28), 0.10, detail=1)
m.rod(FUR, (-0.47, 1.64, 0.08), (-0.74, 1.44, 0.08), 0.115, sides=20)
m.rod(FUR, (-0.74, 1.44, 0.08), (-0.58, 1.22, 0.20), 0.10, sides=20)
m.ball(FACE, (-0.56, 1.20, 0.21), 0.10, detail=1)

# ---- 金箍棒 ×1.3（杆 r0.058 / 端箍 r0.081）竖放手侧
m.rod(GOLD2, (0.86, 0.18, 0.28), (0.86, 2.88, 0.28), 0.058, sides=20, metal=True)
m.rod(GOLD3, (0.86, 0.18, 0.28), (0.86, 0.46, 0.28), 0.081, sides=20, metal=True)
m.rod(GOLD3, (0.86, 2.60, 0.28), (0.86, 2.88, 0.28), 0.081, sides=20, metal=True)
m.ball(GOLD3, (0.86, 0.18, 0.28), 0.081, detail=1, metal=True)
m.ball(GOLD3, (0.86, 2.88, 0.28), 0.081, detail=1, metal=True)

# ---- 身后长尾（S 弯渐细，rod×3 + 关节球×3）
_tail = [(0.06, 0.96, -0.46), (0.32, 0.74, -0.70), (0.56, 1.04, -0.68), (0.62, 1.48, -0.50)]
_tr = [0.075, 0.068, 0.060, 0.052]
for a, b, r in zip(_tail, _tail[1:], _tr):
    m.rod(FUR, a, b, r, sides=16)
for p, r in zip(_tail[1:], _tr[1:]):
    m.ball(FUR, p, r, detail=1)

# ---- 头（发帽层：棕毛大球）+ 桃心脸面板 + 尖下巴
m.ball(FUR, (0, 2.14, 0), (0.58, 0.55, 0.54))
m.ball(FACE, (0, 2.06, 0.18), (0.40, 0.38, 0.40))
m.ball(FACE, (0, 1.82, 0.36), (0.15, 0.12, 0.14), detail=1)   # 尖下巴
for sx in (-1, 1):
    m.ball(FACE, (0.24 * sx, 1.98, 0.34), (0.155, 0.14, 0.145), detail=1)  # 鼓腮

# ---- 桃心刘海（发际线三瓣：中尖下探 + 左右瓣）+ 额顶毛尖 + 大圆耳
m.ball(FUR, (0, 2.33, 0.50), (0.095, 0.135, 0.06), detail=1)
m.ball(FUR, (-0.21, 2.40, 0.46), (0.125, 0.095, 0.06), rot=(0, 0, 0.55), detail=1)
m.ball(FUR, (0.21, 2.40, 0.46), (0.125, 0.095, 0.06), rot=(0, 0, -0.55), detail=1)
m.ball(FUR, (0, 2.68, 0.24), (0.10, 0.12, 0.14), detail=1)    # 额顶小毛尖
for sx in (-1, 1):
    m.ball(FUR, (0.60 * sx, 2.20, -0.04), (0.11, 0.18, 0.13), detail=1)
    m.ball(FACE, (0.655 * sx, 2.20, 0.0), (0.055, 0.115, 0.085), detail=1)  # 耳内

# ---- 五官件（硬标准 expr=咧嘴笑）：白眼片×2 + 黑瞳×2 + 白高光×2 + 粉腮红×2 + 咧嘴白牙小嘴 + 鼻
for sx in (-1, 1):
    m.ball(WHITE, (0.165 * sx, 2.24, 0.535), (0.078, 0.088, 0.035), detail=1)   # 白眼片
    m.ball(EYE, (0.175 * sx, 2.235, 0.565), (0.043, 0.053, 0.024), detail=1)    # 黑瞳
    m.ball(WHITE, (0.20 * sx, 2.265, 0.578), 0.015, detail=1)                   # 白高光点
    m.ball(PINK, (0.315 * sx, 2.10, 0.44), (0.085, 0.055, 0.03), detail=1)      # 粉腮红片
m.ball(NOSE, (0, 2.11, 0.585), 0.042, detail=1)                                 # 小鼻
m.ball(MOUTH, (0, 1.93, 0.52), (0.135, 0.085, 0.045), detail=1)                 # 咧嘴
m.ball(WHITE, (0, 1.975, 0.545), (0.115, 0.028, 0.032), detail=1)               # 白牙
m.ball(TONGUE, (0, 1.905, 0.545), (0.075, 0.045, 0.03), detail=1)              # 舌头

# ---- 金色额箍（头上金环）
m.torus(GOLD2, (0, 2.46, 0), 0.53, 0.036, rot=(1.5708, 0, 0), maj=36, mn=10, metal=True)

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
