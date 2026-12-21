#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""客栈 / 日常 7 首古风纯音乐 BGM 离线渲染脚本（纯合成，无外部素材、无人声）。

每首 4 小节循环（loop_sec = 16 * beat），按拍点用 add() 写事件，
finish() 完成「混响 -> 尾音折返无缝循环 -> 软限幅母带」，save_track() 输出
demo/assets/music/<id>.mp3（96kbps / 44100 / 立体声），并写 tools/music/meta_inn.json。

用法：python3 tools/music/inn.py [--only <id>]
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from music_synth import *  # noqa: E402,F401,F403

SEED_BASE = 20261401
META_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'meta_inn.json')


# ---------------------------------------------------------------- helpers

def xiao(midi, dur, rng, gain=1.0):
    """箫：笛类加性合成，走低音区 + 大颤幅小、多气噪 + 低通，听感更空、更懒。"""
    x = flute(midi, dur, rng, gain=1.0, vib=4.0, vib_depth=0.004, breath=0.17)
    sos = sig.butter(2, 2300 / (SR / 2), output='sos')
    return sig.sosfilt(sos, x) * gain


def ling(midi, rng, gain=1.0, dur=1.4):
    """小铃：短衰减高音钟铃，用来做点缀。"""
    return bell(midi, dur, rng, gain, partials=(1.0, 2.76, 5.4),
                amps=(1.0, 0.30, 0.12), decays=(2.4, 3.6, 5.2))


def dark_pipa(midi, dur, rng, gain=1.0):
    """压暗的琵琶（低通）：石室般的异域拨弦，与《活跃》的亮琵琶拉开音色。"""
    x = pipa(midi, dur, rng, 1.0)
    sos = sig.butter(2, 2600 / (SR / 2), output='sos')
    return sig.sosfilt(sos, x) * gain


# ---------------------------------------------------------------- 1. inn

def render_inn(rng):
    """客栈大厅：G 宫五声 [G A B D E]，96 BPM，4 小节（10.0s）。
    笛子俏皮主旋律 + 琵琶跳音回答 + 木鱼/梆子杯盏节奏 + 轻堂鼓 + 古筝低音。"""
    bpm = 96.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 3.8)

    # 笛子俏皮主旋律（G5 81 83 86 88）
    flute_mel = [
        (0, 0.5, 79), (0.5, 0.5, 81), (1, 0.5, 83), (1.5, 0.5, 81), (2, 1.0, 86), (3, 0.5, 83), (3.5, 0.5, 81),
        (4, 0.5, 79), (4.5, 0.5, 81), (5, 0.5, 83), (5.5, 0.5, 86), (6, 1.0, 88), (7, 0.5, 86), (7.5, 0.5, 83),
        (8, 0.5, 83), (8.5, 0.5, 86), (9, 1.0, 83), (10, 0.5, 81), (10.5, 0.5, 79), (11, 1.0, 81),
        (12, 0.5, 74), (12.5, 0.5, 76), (13, 0.5, 79), (13.5, 0.5, 81), (14, 1.4, 79),
    ]
    for (b, d, m) in flute_mel:
        add(buf, b * beat,
            flute(m, d * beat + 0.12, rng, gain=0.50, vib=5.2, vib_depth=0.006, breath=0.07),
            pan=0.42)

    # 琵琶跳音应答（前 3 小节八分固定型，第 2/4 小节末十六分“回话”，第 4 小节让位给笛子）
    ost = [67, 74, 71, 74, 67, 76, 74, 71]  # G4 D5 B4 D5 G4 E5 D5 B4
    for bar in range(4):
        base = bar * 4 * beat
        if bar < 3:
            for i, m in enumerate(ost):
                add(buf, base + i * 0.5 * beat, pipa(m, 0.26, rng, 0.34), pan=0.68, gain=0.9)
        if bar % 2 == 1:
            for k, m in enumerate((86, 83, 81)):
                add(buf, base + (3.25 + 0.25 * k) * beat, pipa(m, 0.18, rng, 0.30), pan=0.70, gain=0.85)

    # 古筝低音（根音 / 五度）
    for bar, (r1, r2) in enumerate([(55, 62), (55, 62), (59, 62), (55, 62)]):
        base = bar * 4 * beat
        add(buf, base, guzheng(r1, 1.2, rng, gain=0.42, bright=0.50), pan=0.50)
        add(buf, base + 2 * beat, guzheng(r2, 0.9, rng, gain=0.30, bright=0.50), pan=0.50)

    # 木鱼 / 梆子：杯盏相碰的市井节奏；轻堂鼓压拍
    for bar in range(4):
        base = bar * 4 * beat
        for off, f, g in ((0.0, 600, 0.30), (0.75, 540, 0.18), (1.5, 600, 0.24),
                          (2.0, 540, 0.20), (2.75, 600, 0.22), (3.5, 540, 0.16)):
            add(buf, base + off * beat, muyu(f, rng, 1.0), pan=0.56, gain=g)
        for off, g in ((0.0, 0.42), (1.0, 0.30), (2.0, 0.34), (3.75, 0.28)):
            add(buf, base + off * beat, bangzi(rng, 1720, 0.3), pan=0.64, gain=g)
        for off, g in ((0.0, 0.42), (2.0, 0.30)):
            add(buf, base + off * beat, drum(134, 58, 0.28, rng, 1.0, 0.22), pan=0.50, gain=g)

    looped = finish(buf, loop_sec, rng, wet=0.18, rev_dur=1.6, rev_decay=3.6, rev_lp=5200.0, peak=0.87)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 2. sign

