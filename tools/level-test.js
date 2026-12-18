// 等级系统回归：120 级曲线 / 存档清洗 / 经验升级与满级 / 属性加成 / 主线与 meta 经验 / 去怒气
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'meta', 'state']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0);
function loadRaw(raw) {
  XY.Storage = { read: () => raw, write: () => true };
  return XY.State.load();
}
const fresh = () => loadRaw(null);

// 1) 等级曲线：最高 120 级，升级经验递增，属性每级 +0.4% 且每 25 级突破 +8%。
assert.equal(XY.LEVEL.max, 120);
assert.equal(XY.LEVEL.need(1), 50);
assert.equal(XY.LEVEL.need(2), 65);
assert.equal(XY.LEVEL.need(120), Math.round(50 + 15 * 119 + 0.35 * 119 * 119));
assert.equal(XY.LEVEL.need(999), XY.LEVEL.need(120), '超过上限应钳制');
assert.equal(XY.LEVEL.mult(1), 1);
assert.equal(XY.LEVEL.mult(20), 1 + 19 * 0.004);
assert.equal(XY.LEVEL.mult(25), 1 + 24 * 0.004);
assert.equal(XY.LEVEL.mult(26), 1 + 25 * 0.004 + 0.08);
assert.equal(XY.LEVEL.mult(51), 1 + 50 * 0.004 + 0.08 * 2);
assert.equal(XY.LEVEL.mult(76), 1 + 75 * 0.004 + 0.08 * 3);
assert.equal(XY.LEVEL.mult(101), 1 + 100 * 0.004 + 0.08 * 4);
assert.equal(XY.LEVEL.mult(120), 1 + 119 * 0.004 + 0.08 * 4);
assert.equal(XY.LEVEL.mult(999), XY.LEVEL.mult(120), '倍率应钳制到满级');
assert.deepEqual(XY.LEVEL.breaks, [26, 51, 76, 101]);
for (let i = 2; i <= 120; i++) assert.ok(XY.LEVEL.need(i) >= XY.LEVEL.need(i - 1), '升级所需经验应单调不减');
assert.equal(XY.LEVEL.clearExp({ lv: 1 }), 168);
assert.equal(XY.LEVEL.repeatExp({ lv: 1 }), 101);
assert.equal(XY.LEVEL.clearExp({ id: 5 }), 280);
assert.equal(XY.LEVEL.clearExp({ lv: 9 }), 392);
// 击杀小怪经验：普通/特殊小怪 1，精英 3，妖王 5；幻影/镜像幻身/经卷不计。
for (const kind of ['normal','armor','resist','assassin','ranged','flying','healer','summoner','hexer','breaker']) {
  assert.equal(XY.LEVEL.killExp({ lv: 1 }, { kind }), 1, kind + ' 击杀经验');
}
assert.equal(XY.LEVEL.killExp({ lv: 1 }, { kind: 'elite' }), 3, '精英击杀经验');
assert.equal(XY.LEVEL.killExp({ lv: 1 }, { kind: 'boss' }), 5, '妖王击杀经验');
for (const foe of [null, undefined, { kind: 'boss', fake: true }, { kind: 'elite', clone: {} }, { kind: 'scroll' }]) {
  assert.equal(XY.LEVEL.killExp({ lv: 1 }, foe), 0, '不计经验的敌人');
}

// 2) 新档与旧存档清洗。
let s = fresh();
assert.equal(s.level, 1);
assert.equal(s.exp, 0);
assert.equal(XY.State.isEmpty(), true, '新档应视为空档');
assert.equal((s = loadRaw({ level: 999, exp: 5000 })).level, 120);
assert.equal(s.exp, 0, '满级后经验归零');
assert.equal(XY.State.isEmpty(), false, '有等级进度的存档不应视为空档');
s = loadRaw({ level: 2, exp: 9999 });
assert.equal(s.level, 2);
assert.equal(s.exp, XY.LEVEL.need(2) - 1, '经验应钳制在升级前');
s = loadRaw({ level: 3, exp: -8 });
assert.equal(s.exp, 0);
s = loadRaw({ level: 'bad', exp: 'bad' });
assert.equal(s.level, 1);
assert.equal(s.exp, 0);
s = loadRaw({ stage: 3, silver: 999 });
assert.equal(s.level, 1, '旧存档默认 1 级');
assert.equal(s.exp, 0);
assert.equal(s.silver, 999);

