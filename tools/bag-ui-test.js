// 装备页回归：方案 A 立绘环绕法阵（角色立绘 / 九槽 3D 环绕 / 部位高亮 / 一键强化与特效 / 子页流程）
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.join(__dirname, '..');
const toasts = [];
const sounds = [];
const timers = [];
let writes = 0;

function makeRoot() {
  return {
    dataset: {},
    innerHTML: '',
    onclick: null,
    querySelector: () => ({ scrollTop: 0 }),
    querySelectorAll: () => []
  };
}
const screen = {
  className: '',
  _html: '',
  firstElementChild: null,
  get innerHTML() { return this._html; },
  set innerHTML(v) {
    this._html = v;
    if (v.includes('xy-bag')) this.firstElementChild = makeRoot();
  }
};

global.window = global;
global.document = { getElementById: id => id === 'screen' ? screen : null };
global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
global.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].cleared = true; };

for (const file of ['data', 'fashion', 'meta', 'state', 'portraits', 'icons', 'bag']) {
  const name = path.join(ROOT_DIR, 'demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
XY.Storage = { read: () => null, write: () => { writes++; return true; } };
XY.Settings = { get: () => ({ vibrate: false }) };
XY.UI = { toast: msg => toasts.push(msg) };
XY.Sound = { play: (name, vol) => sounds.push(name) };

const s = XY.State.load();
s.heroes = ['tang', 'wukong'];
s.silver = 2000;
s.slots.weapon.items = [
  { uid: 1, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '金箍棒', set: 'qujing', from: 3 },
  { uid: 2, slot: 'weapon', q: 3, school: 'burst', affixes: { crit: 5, atk: 4 }, name: '九环锡杖', set: 'huoyun', from: 5 }
];
s.slots.weapon.equipped = 0;
s.slots.head.items = [
  { uid: 3, slot: 'head', q: 1, school: 'guard', affixes: { hp: 20 }, name: '毗卢帽', set: 'qujing', from: 1 }
];
s.slots.head.equipped = 0;

const clickEl = (bag, disabled) => ({
  disabled: !!disabled,
  dataset: { bag },
  closest(sel) { return sel === '[data-bag]' ? this : null; }
});
let onBackCalls = 0;
XY.Bag.open(() => { onBackCalls++; });
const root = screen.firstElementChild;
assert.ok(root, '打开行囊应渲染 .xy-bag 根节点');
const click = (bag, disabled) => root.onclick({ target: clickEl(bag, disabled) });
const html = () => root.innerHTML;
const heroImg = () => (html().match(/class="eq-hero"><img src="([^"]+)"/) || [])[1];
const count = (re) => (html().match(re) || []).length;

// 1) 初始为装备主页：标题/返回/银两 + 角色立绘 + 法阵 + 九槽 3D 环绕 + 异宝 + 一键强化。
assert.equal(root.dataset.page, 'gear');
assert.match(html(), /装备 · 九槽/);
assert.match(html(), /class="eq-top"/);
assert.match(html(), /class="eq-back has-ico" data-bag="back">[\s\S]*?assets\/icons\/back\.webp[\s\S]*?btn-tx">返回</);
assert.match(html(), /银两 2000/);
assert.equal(count(/data-bag="hero:/g), 4, '应有 4 个角色切换 chip');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:tang"[^>]*aria-pressed="true"/);
assert.match(html(), /class="eq-hero-chip absent"[^>]*data-bag="hero:bajie"/);
assert.match(html(), /九槽全队共享/);
assert.match(html(), /class="eq-rune"/, '应渲染法阵 SVG');
assert.match(html(), /class="eq-stage" data-slot="weapon" data-kind="gear"/, '初始应选中多藏品槽 weapon');
assert.equal(count(/class="eq-slot/g), 9, '应渲染全部九槽');
assert.equal(count(/class="eq-face"/g), 9, '九槽各有 3D 面层');
assert.equal(count(/class="eq-part"/g), 6, '立绘应有 6 个装备部位高亮');
for (const p of ['head', 'body', 'shoe', 'weapon', 'neck', 'ring']) {
  assert.match(html(), new RegExp('data-part="' + p + '"'), '缺部位 ' + p);
}
assert.equal(count(/eq-slot eq-relic/g), 3, '底部应有法宝/坐骑/宠物三异宝格');
assert.equal(heroImg(), XY.portrait('tang', XY.Fashion.skinFor(s, 'tang')), '应显示唐僧立绘');
assert.match(html(), /alt="唐僧"/);
assert.match(html(), /class="eq-slot chosen q2" data-bag="slot:weapon"/, '选中槽应带 chosen 与品质色');
assert.match(html(), /class="eq-cta" data-bag="auto"/);
assert.match(html(), /一键强化 <em>九槽<\/em>/);
assert.match(html(), /class="eq-cta"[\s\S]*?assets\/icons\/enhance\.webp/);
assert.match(html(), /data-bag="autoslot"[^>]*>[\s\S]*?assets\/icons\/enhance\.webp[\s\S]*?btn-tx">本槽连强</);
assert.doesNotMatch(html(), /data-bag="autoall"|>全部九槽</, '旧的全部九槽按钮应改为本槽连强');
assert.match(html(), /九槽同为 \+0 · 各强 1 次 · 最多 2000 两 · 不含符/);
assert.match(html(), /class="eq-detail" aria-live="polite">[\s\S]*灵 · 金箍棒[\s\S]*取经人套/, '详情应展示在穿装备');
assert.match(html(), /data-bag="presets"/);
assert.match(html(), /data-bag="compare"/);
assert.match(html(), /data-bag="enhance"/);
for (const ic of ['preset', 'compare', 'enhance']) assert.match(html(), new RegExp('assets/icons/' + ic + '\\.webp'), '装备页底栏应含 3D 图标 ' + ic);

// 2) 切换角色：chip 选中态与立绘同步，槽位不变（全队共享）。
click('hero:wukong');
assert.equal(root.dataset.page, 'gear');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:wukong"[^>]*aria-pressed="true"/);
assert.match(html(), /class="eq-hero-chip"[^>]*data-bag="hero:tang"/);
assert.equal(heroImg(), XY.portrait('wukong', XY.Fashion.skinFor(s, 'wukong')), '应切换为悟空立绘');
assert.notEqual(heroImg(), XY.portrait('tang', null));
click('hero:bajie');
assert.match(html(), /class="eq-hero-chip on absent"[^>]*data-bag="hero:bajie"/, '未入队角色也可切换展示');

// 3) 切换槽位：法阵舞台 data-slot、选中态与详情同步；异宝槽可展示空态。
click('slot:head');
assert.match(html(), /class="eq-stage" data-slot="head" data-kind="gear"/);
assert.match(html(), /class="eq-slot chosen q1" data-bag="slot:head"/);
assert.match(html(), /良 · 毗卢帽/);
click('slot:relic');
assert.match(html(), /class="eq-stage" data-slot="relic" data-kind="relic"/);
assert.match(html(), /法宝槽为空/);
assert.match(html(), /class="eq-slot eq-relic chosen empty" data-bag="slot:relic"/);

// 4) 比较换装子页：候选切换 → 确认换上 → 回装备页。
click('slot:weapon');
click('compare');
assert.equal(root.dataset.page, 'compare');
assert.match(html(), /比较 · 武器槽/);
assert.match(html(), /class="eq-back has-ico" data-bag="back">[\s\S]*?assets\/icons\/back\.webp[\s\S]*?btn-tx">装备</);
assert.equal(count(/data-bag="item:/g), 2, '武器槽应列出 2 件藏品');
assert.match(html(), /data-bag="equip"[^>]*>[\s\S]*?assets\/icons\/check\.webp[\s\S]*?btn-tx">确认换上</);
const writesBeforeEquip = writes;
click('item:1');
assert.match(html(), /data-bag="item:1" class="chosen has-ico"[\s\S]*?assets\/icons\/equip\.webp/, '选中的候选装备应保留 chosen 态并带 equip 图标');
click('equip');
assert.equal(s.slots.weapon.equipped, 1, '应换上第二件武器');
assert.equal(root.dataset.page, 'gear');
assert.match(html(), /仙 · 九环锡杖/);
assert.equal(writes, writesBeforeEquip + 1, '换装应落盘一次');

// 5) 预设子页：保存当前 → 换回旧装 → 一键换套恢复。
click('presets');
assert.equal(root.dataset.page, 'presets');
assert.match(html(), /套装 · 预设/);
assert.equal(count(/data-bag="store:/g), 3);
assert.match(html(), /data-bag="apply:0"[^>]*disabled/, '空预设的「一键换套」应禁用');
click('store:0');
assert.match(toasts[toasts.length - 1], /已记录当前穿戴/);
assert.equal(s.presets[0].weapon, 2);
click('back');
assert.equal(root.dataset.page, 'gear');
click('compare');
click('item:0');
click('equip');
assert.equal(s.slots.weapon.equipped, 0);
click('presets');
click('apply:0');
assert.equal(s.slots.weapon.equipped, 1, '一键换套应恢复记录的武器');
assert.equal(root.dataset.page, 'gear');

// 6) 用符强化子页：选符、成功/失败、等级与符消耗、特效类名与音效。
s.slots.weapon.lv = 20; // 让基础成功率低于 99%，可观察到用符提升
click('enhance');
assert.equal(root.dataset.page, 'enhance');
assert.match(html(), /强化 · 武器槽/);
assert.match(html(), /data-bag="tier:5"[^>]*class="has-ico"[\s\S]*?assets\/icons\/charm\.webp[\s\S]*?btn-tx">5% ×2</);
assert.match(html(), /data-bag="tier:0" class="chosen has-ico"[\s\S]*?assets\/icons\/nocharm\.webp/, '不用符按钮应带 nocharm 图标');
const baseRate = XY.State.enhanceRate(s.slots.weapon.lv);
click('tier:5');
assert.match(html(), /data-bag="tier:5" class="chosen has-ico"[\s\S]*?assets\/icons\/charm\.webp/, '选中的强化符档位应带 charm 图标');
assert.ok(XY.State.enhanceRate(s.slots.weapon.lv, 5) > baseRate, '用符应提高成功率');
const origRandom = Math.random;
Math.random = () => 0; // 必成
const lv0 = s.slots.weapon.lv;
const charms0 = s.charms[5];
click('up');
assert.equal(s.slots.weapon.lv, lv0 + 1, '强化成功应 +1 级');
assert.equal(s.charms[5], charms0 - 1, '应消耗一枚 5% 符');
assert.match(html(), /class="bag-dark focus fx-up"/);
assert.match(html(), /class="eq-float"[^>]*>\+21</);
assert.match(html(), /强化成功 · \+/);
assert.ok(sounds.includes('upgrade'), '成功应播放 upgrade 音效');
assert.ok(timers.length > 0 && timers[timers.length - 1].ms === 950, '应设置 950ms 清理定时器');
// 定时器回调清理特效后重渲染不再带 fx 类。
timers[timers.length - 1].fn();
click('slot:weapon');
assert.equal(root.dataset.page, 'enhance', '强化子页点槽位仍停留子页');
assert.doesNotMatch(html(), /fx-up/, '定时器后应清除特效类');
// 失败：等级保留，符扣光后回落到不用符。
Math.random = () => 0.9999;
s.charms[5] = 1;
click('enhance');
click('tier:5');
const lv1 = s.slots.weapon.lv;
click('up');
assert.equal(s.slots.weapon.lv, lv1, '失败不掉级');
assert.equal(s.charms[5], 0);
assert.match(html(), /class="bag-dark focus fx-fail"/);
assert.match(html(), /强化失败，等级保留 · \+/);
assert.match(html(), /data-bag="tier:0" class="chosen has-ico"/, '符耗尽后自动回到不用符');
assert.equal(sounds[sounds.length - 1], 'hurt', '失败应播放 hurt 音效');
click('back');
assert.equal(root.dataset.page, 'gear');

// 7) 装备主页一键强化（默认九槽齐强）：同级起点 → 确认条 → 九槽各强 1 次、一次落盘、逐槽特效。
for (const sl of XY.SLOTS) s.slots[sl.id].lv = 5;
s.silver = 2000;
click('slot:weapon');
assert.match(html(), /class="eq-detail" aria-live="polite"[\s\S]*九环锡杖/);
assert.match(html(), /九槽同为 \+5 · 各强 1 次 · 最多 2000 两 · 不含符/);
const silverBefore = s.silver;
const silWrites = writes;
const cast0 = sounds.filter(x => x === 'cast').length;
click('auto');
assert.match(html(), /class="eq-confirm"/, '银两充足时应展开确认条');
assert.match(html(), /九槽齐强：\+5 起各强 1 次 · 最多 2000 两 · 不含强化符/);
assert.match(html(), /data-bag="auto:ok">[\s\S]*?assets\/icons\/check\.webp[\s\S]*?btn-tx">确认</);
assert.match(html(), /data-bag="auto:cancel">[\s\S]*?assets\/icons\/cancel\.webp[\s\S]*?btn-tx">取消</);
assert.equal(s.silver, silverBefore, '确认前不扣银两');
assert.equal(writes, silWrites, '确认前不落盘');
assert.equal(sounds.filter(x => x === 'cast').length, cast0 + 1, '展开确认条应有提示音');
click('auto:cancel');
assert.doesNotMatch(html(), /class="eq-confirm"/);
assert.equal(s.silver, silverBefore);
// 确认执行：Math.random=0 全成。
Math.random = () => 0;
const cost5 = XY.ENHANCE.cost(5);
click('auto');
const writesBeforeAuto = writes;
click('auto:ok');
assert.equal(writes, writesBeforeAuto + 1, '齐强应只落盘一次');
for (const sl of XY.SLOTS) assert.equal(s.slots[sl.id].lv, 6, '齐强后九槽各 +1：' + sl.id);
assert.equal(s.silver, silverBefore - cost5 * 9, '应花费九槽各一次的费用');
assert.match(html(), /class="eq-slot[^"]*fx-burst[^"]*" data-bag="slot:weapon"/, '焦点槽应加 fx-burst');
assert.equal(count(/fx-bump/g), 8, '其余八槽应加 fx-bump');
assert.match(html(), /class="eq-stage fx-glow"/);
assert.equal(count(/class="eq-ring-burst"/g) >= 1, true, '应渲染扩散光环');
assert.match(html(), /class="eq-float"[^>]*>齐升 \+9/);
assert.match(html(), /class="eq-msg">九槽齐强：/);
assert.match(toasts[toasts.length - 1], /九槽齐强：\+5 起各强 1 次 · 成功 9\/9/);
assert.equal(sounds[sounds.length - 1], 'upgradeBig', '齐升应播放 upgradeBig 音效');
timers[timers.length - 1].fn();
click('slot:weapon');
assert.doesNotMatch(html(), /fx-burst|fx-bump|eq-ring-burst|eq-float/);

// 8) 等级不一致：CTA 与确认条显示补齐目标；本槽连强保留单槽确认与执行。
s.silver = 1200;
for (const sl of XY.SLOTS) s.slots[sl.id].lv = 7;
s.slots.head.lv = 3;
click('slot:head');
assert.match(html(), /补齐 \+3→\+7 后齐强 · 最多 1200 两 · 不含符/);
click('auto');
assert.match(html(), /九槽齐强：先补齐 \+3→\+7，再九槽各强 1 次 · 最多 1200 两 · 不含强化符/);
click('auto:cancel');
assert.equal(s.silver, 1200);
// 本槽连强：只影响当前选中槽。
click('slot:weapon');
const headLv = s.slots.head.lv;
const weaponLv = s.slots.weapon.lv;
click('autoslot');
assert.match(html(), /本槽强化将花最多 1200 两 · 不含强化符/);
const autoSlotSilver = s.silver;
click('auto:cancel');
assert.equal(s.silver, autoSlotSilver);
const writesBeforeSlot = writes;
click('autoslot');
click('auto:ok');
assert.equal(writes, writesBeforeSlot + 1, '本槽连强应只落盘一次');
assert.ok(s.silver < autoSlotSilver);
assert.ok(s.slots.weapon.lv > weaponLv, '本槽连强应提升选中槽');
assert.equal(s.slots.head.lv, headLv, '本槽连强不应改动其他槽');
assert.match(html(), /class="eq-msg">强化成功 \+/);
assert.match(html(), /class="eq-slot[^"]*fx-burst[^"]*" data-bag="slot:weapon"/);
timers[timers.length - 1].fn();

// 9) 银两 < 500：跳过确认直接执行；银两不足时按钮禁用且点击无效。
for (const sl of XY.SLOTS) s.slots[sl.id].lv = 0;
s.silver = 100;
click('slot:head');
const lowWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '银两不足 500 不弹确认条');
assert.equal(writes, lowWrites + 1);
assert.ok(s.slots.head.lv > 0, '低银两直接齐强应生效');
let lowOpen = 0;
for (const sl of XY.SLOTS) if (s.slots[sl.id].lv > 0) lowOpen++;
assert.equal(lowOpen, 5, '100 两可成功 5 槽各一次');
assert.match(html(), /class="eq-msg">九槽齐强：\+0 起各强 1 次 · 成功 5\/9 · 花 90 两 · 银两不足已停/);
// 不足一次强化费用：点击无效果。
s.silver = 5;
for (const sl of XY.SLOTS) s.slots[sl.id].lv = 3;
click('slot:head');
const toastN = toasts.length, writeN = writes;
assert.match(html(), /class="eq-cta" data-bag="auto" disabled/, '银两不足时 CTA 应禁用');
click('auto');
assert.equal(s.slots.head.lv, 3);
assert.equal(s.silver, 5);
assert.equal(writes, writeN);
assert.equal(toasts.length, toastN);
Math.random = origRandom;

// 10) 状态层 autoEnhanceAll：对齐到最高等级 + 齐强一轮、低等级优先、满级跳过、单次 save。
const setAllLv = lv => { for (const sl of XY.SLOTS) s.slots[sl.id].lv = lv; };
s.silver = 10000;
setAllLv(0);
s.slots.relic.lv = XY.ENHANCE.max;
Math.random = () => 0;
const w0 = writes;
const r = XY.State.autoEnhanceAll(500);
assert.equal(writes, w0 + 1, 'autoEnhanceAll 只落盘一次');
assert.ok(r.spend <= 500 && r.spend > 0, '应受预算约束');
assert.equal(r.ups, r.tries, 'Math.random=0 时全成');
assert.equal(s.silver, 10000 - r.spend);
assert.equal(r.perSlot.relic.tries, 0, '满级槽不应再消耗');
assert.equal(s.slots.relic.lv, XY.ENHANCE.max);
assert.equal(XY.SLOTS.reduce((n, sl) => n + r.perSlot[sl.id].tries, 0), r.tries);
assert.equal(r.phases.align.tries, 0);
assert.equal(r.phases.align.complete, true);
assert.equal(r.phases.round.tries, 8, '八槽各齐强一次');
assert.equal(r.equal, true);
const lvList = XY.SLOTS.filter(sl => sl.id !== 'relic').map(sl => s.slots[sl.id].lv);
assert.ok(Math.max.apply(null, lvList) - Math.min.apply(null, lvList) <= 1, '应优先强化最低等级槽');
const w1 = writes;
setAllLv(XY.ENHANCE.max);
const rFull = XY.State.autoEnhanceAll(500);
assert.equal(rFull.tries, 0);
assert.equal(rFull.spend, 0);
assert.equal(rFull.stopped, 'full');
assert.equal(writes, w1 + 1, '满级时仍统一落盘一次');

// 10b) 同级起点：对齐 0 次，九槽各尝试 1 次。
setAllLv(7); s.silver = 10000; Math.random = () => 0;
const wa = writes;
const ra = XY.State.autoEnhanceAll(10000);
assert.equal(ra.target, 7);
assert.equal(ra.phases.align.tries, 0);
assert.equal(ra.phases.align.complete, true);
assert.equal(ra.phases.round.tries, 9);
assert.equal(ra.tries, 9); assert.equal(ra.ups, 9);
assert.equal(ra.spend, XY.ENHANCE.cost(7) * 9);
assert.equal(ra.equal, true);
assert.equal(ra.stopped, null);
for (const sl of XY.SLOTS) assert.equal(s.slots[sl.id].lv, 8);
assert.equal(writes, wa + 1);

// 10c) 等级不一致：先低等级优先补齐到最高等级 target，再九槽各 1 次。
setAllLv(7); s.slots.head.lv = 3; s.silver = 100000; Math.random = () => 0;
const alignSpend = [3, 4, 5, 6].reduce((n, lv) => n + XY.ENHANCE.cost(lv), 0);
const rb = XY.State.autoEnhanceAll(100000);
assert.equal(rb.target, 7);
assert.equal(rb.before.min, 3); assert.equal(rb.before.max, 7); assert.equal(rb.before.spread, 4);
assert.equal(rb.phases.align.ups, 4); assert.equal(rb.phases.align.tries, 4);
assert.equal(rb.phases.align.complete, true);
assert.equal(rb.phases.round.tries, 9); assert.equal(rb.phases.round.ups, 9);
assert.equal(rb.tries, 13); assert.equal(rb.ups, 13);
assert.equal(rb.spend, alignSpend + XY.ENHANCE.cost(7) * 9);
assert.equal(rb.perSlot.head.before, 3); assert.equal(rb.perSlot.head.after, 8);
assert.equal(rb.perSlot.head.tries, 5);
assert.equal(rb.equal, true); assert.equal(rb.stopped, null);
for (const sl of XY.SLOTS) assert.equal(s.slots[sl.id].lv, 8);

// 10d) 对齐中途银两不足：只砸最低槽，不越过它去升高级槽。
setAllLv(7); s.slots.head.lv = 0; s.silver = 60; Math.random = () => 0;
const rc = XY.State.autoEnhanceAll(60);
assert.equal(rc.tries, 2);
assert.equal(rc.phases.align.complete, false);
assert.equal(rc.phases.align.tries, 2);
assert.equal(rc.phases.round.tries, 0);
assert.equal(rc.stopped, 'silver');
assert.equal(s.slots.head.lv, 2);
assert.equal(s.silver, 17);
for (const sl of XY.SLOTS) if (sl.id !== 'head') assert.equal(s.slots[sl.id].lv, 7);
assert.equal(rc.perSlot.head.tries, 2);
assert.equal(rc.perSlot.weapon.tries, 0);
assert.ok(rc.after.spread <= rc.before.spread);

// 10e) 全败时仍始终优先最低等级槽。
setAllLv(0); s.slots.head.lv = 0; s.slots.weapon.lv = 5; for (const sl of XY.SLOTS) if (sl.id !== 'head') s.slots[sl.id].lv = 5;
s.silver = 1000; Math.random = () => 0.9999;
const rd = XY.State.autoEnhanceAll(1000);
assert.equal(rd.ups, 0);
assert.equal(rd.tries, 55);
assert.equal(rd.perSlot.head.tries, rd.tries);
assert.equal(rd.perSlot.weapon.tries, 0);
assert.equal(s.slots.head.lv, 0);
assert.equal(s.silver, 10);
assert.equal(rd.stopped, 'silver');

// 10f) 满级槽不参与对齐且不阻塞齐强。
setAllLv(4); s.slots.relic.lv = XY.ENHANCE.max; s.silver = 10000; Math.random = () => 0;
const re = XY.State.autoEnhanceAll(10000);
assert.equal(re.phases.round.total, 8);
assert.equal(re.phases.round.tries, 8);
assert.equal(re.perSlot.relic.tries, 0);
assert.equal(s.slots.relic.lv, XY.ENHANCE.max);
for (const sl of XY.SLOTS) if (sl.id !== 'relic') assert.equal(s.slots[sl.id].lv, 5);

// 10g) 极低成功率触发 200 次上限。
setAllLv(20); s.slots.head.lv = 0; s.silver = 1e9; Math.random = () => 0.9999;
const rf = XY.State.autoEnhanceAll(1e9);
assert.equal(rf.tries, 200);
assert.equal(rf.stopped, 'cap');
assert.equal(rf.phases.align.complete, false);
assert.equal(rf.perSlot.head.tries, 200);
Math.random = origRandom;

// 11) 装备主页返回调用 onBack。
click('back');
assert.equal(onBackCalls, 1, '装备主页返回应触发 onBack');

// 12) 静态约束：bag.js 无随机数；3D/动效/降级样式齐全；文案与音效接入。
const bagSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/bag.js'), 'utf8');
const bagCss = fs.readFileSync(path.join(ROOT_DIR, 'demo/css/bag.css'), 'utf8');
const audioSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/audio.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/ui.js'), 'utf8');
assert.doesNotMatch(bagSrc, /Math\.random/, 'bag.js 不应使用 Math.random');
for (const re of [/perspective\(/, /rotateX\(/, /rotateY\(/, /translateZ\(/, /translateZ\(/]) {
  assert.match(bagCss, re, 'bag.css 应有 3D 变换 ' + re);
}
for (const key of ['.eq-stage', '.eq-ring', '.eq-hero', '.eq-part', '.eq-relics', '.eq-cta', '.eq-confirm', '.eq-detail', '.eq-float', '.eq-ring-burst', '.eq-face', '.fx-glow', '.fx-burst', '.fx-up', '.fx-bump', '.fx-fail', '@keyframes eqTurn', '@keyframes eqFloat', '@keyframes eqRing', '@keyframes eqPop', '@keyframes eqBump', '@keyframes eqGlow', 'prefers-reduced-motion']) {
  assert.ok(bagCss.includes(key), 'bag.css 缺少 ' + key);
}
assert.match(bagCss, /transform-style:\s*preserve-3d/);
assert.match(bagCss, /\.eq-face::after/);
assert.match(bagCss, /data-slot="head"[^}]*--ry:14deg/);
assert.match(bagCss, /data-slot="body"[^}]*--ry:15deg/);
assert.match(bagCss, /data-slot="shoe"[^}]*--ry:14deg/);
assert.doesNotMatch(bagSrc, /autoall/, '旧 autoall 分支应移除');
assert.match(bagSrc, /九槽齐强/);
assert.match(bagCss, /prefers-reduced-motion[\s\S]*transform-style:flat/);
assert.match(bagCss, /prefers-reduced-motion[\s\S]*\.eq-glyph[^{]*\{[^}]*transform:none/);
assert.match(audioSrc, /name === 'upgrade'/);
assert.match(audioSrc, /name === 'upgradeBig'/);
assert.ok(uiSrc.includes("['bag','装备','装','bag']"), '首页按钮应改为「装备」');
assert.ok(!uiSrc.includes('查看行囊'), '旧文案「查看行囊」应替换为「查看装备」');
assert.ok(uiSrc.includes('查看装备'), '应保留「查看装备」入口');
assert.match(fs.readFileSync(path.join(ROOT_DIR, 'demo/js/state.js'), 'utf8'), /autoEnhanceAll: autoEnhanceAll/);

console.log('通过装备页回归（方案 A 立绘环绕 / 九槽 3D / 对齐齐强一键强化与逐槽特效 / 确认条与降级 / 状态层对齐齐强）');
