// 时装回归：默认/可收集清单、穿戴、零战力、风华值、持久化、试用、立绘 skin 缓存
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'fashion', 'meta', 'state', 'portraits']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
let lastWrite = null;
XY.Storage = { read: () => null, write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; } };
const s = XY.State.load();
const F = XY.Fashion;
const BASE = Date.UTC(2026, 11, 16, 6, 0, 0);

// 1) 清单：4 套默认 + 8 套可收集人物时装（4 仙 + 4 神）+ 2 套坐骑/宠物皮肤。
for (const hero of ['tang', 'wukong', 'bajie', 'sha']) {
  assert.equal(F.defaultsOf(hero).length, 1, `${hero} 应有 1 套默认时装`);
}
assert.equal(F.collectibles().length, 10, '可收集外观应为 10 件（8 人物 + 坐骑/宠物）');
assert.equal(F.byRarity('仙', true).length, 4);
assert.equal(F.byRarity('神', true).length, 4);
assert.equal(F.byRarity('神', false).length, 6, '神品含 4 人物 + 2 坐骑/宠物');
assert.equal(F.isDefault('tang_jinlan'), true);
assert.equal(F.isOwned(s, 'tang_jinlan'), true, '默认时装永远拥有');
assert.equal(F.isOwned(s, 'tang_changan'), false);
assert.equal(F.item('tang_changan').rarity, '仙');
assert.equal(F.item('tang_jinchan').rarity, '神');
assert.equal(F.equippedItem(s, 'tang').id, 'tang_jinlan');
assert.equal(F.skinFor(s, 'tang'), null, '默认装扮不传 skin 覆写');

// 2) 发放 / 穿戴 / 零战力。
const powerBefore = XY.State.teamPower();
const statsBefore = JSON.stringify(XY.State.heroStats('tang'));
const grant = F.grant(s, 'tang_changan', true);
assert.equal(grant.ok, true);
assert.equal(F.grant(s, 'tang_changan', true).dup, true, '重复发放应标记 dup');
assert.equal(F.grant(s, 'tang_jinlan', true).ok, false, '默认时装不可发放');
let eq = F.equip(s, 'wukong_dasheng');
assert.equal(eq.ok, false, '未拥有不可穿戴');
eq = F.equip(s, 'tang_changan');
assert.equal(eq.ok, true);
assert.equal(F.equippedItem(s, 'tang').id, 'tang_changan');
assert.equal(F.equippedName(s, 'tang'), '长安游僧');
assert.deepEqual(F.skinFor(s, 'tang'), F.item('tang_changan').skin);
assert.equal(XY.State.teamPower(), powerBefore, '换装后全队战力不变（零战力）');
assert.equal(JSON.stringify(XY.State.heroStats('tang')), statsBefore, '换装后角色属性不变');

// 3) 持久化：equip 写入存档。
assert.ok(lastWrite, '穿戴应触发存档写入');
assert.equal(lastWrite.meta.wardrobe.equipped.tang, 'tang_changan');
assert.ok(lastWrite.meta.wardrobe.owned.includes('tang_changan'));

// 4) 换回默认时装：清空槽位并恢复默认立绘。
eq = F.equip(s, 'tang_jinlan');
assert.equal(eq.ok, true);
assert.equal(s.meta.wardrobe.equipped.tang, '');
assert.equal(F.equippedItem(s, 'tang').id, 'tang_jinlan');
assert.equal(F.skinFor(s, 'tang'), null);

// 5) 风华值 = 已拥有收藏外观的 glamour 之和，且只算一次。
F.grant(s, 'wukong_dasheng', true); // 80
F.grant(s, 'mount_zhaoye', true);   // 60
F.grant(s, 'pet_lianhua', true);    // 60
assert.equal(F.glamour(s), 30 + 80 + 60 + 60);
assert.equal(F.ownedCount(s), 4);

// 6) 体验试用：1 小时内生效，过期失效；永久时装优先于试用。
assert.equal(F.startTrial(s, 'bajie_gaolaozhuang', BASE), true);
assert.equal(F.trialActive(s, BASE + 1000).id, 'bajie_gaolaozhuang');
assert.deepEqual(F.skinFor(s, 'bajie', BASE + 1000), F.item('bajie_gaolaozhuang').skin);
assert.equal(F.trialActive(s, BASE + 3600e3 + 1), null, '1 小时后试用失效');
assert.equal(F.skinFor(s, 'bajie', BASE + 3600e3 + 1), null);
F.startTrial(s, 'bajie_gaolaozhuang', BASE);
F.grant(s, 'bajie_jingtan', true);
F.equip(s, 'bajie_jingtan');
assert.deepEqual(F.skinFor(s, 'bajie', BASE + 1000), F.item('bajie_jingtan').skin, '永久时装优先于试用');
assert.equal(F.startTrial(s, 'mount_zhaoye', BASE), false, '非人物外观不可试用');

// 7) 立绘 skin：默认调用兼容、带 skin 输出不同且缓存稳定、所有外观可绘制。
const base = XY.portrait('tang');
assert.ok(base.startsWith('data:image/svg+xml'));
assert.equal(XY.portrait('tang', null), base, '显式 null 与默认调用一致');
const sk1 = 'data:image/svg+xml';
for (const it of F.collectibles()) {
  if (!F.SLOTS.includes(it.hero)) continue;
  const withSkin = XY.portrait(it.hero, it.skin);
  assert.ok(withSkin.startsWith(sk1), it.name + ' 立绘应可绘制');
  assert.notEqual(withSkin, XY.portrait(it.hero), it.name + ' 应与默认立绘不同');
}
const skinA = F.item('tang_changan').skin, skinB = F.item('tang_jinchan').skin;
assert.notEqual(XY.portrait('tang', skinA), XY.portrait('tang', skinB));
assert.equal(XY.portrait('tang', skinA), XY.portrait('tang', skinA), '同 skin 应命中缓存');
assert.notEqual(XY.portrait('tang', skinA), XY.portrait('wukong', skinA), '不同角色同 skin 应不同');

console.log('通过时装回归（4 默认 + 8 人物 + 2 皮肤 / 穿戴零战力 / 风华值 / 持久化 / 试用 / skin 立绘）');
