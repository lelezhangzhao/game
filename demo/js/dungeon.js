/* 千里眼说书人 · 日常副本：五庄观人参果园 / 火焰山炼器坊（三档难度、每日次数、首次通关后可扫荡） */
XY.Dungeon = (function () {
  const DUNGEONS = {
    garden: {
      id: 'garden', name: '五庄观 · 人参果园', short: '人参果园', boss: '人参果树精', elem: '木',
      unlock: 9, bg: 2, counts: [14, 14, 10],
      desc: '果园木灵成精，树精护着满地人参果。孙悟空偷果的旧账，今天该结一结了。',
      waveNames: ['守园木灵', '偷果小妖', '护果藤妖'],
      diffs: [
        { name: '凡', lv: 8, scale: 0.81, silver: 4000, exp: 200, charmChance: 0.3, rec: '初入卷 1' },
        { name: '灵', lv: 16, scale: 0.67, silver: 8000, exp: 400, charmChance: 0.5, rec: '卷 2 水准' },
        { name: '仙', lv: 30, scale: 0.57, silver: 15000, exp: 800, charmChance: 0.7, rec: '终局水准' }
      ]
    },
    forge: {
      id: 'forge', name: '火焰山 · 炼器坊', short: '炼器坊', boss: '铁扇炉灵', elem: '火',
      unlock: 27, bg: 5, counts: [12, 12, 8],
      desc: '铁扇仙的炉火千年不熄，炉灵守着满炉强化符。火气大，爆率也大。',
      waveNames: ['炉前火妖', '煽风火妖', '炉心火妖'],
      diffs: [
        { name: '凡', lv: 24, scale: 0.54, charms: 2, merit: 40, exp: 300, rec: '卷 3 初' },
        { name: '灵', lv: 34, scale: 0.50, charms: 3, merit: 80, exp: 600, rec: '卷 4 水准' },
        { name: '仙', lv: 48, scale: 0.50, charms: 4, merit: 140, exp: 1200, rec: '终局水准' }
      ]
    }
  };
  const ORDER = ['garden', 'forge'];
  const DIFF_NAMES = ['凡', '灵', '仙'];

  function get(id) { return DUNGEONS[id] || null; }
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

  function stage(id, diffIndex) {
    const d = DUNGEONS[id], df = d && d.diffs[diffIndex];
    if (!d || !df) return null;
    return {
      id: 0, name: d.name, boss: d.boss, elem: d.elem, lv: df.lv, volume: 1, volumeName: '历练',
      counts: d.counts.slice(), note: d.desc, reward: rewardLabel(id, diffIndex),
      dungeon: id, diff: diffIndex
    };
  }
  function battleOpts(id, diffIndex) {
    const d = DUNGEONS[id], df = d && d.diffs[diffIndex];
    if (!d || !df) return {};
    return {
      dungeon: true, bg: d.bg,
      dps: Math.round(baseDps(df.lv) * df.scale),
      damage: Math.round(baseDamage(df.lv) * df.scale * 10) / 10,
      bossHpFactor: 60, waveNames: d.waveNames
    };
  }
  function rewardLabel(id, diffIndex) {
    const d = DUNGEONS[id], df = d && d.diffs[diffIndex];
    if (!d || !df) return '';
    if (id === 'garden') return '银两 ' + df.silver + ' + 强化符概率 ' + Math.round(df.charmChance * 100) + '% · 经验 +' + df.exp;
    if (id === 'forge') return '强化符 ×' + df.charms + '（5–20%）+ 功德 ' + df.merit + ' · 经验 +' + df.exp;
    return '';
  }
  function lockedBy(s, id) {
    const d = get(id);
    return d ? !XY.Meta.unlocked(s, d.unlock) : true;
  }
  function leftOf(s, id, now) {
    XY.Meta.tick(s, now);
    const v = s.meta.dungeon.left[id];
    return typeof v === 'number' ? v : 0;
  }
  function clearedKey(id, diff) { return id + ':' + diff; }
  function isCleared(s, id, diff) { return !!s.meta.dungeon.cleared[clearedKey(id, diff)]; }

  function rollCharmTier(rng) {
    const tiers = [5, 10, 20];
    return tiers[Math.floor(rng() * tiers.length)];
  }
  function grantReward(s, id, diff, rng) {
    rng = rng || Math.random;
    const d = get(id), df = d && d.diffs[diff];
    const out = [];
    if (id === 'garden') {
      s.silver += df.silver;
      out.push('银两 +' + df.silver);
      if (rng() < df.charmChance) {
        const t = rollCharmTier(rng);
        s.charms[t] = (s.charms[t] || 0) + 1;
        out.push('强化符 ' + t + '% ×1');
      }
    } else if (id === 'forge') {
      for (let i = 0; i < df.charms; i++) {
        const t = rollCharmTier(rng);
        s.charms[t] = (s.charms[t] || 0) + 1;
        out.push('强化符 ' + t + '% ×1');
      }
      s.meta.merit = (s.meta.merit || 0) + df.merit;
      out.push('功德 +' + df.merit);
    }
    if (df.exp) {
      if (XY.State && XY.State.addExp) XY.State.addExp(df.exp, s);
      out.push('经验 +' + df.exp);
    }
    return out;
  }

  function canEnter(s, id, diff, now) {
    const d = get(id);
    if (!d) return { ok: false, msg: '未知副本' };
    if (!d.diffs[diff]) return { ok: false, msg: '未知难度' };
    if (lockedBy(s, id)) return { ok: false, msg: '通关第' + d.unlock + '难解锁' + d.short };
    if (leftOf(s, id, now) <= 0) return { ok: false, msg: '今日次数已用完，明日再来' };
    return { ok: true };
  }
  function canSweep(s, id, diff, now) {
    const d = get(id);
    if (!d || !d.diffs[diff]) return { ok: false, msg: '未知副本' };
    if (lockedBy(s, id)) return { ok: false, msg: '尚未解锁' };
    if (!isCleared(s, id, diff)) return { ok: false, msg: '首次通关后才可扫荡' };
    if (leftOf(s, id, now) <= 0) return { ok: false, msg: '今日次数已用完' };
    return { ok: true };
  }

  function consume(s, id, now) {
    XY.Meta.tick(s, now);
    s.meta.dungeon.left[id] = Math.max(0, (s.meta.dungeon.left[id] || 0) - 1);
  }

  function finish(s, id, diff, win, now) {
    now = now == null ? Date.now() : now;
    if (!win) return { ok: false, msg: '挑战失败' };
    const d = get(id);
    if (!d || !d.diffs[diff]) return { ok: false, msg: '未知副本' };
    XY.Meta.tick(s, now);
    if (leftOf(s, id, now) <= 0) return { ok: false, msg: '次数不足' };
    const first = !isCleared(s, id, diff);
    consume(s, id, now);
    s.meta.dungeon.cleared[clearedKey(id, diff)] = true;
    const rewards = grantReward(s, id, diff, Math.random);
    XY.Meta.record(s, 'dungeon', 1, now);
    XY.State.save();
    return { ok: true, first, rewards, left: s.meta.dungeon.left[id] };
  }

  function sweep(s, id, diff, now) {
    now = now == null ? Date.now() : now;
    const check = canSweep(s, id, diff, now);
    if (!check.ok) return check;
    consume(s, id, now);
    const rewards = grantReward(s, id, diff, Math.random);
    XY.Meta.record(s, 'dungeon', 1, now);
    XY.State.save();
    return { ok: true, rewards, left: s.meta.dungeon.left[id] };
  }

  function list(s, now) {
    now = now == null ? Date.now() : now;
    XY.Meta.tick(s, now);
    return ORDER.map(id => {
      const d = DUNGEONS[id];
      const unlocked = XY.Meta.unlocked(s, d.unlock);
      return {
        ...d, unlocked, left: leftOf(s, id, now),
        diffs: d.diffs.map((df, i) => ({
          ...df, index: i, cleared: isCleared(s, id, i), reward: rewardLabel(id, i)
        }))
      };
    });
  }

  return {
    DUNGEONS, ORDER, DIFF_NAMES, get, stage, battleOpts, rewardLabel, baseDps, baseDamage,
    lockedBy, leftOf, isCleared, canEnter, canSweep, finish, sweep, list, grantReward
  };
})();
