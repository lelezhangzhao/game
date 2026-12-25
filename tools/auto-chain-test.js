// 双模式自动续关回归：主线（main）逐关自动续关直到失败/81/下一关不可挑战；选关重玩（farm）通关自动重打同关；旧档无 mode 走主线。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 图字（glyphs.js）加载后 #screen 内文字被 .gx 块包裹：断言前还原 .sr-only 原文（架构 §2.10）
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });

const screen = { className:'', innerHTML:'', scrollTop:0, onclick:null, replaceChildren(){ this.innerHTML = ''; }, querySelector(){ return {}; } };
const toast = { textContent:'', hidden:true };
global.window = global;
global.document = { getElementById: id => id === 'toast' ? toast : screen };
global.setTimeout = () => 1;
global.clearTimeout = () => {};
global.navigator = { vibrate: false };

const stats = () => ({ switches:0, matched:0, forms:{
  锋矢:{time:10,damage:100,kills:10,saved:0}, 雁行:{time:0,damage:0,kills:0,saved:0},
  龟甲:{time:0,damage:0,kills:0,saved:0}, 锥形:{time:0,damage:0,kills:0,saved:0}
}});

for (const file of ['data','state','glyphs','battle','ui']) {
  const name = path.join(__dirname, '../demo/js', file+'.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), {filename:name});
}
XY.Storage = { read: () => null, write: () => true };
assert.ok(XY.State.get() === null || true);
XY.State.load();
let state = XY.State.get();
XY.portrait = () => 'assets/portraits/test.webp';
let starts = [], stops = 0;
assert.equal(XY.Battle.stagePower(XY.STAGES[0], '锋矢').ratio, 1);
for (const stage of XY.STAGES) {
  const result = XY.Battle.stagePower(stage, '锋矢');
  assert.ok(Number.isFinite(result.ratio) && result.ratio > 0);
  assert.equal(result.recommended.heroes.length, Math.min(4, Math.max(1, stage.id - 2)));
}
XY.Battle = {
  stagePower: XY.Battle.stagePower,
  start(...args) { starts.push(args); },
  stop() { stops++; },
  isBattling: () => false,
  hint: () => '应对之策',
  counts: () => ['小妖 3', '小妖 5', '妖将 2']
};
// 设置不再含 autoNext（我的页开关已移除）。
const prefs = { auto:true, formation:'锋矢', sound:false, vibrate:false };
XY.Settings = { get: () => prefs, save(){} };
XY.Native = { keepAwake(){} };
const click = data => screen.onclick({ target: { closest: () => ({ dataset: { do: data } }) } });

// 1) 新档（无 autoNext）第 1 难通关 → 主线自动续关并入档，直接进入第 2 难；主线 run 不写 mode。
state = XY.State.reset();
assert.equal('autoNext' in prefs, false, '设置对象不应再有 autoNext');
starts = [];
state.run = { id:1, formation:'锋矢', point:{ wave:3, team:{}, earned:80, formation:'锋矢', stats:stats() }, failed:false, earned:80, stats:stats() };
XY.UI.end(true, 80, stats());
assert.equal(state.cleared[1], true, '第 1 难应已通关');
assert.equal(state.stage, 2, '当前难应推进到第 2 难');
assert.equal(state.run?.id, 2, '应自动建立第 2 难的行进');
assert.equal(state.run.failed, false);
assert.equal('mode' in state.run, false, '主线自动续关不应写 mode');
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

// 4) 主线最后一难首通（全通）→ 九九归真结算，不再自动续行，且无“下一难”行/无“前往下一难”按钮。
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
assert.equal(screen.className, 'story');
assert.match(screen.innerHTML, /九九归真/);
assert.match(screen.innerHTML, /data-do="map"/, '全通结算应保留自选关卡入口');
assert.match(ungx(screen.innerHTML), /再次挑战/);
assert.ok(!/下一难/.test(ungx(screen.innerHTML)), '全通结算不应有“下一难”行');
assert.ok(!/前往下一难/.test(ungx(screen.innerHTML)), '全通结算不应有“前往下一难”按钮');

// 4b) 主线 81 重游（旧档无 mode）→ 同样停结算，不循环重开、仍为九九归真且无下一难。
state.cleared[81] = true;
state.stage = 81;
state.run = { kind:'main', id:81, formation:'锋矢', point:{ wave:1, team:{}, earned:100, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:100, stats:stats() };
starts = [];
XY.UI.end(true, 100, stats());
assert.equal(state.cleared[81], true);
assert.equal(state.run, null, '主线 81 重游结算应清空行进');
assert.equal(starts.length, 0, '主线 81 重游不应自动开战');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /第八十一难 · 已渡/);
assert.match(screen.innerHTML, /九九归真/);
assert.match(screen.innerHTML, /data-do="map"/);
assert.match(ungx(screen.innerHTML), /再次挑战/);
assert.ok(!/下一难/.test(ungx(screen.innerHTML)), '主线 81 重游不应显示“下一难”');
assert.ok(!/前往下一难/.test(ungx(screen.innerHTML)), '主线 81 重游不应显示“前往下一难”');

// 5) 主线 17→18 试炼未满足（内存态：cleared 1..17 缺 14）→ 停结算；自选关卡定位 18 展示锁因。
state = XY.State.reset();
for (let i = 1; i <= 17; i++) if (i !== 14) state.cleared[i] = true;
state.keys = [6, 7, 13, 16].map(id => XY.STAGES[id - 1].key); // 已渡关补钥匙（定风丹/照妖镜/开山斧/芭蕉扇）
state.stage = 18;
state.run = { kind:'main', id:17, formation:'锋矢', point:{ wave:3, team:{}, earned:300, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:300, stats:stats() };
starts = [];
XY.UI.end(true, 300, stats());
assert.equal(state.cleared[17], true);
assert.equal(XY.State.canChallenge(18), false, '缺第 14 难时试炼 18 不可挑战');
assert.equal(state.run, null, '下一关不可挑战时应停结算');
assert.equal(starts.length, 0, '下一关不可挑战时不应自动开战');
assert.equal(state.stage, 14, '结算后当前难应落到最早未渡且可挑战的第 14 难');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /第十七难 · 已渡/);
assert.match(ungx(screen.innerHTML), /再次挑战/);
assert.match(screen.innerHTML, /data-do="map"/);
assert.match(ungx(screen.innerHTML), /自选关卡/);
assert.ok(!/下一难/.test(ungx(screen.innerHTML)), '锁定结算不应显示“下一难”行');
assert.ok(!/前往下一难/.test(ungx(screen.innerHTML)), '锁定结算不应显示“前往下一难”');
click('map');
const atlas18 = ungx(screen.innerHTML);
assert.match(atlas18, /取经图/);
assert.match(atlas18, /火云洞/);
assert.match(atlas18, /须渡本卷前八难/);
assert.equal(state.stage, 14, '查看锁因不应改变当前难');

// 5b) 主线 15→16 缺钥匙（内存态：keys 为空）→ 停结算；自选关卡定位 16 展示锁因。
state = XY.State.reset();
for (let i = 1; i <= 15; i++) state.cleared[i] = true;
state.keys = [];
state.stage = 16;
state.run = { kind:'main', id:15, formation:'锋矢', point:{ wave:3, team:{}, earned:300, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:300, stats:stats() };
starts = [];
XY.UI.end(true, 300, stats());
assert.equal(state.cleared[15], true);
assert.equal(XY.State.canChallenge(16), false, '缺定风丹时第 16 难不可挑战');
assert.equal(state.run, null, '缺钥匙时下一关不可挑战应停结算');
assert.equal(starts.length, 0, '缺钥匙时不应自动开战');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /第十五难 · 已渡/);
assert.match(ungx(screen.innerHTML), /再次挑战/);
assert.match(screen.innerHTML, /data-do="map"/);
assert.ok(!/下一难/.test(ungx(screen.innerHTML)), '缺钥匙结算不应显示“下一难”行');
assert.ok(!/前往下一难/.test(ungx(screen.innerHTML)), '缺钥匙结算不应显示“前往下一难”');
click('map');
const atlas16 = ungx(screen.innerHTML);
assert.match(atlas16, /取经图/);
assert.match(atlas16, /翠云山/);
assert.match(atlas16, /先取定风丹/);

// 6) 旧档无 mode 重游 28（按主线处理）→ 下一关可挑战时自动进入第 29 难，run 仍不写 mode。
state = XY.State.reset();
for (let i = 1; i <= 28; i++) state.cleared[i] = true;
state.stage = 29;
state.run = { kind:'main', id:28, formation:'锋矢', point:{ wave:1, team:{}, earned:300, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:300, stats:stats() };
starts = [];
XY.UI.end(true, 300, stats());
assert.equal(state.cleared[28], true);
assert.equal(state.stage, 29, '重游旧关不应把当前难带到别处');
assert.equal(state.run?.id, 29, '旧档无 mode 重游 28 应自动进入第 29 难');
assert.equal('mode' in state.run, false, '旧档走主线续关仍不写 mode');
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 29);
assert.equal(screen.className, 'battle');
assert.match(toast.textContent, /自动前往 第二十九难/);

// 7) farm 模式重游 28 → 通关自动重打同关（连续两次都同关），不推进下一难、run 带 mode:'farm'。
state = XY.State.reset();
for (let i = 1; i <= 28; i++) state.cleared[i] = true;
state.stage = 29;
state.run = { kind:'main', id:28, mode:'farm', formation:'锋矢', point:{ wave:3, team:{}, earned:300, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:300, stats:stats() };
starts = [];
XY.UI.end(true, 300, stats());
assert.equal(state.run?.id, 28, 'farm 重游应重打第 28 难');
assert.equal(state.run.mode, 'farm', 'farm 重游应保留 mode');
assert.equal(state.run.point, null, '自动重打应清除断点');
assert.equal(state.run.freeUsed, false);
assert.equal(state.run.failed, false);
assert.equal(state.stage, 29, 'farm 重游不应把当前难带偏');
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 28);
assert.equal(screen.className, 'battle');
assert.match(toast.textContent, /自动重打 第二十八难 西梁女国/);
XY.UI.end(true, 200, stats());
assert.equal(starts.length, 2);
assert.equal(starts[1][0].id, 28, '连续通关仍重打同一关');
assert.equal(state.run?.id, 28);
assert.equal(state.run.mode, 'farm');
assert.equal(state.run.point, null);
assert.match(toast.textContent, /自动重打 第二十八难 西梁女国/);

// 8) farm 首通未渡自由章节 10 → 正常发首通奖励，仍自动重打第 10 难，当前难推进到 11。
state = XY.State.reset();
for (let i = 1; i <= 9; i++) state.cleared[i] = true;
state.stage = 10;
state.run = { kind:'main', id:10, mode:'farm', formation:'锋矢', point:{ wave:1, team:{}, earned:100, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:100, stats:stats() };
starts = [];
XY.UI.end(true, 100, stats());
assert.equal(state.cleared[10], true, 'farm 首通应标记通关并发放首通奖励');
assert.equal(state.run?.id, 10, 'farm 首通后应自动重打第 10 难');
assert.equal(state.run.mode, 'farm');
assert.equal(state.stage, 11, '首通后当前难应推进到 11');
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 10);
assert.equal(screen.className, 'battle');
assert.match(toast.textContent, /自动重打 第十难/);

// 9) farm 81 → 通关仍自动重打第 81 难，不出现「九九归真」停结算。
state = XY.State.reset();
for (let i = 1; i <= 80; i++) state.cleared[i] = true;
state.stage = 81;
state.run = { kind:'main', id:81, mode:'farm', formation:'锋矢', point:{ wave:1, team:{}, earned:100, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:100, stats:stats() };
starts = [];
XY.UI.end(true, 100, stats());
assert.equal(state.cleared[81], true);
assert.equal(state.run?.id, 81, 'farm 81 应自动重打第 81 难');
assert.equal(state.run.mode, 'farm');
assert.equal(state.stage, 81, 'farm 81 当前难保持 81');
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 81);
assert.equal(screen.className, 'battle');
assert.ok(!/九九归真/.test(ungx(screen.innerHTML)), 'farm 81 不应出现九九归真结算');
assert.match(toast.textContent, /自动重打 第八十一难/);

// 10) farm 失败/复活保 mode；失败结算回营再次挑战仍保留 farm。
state = XY.State.reset();
for (let i = 1; i <= 28; i++) state.cleared[i] = true;
state.stage = 29;
state.run = { kind:'main', id:28, mode:'farm', formation:'锋矢', point:{ wave:2, team:{}, earned:120, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:120, stats:stats() };
starts = [];
XY.UI.end(false, 120, stats());
assert.equal(state.run.failed, true, 'farm 失败应标记待处理');
assert.equal(state.run.mode, 'farm', 'farm 失败应保留 mode');
assert.equal(state.run.id, 28);
assert.equal(state.incense, 3, '失败本身不消耗香火');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /全队倒下/);
assert.match(ungx(screen.innerHTML), /香火复活/);
click('play');
assert.equal(state.incense, 2, '香火复活应消耗一份香火');
assert.equal(state.run.failed, false);
assert.equal(state.run.mode, 'farm', 'farm 复活后应保留 mode');
assert.equal(state.run.point.revived, true);
assert.equal(starts.length, 1);
assert.equal(starts[0][0].id, 28);
assert.equal(screen.className, 'battle');
XY.UI.end(false, 150, stats());
assert.equal(state.run.failed, true, '再次失败应回到恢复页');
assert.equal(state.run.mode, 'farm');
assert.equal(state.incense, 2, '失败不重复扣香火');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /全队倒下/);
const silverBeforeLeave = state.silver;
click('leave');
assert.equal(state.run, null, '失败结算回营应清除 run');
assert.equal(state.silver, silverBeforeLeave + 75, '失败结算应返还 50% 已获银两 (150→75)');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /第二十八难 · 回营/);
assert.match(ungx(screen.innerHTML), /再次挑战/);
assert.match(screen.innerHTML, /data-do="next"/);
assert.match(screen.innerHTML, /data-do="back"/);
assert.match(screen.innerHTML, /data-do="bag"/);
assert.ok(!/下一难/.test(ungx(screen.innerHTML)), '失败结算不应显示“下一难”行');
assert.ok(!/前往下一难/.test(ungx(screen.innerHTML)), '失败结算不应显示“前往下一难”');
click('next');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /西梁女国 · 战前/);
click('enter');
assert.equal(state.run?.id, 28, '再次挑战应重新开打第 28 难');
assert.equal(state.run.mode, 'farm', '失败结算回营后再次挑战应保留 farm');
assert.equal(starts.length, 2);
assert.equal(starts[starts.length - 1][0].id, 28);
assert.equal(screen.className, 'battle');

