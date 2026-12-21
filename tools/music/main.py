#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《一路向西》主线 / 养成 9 页独立 BGM 离线渲染脚本（纯合成古风纯音乐）。

每首：4 小节循环（loop_sec = 16 * beat），民族五声调式，可重复渲染（固定 rng 种子）。
产物：demo/assets/music/<id>.mp3（96kbps / 44100 / 立体声，循环折返无断点）
      tools/music/meta_main.json（元数据）
用法：python3 tools/music/main.py [--only <id>]
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)

from music_synth import *  # noqa: E402,F401,F403

META_PATH = os.path.join(HERE, 'meta_main.json')


# ---------------------------------------------------------------- timbre helpers

def xiao(midi, dur, rng, gain=1.0):
    """箫：气多、颤音浅、音头柔。"""
    return flute(midi, dur, rng, gain=gain, vib=4.4, vib_depth=0.0045, breath=0.16)


def dizi(midi, dur, rng, gain=1.0):
    """笛：明亮、颤音稍快、气少。"""
    return flute(midi, dur, rng, gain=gain, vib=5.8, vib_depth=0.007, breath=0.06)


def harmonic(midi, rng, gain=1.0, dur=0.85):
    """古筝泛音：高亮 + 快速指数衰减（空灵点缀）。"""
    x = guzheng(midi, max(dur, 0.5), rng, gain=gain, bright=0.92)
    t = np.arange(len(x)) / SR
    return x * np.exp(-t * 3.2)


# ---------------------------------------------------------------- compositions

def render_atlas(rng):
    """取经图（山河舆图）：D 宫五声，84 BPM。辽阔、行旅启程。
    签名：磬一声（D5）+ 古筝 D-E-F#-A 上行分解 + 箫长音对句 + 极轻堂鼓（小节头）。"""
    bpm = 84.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.9)

    # 开场：磬一声（D5）+ 轻余音（A4）
    add(buf, 0.0, qing(74, 3.4, rng, 0.55), pan=0.66, gain=0.85)
    add(buf, 0.07, qing(69, 3.0, rng, 0.24), pan=0.34, gain=0.60)

    # 古筝上行分解主奏
    mel = [
        (0.0, 0.5, 62), (0.5, 0.5, 64), (1.0, 0.5, 66), (1.5, 0.5, 69),
        (2.0, 0.5, 71), (2.5, 1.5, 74),
        (4.0, 1.0, 71), (5.0, 0.5, 69), (5.5, 0.5, 71), (6.0, 0.5, 74),
        (6.5, 0.5, 76), (7.0, 1.0, 74),
        (8.0, 0.5, 66), (8.5, 0.5, 69), (9.0, 0.5, 71), (9.5, 0.5, 74),
        (10.0, 1.0, 71), (11.0, 1.0, 69),
        (12.0, 0.5, 62), (12.5, 0.5, 66), (13.0, 0.5, 69), (13.5, 0.5, 71),
        (14.0, 1.0, 74), (15.0, 1.0, 69),
    ]
    for (b, d, m) in mel:
        add(buf, b * beat, guzheng(m, max(d * beat * 1.9, 0.5), rng, gain=0.60, bright=0.58),
            pan=0.44, gain=0.95)

    # 箫长音对句（第 2 小节起）
    xi = [(4.0, 1.9, 74), (6.0, 1.9, 71), (8.0, 1.9, 69), (10.0, 1.6, 66),
          (12.0, 2.2, 69), (14.3, 1.6, 74)]
    for (b, d, m) in xi:
        add(buf, b * beat, xiao(m, d * beat + 0.18, rng, gain=0.44), pan=0.64, gain=1.0)

    # 古琴低音根音（极轻托底）
    for (b, m) in ((0, 50), (4, 45), (8, 50), (12, 45)):
        add(buf, b * beat, guqin(m, 3.2, rng, gain=0.46), pan=0.50, gain=0.75)

    # 极轻堂鼓（仅小节头）
    for i, b in enumerate((0, 4, 8, 12)):
        g = 0.30 if i in (0, 2) else 0.22
        add(buf, b * beat, drum(108, 46, 0.46, rng, 1.0, 0.28), pan=0.50, gain=g)

    # 辽阔风声（极轻低通噪声床）
    n = len(buf)
    tt = np.arange(n) / SR
    wind = rng.standard_normal(n)
    sos = sig.butter(2, 620 / (SR / 2), output='sos')
    wind = sig.sosfilt(sos, wind)
    wind *= (0.6 + 0.4 * np.sin(2 * np.pi * tt / (loop_sec / 2.0) + 0.5)) * 0.03
    add(buf, 0.0, wind, pan=0.5, gain=1.0)

    looped = finish(buf, loop_sec, rng, wet=0.24, rev_dur=2.0, rev_decay=3.0,
                    rev_lp=4600.0, peak=0.84)
    return looped, loop_sec, bpm


