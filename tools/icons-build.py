#!/usr/bin/env python3
"""构建 3D 按钮图标（木雕青铜）：源图 -> 抠图透明 256 WebP。

源图：app/assets/icons-src/wood/{name}.webp（1024 带白底母版）
输出：demo/assets/icons/{name}.webp（256x256 RGBA，内容居中留白）
用法：python3 tools/icons-build.py [--src DIR] [--out DIR]
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
NAMES = ['west', 'inn', 'trial', 'world', 'profile',
         'sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex',
         'map', 'bag', 'team']
SIZE = 256
PAD = 10  # 画布四周留白（px）


def cutout(img, name):
    img = img.convert('RGB')
    arr = np.asarray(img).astype(np.int16)
    mx = arr.max(axis=2)
    mn = arr.min(axis=2)
    h, w = mx.shape
    # 浅色低饱和候选背景：白底 + 偏冷灰的柔和投影（暖色纸面/高光保留）
    cand = ((mn > 195) & ((mx - mn) < 26)) | \
           ((mn > 160) & ((mx - mn) < 36) & (arr[:, :, 2] >= arr[:, :, 0]))
    # 右下角「AI生成」水印区域强制按背景处理
    cand[int(h * 0.90):, int(w * 0.82):] = True
    # 仅去除与图像边界连通的候选背景，保留物体内部亮部
    lab, _ = ndimage.label(cand)
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]])))
    border.discard(0)
    bg = np.isin(lab, list(border))
    # 去除与背景连通的蓝灰柔和投影（保留物体本体及紧贴的 1px 接触阴影）
    shadow_like = (arr[:, :, 2] >= arr[:, :, 0]) & (arr[:, :, 2] >= arr[:, :, 1] - 2) & \
                  ((mx - mn) < 42) & (mn > 55) & (mn < 244)
    core = (~bg) & ~shadow_like
    keep_edge = ndimage.binary_dilation(core, iterations=1)
    reach = ndimage.binary_propagation(bg, mask=(bg | shadow_like) & ~keep_edge,
                                       structure=np.ones((3, 3)))
    bg = bg | (reach & shadow_like & ~keep_edge)
    fg = (~bg).astype(np.uint8) * 255

    # 前景色外延到背景区，避免缩放时白底混入边缘
    rgb = np.asarray(img)
    inds = ndimage.distance_transform_edt(bg, return_distances=False, return_indices=True)
    filled = rgb[inds[0], inds[1], :]
    clean_rgb = np.where(bg[..., None], filled, rgb).astype(np.uint8)

    mask = Image.fromarray(fg, 'L')
    # 收 1px 去白边 + 轻度羽化
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    alpha = np.asarray(mask)
    bbox = Image.fromarray((alpha > 8).astype(np.uint8) * 255, 'L').getbbox()
    if bbox is None:
        raise SystemExit(f'{name}: 未找到前景')

    rgba = np.dstack([clean_rgb, alpha])
    cropped = Image.fromarray(rgba[bbox[1]:bbox[3], bbox[0]:bbox[2]], 'RGBA')
    cw, ch = cropped.size
    scale = (SIZE - PAD * 2) / max(cw, ch)
    nw, nh = max(1, round(cw * scale)), max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(resized, ((SIZE - nw) // 2, (SIZE - nh) // 2), resized)
    return canvas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=str(ROOT / 'app/assets/icons-src/wood'))
    ap.add_argument('--out', default=str(ROOT / 'demo/assets/icons'))
    args = ap.parse_args()
    src, out = Path(args.src), Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for name in NAMES:
        f = src / f'{name}.webp'
        if not f.exists():
            raise SystemExit(f'缺少源图：{f}')
        icon = cutout(Image.open(f), name)
        dst = out / f'{name}.webp'
        icon.save(dst, 'WEBP', quality=86, method=6)
        kb = dst.stat().st_size / 1024
        total += kb
        print(f'{name:9s} -> {dst.relative_to(ROOT)} ({kb:.1f} KB)')
    print(f'done: {len(NAMES)} icons, {total:.1f} KB')


if __name__ == '__main__':
    main()
