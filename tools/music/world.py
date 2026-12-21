#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《一路向西》万象 / 战斗 5 首古风纯音乐 BGM 离线合成脚本。

依赖只读公共库 tools/music_synth.py（古风乐器合成 + 卷积混响 + 循环折返母带）。
产物：demo/assets/music/{world,gacha,wardrobe,codex,boss}.mp3（96kbps 44100 立体声）
      tools/music/meta_world.json（元数据）
临时 wav：.tmp-check/music-wav/

用法：
  python3 tools/music/world.py             # 渲染全部 5 首 + 写 meta
  python3 tools/music/world.py --only boss # 只渲染单首（不写 meta）
"""
import argparse
import json
import os
import sys

import numpy as np  # noqa: F401
import scipy.signal as sig  # noqa: F401

TOOLS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if TOOLS_DIR not in sys.path:
    sys.path.insert(0, TOOLS_DIR)

from music_synth import *  # noqa: E402,F401,F403（乐器 / add / make_buf / finish / save_track）

MUSIC_DIR = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- helpers

def sweep(buf, notes, t0, step, rng, dur=0.55, gain0=0.30, gain1=0.48,
          pan0=0.34, pan1=0.66, bright=0.58):
    """古筝上行滑奏 / 拂弦：逐音渐强并横掠声像。"""
    n = len(notes)
    for i, m in enumerate(notes):
        k = i / max(n - 1, 1)
        note = guzheng(m, dur, rng, gain=gain0 + (gain1 - gain0) * k, bright=bright)
        add(buf, t0 + i * step, note, pan=pan0 + (pan1 - pan0) * k, gain=1.0)


def pipa_soft(midi, dur, rng, gain=1.0, lp=5200.0):
    """琵琶轻度低通：保留弹拨跳音感，压低高频瞬态避免低码率 MP3 解码过冲。"""
    x = pipa(midi, dur, rng, gain=gain)
    sos = sig.butter(2, lp / (SR / 2), output='sos')
    return sig.sosfilt(sos, x)


# ---------------------------------------------------------------- 1. world

def render_world(rng):
    """万象 · 奇宝阁：E 宫五声 [E F# G# B C#]，88 BPM，4 小节循环。"""
    bpm = 88.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.0)

    # 开场签名：编钟双响（E5 → B5）+ 磬一声，俏皮玄幻开匣
    add(buf, 0.0, bell(76, 2.6, rng, 0.58), pan=0.56, gain=0.78)
    add(buf, 0.5 * beat, bell(83, 2.0, rng, 0.44), pan=0.64, gain=0.66)
    add(buf, 1.0 * beat, qing(80, 2.4, rng, 0.34), pan=0.68, gain=0.60)

    # 琵琶主旋律：俏皮跳音动机 E-B-C#-E / F#-E-C#-B
    mel = [
        # 第 1 小节
        (0, 0.5, 76), (0.5, 0.25, 71), (0.75, 0.25, 73), (1, 0.5, 76),
        (1.5, 0.25, 78), (1.75, 0.25, 76), (2, 0.5, 73), (2.5, 0.5, 71),
        (3, 0.5, 68), (3.5, 0.5, 71),
        # 第 2 小节
        (4, 0.5, 73), (4.5, 0.25, 76), (4.75, 0.25, 78), (5, 1.0, 80),
        (6, 0.5, 78), (6.5, 0.5, 76), (7, 1.0, 73),
        # 第 3 小节
        (8, 0.5, 71), (8.5, 0.25, 73), (8.75, 0.25, 76), (9, 1.0, 78),
        (10, 0.5, 76), (10.5, 0.5, 73), (11, 0.5, 71), (11.5, 0.5, 68),
        # 第 4 小节
        (12, 0.5, 71), (12.5, 0.5, 73), (13, 0.5, 76), (13.5, 0.5, 73),
        (14, 1.0, 71), (15, 1.0, 76),
    ]
    for (b, d, m) in mel:
        note = pipa_soft(m, max(d * beat * 1.15, 0.30), rng, gain=0.56)
        add(buf, b * beat, note, pan=0.40, gain=1.0)

    # 琵琶轮指加花（两处短促密奏）
    for (b0, m) in ((5.25, 80), (9.25, 78)):
        for i in range(4):
            add(buf, (b0 + i * 0.16) * beat, pipa_soft(m, 0.16, rng, gain=0.22), pan=0.52, gain=0.90)

    # 琵琶跳音伴奏（低音区 oom-pah 弹性律动）
    for bar in range(bars):
        base = bar * 4 * beat
        add(buf, base, pipa(52, 0.34, rng, 0.28), pan=0.64, gain=0.85)
        for i, m in enumerate((52, 59, 64, 59)):
            add(buf, base + (i + 0.5) * beat, pipa(m, 0.28, rng, 0.32), pan=0.68, gain=0.90)

    # 笛小句（第 2 小节长音对位 + 第 4 小节回旋小句）
    add(buf, 7.0 * beat, flute(80, 0.80 * beat + 0.25, rng, gain=0.30, breath=0.08),
        pan=0.60, gain=1.0)
    for (b, d, m) in ((13.5, 0.55, 78), (14.15, 0.55, 80), (14.8, 1.05, 76)):
        note = flute(m, d * beat + 0.25, rng, gain=0.34, breath=0.08)
        add(buf, b * beat, note, pan=0.62, gain=1.0)

    # 木鱼轻点（每两拍 + 小节末小滚）
    for bar in range(bars):
        base = bar * 4 * beat
        add(buf, base, muyu(540, rng, 0.22), pan=0.60, gain=0.55)
        add(buf, base + 2 * beat, muyu(520, rng, 0.16), pan=0.60, gain=0.50)
        if bar % 2 == 1:
            add(buf, base + 3.5 * beat, muyu(560, rng, 0.12), pan=0.62, gain=0.45)

    # 磬点缀（第 3 小节）
    add(buf, 8.0 * beat, qing(80, 2.2, rng, 0.30), pan=0.68, gain=1.0)

    looped = finish(buf, loop_sec, rng, wet=0.24, rev_dur=1.9, rev_decay=3.2,
                    rev_lp=5000.0, peak=0.865)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 2. gacha