def render_prep(rng):
    """战前整备：A 羽五声，92 BPM。临阵整装、蓄势。
    签名：梆子一响 + 琵琶轮指 E4/A3 十六分固定音型，第 3 小节头一次扫弦上行。"""
    bpm = 92.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.6)

    # 持音古琴低音根音（每小节头 + 后半轻回响）
    for (b, m) in ((0.0, 45), (4.0, 43), (8.0, 45), (12.0, 40)):
        add(buf, b * beat, guqin(m, 2.6, rng, gain=0.62), pan=0.46, gain=1.0)
    for (b, m) in ((2.0, 45), (6.0, 43), (10.0, 45), (14.0, 52)):
        add(buf, b * beat, guqin(m, 1.8, rng, gain=0.40), pan=0.48, gain=0.9)

    # 琵琶轮指固定音型（每小节 16 个十六分，强弱分明）
    ost = [
        [64, 57, 64, 57, 64, 57, 64, 57, 64, 57, 62, 57, 64, 57, 60, 57],
        [64, 57, 64, 57, 64, 57, 64, 57, 64, 60, 57, 60, 64, 57, 62, 57],
        [64, 57, 64, 57, 64, 57, 64, 57, 64, 57, 62, 57, 64, 57, 60, 57],
        [64, 57, 64, 57, 64, 57, 60, 57, 64, 57, 62, 57, 64, 60, 62, 64],
    ]
    for bar in range(bars):
        base = bar * 4 * beat
        for i, m in enumerate(ost[bar]):
            if bar == 2 and i < 4:      # 第 3 小节头让位给扫弦
                continue
            t0 = base + i * 0.25 * beat
            g = 0.95 if i % 4 == 0 else 0.52
            if bar == 0 and i == 0:
                g = 1.05
            add(buf, t0, pipa(m, 0.26, rng, 0.50), pan=0.64, gain=g)
        # 小节头八度重音（轻）
        add(buf, base, pipa(69 if bar % 2 == 0 else 67, 0.55, rng, 0.32), pan=0.66, gain=0.80)

    # 中段一次琵琶扫弦感上行（第 3 小节头）
    sweep = [57, 60, 62, 64, 67, 69, 72, 74, 76]
    t_sweep = 8.0 * beat
    for i, m in enumerate(sweep):
        add(buf, t_sweep + i * 0.032, pipa(m, 0.55, rng, 0.85),
            pan=0.50 + 0.03 * i, gain=0.40 + 0.03 * i)

    # 堂鼓轻击切分 + 梆子
    for bar in range(bars):
        base = bar * 4 * beat
        for off, g in ((0.0, 0.34), (1.5, 0.20), (2.5, 0.26), (3.5, 0.22)):
            add(buf, base + off * beat, drum(120, 46, 0.34, rng, 1.0, 0.30), pan=0.52, gain=g)
        for off in (0.0, 1.0, 1.5, 3.0, 3.75):
            bg = 0.78 if (bar == 0 and off == 0.0) else 0.55
            add(buf, base + off * beat, bangzi(rng, 1760.0, 0.28), pan=0.58, gain=bg)

    looped = finish(buf, loop_sec, rng, wet=0.17, rev_dur=1.5, rev_decay=4.0,
                    rev_lp=5200.0, peak=0.83)
    return looped, loop_sec, bpm


