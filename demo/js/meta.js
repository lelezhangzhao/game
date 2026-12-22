/* 客栈留存：货币 / 签到 / 活跃 / 离线 / 图鉴 / 会员权益模型（存档 schema v2） */
XY.Meta = (function () {
  const TZ = 8 * 3600e3, RESET = 5 * 3600e3, DAY = 86400e3;
  const FEATURES = {
    sign: 3, offline: 3,
    dungeon_garden: 9, gacha: 9, codex: 9, activity: 9,
    dungeon_forge: 27, fashion: 27
  };
  const NAMES = { merit: '功德', jade: '仙玉', essence: '灵蕴', tickets: '寻宝令', limitedTickets: '限定寻宝券' };
  const ACTIONS = {
    login:    { name: '每日登录', pts: 10, cap: 1 },
    offline:  { name: '领取离线收益', pts: 5, cap: 1 },
    stage:    { name: '推进主线（胜/负均计）', pts: 15, cap: 2 },
    dungeon:  { name: '完成日常副本', pts: 15, cap: 4 },
    enhance:  { name: '强化装备', pts: 10, cap: 5 },
    gacha:    { name: '寻宝', pts: 10, cap: 5 }
  };
  const CHESTS = [
    { id: 30, pts: 30, reward: { silver: 800, exp: 100, charms: { 10: 1 } }, label: '银两 800 + 强化符 10%×1 + 经验 100' },
    { id: 60, pts: 60, reward: { merit: 60, exp: 200, charms: { 20: 1 } }, label: '功德 60 + 强化符 20%×1 + 经验 200' },
    { id: 100, pts: 100, reward: { silver: 1500, merit: 80, tickets: 1, exp: 300 }, label: '银两 1500 + 功德 80 + 寻宝令×1 + 经验 300' }
  ];
  const SIGN_DAYS = [
    { silver: 1500, exp: 100, label: '银两 ×1500 + 经验 100' },
    { tickets: 1, exp: 120, label: '寻宝令 ×1 + 经验 120' },
    { charms: { 10: 2 }, exp: 150, label: '强化符 10% ×2 + 经验 150' },
    { merit: 100, exp: 200, label: '功德 ×100 + 经验 200' },
    { essence: 20, exp: 250, label: '灵蕴 ×20 + 经验 250' },
    { tickets: 2, exp: 300, label: '寻宝令 ×2 + 经验 300' },
    { incense: 1, limitedTickets: 1, exp: 400, label: '香火 ×1 + 限定寻宝券 ×1 + 经验 400' }
  ];
  const WEEKLY = [
    { id: 'clear15', key: 'stage', name: '通关主线 15 次', goal: 15, pts: 60, reward: { essence: 10, exp: 100 } },
    { id: 'dungeon6', key: 'dungeon', name: '完成日常副本 6 次', goal: 6, pts: 60, reward: { essence: 10, silver: 500, exp: 100 } },
    { id: 'gacha10', key: 'gacha', name: '寻宝 10 次', goal: 10, pts: 60, reward: { essence: 10, exp: 100 } },
    { id: 'enhance20', key: 'enhance', name: '强化装备 20 次', goal: 20, pts: 60, reward: { essence: 10, exp: 100 } },
    { id: 'offline3', key: 'offline', name: '领取离线收益 3 次', goal: 3, pts: 60, reward: { essence: 10, merit: 50, exp: 100 } }
  ];
  const WEEK_CHEST = { pts: 300, reward: { limitedTickets: 1, essence: 30, exp: 300 }, label: '限定寻宝券 ×1 + 灵蕴 ×30 + 经验 300' };
  const CODEX_MILESTONES = [
    { n: 10, reward: { silver: 2000, exp: 200 }, title: '' },
    { n: 25, reward: { essence: 30, exp: 500 }, title: '' },
    { n: 50, reward: { incense: 1, exp: 1000 }, title: '' },
    { n: 75, reward: { essence: 60, exp: 1500 }, title: '' },
    { n: 81, reward: { incense: 2, exp: 2000 }, title: '西行圆满' }
  ];

  function dayKey(now) { return Math.floor((now + TZ - RESET) / DAY); }
  function today(now) { return String(dayKey(now)); }
  function weekKey(now) { return 'W' + Math.floor((dayKey(now) + 3) / 7); }

  function freshMeta() {
    return {
      v: 2, merit: 0, jade: 0, essence: 0, tickets: 0, limitedTickets: 0,
      sign: { day: 1, last: '' },
      activity: { date: '', pts: 0, claimed: [], counts: {} },
      week: { id: '', pts: 0, tasks: {}, claimed: [] },
      offline: { at: 0 },
      dungeon: { dailyDate: '', left: 0, cleared: {}, tierV: 2, weekId: '', weekCleared: {}, ladderBest: 0, ladderClaimed: [], ngRound: 1, ngCleared: {} },
      gacha: { normalPity: 0, limitedPity: 0, limitedSeason: '', guaranteed: '', history: [], normalPulls: 0, newbieGot: false, meritWeek: { id: '', ticket: 0 } },
      wardrobe: { owned: [], equipped: { tang: '', wukong: '', bajie: '', sha: '', mount: '', pet: '', trail: '', frame: '', title: '' }, titles: [], frames: [], trial: null },
      codex: { boss: [], seen: [], achievements: [], claimed: [] },
      membership: { monthlyUntil: 0, lifetime: false, pass: { season: '', level: 0, exp: 0, paid: false } }
    };
  }

  /* 日常副本存档迁移：旧 garden/forge 键映射为 daily 0..11，left 对象合并为单一数字；tierV=2 后仅做归一（幂等） */
  function migrateDungeon(m) {
    if (!m || typeof m !== 'object') return null;
    const d = m.dungeon;
    if (!d || typeof d !== 'object') return null;
    const LEGACY = {
      'garden:0': 'daily:0', 'garden:1': 'daily:1', 'garden:2': 'daily:2',
      'forge:0': 'daily:2', 'forge:1': 'daily:3', 'forge:2': 'daily:4'
    };
    const keep = k => /^daily:(\d|1[01])$/.test(k);
    const old = (d.cleared && typeof d.cleared === 'object') ? d.cleared : {};
    if (d.tierV !== 2) {
      const c = {};
      Object.keys(old).forEach(k => {
        if (!old[k]) return;
        if (keep(k)) { c[k] = true; return; }
        const nk = LEGACY[k];
        if (nk) c[nk] = true;
      });
      d.cleared = c;
      if (d.left && typeof d.left === 'object') {
        const g = Number.isFinite(Number(d.left.garden)) ? Number(d.left.garden) : 0;
        const f = Number.isFinite(Number(d.left.forge)) ? Number(d.left.forge) : 0;
        d.left = Math.max(g, f);
      } else d.left = Number.isFinite(Number(d.left)) ? Math.max(0, Math.floor(Number(d.left))) : 0;
      d.tierV = 2;
      return d;
    }
    const c2 = {};
    Object.keys(old).forEach(k => { if (old[k] && keep(k)) c2[k] = true; });
    d.cleared = c2;
    d.left = Number.isFinite(Number(d.left)) ? Math.max(0, Math.floor(Number(d.left))) : 0;
    return d;
  }

  function arr(x) { return Array.isArray(x) ? x : []; }
  function ensure(raw) {
    const d = freshMeta();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    const m = Object.assign(d, raw);
    ['sign', 'activity', 'week', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex', 'membership'].forEach(k => {
      m[k] = Object.assign({}, d[k], raw[k] && typeof raw[k] === 'object' ? raw[k] : {});
    });
    m.activity.claimed = arr(m.activity.claimed);
    m.activity.counts = Object.assign({}, m.activity.counts || {});
    m.week.claimed = arr(m.week.claimed);
    m.week.tasks = Object.assign({}, m.week.tasks || {});
    m.dungeon.cleared = Object.assign({}, m.dungeon.cleared || {});
    m.dungeon.weekCleared = Object.assign({}, m.dungeon.weekCleared || {});
    m.dungeon.ladderClaimed = arr(m.dungeon.ladderClaimed);
    m.dungeon.ngCleared = Object.assign({}, m.dungeon.ngCleared || {});
    /* 旧档无 tierV：保留缺失标记给 migrateDungeon 判定，避免被 freshMeta 默认值顶掉；left 保留原对象给迁移合并 */
    if (raw.dungeon && typeof raw.dungeon === 'object' && raw.dungeon.tierV == null) m.dungeon.tierV = raw.dungeon.tierV;
    migrateDungeon(m);
    m.gacha.history = arr(m.gacha.history).slice(0, 50);
    m.gacha.meritWeek = Object.assign({ id: '', ticket: 0 }, m.gacha.meritWeek || {});
    m.gacha.normalPity = Math.max(0, Math.min(59, Math.floor(m.gacha.normalPity) || 0));
    m.gacha.normalPulls = Math.max(0, Math.floor(m.gacha.normalPulls) || 0);
    m.wardrobe.owned = arr(m.wardrobe.owned);
    m.wardrobe.equipped = Object.assign({}, d.wardrobe.equipped, m.wardrobe.equipped || {});
    m.wardrobe.titles = arr(m.wardrobe.titles);
    m.wardrobe.frames = arr(m.wardrobe.frames);
    m.codex.boss = arr(m.codex.boss);
    m.codex.seen = arr(m.codex.seen);
    m.codex.achievements = arr(m.codex.achievements);
    m.codex.claimed = arr(m.codex.claimed);
    m.membership.pass = Object.assign({}, d.membership.pass, raw.membership && raw.membership.pass ? raw.membership.pass : {});
    m.membership.monthlyUntil = Math.max(0, Number(m.membership.monthlyUntil) || 0);
    m.membership.lifetime = !!m.membership.lifetime;
    m.v = 2;
    return m;
  }

  function save() { return XY.State && XY.State.save ? XY.State.save() : false; }

  function unlocked(s, feature) {
    const need = typeof feature === 'number' ? feature : FEATURES[feature];
    if (need == null) return true;
    return !!(s && s.cleared && s.cleared[need]);
  }
  function unlockNeed(feature) { return FEATURES[feature]; }

  function hasProgress(m) {
    if (!m) return false;
    if ((m.merit || 0) + (m.jade || 0) + (m.essence || 0) + (m.tickets || 0) + (m.limitedTickets || 0) > 0) return true;
    if (m.sign && m.sign.last) return true;
    if (m.gacha && m.gacha.history.length) return true;
    if (m.codex && (m.codex.boss.length || m.codex.seen.length)) return true;
    if (m.wardrobe && m.wardrobe.owned.length) return true;
    if (m.dungeon && Object.keys(m.dungeon.cleared || {}).length) return true;
    if (m.membership && (m.membership.lifetime || m.membership.monthlyUntil > 0)) return true;
    return false;
  }

  /* ---------- 时间与重置 ---------- */
  function dailyRuns(s, now) { return 2 + (monthlyActive(s, now) ? 1 : 0); }

  function tick(s, now) {
    if (!s || !s.meta) return;
    now = now == null ? Date.now() : now;
    const m = s.meta;
    const day = today(now), wk = weekKey(now);
    if (!m.sign) m.sign = freshMeta().sign;
    if (!m.activity) m.activity = freshMeta().activity;
    if (!m.week) m.week = freshMeta().week;
    if (!m.dungeon) m.dungeon = freshMeta().dungeon;
    migrateDungeon(m);
    if (m.activity.date !== day) m.activity = { date: day, pts: 0, claimed: [], counts: {} };
    if (m.week.id !== wk) m.week = { id: wk, pts: 0, tasks: {}, claimed: [] };
    if (m.dungeon.dailyDate !== day) {
      const base = dailyRuns(s, now);
      if (!m.dungeon.dailyDate) m.dungeon.left = base;
      else {
        const cur = Number.isFinite(m.dungeon.left) ? m.dungeon.left : base;
        m.dungeon.left = Math.min(base * 2, cur + base);
      }
      m.dungeon.dailyDate = day;
    }
    if (!Number.isFinite(m.dungeon.left)) m.dungeon.left = dailyRuns(s, now);
  }

  /* ---------- 奖励发放 ---------- */
  function grant(s, r) {
    const out = [];
    if (!r) return out;
    if (r.silver) { s.silver = (s.silver || 0) + r.silver; out.push('银两 +' + r.silver); }
    if (r.incense) { s.incense = (s.incense || 0) + r.incense; out.push('香火 +' + r.incense); }
    ['merit', 'jade', 'essence', 'tickets', 'limitedTickets'].forEach(k => {
      if (r[k]) { s.meta[k] = (s.meta[k] || 0) + r[k]; out.push(NAMES[k] + ' +' + r[k]); }
    });
    if (r.charms) Object.keys(r.charms).forEach(t => {
      s.charms[t] = (s.charms[t] || 0) + r.charms[t];
      out.push('强化符 ' + t + '% ×' + r.charms[t]);
    });
    if (r.title) {
      if (!s.meta.wardrobe.titles.includes(r.title)) s.meta.wardrobe.titles.push(r.title);
      out.push('称号「' + r.title + '」');
    }
    if (r.exp) {
      var up = XY.State && XY.State.addExp ? XY.State.addExp(r.exp, s) : null;
      out.push('经验 +' + r.exp + (up && up.levels ? ' · 升至 Lv.' + s.level : ''));
    }
    return out;
  }

  function record(s, key, n, now) {
    if (!s || !s.meta) return;
    now = now == null ? Date.now() : now;
    n = n == null ? 1 : n;
    tick(s, now);
    const act = ACTIONS[key];
    if (act && n > 0) {
      const cur = s.meta.activity.counts[key] || 0;
      const add = Math.max(0, Math.min(Math.floor(n), act.cap - cur));
      if (add > 0) {
        s.meta.activity.counts[key] = cur + add;
        s.meta.activity.pts = Math.min(100, s.meta.activity.pts + add * act.pts);
      }
    }
    const task = WEEKLY.find(t => t.key === key);
    if (task) {
      const w = s.meta.week;
      w.tasks[task.id] = Math.min(task.goal, (w.tasks[task.id] || 0) + Math.max(0, Math.floor(n)));
    }
  }

  function boot(s, now) {
    if (!s || !s.meta) return false;
    now = now == null ? Date.now() : now;
    tick(s, now);
    if (!s.meta.offline.at) s.meta.offline.at = now;
    const before = s.meta.activity.counts.login || 0;
    record(s, 'login', 1, now);
    return (s.meta.activity.counts.login || 0) !== before;
  }

  /* ---------- 会员权益模型（A/B 批不收费，预留叠加/过期） ---------- */
  function monthlyActive(s, now) {
    now = now == null ? Date.now() : now;
    return !!(s && s.meta && s.meta.membership && s.meta.membership.monthlyUntil > now);
  }
  function lifetime(s) { return !!(s && s.meta && s.meta.membership && s.meta.membership.lifetime); }
  function offlineCap(s, now) {
    return 8 + (monthlyActive(s, now) ? 4 : 0) + (lifetime(s) ? 4 : 0);
  }
  function membershipInfo(s, now) {
    now = now == null ? Date.now() : now;
    return {
      monthly: monthlyActive(s, now), lifetime: lifetime(s), cap: offlineCap(s, now),
      monthlyLeft: Math.max(0, Math.ceil(((s.meta.membership.monthlyUntil || 0) - now) / DAY)),
      pass: s.meta.membership.pass
    };
  }

  /* ---------- 签到 ---------- */
  function signInfo(s, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const sign = s.meta.sign;
    const day = Math.min(7, Math.max(1, Math.floor(sign.day) || 1));
    return {
      day, last: sign.last, unlocked: unlocked(s, 'sign'),
      can: unlocked(s, 'sign') && sign.last !== today(now),
      reward: SIGN_DAYS[day - 1]
    };
  }
  function sign(s, now) {
    now = now == null ? Date.now() : now;
    const info = signInfo(s, now);
    if (!info.unlocked) return { ok: false, msg: '通关第' + FEATURES.sign + '难解锁签到' };
    if (!info.can) return { ok: false, msg: '今日已签到，明日再来' };
    const rewards = grant(s, SIGN_DAYS[info.day - 1]);
    s.meta.sign.last = today(now);
    s.meta.sign.day = info.day % 7 + 1;
    save();
    return { ok: true, day: info.day, rewards };
  }

  /* ---------- 离线收益 ---------- */
  function offlineInfo(s, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const cap = offlineCap(s, now);
    const at = s.meta.offline.at || now;
    const elapsed = Math.max(0, now - at);
    const hours = Math.min(elapsed / 3600e3, cap);
    const rate = 50 + 15 * (s.maxStage || 1);
    const silver = Math.floor(hours * rate);
    const incense = elapsed >= 8 * 3600e3 ? 1 : 0;
    return { unlocked: unlocked(s, 'offline'), cap, rate, elapsed, hours, silver, incense, at, ready: silver > 0 };
  }
  function claimOffline(s, now) {
    now = now == null ? Date.now() : now;
    const info = offlineInfo(s, now);
    if (!info.unlocked) return { ok: false, msg: '通关第' + FEATURES.offline + '难解锁离线收益' };
    if (!info.ready && !info.incense) return { ok: false, msg: '离线收益还在累积中' };
    const rewards = [];
    if (info.silver) { s.silver += info.silver; rewards.push('银两 +' + info.silver); }
    if (info.incense) { s.incense += info.incense; rewards.push('香火 +' + info.incense); }
    s.meta.offline.at = now;
    record(s, 'offline', 1, now);
    save();
    return { ok: true, silver: info.silver, incense: info.incense, hours: info.hours, rewards };
  }

  /* ---------- 日常 / 周常活跃 ---------- */
  function activityInfo(s, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    return {
      date: s.meta.activity.date, pts: s.meta.activity.pts, max: 100,
      counts: s.meta.activity.counts, claimed: s.meta.activity.claimed,
      chests: CHESTS.map(c => ({ ...c, claimed: s.meta.activity.claimed.includes(c.id), can: s.meta.activity.pts >= c.pts && !s.meta.activity.claimed.includes(c.id) }))
    };
  }
  function claimChest(s, id, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const chest = CHESTS.find(c => c.id === id);
    if (!chest) return { ok: false };
    if (s.meta.activity.claimed.includes(chest.id)) return { ok: false, msg: '该宝箱已领取' };
    if (s.meta.activity.pts < chest.pts) return { ok: false, msg: '活跃度不足（需 ' + chest.pts + '）' };
    const rewards = grant(s, chest.reward);
    s.meta.activity.claimed.push(chest.id);
    save();
    return { ok: true, rewards };
  }
  function weekInfo(s, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const w = s.meta.week;
    return {
      id: w.id, pts: w.pts, max: 300, unlocked: true,
      tasks: WEEKLY.map(t => ({
        ...t, cur: Math.min(t.goal, w.tasks[t.id] || 0),
        claimed: w.claimed.includes(t.id),
        can: (w.tasks[t.id] || 0) >= t.goal && !w.claimed.includes(t.id)
      })),
      chest: { ...WEEK_CHEST, claimed: w.claimed.includes('chest'), can: w.pts >= WEEK_CHEST.pts && !w.claimed.includes('chest') }
    };
  }
  function claimTask(s, id, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const task = WEEKLY.find(t => t.id === id);
    if (!task) return { ok: false };
    const w = s.meta.week;
    if (w.claimed.includes(id)) return { ok: false, msg: '该任务已领取' };
    if ((w.tasks[id] || 0) < task.goal) return { ok: false, msg: '任务尚未完成' };
    const rewards = grant(s, task.reward);
    w.claimed.push(id);
    w.pts = Math.min(300, w.pts + task.pts);
    save();
    return { ok: true, rewards, pts: task.pts };
  }
  function claimWeekChest(s, now) {
    now = now == null ? Date.now() : now;
    tick(s, now);
    const w = s.meta.week;
    if (w.claimed.includes('chest')) return { ok: false, msg: '本周宝箱已领取' };
    if (w.pts < WEEK_CHEST.pts) return { ok: false, msg: '周活跃不足（需 ' + WEEK_CHEST.pts + '）' };
    const rewards = grant(s, WEEK_CHEST.reward);
    w.claimed.push('chest');
    save();
    return { ok: true, rewards };
  }
  function claimAll(s, now) {
    now = now == null ? Date.now() : now;
    const out = { rewards: [], claimed: 0 };
    activityInfo(s, now).chests.forEach(c => {
      if (!c.can) return;
      const r = claimChest(s, c.id, now);
      if (r.ok) { out.rewards.push(...r.rewards); out.claimed++; }
    });
    weekInfo(s, now).tasks.forEach(t => {
      if (!t.can) return;
      const r = claimTask(s, t.id, now);
      if (r.ok) { out.rewards.push(...r.rewards); out.claimed++; }
    });
    if (weekInfo(s, now).chest.can) {
      const r = claimWeekChest(s, now);
      if (r.ok) { out.rewards.push(...r.rewards); out.claimed++; }
    }
    return out;
  }

  /* ---------- 图鉴 ---------- */
  function onStageClear(s, stage) {
    if (!s || !s.meta || !stage) return false;
    const arrBoss = s.meta.codex.boss;
    if (arrBoss.includes(stage.id)) return false;
    arrBoss.push(stage.id);
    arrBoss.sort((a, b) => a - b);
    return true;
  }
  function seeStage(s, id) {
    if (!s || !s.meta || !(id >= 1 && id <= XY.STAGES.length)) return false;
    if (s.meta.codex.seen.includes(id)) return false;
    s.meta.codex.seen.push(id);
    return true;
  }
  function codexInfo(s) {
    const c = s.meta.codex;
    return {
      unlocked: unlocked(s, 'codex'), count: c.boss.length, total: XY.STAGES.length,
      milestones: CODEX_MILESTONES.map(m => ({ ...m, claimed: c.claimed.includes(m.n), can: c.boss.length >= m.n && !c.claimed.includes(m.n) }))
    };
  }
  function codexClaim(s, n) {
    const m = CODEX_MILESTONES.find(x => x.n === n);
    if (!m) return { ok: false };
    if (s.meta.codex.claimed.includes(n)) return { ok: false, msg: '该里程碑已领取' };
    if (s.meta.codex.boss.length < n) return { ok: false, msg: '图鉴进度不足（需 ' + n + ' 位）' };
    const rewards = grant(s, m.title ? { ...m.reward, title: m.title } : m.reward);
    s.meta.codex.claimed.push(n);
    save();
    return { ok: true, rewards };
  }
  function stageFlavor(stage) {
    if (!stage) return '';
    const weak = Object.keys(XY.FIVE).find(k => XY.FIVE[k] === stage.elem) || '水';
    return stage.boss + ' · ' + stage.elem + '·怕' + weak + (stage.note ? '　' + stage.note : '');
  }

  function hasRedDot(s, now) {
    if (!s || !s.meta) return false;
    now = now == null ? Date.now() : now;
    tick(s, now);
    if (signInfo(s, now).can) return true;
    const off = offlineInfo(s, now);
    if (off.unlocked && (off.silver >= 100 || (off.incense && off.elapsed >= 8 * 3600e3))) return true;
    if (activityInfo(s, now).chests.some(c => c.can)) return true;
    if (weekInfo(s, now).tasks.some(t => t.can) || weekInfo(s, now).chest.can) return true;
    if (codexInfo(s).milestones.some(m => m.can)) return true;
    return false;
  }

  return {
    FEATURES, NAMES, ACTIONS, CHESTS, SIGN_DAYS, WEEKLY, WEEK_CHEST, CODEX_MILESTONES,
    dayKey, today, weekKey, freshMeta, ensure, migrateDungeon, unlocked, unlockNeed, hasProgress,
    tick, record, boot, grant, save,
    monthlyActive, lifetime, offlineCap, membershipInfo, dailyRuns,
    signInfo, sign,
    offlineInfo, claimOffline,
    activityInfo, claimChest, weekInfo, claimTask, claimWeekChest, claimAll,
    onStageClear, seeStage, codexInfo, codexClaim, stageFlavor, hasRedDot
  };
})();
