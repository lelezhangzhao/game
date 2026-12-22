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
for (let i = 1; i <= 9; i++) s.cleared[i] = true;
s.cleared[27] = true;
s.stage = 10;
s.maxStage = 10;
s.silver = 50000;
s.meta.tickets = 10;
XY.Meta.boot(s, BASE);
const click = doStr => screen.onclick({ target: { closest: () => ({ dataset: { do: doStr } }) } });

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

// 历练：两副本三档难度；挑战 → 战斗参数注入 → 胜利结算 → 扫荡。
click('tab:dungeon');
assert.match(screen.innerHTML, /五庄观/);
assert.match(screen.innerHTML, /火焰山/);
assert.ok(screen.innerHTML.includes('data-do="fight-garden-0"'));
assert.ok(screen.innerHTML.includes('data-do="sweep-forge-2"'));
assert.match(ungx(screen.innerHTML), /data-do="fight-garden-0"[^>]*>[\s\S]*?assets\/icons\/fight\.webp[\s\S]*?btn-tx">挑战</, '副本挑战应带图标 fight');
assert.match(ungx(screen.innerHTML), /data-do="sweep-garden-0"[^>]*>[\s\S]*?assets\/icons\/sweep\.webp[\s\S]*?btn-tx">扫荡</, '副本扫荡应带图标 sweep');
const leftGarden = XY.Dungeon.leftOf(s, 'garden');
click('fight-garden-0');
assert.equal(starts.length, 1, '应开始副本战斗');
assert.equal(starts[0][0].dungeon, 'garden');
assert.equal(starts[0][4].dungeon, true, '应传入副本 battleOpts');
assert.equal(starts[0][4].bossHpFactor, 60);
assert.equal(s.run.kind, 'dungeon');
assert.equal(screen.className, 'battle');
XY.UI.end(true, 0, {});
assert.equal(s.run, null, '副本胜利后应清空 run');
assert.match(screen.innerHTML, /历练告捷/);
assert.match(screen.innerHTML, /首次通关/);
assert.match(ungx(screen.innerHTML), /data-do="again"[^>]*>[\s\S]*?assets\/icons\/retry\.webp[\s\S]*?btn-tx">再次挑战</, '副本告捷再次挑战应带图标 retry');
assert.equal(XY.Dungeon.leftOf(s, 'garden'), leftGarden - 1);
assert.equal(s.meta.activity.counts.dungeon, 4, '副本活跃每日上限 4 次');
click('back');
assert.match(screen.innerHTML, /历练/);
assert.ok(screen.innerHTML.includes('data-do="sweep-garden-0"'));
const silverBeforeSweep = s.silver;
const toastBeforeSweep = toast.textContent; // node 桩 toast.hidden 不可靠，只断言 textContent 未变
const randBeforeSweep = Math.random;
Math.random = () => 0.99; // 不触发果园 30% 概率强化符，保证结果条文案确定
click('sweep-garden-0');
Math.random = randBeforeSweep;
assert.equal(toast.textContent, toastBeforeSweep, '扫荡成功不再弹 toast');
assert.doesNotMatch(toast.textContent, /扫荡完成/);
assert.match(screen.innerHTML, /data-view="历练"/, 'metaPage 应输出 data-view');
assert.equal((screen.innerHTML.match(/class="dw-result"/g) || []).length, 1, '全页唯一 .dw-result');
assert.ok(ungx(screen.innerHTML).includes('上次扫荡 · 人参果园·凡：银两 +4000、经验 +200　今日剩余 0 次'), '扫荡结果条文案（剩余次数取当前）');
assert.match(ungx(screen.innerHTML), /class="badge"[^>]*>今日剩余 0 次</, '果园徽章应更新为今日剩余 0 次');
assert.ok(screen.innerHTML.indexOf('data-diff="garden-0"') < screen.innerHTML.indexOf('class="dw-result"'), '结果条位于被扫行之后');
assert.ok(s.silver >= silverBeforeSweep + 4000);

// 副本失败不扣次数。
const leftForge = XY.Dungeon.leftOf(s, 'forge');
click('fight-forge-0');
assert.equal(starts.length, 2);
assert.equal(starts[1][0].dungeon, 'forge');
XY.UI.end(false, 0, {});
assert.equal(s.run, null);
assert.match(screen.innerHTML, /挑战失败/);
assert.match(screen.innerHTML, /次数未扣除/);
assert.equal(XY.Dungeon.leftOf(s, 'forge'), leftForge, '副本失败不扣次数');
click('back');
assert.match(screen.innerHTML, /火焰山/);

// 炼器坊首通后扫荡：同名强化符在结果条聚合为一条（aggRewards）。
click('fight-forge-0');
const randBeforeForgeWin = Math.random;
Math.random = () => 0.99;
XY.UI.end(true, 0, {});
Math.random = randBeforeForgeWin;
assert.match(screen.innerHTML, /历练告捷/);
click('back');
assert.match(screen.innerHTML, /火焰山/);
assert.ok(screen.innerHTML.includes('data-do="sweep-forge-0"'));
const toastBeforeForgeSweep = toast.textContent;
const randBeforeForgeSweep = Math.random;
Math.random = () => 0.99;
click('sweep-forge-0');
Math.random = randBeforeForgeSweep;
assert.equal(toast.textContent, toastBeforeForgeSweep, 'forge 扫荡成功不再弹 toast');
assert.equal((screen.innerHTML.match(/class="dw-result"/g) || []).length, 1, 'forge 扫荡后全页唯一 .dw-result');
assert.ok(ungx(screen.innerHTML).includes('上次扫荡 · 炼器坊·凡：强化符 20% ×2、功德 +40、经验 +300　今日剩余 0 次'), 'forge 结果条聚合同名强化符');
assert.ok(!ungx(screen.innerHTML).includes('强化符 20% ×1、强化符 20% ×1'), '同名强化符不重复展开');
assert.match(ungx(screen.innerHTML), /class="badge"[^>]*>今日剩余 0 次</, '炼器坊徽章应更新为今日剩余 0 次');
assert.ok(screen.innerHTML.indexOf('data-diff="forge-0"') < screen.innerHTML.indexOf('class="dw-result"'), 'forge 结果条位于被扫行之后');

// 万象 → 寻宝：单抽扣令并展示结果与记录。
click('tab:world');
assert.match(screen.innerHTML, /顺风耳/);
assert.match(screen.innerHTML, /<div class="world-grid">/);
assert.equal((screen.innerHTML.match(/class="world-card/g) || []).length, 3, '万象应有 3 张卡片');
for (const ic of ['gacha', 'wardrobe', 'codex']) {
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
for (const [doKey, ic] of [['toggle:auto', 'auto'], ['toggle:autoNext', 'auto'], ['toggle:music', 'sound'], ['toggle:sound', 'sound'], ['cloud', 'cloud'], ['feedback', 'mail'], ['copy', 'diag'], ['back', 'back']]) {
  assert.match(screen.innerHTML, new RegExp('data-do="' + doKey + '"[^>]*>[\\s\\S]*?assets/icons/' + ic + '\\.webp'), '我的页按钮 ' + doKey + ' 应带 3D 图标 ' + ic);
}
assert.equal(screen.className, 'story');
click('tab:home');
assert.equal(screen.className, 'camp');
assert.match(screen.innerHTML, /hub hub3/);

console.log('通过 5 页签与客栈/签到/活跃/离线/历练/寻宝/时装/图鉴 UI 流程回归（含 3D 图标）');
