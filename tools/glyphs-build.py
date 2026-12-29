#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""glyphs-build.py — 生成 demo/js/glyphs.js 图字数据块与 tools/glyphs-chars.txt。

用法：
  python3 tools/glyphs-build.py --font /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc --index 2
  python3 tools/glyphs-build.py --check
  python3 tools/glyphs-build.py --check --font <字体> --index 2   # 额外逐字节幂等校验

退出码：0 OK；1 校验/生成失败；2 用法或环境错误（缺 --font、缺文件、标记缺失、缺 fontTools）。
fontTools 仅在 build 或 --check --font 时延迟 import；--check 无字体时零第三方依赖。
"""
import argparse
import glob
import gzip
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DEFAULT_OUT = 'demo/js/glyphs.js'
DEFAULT_CHARS = 'tools/glyphs-chars.txt'
FONT_NAME = 'Noto Serif CJK SC Bold'
LICENSE_NAME = 'SIL OFL 1.1'
UNITS = 256

BEGIN_MARK = '/* @glyph-data:begin */'
END_MARK = '/* @glyph-data:end */'

SYM = '›▸→×？'
DIGITS = '0123456789'

# 手写几何常量（256 单位、y 向下、相对命令；风格贴合 Noto Serif CJK Bold 笔画）
SYM_PATHS = {
    '›': ['m44 64l56 64-56 64-18-14 38-50-38-50z', 128],
    '▸': ['m44 68l72 60-72 60z', 160],
    '→': ['m22 117l128 0 0-43 82 54-82 54 0-43-128 0z', 256],
    '×': ['m59 77l88 88-14 14-88-88zm74 0l14 14-88 88-14-14z', 192],
    '？': ['m60 118c0-58 28-88 68-88 42 0 72 28 72 70 0 40-26 56-50 70l0 28-30 0 0-34'
         'c0-16 16-26 32-40 14-12 22-22 22-34 0-22-19-36-46-36-30 0-46 18-46 48l-22 16z'
         'm75 90c9 0 16 7 16 16 0 9-7 16-16 16-9 0-16-7-16-16 0-9 7-16 16-16z', 256],
}

REQUIRED = set('凡良灵仙神圣共唐悟戒净佛斗沙定')
FIELD = [('佛', 88, 4), ('斗', 56, 4), ('沙', 88, 4), ('定', 88, 4)]

FIELD_CALL_RES = [
    (ch, size, y,
     re.compile(r'glyph\(\s*[\'"]' + re.escape(ch) + r'[\'"]\s*,\s*' + str(size) + r'\s*,\s*' + str(y) + r'\s*\)'))
    for ch, size, y in FIELD
]

GLYPH_RANGE_RE = re.compile('[\u3001-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF01-\uFF5E]')
SYM_SET = set(SYM)
D_RE = re.compile(r'^[mlhvcqzMLCQZ0-9.\- ]+$')

RAW_LIMIT = 640 * 1024
GZIP_LIMIT = 260 * 1024


class BuildError(Exception):
    pass


class UsageError(Exception):
    pass


def resolve(path):
    path = os.path.expanduser(path)
    if os.path.isabs(path):
        return path
    return os.path.join(ROOT, path)


def read_text(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def read_bytes(path):
    with open(path, 'rb') as f:
        return f.read()


def write_text(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True) if os.path.dirname(path) else None
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def write_bytes(path, data):
    if os.path.dirname(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)


def _skip_comment(src, i):
    """i 指向 '/'：若为 // 或 /* */ 注释返回注释结束后的下标，否则返回 None。"""
    n = len(src)
    if i + 1 >= n:
        return None
    nxt = src[i + 1]
    if nxt == '/':
        j = src.find('\n', i + 2)
        return n if j < 0 else j + 1
    if nxt == '*':
        j = src.find('*/', i + 2)
        return n if j < 0 else j + 2
    return None


