#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离线渲染古风纯音乐样曲（无需外部素材，纯合成）：
  基于 Karplus-Strong 拨弦 / 加性笛箫 / 加性二胡 / 非谐编钟 / 堂鼓 / 梆子 / 锣 + 合成混响。
  产物默认写入 .tmp-check/music-preview/{camp,battle}.{wav,mp3,ogg} 与可试听 index.html。
  用法：python3 tools/music-render.py [--out DIR] [--only camp|battle]
"""
import argparse
import math
import os
import subprocess
import wave

import numpy as np
import scipy.signal as sig

SR = 44100


def hz(midi):
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def norm(x, peak=1.0):
    m = np.max(np.abs(x)) if len(x) else 0.0
    return x * (peak / m) if m > 1e-9 else x


# ---------------------------------------------------------------- instruments

def ks_pluck(freq, dur, rng, decay=0.996, damp=0.5, bright=0.6, attack=0.002):
    """Karplus-Strong 拨弦（古筝/琵琶/古琴）：按周期分块向量化，快速。"""
    n_period = max(2, int(round(SR / freq)))
    exc = rng.uniform(-1.0, 1.0, n_period)
    # 柔化初始噪声：可调亮度
    exc = bright * exc + (1.0 - bright) * np.roll(exc, 1)
    # 去掉直流
    exc -= exc.mean()
    blocks = int(dur * SR / n_period) + 1
    out = np.empty(blocks * n_period, dtype=np.float64)
    prev = exc.copy()
    for b in range(blocks):
        out[b * n_period:(b + 1) * n_period] = prev
        # 低通反馈：平均当前与移位样本
        prev = decay * ((1.0 - damp) * prev + damp * np.roll(prev, 1))
    out = out[:int(dur * SR)]
    # 起音避免爆音；尾部淡出
    a = max(1, int(attack * SR))
    out[:a] *= np.linspace(0.0, 1.0, a)
    f = int(0.02 * SR)
    if len(out) > f:
        out[-f:] *= np.linspace(1.0, 0.0, f)
    return norm(out, 0.9)


def guzheng(midi, dur, rng, gain=1.0, bright=0.55):
    f = hz(midi)
    dur = max(dur, 0.35)
    x = ks_pluck(f, dur, rng, decay=0.9975, damp=0.5, bright=bright)
    # 轻微拨弦起音（指甲点击）
    click = rng.standard_normal(int(0.006 * SR)) * np.linspace(1, 0, int(0.006 * SR))
    x[:len(click)] += click * 0.08
    return x * gain


def guqin(midi, dur, rng, gain=1.0):
    f = hz(midi)
    dur = max(dur, 1.2)
    x = ks_pluck(f, dur, rng, decay=0.9985, damp=0.44, bright=0.35)
    sos = sig.butter(2, 1800 / (SR / 2), output='sos')
    x = sig.sosfilt(sos, x)
    return norm(x, 1.0) * gain * 0.75


def pipa(midi, dur, rng, gain=1.0):
    f = hz(midi)
    dur = max(dur, 0.14)
    x = ks_pluck(f, dur, rng, decay=0.988, damp=0.42, bright=0.95)
    return x * gain


def flute(midi, dur, rng, gain=1.0, vib=5.0, vib_depth=0.006, breath=0.08):
    """笛/箫：加性谐波 + 渐变颤音 + 气噪。"""
    freq = hz(midi)
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib_env = np.clip((t - 0.12) / 0.4, 0.0, 1.0)
    fm = 1.0 + vib_depth * np.sin(2 * np.pi * vib * t) * vib_env
    phase = 2 * np.pi * np.cumsum(freq * fm) / SR
    sig_ = (np.sin(phase) + 0.30 * np.sin(2 * phase) + 0.12 * np.sin(3 * phase)
            + 0.05 * np.sin(4 * phase))
    env = np.minimum(1.0, t / 0.09) * np.minimum(1.0, (dur - t) / 0.16)
    env *= 0.85 + 0.15 * np.sin(np.pi * np.clip(t / max(dur, 1e-3), 0, 1))
    noise = rng.standard_normal(n)
    sos = sig.butter(2, [1400 / (SR / 2), 4200 / (SR / 2)], btype='band', output='sos')
    bn = sig.sosfilt(sos, noise)
    x = (sig_ * 0.42 + bn * breath) * env
    return x * gain


def erhu(midi, dur, rng, gain=1.0, slide_from=None, slide_time=0.1, vib=5.5, vib_depth=0.011):
    """二胡：锯齿感加性谐波 + 低通 + 装饰滑音/颤音 + 轻微弓噪。"""
    freq = hz(midi)
    n = int(dur * SR)
    t = np.arange(n) / SR
    if slide_from is not None:
        f0 = hz(slide_from)
        ramp = np.clip(t / max(slide_time, 1e-3), 0.0, 1.0)
        base = f0 * (freq / f0) ** ramp
    else:
        base = np.full(n, freq)
    vib_env = np.clip((t - 0.12) / 0.35, 0.0, 1.0)
    base = base * (1.0 + vib_depth * np.sin(2 * np.pi * vib * t) * vib_env)
    phase = 2 * np.pi * np.cumsum(base) / SR
    sig_ = np.zeros(n)
    for k in range(1, 15):
        sig_ += (1.0 / k) * np.sin(k * phase)
    sig_ *= 0.24
    sos = sig.butter(2, 2300 / (SR / 2), output='sos')
    sig_ = sig.sosfilt(sos, sig_)
    env = np.minimum(1.0, t / 0.045) * np.minimum(1.0, (dur - t) / 0.14)
    env *= 0.82 + 0.18 * np.sin(np.pi * np.clip(t / max(dur, 1e-3), 0, 1))
    bow = rng.standard_normal(n)
    sos2 = sig.butter(2, [800 / (SR / 2), 2800 / (SR / 2)], btype='band', output='sos')
    bow = sig.sosfilt(sos2, bow) * 0.025
    x = (sig_ + bow) * env
    return x * gain


def bell(midi, dur=3.0, rng=None, gain=1.0, partials=(1.0, 2.76, 5.4, 8.9),
         amps=(1.0, 0.42, 0.22, 0.10), decays=(1.2, 2.0, 3.6, 5.5)):
    freq = hz(midi)
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for p, a, d in zip(partials, amps, decays):
        s += a * np.sin(2 * np.pi * freq * p * t) * np.exp(-t * d)
    # 敲击瞬态
    click = rng.standard_normal(int(0.012 * SR)) * np.linspace(1, 0, int(0.012 * SR))
    s[:len(click)] += click * 0.12
    s[:64] *= np.linspace(0, 1, 64)
    return norm(s, 1.0) * gain


def qing(midi, dur=2.6, rng=None, gain=1.0):
    return bell(midi, dur, rng, gain, partials=(1.0, 2.76, 5.0), amps=(1.0, 0.3, 0.12),
                decays=(1.5, 2.6, 4.2))


def muyu(freq=520.0, rng=None, gain=1.0):
    """木鱼：短促正弦 + 带通噪声点击。"""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * freq * t) * np.exp(-t * 42.0)
    s += 0.45 * np.sin(2 * np.pi * freq * 2.02 * t) * np.exp(-t * 60.0)
    nb = rng.standard_normal(n)
    sos = sig.butter(2, [1200 / (SR / 2), 3200 / (SR / 2)], btype='band', output='sos')
    s += sig.sosfilt(sos, nb) * np.exp(-t * 80.0) * 0.5
    s[:32] *= np.linspace(0, 1, 32)
    return norm(s, 1.0) * gain


def bangzi(rng, freq=1750.0, gain=1.0):
    n = int(0.07 * SR)
    t = np.arange(n) / SR
    nb = rng.standard_normal(n)
    sos = sig.butter(2, [freq * 0.7 / (SR / 2), freq * 1.5 / (SR / 2)], btype='band', output='sos')
    s = sig.sosfilt(sos, nb) * np.exp(-t * 95.0) * 0.8
    s += np.sin(2 * np.pi * freq * t) * np.exp(-t * 70.0) * 0.35
    s[:24] *= np.linspace(0, 1, 24)
    return norm(s, 1.0) * gain


def drum(f0=118.0, f1=44.0, dur=0.42, rng=None, gain=1.0, noise_amt=0.35):
    """堂鼓/大鼓：正弦下扫 + 低通噪声鼓皮。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 20.0)
    phase = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(phase) * np.exp(-t * 10.0)
    nb = rng.standard_normal(n)
    sos = sig.butter(2, 500 / (SR / 2), output='sos')
    s += sig.sosfilt(sos, nb) * np.exp(-t * 30.0) * noise_amt
    s[:48] *= np.linspace(0, 1, 48)
    return norm(s, 1.0) * gain


