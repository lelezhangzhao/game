// 无浏览器战斗回归：模拟帧时钟，使用真实成长和战斗逻辑。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let frame, click, battle, result, checkpoint;
const node = {children:[],style:{setProperty(){}},classList:{toggle(){}},querySelector:()=>node,querySelectorAll:()=>Array(4).fill(node)};
const root = {classList:{add(){}},
  querySelector: () => node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; }
};
global.window = global;
global.document = {getElementById: () => root};
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
for (const file of ['data','state','battle']) {
  const name = path.join(__dirname, '../demo/js', file+'.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), {filename:name});
}
XY.Storage = {read:()=>null,write:()=>true};
XY.portrait = ()=>'';
XY.Field = {mount(){},draw:s=>{battle=s;},stop(){},pick:()=>battle.foes.find(e=>!e.fake)};
XY.UI = {
  checkpoint(point) { checkpoint = structuredClone(point); },
  end(win,earned,stats) { result = {win,earned,stats}; }
};
let seed = 15;
Math.random = () => (seed = seed*16807%2147483647)/2147483647;
XY.State.load();
const state = XY.State.get();
const select = id => click({target:{closest:()=>({dataset:{do:'form',id}})}});
for (const stage of XY.STAGES) {
  const counts = XY.Battle.counts(stage);
  if (stage.id===7) assert.deepEqual(counts,[100,150,80]);
  const total = counts.reduce((a,b)=>a+b,0);
  if (!stage.environment) assert.ok(total>=300 && total<=500);
  for (const slot of Object.values(state.slots)) slot.lv = Math.floor(stage.id/5);
  for (const kind of ['relic','mount','pet']) {
    const items = state.slots[kind].items;
    if (items.length) XY.State.equip(kind,items.length-1);
  }
  result = null;
  XY.Battle.start(stage,null,'锋矢',true);
  let clock = performance.now(), resumed = false;
  const waves = new Set();
  for (let i=0; !result && i<6000; i++) {
    frame(clock+=300);
    waves.add(checkpoint.wave);
    assert.ok(battle.foes.filter(e=>e.hp>0).length<=100);
    if (stage.id!==7 || result) continue;
    if (i===5) {
      select('雁行'); select('龟甲');
      assert.equal(battle.form,'雁行');
    }
    if (checkpoint.wave===2 && !resumed) {
      XY.Battle.start(stage,checkpoint,'锋矢',true);
      assert.equal(battle.stats.switches,1);
      assert.equal(battle.form,'雁行');
      resumed=true;
    }
    if (battle.copies) click({target:{closest:sel=>sel.includes('ground')?root:null}});
  }
  assert.ok(result?.win,`第 ${stage.id} 难未通关，停在第 ${checkpoint.wave} 段`);
  assert.deepEqual([...waves],[1,2,3]);
  assert.ok(result.earned>0);
  const rows = Object.values(result.stats.forms);
  assert.ok(rows.every(row=>Object.values(row).every(Number.isFinite)));
  if (!stage.environment) assert.ok(rows.reduce((sum,row)=>sum+row.kills,0)>=total);
  XY.Battle.stop();
  XY.State.reward(stage);
}
console.log(`通过 ${XY.STAGES.length} 难三段战斗、切阵冷却与断点恢复`);
