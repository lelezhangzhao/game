// 说书人 · 历练（单副本共享 12 档）回归：
// 档位/分段与旧 id 别名 / §4.3 数值表与战斗锚点 / 等级门槛与入口文案 /
// migrateRun 幂等 / 掉装品质支持集与闸门 / lv≥82 越界修复 / 资源-装备行分离 / 扣次与首通
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'meta', 'state', 'dungeon']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0); // 2026-12-16 14:00 CST

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };
const deep = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };
const match = (str, re, msg) => { checks++; assert.match(str, re, msg); };

const Dn = XY.Dungeon;
const D = Dn.DUNGEONS.daily;
const GEAR_LINE = /^(公共项链|公共戒指|[\u4e00-\u9fff]+) · [凡良灵仙神圣] · /;

function newState(clearedIds, level) {
  XY.Storage = { read: () => null, write: () => true };
  const s = XY.State.load();
  const ids = clearedIds === undefined ? [9, 27] : clearedIds;
  ids.forEach(i => { s.cleared[i] = true; });
  if (level != null) s.level = level;
  return s;
}
// 确定性 rng（LCG），避免依赖 Math.random
function lcg(seed) {
  let x = seed >>> 0;
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}
function supported(t) {
  const out = [];
  t.qWeights.forEach((w, q) => { if (w > 0) out.push(q); });
  return out;
}

// ============ 0) 单副本共享 12 档：常量 / 别名同引用 / 档位与分段（AC-1） ============
eq(Dn.MAX_TIER, 12, 'MAX_TIER 应为 12');
eq(Dn.SEG_COUNT, 3, 'SEG_COUNT 应为 3');
ok(Dn.DUNGEONS.daily === Dn.DUNGEONS.garden, 'garden 应指向同一副本对象');
ok(Dn.DUNGEONS.daily === Dn.DUNGEONS.forge, 'forge 应指向同一副本对象');
deep(Dn.ORDER, ['daily'], 'ORDER 仅 daily');
ok(!('DIFF_NAMES' in Dn), 'DIFF_NAMES 不应再导出');
eq(Dn.get('daily'), D, 'get(daily) 返回副本定义');
eq(Dn.get('garden'), D, 'get(garden) 兼容旧 id');
eq(Dn.get('forge'), D, 'get(forge) 兼容旧 id');
eq(Dn.get('nope'), null, '未知 id 返回 null');
eq(D.id, 'daily', '副本 id 应为 daily');
eq(D.name, '说书人 · 历练');
eq(D.short, '历练');
eq(D.boss, '说书人');
eq(D.unlock, 9);
eq(D.unlockAlt, 27);
deep(D.counts, [12, 12, 8]);
deep(D.waveNames, ['卷中妖', '书中妖', '护卷妖']);
eq(D.waveNames.length, 3, '三段战斗每段都要有波次名，避免第 3 段拼出 undefined');
deep(Dn.ELEMS, ['木', '火', '土', '金', '水']);
deep(Dn.SEG_BG, [2, 5, 2]);
eq(D.diffs.length, 12, '应有 12 档');

for (let i = 0; i < 12; i++) {
  const t = D.diffs[i];
  eq(t.name, '第' + (i + 1) + '档', `档 ${i + 1} 名称`);
  eq(t.lv, 10 * (i + 1), `档 ${i + 1} 门槛 lv = 10N`);
  eq(Dn.segOfTier(i), Math.floor(i / 4), `档 ${i + 1} 分段 = floor(i/4)`);
  eq(Dn.tierIndex(i), i, `tierIndex(${i}) 应返回自身`);
}
eq(Dn.tierIndex(12), -1, 'tierIndex(12) 越界');
eq(Dn.tierIndex(-1), -1);
eq(Dn.tierIndex(1.5), -1, '非整数档位');
eq(Dn.tierIndex('3'), -1, '字符串档位');
eq(Dn.tierIndex(null), -1);
eq(Dn.tierIndex(undefined), -1);
eq(Dn.tierIndex(NaN), -1);
eq(Dn.segOfTier(12), 0, '非法档位 segOfTier 回 0');
eq(Dn.segOfTier(-1), 0, '非法档位 segOfTier 回 0');
deep([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => Dn.segOfTier(i)), [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2], '12 档分段应为 0/1/2 各 4 档');

for (const k of [0, 1, 2]) {
  eq(Dn.legacyTierIndex('garden', k), k, `garden 旧档 ${k} → daily ${k}`);
  eq(Dn.legacyTierIndex('forge', k), k + 2, `forge 旧档 ${k} → daily ${k + 2}`);
}
eq(Dn.legacyTierIndex('garden', 3), -1, 'garden 旧档越界');
eq(Dn.legacyTierIndex('forge', -1), -1, 'forge 旧档负值');
eq(Dn.legacyTierIndex('daily', 0), -1, 'daily 非旧档映射');
eq(Dn.legacyTierIndex('nope', 1), -1, '未知旧副本');

