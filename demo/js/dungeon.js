/* 说书人 · 日常副本：单副本共享 12 档挑战（每十级一档、分档掉装、每日次数、首次通关后可扫荡） */
XY.Dungeon = (function () {
  const MAX_TIER = 12, SEG_COUNT = 3;
  const ELEMS = ['木', '火', '土', '金', '水'], SEG_BG = [2, 5, 2];
  const D = {
    id: 'daily', name: '说书人 · 历练', short: '历练', boss: '说书人',
    unlock: 9, unlockAlt: 27, counts: [12, 12, 8],
    waveNames: ['卷中妖', '书中妖', '护卷妖'],
    desc: '说书人每日开卷，十二档试炼按级解锁。每十级一档，掉落装备不同。',
    diffs: [
      { name: '第1档', lv: 10, scale: 0.76, silver: 4000, charms: 1, merit: 10, exp: 200, qWeights: [70, 30, 0, 0, 0, 0] },
      { name: '第2档', lv: 20, scale: 0.68, silver: 8000, charms: 1, merit: 20, exp: 400, qWeights: [55, 35, 10, 0, 0, 0] },
      { name: '第3档', lv: 30, scale: 0.60, silver: 15000, charms: 2, merit: 40, exp: 800, qWeights: [40, 35, 20, 5, 0, 0] },
      { name: '第4档', lv: 40, scale: 0.54, silver: 18000, charms: 3, merit: 80, exp: 900, qWeights: [25, 35, 25, 15, 0, 0] },
      { name: '第5档', lv: 50, scale: 0.50, silver: 22000, charms: 4, merit: 140, exp: 1200, qWeights: [15, 30, 30, 20, 5, 0] },
      { name: '第6档', lv: 60, scale: 0.46, silver: 27000, charms: 5, merit: 160, exp: 1400, qWeights: [10, 25, 30, 25, 10, 0] },
      { name: '第7档', lv: 70, scale: 0.43, silver: 33000, charms: 5, merit: 180, exp: 1600, qWeights: [5, 20, 30, 30, 15, 0] },
      { name: '第8档', lv: 80, scale: 0.41, silver: 40000, charms: 6, merit: 200, exp: 1800, qWeights: [0, 15, 30, 30, 20, 5] },
      { name: '第9档', lv: 90, scale: 0.39, silver: 48000, charms: 6, merit: 230, exp: 2000, qWeights: [0, 10, 25, 35, 25, 5] },
      { name: '第10档', lv: 100, scale: 0.375, silver: 57000, charms: 7, merit: 260, exp: 2250, qWeights: [0, 5, 20, 35, 30, 10] },
      { name: '第11档', lv: 110, scale: 0.36, silver: 68000, charms: 8, merit: 300, exp: 2500, qWeights: [0, 0, 15, 35, 35, 15] },
      { name: '第12档', lv: 120, scale: 0.35, silver: 80000, charms: 10, merit: 340, exp: 2800, qWeights: [0, 0, 10, 30, 35, 25] }
    ]
  };
  // 旧 id 别名同一引用，仅 daily 在列表与入口生效
  const DUNGEONS = { daily: D, garden: D, forge: D };
  const ORDER = ['daily'];

  function get(id) {
    return (id === 'daily' || id === 'garden' || id === 'forge') ? D : null;
  }
  function baseDps(lv) {
    if (lv <= 3) return [0, 39, 50, 66][lv];
    if (lv <= 9) return [0, 0, 0, 0, 335, 480, 615, 685, 730, 850][lv];
    return 825 + (lv - 6) * 30;
  }
  function baseDamage(lv) {
    if (lv <= 3) return 14 + lv * 2;
    if (lv === 4) return 38;
    if (lv === 5) return 49;
    if (lv === 6) return 60;
    return 60 + (lv - 6) * 6;
  }

  /* 档位：合法 0..11 整数返回自身，否则 -1 */
  function tierIndex(diff) {
    return Number.isInteger(diff) && diff >= 0 && diff < MAX_TIER ? diff : -1;
  }
  function legacyTierIndex(kind, old) {
    if (!Number.isInteger(old) || old < 0 || old > 2) return -1;
    if (kind === 'garden') return old;
    if (kind === 'forge') return old + 2;
    return -1;
  }
  /* 旧进行中副本（garden/forge）→ 单副本 daily 档位映射，幂等 */
  function migrateRun(run) {
    if (!run || typeof run !== 'object' || run.kind !== 'dungeon') return run;
    if (run.dungeon !== 'garden' && run.dungeon !== 'forge') return run;
    const idx = legacyTierIndex(run.dungeon, run.diff);
    if (idx < 0) return run;
    run.dungeon = 'daily';
    run.diff = idx;
    return run;
  }

  function lockedBy(s) {
    return !(XY.Meta.unlocked(s, D.unlock) || XY.Meta.unlocked(s, D.unlockAlt));
  }
  function tierLocked(s, idx) {
    const i = tierIndex(idx);
    if (i < 0) return true;
    return ((s && s.level) || 1) < D.diffs[i].lv;
  }
  function leftOf(s, now) {
    XY.Meta.tick(s, now);
    const v = s.meta.dungeon.left;
    return typeof v === 'number' && isFinite(v) ? v : 0;
  }
  function clearedKey(idx) { return 'daily:' + idx; }
  function isCleared(s, idx) { return !!s.meta.dungeon.cleared[clearedKey(idx)]; }
  function segOfTier(idx) {
    const i = tierIndex(idx);
    return i < 0 ? 0 : Math.floor(i / 4);
  }
  function defaultSeg(s) {
    const lv = (s && s.level) || 1;
    let best = -1;
    for (let i = 0; i < MAX_TIER; i++) if (lv >= D.diffs[i].lv) best = i;
    return best < 0 ? 0 : segOfTier(best);
  }

  function stage(id, diff) {
    const d = get(id);
    if (!d) return null;
    const idx = tierIndex(diff);
    if (idx < 0) return null;
    const df = d.diffs[idx];
    return {
      id: 0, name: d.name, boss: d.boss, elem: ELEMS[idx % 5], lv: df.lv, volume: 1, volumeName: '历练',
      counts: d.counts.slice(), note: d.desc, reward: rewardLabel(idx),
      dungeon: 'daily', diff: idx
    };
  }
  function battleOpts(id, diff) {
    const d = get(id);
    if (!d) return {};
    const idx = tierIndex(diff);
    if (idx < 0) return {};
    const df = d.diffs[idx];
    return {
      dungeon: true, bg: SEG_BG[segOfTier(idx)],
      dps: Math.round(baseDps(df.lv) * df.scale),
      damage: Math.round(baseDamage(df.lv) * df.scale * 10) / 10,
      bossHpFactor: 60, waveNames: d.waveNames
    };
  }
  function rewardLabel(idx) {
    const i = tierIndex(idx);
    if (i < 0) return '';
    const df = D.diffs[i];
    return '银两 ' + df.silver + ' · 强化符×' + df.charms + ' · 功德 ' + df.merit + ' · 经验 ' + df.exp + ' · 装备';
  }

  function rollCharmTier(rng) {
    const tiers = [5, 10, 20];
    return tiers[Math.floor(rng() * tiers.length)];
  }
  /* 资源行：银两 → 强化符 → 功德 → 经验（顺序固定） */
  function grantReward(s, idx, rng) {
    rng = rng || Math.random;
    const i = tierIndex(idx);
    if (i < 0) return [];
    const df = D.diffs[i];
    const out = [];
    const silver = df.silver * (XY.Cloud?.boost?.('silver') ? 2 : 1);
    s.silver = (s.silver || 0) + silver;
    out.push('银两 +' + silver);
    for (let n = 0; n < df.charms; n++) {
      const t = rollCharmTier(rng);
      s.charms[t] = (s.charms[t] || 0) + 1;
      out.push('强化符 ' + t + '% ×1');
    }
    s.meta.merit = (s.meta.merit || 0) + df.merit;
    out.push('功德 +' + df.merit);
    if (df.exp) {
      const exp = df.exp * (XY.Cloud?.boost?.('xp') ? 2 : 1);
      if (XY.State && XY.State.addExp) XY.State.addExp(exp, s);
      out.push('经验 +' + exp);
    }
    return out;
  }
  /* 装备行：首通必掉、第 12 档必掉，其余 50%（门控仅在非首通非 12 档时耗 1 次 rng） */
  function grantGear(s, idx, first, rng) {
    rng = rng || Math.random;
    const i = tierIndex(idx);
    if (i < 0) return [];
    const df = D.diffs[i];
    if (!(first || i === MAX_TIER - 1 || rng() < 0.5)) return [];
    const loot = XY.State.drop(df.lv, true, { weights: df.qWeights, rng: rng });
    return XY.State.lootLines(loot);
  }

  function canEnter(s, id, diff, now) {
    const d = get(id);
    if (!d) return { ok: false, msg: '未知副本' };
    const idx = tierIndex(diff);
    if (idx < 0) return { ok: false, msg: '未知档位' };
    if (lockedBy(s)) return { ok: false, msg: '通关第' + d.unlock + '难解锁' + d.short };
    if (tierLocked(s, idx)) return { ok: false, msg: 'Lv.' + d.diffs[idx].lv + ' 解锁' };
    if (leftOf(s, now) <= 0) return { ok: false, msg: '今日次数已用完，明日再来' };
    return { ok: true };
  }
  function canSweep(s, id, diff, now) {
    const d = get(id);
    if (!d) return { ok: false, msg: '未知副本' };
    const idx = tierIndex(diff);
    if (idx < 0) return { ok: false, msg: '未知档位' };
    if (lockedBy(s)) return { ok: false, msg: '通关第' + d.unlock + '难解锁' + d.short };
    if (tierLocked(s, idx)) return { ok: false, msg: 'Lv.' + d.diffs[idx].lv + ' 解锁' };
    if (!isCleared(s, idx)) return { ok: false, msg: '首次通关后才可扫荡' };
    if (leftOf(s, now) <= 0) return { ok: false, msg: '今日次数已用完' };
    return { ok: true };
  }

  function consume(s, now) {
    XY.Meta.tick(s, now);
    s.meta.dungeon.left = Math.max(0, (s.meta.dungeon.left || 0) - 1);
  }

  function finish(s, id, diff, win, now, rng) {
    now = now == null ? Date.now() : now;
    rng = rng || Math.random;
    if (!win) return { ok: false, msg: '挑战失败' };
    const d = get(id);
    if (!d) return { ok: false, msg: '未知副本' };
    const idx = tierIndex(diff);
    if (idx < 0) return { ok: false, msg: '未知档位' };
    if (lockedBy(s)) return { ok: false, msg: '通关第' + d.unlock + '难解锁' + d.short };
    if (tierLocked(s, idx)) return { ok: false, msg: 'Lv.' + d.diffs[idx].lv + ' 解锁' };
    if (leftOf(s, now) <= 0) return { ok: false, msg: '次数不足' };
    const first = !isCleared(s, idx);
    consume(s, now);
    s.meta.dungeon.cleared[clearedKey(idx)] = true;
    const rewards = grantReward(s, idx, rng).concat(grantGear(s, idx, first, rng));
    XY.Meta.record(s, 'dungeon', 1, now);
    XY.State.save();
    return { ok: true, first, rewards, left: s.meta.dungeon.left };
  }

  function sweep(s, id, diff, now, rng) {
    now = now == null ? Date.now() : now;
    rng = rng || Math.random;
    const check = canSweep(s, id, diff, now);
    if (!check.ok) return check;
    const idx = tierIndex(diff);
    consume(s, now);
    const rewards = grantReward(s, idx, rng).concat(grantGear(s, idx, false, rng));
    XY.Meta.record(s, 'dungeon', 1, now);
    XY.State.save();
    return { ok: true, rewards, left: s.meta.dungeon.left };
  }

  function list(s, now) {
    now = now == null ? Date.now() : now;
    XY.Meta.tick(s, now);
    return ORDER.map(id => {
      const d = DUNGEONS[id];
      return {
        ...d, unlocked: !lockedBy(s), left: leftOf(s, now),
        diffs: d.diffs.map((df, i) => ({
          ...df, index: i, seg: segOfTier(i), cleared: isCleared(s, i), lvLocked: tierLocked(s, i), reward: rewardLabel(i)
        }))
      };
    });
  }

  return {
    MAX_TIER, SEG_COUNT, DUNGEONS, ORDER, ELEMS, SEG_BG,
    get, tierIndex, legacyTierIndex, migrateRun, stage, battleOpts, rewardLabel, baseDps, baseDamage,
    lockedBy, tierLocked, leftOf, clearedKey, isCleared, segOfTier, defaultSeg,
    canEnter, canSweep, finish, sweep, list, grantReward, grantGear, rollCharmTier
  };
})();