// 11) farm 手动停止回营：失败→结算回营→回营地停止；未失败→恢复页→放弃本场→回营地停止；均不再自动开战。
state = XY.State.reset();
for (let i = 1; i <= 28; i++) state.cleared[i] = true;
state.stage = 29;
state.run = { kind:'main', id:28, mode:'farm', formation:'锋矢', point:{ wave:2, team:{}, earned:120, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:120, stats:stats() };
starts = [];
toast.textContent = '';
XY.UI.end(false, 120, stats());
assert.equal(state.run?.failed, true, 'farm 失败应进入恢复页等待手动停止');
assert.equal(state.run.mode, 'farm');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /全队倒下/);
click('leave');
assert.equal(state.run, null, 'farm 失败结算回营应清除 run（手动停止）');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /第二十八难 · 回营/);
assert.equal(starts.length, 0, 'farm 失败结算不应自动开战');
click('back');
assert.equal(screen.className, 'camp', '结算页回营地应停在营地');
assert.equal(state.run, null, '回营地后 run 应保持为空（不自动重开 farm）');
assert.equal(starts.length, 0, '回营地后不应自动开战');
assert.match(ungx(screen.innerHTML), /第二十九难/, '营地应停留在第 29 难');
assert.ok(!/自动重打/.test(ungx(screen.innerHTML)), '营地不应出现“自动重打”文案');
assert.ok(!/自动重打/.test(toast.textContent), '手动停止后不应触发“自动重打”提示');

