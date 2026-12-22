#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""brand-build.py — 由 app/assets/logo.png 生成 demo/assets/brand/logo.webp 并做只读校验。

用法：
  python3 tools/brand-build.py                                  # 构建 + 自动校验
  python3 tools/brand-build.py --check                          # 只读校验，不写任何文件
  python3 tools/brand-build.py --source PATH --out PATH --size 384 --quality 80 --method 6
  python3 tools/brand-build.py --check --out /tmp/x.webp

退出码：0 OK；1 校验/构建失败；2 用法或环境错误（缺 Pillow、缺源图、参数非法）。
依赖：仅 Pillow（延迟 import）；无网络、无其他第三方依赖。
"""
import argparse
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DEFAULT_SOURCE = 'app/assets/logo.png'
DEFAULT_OUT = 'demo/assets/brand/logo.webp'
DEFAULT_SIZE = 384
DEFAULT_QUALITY = 80
DEFAULT_METHOD = 6

SRC_EXPECT_SIZE = (1024, 1024)
OUT_EXPECT_SIZE = (384, 384)
BYTES_MIN = 15000
BYTES_MAX = 40000
CORNER_ALPHA_MAX = 8
CENTER_SIZE = 32
CENTER_ALPHA_MIN = 250.0
SAME_SOURCE_MAD_MAX = 8.0


def resolve(path):
    path = os.path.expanduser(path)
    if os.path.isabs(path):
        return path
    return os.path.join(ROOT, path)


def display_path(path):
    """仓库内路径显示为相对 ROOT 的 POSIX 形式，仓库外保持原样。"""
    try:
        rel = os.path.relpath(path, ROOT)
    except ValueError:
        return path
    if rel == '..' or rel.startswith('..' + os.sep):
        return path
    return rel.replace(os.sep, '/')


def load_pillow():
    try:
        from PIL import Image
    except ImportError:
        sys.stderr.write('brand-build: 缺少 Pillow，请先执行: python3 -m pip install pillow\n')
        sys.exit(2)
    return Image


def validate_args(args):
    if args.size <= 0:
        sys.stderr.write('brand-build: 参数非法 --size=%d（必须为正整数）\n' % args.size)
        return 2
    if not (0 <= args.quality <= 100):
        sys.stderr.write('brand-build: 参数非法 --quality=%d（必须在 0..100）\n' % args.quality)
        return 2
    if not (0 <= args.method <= 6):
        sys.stderr.write('brand-build: 参数非法 --method=%d（必须在 0..6）\n' % args.method)
        return 2
    return 0


def cmd_build(args):
    Image = load_pillow()
    src_path = resolve(args.source)
    out_path = resolve(args.out)

    if not os.path.isfile(src_path):
        sys.stderr.write('brand-build: 源图不存在: %s\n' % display_path(src_path))
        return 2

    try:
        with Image.open(src_path) as im:
            if im.size != SRC_EXPECT_SIZE:
                sys.stderr.write('[brand-build] FAIL 源图尺寸 %dx%d != %dx%d: %s\n' % (
                    im.size[0], im.size[1],
                    SRC_EXPECT_SIZE[0], SRC_EXPECT_SIZE[1],
                    display_path(src_path)))
                return 1
            canvas = im.convert('RGBA').resize((args.size, args.size), Image.LANCZOS)
    except OSError as exc:
        sys.stderr.write('[brand-build] FAIL 源图不可读: %s (%s)\n' % (display_path(src_path), exc))
        return 1

    out_dir = os.path.dirname(out_path)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    canvas.save(out_path, 'WEBP', quality=args.quality, method=args.method)

    size_bytes = os.path.getsize(out_path)
    print('[brand-build] OK out=%s size=%dx%d bytes=%d' % (
        display_path(out_path), args.size, args.size, size_bytes))
    return cmd_check(args)


def cmd_check(args):
    Image = load_pillow()
    out_path = resolve(args.out)
    src_path = resolve(args.source)
    errors = []

    # ① 输出文件存在可读
    if not os.path.isfile(out_path):
        sys.stderr.write('[brand-check] FAIL 输出文件不存在: %s\n' % display_path(out_path))
        return 1
    try:
        with open(out_path, 'rb') as f:
            data = f.read()
    except OSError as exc:
        sys.stderr.write('[brand-check] FAIL 输出文件不可读: %s (%s)\n' % (display_path(out_path), exc))
        return 1

    # ② RIFF/WEBP 文件头
    if data[0:4] != b'RIFF' or data[8:12] != b'WEBP':
        errors.append('文件头非 RIFF/WEBP (offset0=%r offset8=%r)' % (data[0:4], data[8:12]))

    # ③ 体积验收窗
    nbytes = len(data)
    if not (BYTES_MIN <= nbytes <= BYTES_MAX):
        errors.append('体积超出验收窗: %d 不在 [%d, %d]' % (nbytes, BYTES_MIN, BYTES_MAX))

    # ④ Pillow 元信息；⑤ 透明圆角与中心不透明（像素在主容器内读取，避免关闭文件后失效）
    out_rgba = None
    out_size = None
    try:
        with Image.open(out_path) as im:
            if im.format != 'WEBP':
                errors.append("Pillow format 非 'WEBP': %r" % (im.format,))
            if im.size != OUT_EXPECT_SIZE:
                errors.append('Pillow size 非 %dx%d: %r' % (
                    OUT_EXPECT_SIZE[0], OUT_EXPECT_SIZE[1], im.size))
            if im.mode != 'RGBA':
                errors.append("Pillow mode 非 'RGBA': %r" % (im.mode,))
            out_size = im.size
            out_rgba = im.convert('RGBA').copy()
    except OSError as exc:
        errors.append('输出文件无法用 Pillow 打开: %s' % exc)

    if out_rgba is not None and out_size == OUT_EXPECT_SIZE:
        w, h = OUT_EXPECT_SIZE
        corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
        bad_corners = []
        for pt in corners:
            alpha = out_rgba.getpixel(pt)[3]
            if alpha > CORNER_ALPHA_MAX:
                bad_corners.append('(%d,%d)=%d' % (pt[0], pt[1], alpha))
        if bad_corners:
            errors.append('四角未透明 (alpha > %d): %s' % (CORNER_ALPHA_MAX, ' '.join(bad_corners)))

        alpha_ch = out_rgba.split()[3]
        c0 = (w - CENTER_SIZE) // 2
        c1 = c0 + CENTER_SIZE
        center_bytes = alpha_ch.crop((c0, c0, c1, c1)).tobytes()
        center_mean = sum(center_bytes) / float(len(center_bytes))
        if center_mean < CENTER_ALPHA_MIN:
            errors.append('中心 %dx%d alpha 均值 %.2f < %.0f' % (
                CENTER_SIZE, CENTER_SIZE, center_mean, CENTER_ALPHA_MIN))

    # ⑥ 同源 / 不裁切：源图 1024x1024，LANCZOS 缩至 384 后与输出逐像素 RGBA 平均绝对差
    if not os.path.isfile(src_path):
        errors.append('源图不存在: %s' % display_path(src_path))
    else:
        try:
            with Image.open(src_path) as sim:
                if sim.size != SRC_EXPECT_SIZE:
                    errors.append('源图尺寸非 %dx%d: %r' % (
                        SRC_EXPECT_SIZE[0], SRC_EXPECT_SIZE[1], sim.size))
                elif out_rgba is not None and out_size == OUT_EXPECT_SIZE:
                    expected = sim.convert('RGBA').resize(OUT_EXPECT_SIZE, Image.LANCZOS)
                    pa = expected.tobytes()
                    pb = out_rgba.tobytes()
                    diff = sum(abs(a - b) for a, b in zip(pa, pb))
                    mad = diff / float(len(pa)) if pa else 0.0
                    if mad > SAME_SOURCE_MAD_MAX:
                        errors.append('同源平均绝对差 %.3f > %.1f' % (mad, SAME_SOURCE_MAD_MAX))
        except OSError as exc:
            errors.append('源图不可读: %s (%s)' % (display_path(src_path), exc))

    # ⑦ 目录纯净化（仅当 --out 为默认路径 demo/assets/brand/logo.webp）
    default_out = resolve(DEFAULT_OUT)
    if os.path.normpath(out_path) == os.path.normpath(default_out):
        brand_dir = os.path.dirname(default_out)
        if os.path.isdir(brand_dir):
            extras = sorted(name for name in os.listdir(brand_dir) if name != 'logo.webp')
            if extras:
                errors.append('demo/assets/brand/ 目录不纯净，仅允许 logo.webp，多余: ' + ', '.join(extras))
        else:
            errors.append('品牌资源目录不存在: %s' % display_path(brand_dir))

    if errors:
        for e in errors:
            sys.stderr.write('[brand-check] FAIL ' + e + '\n')
        return 1

    print('[brand-check] OK size=%dx%d bytes=%d' % (
        OUT_EXPECT_SIZE[0], OUT_EXPECT_SIZE[1], nbytes))
    return 0


def main():
    parser = argparse.ArgumentParser(description='生成 demo/assets/brand/logo.webp 并做只读校验')
    parser.add_argument('--source', default=DEFAULT_SOURCE, help='源图路径（相对仓库根或绝对路径），默认 app/assets/logo.png')
    parser.add_argument('--out', default=DEFAULT_OUT, help='输出路径（相对仓库根或绝对路径），默认 demo/assets/brand/logo.webp')
    parser.add_argument('--size', type=int, default=DEFAULT_SIZE, help='目标正方形边长，默认 384')
    parser.add_argument('--quality', type=int, default=DEFAULT_QUALITY, help='WebP quality，默认 80')
    parser.add_argument('--method', type=int, default=DEFAULT_METHOD, help='libwebp method，默认 6')
    parser.add_argument('--check', action='store_true', help='只读校验，不写任何文件')
    args = parser.parse_args()
    rc = validate_args(args)
    if rc:
        return rc
    if args.check:
        return cmd_check(args)
    return cmd_build(args)


if __name__ == '__main__':
    sys.exit(main())
