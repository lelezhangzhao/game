// 存档 v2 / 签到 / 活跃 / 离线 / 会员权益模型 / 副本次数重置 回归
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'meta', 'state']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0); // 2026-12-16 14:00 CST
const DAY = 86400e3;
let lastWrite = null;
function newState() {
  lastWrite = null;
  XY.Storage = { read: () => null, write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; } };
  return XY.State.load();
}

// 1) 旧存档（无 meta）加载迁移到 schema v2，并保留原有进度/银两。
lastWrite = null;
XY.Storage = {
  read: () => ({ stage: 3, maxStage: 3, silver: 999, cleared: { 1: true, 2: true }, keys: [], incense: 2 }),
  write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; }
};
let s = XY.State.load();
assert.equal(s.silver, 999, '旧存档银两应保留');
assert.equal(s.cleared[2], true, '旧存档通关进度应保留');
assert.equal(s.stage, 3, '旧存档当前难应保留');
assert.equal(s.meta.v, 2, '应补齐 meta schema v2');
assert.equal(s.meta.sign.day, 1);
assert.equal(s.meta.membership.lifetime, false);
assert.ok(Array.isArray(s.meta.wardrobe.owned) && Array.isArray(s.meta.codex.boss));
assert.equal(XY.Meta.hasProgress(s.meta), false);
s.meta.sign.last = XY.Meta.today(BASE);
assert.equal(XY.Meta.hasProgress(s.meta), true, '签到过应视为有 meta 进度');

// 2) ensure 容错：非法字段修正/钳制/截断。
const bad = XY.Meta.ensure({
  v: 1, merit: 5, activity: { claimed: 'x' }, gacha: { normalPity: 999, history: Array(80).fill({ tier: 0 }) },
  wardrobe: { owned: 'bad' }, codex: { boss: null }
});
assert.equal(bad.v, 2);
assert.equal(bad.merit, 5);
assert.ok(Array.isArray(bad.activity.claimed));
assert.equal(bad.gacha.normalPity, 59, '保底计数应钳制到 0..59');
assert.equal(bad.gacha.history.length, 50, '记录应截断为 50 条');
assert.ok(Array.isArray(bad.wardrobe.owned));
assert.ok(Array.isArray(bad.codex.boss));

// 3) 签到：解锁门槛 / 7 日循环 / 同日幂等。
s = newState();
assert.equal(XY.Meta.signInfo(s, BASE).unlocked, false);
assert.equal(XY.Meta.sign(s, BASE).ok, false, '未通关第 3 难不可签到');
s.cleared[3] = true;
let r = XY.Meta.sign(s, BASE);
assert.equal(r.ok, true);
assert.equal(r.day, 1);
assert.equal(s.silver, 320 + 1500);
assert.equal(XY.Meta.sign(s, BASE).ok, false, '同日重复签到应失败');
let sSign = newState();
sSign.cleared[3] = true;
for (let i = 1; i <= 7; i++) {
  const rr = XY.Meta.sign(sSign, BASE + (i - 1) * DAY);
  assert.equal(rr.ok, true, `第 ${i} 日签到应成功`);
  assert.equal(rr.day, i);
}
assert.equal(sSign.incense, 3 + 1, '第 7 日应得香火 ×1');
assert.equal(sSign.meta.limitedTickets, 1, '第 7 日应得限定寻宝券 ×1');
assert.equal(sSign.meta.tickets, 3, '第 2/6 日共得寻宝令 ×3');
const wrap = XY.Meta.sign(sSign, BASE + 7 * DAY);
assert.equal(wrap.ok, true);
assert.equal(wrap.day, 1, '第 8 日应回到第 1 日循环');
assert.equal(sSign.meta.sign.day, 2);