// 3) expInfo / addExp：升级、多级连升、指定目标、负值、满级丢弃。
s = fresh();
let info = XY.State.expInfo();
assert.deepEqual([info.level, info.exp, info.need, info.pct, info.maxed, info.mult], [1, 0, 50, 0, false, 1]);
assert.deepEqual(XY.State.addExp(49), { raw: 49, gained: 49, levels: 0, level: 1 });
assert.equal(s.exp, 49);
assert.equal(XY.State.expInfo().pct, 49 / 50);
let up = XY.State.addExp(1);
assert.deepEqual([up.gained, up.levels, up.level], [1, 1, 2]);
assert.equal(s.exp, 0);
const need2 = XY.LEVEL.need(2), need3 = XY.LEVEL.need(3);
up = XY.State.addExp(need2 + need3 + 5);
assert.deepEqual([up.gained, up.levels, up.level], [need2 + need3 + 5, 2, 4]);
assert.equal(s.level, 4);
assert.equal(s.exp, 5);
const other = { level: 1, exp: 0 };
up = XY.State.addExp(60, other);
assert.deepEqual([other.level, other.exp, up.gained], [2, 10, 60]);
assert.equal(s.level, 4, '指定目标不应改动全局存档');
up = XY.State.addExp(-100);
assert.deepEqual([up.raw, up.gained, up.levels], [0, 0, 0]);
s = fresh();
s.level = 119;
s.exp = XY.LEVEL.need(119) - 1;
up = XY.State.addExp(XY.LEVEL.need(119) + 100000);
assert.equal(s.level, 120);
assert.equal(s.exp, 0);
assert.equal(up.gained, 1, '升到满级后多余经验丢弃');
assert.equal(up.levels, 1);
assert.equal(XY.State.expInfo().maxed, true);
assert.equal(XY.State.expInfo().pct, 1);
up = XY.State.addExp(500);
assert.deepEqual([up.gained, up.levels, s.level, s.exp], [0, 0, 120, 0], '满级不再累积经验');

// 4) 等级属性倍率与战力公式。
s = fresh();
const lv1 = XY.State.heroStats('tang');
s.level = 60;
const lv60 = XY.State.heroStats('tang');
const m60 = XY.LEVEL.mult(60);
assert.ok(Math.abs(lv60.hp / lv1.hp - m60) < 0.01, '生命应随等级成长');
assert.ok(Math.abs(lv60.atk / lv1.atk - m60) < 0.01, '攻击应随等级成长');
assert.ok(Math.abs(lv60.def / lv1.def - m60) < 0.01, '防御应随等级成长');
assert.ok(Math.abs(lv60.mdef / lv1.mdef - m60) < 0.01, '法防应随等级成长');
s.level = 120;
const lv120 = XY.State.heroStats('tang');
assert.ok(Math.abs(lv120.hp / lv1.hp - 1.796) < 0.01, '满级生命加成约 +79.6%');
assert.equal(XY.power({ hp: 1500, atk: 80, magic: 80, def: 70, mdef: 80, crit: 8, heal: 0 }),
  Math.round(1500 / 10 + 80 * 2 + 80 * 1.2 + 70 * 1.8 + 80 * 1.2 + 8 * 22));
assert.equal(XY.power({ hp: 0, atk: 0, magic: 0, def: 0, mdef: 0, crit: 0, critDmg: 50, heal: 10, spd: 20 }),
  Math.round(50 * 6 + 10 * 6 + 20 * 10));

// 5) 主线首通发经验并升级；重复经验低于首通。
s = fresh();
const gains = XY.State.reward(XY.STAGES[0]);
assert.equal(s.cleared[1], true);
assert.equal(s.level, 3, '首通第 1 难应连升到 Lv.3');
assert.equal(s.exp, 53, '首通 168 经验：50 升 Lv.2、65 升 Lv.3，余 53');
assert.ok(gains.some(g => /经验 \+168/.test(g) && /升至 Lv\.3/.test(g)), '通关奖励应含经验与升级提示');
assert.ok(XY.LEVEL.repeatExp(XY.STAGES[0]) < XY.LEVEL.clearExp(XY.STAGES[0]), '重复通关经验低于首通');

// 6) meta 宝箱发经验并升级。
s = fresh();
XY.Meta.tick(s, BASE);
s.meta.activity.pts = 30;
const ch = XY.Meta.claimChest(s, 30, BASE);
assert.equal(ch.ok, true);
assert.ok(ch.rewards.some(x => x.startsWith('经验 +100') && x.includes('升至 Lv.2')), '活跃宝箱应发经验并提示升级');
assert.equal(s.level, 2);
assert.equal(s.exp, 50, '100 经验：升 1 级余 50');
assert.ok(XY.Meta.CHESTS.every(c => c.label && /经验/.test(c.label)), '宝箱文案应标明经验');

// 7) 去怒气：战斗与界面不残留怒气字段，HUD 改用经验条。
const battleSrc = fs.readFileSync(path.join(__dirname, '../demo/js/battle.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(__dirname, '../demo/js/ui.js'), 'utf8');
const dataSrc = fs.readFileSync(path.join(__dirname, '../demo/js/data.js'), 'utf8');
assert.ok(!/rage/i.test(battleSrc), '战斗逻辑不应残留怒气字段');
assert.ok(!/满怒|怒气/.test(uiSrc + dataSrc), '界面与数据文案不应再有怒气');
assert.ok(/bt-exp/.test(battleSrc), 'HUD 应使用经验条');
assert.ok(XY.HEROES.tang.support.every(sk => sk.cd > 0 || sk.kind === 'x'), '辅助技能应配置冷却');
assert.ok(['tang', 'wukong', 'bajie', 'sha'].every(id => XY.HEROES[id].ult.cd > 0), '所有绝技应配置冷却');
assert.ok(['tang', 'wukong', 'bajie', 'sha'].every(id => !('rage' in XY.HEROES[id])), '角色数据不应再有怒气');

console.log('通过等级系统回归（120 级曲线 / 击杀小怪经验 / 存档清洗 / 经验升级与满级 / 属性加成 / 主线与 meta 经验 / 去怒气）');