for (const [lv, seg] of [[1, 0], [5, 0], [10, 0], [39, 0], [40, 0], [49, 0], [50, 1], [89, 1], [90, 2], [119, 2], [120, 2]]) {
  eq(Dn.defaultSeg({ level: lv }), seg, `defaultSeg(Lv.${lv}) 应为段 ${seg}`);
}
eq(Dn.defaultSeg({}), 0, '无 level 时默认段 0');

const st0 = Dn.stage('daily', 0);
eq(st0.id, 0, '副本关卡 id 固定 0 以避开主线机制');
eq(st0.name, '说书人 · 历练');
eq(st0.boss, '说书人');
eq(st0.elem, '木');
eq(st0.lv, 10);
eq(st0.volume, 1);
eq(st0.volumeName, '历练');
deep(st0.counts, [12, 12, 8]);
eq(st0.note, D.desc);
eq(st0.dungeon, 'daily');
eq(st0.diff, 0);
eq(st0.reward, Dn.rewardLabel(0));
eq(Dn.stage('garden', 0).lv, 10, 'garden 别名映射到同一 12 档');
eq(Dn.stage('forge', 2).lv, 30, 'forge 旧档 2 → 第 3 档 Lv.30');
eq(Dn.stage('forge', 11).lv, 120, 'alias 也可直接取第 12 档');
eq(Dn.stage('daily', 1).elem, '火', '五行按档位轮换：档 2 → 火');
eq(Dn.stage('daily', 4).elem, '水', '五行按档位轮换：档 5 → 水');
eq(Dn.stage('daily', 5).elem, '木', '五行按档位轮换：档 6 回到 木（ELEMS[idx % 5]）');
eq(Dn.stage('daily', 11).elem, '火', '五行按档位轮换：档 12 → 火（11 % 5 = 1）');
eq(Dn.stage('daily', 12), null);
eq(Dn.stage('daily', -1), null);
eq(Dn.stage('nope', 0), null);

let s = newState();
let list = Dn.list(s, BASE);
eq(list.length, 1, 'list 仅返回 1 个副本');
const d0 = list[0];
eq(d0.id, 'daily');
eq(d0.name, '说书人 · 历练');
eq(d0.unlocked, true);
eq(d0.left, 2, '初始每日 2 次');
eq(d0.diffs.length, 12, 'list().diffs 应有 12 档');
d0.diffs.forEach((df, i) => {
  eq(df.index, i, `list 档 ${i} index`);
  eq(df.seg, Math.floor(i / 4), `list 档 ${i} seg`);
  eq(df.lv, 10 * (i + 1), `list 档 ${i} lv`);
  eq(df.name, '第' + (i + 1) + '档', `list 档 ${i} name`);
  eq(typeof df.cleared, 'boolean', `list 档 ${i} cleared 布尔`);
  eq(typeof df.lvLocked, 'boolean', `list 档 ${i} lvLocked 布尔`);
  eq(df.reward, Dn.rewardLabel(i), `list 档 ${i} reward 应为 rewardLabel`);
});
ok(d0.diffs[0].reward.includes('4000'), '档 1 reward 应含 4000');
ok(d0.diffs[11].reward.includes('80000'), '档 12 reward 应含 80000');

