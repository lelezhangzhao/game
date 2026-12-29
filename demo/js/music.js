/*
 * 背景音乐：与 XY.Sound 共享 AudioContext 与压缩器。
 * 主路径：按 XY.MusicManifest 台账播放各页面独立古风预渲染曲（assets/music/<scene>.mp3），
 *   WebAudio 解码为 AudioBuffer 后循环播放，双 deck 交叉淡化，已解码缓冲做 LRU 缓存与邻接预取。
 * 兜底：无解码能力、资源缺失或 ?music=synth 时回退到实时合成五声曲（camp/inn/battle/boss），
 *   逻辑场景名仍保持当前页面 id，界面与测试口径一致。
 * 资源和合成共用音频时钟；叠加同调环境、战斗声部和可跳过的事件短句。
 * 用法：XY.Music.scene(name) / battleStart(stage, wave) / battleVariant('boss') / battleEnd(win, handledByUI)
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
  var LOOKAHEAD = 0.16, TICK_MS = 25;
  var XFADE = 1, CACHE_MAX = 6;
  var settings = { masterVolume:100, musicVolume:100, ambientVolume:100, battleVolume:100, uiVolume:100,
    dynamicMusic:true, bossIntro:true, lowPerf:false };
  var ambientBus, scoreBus, fight = null, scale, tempo, environment, arrangement, party = 1;
  var overlay = null;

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
    settleWin:'012345.5', settleFail:'3.2.1.0', login:'0.23.5', start:'032.45', sign:'2425', claim:'0135',
    offline:'3.1023', sweep:'432.05', dungeonFirst:'023.545', dungeonWin:'20345', dungeonFail:'54.210',
    silver:'313', merit:'02.4', essence:'4143', ingot:'3525', buy:'2013', wear:'3.24', codex:'412.5',
    gacha1:'102', gacha2:'0213', gacha3:'10324', gacha4:'024.35', gacha5:'0234255', gacha6:'01235435',
    equip:'3023', forgeWin:'00.235', forgeFail:'33.10', forgeAll:'0022445', unlock:'12.35', level:'2345',
    recruit3:'0.3253', recruit4:'13.425', recruit5:'032.105', win:'023.455', lose:'42.310', revive:'0.1254',
    finaleShort:'52.310.5', bossIntro:'00.430', counter:'524.05', phase2:'0230', phase3:'030430'
  };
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

  function isScene(name) {
    return Object.hasOwn(SCENES, name) || Object.hasOwn(SYNTH_FALLBACK, name) ||
      /^(title|start|login|market|setCodex|forge|hero[1-4]|rescue|dry|repair|finale|boss[1-9]|tier([1-9]|1[0-2])|dungeonBoss)$/.test(name);
  }

  function isPaused() {
    for (var k in paused) if (paused[k]) return true;
    return false;
  }
  function baseGain() { return BASE_GAIN * (ducked ? DUCK : 1) * settings.musicVolume / 100; }
  function mix() {
    if (!ctx) return;
    var pressure = settings.dynamicMusic && fight && (fight.low || fight.warning);
    rampBus(playing ? baseGain() * (overlay ? .48 : pressure ? .72 : 1) : 0, .12);
    rampParam(ambientBus.gain, playing && !settings.lowPerf ? settings.ambientVolume / 100 * (ducked || overlay || pressure ? .25 : 1) : 0, .15);
    rampParam(cueBus.gain, overlay ? (ducked ? DUCK : 1) * settings[overlay && overlay.battle ? 'battleVolume' : 'uiVolume'] / 100 : 0, .03);
  }
  function configure(values) {
    Object.keys(settings).forEach(function (key) {
      var v = values[key];
      if (typeof settings[key] === 'boolean') {
        if (typeof v === 'boolean') settings[key] = v;
      } else if (Number.isFinite(v)) settings[key] = Math.max(0, Math.min(100, v));
    });
    XY.Sound?.configure?.(settings);
    mix();
  }
  function canLoop() { return !!(ON && unlocked && desired && !isPaused()); }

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
      ambientBus = ctx.createGain();
      ambientBus.connect(target);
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
    if (!ctx || SYNTH_ONLY || !ON || isPaused() || settings.lowPerf || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
    if (!names || !names.length) return;
    for (var i = 0; i < Math.min(names.length, CACHE_MAX); i++) {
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
    startGrid(name, now);
    log('play', name);
  }

  function startAsset(name) {
    stopTicker();
    track = null;
    engine = 'asset';
    assetPending = name;
    current = name;
    playing = true;
    mix();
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
    var midi = scale[idx] + (L.oct || 0) * 12;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = L.wave || 'sine';
    o.frequency.setValueAtTime(midiHz(midi), t0);
    var att = L.attack != null ? L.attack : 0.01;
    var dur = L.dur || 0.4;
    var vol = L.vol || 0.08;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dur);
    o.connect(g); g.connect(scoreBus);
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
    src.connect(f); f.connect(g); g.connect(scoreBus);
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
    o.connect(g); g.connect(scoreBus);
    o.start(t0); o.stop(t0 + 0.2);
  }

  // 数字是调内音级，点为休止。每种机关的节奏和走向独立，破招后撤掉对应声部。
  var MECHANISMS = {
    6:'4..3.1..', 7:'2.42.42.', 8:'0.12.430', 9:'0..5..30', 16:'5.43..2.', 18:'032.032.',
    23:'5...4.1.', 27:'..31..20', 33:'024..420', 36:'5..2.0..', 42:'13.24.31', 45:'0240245.',
    51:'..0..32.', 52:'...4..10', 61:['5.4.1.0.', '0.234.50', '3..1..2.'], 63:'02.30.2.',
    72:'5.25.30.', 80:'420.024.'
  };
  // 环境谱：带通风噪中心、共振、音级点缀和每次呼吸的间隔。
  var AIR = {
    pine:[810,1,'..4...3.',4], ridge:[440,.6,'5......3',2], sand:[1500,.45,'..1.....',2],
    cave:[235,3,'0....3..',4], fire:[2350,.7,'.2..3.1.',2], river:[680,.6,'..3..2.4',2],
    deep:[155,2,'1...0...',2], ice:[3200,4,'5..4..5.',4], temple:[510,5,'0...3...',8],
    town:[920,1,'2...4.3.',4], market:[1100,.9,'3.20..1.',4], inn:[730,2,'..1.3.2.',4],
    rain:[3900,.3,'.4.3.1..',2], grove:[1760,2,'..45.3..',4], fog:[335,1,'..1....0',2],
    tower:[1230,6,'3...5...',8], frost:[2780,2,'..5..4..',4], shore:[480,.4,'1..2...0',2],
    forge:[1870,5,'0..3.0..',4], sky:[1270,.5,'..3....5',4]
  };
  function habitat(name) {
    if (!fight) return ({camp:'pine',inn:'inn',market:'market',forge:'forge',title:'temple',cloud:'sky',
      atlas:'ridge',login:'town',dungeon:'cave',codex:'tower',finale:'temple'})[name] || 'grove';
    var id = fight.id, place = fight.place;
    if (id === 61) return ['frost','fire','sand'][fight.weather];
    if (id === 81) return ['river','shore','temple'][fight.wave - 1];
    if (fight.tier) return ['cave','rain','ice','fire','tower','sky'][Math.floor((fight.tier-1)/2)];
    if (id === 6) return 'sand';
    if (id === 23) return 'ice';
    if (id === 18) return 'fire';
    if (/隐雾/.test(place)) return 'fog';
    if (/河底/.test(place)) return 'deep';
    if (/河|泉|渡/.test(place)) return 'river';
    if (/寺|观|灵山/.test(place)) return 'temple';
    if (/塔|阁/.test(place)) return 'tower';
    if (/洞/.test(place)) return 'cave';
    if (/国|府|县|郡/.test(place)) return 'town';
    return /岭/.test(place) ? 'ridge' : 'pine';
  }

  function startGrid(name, now) {
    var entry = SCENES[name] || {}, base = track || TRACKS[entry.synth] || TRACKS.camp;
    var root = entry.root || base.scale[0];
    var minor = entry.mode ? /羽/.test(entry.mode) : base === TRACKS.boss || base === TRACKS.battle;
    scale = (minor ? [0,3,5,7,10,12] : [0,2,4,7,9,12]).map(function (n) { return root + n; });
    tempo = entry.bpm || base.bpm;
    // 以资源实际循环长度校正台账四舍五入，长时间播放不漂移。
    if (!track && entry.loopSec) tempo = 30 * Math.round(entry.loopSec * tempo / 30) / entry.loopSec;
    if (scoreBus) rampParam(scoreBus.gain, 0, XFADE);
    scoreBus = ctx.createGain();
    scoreBus.gain.value = .0001;
    scoreBus.connect(bus);
    rampParam(scoreBus.gain, 1, XFADE);
    nextTime = now;
    step = 0;
    startTicker();
    tick();
  }

  function ornament(pattern, index, time, volume, octave, target) {
    var n = pattern[index % pattern.length];
    if (n === '.') return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = octave < 0 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(midiHz(scale[+n] + 12 * octave), time);
    g.gain.setValueAtTime(.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + .012);
    g.gain.exponentialRampToValueAtTime(.0001, time + .56);
    o.connect(g); g.connect(target || scoreBus);
    o.start(time); o.stop(time + .58);
  }

  function ambience(i, t) {
    var voice = AIR[environment], noise = XY.Sound.noise?.();
    if (!voice || !noise || settings.lowPerf || !settings.ambientVolume) return;
    if (i % 4 === 0) ornament(voice[2], i / 4, t, .018, 1, ambientBus);
    if (i % voice[3]) return;
    var src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noise; src.loop = true;
    filter.type = 'bandpass'; filter.Q.value = voice[1];
    var duration = voice[3] * 30 / tempo;
    filter.frequency.setValueAtTime(voice[0], t);
    filter.frequency.exponentialRampToValueAtTime(voice[0] * (i % 8 ? .6 : 1.45), t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.036, t + duration * .4);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    src.connect(filter); filter.connect(gain); gain.connect(ambientBus);
    src.start(t); src.stop(t + duration + .01);
  }

  function layers(i, t) {
    ambience(i, t);
    if (!settings.dynamicMusic || settings.lowPerf) return;
    if (current === 'camp') {
      if (party >= 2) ornament('0...3..2', i, t, .046, -1);
      if (party >= 3) ornament('..2..43.', i, t, .04, 0);
      if (party >= 4) ornament('....5..4..3.....', i, t, .024, 1);
    }
    if (!fight || fight.rest) return;
    var f = fight, intensity = f.boss ? f.phase : f.wave;
    if (i % 2 === 0) ornament(arrangement, i / 2, t, .06, -1);
    if (intensity >= 2 && i % 4 === 0) kickHit(t, .055);
    if (intensity >= 3 && i % 2) tickHit(t, .052, 1680);
    if (f.warning) ornament('5.55', i, t, .065, 0);
    else if (f.low && i % 4 < 2) kickHit(t, .085);
    if (f.boss && !f.counter && f.active && MECHANISMS[f.id]) {
      var motif = MECHANISMS[f.id];
      ornament(Array.isArray(motif) ? motif[f.weather] : motif, i, t, .066, 0);
    }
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
    if (!ctx || !tempo || !playing) return;
    var now = ctx.currentTime, stepDur = 30 / tempo;
    // 音频时钟是唯一节拍源；掉帧跳过已过期的拍，不追赶、不改变音高。
    var missed = Math.max(0, Math.ceil((now - nextTime - .02) / stepDur));
    step = (step + missed) % 32;
    nextTime += missed * stepDur;
    while (nextTime < now + LOOKAHEAD) {
      if (track) scheduleStep(track, step, nextTime);
      layers(step, nextTime);
      step = (step + 1) % 32;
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
    stopDecks(XFADE);
    track = TRACKS[key];
    engine = 'synth';
    current = name;
    playing = true;
    startGrid(name, ctx.currentTime + .04);
    mix();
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
    if (ctx && bus) { rampBus(0, sec); rampParam(ambientBus.gain, 0, sec); }
    if (scoreBus) rampParam(scoreBus.gain, 0, sec);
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
    o.connect(g); g.connect(overlay.gain);
    o.start(t0); o.stop(t0 + 0.62);
  }

  function clearCue() {
    if (cueTimer != null) { clearTimeout(cueTimer); cueTimer = null; }
    if (!overlay) return;
    rampParam(overlay.gain.gain, 0, .025);
    overlay = null;
    mix();
  }

  function phrase(kind) {
    if (Object.hasOwn(CUE_NOTES, kind)) return CUE_NOTES[kind];
    var seed = 0;
    for (var i = 0; i < kind.length; i++) seed = (Math.imul(seed, 31) + kind.charCodeAt(i)) >>> 0;
    return seed.toString(6).padStart(6, '0').slice(-8);
  }

  function cue(kind, battle) {
    if (!kind || !ON || !unlocked || isPaused() || !ensureNodes()) return;
    clearCue();
    if (!settings[battle ? 'battleVolume' : 'uiVolume']) return;
    overlay = { name:kind, battle:!!battle, gain:ctx.createGain() };
    overlay.gain.connect(cueBus);
    mix();
    log('cue', kind);
    var notes = phrase(kind), entry = SCENES[desired] || {};
    var unit = Math.min(.125, 12 / (entry.bpm || tempo || 96));
    var base = TRACKS[entry.synth] || TRACKS.camp;
    var intervals = /羽/.test(entry.mode) ? [0,3,5,7,10,12] : [0,2,4,7,9,12];
    var root = (entry.root || base.scale[0]) - (battle ? 12 : 0);
    for (var i = 0; i < notes.length; i++) {
      if (notes[i] !== '.') cueNote(ctx.currentTime + .025 + i * unit, root + intervals[+notes[i]]);
    }
    cueTimer = setTimeout(clearCue, (notes.length - 1) * unit * 1000 + 650);
  }

  function scene(name, inBattle) {
    if (!isScene(name)) return;
    if (!inBattle && fight) battleEnd(false, true);
    if (name === 'camp') party = XY.State?.get?.()?.heroes?.length || 1;
    environment = habitat(name);
    if (desired === name && current === name && playing) return;
    desired = name;
    log('scene', name);
    if (!canLoop()) return;
    transitions++;
    startPlayback(name);
  }

  var TASKS = ['rescue','dry','repair'];
  function battleStart(stage, wave) {
    if (!stage || typeof stage !== 'object') return scene(stage ? 'boss' : 'battle');
    clearCue();
    var id = stage.id, tier = stage.dungeon ? stage.diff + 1 : 0;
    var map = tier ? 'tier' + tier : MF?.maps?.[id];
    var boss = tier ? 'dungeonBoss' : 'boss' + stage.volume;
    fight = { id:id, tier:tier, place:SCENES[map]?.page || stage.name, wave:wave || 1, phase:1,
      boss:false, weather:0, active:true, low:false, warning:false, counter:false, rest:false,
      map:SCENES[map] ? map : 'battle', bossTrack:SCENES[boss] ? boss : 'boss' };
    // 三个变奏音位用五进制分配，同地图的不同难也有独立的低音回答。
    var digits = (tier || id).toString(5).padStart(3, '0');
    arrangement = '0.' + digits[2] + '3.' + digits[1] + '.' + digits[0];
    scene(id === 81 ? TASKS[fight.wave - 1] : fight.map, true);
    prefetch(id === 81 ? TASKS : [fight.bossTrack, tier ? 'tier' + (tier + 1) : MF?.maps?.[id + 1]]);
    mix();
  }

  function battleVariant(name, counter) {
    var boss = name === 'boss' || name === true;
    if (!fight) return scene(boss ? 'boss' : 'battle');
    if (fight.id === 81 || fight.boss === boss) return;
    fight.boss = boss;
    fight.phase = 1;
    fight.counter = !!counter;
    scene(boss ? fight.bossTrack : fight.map, true);
    if (boss && settings.bossIntro) cue('bossIntro', true);
  }

  function battleUpdate(wave, phase, warning, low, counter, weather, rest, active) {
    var f = fight;
    if (!f) return;
    var changed = f.wave !== wave || f.weather !== (weather || 0);
    var pressure = f.warning !== !!warning || f.low !== !!low;
    if (f.boss && settings.dynamicMusic && !rest) {
      if (counter && !f.counter) cue('counter', true);
      else if (phase > f.phase) cue('phase' + phase, true);
    }
    f.wave = wave; f.phase = phase || 1; f.weather = weather || 0;
    f.warning = !!warning; f.low = !!low; f.counter = !!counter; f.rest = !!rest; f.active = active !== false;
    if (changed && f.id === 81) scene(TASKS[wave - 1], true);
    else if (changed) environment = habitat(desired);
    if (pressure) mix();
  }

  function battleEnd(win, handledByUI) {
    fight = null;
    ducked = false;
    if (overlay?.battle) clearCue();
    mix();
    if (!handledByUI) scene(win ? 'settleWin' : 'recovery');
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
      setTimeout(function () { if (!fight) prefetch(['camp', 'prep', 'battle', 'boss', 'inn', 'atlas']); }, 1200);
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
    if (isPaused() || !canLoop() || playing) return;
    transitions++;
    startPlayback(desired);
  }

  function duck(on) {
    on = !!on;
    if (ducked === on) return;
    ducked = on;
    log('duck', on);
    mix();
  }

  function status() {
    return {
      on: ON,
      unlocked: unlocked,
      desired: desired,
      current: current,
      playing: playing,
      cue: overlay?.name || null,
      fight: fight && { ...fight, arrangement:arrangement },
      environment: environment, party: party, cacheSize: cacheOrder.length,
      settings: { ...settings },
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
    skipCue: clearCue, configure: configure, battleUpdate: battleUpdate,
    battleStart: battleStart, battleVariant: battleVariant, battleEnd: battleEnd,
    prefetch: prefetch, status: status, log: function () { return events.slice(); }
  };
})();