// 4) 活跃：行为点数上限 / 每日重置 / 宝箱领取幂等 / 周常任务与周宝箱 / 一键领取。
s = newState();
s.cleared[9] = true;
assert.equal(XY.Meta.boot(s, BASE), true, '首次启动应记录登录活跃');
assert.equal(XY.Meta.boot(s, BASE), false, '同日再次启动不重复记录登录');
XY.Meta.record(s, 'login', 1, BASE);
assert.equal(s.meta.activity.pts, 10, '登录活跃每日上限 1 次');
XY.Meta.record(s, 'stage', 1, BASE);
XY.Meta.record(s, 'stage', 1, BASE);
XY.Meta.record(s, 'stage', 1, BASE);
assert.equal(s.meta.activity.pts, 40, '主线活跃每日上限 2 次');
XY.Meta.record(s, 'dungeon', 6, BASE);
assert.equal(s.meta.activity.counts.dungeon, 4, '副本活跃每日上限 4 次');
assert.equal(s.meta.activity.pts, 100, '每日活跃上限 100');
XY.Meta.record(s, 'gacha', 1, BASE);
assert.equal(s.meta.activity.pts, 100, '超过 100 不再增长');
const silverBefore = s.silver;
assert.equal(XY.Meta.claimChest(s, 100, BASE).ok, true);
assert.equal(s.meta.tickets, 1, '100 活跃宝箱应给寻宝令 ×1');
assert.equal(s.silver, silverBefore + 1500);
assert.equal(XY.Meta.claimChest(s, 100, BASE).ok, false, '宝箱不可重复领取');
assert.equal(XY.Meta.claimChest(s, 30, BASE).ok, true);
assert.equal(XY.Meta.claimChest(s, 60, BASE).ok, true);
XY.Meta.tick(s, BASE + DAY);
assert.equal(s.meta.activity.pts, 0, '次日活跃应清零');
assert.deepEqual(s.meta.activity.counts, {});
assert.deepEqual(s.meta.activity.claimed, []);

// 周常：5 任务各 60 点，共 300 点宝箱。
s = newState();
s.cleared[9] = true;
XY.Meta.record(s, 'dungeon', 6, BASE);
XY.Meta.record(s, 'stage', 15, BASE);
XY.Meta.record(s, 'gacha', 10, BASE);
XY.Meta.record(s, 'enhance', 20, BASE);
XY.Meta.record(s, 'offline', 3, BASE);
let wk = XY.Meta.weekInfo(s, BASE);
assert.ok(wk.tasks.every(t => t.can), '五个周常任务均应达成');
let extra = newState();
extra.cleared[9] = true;
XY.Meta.record(extra, 'dungeon', 6, BASE);
XY.Meta.record(extra, 'stage', 15, BASE);
XY.Meta.record(extra, 'gacha', 10, BASE);
XY.Meta.record(extra, 'enhance', 20, BASE);
XY.Meta.record(extra, 'offline', 3, BASE);
for (const id of ['clear15', 'dungeon6', 'gacha10', 'enhance20', 'offline3']) {
  const cr = XY.Meta.claimTask(extra, id, BASE);
  assert.equal(cr.ok, true, `周常任务 ${id} 应可领取`);
  assert.equal(XY.Meta.claimTask(extra, id, BASE).ok, false, `周常任务 ${id} 不可重复领取`);
}
assert.equal(extra.meta.week.pts, 300);
assert.equal(XY.Meta.claimWeekChest(extra, BASE).ok, true);
assert.equal(extra.meta.limitedTickets, 1, '周活跃 300 应给限定寻宝券');
assert.equal(XY.Meta.claimWeekChest(extra, BASE).ok, false);
assert.equal(extra.meta.essence, 50 + 30, '5 任务灵蕴 10×5 + 周宝箱 30');
XY.Meta.tick(extra, BASE + 7 * DAY);
assert.equal(XY.Meta.weekInfo(extra, BASE + 7 * DAY).pts, 0, '下周周活跃应清零');

// 一键领取：日常宝箱 + 周常任务。
s = newState();
s.cleared[9] = true;
XY.Meta.boot(s, BASE);
XY.Meta.record(s, 'stage', 1, BASE);
XY.Meta.record(s, 'stage', 1, BASE);
XY.Meta.record(s, 'gacha', 10, BASE);
const all = XY.Meta.claimAll(s, BASE);
assert.ok(all.claimed >= 3, '一键领取应至少领到 30/60 宝箱与寻宝 10 次周常');
assert.ok(s.meta.activity.claimed.includes(30));
assert.ok(s.meta.week.claimed.includes('gacha10'));