// ============ 1) §4.3 12 档数值表 / 战斗锚点 / 期望品质 / 折银量级（AC-2 · A1 A5 A6） ============
const TABLE = [
  { lv: 10,  scale: 0.76,  dps: 718,  dmg: 63.8,  silver: 4000,  charms: 1,  merit: 10,  exp: 200,  q: [70, 30, 0, 0, 0, 0],   ev: 0.30, silverEv: 84 },
  { lv: 20,  scale: 0.68,  dps: 847,  dmg: 97.9,  silver: 8000,  charms: 1,  merit: 20,  exp: 400,  q: [55, 35, 10, 0, 0, 0],  ev: 0.55, silverEv: 112 },
  { lv: 30,  scale: 0.60,  dps: 927,  dmg: 122.4, silver: 15000, charms: 2,  merit: 40,  exp: 800,  q: [40, 35, 20, 5, 0, 0],  ev: 0.90, silverEv: 160.5 },
  { lv: 40,  scale: 0.54,  dps: 996,  dmg: 142.6, silver: 18000, charms: 3,  merit: 80,  exp: 900,  q: [25, 35, 25, 15, 0, 0], ev: 1.30, silverEv: 221.5 },
  { lv: 50,  scale: 0.50,  dps: 1073, dmg: 162.0, silver: 22000, charms: 4,  merit: 140, exp: 1200, q: [15, 30, 30, 20, 5, 0], ev: 1.70, silverEv: 296 },
  { lv: 60,  scale: 0.46,  dps: 1125, dmg: 176.6, silver: 27000, charms: 5,  merit: 160, exp: 1400, q: [10, 25, 30, 25, 10, 0], ev: 2.00, silverEv: 358.5 },
  { lv: 70,  scale: 0.43,  dps: 1180, dmg: 190.9, silver: 33000, charms: 5,  merit: 180, exp: 1600, q: [5, 20, 30, 30, 15, 0],  ev: 2.30, silverEv: 421 },
  { lv: 80,  scale: 0.41,  dps: 1248, dmg: 206.6, silver: 40000, charms: 6,  merit: 200, exp: 1800, q: [0, 15, 30, 30, 20, 5],  ev: 2.70, silverEv: 531 },
  { lv: 90,  scale: 0.39,  dps: 1305, dmg: 220.0, silver: 48000, charms: 6,  merit: 230, exp: 2000, q: [0, 10, 25, 35, 25, 5],  ev: 2.90, silverEv: 581.5 },
  { lv: 100, scale: 0.375, dps: 1367, dmg: 234.0, silver: 57000, charms: 7,  merit: 260, exp: 2250, q: [0, 5, 20, 35, 30, 10], ev: 3.20, silverEv: 679.5 },
  { lv: 110, scale: 0.36,  dps: 1420, dmg: 246.2, silver: 68000, charms: 8,  merit: 300, exp: 2500, q: [0, 0, 15, 35, 35, 15], ev: 3.50, silverEv: 777.5 },
  { lv: 120, scale: 0.35,  dps: 1486, dmg: 260.4, silver: 80000, charms: 10, merit: 340, exp: 2800, q: [0, 0, 10, 30, 35, 25], ev: 3.75, silverEv: 885 }
];
for (let i = 0; i < 12; i++) {
  const t = D.diffs[i], row = TABLE[i];
  eq(t.lv, row.lv, `档 ${i + 1} lv 与 §4.3 表一致`);
  eq(t.scale, row.scale, `档 ${i + 1} scale 与 §4.3 表一致`);
  eq(t.silver, row.silver, `档 ${i + 1} silver 与 §4.3 表一致`);
  eq(t.charms, row.charms, `档 ${i + 1} charms 与 §4.3 表一致`);
  eq(t.merit, row.merit, `档 ${i + 1} merit 与 §4.3 表一致`);
  eq(t.exp, row.exp, `档 ${i + 1} exp 与 §4.3 表一致`);
  eq(t.qWeights.length, 6, `档 ${i + 1} qWeights 应为 6 项`);
  deep(t.qWeights, row.q, `档 ${i + 1} qWeights 与 §4.3 表一致`);
  eq(t.qWeights.reduce((a, w) => a + w, 0), 100, `档 ${i + 1} ΣqWeights 应为 100`);
  const ev = t.qWeights.reduce((a, w, q) => a + q * w, 0) / 100;
  eq(ev, row.ev, `档 ${i + 1} 期望品质 Σ(q*w)/100 与 §4.3 表一致`);

  const bo = Dn.battleOpts('daily', i);
  eq(bo.dungeon, true, `档 ${i + 1} battleOpts.dungeon`);
  eq(bo.bossHpFactor, 60, `档 ${i + 1} bossHpFactor=60`);
  eq(bo.bg, Dn.SEG_BG[Math.floor(i / 4)], `档 ${i + 1} 背景按段 [2,5,2]`);
  deep(bo.waveNames, D.waveNames, `档 ${i + 1} 波次名`);
  eq(bo.dps, row.dps, `档 ${i + 1} dps 与 §4.3 表锚点一致`);
  eq(bo.damage, row.dmg, `档 ${i + 1} damage 与 §4.3 表锚点一致`);
  eq(bo.dps, Math.round(Dn.baseDps(t.lv) * t.scale), `档 ${i + 1} dps = round(baseDps*scale)`);
  eq(bo.damage, Math.round(Dn.baseDamage(t.lv) * t.scale * 10) / 10, `档 ${i + 1} damage = round(baseDamage*scale*10)/10`);

  // A5 折银量级：E[silver] = Σ w*QUALITY[q].silver/100
  const es = t.qWeights.reduce((a, w, q) => a + w * XY.QUALITY[q].silver, 0) / 100;
  eq(es, row.silverEv, `档 ${i + 1} 期望折银与 A5 量级一致`);
}
eq(TABLE[0].silverEv, 84, 'A5：档 1 期望折银 84');
eq(TABLE[11].silverEv, 885, 'A5：档 12 期望折银 885');
for (let i = 1; i < 12; i++) {
  const a = Dn.battleOpts('daily', i - 1), b = Dn.battleOpts('daily', i);
  ok(b.dps > a.dps, `档 ${i + 1} dps 应严格递增（${a.dps} → ${b.dps}）`);
  ok(b.damage > a.damage, `档 ${i + 1} damage 应严格递增（${a.damage} → ${b.damage}）`);
  ok(D.diffs[i].scale <= D.diffs[i - 1].scale, `档 ${i + 1} scale 不应上升`);
  const ea = TABLE[i - 1].silverEv, eb = TABLE[i].silverEv;
  ok(eb > ea, `档 ${i + 1} 期望折银应递增（${ea} → ${eb}）`);
}
deep(Dn.battleOpts('nope', 0), {}, '未知副本 battleOpts 应为空对象');
deep(Dn.battleOpts('daily', 12), {}, '越界档位 battleOpts 应为空对象');