// 11b) farm 未失败（有检查点）→ 从营地进恢复页（继续取经）→ 放弃本场 → 回营地停止。
state.run = { kind:'main', id:28, mode:'farm', formation:'锋矢', point:{ wave:2, team:{}, earned:120, formation:'锋矢', stats:stats() }, failed:false, freeUsed:false, earned:120, stats:stats() };
starts = [];
click('tab:home');
assert.equal(screen.className, 'story');
assert.match(ungx(screen.innerHTML), /继续取经/);
assert.match(ungx(screen.innerHTML), /放弃本场/);
click('leave');
assert.match(ungx(screen.innerHTML), /放弃本场/);
assert.match(screen.innerHTML, /data-do="discard"/);
assert.equal(state.run?.mode, 'farm', '确认放弃前 run 仍保留 farm');
click('discard');
assert.equal(state.run, null, '放弃本场应清除 run');
assert.equal(screen.className, 'camp', '放弃本场后应回到营地');
assert.equal(starts.length, 0, '放弃本场不应自动开战');
assert.match(ungx(screen.innerHTML), /第二十九难/, '放弃回营后营地应停留在第 29 难');
assert.ok(!/自动重打/.test(ungx(screen.innerHTML)), '放弃回营后不应出现“自动重打”文案');

process.stdout.write('通过双模式自动续关与选关重玩（新档主线自动续行 / 失败停下提示 / 前五难免费续行 / 香火复活续行 / 主线 81 全通与重游停结算 / 17→18 试炼缺 14 与 15→16 缺钥匙停结算并展示锁因 / 旧档无 mode 重游进下一难 / farm 同关重打含 81 / farm 首通未渡章节 / farm 失败复活保 mode 与再次挑战保留 farm / farm 手动停止回营）\n', () => process.exit(0));
