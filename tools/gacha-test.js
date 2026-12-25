// 普通寻宝回归：概率/解锁/扣费/十连保底灵/60 抽保底神/新手 10 抽/重复转灵蕴/兑换/记录截断
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'fashion', 'meta', 'state', 'gacha']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0);
const DAY = 86400e3;
function newState(unlocked) {
  XY.Storage = { read: () => null, write: () => true };
  const s = XY.State.load();
  if (unlocked !== false) s.cleared[9] = true;
  return s;
}
function seqRng(values, tail = 0.1) {
  let i = 0;
  return () => (i < values.length ? values[i++] : tail);
}

// 0) 费用与概率表。
assert.equal(XY.Gacha.costOf(1, 'ticket'), 1);
assert.equal(XY.Gacha.costOf(10, 'ticket'), 9, '十连寻宝令 9 折');
assert.equal(XY.Gacha.costOf(1, 'silver'), 1500);
assert.equal(XY.Gacha.costOf(10, 'silver'), 13500, '十连银两 9 折');
assert.equal(XY.Gacha.NORMAL.pityMax, 60);
assert.equal(XY.Gacha.NORMAL.pityTen, 2);
assert.equal(XY.Gacha.pickTier(0.1), 0);
assert.equal(XY.Gacha.pickTier(0.6), 1);
assert.equal(XY.Gacha.pickTier(0.9), 2);
assert.equal(XY.Gacha.pickTier(0.98), 3);
assert.equal(XY.Gacha.pickTier(0.999), 4);

// 1) 未解锁 / 余额不足：失败不改变任何状态。
let s = newState(false);
s.meta.tickets = 5;
let before = JSON.stringify(s.meta);
let r = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(r.ok, false);
assert.match(r.msg, /解锁|第9难/);
assert.equal(JSON.stringify(s.meta), before, '未解锁失败不应改变状态');

s = newState();
s.meta.tickets = 0;
s.silver = 0;
before = JSON.stringify(s.meta);
r = XY.Gacha.pull(s, 10, 'ticket', BASE);
assert.equal(r.ok, false);
assert.match(r.msg, /寻宝令不足/);
assert.equal(s.silver, 0);
assert.equal(s.meta.tickets, 0);
assert.equal(JSON.stringify(s.meta), before, '余额不足失败不应改变状态');
assert.equal(XY.Gacha.pull(s, 1, 'gold', BASE).ok, false, '未知货币应拒绝');
assert.equal(XY.Gacha.pull(s, 5, 'ticket', BASE).ok, false, '非单抽/十连应拒绝');

// 2) 十连 9 折扣费 + 十连保底灵。
s = newState();
s.meta.tickets = 20;
XY.Gacha.setRng(seqRng([], 0.1));
r = XY.Gacha.pull(s, 10, 'ticket', BASE);
assert.equal(r.ok, true);
assert.equal(r.cost, 9);
assert.equal(s.meta.tickets, 11, '十连扣 9 寻宝令');
assert.equal(r.results.length, 10);
assert.equal(r.results[9].tier, 2, '十连无灵品时第 10 抽应保底灵品');
assert.ok(r.results.slice(0, 9).every(x => x.tier < 2));
assert.equal(s.meta.gacha.newbieGot, true);
assert.equal(s.meta.gacha.history.length, 10);
assert.equal(s.meta.activity.counts.gacha, 5, '日常活跃寻宝每日上限 5 次');

s.silver = 20000;
const silverBefore = s.silver;
XY.Gacha.setRng(() => 0.6); // 良/灵品，不返银两，便于精确验证扣费
r = XY.Gacha.pull(s, 10, 'silver', BASE);
assert.equal(r.ok, true);
assert.equal(r.cost, 13500);
assert.equal(s.silver, silverBefore - 13500, '十连银两扣 13500');
XY.Gacha.resetRng();

// 3) 新手前 10 抽必出灵品（单抽第 10 抽提升）。
s = newState();
s.meta.tickets = 20;
XY.Gacha.setRng(seqRng([], 0.1));
for (let i = 1; i <= 9; i++) {
  const pr = XY.Gacha.pull(s, 1, 'ticket', BASE);
  assert.equal(pr.ok, true);
  assert.equal(pr.results[0].tier, 0, `新手第 ${i} 抽自然为凡品`);
}
const tenth = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(tenth.results[0].tier, 2, '新手第 10 抽必出灵品以上');
assert.equal(s.meta.gacha.newbieGot, true);
assert.equal(s.meta.tickets, 10);

// 4) 60 抽神品保底：第 59 抽不触发，第 60 抽强制神品并清零。
s = newState();
s.meta.tickets = 5;
s.meta.gacha.newbieGot = true;
s.meta.gacha.normalPity = 58;
XY.Gacha.setRng(seqRng([], 0.1));
let p58 = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(p58.results[0].tier, 0);
assert.equal(s.meta.gacha.normalPity, 59);
let p59 = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(p59.results[0].tier, 4, '累计第 60 抽必出神品');
assert.equal(s.meta.gacha.normalPity, 0, '出神品后保底清零');
assert.equal(s.meta.gacha.history[0].tier, 4);