def render_team(rng):
    """西行队伍：G 宫五声，80 BPM。师徒同行、温暖群像。
    签名：笛子问答第一句（D5-E5-G5）+ 古筝分解伴奏 + 轻木鱼（无二胡）。"""
    bpm = 80.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.8)

    # 笛子主旋律：两个问答短句（第 1-2 小节问，第 3-4 小节答，句间留气口）
    dz = [
        (0.0, 0.5, 74), (0.5, 0.5, 76), (1.0, 1.0, 79), (2.0, 0.5, 76),
        (2.5, 0.5, 74), (3.0, 0.9, 71),
        (4.0, 0.5, 69), (4.5, 0.5, 71), (5.0, 1.0, 74), (6.0, 1.2, 76),
        (8.0, 0.5, 79), (8.5, 0.5, 76), (9.0, 1.0, 74), (10.0, 0.5, 76),
        (10.5, 0.5, 79), (11.0, 0.9, 81),
        (12.2, 0.5, 79), (12.7, 0.5, 76), (13.2, 0.9, 74), (14.3, 0.8, 71),
        (15.3, 0.55, 67),
    ]
    for (b, d, m) in dz:
        add(buf, b * beat, dizi(m, d * beat + 0.08, rng, gain=0.44), pan=0.58, gain=1.0)

    # 古筝分解伴奏（每小节 8 个八分，按和弦换低音）
    comp = [
        [55, 62, 67, 71, 74, 71, 67, 62],
        [52, 64, 67, 71, 74, 71, 67, 64],
        [55, 62, 67, 71, 76, 71, 67, 62],
        [50, 62, 69, 74, 76, 74, 69, 62],
    ]
    for bar in range(bars):
        base = bar * 4 * beat
        for i, m in enumerate(comp[bar]):
            if i == 7 and bar in (0, 2):     # 句尾留一个八分休止，呼吸感
                continue
            g = 1.0 if i in (0, 4) else 0.66
            add(buf, base + i * 0.5 * beat, guzheng(m, 0.62, rng, gain=0.42, bright=0.52),
                pan=0.40, gain=g)

    # 每小节头古筝低音根音（暖底）
    for (b, m) in ((0, 55), (4, 52), (8, 55), (12, 50)):
        add(buf, b * beat, guzheng(m, 2.0, rng, gain=0.30, bright=0.45), pan=0.46, gain=0.90)

    # 轻木鱼（每小节 2、4 拍）
    for bar in range(bars):
        base = bar * 4 * beat
        for off, g in ((1.0, 0.50), (3.0, 0.36)):
            add(buf, base + off * beat, muyu(560, rng, 0.16), pan=0.62, gain=g)

    # 进 master 前先降增益：避开 tanh 强压缩，保留较低 RMS/峰值比（仍由 finish 折返循环）
    buf *= 0.6
    looped = finish(buf, loop_sec, rng, wet=0.17, rev_dur=1.6, rev_decay=3.2,
                    rev_lp=4800.0, peak=0.80)
    return looped, loop_sec, bpm