def render_gacha(rng):
    """寻宝 · 乾坤袋：D 宫五声 [D E F# A B]，92 BPM，4 小节循环。"""
    bpm = 92.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.0)

    # 开场签名：编钟三连击 D5 - F#5 - A5（开袋的神秘问句）
    for i, (off, m, g) in enumerate(((0.0, 74, 0.62), (0.5, 78, 0.52), (1.0, 81, 0.60))):
        add(buf, off * beat, bell(m, 3.0, rng, g), pan=0.44 + 0.06 * i, gain=1.0)

    # 古筝上行滑奏 D4 → B5（10 音十六分），期待感拉升
    gliss = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83]
    sweep(buf, gliss, 1.25 * beat, 0.25 * beat, rng, dur=0.55, gain0=0.30, gain1=0.46,
          pan0=0.34, pan1=0.66, bright=0.62)

    # 古筝主旋律（悬疑上扬，收束回 D）
    mel = [
        (4, 0.5, 66), (4.5, 0.5, 69), (5, 0.5, 71), (5.5, 1.0, 74),
        (6.5, 0.5, 71), (7, 1.0, 69),
        (8, 0.5, 71), (8.5, 0.5, 74), (9, 0.5, 76), (9.5, 1.0, 78),
        (10.5, 0.5, 76), (11, 0.5, 74), (11.5, 0.5, 71),
        (12, 0.5, 69), (12.5, 0.5, 71), (13, 0.5, 74), (13.5, 0.5, 76),
        (14, 0.5, 78), (14.5, 0.5, 81), (15, 0.5, 78), (15.5, 0.5, 74),
    ]
    for (b, d, m) in mel:
        note = guzheng(m, max(d * beat * 1.5, 0.55), rng, gain=0.52, bright=0.62)
        add(buf, b * beat, note, pan=0.46, gain=1.0)

    # 古筝低音根音（D3 / A3 托底）
    for (b, m) in ((0.5, 50), (4, 50), (8, 50), (12, 50), (14, 57)):
        add(buf, b * beat, guzheng(m, 1.7, rng, gain=0.40, bright=0.50), pan=0.54, gain=1.0)

    # 堂鼓推进（每小节切分脉冲 + 第 4 小节十六分滚奏渐强）
    for bar in range(bars):
        base = bar * 4 * beat
        add(buf, base, drum(124, 50, 0.36, rng, 1.0, 0.30), pan=0.50, gain=0.34)
        add(buf, base + 2.0 * beat, drum(124, 48, 0.38, rng, 1.0, 0.32), pan=0.50, gain=0.44)
        add(buf, base + 2.5 * beat, drum(130, 54, 0.30, rng, 1.0, 0.28), pan=0.54, gain=0.30)
        add(buf, base + 3.5 * beat, drum(124, 48, 0.34, rng, 1.0, 0.30), pan=0.50, gain=0.38)
    for i in range(8):
        t = (14.0 + i * 0.25) * beat
        g = 0.16 + 0.42 * (i / 7.0)
        add(buf, t, drum(130, 56, 0.26, rng, 1.0, 0.30), pan=0.50 + 0.04 * (i % 2), gain=g)

    # 磬与高铃点缀（星屑般闪烁）
    add(buf, 4.0 * beat, qing(81, 2.6, rng, 0.40), pan=0.66, gain=1.0)
    add(buf, 12.0 * beat, qing(78, 2.4, rng, 0.34), pan=0.64, gain=1.0)
    for (b, m, g) in ((6.0, 86, 0.24), (10.0, 86, 0.22), (10.5, 83, 0.16), (14.0, 90, 0.24)):
        add(buf, b * beat, bell(m, 1.3, rng, g), pan=0.72, gain=1.0)

    looped = finish(buf, loop_sec, rng, wet=0.28, rev_dur=2.0, rev_decay=3.0,
                    rev_lp=5000.0, peak=0.87)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 3. wardrobe

