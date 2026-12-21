/*
 * 背景音乐：与 XY.Sound 共享 AudioContext 与压缩器。
 * 主路径：按 XY.MusicManifest 台账播放各页面独立古风预渲染曲（assets/music/<scene>.mp3），
 *   HTMLAudio 解码为 AudioBuffer 后循环播放，双 deck 交叉淡化，已解码缓冲做 LRU 缓存与邻接预取。
 * 兜底：无解码能力、资源缺失或 ?music=synth 时回退到实时合成五声曲（camp/inn/battle/boss），
 *   逻辑场景名仍保持当前页面 id，界面与测试口径一致。
 * 场景：见 demo/js/music-manifest.js（营地/取经图/战前/队伍/装备/我的/云存档/续关/胜利结算/失败结算/
 *   客栈/签到/活跃/离线/历练/历练告捷/副本中断/万象/寻宝/时装/图鉴/战斗/妖王）。
 * 用法：XY.Music.scene(name) / battleStart(boss) / battleVariant('boss') / battleEnd(win)
 * 静音：?music=0 或 XY.Music.setOn(false)；强制合成：?music=synth；首次手势后 unlock()
 */
XY.Music = (function () {
  var ctx = null, bus = null, cueBus = null;
  var ON = true;
  try { if (/[?&]music=0/.test(location.search)) ON = false; } catch (e) {}
  var SYNTH_ONLY = false;
  try { SYNTH_ONLY = /[?&]music=synth(?:&|$)/.test(location.search); } catch (e) {}
  var MF = (typeof XY !== 'undefined' && XY.MusicManifest) || null;
  var SCENES = (MF && MF.scenes) || {};
  var unlocked = false;
  var desired = null;      // 目标场景（逻辑页面 id）
  var current = null;      // 当前实际播放场景或 cue 名
  var engine = null;       // 'asset' | 'synth' | null
  var cueName = null;
  var cueTimer = null;
  var playing = false;
  var ducked = false;
  var paused = {};         // reason -> true
  var timer = null;
  var track = null;        // 程序化兜底曲
  var step = 0;
  var nextTime = 0;
  var transitions = 0;
  var events = [];
  var decks = [];          // 正在播放的音频资源 deck {src, gain, scene}
  var assets = {};         // scene -> { state: idle|loading|ready|failed, buffer, waiters }
  var cacheOrder = [];
  var assetPending = null;
  var BASE_GAIN = 0.55, DUCK = 0.35;
  var LOOKAHEAD = 0.16, TICK_MS = 25, STEP_FADE = 0.28, CUE_MS = 1550;
  var XFADE = 0.45, CACHE_MAX = 6;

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
      drums: { pattern: drumPat('k.x.k.x. k.x.k.xk k.x.k.x. k.x.k.x.'), vol: 0.045, freq: 1250 }
    }
  };

  var CUE_NOTES = {
    settleWin: [[0, 62], [0.12, 64], [0.24, 66], [0.36, 69], [0.48, 71], [0.64, 74], [0.86, 74]],
    settleFail: [[0, 69], [0.22, 66], [0.44, 64], [0.66, 62], [0.9, 50]]
  };
  // 非战斗页面切换优先级低；战斗中最高，可抢占过场短句。
  var PRIORITY = { battle: 40, boss: 40 };
  // 无资源时的程序化兜底映射（全部场景都有对应兜底，保证任意页面都有声音）。
  var SYNTH_FALLBACK = {
    camp: 'camp', atlas: 'camp', prep: 'camp', team: 'camp', bag: 'camp',
    profile: 'camp', cloud: 'camp', recovery: 'camp', settleWin: 'camp', settleFail: 'camp',
    inn: 'inn', sign: 'inn', activity: 'inn', offline: 'inn',
    dungeon: 'inn', dungeonWin: 'inn', dungeonFail: 'inn',
    world: 'inn', gacha: 'inn', wardrobe: 'inn', codex: 'inn',
    battle: 'battle', boss: 'boss'
  };
  for (var sn in SCENES) {
    if (SCENES[sn] && SCENES[sn].synth && TRACKS[SCENES[sn].synth]) SYNTH_FALLBACK[sn] = SCENES[sn].synth;
  }

  function isScene(name) { return !!(SCENES[name] || TRACKS[name]); }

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

  /* ---------------- 预渲染音频资源：加载、缓存、预取 ---------------- */

  function assetAvailable(name) {
    if (!ctx || SYNTH_ONLY || !SCENES[name]) return false;
    if (typeof fetch !== 'function') return false;
    if (typeof ctx.decodeAudioData !== 'function') return false;
    return true;
  }

  function touchCache(name) {
    cacheOrder = cacheOrder.filter(function (x) { return x !== name; });
    cacheOrder.push(name);
    while (cacheOrder.length > CACHE_MAX) {
      var idx = -1;
      for (var i = 0; i < cacheOrder.length; i++) {
        var n = cacheOrder[i];
        if (n !== desired && n !== current && n !== assetPending) { idx = i; break; }
      }
      if (idx < 0) break;
      var gone = cacheOrder.splice(idx, 1)[0];
      if (assets[gone] && assets[gone].state === 'ready') delete assets[gone];
    }
  }

  function finishLoad(name, buf) {
    var rec = assets[name];
    if (!rec) return;
    if (buf) {
      rec.state = 'ready';
      rec.buffer = buf;
      touchCache(name);
      log('assetReady', name);
    } else {
      rec.state = 'failed';
      rec.buffer = null;
      log('assetFail', name);
    }
    var waiters = rec.waiters;
    rec.waiters = [];
    for (var i = 0; i < waiters.length; i++) {
      try { waiters[i](buf || null); } catch (e) {}
    }
  }

  function loadAsset(name, done) {
    if (!SCENES[name]) { done(null); return; }
    var rec = assets[name];
    if (!rec) rec = assets[name] = { state: 'idle', buffer: null, waiters: [] };
    if (rec.state === 'ready') { touchCache(name); done(rec.buffer); return; }
    if (rec.state === 'failed') { done(null); return; }
    rec.waiters.push(done);
    if (rec.state === 'loading') return;
    rec.state = 'loading';
    var base = (MF && MF.base) || 'assets/music/';
    var ext = (MF && MF.ext) || '.mp3';
    var url = base + name + ext;
    try {
      fetch(url).then(function (res) {
        if (!res || res.ok === false || (res.status && (res.status < 200 || res.status >= 300))) {
          throw new Error('http');
        }
        return res.arrayBuffer();
      }).then(function (ab) {
        return new Promise(function (resolve, reject) {
          var settled = false;
          var ok = function (b) { if (!settled) { settled = true; resolve(b || null); } };
          var bad = function (e) { if (!settled) { settled = true; reject(e || new Error('decode')); } };
          try {
            var ret = ctx.decodeAudioData(ab, ok, bad);
            if (ret && typeof ret.then === 'function') ret.then(ok, bad);
          } catch (e) { bad(e); }
        });
      }).then(function (buf) {
        if (!buf) throw new Error('empty');
        finishLoad(name, buf);
      }).catch(function () { finishLoad(name, null); });
    } catch (e) {
      finishLoad(name, null);
    }
  }

  function prefetch(names) {
    if (!ctx || SYNTH_ONLY || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
    if (!names || !names.length) return;
    for (var i = 0; i < names.length; i++) {
      (function (n) {
        if (!SCENES[n]) return;
        var rec = assets[n];
        if (rec && (rec.state === 'ready' || rec.state === 'loading' || rec.state === 'failed')) return;
        loadAsset(n, function () {});
      })(names[i]);
    }
  }

  /* ---------------- 资源 deck 播放与交叉淡化 ---------------- */

  function rampDeck(d, value, sec, now) {
    var p = d && d.gain && d.gain.gain;
    if (!p) return;
    try {
      if (p.cancelScheduledValues) p.cancelScheduledValues(now);
      if (p.setValueAtTime) p.setValueAtTime(p.value != null ? p.value : value, now);
      if (p.linearRampToValueAtTime) p.linearRampToValueAtTime(value, now + Math.max(0.01, sec));
    } catch (e) {}
  }

  function stopDecks(fade) {
    var now = ctx ? ctx.currentTime : 0;
    var sec = fade == null ? 0.12 : fade;
    for (var i = 0; i < decks.length; i++) {
      var d = decks[i];
      try {
        rampDeck(d, 0.0001, sec, now);
        if (d.src && d.src.stop) d.src.stop(now + Math.max(0.02, sec) + 0.03);
      } catch (e) {}
    }
    decks = [];
    assetPending = null;
  }

  function playAssetDeck(name, buf) {
    if (!ctx || !bus) return;
    var now = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    var entry = SCENES[name] || {};
    var end = buf.duration || 0;
    // 用台账 loopSec 作为循环终点，切掉 MP3 帧封装多出的几十毫秒，做到样本级无缝循环。
    if (entry.loopSec && entry.loopSec > 0.2 && entry.loopSec <= end + 0.05) end = entry.loopSec;
    try { src.loopStart = 0; src.loopEnd = end; } catch (e) {}
    var g = ctx.createGain();
    g.gain.value = 0.0001;
    if (g.gain.setValueAtTime) g.gain.setValueAtTime(0.0001, now);
    if (g.gain.linearRampToValueAtTime) g.gain.linearRampToValueAtTime(1, now + XFADE);
    src.connect(g);
    g.connect(bus);
    src.start(now);
    for (var i = 0; i < decks.length; i++) {
      var d = decks[i];
      try {
        rampDeck(d, 0.0001, XFADE, now);
        if (d.src && d.src.stop) d.src.stop(now + XFADE + 0.06);
      } catch (e) {}
    }
    decks = [{ src: src, gain: g, scene: name }];
    log('play', name);
  }

  function startAsset(name) {
    stopTicker();
    track = null;
    engine = 'asset';
    assetPending = name;
    current = name;
    playing = true;
    rampBus(baseGain(), 0.2);
    log('assetLoad', name);
    loadAsset(name, function (buf) {
      if (assetPending !== name || !playing || current !== name || engine !== 'asset') return;
      assetPending = null;
      if (!buf) {
        engine = 'synth';
        startSynth(name);
        return;
      }
      playAssetDeck(name, buf);
    });
  }

  /* ---------------- 程序化兜底合成 ---------------- */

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

  function startSynth(name) {
    var c = ensureNodes();
    if (!c) return;
    var key = SYNTH_FALLBACK[name] || (TRACKS[name] ? name : 'camp');
    if (!TRACKS[key]) key = 'camp';
    stopDecks(0.12);
    track = TRACKS[key];
    step = 0;
    engine = 'synth';
    current = name;
    playing = true;
    nextTime = ctx.currentTime + 0.06;
    rampBus(baseGain(), STEP_FADE);
    startTicker();
    log('start', name);
  }

  function startPlayback(name) {
    if (!canLoop()) return;
    var c = ensureNodes();
    if (!c) { playing = false; return; }
    if (assetAvailable(name)) startAsset(name);
    else startSynth(name);
  }

  function stopPlayback(fade) {
    var sec = fade == null ? 0.12 : fade;
    stopTicker();
    track = null;
    stopDecks(sec);
    engine = null;
    playing = false;
    current = null;
    if (ctx && bus) rampBus(0, sec);
  }

  /* ---------------- 过场短句（保留 API，可手动播放） ---------------- */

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
      startPlayback(desired);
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
    stopDecks(0.1);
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
    if (!isScene(name)) return;
    if (desired === name && (cueName || (current === name && playing))) return;
    desired = name;
    log('scene', name);
    if (!ON || !unlocked || isPaused()) return;
    if (cueName) {
      if ((PRIORITY[name] || 0) <= 30) return;
      clearCue();
      transitions++;
      startPlayback(name);
      return;
    }
    if (current === name && playing) return;
    transitions++;
    startPlayback(name);
  }

  function battleStart(boss) { scene(boss ? 'boss' : 'battle'); }
  function battleVariant(name) { scene(name === 'boss' || name === true ? 'boss' : 'battle'); }
  function battleEnd(win) {
    ducked = false;
    if (ctx && bus) rampBus(baseGain(), 0.12);
    // 结算/续关页面各有独立曲目：胜利进 settleWin，失败进 recovery（副本随后切 dungeonFail）。
    scene(win ? 'settleWin' : 'recovery');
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
      startPlayback(desired);
    }
    if (typeof setTimeout === 'function') {
      setTimeout(function () { prefetch(['camp', 'prep', 'battle', 'boss', 'inn', 'atlas']); }, 1200);
    }
  }

  function setOn(v) {
    v = !!v;
    if (ON === v) return;
    ON = v;
    log('on', ON);
    if (!ON) {
      clearCue();
      stopPlayback(0.1);
      if (ctx && cueBus) rampParam(cueBus.gain, 0, 0.1);
    } else if (canLoop()) {
      transitions++;
      startPlayback(desired);
    }
  }

  function suspend(reason) {
    reason = reason || 'default';
    paused[reason] = true;
    log('suspend', reason);
    clearCue();
    stopPlayback(0.12);
  }

  function resume(reason) {
    reason = reason || 'default';
    delete paused[reason];
    log('resume', reason);
    if (isPaused() || !canLoop()) return;
    transitions++;
    startPlayback(desired);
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
      engine: engine,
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
    prefetch: prefetch, status: status, log: function () { return events.slice(); }
  };
})();