def render_sign(rng):
    """签到：C 宫五声 [C D E G A]，90 BPM，4 小节（10.667s）。
    清磬开场 + 古筝点状短句 + 笛短句 + 铃/磬点缀。"""
    bpm = 90.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 3.6)

    # 清磬开场（C6）与点缀
    add(buf, 0.0, qing(84, 2.8, rng, 0.55), pan=0.62, gain=0.85)
    add(buf, 8 * beat, qing(84, 2.2, rng, 0.30), pan=0.60, gain=0.70)
    add(buf, 12 * beat, qing(79, 2.4, rng, 0.26), pan=0.64, gain=0.65)
    # 小铃点缀
    for (b, m, g) in ((3.5, 96, 0.14), (7.5, 100, 0.12), (11.5, 96, 0.14), (15.0, 100, 0.10)):
        add(buf, b * beat, ling(m, rng, 1.0, 1.2), pan=0.72, gain=g)

    # 古筝点状短句（C 宫五声，断奏、上行下行交替）
    gz = [
        (0.5, 0.5, 72), (1.0, 0.5, 76), (1.5, 0.5, 74), (2.0, 0.5, 72), (2.5, 0.5, 69), (3.0, 1.0, 67),
        (4.0, 0.5, 69), (4.5, 0.5, 72), (5.0, 0.5, 74), (5.5, 0.5, 76), (6.0, 1.0, 79), (7.0, 0.5, 76), (7.5, 0.5, 74),
        (8.0, 0.5, 72), (8.5, 0.5, 74), (9.0, 0.5, 76), (9.5, 0.5, 74), (10.0, 0.5, 72), (10.5, 0.5, 69), (11.0, 1.0, 67),
        (12.0, 0.5, 64), (12.5, 0.5, 67), (13.0, 0.5, 69), (13.5, 0.5, 72), (14.0, 1.5, 72),
    ]
    for (b, d, m) in gz:
        add(buf, b * beat, guzheng(m, max(d * beat * 1.25, 0.36), rng, gain=0.60, bright=0.62), pan=0.44)

    # 古筝低音根音
    for (b, m, g) in ((0.0, 48, 0.40), (2.0, 55, 0.30), (4.0, 48, 0.36), (6.0, 57, 0.28),
                      (8.0, 48, 0.38), (10.0, 55, 0.30), (12.0, 50, 0.34), (14.0, 55, 0.28)):
        add(buf, b * beat, guzheng(m, 1.6, rng, gain=g, bright=0.46), pan=0.50)

    # 笛短句（清亮应答）
    fl = [(3.0, 1.0, 81), (7.0, 0.5, 81), (7.5, 0.5, 79), (11.5, 1.0, 79), (15.0, 0.9, 76)]
    for (b, d, m) in fl:
        add(buf, b * beat,
            flute(m, d * beat + 0.10, rng, gain=0.40, vib=5.0, vib_depth=0.005, breath=0.09),
            pan=0.62)

    looped = finish(buf, loop_sec, rng, wet=0.24, rev_dur=2.0, rev_decay=3.0, rev_lp=5600.0, peak=0.80)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 3. activity

