# -*- coding: utf-8 -*-
"""师徒四人 3D 造型提案 · 共用建模/导出/渲染工具。

依赖位于 /tmp/xy3libs（trimesh、moderngl、Pillow、numpy），脚本开头已自动加入 sys.path。

用法：
    import sys, os
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '_shared'))
    from xy3d import Model, render_character, make_sheet, make_3view_sheet

    m = Model()
    m.ball('#ffce9c', (0, 2.2, 0), (0.5, 0.5, 0.45))   # 头
    ...
    m.export('models/01_tangseng.glb')
    render_character(m, 'tangseng', 'renders')

坐标约定：Y 朝上、脚底 y=0、正面朝 +Z、左右居中 x=0。
"""
import os
import sys

sys.path.insert(0, '/tmp/xy3libs')

import json
import math
import struct
from pathlib import Path

import numpy as np
import trimesh as tm
from PIL import Image, ImageDraw, ImageFont
from trimesh.transformations import euler_matrix

try:
    import moderngl as gl
except Exception:  # pragma: no cover
    gl = None

GOLD_COLORS = {'efad42', 'd9a24a', 'c9922e', 'f0b24a', 'ffd36b', 'e8b04a', 'f2c14e'}
PAPER = '#f4eddc'
INK = '#33202f'
MUTED = '#8a6a52'

# ---------------------------------------------------------------- 几何缓存
_MESH_CACHE = {}


def _flat_mesh(mesh):
    """展开为逐面顶点 + 面法线，得到低多边形硬边效果。"""
    faces = mesh.faces
    v = mesh.vertices[faces.flatten()]
    n = np.repeat(mesh.face_normals, 3, axis=0)
    f = np.arange(len(v), dtype=np.int64).reshape(-1, 3)
    return v.astype(np.float64), n.astype(np.float64), f


def _get_mesh(spec):
    """spec 为可哈希元组，返回 (vertices, normals, faces)。"""
    if spec in _MESH_CACHE:
        return _MESH_CACHE[spec]
    kind = spec[0]
    if kind == 'ico':
        _, detail, flat = spec
        m = tm.creation.icosphere(subdivisions=detail, radius=1.0)
        res = _flat_mesh(m) if flat else (m.vertices.copy(), m.vertex_normals.copy(), m.faces.copy())
    elif kind == 'box':
        m = tm.creation.box()
        res = _flat_mesh(m)
    elif kind == 'cyl':
        # 沿 +Z 的圆台：z=0 半径 1，z=1 半径 ratio，两端封口
        _, ratio, sides, flat = spec
        m = tm.creation.revolve([[0, 0], [1, 0], [ratio, 1], [0, 1]], sections=sides)
        res = _flat_mesh(m) if flat else (m.vertices.copy(), m.vertex_normals.copy(), m.faces.copy())
    elif kind == 'cone':
        _, sides, flat = spec
        m = tm.creation.revolve([[0, 0], [1, 0], [0, 1]], sections=sides)
        res = _flat_mesh(m) if flat else (m.vertices.copy(), m.vertex_normals.copy(), m.faces.copy())
    elif kind == 'torus':
        _, tube, maj, mn, flat = spec
        m = tm.creation.torus(major_radius=1.0, minor_radius=tube, major_sections=maj, minor_sections=mn)
        res = _flat_mesh(m) if flat else (m.vertices.copy(), m.vertex_normals.copy(), m.faces.copy())
    elif kind == 'lathe':
        _, profile, sections, flat = spec
        m = tm.creation.revolve(np.array(profile, dtype=np.float64), sections=sections)
        res = _flat_mesh(m) if flat else (m.vertices.copy(), m.vertex_normals.copy(), m.faces.copy())
    else:
        raise ValueError('unknown mesh spec: %r' % (spec,))
    _MESH_CACHE[spec] = res
    return res


