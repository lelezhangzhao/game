// 日常副本回归：解锁 / 三档难度 / 次数累积与重置 / 通关扣次发奖 / 首通后扫荡 / 失败不扣次数
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'meta', 'state', 'dungeon']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0);
const DAY = 86400e3;
function newState(stage9 = true, stage27 = true) {
  XY.Storage = { read: () => null, write: () => true };
  const s = XY.State.load();
  if (stage9) s.cleared[9] = true;
  if (stage27) s.cleared[27] = true;
  return s;
}

// 0) 合成关卡与战斗参数。
const stage = XY.Dungeon.stage('garden', 0);
assert.equal(stage.id, 0, '副本关卡 id 固定 0 以避开主线机制');
assert.equal(stage.dungeon, 'garden');
assert.equal(stage.diff, 0);
assert.equal(stage.lv, 8);
assert.deepEqual(stage.counts, [14, 14, 10]);
assert.equal(XY.Dungeon.stage('forge', 2).lv, 48);
assert.equal(XY.Dungeon.stage('nope', 0), null);
assert.equal(XY.Dungeon.stage('garden', 3), null);
const opts = XY.Dungeon.battleOpts('garden', 1);
assert.equal(opts.dungeon, true);
assert.equal(opts.bg, 2);
assert.equal(opts.bossHpFactor, 60);
assert.equal(opts.dps, Math.round(XY.Dungeon.baseDps(16) * XY.Dungeon.DUNGEONS.garden.diffs[1].scale));
assert.equal(XY.Dungeon.baseDamage(27), 60 + (27 - 6) * 6, '副本伤害应保持分段公式');
assert.ok(opts.damage > 0);
assert.deepEqual(opts.waveNames, XY.Dungeon.DUNGEONS.garden.waveNames);
for (const id of XY.Dungeon.ORDER) assert.equal(XY.Dungeon.DUNGEONS[id].waveNames.length, 3, '三段战斗每段都要有波次名，避免第 3 段拼出 undefined');
assert.equal(XY.Dungeon.battleOpts('forge', 0).bg, 5);
assert.equal(XY.Dungeon.battleOpts('nope', 0).dungeon, undefined);

// 1) 解锁条件：人参果园需通 9 难，炼器坊需通 27 难。
let s = newState(false, false);
assert.equal(XY.Dungeon.lockedBy(s, 'garden'), true);
let chk = XY.Dungeon.canEnter(s, 'garden', 0, BASE);
assert.equal(chk.ok, false);
assert.match(chk.msg, /第9难/);
assert.equal(XY.Dungeon.lockedBy(s, 'forge'), true);
let list = XY.Dungeon.list(s, BASE);
assert.equal(list.length, 2);
assert.equal(list[0].unlocked, false);
assert.equal(list[1].unlocked, false);

s.cleared[9] = true;
assert.equal(XY.Dungeon.lockedBy(s, 'garden'), false);
assert.equal(XY.Dungeon.lockedBy(s, 'forge'), true);
list = XY.Dungeon.list(s, BASE);
assert.equal(list[0].unlocked, true);
assert.equal(list[0].left, 2, '初始每日 2 次');
assert.equal(list[1].unlocked, false);
assert.equal(XY.Dungeon.canEnter(s, 'garden', 0, BASE).ok, true);
assert.equal(XY.Dungeon.canEnter(s, 'garden', 9, BASE).ok, false);
assert.equal(XY.Dungeon.canEnter(s, 'nope', 0, BASE).ok, false);
assert.equal(XY.Dungeon.canSweep(s, 'garden', 0, BASE).ok, false, '未首通不可扫荡');

// 2) 奖励发放：银两 / 强化符概率 / 炼器坊强化符 + 功德。
s = newState();
XY.Meta.tick(s, BASE);
let before = s.silver;
let rw = XY.Dungeon.grantReward(s, 'garden', 0, () => 0.99);
assert.equal(s.silver, before + 4000);
assert.deepEqual(rw, ['银两 +4000', '经验 +200']);
assert.ok(s.level > 1, '副本通关应获得经验升级');
before = s.silver;
rw = XY.Dungeon.grantReward(s, 'garden', 2, () => 0.0);
assert.equal(s.silver, before + 15000);
assert.ok(rw.some(x => /强化符 5%/.test(x)), '命中概率时应掉强化符');
assert.ok(rw.includes('经验 +800'));
const c5 = s.charms[5] || 0;
const meritBefore = s.meta.merit;
rw = XY.Dungeon.grantReward(s, 'forge', 0, () => 0);
assert.equal(s.charms[5], c5 + 2, '炼器坊凡难度必掉 2 张强化符');
assert.equal(s.meta.merit, meritBefore + 40);
assert.ok(rw.includes('功德 +40'));
assert.ok(rw.includes('经验 +300'));