def _scan_quoted(src, i, emit):
    """i 指向起始引号；产出字符串内容字符，返回结束后下标。

    与旧 LIT_RE 口径一致：引号宽松配对、不因换行截断，保持既有字符清单稳定。
    """
    quote = src[i]
    n = len(src)
    i += 1
    while i < n:
        ch = src[i]
        if ch == '\\':
            if i + 1 < n:
                emit(src[i + 1])
            i += 2
            continue
        if ch == quote:
            return i + 1
        emit(ch)
        i += 1
    return n


def _scan_template_expr(src, i, emit):
    """i 指向 ${ 之后；扫描表达式到配对的 }（支持嵌套字符串/模板/花括号/注释），返回 } 后的下标。"""
    n = len(src)
    depth = 0
    while i < n:
        ch = src[i]
        if ch == '/':
            j = _skip_comment(src, i)
            if j is not None:
                i = j
                continue
        if ch == "'" or ch == '"':
            i = _scan_quoted(src, i, emit)
            continue
        if ch == '`':
            i = _scan_template(src, i, emit)
            continue
        if ch == '{':
            depth += 1
        elif ch == '}':
            if depth == 0:
                return i + 1
            depth -= 1
        i += 1
    return n


def _scan_template(src, i, emit):
    """i 指向起始反引号；产出静态文本段并递归扫描 ${…} 表达式，返回结束后下标。"""
    n = len(src)
    i += 1
    while i < n:
        ch = src[i]
        if ch == '\\':
            if i + 1 < n:
                emit(src[i + 1])
            i += 2
            continue
        if ch == '`':
            return i + 1
        if ch == '$' and i + 1 < n and src[i + 1] == '{':
            i = _scan_template_expr(src, i + 2, emit)
            continue
        emit(ch)
        i += 1
    return n


def scan_literals(src, emit):
    """按 JS 词法扫描源码，把字符串/模板字面量的静态字符逐个交给 emit(ch)。

    处理单/双引号字符串（含反斜杠转义）、模板字面量 `…` 及其 `${…}` 表达式递归，
    跳过 // 与 /* */ 注释（旧单层正则无法解析嵌套模板，会漏抽内层字面量字符）。
    """
    n = len(src)
    i = 0
    while i < n:
        ch = src[i]
        if ch == '/':
            j = _skip_comment(src, i)
            if j is not None:
                i = j
                continue
        if ch == "'" or ch == '"':
            i = _scan_quoted(src, i, emit)
            continue
        if ch == '`':
            i = _scan_template(src, i, emit)
            continue
        i += 1


def extract_chars(root=ROOT):
    """扫描界面字面量，不将生成的字形数据和非界面曲目元数据纳入字库。"""
    files = [os.path.join(root, 'demo', 'index.html')]
    for p in sorted(glob.glob(os.path.join(root, 'demo', 'js', '*.js'))):
        if os.path.basename(p) in ('glyphs.js', 'music-manifest.js'):
            continue
        files.append(p)
    found = set()

    def emit(ch):
        if ch == '\u3000' or ch in SYM_SET:
            return
        if GLYPH_RANGE_RE.match(ch):
            found.add(ch)

    for p in files:
        if not os.path.isfile(p):
            continue
        scan_literals(read_text(p), emit)
    return sorted(found, key=ord)


def render_chars_txt(chars):
    lines = [
        '# 来源: demo/index.html, demo/js/*.js（不含 glyphs.js、music-manifest.js）',
        '# 字体: Noto Serif CJK Bold（SC, TTC index 2）· SIL OFL 1.1',
        '# 计数: %d 字 + %d 数字 + %d 符号' % (len(chars), len(DIGITS), len(SYM)),
    ]
    lines.extend(chars)
    return ('\n'.join(lines) + '\n').encode('utf-8')


def load_fonttools():
    try:
        from fontTools.ttLib import TTFont
        from fontTools.pens.basePen import BasePen
    except ImportError:
        sys.stderr.write('glyphs-build: 缺少 fontTools，请先执行: python3 -m pip install fonttools\n')
        sys.exit(2)
    return TTFont, BasePen


