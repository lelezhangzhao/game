// 时间域回归：05:00 日界/周界、tick 幂等与日常/周常重置、离线收益与会员 cap、战斗步长 clamp/倍速循环、checkpoint 恢复、双模式自动续关（无 autoNext 开关）语义
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 图字（glyphs.js）加载后 #screen 内文字被 .gx 块包裹：断言前还原 .sr-only 原文（架构 §2.10）
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });

// 固定帧时钟 + 最小 DOM/Field/UI/Settings 桩（与 battle-test.js 同款）
global.performance = { now: () => 0 };
let frame, click, battle, result, checkpoint;
const node = {
  children: [],
  style: { setProperty() {} },
  classList: { toggle() {} },
  querySelector: () => node,
  querySelectorAll: () => Array(3).fill(node),
};
const rootEl = {
  classList: { add() {} },
  querySelector: () => node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => {},
};
global.window = global;
global.document = { getElementById: () => rootEl };
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
const ROOT = path.join(__dirname, '..');
for (const file of ['data', 'meta', 'state', 'glyphs', 'battle']) {
  const name = path.join(ROOT, 'demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };
const match = (str, re, msg) => { checks++; assert.match(str, re, msg); };
// dungeon.left（HEAD 为 { garden, forge } 对象，并行工作区为数字）兼容取数，不弱化断言
const dleft = v => (typeof v === 'number' ? { garden: v, forge: v } : v);

let lastWrite = null;
function newState() {
  lastWrite = null;
  XY.Storage = { read: () => null, write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; } };
  return XY.State.load();
}
XY.portrait = () => '';
XY.Field = { mount() {}, draw: s => { battle = s; }, stop() {}, pick: () => battle.foes.find(e => !e.fake) };
XY.UI = {
  checkpoint(point) { checkpoint = structuredClone(point); },
  end(win, earned, stats) { result = { win, earned, stats }; },
  mode() {},
};
const prefs = { speed: 1 };
const settings = { get: () => prefs, saved: 0, save() { settings.saved++; } };
XY.Settings = settings;
let seed = 15;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const press = dataset => click({ target: { closest: () => ({ dataset }) } });

// ============ 1) 05:00 日界 / 周界前后 1ms ============
const TZ = 8 * 3600e3, RESET = 5 * 3600e3, DAY = 86400e3;
const dayStart = k => k * DAY + RESET - TZ; // dayKey=k 对应的本地 05:00 整
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0); // 2026-12-16 14:00 CST
const dk = XY.Meta.dayKey(BASE);
eq(((dayStart(dk) + TZ) % DAY + DAY) % DAY, RESET, 'dayStart(k) 应落在本地 05:00 整');
eq(XY.Meta.dayKey(dayStart(dk) - 1), dk - 1, '05:00 前 1ms 应归前一自然日');
eq(XY.Meta.dayKey(dayStart(dk)), dk, '05:00 整应归当日');
eq(XY.Meta.dayKey(dayStart(dk) + 1), dk, '05:00 后 1ms 应归当日');
eq(XY.Meta.today(dayStart(dk) - 1), String(dk - 1), 'today 在 05:00 前 1ms 应返回前一日');
eq(XY.Meta.today(dayStart(dk)), String(dk), 'today 在 05:00 整应返回当日');
eq(XY.Meta.dayKey(dayStart(dk) + DAY - 1), dk, '次日 05:00 前 1ms 仍属当日');
eq(XY.Meta.dayKey(dayStart(dk) + DAY), dk + 1, '次日 05:00 整进入下一日');

let kEdge = dk;
while (XY.Meta.weekKey(dayStart(kEdge)) === XY.Meta.weekKey(dayStart(kEdge) - 1)) kEdge++;
const weekAt = XY.Meta.weekKey(dayStart(kEdge));
const weekBefore = XY.Meta.weekKey(dayStart(kEdge) - 1);
eq(Number(weekAt.slice(1)), Number(weekBefore.slice(1)) + 1, '周界两侧周序号应 +1');
eq(XY.Meta.weekKey(dayStart(kEdge) + 1), weekAt, '周界后 1ms 应属新周');
eq(XY.Meta.weekKey(dayStart(kEdge) - 1), weekBefore, '周界前 1ms 仍属旧周');
eq(XY.Meta.weekKey(dayStart(kEdge + 7)), 'W' + (Number(weekAt.slice(1)) + 1), '7 天后应进入下一周');

