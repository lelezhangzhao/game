/* 货郎 · 乾坤袋：普通寻宝（概率公示 / 十连保底 / 60 抽神品保底 / 记录） */
XY.Gacha = (function () {
  let rng = Math.random;
  const NORMAL = {
    id: 'normal',
    name: '普通寻宝',
    price: { ticket: 1, silver: 1500 },
    ten: { ticket: 9, silver: 13500 },
    tiers: [
      { id: 0, name: '凡', w: 50 },
      { id: 1, name: '良', w: 32 },
      { id: 2, name: '灵', w: 14 },
      { id: 3, name: '仙', w: 3.5 },
      { id: 4, name: '神', w: 0.5 }
    ],
    pityTen: 2,
    pityMax: 60,
    duplicate: { 3: 60, 4: 150 },
    table: [
      ['凡', '50%', '银两袋 500–2000、强化符 5%×1'],
      ['良', '32%', '强化符 10%/20%×1、功德 ×30'],
      ['灵', '14%', '灵蕴 ×10、体验时装 1 小时、强化符 20%×1'],
      ['仙', '3.5%', '灵蕴 ×30、永久普通时装（未拥有优先）'],
      ['神', '0.5%', '永久普通时装 / 坐骑皮肤 / 宠物皮肤（未拥有优先）']
    ]
  };
  const GOODS = [
    { id: 'silver5', name: '强化符 5% ×1', multiple: 5, daily: 2, reward: { charms: { 5: 1 } } },
    { id: 'silver10', name: '强化符 10% ×1', multiple: 10, daily: 1, reward: { charms: { 10: 1 } } },
    { id: 'charm5', name: '强化符 5% ×1', merit: 40, reward: { charms: { 5: 1 } } },
    { id: 'charm10', name: '强化符 10% ×1', merit: 80, reward: { charms: { 10: 1 } } },
    { id: 'charm20', name: '强化符 20% ×1', merit: 160, reward: { charms: { 20: 1 } } },
    { id: 'silverBag', name: '银两 ×5000', merit: 100, reward: { silver: 5000 } },
    { id: 'ticket', name: '寻宝令 ×1（每周限 3）', merit: 120, limit: 3, reward: { tickets: 1 } }
  ];

  function setRng(fn) { rng = typeof fn === 'function' ? fn : Math.random; }
  function resetRng() { rng = Math.random; }
  function pickTier(r) {
    let acc = 0;
    for (const t of NORMAL.tiers) {
      acc += t.w / 100;
      if (r < acc) return t.id;
    }
    return 4;
  }
  function tierName(id) { return NORMAL.tiers[id] ? NORMAL.tiers[id].name : '凡'; }
  function pickFashion(s, pool) {
    if (!pool.length) return null;
    const unowned = pool.filter(it => !XY.Fashion.isOwned(s, it.id));
    const list = unowned.length ? unowned : pool;
    return list[Math.floor(rng() * list.length)];
  }
  function randomCharmTier(max) {
    const tiers = [5, 10, 20];
    return tiers[Math.floor(rng() * (tiers.length - (max === 10 ? 1 : 0)))];
  }

  /* 结算一个品阶的具体物品；返回 { name, desc, grant, reward } */
  function resolve(s, tier, now, out) {
    const tierLabel = tierName(tier);
    let item;
    if (tier === 0) {
      if (rng() < 0.05) {
        item = { type: 'charm', name: '强化符 5% ×1', reward: { charms: { 5: 1 } } };
      } else {
        const silver = 500 + Math.floor(rng() * 16) * 100;
        item = { type: 'silver', name: '银两袋 ×' + silver, reward: { silver } };
      }
    } else if (tier === 1) {
      const roll = rng();
      if (roll < 0.35) item = { type: 'charm', name: '强化符 10% ×1', reward: { charms: { 10: 1 } } };
      else if (roll < 0.65) item = { type: 'charm', name: '强化符 20% ×1', reward: { charms: { 20: 1 } } };
      else item = { type: 'merit', name: '功德 ×30', reward: { merit: 30 } };
    } else if (tier === 2) {
      const roll = rng();
      if (roll < 0.45) item = { type: 'essence', name: '灵蕴 ×10', reward: { essence: 10 } };
      else if (roll < 0.7) {
        const pool = XY.Fashion.byRarity('仙', true).concat(XY.Fashion.byRarity('神', true));
        const fashion = pickFashion(s, pool);
        if (fashion) {
          XY.Fashion.startTrial(s, fashion.id, now);
          item = { type: 'trial', name: '体验时装 · ' + fashion.name + '（1 小时）', reward: null };
        } else item = { type: 'essence', name: '灵蕴 ×10', reward: { essence: 10 } };
      } else item = { type: 'charm', name: '强化符 20% ×1', reward: { charms: { 20: 1 } } };
    } else if (tier === 3) {
      if (rng() < 0.45) {
        const fashion = pickFashion(s, XY.Fashion.byRarity('仙', true));
        if (!fashion) {
          item = { type: 'essence', name: '灵蕴 ×30', reward: { essence: 30 } };
        } else if (XY.Fashion.isOwned(s, fashion.id)) {
          const dup = NORMAL.duplicate[3];
          item = { type: 'duplicate', name: fashion.name + '（重复转灵蕴 ×' + dup + '）', reward: { essence: dup } };
        } else {
          XY.Fashion.grant(s, fashion.id, true);
          item = { type: 'fashion', name: '永久时装 · ' + fashion.name, reward: null, fashion: fashion.id };
        }
      } else item = { type: 'essence', name: '灵蕴 ×30', reward: { essence: 30 } };
    } else {
      const pool = XY.Fashion.byRarity('神', false);
      const fashion = pickFashion(s, pool);
      if (!fashion) {
        item = { type: 'essence', name: '灵蕴 ×150', reward: { essence: 150 } };
      } else if (XY.Fashion.isOwned(s, fashion.id)) {
        const dup = NORMAL.duplicate[4];
        item = { type: 'duplicate', name: fashion.name + '（重复转灵蕴 ×' + dup + '）', reward: { essence: dup } };
      } else {
        XY.Fashion.grant(s, fashion.id, true);
        item = { type: 'fashion', name: '永久外观 · ' + fashion.name, reward: null, fashion: fashion.id };
      }
    }
    if (item.reward) XY.Meta.grant(s, item.reward);
    out.push({ tier, tierName: tierLabel, type: item.type, name: item.name, rewards: item.reward ? Object.keys(item.reward) : [] });
  }

  function costOf(count, pay) {
    const isTen = count === 10;
    if (pay === 'ticket') return isTen ? NORMAL.ten.ticket : NORMAL.price.ticket;
    return isTen ? NORMAL.ten.silver : NORMAL.price.silver;
  }
  function canAfford(s, count, pay) {
    const cost = costOf(count, pay);
    if (pay === 'ticket') return (s.meta.tickets || 0) >= cost;
    return (s.silver || 0) >= cost;
  }

  function pull(s, count, pay, now) {
    now = now == null ? Date.now() : now;
    if (count !== 1 && count !== 10) return { ok: false, msg: '只能单抽或十连' };
    if (pay !== 'ticket' && pay !== 'silver') return { ok: false, msg: '未知货币' };
    if (!XY.Meta.unlocked(s, 'gacha')) return { ok: false, msg: '通关第' + XY.Meta.FEATURES.gacha + '难解锁寻宝' };
    const cost = costOf(count, pay);
    if (!canAfford(s, count, pay)) {
      return { ok: false, msg: pay === 'ticket' ? '寻宝令不足（需 ' + cost + '）' : '银两不足（需 ' + cost + '）' };
    }
    const g = s.meta.gacha;
    // 先一次性扣费；后续只做确定性发奖，保证失败即回滚。
    if (pay === 'ticket') s.meta.tickets -= cost; else s.silver -= cost;

    const tiers = [];
    for (let i = 0; i < count; i++) {
      let tier = pickTier(rng());
      g.normalPulls++;
      if (tier === 4) {
        g.normalPity = 0;
      } else {
        g.normalPity++;
        if (g.normalPity >= NORMAL.pityMax) { tier = 4; g.normalPity = 0; }
      }
      if (tier >= 2) g.newbieGot = true;
      else if (g.normalPulls === 10 && !g.newbieGot) { tier = 2; g.newbieGot = true; }
      tiers.push(tier);
    }
    if (count === 10 && !tiers.some(t => t >= NORMAL.pityTen)) {
      tiers[9] = NORMAL.pityTen;
      g.newbieGot = true;
    }
    const results = [];
    tiers.forEach(t => resolve(s, t, now, results));

    const history = g.history;
    results.forEach(r => history.unshift({ t: now, tier: r.tier, tierName: r.tierName, name: r.name }));
    if (history.length > 50) history.length = 50;

    XY.Meta.record(s, 'gacha', count, now);
    XY.State.save();
    return { ok: true, results, cost, pay, pity: g.normalPity, left: NORMAL.pityMax - g.normalPity };
  }

  function redeem(s, id, now) {
    now = now == null ? Date.now() : now;
    const it = XY.Fashion.item(id);
    if (!it || it.rarity === 'default') return { ok: false, msg: '未见此时装' };
    if (XY.Fashion.isOwned(s, id)) return { ok: false, msg: '已经拥有' };
    const price = it.essence || 300;
    if ((s.meta.essence || 0) < price) return { ok: false, msg: '灵蕴不足（需 ' + price + '）' };
    s.meta.essence -= price;
    XY.Fashion.grant(s, id, true);
    XY.State.save();
    return { ok: true, item: it, cost: price };
  }

  function offers(s, now = Date.now()) {
    if (!XY.Meta.unlocked(s, 'gacha')) return [];
    const stage = XY.STAGES.filter(x => s.cleared[x.id]).pop();
    const ec = XY.BALANCE.econ;
    const base = Math.round(ec.clearBase + stage.lv * ec.clearLv);
    const g = s.meta.gacha;
    return GOODS.filter(e => e.active !== false && (!e.need || s.cleared[e.need])).map(e => {
      const currency = e.multiple ? 'silver' : 'merit';
      const price = e.multiple ? base * e.multiple : e.merit;
      const balance = currency === 'silver' ? s.silver : s.meta.merit;
      const period = e.daily ? 'marketDay' : 'meritWeek';
      const key = e.daily ? XY.Meta.today(now) : XY.Meta.weekKey(now);
      const used = g[period]?.id === key ? g[period][e.id] || 0 : 0;
      const cap = e.daily || e.limit;
      const remaining = cap ? Math.max(0, cap - used) : null;
      return {...e, currency, price, period, key, used, remaining, canBuy: remaining !== 0 && balance >= price};
    });
  }

  function shopBuy(s, id, now) {
    const entry = offers(s, now).find(e => e.id === id);
    if (!entry) return { ok: false, msg: '商品尚未开放' };
    if (entry.remaining === 0) return { ok: false, msg: entry.daily ? '今日已达购买上限' : '本周已达兑换上限' };
    const silver = entry.currency === 'silver';
    if (!entry.canBuy) return { ok: false, msg: silver ? '银两不足' : '功德不足' };
    const wallet = silver ? s : s.meta;
    wallet[entry.currency] -= entry.price;
    if (entry.remaining !== null) {
      const g = s.meta.gacha;
      if (g[entry.period]?.id !== entry.key) g[entry.period] = { id: entry.key };
      g[entry.period][id] = entry.used + 1;
    }
    const rewards = XY.Meta.grant(s, entry.reward);
    XY.State.save();
    return { ok: true, rewards };
  }

  function history(s, limit) {
    const h = s.meta.gacha.history || [];
    return h.slice(0, limit || 10);
  }

  return {
    NORMAL, offers, setRng, resetRng, pickTier, tierName, costOf, canAfford,
    pull, redeem, shopBuy, history
  };
})();