def serialize_rel(ops):
    """绝对 256 单位轮廓 ops -> 纯相对命令紧凑字符串（m/l/h/v/c/q/z）。"""
    out = []
    cur = [0, 0]
    start = [0, 0]
    last_cmd = None
    last_num = False

    def cmd(c):
        nonlocal last_cmd, last_num
        out.append(c)
        last_cmd = c
        last_num = False

    def num(n):
        nonlocal last_num
        s = str(n)
        if last_num and not s.startswith('-'):
            out.append(' ')
        out.append(s)
        last_num = True

    for c, pts in ops:
        if c == 'm':
            p = pts[0]
            dx, dy = p[0] - cur[0], p[1] - cur[1]
            cmd('m')
            num(dx)
            num(dy)
            cur = [p[0], p[1]]
            start = [p[0], p[1]]
        elif c == 'l':
            p = pts[0]
            dx, dy = p[0] - cur[0], p[1] - cur[1]
            if dx == 0 and dy == 0:
                continue
            line = 'h' if dy == 0 else 'v' if dx == 0 else 'l'
            # SVG 中 m 后续坐标对为隐式 l，水平/垂直线不必编码零分量。
            if line != last_cmd and not (last_cmd == 'm' and line == 'l'):
                cmd(line)
            if line != 'v':
                num(dx)
            if line != 'h':
                num(dy)
            cur = [p[0], p[1]]
        elif c == 'c':
            a, b, p = pts
            d = [a[0] - cur[0], a[1] - cur[1], b[0] - cur[0], b[1] - cur[1],
                 p[0] - cur[0], p[1] - cur[1]]
            if d == [0, 0, 0, 0, 0, 0]:
                continue
            if last_cmd != 'c':
                cmd('c')
            for n in d:
                num(n)
            cur = [p[0], p[1]]
        elif c == 'q':
            a, p = pts
            d = [a[0] - cur[0], a[1] - cur[1], p[0] - cur[0], p[1] - cur[1]]
            if d == [0, 0, 0, 0]:
                continue
            if last_cmd != 'q':
                cmd('q')
            for n in d:
                num(n)
            cur = [p[0], p[1]]
        elif c == 'z':
            out.append('z')
            last_cmd = 'z'
            last_num = False
            cur = [start[0], start[1]]
    return ''.join(out)


def fmt1(v):
    s = '%.1f' % v
    if s == '-0.0':
        s = '0.0'
    return s


def field_path(ops, adv, size, y):
    """256 单位绝对轮廓 -> 本地 px 绝对 path（M/L/C/Q/Z，1 位小数；不乘 1.45）。"""
    parts = []
    half = adv / 2.0

    def px(x):
        return (x - half) * size / float(UNITS)

    def py(v):
        return y - size / 2.0 + v * size / float(UNITS)

    for c, pts in ops:
        if c == 'm':
            p = pts[0]
            parts.append('M ' + fmt1(px(p[0])) + ' ' + fmt1(py(p[1])))
        elif c == 'l':
            p = pts[0]
            parts.append('L ' + fmt1(px(p[0])) + ' ' + fmt1(py(p[1])))
        elif c == 'c':
            vals = []
            for p in pts:
                vals.append(fmt1(px(p[0])))
                vals.append(fmt1(py(p[1])))
            parts.append('C ' + ' '.join(vals))
        elif c == 'q':
            vals = []
            for p in pts:
                vals.append(fmt1(px(p[0])))
                vals.append(fmt1(py(p[1])))
            parts.append('Q ' + ' '.join(vals))
        elif c == 'z':
            parts.append('Z')
    if not parts or not parts[0].startswith('M'):
        raise BuildError('field path 必须以 M 开头')
    if parts[-1] != 'Z':
        parts.append('Z')
    return ' '.join(parts)


