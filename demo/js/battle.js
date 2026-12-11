/* 战斗引擎 v3：斜俯视跟随镜头下的世界行军
 * 三段式循环：march 自动行军 → battle 遭遇战（怪主动/被动/埋伏）→ clearing 清场再上路
 * 坐标系：worldX∈[0,WORLD.W] 世界横轴；screenX = worldX - camX；y 仍是纵深轴（越大越近）
 * 战斗像素不变式：战斗态 camX = teamX - TEAM_X，悟空恒在屏幕 x=168（与旧版布局一致）
 */
XY.Battle = (function () {
  /* 打击感开关：?juice=0 一键回退旧表现（便于 A/B 对比与线上回滚） */
  var JUICE = true;
  var HS_DEBUG = false;      // ?hsdebug=1：顿帧放大 8 倍，供截图/手感调参
  try {
    if (/[?&]juice=0/.test(location.search)) JUICE = false;
    if (/[?&]hsdebug=1/.test(location.search)) HS_DEBUG = true;
  } catch (e) {}
  var HITSTOP_K = 0.18;      // 顿帧期间的时间流速（越小越顿）
  var W = 375, H = 440;
  var TEAM_X = 168;          // 战斗态悟空屏幕锚
  var ENGAGE_REL = 34;       // 敌人停步 = teamX+34（屏幕 202）
  var MARCH_SPEED = 46;      // 行军队速 px/s
  var CAM_K = 7;             // 相机一阶平滑
  var HERO_RANGE = 150;      // 普攻射程
  var SPAWN_LEAD = 250;      // 敌人生成点（屏幕外）
  var CLEAR_T = 1.0;
  var ACTIVATE_LEAD = 220;   // 提前激活距离（敌人从屏右冲入，迎面遇敌）
  var LANES = { far: 215, mid: 275, near: 335 };

  /* 四阵型：相对 teamX 的偏移（旧屏幕坐标 - 168，战斗态逐像素一致） */
  var BATTLE_OFF = [
    { wukong: { x: 0, y: 322 }, sha: { x: -18, y: 342 }, tang: { x: -52, y: 248 }, bajie: { x: -80, y: 262 } },
    { wukong: { x: -4, y: 316 }, sha: { x: -34, y: 340 }, tang: { x: -68, y: 244 }, bajie: { x: -102, y: 260 } },
    { wukong: { x: -30, y: 322 }, sha: { x: -42, y: 344 }, tang: { x: -66, y: 244 }, bajie: { x: -52, y: 262 } },
    { wukong: { x: 0, y: 332 }, sha: { x: -26, y: 344 }, tang: { x: -76, y: 246 }, bajie: { x: -92, y: 258 } }
  ];
  /* 行军队形：悟空探路在前，唐僧居中，八戒悟净殿后 */
  var MARCH_OFF = {
    wukong: { x: 26, y: 320 },
    tang: { x: -10, y: 292 },
    bajie: { x: -48, y: 336 },
    sha: { x: -82, y: 310 }
  };
  var FORMATIONS = [
    { id: 'fengshi', name: '锋矢', k: '矢', desc: '前排承伤 -10%', taken: { wukong: 0.9, sha: 0.9 }, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'yanxing', name: '雁行', k: '雁', desc: '全队受伤 -15%', taken: { wukong: 0.85, sha: 0.85, bajie: 0.85, tang: 0.85 }, front: ['wukong', 'sha', 'tang', 'bajie'] },
    { id: 'guijia', name: '龟甲', k: '龟', desc: '全队受伤 -12%，攻击 -8%', taken: { wukong: 0.88, sha: 0.88, bajie: 0.88, tang: 0.88 }, atk: 0.92, front: ['wukong', 'sha', 'bajie', 'tang'] },
    { id: 'zhuixing', name: '锥形', k: '锥', desc: '全队攻击 +15%，承伤 +10%', taken: { wukong: 1.1, sha: 1.1, bajie: 1.1, tang: 1.1 }, atk: 1.15, front: ['wukong', 'sha', 'bajie', 'tang'] }
  ];

  var S = {
    active: false, over: false, paused: false, stage: null, lv: 1,
    mode: 'march', teamX: 0, camX: 0,
    groups: [], groupIndex: 0, clearT: 0, shakeT: 0, shakeAmp: 0, shakeDur: 0, hitStopT: 0,
    units: [], enemies: [],
    teamCd: { relic: 0, mount: 0, pet: 0, relicUses: 0 },
    floaters: [], fx: [], dust: [], dustT: 0, t: 0, speed: 1,
    splat: [], combo: { n: 0, t: 0 }, ultT: 0, hurtFlash: 0,
    formation: 0, formCd: 0, focusUid: null,
    hooks: { hud: null, log: null, end: null, toast: null, cast: null, focus: null }
  };
  var raf = null, lastTs = 0;

  function log(text) { if (S.hooks.log) S.hooks.log(text); }
  function form() { return FORMATIONS[S.formation]; }
  function worldW() { return (XY.WORLD && XY.WORLD.W) || 1480; }
  function offOf(heroId) {
    if (S.mode === 'march') return MARCH_OFF[heroId] || MARCH_OFF.wukong;
    var set = BATTLE_OFF[S.formation] || BATTLE_OFF[0];
    return set[heroId] || BATTLE_OFF[0][heroId] || { x: 30, y: 280 };
  }
  function notifyCast(heroId, slot) {
    if (S.hooks.cast) S.hooks.cast(heroId, slot);
  }

  /* ---------- 特效池（纯 Canvas 程序化绘制，水墨风） ---------- */
  var INK = '#1e1b16', PAPER = '#f6f3ea', ACCENT = '#a8322a', GOLD = '#8a6a1c', JADE = '#3f6b52', AZURE = '#33566f';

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
    var off = MARCH_OFF[heroId] || MARCH_OFF.wukong;
    return {
      id: heroId, name: h.name, short: h.short, elem: h.elem,
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, mdef: st.mdef,
      magic: h.magic, coef: h.coef, crit: st.crit,
      interval: st.interval, atkTimer: 0.6,
      skillCd: 0, rage: 0, aiT: Math.random() * 0.6,
      slowT: 0, guardT: 0, hasteT: 0, bleed: null,
      pos: { x: S.teamX + off.x, y: off.y },
      alive: true, hurtT: 0, atkT: 0, shakeT: 0, kx: 0,
      anim: { phase: Math.random() * 6.28, walk: 0, facing: 1 }
    };
  }

  function mkEnemy(member, gid, g) {
    var src = member.src;
    var laneY = LANES[member.lane] || LANES.mid;
    var wx0 = S.teamX + SPAWN_LEAD + (member.slot || 0) * 30;   // 相对队伍生成（屏幕右外）
    if (member.type === 'ambush') wx0 = S.teamX - 180;          // 埋伏在队伍身后（屏幕左外）
    return {
      uid: Math.random(), gid: gid,
      name: src.name, elem: src.elem,
      hp: src.hp, maxHp: src.hp, atk: src.atk, def: src.def, mdef: src.mdef,
      interval: src.interval, atkTimer: 1,
      boss: !!src.boss, phase: 1,
      x: wx0, y: laneY,
      lane: member.lane, laneY: laneY, jitter: src.boss ? 0 : (Math.random() * 14 - 7),
      slotDrop: (member.slot || 0) * 14 - 20,
      type: member.type || 'aggro',
      delay: member.delay || 0,
      spawned: !(member.delay > 0),
      alertT: (member.delay > 0) ? 0 : 0.32,
      deathT: 0,
      slowT: 0, pierceT: 0, shield: 0, alive: true, hurtT: 0, atkT: 0, shakeT: 0, kx: 0,
      anim: { phase: Math.random() * 6.28, walk: 0 }
    };
  }

  /* 贴地土尘（英雄行军/敌人冲锋共用） */
  function dustAt(x, y) {
    var r = XY.Depth.scale(y);
    S.dust.push({ x: x, y: y, r: (1.4 + Math.random() * 1.7) * r, life: 0.35 + Math.random() * 0.18, t: 0 });
    if (S.dust.length > 48) S.dust.shift();
  }

  /* ---------- 打击感三件套：顿帧 / 分级震屏 / 音效桥 ---------- */
  function hitStop(sec) {
    if (!JUICE) return;
    if (HS_DEBUG) sec *= 8;
    S.hitStopT = Math.max(S.hitStopT, sec);     // 取最大不累加，防连击卡死
  }
  function shake(sec, amp) {
    if (!JUICE) return;
    if (sec >= S.shakeT) { S.shakeT = sec; S.shakeDur = sec; }
    S.shakeAmp = Math.max(S.shakeAmp, amp || 1);
  }
  function sfx(name, v) {
    if (XY.Sound && XY.Sound.play) XY.Sound.play(name, v);
  }

  function mult(dt) { return dt * S.speed; }

  function start(stageId) {
    stop();
    var stage = XY.STAGES[stageId - 1];
    S.active = true; S.over = false; S.stage = stage; S.lv = stage.lv;
    S.mode = 'march';
    S.teamX = (XY.WORLD && XY.WORLD.START_X) || 168;
    S.camX = Math.max(0, Math.min(worldW() - W, S.teamX - TEAM_X));
    S.groups = XY.buildRoute(stage).map(function (g) {
      return { id: g.id, label: g.label, triggerX: g.triggerX, boss: g.boss, wave: g.wave, active: false, done: false, t: 0, list: [] };
    });
    S.groupIndex = 0; S.clearT = 0; S.shakeT = 0; S.shakeAmp = 0; S.shakeDur = 0; S.hitStopT = 0;
    S.enemies = []; S.floaters = []; S.fx = []; S.dust = []; S.dustT = 0; S.t = 0;
    S.splat = []; S.combo = { n: 0, t: 0 }; S.ultT = 0; S.hurtFlash = 0;
    S.teamCd = { relic: 0, mount: 0, pet: 0, relicUses: 0 };
    S.formCd = 0; S.focusUid = null;
    var st = XY.State.get();
    S.units = [];
    XY.HERO_ORDER.forEach(function (id) {
      if (st.heroes.indexOf(id) >= 0) S.units.push(mkUnit(id));
    });
    lastTs = 0;
    S.paused = false;
    if (XY.Native && XY.Native.keepAwake) XY.Native.keepAwake(true);
    log('出发：' + stage.name + ' · 目标 ' + stage.boss);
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

  /* 遭遇组激活：敌人从屏幕外杀来 */
  function activateGroup(g) {
    g.active = true; g.t = 0; g.list = [];
    S.mode = 'battle';
    g.wave.forEach(function (m) {
      var e = mkEnemy(m, g.id, g);
      g.list.push(e);
      S.enemies.push(e);
    });
    if (g.boss) {
      shake(0.5, 4);
      hitStop(0.14);
      sfx('roar');
      fxFlash(ACCENT, 0.1);
      log('妖王 · ' + S.stage.boss + ' 挡道！');
      if (S.hooks.toast) S.hooks.toast('妖王现身：' + S.stage.boss);
    } else {
      log('遇敌：' + g.label + '（' + g.wave.length + ' 个）');
    }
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
  function aliveSpawnedEnemies() {
    return S.enemies.filter(function (e) { return e.alive && e.spawned; });
  }
  /* 屏内敌人：屏幕 [-40, W+60] 之外不打（避免对着屏幕外空气挥拳） */
  function onScreen(e) {
    var sx = e.x - S.camX;
    return sx > -40 && sx < W + 60;
  }
  function fightTargets() {
    return aliveSpawnedEnemies().filter(onScreen);
  }

  function focusEnemy() {
    if (S.focusUid == null) return null;
    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.alive && e.spawned && e.uid === S.focusUid) return e;
    }
    return null;
  }

  function nearestEnemy(x, noRange) {
    var locked = focusEnemy();
    if (locked && (noRange || Math.abs(locked.x - x) <= HERO_RANGE)) return locked;
    var list = aliveSpawnedEnemies();
    if (!noRange) {
      list = list.filter(function (e) { return Math.abs(e.x - x) <= HERO_RANGE; });
    }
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
    if (e.type === 'stand') e.type = 'aggro';   // 被动怪挨打即醒
    e.hp -= val; e.hurtT = 0.18; e.shakeT = 0.12;
    var es = XY.Depth.scale(e.y);
    /* 击退：推向远离队伍的一侧（纯视觉位移，不影响逻辑 x） */
    var kdir = e.x >= S.teamX ? 1 : -1;
    var kpow = (crit ? 9 : (opts.knock != null ? opts.knock : 4.5)) * es;
    if (JUICE) e.kx = Math.max(-24, Math.min(24, (e.kx || 0) + kdir * kpow));
    /* 打击反馈：顿帧 + 震屏 + 音效 */
    hitStop(crit ? 0.09 : (opts.stop != null ? opts.stop : 0.045));
    shake(crit ? 0.1 : 0.06, crit ? 2 : 1);
    sfx(crit ? 'crit' : 'hit');
    S.combo.n++; S.combo.t = 1.1;               // 连击：1.1s 窗口内累积
    mergeFloat(e.uid, e.x, e.y - 24 * es, Math.round(val), crit ? '#8a6a1c' : '#1e1b16', crit, es);
    /* 刀光按攻击方向切入：敌在右往右下砍，敌在左往左下砍 */
    var sang = (kdir > 0 ? 0.3 : Math.PI - 0.3) + (Math.random() - 0.5) * 0.9;
    fxSlash(e.x, e.y, sang, opts.magic ? AZURE : INK, crit, es);
    fxDots(e.x, e.y - 4 * es, crit ? GOLD : ACCENT, crit ? 10 : 5, 80, { scale: es });
    if (e.hp <= 0) {
      e.hp = 0; e.alive = false; e.deathT = 0.35;
      /* 墨爆：沿远离队伍方向溅射 + 地面墨渍残留 */
      var edir = e.x >= S.teamX ? 1 : -1;
      for (var dj = 0; dj < 18; dj++) {
        var dja = (Math.random() - 0.5) * 2.6;
        var djv = (40 + Math.random() * 130) * es;
        fx({
          kind: 'dot', x: e.x, y: e.y - 6 * es,
          vx: Math.cos(dja) * djv * 0.8 + edir * 30, vy: Math.sin(dja) * djv * 0.6 - 40 * es,
          g: 160 * es, color: 'rgba(30,27,22,.85)', size: (1.2 + Math.random() * 2.2) * es,
          life: 0.5 + Math.random() * 0.3
        });
      }
      var blobs = [];
      for (var bj = 0; bj < 4; bj++) {
        blobs.push({ dx: (Math.random() - 0.5) * 26 * es, dy: (Math.random() - 0.5) * 8 * es, r: (2 + Math.random() * 5) * es });
      }
      S.splat.push({ x: e.x, y: e.y + 2, blobs: blobs, t: 0, life: 2.5 });
      if (S.splat.length > 12) S.splat.shift();
      sfx('kill');
      if (e.boss) {
        fxRing(e.x, e.y, 10, 70, ACCENT, 0.7, 3);
        fxDots(e.x, e.y, GOLD, 16, 140, { life: 0.8, scale: es });
        shake(0.35, 4); hitStop(0.2); sfx('roar');
      }
    }
    return val;
  }

  function hurtUnit(u, raw, elem, fromX) {
    if (!u.alive) return 0;
    var red = 1 - u.def / (u.def + 260);
    var val = raw * Math.max(0.15, red) * XY.elemRate(elem, u.elem);
    var taken = form().taken || {};
    if (taken[u.id]) val *= taken[u.id];
    if (u.guardT > 0) val *= 0.6;
    u.hp -= val; u.hurtT = 0.18; u.shakeT = 0.2;
    u.rage = Math.min(100, u.rage + 4);
    /* 受击反馈：反向击退 + 轻顿帧 + 微震 */
    var kdir = (fromX != null && fromX < u.pos.x) ? 1 : -1;
    if (JUICE) u.kx = Math.max(-8, Math.min(8, (u.kx || 0) + kdir * 3));
    hitStop(0.035);
    shake(0.05, 1.2);
    sfx('hurt');
    var us = XY.Depth.scale(u.pos.y);
    fxDots(u.pos.x, u.pos.y - 8 * us, ACCENT, 6, 60, { scale: us });
    mergeFloat(u.id, u.pos.x, u.pos.y - 26 * us, Math.round(val), '#a8322a', false, us);
    if (JUICE && val / u.maxHp > 0.06) S.hurtFlash = Math.max(S.hurtFlash, 0.3);   // 重击：屏幕四周朱红边
    if (u.hp <= 0) { u.hp = 0; u.alive = false; if (JUICE) S.hurtFlash = 0.45; sfx('death'); shake(0.22, 2.6); log(u.name + ' 倒下了'); }
    return val;
  }

  function healUnit(u, val) {
    if (!u.alive) return;
    var before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + val);
    var real = Math.round(u.hp - before);
    if (real > 0) {
      var us = XY.Depth.scale(u.pos.y);
      mergeFloat('heal-' + u.id, u.pos.x, u.pos.y - 26 * us, real, '#3f6b52', false, us);
      fxDots(u.pos.x, u.pos.y, JADE, 7, 26, { up: 46, g: -18, life: 0.75, size: 2, scale: us });
    }
  }

  function floatText(x, y, text, color, big, sc) {
    S.floaters.push({ x: x, y: y, text: text, color: color, life: 0.9, big: !!big, s: sc || 1, jx: Math.random() * 4 - 2 });
  }
  /* 伤害数字合并：同一目标 0.14s 内的连击累加，避免数字叠字 */
  function mergeFloat(key, x, y, val, color, big, sc) {
    if (val <= 0) return;
    for (var i = S.floaters.length - 1; i >= 0; i--) {
      var f = S.floaters[i];
      if (f.key === key && f.t0 != null && S.t - f.t0 < 0.14) {
        f.num += val;
        f.text = String(f.num);
        f.big = f.big || !!big;
        if (big) f.color = color;
        f.life = 0.9; f.y = y; f.jx = Math.random() * 4 - 2;
        return;
      }
    }
    /* 不同来源同时命中：同位置叠字向上错开一行 */
    var by = y;
    for (var j = 0; j < S.floaters.length; j++) {
      var g = S.floaters[j];
      if (g.life > 0.7 && Math.abs(g.x - x) < 12 && Math.abs(g.y - by) < 14) by -= 13;
    }
    S.floaters.push({ key: key, num: val, x: x, y: by, text: String(val), color: color, life: 0.9, big: !!big, s: sc || 1, t0: S.t, jx: Math.random() * 4 - 2 });
  }

  /* ---------- 技能 ---------- */
  function castSkill(unitId) {
    var u = S.units.filter(function (x) { return x.id === unitId; })[0];
    if (!u || !u.alive || u.skillCd > 0 || !S.active) return false;
    var h = XY.HEROES[unitId];
    var sk = h.skill;
    var targets = fightTargets();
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
    sfx('cast');
    notifyCast(unitId, 0);
    return true;
  }

  function castUlt(unitId) {
    var u = S.units.filter(function (x) { return x.id === unitId; })[0];
    if (!u || !u.alive || u.rage < 100 || !S.active) return false;
    var h = XY.HEROES[unitId];
    var ult = h.ult;
    var targets = fightTargets();
    if (!targets.length && ult.kind !== 'guard') return false;
    var us = XY.Depth.scale(u.pos.y);
    u.rage = 0;
    hitStop(ult.kind === 'guard' ? 0.1 : 0.12);
    shake(0.18, 3);
    S.ultT = 0.5;                                // 大招暗角演出
    sfx('ult');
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
    var targets = fightTargets();
    if (kind === 'relic') {
      if (!targets.length) return false;
      targets.forEach(function (t) { t.shield = 0; t.pierceT = 6; hitEnemy(t, 110, '金', { magic: true }); });
      S.teamCd.relicUses++;
      fxFlash(GOLD, 0.12);
      fxGlyph(S.teamX + 22, 214, cfg.short, GOLD, 44, 1);
      targets.forEach(function (t) { fxRing(t.x, t.y, 6, 40, 'rgba(201,165,69,.7)', 0.55, 2); });
      log('法宝 · 照妖镜');
    } else if (kind === 'mount') {
      aliveUnits().forEach(function (m) { m.hasteT = 6; });
      fxGlyph(S.teamX + 22, 214, cfg.short, AZURE, 40, 0.9);
      aliveUnits().forEach(function (m) { var ms = XY.Depth.scale(m.pos.y); fxStreak(m.pos.x + 4, m.pos.y - 6, 40, AZURE, ms); fxStreak(m.pos.x + 4, m.pos.y + 8, 30, AZURE, ms); });
      log('坐骑 · 白龙马：全队加速');
    } else if (kind === 'pet') {
      if (!targets.length) return false;
      targets.forEach(function (t) { hitEnemy(t, 260, '火', { magic: true }); });
      fxGlyph(S.teamX + 22, 214, cfg.short, ACCENT, 40, 0.9);
      fx({ kind: 'hoop', x: S.teamX + 42, y: 220, r0: 14, r1: 96, color: '#c9a545', life: 0.6, lw: 3 });
      targets.forEach(function (t) { fxRing(t.x, t.y, 8, 36, 'rgba(201,165,69,.75)', 0.5, 2.5); });
      log('宠物 · 哪吒：乾坤圈');
    }
    S.teamCd[kind] = cfg.cd;
    shake(0.14, 2.2);
    sfx('cast');
    notifyCast('tang', kind === 'relic' ? 1 : kind === 'mount' ? 2 : 3);
    return true;
  }

  /* ---------- 技能 AI（保命优先） ---------- */
  function lowestAlly() {
    var list = aliveUnits();
    if (!list.length) return null;
    list.sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; });
    return list[0];
  }

  function bossAlive() {
    return aliveSpawnedEnemies().some(function (e) { return e.boss; });
  }

  function aiCast() {
    if (!fightTargets().length) return;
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
      if (!e.alive || !e.spawned) return;
      var sx = e.x - S.camX;
      if (sx > W || sx < -20) return;
      var es = XY.Depth.scale(e.y);
      var rr = (e.boss ? 30 : 20) * es + 10;
      if (Math.hypot(sx - lx, e.y - ly) <= rr) hit = e;
    });
    if (hit) toggleFocus(hit.uid);
  }

  /* ---------- 每帧 ---------- */
  function frame(ts) {
    if (!S.active || S.paused) return;
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    var gdt = dt * S.speed;
    if (S.hitStopT > 0) {                        // 顿帧：世界降速但不完全停
      S.hitStopT = Math.max(0, S.hitStopT - gdt);
      gdt *= HITSTOP_K;
    }
    try {
      update(gdt);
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
    if (S.shakeT > 0) {
      S.shakeT -= dt;
      if (S.shakeT <= 0) { S.shakeT = 0; S.shakeAmp = 0; S.shakeDur = 0; }
    }

    // 遭遇组：埋伏延迟出场 / 清场检测（按组 id 统计，防下一组休眠怪干扰）
    S.groups.forEach(function (g) {
      if (!g.active || g.done) return;
      g.t += dt;
      g.list.forEach(function (e) {
        if (e.spawned || !e.alive) return;
        if (g.t >= e.delay) {
          e.spawned = true;
          e.alertT = 0.32;
          var es = XY.Depth.scale(e.y);
          fxDots(e.x, e.y, 'rgba(30,27,22,.85)', 14, 120, { scale: es, life: 0.5 });
          fxRing(e.x, e.y, 6, 34, 'rgba(30,27,22,.5)', 0.4, 2);
          log('有埋伏！' + e.name + ' 从身后杀出');
        }
      });
      var left = S.enemies.some(function (e) { return e.gid === g.id && e.alive; });
      if (!left) {
        g.done = true;
        if (S.mode === 'battle') {
          S.mode = 'clearing';
          S.clearT = CLEAR_T;
          log('肃清：' + g.label + '，准备继续赶路');
        }
      }
    });

    // 行军推进：接近下一组触发点即开战（提前量让敌人迎面冲入）
    if (S.mode === 'march') {
      var next = S.groups[S.groupIndex];
      if (next && !next.active) {
        S.teamX += MARCH_SPEED * S.speed * dt;
        if (S.teamX >= next.triggerX - ACTIVATE_LEAD) {
          activateGroup(next);
        }
      }
    }

    // 清场后继续赶路 / 全胜
    if (S.mode === 'clearing') {
      S.clearT -= dt;
      if (S.clearT <= 0) {
        S.groupIndex++;
        if (S.groupIndex >= S.groups.length) { finish(true); return; }
        S.mode = 'march';
        log(S.groups[S.groupIndex].label + '在前方，继续赶路');
      }
    }

    // 相机：一阶平滑跟随（相机冻结在队尾 TEAM_X，行军时背景向左掠动）
    var targetCam = Math.max(0, Math.min(worldW() - W, S.teamX - TEAM_X));
    S.camX += (targetCam - S.camX) * Math.min(1, 1 - Math.exp(-CAM_K * dt));

    // 敌人
    S.enemies.forEach(function (e) {
      if (e.deathT > 0) e.deathT = Math.max(0, e.deathT - dt);
      if (e.kx) { e.kx *= Math.exp(-10 * dt); if (Math.abs(e.kx) < 0.06) e.kx = 0; }
      if (!e.alive || !e.spawned) return;
      if (e.slowT > 0) e.slowT -= dt;
      if (e.pierceT > 0) e.pierceT -= dt;
      if (e.hurtT > 0) e.hurtT -= dt;
      if (e.atkT > 0) e.atkT -= dt;
      if (e.shakeT > 0) e.shakeT -= dt;
      if (e.bleed) {
        e.bleed.t -= dt;
        e.hp -= e.bleed.dmg * dt;
        if (e.hp <= 0) { e.hp = 0; e.alive = false; e.deathT = 0.35; }
      }
      var engageX = S.teamX + ENGAGE_REL + e.slotDrop;
      // 被动怪：挨打/队伍逼近/战况打响 3 秒后起身（防止屏外站桩死锁）
      if (e.type === 'stand') {
        if (e.standT == null) e.standT = 3;
        e.standT -= dt;
        if (e.hurtT > 0 || e.standT <= 0 || S.teamX > e.x - 130) e.type = 'aggro';
      }
      var chargeSpd = e.boss ? 52 : 88;
      if (e.slowT > 0) chargeSpd *= 0.55;
      if (e.alertT > 0) {
        e.alertT -= dt;                       // 前摇蓄势
        e.anim.walk = Math.max(0, e.anim.walk - 6 * dt);
      } else if (e.type !== 'stand') {
        if (e.x > engageX + 2) {
          e.x = Math.max(engageX, e.x - chargeSpd * dt);
          e.anim.walk = 1;
          if (Math.random() < 0.12) dustAt(e.x + 3, e.y + 2);
        } else if (e.x < engageX - 2) {
          e.x = Math.min(engageX, e.x + chargeSpd * 0.8 * dt);
          e.anim.walk = 1;
          if (Math.random() < 0.12) dustAt(e.x - 3, e.y + 2);
        } else {
          e.anim.walk = Math.max(0, e.anim.walk - 6 * dt);
        }
        e.anim.phase += e.anim.walk * chargeSpd * 0.22 * dt;
      }
      // 纵深归位：越靠近战线越贴车道线
      var dp = Math.max(0, Math.min(1, 1 - (e.x - engageX) / 240));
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
          shake(0.2, 2.5);
          sfx('roar');
          log(e.name + (ph === 2 ? ' 暴怒：出手更快' : ' 拼命：攻势更凶'));
        }
      }
      e.atkTimer -= dt;
      var target = front();
      if (Math.abs(e.x - engageX) <= 8 && e.atkTimer <= 0 && target) {
        var iv = e.interval * (e.slowT > 0 ? 1.4 : 1);
        e.atkTimer = iv;
        e.atkT = 0.2;
        var tgs = XY.Depth.scale(target.pos.y);
        var eang = (e.x >= target.pos.x ? 0.3 : Math.PI - 0.3) + (Math.random() - 0.5) * 0.7;
        fxSlash(target.pos.x, target.pos.y - 6 * tgs, eang, ACCENT, false, tgs);
        hurtUnit(target, e.atk * 0.9, e.elem, e.x);
      }
      if (e.atkTimer < 0) e.atkTimer = 0;
    });

    // 英雄：队形跟随 + 步态相位 + 朝向 + 普攻
    S.units.forEach(function (u) {
      if (!u.alive) return;
      if (u.kx) { u.kx *= Math.exp(-10 * dt); if (Math.abs(u.kx) < 0.06) u.kx = 0; }
      if (u.aiT > 0) u.aiT -= dt;
      var off = offOf(u.id);
      var tX = S.teamX + off.x, tY = off.y;
      var k = Math.min(1, 8 * dt);
      var px = u.pos.x, py = u.pos.y;
      u.pos.x += (tX - u.pos.x) * k;
      u.pos.y += (tY - u.pos.y) * k;
      var disp = Math.abs(u.pos.x - px) + Math.abs(u.pos.y - py);
      u.anim.phase += disp * 0.25 * Math.PI;          // 相位由实际位移推进（防滑步）
      var spd = dt > 0 ? disp / dt : 0;
      var want = Math.max(0, Math.min(1, spd / 40));
      u.anim.walk += (want - u.anim.walk) * Math.min(1, 10 * dt);
      // 朝向：最近仇恨目标（埋伏怪在身后时自然回头）
      var tgt = nearestEnemy(u.pos.x, true);
      var wf = tgt && tgt.x < u.pos.x ? -1 : 1;
      u.anim.facing += (wf - u.anim.facing) * Math.min(1, 14 * dt);

      u.atkTimer -= dt;
      if (S.mode === 'march') return;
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

    // 墨渍 / 连击窗口 / 大招暗角推进
    for (var spi = S.splat.length - 1; spi >= 0; spi--) {
      S.splat[spi].t += dt;
      if (S.splat[spi].t >= S.splat[spi].life) S.splat.splice(spi, 1);
    }
    if (S.combo.t > 0) { S.combo.t -= dt; if (S.combo.t <= 0) S.combo.n = 0; }
    if (S.ultT > 0) S.ultT = Math.max(0, S.ultT - dt);
    if (S.hurtFlash > 0) S.hurtFlash = Math.max(0, S.hurtFlash - dt);

    // 行军尘土（贴地，独立池 cap32）
    for (var di = S.dust.length - 1; di >= 0; di--) {
      var du = S.dust[di];
      du.t += dt;
      if (du.t >= du.life) S.dust.splice(di, 1);
    }
    if (S.mode !== 'battle' && aliveUnits().length) {
      S.dustT -= dt;
      if (S.dustT <= 0) {
        S.dustT = 0.15;
        var au = aliveUnits();
        var u2 = au[Math.floor(Math.random() * au.length)];
        var us2 = XY.Depth.scale(u2.pos.y);
        S.dust.push({ x: u2.pos.x + (Math.random() * 10 - 5), y: u2.pos.y + 2, r: (1.6 + Math.random() * 2) * us2, life: 0.42 + Math.random() * 0.2, t: 0 });
        if (S.dust.length > 32) S.dust.shift();
      }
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

    // 失败
    if (!aliveUnits().length) finish(false);
  }

  function finish(win) {
    if (S.over) return;
    S.over = true;
    var result = { win: win, stage: S.stage, waves: Math.min(S.groupIndex + 1, S.groups.length), silver: 0, drops: [], charms: [] };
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

  /* 连击字：屏幕右侧墨字，窗口内不断累积 */
  function drawCombo(c) {
    var n = S.combo.n;
    if (n < 2 || S.mode !== 'battle') return;
    var k = Math.max(0, Math.min(1, S.combo.t / 1.1));
    var big = n >= 10 ? 1.35 : n >= 5 ? 1.15 : 1;
    c.save();
    c.textAlign = 'right';
    c.globalAlpha = 0.3 + 0.6 * Math.min(1, k * 3);
    c.font = 'italic bold ' + Math.round(26 * big) + 'px "Noto Serif SC","Songti SC",serif';
    c.fillStyle = '#1e1b16';
    c.fillText('×' + n, W - 16, 64);
    c.font = '11px serif';
    c.fillStyle = '#a8322a';
    c.fillText('连 击', W - 16, 78);
    c.globalAlpha = 0.55;
    c.fillStyle = '#d8cfbb';
    c.fillRect(W - 74, 86, 58, 1.5);
    c.fillStyle = '#a8322a';
    c.fillRect(W - 74, 86, 58 * k, 1.5);
    c.restore();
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

    // 分级震屏：双轴、按剩余时长衰减
    var shx = 0, shy = 0;
    if (S.shakeT > 0 && S.shakeDur > 0) {
      var sk = Math.min(1, S.shakeT / S.shakeDur);
      shx = Math.sin(S.t * 92) * S.shakeAmp * sk;
      shy = Math.cos(S.t * 67) * S.shakeAmp * 0.6 * sk;
    }
    c.save();
    if (shx || shy) c.translate(shx, shy);

    // 世界卷轴场景（天空/地标/地面/射线/散布/氛围/前景 一次画完）
    XY.Scene.draw(c, S.stage ? S.stage.id : 1, S.camX, S.t);

    // 战斗聚焦：开战时场景压一层淡墨，单位画在其上方更抢眼
    if (S.mode === 'battle' || S.mode === 'clearing') {
      c.fillStyle = S.mode === 'battle' ? 'rgba(30,27,22,.07)' : 'rgba(30,27,22,.04)';
      c.fillRect(-4, -4, W + 8, H + 8);
    }

    // 战斗世界：进入相机栈（世界坐标 → 屏幕）
    c.save();
    c.translate(-S.camX, 0);
    // 墨渍池：地面墨渍（实体按脚点 y 落地）
    XY.Sprites.groundFx(c, S.fx, S.dust, S.splat);

    // 单位统一按脚点纵深排序（同 y 敌先、seq 稳），远者先画
    var items = [];
    S.units.forEach(function (u) { items.push({ y: u.pos.y, seq: items.length, u: u }); });
    S.enemies.forEach(function (e) {
      if (e.alive || e.deathT > 0) items.push({ y: e.y, seq: items.length, e: e });
    });
    items.sort(function (a, b) {
      if (a.y !== b.y) return a.y - b.y;
      if (!!a.e !== !!b.e) return a.e ? -1 : 1;
      return a.seq - b.seq;
    });
    items.forEach(function (it) {
      if (it.e) XY.Sprites.enemy(c, it.e, S.t, S.focusUid, S.camX);
      else XY.Sprites.hero(c, it.u, S.t, S.camX);
    });

    // 空中特效（刀光、法术、施法字、全屏闪）
    XY.Sprites.airFx(c, S.fx, S.camX);

    // 飘字：弹性弹出 + 纸色描边；暴击带「会心」朱印
    S.floaters.forEach(function (f) {
      var p = 1 - Math.max(0, f.life) / 0.9;
      var pop = p < 0.12 ? 0.55 + (p / 0.12) * 0.6 : (p < 0.24 ? 1.15 - ((p - 0.12) / 0.12) * 0.15 : 1);
      var fs = Math.max(9, Math.round((f.big ? 19 : 13) * (f.s || 1) * pop));
      var fx0 = f.x + (f.jx || 0);
      c.globalAlpha = Math.max(0, Math.min(1, f.life / 0.45));
      c.font = (f.big ? 'bold ' : '') + fs + 'px serif';
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 2.6;
      c.strokeStyle = 'rgba(246,243,234,.92)';
      c.strokeText(f.text, fx0, f.y);
      c.fillStyle = f.color;
      c.fillText(f.text, fx0, f.y);
      if (f.big) {
        c.save();
        c.translate(fx0 + fs * 0.9 + 6, f.y - fs * 0.5);
        c.rotate(-0.12);
        c.fillStyle = '#a8322a';
        c.fillRect(-11, -8, 22, 13);
        c.fillStyle = '#f6f3ea';
        c.font = 'bold 9px serif';
        c.fillText('会心', 0, 2.5);
        c.restore();
        c.textAlign = 'center';
      }
      c.globalAlpha = 1;
    });
    c.restore();                                 // 出相机栈

    /* 屏幕空间演出层：大招暗角 + 连击字 */
    if (S.ultT > 0) {
      var up = 1 - S.ultT / 0.5;
      var vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8);
      vg.addColorStop(0, 'rgba(30,27,22,0)');
      vg.addColorStop(1, 'rgba(30,27,22,' + (0.34 * Math.sin(up * Math.PI)).toFixed(3) + ')');
      c.fillStyle = vg;
      c.fillRect(0, 0, W, H);
    }
    drawCombo(c);

    /* 重击/倒地：屏幕四周朱红边一闪 */
    if (S.hurtFlash > 0) {
      var hf = Math.min(1, S.hurtFlash / 0.3);
      var hg = c.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.86);
      hg.addColorStop(0, 'rgba(168,50,42,0)');
      hg.addColorStop(1, 'rgba(168,50,42,' + (0.24 * hf).toFixed(3) + ')');
      c.fillStyle = hg;
      c.fillRect(0, 0, W, H);
    }

    c.restore();
    c.restore();
  }

  function hudState() {
    var boss = null;
    S.enemies.forEach(function (e) { if (e.alive && e.boss) boss = e; });
    var f = form();
    var focus = focusEnemy();
    return {
      active: S.active, over: S.over, t: S.t,
      mode: S.mode, teamX: S.teamX, camX: S.camX,
      wave: Math.min(S.groupIndex + 1, S.groups.length || 1), waves: S.groups.length || 1,
      units: S.units,
      boss: boss ? { name: boss.name, x: boss.x - S.camX, y: boss.y, hp: boss.hp, maxHp: boss.maxHp, boss: true } : null,
      teamCd: S.teamCd, stage: S.stage,
      formation: { index: S.formation, id: f.id, name: f.name, desc: f.desc, cd: S.formCd },
      focus: focus ? { uid: focus.uid, name: focus.name } : null,
      view: { scale: scale, ox: ox, oy: oy, dpr: dpr, vw: vw, vh: vh },
      depth: { horizon: XY.Depth.HORIZON, far: XY.Depth.FAR, near: XY.Depth.NEAR },
      fxCount: S.fx.length,
      juice: { on: JUICE, debug: HS_DEBUG, hitStop: S.hitStopT, shakeT: S.shakeT, shakeAmp: S.shakeAmp, floaters: S.floaters.length, combo: S.combo.n },
      enemies: S.enemies.filter(function (e) { return e.alive && e.spawned; }).map(function (e) {
        return { uid: e.uid, name: e.name, x: e.x - S.camX, y: e.y, kx: e.kx || 0, wx: e.x, lane: e.lane, laneY: e.laneY, scale: XY.Depth.scale(e.y), r: e.boss ? 30 : 20, boss: e.boss, hp: e.hp, maxHp: e.maxHp };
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