def render_activity(rng):
    """活跃：F 宫五声 [F G A C D]，100 BPM，4 小节（9.6s）。
    琵琶主奏跳音 + 笛应答 + 梆子 + 轻堂鼓；节奏明快但不过吵。"""
    bpm = 100.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 3.6)

    # 琵琶主奏跳音旋律（F 宫五声：65 67 69 72 74 | 77 79 81 84 86）
    pipa_mel = [
        (0.0, 0.25, 65), (0.25, 0.25, 67), (0.5, 0.25, 69), (0.75, 0.25, 72),
        (1.0, 0.5, 74), (1.5, 0.5, 72), (2.0, 0.5, 74), (2.5, 0.5, 77),
        (3.0, 0.5, 79), (3.5, 0.5, 77),
        (4.0, 0.5, 74), (4.5, 0.5, 72), (5.0, 0.5, 69), (5.5, 0.5, 72), (6.0, 1.0, 74),
        (8.0, 0.25, 77), (8.25, 0.25, 79), (8.5, 0.25, 81), (8.75, 0.25, 84),
        (9.0, 0.5, 81), (9.5, 0.5, 79), (10.0, 0.5, 77), (10.5, 0.5, 79), (11.0, 1.0, 81),
        (12.0, 0.5, 79), (12.5, 0.5, 77), (13.0, 0.5, 74), (13.5, 0.5, 72),
        (14.0, 0.5, 74), (14.5, 0.5, 72), (15.0, 1.0, 65),
    ]
    for (b, d, m) in pipa_mel:
        add(buf, b * beat, pipa(m, max(d * beat * 1.3, 0.16), rng, 0.52), pan=0.44)

    # 笛应答（填在琵琶留白：第 2 小节末、第 4 小节末）
    fl = [(6.5, 0.5, 81), (7.0, 0.5, 84), (7.5, 0.5, 81),
          (14.75, 0.5, 84), (15.25, 0.75, 86)]
    for (b, d, m) in fl:
        add(buf, b * beat,
            flute(m, d * beat + 0.10, rng, gain=0.42, vib=5.2, vib_depth=0.006, breath=0.07),
            pan=0.62)

    # 古筝低音（F / C / D）
    for bar, (r1, r2) in enumerate([(53, 48), (53, 50), (53, 48), (53, 48)]):
        base = bar * 4 * beat
        add(buf, base, guzheng(r1, 1.0, rng, gain=0.40, bright=0.50), pan=0.50)
        add(buf, base + 2 * beat, guzheng(r2, 0.8, rng, gain=0.30, bright=0.50), pan=0.50)

    # 梆子 + 轻堂鼓
    for bar in range(4):
        base = bar * 4 * beat
        for off, g in ((0.0, 0.38), (1.5, 0.24), (2.0, 0.32), (3.25, 0.22)):
            add(buf, base + off * beat, drum(130, 56, 0.26, rng, 1.0, 0.22), pan=0.50, gain=g)
        for off, g in ((0.75, 0.36), (1.0, 0.30), (2.75, 0.26), (3.5, 0.34), (3.75, 0.28)):
            add(buf, base + off * beat, bangzi(rng, 1800, 0.3), pan=0.64, gain=g)

    looped = finish(buf, loop_sec, rng, wet=0.17, rev_dur=1.5, rev_decay=3.8, rev_lp=5200.0, peak=0.82)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 4. offline