eq(Dn.rewardLabel(0), '银两 4000 · 强化符×1 · 功德 10 · 经验 200 · 装备', '档 1 rewardLabel');
eq(Dn.rewardLabel(11), '银两 80000 · 强化符×10 · 功德 340 · 经验 2800 · 装备', '档 12 rewardLabel');
eq(Dn.rewardLabel(12), '', '越界档位 rewardLabel 为空串');
eq(Dn.rewardLabel(-1), '', '非法档位 rewardLabel 为空串');

eq(Dn.rollCharmTier(() => 0), 5, 'rollCharmTier 0 → 5%');
eq(Dn.rollCharmTier(() => 0.33), 5, 'rollCharmTier 0.33 → 5%');
eq(Dn.rollCharmTier(() => 0.34), 10, 'rollCharmTier 0.34 → 10%');
eq(Dn.rollCharmTier(() => 0.66), 10, 'rollCharmTier 0.66 → 10%');
eq(Dn.rollCharmTier(() => 0.67), 20, 'rollCharmTier 0.67 → 20%');
eq(Dn.rollCharmTier(() => 0.99), 20, 'rollCharmTier 0.99 → 20%');

// ============ 2) 总入口与等级门槛 / canEnter · canSweep 顺序与文案（AC-3） ============
s = newState([]);
eq(Dn.lockedBy(s), true, '未通 9/27 时总入口锁定');
let chk = Dn.canEnter(s, 'daily', 0, BASE);
eq(chk.ok, false);
eq(chk.msg, '通关第9难解锁历练', '未解锁总入口文案');
eq(Dn.canSweep(s, 'daily', 0, BASE).msg, '通关第9难解锁历练', 'canSweep 同样校验总入口');
eq(Dn.list(s, BASE)[0].unlocked, false, '未解锁时 list.unlocked 应为 false');
s = newState([27]);
eq(Dn.lockedBy(s), false, '仅通 27 难也应解锁（unlockAlt）');
s = newState([9]);
eq(Dn.lockedBy(s), false, '通 9 难解锁');

s = newState();
eq(Dn.canEnter(s, 'nope', 0, BASE).msg, '未知副本');
eq(Dn.canEnter(s, 'daily', 12, BASE).msg, '未知档位');
eq(Dn.canEnter(s, 'daily', -1, BASE).msg, '未知档位');
eq(Dn.canEnter(s, 'daily', 1.5, BASE).msg, '未知档位');
// 顺序：未知 → 总入口 → 等级门槛 → 次数；未解锁总入口优先于档位等级
s = newState([], 120);
eq(Dn.canEnter(s, 'daily', 11, BASE).msg, '通关第9难解锁历练', '总入口校验应先于档位等级');

s = newState([9, 27], 15);
XY.Meta.tick(s, BASE);
eq(Dn.leftOf(s, BASE), 2, '首次日切初始化为每日 2 次');
eq(Dn.tierLocked(s, 0), false, 'Lv.15 ≥ 档 1（Lv.10）应解锁');
eq(Dn.tierLocked(s, 1), true, 'Lv.15 < 档 2（Lv.20）应锁');
eq(Dn.canEnter(s, 'daily', 0, BASE).ok, true, 'Lv.15 档 1 可进入');
chk = Dn.canEnter(s, 'daily', 1, BASE);
eq(chk.ok, false);
match(chk.msg, /Lv\.20 解锁/, '档 2 解锁提示应含 Lv.20');
eq(Dn.tierLocked(s, 12), true, '越界档位视为锁');
eq(Dn.tierLocked(s, -1), true, '负档位视为锁');
eq(Dn.tierLocked(s, 1.5), true, '非整数档位视为锁');
eq(Dn.list(s, BASE)[0].diffs[0].lvLocked, false, 'list 档 1 lvLocked=false');
eq(Dn.list(s, BASE)[0].diffs[1].lvLocked, true, 'list 档 2 lvLocked=true');
eq(Dn.list(s, BASE)[0].diffs[1].cleared, false, 'list 档 2 cleared=false');

s.level = 10;
eq(Dn.tierLocked(s, 0), false, 's.level === lv 视为解锁');
eq(Dn.canEnter(s, 'daily', 0, BASE).ok, true, 'level === lv 可进入');
s.level = 9;
eq(Dn.tierLocked(s, 0), true, 's.level < lv 视为锁');
eq(Dn.canEnter(s, 'daily', 0, BASE).msg, 'Lv.10 解锁');

// 顺序：等级门槛优先于次数
s = newState([9], 15);
XY.Meta.tick(s, BASE);
s.meta.dungeon.left = 0;
chk = Dn.canEnter(s, 'daily', 0, BASE);
eq(chk.ok, false);
eq(chk.msg, '今日次数已用完，明日再来', '次数用尽文案');
eq(Dn.canEnter(s, 'daily', 1, BASE).msg, 'Lv.20 解锁', '等级门槛校验应先于次数');
eq(Dn.canSweep(s, 'daily', 0, BASE).msg, '首次通关后才可扫荡', '未首通时扫荡拒绝先于次数');

