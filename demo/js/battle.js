/* 战斗引擎：自动推进 + 自动普攻 + AI 技能圈 + 四阵型 + 集火 + Boss 三阶段 */
XY.Battle = (function () {
  var W = 375, H = 440;
  /* 2.5D 队形：pos.y 即纵深（越大越近），四阵型按纵深错落站位 */
  var HERO_POS = {
    wukong: { x: 168, y: 322 },
    sha: { x: 150, y: 342 },
    tang: { x: 116, y: 248 },
    bajie: { x: 88, y: 262 }
  };
  var ENEMY_STOP = 202;

  /* 四阵型：位置 + 承伤/攻击修正（演示版把 AOE 减免近似为全队受伤修正） */
  var POS_SETS = [
    HERO_POS,
    { wukong: { x: 164, y: 316 }, sha: { x: 134, y: 340 }, tang: { x: 100, y: 244 }, bajie: { x: 66, y: 260 } },
    { wukong: { x: 138, y: 322 }, sha: { x: 126, y: 344 }, tang: { x: 102, y: 244 }, bajie: { x: 116, y: 262 } },
    { wukong: { x: 168, y: 332 }, sha: { x: 142, y: 344 }, tang: { x: 92, y: 246 }, bajie: { x: 76, y: 258 } }
  ];
  var FORMATIONS = [
    { id: 'fengshi', name: '锋矢', k: '矢', desc: '前排承伤 -10%', taken: { wukong: 0.9, sha: 0.9 }, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'yanxing', name: '雁行', k: '雁', desc: '全队受伤 -15%', taken: { wukong: 0.85, sha: 0.85, bajie: 0.85, tang: 0.85 }, front: ['wukong', 'sha', 'tang', 'bajie'] },
    { id: 'guijia', name: '龟甲', k: '龟', desc: '全队受伤 -12%，攻击 -8%', taken: { wukong: 0.88, sha: 0.88, bajie: 0.88, tang: 0.88 }, atk: 0.92, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'zhuixing', name: '锥形', k: '锥', desc: '全队攻击 +15%，承伤 +10%', taken: { wukong: 1.1, sha: 1.1, bajie: 1.1, tang: 1.1 }, atk: 1.15, front: ['wukong', 'sha', 'bajie', 'tang'] }
  ];

  /* 三车道：签袋洗牌取道（3 远 / 3 中 / 2 近），妖王恒中路 */
  var LANES = { far: 215, mid: 275, near: 335 };
  var laneBag = [];
  function drawLane(boss) {
    if (boss) return 'mid';
    if (!laneBag.length) {
      laneBag = ['far', 'far', 'far', 'mid', 'mid', 'mid', 'near', 'near'];
      for (var i = laneBag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), tmp = laneBag[i];
        laneBag[i] = laneBag[j]; laneBag[j] = tmp;
      }
    }
    return laneBag.pop();
  }

  var S = {
    active: false, over: false, paused: false, stage: null, lv: 1,
    waves: [], waveIndex: 0, waveDelay: 0,
    units: [], enemies: [],
    teamCd: { relic: 0, mount: 0, pet: 0, relicUses: 0 },
    floaters: [], fx: [], t: 0, speed: 1,
    formation: 0, formCd: 0, focusUid: null,
    hooks: { hud: null, log: null, end: null, toast: null, cast: null, focus: null }
  };
  var raf = null, lastTs = 0;

  function log(text) { if (S.hooks.log) S.hooks.log(text); }
  function form() { return FORMATIONS[S.formation]; }
  function posOf(heroId) {
    var p = (POS_SETS[S.formation] || HERO_POS)[heroId] || HERO_POS[heroId] || { x: 200, y: 280 };
    return { x: p.x, y: p.y };
  }
  function notifyCast(heroId, slot) {
    if (S.hooks.cast) S.hooks.cast(heroId, slot);
  }

  /* ---------- 特效池（纯 Canvas 程序化绘制，水墨风） ---------- */
  var INK = '#1e1b16', PAPER = '#f6f3ea', ACCENT = '#a8322a', GOLD = '#8a6a1c', JADE = '#3f6b52', AZURE = '#33566f';
  var ELEM_COLOR = { 金: '#b8892c', 木: '#3f6b52', 水: '#33566f', 火: '#a8322a', 土: '#7a5c33' };

  function fx(o) {
    o.t = 0;
    S.fx.push(o);
    if (S.fx.length > 160) S.fx.shift();
  }
  function fxDots(x, y, color, n, spd, opts) {
    opts = opts || {};
    var sc = opts.scale || 1;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = spd * sc * (0.4 + Math.random() * 0.8);
      fx({
        kind: 'dot', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (opts.up || 0) * sc,
        g: (opts.g != null ? opts.g : 90) * sc, color: color, size: (opts.size || (2 + Math.random() * 2)) * sc,
        life: opts.life || (0.4 + Math.random() * 0.3)
      });
    }
  }
  function fxRing(x, y, r0, r1, color, life, lw) {
    fx({ kind: 'ring', x: x, y: y, r0: r0, r1: r1, color: color, life: life || 0.5, lw: lw || 2 });
  }
  function fxSlash(x, y, ang, color, big, sc) {
    fx({ kind: 'slash', x: x, y: y, ang: ang, color: color, life: big ? 0.3 : 0.18, big: !!big, s: sc || 1 });
  }
  function fxGlyph(x, y, ch, color, size, life, sc) {
    fx({ kind: 'glyph', x: x, y: y, ch: ch, color: color, size: (size || 34) * (sc || 1), life: life || 0.75 });
  }
  function fxBeam(x1, y1, x2, y2, color, life, sc) {
    fx({ kind: 'beam', x: x1, y: y1, x2: x2, y2: y2, color: color, life: life || 0.22, s: sc || 1 });
  }
  function fxStreak(x, y, len, color, sc) {
    fx({ kind: 'streak', x: x, y: y, len: (len || 26) * (sc || 1), color: color || GOLD, life: 0.3, s: sc || 1 });
  }
  function fxFlash(color, a) {
    fx({ kind: 'flash', color: color, life: 0.34, a: a || 0.16 });
  }

  function mkUnit(heroId) {
    var h = XY.HEROES[heroId];
    var st = XY.State.heroStats(heroId);
    return {
      id: heroId, name: h.name, short: h.short, elem: h.elem,
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, mdef: st.mdef,
      magic: h.magic, coef: h.coef, crit: st.crit,
      interval: st.interval, atkTimer: 0.6,
      skillCd: 0, rage: 0, aiT: Math.random() * 0.6,
      slowT: 0, guardT: 0, hasteT: 0, bleed: null,
      pos: posOf(heroId), tx: posOf(heroId).x, ty: posOf(heroId).y,
      alive: true, hurtT: 0, atkT: 0, shakeT: 0
    };
  }

  function mkEnemy(src) {
    var lane = drawLane(!!src.boss);
    var laneY = LANES[lane];
    return {
      uid: Math.random(),
      name: src.name, elem: src.elem,
      hp: src.hp, maxHp: src.hp, atk: src.atk, def: src.def, mdef: src.mdef,
      interval: src.interval, atkTimer: 1,
      boss: !!src.boss, phase: 1,
      x: 400 + Math.random() * 45,
      y: laneY,
      lane: lane, laneY: laneY, jitter: src.boss ? 0 : (Math.random() * 16 - 8),
      slowT: 0, pierceT: 0, shield: 0, alive: true, hurtT: 0, atkT: 0, shakeT: 0
    };
  }

  function mult(dt) { return dt * S.speed; }

  function start(stageId) {
    stop();
    var stage = XY.STAGES[stageId - 1];
    S.active = true; S.over = false; S.stage = stage; S.lv = stage.lv;
    S.waveIndex = 0; S.waveDelay = 0;
    S.waves = XY.buildWaves(stage);
    S.enemies = []; S.floaters = []; S.fx = []; S.t = 0;
    S.teamCd = { relic: 0, mount: 0, pet: 0, relicUses: 0 };
    S.formCd = 0; S.focusUid = null;
    var st = XY.State.get();
    S.units = [];
    XY.HERO_ORDER.forEach(function (id) {
      if (st.heroes.indexOf(id) >= 0) S.units.push(mkUnit(id));
    });
    spawnWave(0);
    lastTs = 0;
    S.paused = false;
    if (XY.Native && XY.Native.keepAwake) XY.Native.keepAwake(true);
    log('出发：' + stage.name + ' · ' + stage.boss);
    if (S.hooks.hud) S.hooks.hud();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null; S.active = false; S.paused = false;
    if (XY.Native && XY.Native.keepAwake) XY.Native.keepAwake(false);
  }

  /* 暂停/恢复：停帧不乱时间，恢复不补帧 */
  function pause() {
    if (!S.active || S.paused) return false;
    S.paused = true;
    if (raf) cancelAnimationFrame(raf);
    raf = null; lastTs = 0;
    return true;
  }
  function resume() {
    if (!S.active || !S.paused) return false;
    S.paused = false;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
    return true;
  }

  function spawnWave(i) {
    var wave = S.waves[i];
    if (!wave) return;
    wave.forEach(function (e) { S.enemies.push(mkEnemy(e)); });
    var label = wave[0] && wave[0].boss ? '妖王 · ' + S.stage.boss : '第 ' + (i + 1) + ' 波 · 妖兵';
    log(label + ' 来了');
    if (S.hooks.toast && wave[0] && wave[0].boss) S.hooks.toast('妖王现身：' + S.stage.boss);
  }

  function front() {
    var order = form().front || ['wukong', 'sha', 'bajie', 'tang'];
    for (var i = 0; i < order.length; i++) {
      var u = byId(order[i]);
      if (u && u.alive) return u;
    }
    return null;
  }

  function byId(heroId) {
    for (var i = 0; i < S.units.length; i++) {
      if (S.units[i].id === heroId) return S.units[i];
    }
    return null;
  }

  function aliveUnits() { return S.units.filter(function (u) { return u.alive; }); }
  function aliveEnemies() { return S.enemies.filter(function (e) { return e.alive; }); }

  function focusEnemy() {
    if (S.focusUid == null) return null;
    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.alive && e.uid === S.focusUid && e.x <= 400) return e;
    }
    return null;
  }

  function nearestEnemy(x) {
    var locked = focusEnemy();
    if (locked) return locked;
    var list = aliveEnemies().filter(function (e) { return e.x <= 400; });
    if (!list.length) return null;
    list.sort(function (a, b) { return Math.abs(a.x - x) - Math.abs(b.x - x); });
    return list[0];
  }

  function hitEnemy(e, raw, elem, opts) {
    opts = opts || {};
    var def = (opts.magic ? e.mdef : e.def) * (e.pierceT > 0 ? 0.7 : 1);
    var red = 1 - def / (def + 300 + 30 * S.lv);
    var val = raw * Math.max(0.12, red) * XY.elemRate(elem, e.elem) * (form().atk || 1);
    var crit = Math.random() * 100 < (opts.crit || 0);
    if (crit) val *= 1.6;
    if (e.shield > 0) {
      var absorbed = Math.min(e.shield, val);
      e.shield -= absorbed; val -= absorbed;
    }
    e.hp -= val; e.hurtT = 0.18; e.shakeT = 0.12;
    var es = XY.Depth.scale(e.y);
    floatText(e.x, e.y - 24 * es, Math.round(val), crit ? '#8a6a1c' : '#1e1b16', crit, es);
    fxSlash(e.x, e.y, (Math.random() - 0.5) * 1.6, opts.magic ? AZURE : INK, crit, es);
    fxDots(e.x, e.y - 4 * es, crit ? GOLD : ACCENT, crit ? 10 : 5, 80, { scale: es });
    if (e.hp <= 0) {
      e.hp = 0; e.alive = false;
      fxDots(e.x, e.y, 'rgba(30,27,22,.85)', 12, 110, { life: 0.6, g: 60, scale: es });
      if (e.boss) {
        fxRing(e.x, e.y, 10, 70, ACCENT, 0.7, 3);
        fxDots(e.x, e.y, GOLD, 16, 140, { life: 0.8, scale: es });
      }
    }
    return val;
  }

  function hurtUnit(u, raw, elem) {
    if (!u.alive) return 0;
    var red = 1 - u.def / (u.def + 260);
    var val = raw * Math.max(0.15, red) * XY.elemRate(elem, u.elem);
    var taken = form().taken || {};
    if (taken[u.id]) val *= taken[u.id];
    if (u.guardT > 0) val *= 0.6;
    u.hp -= val; u.hurtT = 0.18; u.shakeT = 0.2;
    u.rage = Math.min(100, u.rage + 4);
    var us = XY.Depth.scale(u.pos.y);
    fxDots(u.pos.x, u.pos.y - 8 * us, ACCENT, 6, 60, { scale: us });
    floatText(u.pos.x, u.pos.y - 26 * us, Math.round(val), '#a8322a', false, us);
    if (u.hp <= 0) { u.hp = 0; u.alive = false; log(u.name + ' 倒下了'); }
    return val;
  }

  function healUnit(u, val) {
    if (!u.alive) return;
    var before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + val);
    var real = Math.round(u.hp - before);
    if (real > 0) {
      var us = XY.Depth.scale(u.pos.y);
      floatText(u.pos.x, u.pos.y - 26 * us, '+' + real, '#3f6b52', false, us);
      fxDots(u.pos.x, u.pos.y, JADE, 7, 26, { up: 46, g: -18, life: 0.75, size: 2, scale: us });
    }
  }

  function floatText(x, y, text, color, big, sc) {
    S.floaters.push({ x: x, y: y, text: text, color: color, life: 0.9, big: !!big, s: sc || 1 });
  }

  /* ---------- 技能 ---------- */
  function castSkill(unitId) {
    var u = S.units.filter(function (x) { return x.id === unitId; })[0];
    if (!u || !u.alive || u.skillCd > 0 || !S.active) return false;
    var h = XY.HEROES[unitId];
    var sk = h.skill;
    var targets = aliveEnemies();
    if (!targets.length && sk.kind !== 'heal') return false;
    var us = XY.Depth.scale(u.pos.y);

    if (sk.kind === 'heal') {
      aliveUnits().forEach(function (m) { healUnit(m, m.maxHp * 0.22); });
      fxGlyph(u.pos.x, u.pos.y - 30 * us, sk.short, JADE, 36, 0.8, us);
      aliveUnits().forEach(function (m) {
        var ms = XY.Depth.scale(m.pos.y);
        fxRing(m.pos.x, m.pos.y + 16 * ms, 6, 30, 'rgba(63,107,82,.8)', 0.6, 2);
        fxDots(m.pos.x, m.pos.y, JADE, 4, 20, { up: 40, g: -16, life: 0.7, size: 2, scale: ms });
      });
      log('唐僧 · 甘露：全队回血');
    } else if (sk.kind === 'strike') {
      var t = nearestEnemy(u.pos.x);
      if (!t) return false;
      var raw = u.atk * sk.coef * (u.magic ? 1.15 : 1);
      hitEnemy(t, raw, u.elem, { magic: u.magic, crit: u.crit });
      if (sk.slow) t.slowT = 5;
      if (sk.id === 'jindou' && t.hp > 0 && t.hp / t.maxHp < 0.3) {
        hitEnemy(t, t.hp * 2, u.elem, { magic: false });
        log('悟空 · 筋斗突袭：斩杀');
      } else {
        log(h.name + ' · ' + sk.name);
      }
      var ts = XY.Depth.scale(t.y);
      fxGlyph(u.pos.x, u.pos.y - 30 * us, sk.short, u.magic ? AZURE : GOLD, 34, 0.7, us);
      fxBeam(u.pos.x + 12, u.pos.y - 4, t.x, t.y, u.magic ? 'rgba(51,86,111,.8)' : 'rgba(201,165,69,.85)', 0.22, ts);
      fxSlash(t.x, t.y, (Math.random() - 0.5) * 1.2, ACCENT, true, ts);
      fxRing(t.x, t.y, 8, 34, 'rgba(168,50,42,.7)', 0.45, 2);
    } else if (sk.kind === 'aoe') {
      fxGlyph(u.pos.x, u.pos.y - 30 * us, sk.short, JADE, 34, 0.7, us);
      targets.forEach(function (t) {
        hitEnemy(t, u.atk * sk.coef, u.elem, { magic: u.magic, crit: u.crit });
        if (sk.bleed) t.bleed = { dmg: u.atk * 0.16, t: 4 };
        fxRing(t.x, t.y, 8, 32, 'rgba(168,50,42,.65)', 0.5, 2);
        fxSlash(t.x, t.y, Math.random() * 3, ACCENT, false, XY.Depth.scale(t.y));
      });
      log(h.name + ' · ' + sk.name);
    }
    u.skillCd = sk.cd;
    u.rage = Math.min(100, u.rage + 8);
    notifyCast(unitId, 0);
    return true;
  }

  function castUlt(unitId) {
    var u = S.units.filter(function (x) { return x.id === unitId; })[0];
    if (!u || !u.alive || u.rage < 100 || !S.active) return false;
    var h = XY.HEROES[unitId];
    var ult = h.ult;
    var targets = aliveEnemies();
    if (!targets.length && ult.kind !== 'guard') return false;
    var us = XY.Depth.scale(u.pos.y);
    u.rage = 0;
    fxFlash(ult.kind === 'guard' ? GOLD : ACCENT, 0.13);
    fxGlyph(u.pos.x, u.pos.y - 34 * us, ult.name.charAt(0), ult.kind === 'guard' ? GOLD : ACCENT, 46, 1, us);
    if (ult.kind === 'guard') {
      aliveUnits().forEach(function (m) { m.guardT = 5; });
      aliveUnits().forEach(function (m) { fxRing(m.pos.x, m.pos.y + 16 * XY.Depth.scale(m.pos.y), 8, 36, 'rgba(201,165,69,.8)', 0.7, 2.5); });
      log('唐僧 · 普度：全队免伤');
    } else if (ult.kind === 'pierce') {
      targets.forEach(function (t) { t.pierceT = 8; });
      u.hasteT = 8;
      aliveUnits().forEach(function (m) { fxStreak(m.pos.x - 2, m.pos.y + 2, 34, GOLD, XY.Depth.scale(m.pos.y)); });
      targets.forEach(function (t) { fxRing(t.x, t.y, 10, 46, 'rgba(201,165,69,.7)', 0.6, 2.5); });
      log('悟空 · 大圣威：破甲');
    } else if (ult.kind === 'aoe') {
      targets.forEach(function (t) {
        var raw = u.atk * ult.coef;
        if (t.shield > 0) raw *= 2;
        hitEnemy(t, raw, u.elem, { magic: u.magic, crit: u.crit });
        fxRing(t.x, t.y, 10, 44, 'rgba(168,50,42,.75)', 0.55, 3);
      });
      log(h.name + ' · ' + ult.name);
    }
    notifyCast(unitId, -1);
    return true;
  }

  function castTeam(kind) {
    if (!S.active) return false;
    var st = XY.State.get();
    var cfg = kind === 'relic' ? XY.RELICS[st.relic] : kind === 'mount' ? XY.MOUNTS[st.mount] : XY.PETS[st.pet];
    if (!cfg) return false;
    if (S.teamCd[kind] > 0) return false;
    if (kind === 'relic' && S.teamCd.relicUses >= cfg.uses) return false;
    var targets = aliveEnemies();
    if (kind === 'relic') {
      if (!targets.length) return false;
      targets.forEach(function (t) { t.shield = 0; t.pierceT = 6; hitEnemy(t, 110, '金', { magic: true }); });
      S.teamCd.relicUses++;
      fxFlash(GOLD, 0.12);
      fxGlyph(190, 214, cfg.short, GOLD, 44, 1);
      targets.forEach(function (t) { fxRing(t.x, t.y, 6, 40, 'rgba(201,165,69,.7)', 0.55, 2); });
      log('法宝 · 照妖镜');
    } else if (kind === 'mount') {
      aliveUnits().forEach(function (m) { m.hasteT = 6; });
      fxGlyph(190, 214, cfg.short, AZURE, 40, 0.9);
      aliveUnits().forEach(function (m) { var ms = XY.Depth.scale(m.pos.y); fxStreak(m.pos.x + 4, m.pos.y - 6, 40, AZURE, ms); fxStreak(m.pos.x + 4, m.pos.y + 8, 30, AZURE, ms); });
      log('坐骑 · 白龙马：全队加速');
    } else if (kind === 'pet') {
      if (!targets.length) return false;
      targets.forEach(function (t) { hitEnemy(t, 260, '火', { magic: true }); });
      fxGlyph(190, 214, cfg.short, ACCENT, 40, 0.9);
      fx({ kind: 'hoop', x: 210, y: 220, r0: 14, r1: 96, color: '#c9a545', life: 0.6, lw: 3 });
      targets.forEach(function (t) { fxRing(t.x, t.y, 8, 36, 'rgba(201,165,69,.75)', 0.5, 2.5); });
      log('宠物 · 哪吒：乾坤圈');
    }
    S.teamCd[kind] = cfg.cd;
    notifyCast('tang', kind === 'relic' ? 1 : kind === 'mount' ? 2 : 3);
    return true;
  }

  /* ---------- 技能 AI（U1 选 a：保命优先） ---------- */
  function lowestAlly() {
    var list = aliveUnits();
    if (!list.length) return null;
    list.sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; });
    return list[0];
  }

  function bossAlive() {
    return aliveEnemies().some(function (e) { return e.boss; });
  }

  function aiCast() {
    if (!aliveEnemies().length) return;
    var low = lowestAlly();
    var lowHp = low ? low.hp / low.maxHp : 1;
    // 1 保命：唐僧甘露，任一队友血量 <70%
    var tang = byId('tang');
    if (tang && tang.alive && tang.skillCd <= 0 && lowHp < 0.7) castSkill('tang');
    // 2 异宝：压到妖王波再开
    if (bossAlive()) {
      ['relic', 'mount', 'pet'].forEach(function (k) {
        if (S.teamCd[k] <= 0) castTeam(k);
      });
    }
    // 3 大招：怒气满就放；唐僧的免伤留到有人半血以下
    S.units.forEach(function (u) {
      if (!u.alive || u.rage < 100 || u.aiT > 0) return;
      if (u.id === 'tang' && lowHp >= 0.5) return;
      if (castUlt(u.id)) u.aiT = 0.5 + Math.random() * 0.4;
    });
    // 4 输出型原生技：见怪就放
    S.units.forEach(function (u) {
      if (u.id === 'tang' || !u.alive || u.skillCd > 0 || u.aiT > 0) return;
      if (castSkill(u.id)) u.aiT = 0.45 + Math.random() * 0.35;
    });
  }

  /* ---------- 阵型 / 集火 ---------- */
  function cycleFormation() {
    if (S.formCd > 0) return { ok: false, msg: '阵型冷却中' };
    S.formation = (S.formation + 1) % FORMATIONS.length;
    var f = form();
    S.units.forEach(function (u) {
      var p = posOf(u.id);
      u.tx = p.x; u.ty = p.y;
    });
    if (S.active) {
      S.formCd = 3;
      log('变阵 · ' + f.name + '：' + f.desc);
    }
    return { ok: true, formation: { id: f.id, name: f.name, index: S.formation, desc: f.desc } };
  }

  function toggleFocus(uid) {
    if (S.focusUid === uid) {
      S.focusUid = null;
      if (S.hooks.focus) S.hooks.focus(null);
      log('取消集火');
      return null;
    }
    S.focusUid = uid;
    var name = '';
    S.enemies.forEach(function (e) { if (e.uid === uid) name = e.name; });
    if (S.hooks.focus) S.hooks.focus(name);
    log('集火：' + name);
    return uid;
  }

  function onCanvasClick(ev) {
    if (!S.active || !canvas) return;
    var r = canvas.getBoundingClientRect();
    // 按当前 DOM 尺寸重算 letterbox，不依赖绘制时的 save/restore 状态
    var s = Math.min(r.width / W, r.height / H);
    var lx = (ev.clientX - r.left - (r.width - W * s) / 2) / s;
    var ly = (ev.clientY - r.top - (r.height - H * s) / 2) / s;
    var hit = null;
    S.enemies.forEach(function (e) {
      if (!e.alive || e.x > W) return;
      var es = XY.Depth.scale(e.y);
      var rr = (e.boss ? 30 : 20) * es + 10;
      if (Math.hypot(e.x - lx, e.y - ly) <= rr) hit = e;
    });
    if (hit) toggleFocus(hit.uid);
  }

  /* ---------- 每帧 ---------- */
  function frame(ts) {
    if (!S.active || S.paused) return;
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    try {
      update(mult(dt));
      draw();
      if (S.hooks.hud) S.hooks.hud();
    } catch (err) {
      // 渲染异常不再永久冻结：停本场并提示
      stop();
      if (S.hooks.toast) S.hooks.toast('战斗异常已停止：' + (err && err.message ? err.message : '未知错误'));
      if (window.console && console.error) console.error(err);
      return;
    }
    if (S.active) raf = requestAnimationFrame(frame);
  }

  function update(dt) {
    S.t += dt;

    // 冷却
    S.units.forEach(function (u) {
      if (u.skillCd > 0) u.skillCd = Math.max(0, u.skillCd - dt);
      if (u.slowT > 0) u.slowT -= dt;
      if (u.guardT > 0) u.guardT -= dt;
      if (u.hasteT > 0) u.hasteT -= dt;
      if (u.hurtT > 0) u.hurtT -= dt;
      if (u.atkT > 0) u.atkT -= dt;
      if (u.shakeT > 0) u.shakeT -= dt;
    });
    ['relic', 'mount', 'pet'].forEach(function (k) {
      if (S.teamCd[k] > 0) S.teamCd[k] = Math.max(0, S.teamCd[k] - dt);
    });
    if (S.formCd > 0) S.formCd = Math.max(0, S.formCd - dt);

    // 敌人
    S.enemies.forEach(function (e) {
      if (!e.alive) return;
      if (e.slowT > 0) e.slowT -= dt;
      if (e.pierceT > 0) e.pierceT -= dt;
      if (e.hurtT > 0) e.hurtT -= dt;
      if (e.atkT > 0) e.atkT -= dt;
      if (e.shakeT > 0) e.shakeT -= dt;
      if (e.bleed) {
        e.bleed.t -= dt;
        e.hp -= e.bleed.dmg * dt;
        if (e.hp <= 0) { e.hp = 0; e.alive = false; }
      }
      var speedPx = e.boss ? 26 : 40;
      if (e.slowT > 0) speedPx *= 0.55;
      if (e.x > ENEMY_STOP) e.x -= speedPx * dt;
      // 纵深归位：越靠近战线越贴车道线，避免悬空
      var dp = Math.max(0, Math.min(1, (400 - e.x) / (400 - ENEMY_STOP)));
      e.y = e.laneY + e.jitter * (1 - dp);

      // 妖王三阶段：残血开始暴怒，出手更快更重
      if (e.boss) {
        var hr = e.hp / e.maxHp;
        var ph = hr > 0.66 ? 1 : hr > 0.33 ? 2 : 3;
        if (ph !== e.phase) {
          e.phase = ph;
          e.atk *= 1.1;
          e.interval = Math.max(0.95, e.interval * 0.92);
          var es2 = XY.Depth.scale(e.y);
          S.floaters.push({ x: e.x, y: e.y - 44 * es2, text: ph === 2 ? '狂' : '暴', color: '#a8322a', life: 0.9, big: true, s: es2 });
          fxGlyph(e.x, e.y - 50 * es2, ph === 2 ? '狂' : '暴', ACCENT, 30, 0.7, es2);
          fxRing(e.x, e.y, 12, 62, 'rgba(168,50,42,.7)', 0.6, 3);
          log(e.name + (ph === 2 ? ' 暴怒：出手更快' : ' 拼命：攻势更凶'));
        }
      }
      e.atkTimer -= dt;
      var target = front();
      if (e.x <= ENEMY_STOP + 6 && e.atkTimer <= 0 && target) {
        var iv = e.interval * (e.slowT > 0 ? 1.4 : 1);
        e.atkTimer = iv;
        e.atkT = 0.2;
        var tgs = XY.Depth.scale(target.pos.y);
        fxSlash(target.pos.x, target.pos.y - 6 * tgs, 0, ACCENT, false, tgs);
        hurtUnit(target, e.atk * 0.9, e.elem);
      }
      if (e.x <= ENEMY_STOP + 6 && e.atkTimer < 0) e.atkTimer = 0;
    });

    // 英雄
    S.units.forEach(function (u) {
      if (!u.alive) return;
      if (u.aiT > 0) u.aiT -= dt;
      // 变阵时平滑走到新位置
      if (u.tx != null) {
        var k = Math.min(1, 7 * dt);
        u.pos.x += (u.tx - u.pos.x) * k;
        u.pos.y += (u.ty - u.pos.y) * k;
      }
      u.atkTimer -= dt;
      if (u.atkTimer > 0) return;
      var iv = u.interval * (u.hasteT > 0 ? 0.6 : 1) * (u.slowT > 0 ? 1.5 : 1);
      var t = nearestEnemy(u.pos.x);
      if (!t) return;
      u.atkTimer = iv;
      u.atkT = 0.22;
      var raw = u.atk * u.coef * (u.magic ? 1.15 : 1);
      hitEnemy(t, raw, u.elem, { magic: u.magic, crit: u.crit });
      u.rage = Math.min(100, u.rage + 9);
    });

    // 技能圈 AI：自动放技能 / 异宝 / 大招
    aiCast();

    // 集火目标死亡后自动解锁
    if (S.focusUid != null && !focusEnemy()) {
      S.focusUid = null;
      if (S.hooks.focus) S.hooks.focus(null);
    }

    // 飘字
    for (var i = S.floaters.length - 1; i >= 0; i--) {
      var f = S.floaters[i];
      f.life -= dt; f.y -= 26 * (f.s || 1) * dt;
      if (f.life <= 0) S.floaters.splice(i, 1);
    }

    // 特效推进
    for (var fi = S.fx.length - 1; fi >= 0; fi--) {
      var ef = S.fx[fi];
      ef.t += dt;
      if (ef.kind === 'dot') {
        ef.vy += (ef.g || 0) * dt;
        ef.x += ef.vx * dt;
        ef.y += ef.vy * dt;
      }
      if (ef.t >= ef.life) S.fx.splice(fi, 1);
    }

    // 波次
    if (!aliveEnemies().length) {
      if (S.waveIndex < S.waves.length - 1) {
        S.waveDelay += dt;
        if (S.waveDelay > 1.1) {
          S.waveDelay = 0;
          S.waveIndex++;
          spawnWave(S.waveIndex);
        }
      } else if (S.waveIndex === S.waves.length - 1 && S.waveDelay >= 0) {
        S.waveDelay += dt;
        if (S.waveDelay > 0.9) finish(true);
      }
    }

    // 失败
    if (!aliveUnits().length) finish(false);
  }

  function finish(win) {
    if (S.over) return;
    S.over = true;
    var result = { win: win, stage: S.stage, waves: S.waveIndex + 1, silver: 0, drops: [], charms: [] };
    if (win) {
      var st = XY.State.get();
      var ec = XY.BALANCE.econ;
      var silver = ec.clearBase + S.stage.lv * ec.clearLv;
      st.silver += silver;
      result.silver = silver;
      var d = XY.State.drop(S.stage.lv);
      result.drops.push(d);
      if (Math.random() < 0.55) {
        var t = XY.State.dropCharm();
        result.charms.push(t);
      }
      XY.State.clearStage(S.stage.id);
      result.unlocks = XY.State.unlockFor(S.stage);
      XY.State.save();
      log('攻下 ' + S.stage.name + '，掉落一件');
    } else {
      // 失败返还部分收益，避免前期卡死
      var st2 = XY.State.get();
      var ec2 = XY.BALANCE.econ;
      var back = Math.round((ec2.clearBase + S.stage.lv * ec2.clearLv) * ec2.failBack);
      st2.silver += back;
      result.silver = back;
      XY.State.save();
      log('团灭：回营地整备再来');
    }
    S.active = false; S.paused = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    if (XY.Native && XY.Native.keepAwake) XY.Native.keepAwake(false);
    if (S.hooks.end) S.hooks.end(result);
    if (S.hooks.hud) S.hooks.hud();
  }

  /* ---------- 绘制 ---------- */
  var canvas = null, ctx = null;
  var vw = W, vh = H, dpr = 1, scale = 1, ox = 0, oy = 0;

  function resize() {
    if (!canvas) return;
    var box = canvas.parentNode.getBoundingClientRect();
    vw = Math.max(1, Math.round(box.width));
    vh = Math.max(1, Math.round(box.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    scale = Math.min(vw / W, vh / H);
    ox = (vw - W * scale) / 2;
    oy = (vh - H * scale) / 2;
    draw();
  }

  function bind(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    canvas.addEventListener('click', onCanvasClick);
    resize();
    window.addEventListener('resize', resize);
    // 布局变化（日志/HUD 高度变化）时同步画布尺寸与 letterbox
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentNode);
  }

  /* ---------- 特效绘制 ---------- */
  function drawGroundFx(c) {
    S.fx.forEach(function (f) {
      if (f.kind !== 'ring') return;
      var p = f.t / f.life, rr = f.r0 + (f.r1 - f.r0) * p;
      var ds = XY.Depth.scale(f.y);
      c.globalAlpha = Math.max(0, 1 - p) * 0.9;
      c.strokeStyle = f.color;
      c.lineWidth = Math.max(0.6, f.lw * (1 - p * 0.6) * ds);
      c.beginPath(); c.ellipse(f.x, f.y + 4, rr * ds, rr * 0.35 * ds, 0, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    });
  }

  function drawAirFx(c) {
    S.fx.forEach(function (f) {
      var p = Math.min(1, f.t / f.life);
      if (f.kind === 'dot') {
        c.globalAlpha = 1 - p;
        c.fillStyle = f.color;
        c.beginPath(); c.arc(f.x, f.y, Math.max(0.4, f.size * (1 - p * 0.5)), 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      } else if (f.kind === 'slash') {
        var ss = f.s || 1;
        c.save();
        c.translate(f.x, f.y);
        c.rotate(f.ang);
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineCap = 'round';
        c.lineWidth = (f.big ? 3.6 : 2.2) * ss * (1 - p * 0.4);
        c.beginPath(); c.arc(0, 0, (f.big ? 20 : 14) * ss, -1 + p * 0.5, 1 + p * 0.5); c.stroke();
        c.globalAlpha = (1 - p) * 0.6;
        c.beginPath(); c.arc(0, 0, (f.big ? 26 : 19) * ss, -0.7 + p * 0.5, 0.7 + p * 0.5); c.stroke();
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'glyph') {
        c.save();
        c.globalAlpha = Math.max(0, 1 - p) * 0.92;
        c.font = 'bold ' + f.size + 'px "Noto Serif SC","Songti SC",serif';
        c.textAlign = 'center';
        c.fillStyle = f.color;
        c.fillText(f.ch, f.x, f.y - 8 - p * 30);
        c.globalAlpha *= 0.5;
        c.strokeStyle = f.color; c.lineWidth = 1;
        c.beginPath(); c.arc(f.x, f.y - 20 - p * 30, f.size * 0.72, 0, Math.PI * 2); c.stroke();
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'beam') {
        c.globalAlpha = 1 - p;
        var g = c.createLinearGradient(f.x, f.y, f.x2, f.y2);
        g.addColorStop(0, 'rgba(201,165,69,0)');
        g.addColorStop(0.5, f.color);
        g.addColorStop(1, 'rgba(201,165,69,0)');
        c.strokeStyle = g; c.lineCap = 'round';
        c.lineWidth = 3 * (f.s || 1) * (1 - p * 0.5);
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke();
        c.globalAlpha = (1 - p) * 0.5;
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(f.x, f.y - 3); c.lineTo(f.x2, f.y2 - 3); c.stroke();
        c.globalAlpha = 1;
      } else if (f.kind === 'streak') {
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineWidth = 1.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.len * p, f.y); c.stroke();
        c.globalAlpha = 1;
      } else if (f.kind === 'hoop') {
        var rr = f.r0 + (f.r1 - f.r0) * p;
        c.save();
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineWidth = f.lw || 3;
        c.setLineDash([10, 6]); c.lineDashOffset = -f.t * 120;
        c.beginPath(); c.ellipse(f.x, f.y, rr, rr * 0.55, 0, 0, Math.PI * 2); c.stroke();
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'flash') {
        c.globalAlpha = (1 - p) * f.a;
        c.fillStyle = f.color;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
    });
  }

  function draw() {
    if (!ctx) return;
    var c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#efe9db';
    c.fillRect(0, 0, vw, vh);
    c.save();
    c.translate(ox, oy);
    c.scale(scale, scale);

    // 战场：每难一张水墨场景（静态层缓存 + 动态氛围）
    c.drawImage(XY.Scene.bg(S.stage ? S.stage.id : 1), 0, 0, W, H);
    XY.Scene.ambient(c, S.t);

    // 地面特效（法阵、冲击波）
    drawGroundFx(c);

    // 单位统一按脚点纵深排序（同 y 敌先、seq 稳），远者先画
    var items = [];
    S.units.forEach(function (u) { items.push({ y: u.pos.y, seq: items.length, u: u }); });
    S.enemies.forEach(function (e) { if (e.alive) items.push({ y: e.y, seq: items.length, e: e }); });
    items.sort(function (a, b) {
      if (a.y !== b.y) return a.y - b.y;
      if (!!a.e !== !!b.e) return a.e ? -1 : 1;
      return a.seq - b.seq;
    });
    items.forEach(function (it) {
      if (it.e) XY.Sprites.enemy(c, it.e, S.t, S.focusUid);
      else XY.Sprites.hero(c, it.u, S.t);
    });

    // 空中特效（刀光、法术、施法字）
    drawAirFx(c);

    // 飘字
    S.floaters.forEach(function (f) {
      c.globalAlpha = Math.max(0, Math.min(1, f.life / 0.9));
      c.fillStyle = f.color;
      c.font = (f.big ? 'bold ' : '') + Math.round((f.big ? 16 : 13) * (f.s || 1)) + 'px serif';
      c.textAlign = 'center';
      c.fillText(f.text, f.x, f.y);
      c.globalAlpha = 1;
    });
    c.restore();
  }

  function hudState() {
    var boss = null;
    S.enemies.forEach(function (e) { if (e.alive && e.boss) boss = e; });
    var f = form();
    var focus = focusEnemy();
    return {
      active: S.active, over: S.over, t: S.t,
      wave: S.waveIndex + 1, waves: S.waves.length,
      units: S.units, boss: boss, teamCd: S.teamCd, stage: S.stage,
      formation: { index: S.formation, id: f.id, name: f.name, desc: f.desc, cd: S.formCd },
      focus: focus ? { uid: focus.uid, name: focus.name } : null,
      view: { scale: scale, ox: ox, oy: oy, dpr: dpr, vw: vw, vh: vh },
      depth: { horizon: XY.Depth.HORIZON, far: XY.Depth.FAR, near: XY.Depth.NEAR },
      fxCount: S.fx.length,
      enemies: S.enemies.filter(function (e) { return e.alive; }).map(function (e) {
        return { uid: e.uid, name: e.name, x: e.x, y: e.y, lane: e.lane, laneY: e.laneY, scale: XY.Depth.scale(e.y), r: e.boss ? 30 : 20, boss: e.boss, hp: e.hp, maxHp: e.maxHp };
      })
    };
  }

  return {
    bind: bind, start: start, stop: stop, pause: pause, resume: resume,
    isBattling: function () { return S.active && !S.over; },
    isPaused: function () { return !!S.paused; },
    castSkill: castSkill, castUlt: castUlt, castTeam: castTeam,
    cycleFormation: cycleFormation, hud: hudState,
    setSpeed: function (v) { S.speed = v; },
    getSpeed: function () { return S.speed; },
    hooks: S.hooks,
    draw: draw,
    resize: resize
  };
})();