def render_bag(rng):
    """装备页：E 宫五声，88 BPM。行囊器物、清脆把玩；留白多、不吵。
    签名：高音古筝清脆短句 E5-C#5-B4 + 磬/铃点缀，极轻木鱼。"""
    bpm = 88.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.6)

    # 开场：铃/磬轻点 + 古筝清脆短句
    add(buf, 0.0, qing(83, 2.2, rng, 0.30), pan=0.66, gain=0.75)
    mel = [
        (0.0, 0.4, 76), (0.5, 0.4, 73), (1.0, 0.5, 71), (2.5, 0.4, 68), (3.0, 0.5, 71),
        (4.0, 0.4, 73), (4.5, 0.4, 76), (5.0, 0.5, 78), (6.5, 0.4, 76), (7.0, 0.5, 73),
        (8.0, 0.4, 71), (8.5, 0.4, 68), (9.0, 0.5, 64), (10.0, 0.4, 66), (10.5, 0.4, 68),
        (11.0, 0.6, 71),
        (12.0, 0.4, 73), (12.5, 0.4, 71), (13.0, 0.5, 68), (14.0, 1.3, 76), (15.0, 0.5, 71),
    ]
    for (b, d, m) in mel:
        add(buf, b * beat, guzheng(m, max(d * beat * 1.4, 0.42), rng, gain=0.56, bright=0.80),
            pan=0.44, gain=0.92)

    # 古筝泛音（高处点缀）
    for (b, m) in ((1.75, 88), (5.75, 83), (11.75, 88), (13.5, 85)):
        add(buf, b * beat, harmonic(m, rng, gain=0.34, dur=0.8), pan=0.62, gain=0.85)

    # 铃 / 磬点缀
    add(buf, 2.0 * beat, bell(88, 1.4, rng, 0.20), pan=0.68, gain=0.80)
    add(buf, 6.0 * beat, bell(85, 1.2, rng, 0.16), pan=0.60, gain=0.80)
    add(buf, 8.0 * beat, qing(80, 2.0, rng, 0.24), pan=0.64, gain=0.80)
    add(buf, 13.9 * beat, bell(88, 1.4, rng, 0.17), pan=0.68, gain=0.80)

    # 低音根音（古筝，轻）
    for (b, m) in ((0, 52), (4, 59), (8, 52), (12, 61)):
        add(buf, b * beat, guzheng(m, 1.8, rng, gain=0.34, bright=0.42), pan=0.50, gain=0.90)

    # 极轻木鱼（每小节第 3 拍）
    for bar in range(bars):
        add(buf, (bar * 4 + 2) * beat, muyu(660, rng, 0.12), pan=0.60, gain=0.46)

    looped = finish(buf, loop_sec, rng, wet=0.22, rev_dur=1.8, rev_decay=3.2,
                    rev_lp=5600.0, peak=0.86)
    return looped, loop_sec, bpm


def render_profile(rng):
    """我的 · 行者：D 宫五声，72 BPM。手记、淡雅自省；几乎无打击。
    签名：古琴低音 D3 一拨 + 极轻磬，后半段箫单句。"""
    bpm = 72.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.0)

    # 开场：磬极轻 + 古琴低音旋律
    add(buf, 0.0, qing(74, 3.2, rng, 0.30), pan=0.66, gain=0.80)
    mel = [
        (0.0, 1.5, 50), (1.5, 0.5, 57), (2.0, 1.0, 59), (3.0, 1.0, 57),
        (4.0, 1.0, 54), (5.0, 0.5, 57), (5.5, 0.5, 59), (6.0, 2.0, 62),
        (8.0, 1.0, 50), (9.0, 0.5, 59), (9.5, 0.5, 57), (10.0, 1.0, 54), (11.0, 1.0, 52),
        (12.0, 1.5, 50), (13.5, 0.5, 57), (14.0, 1.0, 54), (15.0, 1.0, 50),
    ]
    for (b, d, m) in mel:
        add(buf, b * beat, guqin(m, d * beat * 1.35 + 0.35, rng, gain=0.60), pan=0.48, gain=1.0)

    # 古琴低八度长音托底（D2）
    for b in (0.0, 8.0):
        add(buf, b * beat, guqin(38, 3.0, rng, gain=0.26), pan=0.50, gain=0.85)

    # 箫单句（后半段，下行轻收）
    xi = [(8.0, 1.6, 69), (10.0, 1.2, 66), (11.5, 0.8, 64), (12.5, 1.8, 62)]
    for (b, d, m) in xi:
        add(buf, b * beat, xiao(m, d * beat + 0.14, rng, gain=0.38), pan=0.62, gain=1.0)

    # 磬（中段一记）
    add(buf, 8.0 * beat, qing(81, 2.6, rng, 0.22), pan=0.64, gain=0.75)

    # 几乎无打击：第 3 小节一记极轻木鱼
    add(buf, 8.0 * beat, muyu(480, rng, 0.15), pan=0.58, gain=0.50)

    # 进 master 前先降增益（保留较低 RMS/峰值比，仍由 finish 折返循环）
    buf *= 0.6
    looped = finish(buf, loop_sec, rng, wet=0.23, rev_dur=2.0, rev_decay=2.8,
                    rev_lp=4200.0, peak=0.82)
    return looped, loop_sec, bpm