// 5) 仙品未拥有优先发永久时装；已拥有则重复转灵蕴 60。
s = newState();
s.meta.tickets = 10;
s.meta.gacha.newbieGot = true;
XY.Gacha.setRng(seqRng([0.98, 0.1, 0.0], 0.1));
r = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(r.ok, true);
assert.equal(r.results[0].tier, 3);
assert.equal(r.results[0].type, 'fashion', '仙品未拥有时应发永久时装');
assert.equal(s.meta.wardrobe.owned.length, 1);
const ownedId = s.meta.wardrobe.owned[0];
assert.equal(XY.Fashion.item(ownedId).rarity, '仙');

// 把全部仙品人物时装拥有后再抽仙品，应转灵蕴 ×60。
XY.Fashion.byRarity('仙', true).forEach(it => XY.Fashion.grant(s, it.id, true));
const essenceBefore = s.meta.essence;
XY.Gacha.setRng(seqRng([0.98, 0.1, 0.0], 0.1));
r = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(r.results[0].tier, 3);
assert.equal(r.results[0].type, 'duplicate');
assert.equal(s.meta.essence, essenceBefore + 60, '重复仙品应转灵蕴 60');

// 6) 神品已拥有全部外观时，重复转灵蕴 150。
XY.Fashion.byRarity('神', false).forEach(it => XY.Fashion.grant(s, it.id, true));
const essenceBeforeGod = s.meta.essence;
XY.Gacha.setRng(seqRng([0.999, 0.0], 0.1));
r = XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(r.results[0].tier, 4);
assert.equal(r.results[0].type, 'duplicate');
assert.equal(s.meta.essence, essenceBeforeGod + 150, '重复神品应转灵蕴 150');

// 7) 记录截断 50 条。
s = newState();
s.meta.tickets = 100;
s.meta.gacha.newbieGot = true;
XY.Gacha.setRng(seqRng([], 0.1));
for (let i = 0; i < 56; i++) XY.Gacha.pull(s, 1, 'ticket', BASE);
assert.equal(s.meta.gacha.history.length, 50, '寻宝记录最多保留 50 条');
assert.equal(XY.Gacha.history(s, 12).length, 12);

// 8) 灵蕴兑换：余额不足失败，成功后扣灵蕴并拥有，重复兑换失败。
s = newState();
assert.equal(XY.Gacha.redeem(s, 'tang_changan', BASE).ok, false);
s.meta.essence = 300;
r = XY.Gacha.redeem(s, 'tang_changan', BASE);
assert.equal(r.ok, true);
assert.equal(s.meta.essence, 0);
assert.equal(XY.Fashion.isOwned(s, 'tang_changan'), true);
assert.equal(XY.Gacha.redeem(s, 'tang_changan', BASE).ok, false, '已拥有不可重复兑换');
assert.equal(XY.Gacha.redeem(s, 'tang_jinlan', BASE).ok, false, '默认时装不可兑换');

// 9) 功德商店：扣功德发奖，每周寻宝令限 3 次，跨周重置。
s = newState();
assert.equal(XY.Gacha.shopBuy(s, 'charm5', BASE).ok, false);
s.meta.merit = 2000;
const charm5Before = s.charms[5] || 0;
r = XY.Gacha.shopBuy(s, 'charm5', BASE);
assert.equal(r.ok, true);
assert.equal(s.charms[5], charm5Before + 1);
assert.equal(s.meta.merit, 1960);
for (let i = 0; i < 3; i++) assert.equal(XY.Gacha.shopBuy(s, 'ticket', BASE).ok, true);
assert.equal(s.meta.tickets, 3);
let limit = XY.Gacha.shopBuy(s, 'ticket', BASE);
assert.equal(limit.ok, false);
assert.match(limit.msg, /上限|限/);
assert.equal(XY.Gacha.shopBuy(s, 'ticket', BASE + 7 * DAY).ok, true, '下周应重置限购');

// 仙市银两商品：按实际最高通关定价，日限购与寻宝令周限购相互独立。
s = newState(false);
assert.equal(XY.Gacha.shopBuy(s, 'silver5', BASE).ok, false);
s.cleared[9] = true;
s.cleared[18] = true;
const cost = (200 + XY.STAGES[17].lv * 100) * 5;
s.silver = cost - 1;
assert.equal(XY.Gacha.shopBuy(s, 'silver5', BASE).ok, false);
assert.equal(s.silver, cost - 1);
s.silver = cost * 6;
const marketCharmCount = s.charms[5] || 0;
for (let i=0; i<2; i++) assert.equal(XY.Gacha.shopBuy(s, 'silver5', BASE).ok, true);
assert.equal(XY.Gacha.shopBuy(s, 'silver5', BASE).ok, false);
assert.equal(s.silver, cost * 4);
assert.equal(s.charms[5], marketCharmCount + 2);
assert.equal(XY.Gacha.shopBuy(s, 'silver10', BASE).ok, true);
assert.equal(XY.Gacha.shopBuy(s, 'silver10', BASE).ok, false);
assert.equal(XY.Gacha.shopBuy(s, 'silver5', BASE + DAY).ok, true);
assert.equal(s.silver, cost);

console.log('通过寻宝回归（概率 / 扣费 / 十连保底灵 / 60 抽保底神 / 新手 10 抽 / 重复转灵蕴 / 记录截断 / 兑换商店）');
