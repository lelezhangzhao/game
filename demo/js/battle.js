/* 战斗引擎：自动推进 + 自动普攻 + AI 技能圈 + 四阵型 + 集火 + Boss 三阶段 */
XY.Battle = (function () {
  var W = 375, H = 440;
  var HERO_POS = {
    wukong: { x: 138, y: 250 },
    sha: { x: 138, y: 336 },
    bajie: { x: 82, y: 214 },
    tang: { x: 76, y: 308 }
  };
  var ENEMY_STOP = 202;

  /* 四阵型：位置 + 承伤/攻击修正（演示版把 AOE 减免近似为全队受伤修正） */
  var POS_SETS = [
    HERO_POS,
    { wukong: { x: 158, y: 240 }, sha: { x: 158, y: 344 }, bajie: { x: 92, y: 200 }, tang: { x: 58, y: 328 } },
    { wukong: { x: 104, y: 256 }, sha: { x: 104, y: 318 }, bajie: { x: 94, y: 270 }, tang: { x: 80, y: 300 } },
    { wukong: { x: 162, y: 268 }, sha: { x: 128, y: 336 }, bajie: { x: 84, y: 228 }, tang: { x: 70, y: 304 } }
  ];
  var FORMATIONS = [
    { id: 'fengshi', name: '锋矢', k: '矢', desc: '前排承伤 -10%', taken: { wukong: 0.9, sha: 0.9 }, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'yanxing', name: '雁行', k: '雁', desc: '全队受伤 -15%', taken: { wukong: 0.85, sha: 0.85, bajie: 0.85, tang: 0.85 }, front: ['wukong', 'sha', 'tang', 'bajie'] },
    { id: 'guijia', name: '龟甲', k: '龟', desc: '全队受伤 -12%，攻击 -8%', taken: { wukong: 0.88, sha: 0.88, bajie: 0.88, tang: 0.88 }, atk: 0.92, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'zhuixing', name: '锥形', k: '锥', desc: '全队攻击 +15%，承伤 +10%', taken: { wukong: 1.1, sha: 1.1, bajie: 1.1, tang: 1.1 }, atk: 1.15, front: ['wukong', 'sha', 'bajie', 'tang'] }
  ];

  var S = {
    active: false, over: false, stage: null, lv: 1,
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
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
      fx({
        kind: 'dot', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (opts.up || 0),
        g: opts.g != null ? opts.g : 90, color: color, size: opts.size || (2 + Math.random() * 2),
        life: opts.life || (0.4 + Math.random() * 0.3)
      });
    }
  }
  function fxRing(x, y, r0, r1, color, life, lw) {
    fx({ kind: 'ring', x: x, y: y, r0: r0, r1: r1, color: color, life: life || 0.5, lw: lw || 2 });
  }
  function fxSlash(x, y, ang, color, big) {
    fx({ kind: 'slash', x: x, y: y, ang: ang, color: color, life: big ? 0.3 : 0.18, big: !!big });
  }
  function fxGlyph(x, y, ch, color, size, life) {
    fx({ kind: 'glyph', x: x, y: y, ch: ch, color: color, size: size || 34, life: life || 0.75 });
  }
  function fxBeam(x1, y1, x2, y2, color, life) {
    fx({ kind: 'beam', x: x1, y: y1, x2: x2, y2: y2, color: color, life: life || 0.22 });
  }
  function fxStreak(x, y, len, color) {
    fx({ kind: 'streak', x: x, y: y, len: len || 26, color: color || GOLD, life: 0.3 });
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
    return {
      uid: Math.random(),
      name: src.name, elem: src.elem,
      hp: src.hp, maxHp: src.hp, atk: src.atk, def: src.def, mdef: src.mdef,
      interval: src.interval, atkTimer: 1,
      boss: !!src.boss, phase: 1,
      x: 400 + Math.random() * 45,
      y: 190 + Math.random() * 150,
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
    log('出发：' + stage.name + ' · ' + stage.boss);
    if (S.hooks.hud) S.hooks.hud();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null; S.active = false;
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
    floatText(e.x, e.y - 24, Math.round(val), crit ? '#8a6a1c' : '#1e1b16', crit);
    fxSlash(e.x, e.y, (Math.random() - 0.5) * 1.6, opts.magic ? AZURE : INK, crit);
    fxDots(e.x, e.y - 4, crit ? GOLD : ACCENT, crit ? 10 : 5, 80);
    if (e.hp <= 0) {
      e.hp = 0; e.alive = false;
      fxDots(e.x, e.y, 'rgba(30,27,22,.85)', 12, 110, { life: 0.6, g: 60 });
      if (e.boss) {
        fxRing(e.x, e.y, 10, 70, ACCENT, 0.7, 3);
        fxDots(e.x, e.y, GOLD, 16, 140, { life: 0.8 });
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
    fxDots(u.pos.x, u.pos.y - 8, ACCENT, 6, 60);
    floatText(u.pos.x, u.pos.y - 26, Math.round(val), '#a8322a', false);
    if (u.hp <= 0) { u.hp = 0; u.alive = false; log(u.name + ' 倒下了'); }
    return val;
  }

  function healUnit(u, val) {
    if (!u.alive) return;
    var before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + val);
    var real = Math.round(u.hp - before);
    if (real > 0) {
      floatText(u.pos.x, u.pos.y - 26, '+' + real, '#3f6b52', false);
      fxDots(u.pos.x, u.pos.y, JADE, 7, 26, { up: 46, g: -18, life: 0.75, size: 2 });
    }
  }

  function floatText(x, y, text, color, big) {
    S.floaters.push({ x: x, y: y, text: text, color: color, life: 0.9, big: !!big });
  }

  /* ---------- 技能 ---------- */
  function castSkill(unitId) {
    var u = S.units.filter(function (x) { return x.id === unitId; })[0];
    if (!u || !u.alive || u.skillCd > 0 || !S.active) return false;
    var h = XY.HEROES[unitId];
    var sk = h.skill;
    var targets = aliveEnemies();
    if (!targets.length && sk.kind !== 'heal') return false;

    if (sk.kind === 'heal') {
      aliveUnits().forEach(function (m) { healUnit(m, m.maxHp * 0.22); });
      fxGlyph(u.pos.x, u.pos.y - 30, sk.short, JADE, 36, 0.8);
      aliveUnits().forEach(function (m) {
        fxRing(m.pos.x, m.pos.y + 16, 6, 30, 'rgba(63,107,82,.8)', 0.6, 2);
        fxDots(m.pos.x, m.pos.y, JADE, 4, 20, { up: 40, g: -16, life: 0.7, size: 2 });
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
      fxGlyph(u.pos.x, u.pos.y - 30, sk.short, u.magic ? AZURE : GOLD, 34, 0.7);
      fxBeam(u.pos.x + 12, u.pos.y - 4, t.x, t.y, u.magic ? 'rgba(51,86,111,.8)' : 'rgba(201,165,69,.85)');
      fxSlash(t.x, t.y, (Math.random() - 0.5) * 1.2, ACCENT, true);
      fxRing(t.x, t.y, 8, 34, 'rgba(168,50,42,.7)', 0.45, 2);
    } else if (sk.kind === 'aoe') {
      fxGlyph(u.pos.x, u.pos.y - 30, sk.short, JADE, 34, 0.7);
      targets.forEach(function (t) {
        hitEnemy(t, u.atk * sk.coef, u.elem, { magic: u.magic, crit: u.crit });
        if (sk.bleed) t.bleed = { dmg: u.atk * 0.16, t: 4 };
        fxRing(t.x, t.y, 8, 32, 'rgba(168,50,42,.65)', 0.5, 2);
        fxSlash(t.x, t.y, Math.random() * 3, ACCENT, false);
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
    u.rage = 0;
    fxFlash(ult.kind === 'guard' ? GOLD : ACCENT, 0.13);
    fxGlyph(u.pos.x, u.pos.y - 34, ult.name.charAt(0), ult.kind === 'guard' ? GOLD : ACCENT, 46, 1);
    if (ult.kind === 'guard') {
      aliveUnits().forEach(function (m) { m.guardT = 5; });
      aliveUnits().forEach(function (m) { fxRing(m.pos.x, m.pos.y + 16, 8, 36, 'rgba(201,165,69,.8)', 0.7, 2.5); });
      log('唐僧 · 普度：全队免伤');
    } else if (ult.kind === 'pierce') {
      targets.forEach(function (t) { t.pierceT = 8; });
      u.hasteT = 8;
      aliveUnits().forEach(function (m) { fxStreak(m.pos.x - 2, m.pos.y + 2, 34, GOLD); });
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
      aliveUnits().forEach(function (m) { fxStreak(m.pos.x + 4, m.pos.y - 6, 40, AZURE); fxStreak(m.pos.x + 4, m.pos.y + 8, 30, AZURE); });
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
      var rr = (e.boss ? 30 : 20) + 10;
      if (Math.hypot(e.x - lx, e.y - ly) <= rr) hit = e;
    });
    if (hit) toggleFocus(hit.uid);
  }

  /* ---------- 每帧 ---------- */
  function frame(ts) {
    if (!S.active) return;
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(mult(dt));
    draw();
    if (S.hooks.hud) S.hooks.hud();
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

      // 妖王三阶段：残血开始暴怒，出手更快更重
      if (e.boss) {
        var hr = e.hp / e.maxHp;
        var ph = hr > 0.66 ? 1 : hr > 0.33 ? 2 : 3;
        if (ph !== e.phase) {
          e.phase = ph;
          e.atk *= 1.1;
          e.interval = Math.max(0.95, e.interval * 0.92);
          S.floaters.push({ x: e.x, y: e.y - 44, text: ph === 2 ? '狂' : '暴', color: '#a8322a', life: 0.9, big: true });
          fxGlyph(e.x, e.y - 50, ph === 2 ? '狂' : '暴', ACCENT, 30, 0.7);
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
        fxSlash(target.pos.x, target.pos.y - 6, 0, ACCENT, false);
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
      f.life -= dt; f.y -= 26 * dt;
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
    S.active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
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

  /* ---------- 人物 / 妖怪绘制（程序化水墨立绘） ---------- */
  var HERO_STYLE = {
    tang: { robe: '#efe9db', sash: '#a8322a' },
    wukong: { robe: '#3b3228', sash: '#a8322a' },
    bajie: { robe: '#4a3f33', sash: '#3f6b52' },
    sha: { robe: '#2f3a46', sash: '#8a6a1c' }
  };

  function drawWeapon(c, x, y, id, swing) {
    c.save();
    c.translate(x + 9, y + 8);
    c.rotate(swing);
    c.lineCap = 'round';
    if (id === 'tang') {
      // 九环锡杖
      c.strokeStyle = GOLD; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, 16); c.lineTo(2, -26); c.stroke();
      c.lineWidth = 1.2;
      for (var ti = 0; ti < 3; ti++) {
        c.beginPath(); c.arc(2 + ti * 3, -27 + ti * 1.4, 2.4, 0.2, Math.PI * 1.7); c.stroke();
      }
    } else if (id === 'wukong') {
      // 如意金箍棒
      c.strokeStyle = '#c9a545'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-2, 18); c.lineTo(6, -24); c.stroke();
      c.strokeStyle = ACCENT; c.lineWidth = 4;
      c.beginPath(); c.moveTo(-2.6, 19); c.lineTo(-1.4, 14); c.stroke();
      c.beginPath(); c.moveTo(5.3, -20); c.lineTo(6.7, -26); c.stroke();
    } else if (id === 'bajie') {
      // 九齿钉耙
      c.strokeStyle = '#6d5a3a'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, 18); c.lineTo(4, -20); c.stroke();
      c.strokeStyle = '#b9ae97'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-3, -22); c.lineTo(11, -24); c.stroke();
      for (var bi = -2; bi <= 10; bi += 4) {
        c.beginPath(); c.moveTo(bi, -22); c.lineTo(bi - 1, -27); c.stroke();
      }
    } else {
      // 降妖宝杖
      c.strokeStyle = '#6d5a3a'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, 18); c.lineTo(3, -22); c.stroke();
      c.strokeStyle = '#b8892c'; c.lineWidth = 2;
      c.beginPath(); c.arc(3, -25, 5, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    }
    c.restore();
  }

  function drawHero(c, u) {
    var t = S.t;
    var st = HERO_STYLE[u.id] || HERO_STYLE.tang;
    var bob = u.alive ? Math.sin(t * 2.2 + (u.pos.x + u.pos.y) * 0.07) * 1.2 : 0;
    var shake = u.shakeT > 0 ? Math.sin(t * 110) * 2.4 * (u.shakeT / 0.2) : 0;
    var atk = u.atkT > 0 ? u.atkT / 0.22 : 0;
    var lunge = u.alive && atk > 0 ? Math.sin(atk * Math.PI) * 6 : 0;
    var x = u.pos.x + shake + lunge, y = u.pos.y + bob;

    c.globalAlpha = u.alive ? 1 : 0.25;
    // 影
    c.fillStyle = 'rgba(30,27,22,.10)';
    c.beginPath(); c.ellipse(u.pos.x, u.pos.y + 25, 20, 6.5, 0, 0, Math.PI * 2); c.fill();

    if (!u.alive) {
      c.strokeStyle = 'rgba(109,100,84,.8)'; c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(u.pos.x - 9, u.pos.y + 16); c.lineTo(u.pos.x + 9, u.pos.y + 16); c.stroke();
      c.globalAlpha = 1;
      return;
    }

    // 袍
    c.fillStyle = u.hurtT > 0 ? ACCENT : st.robe;
    c.beginPath();
    c.moveTo(x, y - 13);
    c.quadraticCurveTo(x + 16, y + 7, x + 12, y + 24);
    c.quadraticCurveTo(x, y + 28, x - 12, y + 24);
    c.quadraticCurveTo(x - 16, y + 7, x, y - 13);
    c.closePath(); c.fill();
    // 袈裟／披巾
    c.strokeStyle = st.sash; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 8, y + 1); c.lineTo(x + 9, y + 13); c.stroke();
    // 五行胸徽
    c.fillStyle = ELEM_COLOR[u.elem] || GOLD;
    c.beginPath(); c.arc(x + 1, y + 6, 2, 0, Math.PI * 2); c.fill();

    // 武器
    drawWeapon(c, x, y, u.id, u.atkT > 0 ? Math.sin((1 - atk) * Math.PI) * 0.9 - 0.1 : -0.12);

    // 头
    c.fillStyle = PAPER;
    c.beginPath(); c.arc(x, y - 21, 8.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,27,22,.7)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = 'rgba(30,27,22,.85)';
    c.fillRect(x - 4, y - 23, 1.6, 1.6);
    c.fillRect(x + 2.4, y - 23, 1.6, 1.6);

    // 冠 / 耳 / 箍 / 佛珠
    if (u.id === 'tang') {
      c.fillStyle = INK;
      c.beginPath(); c.arc(x, y - 24, 8.6, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fill();
      c.strokeStyle = GOLD; c.lineWidth = 1.6;
      c.beginPath(); c.arc(x, y - 22.5, 8.4, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      c.fillStyle = ACCENT;
      c.beginPath(); c.arc(x, y - 29, 1.8, 0, Math.PI * 2); c.fill();
    } else if (u.id === 'wukong') {
      c.strokeStyle = GOLD; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y - 23, 7.6, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    } else if (u.id === 'bajie') {
      c.fillStyle = st.robe;
      c.beginPath(); c.ellipse(x - 9.5, y - 22, 3.4, 5.6, -0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + 9.5, y - 22, 3.4, 5.6, 0.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(246,243,234,.45)';
      c.beginPath(); c.ellipse(x - 9.5, y - 22, 1.4, 2.8, -0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + 9.5, y - 22, 1.4, 2.8, 0.5, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = INK;
      c.beginPath(); c.arc(x, y - 24, 8.5, Math.PI * 1.1, Math.PI * 1.9); c.closePath(); c.fill();
      c.fillStyle = '#b8892c';
      for (var ni = -2; ni <= 2; ni++) {
        c.beginPath(); c.arc(x + ni * 3.4, y - 8 + Math.abs(ni) * 0.8, 1.3, 0, Math.PI * 2); c.fill();
      }
    }

    // 加速尾线
    if (u.hasteT > 0) {
      c.strokeStyle = 'rgba(201,165,69,.6)'; c.lineWidth = 1.4; c.lineCap = 'round';
      for (var si = 0; si < 2; si++) {
        c.beginPath(); c.moveTo(x - 19 - si * 5, y + 4 + si * 6); c.lineTo(x - 29 - si * 5, y + 4 + si * 6); c.stroke();
      }
    }
    // 怒气满：金色脉冲
    if (u.rage >= 100) {
      c.globalAlpha = 0.32 + 0.22 * Math.sin(S.t * 6);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 24, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 免伤金罩
    if (u.guardT > 0) {
      c.globalAlpha = 0.5 + 0.2 * Math.sin(S.t * 8);
      c.strokeStyle = 'rgba(201,165,69,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y - 2, 27, Math.PI, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    // 名 / 血条
    c.fillStyle = '#6d6454'; c.font = '11px serif'; c.textAlign = 'center';
    c.fillText(u.short, u.pos.x, u.pos.y + 40);
    var w = 40, hpR = Math.max(0, u.hp / u.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(u.pos.x - w / 2, u.pos.y + 44, w, 3);
    c.fillStyle = hpR > 0.4 ? JADE : ACCENT; c.fillRect(u.pos.x - w / 2, u.pos.y + 44, w * hpR, 3);
    c.globalAlpha = 1;
  }

  function drawEnemy(c, e) {
    var t = S.t;
    var r = e.boss ? 30 : 20;
    var ec = ELEM_COLOR[e.elem] || INK;
    var bob = Math.sin(t * 3 + e.uid * 9) * 1.6;
    var shake = e.shakeT > 0 ? Math.sin(t * 120) * 2.2 * (e.shakeT / 0.14) : 0;
    var atk = e.atkT > 0 ? e.atkT / 0.2 : 0;
    var lunge = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    var x = e.x - lunge + shake, y = e.y + bob;

    // 影
    c.fillStyle = 'rgba(30,27,22,.10)';
    c.beginPath(); c.ellipse(e.x, e.y + r * 0.9, r * 0.95, r * 0.3, 0, 0, Math.PI * 2); c.fill();

    // 妖王金环
    if (e.boss) {
      c.globalAlpha = 0.22 + 0.14 * Math.sin(t * 4);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(e.x, e.y, r + 7, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    // 角
    c.strokeStyle = ec; c.lineWidth = e.boss ? 3.4 : 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.55, y - r * 0.72); c.quadraticCurveTo(x - r * 0.95, y - r * 1.2, x - r * 0.55, y - r * 1.38); c.stroke();
    c.beginPath(); c.moveTo(x + r * 0.55, y - r * 0.72); c.quadraticCurveTo(x + r * 0.95, y - r * 1.2, x + r * 0.55, y - r * 1.38); c.stroke();

    // 身（墨团）
    c.fillStyle = e.hurtT > 0 ? ACCENT : 'rgba(30,27,22,.88)';
    c.beginPath(); c.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2); c.fill();

    // 眼
    c.fillStyle = e.boss ? '#c9a545' : 'rgba(246,243,234,.9)';
    var er = e.boss ? 2.2 : 1.8;
    c.beginPath(); c.arc(x - r * 0.32, y - r * 0.18, er, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + r * 0.32, y - r * 0.18, er, 0, Math.PI * 2); c.fill();
    // 獗牙
    c.strokeStyle = 'rgba(246,243,234,.75)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(x - r * 0.22, y + r * 0.34); c.lineTo(x - r * 0.3, y + r * 0.56); c.stroke();
    c.beginPath(); c.moveTo(x + r * 0.22, y + r * 0.34); c.lineTo(x + r * 0.3, y + r * 0.56); c.stroke();

    // 王冠 / 骨棒
    if (e.boss) {
      c.fillStyle = '#c9a545';
      c.beginPath();
      c.moveTo(x - 10, y - r - 6);
      c.lineTo(x - 6, y - r - 14); c.lineTo(x - 2, y - r - 7);
      c.lineTo(x + 2, y - r - 15); c.lineTo(x + 6, y - r - 7);
      c.lineTo(x + 10, y - r - 14); c.lineTo(x + 12, y - r - 4);
      c.closePath(); c.fill();
      c.strokeStyle = 'rgba(109,100,84,.9)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + r * 0.7, y + r * 0.3); c.lineTo(x + r * 1.22, y - r * 0.55); c.stroke();
      c.fillStyle = 'rgba(109,100,84,.9)';
      c.beginPath(); c.arc(x + r * 1.26, y - r * 0.62, 4.5, 0, Math.PI * 2); c.fill();
    } else {
      c.strokeStyle = 'rgba(109,100,84,.85)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x + r * 0.7, y + r * 0.35); c.lineTo(x + r * 1.12, y - r * 0.42); c.stroke();
    }

    // 五行徽记
    c.fillStyle = PAPER;
    c.beginPath(); c.arc(x + r * 0.95, y + r * 0.72, 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,27,22,.5)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = ec; c.font = 'bold 9px serif'; c.textAlign = 'center';
    c.fillText(e.elem, x + r * 0.95, y + r * 0.72 + 3.2);

    // 名 / 血条
    c.fillStyle = '#6d6454'; c.font = '11px serif';
    c.fillText(e.name, e.x, e.y + r + 13);
    var w = e.boss ? 80 : 46, hpR = Math.max(0, e.hp / e.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(e.x - w / 2, e.y + r + 23, w, 3);
    c.fillStyle = ACCENT; c.fillRect(e.x - w / 2, e.y + r + 23, w * hpR, 3);

    if (e.slowT > 0) { c.fillStyle = 'rgba(51,86,111,.7)'; c.font = '10px monospace'; c.fillText('缓', e.x - r - 10, e.y); }
    if (e.shield > 0) { c.strokeStyle = 'rgba(138,106,28,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(e.x, e.y, r + 5, 0, Math.PI * 2); c.stroke(); }
    if (e.uid === S.focusUid) {
      // 集火双圈：内实线 + 外虚线，左上角「集」字签
      c.strokeStyle = 'rgba(168,50,42,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(e.x, e.y, r + 9, 0, Math.PI * 2); c.stroke();
      c.setLineDash([4, 4]);
      c.beginPath(); c.arc(e.x, e.y, r + 15, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#a8322a';
      c.fillRect(e.x - r - 26, e.y - r - 16, 14, 14);
      c.fillStyle = '#f6f3ea'; c.font = 'bold 10px serif';
      c.fillText('集', e.x - r - 19, e.y - r - 5);
    }
  }

  /* ---------- 特效绘制 ---------- */
  function drawGroundFx(c) {
    S.fx.forEach(function (f) {
      if (f.kind !== 'ring') return;
      var p = f.t / f.life, rr = f.r0 + (f.r1 - f.r0) * p;
      c.globalAlpha = Math.max(0, 1 - p) * 0.9;
      c.strokeStyle = f.color;
      c.lineWidth = Math.max(0.6, f.lw * (1 - p * 0.6));
      c.beginPath(); c.ellipse(f.x, f.y + 4, rr, rr * 0.42, 0, 0, Math.PI * 2); c.stroke();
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
        c.save();
        c.translate(f.x, f.y);
        c.rotate(f.ang);
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineCap = 'round';
        c.lineWidth = (f.big ? 3.6 : 2.2) * (1 - p * 0.4);
        c.beginPath(); c.arc(0, 0, f.big ? 20 : 14, -1 + p * 0.5, 1 + p * 0.5); c.stroke();
        c.globalAlpha = (1 - p) * 0.6;
        c.beginPath(); c.arc(0, 0, f.big ? 26 : 19, -0.7 + p * 0.5, 0.7 + p * 0.5); c.stroke();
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
        c.lineWidth = 3 * (1 - p * 0.5);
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

    // 云纹
    c.strokeStyle = 'rgba(30,27,22,.08)';
    c.lineWidth = 1.2;
    [[70, 96, 34], [120, 80, 22], [284, 106, 30], [330, 90, 20]].forEach(function (p) {
      c.beginPath();
      c.arc(p[0], p[1], p[2], Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
    });

    // 远山
    c.fillStyle = 'rgba(30,27,22,.07)';
    c.beginPath();
    c.moveTo(0, 250);
    c.quadraticCurveTo(60, 150, 120, 236);
    c.quadraticCurveTo(180, 300, 235, 214);
    c.quadraticCurveTo(300, 120, 375, 240);
    c.lineTo(375, 440); c.lineTo(0, 440);
    c.closePath(); c.fill();

    c.fillStyle = 'rgba(30,27,22,.05)';
    c.beginPath();
    c.moveTo(0, 300);
    c.quadraticCurveTo(90, 240, 170, 300);
    c.quadraticCurveTo(260, 356, 375, 286);
    c.lineTo(375, 440); c.lineTo(0, 440);
    c.closePath(); c.fill();

    // 路
    c.strokeStyle = 'rgba(30,27,22,.16)';
    c.lineWidth = 14;
    c.beginPath();
    c.moveTo(45, 380);
    c.quadraticCurveTo(160, 360, 230, 300);
    c.quadraticCurveTo(300, 240, 380, 250);
    c.stroke();

    // 地面特效（法阵、冲击波）
    drawGroundFx(c);

    // 队伍
    S.units.forEach(function (u) { drawHero(c, u); });

    // 敌人
    S.enemies.forEach(function (e) { if (e.alive) drawEnemy(c, e); });

    // 空中特效（刀光、法术、施法字）
    drawAirFx(c);

    // 飘字
    S.floaters.forEach(function (f) {
      c.globalAlpha = Math.max(0, Math.min(1, f.life / 0.9));
      c.fillStyle = f.color;
      c.font = (f.big ? 'bold 16px' : '13px') + ' serif';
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
      fxCount: S.fx.length,
      enemies: S.enemies.filter(function (e) { return e.alive; }).map(function (e) {
        return { uid: e.uid, name: e.name, x: e.x, y: e.y, r: e.boss ? 30 : 20, boss: e.boss, hp: e.hp, maxHp: e.maxHp };
      })
    };
  }

  return {
    bind: bind, start: start, stop: stop,
    castSkill: castSkill, castUlt: castUlt, castTeam: castTeam,
    cycleFormation: cycleFormation, hud: hudState,
    setSpeed: function (v) { S.speed = v; },
    getSpeed: function () { return S.speed; },
    hooks: S.hooks,
    draw: draw,
    resize: resize
  };
})();