def _mk_matrix(pos, scale, rot):
    """M = T(pos) @ R(rot, sxyz) @ S(scale)"""
    if np.isscalar(scale):
        scale = (scale, scale, scale)
    M = np.eye(4)
    M[:3, :3] = euler_matrix(rot[0], rot[1], rot[2], 'sxyz')[:3, :3]
    M[:3, :3] = M[:3, :3] @ np.diag(np.maximum(np.asarray(scale, dtype=np.float64), 1e-6))
    M[:3, 3] = pos
    return M


class Model:
    def __init__(self):
        self.parts = []  # [(spec, color_hex, 4x4 matrix, metal_flag)]

    # ---------------- 内部 ----------------
    def _add(self, spec, color, M, metal=None):
        c = color.lstrip('#').lower()
        if metal is None:
            metal = c in GOLD_COLORS
        self.parts.append((spec, c, M, bool(metal)))

    # ---------------- 基础体 ----------------
    def ball(self, color, pos, radii, rot=(0, 0, 0), detail=2, flat=False, metal=None):
        """球/椭球；radii 可为数字或 (rx, ry, rz)。"""
        if np.isscalar(radii):
            radii = (radii, radii, radii)
        self._add(('ico', int(detail), bool(flat)), color, _mk_matrix(pos, radii, rot), metal)

    def box(self, color, pos, size, rot=(0, 0, 0), metal=None):
        """长方体；size 为三边全长 (w, h, d)。"""
        self._add(('box',), color, _mk_matrix(pos, size, rot), metal)

    def rod(self, color, p, q, r1, r2=None, sides=24, flat=False, metal=None):
        """圆柱/圆台，从 p 到 q；p 端半径 r1，q 端半径 r2（默认同 r1）。"""
        if r2 is None:
            r2 = r1
        p = np.asarray(p, dtype=np.float64)
        q = np.asarray(q, dtype=np.float64)
        a = q - p
        h = float(np.linalg.norm(a))
        if h < 1e-7:
            return
        r1 = max(float(r1), 1e-5)
        ratio = round(max(float(r2), 1e-5) / r1, 3)
        spec = ('cyl', ratio, int(sides), bool(flat))
        R = tm.geometry.align_vectors([0, 0, 1], a / h)
        M = np.eye(4)
        M[:3, :3] = R[:3, :3] @ np.diag([r1, r1, h])
        M[:3, 3] = p
        self._add(spec, color, M, metal)

    def path(self, color, points, r, r2=None, sides=24, flat=False, metal=None):
        """沿折线的圆管（关节补球），用于飘带/发辫/棍棒曲线。"""
        pts = [np.asarray(p, dtype=np.float64) for p in points]
        for a, b in zip(pts, pts[1:]):
            self.rod(color, a, b, r, r2 if r2 is not None else r, sides=sides, flat=flat, metal=metal)
        for p in pts:
            self.ball(color, p, r, detail=1 if flat else 2, flat=flat, metal=metal)

    def cone(self, color, pos, r, h, rot=(0, 0, 0), sides=20, flat=False, metal=None):
        """圆锥：底面在 pos，沿 +Z 延伸 h（用 rot 调整朝向）。"""
        M = _mk_matrix(pos, (r, r, h), rot)
        self._add(('cone', int(sides), bool(flat)), color, M, metal)

    def torus(self, color, pos, R, r, rot=(0, 0, 0), maj=32, mn=12, flat=False, metal=None):
        """圆环（默认绕 Z 轴，环在 XY 平面；rot=(pi/2,0,0) 变水平环）。"""
        tube = round(max(r / R, 1e-4), 3)
        spec = ('torus', tube, int(maj), int(mn), bool(flat))
        M = _mk_matrix(pos, (R, R, R), rot)
        self._add(spec, color, M, metal)

    def lathe(self, color, pos, profile, scale=1.0, rot=(0, 0, 0), sections=32, flat=False, metal=None):
        """旋转体：profile 为 [(radius, z), ...] 的轮廓折线（绕 Z 轴）。"""
        key = tuple((round(float(r), 4), round(float(z), 4)) for r, z in profile)
        spec = ('lathe', key, int(sections), bool(flat))
        M = _mk_matrix(pos, scale, rot)
        self._add(spec, color, M, metal)

    # ---------------- 统计/导出 ----------------
    def bounds(self):
        lo = np.full(3, 1e9)
        hi = np.full(3, -1e9)
        for spec, _, M, _ in self.parts:
            v, _, _ = _get_mesh(spec)
            if len(v) == 0:
                continue
            p = v @ M[:3, :3].T + M[:3, 3]
            lo = np.minimum(lo, p.min(0))
            hi = np.maximum(hi, p.max(0))
        return lo, hi

    def stats(self):
        tris = 0
        for spec, _, _, _ in self.parts:
            _, _, f = _get_mesh(spec)
            tris += len(f)
        lo, hi = self.bounds()
        return {'parts': len(self.parts), 'triangles': int(tris),
                'size': [round(float(x), 3) for x in (hi - lo)],
                'min': [round(float(x), 3) for x in lo],
                'max': [round(float(x), 3) for x in hi]}

    def export_glb(self, path):
        """导出标准 glTF 2.0 二进制 (.glb)，自包含颜色材质。"""
        data = bytearray()
        d = dict(asset={'version': '2.0', 'generator': 'xiyou-character-styles'},
                 scene=0, scenes=[dict(nodes=list(range(len(self.parts))))],
                 nodes=[], meshes=[], materials=[], bufferViews=[], accessors=[])

        def add(a, dtype):
            start = len(data)
            data.extend(a.tobytes())
            data.extend(bytes(-len(data) % 4))
            idx = len(d['accessors'])
            d['bufferViews'].append(dict(buffer=0, byteOffset=start, byteLength=a.nbytes))
            acc = dict(bufferView=idx, componentType=5126 if dtype else 5125, count=len(a),
                       type='VEC3' if dtype else 'SCALAR')
            d['accessors'].append(acc)
            if dtype:
                acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
            return idx

        geo = {}
        ms = {}
        cs = {}
        for spec, c, M, metal in self.parts:
            if spec not in geo:
                v, n, f = _get_mesh(spec)
                geo[spec] = (add(v.astype('<f4'), 1), add(n.astype('<f4'), 1),
                             add(f.flatten().astype('<u4'), 0))
            ck = (c, metal)
            if ck not in cs:
                cs[ck] = len(cs)
                rgb = [(a / 255.0) ** 2.2 for a in bytes.fromhex(c)]
                d['materials'].append(dict(
                    pbrMetallicRoughness=dict(
                        baseColorFactor=rgb + [1.0],
                        metallicFactor=0.55 if metal else 0.04,
                        roughnessFactor=0.36 if metal else 0.52)))
            if (spec, ck) not in ms:
                ms[(spec, ck)] = len(ms)
                v, n, f = geo[spec]
                d['meshes'].append(dict(primitives=[dict(
                    attributes=dict(POSITION=v, NORMAL=n), indices=f, material=cs[ck])]))
            d['nodes'].append(dict(mesh=ms[(spec, ck)], matrix=M.T.flatten().tolist()))

        d['buffers'] = [dict(byteLength=len(data))]
        header = json.dumps(d, separators=(',', ':')).encode('utf-8')
        header += b' ' * (-len(header) % 4)
        total = 28 + len(header) + len(data)
        out = struct.pack('<4s4I', b'glTF', 2, total, len(header), 0x4E4F534A) + header
        out += struct.pack('<I4s', len(data), b'BIN\x00') + bytes(data)
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_bytes(out)
        return len(out)