def render_wardrobe(rng):
    """时装 · 织女云裳：G 宫五声 [G A B D E]，76 BPM，4 小节循环。"""
    bpm = 76.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.5)

    # 开场签名：古筝拂弦分解 G3 → D4 → G4 → B4 → D5 → E5 → G5 → A5 → B5
    sweep_start = [55, 62, 67, 71, 74, 76, 79, 81, 83]
    sweep(buf, sweep_start, 0.0, 0.125 * beat, rng, dur=0.72, gain0=0.32, gain1=0.44,
          pan0=0.34, pan1=0.66, bright=0.60)

    # 古筝分解和弦伴奏（八分，G - Em - D - G）
    chords = [
        [55, 62, 67, 71, 74, 71, 67, 62],
        [52, 59, 64, 67, 71, 67, 64, 59],
        [50, 57, 62, 64, 69, 64, 62, 57],
        [55, 62, 67, 71, 74, 71, 67, 62],
    ]
    for bar in range(bars):
        start_i = 2 if bar == 0 else 0   # 第 1 小节前两拍让位给拂弦
        for i in range(start_i, 8):
            m = chords[bar][i]
            t = bar * 4 * beat + i * 0.5 * beat
            pan = 0.42 if i % 2 == 0 else 0.60
            add(buf, t, guzheng(m, 0.60, rng, 0.22, bright=0.52), pan=pan, gain=1.0)

    # 箫长句（云纱般绵长）
    xiao = [
        (2.0, 2.0, 74),
        (4.0, 1.5, 76), (5.5, 0.5, 79), (6.0, 1.5, 76), (7.5, 0.5, 74),
        (8.0, 1.5, 79), (9.5, 0.5, 76), (10.0, 1.0, 74), (11.0, 1.0, 71),
        (12.0, 1.5, 74), (13.5, 0.5, 71), (14.0, 2.2, 67),
    ]
    for (b, d, m) in xiao:
        note = flute(m, d * beat + 0.30, rng, gain=0.40, vib=4.6, vib_depth=0.007, breath=0.12)
        add(buf, b * beat, note, pan=0.56, gain=1.0)

    # 磬（轻点两处）
    add(buf, 4.0 * beat, qing(79, 2.8, rng, 0.36), pan=0.70, gain=1.0)
    add(buf, 12.0 * beat, qing(74, 2.6, rng, 0.30), pan=0.68, gain=1.0)

    looped = finish(buf, loop_sec, rng, wet=0.25, rev_dur=2.2, rev_decay=3.0,
                    rev_lp=4600.0, peak=0.87)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 4. codex

