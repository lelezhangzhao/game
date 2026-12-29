// 5 页签与客栈/签到/活跃/离线/历练/寻宝/时装/图鉴 UI 流程回归（无浏览器 DOM stub）
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 图字（glyphs.js）加载后文本被 .gx 块包裹：断言前还原 .sr-only 原文（架构 §2.10）
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });
const screen = { className: '', innerHTML: '', scrollTop: 0, onclick: null, replaceChildren() {}, querySelector: () => null };
const toast = { textContent: '', hidden: true };
global.window = global;
global.document = { getElementById: id => id === 'toast' ? toast : screen };
global.setTimeout = () => 1;
global.clearTimeout = () => {};
global.navigator = {};
for (const file of ['data', 'fashion', 'meta', 'state', 'gacha', 'dungeon', 'portraits', 'glyphs', 'icons', 'ui', 'ui-meta']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
XY.Storage = { read: () => null, write: () => true };
XY.Settings = { get: () => ({ v: 2, auto: true, autoNext: false, formation: '锋矢', sound: false, music: true, vibrate: false }), save() {} };
XY.Native = { keepAwake() {} };
XY.Cloud = { status: () => '本地', open() {} };
XY.Bag = { open() {} };
const starts = [];
XY.Battle = { start(...args) { starts.push(args); }, stop() {}, isBattling: () => false, hint: () => '应对之策' };
const s = XY.State.load();
const BASE = Date.now();
const click = doStr => screen.onclick({ target: { closest: () => ({ dataset: { do: doStr } }) } });
XY.UI.home();
assert.match(screen.innerHTML, /data-do="goMarket"[^>]*aria-label="商城"/);
click('goMarket');
assert.match(ungx(screen.innerHTML), /商城/);
for (const key of ['mh-tab-all', 'mh-tab-silver', 'mh-tab-merit', 'mh-tab-essence']) {
  assert.ok(screen.innerHTML.includes(`data-do="${key}"`), '商城控件 ' + key);
}
assert.ok(!screen.innerHTML.includes('mh-filter') && !ungx(screen.innerHTML).includes('只看可购'), '商城已移除只看可购筛选');
assert.doesNotMatch(screen.innerHTML, /data-do="(?:mh-tab-ingot|ingotLoad|buy-silver5)"/);
click('mh-tab-silver');
assert.match(screen.innerHTML, /data-do="mh-view-buy-silver5"/);
click('mh-view-buy-silver5');
assert.match(screen.innerHTML, /data-do="buy-silver5"/);
assert.ok(XY.UI.back());
assert.doesNotMatch(screen.innerHTML, /data-do="buy-silver5"/);
assert.match(screen.innerHTML, /data-do="mh-view-buy-silver5"/);
assert.ok(XY.Gacha.offers(s).every(e => e.price > 0));
assert.equal(XY.Meta.unlocked(s, 'gacha'), false);
click('back');
assert.equal(screen.className, 'camp');
for (let i = 1; i <= 9; i++) s.cleared[i] = true;
s.cleared[27] = true;
s.stage = 10;
s.maxStage = 10;
s.silver = 50000;
s.meta.tickets = 10;
XY.Meta.boot(s, BASE);

// 首页：5 页签 + 3 按钮（取经图/装备/队伍）。
XY.UI.home();
assert.equal(screen.className, 'camp');
assert.match(screen.innerHTML, /tabbar/);
assert.match(screen.innerHTML, /data-do="tab:inn"/);
assert.match(screen.innerHTML, /data-do="tab:profile"/);
assert.match(screen.innerHTML, /hub hub3/);
assert.equal((screen.innerHTML.match(/class="unit/g) || []).length, 4);
for (const [ic, glyph] of [['west', '行'], ['inn', '栈'], ['trial', '历'], ['world', '象'], ['profile', '我']]) {
  assert.match(screen.innerHTML, new RegExp('assets/icons/' + ic + '\\.webp'), '首页应渲染 3D 页签图标 ' + ic);
  assert.ok(ungx(screen.innerHTML).includes('ico3d-fb">' + glyph + '<'), '页签应保留汉字兜底 ' + glyph);
}
// 首页三按钮改为图文牌匾：图标 + 汉字 + 兜底汉字 + 无障碍标签。
assert.equal((screen.innerHTML.match(/class="hub-plaque"/g) || []).length, 3, '首页应有 3 枚牌匾');
for (const [action, icon, text, glyph] of [['map', 'map', '取经图', '图'], ['bag', 'bag', '装备', '装'], ['team', 'team', '队伍', '队']]) {
  const re = new RegExp('<button class="hub-plaque" data-do="' + action + '" aria-label="' + text + '">[\\s\\S]*?assets/icons/' + icon + '\\.webp[\\s\\S]*?ico3d-fb">' + glyph + '<[\\s\\S]*?class="hub-tx">' + text + '<');
  assert.match(ungx(screen.innerHTML), re, '牌匾 ' + text + ' 应为图标+汉字形式');
}
assert.match(ungx(screen.innerHTML), /data-do="prepare"[^>]*>[\s\S]*?assets\/icons\/march\.webp[\s\S]*?btn-tx">整备出发</, '首页整备出发应带 3D 图标 march');

// 客栈 → 6 个 NPC，签到 / 活跃 / 离线可用。
click('tab:inn');
assert.equal(screen.className, 'meta');
assert.match(screen.innerHTML, /客栈/);
for (const [key, ic] of [['sign', 'sign'], ['offline', 'offline'], ['goDungeon', 'dungeon'], ['goGacha', 'gacha'], ['goWardrobe', 'wardrobe'], ['goCodex', 'codex']]) {
  assert.ok(screen.innerHTML.includes('data-do="' + key + '"'), '客栈应有入口 ' + key);
  assert.match(screen.innerHTML, new RegExp('assets/icons/' + ic + '\\.webp'), 'NPC 应用 3D 图标 ' + ic);
}
assert.equal((screen.innerHTML.match(/class="npc[ "]/g) || []).length, 6, '客栈应有 6 张 NPC 竖牌');

click('goMarket');
assert.match(ungx(screen.innerHTML), /商城/);
const marketBefore = JSON.stringify(s);
for (const [tab, key] of [['silver', 'buy-silver5'], ['merit', 'buy-charm5'], ['essence', 'redeem-tang_changan']]) {
  click('mh-tab-' + tab);
  assert.ok(screen.innerHTML.includes(`data-do="mh-view-${key}"`));
  assert.ok(!screen.innerHTML.includes(`data-do="${key}"`));
  click('mh-view-' + key);
  assert.ok(screen.innerHTML.includes(`data-do="${key}"`));
  if (tab === 'essence') assert.match(screen.innerHTML, /mh-preview/);
  click('mh-close');
  assert.doesNotMatch(screen.innerHTML, /mh-sheet/);
  assert.equal(JSON.stringify(s), marketBefore, '查看及取消不改变存档');
}
click('tab:inn');

// 签到。
click('sign');
assert.match(screen.innerHTML, /签到/);
assert.ok(screen.innerHTML.includes('data-do="signNow"'));
assert.match(ungx(screen.innerHTML), /class="wide has-ico" data-do="activity">[\s\S]*?assets\/icons\/activity\.webp[\s\S]*?btn-tx">日常 · 周常活跃/, '签到页活跃入口应带图标 activity');
assert.match(ungx(screen.innerHTML), /data-do="signNow"[^>]*>[\s\S]*?assets\/icons\/sign\.webp[\s\S]*?btn-tx">今日签到</, '签到按钮应带图标 sign');
click('signNow');
assert.match(toast.textContent, /签到成功/);
assert.ok(s.meta.sign.last, '签到应写入 last');
assert.match(screen.innerHTML, /今日已签/);

// 活跃：先凑满 100 点，再领 30 宝箱与一键领取。
XY.Meta.record(s, 'stage', 2, BASE);
XY.Meta.record(s, 'dungeon', 4, BASE);
click('activity');
assert.match(screen.innerHTML, /今日活跃/);
assert.ok(screen.innerHTML.includes('data-do="chest-30"'));
assert.match(screen.innerHTML, /data-do="chest-30"[^>]*>[\s\S]*?assets\/icons\/claim\.webp/, '宝箱应带领取图标 claim');
assert.match(screen.innerHTML, /data-do="weekChest"[^>]*>[\s\S]*?assets\/icons\/claim\.webp/, '周宝箱应带领取图标 claim');
assert.match(ungx(screen.innerHTML), /data-do="claimAll"[^>]*>[\s\S]*?assets\/icons\/claim\.webp[\s\S]*?btn-tx">一键领取</, '一键领取应带图标 claim');
click('chest-30');
assert.match(toast.textContent, /已领取/);
assert.ok(s.meta.activity.claimed.includes(30));
const ticketsBefore = s.meta.tickets;
click('claimAll');
assert.match(toast.textContent, /已领取/);
assert.ok(s.meta.activity.claimed.includes(60));
assert.ok(s.meta.activity.claimed.includes(100));
assert.ok(s.meta.tickets > ticketsBefore, '100 宝箱应给寻宝令');
// 无可领奖励时一键领取应禁用（节点已 disabled），node 桩直接触发 action 验证空态防御 toast 保留。
assert.match(screen.innerHTML, /data-do="claimAll"[^>]*\bdisabled\b/, '无可领时一键领取应禁用');
click('claimAll');
assert.match(toast.textContent, /暂无可领取奖励/, 'claimAll 空态防御保留');
click('back'); // 回签到
assert.match(screen.innerHTML, /签到/);
click('back'); // 回客栈
assert.match(screen.innerHTML, /class="npc-grid"/);

// 离线收益（8 小时）。
s.meta.offline.at = Date.now() - 8 * 3600e3;
click('offline');
assert.match(screen.innerHTML, /离线收益/);
assert.ok(screen.innerHTML.includes('data-do="claim"'));
assert.match(ungx(screen.innerHTML), /data-do="claim"[^>]*>[\s\S]*?assets\/icons\/claim\.webp[\s\S]*?btn-tx">领取离线收益</, '离线收益领取应带图标 claim');
click('claim');
assert.match(toast.textContent, /领取成功/);
assert.ok(s.meta.activity.counts.offline >= 1);

// 历练：单副本共享 12 档（3 段同页分段）；客栈 NPC → 锁卡/分段/禁用条件 → 挑战 → 告捷 → 失败 → 扫荡 → 切段 → tierBack → Lv.120 段 2。
click('back'); // 离线段 → 客栈
assert.equal(screen.className, 'meta');
assert.match(screen.innerHTML, /class="npc-grid"/);
assert.ok(ungx(screen.innerHTML).includes('十二档 · 每十级一档'), '客栈说书人 NPC 副标题应为「十二档 · 每十级一档」');
s.level = 15;
s.exp = 0;
const startsBefore = starts.length;
const dgHtml = () => ungx(screen.innerHTML);
const rowHtml = i => {
  const html = dgHtml();
  const at = html.indexOf('data-tier="' + i + '"');
  if (at < 0) return '';
  const next = html.indexOf('data-tier="', at + 1);
  return html.slice(at, next < 0 ? html.length : next);
};
click('tab:dungeon');
assert.equal(screen.className, 'meta');
assert.ok(screen.innerHTML.includes('data-view="历练"'), 'metaPage 应输出 data-view="历练"');
assert.match(dgHtml(), /<h2>历练<\/h2>/);
assert.match(screen.innerHTML, /class="tabbar"/);
assert.match(screen.innerHTML, /data-do="tab:dungeon" class="on" aria-pressed="true"/);
assert.equal((screen.innerHTML.match(/class="dw-card/g) || []).length, 1, '历练应只剩 1 张副本卡');
assert.ok(screen.innerHTML.includes('data-dungeon="daily"'), '卡片应带 data-dungeon="daily"');
assert.ok(!screen.innerHTML.includes('class="dw-card locked"'), '已解锁不应出现锁卡');
assert.ok(!dgHtml().includes('五庄观') && !dgHtml().includes('火焰山'), '旧两副本名称不应再出现');

// 3 段分段按钮：默认段 0（Lv.15），同时只应有 1 个高亮。
assert.equal((dgHtml().match(/class="seg on"/g) || []).length, 1, '同时只应有 1 个分段高亮');
assert.ok(dgHtml().includes('<button data-do="tier-seg-0" class="seg on" aria-pressed="true">第1至4档</button>'), '段 0 按钮应高亮');
assert.ok(dgHtml().includes('<button data-do="tier-seg-1" class="seg" aria-pressed="false">第5至8档</button>'), '段 1 按钮应未选中');
assert.ok(dgHtml().includes('<button data-do="tier-seg-2" class="seg" aria-pressed="false">第9至12档</button>'), '段 2 按钮应未选中');
assert.match(dgHtml(), /class="badge">今日剩余 2 次</, '徽章应显示今日剩余 2 次');
// 当前段仅 4 行（档 1..4），不含段外档位。
for (let i = 0; i < 4; i++) assert.ok(screen.innerHTML.includes('data-tier="' + i + '"'), '段 0 应渲染第 ' + (i + 1) + ' 档');
assert.ok(!screen.innerHTML.includes('data-tier="4"'), '段 0 不应渲染第 5 档');

// 行内容与禁用条件：Lv.15 仅档 1 可挑战；未首通不可扫荡。
assert.ok(rowHtml(0).includes('<b>第1档 · Lv.10</b>'), '第 1 档行应显示 第1档 · Lv.10');
assert.ok(rowHtml(0).includes('装备 100%'), '未首通行装备 chip 应为 100%');
assert.ok(!rowHtml(0).includes('已首通'), '未首通不应显示已首通');
assert.match(rowHtml(0), /data-do="fight-0"[^>]*>[\s\S]*?assets\/icons\/fight\.webp[\s\S]*?btn-tx">挑战</, '副本挑战应带图标 fight');
assert.match(rowHtml(0), /data-do="sweep-0"[^>]*>[\s\S]*?assets\/icons\/sweep\.webp[\s\S]*?btn-tx">扫荡</, '副本扫荡应带图标 sweep');
assert.ok(rowHtml(0).includes('<button class="has-ico" data-do="fight-0">'), '档 1 有次数且等级达标应可挑战');
assert.ok(rowHtml(0).includes('<button class="has-ico" data-do="sweep-0" disabled>'), '未首通时扫荡应禁用');
assert.ok(rowHtml(1).includes('<b>第2档 · Lv.20</b>'), '第 2 档行应显示 第2档 · Lv.20');
for (const i of [1, 2, 3]) {
  assert.ok(rowHtml(i).includes('data-do="fight-' + i + '" disabled>'), 'Lv.' + (10 * (i + 1)) + ' 档等级未达应禁用挑战');
  assert.ok(rowHtml(i).includes('data-do="sweep-' + i + '" disabled>'), 'Lv.' + (10 * (i + 1)) + ' 档等级未达应禁用扫荡');
}

// 挑战 → 战斗参数注入（第 1 档 Lv.10：bg 2 / dps 718 / damage 63.8）。
click('fight-0');
assert.equal(starts.length, startsBefore + 1, '应开始副本战斗');
assert.equal(starts[startsBefore][0].dungeon, 'daily');
assert.equal(starts[startsBefore][0].diff, 0);
assert.equal(starts[startsBefore][0].lv, 10);
assert.equal(starts[startsBefore][4].dungeon, true, '应传入副本 battleOpts');
assert.equal(starts[startsBefore][4].bossHpFactor, 60);
assert.equal(starts[startsBefore][4].bg, 2);
assert.equal(starts[startsBefore][4].dps, 718);
assert.equal(starts[startsBefore][4].damage, 63.8);
assert.equal(s.run.kind, 'dungeon');
assert.equal(s.run.dungeon, 'daily');
assert.equal(s.run.diff, 0);
assert.equal(screen.className, 'battle');

// 告捷：首通必掉装（Math.random 固定 0.99 → 装备行 公共戒指 · 良 · …；强化符 20%）。
const randBeforeWin = Math.random;
Math.random = () => 0.99;
XY.UI.end(true, 0, {});
Math.random = randBeforeWin;
assert.equal(s.run, null, '副本胜利后应清空 run');
assert.equal(s.meta.dungeon.cleared['daily:0'], true, '首通应写入 cleared daily:0');
assert.equal(s.meta.dungeon.left, 1, '通关应扣 1 次');
assert.equal(screen.className, 'meta');
assert.match(ungx(screen.innerHTML), /<h2>历练告捷<\/h2>/);
assert.ok(ungx(screen.innerHTML).includes('<h2>说书人 · 历练 · 第1档 · Lv.10</h2>'), '告捷标题应为 说书人 · 历练 · 第N档 · Lv.10N');
assert.ok(ungx(screen.innerHTML).includes('首次通关！已解锁该档扫荡。'), '首通应显示扫荡解锁文案');
assert.ok(ungx(screen.innerHTML).includes('<span>获得奖励</span><b>银两 +4000、强化符 20% ×1、功德 +10、经验 +200、公共戒指 · 良 · '), '告捷奖励应含资源行与首通装备行');
assert.ok(ungx(screen.innerHTML).includes('<span>今日剩余次数</span><b>1 次</b>'), '告捷应显示今日剩余次数 1 次');
assert.ok(ungx(screen.innerHTML).includes('<span>通关标记</span><b>首次通关</b>'), '告捷应标记首次通关');
assert.match(ungx(screen.innerHTML), /data-do="again"[^>]*>[\s\S]*?assets\/icons\/retry\.webp[\s\S]*?btn-tx">再次挑战</, '副本告捷再次挑战应带图标 retry');
assert.equal(s.meta.activity.counts.dungeon, 4, '副本活跃每日上限 4 次');

// 返回历练：保留段 0；首通行显示已首通 + 装备 50%、扫荡解禁。
click('back');
assert.equal(screen.className, 'meta');
assert.ok(screen.innerHTML.includes('data-view="历练"'));
assert.equal((dgHtml().match(/class="seg on"/g) || []).length, 1);
assert.ok(dgHtml().includes('<button data-do="tier-seg-0" class="seg on" aria-pressed="true">第1至4档</button>'), '返回历练应停留在当前段 0');
assert.match(dgHtml(), /class="badge">今日剩余 1 次</, '返回历练后徽章应为今日剩余 1 次');
assert.ok(rowHtml(0).includes('已首通'), '首通行应显示已首通');
assert.ok(rowHtml(0).includes('装备 50%'), '已首通行装备 chip 应为 50%');
assert.ok(rowHtml(0).includes('<button class="has-ico" data-do="sweep-0">'), '首通后有次数应可扫荡');

// 挑战失败：文案 + 不扣次数。
const leftBeforeFail = XY.Dungeon.leftOf(s);
click('fight-0');
assert.equal(starts.length, startsBefore + 2);
assert.equal(starts[startsBefore + 1][0].dungeon, 'daily');
assert.equal(starts[startsBefore + 1][0].diff, 0);
XY.UI.end(false, 0, {});
assert.equal(s.run, null);
assert.equal(XY.Dungeon.leftOf(s), leftBeforeFail, '副本失败不扣次数');
assert.equal(s.meta.dungeon.left, leftBeforeFail, '副本失败不扣次数');
assert.equal(screen.className, 'meta');
assert.ok(ungx(screen.innerHTML).includes('<h2>说书人 · 历练 · 第1档 · Lv.10</h2>'), '失败页标题应为 说书人 · 历练 · 第N档 · Lv.10N');
assert.ok(ungx(screen.innerHTML).includes('挑战失败，次数未扣除。'), '失败页文案');
assert.ok(ungx(screen.innerHTML).includes('副本只在通关时消耗次数。可重新挑战，或返回历练页换一档。'), '失败页无惩罚重来说明');
assert.match(ungx(screen.innerHTML), /data-do="retry"[^>]*>[\s\S]*?assets\/icons\/retry\.webp[\s\S]*?btn-tx">重新挑战</, '失败页重新挑战应带图标 retry');
click('back');
assert.ok(screen.innerHTML.includes('data-view="历练"'));
assert.match(dgHtml(), /class="badge">今日剩余 1 次</, '失败返回后次数仍为 1');

// 扫荡：不弹 toast、全页唯一 .dw-result、聚合资源行、剩余次数 0。
const silverBeforeSweep = s.silver;
const toastBeforeSweep = toast.textContent; // node 桩 toast.hidden 不可靠，只断言 textContent 未变
const randBeforeSweep = Math.random;
Math.random = () => 0.99; // 固化强化符 20% 与「非首通 50% 闸门不掉装」
click('sweep-0');
Math.random = randBeforeSweep;
assert.equal(toast.textContent, toastBeforeSweep, '扫荡成功不再弹 toast');
assert.doesNotMatch(toast.textContent, /扫荡完成/);
assert.equal(screen.className, 'meta');
assert.match(screen.innerHTML, /data-view="历练"/, 'metaPage 应输出 data-view');
assert.equal((screen.innerHTML.match(/class="dw-result"/g) || []).length, 1, '全页唯一 .dw-result');
assert.ok(ungx(screen.innerHTML).includes('上次扫荡 · 第1档：银两 +4000、强化符 20% ×1、功德 +10、经验 +200　今日剩余 0 次'), '扫荡结果条文案（剩余次数取当前）');
assert.match(dgHtml(), /class="badge">今日剩余 0 次</, '徽章应更新为今日剩余 0 次');
assert.ok(screen.innerHTML.indexOf('data-tier="0"') < screen.innerHTML.indexOf('class="dw-result"'), '结果条位于被扫行之后');
assert.ok(s.silver >= silverBeforeSweep + 4000);
assert.equal(XY.Dungeon.leftOf(s), 0, '扫荡应扣 1 次至 0');
// 次数用尽：段内全部 fight/sweep 禁用。
for (let i = 0; i < 4; i++) {
  assert.ok(rowHtml(i).includes('data-do="fight-' + i + '" disabled>'), '次数用尽时档 ' + (i + 1) + ' 挑战应禁用');
  assert.ok(rowHtml(i).includes('data-do="sweep-' + i + '" disabled>'), '次数用尽时档 ' + (i + 1) + ' 扫荡应禁用');
}

// 切段：同页重绘（不新增第二跳），仅展示该段 4 档。
click('tier-seg-1');
assert.equal(screen.className, 'meta');
assert.match(ungx(screen.innerHTML), /<h2>历练<\/h2>/);
assert.equal((screen.innerHTML.match(/data-view="历练"/g) || []).length, 1);
assert.match(screen.innerHTML, /class="tabbar"/);
assert.equal((dgHtml().match(/class="seg on"/g) || []).length, 1, '切段后仍只有 1 个分段高亮');
assert.ok(dgHtml().includes('<button data-do="tier-seg-1" class="seg on" aria-pressed="true">第5至8档</button>'), '切段后段 1 高亮');
assert.ok(dgHtml().includes('<button data-do="tier-seg-0" class="seg" aria-pressed="false">第1至4档</button>'), '段 0 取消高亮');
for (let i = 4; i < 8; i++) assert.ok(screen.innerHTML.includes('data-tier="' + i + '"'), '段 1 应渲染档 ' + (i + 1));
assert.ok(!screen.innerHTML.includes('data-tier="0"'), '段 1 不应渲染第 1 档');
assert.ok(!screen.innerHTML.includes('data-tier="8"'), '段 1 不应渲染第 9 档');
assert.ok(rowHtml(4).includes('<b>第5档 · Lv.50</b>'), '第 5 档行应显示 第5档 · Lv.50');
assert.equal((screen.innerHTML.match(/class="dw-result"/g) || []).length, 0, '切段后结果条不残留');

// tierBack 顺序：非默认段 → 默认段 → 山门。
click('back');
assert.equal(screen.className, 'meta');
assert.ok(dgHtml().includes('<button data-do="tier-seg-0" class="seg on" aria-pressed="true">第1至4档</button>'), 'tierBack 应先回到默认段');
assert.ok(screen.innerHTML.includes('data-tier="0"'));
click('back');
assert.equal(screen.className, 'camp', '默认段再按返回应回山门');

// Lv.120 高段：默认段 2（第 9–12 档），装备 chip 100%/50%、禁用条件、未首通扫荡拒绝。
s.level = 120;
s.exp = 0;
s.meta.dungeon.left = 2;
s.meta.dungeon.cleared['daily:8'] = true;
click('tab:dungeon');
assert.equal(screen.className, 'meta');
assert.ok(dgHtml().includes('<button data-do="tier-seg-2" class="seg on" aria-pressed="true">第9至12档</button>'), 'Lv.120 默认段应为段 2');
for (let i = 8; i < 12; i++) assert.ok(screen.innerHTML.includes('data-tier="' + i + '"'), '段 2 应渲染档 ' + (i + 1));
assert.match(dgHtml(), /class="badge">今日剩余 2 次</, '重置次数后徽章应为 2 次');
assert.ok(rowHtml(8).includes('<b>第9档 · Lv.90</b>'), '第 9 档行应显示 第9档 · Lv.90');
assert.ok(rowHtml(8).includes('已首通'), '档 9 已首通');
assert.ok(rowHtml(8).includes('装备 50%'), '已首通档 9 装备 chip 应为 50%');
assert.ok(rowHtml(8).includes('<button class="has-ico" data-do="sweep-8">'), '已首通档 9 可扫荡');
assert.ok(rowHtml(11).includes('<b>第12档 · Lv.120</b>'), '第 12 档行应显示 第12档 · Lv.120');
assert.ok(!rowHtml(11).includes('已首通'), '档 12 未首通');
assert.ok(rowHtml(11).includes('装备 100%'), '未首通档 12 装备 chip 应为 100%');
assert.ok(rowHtml(11).includes('<button class="has-ico" data-do="fight-11">'), '档 12 可挑战');
assert.ok(rowHtml(11).includes('data-do="sweep-11" disabled>'), '档 12 未首通扫荡禁用');
assert.ok(rowHtml(9).includes('data-do="sweep-9" disabled>'), '未首通档 10 扫荡禁用');

// 未首通扫荡（node 桩直接触发 action）应 toast 拒绝且不扣次数。
click('sweep-11');
assert.equal(toast.textContent, '首次通关后才可扫荡');
assert.equal(XY.Dungeon.leftOf(s), 2, '未首通扫荡不得扣次数');

// 切段后切页签：tab('dungeon') 应重置回默认段；切段后返回先回默认段。
click('tier-seg-0');
assert.ok(dgHtml().includes('<button data-do="tier-seg-0" class="seg on" aria-pressed="true">第1至4档</button>'));
click('back'); // 非默认段 → 回默认段 2
assert.ok(dgHtml().includes('<button data-do="tier-seg-2" class="seg on" aria-pressed="true">第9至12档</button>'), 'tierBack 应回默认段 2');
click('tier-seg-0');
click('tab:dungeon');
assert.ok(dgHtml().includes('<button data-do="tier-seg-2" class="seg on" aria-pressed="true">第9至12档</button>'), 'tab(dungeon) 应重置段为默认段');

// 第 12 档通关：告捷 + 首通装备 + 次数扣 1；返回保留段 2。
click('fight-11');
assert.equal(starts.length, startsBefore + 3);
assert.equal(starts[startsBefore + 2][0].dungeon, 'daily');
assert.equal(starts[startsBefore + 2][0].diff, 11);
assert.equal(starts[startsBefore + 2][0].lv, 120);
assert.equal(starts[startsBefore + 2][4].dps, 1486);
assert.equal(starts[startsBefore + 2][4].damage, 260.4);
assert.equal(screen.className, 'battle');
const randBefore12 = Math.random;
Math.random = () => 0.99;
XY.UI.end(true, 0, {});
Math.random = randBefore12;
assert.equal(s.run, null);
assert.equal(s.meta.dungeon.cleared['daily:11'], true);
assert.equal(XY.Dungeon.leftOf(s), 1);
assert.match(ungx(screen.innerHTML), /<h2>历练告捷<\/h2>/);
assert.ok(ungx(screen.innerHTML).includes('<h2>说书人 · 历练 · 第12档 · Lv.120</h2>'), '档 12 告捷标题');
assert.ok(ungx(screen.innerHTML).includes('首次通关！已解锁该档扫荡。'), '档 12 首通文案');
assert.ok(ungx(screen.innerHTML).includes('银两 +80000'), '档 12 告捷应含银两 +80000');
click('back');
assert.equal(screen.className, 'meta');
assert.ok(dgHtml().includes('<button data-do="tier-seg-2" class="seg on" aria-pressed="true">第9至12档</button>'), '告捷返回应保留段 2');
assert.ok(rowHtml(11).includes('已首通'), '档 12 通关后应显示已首通');
assert.ok(rowHtml(11).includes('装备 100%'), '第 12 档恒必掉，装备 chip 恒为 100%');
assert.ok(rowHtml(11).includes('<button class="has-ico" data-do="sweep-11">'), '档 12 首通后可扫荡');
click('back');
assert.equal(screen.className, 'camp');

// 未解锁总入口：仅显示锁卡（无 tier-seg / fight- / sweep- / 档位行）。
const keepDungeonCleared = s.cleared;
s.cleared = {};
click('tab:dungeon');
assert.equal(screen.className, 'meta');
assert.match(ungx(screen.innerHTML), /<h2>历练<\/h2>/);
assert.ok(screen.innerHTML.includes('data-view="历练"'));
assert.equal((screen.innerHTML.match(/class="dw-card/g) || []).length, 1, '未解锁仍只有 1 张卡');
assert.ok(screen.innerHTML.includes('class="dw-card locked"'), '未解锁应渲染锁卡');
assert.ok(ungx(screen.innerHTML).includes('未解锁'), '锁卡应显示未解锁徽章');
assert.ok(ungx(screen.innerHTML).includes('通关第9难解锁 · 十二档挑战：Lv.10 - Lv.120'), '锁卡应提示解锁条件与 12 档范围');
assert.ok(!screen.innerHTML.includes('tier-seg'), '锁卡不应渲染分段按钮');
assert.ok(!screen.innerHTML.includes('data-do="fight-'), '锁卡不应渲染挑战按钮');
assert.ok(!screen.innerHTML.includes('data-do="sweep-'), '锁卡不应渲染扫荡按钮');
assert.ok(!screen.innerHTML.includes('class="diff-row"'), '锁卡不应渲染档位行');
click('back');
s.cleared = keepDungeonCleared;
assert.equal(screen.className, 'camp');

// 万象 → 寻宝：单抽扣令并展示结果与记录。
click('tab:world');
assert.match(screen.innerHTML, /货郎/);
assert.match(screen.innerHTML, /<div class="world-grid">/);
assert.equal((screen.innerHTML.match(/class="world-card/g) || []).length, 4, '万象应有 4 张卡片（寻宝/时装/图鉴/套装图鉴）');
for (const ic of ['gacha', 'wardrobe', 'codex', 'equip']) {
  assert.match(screen.innerHTML, new RegExp('assets/icons/' + ic + '\\.webp'), '万象卡片应用 3D 图标 ' + ic);
}
const keepCleared = s.cleared;
s.cleared = {};
XY.MetaUI.world();
assert.match(screen.innerHTML, /class="world-card locked" disabled/, '未解锁万象卡应渲染锁定竖牌');
assert.match(ungx(screen.innerHTML), /通关第9难解锁/);
s.cleared = keepCleared;
XY.MetaUI.world();
click('goGacha');
assert.match(screen.innerHTML, /乾坤袋/);
assert.match(ungx(screen.innerHTML), /data-do="pullT1"[^>]*>[\s\S]*?assets\/icons\/gacha\.webp[\s\S]*?btn-tx">寻宝令 · 单抽</, '寻宝按钮应带图标 gacha');
assert.match(screen.innerHTML, /data-do="redeem-[^"]+"[^>]*>[\s\S]*?assets\/icons\/exchange\.webp/, '灵蕴兑换应带图标 exchange');
assert.match(screen.innerHTML, /data-do="buy-[^"]+"[^>]*>[\s\S]*?assets\/icons\/exchange\.webp/, '功德兑换应带图标 exchange');
const ticketBeforePull = s.meta.tickets;
click('pullT1');
assert.match(toast.textContent, /寻宝完成/);
assert.equal(s.meta.tickets, ticketBeforePull - 1);
assert.equal(s.meta.gacha.history.length, 1);
assert.ok(screen.innerHTML.includes('本次寻宝'));
click('back');
assert.match(screen.innerHTML, /万象/);

// 时装：获得 → 穿戴 → 试穿零战力。
click('goWardrobe');
assert.match(screen.innerHTML, /fit-grid/);
const ownedChangan = s.meta.wardrobe.owned.includes('tang_changan');
const glamourBefore = XY.Fashion.glamour(s);
if (!ownedChangan) XY.Fashion.grant(s, 'tang_changan');
XY.MetaUI.wardrobe();
assert.ok(screen.innerHTML.includes('data-do="wear-tang_changan"'));
assert.match(ungx(screen.innerHTML), /data-do="wear-tang_changan"[^>]*>[\s\S]*?assets\/icons\/wardrobe\.webp[\s\S]*?btn-tx">穿戴</, '穿戴按钮应带图标 wardrobe');
click('wear-tang_changan');
assert.match(toast.textContent, /已换上/);
assert.equal(s.meta.wardrobe.equipped.tang, 'tang_changan');
assert.equal(XY.Fashion.glamour(s), ownedChangan ? glamourBefore : glamourBefore + 30);
click('back');

// 图鉴：里程碑领取 + 已降服条目展示。
click('goCodex');
assert.match(screen.innerHTML, /西游图鉴/);
assert.match(screen.innerHTML, /图鉴里程碑/);
s.meta.codex.boss = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
XY.MetaUI.codex();
assert.ok(screen.innerHTML.includes('已降服'));
assert.match(ungx(screen.innerHTML), /data-do="codex-10"[^>]*>[\s\S]*?assets\/icons\/claim\.webp[\s\S]*?btn-tx">领取</, '图鉴里程碑领取应带图标 claim');
click('codex-10');
assert.match(toast.textContent, /里程碑奖励/);
assert.ok(s.meta.codex.claimed.includes(10));
click('back');

// 我的：显示货币/风华值/版本，并能切回西行。
click('tab:profile');
assert.match(screen.innerHTML, /行者/);
assert.match(screen.innerHTML, /功德/);
assert.match(screen.innerHTML, /风华值/);
assert.ok(screen.innerHTML.includes(XY.VERSION), '我的页应显示当前版本号 ' + XY.VERSION);
for (const [doKey, ic] of [['toggle:auto', 'auto'], ['toggle:music', 'sound'], ['toggle:sound', 'sound'], ['cloud', 'cloud'], ['feedback', 'mail'], ['copy', 'diag'], ['back', 'back']]) {
  assert.match(screen.innerHTML, new RegExp('data-do="' + doKey + '"[^>]*>[\\s\\S]*?assets/icons/' + ic + '\\.webp'), '我的页按钮 ' + doKey + ' 应带 3D 图标 ' + ic);
}
assert.equal(screen.className, 'story');
click('tab:home');
assert.equal(screen.className, 'camp');
assert.match(screen.innerHTML, /hub hub3/);

console.log('通过 5 页签与客栈/签到/活跃/离线/历练/寻宝/时装/图鉴 UI 流程回归（含 3D 图标）');
