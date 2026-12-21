#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A｜圆润国风手办 · 参数化生成引擎（三组共用）。

统一风格基线：
- 画布 380x400，透明底，脚底基线 y≈370，椭圆投影。
- 2.5 头身、圆角块面、双色布料径向渐变、金色线性渐变、深色描边。
- 五官/头饰/服装/道具/兽首/器物全参数化，组内与组间保持一致。

用法（由 build_a.py 调用）：
    from gen_a import S, render_svg
"""
import math

W, H = 380, 400

# ---------- 基础色 ----------
SKIN = '#ffd2ae'
HAIR = '#2b2230'
GOLD = '#d9a24a'
STEEL = '#9fb3c8'
OUT = '#2c1a22'          # 统一描边
BLUSH = '#ff8a80'


# ---------- 颜色工具 ----------
def _rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def _hex(rgb):
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(v * 255))) for v in rgb)


def mix(a, b, t):
    ra, rb = _rgb(a), _rgb(b)
    return _hex(tuple(ra[i] + (rb[i] - ra[i]) * t for i in range(3)))


def shade(c, t):
    return mix(c, '#fff8ee', t) if t >= 0 else mix(c, '#1a1020', -t)


# ---------- 角色规格 ----------
def S(cid, name, **kw):
    d = dict(
        id=cid, name=name, kind='human', animal=None, gender='m',
        skin=SKIN, hair=HAIR, fur=None, hair_style='short',
        headgear='none', outfit='robe', c1='#b34a3f', c2='#2f3f55',
        accent=GOLD, prop='none', prop_color=GOLD, expr='smile',
        beard='none', beard_color=None, halo=False, extras=(), view='front',
        object=None, members=(), scale=1.0,
    )
    d.update(kw)
    if d['fur'] is None:
        d['fur'] = d['hair']
    return d


# ---------- defs ----------
def _grads(uid, p):
    out = []
    for name, base in (('skin', p['skin']), ('c1', p['c1']), ('c2', p['c2']),
                       ('hair', p['hair']), ('fur', p['fur']), ('prop', p['prop_color']),
                       ('dark', mix(p['c1'], '#140c12', .62))):
        l, d, dd = mix(base, '#fff8ee', .45), mix(base, '#2a1726', .34), mix(base, '#160d19', .6)
        out.append(
            f'<radialGradient id="{uid}-{name}" cx="34%" cy="22%" r="88%">'
            f'<stop stop-color="{l}"/><stop offset=".42" stop-color="{base}"/>'
            f'<stop offset=".82" stop-color="{d}"/><stop offset="1" stop-color="{dd}"/></radialGradient>')
    out.append(
        f'<linearGradient id="{uid}-gold" x2=".35" y2="1"><stop stop-color="#b66528"/>'
        f'<stop offset=".28" stop-color="#fff3a8"/><stop offset=".52" stop-color="#eaa94e"/>'
        f'<stop offset=".86" stop-color="#88401d"/><stop offset="1" stop-color="#ffd984"/></linearGradient>')
    out.append(
        f'<linearGradient id="{uid}-steel" x2=".2" y2="1"><stop stop-color="#eaf3fb"/>'
        f'<stop offset=".35" stop-color="{STEEL}"/><stop offset=".72" stop-color="#5d7186"/>'
        f'<stop offset="1" stop-color="#33414f"/></linearGradient>')
    out.append(
        f'<radialGradient id="{uid}-shadow"><stop stop-color="#24131e" stop-opacity=".55"/>'
        f'<stop offset="1" stop-color="#24131e" stop-opacity="0"/></radialGradient>')
    out.append(
        f'<radialGradient id="{uid}-blush"><stop stop-color="{BLUSH}" stop-opacity=".6"/>'
        f'<stop offset="1" stop-color="{BLUSH}" stop-opacity="0"/></radialGradient>')
    out.append(
        f'<radialGradient id="{uid}-glow"><stop stop-color="{p["accent"]}" stop-opacity=".55"/>'
        f'<stop offset="1" stop-color="{p["accent"]}" stop-opacity="0"/></radialGradient>')
    return '<defs>' + ''.join(out) + '</defs>'


# ---------- 基础图元 ----------
def el(cx, cy, rx, ry, fill, stroke='none', sw=0, extra=''):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ''
    return f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="{fill}"{s}{extra}/>'


def pa(d, fill, stroke='none', sw=0, extra=''):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ''
    return f'<path d="{d}" fill="{fill}"{s}{extra}/>'


def ln(x1, y1, x2, y2, stroke, sw=3, extra=''):
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{sw}"{extra}/>'


# ---------- 身体 ----------
def _body(p, uid, side=False, arm_up=False, back=False):
    c1, c2 = f'url(#{uid}-c1)', f'url(#{uid}-c2)'
    gold = f'url(#{uid}-gold)'
    dark = f'url(#{uid}-dark)'
    out = []
    o = p['outfit']

    # 鞋
    if o != 'ghost':
        out.append(el(156, 361, 28, 14, dark, OUT, 2.6))
        out.append(el(226, 361, 28, 14, dark, OUT, 2.6))
        out.append(pa('M130 361Q156 372 182 361', 'none', gold, 4))
        out.append(pa('M200 361Q226 372 252 361', 'none', gold, 4))

    # 裙摆 / 袍摆
    if o == 'ghost':
        out.append(pa('M140 228Q118 292 100 330Q126 352 160 338Q190 358 220 340Q254 354 284 330Q264 290 240 228Z',
                      c1, OUT, 2.4, ' opacity=".92"'))
        out.append(pa('M104 330Q150 344 190 334Q232 346 280 330', 'none', gold, 3, ' opacity=".7"'))
    elif o == 'armor':
        out.append(pa('M142 224Q126 292 108 342Q190 368 272 342Q254 292 238 224Z', c1, OUT, 2.6))
        for dx in (-1, 0, 1):
            x = 190 + dx * 46
            out.append(pa(f'M{x - 20} 254Q{x} 300 {x - 16} 340L{x + 18} 340Q{x + 4} 300 {x + 20} 254Z',
                          c2, OUT, 2))
        out.append(pa('M112 338Q190 360 270 338', 'none', gold, 5))
    elif o == 'dress':
        out.append(pa('M144 226Q108 300 86 348Q190 378 294 348Q272 300 236 226Z', c1, OUT, 2.6))
        out.append(pa('M92 344Q190 372 288 344', 'none', gold, 4))
        out.append(pa('M156 232Q140 300 118 344Q190 364 262 344Q240 300 224 232Z', c2, 'none', 0, ' opacity=".55"'))
    elif o == 'taoist':
        out.append(pa('M146 226Q134 296 120 344Q190 368 260 344Q246 296 234 226Z', c1, OUT, 2.4))
        out.append(pa('M190 232V352', 'none', c2, 12, ' opacity=".55"'))
        out.append(pa('M124 342Q190 364 256 342', 'none', gold, 4))
    else:  # robe / kasaya / fur / spirit
        out.append(pa('M140 226Q122 300 102 346Q190 372 278 346Q258 300 240 226Z', c1, OUT, 2.6))
        out.append(pa('M158 232Q148 300 130 344Q190 362 250 344Q232 300 222 232Z', c2, 'none', 0, ' opacity=".5"'))
        out.append(pa('M104 342Q190 366 276 342', 'none', gold, 4))

    # 腰带
    out.append(f'<rect x="136" y="232" width="108" height="16" rx="7" fill="{gold}" stroke="{OUT}" stroke-width="2"/>')
    out.append(pa('M190 236L199 244L190 252L181 244Z', '#ffe9a8', OUT, 1.2))

    # 躯干
    out.append(pa('M142 160Q132 200 140 234L240 234Q248 200 238 160Q216 151 190 151Q164 151 142 160Z', c1, OUT, 2.4))

    # 衣领
    if o == 'armor':
        out.append(pa('M162 158Q190 176 218 158L212 146Q190 160 168 146Z', c2, OUT, 2))
        out.append(pa('M152 168Q190 190 228 168', 'none', gold, 5))
        out.append(pa('M164 184Q190 200 216 184', 'none', gold, 3, ' opacity=".8"'))
    elif o == 'kasaya':
        out.append(pa('M160 152L190 214L220 152L212 146L190 188L168 146Z', c2, OUT, 1.8))
        out.append(pa('M162 156Q136 196 130 246', 'none', gold, 9))
        out.append(pa('M162 156Q136 196 130 246', 'none', c2, 5))
    else:
        out.append(pa('M166 152L190 198L214 152L206 146L190 180L174 146Z', p['skin'], OUT, 1.8))
        out.append(pa('M170 154L190 192L210 154', 'none', gold, 3))

    # 披风/毛领
    if 'cape' in p['extras']:
        out.insert(0, pa('M146 158Q104 210 96 330Q140 352 150 320Q152 240 176 176Z', c2, OUT, 2.2))
        out.insert(1, pa('M234 158Q276 210 284 330Q240 352 230 320Q228 240 204 176Z', c2, OUT, 2.2))
    if 'ruff' in p['extras']:
        out.append(pa('M138 160Q150 142 190 142Q230 142 242 160Q248 182 190 190Q132 182 138 160Z', c2, OUT, 2.2))

    # 袖子 + 手
    if side:
        out.append(pa('M236 164Q270 176 278 212Q282 240 268 252Q252 260 246 242Q240 214 230 190Z', c1, OUT, 2.2))
        out.append(el(267, 250, 12, 11, p['skin'], OUT, 2))
        if arm_up:
            out.append(pa('M236 160Q268 162 280 190Q288 208 276 218Q264 226 258 212Q250 194 234 184Z', c1, OUT, 2.2))
            out.append(el(274, 214, 11, 10, p['skin'], OUT, 2))
    else:
        out.append(pa('M144 162Q112 178 104 218Q100 248 116 258Q132 264 140 242Q150 208 162 182Z', c1, OUT, 2.2))
        out.append(el(115, 256, 12, 11, p['skin'], OUT, 2))
        if arm_up:
            out.append(pa('M236 160Q268 162 280 190Q288 208 276 218Q264 226 258 212Q250 194 234 184Z', c1, OUT, 2.2))
            out.append(el(274, 214, 11, 10, p['skin'], OUT, 2))
        else:
            out.append(pa('M236 162Q268 178 276 218Q280 248 264 258Q248 264 240 242Q230 208 218 182Z', c1, OUT, 2.2))
            out.append(el(265, 256, 12, 11, p['skin'], OUT, 2))

    # 护肩
    if o == 'armor':
        out.append(el(132, 172, 27, 19, c2, OUT, 2.2))
        out.append(el(248, 172, 27, 19, c2, OUT, 2.2))
        out.append(pa('M110 168Q132 154 154 168', 'none', gold, 3.5))
        out.append(pa('M226 168Q248 154 270 168', 'none', gold, 3.5))

    # 佛珠（背面不画）
    if not back and ('beads' in p['extras'] or p['prop'] == 'beads'):
        for i in range(9):
            t = i / 8.0
            x = 148 + t * 84
            y = 178 + math.sin(math.pi * t) * 40
            out.append(el(x, y, 5.2, 4.2, '#c0392b', OUT, 1))
            out.append(el(x - 1.5, y - 1.2, 1.5, 1.0, '#ffd9a0'))

    # 百眼
    if 'many_eyes' in p['extras']:
        for i in range(3):
            for j in range(2):
                x, y = 160 + i * 30, 196 + j * 24
                out.append(el(x, y, 6, 6.5, '#fff8e0', OUT, 1.2))
                out.append(el(x, y, 2.6, 3, '#3a2030'))

    return ''.join(out)


# ---------- 五官 ----------
def _eyes(p, uid, view):
    expr = p['expr']
    dark = '#2a1626'
    out = []
    xs = [212] if view == 'side' else [164, 216]
    ey = 114
    for cx in xs:
        if expr == 'calm':
            out.append(pa(f'M{cx - 11} {ey}Q{cx} {ey + 8} {cx + 11} {ey}', 'none', dark, 2.8))
        elif expr in ('grin', 'happy'):
            out.append(pa(f'M{cx - 11} {ey + 2}Q{cx} {ey - 8} {cx + 11} {ey + 2}', 'none', dark, 3))
        elif expr == 'fierce':
            out.append(el(cx, ey, 10, 10, '#fff6dc', OUT, 1.6))
            out.append(el(cx, ey, 6, 8, '#c0392b'))
            out.append(el(cx, ey, 2.4, 6.5, dark))
            out.append(el(cx - 2.5, ey - 3, 1.7, 1.7, '#fff'))
        elif expr == 'angry':
            out.append(el(cx, ey, 9.5, 10, '#fff8e4', OUT, 1.4))
            out.append(el(cx, ey + 1, 5.4, 6.4, dark))
            out.append(el(cx - 2, ey - 2, 1.7, 1.7, '#fff'))
            out.append(ln(cx - 12, ey - 16, cx + 10, ey - 9, dark, 4))
        elif expr == 'spirit':
            out.append(el(cx, ey, 10, 10, '#e8fffb', '#6fd7cf', 2))
            out.append(el(cx, ey, 4.5, 5, '#2f9f9a'))
            out.append(el(cx - 2, ey - 2.5, 1.8, 1.8, '#fff'))
        else:  # smile / default
            out.append(el(cx, ey, 9.5, 10.5, '#fffdf2', OUT, 1.4))
            out.append(el(cx, ey + 1, 6, 7, dark))
            out.append(el(cx - 2, ey - 2, 2.1, 2.1, '#fff'))
            out.append(pa(f'M{cx - 11} {ey - 8}Q{cx} {ey - 12} {cx + 11} {ey - 8}', 'none', dark, 2.4))
    return ''.join(out)


def _mouth(p, expr):
    if expr == 'grin':
        s = pa('M170 138Q190 160 210 138Q190 170 170 138Z', '#7b1f2c', OUT, 1.6)
        s += pa('M174 140Q190 148 206 140', '#fff4e0', 'none', 0)
        return s
    if expr in ('fierce', 'angry'):
        s = pa('M170 138Q190 158 210 138Q190 166 170 138Z', '#6d1a26', OUT, 1.6)
        s += pa('M176 141L182 151L188 142Z', '#fff6dc')
        s += pa('M204 141L198 151L192 142Z', '#fff6dc')
        return s
    if expr == 'sad':
        return pa('M176 146Q190 138 204 146', 'none', OUT, 2.6)
    if expr == 'calm':
        return pa('M180 141Q190 146 200 141', 'none', OUT, 2.4)
    return pa('M176 140Q190 152 204 140', 'none', OUT, 2.6)


def _brows(p, view):
    if p['expr'] not in ('angry', 'fierce', 'sad', 'calm'):
        return ''
    dark = mix(p['hair'], '#1a1020', .4)
    xs = [212] if view == 'side' else [164, 216]
    out = []
    for cx in xs:
        if p['expr'] in ('angry', 'fierce'):
            out.append(ln(cx - 12, 92, cx + 11, 99, dark, 4.2))
        elif p['expr'] == 'sad':
            out.append(ln(cx - 11, 99, cx + 11, 93, dark, 3.4))
        else:
            out.append(pa(f'M{cx - 11} 96Q{cx} 92 {cx + 11} 96', 'none', dark, 3))
    return ''.join(out)


def _beard(p):
    b = p['beard']
    if b == 'none':
        return ''
    white = p.get('beard_color') or '#f4f1ea'
    edge = shade(white, -.22)
    hi = shade(white, .08)
    if b == 'long':
        return (pa('M150 148Q148 214 190 232Q232 214 230 148Q214 180 190 182Q166 180 150 148Z', white, edge, 1.6)
                + pa('M162 164Q170 206 190 216M218 164Q210 206 190 216', 'none', hi, 2))
    if b == 'short':
        return (pa('M160 148Q190 174 220 148Q210 166 190 168Q170 166 160 148Z', white, edge, 1.4)
                + pa('M162 154Q190 176 218 154', 'none', hi, 2))
    if b == 'mustache':
        return (pa('M162 142Q176 150 190 144Q204 150 218 142Q204 160 190 152Q176 160 162 142Z', white, edge, 1.4))
    return ''


# ---------- 人类头部 ----------
def _human_head(p, uid, view):
    skin, hair, gold = f'url(#{uid}-skin)', f'url(#{uid}-hair)', f'url(#{uid}-gold)'
    hs = p['hair_style']
    out = []

    if view == 'back':
        out.append(el(190, 118, 70, 66, hair, OUT, 2.4))
        if hs == 'bald':
            out = []
            out.append(el(190, 120, 60, 58, skin, OUT, 2.2))
            out.append(el(126, 122, 13, 18, skin, OUT, 2))
            out.append(el(254, 122, 13, 18, skin, OUT, 2))
            for i in range(3):
                out.append(el(176 + i * 14, 74, 2.4, 2.4, mix(p['skin'], '#8c4a3a', .4)))
            return ''.join(out)
        out.append(el(190, 62, 26, 22, hair, OUT, 2))
        out.append(pa('M148 120Q156 168 190 176Q224 168 232 120', 'none', shade(p['hair'], -.3), 4))
        if hs in ('bun', 'twin'):
            out.append(el(136, 60, 19, 19, hair, OUT, 2))
            out.append(el(244, 60, 19, 19, hair, OUT, 2))
        return ''.join(out)

    if hs in ('long', 'bun', 'twin', 'mane'):
        out.append(el(190, 122, 78, 72, hair, OUT, 2.4))
    if hs == 'mane':
        pts = []
        for i in range(18):
            a = -math.pi + i * (math.pi * 2 / 17)
            r = 78 if i % 2 == 0 else 66
            pts.append(f'{190 + math.cos(a) * r:.0f} {114 + math.sin(a) * r * .94:.0f}')
        out.append(pa('M' + 'L'.join(pts) + 'Z', hair, OUT, 2.2))
    if hs == 'long':
        out.append(pa('M126 96Q110 140 116 210Q118 238 136 246Q148 226 140 188Q136 138 148 100Z', hair, OUT, 2))
        out.append(pa('M254 96Q270 140 264 210Q262 238 244 246Q232 226 240 188Q244 138 232 100Z', hair, OUT, 2))

    # 耳朵
    if view == 'side':
        out.append(el(250, 122, 13, 18, skin, OUT, 2))
    else:
        out.append(el(126, 122, 13, 18, skin, OUT, 2))
        out.append(el(254, 122, 13, 18, skin, OUT, 2))
        out.append(el(126, 122, 6, 9, mix(p['skin'], '#c46a55', .35), 'none'))

    # 脸
    if view == 'side':
        out.append(el(202, 120, 58, 57, skin, OUT, 2.2))
    else:
        out.append(el(190, 120, 62, 58, skin, OUT, 2.2))

    # 腮红
    if p['expr'] in ('smile', 'grin', 'happy', 'calm') and p['kind'] == 'human':
        out.append(el(146, 141, 15, 8, f'url(#{uid}-blush)'))
        out.append(el(234, 141, 15, 8, f'url(#{uid}-blush)'))

    # 头发（刘海）
    if hs == 'bald':
        out.append(el(190, 90, 34, 14, '#ffffff', 'none', 0, ' opacity=".16"'))
        for i in range(3):
            out.append(el(176 + i * 14, 74, 2.4, 2.4, mix(p['skin'], '#8c4a3a', .4)))
    elif hs == 'curls':
        out.append(pa('M132 104Q136 56 190 52Q244 56 248 104Q228 86 190 84Q152 86 132 104Z', hair, 'none'))
        for i in range(7):
            a = -1.1 + i * 0.36
            out.append(el(190 + math.sin(a) * 50, 62 + math.cos(a) * -8, 10, 10,
                          mix(p['hair'], '#ffffff', .18), OUT, 1.4))
    elif hs == 'mane':
        out.append(pa('M132 104Q136 66 190 60Q244 66 248 104Q228 84 190 82Q152 84 132 104Z', hair, 'none'))
    else:
        out.append(pa('M127 116Q118 44 190 38Q262 44 253 116Q246 88 228 78Q206 96 188 82Q168 94 150 82Q136 94 127 116Z',
                      hair, OUT, 2.2))
        out.append(pa('M136 82Q158 66 176 58M244 82Q222 66 204 58', 'none', shade(p['hair'], .3), 2.5))

    # 发型装饰
    if hs == 'topknot':
        out.append(el(190, 34, 17, 18, hair, OUT, 2))
        out.append(pa('M174 46Q190 54 206 46', 'none', gold, 4))
    if hs in ('bun', 'twin'):
        out.append(el(138, 62, 19, 19, hair, OUT, 2))
        out.append(el(242, 62, 19, 19, hair, OUT, 2))
        out.append(el(138, 62, 8, 8, gold, OUT, 1))
        out.append(el(242, 62, 8, 8, gold, OUT, 1))

    # 头饰
    hg = p['headgear']
    if hg == 'goldband':
        out.append(pa('M132 90Q190 72 248 90', 'none', gold, 7))
        out.append(el(132, 90, 5, 5, gold, OUT, 1))
        out.append(el(248, 90, 5, 5, gold, OUT, 1))
        out.append(pa('M190 76L196 86L190 96L184 86Z', gold, OUT, 1.4))
    elif hg == 'monkcrown':
        out.append(pa('M136 88Q190 74 244 88', 'none', gold, 5))
        for i in range(5):
            x = 150 + i * 20
            out.append(pa(f'M{x - 8} 86Q{x} 60 {x + 8} 86Q{x} 94 {x - 8} 86Z', gold, OUT, 1.4))
    elif hg == 'lotuscrown':
        out.append(pa('M136 84Q190 70 244 84', 'none', gold, 5))
        for i in range(5):
            x = 148 + i * 21
            hh = 34 if i % 2 == 0 else 26
            out.append(pa(f'M{x - 10} 84Q{x - 4} {84 - hh} {x} {84 - hh - 6}Q{x + 6} {84 - hh} {x + 10} 84Z', gold, OUT, 1.4))
        out.append(el(190, 56, 7, 7, '#7fe0d6', OUT, 1.4))
    elif hg == 'crown':
        out.append(pa('M150 82L156 56L172 72L190 46L208 72L224 56L230 82Z', gold, OUT, 2))
        out.append(el(190, 62, 6, 6, '#c0392b', OUT, 1.2))
    elif hg == 'helmet':
        out.append(pa('M126 104Q126 40 190 34Q254 40 254 104L244 104Q244 62 190 54Q136 62 136 104Z',
                      f'url(#{uid}-steel)', OUT, 2.4))
        out.append(pa('M120 102Q190 118 260 102', 'none', gold, 6))
        out.append(pa('M190 36Q182 18 190 6Q198 18 190 36Z', '#c0392b', OUT, 1.6))
    elif hg == 'taoist':
        out.append(el(190, 34, 16, 13, hair, OUT, 2))
        out.append(pa('M172 30Q190 12 208 30L202 40H178Z', gold, OUT, 1.8))
    elif hg == 'hat':
        out.append(pa('M152 82Q190 64 228 82L226 94H154Z', '#26202a', OUT, 2))
        out.append(pa('M150 86H96Q88 86 92 96H152M230 86H284Q292 86 288 96H228', '#26202a', OUT, 2))
        out.append(el(190, 78, 8, 8, gold, OUT, 1.2))
    elif hg == 'skullpin':
        out.append(el(246, 72, 14, 14, '#f2efe6', OUT, 1.8))
        out.append(el(241, 70, 3, 3.4, '#3a2a30'))
        out.append(el(251, 70, 3, 3.4, '#3a2a30'))
        out.append(pa('M246 76L251 82L241 82Z', '#3a2a30'))
    elif hg == 'feathers':
        out.append(pa('M186 44Q160 0 128 8Q154 24 178 48Z', '#7fd7c8', OUT, 1.8))
        out.append(pa('M194 44Q220 0 252 8Q226 24 202 48Z', '#7fd7c8', OUT, 1.8))
        out.append(pa('M132 12L150 26M248 12L230 26', 'none', '#c0392b', 3))
    elif hg == 'horns_gold':
        out.append(pa('M152 76Q132 34 150 18Q160 40 166 66Z', gold, OUT, 2))
        out.append(pa('M228 76Q248 34 230 18Q220 40 214 66Z', gold, OUT, 2))
    elif hg == 'horns_silver':
        out.append(pa('M152 76Q132 34 150 18Q160 40 166 66Z', f'url(#{uid}-steel)', OUT, 2))
        out.append(pa('M228 76Q248 34 230 18Q220 40 214 66Z', f'url(#{uid}-steel)', OUT, 2))
    elif hg == 'flower':
        for x, y, sc in ((148, 66, .8), (238, 62, .7), (216, 48, .55)):
            for k in range(5):
                ang = k * 72
                out.append(el(x + math.cos(math.radians(ang)) * 7 * sc,
                              y + math.sin(math.radians(ang)) * 7 * sc, 5.4 * sc, 5.4 * sc,
                              '#f27a8a', OUT, 1))
            out.append(el(x, y, 4.2 * sc, 4.2 * sc, gold, OUT, .8))

    # 三只眼
    if 'third_eye' in p['extras']:
        out.append(el(190, 84, 13, 9, '#fffdf2', OUT, 1.4))
        out.append(el(190, 85, 5, 5, dark_col(p)))
        out.append(el(189, 84, 1.6, 1.6, '#fff'))

    # 五官
    if p['expr'] != 'none':
        out.append(_brows(p, view))
        out.append(_eyes(p, uid, view))
        if view != 'side':
            out.append(el(190, 134, 2.4, 2.4, mix(p['skin'], '#b85a48', .5)))
        else:
            out.append(el(238, 134, 2.4, 2.4, mix(p['skin'], '#b85a48', .5)))
        out.append(_mouth(p, p['expr']))
    out.append(_beard(p))
    return ''.join(out)


def dark_col(p):
    return mix(p['hair'], '#1a1020', .35)


# ---------- 兽首 ----------
ANIMAL_EARS = {
    'monkey': 'round', 'pig': 'floppy', 'tiger': 'round', 'wolf': 'pointy',
    'lion': 'round', 'elephant': 'bigfloppy', 'eagle': 'tuft', 'bull': 'small',
    'rhino': 'small', 'horse': 'pointy', 'dragon': 'small', 'rabbit': 'long',
    'deer': 'pointy', 'goat': 'small', 'mouse': 'biground', 'leopard': 'pointy',
    'croc': 'small', 'turtle': 'none', 'fish': 'fin', 'spider': 'round',
    'scorpion': 'round', 'centipede': 'round', 'tree': 'leaf', 'ape': 'round',
    'weasel': 'round',
}

ANIMAL_MUZZLE = {
    'monkey': 'monkey', 'pig': 'pig', 'tiger': 'cat', 'wolf': 'long',
    'lion': 'cat', 'elephant': 'trunk', 'eagle': 'beak', 'bull': 'broad',
    'rhino': 'broad', 'horse': 'long', 'dragon': 'dragon', 'rabbit': 'short',
    'deer': 'short', 'goat': 'short', 'mouse': 'pointy', 'leopard': 'cat',
    'croc': 'croc', 'turtle': 'beak', 'fish': 'fish', 'spider': 'short',
    'scorpion': 'short', 'centipede': 'short', 'tree': 'short', 'ape': 'monkey',
    'weasel': 'long',
}


def _beast_head(p, uid, view):
    fur, light = f'url(#{uid}-fur)', mix(p['fur'], '#fff4df', .55)
    gold = f'url(#{uid}-gold)'
    a = p['animal']
    out = []
    ear = ANIMAL_EARS.get(a, 'round')
    muzzle = ANIMAL_MUZZLE.get(a, 'short')

    # 鬃毛
    if a in ('lion', 'ape') or 'mane' in p['extras']:
        pts = []
        for i in range(20):
            ang = -math.pi + i * (math.pi * 2 / 19)
            r = 88 if i % 2 == 0 else 72
            pts.append(f'{190 + math.cos(ang) * r:.0f} {116 + math.sin(ang) * r * .92:.0f}')
        out.append(pa('M' + 'L'.join(pts) + 'Z', mix(p['fur'], '#7a4a1c', .35), OUT, 2))

    # 耳朵
    if view != 'side':
        if ear == 'round':
            out.append(el(126, 88, 20, 20, fur, OUT, 2.2))
            out.append(el(126, 88, 11, 11, light))
            out.append(el(254, 88, 20, 20, fur, OUT, 2.2))
            out.append(el(254, 88, 11, 11, light))
        elif ear == 'pointy':
            if a == 'horse':
                out.append(pa('M166 62L158 22L182 50Z', fur, OUT, 2))
                out.append(pa('M214 62L222 22L198 50Z', fur, OUT, 2))
                out.append(pa('M166 56L162 32L176 48Z', light))
                out.append(pa('M214 56L218 32L204 48Z', light))
            else:
                out.append(pa('M118 108L108 56L152 82Z', fur, OUT, 2))
                out.append(pa('M262 108L272 56L228 82Z', fur, OUT, 2))
        elif ear == 'long':
            out.append(el(163, 44, 15, 40, fur, OUT, 2.2))
            out.append(el(163, 44, 8, 28, '#f7b9c6'))
            out.append(el(217, 44, 15, 40, fur, OUT, 2.2))
            out.append(el(217, 44, 8, 28, '#f7b9c6'))
        elif ear == 'floppy':
            out.append(el(120, 84, 24, 13, fur, OUT, 2.2, ' transform="rotate(24 120 84)"'))
            out.append(el(260, 84, 24, 13, fur, OUT, 2.2, ' transform="rotate(-24 260 84)"'))
        elif ear == 'bigfloppy':
            out.append(el(112, 124, 30, 38, fur, OUT, 2.2))
            out.append(el(268, 124, 30, 38, fur, OUT, 2.2))
        elif ear == 'small':
            out.append(el(132, 78, 14, 11, fur, OUT, 2))
            out.append(el(248, 78, 14, 11, fur, OUT, 2))
        elif ear == 'biground':
            out.append(el(118, 74, 26, 26, fur, OUT, 2.2))
            out.append(el(118, 74, 15, 15, '#f7b9c6'))
            out.append(el(262, 74, 26, 26, fur, OUT, 2.2))
            out.append(el(262, 74, 15, 15, '#f7b9c6'))
        elif ear == 'tuft':
            out.append(pa('M130 96Q120 56 100 46Q132 56 144 86Z', gold, OUT, 1.8))
            out.append(pa('M250 96Q260 56 280 46Q248 56 236 86Z', gold, OUT, 1.8))
        elif ear == 'fin':
            out.append(pa('M124 110Q92 96 86 70Q116 82 134 100Z', light, OUT, 2))
            out.append(pa('M256 110Q288 96 294 70Q264 82 246 100Z', light, OUT, 2))
        elif ear == 'leaf':
            out.append(pa('M132 86Q104 46 82 58Q112 72 120 102Z', '#5da35c', OUT, 2))
            out.append(pa('M248 86Q276 46 298 58Q268 72 260 102Z', '#5da35c', OUT, 2))
        else:
            pass
    else:
        out.append(el(250, 90, 17, 18, fur, OUT, 2.2))

    # 角
    horn = p.get('horn') or ''
    if horn == 'two':
        out.append(pa('M152 72Q130 30 148 12Q160 36 168 62Z', '#e9dcc3', OUT, 2))
        out.append(pa('M228 72Q250 30 232 12Q220 36 212 62Z', '#e9dcc3', OUT, 2))
    elif horn == 'one':
        if a == 'rhino':
            out.append(pa('M174 142Q190 108 206 142Q190 154 174 142Z', '#e9dcc3', OUT, 2))
        else:
            out.append(pa('M174 64Q190 -2 206 64Q190 78 174 64Z', '#e9dcc3', OUT, 2))
    elif horn == 'antler':
        hc = '#e0b84a' if a == 'dragon' else '#c59a63'
        hw = 7 if a == 'dragon' else 5
        out.append(ln(164, 66, 150, 20, hc, hw))
        out.append(ln(150, 20, 132, 12, hc, hw))
        out.append(ln(150, 20, 166, 10, hc, hw))
        if a == 'dragon':
            out.append(ln(156, 42, 142, 34, hc, hw - 1))
        out.append(ln(216, 66, 230, 20, hc, hw))
        out.append(ln(230, 20, 248, 12, hc, hw))
        out.append(ln(230, 20, 214, 10, hc, hw))
        if a == 'dragon':
            out.append(ln(224, 42, 238, 34, hc, hw - 1))
    elif horn == 'curved':
        out.append(pa('M150 74Q118 54 128 30Q148 48 164 64Z', '#cdbfa4', OUT, 2))
        out.append(pa('M230 74Q262 54 252 30Q232 48 216 64Z', '#cdbfa4', OUT, 2))

    # 马鬃
    if a == 'horse':
        out.append(pa('M248 66Q272 96 262 150Q256 178 268 196Q282 168 278 120Q276 84 254 58Z',
                      mix(p['fur'], '#3a2a20', .45), OUT, 2))
        out.append(pa('M172 64Q190 38 208 64Q190 56 172 64Z', mix(p['fur'], '#3a2a20', .45), OUT, 1.8))

    # 头
    if a == 'horse':
        out.append(el(190, 126, 52, 74, fur, OUT, 2.4))
    elif a == 'turtle':
        out.append(pa('M164 156Q158 184 166 200L214 200Q222 184 216 156Z', fur, OUT, 2.2))
        out.append(el(190, 124, 74, 56, fur, OUT, 2.4))
    else:
        out.append(el(190, 118, 66, 60, fur, OUT, 2.4))

    # 龙鳞
    if a == 'dragon':
        out.append(pa('M126 112Q94 100 86 74Q112 84 134 98Z', gold, OUT, 2))
        out.append(pa('M254 112Q286 100 294 74Q268 84 246 98Z', gold, OUT, 2))
        for sx in (152, 228):
            for row in range(3):
                out.append(pa(f'M{sx - 9} {114 + row * 13}q9 8 18 0', 'none',
                              shade(p['fur'], -.28), 2))
        out.append(pa('M170 84Q190 74 210 84Q190 94 170 84Z', 'none', shade(p['fur'], -.2), 2))

    # 鼍龙鳞/豹斑/虎纹
    if a == 'croc' or 'scales' in p['extras']:
        for i in range(3):
            out.append(pa(f'M{150 + i * 22} 76l8 10l8 -10', 'none', shade(p['fur'], -.25), 2))
    if a == 'leopard':
        for x, y in ((150, 100), (232, 104), (214, 130), (160, 132), (190, 84)):
            out.append(el(x, y, 4.5, 4.5, '#4a3320'))
    if a == 'tiger':
        out.append(pa('M172 62l-4 14M190 58v16M208 62l4 14', 'none', '#3a2418', 3.4))

    # 口鼻
    if muzzle == 'monkey':
        out.append(pa('M190 122Q158 142 168 166Q190 182 212 166Q222 142 190 122Z', light, OUT, 1.8))
        out.append(el(182, 154, 4, 5, '#4a2a30'))
        out.append(el(198, 154, 4, 5, '#4a2a30'))
        out.append(pa('M176 164Q190 174 204 164', 'none', OUT, 2.4))
    elif muzzle == 'pig':
        out.append(el(190, 148, 34, 24, light, OUT, 2))
        out.append(el(180, 148, 5, 7, '#c46a70', OUT, 1))
        out.append(el(200, 148, 5, 7, '#c46a70', OUT, 1))
        out.append(pa('M168 168Q190 176 212 168', 'none', OUT, 2.2))
    elif muzzle == 'cat':
        out.append(el(190, 148, 34, 24, light, OUT, 1.8))
        out.append(pa('M180 141L190 148L200 141L190 155Z', '#a3434a'))
        out.append(pa('M190 152V160M190 160Q178 168 170 160M190 160Q202 168 210 160', 'none', OUT, 2.2))
    elif muzzle == 'long':
        if a == 'horse':
            out.append(el(190, 176, 28, 24, light, OUT, 1.8))
            out.append(el(181, 168, 4.5, 5, '#5a3a34'))
            out.append(el(199, 168, 4.5, 5, '#5a3a34'))
            out.append(pa('M190 182V190M190 190Q180 196 174 190M190 190Q200 196 206 190', 'none', OUT, 2.2))
            out.append(pa('M164 166Q190 174 216 166', 'none', '#8a5a3b', 4))
            out.append(pa('M158 144Q190 154 222 144', 'none', '#8a5a3b', 2.4, ' opacity=".7"'))
            out.append(pa('M154 96Q146 132 164 164', 'none', '#8a5a3b', 3))
            out.append(pa('M226 96Q234 132 216 164', 'none', '#8a5a3b', 3))
            out.append(el(164, 164, 4.5, 4.5, 'none', gold, 2))
            out.append(el(216, 164, 4.5, 4.5, 'none', gold, 2))
        else:
            out.append(el(190, 150, 27, 20, light, OUT, 1.8))
            out.append(el(190, 143, 7, 5, '#3a2028'))
            out.append(pa('M190 148V158M190 158Q180 165 174 158M190 158Q200 165 206 158', 'none', OUT, 2.2))
    elif muzzle == 'broad':
        out.append(el(190, 150, 36, 22, light, OUT, 1.8))
        out.append(el(180, 150, 5, 6, '#5a3a34'))
        out.append(el(200, 150, 5, 6, '#5a3a34'))
        out.append(pa('M168 164Q190 172 212 164', 'none', OUT, 2.2))
        if a == 'bull':
            out.append(f'<circle cx="190" cy="168" r="9" fill="none" stroke="{gold}" stroke-width="3"/>')
    elif muzzle == 'beak':
        if a == 'turtle':
            out.append(pa('M158 136Q190 150 222 136Q208 168 190 174Q172 168 158 136Z', light, OUT, 2))
            out.append(pa('M170 158Q190 168 210 158', 'none', OUT, 2.2))
        elif a == 'eagle':
            out.append(pa('M166 130Q190 120 214 130Q210 158 190 188Q170 158 166 130Z', '#c98a2f', OUT, 2.2))
            out.append(pa('M170 136Q190 144 210 136', 'none', '#7a4a1a', 1.8))
            out.append(pa('M184 180Q190 190 196 180', 'none', OUT, 2))
        else:
            out.append(pa('M164 128L190 176L216 128Q190 142 164 128Z', gold, OUT, 2))
        if a != 'eagle':
            out.append(pa('M178 146Q190 152 202 146', 'none', shade(p['accent'], -.35), 2))
    elif muzzle == 'trunk':
        out.append(pa('M176 146Q168 184 178 206Q186 218 196 210Q188 196 192 176Q194 160 206 148Z', fur, OUT, 2))
        out.append(ln(180, 190, 196, 190, shade(p['fur'], -.3), 2))
        out.append(el(182, 138, 3.6, 4.5, '#4a2a30'))
        out.append(el(202, 138, 3.6, 4.5, '#4a2a30'))
    elif muzzle == 'pointy':
        out.append(pa('M190 120L164 150Q190 176 216 150Z', light, OUT, 1.8))
        out.append(el(190, 142, 6, 4.5, '#c46a70'))
        out.append(pa('M190 148V154M190 154Q181 160 176 154M190 154Q199 160 204 154', 'none', OUT, 2))
        for dx in (-1, 1):
            out.append(ln(190 + dx * 18, 146, 190 + dx * 40, 140, '#6b4a4a', 1.6))
            out.append(ln(190 + dx * 18, 150, 190 + dx * 40, 152, '#6b4a4a', 1.6))
    elif muzzle == 'croc':
        out.append(el(190, 152, 50, 17, light, OUT, 1.8))
        out.append(pa('M172 146L178 154L184 146L190 154L196 146L202 154L208 146', 'none', '#fff', 3))
        out.append(el(174, 136, 3.5, 4, '#3a2028'))
        out.append(el(206, 136, 3.5, 4, '#3a2028'))
    elif muzzle == 'fish':
        out.append(pa('M186 58Q166 26 214 28Q206 48 192 60Z', light, OUT, 2))
        out.append(el(190, 150, 30, 20, light, OUT, 1.8))
        out.append(el(190, 156, 11, 7, '#d97a70', OUT, 1.4))
        out.append(pa('M184 144Q190 156 196 144', 'none', OUT, 2.4))
        out.append(pa('M150 118Q134 128 138 148', 'none', shade(p['fur'], -.3), 2.4))
        out.append(pa('M230 118Q246 128 242 148', 'none', shade(p['fur'], -.3), 2.4))
    elif muzzle == 'dragon':
        out.append(el(190, 148, 30, 20, light, OUT, 1.8))
        out.append(el(182, 141, 4.5, 5.5, '#3a2028'))
        out.append(el(198, 141, 4.5, 5.5, '#3a2028'))
        out.append(pa('M170 160Q146 182 122 174M210 160Q234 182 258 174', 'none', '#f4e6b8', 3.2))
        out.append(pa('M172 166Q190 174 208 166', 'none', OUT, 2))
    else:
        out.append(el(190, 150, 26, 18, light, OUT, 1.8))
        out.append(el(190, 144, 6, 4.5, '#7a3a3a'))
        out.append(pa('M190 149V156M190 156Q182 162 177 156M190 156Q198 162 203 156', 'none', OUT, 2))

    # 眼睛
    xs = [212] if view == 'side' else ([166, 214] if a == 'horse' else [160, 220])
    for cx in xs:
        if p['expr'] == 'fierce':
            out.append(el(cx, 108, 11, 10, '#fff6dc', OUT, 1.6))
            out.append(el(cx, 108, 6, 8, '#c0392b'))
            out.append(el(cx, 108, 2.4, 7, '#2a1626'))
        elif p['expr'] == 'angry':
            out.append(el(cx, 108, 9, 9.5, '#fff8e4', OUT, 1.4))
            out.append(el(cx, 109, 5, 6, '#2a1626'))
            out.append(ln(cx - 13, 94, cx + 10, 100, '#2a1626', 4))
        elif p['expr'] in ('grin', 'happy'):
            out.append(pa(f'M{cx - 10} 110Q{cx} 100 {cx + 10} 110', 'none', '#2a1626', 3))
        else:
            out.append(el(cx, 108, 9, 10, '#fffdf2', OUT, 1.4))
            out.append(el(cx, 109, 5.6, 6.6, '#2a1626'))
            out.append(el(cx - 2, 106, 2, 2, '#fff'))

    # 龟眼环
    if a == 'turtle':
        for cx in xs:
            out.append(el(cx, 108, 14, 13, 'none', shade(p['fur'], -.3), 2))

    # 兽首也能戴头饰
    hg = p['headgear']
    if hg == 'goldband':
        out.append(pa('M134 88Q190 72 246 88', 'none', gold, 6))
        out.append(pa('M190 80L196 90L190 100L184 90Z', gold, OUT, 1.2))
    elif hg == 'monkcrown':
        for i in range(5):
            x = 150 + i * 20
            out.append(pa(f'M{x - 8} 84Q{x} 58 {x + 8} 84Q{x} 92 {x - 8} 84Z', gold, OUT, 1.2))
    elif hg == 'crown':
        out.append(pa('M150 82L156 56L172 72L190 46L208 72L224 56L230 82Z', gold, OUT, 2))
    elif hg == 'horns_gold':
        out.append(pa('M152 78Q128 34 148 14Q160 38 168 68Z', gold, OUT, 2))
        out.append(pa('M228 78Q252 34 232 14Q220 38 212 68Z', gold, OUT, 2))
    elif hg == 'horns_silver':
        out.append(pa('M152 78Q128 34 148 14Q160 38 168 68Z', f'url(#{uid}-steel)', OUT, 2))
        out.append(pa('M228 78Q252 34 232 14Q220 38 212 68Z', f'url(#{uid}-steel)', OUT, 2))
    elif hg == 'helmet':
        out.append(pa('M126 100Q126 42 190 36Q254 42 254 100L244 100Q244 64 190 56Q136 64 136 100Z',
                      f'url(#{uid}-steel)', OUT, 2.4))
        out.append(pa('M120 100Q190 116 260 100', 'none', gold, 6))
        out.append(pa('M190 38Q182 18 190 6Q198 18 190 38Z', '#c0392b', OUT, 1.6))
    elif hg == 'feathers':
        out.append(pa('M186 50Q160 4 128 12Q154 28 178 54Z', '#7fd7c8', OUT, 1.8))
        out.append(pa('M194 50Q220 4 252 12Q226 28 202 54Z', '#7fd7c8', OUT, 1.8))
    elif hg == 'skullpin':
        out.append(el(250, 66, 13, 13, '#f2efe6', OUT, 1.8))
        out.append(el(245, 64, 3, 3.4, '#3a2a30'))
        out.append(el(255, 64, 3, 3.4, '#3a2a30'))
    elif hg == 'taoist':
        out.append(el(190, 50, 16, 13, fur, OUT, 2))
        out.append(pa('M172 46Q190 28 208 46L202 56H178Z', gold, OUT, 1.8))
    elif hg == 'hat':
        out.append(pa('M152 82Q190 64 228 82L226 94H154Z', '#26202a', OUT, 2))
        out.append(pa('M150 86H96Q88 86 92 96H152M230 86H284Q292 86 288 96H228', '#26202a', OUT, 2))
        out.append(el(190, 78, 8, 8, gold, OUT, 1.2))

    # 六耳
    if 'six_ears' in p['extras']:
        out.append(el(146, 60, 12, 16, fur, OUT, 1.6, ' transform="rotate(-20 146 60)"'))
        out.append(el(234, 60, 12, 16, fur, OUT, 1.6, ' transform="rotate(20 234 60)"'))
        out.append(el(160, 46, 10, 13, fur, OUT, 1.4, ' transform="rotate(-14 160 46)"'))
        out.append(el(220, 46, 10, 13, fur, OUT, 1.4, ' transform="rotate(14 220 46)"'))

    out.append(_beard(p))
    return ''.join(out)


# ---------- 兽首背面 ----------
def _beast_back(p, uid, view='back'):
    fur = f'url(#{uid}-fur)'
    a = p['animal']
    ear = ANIMAL_EARS.get(a, 'round')
    out = []
    if a in ('lion', 'ape') or 'mane' in p['extras']:
        pts = []
        for i in range(20):
            ang = -math.pi + i * (math.pi * 2 / 19)
            r = 88 if i % 2 == 0 else 72
            pts.append(f'{190 + math.cos(ang) * r:.0f} {116 + math.sin(ang) * r * .92:.0f}')
        out.append(pa('M' + 'L'.join(pts) + 'Z', mix(p['fur'], '#7a4a1c', .35), OUT, 2))
    out.append(el(190, 118, 66, 60, fur, OUT, 2.4))
    if ear == 'round':
        out.append(el(126, 88, 20, 20, fur, OUT, 2.2))
        out.append(el(254, 88, 20, 20, fur, OUT, 2.2))
    elif ear == 'pointy':
        out.append(pa('M118 108L108 56L152 82Z', fur, OUT, 2))
        out.append(pa('M262 108L272 56L228 82Z', fur, OUT, 2))
    elif ear == 'long':
        out.append(el(163, 44, 15, 40, fur, OUT, 2.2))
        out.append(el(217, 44, 15, 40, fur, OUT, 2.2))
    elif ear == 'floppy':
        out.append(el(120, 84, 24, 13, fur, OUT, 2.2, ' transform="rotate(24 120 84)"'))
        out.append(el(260, 84, 24, 13, fur, OUT, 2.2, ' transform="rotate(-24 260 84)"'))
    elif ear == 'bigfloppy':
        out.append(el(112, 124, 30, 38, fur, OUT, 2.2))
        out.append(el(268, 124, 30, 38, fur, OUT, 2.2))
    elif ear == 'biground':
        out.append(el(118, 74, 26, 26, fur, OUT, 2.2))
        out.append(el(262, 74, 26, 26, fur, OUT, 2.2))
    elif ear == 'small':
        out.append(el(132, 78, 14, 11, fur, OUT, 2))
        out.append(el(248, 78, 14, 11, fur, OUT, 2))
    horn = p.get('horn') or ''
    if horn == 'two':
        out.append(pa('M152 72Q130 30 148 12Q160 36 168 62Z', '#e9dcc3', OUT, 2))
        out.append(pa('M228 72Q250 30 232 12Q220 36 212 62Z', '#e9dcc3', OUT, 2))
    elif horn == 'antler':
        out.append(ln(164, 66, 150, 20, '#c59a63', 5))
        out.append(ln(216, 66, 230, 20, '#c59a63', 5))
    if p['headgear'] == 'goldband':
        out.append(pa('M134 88Q190 72 246 88', 'none', f'url(#{uid}-gold)', 6))
    return ''.join(out)


# ---------- 道具 ----------
def _prop(kind, uid, p):
    gold = f'url(#{uid}-gold)'
    steel = f'url(#{uid}-steel)'
    pc = p['prop_color']
    if kind == 'none':
        return ''
    if kind == 'staff':
        s = ln(304, 78, 304, 372, shade(p['accent'], -.08), 7)
        s += f'<circle cx="304" cy="66" r="16" fill="none" stroke="{gold}" stroke-width="6"/>'
        for dx in (-14, 14):
            s += f'<circle cx="{304 + dx}" cy="86" r="7" fill="none" stroke="{gold}" stroke-width="4"/>'
        s += f'<circle cx="304" cy="66" r="5" fill="{pc}"/>'
        return s
    if kind == 'cudgel':
        s = '<g transform="translate(282 96) rotate(14)">'
        s += f'<rect x="-6" y="0" width="12" height="250" rx="6" fill="{gold}" stroke="{OUT}" stroke-width="2"/>'
        s += '<rect x="-10" y="-2" width="20" height="26" rx="8" fill="#c0392b" stroke="#2c1a22" stroke-width="2"/>'
        s += '<rect x="-10" y="226" width="20" height="26" rx="8" fill="#c0392b" stroke="#2c1a22" stroke-width="2"/>'
        s += '</g>'
        return s
    if kind == 'rake':  # 九齿钉耙
        s = ln(300, 120, 288, 366, '#8a5a3b', 8)
        s += f'<path d="M252 108H340L332 88H260Z" fill="{steel}" stroke="{OUT}" stroke-width="2.4"/>'
        for i in range(9):
            x = 258 + i * 10
            s += ln(x, 106, x, 132, steel, 4)
        s += ln(296, 128, 288, 366, '#6b442c', 4)
        return s
    if kind == 'spade':  # 降妖宝杖
        s = ln(300, 96, 300, 370, '#b98b52', 8)
        s += f'<path d="M300 96Q268 76 274 52Q300 66 300 96Q300 66 326 52Q332 76 300 96Z" fill="{steel}" stroke="{OUT}" stroke-width="2.2"/>'
        s += f'<circle cx="300" cy="102" r="7" fill="{gold}" stroke="{OUT}" stroke-width="1.4"/>'
        return s
    if kind == 'spear':
        s = ln(302, 116, 292, 370, '#8a5a3b', 7)
        s += f'<path d="M302 116L290 68L302 38L314 68Z" fill="{steel}" stroke="{OUT}" stroke-width="2.2"/>'
        s += f'<path d="M296 112Q280 128 286 146Q300 134 306 116Z" fill="#c0392b" stroke="{OUT}" stroke-width="1.6"/>'
        return s
    if kind == 'sword':
        s = '<g transform="translate(292 176) rotate(8)">'
        s += f'<rect x="-5" y="-88" width="10" height="150" rx="5" fill="{steel}" stroke="{OUT}" stroke-width="2"/>'
        s += f'<rect x="-16" y="60" width="32" height="8" rx="4" fill="{gold}" stroke="{OUT}" stroke-width="1.4"/>'
        s += '<rect x="-4" y="68" width="8" height="26" rx="3" fill="#7a2a34" stroke="#2c1a22" stroke-width="1.4"/>'
        s += '</g>'
        return s
    if kind == 'fan':  # 芭蕉扇
        s = '<g transform="translate(286 236) rotate(-12)">'
        s += f'<path d="M0 0Q-58 -30 -46 -86Q0 -66 0 0Q0 -66 46 -86Q58 -30 0 0Z" fill="#5da35c" stroke="{OUT}" stroke-width="2.4"/>'
        s += pa('M0 0Q-22 -36 -40 -74M0 0Q0 -40 0 -78M0 0Q22 -36 40 -74', 'none', '#2f6b39', 2)
        s += f'<rect x="-5" y="0" width="10" height="34" rx="4" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.6"/>'
        s += '</g>'
        return s
    if kind == 'gourd':
        s = '<g transform="translate(292 268)">'
        s += f'<circle cx="0" cy="0" r="26" fill="{pc}" stroke="{OUT}" stroke-width="2.4"/>'
        s += f'<circle cx="0" cy="-30" r="17" fill="{pc}" stroke="{OUT}" stroke-width="2.4"/>'
        s += f'<rect x="-6" y="-48" width="12" height="10" rx="4" fill="{gold}" stroke="{OUT}" stroke-width="1.4"/>'
        s += ln(0, -18, 0, 10, '#3a2a20', 2)
        s += '</g>'
        return s
    if kind == 'bottle':  # 玉净瓶
        s = '<g transform="translate(294 262)">'
        s += f'<path d="M-22 34Q-26 -2 -10 -10L-10 -22H10V-10Q26 -2 22 34Z" fill="{pc}" stroke="{OUT}" stroke-width="2.2"/>'
        s += f'<rect x="-12" y="-26" width="24" height="8" rx="3" fill="{gold}" stroke="{OUT}" stroke-width="1.2"/>'
        s += pa('M-16 14Q0 22 16 14', 'none', '#ffffff', 3, ' opacity=".6"')
        s += '</g>'
        return s
    if kind == 'whisk':  # 拂尘
        s = ln(300, 150, 288, 258, '#8a5a3b', 6)
        for i in range(9):
            dx = -18 + i * 4.5
            s += pa(f'M288 252Q{268 + dx} 292 {252 + dx} 330', 'none', '#f2efe6', 2.2)
        return s
    if kind == 'mirror':
        s = '<g transform="translate(292 240)">'
        s += f'<circle cx="0" cy="0" r="30" fill="{gold}" stroke="{OUT}" stroke-width="2.4"/>'
        s += f'<circle cx="0" cy="0" r="21" fill="#dff5f2" stroke="{pc}" stroke-width="2"/>'
        s += pa('M-10 -8Q0 -16 10 -8', 'none', '#fff', 4, ' opacity=".8"')
        s += f'<rect x="-5" y="28" width="10" height="30" rx="4" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.4"/>'
        s += '</g>'
        return s
    if kind == 'umbrella':
        s = ln(294, 190, 294, 372, '#8a5a3b', 6)
        s += f'<path d="M220 194Q294 122 368 194Q294 174 220 194Z" fill="{pc}" stroke="{OUT}" stroke-width="2.4"/>'
        for i in range(4):
            s += pa(f'M294 190Q{244 + i * 26} 180 {228 + i * 34} 192', 'none', shade(pc, -.3), 2)
        return s
    if kind == 'bow':
        s = pa('M292 168Q330 240 292 330', 'none', '#8a5a3b', 7)
        s += ln(292, 168, 292, 330, '#e8dcc0', 2)
        s += ln(236, 246, 318, 246, '#8a5a3b', 3)
        s += f'<path d="M318 246L308 240L308 252Z" fill="{steel}" stroke="{OUT}" stroke-width="1.2"/>'
        return s
    if kind == 'shield':
        s = '<g transform="translate(104 252)">'
        s += f'<circle cx="0" cy="0" r="34" fill="{pc}" stroke="{OUT}" stroke-width="3"/>'
        s += f'<circle cx="0" cy="0" r="22" fill="none" stroke="{gold}" stroke-width="4"/>'
        s += f'<circle cx="0" cy="0" r="9" fill="{gold}" stroke="{OUT}" stroke-width="2"/>'
        for i in range(6):
            a = i * math.pi / 3
            s += el(math.cos(a) * 27, math.sin(a) * 27, 3, 3, '#ffe9a8')
        s += '</g>'
        return s
    if kind == 'hammer':
        s = ln(300, 152, 292, 370, '#8a5a3b', 8)
        s += '<g transform="rotate(-22 300 152)">'
        s += f'<rect x="238" y="122" width="124" height="56" rx="28" fill="{steel}" stroke="{OUT}" stroke-width="2.6"/>'
        s += f'<rect x="262" y="124" width="10" height="52" fill="{gold}" stroke="{OUT}" stroke-width="1"/>'
        s += f'<rect x="328" y="124" width="10" height="52" fill="{gold}" stroke="{OUT}" stroke-width="1"/>'
        s += '</g>'
        return s
    if kind == 'trident':
        s = ln(302, 120, 294, 372, '#8a5a3b', 7)
        s += f'<path d="M302 120V64M282 128V78M322 128V78" stroke="{steel}" stroke-width="6" fill="none"/>'
        s += f'<path d="M282 78L302 64L322 78" stroke="{steel}" stroke-width="5" fill="none"/>'
        return s
    if kind == 'lantern':
        s = ln(296, 176, 296, 238, '#8a5a3b', 4)
        s += f'<rect x="272" y="238" width="48" height="62" rx="14" fill="{pc}" stroke="{OUT}" stroke-width="2.6"/>'
        s += el(296, 269, 16, 22, f'url(#{uid}-glow)')
        s += f'<rect x="266" y="232" width="60" height="9" rx="4" fill="{gold}" stroke="{OUT}" stroke-width="1.2"/>'
        s += f'<rect x="266" y="300" width="60" height="9" rx="4" fill="{gold}" stroke="{OUT}" stroke-width="1.2"/>'
        return s
    if kind == 'orb':
        s = el(296, 244, 30, 30, f'url(#{uid}-glow)')
        s += el(296, 244, 26, 26, pc, OUT, 2.4)
        s += el(288, 236, 8, 8, '#ffffff', 'none', 0, ' opacity=".7"')
        return s
    if kind == 'flag':
        s = ln(298, 120, 298, 372, '#8a5a3b', 6)
        s += f'<path d="M298 126Q258 138 248 168Q286 164 298 186Q310 160 348 154Q330 134 298 126Z" fill="{pc}" stroke="{OUT}" stroke-width="2.2"/>'
        return s
    if kind == 'pipa':
        s = '<g transform="translate(292 250) rotate(-12)">'
        s += f'<path d="M0 -96Q-30 -62 -34 -10Q-38 42 0 54Q38 42 34 -10Q30 -62 0 -96Z" fill="{pc}" stroke="{OUT}" stroke-width="2.6"/>'
        s += ln(0, -96, 0, -130, '#8a5a3b', 8)
        for i in range(4):
            s += ln(-10 + i * 7, -70, -10 + i * 7, 40, '#f2efe6', 1.2)
        return s + '</g>'
    if kind == 'blade':  # 三尖两刃刀
        s = ln(302, 150, 292, 372, '#8a5a3b', 8)
        s += f'<path d="M302 150L288 96L302 108L308 66L314 108L328 96L314 150Z" fill="{steel}" stroke="{OUT}" stroke-width="2.2"/>'
        return s
    if kind == 'ring':  # 金刚琢
        s = f'<circle cx="292" cy="230" r="34" fill="none" stroke="{gold}" stroke-width="12"/>'
        s += f'<circle cx="292" cy="230" r="34" fill="none" stroke="#fff3a8" stroke-width="3" opacity=".7"/>'
        return s
    if kind == 'scroll':
        s = '<g transform="translate(292 250) rotate(-8)">'
        s += f'<rect x="-34" y="-60" width="68" height="120" rx="6" fill="#f4e8c8" stroke="{OUT}" stroke-width="2.2"/>'
        for i in range(4):
            s += ln(-20, -36 + i * 20, 22, -36 + i * 20, '#8a6a4a', 2)
        s += f'<rect x="-40" y="-68" width="80" height="12" rx="6" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.4"/>'
        s += f'<rect x="-40" y="58" width="80" height="12" rx="6" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.4"/>'
        return s + '</g>'
    if kind == 'tray':
        s = '<g transform="translate(290 268)">'
        s += f'<ellipse cx="0" cy="16" rx="42" ry="12" fill="{gold}" stroke="{OUT}" stroke-width="2"/>'
        s += f'<path d="M-26 14Q-30 -10 -14 -14H14Q30 -10 26 14Z" fill="{pc}" stroke="{OUT}" stroke-width="2"/>'
        s += f'<path d="M14 -14Q34 -10 34 4Q34 14 26 16" fill="none" stroke="{OUT}" stroke-width="3"/>'
        s += f'<rect x="-10" y="-26" width="20" height="8" rx="4" fill="{gold}" stroke="{OUT}" stroke-width="1.2"/>'
        s += '</g>'
        return s
    if kind == 'talisman':
        s = ''
        for i in range(3):
            x = 270 + i * 24
            s += f'<rect x="{x}" y="170" width="16" height="92" rx="3" fill="#f4e8c8" stroke="{OUT}" stroke-width="1.6" transform="rotate({-8 + i * 8} {x + 8} 216)"/>'
            s += ln(x + 8, 178, x + 8, 252, '#b33a3a', 2)
        return s
    if kind == 'pestle':
        s = '<g transform="translate(292 246) rotate(16)">'
        s += f'<rect x="-9" y="-70" width="18" height="150" rx="9" fill="#9fd8cf" stroke="{OUT}" stroke-width="2.2"/>'
        s += f'<rect x="-14" y="-80" width="28" height="22" rx="10" fill="{gold}" stroke="{OUT}" stroke-width="1.6"/>'
        return s + '</g>'
    return ''


# ---------- 器物 / 特殊 ----------
def _object(p, uid):
    gold, glow = f'url(#{uid}-gold)', f'url(#{uid}-glow)'
    c1, c2 = f'url(#{uid}-c1)', f'url(#{uid}-c2)'
    obj = p['object']

    if obj == 'lotus':
        out = [el(190, 300, 150, 46, glow)]
        for rx, ry, y, col in ((140, 30, 342, '#6fa88f'), (118, 26, 336, '#8fbfae'),
                               (96, 22, 330, '#b9dccb')):
            out.append(el(190, y, rx, ry, col, OUT, 2.2))
        out.append('<g transform="translate(190 318) scale(1.28) translate(-190 -318)">')
        for ang in (-52, -26, 0, 26, 52):
            out.append(f'<g transform="translate(190 318) rotate({ang})">')
            out.append(pa('M-30 4C-34 -54 -16 -108 0 -126C16 -108 34 -54 30 4Z',
                          '#e8a8b8', OUT, 2))
            out.append('</g>')
        for ang in (-58, -20, 20, 58):
            out.append(f'<g transform="translate(190 318) rotate({ang})">')
            out.append(pa('M-28 6C-32 -48 -14 -94 0 -110C14 -94 32 -48 28 6Z',
                          '#f7c9d4', OUT, 1.9))
            out.append(pa('M-15 2C-18 -40 -7 -78 0 -92C7 -78 18 -40 15 2Z',
                          '#ffe6ec', 'none'))
            out.append('</g>')
        out.append(el(190, 310, 30, 13, gold, OUT, 2))
        for i in range(5):
            out.append(el(174 + i * 8, 308, 3.2, 3.2, '#c0392b'))
        out.append('</g>')
        return ''.join(out)

    if obj == 'rope':
        out = [el(190, 356, 108, 18, f'url(#{uid}-shadow)')]
        for i, (rx, ry, y) in enumerate(((88, 24, 312), (70, 20, 296), (52, 16, 282))):
            out.append(f'<ellipse cx="190" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="{gold}" stroke-width="13"/>')
        out.append(pa('M108 312Q80 280 96 246Q110 224 128 234', 'none', gold, 12))
        out.append(pa('M272 312Q300 280 284 246Q270 224 252 234', 'none', gold, 12))
        out.append(pa('M96 246Q84 236 78 250Q86 262 98 258Z', gold, OUT, 1.6))
        out.append(pa('M284 246Q296 236 302 250Q294 262 282 258Z', gold, OUT, 1.6))
        out.append(el(150, 292, 4, 4, '#fff3a8'))
        out.append(el(232, 300, 3.4, 3.4, '#fff3a8'))
        return ''.join(out)

    if obj == 'boat':
        out = [el(190, 356, 120, 20, f'url(#{uid}-shadow)')]
        out.append(pa('M62 300Q80 348 190 352Q300 348 318 300L296 288Q280 326 190 328Q100 326 84 288Z', c2, OUT, 3))
        out.append(pa('M62 300Q80 316 190 318Q300 316 318 300', 'none', gold, 7))
        out.append(pa('M118 316Q126 340 190 342Q254 340 262 316', 'none', '#3a6f8a', 8))
        out.append(pa('M190 328Q170 350 150 362M190 328Q210 350 230 362', 'none', '#7fd7e8', 5, ' opacity=".8"'))
        out.append(ln(190, 300, 190, 160, '#8a5a3b', 7))
        out.append(pa('M194 168Q248 180 254 236Q206 228 194 270Z', c1, OUT, 2.4))
        out.append(pa('M194 170Q152 186 148 232Q188 226 194 260Z', c2, OUT, 2.4))
        return ''.join(out)

    if obj == 'scroll_blank':
        out = [el(190, 262, 118, 118, glow)]
        out.append(f'<rect x="94" y="120" width="192" height="248" rx="10" fill="#faf3dc" stroke="{OUT}" stroke-width="3"/>')
        out.append(f'<rect x="82" y="108" width="216" height="20" rx="10" fill="{gold}" stroke="{OUT}" stroke-width="2"/>')
        out.append(f'<rect x="82" y="360" width="216" height="20" rx="10" fill="{gold}" stroke="{OUT}" stroke-width="2"/>')
        out.append(f'<circle cx="190" cy="244" r="34" fill="none" stroke="{gold}" stroke-width="3" opacity=".55"/>')
        out.append(pa('M170 244Q190 224 210 244Q190 264 170 244Z', 'none', gold, 3, ' opacity=".7"'))
        return ''.join(out)

    if obj == 'scroll_fall':
        out = [el(190, 352, 120, 18, f'url(#{uid}-shadow)')]
        out.append(pa('M74 338Q104 366 150 354Q190 372 232 356Q278 366 306 338Q286 374 232 380Q190 390 148 379Q96 372 74 338Z',
                      '#7fc9dd', OUT, 2, ' opacity=".85"'))
        out.append('<g transform="translate(190 244) rotate(-14)">')
        out.append(f'<rect x="-64" y="-96" width="128" height="184" rx="8" fill="#f4e8c8" stroke="{OUT}" stroke-width="2.6"/>')
        for i in range(5):
            out.append(ln(-44, -62 + i * 26, 44, -62 + i * 26, '#8a6a4a', 2.2))
        out.append(f'<rect x="-72" y="-106" width="144" height="14" rx="7" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.6"/>')
        out.append(f'<rect x="-72" y="90" width="144" height="14" rx="7" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.6"/>')
        out.append('</g>')
        return ''.join(out)

    if obj == 'scroll_mend':
        out = ['<g transform="translate(176 240) rotate(-6)">']
        out.append(f'<rect x="-84" y="-92" width="168" height="184" rx="8" fill="#f4e8c8" stroke="{OUT}" stroke-width="2.6"/>')
        for i in range(4):
            out.append(ln(-60, -52 + i * 30, 28, -52 + i * 30, '#8a6a4a', 2))
        out.append(pa('M34 -56Q58 -30 44 6Q30 34 48 58', 'none', '#b33a3a', 2.4))
        out.append(f'<rect x="-92" y="-102" width="184" height="14" rx="7" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.6"/>')
        out.append(f'<rect x="-92" y="86" width="184" height="14" rx="7" fill="#8a5a3b" stroke="{OUT}" stroke-width="1.6"/>')
        out.append('</g>')
        out.append(ln(268, 190, 254, 300, '#8a5a3b', 6))
        out.append(pa('M268 190Q282 168 292 176Q286 194 270 198Z', '#3a2a30', OUT, 2))
        return ''.join(out)

    if obj == 'tree':
        out = [el(190, 358, 118, 20, f'url(#{uid}-shadow)')]
        out.append(pa('M108 352Q120 250 140 180Q128 130 96 106Q140 96 160 128Q170 84 190 54Q212 86 220 126Q244 96 286 106Q252 132 242 180Q262 250 272 352Z',
                      c1, OUT, 3))
        # 树冠
        for x, y, r in ((118, 78, 34), (160, 50, 40), (206, 46, 42), (250, 74, 36), (190, 92, 40)):
            out.append(el(x, y, r, r * .86, '#5da35c', OUT, 2))
        # 树皮脸
        out.append(el(170, 196, 10, 12, '#fffdf2', OUT, 1.4))
        out.append(el(170, 198, 5.4, 6, '#2a1626'))
        out.append(el(212, 196, 10, 12, '#fffdf2', OUT, 1.4))
        out.append(el(212, 198, 5.4, 6, '#2a1626'))
        out.append(pa('M176 232Q190 244 204 232', 'none', OUT, 3))
        out.append(pa('M150 260Q190 272 230 260', 'none', shade(p['c1'], -.3), 2.4))
        # 人参果
        for x, y in ((136, 150), (244, 158), (118, 302), (258, 296)):
            out.append(el(x, y, 10, 13, '#f6e6c8', OUT, 1.6))
            out.append(el(x - 3, y - 2, 1.6, 1.6, '#7a3a30'))
            out.append(el(x + 3, y - 2, 1.6, 1.6, '#7a3a30'))
            out.append(ln(x, y - 13, x + 4, y - 20, '#5da35c', 2))
        return ''.join(out)

    if obj == 'furnace':
        out = [el(190, 356, 118, 20, f'url(#{uid}-shadow)')]
        out.append(el(190, 300, 104, 62, c2, OUT, 3))
        out.append(pa('M86 300Q86 344 190 348Q294 344 294 300', 'none', gold, 8))
        out.append(el(190, 300, 58, 40, '#3a1f1a', OUT, 2.4))
        out.append(pa('M164 316Q172 292 186 316Q190 300 198 318Q206 296 214 318Q210 330 190 330Q170 330 164 316Z',
                      '#ff8a3a', OUT, 1.6))
        out.append(pa('M158 252Q150 210 164 180Q172 208 176 236Q184 206 196 182Q204 214 202 244Q212 220 224 208Q222 246 216 258Z',
                      '#ffb347', OUT, 2))
        out.append(pa('M174 224Q180 200 188 188Q190 208 190 226Q196 206 204 194Q206 216 204 230Z', '#ffe08a'))
        out.append(el(128, 286, 20, 26, gold, OUT, 2))
        out.append(el(252, 286, 20, 26, gold, OUT, 2))
        out.append(ln(190, 238, 190, 262, '#8a5a3b', 6))
        return ''.join(out)

    if obj == 'water_array':
        out = [el(190, 356, 118, 20, f'url(#{uid}-shadow)')]
        for i in range(3):
            out.append(pa(f'M{74 + i * 8} 338Q110 318 146 338Q182 358 218 338Q254 318 290 338Q310 348 316 336',
                          'none', '#7fc9dd', 7 - i))
        out.append(pa('M190 336Q146 310 150 270Q154 238 190 226Q226 238 230 270Q234 310 190 336Z', '#8fd3e0', OUT, 2.4, ' opacity=".9"'))
        out.append(_body(p, uid, side=False))
        out.append(el(190, 116, 54, 50, '#c9eef2', OUT, 2.4))
        out.append(pa('M136 110Q120 58 154 44Q158 72 176 84Q190 62 204 84Q222 72 226 44Q258 58 244 110Z',
                      '#8fd3e0', OUT, 2.2))
        out.append(el(172, 112, 8, 9, '#e8fffb', '#4f8fa8', 1.6))
        out.append(el(172, 113, 4, 5, '#2f6a7a'))
        out.append(el(208, 112, 8, 9, '#e8fffb', '#4f8fa8', 1.6))
        out.append(el(208, 113, 4, 5, '#2f6a7a'))
        out.append(pa('M178 138Q190 146 202 138', 'none', '#2f6a7a', 2.6))
        out.append(pa('M156 78L164 60L176 72L190 48L204 72L216 60L224 78', 'none', p['accent'], 4))
        return ''.join(out)

    if obj == 'cave':
        out = [el(190, 356, 118, 20, f'url(#{uid}-shadow)')]
        out.append(pa('M64 356Q70 200 112 152Q150 112 190 106Q230 112 268 152Q310 200 316 356Z', mix(p['c1'], '#5a4a3a', .4), OUT, 3))
        out.append(pa('M108 356Q114 236 148 194Q170 168 190 164Q210 168 232 194Q266 236 272 356Z', '#2a2030', OUT, 2.4))
        out.append(el(168, 238, 7, 9, '#ffcf6a'))
        out.append(el(212, 238, 7, 9, '#ffcf6a'))
        out.append(pa('M180 268Q190 276 200 268', 'none', '#ffcf6a', 2.4))
        for x, h in ((98, 34), (130, 22), (250, 26), (282, 38)):
            out.append(pa(f'M{x} 160L{x + 10} 160L{x + 6} {160 + h}Z', '#6a5a4a', OUT, 1.6))
        for x, y in ((92, 300), (286, 286), (108, 330), (276, 330)):
            out.append(el(x, y, 10, 7, '#5da35c', 'none', 0, ' opacity=".8"'))
        return ''.join(out)

    if obj == 'heart_demon':
        out = [el(190, 360, 120, 18, f'url(#{uid}-shadow)')]
        pts = []
        for i in range(16):
            a = -math.pi + i * (math.pi * 2 / 15)
            r = 104 if i % 2 == 0 else 82
            pts.append(f'{190 + math.cos(a) * r:.0f} {240 + math.sin(a) * r * 1.1:.0f}')
        out.append(pa('M' + 'L'.join(pts) + 'Z', '#2a2333', OUT, 2.4, ' opacity=".94"'))
        out.append(el(190, 220, 34, 42, '#f2efe6', OUT, 2.4))
        out.append(pa('M176 212Q184 218 192 212M200 212Q208 218 216 212', 'none', '#2a2333', 3))
        out.append(pa('M178 240Q190 248 202 240', 'none', '#2a2333', 3))
        out.append(pa('M126 300Q160 276 190 300Q220 276 254 300', 'none', '#6a5a8a', 3, ' opacity=".6"'))
        return ''.join(out)

    # 默认：静态器物
    return el(190, 280, 90, 90, f'url(#{uid}-glow)')


# ---------- 背面装饰 ----------
def _extras(p, uid):
    out = []
    ex = p['extras']
    if p['halo'] or 'halo' in ex:
        out.append(f'<circle cx="190" cy="108" r="96" fill="none" stroke="{p["accent"]}" stroke-width="6" opacity=".55"/>')
        out.append(f'<circle cx="190" cy="108" r="86" fill="url(#{uid}-glow)" opacity=".5"/>')
    if 'wings' in ex:
        if p.get('animal') == 'eagle':
            wf, wl = p['fur'], mix(p['fur'], '#fff4df', .3)
            out.append(pa('M150 208Q96 148 62 154Q72 192 152 232Z', wl, OUT, 2.2))
            out.append(pa('M152 226Q94 196 60 214Q86 248 156 248Z', wf, OUT, 2.2))
            out.append(pa('M156 194Q110 148 82 140Q92 176 160 208Z', shade(p['fur'], -.12), OUT, 2.2))
            out.append(pa('M230 208Q284 148 318 154Q308 192 228 232Z', wl, OUT, 2.2))
            out.append(pa('M228 226Q286 196 320 214Q294 248 224 248Z', wf, OUT, 2.2))
            out.append(pa('M224 194Q270 148 298 140Q288 176 220 208Z', shade(p['fur'], -.12), OUT, 2.2))
        else:
            out.append(pa('M150 200Q84 136 62 188Q76 252 152 244Z', p['c2'], OUT, 2.4))
            out.append(pa('M230 200Q296 136 318 188Q304 252 228 244Z', p['c2'], OUT, 2.4))
            for i in range(3):
                out.append(pa(f'M140 {210 + i * 10}Q98 {176 + i * 14} 78 {196 + i * 10}', 'none', p['accent'], 2))
                out.append(pa(f'M240 {210 + i * 10}Q282 {176 + i * 14} 302 {196 + i * 10}', 'none', p['accent'], 2))
    if 'flame' in ex:
        for x, s in ((128, 1.0), (252, .9)):
            out.append(pa(f'M{x} 320Q{x - 34 * s} 262 {x - 8 * s} 210Q{x} 240 {x + 8 * s} 216Q{x + 30 * s} 268 {x} 320Z',
                          '#ff9a3a', OUT, 2, ' opacity=".9"'))
    if 'tail' in ex:
        out.append(pa('M244 300Q306 292 316 240Q322 210 300 202', 'none', p['fur'], 16))
        out.append(pa('M244 300Q306 292 316 240Q322 210 300 202', 'none', shade(p['fur'], -.3), 3))
    if 'scorpiontail' in ex:
        out.append(pa('M248 292Q322 320 330 236Q334 190 298 168', 'none', '#7a3a6a', 16))
        out.append(pa('M248 292Q322 320 330 236Q334 190 298 168', 'none', '#4a2140', 3))
        out.append(pa('M298 168Q286 150 300 138Q314 152 306 170Z', '#c9a24a', OUT, 2))
    if 'spiderlegs' in ex:
        for i in range(4):
            y = 226 + i * 22
            out.append(pa(f'M142 {y}Q92 {y - 16} 78 {y + 26}', 'none', '#4a2a50', 6))
            out.append(pa(f'M238 {y}Q288 {y - 16} 302 {y + 26}', 'none', '#4a2a50', 6))
    if 'shell' in ex:
        out.append(f'<ellipse cx="190" cy="292" rx="134" ry="84" fill="url(#{uid}-c2)" stroke="{OUT}" stroke-width="3.4"/>')
        out.append(f'<ellipse cx="190" cy="292" rx="118" ry="70" fill="none" stroke="{p["accent"]}" stroke-width="2.6" opacity=".9"/>')
        for i in range(3):
            out.append(pa(f'M88 {268 + i * 18}Q190 {306 + i * 18} 292 {268 + i * 18}', 'none', p['accent'], 2.2))
        out.append(pa('M190 212V366M112 248Q130 292 112 338M268 248Q250 292 268 338', 'none', p['accent'], 2, ' opacity=".75"'))
        for i in range(9):
            ang = -math.pi + i * (math.pi * 2 / 8)
            out.append(el(190 + math.cos(ang) * 132, 292 + math.sin(ang) * 82, 5, 4,
                          p['accent'], OUT, 1))
    if 'water' in ex:
        out.append(pa('M74 352Q120 332 166 350Q212 368 258 348Q290 336 312 350L312 376H74Z', '#7fc9dd', OUT, 2, ' opacity=".8"'))
    if 'aura' in ex:
        pts = []
        for i in range(18):
            a = -math.pi + i * (math.pi * 2 / 17)
            r = 118 if i % 2 == 0 else 96
            pts.append(f'{190 + math.cos(a) * r:.0f} {210 + math.sin(a) * r * 1.06:.0f}')
        out.append(pa('M' + 'L'.join(pts) + 'Z', '#3a2a44', 'none', 0, ' opacity=".5"'))
    return ''.join(out)


# ---------- 单角色 ----------
def figure(p, uid, view=None):
    view = view or p.get('view', 'front')
    out = []
    out.append(el(190, 372, 126, 18, f'url(#{uid}-shadow)'))
    out.append(_extras(p, uid))
    if p['kind'] == 'object':
        out.append(_object(p, uid))
        return ''.join(out)
    if p['kind'] == 'group':
        out.append(_group(p, uid))
        return ''.join(out)
    out.append(_body(p, uid, side=(view == 'side'), back=(view == 'back')))
    if view == 'back':
        if p['kind'] == 'beast' or p.get('animal'):
            out.append(_beast_back(p, uid))
        else:
            out.append(_human_head(p, uid, 'back'))
    elif p['kind'] == 'beast' or p.get('animal'):
        out.append(_beast_head(p, uid, view))
    else:
        out.append(_human_head(p, uid, view))
    out.append(_prop(p['prop'], uid, p))
    return ''.join(out)


def _group(p, uid):
    from_specs = p.get('_members') or []
    n = len(from_specs)
    if n <= 1:
        return ''
    if n == 2:
        poses, sc = [(120, 0), (260, 0)], .78
    else:
        poses, sc = [(120, -22), (260, -22), (190, 14)], .72
    out = []
    for i, m in enumerate(from_specs[:3]):
        sub = dict(m)
        sub['_members'] = []
        out.append(_grads(f'{uid}-m{i}', sub))
        inner = figure(sub, f'{uid}-m{i}')
        cx, off = poses[i]
        dx = cx - 190 * sc
        dy = (372 + off) - 372 * sc
        out.append(f'<g transform="translate({dx:.1f} {dy:.1f}) scale({sc})">{inner}</g>')
    return ''.join(out)


# ---------- 组装 SVG ----------
def render_svg(p, uid='u0', view=None, width=W, height=H):
    view = view or p.get('view', 'front')
    body = figure(p, uid, view)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
            f'viewBox="0 0 {W} {H}">' + _grads(uid, p) +
            f'<g stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>')