// ============ 2) tick 幂等 + 日常/周常重置 ============
{
  const s = newState();
  s.cleared[9] = true;
  let d0 = dk;
  while (XY.Meta.weekKey(dayStart(d0 + 1)) !== XY.Meta.weekKey(dayStart(d0))) d0++; // d0 与 d0+1 同周
  const T0 = dayStart(d0) + 12 * 3600e3; // 当日 12:00 本地
  const T1 = dayStart(d0 + 1) + 1;      // 次日 05:00:00.001
  eq(XY.Meta.boot(s, T0), true, '首次 boot 应记录登录');
  eq(XY.Meta.boot(s, T0), false, '同日重复 boot 不应重复记录登录');
  eq(s.meta.activity.counts.login, 1, '登录活跃次数应为 1');
  eq(s.meta.activity.pts, 10, '登录应计 10 活跃');
  eq(s.meta.activity.date, String(d0), 'activity.date 应为当日 dayKey');
  eq(s.meta.offline.at, T0, '首次 boot 应把 offline.at 初始化为 now');
  eq(s.meta.week.id, XY.Meta.weekKey(T0), 'week.id 应初始化为当前周');

  XY.Meta.record(s, 'stage', 2, T0);
  XY.Meta.record(s, 'dungeon', 3, T0);
  eq(s.meta.activity.pts, 85, '登录 10 + 主线 30 + 副本 45 = 85 活跃');
  eq(s.meta.activity.counts.stage, 2);
  eq(s.meta.activity.counts.dungeon, 3);
  eq(s.meta.week.tasks.clear15, 2, '周常主线任务应累计 2 次');
  eq(s.meta.week.tasks.dungeon6, 3, '周常副本任务应累计 3 次');

  const snap = JSON.stringify(s.meta);
  XY.Meta.tick(s, T0);
  XY.Meta.tick(s, T0);
  eq(JSON.stringify(s.meta), snap, '同日重复 tick 应幂等（meta 不变）');

  eq(s.meta.dungeon.dailyDate, String(d0), 'dungeon.dailyDate 应初始化为当日');
  eq(dleft(s.meta.dungeon.left).garden, 2, '日常副本次数首次初始化为每日 2 次');
  eq(dleft(s.meta.dungeon.left).forge, 2, '日常副本次数首次初始化为每日 2 次');

  // 跨日：日常重置、周常保留、副本次数回落递增并封顶
  XY.Meta.tick(s, T1);
  eq(s.meta.activity.date, String(d0 + 1), '跨日后 activity.date 应更新');
  eq(s.meta.activity.pts, 0, '跨日后活跃度应清零');
  eq(JSON.stringify(s.meta.activity.counts), '{}', '跨日后日常计数应清空');
  eq(s.meta.activity.claimed.length, 0, '跨日后日常宝箱领取记录应清空');
  eq(s.meta.week.id, XY.Meta.weekKey(T0), '跨日但未跨周时 week.id 不变');
  eq(s.meta.week.tasks.clear15, 2, '跨日但未跨周时周常任务进度保留');
  eq(s.meta.week.tasks.dungeon6, 3, '跨日但未跨周时周常任务进度保留');
  eq(s.meta.dungeon.dailyDate, String(d0 + 1), '跨日后 dungeon.dailyDate 应更新');
  eq(dleft(s.meta.dungeon.left).garden, 4, '次日副本次数 = min(4, 2+2) = 4');
  eq(dleft(s.meta.dungeon.left).forge, 4, '次日副本次数 = min(4, 2+2) = 4');

  const T2 = dayStart(d0 + 2) + 1;
  XY.Meta.tick(s, T2);
  eq(dleft(s.meta.dungeon.left).garden, 4, '第三日副本次数应封顶 base*2 = 4');
  eq(dleft(s.meta.dungeon.left).forge, 4, '第三日副本次数应封顶 base*2 = 4');

  // 新的一天再次登录 + 同日 tick 幂等
  eq(XY.Meta.boot(s, T1), true, '新的一天 boot 应重新记录登录');
  eq(s.meta.activity.counts.login, 1, '新的一天登录计数为 1');
  eq(s.meta.activity.pts, 10, '新的一天登录应计 10 活跃');
  const snap2 = JSON.stringify(s.meta);
  XY.Meta.tick(s, T1);
  XY.Meta.tick(s, T1 + 1000);
  eq(JSON.stringify(s.meta), snap2, '新的一天同日重复 tick 应幂等');

  // 跨周：周常重置
  let kw2 = d0 + 1;
  while (XY.Meta.weekKey(dayStart(kw2 + 1)) === XY.Meta.weekKey(dayStart(kw2))) kw2++;
  const Tweek = dayStart(kw2 + 1) + 1;
  ok(XY.Meta.weekKey(Tweek) !== XY.Meta.weekKey(T0), 'Tweek 应跨入新的一周');
  XY.Meta.tick(s, Tweek);
  eq(s.meta.week.id, XY.Meta.weekKey(Tweek), '跨周后 week.id 应更新');
  eq(s.meta.week.pts, 0, '跨周后周活跃度应清零');
  eq(JSON.stringify(s.meta.week.tasks), '{}', '跨周后周常任务进度应清空');
  eq(s.meta.week.claimed.length, 0, '跨周后周常领取记录应清空');
  eq(s.meta.activity.date, String(kw2 + 1), '跨周同时跨日，activity.date 应同步');
  eq(s.meta.activity.pts, 0, '跨周同时跨日，活跃度归零');
}

