/* 状态与存档：每人独立装备 / 强化 / 掉落 / 解锁 */
XY.State = (function () {
  var KEY = 'xy_demo_v1';
  var S = null;

  function freshSlots() {
    var o = {};
    XY.SLOTS.forEach(function (s) { o[s.id] = { lv: 0, items: [], equipped: 0 }; });
    return o;
  }

  function freshGear() {
    return { slots: freshSlots(), presets: [null, null, null] };
  }

  function freshHeroGear() {
    var o = {};
    XY.HERO_ORDER.forEach(function (id) { o[id] = freshGear(); });
    return o;
  }

  function slotSetGroup(slotId) { return slotId === 'ring2' ? 'ring' : slotId; }
  function slotSetPool(slotId) {
    var group = slotSetGroup(slotId);
    return (XY.SLOT_SET_POOL && XY.SLOT_SET_POOL[group]) || null;
  }
  function slotSetDefFor(item) {
    if (!item || !item.slotSet || !XY.SLOT_SET_MAP) return null;
    var def = XY.SLOT_SET_MAP[item.slotSet];
    return def && slotSetGroup(item.slot) === def.slot ? def : null;
  }
  function slotSetValid(sl, id) {
    var def = id && XY.SLOT_SET_MAP && XY.SLOT_SET_MAP[id];
    return !!(def && def.slot === slotSetGroup(sl.id));
  }
  /* 旧档无 slotSet：用物品自身字段做 FNV-1a 幂等回填（不含 uid，四英雄一致） */
  function slotSetHash(it, sl) {
    var key = [sl.id, it.set || '', it.school || '', it.name || '', it.from == null ? '' : it.from].join('|');
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function cleanBox(src, sl) {
    var box = src && typeof src === 'object' ? src : { lv: 0, items: [], equipped: 0 };
    box.lv = Math.min(XY.ENHANCE.max, Math.max(0, Math.floor(box.lv) || 0));
    if (!Array.isArray(box.items)) box.items = [];
    box.items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (!it.slot) it.slot = sl.id;
      if (!it.uid) it.uid = S.uid++;
      S.uid = Math.max(S.uid, it.uid + 1);
      if (!sl.catalog) {
        if (!it.affixes) it.affixes = rollAffixes(it.q, true);
        var ssPool = slotSetPool(sl.id);
        if (ssPool && !slotSetValid(sl, it.slotSet)) it.slotSet = ssPool[slotSetHash(it, sl) % ssPool.length];
      }
    });
    if (!box.items[box.equipped]) box.equipped = 0;
    return box;
  }

  function cloneGear(src, keepUid) {
    var map = {}, slots = {};
    XY.SLOTS.forEach(function (sl) {
      var sb = src && src.slots && src.slots[sl.id] ? src.slots[sl.id] : { lv: 0, items: [], equipped: 0 };
      var items = (sb.items || []).map(function (it) {
        var copy = JSON.parse(JSON.stringify(it));
        if (!keepUid) {
          var old = it.uid;
          copy.uid = S.uid++;
          map[old] = copy.uid;
        }
        return copy;
      });
      var eq = Math.floor(sb.equipped) || 0;
      if (!items[eq]) eq = 0;
      slots[sl.id] = { lv: sb.lv || 0, items: items, equipped: eq };
    });
    var presets = [null, null, null].map(function (_, i) {
      var p = src && Array.isArray(src.presets) ? src.presets[i] : null;
      if (!p) return null;
      if (keepUid) return JSON.parse(JSON.stringify(p));
      var out = {};
      XY.SLOTS.forEach(function (sl) {
        if (p[sl.id] != null && map[p[sl.id]] != null) out[sl.id] = map[p[sl.id]];
      });
      return out;
    });
    return { slots: slots, presets: presets };
  }

  /* 旧档全队共享装备 → 复制为每人独立一份（tang 保留原 uid，其余重新编号） */
  function migrateGear(raw) {
    var out = {};
    var hasHeroGear = raw.heroGear && typeof raw.heroGear === 'object' && !Array.isArray(raw.heroGear);
    if (hasHeroGear) {
      XY.HERO_ORDER.forEach(function (hid) {
        var src = raw.heroGear[hid] && typeof raw.heroGear[hid] === 'object' ? raw.heroGear[hid] : null;
        var slots = {};
        XY.SLOTS.forEach(function (sl) {
          slots[sl.id] = cleanBox(src && src.slots && src.slots[sl.id], sl);
        });
        var presets = src && Array.isArray(src.presets) ? src.presets.slice(0, 3) : [null, null, null];
        while (presets.length < 3) presets.push(null);
        out[hid] = { slots: slots, presets: presets };
      });
      return out;
    }
    var shared = { slots: {}, presets: [null, null, null] };
    XY.SLOTS.forEach(function (sl) {
      shared.slots[sl.id] = cleanBox(raw.slots && raw.slots[sl.id], sl);
    });
    if (Array.isArray(raw.presets)) {
      shared.presets = raw.presets.slice(0, 3);
      while (shared.presets.length < 3) shared.presets.push(null);
    }
    XY.HERO_ORDER.forEach(function (hid, i) {
      out[hid] = i === 0 ? shared : cloneGear(shared, false);
    });
    return out;
  }

  function heroKey(id) {
    return (id && XY.HEROES[id]) ? id : ((S.heroes && S.heroes[0]) || XY.HERO_ORDER[0]);
  }
  function gearOf(id) {
    var key = heroKey(id);
    if (!S.heroGear || !S.heroGear[key]) {
      if (!S.heroGear) S.heroGear = {};
      S.heroGear[key] = freshGear();
    }
    return S.heroGear[key];
  }
  function slotsOf(id) { return gearOf(id).slots; }
  function boxOf(slotId, id) { return slotsOf(id)[slotId]; }
  function gearProgress(g) {
    if (!g) return false;
    return XY.SLOTS.some(function (sl) {
      var b = g.slots && g.slots[sl.id];
      return !!b && (b.lv > 0 || (b.items && b.items.length > 0));
    });
  }
  function inheritGear(targetId, sourceId) {
    if (!XY.HEROES[targetId] || targetId === sourceId) return false;
    var src = S.heroGear && S.heroGear[sourceId];
    if (!src || !gearProgress(src)) return false;
    if (S.heroGear[targetId] && gearProgress(S.heroGear[targetId])) return false;
    S.heroGear[targetId] = cloneGear(src, false);
    return true;
  }

  function defaultMeta() {
    if (XY.Meta && XY.Meta.freshMeta) return XY.Meta.freshMeta();
    return {
      v: 2, merit: 0, jade: 0, essence: 0, tickets: 0, limitedTickets: 0,
      sign: { day: 1, last: '' },
      activity: { date: '', pts: 0, claimed: [], counts: {} },
      week: { id: '', pts: 0, tasks: {}, claimed: [] },
      offline: { at: 0 }, dungeon: { dailyDate: '', left: {}, cleared: {} },
      gacha: { normalPity: 0, history: [] },
      wardrobe: { owned: [], equipped: {}, titles: [], frames: [] },
      codex: { boss: [], seen: [], achievements: [], claimed: [] },
      membership: { monthlyUntil: 0, lifetime: false }
    };
  }

  function fresh() {
    return {
      stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null,
      heroes: ['tang'],
      silver: 320,
      charms: { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 },
      heroGear: freshHeroGear(),
      speed: 2,
      uid: 1,
      cleared: {},
      meta: defaultMeta()
    };
  }

  function load() {
    var raw = XY.Storage.read(), f = fresh();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return (S = f);
    var legacy = !Array.isArray(raw.keys);
    S = Object.assign({}, f, raw);
    S.keys = legacy ? [] : raw.keys;
    S.meta = XY.Meta && XY.Meta.ensure ? XY.Meta.ensure(raw.meta, S) : (raw.meta && typeof raw.meta === 'object' ? Object.assign(defaultMeta(), raw.meta) : defaultMeta());
    S.charms = Object.assign(f.charms, raw.charms);
    S.level = Math.min(XY.LEVEL.max, Math.max(1, Math.floor(Number(raw.level)) || 1));
    S.exp = Math.max(0, Math.floor(Number(raw.exp)) || 0);
    if (S.level >= XY.LEVEL.max) { S.level = XY.LEVEL.max; S.exp = 0; }
    else S.exp = Math.min(S.exp, XY.LEVEL.need(S.level) - 1);
    S.cleared = S.cleared || {};
    if (!Array.isArray(S.heroes)) S.heroes = ['tang'];
    if (!Number.isFinite(S.uid) || S.uid < 1) S.uid = 1;
    var legacyGear = { relic: S.relic, mount: S.mount, pet: S.pet };
    S.heroGear = migrateGear(raw);
    delete S.slots; delete S.presets; delete S.relic; delete S.mount; delete S.pet;
    XY.STAGES.forEach(function (stage) {
      if (legacy && stage.id < Math.min(S.maxStage, 10)) S.cleared[stage.id] = true;
      if (S.cleared[stage.id] || (legacy && ((stage.relic && legacyGear.relic === stage.relic) ||
          (stage.mount && legacyGear.mount === stage.mount) || (stage.pet && legacyGear.pet === stage.pet)))) unlockFor(stage, true);
    });
    refreshProgress();
    if (!available(S.stage) || (legacy && S.stage === 9 && S.cleared[9])) S.stage = nextStage();
    const run = S.run;
    if (run && run.kind === 'dungeon') {
      const d = XY.Dungeon && XY.Dungeon.get ? XY.Dungeon.get(run.dungeon) : null;
      if (!d || !Number.isInteger(run.diff) || !d.diffs[run.diff] ||
          !['锋矢','雁行','龟甲','锥形'].includes(run.formation) || typeof run.failed !== 'boolean' ||
          (run.point && ![1,2,3].includes(run.point.wave))) S.run = null;
    } else if (run && (!Number.isInteger(run.id) || !available(run.id) || ![1,2,3].includes(run.point?.wave) ||
        !['锋矢','雁行','龟甲','锥形'].includes(run.formation) || typeof run.failed !== 'boolean')) S.run = null;
    if (S.run && S.run.point) S.run.point.formation = S.run.formation;
    return S;
  }

  function save() {
    var ok = XY.Storage.write(S);
    if (ok && XY.onSaved) XY.onSaved();
    return ok;
  }

  function reset() { S = fresh(); save(); return S; }
  function get() { return S; }

  /* 是否为空存档（新号/新设备判断，用于云同步决策） */
  function isEmpty() {
    if (!S) return true;
    if (S.stage > 1 || S.maxStage > 1 || S.run || S.incense !== 3 || S.keys.length) return false;
    if (S.level > 1 || S.exp > 0) return false;
    if (S.uid > 1 || S.silver !== 320) return false;
    if (S.heroes.length > 1) return false;
    if (XY.HERO_ORDER.some(function (id) { return gearProgress(S.heroGear && S.heroGear[id]); })) return false;
    if (Object.keys(S.cleared || {}).length) return false;
    if (XY.Meta && XY.Meta.hasProgress && XY.Meta.hasProgress(S.meta)) return false;
    var c0 = { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 };
    var diff = false;
    Object.keys(c0).forEach(function (k) { if ((S.charms[k] || 0) !== c0[k]) diff = true; });
    return !diff;
  }

  /* ---------- 装备 ---------- */
  function pickWeighted(list) {
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].w;
    var r = Math.random() * total;
    for (i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i].id; }
    return list[0].id;
  }

  function qualityFor(lv) {
    var volume = Math.ceil(lv / 9);
    var top = [1, 1, 2, 3, 3, 4, 4, 5, 5][volume - 1];
    var chance = [15, 55, 25, 15, 45, 15, 45, 10, 35][volume - 1];
    return Math.random() * 100 < chance ? top : top - 1;
  }

  var units = { hp: 120, def: 14, atk: 24, magic: 18, spd: 2, crit: 2, heal: 8 };
  function rollAffixes(q, legacy) {
    var pool = Object.keys(units), out = {};
    for (var i = 0; i < XY.QUALITY[q].lines; i++) {
      var key = pool.splice(legacy ? 0 : Math.floor(Math.random() * pool.length), 1)[0];
      out[key] = Math.round(units[key] * (legacy ? 0.4 : 0.2 + Math.random() * 0.4) * 10) / 10;
    }
    return out;
  }

  function makeGear(lv) {
    var gearSlots = XY.SLOTS.filter(function (sl) { return !sl.catalog; });
    var idx = Math.floor(Math.random() * gearSlots.length), slot = gearSlots[idx];
    var q = qualityFor(lv), school = pickWeighted(XY.schoolWeights(lv));
    var pool = XY.ITEM_NAMES[slot.id], volume = Math.floor((lv - 1) / 9);
    var theme = idx < 6 && Math.random() < 0.3;
    var item = {
      uid: S.uid++, slot: slot.id, q: q, school: school, affixes: rollAffixes(q),
      name: theme ? XY.STAGES[volume * 9 + idx].prize : pool[Math.floor(Math.random() * pool.length)],
      set: theme ? XY.SETS[volume].id : school, from: lv
    };
    var ssPool = slotSetPool(slot.id);
    if (ssPool) item.slotSet = ssPool[Math.floor(Math.random() * ssPool.length)];
    return item;
  }

  /* 掉落：每位已入队英雄各自一件；重复或低档 → 折银 */
  function drop(stageLv, defer) {
    var ids = XY.HERO_ORDER.filter(function (id) { return S.heroes.indexOf(id) >= 0; });
    if (!ids.length) ids = [XY.HERO_ORDER[0]];
    var grants = [], main = null;
    ids.forEach(function (hid) {
      var item = makeGear(stageLv);
      var slot = slotsOf(hid)[item.slot];
      var better = slot.items.some(function (it) {
        return it.school === item.school && it.set === item.set && it.q >= item.q && (it.slotSet || '') === (item.slotSet || '');
      });
      var res;
      if (better) {
        var silver = XY.QUALITY[item.q].silver;
        S.silver += silver;
        res = { type: 'silver', silver: silver, item: item, hero: hid };
      } else {
        var cur = slot.items[slot.equipped];
        slot.items.push(item);
        // 空槽或品阶更高 → 自动穿上，避免忘穿装备卡关
        if (!cur || item.q > cur.q) slot.equipped = slot.items.length - 1;
        res = { type: 'gear', item: item, hero: hid };
      }
      grants.push(res);
      if (!main) main = res;
    });
    main.grants = grants;
    if (!defer) save();
    return main;
  }

  /* 强化符掉落 */
  function dropCharm(defer) {
    var tiers = [5, 5, 5, 10, 10, 20, 30, 50];
    var t = tiers[Math.floor(Math.random() * tiers.length)];
    S.charms[t] = (S.charms[t] || 0) + 1;
    if (!defer) save();
    return t;
  }

  /* ---------- 属性 ---------- */
  function gearStats(item, slotLv) {
    var out = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    if (!item) return out;
    var base = XY.SLOT_MAP[item.slot].base;
    var mult = XY.QUALITY[item.q].mult * (1 + slotLv * 0.06);
    var bonus = XY.SCHOOL_MAP[item.school].bonus;
    Object.keys(out).forEach(function (k) {
      out[k] = ((base[k] || 0) + units[k] * (bonus[k] || 0) + ((item.affixes || {})[k] || 0)) * mult;
    });
    return out;
  }

  function setCounts(heroId, candidate) {
    var slots = slotsOf(heroId);
    var counts = {};
    XY.SLOTS.filter(function (sl) { return !sl.catalog; }).forEach(function (sl) {
      var box = slots[sl.id];
      var it = candidate && candidate.slot === sl.id ? candidate : box.items[box.equipped];
      if (it) counts[it.set] = (counts[it.set] || 0) + 1;
    });
    return counts;
  }

  var sets = XY.SETS.concat(XY.SCHOOLS.map(function (school) {
    var keys = Object.keys(school.bonus);
    return { id: school.id, name: school.name, stats: [keys[0], keys[1] || keys[0], keys[0]] };
  }));

  function slotSetScale() {
    var v = XY.BALANCE && XY.BALANCE.slotSetScale;
    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
  }
  function slotSetPairStep() {
    var v = XY.BALANCE && XY.BALANCE.slotSetPair;
    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
  }
  function slotSetItemStats(item, pair) {
    var out = {};
    var def = slotSetDefFor(item);
    if (!def) return out;
    var scale = slotSetScale();
    if (!scale) return out;
    var tier = Math.min(3, XY.slotSetTier(item.q) + (pair || 0));
    def.stats.forEach(function (stat, i) {
      if (tier >= i + 1) out[stat] = (out[stat] || 0) + units[stat] * (i + 1) * scale;
    });
    return out;
  }
  function slotSetCounts() {
    var counts = {};
    XY.HERO_ORDER.forEach(function (hid) {
      var g = S && S.heroGear && S.heroGear[hid];
      if (!g || !g.slots) return;
      ['body', 'neck', 'ring', 'ring2'].forEach(function (id) {
        var box = g.slots[id];
        if (!box || !Array.isArray(box.items)) return;
        box.items.forEach(function (it) {
          if (slotSetDefFor(it)) counts[it.slotSet] = (counts[it.slotSet] || 0) + 1;
        });
      });
    });
    return counts;
  }

  function heroGearStats(heroId, candidate) {
    var slots = slotsOf(heroId);
    var sum = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    XY.SLOTS.forEach(function (sl) {
      var box = slots[sl.id];
      var item = candidate && candidate.slot === sl.id ? candidate : box.items[box.equipped];
      if (!item) return;
      var st = gearStats(item, box.lv);
      Object.keys(st).forEach(function (k) { sum[k] = (sum[k] || 0) + st[k]; });
    });
    var counts = setCounts(heroId, candidate);
    sets.forEach(function (set) {
      set.stats.forEach(function (stat, i) {
        if (counts[set.id] >= (i + 1) * 2) sum[stat] += units[stat] * (i + 1) * 2;
      });
    });
    var eq = {};
    ['body', 'neck', 'ring', 'ring2'].forEach(function (id) {
      var box = slots[id];
      eq[id] = candidate && candidate.slot === id ? candidate : (box ? box.items[box.equipped] : null);
    });
    var ringDef = slotSetDefFor(eq.ring), ring2Def = slotSetDefFor(eq.ring2);
    var pairOn = !!(ringDef && ring2Def && ringDef.slot === 'ring' && eq.ring.slotSet === eq.ring2.slotSet);
    var pairStep = slotSetPairStep();
    ['body', 'neck', 'ring', 'ring2'].forEach(function (id) {
      var it = eq[id];
      if (!it) return;
      var pair = pairOn && (id === 'ring' || id === 'ring2') ? pairStep : 0;
      var st = slotSetItemStats(it, pair);
      Object.keys(st).forEach(function (k) { sum[k] = (sum[k] || 0) + st[k]; });
    });
    return sum;
  }

  function heroStats(heroId) {
    var h = XY.HEROES[heroId];
    var g = heroGearStats(heroId);
    var lv = XY.LEVEL ? XY.LEVEL.mult(S.level) : 1;
    return {
      hp: Math.round((h.hp + g.hp) * lv),
      atk: Math.round((h.atk + g.atk * 0.5) * lv),
      def: Math.round((h.def + g.def) * lv),
      mdef: Math.round((h.mdef + g.def * 0.5) * lv),
      magic: Math.round(60 + g.magic),
      crit: Math.min(60, 8 + g.crit),
      spd: Math.round(g.spd),
      heal: g.heal,
      interval: h.interval / (1 + (g.spd || 0) / 100)
    };
  }

  /* 战斗技能槽第 2/3/4 格：取该英雄自己穿戴的法宝 / 坐骑 / 灵宠技能 */
  function heroGearSkills(heroId) {
    var tables = { relic: XY.RELICS, mount: XY.MOUNTS, pet: XY.PETS };
    var slots = slotsOf(heroId);
    return ['relic', 'mount', 'pet'].map(function (kind) {
      var box = slots[kind];
      var it = box && box.items[box.equipped];
      var table = tables[kind];
      return it && it.skill && table ? table[it.skill] : undefined;
    });
  }

  /* ---------- 等级（全队共享，最高 120 级） ---------- */
  function expNeed(level) {
    return XY.LEVEL.need(level == null ? S.level : level);
  }

  function expInfo(target) {
    var t = target || S;
    var level = Math.max(1, Math.min(XY.LEVEL.max, Math.floor(t.level) || 1));
    var exp = Math.max(0, Math.floor(t.exp) || 0);
    var maxed = level >= XY.LEVEL.max;
    var need = maxed ? 0 : XY.LEVEL.need(level);
    return {
      level: level, exp: maxed ? 0 : Math.min(exp, need - 1), need: need,
      pct: maxed ? 1 : (need ? Math.min(1, exp / need) : 0), maxed: maxed,
      mult: XY.LEVEL.mult(level)
    };
  }

  /* 不落盘，调用方决定何时 save；满级后多余经验丢弃 */
  function addExp(amount, target) {
    var t = target || S;
    var raw = Math.max(0, Math.floor(Number(amount) || 0));
    var gain = raw;
    var level = Math.max(1, Math.min(XY.LEVEL.max, Math.floor(t.level) || 1));
    var exp = Math.max(0, Math.floor(t.exp) || 0);
    var before = level, gained = 0;
    while (gain > 0 && level < XY.LEVEL.max) {
      var need = XY.LEVEL.need(level);
      var room = Math.max(1, need - exp);
      if (gain < room) { exp += gain; gained += gain; gain = 0; break; }
      exp = 0; gained += room; gain -= room; level++;
    }
    if (level >= XY.LEVEL.max) { level = XY.LEVEL.max; exp = 0; }
    t.level = level; t.exp = exp;
    return { raw: raw, gained: gained, levels: level - before, level: level };
  }

  function teamPower() {
    var ids = S.heroes;
    var total = 0;
    ids.forEach(function (id) { total += XY.power(heroStats(id)); });
    return total;
  }

  /* ---------- 强化 ---------- */
  function enhanceRate(lv, charmTier) {
    var r = XY.ENHANCE.rate(lv);
    if (charmTier) r = r * (1 + charmTier / 100);
    return Math.min(99, Math.round(r * 100) / 100);
  }

  function enhance(slotId, charmTier, defer, heroId) {
    var box = boxOf(slotId, heroId);
    if (!box) return { ok: false, msg: '槽位不存在' };
    if (box.lv >= XY.ENHANCE.max) return { ok: false, msg: '已到 +' + XY.ENHANCE.max };
    if (charmTier && (!XY.ENHANCE.charmTiers.includes(charmTier) || !S.charms[charmTier])) {
      return { ok: false, msg: '强化符不足' };
    }
    var cost = XY.ENHANCE.cost(box.lv);
    if (S.silver < cost) return { ok: false, msg: '银两不足（需 ' + cost + '）' };
    var tier = charmTier || 0;
    if (tier) S.charms[tier]--;
    S.silver -= cost;
    var rate = enhanceRate(box.lv, tier);
    var success = Math.random() * 100 < rate;
    if (success) box.lv++;
    if (XY.Meta && XY.Meta.record) XY.Meta.record(S, 'enhance', 1);
    if (!defer) save();
    return { ok: true, success: success, rate: rate, cost: cost, lv: box.lv, charm: tier };
  }

  function autoEnhance(slotId, budget, heroId) {
    var tries = 0, ups = 0, spend = 0;
    while (tries < 200) {
      var box = boxOf(slotId, heroId);
      if (box.lv >= XY.ENHANCE.max) break;
      var cost = XY.ENHANCE.cost(box.lv);
      if (S.silver < cost) break;
      if (budget != null && spend + cost > budget) break;
      var r = enhance(slotId, 0, true, heroId);
      if (!r.ok) break;
      spend += cost; tries++;
      if (r.success) ups++;
    }
    save();  // 批量强化后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, lv: boxOf(slotId, heroId).lv };
  }

  function autoEnhanceAll(budget, heroId) {
    var MAXV = XY.ENHANCE.max, CAP = 200;
    var slots = slotsOf(heroId);
    var tries = 0, ups = 0, spend = 0, stopped = null, perSlot = {};
    XY.SLOTS.forEach(function (sl) {
      var lv = slots[sl.id].lv;
      perSlot[sl.id] = { tries: 0, ups: 0, spend: 0, before: lv, after: lv };
    });
    var active = XY.SLOTS.filter(function (sl) { return slots[sl.id].lv < MAXV; });
    function snap(ids) {
      if (!ids.length) return null;
      var list = ids.map(function (sl) { return slots[sl.id].lv; });
      return { min: Math.min.apply(null, list), max: Math.max.apply(null, list), spread: Math.max.apply(null, list) - Math.min.apply(null, list) };
    }
    var before = snap(active);
    if (!active.length) {
      save();
      return { tries: 0, ups: 0, spend: 0, perSlot: perSlot, target: MAXV,
        phases: { align: { tries: 0, ups: 0, spend: 0, from: MAXV, to: MAXV, complete: true }, round: { tries: 0, ups: 0, spend: 0, total: 0 } },
        before: before, after: before, equal: true, stopped: 'full' };
    }
    var target = before.max;
    var align = { tries: 0, ups: 0, spend: 0, from: before.min, to: target, complete: false };
    var round = { tries: 0, ups: 0, spend: 0, total: active.length };

    // 阶段一：低等级优先，逐个补齐到当前最高等级 target
    while (true) {
      if (tries >= CAP) { stopped = 'cap'; break; }
      var pick = null, pickLv = Infinity;
      for (var i = 0; i < active.length; i++) {
        var id = active[i].id, lv = slots[id].lv;
        if (lv >= target) continue;
        if (lv < pickLv) { pick = id; pickLv = lv; }
      }
      if (!pick) { align.complete = true; break; }
      var cost = XY.ENHANCE.cost(pickLv);
      if (S.silver < cost || (budget != null && spend + cost > budget)) { stopped = 'silver'; break; }
      var r = enhance(pick, 0, true, heroId);
      if (!r.ok) { stopped = 'silver'; break; }
      tries++; spend += cost;
      align.tries++; align.spend += cost;
      perSlot[pick].tries++; perSlot[pick].spend += cost;
      if (r.success) { ups++; align.ups++; perSlot[pick].ups++; }
    }

    // 阶段二：对齐后十槽各尝试 1 次
    if (align.complete) {
      for (var j = 0; j < active.length; j++) {
        if (tries >= CAP) { stopped = 'cap'; break; }
        var sid = active[j].id;
        if (slots[sid].lv >= MAXV) continue;
        var c2 = XY.ENHANCE.cost(slots[sid].lv);
        if (S.silver < c2 || (budget != null && spend + c2 > budget)) { stopped = 'silver'; break; }
        var r2 = enhance(sid, 0, true, heroId);
        if (!r2.ok) { stopped = 'silver'; break; }
        tries++; spend += c2;
        round.tries++; round.spend += c2;
        perSlot[sid].tries++; perSlot[sid].spend += c2;
        if (r2.success) { ups++; round.ups++; perSlot[sid].ups++; }
      }
    }
    XY.SLOTS.forEach(function (sl) { perSlot[sl.id].after = slots[sl.id].lv; });
    var after = snap(active);
    save();  // 对齐+齐强后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, perSlot: perSlot, target: target,
      phases: { align: align, round: round }, before: before, after: after,
      equal: !!(after && after.spread === 0), stopped: stopped };
  }

  function equip(slotId, idx, heroId) {
    var box = boxOf(slotId, heroId);
    if (!box || !box.items[idx]) return;
    box.equipped = idx;
    save();
  }

  function preset(index, store, heroId) {
    var g = gearOf(heroId), slots = g.slots;
    if (store) g.presets[index] = {};
    var record = g.presets[index];
    if (!record) return;
    XY.SLOTS.forEach(function (sl) {
      var box = slots[sl.id];
      if (store) {
        var it = box.items[box.equipped];
        if (it) record[sl.id] = it.uid;
      } else {
        var idx = box.items.findIndex(function (it) { return it.uid === record[sl.id]; });
        if (idx < 0) return;
        box.equipped = idx;
      }
    });
    save();
  }

  /* ---------- 进度 ---------- */
  function unlockFor(stage, defer) {
    var got = [];
    if (stage.unlock && !S.heroes.includes(stage.unlock)) {
      var leader = (S.heroes && S.heroes[0]) || XY.HERO_ORDER[0];
      S.heroes.push(stage.unlock);
      inheritGear(stage.unlock, leader);
      got.push('hero:' + stage.unlock);
    }
    if (stage.key && !S.keys.includes(stage.key)) S.keys.push(stage.key);
    ['relic', 'mount', 'pet'].forEach(function (kind, i) {
      var skill = stage[kind];
      if (!skill) return;
      var added = false;
      XY.HERO_ORDER.forEach(function (hid) {
        var box = slotsOf(hid)[kind];
        if (box.items.some(function (it) { return it.skill === skill; })) return;
        box.items.push({ uid: S.uid++, slot: kind, skill: skill, from: stage.id,
          q: [0, 1, 2, 3, 3, 4, 4, 5, 5][stage.volume - 1], name: stage.prize,
          school: XY.SCHOOLS[(stage.volume + i) % 6].id, set: XY.SETS[stage.volume - 1].id });
        var cur = box.items[box.equipped];
        if (!cur || cur.skill === skill) box.equipped = box.items.length - 1;
        added = true;
      });
      if (added) got.push(kind + ':' + skill);
    });
    if (!defer) save();
    return got;
  }

  function available(id) {
    var stage = XY.STAGES[id - 1];
    if (!stage || (stage.need && !S.keys.includes(stage.need))) return false;
    var start = (stage.volume - 1) * 9 + 1;
    if (start > 1 && !S.cleared[start - 1]) return false;
    if (stage.trial) {
      for (var i = start; i < id; i++) if (!S.cleared[i]) return false;
      return true;
    }
    return stage.free || id === 1 || !!S.cleared[id - 1];
  }

  function refreshProgress() {
    S.maxStage = 1;
    XY.STAGES.forEach(function (stage) { if (available(stage.id)) S.maxStage = stage.id; });
  }

  function nextStage() {
    var next = XY.STAGES.find(function (s) { return !S.cleared[s.id] && available(s.id); });
    return next ? next.id : XY.STAGES.length;
  }

  function clearStage(stageId, defer) {
    S.cleared[stageId] = true;
    refreshProgress();
    if (!defer) save();
  }

  function reward(stage) {
    var result = [];
    if (!available(stage.id)) return result;
    var first = !S.cleared[stage.id];
    if (first) {
      unlockFor(stage, true);
      if (stage.unlock) result.push(XY.HEROES[stage.unlock].name + '入队');
      if (stage.relic || stage.mount || stage.pet || stage.key) result.push('获得 ' + (stage.key || stage.prize));
      if (stage.trial) { S.incense++; result.push('香火 +1'); }
    }
    var loot = drop(stage.lv, true), item = loot.item;
    if (loot.grants && loot.grants.length > 1) {
      loot.grants.forEach(function (g) {
        result.push(XY.HEROES[g.hero].name + ' · ' + XY.QUALITY[g.item.q].name + ' · ' + g.item.name +
          (g.silver ? ' 折银 +' + g.silver : ''));
      });
    } else {
      result.push(XY.QUALITY[item.q].name + ' · ' + item.name + (loot.silver ? ' 折银 +' + loot.silver : ''));
    }
    if (Math.random() < 0.35) result.push('强化符 ' + dropCharm(true) + '% ×1');
    clearStage(stage.id, true);
    if (XY.Meta && XY.Meta.onStageClear && XY.Meta.onStageClear(S, stage)) result.push('西游图鉴 · ' + stage.boss + ' 入册');
    var exp = first ? XY.LEVEL.clearExp(stage) : XY.LEVEL.repeatExp(stage);
    var up = addExp(exp);
    result.push('经验 +' + up.gained + (up.levels ? ' · 升至 Lv.' + S.level : ''));
    S.stage = nextStage();
    return result;
  }

  return {
    KEY: KEY,
    load: load, save: save, reset: reset, get: get, isEmpty: isEmpty,
    makeGear: makeGear, drop: drop, dropCharm: dropCharm, qualityFor: qualityFor,
    gearStats: gearStats, heroGearStats: heroGearStats, heroGear: gearOf, heroGearSkills: heroGearSkills,
    heroStats: heroStats, teamPower: teamPower,
    expNeed: expNeed, expInfo: expInfo, addExp: addExp,
    enhanceRate: enhanceRate, enhance: enhance, autoEnhance: autoEnhance, autoEnhanceAll: autoEnhanceAll,
    equip: equip, unlockFor: unlockFor, clearStage: clearStage,
    pickWeighted: pickWeighted, available: available, reward: reward, preset: preset,
    setCounts: setCounts, sets: sets, units: units,
    slotSetScale: slotSetScale, slotSetPairStep: slotSetPairStep,
    slotSetItemStats: slotSetItemStats, slotSetCounts: slotSetCounts
  };
})();