def render_codex(rng):
    """西游图鉴：C 宫五声 [C D E G A]，68 BPM，4 小节循环。"""
    bpm = 68.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.5)

    # 开场签名：编钟低沉一击（C4）+ 古琴散音 C 起句
    add(buf, 0.0, bell(60, 3.4, rng, 0.52), pan=0.52, gain=0.82)

    # 古琴主奏（沉稳书卷气，散音起句 C-D-E）
    mel = [
        (0, 1.5, 60), (1.5, 0.5, 62), (2.0, 1.0, 64), (3.0, 1.0, 60),
        (4, 2.0, 67), (6.0, 1.0, 64), (7.0, 1.0, 62),
        (8, 1.5, 64), (9.5, 0.5, 67), (10.0, 1.0, 69), (11.0, 1.0, 72),
        (12, 1.5, 69), (13.5, 0.5, 67), (14.0, 2.0, 60),
    ]
    for (b, d, m) in mel:
        note = guqin(m, d * beat * 1.5 + 0.6, rng, gain=0.64)
        add(buf, b * beat + 0.06, note, pan=0.44, gain=1.0)

    # 古琴低音根音（C - G - A - C）
    for (b, m) in ((0, 48), (4, 43), (8, 45), (12, 48)):
        add(buf, b * beat, guqin(m, 3.0, rng, gain=0.40), pan=0.52, gain=1.0)

    # 箫（第 2-4 小节高八度对句）
    xiao = [
        (4.0, 2.0, 76), (6.0, 1.0, 79), (7.0, 1.0, 76),
        (8.0, 1.5, 81), (9.5, 0.5, 79), (10.0, 1.0, 76), (11.0, 1.0, 74),
        (12.0, 1.5, 72), (13.5, 0.5, 74), (14.0, 2.4, 72),
    ]
    for (b, d, m) in xiao:
        note = flute(m, d * beat + 0.35, rng, gain=0.40, vib=4.2, vib_depth=0.006, breath=0.13)
        add(buf, b * beat, note, pan=0.60, gain=1.0)

    # 编钟（中段与尾段呼应）
    add(buf, 8.0 * beat, bell(67, 3.0, rng, 0.38), pan=0.56, gain=1.0)
    add(buf, 12.0 * beat, bell(64, 2.8, rng, 0.30), pan=0.50, gain=1.0)

    looped = finish(buf, loop_sec, rng, wet=0.27, rev_dur=2.4, rev_decay=2.6,
                    rev_lp=4200.0, peak=0.88)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 5. boss