def build_data(font_path, index, chars):
    """读字体，生成严格 JSON 文本（不含换行）。"""
    TTFont, BasePen = load_fonttools()
    if not os.path.isfile(font_path):
        raise UsageError('字体文件不存在: ' + font_path)
    try:
        font = TTFont(font_path, fontNumber=index)
    except Exception as exc:
        raise UsageError('无法加载字体 %s (index=%s): %s' % (font_path, index, exc))

    upm = font['head'].unitsPerEm
    os2 = font['OS/2'] if 'OS/2' in font else None
    hhea = font['hhea']
    asc_font = None
    if os2 is not None:
        asc_font = getattr(os2, 'sTypoAscender', None)
    if not asc_font:
        asc_font = hhea.ascent
    asc = int(round(asc_font * UNITS / float(upm)))
    desc = UNITS - asc
    if desc < 0:
        raise BuildError('asc/desc 非法: asc=%d desc=%d' % (asc, desc))

    font_name = FONT_NAME
    try:
        nm = font['name'].getDebugName(4)
        if nm:
            font_name = nm
    except Exception:
        pass

    cmap = font.getBestCmap() or {}
    glyph_set = font.getGlyphSet()
    hmtx = font['hmtx']

    class OutlinePen(BasePen):
        __slots__ = ('upm', 'asc_font', 'ops')

        def __init__(self, glyph_set_, upm_, asc_font_):
            BasePen.__init__(self, glyph_set_)
            self.upm = upm_
            self.asc_font = asc_font_
            self.ops = []

        def _pt(self, pt):
            return (int(round(pt[0] * UNITS / float(self.upm))),
                    int(round((self.asc_font - pt[1]) * UNITS / float(self.upm))))

        def _moveTo(self, pt):
            self.ops.append(('m', [self._pt(pt)]))

        def _lineTo(self, pt):
            self.ops.append(('l', [self._pt(pt)]))

        def _curveToOne(self, p1, p2, p3):
            self.ops.append(('c', [self._pt(p1), self._pt(p2), self._pt(p3)]))

        def _qCurveToOne(self, p1, p2):
            self.ops.append(('q', [self._pt(p1), self._pt(p2)]))

        def _closePath(self):
            self.ops.append(('z', []))

        def _endPath(self):
            self.ops.append(('z', []))

    raw_by_name = {}

    def get_ops(ch):
        name = cmap.get(ord(ch))
        if not name:
            return None
        if name not in raw_by_name:
            pen = OutlinePen(glyph_set, upm, asc_font)
            glyph_set[name].draw(pen)
            adv = int(round(hmtx[name][0] * UNITS / float(upm)))
            raw_by_name[name] = (pen.ops, adv)
        return raw_by_name[name]

    chars_json = {}
    missing = []
    for ch in chars:
        got = get_ops(ch)
        if not got or not got[0]:
            missing.append(ch)
            continue
        ops, adv = got
        d = serialize_rel(ops)
        if not d.startswith('m'):
            raise BuildError('字形 %r 序列化后未以 m 开头' % ch)
        chars_json[ch] = [d, adv]
    if missing:
        raise BuildError('字体缺少字形: ' + ' '.join(missing))

    digits_json = {}
    for ch in DIGITS:
        got = get_ops(ch)
        if not got or not got[0]:
            raise BuildError('字体缺少数字字形: ' + ch)
        ops, adv = got
        digits_json[ch] = [serialize_rel(ops), adv]

    sym_json = {}
    for ch in SYM:
        d, adv = SYM_PATHS[ch]
        sym_json[ch] = [d, adv]

    field_json = {}
    for ch, size, y in FIELD:
        got = get_ops(ch)
        if not got or not got[0]:
            raise BuildError('字体缺 field 字形: ' + ch)
        ops, adv = got
        field_json['%s:%d:%d' % (ch, size, y)] = field_path(ops, adv, size, y)

    obj = {
        'v': 1,
        'font': font_name,
        'license': LICENSE_NAME,
        'units': UNITS,
        'asc': asc,
        'desc': desc,
        'chars': chars_json,
        'digits': digits_json,
        'sym': sym_json,
        'field': field_json,
    }
    try:
        font.close()
    except Exception:
        pass
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def split_region(text):
    """返回 (region_start, region_end)；标记缺失/畸形返回 None。"""
    b = text.find(BEGIN_MARK)
    if b < 0:
        return None
    e = text.find(END_MARK, b + len(BEGIN_MARK))
    if e < 0:
        return None
    b_nl = text.find('\n', b)
    if b_nl < 0 or b_nl >= e:
        return None
    e_nl = text.rfind('\n', 0, e)
    if e_nl < 0 or e_nl < b_nl:
        return None
    if text[b + len(BEGIN_MARK):b_nl].strip() != '':
        return None
    if text[e_nl + 1:e].strip() != '':
        return None
    return (b_nl + 1, e_nl + 1)


