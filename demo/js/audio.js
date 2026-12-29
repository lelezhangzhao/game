/* 程序化音效：WebAudio 实时合成，无音频资源文件
 * 用法：XY.Sound.play('hit'|'crit'|'hurt'|'cast'|'ult'|'kill'|'roar'|'death'|'upgrade'|'upgradeBig'|'ringDing', vol, { pitch })
 * 静音：?sound=0 或 XY.Sound.setOn(false)；移动端需在首次手势后 unlock()
 */
XY.Sound = (function () {
  var ctx = null, master = null, noise = null;
  var ON = true;
  try { if (/[?&]sound=0/.test(location.search)) ON = false; } catch (e) {}
  var last = {}, battleBus, uiBus, output;
  var levels = { masterVolume: 100, battleVolume: 100, uiVolume: 100 };

  function configure(settings) {
    Object.keys(levels).forEach(function (key) {
      if (Number.isFinite(settings[key])) levels[key] = Math.max(0, Math.min(100, settings[key]));
    });
    if (!ctx) return;
    function adjust(node, value) {
      var p = node.gain;
      if (p.setTargetAtTime) p.setTargetAtTime(value, ctx.currentTime, 0.02);
      else p.value = value;
    }
    adjust(master, levels.masterVolume / 200);
    adjust(battleBus, levels.battleVolume / 100);
    adjust(uiBus, levels.uiVolume / 100);
  }

  // 只负责建/恢复共享 AudioContext，不受音效开关影响（背景音乐复用同一上下文与压缩器）。
  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      battleBus = ctx.createGain();
      uiBus = ctx.createGain();
      battleBus.connect(master);
      uiBus.connect(master);
      master.gain.value = levels.masterVolume / 200;
      battleBus.gain.value = levels.battleVolume / 100;
      uiBus.gain.value = levels.uiVolume / 100;
      var comp = ctx.createDynamicsCompressor();   // 防叠加爆音
      master.connect(comp);
      comp.connect(ctx.destination);
      // 预生成 0.6s 白噪声（挥击/命中/鼓点底噪复用）
      var len = Math.floor(ctx.sampleRate * 0.6);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noise.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    return ctx;
  }

  function ensure() {
    if (!ON) return null;
    return ensureCtx();
  }

  function env(g, t0, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function tone(f0, f1, dur, type, vol, delay) {
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    env(g, t0, 0.006, dur, vol || 0.15);
    o.connect(g); g.connect(output === 'ui' ? uiBus : battleBus);
    o.start(t0); o.stop(t0 + dur + 0.06);
  }

  function hiss(freq, q, dur, vol, delay) {
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var src = c.createBufferSource(); src.buffer = noise;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.35), t0 + dur);
    bp.Q.value = q || 1.2;
    var g = c.createGain();
    env(g, t0, 0.004, dur, vol || 0.12);
    src.connect(bp); bp.connect(g); g.connect(output === 'ui' ? uiBus : battleBus);
    src.start(t0); src.stop(t0 + dur + 0.06);
  }

  function throttle(name, ms) {
    var now = Date.now();
    if (last[name] && now - last[name] < ms) return false;
    last[name] = now;
    return true;
  }

  function play(name, v, o) {
    if (!ON) return;
    output = name === 'upgrade' || name === 'upgradeBig' ? 'ui' : 'battle';
    var vol = v != null ? v : 1;
    if (name === 'hit') {
      if (!throttle('hit', 35)) return;
      hiss(900, 1.2, 0.07, 0.10 * vol);
      tone(150, 60, 0.09, 'sine', 0.16 * vol);
    } else if (name === 'crit') {
      if (!throttle('crit', 50)) return;
      hiss(2400, 2, 0.06, 0.10 * vol);
      tone(900, 620, 0.14, 'triangle', 0.14 * vol);
      tone(1340, 980, 0.10, 'sine', 0.08 * vol, 0.012);
      tone(120, 50, 0.12, 'sine', 0.14 * vol);
    } else if (name === 'hurt') {
      if (!throttle('hurt', 60)) return;
      tone(210, 90, 0.10, 'sine', 0.10 * vol);
    } else if (name === 'upgrade') {
      if (!throttle('upgrade', 80)) return;
      hiss(2000, 1.6, 0.08, 0.06 * vol);
      tone(660, 990, 0.16, 'triangle', 0.12 * vol);
      tone(990, 1320, 0.12, 'sine', 0.07 * vol, 0.05);
    } else if (name === 'upgradeBig') {
      hiss(1800, 1.5, 0.22, 0.09 * vol);
      tone(440, 880, 0.2, 'triangle', 0.13 * vol);
      tone(660, 1320, 0.18, 'triangle', 0.11 * vol, 0.09);
      tone(880, 1760, 0.16, 'sine', 0.09 * vol, 0.18);
    } else if (name === 'cast') {
      if (!throttle('cast', 70)) return;
      hiss(1600, 1.6, 0.12, 0.07 * vol);
      tone(320, 720, 0.12, 'sine', 0.05 * vol);
    } else if (name === 'ult') {
      hiss(500, 0.8, 0.28, 0.12 * vol);
      tone(60, 38, 0.45, 'sawtooth', 0.18 * vol);
      tone(220, 440, 0.22, 'sine', 0.08 * vol, 0.03);
    } else if (name === 'kill') {
      if (!throttle('kill', 70)) return;
      hiss(700, 0.9, 0.16, 0.09 * vol);
      tone(110, 40, 0.2, 'sine', 0.12 * vol);
    } else if (name === 'roar') {
      if (!throttle('roar', 300)) return;
      tone(85, 55, 0.5, 'sawtooth', 0.14 * vol);
      tone(130, 70, 0.45, 'square', 0.05 * vol, 0.02);
    } else if (name === 'death') {
      tone(300, 90, 0.35, 'sine', 0.10 * vol);
    } else if (name === 'ringDing') {
      if (!throttle('ringDing', 80)) return;
      var pt = o && Number.isFinite(o.pitch) && o.pitch > 0 ? Math.min(2, Math.max(0.5, o.pitch)) : 1;
      hiss(3600 * pt, 3.2, 0.035, 0.05 * vol);
      tone(2100 * pt, 1760 * pt, 0.30, 'sine', 0.11 * vol);
      tone(3150 * pt, 2700 * pt, 0.15, 'sine', 0.045 * vol);
      tone(1180 * pt, 990 * pt, 0.42, 'triangle', 0.09 * vol, 0.07);
      tone(590 * pt, 480 * pt, 0.20, 'sine', 0.045 * vol, 0.07);
      tone(150, 58, 0.09, 'sine', 0.12 * vol);
    }
  }

  function unlock() { if (ON) ensureCtx(); }

  return {
    play: play, unlock: unlock, ensureCtx: ensureCtx, configure: configure,
    context: function () { return ctx; },
    master: function () { return master; },
    noise: function () { return noise; },
    setOn: function (v) { ON = !!v; },
    isOn: function () { return ON; }
  };
})();