def render_boss(rng):
    """妖王 / 卷末试炼：E 羽五声 [E G A B D]，132 BPM，8 小节循环。"""
    bpm = 132.0
    beat = 60.0 / bpm
    bars = 8
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.5)

    # 和声根音规划：(低音根音, 琵琶固定音型基音, 4 个五声上音)
    harm = [
        (40, 52, [64, 67, 69, 71]),  # E
        (40, 52, [64, 67, 69, 71]),  # E
        (43, 55, [67, 69, 71, 74]),  # G
        (40, 52, [64, 67, 69, 71]),  # E
        (45, 57, [69, 71, 74, 76]),  # A
        (45, 57, [69, 71, 74, 76]),  # A
        (47, 59, [71, 74, 76, 79]),  # B
        (40, 52, [64, 67, 69, 71]),  # E
    ]

    # 二胡高亢主旋律（长音带滑音，E5 - E6 冲顶）
    mel = [
        # 第 1 小节
        (0, 0.5, 76), (0.5, 0.5, 76), (1, 0.5, 79), (1.5, 0.5, 81),
        (2, 1.5, 83), (3.5, 0.5, 81),
        # 第 2 小节
        (4, 1.0, 79), (5, 0.5, 76), (5.5, 1.5, 79), (7, 1.0, 76),
        # 第 3 小节
        (8, 0.5, 76), (8.5, 0.5, 79), (9, 0.5, 81), (9.5, 0.5, 83),
        (10, 1.5, 86), (11.5, 0.5, 83),
        # 第 4 小节
        (12, 1.0, 81), (13, 0.5, 79), (13.5, 0.5, 76), (14, 2.0, 76),
        # 第 5 小节
        (16, 0.5, 81), (16.5, 0.5, 81), (17, 0.5, 83), (17.5, 0.5, 86),
        (18, 1.5, 83), (19.5, 0.5, 81),
        # 第 6 小节
        (20, 1.0, 79), (21, 0.5, 81), (21.5, 1.5, 79), (23, 1.0, 76),
        # 第 7 小节
        (24, 0.5, 79), (24.5, 0.5, 83), (25, 0.5, 81), (25.5, 0.5, 79),
        (26, 1.5, 86), (27.5, 0.5, 88),
        # 第 8 小节
        (28, 1.0, 86), (29, 0.5, 83), (29.5, 0.5, 81), (30, 2.0, 76),
    ]
    prev_m = None
    for (b, d, m) in mel:
        slide = prev_m if (prev_m is not None and d >= 1.0 and abs(prev_m - m) >= 2) else None
        note = erhu(m, d * beat + 0.10, rng, gain=0.60, slide_from=slide, slide_time=0.13,
                    vib=5.8, vib_depth=0.012)
        add(buf, b * beat, note, pan=0.42, gain=1.0)
        prev_m = m

    # 琵琶十六分固定音型（全 8 小节持续，强拍/弱拍分级）
    for bar, (_, base, tones) in enumerate(harm):
        b0 = bar * 4 * beat
        pat = [base, tones[0], base, tones[1], base, tones[2], base, tones[3],
               base, tones[1], base, tones[2], base, tones[3], base, tones[0]]
        for i, m in enumerate(pat):
            t = b0 + i * 0.25 * beat
            g = 0.40 if i % 4 == 0 else (0.30 if i % 2 == 0 else 0.24)
            add(buf, t, pipa_soft(m, 0.19, rng, g, lp=5600.0), pan=0.66, gain=1.0)

    # 低音锯齿根音（切分脉冲推进）
    bass_offs = ((0.0, 0.65, 0.46), (1.0, 0.35, 0.33), (1.5, 0.45, 0.39),
                 (2.0, 0.60, 0.44), (2.75, 0.40, 0.35), (3.5, 0.55, 0.42))
    for bar, (root, _, _) in enumerate(harm):
        b0 = bar * 4 * beat
        for off, dur_b, g in bass_offs:
            note = low_saw(root, dur_b * beat * 1.4, gain=g, cutoff=420.0, env_decay=8.0)
            add(buf, b0 + off * beat, note, pan=0.50, gain=1.0)

    # 堂鼓密集切分（重拍大鼓 + 切分中鼓）
    for bar in range(bars):
        b0 = bar * 4 * beat
        add(buf, b0 + 0.0 * beat, drum(120, 42, 0.40, rng, 1.0, 0.36), pan=0.50, gain=0.70)
        add(buf, b0 + 2.0 * beat, drum(120, 42, 0.40, rng, 1.0, 0.36), pan=0.50, gain=0.62)
        add(buf, b0 + 3.5 * beat, drum(118, 42, 0.36, rng, 1.0, 0.34), pan=0.50, gain=0.58)
        for off, g in ((0.75, 0.42), (1.5, 0.50), (2.5, 0.36), (2.75, 0.44),
                       (3.25, 0.34), (3.75, 0.42)):
            add(buf, b0 + off * beat, drum(136, 56, 0.26, rng, 1.0, 0.30), pan=0.54, gain=g)
    # 第 8 小节末十六分滚奏推向循环头
    for i in range(8):
        t = (30.0 + i * 0.25) * beat
        g = 0.24 + 0.36 * (i / 7.0)
        add(buf, t, drum(134, 54, 0.24, rng, 1.0, 0.30), pan=0.50 + 0.04 * (i % 2), gain=g)

    # 梆子（高频切分板响）
    for bar in range(bars):
        b0 = bar * 4 * beat
        for off, g in ((1.0, 0.52), (1.5, 0.42), (2.25, 0.36), (3.0, 0.52), (3.75, 0.44)):
            add(buf, b0 + off * beat, bangzi(rng, 1780, 0.3), pan=0.62, gain=g)

    # 木鱼（前半拍点、后半十六分加密）
    for bar in range(bars):
        b0 = bar * 4 * beat
        if bar < 4:
            for off in (0.5, 1.5, 2.5, 3.5):
                add(buf, b0 + off * beat, muyu(610, rng, 0.13), pan=0.66, gain=0.42)
        else:
            for i in range(16):
                add(buf, b0 + i * 0.25 * beat, muyu(630, rng, 0.10), pan=0.66, gain=0.38)

    # 大锣（头、中、尾三击）
    add(buf, 0.0, gong(82, 2.8, rng, 0.60), pan=0.50, gain=0.72)
    add(buf, 16 * beat, gong(88, 2.2, rng, 0.42), pan=0.52, gain=0.62)
    add(buf, 28 * beat, gong(84, 2.6, rng, 0.52), pan=0.48, gain=0.68)

    looped = finish(buf, loop_sec, rng, wet=0.11, rev_dur=1.5, rev_decay=4.2,
                    rev_lp=5200.0, peak=0.87)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- meta / main