def render_offline(rng):
    """离线收益：G 宫五声，68 BPM，4 小节（14.118s）。
    古琴主奏 + 箫慢句 + 疏木鱼；慵懒舒展、留白。"""
    bpm = 68.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 4.0)

    # 古琴主奏（慢、疏、多留白）
    gq = [(0.0, 1.9, 55), (3.0, 1.6, 62), (5.5, 1.5, 64), (8.0, 1.9, 57),
          (10.5, 1.6, 62), (13.0, 1.5, 59), (14.5, 1.4, 55)]
    for (b, d, m) in gq:
        add(buf, b * beat, guqin(m, max(d * beat, 1.3), rng, gain=0.68), pan=0.48)

    # 箫慢句（低音区、长音、呼吸感）
    xiao_ph = [(1.5, 1.7, 69), (5.0, 1.4, 67), (8.5, 1.8, 71), (12.0, 1.7, 69), (15.0, 0.9, 67)]
    for (b, d, m) in xiao_ph:
        add(buf, b * beat, xiao(m, d * beat * 0.95 + 0.15, rng, gain=0.40), pan=0.62)

    # 疏木鱼（每小节一记）
    for bar in range(4):
        add(buf, bar * 4 * beat, muyu(460, rng, 1.0), pan=0.58, gain=0.22)

    # 古琴低音铺底（G2，换回循环的锚点）
    add(buf, 0.0, guqin(43, 2.4, rng, gain=0.14), pan=0.50)
    add(buf, 8 * beat, guqin(43, 2.4, rng, gain=0.12), pan=0.50)

    # 温暖空气床（整循环周期 LFO + 稳态滤波，循环无缝）
    n = int(loop_sec * SR)
    noise = rng.standard_normal(n * 2)
    sos = sig.butter(2, 620 / (SR / 2), output='sos')
    filt = sig.sosfilt(sos, noise)[n:]
    t = np.arange(n) / SR
    lfo = 0.62 + 0.38 * np.sin(2 * np.pi * t / loop_sec + 0.4)
    add(buf, 0.0, filt * lfo * 0.009, pan=0.50)

    looped = finish(buf, loop_sec, rng, wet=0.16, rev_dur=2.6, rev_decay=2.4, rev_lp=3800.0, peak=0.85)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 5. dungeon

def render_dungeon(rng):
    """历练列表：A 羽五声 [A C D E G]，102 BPM，4 小节（9.412s）。
    堂鼓节奏型 + 琵琶固定音型 + 低音根音 + 梆子；紧张蓄势但不炸。"""
    bpm = 102.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 3.6)

    # 堂鼓节奏型（低堂鼓 + 稍高“应鼓”交替，不炸）
    for bar in range(4):
        base = bar * 4 * beat
        hits = ((0.0, 118, 0.32), (0.75, 190, 0.18), (1.5, 118, 0.25),
                (2.5, 118, 0.27), (3.0, 190, 0.18), (3.5, 118, 0.20))
        for off, f0, g in hits:
            add(buf, base + off * beat, drum(f0, 64, 0.32, rng, 1.0, 0.30), pan=0.50, gain=g)

    # 琵琶固定音型（低音区八分，压暗音色）+ 十六分装饰 + 高音“异域”动机
    ost = [57, 64, 57, 60, 57, 67, 57, 62]  # A3 E4 A3 C4 A3 G4 A3 D4
    for bar in range(4):
        base = bar * 4 * beat
        for i, m in enumerate(ost):
            add(buf, base + i * 0.5 * beat, dark_pipa(m, 0.30, rng, 0.42), pan=0.68, gain=0.9)
        for off, m in ((1.75, 69), (3.75, 64)):
            add(buf, base + off * beat, dark_pipa(m, 0.18, rng, 0.28), pan=0.70, gain=0.85)
    # 高音“异域”绕行句（亮琵琶，每小节一遍，第 3-4 小节换高八度绕行）
    hi_motif = [(0.75, 76), (1.25, 74), (1.75, 72), (2.25, 69), (3.0, 71), (3.5, 72),
                (4.75, 74), (5.25, 72), (5.75, 69), (6.25, 67), (7.0, 69), (7.5, 64),
                (8.25, 76), (8.75, 74), (9.25, 72), (9.75, 69), (10.5, 71), (11.0, 72), (11.5, 69),
                (12.25, 76), (12.75, 74), (13.25, 72), (13.75, 69), (14.5, 67), (15.0, 69), (15.5, 64)]
    for (b, m) in hi_motif:
        add(buf, b * beat, pipa(m, 0.24, rng, 0.30), pan=0.42, gain=0.85)

    # 低音根音（A - A - C - D）
    roots = [45, 45, 48, 50]
    for bar in range(4):
        base = bar * 4 * beat
        r = roots[bar]
        for off, dur, g in ((0.0, 0.9, 0.30), (2.5, 0.7, 0.22), (3.5, 0.6, 0.18)):
            add(buf, base + off * beat, low_saw(r, dur * beat * 1.6, gain=g, cutoff=340.0, env_decay=6.0), pan=0.50)

    # 梆子
    for bar in range(4):
        base = bar * 4 * beat
        for off in (1.0, 1.75, 2.75, 3.25):
            add(buf, base + off * beat, bangzi(rng, 1750, 0.3), pan=0.62, gain=0.42)

    looped = finish(buf, loop_sec, rng, wet=0.20, rev_dur=1.8, rev_decay=3.2, rev_lp=3600.0, peak=0.86)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 6. dungeonWin

