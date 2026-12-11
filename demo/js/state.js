/* 状态与存档：装备 / 强化 / 掉落 / 解锁 */
XY.State = (function () {
  var KEY = 'xy_demo_v1';
  var S = null;

  function freshSlots() {
    var o = {};
    XY.SLOTS.forEach(function (s) { o[s.id] = { lv: 0, items: [], equipped: 0 }; });
    return o;
  }

  function fresh() {
    return {
      stage: 1, maxStage: 1,
      heroes: ['tang'],
      silver: 320,
      charms: { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 },
      slots: freshSlots(),
      relic: null, mount: null, pet: null,
      speed: 2,
      uid: 1,
      cleared: {}
    };
  }

  function migrate(s) {
    var f = fresh();
    Object.keys(f).forEach(function (k) { if (s[k] === undefined) s[k] = f[k]; });
    XY.SLOTS.forEach(function (sl) {
      if (!s.slots[sl.id]) s.slots[sl.id] = { lv: 0, items: [], equipped: 0 };
    });
    return s;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      S = raw ? migrate(JSON.parse(raw)) : fresh();
    } catch (e) {
      // 主档损坏：先试备份，再重置
      try {
        var bak = localStorage.getItem(KEY + '_bak');
        S = bak ? migrate(JSON.parse(bak)) : fresh();
      } catch (e2) { S = fresh(); }
    }
    return S;
  }

  var saveFailedAt = 0;
  function save() {
    try {
      var raw = JSON.stringify(S);
      try {
        var old = localStorage.getItem(KEY);
        if (old) localStorage.setItem(KEY + '_bak', old);
      } catch (e0) {}
      localStorage.setItem(KEY, raw);
      try { if (XY.onSaved) XY.onSaved(); } catch (e1) {}
      return true;
    } catch (e) {
      var now = Date.now();
      if (now - saveFailedAt > 5000) {
        saveFailedAt = now;
        try {
          if (XY.UI && XY.UI.toast) XY.UI.toast('存档写入失败（空间不足或隐私模式），建议绑定云端账号');
        } catch (e2) {}
      }
      return false;
    }
  }

  function reset() { S = fresh(); save(); return S; }
  function get() { return S; }

  /* 是否为空存档（新号/新设备判断，用于云同步决策） */
  function isEmpty() {
    if (!S) return true;
    if (S.stage > 1 || S.maxStage > 1) return false;
    if (S.uid > 1 || S.silver !== 320) return false;
    if (S.heroes.length > 1 || S.relic || S.mount || S.pet) return false;
    if (Object.keys(S.cleared || {}).length) return false;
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
    // 关卡越高，高品阶概率越大
    var t = Math.min(1, (lv - 1) / 8);
    var w = [
      { id: 0, w: 60 - 34 * t },
      { id: 1, w: 30 + 14 * t },
      { id: 2, w: 10 + 20 * t }
    ];
    return parseInt(pickWeighted(w), 10);
  }

  function makeGear(lv) {
    var slot = XY.SLOTS[Math.floor(Math.random() * XY.SLOTS.length)];
    var q = qualityFor(lv);
    var school = pickWeighted(XY.SCHOOL_WEIGHTS);
    var pool = XY.ITEM_NAMES[slot.id];
    var name = pool[Math.floor(Math.random() * pool.length)];
    return {
      uid: S.uid++, slot: slot.id, q: q, school: school,
      name: name, set: 'qujing', from: lv
    };
  }

  /* 掉落：重复或低档 → 折银 */
  function drop(stageLv) {
    var item = makeGear(stageLv);
    var slot = S.slots[item.slot];
    var better = slot.items.some(function (it) { return it.q >= item.q; });
    if (better) {
      var silver = XY.QUALITY[item.q].silver;
      S.silver += silver;
      save();
      return { type: 'silver', silver: silver, item: item };
    }
    var cur = slot.items[slot.equipped];
    slot.items.push(item);
    // 空槽或品阶更高 → 自动穿上，避免忘穿装备卡关
    if (!cur || item.q > cur.q) slot.equipped = slot.items.length - 1;
    save();
    return { type: 'gear', item: item };
  }

  /* 强化符掉落 */
  function dropCharm() {
    var tiers = [5, 5, 5, 10, 10, 20, 30, 50];
    var t = tiers[Math.floor(Math.random() * tiers.length)];
    S.charms[t] = (S.charms[t] || 0) + 1;
    save();
    return t;
  }

  /* ---------- 属性 ---------- */
  function gearStats(item, slotLv) {
    var out = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    if (!item) return out;
    var base = XY.SLOT_MAP[item.slot].base;
    var mainKey = XY.SLOT_MAP[item.slot].main;
    var q = XY.QUALITY[item.q].mult;
    var grow = 1 + slotLv * 0.05;
    Object.keys(base).forEach(function (k) {
      out[k] = (out[k] || 0) + base[k] * q * grow;
    });
    var bonus = XY.SCHOOL_MAP[item.school].bonus;
    Object.keys(bonus).forEach(function (k) {
      out[k] = (out[k] || 0) + (base[mainKey] || 20) * bonus[k] * q * 0.5 * grow;
    });
    return out;
  }

  function teamGearStats() {
    var sum = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    XY.SLOTS.forEach(function (sl) {
      var box = S.slots[sl.id];
      var item = box.items[box.equipped];
      if (!item) return;
      var st = gearStats(item, box.lv);
      Object.keys(st).forEach(function (k) { sum[k] = (sum[k] || 0) + st[k]; });
    });
    return sum;
  }

  function heroStats(heroId) {
    var h = XY.HEROES[heroId];
    var g = teamGearStats();
    return {
      hp: Math.round(h.hp + g.hp),
      atk: Math.round(h.atk + g.atk * 0.5),
      def: Math.round(h.def + g.def),
      mdef: Math.round(h.mdef + g.def * 0.5),
      magic: Math.round(60 + g.magic),
      crit: Math.min(60, 8 + g.crit),
      spd: Math.round(g.spd),
      heal: g.heal,
      interval: h.interval / (1 + (g.spd || 0) / 100)
    };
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
    return Math.min(99, Math.round(r * 10) / 10);
  }

  function enhance(slotId, charmTier, defer) {
    var box = S.slots[slotId];
    if (box.lv >= XY.ENHANCE.max) return { ok: false, msg: '已到 +120' };
    var cost = XY.ENHANCE.cost(box.lv);
    if (S.silver < cost) return { ok: false, msg: '银两不足（需 ' + cost + '）' };
    var tier = 0;
    if (charmTier && (S.charms[charmTier] || 0) > 0) {
      tier = charmTier;
      S.charms[tier]--;
    }
    S.silver -= cost;
    var rate = enhanceRate(box.lv, tier);
    var success = Math.random() * 100 < rate;
    if (success) box.lv++;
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

  function equip(slotId, idx) {
    S.slots[slotId].equipped = idx;
    save();
  }

  /* ---------- 进度 ---------- */
  function unlockFor(stage) {
    var got = [];
    if (stage.unlock && S.heroes.indexOf(stage.unlock) < 0) { S.heroes.push(stage.unlock); got.push('hero:' + stage.unlock); }
    if (stage.relic && !S.relic) { S.relic = stage.relic; got.push('relic:' + stage.relic); }
    if (stage.mount && !S.mount) { S.mount = stage.mount; got.push('mount:' + stage.mount); }
    if (stage.pet && !S.pet) { S.pet = stage.pet; got.push('pet:' + stage.pet); }
    save();
    return got;
  }

  function clearStage(stageId) {
    S.cleared[stageId] = true;
    if (stageId >= S.maxStage && stageId < XY.STAGES.length) {
      S.maxStage = stageId + 1;
    }
    save();
  }

  return {
    KEY: KEY,
    load: load, save: save, reset: reset, get: get, isEmpty: isEmpty,
    makeGear: makeGear, drop: drop, dropCharm: dropCharm, qualityFor: qualityFor,
    gearStats: gearStats, teamGearStats: teamGearStats, heroStats: heroStats, teamPower: teamPower,
    enhanceRate: enhanceRate, enhance: enhance, autoEnhance: autoEnhance,
    equip: equip, unlockFor: unlockFor, clearStage: clearStage,
    pickWeighted: pickWeighted
  };
})();
