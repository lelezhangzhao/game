#!/usr/bin/env python3
"""构建 3D 按钮图标（木雕青铜）：源图 -> 抠图透明 WebP。

源图：app/assets/icons-src/wood/{name}.webp（1024 带白底母版）
输出：demo/assets/icons/{name}.webp（旧 14 枚 256x256；新 27 枚按钮图标 160x160 RGBA）
用法：python3 tools/icons-build.py [--src DIR] [--out DIR]
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
LEGACY = ['west', 'inn', 'trial', 'world', 'profile',
          'sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex',
          'map', 'bag', 'team']
NEW = ['back', 'march', 'fight', 'retry', 'revive', 'sweep', 'claim',
       'enhance', 'preset', 'compare', 'activity', 'exchange', 'check',
       'cancel', 'pause', 'speed', 'auto', 'arrow', 'wing', 'shell', 'cone',
       'cloud', 'mail', 'sound', 'vibrate', 'diag', 'rank',
       'charm', 'nocharm', 'equip', 'fate', 'artifact', 'mount', 'pet',
       'ult', 'next']
NAMES = LEGACY + NEW
SIZE = 256        # 旧图标尺寸
SMALL_SIZE = 160  # 新增按钮图标尺寸
PAD = 10          # 画布四周留白（px）
LEGACY_Q = 86
SMALL_Q = 80

# 技能十式：在用 12 枚（IDS12），构建时优先取 ink/ 子目录水墨 PNG 满幅输出；
# 休眠 28 枚精绘后可回补进 SKILL 走旧 tile 路径（见 SKILL_DORMANT），但回补不是无前提动作：
#   1) 只回补名单而不补 ink/ 母版时，`--skills` 会向 demo/assets/skills/ 一次写 40 枚，
#      且新 28 枚落到 SKILL_SIZE=128、旧 12 枚仍是 SKILL_INK_SIZE=192 → 混尺寸目录（12@192 + 28@128）。
#   2) 40 枚直接打破 tools/skill-test.js 的「demo/assets/skills 恰 12 枚 .webp」与文件名集合==IDS 断言，
#      并连带 tools/icon-test.js 的资源清单与总体积预算（<384KB）。
#      旧 tile 路径的裁切/品质口径（128/q78/crop .84）也与水墨 192/q78/crop 1.0 不一致。
#   3) 回补必须同一次改动内同步：28 枚 ink/ 水墨母版（保持单一尺寸）、demo/js/skill-icons.js 的 SI.IDS
#      与绘制映射、skill-test.js 的 IDS12/枚数断言、icon-test.js 清单与体积预算、相关 wiki 台账。
SKILL = [
    'chongxiao', 'dasheng', 'ganlu', 'hengsao', 'hushen', 'jiuchi',
    'jindou', 'juanlian', 'liusha', 'pudu', 'tianpeng', 'xingyu'
]
# 休眠名单（精绘后回补进 SKILL）：
# jinzhong, jinggu, longma, yunyu, wufang, huanhun, yinglong,
# jingang, zijin, yinyang, fanyun, zhantian, keshui, huoyan,
# renshen, bishui, bingcan, zhuangtian, bailong, posha, tunxiang,
# niuzhu, liushax, heyue, haozhu, jinxiu, changming, duantuo
SKILL_DORMANT = [
    'jinzhong', 'jinggu', 'longma', 'yunyu', 'wufang', 'huanhun', 'yinglong',
    'jingang', 'zijin', 'yinyang', 'fanyun', 'zhantian', 'keshui', 'huoyan',
    'renshen', 'bishui', 'bingcan', 'zhuangtian', 'bailong', 'posha', 'tunxiang',
    'niuzhu', 'liushax', 'heyue', 'haozhu', 'jinxiu', 'changming', 'duantuo'
]
SKILL_SIZE = 128
SKILL_Q = 78
SKILL_PAD = 6
# 水墨令符子目录与参数（A 套基线：192/q78/满幅；ink 产物字节必须恒等，故 tile/save 参数不得改动）
SKILL_INK_SUBDIR = 'ink'
SKILL_INK_SIZE = 192
SKILL_INK_Q = 78
SKILL_INK_CROP = 1.0
# 三主题构建表（run 20261223-1925-skill-theme-assets · 架构 §2-F）
#   - ink：A 水墨令符，保持 192/q78/crop=1.0 且 ladder=[] 永不降级；输出 demo/assets/skills（字节恒等）。
#   - dunhuang：B 敦煌金身，与 ink 同基线；ladder 用于单枚 >= 20000 B 时逐级降级（192/78 → 176/76 → 128/78）。
#   - glaze：C 琉璃珐琅，深底大面积渐变风险最高；同 ladder 阶梯。
# 每主题读取 app/assets/skills-src/{sub}/{name}.png → tile(size,crop) → save(quality=q,method=6)。
# 单枚预算 20000 B、每套 12 枚合计 204800 B（对齐 tools/skill-test.js 现有 A 套阈值口径）。
THEMES = {
    'ink':      dict(sub='ink',      out='demo/assets/skills',
                     size=SKILL_INK_SIZE, q=SKILL_INK_Q, crop=SKILL_INK_CROP,
                     ladder=[]),
    'dunhuang': dict(sub='dunhuang', out='demo/assets/skills-dunhuang',
                     size=SKILL_INK_SIZE, q=SKILL_INK_Q, crop=SKILL_INK_CROP,
                     ladder=[(176, 76, 1.0), (128, 78, 1.0)]),
    'glaze':    dict(sub='glaze',    out='demo/assets/skills-glaze',
                     size=SKILL_INK_SIZE, q=SKILL_INK_Q, crop=SKILL_INK_CROP,
                     ladder=[(176, 76, 1.0), (128, 78, 1.0)]),
}
SKILL_BUDGET_SINGLE = 20000
SKILL_BUDGET_SUM = 204800


def cutout(img, name, size=SIZE, pad=PAD, mark_x=0.82):
    img = img.convert('RGB')
    arr = np.asarray(img).astype(np.int16)
    mx = arr.max(axis=2)
    mn = arr.min(axis=2)
    h, w = mx.shape
    # 浅色低饱和候选背景：白底 + 偏冷灰的柔和投影（暖色纸面/高光保留）
    cand = ((mn > 195) & ((mx - mn) < 26)) | \
           ((mn > 160) & ((mx - mn) < 36) & (arr[:, :, 2] >= arr[:, :, 0]))
    # 右下角「AI生成」水印区域强制按背景处理
    cand[int(h * 0.90):, int(w * mark_x):] = True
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
    scale = (size - pad * 2) / max(cw, ch)
    nw, nh = max(1, round(cw * scale)), max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(resized, ((size - nw) // 2, (size - nh) // 2), resized)
    return canvas


def tile(img, size=SKILL_SIZE, crop=0.84):
    """技能图标：母版带环境光（非白底），居中裁 84% 去右下角 AI 水印，压成方形脏磁贴。"""
    img = img.convert('RGB')
    w, h = img.size
    cw, ch = round(w * crop), round(h * crop)
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    return img.crop((x0, y0, x0 + cw, y0 + ch)).resize((size, size), Image.Resampling.LANCZOS)


def build_skills(root, only=None):
    """按 THEMES 遍历三主题；ink 分支调用完全相同的 tile()/save() 参数保证产物字节恒等；
    单枚 >= SKILL_BUDGET_SINGLE 且主题带 ladder 时逐级降级重建；SKILL_BUDGET_SUM 为每套硬预算。
    ladder 耗尽仍超线（或 ink 意外超线）→ 只打印告警，由调用方决定退路（架构 §10）；不改 A 套阈值。"""
    for key, t in THEMES.items():
        if only and key != only:
            continue
        src_dir = root / 'app/assets/skills-src' / t['sub']
        out_dir = root / t['out']
        out_dir.mkdir(parents=True, exist_ok=True)
        total = 0
        maxb = 0
        warn = []
        for name in SKILL:
            png = src_dir / f'{name}.png'
            if not png.exists():
                raise SystemExit(f'[{key}] 缺少母版：{png}')
            dst = out_dir / f'{name}.webp'
            # 首次：与旧 --skills/ink 分支等价的 tile+save 调用（同 size、同 crop、同 q、同 method=6）
            tile(Image.open(png), t['size'], crop=t['crop']).save(
                dst, 'WEBP', quality=t['q'], method=6)
            b = dst.stat().st_size
            if b >= SKILL_BUDGET_SINGLE:
                for (sz, q, cr) in t['ladder']:
                    tile(Image.open(png), sz, crop=cr).save(
                        dst, 'WEBP', quality=q, method=6)
                    b = dst.stat().st_size
                    print(f'[{key}] {name}: ladder -> {sz}/{q}/{cr} => {b} B')
                    if b < SKILL_BUDGET_SINGLE:
                        break
                else:
                    # ladder 耗尽（或 ink ladder=[] 空循环）仍 >= 预算 → 记告警，不改 A 阈值（架构 §10 由调用方决定退路）
                    if b >= SKILL_BUDGET_SINGLE:
                        warn.append((name, b))
            total += b
            maxb = max(maxb, b)
            print(f'[{key}] {name:9s} -> {dst.relative_to(root)} ({b} B)')
        print(f'[{key}] done: {len(SKILL)} icons, sum={total} B (<= {SKILL_BUDGET_SUM}), max={maxb} B (< {SKILL_BUDGET_SINGLE})')
        if total > SKILL_BUDGET_SUM:
            print(f'[{key}] WARN: sum {total} B 超预算 {SKILL_BUDGET_SUM} B（架构 §10 退路：本轮只发已通过主题）')
        for (n, bb) in warn:
            print(f'[{key}] WARN: {n} {bb} B >= {SKILL_BUDGET_SINGLE} B 且 ladder 已耗尽')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=str(ROOT / 'app/assets/icons-src/wood'))
    ap.add_argument('--out', default=str(ROOT / 'demo/assets/icons'))
    ap.add_argument('--skills', action='store_true', help='构建三主题技能图标（ink/dunhuang/glaze）')
    ap.add_argument('--theme', default=None, choices=list(THEMES.keys()),
                    help='仅构建指定主题（默认全建，配合 --skills）')
    args = ap.parse_args()
    if args.skills:
        build_skills(ROOT, only=args.theme)
        return
    src, out, names = Path(args.src), Path(args.out), NAMES
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for name in names:
        f = src / f'{name}.webp'
        if not f.exists():
            raise SystemExit(f'缺少源图：{f}')
        if name in LEGACY:
            size, pad, mark, q = SIZE, PAD, 0.82, LEGACY_Q
        else:
            size, pad, mark, q = SMALL_SIZE, max(6, round(SMALL_SIZE * PAD / SIZE)), 0.70, SMALL_Q
        icon = cutout(Image.open(f), name, size, pad, mark)
        dst = out / f'{name}.webp'
        icon.save(dst, 'WEBP', quality=q, method=6)
        kb = dst.stat().st_size / 1024
        total += kb
        print(f'{name:9s} -> {dst.relative_to(ROOT)} ({kb:.1f} KB)')
    print(f'done: {len(names)} icons, {total:.1f} KB')


if __name__ == '__main__':
    main()