def render_dungeon_win(rng):
    """历练告捷：D 宫五声 [D E F# A B]，96 BPM，4 小节（10.0s）。
    笛喜悦短句 + 古筝拆分和弦 / 填充 + 磬 + 轻堂鼓。"""
    bpm = 96.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 3.6)

    # 磬开场（D6）与句中点缀
    add(buf, 0.0, qing(86, 2.8, rng, 0.52), pan=0.62, gain=0.85)
    add(buf, 8 * beat, qing(90, 2.2, rng, 0.28), pan=0.60, gain=0.65)
    add(buf, 12 * beat, qing(93, 2.2, rng, 0.24), pan=0.66, gain=0.60)

    # 笛喜悦短句（D 宫五声：74 76 78 81 83 86）
    fl = [
        (0.0, 0.5, 74), (0.5, 0.5, 76), (1.0, 0.5, 78), (1.5, 0.5, 81), (2.0, 1.0, 83), (3.0, 0.5, 81), (3.5, 0.5, 78),
        (4.0, 1.0, 81), (5.0, 0.5, 78), (5.5, 0.5, 76), (6.0, 1.5, 74), (7.5, 0.5, 76),
        (8.0, 0.5, 78), (8.5, 0.5, 81), (9.0, 0.5, 83), (9.5, 0.5, 81), (10.0, 1.0, 86), (11.0, 0.5, 83), (11.5, 0.5, 81),
        (12.0, 1.0, 78), (13.0, 0.5, 76), (13.5, 0.5, 74), (14.0, 1.4, 74),
    ]
    for (b, d, m) in fl:
        add(buf, b * beat,
            flute(m, d * beat + 0.10, rng, gain=0.50, vib=5.0, vib_depth=0.0055, breath=0.08),
            pan=0.44)

    # 古筝：小节头拆分和弦 + 第 4 小节末上行填充回到循环
    arps = [
        (0.0, (62, 69, 74)), (0.25, (69,)), (0.5, (74,)), (0.75, (81,)),
        (4.0, (64, 69, 76)), (4.25, (69,)), (4.5, (76,)), (4.75, (81,)),
        (8.0, (66, 71, 74)), (8.25, (71,)), (8.5, (74,)), (8.75, (78,)),
        (12.0, (62, 69, 74)), (12.25, (69,)), (12.5, (74,)), (12.75, (78,)),
        (15.0, (69,)), (15.25, (74,)), (15.5, (78,)), (15.75, (81,)),
    ]
    for (b, notes) in arps:
        for m in notes:
            add(buf, b * beat, guzheng(m, 1.1, rng, gain=0.40, bright=0.56), pan=0.66)
    # 古筝低音根音
    for (b, m) in ((0.0, 50), (4.0, 52), (8.0, 54), (12.0, 50)):
        add(buf, b * beat, guzheng(m, 1.4, rng, gain=0.36, bright=0.46), pan=0.50)

    # 轻堂鼓
    for bar in range(4):
        base = bar * 4 * beat
        for off, g in ((0.0, 0.36), (2.0, 0.26), (3.5, 0.16)):
            add(buf, base + off * beat, drum(132, 60, 0.26, rng, 1.0, 0.20), pan=0.50, gain=g)

    looped = finish(buf, loop_sec, rng, wet=0.22, rev_dur=1.9, rev_decay=3.0, rev_lp=5600.0, peak=0.82)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- 7. dungeonFail

