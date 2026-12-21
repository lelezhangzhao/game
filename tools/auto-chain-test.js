// 全自动续关回归：过完一关自动进入下一关，失败停下并提示玩家介入，全通后结算。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 图字（glyphs.js）加载后 #screen 内文字被 .gx 块包裹：断言前还原 .sr-only 原文（架构 §2.10）
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });

const screen = { className:'', innerHTML:'', scrollTop:0, onclick:null, replaceChildren(){} };
const toast = { textContent:'', hidden:true };
global.window = global;
global.document = { getElementById: id => id === 'toast' ? toast : screen };
global.setTimeout = () => 1;
global.clearTimeout = () => {};

const stats = () => ({ switches:0, matched:0, forms:{
  锋矢:{time:10,damage:100,kills:10,saved:0}, 雁行:{time:0,damage:0,kills:0,saved:0},
  龟甲:{time:0,damage:0,kills:0,saved:0}, 锥形:{time:0,damage:0,kills:0,saved:0}
}});

for (const file of ['data','state','glyphs','ui']) {
  const name = path.join(__dirname, '../demo/js', file+'.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), {filename:name});
}
XY.Storage = { read: () => null, write: () => true };
assert.ok(XY.State.get() === null || true);
XY.State.load();
const state = XY.State.get();
let starts = [], stops = 0;
XY.Battle = {
  start(...args) { starts.push(args); },
  stop() { stops++; },
  isBattling: () => false
};
const prefs = { auto:true, autoNext:true, formation:'锋矢', sound:false, vibrate:false };
XY.Settings = { get: () => prefs, save(){} };
XY.Native = { keepAwake(){} };

// 1) 第 1 难通关 → 自动结算并入档，直接进入第 2 难。
state.run = { id:1, formation:'锋矢', point:{ wave:3, team:{}, earned:80, formation:'锋矢', stats:stats() }, failed:false, earned:80, stats:stats() };
XY.UI.end(true, 80, stats());
assert.equal(state.cleared[1], true, '第 1 难应已通关');
assert.equal(state.stage, 2, '当前难应推进到第 2 难');
assert.equal(state.run?.id, 2, '应自动建立第 2 难的行进');
assert.equal(state.run.failed, false);
assert.equal(starts.length, 1, '应直接开打第 2 难');
assert.equal(starts[0][0].id, 2);
assert.equal(screen.className, 'battle');
assert.match(toast.textContent, /自动前往/);
assert.match(toast.textContent, /升至 Lv\.3/, '首通发经验升级应在提示中体现');
assert.equal(state.level, 3, '通关奖励应连升至 3 级');
assert.equal(state.exp, 53, '首通 168 经验：余 53');
assert.equal(stops, 1, '结束旧战斗后应停帧');

// 2) 第 2 难失败 → 停止自动续行，展示介入提示，不自动开下一场。
state.run = { kind:'main', id:2, formation:'锋矢', point:{ wave:1, team:{}, earned:30, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:30, stats:stats() };
starts = [];
XY.UI.end(false, 30, stats());
assert.equal(state.run.id, 2);
assert.equal(state.run.failed, true, '失败应标记待处理');
assert.equal(starts.length, 0, '失败后不应自动进入下一关');
assert.equal(screen.className, 'story');
assert.match(screen.innerHTML, /全队倒下/);
assert.match(screen.innerHTML, /自动西行中断/);

// 3) 玩家介入：前五难首次失败免香火 → 免费续行；再通关 → 继续自动进入第 3 难。
const click = data => screen.onclick({ target: { closest: () => ({ dataset: { do: data } }) } });
click('play');
assert.equal(state.run.freeUsed, true, '前五难首次失败应标记免香火续行');
assert.equal(state.incense, 3, '免费续行不应消耗香火');
assert.equal(state.run.failed, false);
assert.equal(starts.length, 1, '复活后应重新开打第 2 难');
assert.equal(starts[0][0].id, 2);
assert.equal(starts[0][1].revived, true);
state.run.earned = 60;
XY.UI.end(true, 60, stats());
assert.equal(state.cleared[2], true);
assert.equal(state.run?.id, 3, '第 2 难过关后应自动进入第 3 难');
assert.equal(starts.length, 2);
assert.equal(starts[1][0].id, 3);

// 3b) 新手护持用完 / 第 6 难起失败 → 消耗香火复活。
state.run = { kind:'main', id:6, formation:'锋矢', point:{ wave:2, team:{}, earned:20, formation:'锋矢', stats:stats() }, failed:true, freeUsed:false, earned:20, stats:stats() };
starts = [];
XY.UI.home();
assert.match(screen.innerHTML, /香火复活/);
assert.equal(state.incense, 3);
click('play');
assert.equal(state.incense, 2, '第 6 难失败应消耗一份香火');
assert.equal(state.run.failed, false);
assert.equal(state.run.freeUsed, false, '付费复活不应标记免费');
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 6);
assert.equal(starts[0][1].revived, true);

// 4) 最后一难通关（全通）→ 展示九九归真结算页，不再自动续行。
for (const st of XY.STAGES) {
  if (st.id < 81) state.cleared[st.id] = true;
  else delete state.cleared[st.id];
}
state.stage = 81;
state.run = { id:81, formation:'锋矢', point:{ wave:1, team:{}, earned:100, formation:'锋矢', stats:stats() }, failed:false, earned:100, stats:stats() };
starts = [];
XY.UI.end(true, 100, stats());
assert.equal(state.cleared[81], true);
assert.equal(state.run, null, '全通后应清空行进');
assert.equal(starts.length, 0, '全通后不再自动开战');
assert.match(screen.innerHTML, /九九归真/);
assert.match(screen.innerHTML, /data-do="map"/, '全通结算应保留自选关卡入口');

// 5) 关闭自动续关（默认）：前沿首通停在结算页，提供前往下一难与自选关卡。
const s2 = XY.State.reset();
prefs.autoNext = false;
starts = [];
s2.run = { kind:'main', id:1, formation:'锋矢', point:{ wave:1, team:{}, earned:80, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:80, stats:stats() };
XY.UI.end(true, 80, stats());
assert.equal(s2.cleared[1], true);
assert.equal(s2.stage, 2, '结算后仍推进到下一难');
assert.equal(s2.run, null, '关闭自动续关后结算清除行程');
assert.equal(starts.length, 0, '关闭自动续关后不自动开战');
assert.match(ungx(screen.innerHTML), /第一难 · 已渡/);
assert.match(screen.innerHTML, /下一难/);
assert.match(screen.innerHTML, /前往下一难/);
assert.match(screen.innerHTML, /data-do="map"/);
assert.match(screen.innerHTML, /自选关卡/);
assert.match(toast.textContent, /等级提升/);

// 6) 重游已渡旧关：即使开启自动续关也不自动续行，展示再次挑战且不预告下一难。
for (let i = 2; i <= 28; i++) s2.cleared[i] = true;
s2.stage = 29;
prefs.autoNext = true;
starts = [];
s2.run = { kind:'main', id:28, formation:'锋矢', point:{ wave:1, team:{}, earned:300, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:300, stats:stats() };
XY.UI.end(true, 300, stats());
assert.equal(s2.cleared[28], true);
assert.equal(s2.stage, 29, '重游旧关不应把当前难带到别处');
assert.equal(s2.run, null, '重游旧关不自动建立下一难行程');
assert.equal(starts.length, 0, '重游旧关不自动开战');
assert.match(ungx(screen.innerHTML), /第二十八难 · 已渡/);
assert.match(screen.innerHTML, /再次挑战/);
assert.match(screen.innerHTML, /自选关卡/);
assert.ok(!/<span>下一难<\/span>/.test(ungx(screen.innerHTML)), '重游旧关不显示下一难');

process.stdout.write('通过自动续关与自选关卡（默认停在结算 / 开启自动下一难 / 失败停下提示 / 前五难免费续行 / 香火复活续行 / 全通结算 / 重游旧关不续行）\n', () => process.exit(0));
