/*
 * 背景音乐：与 XY.Sound 共享 AudioContext 与压缩器，实时合成五声调式 BGM（零音频资源）。
 * 场景：camp（营地/菜单）、inn（客栈）、battle（战斗）、boss（妖王/试炼/副本）
 * 过场：cue('settleWin'|'settleFail') 短乐句，结束后回落 desired 场景
 * 用法：XY.Music.scene(name) / battleStart(boss) / battleVariant('boss') / battleEnd(win)
 * 静音：?music=0 或 XY.Music.setOn(false)；首次手势后 unlock()
 */
XY.Music = (function () {
  var ctx = null, bus = null, cueBus = null;
  var ON = true;
  try { if (/[?&]music=0/.test(location.search)) ON = false; } catch (e) {}
  var unlocked = false;
  var desired = null;      // 目标循环场景
  var current = null;      // 当前实际播放场景或 cue 名
  var cueName = null;
  var cueTimer = null;
  var playing = false;
  var ducked = false;
  var paused = {};         // reason -> true
  var timer = null;
  var track = null;
  var step = 0;
  var nextTime = 0;
  var transitions = 0;
  var events = [];
  var BASE_GAIN = 0.55, DUCK = 0.35;
  var LOOKAHEAD = 0.16, TICK_MS = 25, STEP_FADE = 0.28, CUE_MS = 1550;

  function log(ev, value) {
    events.push({ ev: ev, value: value });
    if (events.length > 80) events.shift();
  }

  function pat(s) {
    var out = [];
    var clean = s.replace(/\s+/g, '');
    for (var i = 0; i < clean.length; i++) out.push(clean.charAt(i) === '.' ? -1 : parseInt(clean.charAt(i), 10));
    return out;
  }

  function drumPat(s) { return s.replace(/\s+/g, ''); }

  // 五声调式音序：每个字符是 scale 索引，'.' 为休止；每段循环 32 个八分音符。
  var TRACKS = {
    camp: {
      bpm: 72, steps: 32,
      scale: [62, 64, 66, 69, 71, 74],   // D 宫五声：D E F# A B D
      layers: [
        { wave: 'sine', vol: 0.095, attack: 0.06, dur: 0.85,
          notes: pat('..2...3. ..4...3. ..1...2. ..0.....') },
        { wave: 'triangle', vol: 0.06, attack: 0.004, dur: 0.45,
          notes: pat('0.2.3.2. 1.2.3.2. 0.2.3.5. 1.3.2...') },
        { wave: 'sine', vol: 0.115, attack: 0.05, dur: 2.1, oct: -1,
          notes: pat('0....... 0....... 3....... 2.......') }
      ],
      drums: { pattern: drumPat('x...x... x...x... x...x... x...x...'), vol: 0.018, freq: 1700 }
    },
    inn: {
      bpm: 84, steps: 32,
      scale: [67, 69, 71, 74, 76, 79],   // G 宫五声：G A B D E G
      layers: [
        { wave: 'triangle', vol: 0.085, attack: 0.012, dur: 0.4,
          notes: pat('2.3.4.3. 2.1.0.2. 3.4.5.4. 3.2.1...') },
        { wave: 'sine', vol: 0.07, attack: 0.004, dur: 0.38,
          notes: pat('0.2.4.2. 1.3.4.3. 0.2.4.2. 1.4.3...') },
        { wave: 'sine', vol: 0.105, attack: 0.03, dur: 1.7, oct: -1,
          notes: pat('0....... 3....... 1....... 4.......') }
      ],
      drums: { pattern: drumPat('x...x... ..x.x... x...x... ..x.x...'), vol: 0.016, freq: 2200 }
    },
    battle: {
      bpm: 112, steps: 32,
      scale: [57, 60, 62, 64, 67, 69],   // A 羽五声：A C D E G A
      layers: [
        { wave: 'triangle', vol: 0.085, attack: 0.01, dur: 0.28,
          notes: pat('0.2.3.2. 0.2.4.3. 0.2.3.2. 4.3.2...') },
        { wave: 'square', vol: 0.028, attack: 0.004, dur: 0.16,
          notes: pat('0.0.2.0. 3.0.2.0. 0.0.2.0. 4.0.3.0.') },
        { wave: 'sawtooth', vol: 0.075, attack: 0.01, dur: 0.85, oct: -1,
          notes: pat('0...0... 0...0... 3...3... 2...2...') }
      ],
      drums: { pattern: drumPat('k...x... k.x.k.x. k...x... k.x.k.x.'), vol: 0.04, freq: 1500 }
    },
    boss: {
      bpm: 126, steps: 32,
      scale: [64, 67, 69, 71, 74, 76],   // E 羽五声：E G A B D E
      layers: [
        { wave: 'sawtooth', vol: 0.06, attack: 0.008, dur: 0.26,
          notes: pat('0.0.2.0. 3.2.0... 0.0.2.3. 4.3.2...') },
        { wave: 'triangle', vol: 0.04, attack: 0.004, dur: 0.16,
          notes: pat('0.0.2.0. 0.0.2.0. 3.3.2.0. 0.0.2.0.') },
        { wave: 'sawtooth', vol: 0.085, attack: 0.008, dur: 0.42, oct: -2,
          notes: pat('0.0.0.0. 0.0.0.0. 3.3.3.3. 2.2.2.2.') }
      ],
      drums: { pattern: drumPat('k.x.k.x. k.x.k.xk k.x.k.x. k.x.kxx.'), vol: 0.045, freq: 1250 }
    }
  };

  var CUE_NOTES = {
    settleWin: [[0, 62], [0.12, 64], [0.24, 66], [0.36, 69], [0.48, 71], [0.64, 74], [0.86, 74]],
    settleFail: [[0, 69], [0.22, 66], [0.44, 64], [0.66, 62], [0.9, 50]]
  };
  var PRIORITY = { camp: 10, inn: 10, battle: 40, boss: 40 };

  function isPaused() {
    for (var k in paused) if (paused[k]) return true;
    return false;
  }
  function baseGain() { return BASE_GAIN * (ducked ? DUCK : 1); }
  function canLoop() { return !!(ON && unlocked && desired && !isPaused() && !cueName); }

  function ensureNodes() {
    var c = XY.Sound && XY.Sound.ensureCtx ? XY.Sound.ensureCtx() : null;
    if (!c) return null;
    ctx = c;
    if (!bus) {
      var target = (XY.Sound.master && XY.Sound.master()) || ctx.destination;
      bus = ctx.createGain();
      bus.gain.value = 0;
      cueBus = ctx.createGain();
      cueBus.gain.value = 0;
      bus.connect(target);
      cueBus.connect(target);
    }
    return ctx;
  }

  function rampParam(param, value, sec) {
    if (!param || !ctx) return;
    var now = ctx.currentTime;
    try {
      if (param.cancelScheduledValues) param.cancelScheduledValues(now);
      if (param.setValueAtTime) param.setValueAtTime(param.value != null ? param.value : value, now);
      if (param.linearRampToValueAtTime) param.linearRampToValueAtTime(value, now + Math.max(0.01, sec));
    } catch (e) {}
  }

  function rampBus(value, sec) {
    if (bus) rampParam(bus.gain, value, sec);
  }

  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function synthNote(t, L, idx, t0) {
    if (!ctx || !bus) return;
    var midi = t.scale[idx] + (L.oct || 0) * 12;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = L.wave || 'sine';
    o.frequency.setValueAtTime(midiHz(midi), t0);
    var att = L.attack != null ? L.attack : 0.01;
    var dur = L.dur || 0.4;
    var vol = L.vol || 0.08;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dur);
    o.connect(g); g.connect(bus);
    o.start(t0); o.stop(t0 + att + dur + 0.04);
  }

  function tickHit(t0, vol, freq) {
    if (!ctx || !bus) return;
    var buf = XY.Sound && XY.Sound.noise ? XY.Sound.noise() : null;
    if (!buf) return;
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(freq || 1500, t0);
    f.Q.value = 0.9;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(t0); src.stop(t0 + 0.15);
  }

  function kickHit(t0, vol) {
    if (!ctx || !bus) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(45, t0 + 0.12);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol * 1.6, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    o.connect(g); g.connect(bus);
    o.start(t0); o.stop(t0 + 0.2);
  }

  function scheduleStep(t, idx, time) {
    for (var i = 0; i < t.layers.length; i++) {
      var L = t.layers[i], n = L.notes[idx];
      if (n >= 0) synthNote(t, L, n, time);
    }
    if (t.drums) {
      var ch = t.drums.pattern.charAt(idx);
      if (ch === 'k') kickHit(time, t.drums.vol);
      else if (ch === 'x') tickHit(time, t.drums.vol, t.drums.freq);
    }
  }

  function tick() {
    if (!ctx || !track || !playing || cueName) return;
    var now = ctx.currentTime;
    if (nextTime < now - 0.5) nextTime = now + 0.03;
    var stepDur = 60 / track.bpm / 2;
    var guard = 0;
    while (nextTime < now + LOOKAHEAD && guard++ < 16) {
      scheduleStep(track, step, nextTime);
      step = (step + 1) % track.steps;
      nextTime += stepDur;
    }
  }

  function startTicker() { if (timer == null) timer = setInterval(tick, TICK_MS); }
  function stopTicker() { if (timer != null) { clearInterval(timer); timer = null; } }

  function startLoop(name) {
    var c = ensureNodes();
    if (!c) return;
    track = TRACKS[name];
    step = 0;
    current = name;
    playing = true;
    nextTime = ctx.currentTime + 0.06;
    rampBus(baseGain(), STEP_FADE);
    startTicker();
    log('start', name);
  }

  function stopLoop(silentFade) {
    stopTicker();
    playing = false;
    track = null;
    if (ctx && bus) rampBus(0, silentFade == null ? 0.12 : silentFade);
    current = null;
  }

  function cueNote(t0, midi) {
    if (!ctx || !cueBus) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(midiHz(midi), t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
    o.connect(g); g.connect(cueBus);
    o.start(t0); o.stop(t0 + 0.62);
  }

  function clearCue() {
    if (cueTimer != null) { clearTimeout(cueTimer); cueTimer = null; }
    if (cueBus && ctx) rampParam(cueBus.gain, 0, 0.08);
    cueName = null;
  }

  function finishCue(kind) {
    if (cueName !== kind) return;
    cueTimer = null;
    cueName = null;
    if (ctx) rampParam(cueBus.gain, 0, 0.12);
    current = null;
    if (canLoop()) {
      transitions++;
      startLoop(desired);
    } else {
      playing = false;
    }
  }

  function cue(kind) {
    if (!CUE_NOTES[kind]) return;
    if (cueTimer != null) { clearTimeout(cueTimer); cueTimer = null; }
    if (cueBus && ctx) rampParam(cueBus.gain, 0, 0.08);
    stopTicker();
    track = null;
    desired = desired || 'camp';
    cueName = kind;
    current = kind;
    playing = false;
    log('cue', kind);
    if (!ON || !unlocked || isPaused()) {
      cueName = null;
      current = null;
      return;
    }
    var c = ensureNodes();
    if (!c) { cueName = null; current = null; return; }
    transitions++;
    playing = true;
    rampBus(0, 0.1);
    rampParam(cueBus.gain, 1, 0.02);
    var t0 = ctx.currentTime + 0.04;
    var notes = CUE_NOTES[kind];
    for (var i = 0; i < notes.length; i++) cueNote(t0 + notes[i][0], notes[i][1]);
    cueTimer = setTimeout(function () { finishCue(kind); }, CUE_MS);
  }

  function scene(name) {
    if (!TRACKS[name]) return;
    if (desired === name && (cueName || current === name)) return;
    desired = name;
    log('scene', name);
    if (!ON || !unlocked || isPaused()) return;
    if (cueName) {
      if ((PRIORITY[name] || 0) <= 30) return;
      clearCue();
      transitions++;
      startLoop(name);
      return;
    }
    transitions++;
    startLoop(name);
  }

  function battleStart(boss) { scene(boss ? 'boss' : 'battle'); }
  function battleVariant(name) { scene(name === 'boss' || name === true ? 'boss' : 'battle'); }
  function battleEnd(win) {
    ducked = false;
    desired = 'camp';
    cue(win ? 'settleWin' : 'settleFail');
  }

  function unlock() {
    if (unlocked) {
      if (ON && ctx && ctx.state === 'suspended') {
        try {
          var p = ctx.resume();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
      return;
    }
    unlocked = true;
    log('unlock', desired || '');
    if (canLoop()) {
      transitions++;
      startLoop(desired);
    }
  }

  function setOn(v) {
    v = !!v;
    if (ON === v) return;
    ON = v;
    log('on', ON);
    if (!ON) {
      clearCue();
      stopLoop(0.1);
      if (ctx && cueBus) rampParam(cueBus.gain, 0, 0.1);
    } else if (canLoop()) {
      transitions++;
      startLoop(desired);
    }
  }

  function suspend(reason) {
    reason = reason || 'default';
    paused[reason] = true;
    log('suspend', reason);
    clearCue();
    stopLoop(0.12);
  }

  function resume(reason) {
    reason = reason || 'default';
    delete paused[reason];
    log('resume', reason);
    if (isPaused() || !canLoop()) return;
    transitions++;
    startLoop(desired);
  }

  function duck(on) {
    on = !!on;
    if (ducked === on) return;
    ducked = on;
    log('duck', on);
    if (ctx && playing && !cueName && !isPaused()) rampBus(baseGain(), 0.12);
  }

  function status() {
    return {
      on: ON,
      unlocked: unlocked,
      desired: desired,
      current: current,
      playing: playing,
      cue: cueName,
      paused: Object.keys(paused).filter(function (k) { return paused[k]; }),
      ducked: ducked,
      level: +baseGain().toFixed(4),
      step: step,
      transitions: transitions,
      context: !!ctx,
      supported: typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext)
    };
  }

  return {
    scene: scene, cue: cue, unlock: unlock, setOn: setOn, isOn: function () { return ON; },
    suspend: suspend, resume: resume, duck: duck,
    battleStart: battleStart, battleVariant: battleVariant, battleEnd: battleEnd,
    status: status, log: function () { return events.slice(); }
  };
})();