def render_dungeon_fail(rng):
    """副本中断：E 羽五声 [E G A B D]，82 BPM，4 小节（11.707s）。
    二胡下行短句（带滑音）+ 古琴 + 木鱼；不要锣、不要大鼓。"""
    bpm = 82.0
    beat = 60.0 / bpm
    loop_sec = 16 * beat
    buf = make_buf(loop_sec, 4.0)

    # 二胡下行短句（带滑音；E 羽五声：64 67 69 71 74 76）
    erhu_mel = [
        (0.0, 1.0, 76, 79), (1.0, 0.5, 74, 76), (1.5, 0.5, 71, 74), (2.0, 1.5, 69, None), (3.5, 0.5, 71, None),
        (4.0, 1.0, 74, 76), (5.0, 0.5, 71, None), (5.5, 0.5, 69, 71), (6.0, 2.0, 67, 69),
        (8.0, 1.0, 69, None), (9.0, 0.5, 71, None), (9.5, 0.5, 74, None), (10.0, 1.0, 76, 74), (11.0, 1.0, 74, 76),
        (12.0, 1.0, 71, 74), (13.0, 0.5, 69, None), (13.5, 0.5, 67, 69), (14.0, 2.0, 64, 67),
    ]
    for (b, d, m, sl) in erhu_mel:
        note = erhu(m, d * beat + 0.10, rng, gain=0.58,
                    slide_from=sl, slide_time=0.13, vib=5.2, vib_depth=0.010)
        add(buf, b * beat, note, pan=0.44)

    # 古琴（低音长音，托住下行）
    gq = [(0.0, 52), (4.0, 50), (8.0, 52), (12.0, 47), (14.5, 52)]
    for (b, m) in gq:
        add(buf, b * beat, guqin(m, 2.4, rng, gain=0.66), pan=0.58)
    for (b, m) in ((2.0, 59), (6.0, 57), (10.0, 59), (14.0, 55)):
        add(buf, b * beat, guqin(m, 1.8, rng, gain=0.42), pan=0.62)

    # 疏木鱼（每两拍一记，轻重交替）
    for bar in range(4):
        base = bar * 4 * beat
        add(buf, base, muyu(470, rng, 1.0), pan=0.56, gain=0.26)
        add(buf, base + 2 * beat, muyu(440, rng, 1.0), pan=0.56, gain=0.18)

    looped = finish(buf, loop_sec, rng, wet=0.24, rev_dur=2.4, rev_decay=2.6, rev_lp=3400.0, peak=0.87)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- registry