// 5) 离线收益：公式 / 8h 上限与香火 / 月卡+4h / 终身+4h / 过期回落 / 每日 05:00 重置。
s = newState();
assert.equal(XY.Meta.offlineInfo(s, BASE).unlocked, false);
s.cleared[3] = true;
s.maxStage = 10;
s.meta.offline.at = BASE - 8 * 3600e3;
let off = XY.Meta.offlineInfo(s, BASE);
assert.equal(off.rate, 200, '每小时 = 50 + 15 × 最高难');
assert.equal(off.hours, 8);
assert.equal(off.silver, 1600);
assert.equal(off.incense, 1, '满 8 小时赠香火 ×1');
assert.equal(off.cap, 8);
const offClaim = XY.Meta.claimOffline(s, BASE);
assert.equal(offClaim.ok, true);
assert.equal(s.silver, 320 + 1600);
assert.equal(s.incense, 4);
assert.equal(XY.Meta.claimOffline(s, BASE).ok, false, '领取后立即再领应失败');

let sCap = newState();
sCap.cleared[3] = true;
sCap.maxStage = 1;
sCap.meta.offline.at = BASE - 20 * 3600e3;
let capInfo = XY.Meta.offlineInfo(sCap, BASE);
assert.equal(capInfo.rate, 65);
assert.equal(capInfo.hours, 8, '免费离线收益上限 8 小时');
assert.equal(capInfo.silver, 520);
assert.equal(capInfo.incense, 1);
assert.equal(XY.Meta.offlineCap(sCap, BASE), 8);
sCap.meta.membership.monthlyUntil = BASE + 10 * DAY;
assert.equal(XY.Meta.offlineCap(sCap, BASE), 12, '月卡 +4 小时');
assert.equal(XY.Meta.monthlyActive(sCap, BASE), true);
assert.equal(XY.Meta.offlineInfo(sCap, BASE).hours, 12);
sCap.meta.membership.lifetime = true;
assert.equal(XY.Meta.offlineCap(sCap, BASE), 16, '月卡与终身叠加 +8 小时');
assert.equal(XY.Meta.offlineInfo(sCap, BASE).hours, 16);
sCap.meta.membership.monthlyUntil = BASE - 1;
assert.equal(XY.Meta.monthlyActive(sCap, BASE), false, '过期月卡失效');
assert.equal(XY.Meta.offlineCap(sCap, BASE), 12, '终身仍 +4 小时');
sCap.meta.membership.lifetime = false;
assert.equal(XY.Meta.offlineCap(sCap, BASE), 8, '均过期回落 8 小时');
sCap.meta.offline.at = BASE - 3600e3;
const smallOff = XY.Meta.claimOffline(sCap, BASE);
assert.equal(smallOff.ok, true);
assert.equal(sCap.meta.activity.counts.offline, 1, '领取离线收益计入每日活跃');

// 6) 副本次数：初始 2 次 / 未用累积至 2 天（4 次）/ 月卡 3 次上限 6。
s = newState();
s.cleared[9] = true;
s.cleared[27] = true;
XY.Meta.tick(s, BASE);
assert.equal(s.meta.dungeon.left.garden, 2);
assert.equal(s.meta.dungeon.left.forge, 2);
s.meta.dungeon.left.garden = 0;
XY.Meta.tick(s, BASE + DAY);
assert.equal(s.meta.dungeon.left.garden, 2, '用完次日恢复 2 次');
assert.equal(s.meta.dungeon.left.forge, 4, '未用次数累积至 4 次');
XY.Meta.tick(s, BASE + 2 * DAY);
assert.equal(s.meta.dungeon.left.garden, 4);
assert.equal(s.meta.dungeon.left.forge, 4, '累积上限为 2 天');
s.meta.membership.monthlyUntil = BASE + 10 * DAY;
s.meta.dungeon.left.garden = 0;
XY.Meta.tick(s, BASE + 3 * DAY);
assert.equal(s.meta.dungeon.left.garden, 3, '月卡每日 3 次');
assert.equal(XY.Meta.dailyRuns(s, BASE + 3 * DAY), 3);
s.meta.dungeon.left.garden = 6;
XY.Meta.tick(s, BASE + 4 * DAY);
assert.equal(s.meta.dungeon.left.garden, 6, '月卡累积上限 6 次');

// 7) 解锁与红点。
s = newState();
s.cleared[3] = true;
s.meta.offline.at = BASE - 8 * 3600e3;
assert.equal(XY.Meta.unlocked(s, 'sign'), true);
assert.equal(XY.Meta.unlocked(s, 'offline'), true);
assert.equal(XY.Meta.unlocked(s, 'codex'), false);
assert.equal(XY.Meta.hasRedDot(s, BASE), true, '可签到/可领离线应有红点');

console.log('通过 meta 回归（v2 迁移 / 签到 7 日 / 活跃周常 / 离线与权益 / 副本次数重置 / 红点）');