// canSweep 顺序与文案
s = newState([9], 15);
XY.Meta.tick(s, BASE);
eq(Dn.canSweep(s, 'nope', 0, BASE).msg, '未知副本');
eq(Dn.canSweep(s, 'daily', 12, BASE).msg, '未知档位');
eq(Dn.canSweep(s, 'daily', 0, BASE).msg, '首次通关后才可扫荡', '未首通不可扫荡');
eq(Dn.canSweep(s, 'daily', 1, BASE).msg, 'Lv.20 解锁', 'canSweep 应先校验等级门槛');
s.meta.dungeon.cleared['daily:0'] = true;
eq(Dn.canSweep(s, 'daily', 0, BASE).ok, true, '已首通 + 有次数 → 可扫荡');
s.meta.dungeon.left = 0;
eq(Dn.canSweep(s, 'daily', 0, BASE).msg, '今日次数已用完', '次数用尽扫荡文案');
s = newState([], 120);
eq(Dn.canSweep(s, 'daily', 0, BASE).msg, '通关第9难解锁历练', 'canSweep 总入口校验在前');
eq(Dn.canEnter(s, 'daily', 0, BASE).msg, '通关第9难解锁历练');

// ============ 3) migrateRun 幂等（AC-4 / AC-5 交叉） ============
for (const k of [0, 1, 2]) {
  const rg = { kind: 'dungeon', dungeon: 'garden', diff: k };
  eq(Dn.migrateRun(rg), rg, 'migrateRun 原地改并返回同对象');
  eq(rg.dungeon, 'daily', `garden run 档 ${k} → daily`);
  eq(rg.diff, k, `garden run 档 ${k} 保持 ${k}`);
  const rf = { kind: 'dungeon', dungeon: 'forge', diff: k };
  Dn.migrateRun(rf);
  eq(rf.dungeon, 'daily', `forge run 档 ${k} → daily`);
  eq(rf.diff, k + 2, `forge run 档 ${k} → ${k + 2}`);
}
const runDaily = { kind: 'dungeon', dungeon: 'daily', diff: 7 };
Dn.migrateRun(runDaily);
eq(runDaily.dungeon, 'daily', 'daily run 原样');
eq(runDaily.diff, 7, 'daily run diff 原样');
const runBad = { kind: 'dungeon', dungeon: 'garden', diff: 9 };
Dn.migrateRun(runBad);
eq(runBad.dungeon, 'garden', '越界旧档原样不改');
eq(runBad.diff, 9, '越界旧档 diff 原样');
const runMain = { kind: 'main', id: 3 };
Dn.migrateRun(runMain);
eq(runMain.kind, 'main', '主线 run 原样');
eq(runMain.id, 3, '主线 run 字段不变');
eq(Dn.migrateRun(null), null, 'null 原样返回');
eq(Dn.migrateRun(undefined), undefined, 'undefined 原样返回');
const runIdem = { kind: 'dungeon', dungeon: 'forge', diff: 1 };
Dn.migrateRun(runIdem);
deep(runIdem, { kind: 'dungeon', dungeon: 'daily', diff: 3 }, 'forge 档 1 → daily 档 3');
Dn.migrateRun(runIdem);
deep(runIdem, { kind: 'dungeon', dungeon: 'daily', diff: 3 }, '二次 migrateRun 幂等');

// ============ 4) 分档掉装：品质支持集 / 档1 vs 档12 不交 / 随机占优（AC-6 · A2） ============
const sup0 = supported(D.diffs[0]), sup11 = supported(D.diffs[11]);
deep(sup0, [0, 1], '档 1 支持集应为 凡/良');
deep(sup11, [2, 3, 4, 5], '档 12 支持集应为 灵/仙/神/圣');
ok(sup0.every(q => !sup11.includes(q)), '档 1 与档 12 支持集应不相交');
for (let i = 0; i < 12; i++) {
  const t = D.diffs[i];
  const sup = supported(t);
  newState(); // 每档独立 fresh 存档，避免判重累积影响
  const rng = lcg(0x9e3779b1 + i * 7919);
  const hist = {};
  let allIn = true, drawn = 0;
  for (let n = 0; n < 200; n++) {
    const loot = XY.State.drop(t.lv, true, { weights: t.qWeights, rng });
    const g = loot && loot.grants && loot.grants[0];
    if (!g || !g.item) { allIn = false; break; }
    drawn++;
    if (!sup.includes(g.item.q)) allIn = false;
    hist[g.item.q] = (hist[g.item.q] || 0) + 1;
  }
  ok(allIn && drawn === 200, `档 ${i + 1} 200 次掉落品质应全部落入支持集 [${sup}]`);
  ok(Object.keys(hist).every(q => sup.includes(Number(q))), `档 ${i + 1} 观测品质不应越出支持集`);
  ok(Object.keys(hist).length >= 1, `档 ${i + 1} 200 次应有实际掉落`);
}
// 装备行文案 = 主线同款
{
  newState();
  const loot = XY.State.drop(10, true, { weights: [100, 0, 0, 0, 0, 0], rng: lcg(7) });
  const lines = XY.State.lootLines(loot);
  ok(lines.length >= 1, 'lootLines 应至少产出 1 行');
  lines.forEach(l => match(l, GEAR_LINE, '装备行应为主线同款格式：' + l));
}
// 随机占优（≥）：任意高段在任意阈值 k 的 P(Q>=k) 都不劣于低段
{
  let dominated = true, worst = '';
  for (let j = 0; j < 12; j++) {
    for (let i = j + 1; i < 12; i++) {
      for (let k = 1; k <= 5; k++) {
        const pi = D.diffs[i].qWeights.slice(k).reduce((a, w) => a + w, 0);
        const pj = D.diffs[j].qWeights.slice(k).reduce((a, w) => a + w, 0);
        if (pi < pj) { dominated = false; worst = `档 ${i + 1} P(Q>=${k})=${pi} < 档 ${j + 1} ${pj}`; }
      }
    }
  }
  ok(dominated, '12 档品质分布应一阶随机占优（高段不劣于低段）' + worst);
}
{
  const evOf = t => t.qWeights.reduce((a, w, q) => a + q * w, 0) / 100;
  let highest = true;
  for (let i = 0; i < 11; i++) if (!(evOf(D.diffs[11]) > evOf(D.diffs[i]))) highest = false;
  ok(highest, '档 12 期望品质应严格最高（3.75）');
  let mono = true;
  for (let i = 1; i < 12; i++) if (evOf(D.diffs[i]) < evOf(D.diffs[i - 1])) mono = false;
  ok(mono, '12 档期望品质应单调不降');
}