TRACKS = [
    dict(id='inn', render=render_inn, title='客栈 · 歇脚处', page='客栈', bpm=96, mode='G 宫五声', bars=4,
         instruments=['笛', '琵琶', '木鱼', '梆子', '轻堂鼓', '古筝'],
         signature='梆子+木鱼“杯盏一碰”起拍，笛子随即 G-A-B-D 上行跳进俏皮亮相',
         desc='客栈大堂的市井烟火：笛子俏皮主旋律、琵琶跳音应答、木鱼梆子像杯盏相碰，欢快迎客。'),
    dict(id='sign', render=render_sign, title='签到 · 晨起小步', page='签到', bpm=90, mode='C 宫五声', bars=4,
         instruments=['磬', '古筝', '笛', '铃'],
         signature='清磬 C6 一声散开，紧接古筝点状短句 C-E-D 轻跳，如晨起翻开签到簿',
         desc='清晨翻开签到簿的轻快小步：清磬开场、古筝断奏点句、笛子清亮短句与铃磬微光。'),
    dict(id='activity', render=render_activity, title='活跃 · 勤勉收获', page='活跃', bpm=100, mode='F 宫五声', bars=4,
         instruments=['琵琶', '笛', '梆子', '轻堂鼓', '古筝'],
         signature='琵琶 F-G-A-C 十六分上行跳音带出明快动机，梆子轻堂鼓随即立起小步节拍',
         desc='勤勉收获、活泼上扬：琵琶主奏跳音、笛子清亮应答，节奏明快而不吵。'),
    dict(id='offline', render=render_offline, title='离线收益 · 午睡闲时', page='离线收益', bpm=68, mode='G 宫五声', bars=4,
         instruments=['古琴', '箫', '木鱼'],
         signature='古琴低音 G3 一声缓起带出余韵，箫在长留白中轻声应答，木鱼疏落如午后打盹',
         desc='闲适午睡、土地公打盹：古琴慢句与箫的长音留白，疏木鱼与暖风轻铺，慵懒舒展。'),
    dict(id='dungeon', render=render_dungeon, title='历练 · 试炼场', page='历练列表', bpm=102, mode='A 羽五声', bars=4,
         instruments=['堂鼓', '琵琶', '低音根音', '梆子'],
         signature='堂鼓低-应两击起势 + 琵琶低音 A3 跳弦固定音型，暗色 A 羽五声带出试炼场的异域与紧张',
         desc='试炼场、异域神秘：堂鼓切分节奏型、琵琶低音固定音型与高音绕行句、低音根音压底，蓄势不炸。'),
    dict(id='dungeonWin', render=render_dungeon_win, title='历练告捷 · 小捷', page='历练告捷', bpm=96, mode='D 宫五声', bars=4,
         instruments=['笛', '古筝', '磬', '轻堂鼓'],
         signature='磬 D6 一声亮起，笛子 D-E-F#-A 八分上行喜悦短句脱口而出',
         desc='轻快小捷：笛子喜悦短句、古筝拆分和弦与上行填充、磬声点睛、轻堂鼓托拍。'),
    dict(id='dungeonFail', render=render_dungeon_fail, title='副本中断 · 再战', page='副本中断', bpm=82, mode='E 羽五声', bars=4,
         instruments=['二胡', '古琴', '木鱼'],
         signature='二胡带滑音 E5→D5→B4 一路下行起句，古琴低音与木鱼沉缓相随',
         desc='受挫再战、克制：二胡滑音下行短句、古琴低音长音、疏木鱼，不用锣与大鼓。'),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    args = ap.parse_args()

    tracks_meta = []
    total_bytes = 0
    for i, spec in enumerate(TRACKS):
        if args.only and args.only != spec['id']:
            continue
        rng = np.random.default_rng(SEED_BASE + i)
        looped, loop_sec, bpm = spec['render'](rng)
        info = save_track(spec['id'], looped, loop_sec)
        total_bytes += info['bytes']
        tracks_meta.append({
            'id': spec['id'],
            'title': spec['title'],
            'page': spec['page'],
            'bpm': int(round(bpm)),
            'mode': spec['mode'],
            'loopSec': round(loop_sec, 3),
            'bars': spec['bars'],
            'instruments': spec['instruments'],
            'signature': spec['signature'],
            'desc': spec['desc'],
        })

    if not args.only:
        with open(META_PATH, 'w', encoding='utf-8') as f:
            json.dump({'group': 'inn', 'tracks': tracks_meta}, f, ensure_ascii=False, indent=2)
            f.write('\n')
        print(f'total: {total_bytes} bytes ({total_bytes / 1024:.1f} KB) -> {META_PATH}')


if __name__ == '__main__':
    main()