// ============ 3) 离线收益：8h 前后 incense、cap 8/12/16、过期回落、领取重置与重复 ============
{
  const s = newState();
  s.cleared[3] = true;
  s.maxStage = 10;
  const T = BASE;
  eq(XY.Meta.offlineCap(s, T), 8, '默认离线上限 8h');
  eq(XY.Meta.offlineInfo(s, T).unlocked, true, '通关第 3 难应解锁离线收益');

  s.meta.offline.at = T - (8 * 3600e3 - 1);
  let info = XY.Meta.offlineInfo(s, T);
  eq(info.incense, 0, '离线 8h 前 1ms 不应给香火');
  ok(info.hours < 8 && info.hours > 7.999, 'hours 应约 7.9999997（实得 ' + info.hours + '）');
  eq(info.rate, 50 + 15 * 10, '离线银两速率应为 50 + 15*maxStage');
  eq(info.silver, 1599, '离线 8h 前 1ms 应得 1599 银两（floor）');
  eq(info.silver, Math.floor(info.hours * info.rate), 'silver 应为 floor(hours*rate)');
  eq(info.ready, true, '有银两即可领取');

  s.meta.offline.at = T - 8 * 3600e3;
  info = XY.Meta.offlineInfo(s, T);
  eq(info.incense, 1, '离线满 8h 应给 1 香火');
  eq(info.hours, 8, '离线 8h 应累计 8h');
  eq(info.silver, 1600, '离线 8h 应得 1600 银两');
  s.meta.offline.at = T - 20 * 3600e3;
  info = XY.Meta.offlineInfo(s, T);
  eq(info.hours, 8, '默认离线上限 8h 封顶');
  eq(info.silver, 1600, '封顶后银两仍为 1600');

  // 月卡 +4h
  s.meta.membership.monthlyUntil = T + DAY;
  eq(XY.Meta.monthlyActive(s, T), true, '未到期月卡应生效');
  eq(XY.Meta.offlineCap(s, T), 12, '月卡离线上限 12h');
  info = XY.Meta.offlineInfo(s, T);
  eq(info.hours, 12, '月卡离线时长封顶 12h');
  eq(info.silver, 12 * 200, '月卡 12h 应得 2400 银两');

  // 月卡 + 终身 +4h
  s.meta.membership.lifetime = true;
  eq(XY.Meta.offlineCap(s, T), 16, '月卡+终身离线上限 16h');
  info = XY.Meta.offlineInfo(s, T);
  eq(info.hours, 16, '月卡+终身离线时长封顶 16h');
  eq(info.silver, 16 * 200, '16h 应得 3200 银两');

  // 月卡到期（= now 不算生效）回落
  s.meta.membership.monthlyUntil = T;
  eq(XY.Meta.monthlyActive(s, T), false, '月卡到期时刻（=now）应失效');
  eq(XY.Meta.offlineCap(s, T), 12, '月卡过期后回落到 8+4=12h');
  info = XY.Meta.offlineInfo(s, T);
  eq(info.hours, 12, '月卡过期后按 12h 封顶');
  s.meta.membership.monthlyUntil = T - 1;
  eq(XY.Meta.monthlyActive(s, T), false, '月卡过期后应失效');
  s.meta.membership.lifetime = false;
  eq(XY.Meta.offlineCap(s, T), 8, '取消终身卡后回落到 8h');
  info = XY.Meta.offlineInfo(s, T);
  eq(info.hours, 8, '取消终身卡后按 8h 封顶');

  // 会员权益下的日常副本次数 = 3
  const sm = newState();
  sm.meta.membership.monthlyUntil = T + 2 * DAY;
  XY.Meta.tick(sm, T);
  eq(dleft(sm.meta.dungeon.left).garden, 3, '月卡每日副本次数应为 3');
  eq(dleft(sm.meta.dungeon.left).forge, 3, '月卡每日副本次数应为 3');
  XY.Meta.tick(sm, T + DAY);
  eq(dleft(sm.meta.dungeon.left).garden, 6, '月卡次日副本次数 = min(6, 3+3) = 6');

  // 领取：货币增加、offline.at 重置、写档、重复领取失败、1h 后可再领
  // （重新 load 一次，保证 lastWrite 捕获的是本段状态）
  const sc = newState();
  sc.cleared[3] = true;
  sc.maxStage = 10;
  sc.meta.offline.at = T - 8 * 3600e3;
  const silverBefore = sc.silver, incenseBefore = sc.incense;
  const r = XY.Meta.claimOffline(sc, T);
  eq(r.ok, true, '满 8h 应可领取离线收益');
  eq(r.silver, 1600, '领取银两应为 1600');
  eq(r.incense, 1, '领取香火应为 1');
  eq(r.hours, 8, '领取时长应为 8h');
  eq(sc.silver, silverBefore + 1600, '领取后银两应增加');
  eq(sc.incense, incenseBefore + 1, '领取后香火应增加');
  eq(sc.meta.offline.at, T, '领取后 offline.at 应重置为 now');
  eq(lastWrite && lastWrite.meta.offline.at, T, '领取后应写入存档（offline.at 已重置）');
  eq(sc.meta.activity.counts.offline, 1, '领取离线收益应记入日常活跃');
  const r2 = XY.Meta.claimOffline(sc, T);
  eq(r2.ok, false, '立即重复领取应失败');
  match(r2.msg || '', /累积/, '重复领取应提示离线收益还在累积中');
  const r3 = XY.Meta.claimOffline(sc, T + 3600e3);
  eq(r3.ok, true, '离线 1h 后应可再次领取');
  eq(r3.silver, 200, '1h 离线应得 200 银两');
  eq(r3.incense, 0, '1h 离线不给香火');

  const locked = newState();
  const r4 = XY.Meta.claimOffline(locked, T);
  eq(r4.ok, false, '未通关第 3 难不可领取离线收益');
  match(r4.msg || '', /通关第3难/, '未解锁应提示通关第 3 难解锁');
}