def render_cloud(rng):
    """云存档：A 羽五声，70 BPM。云端远游、空灵；空五度 + 大混响。
    签名：编钟空五度（A4+E5）齐鸣 + 磬泛音，箫浮空长旋律，古筝泛音分解。"""
    bpm = 70.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.0)

    # 开场：编钟空五度 + 磬泛音
    add(buf, 0.0, bell(69, 4.2, rng, 0.62), pan=0.42, gain=0.90)
    add(buf, 0.14, bell(76, 3.8, rng, 0.54), pan=0.60, gain=0.90)
    add(buf, 0.30, qing(81, 3.4, rng, 0.34), pan=0.68, gain=0.80)
    add(buf, 8.0 * beat, bell(81, 2.8, rng, 0.30), pan=0.60, gain=0.80)

    # 箫：浮空长旋律
    xi = [(2.0, 1.8, 76), (4.0, 1.2, 74), (5.4, 1.7, 72),
          (8.0, 0.9, 69), (9.0, 0.9, 72), (10.0, 1.7, 76),
          (12.0, 1.3, 74), (13.5, 0.4, 72), (14.0, 1.7, 69)]
    for (b, d, m) in xi:
        add(buf, b * beat, xiao(m, d * beat + 0.16, rng, gain=0.38), pan=0.58, gain=1.0)

    # 古筝泛音分解（空五度 A-E 为主，留大空）
    arp = [
        (0.5, 64), (1.0, 69), (1.5, 76), (2.5, 69), (3.0, 64), (3.5, 76),
        (4.5, 69), (5.0, 76), (5.5, 81), (6.5, 76), (7.0, 69), (7.5, 76),
        (8.5, 64), (9.0, 69), (9.5, 72), (10.5, 69), (11.0, 76), (11.5, 69),
        (12.5, 69), (13.0, 76), (13.5, 81), (14.5, 76), (15.0, 69), (15.5, 64),
    ]
    for (b, m) in arp:
        add(buf, b * beat, harmonic(m, rng, gain=0.27, dur=0.9), pan=0.40, gain=0.86)

    # 低音空五度长音（古琴，轻；留空不铺满）
    add(buf, 0.0, guqin(45, 4.0, rng, gain=0.36), pan=0.50, gain=0.85)
    add(buf, 8.0 * beat, guqin(45, 4.0, rng, gain=0.30), pan=0.50, gain=0.80)

    looped = finish(buf, loop_sec, rng, wet=0.30, rev_dur=2.4, rev_decay=2.6,
                    rev_lp=5200.0, peak=0.84)
    return looped, loop_sec, bpm