def validate_glb(path):
    """快速解析 GLB 头部与 JSON，返回统计信息（失败抛异常）。"""
    raw = Path(path).read_bytes()
    magic, ver, total, jlen, jtype = struct.unpack('<4s4I', raw[:20])
    assert magic == b'glTF' and ver == 2 and total == len(raw), 'bad glb header'
    j = json.loads(raw[20:20 + jlen].decode('utf-8'))
    tris = 0
    for mesh in j.get('meshes', []):
        for prim in mesh.get('primitives', []):
            acc = j['accessors'][prim['indices']]
            tris += acc['count'] // 3
    return {'bytes': len(raw), 'nodes': len(j.get('nodes', [])), 'meshes': len(j.get('meshes', [])),
            'materials': len(j.get('materials', [])), 'triangles': int(tris)}


# ---------------------------------------------------------------- 离屏渲染
_VS = '''#version 330
in vec3 pos,n,col;out vec3 N,C,P;
void main(){gl_Position=vec4(pos,1);N=n;C=col;P=pos;}'''

_FS = '''#version 330
in vec3 N,C,P;out vec4 color;
void main(){
  vec3 n=normalize(N);
  vec3 key=normalize(vec3(-.56,.8,.62));
  vec3 fill=normalize(vec3(.72,.28,.52));
  vec3 back=normalize(vec3(.3,.62,-.85));
  float wr=pow(dot(n,key)*.5+.5,1.35);            // 软包裹漫反射（PVC 手办感）
  float df=max(0.,dot(n,fill))*.34;               // 冷补光
  float gold=step(.8,C.r)*step(C.b,.39)*step(.5,C.g);
  float sp=pow(max(0.,dot(n,normalize(key+vec3(0,0,1)))),48.)*(.2+.8*gold);
  float rim=pow(1.-max(0.,n.z),2.6);
  float sss=pow(max(0.,dot(n,-key))*.6,2.)*.22;   // 透光暗示
  float g=clamp(P.y*.5+.5,0.,1.);                 // 纵向渐变
  vec3 base=C*mix(vec3(.84,.8,.92),vec3(1.08,1.04,.95),g);
  vec3 c=base*(vec3(.30,.29,.38)+vec3(.64,.60,.52)*wr+vec3(.16,.20,.30)*df)
        +vec3(.95,.8,.58)*sp
        +rim*vec3(.32,.25,.19)
        +sss*vec3(.5,.22,.12)
        +pow(max(0.,dot(n,back)),3.)*vec3(.38,.24,.13);
  color=vec4(c,1.);
}'''