// ============ 4) 战斗步长 clamp 与倍速循环 ============
{
  newState(); // fresh：第 1 难、Lv.1、单唐僧
  result = null; checkpoint = null;
  prefs.speed = 1; settings.saved = 0;
  XY.Battle.start(XY.STAGES[0], null, '锋矢', true);
  eq(battle.speed, 1, '初始倍速应取设置 ×1');
  frame(100);
  ok(Math.abs(battle.t - 0.1) < 1e-9, 'frame(100) 应推进 0.1s（实得 ' + battle.t + '）');
  frame(5100);
  ok(Math.abs(battle.t - 0.4) < 1e-9, 'Δ5s 应被 clamp min(.3,Δ) 到 0.3s（实得 ' + battle.t + '）');
  frame(5120);
  ok(Math.abs(battle.t - 0.4) < 1e-9, 'Δt<1/30 帧不推进且不更新 last（实得 ' + battle.t + '）');

  press({ do: 'speed' });
  eq(battle.speed, 2, '倍速 ×1→×2');
  eq(prefs.speed, 2, '切换倍速应写回设置');
  eq(settings.saved, 1, '切换倍速应保存设置');
  frame(5320);
  ok(Math.abs(battle.t - 0.84) < 1e-9, '×2 倍速 0.22s → +0.44（实得 ' + battle.t + '）');

  press({ do: 'speed' });
  eq(battle.speed, 3, '倍速 ×2→×3');
  eq(prefs.speed, 3);
  frame(5420);
  ok(Math.abs(battle.t - 1.14) < 1e-9, '×3 倍速 0.1s → +0.3（实得 ' + battle.t + '）');

  press({ do: 'speed' });
  eq(battle.speed, 1, '倍速 ×3→×1 循环');
  eq(prefs.speed, 1);
  eq(settings.saved, 3, '每次切换倍速都应保存设置');
  frame(6420);
  ok(Math.abs(battle.t - 1.44) < 1e-9, 'Δ1s 应被 clamp 到 0.3s（实得 ' + battle.t + '）');

  // 暂停期间不推进；resume 将 last 重置为 performance.now()（桩为 0）
  const frameFn = frame;
  press({ do: 'pause' });
  eq(battle.paused, true, '点暂停应进入暂停态');
  ok(frame === null, '暂停应取消动画帧');
  const tPaused = battle.t;
  frameFn(9000);
  eq(battle.t, tPaused, '暂停期间帧不应推进');
  press({ do: 'resume' });
  eq(battle.paused, false, '点继续应退出暂停态');
  frame(10);
  ok(Math.abs(battle.t - tPaused) < 1e-9, 'resume 后 last 重置为 now=0，frame(10) 不推进');
  frame(60);
  ok(Math.abs(battle.t - (tPaused + 0.06)) < 1e-9, 'resume 后从 0 起算，frame(60) 推进 0.06s（实得 ' + (battle.t - tPaused) + '）');
  XY.Battle.stop();
  eq(XY.Battle.isBattling(), false, 'stop 后 isBattling 为 false');

  // 倍速跨战斗持久化 + 非法设置回退
  prefs.speed = 3;
  result = null; checkpoint = null;
  XY.Battle.start(XY.STAGES[0], null, '锋矢', false);
  eq(battle.speed, 3, '新战斗应沿用设置中的 ×3 倍速');
  press({ do: 'speed' });
  eq(battle.speed, 1, '×3 再切应回到 ×1');
  eq(prefs.speed, 1);
  XY.Battle.stop();
  prefs.speed = 9;
  result = null; checkpoint = null;
  XY.Battle.start(XY.STAGES[0], null, '锋矢', false);
  eq(battle.speed, 1, '非法倍速设置应回退 ×1');
  XY.Battle.stop();
}