// 3) 通关：首通标志 / 扣次数 / 记录活跃 / 失败不扣次数。
s = newState();
XY.Meta.tick(s, BASE);
assert.equal(XY.Dungeon.finish(s, 'garden', 0, false, BASE).ok, false);
assert.equal(XY.Dungeon.leftOf(s, 'garden', BASE), 2, '失败不扣次数');
const sBefore = s.silver;
let res = XY.Dungeon.finish(s, 'garden', 0, true, BASE);
assert.equal(res.ok, true);
assert.equal(res.first, true, '首次通关标记');
assert.equal(res.left, 1, '通关扣 1 次');
assert.equal(XY.Dungeon.leftOf(s, 'garden', BASE), 1);
assert.equal(XY.Dungeon.isCleared(s, 'garden', 0), true);
assert.ok(s.silver >= sBefore + 4000);
assert.equal(s.meta.activity.counts.dungeon, 1, '通关计入日常活跃');
res = XY.Dungeon.finish(s, 'garden', 0, true, BASE);
assert.equal(res.ok, true);
assert.equal(res.first, false, '再次通关不再是首通');
assert.equal(res.left, 0, '次数用尽为 0');
res = XY.Dungeon.finish(s, 'garden', 0, true, BASE);
assert.equal(res.ok, false, '次数不足不可通关');
assert.match(res.msg, /次数/);
assert.equal(XY.Dungeon.canEnter(s, 'garden', 0, BASE).ok, false);

// 4) 扫荡：首通后可用，消耗次数发奖；未首通难度不可扫荡。
s = newState();
XY.Meta.tick(s, BASE);
assert.equal(XY.Dungeon.canSweep(s, 'forge', 0, BASE).ok, false);
const forgeRes = XY.Dungeon.finish(s, 'forge', 0, true, BASE);
assert.equal(forgeRes.ok, true);
assert.equal(forgeRes.first, true);
assert.equal(XY.Dungeon.leftOf(s, 'forge', BASE), 1);
const merit1 = s.meta.merit;
const charmsBefore = Object.values(s.charms).reduce((a, b) => a + b, 0);
const sw = XY.Dungeon.sweep(s, 'forge', 0, BASE);
assert.equal(sw.ok, true);
assert.equal(sw.left, 0, '扫荡扣 1 次');
assert.equal(s.meta.merit, merit1 + 40, '扫荡照常发功德');
const charmsAfter = Object.values(s.charms).reduce((a, b) => a + b, 0);
assert.equal(charmsAfter, charmsBefore + 2, '扫荡照常掉 2 张强化符');
assert.ok(sw.rewards.includes('功德 +40'));
assert.ok(sw.rewards.includes('经验 +300'), '扫荡照常发经验');
assert.equal(XY.Dungeon.sweep(s, 'forge', 0, BASE).ok, false, '次数用完不可扫荡');
const noClear = XY.Dungeon.sweep(s, 'forge', 1, BASE);
assert.equal(noClear.ok, false);
assert.match(noClear.msg, /首通|首次通关|次数/);

// 5) 次数按天累积（最多 2 天 / 4 次）与月度权益上限。
s = newState();
XY.Meta.tick(s, BASE);
s.meta.dungeon.left.forge = 0;
XY.Meta.tick(s, BASE + DAY);
assert.equal(XY.Dungeon.leftOf(s, 'forge', BASE + DAY), 2, '次日恢复 2 次');
s.meta.dungeon.left.forge = 2;
XY.Meta.tick(s, BASE + 2 * DAY);
assert.equal(XY.Dungeon.leftOf(s, 'forge', BASE + 2 * DAY), 4, '未用累积到 4 次');
s.meta.dungeon.left.forge = 4;
XY.Meta.tick(s, BASE + 3 * DAY);
assert.equal(XY.Dungeon.leftOf(s, 'forge', BASE + 3 * DAY), 4, '不超过 2 天上限');

// 6) 列表接口字段完整。
s = newState();
list = XY.Dungeon.list(s, BASE);
for (const d of list) {
  assert.equal(d.unlocked, true);
  assert.equal(d.diffs.length, 3);
  d.diffs.forEach((df, i) => {
    assert.equal(df.index, i);
    assert.equal(typeof df.cleared, 'boolean');
    assert.ok(df.reward.length > 0);
  });
}
assert.ok(list[0].diffs[0].reward.includes('4000'));
assert.ok(list[1].diffs[2].reward.includes('140'));

console.log('通过副本回归（解锁 / 三档合成 / 次数累积重置 / 通关扣次发奖 / 经验发放 / 首通扫荡 / 失败不扣次）');