def render_recovery(rng):
    """续关 / 全队倒下：E 羽五声，78 BPM。劫后重振、克制坚定；无鼓。
    签名：古琴低音 E2 + 二胡自 G5 滑落 E5 的叹息（先下行再上行收束），疏木鱼。"""
    bpm = 78.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.8)

    # 古琴低音根音
    for (b, m) in ((0.0, 40), (4.0, 43), (8.0, 45), (12.0, 40)):
        add(buf, b * beat, guqin(m, 2.5, rng, gain=0.64), pan=0.48, gain=1.0)
    for (b, m) in ((2.0, 52), (6.0, 55), (10.0, 57), (14.0, 52)):
        add(buf, b * beat, guqin(m, 1.5, rng, gain=0.28), pan=0.52, gain=0.85)

    # 二胡长音（先下行叹息，后上行收束，带滑音）
    erhu_mel = [
        (0.5, 1.5, 76, 79), (2.2, 0.8, 74, 76), (3.2, 1.2, 71, 74),
        (4.6, 1.4, 69, 71), (6.2, 0.9, 67, 69), (7.2, 1.0, 64, 67),
        (8.9, 0.9, 64, None), (9.8, 1.0, 67, 64), (10.9, 1.0, 69, 67),
        (12.0, 1.1, 74, 69), (13.2, 0.8, 76, 74), (14.2, 1.2, 76, None),
    ]
    for (b, d, m, sf) in erhu_mel:
        add(buf, b * beat,
            erhu(m, d * beat + 0.06, rng, gain=0.41, slide_from=sf, slide_time=0.10),
            pan=0.46, gain=1.0)

    # 疏木鱼（半小节一拍，强拍重、弱拍轻）
    for i, b in enumerate((0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0)):
        g = 0.60 if i % 2 == 0 else 0.34
        add(buf, b * beat, muyu(500, rng, 0.19), pan=0.62, gain=g)

    # 进 master 前先降增益（保留较低 RMS/峰值比，仍由 finish 折返循环）
    buf *= 0.6
    looped = finish(buf, loop_sec, rng, wet=0.19, rev_dur=1.9, rev_decay=2.8,
                    rev_lp=4400.0, peak=0.81)
    return looped, loop_sec, bpm


def render_settle_win(rng):
    """胜利结算（已渡）：D 宫五声，96 BPM。凯旋礼赞、明亮、整体上扬。
    签名：编钟/磬 D5+A5 齐鸣 + 古筝十六分快速上行，笛欢庆句，堂鼓轻快。"""
    bpm = 96.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 3.6)

    # 开场：编钟/磬齐鸣 + 古筝快速上行
    add(buf, 0.0, bell(74, 2.6, rng, 0.54), pan=0.44, gain=0.90)
    add(buf, 0.05, bell(81, 2.2, rng, 0.42), pan=0.60, gain=0.90)
    add(buf, 0.10, qing(86, 2.0, rng, 0.26), pan=0.68, gain=0.80)

    run = [62, 64, 66, 69, 71, 74, 76, 78]
    for i, m in enumerate(run):
        add(buf, (0.25 + i * 0.25) * beat,
            guzheng(m, 0.50, rng, gain=0.54 + 0.015 * i, bright=0.72),
            pan=0.40 + 0.02 * i, gain=0.90)

    # 笛：欢庆上扬句
    dz = [
        (2.0, 0.5, 74), (2.5, 0.5, 76), (3.0, 1.0, 78),
        (4.0, 0.5, 81), (4.5, 0.5, 83), (5.0, 1.0, 81), (6.0, 0.5, 78),
        (6.5, 0.5, 76), (7.0, 1.0, 74),
        (8.0, 0.5, 76), (8.5, 0.5, 78), (9.0, 1.0, 81), (10.0, 0.5, 83),
        (10.5, 0.5, 81), (11.0, 1.0, 78),
        (12.0, 0.5, 78), (12.5, 0.5, 81), (13.0, 1.0, 83), (14.0, 1.6, 86),
    ]
    for (b, d, m) in dz:
        add(buf, b * beat, dizi(m, d * beat + 0.10, rng, gain=0.46), pan=0.58, gain=1.0)

    # 古筝：第 4 小节收尾上行短跑 + 低音根音
    for i, m in enumerate(run):
        add(buf, (14.0 + i * 0.125) * beat,
            guzheng(m, 0.42, rng, gain=0.44, bright=0.66), pan=0.42, gain=0.85)
    add(buf, 15.1 * beat, guzheng(81, 0.90, rng, gain=0.40, bright=0.60), pan=0.44, gain=0.85)
    add(buf, 15.0 * beat, qing(86, 1.6, rng, 0.20), pan=0.66, gain=0.75)

    for (b, m) in ((0, 50), (4, 57), (8, 50), (12, 57)):
        add(buf, b * beat, guzheng(m, 1.8, rng, gain=0.40, bright=0.45), pan=0.50, gain=0.90)

    # 堂鼓轻快
    drum_pat = (
        (0.0, 0.34), (2.0, 0.22), (3.0, 0.20), (3.5, 0.20),
        (4.0, 0.30), (6.0, 0.22), (7.0, 0.20), (7.5, 0.22),
        (8.0, 0.34), (10.0, 0.22), (11.0, 0.20), (11.5, 0.20),
        (12.0, 0.30), (14.0, 0.24), (15.0, 0.24), (15.5, 0.28),
    )
    for (b, g) in drum_pat:
        add(buf, b * beat, drum(126, 48, 0.32, rng, 1.0, 0.30), pan=0.52, gain=g)

    looped = finish(buf, loop_sec, rng, wet=0.18, rev_dur=1.6, rev_decay=3.4,
                    rev_lp=5200.0, peak=0.85)
    return looped, loop_sec, bpm


