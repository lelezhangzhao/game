// 三技与技能栏图标回归：四英雄固定 本命/战技/绝技 三槽，唐僧 甘露/护身/普度，冷却制、不限次数与旧档兼容。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 固定帧时钟，避免真实 performance.now() 的大数值浮点误差导致步长抖动。
global.performance = { now: () => 0 };
let frame, click, battle, checkpoint;
// DOM 桩只承载 battle.js render 的读写面（不记录状态、不参与断言），避免生产代码新增 DOM 操作时抛 TypeError。
const mkClassList = () => ({toggle(){},add(){},remove(){},contains:()=>false});
const node = {children:[],dataset:{},style:{setProperty(){}},classList:mkClassList(),querySelector:()=>node,querySelectorAll:()=>Array(3).fill(node)};
// 技能按钮桩：disabled 与 .btn-tx/aria-label 为既有面；dataset(sk/st/f)、classList.toggle(name,force)、style.setProperty、.bt-sk-ico 为水墨技能栏 S6 新增面。
const mkSkillBtn = () => { const tx = {textContent:''}, ico = {innerHTML:'',textContent:''}; return {disabled:false,dataset:{},style:{setProperty(){}},classList:mkClassList(),querySelector:sel=>sel==='.btn-tx'?tx:(sel==='.bt-sk-ico'?ico:null),getAttribute:()=>null,setAttribute(){}}; };
const skillsNode = {children:Array(3).fill(null).map(mkSkillBtn)};
const root = {classList:{add(){}},
  querySelector: sel => sel === '.bt-skills' ? skillsNode : node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; }
};
global.window = global;
global.document = {getElementById: () => root};
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
for (const file of ['data','state','glyphs','battle','portraits']) {
  const name = path.join(__dirname, '../demo/js', file+'.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), {filename:name});
}
// 本测试刻意不加载 skill-icons.js（下方断言走 portraits 的 SVG 回退），但 render 仍会取 XY.SkillIcon；
// html 返回空串使 battle.js 的 icon() 继续走原回退分支，既有断言语义零变更。
XY.SkillIcon = XY.SkillIcon || { iconId: skill => (skill && skill.id) || '', html: () => '' };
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
assert.deepEqual(tang.skills.map(s => s.kind), ['heal','barrier','pudu']);
assert.deepEqual(tang.skills.map(s => s.name), ['甘露','护身','普度']);
assert.equal(tang.skills[2].cd, XY.HEROES.tang.ult.cd, '绝技应走冷却');
assert.ok(!('rage' in tang), '角色不应再有 rage 字段');
// 其余三人同样是本命 + 战技 + 绝技（冷却制 3 槽）。
const wukong = battle.team.find(h => h.id === 'wukong');
assert.equal(wukong.skills[0].kind, 'dash');
assert.equal(wukong.skills[1].kind, 'rush');
assert.equal(wukong.skills[2].kind, 'combo');
assert.ok(battle.team.every(h => h.cd.length === 3), '冷却数组应为 3 槽');
assert.ok(battle.team.every(h => !('uses' in h)), '英雄不应记录施法次数');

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

// 技能栏图标：四英雄 12 技（本测试不加载 skill-icons.js）均可回退到 SVG，未知类型回退汉字。
for (const skill of battle.team.flatMap(h => h.skills)) {
  assert.match(XY.skillIcon(skill), /^<svg /, skill.name);
}
assert.notEqual(XY.skillIcon(tang.skills[0]), XY.skillIcon(tang.skills[1]));
assert.equal(XY.skillIcon({kind:'unknown', short:' 龘'}), '<b>龘</b>');
assert.equal(XY.skillIcon(null), '');

let clock = performance.now();
const step = (n=1, ms=300) => { for (let i=0; i<n; i++) frame(clock += ms); };
for (let i=0; (battle.t < 1.3 || !battle.foes.some(e=>e.hp>0)) && i<40; i++) step();
assert.deepEqual(tang.cd,[0,0,0], '满血且无威胁不浪费治疗和护盾');
assert.equal(wukong.cd[2],0, '单只小怪保留连击');
tang.hp=tang.max*.7;
step(1,50);
assert.ok(tang.cd[0]>0 && !tang.cd[2], '轻伤只放甘露');

// 点头像只选中并接管该英雄，不关闭自动托管；手动施放护身。
const press = dataset => click({target:{closest:()=>({dataset})}});
tang.cd = [0,0,0];
press({do:'select', id:'tang'});
assert.equal(battle.auto, true, '点选英雄不应关闭自动托管');
assert.equal(battle.selected?.id, 'tang', '应选中唐僧');
press({do:'skill', id:'1'});
assert.ok(tang.cd[1] > 0, '手动施放护身应进入冷却');
assert.equal(battle.selected, null, '施法后取消选中，自动托管继续');
assert.equal(battle.auto, true, '手动施法后仍保持自动托管');

// 手动施放至旧上限，下一次由自动托管施放。
for (let i = 2; i <= 3; i++) {
  tang.cd[1] = 0;
  press({do:'select', id:'tang'});
  press({do:'skill', id:'1'});
  assert.equal(tang.cd[1], tang.skills[1].cd, `第 ${i} 次护身应进入冷却`);
}
tang.cd[1] = 1;
press({do:'select', id:'tang'});
press({do:'skill', id:'1'});
assert.equal(tang.cd[1], 1, '冷却未结束时不得重新施放护身');

// 护身（战技）：全队获得 12% 生命 + 8% 防御护盾，持续 4 秒。
tang.hp = tang.max; tang.cd[1] = 0;
tang.castUntil = battle.ring.guardUntil = 0;
battle.env=true; battle.heavy=.7;
battle.team.forEach(h => { h.barrier = 0; h.barrierUntil = 0; });
step(1, 50);
assert.ok(tang.cd[1] > 19, '超过旧上限后仍可自动施放第 4 次护身');
assert.ok(!('uses' in tang), '施法后不应生成次数记录');
for (const h of battle.team.filter(u=>u.hp>0)) {
  assert.ok(h.barrier >= h.max*.1, h.cfg.name + ' 应获得护盾');
  assert.ok(h.barrierUntil >= battle.t + 3.9, h.cfg.name + ' 护盾应持续 4 秒');
}

tang.castUntil=0;
step(1, 50);
assert.equal(tang.cd[2],0,'无伤不浪费普度');
tang.hp=tang.max*.3;
step(1, 50);
assert.ok(tang.cd[2] > 21, '重伤优先普度');
assert.equal(XY.HEROES.tang.ult.cd, 22);
XY.Battle.stop();
// 旧档兼容：5 槽 cd 折成 3 槽，忽略对象和数字形式的旧次数。
assert.deepEqual(XY.Battle.normalizeCd([5,9,12,20,1]), [5,0,1]);
assert.deepEqual(XY.Battle.normalizeCd([3,4,5]), [3,4,5]);
assert.deepEqual(XY.Battle.normalizeCd([3,4]), [3,4,0]);
assert.deepEqual(XY.Battle.normalizeCd([1,'x',-2,0,3]), [1,0,3]);
assert.deepEqual(XY.Battle.normalizeCd([1,2,3,4,5,6]), [1,0,5]);
assert.deepEqual(XY.Battle.normalizeCd(null), [0,0,0]);
assert.deepEqual(XY.Battle.normalizeCd('x'), [0,0,0]);
assert.deepEqual(XY.Battle.normalizeCd([5.5,9,12,20,1]), [5.5,0,1]);
XY.Battle.start(XY.STAGES[0], { team: {
  tang: { cd: [5,9,12,20,1], uses: { huanhun: 1, ganlu: 99, hushen: 3 } },
  wukong: { cd: [0,0,0], uses: 99 }
} }, '锋矢', false);
const resumed = battle.team.find(h => h.id === 'tang');
assert.deepEqual(resumed.cd, [5,0,1], '旧检查点 5 槽冷却应折成 3 槽');
assert.ok(battle.team.every(h => !('uses' in h)), '旧检查点次数不应恢复');
for (let i=0; !battle.foes.some(e=>e.hp>0) && i<40; i++) step();
press({do:'select', id:'tang'});
press({do:'skill', id:'1'});
assert.equal(resumed.cd[1], resumed.skills[1].cd, '旧档已达上限的护身仍可施放');
assert.equal(resumed.skills.length, 3);
assert.deepEqual(resumed.skills.map(s => s.id), ['ganlu','hushen','pudu']);
XY.Battle.stop();
// 异宝只提供属性，不改变自动施法时机。
for (const stage of [XY.STAGES[6], XY.STAGES[7], XY.STAGES[8]]) {
  const got = XY.State.unlockFor(stage, true);
  const kind = stage.relic ? 'relic' : stage.mount ? 'mount' : 'pet';
  const art = stage[kind];
  assert.ok(got.includes(kind + ':' + art), '首次解锁应返回 ' + kind + ':' + art);
  for (const hid of XY.HERO_ORDER) {
    const box = state.heroGear[hid].slots[kind];
    const it = box.items.find(x => x.from === stage.id);
    assert.ok(it, hid + ' 应获得异宝 ' + stage.prize);
    assert.ok(!('skill' in it), hid + ' 异宝 item 不应含 skill 字段');
    assert.equal(it.name, stage.prize);
    assert.equal(box.items.length, 1);
    assert.equal(box.equipped, 0);
  }
  assert.deepEqual(XY.State.unlockFor(stage, true), [], '重复解锁异宝应幂等');
}
assert.equal(XY.State.heroGearSkills, undefined, '异宝技能接口应退场');
assert.equal(XY.State.heroSkills, undefined, '旧技能接口应退场');
XY.Battle.start(XY.STAGES[0], null, '锋矢', true);
const geared = battle.team.find(h => h.id === 'wukong');
assert.equal(geared.skills.length, 3);
assert.equal(geared.skills[1]?.kind, 'rush');
assert.equal(geared.skills[2]?.kind, 'combo');
let clock2 = performance.now();
for (let i=0; (battle.t < 1.3 || !battle.foes.some(e=>e.hp>0)) && i<40; i++) frame(clock2 += 300);
assert.equal(geared.cd[2],0, '装备异宝后仍按实际目标数量决定是否连击');
// 阵形自动：妖群密集时自动切到雁行（无需等待开局 1.2 秒）。
const foe = battle.foes.find(e => e.hp>0 && !e.fake);
while (battle.foes.length < 30) battle.foes.push({...foe, x:20, y:20, hp:foe.max, base:false});
frame(clock2 += 100);
assert.equal(battle.form, '雁行', '自动托管应按妖群密度自动切到雁行阵');

// 模拟撤离时妖王普攻、重击和残留伤害同时到期。
const healer = battle.team.find(h => h.id === 'tang');
battle.foes = [foe];
battle.main = foe;
Object.assign(foe, {kind:'boss', x:95, y:95, root:0, hp:1e7, max:1e7});
Object.assign(battle, {auto:false, heavy:0, nextAttack:0, bossAt:battle.t, round:0});
healer.hp = Math.floor(healer.max*.6);
healer.cd[0] = .2;
healer.dotUntil = battle.t+4;
healer.dotDps = 1000;
const beforeRetreat = battle.team.map(h => h.hp);
frame(clock2 += 100);
assert.deepEqual(battle.team.map(h => h.hp), beforeRetreat, '分离时普攻、重击和持续伤害均不得扣血');
assert.ok(healer.cd[0]<.2 && !healer.dotUntil && battle.heavy>0, '撤离后清除持续伤害，冷却继续');
battle.auto = true;
for (let i=0;i<6;i++) frame(clock2 += 100);
assert.ok(healer.hp>beforeRetreat[0] && healer.cd[0]>0, '脱离接触仍能自动施放甘露');
battle.auto = false;
foe.x = battle.ringC.x+1; foe.y = battle.ringC.y;
battle.heavy = 0;
const healed = healer.hp;
frame(clock2 += 100);
assert.ok(healer.hp<healed, '重新触圈后重击正常扣血');
XY.Battle.stop();
console.log('通过三技（甘露/护身/普度）、三槽全自动（本命/战技/绝技）、异宝仅属性、旧档兼容、阵形自动切换、不限次数与技能栏图标检查');