// ============ 5) checkpoint 恢复不重置进度 ============
{
  newState();
  result = null; checkpoint = null; prefs.speed = 1;
  XY.Battle.start(XY.STAGES[0], null, '锋矢', true);
  let clock = 0;
  for (let i = 0; !result && i < 4000 && !(checkpoint && checkpoint.wave === 2); i++) frame(clock += 300);
  ok(checkpoint && checkpoint.wave === 2, '应推进到第 2 段并写入 checkpoint');
  eq(checkpoint.stageId, 1, 'checkpoint 应记录关卡 id');
  ok(checkpoint.earned > 0, 'checkpoint 应携带本场已获银两');
  ok(Object.values(checkpoint.stats.forms).some(f => f.time > 0), 'checkpoint 应携带本场统计');
  const cp = JSON.parse(JSON.stringify(checkpoint));
  eq(cp.formation, checkpoint.formation, 'checkpoint 应记录当前阵形');
  const savedHp = cp.team.tang.hp;
  ok(savedHp > 0 && savedHp <= XY.State.heroStats('tang').hp, 'checkpoint 应记录唐僧当前血量');

  // 半血断点 + 改阵形 + 自定义 earned：恢复时以断点为准，不重置进度
  const cpHp = Math.max(1, Math.round(savedHp * 0.5));
  cp.team.tang.hp = cpHp;
  cp.formation = '雁行';
  cp.earned = 777;
  XY.Battle.start(XY.STAGES[0], cp, '锥形', true);
  eq(battle.wave, 2, '断点恢复应回到第 2 段');
  eq(battle.earned, 777, '断点恢复应保留 earned');
  eq(battle.form, '雁行', '断点 formation 应优先于入参阵形');
  eq(battle.stats.forms['锋矢'].time, cp.stats.forms['锋矢'].time, '断点恢复应保留本场统计');
  const tang = battle.team.find(h => h.id === 'tang');
  eq(tang.hp, cpHp, '断点恢复应保留唐僧血量（不重置满血）');
  ok(checkpoint && checkpoint.wave === 2, 'begin 应重新写入 wave=2 的 checkpoint');
  eq(checkpoint.team.tang.hp, cpHp, '新 checkpoint 应保留恢复后的血量');
  eq(checkpoint.earned, 777, '新 checkpoint 应保留 earned');
  eq(checkpoint.formation, '雁行', '新 checkpoint 应保留断点阵形');

  const wavesSeen = new Set([battle.wave]);
  let clock2 = 0;
  for (let i = 0; !result && i < 4000; i++) {
    frame(clock2 += 300);
    if (checkpoint) wavesSeen.add(checkpoint.wave);
  }
  ok(result && result.win, '半血断点恢复后应能通关第 1 难');
  assert.deepEqual([...wavesSeen].sort(), [2, 3], '恢复后应从第 2 段推进到第 3 段，不重置回第 1 段');
  checks++;
  XY.Battle.stop();
}