def render_settle_fail(rng):
    """失败结算（回营）：A 羽五声，76 BPM。暂退整备、不悲、收束平和。
    签名：箫独奏叹息动机（C5-A4-G4-E4 下行），古琴长音，疏木鱼。"""
    bpm = 76.0
    beat = 60.0 / bpm
    bars = 4
    loop_sec = bars * 4 * beat
    buf = make_buf(loop_sec, 4.0)

    # 开场：箫独奏叹息动机（乐句之间留气口）
    xi = [
        (0.0, 1.0, 72), (1.0, 0.7, 69), (1.7, 0.45, 67), (2.15, 1.35, 64),
        (4.0, 1.1, 67), (5.1, 0.4, 64), (5.5, 1.5, 62),
        (8.0, 0.9, 69), (8.9, 0.85, 72), (9.75, 0.65, 69), (10.4, 0.95, 67),
        (12.0, 1.2, 64), (14.1, 1.3, 69),
    ]
    for (b, d, m) in xi:
        add(buf, b * beat, xiao(m, d * beat + 0.09, rng, gain=0.33), pan=0.56, gain=1.0)

    # 古琴长音
    for (b, m) in ((0.0, 45), (4.0, 48), (8.0, 50), (12.0, 45)):
        add(buf, b * beat, guqin(m, 2.2, rng, gain=0.68), pan=0.46, gain=1.0)
    for (b, m) in ((2.0, 57), (10.0, 52)):
        add(buf, b * beat, guqin(m, 1.3, rng, gain=0.28), pan=0.50, gain=0.85)

    # 疏木鱼（每小节第 2 拍一记）
    for bar in range(bars):
        add(buf, (bar * 4 + 2) * beat, muyu(470, rng, 0.24), pan=0.62, gain=0.55)

    # 进 master 前先降增益（保留较低 RMS/峰值比，仍由 finish 折返循环）
    buf *= 0.55
    looped = finish(buf, loop_sec, rng, wet=0.18, rev_dur=1.8, rev_decay=3.0,
                    rev_lp=4200.0, peak=0.82)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- registry / meta