// ============ 5) lv≥82 越界修复（AC-7） ============
for (const [r, expQ] of [[0, 5], [0.34, 5], [0.36, 4], [0.99, 4]]) {
  const q = XY.State.qualityFor(120, () => r);
  ok(Number.isInteger(q) && q >= 1 && q <= 9, `qualityFor(120, ${r}) 应为 1..9 整数（实得 ${q}）`);
  eq(q, expQ, `qualityFor(120, ${r}) 应为 ${expQ}`);
}
ok([4, 5].includes(XY.State.qualityFor(120)), 'qualityFor(120) 缺省 rng 应返回 4 或 5 整数（不 NaN）');
eq(XY.State.qualityFor(82, () => 0.34), 5, 'lv 82 应 clamp 到 volume 9（top=5）');
{
  let allInt = true;
  for (let lv = 1; lv <= 120; lv++) {
    const q = XY.State.qualityFor(lv, () => 0.99);
    if (!Number.isInteger(q) || q < 0 || q > 5) allInt = false;
  }
  ok(allInt, 'qualityFor 1..120 均应返回 0..5 整数');
}
{
  newState();
  const rng = lcg(12345);
  const item = XY.State.makeGear(120, 'tang', { weights: [0, 0, 0, 0, 0, 1], rng });
  eq(item.from, 120, 'makeGear(120).from 应为 120');
  eq(item.q, 5, 'weights 指定圣时品质应为 5');
  ok(typeof item.name === 'string' && item.name.length > 0, 'makeGear(120) 应有装备名');
  let okAll = true;
  for (let n = 0; n < 50; n++) {
    const it = XY.State.makeGear(120 + n, 'tang', { weights: D.diffs[11].qWeights, rng });
    if (!it || !Number.isInteger(it.q) || it.q < 0 || it.q > 5) okAll = false;
  }
  ok(okAll, 'makeGear(lv>=120) 反复调用应品质合法且不抛错');
  let threw = null;
  try { XY.State.makeGear(999, 'tang', { weights: [0, 0, 0, 0, 0, 1], rng: () => 0 }); } catch (e) { threw = e; }
  eq(threw, null, 'makeGear(999) 不应抛错（volume clamp 0..8）');
}
{
  newState();
  const loot = XY.State.drop(120, true, { weights: [0, 0, 0, 0, 0, 1], rng: lcg(99) });
  ok(loot && Array.isArray(loot.grants) && loot.grants.length >= 1, 'drop(120) 应返回 grants');
  ok(loot.grants.every(g => g.item && g.item.q === 5), 'drop(120) 品质应为 5（圣）');
  ok(loot.grants.every(g => g.item.from === 120), 'drop(120) item.from 应为 120');
}
// rollQualityWeights 边界与 rng 消耗
eq(XY.State.rollQualityWeights([0, 0, 0, 0, 0, 0], () => 0), 0, '总权重 0 → 0');
eq(XY.State.rollQualityWeights(null, () => 0), 0, '非数组 → 0');
eq(XY.State.rollQualityWeights([0, 0, 0, 0, 0, 1], () => 0.999), 5, '仅末位正权重 → 5');
eq(XY.State.rollQualityWeights([50, 50, 0, 0, 0, 0], () => 0), 0, 'r=0 → 首项');
eq(XY.State.rollQualityWeights([50, 50, 0, 0, 0, 0], () => 0.5), 1, 'r=0.5 边界落下一项');
eq(XY.State.rollQualityWeights([50, 50, 0, 0, 0, 0], () => 0.9), 1, 'r=0.9 → 第二项');
{
  let calls = 0;
  XY.State.rollQualityWeights([50, 50, 0, 0, 0, 0], () => { calls++; return 0.9; });
  eq(calls, 1, 'rollQualityWeights 应只耗 1 次 rng');
}