_POST_VS = '''#version 330
out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2:0,gl_VertexID==2?2:0);gl_Position=vec4(2*uv-1,0,1);}'''

_POST_FS = '''#version 330
uniform sampler2D tex,dep;in vec2 uv;out vec4 color;
void main(){
  vec4 c=texture(tex,uv); if(c.a==0){color=c;return;}
  float z=texture(dep,uv).r;float ao=0.;
  for(int i=1;i<=40;i++){
    float f=float(i);vec2 off=vec2(cos(2.4*f),sin(2.4*f))*.00077*f;
    float a=z-texture(dep,uv+off).r;
    ao+=smoothstep(.0003,.0007*f,a)*(1.-smoothstep(.016,.083,a));
  }
  color=vec4(c.rgb*(1.-.021*ao),1.);
}'''


class _Renderer:
    def __init__(self):
        if gl is None:
            raise RuntimeError('moderngl unavailable')
        self.ctx = gl.create_standalone_context(backend='egl')
        self.ctx.enable(gl.DEPTH_TEST)
        self.prog = self.ctx.program(vertex_shader=_VS, fragment_shader=_FS)
        self.post = self.ctx.program(vertex_shader=_POST_VS, fragment_shader=_POST_FS)
        self.post['dep'] = 1
        self.quad = self.ctx.vertex_array(self.post, [])

    def render(self, model, size=900, yaw=0.35, tilt=0.06):
        ctx = self.ctx
        rot = euler_matrix(tilt, yaw, 0, 'rxyz')[:3, :3]
        V = []
        F = []
        offset = 0
        for spec, c, M, _ in model.parts:
            v, n, f = _get_mesh(spec)
            if len(v) == 0:
                continue
            t = rot @ M[:3, :3]
            p = v @ M[:3, :3].T @ rot.T + M[:3, 3] @ rot.T
            norm = n @ np.linalg.inv(t).T
            norm /= np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 1e-7)
            col = np.array(list(bytes.fromhex(c))) / 255.0
            V.append(np.column_stack([p, norm, np.broadcast_to(col, p.shape)]))
            F.append(f + offset)
            offset += len(v)
        if not V:
            raise RuntimeError('empty model')
        v = np.vstack(V)
        a = v[:, :3].copy()
        a -= (a.min(0) + a.max(0)) / 2
        mx = float(np.max(np.abs(a)))
        if mx < 1e-9:
            mx = 1.0
        a *= np.array([1, 1, -0.65]) * (0.955 / mx)
        v[:, :3] = a
        buf = ctx.buffer(v.astype('f4').tobytes())
        inds = ctx.buffer(np.vstack(F).astype('i4').tobytes())
        va = ctx.vertex_array(self.prog, [(buf, '3f 3f 3f', 'pos', 'n', 'col')], inds)
        sz = (size, size)
        color = ctx.texture(sz, 4)
        depth = ctx.depth_texture(sz)
        depth.compare_func = ''
        fb = ctx.framebuffer([color], depth)
        out = ctx.simple_framebuffer(sz, components=4)
        fb.use()
        fb.clear()
        va.render()
        out.use()
        out.clear()
        color.use(0)
        depth.use(1)
        self.quad.render(vertices=3)
        im = Image.frombytes('RGBA', sz, out.read(components=4)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)
        for o in (buf, inds, va, out, fb, color, depth):
            o.release()
        return im