def data_region(json_text):
    return '  XY.Glyphs = ' + json_text + ';\n'


def validate_data(data, field_src, chars):
    errs = []

    def err(m):
        errs.append(m)

    if not isinstance(data, dict):
        return ['数据块不是 JSON 对象']
    for key in ('v', 'font', 'license', 'units', 'asc', 'desc', 'chars', 'digits', 'sym', 'field'):
        if key not in data:
            err('数据块缺键: ' + key)
    if data.get('v') != 1:
        err('v 必须为 1')
    if data.get('units') != UNITS:
        err('units 必须为 256')
    asc = data.get('asc')
    desc = data.get('desc')
    if not isinstance(asc, int) or isinstance(asc, bool) or not isinstance(desc, int) or isinstance(desc, bool):
        err('asc/desc 必须为整数')
    else:
        if asc + desc != UNITS:
            err('asc+desc 必须为 256 (asc=%r desc=%r)' % (asc, desc))
        if desc < 0:
            err('desc 必须 >= 0')

    tables = {}
    for name in ('chars', 'digits', 'sym'):
        t = data.get(name)
        if not isinstance(t, dict):
            err(name + ' 必须为对象')
        else:
            tables[name] = t

    if 'chars' in tables:
        keys = list(tables['chars'].keys())
        if keys != list(chars):
            got = set(keys)
            want = set(chars)
            extra = [c for c in keys if c not in want]
            lack = [c for c in chars if c not in got]
            err('chars 键集与源码提取不一致: 缺 %d 多 %d%s%s' % (
                len(lack), len(extra),
                (' 缺:' + ''.join(lack[:20])) if lack else '',
                (' 多:' + ''.join(extra[:20])) if extra else ''))
    if 'digits' in tables:
        if list(tables['digits'].keys()) != list(DIGITS):
            err('digits 键必须为 0-9 顺序')
    if 'sym' in tables:
        if len(tables['sym']) != len(SYM) or set(tables['sym'].keys()) != SYM_SET:
            err('sym 键必须恰为 ' + SYM)
        elif list(tables['sym'].keys()) != list(SYM):
            err('sym 键顺序必须为 ' + SYM)

    field = data.get('field')
    field_keys = ['%s:%d:%d' % (ch, size, y) for ch, size, y in FIELD]
    if not isinstance(field, dict):
        err('field 必须为对象')
    elif list(field.keys()) != field_keys:
        err('field 键必须恰为 ' + ', '.join(field_keys))

    if field_src is None:
        err('缺少 demo/js/field.js')
    else:
        for ch, size, y, rx in FIELD_CALL_RES:
            if not rx.search(field_src):
                err('field.js 缺少调用 glyph(%r, %d, %d)' % (ch, size, y))

    def check_pair(label, v):
        if not (isinstance(v, list) and len(v) == 2):
            err(label + ' 必须为 [d, adv]')
            return
        d, adv = v
        if not isinstance(d, str) or not d:
            err(label + ' d 必须为非空字符串')
            return
        if not D_RE.match(d):
            err(label + ' d 含非法字符')
            return
        if not d.startswith('m'):
            err(label + ' d 必须以 m 开头')
        if not isinstance(adv, int) or isinstance(adv, bool) or adv <= 0:
            err(label + ' adv 必须为正整数')

    for name in ('chars', 'digits', 'sym'):
        for k, v in tables.get(name, {}).items():
            check_pair('%s[%s]' % (name, k), v)

    if isinstance(field, dict):
        for k, v in field.items():
            if not isinstance(v, str) or not v:
                err('field[' + k + '] 必须为非空字符串')
                continue
            if not D_RE.match(v):
                err('field[' + k + '] 含非法字符')
            if not v.startswith('M') or not v.endswith('Z'):
                err('field[' + k + '] 必须以 M 开头以 Z 结尾')

    return errs