TRACKS = [
    dict(id='atlas', fn=render_atlas,
         title='取经图 · 山河舆图', page='取经图', mode='D 宫五声',
         instruments=['古筝', '箫', '堂鼓', '磬', '古琴'],
         signature='磬一声 D5 起，古筝 D-E-F#-A 上行分解接箫长音对句',
         desc='山河舆图铺开，辽阔天地间行旅启程'),
    dict(id='prep', fn=render_prep,
         title='战前整备 · 临阵整装', page='战前整备', mode='A 羽五声',
         instruments=['琵琶', '古琴', '堂鼓', '梆子'],
         signature='梆子一响接琵琶 E4/A3 十六分轮指，第三小节扫弦上行',
         desc='临阵整装、蓄势待发，兵刃未出而气先至'),
    dict(id='team', fn=render_team,
         title='西行队伍 · 师徒同行', page='西行队伍', mode='G 宫五声',
         instruments=['笛子', '古筝', '木鱼'],
         signature='笛子问答第一句 D5-E5-G5 起，古筝分解伴奏轻快相和',
         desc='师徒同行、温暖群像，一路向西不孤单'),
    dict(id='bag', fn=render_bag,
         title='装备 · 行囊器物', page='装备页', mode='E 宫五声',
         instruments=['古筝', '磬', '铃', '木鱼'],
         signature='高音古筝清脆短句 E5-C#5-B4，磬与铃轻碰如器物把玩',
         desc='行囊器物摆开清点，留白之处皆是清脆把玩'),
    dict(id='profile', fn=render_profile,
         title='我的 · 行者手记', page='我的 · 行者', mode='D 宫五声',
         instruments=['古琴', '箫', '磬', '木鱼'],
         signature='古琴低音 D3 一拨起手，配极轻磬，后半段箫单句下行',
         desc='翻开行者手记，淡雅自省，静水流深'),
    dict(id='cloud', fn=render_cloud,
         title='云存档 · 云端远游', page='云存档', mode='A 羽五声',
         instruments=['编钟', '磬', '箫', '古筝（泛音）', '古琴'],
         signature='编钟空五度 A4+E5 齐鸣，磬泛音散开，箫声浮空',
         desc='云端远游、空灵辽远，五声散去余韵悠长'),
    dict(id='recovery', fn=render_recovery,
         title='续关 · 劫后重振', page='续关 / 全队倒下', mode='E 羽五声',
         instruments=['古琴', '二胡', '木鱼'],
         signature='古琴低音 E2 落定，二胡自 G5 滑落 E5 一声叹息',
         desc='劫后重振、克制坚定，先叹一声再举步上行'),
    dict(id='settleWin', fn=render_settle_win,
         title='结算 · 已渡', page='结算（胜利）', mode='D 宫五声',
         instruments=['编钟', '磬', '古筝', '笛子', '堂鼓'],
         signature='编钟磬 D5+A5 齐鸣，古筝十六分快速上行，笛欢庆句上扬',
         desc='凯旋礼赞、明亮上扬，一难已渡继续西行'),
    dict(id='settleFail', fn=render_settle_fail,
         title='结算 · 回营', page='结算（失败）', mode='A 羽五声',
         instruments=['箫', '古琴', '木鱼'],
         signature='箫独奏 C5-A4-G4-E4 下行叹息动机，古琴长音托底',
         desc='暂退整备、不悲不怨，回营点检再图前路'),
]


def probe_duration(path):
    """ffprobe 读取实际时长（秒）。"""
    try:
        out = subprocess.check_output(
            ['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
             '-of', 'default=nw=1:nk=1', path], text=True).strip()
        return float(out)
    except Exception:
        return None


def build_meta(track, info, dur):
    return {
        'id': track['id'],
        'title': track['title'],
        'page': track['page'],
        'bpm': int(round(info['bpm'])),
        'mode': track['mode'],
        'loopSec': round(info['loopSec'], 2),
        'bars': 4,
        'instruments': track['instruments'],
        'signature': track['signature'],
        'desc': track['desc'],
        'file': os.path.basename(info['mp3']),
        'durationSec': round(dur, 2) if dur is not None else None,
        'bytes': info['bytes'],
        'peak': info['peak'],
        'rms': info['rms'],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='', help='只渲染指定 id')
    args = ap.parse_args()

    entries = []
    for i, track in enumerate(TRACKS):
        if args.only and args.only != track['id']:
            continue
        rng = np.random.default_rng(20261301 + i)
        looped, loop_sec, bpm = track['fn'](rng)
        info = save_track(track['id'], looped, loop_sec)
        info['bpm'] = bpm
        dur = probe_duration(info['mp3'])
        entries.append(build_meta(track, info, dur))
        print('  ->', track['id'], 'ffprobe', dur, 's  (expect %.2f)' % loop_sec)

    if args.only:
        return

    total = sum(e['bytes'] for e in entries)
    meta = {'group': 'main', 'totalBytes': total, 'tracks': entries}
    with open(META_PATH, 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('meta ->', META_PATH, '| total %.1f KB' % (total / 1024.0))


if __name__ == '__main__':
    main()