def gong(freq=88.0, dur=2.8, rng=None, gain=1.0):
    """大锣：非谐分音群 + 噪声扫频。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    ratios = [1.0, 1.48, 2.05, 2.62, 3.3, 4.1, 5.2]
    amps = [1.0, 0.7, 0.5, 0.42, 0.3, 0.22, 0.15]
    s = np.zeros(n)
    for r, a in zip(ratios, amps):
        s += a * np.sin(2 * np.pi * freq * r * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t * rng.uniform(1.2, 2.4))
    nb = rng.standard_normal(n)
    sos = sig.butter(2, [220 / (SR / 2), 1800 / (SR / 2)], btype='band', output='sos')
    s += sig.sosfilt(sos, nb) * np.exp(-t * 2.0) * 0.45
    # 起音扫频鼓包
    s[:int(0.04 * SR)] *= np.linspace(0.3, 1.0, int(0.04 * SR))
    return norm(s, 1.0) * gain


# ---------------------------------------------------------------- mixing / fx

def add(buf, start_sec, mono, pan=0.5, gain=1.0):
    """等功率声像写入立体声缓冲区。"""
    start = int(round(start_sec * SR))
    if start >= len(buf):
        return
    n = min(len(mono), len(buf) - start)
    if n <= 0:
        return
    m = mono[:n] * gain
    pan = float(np.clip(pan, 0.0, 1.0))
    gl = math.cos(pan * math.pi / 2)
    gr = math.sin(pan * math.pi / 2)
    buf[start:start + n, 0] += m * gl
    buf[start:start + n, 1] += m * gr


def make_reverb_ir(rng, dur=1.9, decay=3.2, lp=4800.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.exp(-t * decay)
    noise = rng.standard_normal(n)
    sos = sig.butter(2, lp / (SR / 2), output='sos')
    ir = sig.sosfilt(sos, noise) * env
    # 早期反射
    ir[:int(0.03 * SR)] *= 0.4
    ir /= math.sqrt(float(np.sum(ir ** 2)) + 1e-9)
    return ir


def apply_reverb(stereo, rng, wet=0.22, dur=1.9, decay=3.2, lp=4800.0):
    mono = (stereo[:, 0] + stereo[:, 1]) * 0.5
    irL = make_reverb_ir(np.random.default_rng(rng.integers(0, 1 << 30)), dur, decay, lp)
    irR = make_reverb_ir(np.random.default_rng(rng.integers(0, 1 << 30)), dur, decay, lp * 0.92)
    wl = sig.fftconvolve(mono, irL)
    wr = sig.fftconvolve(mono, irR)
    out = np.zeros((max(len(stereo), len(wl)), 2))
    out[:len(stereo)] += stereo
    out[:len(wl), 0] += wl * wet
    out[:len(wr), 1] += wr * wet
    return out


def fold_loop(buf, loop_sec):
    """把循环末尾溢出的余音折回开头，得到无缝循环。"""
    L = int(round(loop_sec * SR))
    out = buf[:L].copy()
    rest = buf[L:]
    i = 0
    while i < len(rest):
        chunk = rest[i:i + L]
        out[:len(chunk)] += chunk
        i += L
    return out


def master(buf, peak=0.88, hp=30.0):
    sos = sig.butter(2, hp / (SR / 2), btype='high', output='sos')
    buf = sig.sosfilt(sos, buf, axis=0)
    # 软限幅（轻微）
    buf = np.tanh(buf * 1.15) / 1.15
    mx = np.max(np.abs(buf))
    if mx > 0:
        buf = buf * (peak / mx)
    return buf


def write_wav(path, stereo):
    data = np.clip(stereo, -1.0, 1.0)
    pcm = (data * 32767.0).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def encode(wav_path, mp3_path, ogg_path):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav_path,
                    '-codec:a', 'libmp3lame', '-b:a', '128k', '-ar', str(SR), mp3_path], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav_path,
                    '-codec:a', 'libvorbis', '-q:a', '4', '-ar', str(SR), ogg_path], check=True)


# ---------------------------------------------------------------- compositions

def render_camp(out_dir, rng):
    """营地首页《一路向西 · 启程》：D 宫五声，76 BPM，8 小节循环（约 25.3s）。"""
    bpm = 76.0
    beat = 60.0 / bpm
    bars = 8
    loop_sec = bars * 4 * beat
    tail = 4.0
    buf = np.zeros((int((loop_sec + tail) * SR), 2))

    # 古筝主旋律（beat, dur_beats, midi）
    mel = [
        (0, 1.0, 59), (1, 0.5, 62), (1.5, 0.5, 64), (2, 1.0, 66), (3, 1.0, 69),
        (4, 1.5, 66), (5.5, 0.5, 64), (6, 2.0, 62),
        (8, 0.5, 69), (8.5, 0.5, 71), (9, 1.0, 74), (10, 0.5, 71), (10.5, 0.5, 69), (11, 1.0, 66),
        (12, 1.0, 64), (13, 1.0, 66), (14, 2.0, 62),
        (16, 1.0, 59), (17, 0.5, 62), (17.5, 0.5, 64), (18, 1.0, 66), (19, 1.0, 69),
        (20, 1.5, 71), (21.5, 0.5, 69), (22, 1.0, 66), (23, 1.0, 64),
        (24, 0.5, 62), (24.5, 0.5, 64), (25, 1.0, 66), (26, 1.0, 69), (27, 0.5, 71), (27.5, 0.5, 69),
        (28, 1.0, 66), (29, 1.0, 64), (30, 2.0, 62),
    ]
    for i, (b, d, m) in enumerate(mel):
        note = guzheng(m, max(d * beat * 1.7, 0.5), rng, gain=0.68, bright=0.55)
        add(buf, b * beat, note, pan=0.46, gain=0.95)

    # 笛子对句（后 4 小节）
    flute_notes = [
        (16, 1.5, 74), (17.5, 0.5, 76), (18, 1.0, 78), (19, 1.0, 81),
        (20, 1.0, 81), (21, 1.0, 78), (22, 2.0, 76),
        (24, 2.0, 74), (26, 1.0, 76), (27, 1.0, 78),
        (28, 1.0, 76), (29, 3.0, 74),
    ]
    for (b, d, m) in flute_notes:
        note = flute(m, d * beat * 1.05 + 0.25, rng, gain=0.46, vib=5.0, vib_depth=0.006, breath=0.09)
        add(buf, b * beat, note, pan=0.62, gain=1.0)

    # 古琴低音根音
    bass = [(0, 50), (4, 47), (8, 45), (12, 50), (16, 50), (20, 47), (24, 45), (28, 50)]
    for (b, m) in bass:
        note = guqin(m, 3.2, rng, gain=0.62)
        add(buf, b * beat, note, pan=0.5, gain=1.0)

    # 木鱼轻点（每两拍一次）
    for bar in range(bars):
        base = bar * 4 * beat
        add(buf, base, muyu(520, rng, 0.25), pan=0.58, gain=0.5)
        add(buf, base + 2 * beat, muyu(500, rng, 0.18), pan=0.58, gain=0.5)

    # 磬（循环头、中段）
    add(buf, 0.02, qing(81, 2.8, rng, 0.5), pan=0.68, gain=0.7)
    add(buf, 16 * beat, qing(74, 2.4, rng, 0.35), pan=0.66, gain=0.6)

    # 远山风声（低通噪声床）
    n = int((loop_sec + tail) * SR)
    t = np.arange(n) / SR
    wind = rng.standard_normal(n)
    sos = sig.butter(2, 700 / (SR / 2), output='sos')
    wind = sig.sosfilt(sos, wind)
    wind *= (0.55 + 0.45 * np.sin(2 * np.pi * t / (loop_sec / 2.0) + 0.6)) * 0.035
    add(buf, 0, wind, pan=0.5, gain=1.0)

    wet = apply_reverb(buf, rng, wet=0.26, dur=2.2, decay=2.8, lp=4200.0)
    looped = fold_loop(wet, loop_sec)
    looped = master(looped, 0.86)
    return looped, loop_sec, bpm


def render_battle(out_dir, rng):
    """普通战斗《妖风起》：A 羽五声，116 BPM，8 小节循环（约 16.6s）。"""
    bpm = 116.0
    beat = 60.0 / bpm
    bars = 8
    loop_sec = bars * 4 * beat
    tail = 3.0
    buf = np.zeros((int((loop_sec + tail) * SR), 2))

    # 二胡主旋律（beat, dur_beats, midi），长音带滑音
    mel = [
        (0, 0.5, 69), (0.5, 0.5, 69), (1, 0.5, 72), (1.5, 0.5, 69), (2, 1.0, 67), (3, 1.0, 69),
        (4, 1.0, 67), (5, 0.5, 64), (5.5, 1.5, 67), (7, 1.0, 64),
        (8, 0.5, 69), (8.5, 0.5, 69), (9, 0.5, 72), (9.5, 0.5, 74), (10, 1.0, 76), (11, 1.0, 74),
        (12, 1.0, 76), (13, 0.5, 74), (13.5, 0.5, 72), (14, 2.0, 69),
        (16, 0.5, 69), (16.5, 0.5, 69), (17, 0.5, 72), (17.5, 0.5, 69), (18, 1.0, 67), (19, 1.0, 64),
        (20, 0.5, 64), (20.5, 0.5, 67), (21, 1.0, 69), (22, 1.0, 72), (23, 1.0, 74),
        (24, 0.5, 76), (24.5, 0.5, 74), (25, 0.5, 72), (25.5, 0.5, 74), (26, 1.0, 76), (27, 1.0, 79),
        (28, 0.5, 76), (28.5, 0.5, 74), (29, 1.0, 72), (30, 2.0, 69),
    ]
    prev_m = None
    for (b, d, m) in mel:
        slide = prev_m if (prev_m is not None and d >= 1.0 and abs(prev_m - m) >= 2) else None
        note = erhu(m, d * beat + 0.10, rng, gain=0.60, slide_from=slide, slide_time=0.11)
        add(buf, b * beat, note, pan=0.44, gain=1.0)
        prev_m = m

    # 琵琶固定音型（八分/十六分短促）
    ost = [57, 64, 57, 60, 57, 64, 57, 62]  # A3 E4 A3 C4 A3 E4 A3 D4
    for bar in range(bars):
        for i in range(8):
            m = ost[(i + (bar % 2) * 2) % 8]
            t0 = bar * 4 * beat + i * 0.5 * beat
            add(buf, t0, pipa(m, 0.34, rng, 0.42), pan=0.66, gain=0.9)
            # 第 5-8 小节加十六分回应
            if bar >= 4 and i % 2 == 1:
                add(buf, t0 + 0.25 * beat, pipa(m + 12, 0.22, rng, 0.24), pan=0.68, gain=0.8)

    # 低音（八度脉冲）
    roots = [45, 43, 45, 48, 45, 43, 45, 45]
    for bar in range(bars):
        base = bar * 4 * beat
        r = roots[bar]
        for off, dur in ((0, 0.7), (2.0, 0.6), (3.5, 0.5)):
            f = hz(r)
            n = int(dur * beat * SR * 1.4)
            t = np.arange(n) / SR
            saw = 2 * ((f * t) % 1.0) - 1
            sos = sig.butter(2, 380 / (SR / 2), output='sos')
            bass = sig.sosfilt(sos, saw)
            env = np.minimum(1, t / 0.012) * np.exp(-t * 7.5)
            add(buf, base + off * beat, norm(bass * env, 0.9), pan=0.5, gain=0.5)

    # 鼓组与梆子
    for bar in range(bars):
        base = bar * 4 * beat
        # 大鼓：拍点 + 切分
        for off, g in ((0.0, 0.62), (2.0, 0.5), (2.5, 0.42), (3.5, 0.55)):
            add(buf, base + off * beat, drum(122, 46, 0.38, rng, 1.0, 0.32), pan=0.5, gain=g)
        # 梆子
        for off in (1.0, 1.5, 3.0, 3.75):
            add(buf, base + off * beat, bangzi(rng, 1780, 0.3), pan=0.6, gain=0.55)
        # 第 5-8 小节加密十六分木鱼
        if bar >= 4:
            for i in range(16):
                add(buf, base + i * 0.25 * beat, muyu(620, rng, 0.10), pan=0.64, gain=0.45)

    # 锣（循环头与中段）
    add(buf, 0.0, gong(86, 2.6, rng, 0.5), pan=0.5, gain=0.65)
    add(buf, 16 * beat, gong(92, 2.2, rng, 0.34), pan=0.52, gain=0.55)

    wet = apply_reverb(buf, rng, wet=0.15, dur=1.5, decay=4.0, lp=5200.0)
    looped = fold_loop(wet, loop_sec)
    looped = master(looped, 0.88)
    return looped, loop_sec, bpm


# ---------------------------------------------------------------- entry

PREVIEW_HTML = """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>一路向西 · 古风纯音乐样曲试听</title>
<style>
body{margin:0;background:#1c1611;color:#f2e6cf;font-family:system-ui,"Noto Sans SC",sans-serif;padding:28px 20px 60px}
h1{font-size:22px;margin:0 0 6px;letter-spacing:2px}
.sub{color:#c9b28a;font-size:13px;margin-bottom:26px}
.card{background:#2a2117;border:1px solid #5b452a;border-radius:14px;padding:18px 20px;margin:0 0 18px;max-width:680px}
.card h2{font-size:17px;margin:0 0 4px;color:#ffd98f}
.meta{font-size:12px;color:#bfa983;margin:0 0 10px}
.desc{font-size:13px;line-height:1.7;color:#e7d8bc;margin:0 0 12px}
audio{width:100%;filter:sepia(.3) saturate(.8)}
</style></head><body>
<h1>一路向西 · 古风纯音乐样曲（2 首）</h1>
<div class="sub">先试听确认听感与场景联想，确认后再按全页面独立批量制作。纯合成无外部素材。</div>
__CARDS__
</body></html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='.tmp-check/music-preview')
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    out_dir = args.out
    os.makedirs(out_dir, exist_ok=True)
    cards = []
    jobs = [
        ('camp', '营地首页《一路向西 · 启程》', 'D 宫五声 · 76 BPM · 8 小节（约 25.3 秒循环）',
         '古筝上行三连进（6, 1 2 3）为母题，笛子后四小节对句，古琴低音与轻木鱼铺底，磬一声开场——晨光、笃定、迈步启程。',
         render_camp),
        ('battle', '普通战斗《妖风起》', 'A 羽五声 · 116 BPM · 8 小节（约 16.6 秒循环）',
         '二胡滑音绕圈动机 + 琵琶固定音型 + 大鼓切分 + 梆子与木鱼，锣开阵——兵刃相交、妖潮压上。',
         render_battle),
    ]
    for name, title, meta, desc, fn in jobs:
        if args.only and args.only != name:
            continue
        rng = np.random.default_rng(20261221 if name == 'camp' else 20261222)
        stereo, loop_sec, bpm = fn(out_dir, rng)
        wav = os.path.join(out_dir, name + '.wav')
        mp3 = os.path.join(out_dir, name + '.mp3')
        ogg = os.path.join(out_dir, name + '.ogg')
        write_wav(wav, stereo)
        encode(wav, mp3, ogg)
        rms = float(np.sqrt(np.mean(stereo ** 2)))
        peak = float(np.max(np.abs(stereo)))
        print(f'{name}: {loop_sec:.2f}s bpm={bpm:.0f} peak={peak:.3f} rms={rms:.4f} '
              f'mp3={os.path.getsize(mp3)//1024}KB ogg={os.path.getsize(ogg)//1024}KB')
        cards.append(f'<div class="card"><h2>{title}</h2><div class="meta">{meta}</div>'
                     f'<p class="desc">{desc}</p>'
                     f'<audio controls loop preload="metadata" src="{name}.mp3"></audio></div>')
    html = PREVIEW_HTML.replace('__CARDS__', '\n'.join(cards))
    with open(os.path.join(out_dir, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(html)


if __name__ == '__main__':
    main()