def parse_data_block(region_text):
    prefix = '  XY.Glyphs = '
    if not region_text.startswith(prefix) or not region_text.endswith(';\n'):
        raise ValueError('数据块必须为单行 "  XY.Glyphs = <JSON>;\\n"')
    body = region_text[len(prefix):-2]
    if '\n' in body:
        raise ValueError('数据块 JSON 不得包含换行')
    return json.loads(body)


def first_diff(a, b):
    n = min(len(a), len(b))
    for i in range(n):
        if a[i] != b[i]:
            return i
    return n


def cmd_build(args):
    if not args.font:
        sys.stderr.write('glyphs-build: build 模式必须显式传入 --font <TTC/OTF/TTF>\n')
        return 2
    out_path = resolve(args.out)
    chars_path = resolve(args.chars)
    font_path = resolve(args.font)

    if not os.path.isfile(out_path):
        sys.stderr.write('glyphs-build: 输出文件不存在（需先手写运行时骨架与标记）: %s\n' % out_path)
        return 2
    src = read_text(out_path)
    region = split_region(src)
    if region is None:
        sys.stderr.write('glyphs-build: %s 缺少 %s / %s 标记或标记畸形\n' % (out_path, BEGIN_MARK, END_MARK))
        return 2

    chars = extract_chars()
    missing_req = sorted(REQUIRED - set(chars))
    if missing_req:
        sys.stderr.write('glyphs-build: REQUIRED 字符缺失: ' + ''.join(missing_req) + '\n')
        return 1

    try:
        json_text = build_data(font_path, args.index, chars)
        data = json.loads(json_text)
    except UsageError as exc:
        sys.stderr.write('glyphs-build: %s\n' % exc)
        return 2
    except BuildError as exc:
        sys.stderr.write('glyphs-build: %s\n' % exc)
        return 1

    field_src_path = os.path.join(ROOT, 'demo', 'js', 'field.js')
    field_src = read_text(field_src_path) if os.path.isfile(field_src_path) else None
    errs = validate_data(data, field_src, chars)
    if errs:
        for e in errs:
            sys.stderr.write('glyphs-build: ' + e + '\n')
        return 1

    start, end = region
    new_src = src[:start] + data_region(json_text) + src[end:]
    write_text(out_path, new_src)
    write_bytes(chars_path, render_chars_txt(chars))

    raw = len(new_src.encode('utf-8'))
    gz = len(gzip.compress(new_src.encode('utf-8'), mtime=0))
    print('[glyph-build] OK chars=%d digits=%d sym=%d field=%d asc=%d desc=%d raw=%d gzip=%d' % (
        len(chars), len(DIGITS), len(SYM), len(FIELD), data['asc'], data['desc'], raw, gz))
    return 0