TRACKS = [
    ('world', render_world, 20261501, {
        'title': '万象 · 奇宝阁',
        'page': '万象',
        'mode': 'E 宫五声',
        'bars': 4,
        'instruments': ['琵琶', '编钟', '磬', '笛', '木鱼'],
        'signature': '编钟双响 E5→B5 接琵琶俏皮跳音 E-B-C#-E，磬声一亮，奇宝琳琅的玄幻开匣感',
        'desc': '奇宝琳琅的奇宝阁，琵琶跳音与轮指、编钟磬声、笛小句和木鱼轻点，俏皮而玄幻。',
    }),
    ('gacha', render_gacha, 20261502, {
        'title': '寻宝 · 乾坤袋',
        'page': '寻宝',
        'mode': 'D 宫五声',
        'bars': 4,
        'instruments': ['编钟', '古筝', '堂鼓', '磬', '铃'],
        'signature': '编钟三连击 D5-F#5-A5 上行问句，紧接古筝 D4→B5 快速上行滑奏，悬念与期待',
        'desc': '乾坤袋开袋刹那的悬念与期待，古筝滑奏与堂鼓滚奏层层推进，铃磬闪烁。',
    }),
    ('wardrobe', render_wardrobe, 20261503, {
        'title': '时装 · 织女云裳',
        'page': '时装',
        'mode': 'G 宫五声',
        'bars': 4,
        'instruments': ['古筝', '箫', '磬'],
        'signature': '古筝拂弦上行分解 G3→B5（G-D-G-B-D-E-G-A-B）如云纱舒展，箫声随后长句飘入',
        'desc': '织女云裳，轻柔明亮，古筝分解和弦与箫声长句如云纱飘逸。',
    }),
    ('codex', render_codex, 20261504, {
        'title': '西游图鉴',
        'page': '图鉴',
        'mode': 'C 宫五声',
        'bars': 4,
        'instruments': ['古琴', '编钟', '箫'],
        'signature': '编钟低沉一击 C4 后古琴散音 C-D-E 起句，书卷翻开的沉静肃穆',
        'desc': '书卷史话的典雅肃穆，古琴主奏、编钟与箫相和，沉稳悠长。',
    }),
    ('boss', render_boss, 20261505, {
        'title': '妖王 · 卷末试炼',
        'page': '妖王 / 卷末试炼 / 副本战斗',
        'mode': 'E 羽五声',
        'bars': 8,
        'instruments': ['二胡', '琵琶', '堂鼓', '梆子', '木鱼', '大锣', '低音锯齿'],
        'signature': '大锣开场 + 二胡高亢 E-G-A-B 冲顶，132 BPM 十六分琵琶与密集堂鼓切分压境',
        'desc': '妖王压境，二胡高亢滑音、十六分琵琶固定音型、密集堂鼓切分与低音根音层层压迫。',
    }),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    args = ap.parse_args()

    meta_tracks = []
    total_bytes = 0
    for tid, fn, seed, meta in TRACKS:
        if args.only and args.only != tid:
            continue
        rng = np.random.default_rng(seed)
        looped, loop_sec, bpm = fn(rng)
        info = save_track(tid, looped, loop_sec)
        total_bytes += info['bytes']
        m = {
            'id': tid,
            'title': meta['title'],
            'page': meta['page'],
            'bpm': int(round(bpm)),
            'mode': meta['mode'],
            'loopSec': round(loop_sec, 2),
            'bars': meta['bars'],
            'instruments': meta['instruments'],
            'signature': meta['signature'],
            'desc': meta['desc'],
        }
        meta_tracks.append(m)
        print(f"  -> {tid}: bpm={m['bpm']} mode={m['mode']} bars={m['bars']} "
              f"loopSec={m['loopSec']} size={info['bytes'] // 1024}KB")

    if not args.only:
        out = os.path.join(MUSIC_DIR, 'meta_world.json')
        with open(out, 'w', encoding='utf-8') as f:
            json.dump({'group': 'world', 'tracks': meta_tracks}, f, ensure_ascii=False, indent=2)
            f.write('\n')
        print(f'total mp3: {total_bytes} bytes = {total_bytes / 1024.0:.1f} KB -> {out}')


if __name__ == '__main__':
    main()