_RENDERER = None


def _renderer():
    global _RENDERER
    if _RENDERER is None:
        _RENDERER = _Renderer()
    return _RENDERER


def _font(size, serif=True, bold=True):
    if serif:
        path = '/usr/share/fonts/opentype/noto/NotoSerifCJK-%s.ttc' % ('Bold' if bold else 'Regular')
        idx = 2
    else:
        path = '/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc' % ('Bold' if bold else 'Regular')
        idx = 2
    return ImageFont.truetype(path, size, index=idx)


def render_character(model, name, outdir, scale=0.86, views=True):
    """渲染角色：`{name}.png`（3/4 主视图）+ 可选正面/侧面/背面。

    返回主视图 PNG 路径。
    """
    r = _renderer()
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    main = r.render(model, size=900, yaw=0.38)
    # 裁切后放进 900x900 透明画布，保留统一高度便于排版
    canvas = Image.new('RGBA', (900, 900), (0, 0, 0, 0))
    fw = int(900 * scale)
    if main.width > fw or main.height > fw:
        main.thumbnail((fw, fw), Image.Resampling.LANCZOS)
    canvas.alpha_composite(main, ((900 - main.width) // 2, int((900 - main.height) * 0.86)))
    fy = int((900 - main.height) * 0.86) + main.height
    canvas = _ground(canvas, 450, fy - 4, int(main.width * 0.62) + 60)
    out = outdir / (name + '.png')
    canvas.save(out)
    if views:
        for tag, yaw in (('front', 0.0), ('side', math.pi / 2), ('back', math.pi)):
            im = r.render(model, size=700, yaw=yaw)
            c2 = Image.new('RGBA', (700, 700), (0, 0, 0, 0))
            if im.width > 630 or im.height > 630:
                im.thumbnail((630, 630), Image.Resampling.LANCZOS)
            c2.alpha_composite(im, ((700 - im.width) // 2, int((700 - im.height) * 0.86)))
            c2.save(outdir / ('%s_%s.png' % (name, tag)))
    return str(out)


def _shadow(img, cx, cy, w, h):
    """在纸上画一个柔和椭圆投影（img 为 RGB，返回 RGB）。"""
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for i in range(10, 0, -1):
        f = i / 10.0
        d.ellipse((cx - w * f / 2, cy - h * f / 2, cx + w * f / 2, cy + h * f / 2),
                  fill=(120, 92, 66, int(10 + (1 - f) * 16)))
    return Image.alpha_composite(img.convert('RGBA'), ov).convert('RGB')


def _ground(canvas, cx, fy, w):
    """角色脚底柔和接地投影（保持 RGBA 透明底，画在角色下层）。"""
    ov = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for i in range(8, 0, -1):
        f = i / 8.0
        d.ellipse((cx - w * f / 2, fy - 10 * f, cx + w * f / 2, fy + 6 * f),
                  fill=(92, 66, 44, int(16 + (1 - f) * 22)))
    return Image.alpha_composite(ov, canvas)


def make_sheet(items, title, out_path, subtitle='', width=1640, card_h=600):
    """四个角色合排的提案图。

    items: [{'name': '唐僧', 'role': '辅助 / 九环锡杖', 'png': 'renders/tangseng.png'}, ...]
    """
    n = len(items)
    pad = 28
    header_h = 112
    card_w = (width - pad * (n + 1)) // n
    height = header_h + card_h + pad * 2 + 26
    sheet = Image.new('RGB', (width, height), PAPER)
    d = ImageDraw.Draw(sheet)
    # 顶部标题栏
    d.rectangle((pad, 24, width - pad, 26 + 60), fill='#8f2f1f')
    d.text((pad + 26, 36), title, font=_font(34), fill='#fff7e6')
    if subtitle:
        d.text((width - pad - 26, 48), subtitle, font=_font(18, serif=False, bold=False),
               fill='#ffe8bf', anchor='ra')
    for i, it in enumerate(items):
        x0 = pad + i * (card_w + pad)
        y0 = header_h
        d.rounded_rectangle((x0, y0, x0 + card_w, y0 + card_h), radius=14,
                            fill='#fbf6ea', outline='#e2d2b4', width=2)
        png = Image.open(it['png']).convert('RGBA')
        box_w, box_h = card_w - 36, card_h - 118
        png.thumbnail((box_w, box_h), Image.Resampling.LANCZOS)
        px = x0 + (card_w - png.width) // 2
        py = y0 + 14 + (box_h - png.height)
        # 先画投影（圆心取模型脚底附近），再叠角色
        cx = x0 + card_w // 2
        cy = y0 + 14 + box_h - 8
        sheet = _shadow(sheet, cx, cy, int(card_w * 0.46), 24)
        d = ImageDraw.Draw(sheet)
        sheet.paste(png, (px, py), png)
        name = it.get('name', '')
        role = it.get('role', '')
        d.text((cx, y0 + card_h - 72), name, font=_font(30), fill=INK, anchor='ma')
        if role:
            d.text((cx, y0 + card_h - 32), role, font=_font(17, serif=False, bold=False),
                   fill=MUTED, anchor='ma')
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return str(out_path)


def make_3view_sheet(items, title, out_path, width=1640):
    """四角色 × 正面/侧面/背面 九宫格（4 行 × 3 列）验证三视图。"""
    cols, rows = 3, len(items)
    pad = 24
    cell = (width - pad * (cols + 1)) // cols
    header_h = 96
    height = header_h + rows * cell + pad * (rows + 1)
    sheet = Image.new('RGB', (width, height), PAPER)
    d = ImageDraw.Draw(sheet)
    d.rectangle((pad, 20, width - pad, 74), fill='#8f2f1f')
    d.text((pad + 22, 30), title, font=_font(28), fill='#fff7e6')
    for r, it in enumerate(items):
        for c, tag in enumerate(('front', 'side', 'back')):
            x0 = pad + c * (cell + pad)
            y0 = header_h + r * (cell + pad)
            d.rounded_rectangle((x0, y0, x0 + cell, y0 + cell), radius=12,
                                fill='#fbf6ea', outline='#e2d2b4', width=2)
            p = Path(it['png']).parent / ('%s_%s.png' % (Path(it['png']).stem, tag))
            if p.exists():
                im = Image.open(p).convert('RGBA')
                im.thumbnail((cell - 56, cell - 56), Image.Resampling.LANCZOS)
                sheet.paste(im, (x0 + (cell - im.width) // 2, y0 + (cell - im.height) // 2), im)
            label = '%s · %s' % (it['name'], {'front': '正面', 'side': '侧面', 'back': '背面'}[tag])
            d.text((x0 + cell // 2, y0 + cell - 34), label, font=_font(17, serif=False, bold=False),
                   fill=MUTED, anchor='ma')
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return str(out_path)
