#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""古风纯音乐离线合成公共库（纯 numpy/scipy 合成 + ffmpeg 编码）。

乐器：古筝/古琴/琵琶（Karplus-Strong）、笛/箫（加性气噪）、二胡（加性+滑音+颤音）、
编钟/磬（非谐分音）、木鱼、梆子、堂鼓、大锣，外加卷积混响、循环折返、软限幅母带。

所有曲目在脚本内直接排列「拍点 -> 乐器」事件写入立体声缓冲区，再调用 finish()
得到无缝循环（尾音折回开头）并调用 save_track() 输出 96 kbps MP3 到 demo/assets/music/。
"""
import math
import os
import subprocess
import wave

import numpy as np
import scipy.signal as sig

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_OUT = os.path.join(ROOT, 'demo', 'assets', 'music')
WAV_DIR = os.path.join(ROOT, '.tmp-check', 'music-wav')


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
    exc = bright * exc + (1.0 - bright) * np.roll(exc, 1)
    exc -= exc.mean()
    blocks = int(dur * SR / n_period) + 1
    out = np.empty(blocks * n_period, dtype=np.float64)
    prev = exc.copy()
    for b in range(blocks):
        out[b * n_period:(b + 1) * n_period] = prev
        prev = decay * ((1.0 - damp) * prev + damp * np.roll(prev, 1))
    out = out[:int(dur * SR)]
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
    s[:int(0.04 * SR)] *= np.linspace(0.3, 1.0, int(0.04 * SR))
    return norm(s, 1.0) * gain


def low_saw(midi, dur, gain=1.0, cutoff=380.0, env_decay=7.5):
    """低音锯齿根音（软低通 + 指数衰减）。"""
    f = hz(midi)
    n = int(dur * SR)
    t = np.arange(n) / SR
    saw = 2 * ((f * t) % 1.0) - 1
    sos = sig.butter(2, cutoff / (SR / 2), output='sos')
    x = sig.sosfilt(sos, saw)
    env = np.minimum(1, t / 0.012) * np.exp(-t * env_decay)
    return norm(x * env, 0.9) * gain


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
    buf = np.tanh(buf * 1.15) / 1.15
    mx = np.max(np.abs(buf))
    if mx > 0:
        buf = buf * (peak / mx)
    return buf


def make_buf(loop_sec, tail=4.0):
    """创建带尾音余量的立体声缓冲区。"""
    return np.zeros((int((loop_sec + tail) * SR), 2))


def finish(buf, loop_sec, rng, wet=0.22, rev_dur=1.9, rev_decay=3.2, rev_lp=4800.0, peak=0.88):
    """混响 -> 尾音折返无缝循环 -> 软限幅母带。"""
    wetbuf = apply_reverb(buf, rng, wet=wet, dur=rev_dur, decay=rev_decay, lp=rev_lp)
    looped = fold_loop(wetbuf, loop_sec)
    return master(looped, peak)


def write_wav(path, stereo):
    data = np.clip(stereo, -1.0, 1.0)
    pcm = (data * 32767.0).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def save_track(name, stereo, loop_sec, out_dir=None, bitrate='96k', keep_wav=True):
    """写 MP3 到 demo/assets/music/<name>.mp3（临时 WAV 放 .tmp-check/music-wav/）。"""
    out_dir = out_dir or DEFAULT_OUT
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(WAV_DIR, exist_ok=True)
    wav = os.path.join(WAV_DIR, name + '.wav')
    mp3 = os.path.join(out_dir, name + '.mp3')
    write_wav(wav, stereo)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav,
                    '-codec:a', 'libmp3lame', '-b:a', bitrate, '-ar', str(SR), mp3], check=True)
    if not keep_wav:
        try:
            os.remove(wav)
        except OSError:
            pass
    rms = float(np.sqrt(np.mean(stereo ** 2)))
    peak = float(np.max(np.abs(stereo)))
    size = os.path.getsize(mp3)
    print(f'{name}: {loop_sec:.2f}s peak={peak:.3f} rms={rms:.4f} mp3={size // 1024}KB')
    return {'id': name, 'loopSec': round(loop_sec, 3), 'peak': round(peak, 3),
            'rms': round(rms, 4), 'bytes': size, 'mp3': mp3}