// ============ 6) 资源行 / 装备行分离与掉装闸门（AC-8 · A4） ============
s = newState([9], 15);
s.exp = 0;
XY.Meta.tick(s, BASE);
const silver0 = s.silver, merit0 = s.meta.merit, c20Before = s.charms[20] || 0;
const rw = Dn.grantReward(s, 0, () => 0.99);
deep(rw, ['银两 +4000', '强化符 20% ×1', '功德 +10', '经验 +200'], '档 1 资源行顺序与文案固定');
eq(s.silver, silver0 + 4000, 'grantReward 应加银两');
eq(s.meta.merit, merit0 + 10, 'grantReward 应加功德');
eq(s.charms[20], c20Before + 1, 'grantReward 应加 20% 强化符 1 张');
eq(s.exp, 200, '经验 200 不足升级（Lv.15 需要 329）');
eq(s.level, 15, 'grantReward 后等级不变');
ok(rw.every(x => !x.includes(' · ')), 'grantReward 不应产出装备行');

// 12 档资源行顺序固定
{
  let orderOk = true;
  for (let i = 0; i < 12; i++) {
    s = newState([9], 120);
    s.exp = 0;
    const rr = Dn.grantReward(s, i, () => 0.34);
    const n = D.diffs[i].charms;
    if (rr.length !== n + 3) orderOk = false;
    if (rr[0] !== '银两 +' + D.diffs[i].silver) orderOk = false;
    for (let k = 1; k <= n; k++) if (rr[k] !== '强化符 10% ×1') orderOk = false;
    if (rr[n + 1] !== '功德 +' + D.diffs[i].merit) orderOk = false;
    if (rr[n + 2] !== '经验 +' + D.diffs[i].exp) orderOk = false;
  }
  ok(orderOk, '12 档 grantReward 资源行顺序应为 银两 → 强化符×N → 功德 → 经验');
}
eq(Dn.grantReward(newState(), 12, () => 0).length, 0, '非法档位 grantReward 返回空数组');
eq(Dn.grantReward(newState(), -1, () => 0).length, 0, '负档位 grantReward 返回空数组');

// A4 掉装闸门：首通必掉 / 12 档恒掉 / 其余 50%
s = newState([9], 15);
let g = Dn.grantGear(s, 11, false, () => 0.99);
ok(g.length > 0, '第 12 档非首通 rng=0.99 仍必掉');
eq(g.length, 1, '单英雄入队应掉 1 行');
match(g[0], GEAR_LINE, '第 12 档装备行应为主线同款：' + g[0]);
eq(Dn.grantGear(s, 0, false, () => 0.99).length, 0, '第 1 档非首通 rng=0.99 不掉');
g = Dn.grantGear(s, 0, true, () => 0.99);
ok(g.length > 0, '首通必掉（rng=0.99 仍掉）');
match(g[0], GEAR_LINE, '首通装备行应为主线同款：' + g[0]);
ok(Dn.grantGear(s, 0, false, () => 0.49).length > 0, '非首通 rng=0.49 < 0.5 应掉装');
ok(Dn.grantGear(s, 0, false, () => 0).length > 0, '非首通 rng=0 应掉装（AC-6 ④）');
ok(Dn.grantGear(s, 0, false, () => 0.5).length === 0, '非首通 rng=0.5 边界不掉');
eq(Dn.grantGear(s, 12, true, () => 0.99).length, 0, '非法档位 grantGear 返回空数组');

// finish：首通 rewards 同时含资源行与装备行
s = newState([9], 15);
s.exp = 0;
XY.Meta.tick(s, BASE);
const fres = Dn.finish(s, 'daily', 0, true, BASE, () => 0.99);
eq(fres.ok, true, 'finish 应成功');
eq(fres.first, true, 'finish 首通标记');
deep(fres.rewards.slice(0, 4), ['银两 +4000', '强化符 20% ×1', '功德 +10', '经验 +200'], 'finish 资源行在前');
ok(fres.rewards.slice(4).length >= 1, 'finish 装备行在后且至少 1 行');
fres.rewards.slice(4).forEach(l => match(l, GEAR_LINE, 'finish 装备行主线同款：' + l));
ok(fres.rewards.some(x => x.includes(' · ')), 'finish rewards 应同时含资源行与装备行');
eq(fres.left, 1, 'finish 后剩余次数');

// sweep：首通后扫荡；非 12 档 rng=0.99 仅资源行；12 档 rng=0.99 仍掉装
s = newState([9], 15);
s.exp = 0;
XY.Meta.tick(s, BASE);
eq(Dn.sweep(s, 'daily', 0, BASE, () => 0.99).msg, '首次通关后才可扫荡', '未首通不可扫荡');
Dn.finish(s, 'daily', 0, true, BASE, () => 0.99);
const sw = Dn.sweep(s, 'daily', 0, BASE, () => 0.99);
eq(sw.ok, true, '首通后可扫荡');
eq(sw.left, 0, '扫荡扣 1 次');
ok(sw.rewards.some(x => x === '银两 +4000'), 'sweep 应含资源行');
ok(sw.rewards.every(x => !x.includes(' · ')), '第 1 档非首通扫荡 rng=0.99 不应掉装');

