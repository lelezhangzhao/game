/* 状态与存档：每人独立装备 / 强化 / 掉落 / 解锁 */
XY.State = (function () {
  var KEY = 'xy_demo_v1';
  var S = null;

  function freshSlots() {
    var o = {};
    XY.SLOTS.forEach(function (s) { if (s.lib !== 'shared') o[s.id] = { lv: 0, items: [], equipped: 0 }; });
    return o;
  }

  function freshWorn() { return { neck: null, ring: null, ring2: null }; }

  function freshGear() {
    return { slots: freshSlots(), worn: freshWorn(), presets: [null, null, null] };
  }

  function freshHeroGear() {
    var o = {};
    XY.HERO_ORDER.forEach(function (id) { o[id] = freshGear(); });
    return o;
  }

  function freshSharedGear() { return { neck: { items: [] }, ring: { items: [] } }; }

  function clampLv(v) {
    var n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 0) n = 0;
    return Math.min(XY.ENHANCE.max, n);
  }
  function sharedGroup(slotId) { return slotId === 'neck' ? 'neck' : (slotId === 'ring' || slotId === 'ring2') ? 'ring' : null; }
  function isShared(slotId) {
    var sl = XY.SLOT_MAP && XY.SLOT_MAP[slotId];
    return !!(sl && sl.lib === 'shared');
  }
  function heroSlots() { return XY.SLOTS.filter(function (sl) { return sl.lib !== 'shared'; }); }
  function sharedSlots() { return XY.SLOTS.filter(function (sl) { return sl.lib === 'shared'; }); }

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

  function claimUid(old, used) {
    var uid = Math.floor(Number(old)) || 0;
    if (uid > 0 && !used[uid]) {
      used[uid] = true;
      S.uid = Math.max(S.uid, uid + 1);
      return uid;
    }
    var n = S.uid++;
    while (used[n]) n = S.uid++;
    used[n] = true;
    return n;
  }

  /* 专属槽：物品归属强制等于容器英雄；uid 冲突重编号并记入 renameMap 供预设重映射 */
  function cleanExclusiveBox(src, sl, hid, used, renameMap) {
    var box = src && typeof src === 'object' ? src : { lv: 0, items: [], equipped: 0 };
    box.lv = clampLv(box.lv);
    if (!Array.isArray(box.items)) box.items = [];
    var items = [];
    box.items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var rawUid = Math.floor(Number(it.uid)) || 0;
      var uid = claimUid(rawUid, used);
      if (rawUid && renameMap && renameMap[rawUid] == null) renameMap[rawUid] = uid;
      it.uid = uid;
      it.slot = sl.id;
      it.owner = hid;
      if (!sl.catalog) {
        if (!it.affixes) it.affixes = rollAffixes(it.q, true);
        var ssPool = slotSetPool(sl.id);
        if (ssPool && !slotSetValid(sl, it.slotSet)) it.slotSet = ssPool[slotSetHash(it, sl) % ssPool.length];
      }
      items.push(it);
    });
    box.items = items;
    var eq = Math.floor(Number(box.equipped)) || 0;
    box.equipped = box.items[eq] ? eq : 0;
    return box;
  }

  /* 公共首饰：无 owner、带随物品走的 lv，ring2 归一为 ring 池 */
  function cleanSharedItem(it, group, lv, used, renameMap) {
    var rawUid = Math.floor(Number(it.uid)) || 0;
    var uid = claimUid(rawUid, used);
    if (rawUid && renameMap && renameMap[rawUid] == null) renameMap[rawUid] = uid;
    it.uid = uid;
    it.slot = group;
    delete it.owner;
    it.lv = clampLv(lv);
    if (it.q == null) it.q = 0;
    if (!it.affixes) it.affixes = rollAffixes(it.q, true);
    var gsl = { id: group };
    var ssPool = slotSetPool(group);
    if (ssPool && !slotSetValid(gsl, it.slotSet)) it.slotSet = ssPool[slotSetHash(it, gsl) % ssPool.length];
    return it;
  }

  function normPresets(src) {
    var out = [null, null, null];
    for (var i = 0; i < 3; i++) {
      var p = Array.isArray(src) ? src[i] : null;
      if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
      var rec = {};
      XY.SLOTS.forEach(function (sl) {
        var v = Number(p[sl.id]);
        if (p[sl.id] != null && Number.isFinite(v) && v > 0) rec[sl.id] = Math.floor(v);
      });
      out[i] = rec;
    }
    return out;
  }

  function remapPresets(src, maps) {
    return normPresets(src).map(function (rec) {
      if (!rec) return null;
      var o = {};
      XY.SLOTS.forEach(function (sl) {
        if (rec[sl.id] == null) return;
        var uid = rec[sl.id];
        var map = isShared(sl.id) ? maps[sharedGroup(sl.id)] : (maps[sl.id] || null);
        if (map && map[uid] != null) uid = map[uid];
        o[sl.id] = uid;
      });
      return o;
    });
  }

  function enhanceCostSum(lv) {
    var total = 0;
    for (var i = 0; i < lv; i++) total += XY.ENHANCE.cost(i);
    return total;
  }

  /* 新格式：heroGear 仅含专属槽 + worn；sharedGear 为全队公共首饰池 */
  function migrateNew(raw, used) {
    var shared = freshSharedGear();
    var maps = { neck: {}, ring: {} };
    ['neck', 'ring'].forEach(function (group) {
      var src = raw.sharedGear && raw.sharedGear[group];
      var items = src && Array.isArray(src.items) ? src.items : [];
      var out = [];
      items.forEach(function (it) {
        if (!it || typeof it !== 'object') return;
        out.push(cleanSharedItem(it, group, it.lv != null ? it.lv : 0, used, maps[group]));
      });
      shared[group].items = out;
    });
    var out = {};
    var wornUsed = {};
    XY.HERO_ORDER.forEach(function (hid) {
      var src = raw.heroGear && raw.heroGear[hid] && typeof raw.heroGear[hid] === 'object' ? raw.heroGear[hid] : null;
      var slots = {}, mapsH = {};
      heroSlots().forEach(function (sl) {
        var slotMap = {};
        slots[sl.id] = cleanExclusiveBox(src && src.slots && src.slots[sl.id], sl, hid, used, slotMap);
        mapsH[sl.id] = slotMap;
      });
      var allMaps = Object.assign({ neck: maps.neck, ring: maps.ring }, mapsH);
      var presets = remapPresets(src && src.presets, allMaps);
      var worn = freshWorn();
      var rawWorn = src && src.worn && typeof src.worn === 'object' ? src.worn : {};
      ['neck', 'ring', 'ring2'].forEach(function (sid) {
        if (rawWorn[sid] == null) return;
        var v = Math.floor(Number(rawWorn[sid]));
        if (!Number.isFinite(v) || v <= 0) return;
        var group = sharedGroup(sid);
        var map = maps[group];
        var uid = map[v] != null ? map[v] : v;
        if (!shared[group].items.some(function (it) { return it.uid === uid; })) return;
        if (wornUsed[uid]) return;
        worn[sid] = uid;
        wornUsed[uid] = true;
      });
      out[hid] = { slots: slots, worn: worn, presets: presets };
    });
    return { heroGear: out, sharedGear: shared };
  }

  /* v0.4.17-19 每人独立十槽 → 专属归位 + 首饰合并入公共池，强化等级随首饰带走 */
  function migratePerHero(rawHeroGear, used) {
    var out = {}, shared = freshSharedGear(), maps = { neck: {}, ring: {} };
    var refund = 0;
    XY.HERO_ORDER.forEach(function (hid) {
      var src = rawHeroGear && rawHeroGear[hid] && typeof rawHeroGear[hid] === 'object' ? rawHeroGear[hid] : null;
      var srcSlots = src && src.slots && typeof src.slots === 'object' ? src.slots : {};
      var slots = {}, mapsH = {};
      heroSlots().forEach(function (sl) {
        var slotMap = {};
        slots[sl.id] = cleanExclusiveBox(srcSlots[sl.id], sl, hid, used, slotMap);
        mapsH[sl.id] = slotMap;
      });
      var worn = freshWorn();
      ['neck', 'ring', 'ring2'].forEach(function (sid) {
        var sb = srcSlots[sid];
        if (!sb || typeof sb !== 'object') return;
        var lv = clampLv(sb.lv);
        var rawItems = Array.isArray(sb.items) ? sb.items.filter(function (it) { return it && typeof it === 'object'; }) : [];
        if (lv > 0 && !rawItems.length) refund += enhanceCostSum(lv);
        if (!rawItems.length) return;
        var group = sharedGroup(sid);
        var eq = Math.floor(Number(sb.equipped)) || 0;
        if (eq < 0 || eq >= rawItems.length) eq = 0;
        var uids = [];
        rawItems.forEach(function (it) {
          var uid = cleanSharedItem(it, group, lv, used, maps[group]).uid;
          shared[group].items.push(it);
          uids.push(uid);
        });
        worn[sid] = uids[eq];
      });
      var allMaps = Object.assign({ neck: maps.neck, ring: maps.ring }, mapsH);
      out[hid] = { slots: slots, worn: worn, presets: remapPresets(src && src.presets, allMaps) };
    });
    if (refund) S.silver = (Number(S.silver) || 0) + refund;
    return { heroGear: out, sharedGear: shared };
  }

  /* 更早的共享十槽档：先清洗并复制为四份独立装备（tang 保留原 uid，其余重编号），再按每人独立迁移 */
  function cleanLegacyBox(src, sl, used) {
    var box = src && typeof src === 'object' ? src : { lv: 0, items: [], equipped: 0 };
    box.lv = clampLv(box.lv);
    if (!Array.isArray(box.items)) box.items = [];
    var items = [];
    box.items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      it.uid = claimUid(Math.floor(Number(it.uid)) || 0, used);
      if (!it.slot) it.slot = sl.id;
      if (!sl.catalog) {
        if (!it.affixes) it.affixes = rollAffixes(it.q, true);
        var ssPool = slotSetPool(sl.id);
        if (ssPool && !slotSetValid(sl, it.slotSet)) it.slotSet = ssPool[slotSetHash(it, sl) % ssPool.length];
      }
      items.push(it);
    });
    box.items = items;
    var eq = Math.floor(Number(box.equipped)) || 0;
    box.equipped = box.items[eq] ? eq : 0;
    return box;
  }

  function cloneLegacyGear(src, used) {
    var map = {}, slots = {};
    XY.SLOTS.forEach(function (sl) {
      var sb = src && src.slots && src.slots[sl.id] ? src.slots[sl.id] : { lv: 0, items: [], equipped: 0 };
      var items = (sb.items || []).map(function (it) {
        var copy = JSON.parse(JSON.stringify(it));
        var old = it.uid;
        copy.uid = claimUid(0, used);
        map[old] = copy.uid;
        return copy;
      });
      var eq = Math.floor(Number(sb.equipped)) || 0;
      slots[sl.id] = { lv: clampLv(sb.lv), items: items, equipped: items[eq] ? eq : 0 };
    });
    var presets = [null, null, null].map(function (_, i) {
      var p = src && Array.isArray(src.presets) ? src.presets[i] : null;
      if (!p || typeof p !== 'object') return null;
      var out = {};
      XY.SLOTS.forEach(function (sl) {
        if (p[sl.id] != null && map[p[sl.id]] != null) out[sl.id] = map[p[sl.id]];
      });
      return out;
    });
    return { slots: slots, presets: presets };
  }

  function migrateLegacy(raw, used) {
    var slots = {};
    XY.SLOTS.forEach(function (sl) { slots[sl.id] = cleanLegacyBox(raw.slots && raw.slots[sl.id], sl, used); });
    var base = { slots: slots, presets: normPresets(raw.presets) };
    var per = {};
    XY.HERO_ORDER.forEach(function (hid, i) {
      per[hid] = i === 0 ? base : cloneLegacyGear(base, used);
    });
    /* 旧档 uid 已在 cleanLegacyBox/cloneLegacyGear 分配完毕，此处用新表校验归属，避免二次重编号 */
    return migratePerHero(per, {});
  }

  function migrateGear(raw) {
    var used = {};
    var hasHeroGear = raw.heroGear && typeof raw.heroGear === 'object' && !Array.isArray(raw.heroGear);
    var hasShared = raw.sharedGear && typeof raw.sharedGear === 'object' && !Array.isArray(raw.sharedGear);
    var hasWorn = hasHeroGear && XY.HERO_ORDER.some(function (hid) {
      var g = raw.heroGear[hid];
      return !!(g && g.worn && typeof g.worn === 'object');
    });
    if (hasHeroGear && hasShared && hasWorn) return migrateNew(raw, used);
    if (hasHeroGear) return migratePerHero(raw.heroGear, used);
    return migrateLegacy(raw, used);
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
    var g = S.heroGear[key];
    if (!g.slots) g.slots = freshSlots();
    if (!g.worn) g.worn = freshWorn();
    if (!Array.isArray(g.presets)) g.presets = [null, null, null];
    return g;
  }
  function slotsOf(id) { return gearOf(id).slots; }
  function boxOf(slotId, id) { return slotsOf(id)[slotId]; }
  function sharedGear() {
    if (!S.sharedGear || typeof S.sharedGear !== 'object') S.sharedGear = freshSharedGear();
    ['neck', 'ring'].forEach(function (g) {
      if (!S.sharedGear[g]) S.sharedGear[g] = { items: [] };
      if (!Array.isArray(S.sharedGear[g].items)) S.sharedGear[g].items = [];
    });
    return S.sharedGear;
  }
  function poolOf(slotId) {
    var group = sharedGroup(slotId);
    if (!group) return null;
    return sharedGear()[group].items;
  }
  function wornUid(heroId, slotId) {
    if (isShared(slotId)) {
      var g = gearOf(heroId);
      var v = g.worn && g.worn[slotId];
      return v == null ? null : v;
    }
    var it = wornItem(heroId, slotId);
    return it ? it.uid : null;
  }
  function wornItem(heroId, slotId) {
    if (isShared(slotId)) {
      var uid = wornUid(heroId, slotId);
      if (uid == null) return null;
      var pool = poolOf(slotId) || [];
      for (var i = 0; i < pool.length; i++) if (pool[i].uid === uid) return pool[i];
      return null;
    }
    var box = boxOf(slotId, heroId);
    return box && box.items[box.equipped] ? box.items[box.equipped] : null;
  }
  function wornBy(uid) {
    if (uid == null) return null;
    for (var i = 0; i < XY.HERO_ORDER.length; i++) {
      var hid = XY.HERO_ORDER[i];
      var g = S.heroGear && S.heroGear[hid];
      if (!g || !g.worn) continue;
      var slots = ['neck', 'ring', 'ring2'];
      for (var j = 0; j < slots.length; j++) {
        if (g.worn[slots[j]] === uid) return { hero: hid, slot: slots[j] };
      }
    }
    return null;
  }
  function setWear(heroId, slotId, uid, defer) {
    var group = sharedGroup(slotId);
    if (!group || !XY.HEROES[heroId]) return false;
    if (!S.heroes || S.heroes.indexOf(heroId) < 0) return false;
    var g = S.heroGear && S.heroGear[heroId];
    if (!g) return false;
    if (!g.worn) g.worn = freshWorn();
    if (uid == null) {
      if (g.worn[slotId] == null) return true;
      g.worn[slotId] = null;
      if (!defer) save();
      return true;
    }
    var target = Math.floor(Number(uid));
    if (!Number.isFinite(target) || target <= 0) return false;
    var pool = poolOf(slotId) || [];
    var exists = false;
    for (var i = 0; i < pool.length; i++) if (pool[i].uid === target) { exists = true; break; }
    if (!exists) return false;
    if (group === 'ring') {
      var other = slotId === 'ring' ? 'ring2' : 'ring';
      if (g.worn[other] === target) return false;
    }
    XY.HERO_ORDER.forEach(function (hid) {
      var og = S.heroGear[hid];
      if (!og || !og.worn || og === g) return;
      ['neck', 'ring', 'ring2'].forEach(function (sid) {
        if (og.worn[sid] === target) og.worn[sid] = null;
      });
    });
    if (g.worn[slotId] === target) return true;
    g.worn[slotId] = target;
    if (!defer) save();
    return true;
  }
  function slotLv(heroId, slotId) {
    if (isShared(slotId)) {
      var it = wornItem(heroId, slotId);
      return it ? clampLv(it.lv) : null;
    }
    var box = boxOf(slotId, heroId);
    return box ? clampLv(box.lv) : null;
  }
  function autoWearShared(preferHero, item) {
    if (!item || !item.uid) return null;
    var group = sharedGroup(item.slot);
    if (!group) return null;
    var pool = poolOf(group) || [];
    var exists = false;
    for (var i = 0; i < pool.length; i++) if (pool[i].uid === item.uid) { exists = true; break; }
    if (!exists) return null;
    if (wornBy(item.uid)) return null;
    var ids = XY.HERO_ORDER.filter(function (id) { return S.heroes.indexOf(id) >= 0; });
    if (!ids.length) ids = [XY.HERO_ORDER[0]];
    var order = [];
    var pref = (preferHero && XY.HEROES[preferHero]) ? preferHero : ids[0];
    if (ids.indexOf(pref) >= 0) order.push(pref);
    ids.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    var targetSlots = group === 'ring' ? ['ring', 'ring2'] : ['neck'];
    for (var a = 0; a < order.length; a++) {
      var hid = order[a];
      var g = gearOf(hid);
      for (var b = 0; b < targetSlots.length; b++) {
        var sid = targetSlots[b];
        if (g.worn[sid] == null && setWear(hid, sid, item.uid, true)) return { hero: hid, slot: sid };
      }
    }
    var weakest = null;
    for (var c = 0; c < order.length; c++) {
      var h2 = order[c];
      var g2 = gearOf(h2);
      for (var d = 0; d < targetSlots.length; d++) {
        var s2 = targetSlots[d];
        var wid = g2.worn[s2];
        if (wid == null) continue;
        var worn = null;
        for (var e = 0; e < pool.length; e++) if (pool[e].uid === wid) { worn = pool[e]; break; }
        if (!worn) continue;
        if (!weakest || (worn.q || 0) < (weakest.item.q || 0)) weakest = { hero: h2, slot: s2, item: worn };
      }
    }
    if (weakest && (item.q || 0) > (weakest.item.q || 0)) {
      if (setWear(weakest.hero, weakest.slot, item.uid, true)) return { hero: weakest.hero, slot: weakest.slot };
    }
    return null;
  }
  function autoBestAccessories(heroId, defer) {
    var hid = heroId;
    if (!XY.HEROES[hid] || !S.heroes || S.heroes.indexOf(hid) < 0 || !S.heroGear || !S.heroGear[hid]) {
      return { changed: false, powerBefore: 0, powerAfter: 0 };
    }
    var g = gearOf(hid);
    var sg = sharedGear();
    function usable(pool) {
      var out = [];
      pool.forEach(function (it) {
        var w = wornBy(it.uid);
        if (!w || w.hero === hid) out.push(it);
      });
      return out;
    }
    var neckAll = usable(sg.neck.items).slice().sort(function (a, b) { return a.uid - b.uid; });
    var ringAll = usable(sg.ring.items).slice().sort(function (a, b) { return a.uid - b.uid; });
    var combo = (neckAll.length + 1) * (1 + ringAll.length + ringAll.length * (ringAll.length - 1));
    if (combo > 20000) {
      function top(list) {
        var sorted = list.slice().sort(function (a, b) {
          return ((b.q || 0) - (a.q || 0)) || (a.uid - b.uid);
        });
        var pick = sorted.slice(0, 20);
        ['neck', 'ring', 'ring2'].forEach(function (sid) {
          var uid = g.worn[sid];
          if (uid == null) return;
          var cur = null;
          list.forEach(function (it) { if (it.uid === uid) cur = it; });
          if (cur && pick.indexOf(cur) < 0) pick.push(cur);
        });
        return pick;
      }
      neckAll = top(neckAll);
      ringAll = top(ringAll);
      neckAll.sort(function (a, b) { return a.uid - b.uid; });
      ringAll.sort(function (a, b) { return a.uid - b.uid; });
    }
    var old = { neck: g.worn.neck == null ? null : g.worn.neck, ring: g.worn.ring == null ? null : g.worn.ring, ring2: g.worn.ring2 == null ? null : g.worn.ring2 };
    g.worn.neck = old.neck; g.worn.ring = old.ring; g.worn.ring2 = old.ring2;
    var powerBefore = XY.power(heroGearStats(hid));
    var best = { neck: old.neck, ring: old.ring, ring2: old.ring2, power: powerBefore };
    var neckOpts = [null].concat(neckAll);
    var ringOpts = [null].concat(ringAll);
    for (var i = 0; i < neckOpts.length; i++) {
      var ni = neckOpts[i];
      for (var a = 0; a < ringOpts.length; a++) {
        var ra = ringOpts[a];
        for (var b = 0; b < ringOpts.length; b++) {
          var rb = ringOpts[b];
          if (ra && rb && ra.uid === rb.uid) continue;
          g.worn.neck = ni ? ni.uid : null;
          g.worn.ring = ra ? ra.uid : null;
          g.worn.ring2 = rb ? rb.uid : null;
          var p = XY.power(heroGearStats(hid));
          if (p > best.power) best = { neck: g.worn.neck, ring: g.worn.ring, ring2: g.worn.ring2, power: p };
        }
      }
    }
    var changed = best.neck !== old.neck || best.ring !== old.ring || best.ring2 !== old.ring2;
    g.worn.neck = best.neck; g.worn.ring = best.ring; g.worn.ring2 = best.ring2;
    if (changed && !defer) save();
    return { changed: changed, powerBefore: powerBefore, powerAfter: best.power };
  }
  function gearProgress(g) {
    if (!g) return false;
    if (g.worn && ['neck', 'ring', 'ring2'].some(function (sid) { return g.worn[sid] != null; })) return true;
    return XY.SLOTS.some(function (sl) {
      if (isShared(sl.id)) return false;
      var b = g.slots && g.slots[sl.id];
      return !!b && (b.lv > 0 || (b.items && b.items.length > 0));
    });
  }
  function inheritGear(targetId, sourceId, lv) {
    if (!XY.HEROES[targetId] || targetId === sourceId) return false;
    if (!S.heroes || S.heroes.indexOf(targetId) < 0) return false;
    var src = S.heroGear && S.heroGear[sourceId];
    if (!src || !gearProgress(src)) return false;
    if (S.heroGear[targetId] && gearProgress(S.heroGear[targetId])) return false;
    var lvN = Math.max(1, Math.floor(Number(lv) || 1));
    var g = freshGear();
    ['head', 'body', 'shoe', 'weapon'].forEach(function (sid) {
      var q = qualityFor(lvN), school = pickWeighted(XY.schoolWeights(lvN));
      var pool = XY.ITEM_NAMES[sid] || [];
      var name = sid === 'weapon' ? XY.HERO_WEAPON[targetId] : pool[Math.floor(Math.random() * pool.length)];
      var item = { uid: S.uid++, slot: sid, q: q, school: school, affixes: rollAffixes(q), name: name || sid, set: school, from: lvN, owner: targetId };
      var ssPool = slotSetPool(sid);
      if (ssPool) item.slotSet = ssPool[Math.floor(Math.random() * ssPool.length)];
      g.slots[sid].items.push(item);
      g.slots[sid].equipped = 0;
    });
    heroSlots().forEach(function (sl) {
      var sb = src.slots && src.slots[sl.id];
      if (sb) g.slots[sl.id].lv = clampLv(sb.lv);
    });
    S.heroGear[targetId] = g;
    var sg = sharedGear();
    ['neck', 'ring'].forEach(function (group) {
      var need = group === 'neck' ? 1 : 2;
      var picks = sg[group].items.filter(function (it) { return !wornBy(it.uid); }).sort(function (a, b) {
        return ((b.q || 0) - (a.q || 0)) || (a.uid - b.uid);
      }).slice(0, need);
      var slotsWanted = group === 'neck' ? ['neck'] : ['ring', 'ring2'];
      picks.forEach(function (it, i) {
        if (slotsWanted[i]) setWear(targetId, slotsWanted[i], it.uid, true);
      });
    });
    return true;
  }

  function defaultMeta() {
    if (XY.Meta && XY.Meta.freshMeta) return XY.Meta.freshMeta();
    return {
      v: 2, merit: 0, jade: 0, essence: 0, tickets: 0, limitedTickets: 0,
      sign: { day: 1, last: '' },
      activity: { date: '', pts: 0, claimed: [], counts: {} },
      week: { id: '', pts: 0, tasks: {}, claimed: [] },
      offline: { at: 0 }, dungeon: { dailyDate: '', left: 0, cleared: {}, tierV: 2 },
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
      sharedGear: freshSharedGear(),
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
    delete S.skillKit;
    if (!Array.isArray(S.heroes)) S.heroes = ['tang'];
    if (!Number.isFinite(S.uid) || S.uid < 1) S.uid = 1;
    var legacyGear = { relic: S.relic, mount: S.mount, pet: S.pet };
    var mig = migrateGear(raw);
    S.heroGear = mig.heroGear;
    S.sharedGear = mig.sharedGear;
    /* 旧档清洗：异宝仅提供属性，移除历史遗留 item.skill（幂等） */
    XY.HERO_ORDER.forEach(function (hid) {
      var g = S.heroGear[hid];
      if (!g) return;
      ['relic', 'mount', 'pet'].forEach(function (kind) {
        var items = g.slots && g.slots[kind] && g.slots[kind].items || [];
        items.forEach(function (it) { if (it) delete it.skill; });
      });
    });
    ['neck', 'ring'].forEach(function (group) {
      ((S.sharedGear[group] && S.sharedGear[group].items) || []).forEach(function (it) { if (it) delete it.skill; });
    });
    var maxUid = 0;
    XY.HERO_ORDER.forEach(function (hid) {
      var g = S.heroGear[hid];
      if (!g) return;
      heroSlots().forEach(function (sl) {
        var itms = g.slots && g.slots[sl.id] && g.slots[sl.id].items || [];
        itms.forEach(function (it) { if (it && it.uid > maxUid) maxUid = it.uid; });
      });
    });
    ['neck', 'ring'].forEach(function (group) {
      ((S.sharedGear[group] && S.sharedGear[group].items) || []).forEach(function (it) { if (it && it.uid > maxUid) maxUid = it.uid; });
    });
    S.uid = Math.max(S.uid, maxUid + 1);
    delete S.slots; delete S.presets; delete S.relic; delete S.mount; delete S.pet;
    XY.STAGES.forEach(function (stage) {
      if (legacy && stage.id < Math.min(S.maxStage, 10)) S.cleared[stage.id] = true;
      if (S.cleared[stage.id] || (legacy && ((stage.relic && legacyGear.relic === stage.relic) ||
          (stage.mount && legacyGear.mount === stage.mount) || (stage.pet && legacyGear.pet === stage.pet)))) unlockFor(stage, true);
    });
    refreshProgress();
    if (!available(S.stage) || (legacy && S.stage === 9 && S.cleared[9])) S.stage = nextStage();
    if (S.run && XY.Dungeon && XY.Dungeon.migrateRun) XY.Dungeon.migrateRun(S.run);
    const run = S.run;
    if (run && run.kind === 'dungeon') {
      const d = XY.Dungeon && XY.Dungeon.get ? XY.Dungeon.get(run.dungeon) : null;
      const idx = XY.Dungeon && XY.Dungeon.tierIndex ? XY.Dungeon.tierIndex(run.diff) : -1;
      const tier = d && idx >= 0 ? d.diffs[idx] : null;
      if (!d || !tier || !['锋矢','雁行','龟甲','锥形'].includes(run.formation) || typeof run.failed !== 'boolean' ||
          (run.point && ![1,2,3].includes(run.point.wave)) ||
          (XY.Dungeon.lockedBy && XY.Dungeon.lockedBy(S)) ||
          (S.level || 1) < tier.lv) S.run = null;
    } else if (run && (!Number.isInteger(run.id) || !canChallenge(run.id) || ![1,2,3].includes(run.point?.wave) ||
        !['锋矢','雁行','龟甲','锥形'].includes(run.formation) || typeof run.failed !== 'boolean')) S.run = null;
    if (S.run && S.run.point) S.run.point.formation = S.run.formation;
    return S;
  }

  function save(expBase) {
    // 段中使用道具只更新断点，不能把重打本段时还会获得的击杀经验一起存入。
    var ok = XY.Storage.write(expBase ? Object.assign({}, S, { level: expBase.level, exp: expBase.exp }) : S);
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
    if (S.sharedGear && ['neck', 'ring'].some(function (g) { return S.sharedGear[g] && S.sharedGear[g].items && S.sharedGear[g].items.length; })) return false;
    if (Object.keys(S.cleared || {}).length) return false;
    if (XY.Meta && XY.Meta.hasProgress && XY.Meta.hasProgress(S.meta)) return false;
    var c0 = { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 };
    var diff = false;
    Object.keys(c0).forEach(function (k) { if ((S.charms[k] || 0) !== c0[k]) diff = true; });
    return !diff;
  }

  /* ---------- 装备 ---------- */
  function pickWeighted(list, rng) {
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].w;
    var r = (rng || Math.random)() * total;
    for (i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i].id; }
    return list[0].id;
  }

  function qualityFor(lv, rng) {
    var volume = Math.min(9, Math.max(1, Math.ceil((Number(lv) || 0) / 9)));
    var top = [1, 1, 2, 3, 3, 4, 4, 5, 5][volume - 1];
    var chance = [15, 55, 25, 15, 45, 15, 45, 10, 35][volume - 1];
    return (rng || Math.random)() * 100 < chance ? top : top - 1;
  }

  /* 6 项品质权重：总权重<=0 → 0；其余耗 1 次 rng */
  function rollQualityWeights(weights, rng) {
    if (!Array.isArray(weights)) return 0;
    var total = 0, i, last = 0;
    for (i = 0; i < weights.length; i++) {
      var w = Number(weights[i]) || 0;
      if (w > 0) { total += w; last = i; }
    }
    if (total <= 0) return 0;
    var r = (rng || Math.random)() * total, acc = 0;
    for (i = 0; i < weights.length; i++) {
      var w2 = Number(weights[i]) || 0;
      if (w2 <= 0) continue;
      acc += w2;
      if (r < acc) return i;
    }
    return last;
  }

  var units = { hp: 120, def: 14, atk: 24, magic: 18, spd: 2, crit: 2, heal: 8 };
  function rollAffixes(q, legacy, rng) {
    var r = rng || Math.random;
    var pool = Object.keys(units), out = {};
    for (var i = 0; i < XY.QUALITY[q].lines; i++) {
      var key = pool.splice(legacy ? 0 : Math.floor(r() * pool.length), 1)[0];
      out[key] = Math.round(units[key] * (legacy ? 0.4 : 0.2 + r() * 0.4) * 10) / 10;
    }
    return out;
  }

  function makeGear(lv, heroId, opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    var rng = opts.rng || Math.random;
    var choices = XY.DROP_SLOTS.map(function (id) { return { id: id, w: XY.DROP_WEIGHTS[id] || 1 }; });
    var sid = pickWeighted(choices, rng);
    var idx = XY.DROP_SLOTS.indexOf(sid);
    var hid = (heroId && XY.HEROES[heroId]) ? heroId : ((S.heroes && S.heroes[0]) || XY.HERO_ORDER[0]);
    var shared = isShared(sid), group = shared ? sharedGroup(sid) : null;
    var q = Array.isArray(opts.weights) ? rollQualityWeights(opts.weights, rng) : qualityFor(lv, rng);
    var school = pickWeighted(XY.schoolWeights(lv), rng);
    var volume = Math.min(8, Math.max(0, Math.floor((lv - 1) / 9)));
    var pool = shared ? XY.ITEM_NAMES[group] : XY.ITEM_NAMES[sid];
    var theme = sid !== 'weapon' && rng() < 0.3;
    var name;
    if (sid === 'weapon') name = XY.HERO_WEAPON[hid];
    else if (theme) name = XY.STAGES[volume * 9 + idx].prize;
    else name = pool[Math.floor(rng() * pool.length)];
    var item = {
      uid: S.uid++, slot: shared ? group : sid, q: q, school: school, affixes: rollAffixes(q, false, rng),
      name: name, set: theme ? XY.SETS[volume].id : school, from: lv
    };
    if (shared) item.lv = 0;
    else item.owner = hid;
    var ssPool = slotSetPool(shared ? group : sid);
    if (ssPool) item.slotSet = ssPool[Math.floor(rng() * ssPool.length)];
    return item;
  }

  /* 掉落：每位已入队英雄各一件；专属入个人槽，公共首饰入全队池并自动择人佩戴；重复或低档 → 折银 */
  function drop(stageLv, defer, opts) {
    var ids = XY.HERO_ORDER.filter(function (id) { return S.heroes.indexOf(id) >= 0; });
    if (!ids.length) ids = [XY.HERO_ORDER[0]];
    var grants = [], main = null;
    ids.forEach(function (hid) {
      var item = makeGear(stageLv, hid, opts);
      var res;
      if (isShared(item.slot)) {
        var group = sharedGroup(item.slot);
        var pool = poolOf(group);
        item.slot = group;
        var better = pool.some(function (it) {
          return it.school === item.school && it.set === item.set && it.q >= item.q && (it.slotSet || '') === (item.slotSet || '');
        });
        if (better) {
          var silver = XY.QUALITY[item.q].silver;
          S.silver += silver;
          res = { type: 'silver', silver: silver, item: item, hero: null, shared: true };
        } else {
          pool.push(item);
          var wear = autoWearShared(hid, item);
          res = { type: 'gear', item: item, hero: null, shared: true, wearHero: wear ? wear.hero : null, wearSlot: wear ? wear.slot : null };
        }
      } else {
        var slot = slotsOf(hid)[item.slot];
        var dup = slot.items.some(function (it) {
          return it.school === item.school && it.set === item.set && it.q >= item.q && (it.slotSet || '') === (item.slotSet || '');
        });
        if (dup) {
          var silver2 = XY.QUALITY[item.q].silver;
          S.silver += silver2;
          res = { type: 'silver', silver: silver2, item: item, hero: hid };
        } else {
          var cur = slot.items[slot.equipped];
          slot.items.push(item);
          if (!cur || item.q > cur.q) slot.equipped = slot.items.length - 1;
          res = { type: 'gear', item: item, hero: hid };
        }
      }
      grants.push(res);
      if (!main) main = res;
    });
    main.grants = grants;
    if (!defer) save();
    return main;
  }

  /* 掉落文案：主线与副本共用同一套行格式 */
  function lootLines(loot) {
    if (!loot) return [];
    var rows = (loot.grants && loot.grants.length) ? loot.grants : [loot];
    var out = [];
    rows.forEach(function (g) {
      if (!g) return;
      var prefix = g.shared
        ? (sharedGroup(g.item.slot) === 'neck' ? '公共项链' : '公共戒指')
        : XY.HEROES[g.hero].name;
      var line = prefix + ' · ' + XY.QUALITY[g.item.q].name + ' · ' + g.item.name;
      if (g.silver) line += ' 折银 +' + g.silver;
      else if (g.shared && g.wearHero) line += ' · ' + XY.HEROES[g.wearHero].short + '已戴';
      out.push(line);
    });
    return out;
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

  function setCounts(heroId, candidate, candidateSlot) {
    var slots = slotsOf(heroId);
    var candSlot = candidateSlot || (candidate && candidate.slot) || null;
    var counts = {};
    XY.SLOTS.filter(function (sl) { return !sl.catalog; }).forEach(function (sl) {
      var it;
      if (isShared(sl.id)) {
        it = candidate && candSlot === sl.id ? candidate : wornItem(heroId, sl.id);
      } else {
        var box = slots[sl.id];
        it = candidate && candSlot === sl.id ? candidate : (box ? box.items[box.equipped] : null);
      }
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
    function add(items) {
      (items || []).forEach(function (it) {
        if (slotSetDefFor(it)) counts[it.slotSet] = (counts[it.slotSet] || 0) + 1;
      });
    }
    XY.HERO_ORDER.forEach(function (hid) {
      var g = S && S.heroGear && S.heroGear[hid];
      if (!g || !g.slots) return;
      var body = g.slots.body;
      if (body && Array.isArray(body.items)) add(body.items);
    });
    var sg = S && S.sharedGear;
    if (sg) {
      if (sg.neck && Array.isArray(sg.neck.items)) add(sg.neck.items);
      if (sg.ring && Array.isArray(sg.ring.items)) add(sg.ring.items);
    }
    return counts;
  }

  function heroGearStats(heroId, candidate, candidateSlot) {
    var slots = slotsOf(heroId);
    var candSlot = candidateSlot || (candidate && candidate.slot) || null;
    var sum = { hp: 0, atk: 0, def: 0, magic: 0, crit: 0, spd: 0, heal: 0 };
    XY.SLOTS.forEach(function (sl) {
      var item, lv;
      if (isShared(sl.id)) {
        var isCand = candidate && candSlot === sl.id;
        item = isCand ? candidate : wornItem(heroId, sl.id);
        if (!item) return;
        lv = isCand ? clampLv(candidate.lv) : clampLv(item.lv);
      } else {
        var box = slots[sl.id];
        if (!box) return;
        item = candidate && candSlot === sl.id ? candidate : box.items[box.equipped];
        if (!item) return;
        lv = box.lv;
      }
      var st = gearStats(item, lv);
      Object.keys(st).forEach(function (k) { sum[k] = (sum[k] || 0) + st[k]; });
    });
    var counts = setCounts(heroId, candidate, candSlot || undefined);
    sets.forEach(function (set) {
      set.stats.forEach(function (stat, i) {
        if (counts[set.id] >= (i + 1) * 2) sum[stat] += units[stat] * (i + 1) * 2;
      });
    });
    var eq = {};
    ['body', 'neck', 'ring', 'ring2'].forEach(function (id) {
      if (isShared(id)) {
        eq[id] = candidate && candSlot === id ? candidate : wornItem(heroId, id);
      } else {
        var b = slots[id];
        eq[id] = candidate && candSlot === id ? candidate : (b ? b.items[b.equipped] : null);
      }
    });
    var ringDef = slotSetDefFor(eq.ring), ring2Def = slotSetDefFor(eq.ring2);
    var pairOn = !!(ringDef && ring2Def && ringDef.slot === 'ring' && eq.ring.slotSet === eq.ring2.slotSet && eq.ring.uid !== eq.ring2.uid);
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
    return statsAt(heroId, heroGearStats(heroId), S.level, S.heroes);
  }

  function statsAt(heroId, g, level, allies) {
    var h = XY.HEROES[heroId];
    var lv = XY.LEVEL ? XY.LEVEL.mult(level) : 1;
    var c = (XY.BALANCE && XY.BALANCE.combat) || {};
    var rawCrit = 8 + (g.crit || 0);
    var crit = Math.min(60, rawCrit);
    var critDmg = Math.min(c.critDmgCap != null ? c.critDmgCap : 110,
      Math.max(0, rawCrit - 60) * (c.critDmgOver != null ? c.critDmgOver : 0.4));
    var spd = Math.min(c.spdCap != null ? c.spdCap : 100, Math.round(g.spd || 0));
    var heal = g.heal || 0;
    if (heroId === 'tang') {
      var share = c.healShare != null ? c.healShare : 0.35;
      XY.HERO_ORDER.forEach(function (id) {
        if (id !== 'tang' && allies && allies.indexOf(id) >= 0) {
          heal += (heroGearStats(id).heal || 0) * share;
        }
      });
    }
    return {
      hp: Math.round((h.hp + g.hp) * lv),
      atk: Math.round((h.atk + g.atk * 0.5) * lv),
      def: Math.round((h.def + g.def) * lv),
      mdef: Math.round((h.mdef + g.def * 0.5) * lv),
      magic: Math.round(60 + g.magic),
      crit: crit,
      critDmg: critDmg,
      spd: spd,
      heal: heal,
      interval: h.interval / (1 + spd / 100)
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

  // 卷内等级、强化线性增长，战力按等比增长。模板不计随机词条、流派和套装。
  function stageTarget(id) {
    const volume = Math.floor((id - 1) / 9), t = (id - 1) % 9 / 8;
    const levels = [1,15,25,34,43,51,58,66,72];
    const ends = [14,24,33,42,50,57,65,71,78];
    const upgrades = [0,5,12,20,30,40,52,65,80,95];
    const powers = [500,5000,9000,15000,24000,36000,52000,73000,100000,135000];
    const mix = (a,b) => a + (b-a)*t;
    const level = Math.round(mix(levels[volume], ends[volume]));
    const enhance = Math.round(mix(upgrades[volume], upgrades[volume+1]));
    const power = Math.round(powers[volume] * (powers[volume+1]/powers[volume]) ** t);
    const [lo,hi] = [[0,1],[1,2],[2,2],[2,3],[3,3],[3,4],[4,4],[4,5],[5,5]][volume];
    // 首难空装，此后逐步补齐基础装备，避免新存档一开始就被判定为困难。
    const coverage = Math.min(1, (id-1)/6);
    const mult = coverage * mix(XY.QUALITY[lo].mult, XY.QUALITY[hi].mult) * (1 + .06*enhance);
    const gear = { hp:0, atk:0, def:0, magic:0, crit:0, spd:0 };
    for (const slot of XY.SLOTS) {
      if (id <= ({relic:7, mount:8, pet:9}[slot.id] || 0)) continue;
      for (const key of Object.keys(slot.base)) gear[key] += slot.base[key]*mult;
    }
    const heroes = XY.HERO_ORDER.filter(h => h === 'tang' || XY.HEROES[h].unlockAt < id);
    const stats = heroes.map(h => statsAt(h, gear, level, []));
    return { level, enhance, power, quality:coverage ? mix(lo,hi) : null, heroes, stats };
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
    var shared = isShared(slotId), hid = heroKey(heroId), item = null, box = null, lv;
    if (shared) {
      item = wornItem(hid, slotId);
      if (!item) return { ok: false, msg: '未佩戴首饰，无法强化' };
      lv = clampLv(item.lv);
    } else {
      box = boxOf(slotId, hid);
      if (!box) return { ok: false, msg: '槽位不存在' };
      lv = box.lv;
    }
    if (lv >= XY.ENHANCE.max) return { ok: false, msg: '已到 +' + XY.ENHANCE.max };
    if (charmTier && (!XY.ENHANCE.charmTiers.includes(charmTier) || !S.charms[charmTier])) {
      return { ok: false, msg: '强化符不足' };
    }
    var cost = XY.ENHANCE.cost(lv);
    if (S.silver < cost) return { ok: false, msg: '银两不足（需 ' + cost + '）' };
    var tier = charmTier || 0;
    if (tier) S.charms[tier]--;
    S.silver -= cost;
    var rate = enhanceRate(lv, tier);
    var success = Math.random() * 100 < rate;
    if (success) {
      if (shared) item.lv = lv + 1;
      else box.lv = lv + 1;
    }
    if (XY.Meta && XY.Meta.record) XY.Meta.record(S, 'enhance', 1);
    if (!defer) save();
    return { ok: true, success: success, rate: rate, cost: cost, lv: success ? lv + 1 : lv, charm: tier };
  }

  function autoEnhance(slotId, budget, heroId) {
    var shared = isShared(slotId), hid = heroKey(heroId);
    var tries = 0, ups = 0, spend = 0;
    if (shared && !wornItem(hid, slotId)) return { tries: 0, ups: 0, spend: 0, lv: 0 };
    while (tries < 200) {
      var cur;
      if (shared) {
        var it = wornItem(hid, slotId);
        if (!it) break;
        cur = clampLv(it.lv);
      } else {
        var box = boxOf(slotId, hid);
        if (!box) break;
        cur = box.lv;
      }
      if (cur >= XY.ENHANCE.max) break;
      var cost = XY.ENHANCE.cost(cur);
      if (S.silver < cost) break;
      if (budget != null && spend + cost > budget) break;
      var r = enhance(slotId, 0, true, hid);
      if (!r.ok) break;
      spend += cost; tries++;
      if (r.success) ups++;
    }
    var lv = 0;
    if (shared) {
      var endIt = wornItem(hid, slotId);
      lv = endIt ? clampLv(endIt.lv) : 0;
    } else {
      var endBox = boxOf(slotId, hid);
      lv = endBox ? endBox.lv : 0;
    }
    save();  // 批量强化后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, lv: lv };
  }

  function autoEnhanceAll(budget, heroId) {
    var MAXV = XY.ENHANCE.max, CAP = 200;
    var hid = heroKey(heroId), slots = slotsOf(hid);
    var tries = 0, ups = 0, spend = 0, stopped = null, perSlot = {};
    function curLv(sl) {
      if (isShared(sl.id)) {
        var it = wornItem(hid, sl.id);
        return it ? clampLv(it.lv) : null;
      }
      var b = slots[sl.id];
      return b ? clampLv(b.lv) : null;
    }
    var active = [];
    XY.SLOTS.forEach(function (sl) {
      var lv = curLv(sl);
      if (lv == null) {
        perSlot[sl.id] = { tries: 0, ups: 0, spend: 0, before: null, after: null };
        return;
      }
      perSlot[sl.id] = { tries: 0, ups: 0, spend: 0, before: lv, after: lv };
      if (lv < MAXV) active.push(sl);
    });
    function snap(ids) {
      if (!ids.length) return null;
      var list = ids.map(function (sl) { return curLv(sl); });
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
        var id = active[i].id, lv = curLv(active[i]);
        if (lv == null || lv >= target) continue;
        if (lv < pickLv) { pick = id; pickLv = lv; }
      }
      if (!pick) { align.complete = true; break; }
      var cost = XY.ENHANCE.cost(pickLv);
      if (S.silver < cost || (budget != null && spend + cost > budget)) { stopped = 'silver'; break; }
      var r = enhance(pick, 0, true, hid);
      if (!r.ok) { stopped = 'silver'; break; }
      tries++; spend += cost;
      align.tries++; align.spend += cost;
      perSlot[pick].tries++; perSlot[pick].spend += cost;
      if (r.success) { ups++; align.ups++; perSlot[pick].ups++; }
    }

    // 阶段二：对齐后各目标尝试 1 次
    if (align.complete) {
      for (var j = 0; j < active.length; j++) {
        if (tries >= CAP) { stopped = 'cap'; break; }
        var sid = active[j].id;
        var lv2 = curLv(active[j]);
        if (lv2 == null || lv2 >= MAXV) continue;
        var c2 = XY.ENHANCE.cost(lv2);
        if (S.silver < c2 || (budget != null && spend + c2 > budget)) { stopped = 'silver'; break; }
        var r2 = enhance(sid, 0, true, hid);
        if (!r2.ok) { stopped = 'silver'; break; }
        tries++; spend += c2;
        round.tries++; round.spend += c2;
        perSlot[sid].tries++; perSlot[sid].spend += c2;
        if (r2.success) { ups++; round.ups++; perSlot[sid].ups++; }
      }
    }
    XY.SLOTS.forEach(function (sl) {
      if (perSlot[sl.id].before == null) return;
      var lv3 = curLv(sl);
      perSlot[sl.id].after = lv3 == null ? perSlot[sl.id].before : lv3;
    });
    var after = snap(active);
    save();  // 对齐+齐强后统一落盘一次
    return { tries: tries, ups: ups, spend: spend, perSlot: perSlot, target: target,
      phases: { align: align, round: round }, before: before, after: after,
      equal: !!(after && after.spread === 0), stopped: stopped };
  }

  function equip(slotId, idx, heroId) {
    if (isShared(slotId)) return false;
    var box = boxOf(slotId, heroId);
    if (!box || !box.items[idx]) return false;
    box.equipped = idx;
    save();
    return true;
  }

  function preset(index, store, heroId) {
    var hid = heroKey(heroId);
    var g = gearOf(hid), slots = g.slots;
    if (store) g.presets[index] = {};
    var record = g.presets[index];
    if (!record) return 0;
    var moved = 0;
    XY.SLOTS.forEach(function (sl) {
      if (isShared(sl.id)) {
        if (store) {
          var suid = g.worn[sl.id];
          if (suid != null) record[sl.id] = suid;
        } else {
          var uid = record[sl.id];
          if (uid == null) return;
          var group = sharedGroup(sl.id);
          var pool = poolOf(group) || [];
          var exists = pool.some(function (it) { return it.uid === uid; });
          if (!exists) return;
          var by = wornBy(uid);
          if (by && by.hero === hid && by.slot === sl.id) return;
          if (group === 'ring' && g.worn[sl.id === 'ring' ? 'ring2' : 'ring'] === uid) return;
          if (setWear(hid, sl.id, uid, true)) {
            if (by && by.hero !== hid) moved++;
          }
        }
        return;
      }
      var box = slots[sl.id];
      if (!box) return;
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
    return store ? 0 : moved;
  }

  /* ---------- 进度 ---------- */
  function unlockFor(stage, defer) {
    var got = [];
    if (stage.unlock && !S.heroes.includes(stage.unlock)) {
      var leader = (S.heroes && S.heroes[0]) || XY.HERO_ORDER[0];
      S.heroes.push(stage.unlock);
      inheritGear(stage.unlock, leader, stage.lv);
      got.push('hero:' + stage.unlock);
    }
    if (stage.key && !S.keys.includes(stage.key)) S.keys.push(stage.key);
    ['relic', 'mount', 'pet'].forEach(function (kind, i) {
      var art = stage[kind];
      if (!art) return;
      var added = false;
      XY.HERO_ORDER.forEach(function (hid) {
        var box = slotsOf(hid)[kind];
        if (box.items.some(function (it) { return it.from === stage.id; })) return;
        box.items.push({ uid: S.uid++, slot: kind, from: stage.id, owner: hid,
          q: [0, 1, 2, 3, 3, 4, 4, 5, 5][stage.volume - 1], name: stage.prize,
          school: XY.SCHOOLS[(stage.volume + i) % 6].id, set: XY.SETS[stage.volume - 1].id });
        var cur = box.items[box.equipped];
        if (!cur || cur.from === stage.id) box.equipped = box.items.length - 1;
        added = true;
      });
      if (added) got.push(kind + ':' + art);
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

  function canChallenge(id) {
    return available(id) || !!S.cleared[id];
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
    if (!canChallenge(stage.id)) return result;
    var first = !S.cleared[stage.id];
    if (first) {
      unlockFor(stage, true);
      if (stage.unlock) result.push(XY.HEROES[stage.unlock].name + '入队');
      if (stage.relic || stage.mount || stage.pet || stage.key) result.push('获得 ' + (stage.key || stage.prize));
      if (stage.trial) { S.incense++; result.push('香火 +1'); }
    }
    var loot = drop(stage.lv, true);
    lootLines(loot).forEach(function (l) { result.push(l); });
    if (Math.random() < 0.35) result.push('强化符 ' + dropCharm(true) + '% ×1');
    clearStage(stage.id, true);
    if (XY.Meta && XY.Meta.onStageClear && XY.Meta.onStageClear(S, stage)) result.push('西游图鉴 · ' + stage.boss + ' 入册');
    var exp = first ? XY.LEVEL.clearExp(stage) : XY.LEVEL.repeatExp(stage);
    var up = addExp(exp * (XY.Cloud?.boost?.('xp') ? 2 : 1));
    result.push('经验 +' + up.gained + (up.levels ? ' · 升至 Lv.' + S.level : ''));
    S.stage = nextStage();
    return result;
  }

  return {
    KEY: KEY,
    load: load, save: save, reset: reset, get: get, isEmpty: isEmpty,
    makeGear: makeGear, drop: drop, dropCharm: dropCharm, qualityFor: qualityFor,
    rollQualityWeights: rollQualityWeights, lootLines: lootLines,
    gearStats: gearStats, heroGearStats: heroGearStats, heroGear: gearOf,
    heroStats: heroStats, teamPower: teamPower, stageTarget: stageTarget,
    expNeed: expNeed, expInfo: expInfo, addExp: addExp,
    enhanceRate: enhanceRate, enhance: enhance, autoEnhance: autoEnhance, autoEnhanceAll: autoEnhanceAll,
    equip: equip, unlockFor: unlockFor, clearStage: clearStage,
    pickWeighted: pickWeighted, available: available, canChallenge: canChallenge, reward: reward, preset: preset,
    setCounts: setCounts, sets: sets, units: units,
    isShared: isShared, sharedGroup: sharedGroup, sharedGear: sharedGear, poolOf: poolOf,
    wornUid: wornUid, wornItem: wornItem, wornBy: wornBy, setWear: setWear, slotLv: slotLv,
    autoWearShared: autoWearShared, autoBestAccessories: autoBestAccessories,
    heroSlots: heroSlots, sharedSlots: sharedSlots,
    slotSetScale: slotSetScale, slotSetPairStep: slotSetPairStep,
    slotSetItemStats: slotSetItemStats, slotSetCounts: slotSetCounts
  };
})();
