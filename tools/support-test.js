// 辅助技能与技能栏图标回归：唐僧固定 加血/加盾/加攻/复活 + 绝技，五格图标全部可绘制，技能冷却制与每场限次。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 固定帧时钟，避免真实 performance.now() 的大数值浮点误差导致步长抖动。
global.performance = { now: () => 0 };
let frame, click, battle, checkpoint;
const node = {children:[],style:{setProperty(){}},classList:{toggle(){}},querySelector:()=>node,querySelectorAll:()=>Array(5).fill(node)};
const mkSkillBtn = () => { const tx = {textContent:''}; return {disabled:false,querySelector:sel=>sel==='.btn-tx'?tx:null,getAttribute:()=>null,setAttribute(){}}; };
const skillsNode = {children:Array(5).fill(null).map(mkSkillBtn)};
const root = {classList:{add(){}},
  querySelector: sel => sel === '.bt-skills' ? skillsNode : node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; }
};
global.window = global;
global.document = {getElementById: () => root};
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
for (const file of ['data','state','battle','portraits']) {
  const name = path.join(__dirname, '../demo/js', file+'.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), {filename:name});
}
XY.Storage = {read:()=>null,write:()=>true};
XY.Field = {mount(){},draw:s=>{battle=s;},stop(){},pick:()=>battle.foes.find(e=>!e.fake)};
XY.UI = {
  checkpoint(point) { checkpoint = structuredClone(point); },
  end() {},
  mode() {}
};
let seed = 23;
Math.random = () => (seed = seed*16807%2147483647)/2147483647;
XY.State.load();
const state = XY.State.get();
state.heroes = ['tang','wukong','bajie','sha'];
XY.Battle.start(XY.STAGES[0], null, '锋矢', true);
const tang = battle.team.find(h => h.id === 'tang');
assert.deepEqual(tang.skills.map(s => s.kind), ['heal','barrier','boost','revive','pudu']);
assert.deepEqual(tang.skills.map(s => s.name), ['甘露','护身','龙马','还魂','普度']);
assert.equal(tang.skills[4].cd, XY.HEROES.tang.ult.cd, '绝技应走冷却');
assert.ok(!('rage' in tang), '角色不应再有怒气');
// 其余三人仍是本命 + 装备技能 + 绝技（冷却制 5 槽）。
const wukong = battle.team.find(h => h.id === 'wukong');
assert.equal(wukong.skills[0].kind, 'dash');
assert.ok(wukong.skills.slice(1,4).every(s => !s));
assert.equal(wukong.skills[4].kind, 'combo');
assert.ok(battle.team.every(h => h.cd.length === 5), '冷却数组应为 5 槽');
assert.ok(battle.team.every(h => h.uses && typeof h.uses === 'object'), '每场次数应按技能 id 记录');

// 成长属性：唐僧共享其余已入队 3 人 35% 治疗；暴击 60% 封顶、溢出转暴伤（110% 封顶）；攻速 100% 封顶。
const mkItem = (uid, slot, affixes) => ({ uid, slot, q: 0, school: 'guard', affixes, name: '测', set: 'none' });
const putItem = (hid, slot, item) => {
  const box = state.heroGear[hid].slots[slot];
  box.items.push(item);
  box.equipped = box.items.length - 1;
  return item;
};
const healItem = putItem('wukong', 'body', mkItem(9901, 'body', { heal: 50 }));
putItem('bajie', 'body', mkItem(9902, 'body', { heal: 10 }));
putItem('tang', 'body', mkItem(9903, 'body', { crit: 400 }));
putItem('tang', 'shoe', mkItem(9904, 'shoe', { spd: 120 }));
const tangGear = XY.State.heroGearStats('tang');
const tangStats = XY.State.heroStats('tang');
const rawCrit = 8 + tangGear.crit;
const othersHeal = ['wukong', 'bajie', 'sha'].reduce((sum, id) => sum + XY.State.heroGearStats(id).heal, 0);
assert.ok(healItem && othersHeal > 0, '测试装备应提供治疗属性');
assert.equal(tangStats.heal, tangGear.heal + othersHeal * 0.35, '唐僧应共享其余已入队 3 人 35% 治疗');
assert.equal(tangStats.crit, 60, '暴击应封顶 60%');
assert.equal(tangStats.critDmg, Math.min(110, Math.max(0, rawCrit - 60) * 0.4), '溢出暴击应转暴伤并封顶 110%');
assert.equal(tangStats.spd, 100, '攻速应封顶 100%');
assert.ok(Math.abs(tangStats.interval - XY.HEROES.tang.interval / 2) < 1e-9, '攻速封顶后攻击间隔应为基准一半');
['wukong', 'bajie', 'tang'].forEach(hid => { const box = state.heroGear[hid].slots.body; if (box.items[box.items.length - 1]?.uid >= 9901) box.items.pop(); });
state.heroGear.tang.slots.shoe.items.pop();

// 技能栏图标：辅助五技能均可绘制，未知类型回退汉字。
for (const skill of [...tang.skills, ...wukong.skills.filter(Boolean)]) {
  assert.match(XY.skillIcon(skill), /^<svg /, skill.name);
}
assert.notEqual(XY.skillIcon(tang.skills[0]), XY.skillIcon(tang.skills[1]));
assert.equal(XY.skillIcon({kind:'unknown', short:' 测'}), '<b>测</b>');
assert.equal(XY.skillIcon(null), '');

let clock = performance.now();
const step = (n=1, ms=300) => { for (let i=0; i<n; i++) frame(clock += ms); };
for (let i=0; (battle.t < 1.3 || !battle.foes.some(e=>e.hp>0)) && i<40; i++) step();
assert.ok(tang.cd[0] > 0 && tang.cd[1] > 0 && tang.cd[2] > 0 && tang.cd[4] > 0, '第一段自动托管即自动施放全部可用辅助技能与绝技');
assert.equal(tang.cd[3], 0, '无人倒下时不自动消耗还魂');
assert.ok(wukong.cd[0] > 0 && wukong.cd[4] > 0, '其他英雄本命与绝技应自动施放');

// 点头像只选中并接管该英雄，不关闭自动托管；手动释放复活（无人倒下时不消耗冷却）。
const press = dataset => click({target:{closest:()=>({dataset})}});
tang.cd = [0,0,0,0,0];
press({do:'select', id:'tang'});
assert.equal(battle.auto, true, '点选英雄不应关闭自动托管');
assert.equal(battle.selected?.id, 'tang', '应选中唐僧');
press({do:'skill', id:'3'});
assert.equal(tang.cd[3], 0, '无人倒下时不应消耗复活冷却');
assert.equal(battle.selected, null, '施法后取消选中，自动托管继续');
assert.equal(battle.auto, true, '手动施法后仍保持自动托管');

// 自动复活：倒下的队友优先被救起，只救一人，且每场限 1 次。
const bajie = battle.team.find(h => h.id === 'bajie');
wukong.hp = 0; bajie.hp = 0;
tang.hp = tang.max; tang.cd[3] = 0; tang.uses = {};
step(1, 50);
assert.ok(wukong.hp >= Math.round(wukong.max*.25), '还魂应救起 25% 生命');
assert.equal(bajie.hp, 0);
assert.ok(tang.cd[3] > 44, '还魂冷却应为 45 秒');
assert.equal(tang.uses.huanhun, 1, '还魂每场限 1 次');
assert.ok(wukong.healCutUntil > battle.t, '复起后 10 秒受疗减半');

// 加盾：全队获得 12% 生命 + 8% 防御护盾，持续 4 秒。
tang.hp = Math.floor(tang.max*.25); tang.uses = {}; tang.cd[1] = 0;
battle.team.forEach(h => { h.barrier = 0; h.barrierUntil = 0; });
step(1, 50);
assert.ok(tang.cd[1] > 19);
assert.equal(tang.uses.hushen, 1, '护身每场限 3 次（首次）');
for (const h of battle.team.filter(u=>u.hp>0)) {
  assert.ok(h.barrier >= h.max*.1, h.cfg.name + ' 应获得护盾');
  assert.ok(h.barrierUntil >= battle.t + 3.9, h.cfg.name + ' 护盾应持续 4 秒');
}

// 加攻：自动托管冷却完毕即给全队挂增伤 30%（s.boost）。
battle.boost = 0; tang.uses = {}; tang.cd[2] = 0;
const seedFoe = battle.foes.find(e => e.hp>0 && !e.fake);
for (let i=0; i<12; i++) battle.foes.push({...seedFoe, x:85, y:10+i*6, hp:seedFoe.max, base:false});
step(1, 50);
assert.ok(battle.boost > 7, '应获得增伤增益');
assert.ok(tang.cd[2] > 17);
assert.equal(tang.uses.longma, 1, '龙马每场限 2 次（首次自动施放）');

// 绝技：冷却完毕自动释放，无需怒气。
tang.cd[4] = 0;
step(1, 50);
assert.ok(tang.cd[4] > 21, '普度冷却完毕应自动释放');
assert.equal(XY.HEROES.tang.ult.cd, 22);
XY.Battle.stop();
// 异宝技（法宝/坐骑/灵宠）同样在第一段自动施放，不再等到第三段。
for (const stage of [XY.STAGES[6], XY.STAGES[7], XY.STAGES[8]]) XY.State.unlockFor(stage, true);
XY.Battle.start(XY.STAGES[0], null, '锋矢', true);
const geared = battle.team.find(h => h.id === 'wukong');
assert.equal(geared.skills[1]?.kind, 'dispel');
assert.equal(geared.skills[2]?.kind, 'charge');
assert.equal(geared.skills[3]?.kind, 'fire');
let clock2 = performance.now();
for (let i=0; (battle.t < 1.3 || !battle.foes.some(e=>e.hp>0)) && i<40; i++) frame(clock2 += 300);
assert.ok(geared.cd.slice(0,5).every(cd => cd > 0), '自动托管第一段即施放本命/法宝/坐骑/灵宠/绝技五槽');
// 阵形自动：妖群密集时自动切到雁行（无需等待开局 1.2 秒）。
const foe = battle.foes.find(e => e.hp>0 && !e.fake);
while (battle.foes.length < 30) battle.foes.push({...foe, x:20, y:20, hp:foe.max, base:false});
frame(clock2 += 100);
assert.equal(battle.form, '雁行', '自动托管应按妖群密度自动切到雁行阵');
XY.Battle.stop();
console.log('通过辅助五技能（加血/加盾/加攻/复活/绝技冷却）、五槽全自动（含异宝）、阵形自动切换、每场限次与技能栏图标检查');
