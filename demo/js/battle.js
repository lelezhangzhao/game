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
    floaters: [], t: 0, speed: 1,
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
      alive: true, hurtT: 0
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
      slowT: 0, pierceT: 0, shield: 0, alive: true, hurtT: 0
    };
  }

  function mult(dt) { return dt * S.speed; }

  function start(stageId) {
    stop();
    var stage = XY.STAGES[stageId - 1];
    S.active = true; S.over = false; S.stage = stage; S.lv = stage.lv;
    S.waveIndex = 0; S.waveDelay = 0;
    S.waves = XY.buildWaves(stage);
    S.enemies = []; S.floaters = []; S.t = 0;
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
    e.hp -= val; e.hurtT = 0.18;
    floatText(e.x, e.y - 24, Math.round(val), crit ? '#8a6a1c' : '#1e1b16', crit);
    if (e.hp <= 0) { e.hp = 0; e.alive = false; }
    return val;
  }

  function hurtUnit(u, raw, elem) {
    if (!u.alive) return 0;
    var red = 1 - u.def / (u.def + 260);
    var val = raw * Math.max(0.15, red) * XY.elemRate(elem, u.elem);
    var taken = form().taken || {};
    if (taken[u.id]) val *= taken[u.id];
    if (u.guardT > 0) val *= 0.6;
    u.hp -= val; u.hurtT = 0.18;
    u.rage = Math.min(100, u.rage + 4);
    floatText(u.pos.x, u.pos.y - 26, Math.round(val), '#a8322a', false);
    if (u.hp <= 0) { u.hp = 0; u.alive = false; log(u.name + ' 倒下了'); }
    return val;
  }

  function healUnit(u, val) {
    if (!u.alive) return;
    var before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + val);
    var real = Math.round(u.hp - before);
    if (real > 0) floatText(u.pos.x, u.pos.y - 26, '+' + real, '#3f6b52', false);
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
    } else if (sk.kind === 'aoe') {
      targets.forEach(function (t) {
        hitEnemy(t, u.atk * sk.coef, u.elem, { magic: u.magic, crit: u.crit });
        if (sk.bleed) t.bleed = { dmg: u.atk * 0.16, t: 4 };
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
    if (ult.kind === 'guard') {
      aliveUnits().forEach(function (m) { m.guardT = 5; });
      log('唐僧 · 普度：全队免伤');
    } else if (ult.kind === 'pierce') {
      targets.forEach(function (t) { t.pierceT = 8; });
      u.hasteT = 8;
      log('悟空 · 大圣威：破甲');
    } else if (ult.kind === 'aoe') {
      targets.forEach(function (t) {
        var raw = u.atk * ult.coef;
        if (t.shield > 0) raw *= 2;
        hitEnemy(t, raw, u.elem, { magic: u.magic, crit: u.crit });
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
      log('法宝 · 照妖镜');
    } else if (kind === 'mount') {
      aliveUnits().forEach(function (m) { m.hasteT = 6; });
      log('坐骑 · 白龙马：全队加速');
    } else if (kind === 'pet') {
      if (!targets.length) return false;
      targets.forEach(function (t) { hitEnemy(t, 260, '火', { magic: true }); });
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
          log(e.name + (ph === 2 ? ' 暴怒：出手更快' : ' 拼命：攻势更凶'));
        }
      }
      e.atkTimer -= dt;
      var target = front();
      if (e.x <= ENEMY_STOP + 6 && e.atkTimer <= 0 && target) {
        var iv = e.interval * (e.slowT > 0 ? 1.4 : 1);
        e.atkTimer = iv;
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

    // 队伍
    S.units.forEach(function (u) {
      var x = u.pos.x, y = u.pos.y;
      c.globalAlpha = u.alive ? 1 : 0.28;
      // 影
      c.fillStyle = 'rgba(30,27,22,.10)';
      c.beginPath(); c.ellipse(x, y + 24, 22, 7, 0, 0, Math.PI * 2); c.fill();
      // 身
      c.fillStyle = u.hurtT > 0 ? '#a8322a' : '#1e1b16';
      c.beginPath();
      c.moveTo(x, y - 9);
      c.quadraticCurveTo(x + 17, y + 9, x + 10, y + 25);
      c.lineTo(x - 10, y + 25);
      c.quadraticCurveTo(x - 17, y + 9, x, y - 9);
      c.fill();
      // 头
      c.fillStyle = '#fbf8f1';
      c.beginPath(); c.arc(x, y - 20, 9, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#1e1b16'; c.lineWidth = 1; c.stroke();
      // 名
      c.fillStyle = '#6d6454'; c.font = '11px serif'; c.textAlign = 'center';
      c.fillText(u.short, x, y + 40);
      // 血条
      var w = 40, hpR = Math.max(0, u.hp / u.maxHp);
      c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(x - w / 2, y + 44, w, 3);
      c.fillStyle = hpR > 0.4 ? '#3f6b52' : '#a8322a'; c.fillRect(x - w / 2, y + 44, w * hpR, 3);
      if (u.guardT > 0) {
        c.strokeStyle = 'rgba(63,107,82,.7)'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, 28, 0, Math.PI * 2); c.stroke();
      }
      if (u.hasteT > 0) {
        c.fillStyle = 'rgba(138,106,28,.7)'; c.font = '10px monospace';
        c.fillText('速', x + 22, y - 12);
      }
      c.globalAlpha = 1;
    });

    // 敌人
    S.enemies.forEach(function (e) {
      if (!e.alive) return;
      var r = e.boss ? 30 : 20;
      c.fillStyle = 'rgba(30,27,22,.10)';
      c.beginPath(); c.ellipse(e.x, e.y + r * 0.8, r, r * 0.3, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = e.hurtT > 0 ? '#a8322a' : 'rgba(30,27,22,.86)';
      c.beginPath(); c.arc(e.x, e.y, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f6f3ea'; c.font = (e.boss ? 14 : 12) + 'px serif'; c.textAlign = 'center';
      c.fillText(e.elem, e.x, e.y + 5);
      c.fillStyle = '#6d6454'; c.font = '11px serif';
      c.fillText(e.name, e.x, e.y + r + 13);
      var w = e.boss ? 80 : 46, hpR = Math.max(0, e.hp / e.maxHp);
      c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(e.x - w / 2, e.y + r + 23, w, 3);
      c.fillStyle = '#a8322a'; c.fillRect(e.x - w / 2, e.y + r + 23, w * hpR, 3);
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
        c.fillStyle = '#f6f3ea'; c.font = 'bold 10px serif'; c.textAlign = 'center';
        c.fillText('集', e.x - r - 19, e.y - r - 5);
      }
    });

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