def cmd_check(args):
    out_path = resolve(args.out)
    chars_path = resolve(args.chars)
    errors = []

    # ① 字符清单
    try:
        chars = extract_chars()
    except Exception as exc:
        sys.stderr.write('glyphs-check: 字符提取失败: %s\n' % exc)
        return 1
    missing_req = sorted(REQUIRED - set(chars))
    if missing_req:
        errors.append('REQUIRED 字符缺失: ' + ''.join(missing_req))

    expected_chars_txt = render_chars_txt(chars)
    if not os.path.isfile(chars_path):
        errors.append('缺少字符清单: ' + chars_path)
    else:
        actual_chars_txt = read_bytes(chars_path)
        if actual_chars_txt != expected_chars_txt:
            errors.append('字符清单与源码提取不一致 (期望 %d 字节 / 实际 %d 字节)' % (
                len(expected_chars_txt), len(actual_chars_txt)))

    # 读取 glyphs.js
    if not os.path.isfile(out_path):
        sys.stderr.write('glyphs-check: 缺少 %s\n' % out_path)
        return 1
    src = read_text(out_path)
    src_bytes = src.encode('utf-8')
    region = split_region(src)
    region_text = None
    data = None
    json_text = None
    if region is None:
        errors.append('glyphs.js 缺少 @glyph-data 标记或标记畸形')
    else:
        region_text = src[region[0]:region[1]]
        try:
            json_text = region_text[len('  XY.Glyphs = '):-2] if region_text.startswith('  XY.Glyphs = ') and region_text.endswith(';\n') else None
            if json_text is None:
                raise ValueError('数据块必须为单行 "  XY.Glyphs = <JSON>;\\n"')
            data = json.loads(json_text)
        except Exception as exc:
            errors.append('数据块 JSON 解析失败: %s' % exc)
            data = None

    field_src_path = os.path.join(ROOT, 'demo', 'js', 'field.js')
    field_src = read_text(field_src_path) if os.path.isfile(field_src_path) else None

    # ②③ 结构与合法字符/adv/field
    if data is not None:
        errors.extend(validate_data(data, field_src, chars))

    # ④ 禁用片段
    for bad in ('<text', 'fillText', 'strokeText', '<use', 'http'):
        if bad in src:
            errors.append('glyphs.js 含禁用片段: ' + bad)

    # ⑤ 体积
    raw = len(src_bytes)
    gz = len(gzip.compress(src_bytes, mtime=0))
    if raw > RAW_LIMIT:
        errors.append('raw 超预算: %d > %d' % (raw, RAW_LIMIT))
    if gz > GZIP_LIMIT:
        errors.append('gzip 超预算: %d > %d' % (gz, GZIP_LIMIT))

    # ⑥ --font 逐字节幂等
    if args.font:
        font_path = resolve(args.font)
        if not os.path.isfile(font_path):
            sys.stderr.write('glyphs-check: 字体文件不存在: %s\n' % font_path)
            return 2
        try:
            rebuilt_json = build_data(font_path, args.index, chars)
        except UsageError as exc:
            sys.stderr.write('glyphs-check: %s\n' % exc)
            return 2
        except BuildError as exc:
            errors.append('重建数据失败: %s' % exc)
        else:
            expected_region = data_region(rebuilt_json)
            if region_text is None or region_text != expected_region:
                actual = region_text or ''
                if actual == '':
                    msg = '标记区缺失，无法比对'
                else:
                    i = first_diff(actual, expected_region)
                    msg = '重建数据块与文件不逐字节一致 (期望 %d 字节 / 实际 %d 字节，首个差异偏移 %d)' % (
                        len(expected_region), len(actual), i)
                errors.append(msg)

    if errors:
        for e in errors:
            sys.stderr.write('[glyph-check] FAIL ' + e + '\n')
        return 1

    print('[glyph-check] OK chars=%d digits=%d sym=%d field=%d raw=%d gzip=%d' % (
        len(chars), len(DIGITS), len(SYM), len(FIELD), raw, gz))
    return 0


def main():
    parser = argparse.ArgumentParser(description='生成 demo/js/glyphs.js 图字数据块与 tools/glyphs-chars.txt')
    parser.add_argument('--font', help='字体文件（TTC/OTF/TTF）；build 必传，--check 可选')
    parser.add_argument('--index', type=int, default=2, help='TTC 子字体索引，默认 2（SC）')
    parser.add_argument('--out', default=DEFAULT_OUT, help='glyphs.js 路径，默认 demo/js/glyphs.js')
    parser.add_argument('--chars', default=DEFAULT_CHARS, help='字符清单路径，默认 tools/glyphs-chars.txt')
    parser.add_argument('--check', action='store_true', help='只读校验（无字体不需要 fontTools）')
    args = parser.parse_args()
    if args.check:
        return cmd_check(args)
    return cmd_build(args)


if __name__ == '__main__':
    sys.exit(main())