// ============ 6) 双模式自动续关（无 autoNext 开关）与 checkpoint 语义（加载真实 ui.js） ============
{
  const screenStub = {
    className: '', innerHTML: '', scrollTop: 0, onclick: null,
    querySelector: () => null, replaceChildren() {},
  };
  const toastStub = { textContent: '', hidden: true };
  global.document = { getElementById: id => id === 'toast' ? toastStub : screenStub };
  global.setTimeout = () => 1;
  global.clearTimeout = () => {};
  global.navigator = { vibrate: () => true, userAgent: 'time-test', clipboard: { writeText: async () => {} } };
  const uiName = path.join(ROOT, 'demo/js/ui.js');
  vm.runInThisContext(fs.readFileSync(uiName, 'utf8'), { filename: uiName });

  const prefs2 = { auto: true, formation: '锋矢', sound: false, vibrate: false };
  const settings2 = { get: () => prefs2, saved: 0, save() { settings2.saved++; } };
  XY.Settings = settings2;
  const starts = [], awake = [];
  let stops = 0;
  XY.Battle = { start(...args) { starts.push(args); }, stop() { stops++; }, isBattling: () => false };
  XY.Native = { keepAwake(v) { awake.push(v); } };
  const makeStats = () => ({
    switches: 0, matched: 0,
    forms: {
      锋矢: { time: 10, damage: 100, kills: 10, saved: 0 },
      雁行: { time: 0, damage: 0, kills: 0, saved: 0 },
      龟甲: { time: 0, damage: 0, kills: 0, saved: 0 },
      锥形: { time: 0, damage: 0, kills: 0, saved: 0 },
    },
  });

  // 6.1 我的页不再有自动续关开关：仅 4 个开关（auto/music/sound/vibrate）可翻转并保存
  XY.UI.profile();
  const profHtml = ungx(screenStub.innerHTML);
  ok(!profHtml.includes('自动续关'), '我的页不应再展示自动续关开关');
  ok(!profHtml.includes('data-do="toggle:autoNext"'), '我的页不应再有 toggle:autoNext 按钮');
  ok(!('autoNext' in prefs2), '设置对象不应再有 autoNext');
  ok(profHtml.includes('>自动<'), 'auto 默认开，按钮文案应为“自动”');
  const toggles = ['auto', 'music', 'sound', 'vibrate'];
  for (const k of toggles) ok(profHtml.includes('data-do="toggle:' + k + '"'), '我的页应有 toggle:' + k + ' 按钮');
  eq((profHtml.match(/data-do="toggle:/g) || []).length, 4, '我的页应恰有 4 个开关（data-do="toggle:..."）');
  let savedCount = 0;
  for (const k of toggles) {
    const before = prefs2[k];
    screenStub.onclick({ target: { closest: () => ({ dataset: { do: 'toggle:' + k } }) } });
    savedCount++;
    eq(prefs2[k], !before, '点击 toggle:' + k + ' 应翻转 prefs.' + k);
    eq(settings2.saved, savedCount, '翻转 toggle:' + k + ' 应保存设置');
  }

  const prepStage28 = () => {
    lastWrite = null;
    XY.Storage = { read: () => null, write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; } };
    const s = XY.State.load();
    for (let id = 1; id <= 27; id++) s.cleared[id] = true;
    s.stage = 28;
    s.maxStage = 28;
    return s;
  };
  const run28 = () => ({
    kind: 'main', id: 28, formation: '锋矢',
    point: { wave: 3, team: {}, earned: 500, formation: '锋矢', stats: makeStats() },
    failed: false, freeUsed: false, earned: 500, stats: makeStats(),
  });

  // 6.2 checkpoint 写入 run.point 并同步 run.formation
  {
    const s = prepStage28();
    s.run = run28();
    XY.UI.checkpoint({
      stageId: 28, wave: 2, team: { tang: { hp: 100, cd: [0, 0, 0], uses: {} } },
      earned: 123, formation: '雁行', stats: makeStats(),
    });
    eq(s.run.point.wave, 2, 'UI.checkpoint 应写入 run.point');
    eq(s.run.point.earned, 123, 'UI.checkpoint 应保存 earned');
    eq(s.run.formation, '雁行', 'UI.checkpoint 应同步 run.formation');
    eq(lastWrite && lastWrite.run && lastWrite.run.point && lastWrite.run.point.wave, 2, 'UI.checkpoint 应写档');
  }

  // 6.3 farm（选关/重玩）通关：自动重打同一关 28（即使已渡），升至 Lv.16 并写档保 mode
  {
    prefs2.auto = true;
    prefs2.formation = '锋矢';
    const s = prepStage28();
    s.cleared[28] = true;
    s.stage = 29;
    s.maxStage = 29;
    s.level = 15;
    s.exp = 0;
    const run = run28();
    run.mode = 'farm';
    s.run = run;
    starts.length = 0; awake.length = 0; toastStub.textContent = '';
    XY.UI.end(true, 500, makeStats());
    eq(starts.length, 1, 'farm 通关应自动重打第 28 难');
    eq(starts[0][0].id, 28, 'farm 自动重打应仍为第 28 难');
    eq(starts[0][1], null, 'farm 自动重打不带旧断点');
    eq(starts[0][2], '锋矢', 'farm 自动重打应沿用当前设置阵形');
    eq(starts[0][3], true, 'farm 自动重打应沿用 auto 托管设置');
    ok(s.run && s.run.id === 28 && s.run.mode === 'farm' && s.run.point === null && s.run.failed === false && s.run.freeUsed === false, 'farm 重打应把 run 设为同关并保留 mode');
    eq(s.cleared[28], true, 'farm 结算应保持第 28 难已渡');
    eq(s.stage, 29, 'farm 重打不应推进当前难（仍为 29）');
    eq(s.level, 16, '重游 28 应升至 Lv.16');
    eq(s.exp, 225, '从 Lv.15 exp 0 起重游 28 经验余 225');
    ok(s.silver >= 320 + 500, '结算银两应至少 +500');
    eq(lastWrite && lastWrite.run && lastWrite.run.id, 28, 'farm 重打应写档');
    eq(lastWrite && lastWrite.run && lastWrite.run.mode, 'farm', 'farm 重打写档应保留 mode');
    eq(screenStub.className, 'battle', 'farm 重打应直接进入战斗页');
    match(toastStub.textContent, /自动重打 第二十八难 西梁女国/, 'farm 重打应提示自动重打同一关');
    ok(awake.includes(true), 'farm 重打应保持设备常亮');
  }

  // 6.4 主线首通（无 autoNext 开关，默认始终自动）：通关后自动进入下一难并写档
  {
    prefs2.formation = '锋矢';
    prefs2.auto = true;
    const s = prepStage28();
    s.run = run28();
    starts.length = 0; awake.length = 0; toastStub.textContent = '';
    XY.UI.end(true, 500, makeStats());
    eq(starts.length, 1, '主线首通应自动开下一场战斗');
    eq(starts[0][0].id, 29, '自动续关应进入第 29 难');
    eq(starts[0][1], null, '自动续关新战斗不带旧断点');
    eq(starts[0][2], '锋矢', '自动续关应沿用当前设置阵形');
    eq(starts[0][3], true, '自动续关应沿用 auto 托管设置');
    ok(s.run && s.run.id === 29 && s.run.failed === false && s.run.point === null, '自动续关应把 run 设为下一难');
    ok(!('mode' in s.run), '主线自动续关不应写 mode');
    eq(s.cleared[28], true, '自动续关前应结算第 28 难首通');
    eq(s.stage, 29, '自动续关后当前难为 29');
    eq(lastWrite && lastWrite.run && lastWrite.run.id, 29, '自动续关应写档');
    match(toastStub.textContent, /自动前往 第二十九难/, '自动续关应提示自动前往下一难');
    ok(awake.includes(true), '自动续关应保持设备常亮');
  }

  // 6.5 旧档无 mode 重游 28（视为主线）：自动续关进入 29 且不写 mode
  {
    const s = prepStage28();
    s.cleared[28] = true;
    s.stage = 29;
    s.maxStage = 29;
    s.run = run28();
    starts.length = 0; awake.length = 0; toastStub.textContent = '';
    XY.UI.end(true, 500, makeStats());
    eq(starts.length, 1, '旧档无 mode 重游应视为主线并自动续关');
    eq(starts[0][0].id, 29, '旧档无 mode 重游 28 应自动进入第 29 难');
    ok(s.run && s.run.id === 29 && !('mode' in s.run), '主线自动续关 run 不应写 mode');
    eq(s.cleared[28], true, '重游结算应保持第 28 难已渡');
    eq(s.stage, 29, '当前难应保持 29');
    eq(lastWrite && lastWrite.run && lastWrite.run.id, 29, '自动续关应写档');
    match(toastStub.textContent, /自动前往 第二十九难/, '旧档无 mode 重游应提示自动前往下一难');
    ok(awake.includes(true), '自动续关应保持设备常亮');
  }

  // 6.6 失败撤退结算：返还 50% 已获银两、不记首通、不推进
  {
    const s = prepStage28();
    s.run = run28();
    starts.length = 0;
    XY.UI.end(false, 500, makeStats());
    eq(s.run.failed, true, '失败后 run.failed 应为 true');
    ok(ungx(screenStub.innerHTML).includes('全队倒下'), '失败应进入恢复页');
    ok(ungx(screenStub.innerHTML).includes('香火复活'), '失败恢复页主按钮应为“香火复活”');
    eq(s.cleared[28], undefined, '失败不应标记通关');
    eq(s.stage, 28, '失败不应推进当前难');
    const silverBefore = s.silver;
    screenStub.onclick({ target: { closest: () => ({ dataset: { do: 'leave' } }) } });
    eq(s.run, null, '结算回营应清除 run');
    eq(s.silver, silverBefore + 250, '失败结算应返还 50% 已获银两 (500→250)');
    ok(ungx(screenStub.innerHTML).includes('第二十八难 · 回营'), '失败结算页标题应为“第二十八难 · 回营”');
    ok(ungx(screenStub.innerHTML).includes('再次挑战'), '失败结算主按钮应为“再次挑战”');
    eq(lastWrite && lastWrite.run, null, '失败结算应写档清除 run');
  }
}

console.log(`通过时间域回归：05:00 日界/周界 ±1ms、tick 幂等与日/周重置、离线 8h 前后与 cap 8/12/16 回落、领取重置与重复领取、帧步长 clamp 与倍速循环、checkpoint 恢复不重置、双模式自动续关（无 autoNext 开关：farm 同关重打/主线自动续关/旧档兼容）与失败回营；共 ${checks} 项断言`);