s = newState([9], 120);
s.exp = 0;
XY.Meta.tick(s, BASE);
s.meta.dungeon.cleared['daily:11'] = true;
const sw12 = Dn.sweep(s, 'daily', 11, BASE, () => 0.99);
eq(sw12.ok, true, '第 12 档首通后可扫荡');
eq(sw12.rewards[0], '银两 +80000', '档 12 扫荡银两行');
eq(sw12.rewards.filter(x => x === '强化符 20% ×1').length, 10, '档 12 扫荡 10 张强化符');
ok(sw12.rewards.includes('功德 +340'), '档 12 扫荡功德行');
ok(sw12.rewards.includes('经验 +2800'), '档 12 扫荡经验行');
const sw12Gear = sw12.rewards.filter(x => x.includes(' · '));
ok(sw12Gear.length >= 1, '第 12 档 rng=0.99 扫荡仍必掉装');
sw12Gear.forEach(l => match(l, GEAR_LINE, '档 12 扫荡装备行主线同款：' + l));

// ============ 7) 通关/扫荡扣次与记录（AC-9） ============
eq(Dn.clearedKey(0), 'daily:0', 'clearedKey(0)');
eq(Dn.clearedKey(11), 'daily:11', 'clearedKey(11)');
s = newState([9], 15);
s.exp = 0;
XY.Meta.tick(s, BASE);
eq(Dn.isCleared(s, 0), false, '初始未首通');
eq(Dn.leftOf(s, BASE), 2, '初始每日 2 次');
const fail = Dn.finish(s, 'daily', 0, false, BASE);
eq(fail.ok, false, '失败 finish 应返回 ok=false');
eq(fail.msg, '挑战失败');
eq(Dn.leftOf(s, BASE), 2, '失败不扣次数');
eq(Dn.isCleared(s, 0), false, '失败不写 cleared');
eq(s.meta.activity.counts.dungeon || 0, 0, '失败不计副本活跃');

const r1 = Dn.finish(s, 'daily', 0, true, BASE, () => 0.99);
eq(r1.ok, true, '胜利 finish 应成功');
eq(r1.first, true, '首次通关标记 first=true');
eq(r1.left, 1, 'finish 扣 1 次');
eq(Dn.leftOf(s, BASE), 1, 'leftOf 与 finish.left 一致');
eq(Dn.isCleared(s, 0), true, 'isCleared 应为 true');
eq(s.meta.dungeon.cleared['daily:0'], true, 'cleared 键写入 daily:0');
eq(s.meta.activity.counts.dungeon, 1, '通关计入副本活跃');
eq(s.meta.week.tasks.dungeon6, 1, '通关计入周常 dungeon6');

const r2 = Dn.finish(s, 'daily', 0, true, BASE, () => 0.99);
eq(r2.ok, true, '再次通关应成功');
eq(r2.first, false, '再次通关不再是首通');
eq(r2.left, 0, '再次通关后次数为 0');
const r3 = Dn.finish(s, 'daily', 0, true, BASE, () => 0.99);
eq(r3.ok, false, '次数不足不可通关');
eq(r3.msg, '次数不足', '次数不足文案');
eq(Dn.leftOf(s, BASE), 0, '被拒绝不扣次数');
eq(Dn.finish(s, 'nope', 0, true, BASE).msg, '未知副本', 'finish 未知副本文案');
eq(Dn.finish(s, 'daily', 12, true, BASE).msg, '未知档位', 'finish 未知档位文案');

// 等级门槛未达不扣次
s = newState([9], 15);
XY.Meta.tick(s, BASE);
eq(Dn.finish(s, 'daily', 1, true, BASE).msg, 'Lv.20 解锁', 'finish 校验档位等级门槛');
eq(Dn.leftOf(s, BASE), 2, '门槛拒绝不扣次数');

// 12 档共享同一 left：连续 finish 档 0 与档 5 后共减 2
s = newState([9], 120);
s.exp = 0;
XY.Meta.tick(s, BASE);
eq(Dn.leftOf(s, BASE), 2, '共享账户初始 2 次');
eq(Dn.finish(s, 'daily', 0, true, BASE, () => 0.99).left, 1, '档 1 通关后剩 1');
const r5 = Dn.finish(s, 'daily', 5, true, BASE, () => 0.99);
eq(r5.ok, true, '档 6 可通关');
eq(r5.first, true, '档 6 首通标记');
eq(r5.left, 0, '档 6 通关后剩 0（12 档共享 left）');

console.log('通过历练（说书人 · 单副本共享 12 档）回归：档位/分段 · §4.3 数值表与锚点 · 门槛入口 · migrateRun 幂等 · 掉装支持集与闸门 · lv≥82 clamp · 奖励/扣次/首通 共 ' + checks + ' 项断言');
