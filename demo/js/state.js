/* 状态与存档：装备 / 强化 / 掉落 / 解锁 */
XY.State = (function () {
  var KEY = 'xy_demo_v1';
  var S = null;

  function freshSlots() {
    var o = {};
    XY.SLOTS.forEach(function (s) { o[s.id] = { lv: 0, items: [], equipped: 0 }; });
    return o;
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
      stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null, presets: [null, null, null],
      heroes: ['tang'],
      silver: 320,
      charms: { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 },
      slots: freshSlots(),
      relic: null, mount: null, pet: null,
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
    S.slots = S.slots || {};
    if (!Array.isArray(S.heroes)) S.heroes = ['tang'];
    if (!Array.isArray(S.presets)) S.presets = f.presets;
    XY.SLOTS.forEach(function (sl) {
      var box = S.slots[sl.id] || f.slots[sl.id];
      box.lv = Math.min(XY.ENHANCE.max, Math.max(0, Math.floor(box.lv) || 0));
      if (!Array.isArray(box.items)) box.items = [];
      box.items.forEach(function (it) {
        if (!it.uid) it.uid = S.uid++;
        S.uid = Math.max(S.uid, it.uid + 1);
        if (!sl.catalog && !it.affixes) it.affixes = rollAffixes(it.q, true);
      });
      if (!box.items[box.equipped]) box.equipped = 0;
      S.slots[sl.id] = box;
    });
    XY.STAGES.forEach(function (stage) {
      if (legacy && stage.id < Math.min(S.maxStage, 10)) S.cleared[stage.id] = true;
      if (S.cleared[stage.id] || (legacy && ((stage.relic && S.relic === stage.relic) ||
          (stage.mount && S.mount === stage.mount) || (stage.pet && S.pet === stage.pet)))) unlockFor(stage, true);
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
    if (S.heroes.length > 1 || S.relic || S.mount || S.pet) return false;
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
    var idx = Math.floor(Math.random() * 6), slot = XY.SLOTS[idx];
    var q = qualityFor(lv), school = pickWeighted(XY.schoolWeights(lv));
    var pool = XY.ITEM_NAMES[slot.id], volume = Math.floor((lv - 1) / 9);
    var theme = Math.random() < 0.3;
    return {
      uid: S.uid++, slot: slot.id, q: q, school: school, affixes: rollAffixes(q),
      name: theme ? XY.STAGES[volume * 9 + idx].prize : pool[Math.floor(Math.random() * pool.length)],
      set: theme ? XY.SETS[volume].id : school, from: lv
    };
  }

  /* 掉落：重复或低档 → 折银 */
  function drop(stageLv, defer) {
    var item = makeGear(stageLv);
    var slot = S.slots[item.slot];
    var better = slot.items.some(function (it) {
      return it.school === item.school && it.set === item.set && it.q >= item.q;
    });
    if (better) {
      var silver = XY.QUALITY[item.q].silver;
      S.silver += silver;
      if (!defer) save();
      return { type: 'silver', silver: silver, item: item };
    }
    var cur = slot.items[slot.equipped];
    slot.items.push(item);
    // 空槽或品阶更高 → 自动穿上，避免忘穿装备卡关
    if (!cur || item.q > cur.q) slot.equipped = slot.items.length - 1;
    if (!defer) save();
    return { type: 'gear', item: item };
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

  function setCounts(candidate) {
    var counts = {};
    XY.SLOTS.slice(0, 6).forEach(function (sl) {
      var box = S.slots[sl.id];
      var it = candidate && candidate.slot === sl.id ? candidate : box.items[box.equipped];
      if (it) counts[it.set] = (counts[it.set] || 0) + 1;
    });
    return counts;
  }

  var sets = XY.SETS.concat(XY.SCHOOLS.map(function (school) {
    var keys = Object.keys(school.bonus);
    return { id: school.id, name: school.name, stats: [keys[0], keys[1] || keys[0], keys[0]] };
  }));

  function teamGearStats(candidate) {
    var sum = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    XY.SLOTS.forEach(function (sl) {
      var box = S.slots[sl.id];
      var item = candidate && candidate.slot === sl.id ? candidate : box.items[box.equipped];
      if (!item) return;
      var st = gearStats(item, box.lv);
      Object.keys(st).forEach(function (k) { sum[k] = (sum[k] || 0) + st[k]; });
    });
    var counts = setCounts(candidate);
    sets.forEach(function (set) {
      set.stats.forEach(function (stat, i) {
        if (counts[set.id] >= (i + 1) * 2) sum[stat] += units[stat] * (i + 1) * 2;
      });
    });
    return sum;
  }

  function heroStats(heroId) {
    var h = XY.HEROES[heroId];
    var g = teamGearStats();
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

  function enhance(slotId, charmTier, defer) {
    var box = S.slots[slotId];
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

  function autoEnhance(slotId, budget) {
    var tries = 0, ups = 0, spend = 0;
    while (tries < 200) {
      var box = S.slots[slotId];
      if (box.lv >= XY.ENHANCE.max) break;
      var cost = XY.ENHANCE.cost(box.lv);
      if (S.silver < cost) break;
      if (budget != null && spend + cost > budget) break;
      var r = enhance(slotId, 0, true);
      if (!r.ok) break;
      spend += cost; tries++;
      if (r.success) ups++;
    }
    save();  // 批量强化后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, lv: S.slots[slotId].lv };
  }

  function autoEnhanceAll(budget) {
    var MAXV = XY.ENHANCE.max, CAP = 200;
    var tries = 0, ups = 0, spend = 0, stopped = null, perSlot = {};
    XY.SLOTS.forEach(function (sl) {
      var lv = S.slots[sl.id].lv;
      perSlot[sl.id] = { tries: 0, ups: 0, spend: 0, before: lv, after: lv };
    });
    var active = XY.SLOTS.filter(function (sl) { return S.slots[sl.id].lv < MAXV; });
    function snap(ids) {
      if (!ids.length) return null;
      var list = ids.map(function (sl) { return S.slots[sl.id].lv; });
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
        var id = active[i].id, lv = S.slots[id].lv;
        if (lv >= target) continue;
        if (lv < pickLv) { pick = id; pickLv = lv; }
      }
      if (!pick) { align.complete = true; break; }
      var cost = XY.ENHANCE.cost(pickLv);
      if (S.silver < cost || (budget != null && spend + cost > budget)) { stopped = 'silver'; break; }
      var r = enhance(pick, 0, true);
      if (!r.ok) { stopped = 'silver'; break; }
      tries++; spend += cost;
      align.tries++; align.spend += cost;
      perSlot[pick].tries++; perSlot[pick].spend += cost;
      if (r.success) { ups++; align.ups++; perSlot[pick].ups++; }
    }

    // 阶段二：对齐后九槽各尝试 1 次
    if (align.complete) {
      for (var j = 0; j < active.length; j++) {
        if (tries >= CAP) { stopped = 'cap'; break; }
        var sid = active[j].id;
        if (S.slots[sid].lv >= MAXV) continue;
        var c2 = XY.ENHANCE.cost(S.slots[sid].lv);
        if (S.silver < c2 || (budget != null && spend + c2 > budget)) { stopped = 'silver'; break; }
        var r2 = enhance(sid, 0, true);
        if (!r2.ok) { stopped = 'silver'; break; }
        tries++; spend += c2;
        round.tries++; round.spend += c2;
        perSlot[sid].tries++; perSlot[sid].spend += c2;
        if (r2.success) { ups++; round.ups++; perSlot[sid].ups++; }
      }
    }
    XY.SLOTS.forEach(function (sl) { perSlot[sl.id].after = S.slots[sl.id].lv; });
    var after = snap(active);
    save();  // 对齐+齐强后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, perSlot: perSlot, target: target,
      phases: { align: align, round: round }, before: before, after: after,
      equal: !!(after && after.spread === 0), stopped: stopped };
  }

  function equip(slotId, idx) {
    var box = S.slots[slotId];
    if (!box.items[idx]) return;
    box.equipped = idx;
    if (XY.SLOT_MAP[slotId].catalog) S[slotId] = box.items[idx].skill;
    save();
  }

  function preset(index, store) {
    if (store) S.presets[index] = {};
    var record = S.presets[index];
    if (!record) return;
    XY.SLOTS.forEach(function (sl) {
      var box = S.slots[sl.id];
      if (store) {
        var it = box.items[box.equipped];
        if (it) record[sl.id] = it.uid;
      } else {
        var idx = box.items.findIndex(function (it) { return it.uid === record[sl.id]; });
        if (idx < 0) return;
        box.equipped = idx;
        if (sl.catalog) S[sl.id] = box.items[idx].skill;
      }
    });
    save();
  }

  /* ---------- 进度 ---------- */
  function unlockFor(stage, defer) {
    var got = [];
    if (stage.unlock && !S.heroes.includes(stage.unlock)) {
      S.heroes.push(stage.unlock);
      got.push('hero:' + stage.unlock);
    }
    if (stage.key && !S.keys.includes(stage.key)) S.keys.push(stage.key);
    ['relic', 'mount', 'pet'].forEach(function (kind, i) {
      var skill = stage[kind], box = S.slots[kind];
      if (!skill || box.items.some(function (it) { return it.skill === skill; })) return;
      box.items.push({ uid: S.uid++, slot: kind, skill: skill, from: stage.id,
        q: [0, 1, 2, 3, 3, 4, 4, 5, 5][stage.volume - 1], name: stage.prize,
        school: XY.SCHOOLS[(stage.volume + i) % 6].id, set: XY.SETS[stage.volume - 1].id });
      if (!S[kind] || S[kind] === skill) {
        S[kind] = skill;
        box.equipped = box.items.length - 1;
      }
      got.push(kind + ':' + skill);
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
    result.push(XY.QUALITY[item.q].name + ' · ' + item.name + (loot.silver ? ' 折银 +' + loot.silver : ''));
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
    gearStats: gearStats, teamGearStats: teamGearStats, heroStats: heroStats, teamPower: teamPower,
    expNeed: expNeed, expInfo: expInfo, addExp: addExp,
    enhanceRate: enhanceRate, enhance: enhance, autoEnhance: autoEnhance, autoEnhanceAll: autoEnhanceAll,
    equip: equip, unlockFor: unlockFor, clearStage: clearStage,
    pickWeighted: pickWeighted, available: available, reward: reward, preset: preset,
    setCounts: setCounts, sets: sets, units: units
  };
})();
