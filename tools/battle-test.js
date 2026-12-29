// 无浏览器战斗回归：模拟帧时钟，使用真实成长和战斗逻辑。
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 固定帧时钟，避免真实 performance.now() 的大数值浮点误差导致步长抖动、随机序列漂移。
global.performance = { now: () => 0 };
let frame, click, battle, result, checkpoint;
const node = {children:[],style:{setProperty(){}},classList:{toggle(){}},querySelector:()=>node,querySelectorAll:()=>Array(3).fill(node)};
const root = {classList:{add(){}},
  querySelector: () => node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; }
};
global.window = global;
global.document = {getElementById: () => root};
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
for (const file of ['data','state','glyphs','battle']) {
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
const prefs = {speed:2};
const settings = {get:()=>prefs, saved:0, save(){settings.saved++;}};
XY.Settings = settings;
const requestedSeed = +process.env.SEED || 15;
let seed = requestedSeed;
// 用户拍板 4-C1：单关 minHp 由单 seed 断言改为多 seed 判定（seeds 15/23/42 中 ≥2 个 ≥0.10 且三 seed 均值 ≥0.10）。
// 默认（无 SEED）在进程内跑 seed 15，同时并行 spawn SEED=23/42 子进程汇总；显式 SEED=15|23|42 时为
// 单 seed 观测模式：完整执行其余全部断言，仅记录本 seed 的 minRatio 并输出摘要行（minHp 门禁在默认运行汇总）。
const singleSeed = !!(process.env.SEED && process.env.SEED.trim());
const MULTI_SEEDS = [15, 23, 42];
function runSeedChild(s) {
  return new Promise((resolve, reject) => {
    const cp = spawn(process.execPath, [__filename], {
      env: { ...process.env, SEED: String(s) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    cp.stdout.on('data', d => { out += d; });
    cp.stderr.on('data', d => { err += d; });
    cp.on('error', reject);
    cp.on('close', code => {
      const line = out.split('\n').find(l => l.startsWith('__BATTLE_SEED_SUMMARY__ '));
      if (code !== 0 || !line) {
        const tail = (err || out).trim().split('\n').slice(-6).join(' | ');
        reject(new Error(`SEED=${s} 子进程失败（exit ${code}）：${tail}`));
        return;
      }
      try {
        resolve({ seed: s, minRatio: JSON.parse(line.slice('__BATTLE_SEED_SUMMARY__ '.length)).minRatio || {}, totalDeaths: JSON.parse(line.slice('__BATTLE_SEED_SUMMARY__ '.length)).totalDeaths });
      } catch (e) {
        reject(new Error(`SEED=${s} 摘要解析失败：${e.message}`));
      }
    });
  });
}
const childRuns = singleSeed ? [] : MULTI_SEEDS.filter(s => s !== requestedSeed).map(runSeedChild);
Math.random = () => (seed = seed*16807%2147483647)/2147483647;
XY.State.load();
const state = XY.State.get();
const select = id => click({target:{closest:()=>({dataset:{do:'form',id}})}});
const press = dataset => click({target:{closest:()=>({dataset})}});
const totalExp = () => {
  const i = XY.State.expInfo();
  let sum = 0;
  for (let l = 1; l < i.level; l++) sum += XY.LEVEL.need(l);
  return sum + i.exp;
};
assert.deepEqual(XY.waveBudget(XY.STAGES[0], 1), [26,26,30]);
assert.deepEqual(XY.battleCounts(XY.STAGES[9], 3), [6,9,6]);
assert.deepEqual(XY.battleCounts({id:1, counts:[14,14,10]}, 1), [14,14,10]);
assert.deepEqual(XY.battleCounts(XY.STAGES[0]), [4,6,4]);
const volTimes = {};
const volMinHp = {};
const minRatioByStage = {};
let totalDeaths = 0;
const species = new Set(), ranks = new Set(), named = new Set();
for (const stage of XY.STAGES) {
  const seenFoes = new WeakSet(), chiefs = new Set();
  const teamSize = state.heroes.length;
  const counts = XY.Battle.counts(stage, teamSize);
  const limit = 1 + Math.ceil(stage.id/9);
  const total = counts.reduce((a,b)=>a+b,0);
  if (!stage.environment) assert.ok(counts.every(n => n >= 2*limit && n <= 3*limit));
  // 全通回归使用足额强化，低战力卡关由独立的通关率模拟覆盖。
  // 经卷关仍用原 +29 节奏样本，避免高强化秒收经卷掩盖机制问题。
  const lv = stage.environment ? 29 : XY.State.stageTarget(stage.id).enhance;
  for (const hid of XY.HERO_ORDER) {
    for (const slot of Object.values(state.heroGear[hid].slots)) slot.lv = lv;
    for (const sl of XY.SLOTS) {
      if (sl.lib !== 'shared') continue;
      const item = XY.State.wornItem(hid, sl.id);
      if (item) item.lv = lv;
    }
  }
  for (const hid of state.heroes) for (const kind of ['relic','mount','pet']) {
    const items = state.heroGear[hid].slots[kind].items;
    if (items.length) XY.State.equip(kind,items.length-1, hid);
  }
  result = null;
  const expStart = stage.id===1 ? totalExp() : 0;
  let killedExp = false;
  XY.Battle.start(stage,null,'锋矢',true);
  let minRatio = 1, deaths = 0;
  const prevHp = {};
  const trackTeam = () => {
    if (!battle || !battle.team) return;
    for (const h of battle.team) {
      if (prevHp[h.id] > 0 && h.hp <= 0) deaths++;
      prevHp[h.id] = h.hp;
      const ratio = h.hp / h.max;
      if (ratio < minRatio) minRatio = ratio;
    }
  };
  trackTeam();
  if (stage.id===1) {
    assert.equal(battle.rage, undefined, '战斗不应再有 rage 字段');
    const tang = battle.team[0];
    assert.ok(battle.team.every(h=>!('rage' in h)), '角色不应再有 rage 属性');
    assert.equal(tang.skills.length, 3, '技能圈应为 3 槽');
    assert.equal(tang.skills[2].kind, 'pudu', '第 3 槽为绝技');
    assert.match(tang.skills[2].desc, /冷却/);
    assert.deepEqual(tang.cd, [0,0,0]);
    assert.ok(battle.team.every(h => !('uses' in h)), '英雄不应记录施法次数');
    assert.ok(tang.expBar && tang.expTrack, 'HUD 应挂载经验条');
    assert.equal(typeof node.style.width, 'string', '经验条应随渲染更新宽度');
  }
  let clock = performance.now(), resumed = false, steps = 0, fxBuddha = 0, light = false, fogWing = false;
  const waves = new Set();
  for (let i=0; !result && i<6000; i++) {
    frame(clock+=150);
    steps = i+1;
    if (!battle.main) {
      const mobs = battle.foes.filter(e => e.hp > 0);
      assert.ok(mobs.length + battle.refills.length <= limit, `第${stage.id}难超出补位容量`);
      assert.ok(mobs.filter(e => e.rushUntil > battle.t).length <= 2);
      const c = battle.ringC;
      assert.ok(mobs.filter(e => Math.hypot(e.x-c.x,(e.y-c.y)*(battle.aspect || XY.BALANCE.ring.aspect)) <= battle.ringR+XY.foeR(e.kind)+1e-6).length <= 4);
    }
    for (const e of battle.foes) {
      if (seenFoes.has(e) || e.clone || e.fake || e.kind === 'scroll') continue;
      seenFoes.add(e);
      assert.strictEqual(e.tier, ({normal:1, elite:3, boss:4})[e.kind] || 2);
      ranks.add(e.tier);
      if (XY.namedYao.includes(e.name)) {
        assert.ok(e.yao && e.tier >= 3 && !named.has(e.name), e.name);
        named.add(e.name);
      }
      if (e.tier !== 4) species.add(e.yao);
      if (e.tier === 3) {
        assert.ok(e.name && !e.name.includes('undefined') && !chiefs.has(e.name), `${stage.id} 难头目名异常：${e.name}`);
        chiefs.add(e.name);
      }
    }
    if (stage.id >= 4 && stage.id < 81 && battle.wave < 3) {
      const seats = battle.front.seats;
      assert.ok(seats >= 2 && seats <= 10);
      const attacking = battle.foes.filter(e => e.mob && e.attackUntil > 0 && e.next > battle.t + 1e-8);
      assert.ok(attacking.length <= seats, `第 ${stage.id} 难小怪在 1.3 秒内超出攻击位`);
    }
    trackTeam();
    if (process.env.PROBE_STAGE && stage.id === +process.env.PROBE_STAGE && i % 4 === 0 && battle) {
      const b = battle, c = b.ringC || { x: 0, y: 0 };
      console.log(`[probe] t=${b.t.toFixed(1)} w=${b.wave} form=${b.form} R=${(b.ringR || 0).toFixed(2)} c=(${c.x.toFixed(1)},${c.y.toFixed(1)}) foes=${(b.foes || []).filter(e => e.hp > 0).length} ` +
        b.team.map(h => `${h.id}:${h.hp}/${h.max} d=${Math.hypot(h.x - c.x, (h.y - c.y) * ((b.aspect || 1.78)))}`).join(' '));
    }
    waves.add(checkpoint.wave);
    if (battle.status && battle.status.includes('佛光普照')) light = true;
    const pudu = battle.ring.casts.pudu;
    const blooming = pudu && battle.t - pudu.at < .8;
    if (blooming && battle.ring.form === 'light' && battle.ring.formUntil > battle.t) fxBuddha++;
    if (battle.delay > 0 && battle.delay < .8) assert.ok(!blooming, '转段等待后普度莲花应已淡出');
    if (stage.id===51 && battle.main && battle.form==='雁行') fogWing = true;
    if (battle.delay > 0 && battle.delay < .9) assert.ok(!battle.effects.some(f=>f.type==='buddha'),'转段不应遗留佛光特效');
    if (battle.delay > 0 && battle.delay < .5) assert.equal(battle.effects.length,0,'转段等待后特效应全部淡出');
    assert.ok(battle.foes.filter(e=>e.hp>0).length<=100);
    if (stage.id===1 && battle.expGained>0) {
      assert.ok(totalExp() > expStart, '击杀小怪应即时增加经验');
      killedExp = true;
    }
    if (stage.id===1 && i===3) {
      const cycle = () => { press({do:'speed'}); return battle.speed; };
      assert.deepEqual([cycle(),cycle(),cycle()], [4,6,2], '速度应 ×2 → ×4 → ×6 → ×2 循环');
      assert.equal(prefs.speed, 2, '切换倍速应写回设置');
      assert.equal(settings.saved, 3, '每次切换倍速都应保存设置');
    }
    if (stage.id!==7 || result) continue;
    if (i===5) {
      assert.ok(battle.stats.switches>=1, '自动托管应自动切换阵形');
      assert.notEqual(battle.form,'锋矢', '自动托管应切离初始阵形');
    }
    if (checkpoint.wave===2 && !resumed) {
      assert.ok(Object.values(checkpoint.team).every(h => !('uses' in h)), '换波检查点不应保存施法次数');
      const switches = checkpoint.stats.switches;
      XY.Battle.start(stage,checkpoint,'锋矢',true);
      assert.equal(battle.stats.switches,switches, '断点恢复保留切换次数');
      assert.equal(battle.form,checkpoint.formation, '断点恢复保留阵形');
      battle.team.forEach(h => { prevHp[h.id] = h.hp; });
      resumed=true;
    }
    if (battle.copies) click({target:{closest:sel=>sel.includes('ground')?root:null}});
  }
  assert.ok(result?.win,`第 ${stage.id} 难未通关，停在第 ${checkpoint.wave} 段`);
  if (stage.id===1) {
    assert.ok(killedExp, '首难战斗击杀小怪应获得经验');
    assert.ok(battle.expGained>0, '首难击杀经验应累计到日志统计');
    assert.equal(totalExp() - expStart, battle.expGained, '击杀经验应即时计入等级经验');
  }
  assert.deepEqual([...waves],[1,2,3]);
  if (stage.id===51) assert.ok(fogWing, '第 51 难妖王段自动阵形应选雁行避雾');
  const elapsed = steps*0.3;
  // 4-C1：此处只记录本 seed 的 minRatio，多 seed 门禁在文件末尾统一汇总断言（单 seed 观测模式仅记录）。
  minRatioByStage[stage.id] = minRatio;
  if (deaths) console.log(`  [deaths] seed=${requestedSeed} 第 ${stage.id} 难阵亡 ${deaths} 人次（minHp ${(minRatio*100).toFixed(1)}% / 耗时 ${elapsed.toFixed(1)}s）`);
  assert.ok(deaths <= 1, `第 ${stage.id} 难阵亡 ${deaths} 人次过多`);
  totalDeaths += deaths;
  (volTimes[stage.volume] = volTimes[stage.volume] || []).push(elapsed);
  (volMinHp[stage.volume] = volMinHp[stage.volume] || []).push(minRatio);
  if (stage.id<=3) {
    assert.ok(elapsed<=160, `第 ${stage.id} 难单人耗时 ${elapsed.toFixed(1)}s 过长`);
    assert.ok(fxBuddha>0, `第 ${stage.id} 难单人应出现佛光特效`);
    assert.ok(light, `第 ${stage.id} 难单人应触发佛光普照`);
  } else if (stage.id===4) {
    assert.equal(fxBuddha,0, '多人出战不应触发单人佛光');
  } else {
    assert.ok(elapsed>=60 && elapsed<=180, `第 ${stage.id} 难耗时 ${elapsed.toFixed(1)}s 越界`);
  }
  if (stage.id===81) assert.ok(elapsed>=100 && elapsed<=160, `第 81 难耗时 ${elapsed.toFixed(1)}s 越界`);
  assert.ok(result.earned>0);
  const rows = Object.values(result.stats.forms);
  assert.ok(rows.every(row=>Object.values(row).every(Number.isFinite)));
  if (!stage.environment) assert.ok(rows.reduce((sum,row)=>sum+row.kills,0)>=total);
  XY.Battle.stop();
  XY.State.reward(stage);
}
assert.strictEqual(named.size,17);
assert.deepStrictEqual(ranks,new Set([1,2,3,4]));
assert.deepStrictEqual(species,new Set('rat wolf tiger ox lion elephant eagle fish spider bug leopard rhino'.split(' ')));
for (let v = 1; v <= 9; v++) {
  const times = volTimes[v] || [];
  const avg = times.reduce((a,b)=>a+b,0) / times.length;
  const avgMin = volMinHp[v].reduce((a,b)=>a+b,0) / volMinHp[v].length;
  // 用户拍板 3-C1：护法圈碰撞圆半径统一（0.4.29）后第 1 卷均耗时 73.7s，区间下限由 75 改为 73；上限 135 不变。
  assert.ok(avg >= 73 && avg <= 135, `第 ${v} 卷均耗时 ${avg.toFixed(1)}s 越界`);
  assert.ok(avgMin >= 0.4, `第 ${v} 卷平均最低血量 ${(avgMin*100).toFixed(0)}% 过低`);
}
assert.ok(totalDeaths <= 1, `全通阵亡 ${totalDeaths} 人次过多（单 seed 硬上限 1）`);
// v0.4.37 护法圈突围：home() 质心内收（系数 .5）会过度聚拢，个别阵型位贴圆心被集火（曾致
//   第 63 难 SEED=23 minHp 0.0%、全通阵亡由 1 升到 2）。已由客户端主程在 battle.js home() 加入
//   「离圆心几何下限 MINR=6.5」真修复（designer 定档：不回退内收系数、不动 ringAspect Y 换算、不调敌伤）；
//   据此恢复：单 seed 硬上限 ≤1、4-C1 need=2/3、无夹具例外。逐关 `deaths ≤ 1`、卷均 minHp（七档校准后统一 ≥0.4）、卷均耗时 [73,135]、243 关多 seed minHp 与 difficulty 基线（官方入口重采）全部保留。
assert.ok(state.level > 1, '通关发奖应累计经验升级');
assert.ok(state.level <= XY.LEVEL.max, '等级不应超过上限');
// 倍速跨战斗持久化：新战斗沿用已保存速度，切换后写回设置。
prefs.speed = 6;
XY.Battle.start(XY.STAGES[0],null,'锋矢',true);
assert.equal(battle.speed, 6, '新战斗应沿用已保存倍速');
press({do:'speed'});
assert.equal(battle.speed, 2);
assert.equal(prefs.speed, 2, '切换倍速应写回设置');
XY.Battle.stop();
// 击杀小怪即时得经验；失败/撤退回滚本段未结算的击杀经验，防复活与重试刷取。
assert.ok(state.level < XY.LEVEL.max, '测试存档不应已满级');
const lvBase = state.level, expBase = state.exp, totalBase = totalExp();
result = null;
XY.Battle.start(XY.STAGES[0], null, '锋矢', false);
let clock3 = performance.now();
for (let i=0; i<600 && result===null; i++) {
  frame(clock3+=150);
  if (battle.kills > 0 && battle.expGained > 0) break;
}
assert.ok(battle.kills > 0 && battle.expGained > 0, '击杀小怪应即时获得经验');
assert.ok(totalExp() > totalBase, '击杀经验应立刻计入等级经验');
press({do:'pause'});
assert.equal(battle.paused, true, '撤退前应进入暂停');
press({do:'quit'});
assert.equal(result?.win, false, '撤退按失败结算');
assert.deepEqual([state.level, state.exp], [lvBase, expBase], '失败撤退应回滚本段未结算击杀经验');
assert.equal(totalExp(), totalBase, '失败撤退后总经验回到段首');
XY.Battle.stop();
// 阵形：手动托管不自动切阵且手动切阵有 3 秒冷却；自动托管按推荐自动切阵并同样进入冷却。
let clock2 = performance.now();
XY.Battle.start(XY.STAGES[6], null, '锋矢', false);
assert.equal(battle.auto, false, '手动托管状态');
for (let i=0; i<20 && !battle.over; i++) frame(clock2+=150);
assert.equal(battle.stats.switches, 0, '手动托管不应自动切阵');
assert.equal(battle.form, '锋矢', '手动托管保持所选阵形');
select('雁行'); select('龟甲');
assert.equal(battle.form, '雁行', '手动切阵生效且冷却中不可再切');
assert.equal(battle.stats.switches, 1, '手动切阵计一次切换');
XY.Battle.stop();
clock2 = performance.now();
XY.Battle.start(XY.STAGES[6], null, '锋矢', true);
let autoSwitched = false;
for (let i=0; i<40 && !battle.over; i++) {
  frame(clock2+=150);
  if (battle.stats.switches > 0) { autoSwitched = true; assert.ok(battle.formCd>0, '自动切阵后进入冷却'); break; }
}
assert.ok(autoSwitched, '自动托管应按推荐自动切阵');
assert.notEqual(battle.form, '锋矢', '自动切阵离开初始阵形');
XY.Battle.stop();
// 托管：点头像不关闭自动托管，选中期间仅该英雄暂停自动施法，手施或取消选中后恢复；自动模式下所有技能槽可自动施放。
let modeCalls = 0;
XY.UI.mode = () => { modeCalls++; };
clock2 = performance.now();
XY.Battle.start(XY.STAGES[6], null, '锋矢', true);
battle.t = 0.3;
frame(clock2+=100);
assert.ok(battle.foes.some(e=>e.hp>0), '首波小妖已出现');
battle.foes.forEach(e => { e.hp = e.max = 1e9; });
const wukong = battle.team.find(h => h.id==='wukong');
const other = battle.team.find(h => h.id!=='wukong' && h.hp>0);
assert.ok(wukong && other, '第 7 难应有悟空与队友');
const savedBefore = settings.saved;
press({do:'select', id:'wukong'});
assert.equal(battle.auto, true, '点选英雄不应关闭自动托管');
assert.equal(battle.selected?.id, 'wukong', '应选中悟空');
assert.equal(modeCalls, 0, '点选英雄不应写回托管设置');
assert.equal(settings.saved, savedBefore, '点选英雄不应触发设置保存');
wukong.hp = wukong.max; wukong.lock = 0; wukong.cd = [0,0,0];
other.hp = other.max*.7; other.lock = 0; other.cd = [0,0,0];
battle.t = 1.3;
frame(clock2+=50);
assert.ok(wukong.cd.every(cd => cd === 0), '手动接管期间悟空不应自动施法');
assert.ok(other.cd.some(cd => cd > 0), '其他英雄仍应自动施法');
wukong.hp = wukong.max; wukong.lock = 0; wukong.cd = [0,0,0];
press({do:'skill', id:'0'});
assert.ok(wukong.cd[0] > 0, '点选后手动施放悟空技能生效');
assert.equal(battle.selected, null, '手动施法后取消选中');
wukong.cd = [0,0,0]; wukong.lock = 0; wukong.hp = wukong.max;
battle.t = 2.1;
battle.ring.formUntil = 0;
Object.assign(battle.foes[0], battle.ringC);
frame(clock2+=50);
assert.ok(wukong.cd.some(cd => cd > 0), '取消接管后悟空恢复自动施法');
press({do:'mode'});
assert.equal(battle.auto, false, '托管按钮仍可切为手动');
assert.equal(modeCalls, 1, '托管按钮应回调 XY.UI.mode');
XY.Battle.stop();

const DONE_MSG = `通过 ${XY.STAGES.length} 难三段战斗（节奏/最低血量/阵亡）、击杀小怪即时经验与失败回滚、冷却制 3 槽技能、单人佛光缩放、倍速持久化、自动托管自动切阵、切阵冷却、点选英雄不关自动与断点恢复`;
if (singleSeed) {
  // 单 seed 观测模式：输出机器可读摘要（默认 3-seed 运行汇总用）；其余断言已全部执行。
  console.log('__BATTLE_SEED_SUMMARY__ ' + JSON.stringify({ seed: requestedSeed, minRatio: minRatioByStage, totalDeaths }));
  console.log(`${DONE_MSG}（单 seed 观测 ${requestedSeed}：minHp 门禁在默认无 SEED 运行汇总）`);
} else {
  Promise.all(childRuns).then(children => {
    const runs = [{ seed: requestedSeed, minRatio: minRatioByStage, totalDeaths }, ...children];
    // 4-C2：全通阵亡人次多 seed 判定（至多 1 个 seed 超过 1 人次、三 seed 合计 ≤4）
    const dList = runs.map(r => r.totalDeaths);
    assert.ok(dList.every(d => Number.isFinite(d)), `各 seed 应上报 totalDeaths（实际 ${dList.join('/')}）`);
    assert.ok(dList.filter(d => d <= 1).length >= 2 && dList.reduce((a, b) => a + b, 0) <= 4,
      `全通阵亡多 seed 判定未过（4-C2）：seeds ${runs.map(r => r.seed).join('/')} = ${dList.join('/')}（≤1 的 seed 需 ≥2/3、合计 ≤4）`);
    console.log(`全通阵亡多 seed 判定（4-C2）：seeds ${runs.map(r => r.seed).join('/')} = ${dList.join('/')}（≤1 占 ${dList.filter(d => d <= 1).length}/${dList.length}、合计 ${dList.reduce((a, b) => a + b, 0)} ≤4）`);
    const weak = [];
    const bad = [];
    // 4-C1：逐关多 seed 判定「≥2/3 seed ≥0.10 且均值 ≥0.10」，无任何夹具例外。
    // v0.4.37 突围第 63 难回归已由 battle.js home() 「离圆心几何下限 MINR=6.5」真修复，
    //   三 seed 全 243 关零阵亡、无关低于 10%；一次报出全部越界关，避免逐次重跑只能看到首个失败。
    for (const stage of XY.STAGES) {
      const ratios = runs.map(r => r.minRatio[stage.id]);
      const passCount = ratios.filter(r => r >= 0.10).length;
      const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
      const need = 2;
      if (!(passCount >= need && mean >= 0.10)) {
        bad.push(`第 ${stage.id} 难 ${ratios.map(r => (r * 100).toFixed(1) + '%').join('/')}（≥0.10 ${passCount}/${ratios.length}，需 ≥${need}，均值 ${(mean * 100).toFixed(1)}%）`);
      }
      if (passCount < ratios.length) {
        weak.push(`第 ${stage.id} 难 ${ratios.map(r => r.toFixed(3)).join('/')}（均值 ${mean.toFixed(3)}，${passCount}/${ratios.length} ≥0.10）`);
      }
    }
    assert.ok(!bad.length, `${bad.length} 关最低血量多 seed 判定未过（4-C1）：${bad.join('、')}`);
    console.log(`多 seed 最低血量判定（4-C1）：seeds ${MULTI_SEEDS.join('/')} 全 ${XY.STAGES.length} 难通过（≥2/3 ≥0.10 且均值 ≥0.10，无夹具例外）${weak.length ? '；依赖多 seed 兜底的关：' + weak.join('、') : ''}`);
    console.log(DONE_MSG);
  }).catch(err => {
    console.error(err && err.message || err);
    process.exitCode = 1;
  });
}
