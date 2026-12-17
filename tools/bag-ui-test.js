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

for (const file of ['data', 'fashion', 'meta', 'state', 'portraits', 'bag']) {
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
assert.match(html(), /class="eq-back" data-bag="back">‹ 返回</);
assert.match(html(), /银两 2000/);
assert.equal(count(/data-bag="hero:/g), 4, '应有 4 个角色切换 chip');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:tang"[^>]*aria-pressed="true"/);
assert.match(html(), /class="eq-hero-chip absent"[^>]*data-bag="hero:bajie"/);
assert.match(html(), /九槽全队共享/);
assert.match(html(), /class="eq-rune"/, '应渲染法阵 SVG');
assert.match(html(), /class="eq-stage" data-slot="weapon" data-kind="gear"/, '初始应选中多藏品槽 weapon');
assert.equal(count(/class="eq-slot/g), 9, '应渲染全部九槽');
assert.equal(count(/class="eq-part"/g), 6, '立绘应有 6 个装备部位高亮');
for (const p of ['head', 'body', 'shoe', 'weapon', 'neck', 'ring']) {
  assert.match(html(), new RegExp('data-part="' + p + '"'), '缺部位 ' + p);
}
assert.equal(count(/eq-slot eq-relic/g), 3, '底部应有法宝/坐骑/宠物三异宝格');
assert.equal(heroImg(), XY.portrait('tang', XY.Fashion.skinFor(s, 'tang')), '应显示唐僧立绘');
assert.match(html(), /alt="唐僧"/);
assert.match(html(), /class="eq-slot chosen q2" data-bag="slot:weapon"/, '选中槽应带 chosen 与品质色');
assert.match(html(), /class="eq-cta" data-bag="auto"/);
assert.match(html(), /一键强化 <em>\+0<\/em>/);
assert.match(html(), /全部九槽/);
assert.match(html(), /成功率 99% · 最多 2000 两 · 不含符/);
assert.match(html(), /class="eq-detail" aria-live="polite">[\s\S]*灵 · 金箍棒[\s\S]*取经人套/, '详情应展示在穿装备');
assert.match(html(), /data-bag="presets"/);
assert.match(html(), /data-bag="compare"/);
assert.match(html(), /data-bag="enhance"/);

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
assert.match(html(), /class="eq-back" data-bag="back">‹ 装备</);
assert.equal(count(/data-bag="item:/g), 2, '武器槽应列出 2 件藏品');
assert.match(html(), /data-bag="equip"[^>]*>确认换上</);
const writesBeforeEquip = writes;
click('item:1');
assert.match(html(), /data-bag="item:1" class="chosen"/);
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
assert.match(html(), /data-bag="tier:5"[^>]*>5% ×2</);
assert.match(html(), /data-bag="tier:0" class="chosen"/);
const baseRate = XY.State.enhanceRate(s.slots.weapon.lv);
click('tier:5');
assert.match(html(), /data-bag="tier:5" class="chosen"/);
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
assert.match(html(), /data-bag="tier:0" class="chosen"/, '符耗尽后自动回到不用符');
assert.equal(sounds[sounds.length - 1], 'hurt', '失败应播放 hurt 音效');
click('back');
assert.equal(root.dataset.page, 'gear');

// 7) 装备主页一键强化：银两 >= 500 先确认 → 确认后执行并呈现爆发特效。
click('slot:weapon');
assert.match(html(), /class="eq-detail" aria-live="polite"[\s\S]*九环锡杖/);
const silverBefore = s.silver;
const silWrites = writes;
const cast0 = sounds.filter(x => x === 'cast').length;
click('auto');
assert.match(html(), /class="eq-confirm"/, '银两充足时应展开确认条');
assert.match(html(), /本槽强化将花最多 \d+ 两 · 不含强化符/);
assert.match(html(), /data-bag="auto:ok">确认</);
assert.match(html(), /data-bag="auto:cancel">取消</);
assert.equal(s.silver, silverBefore, '确认前不扣银两');
assert.equal(writes, silWrites, '确认前不落盘');
assert.equal(sounds.filter(x => x === 'cast').length, cast0 + 1, '展开确认条应有提示音');
click('auto:cancel');
assert.doesNotMatch(html(), /class="eq-confirm"/);
assert.equal(s.silver, silverBefore);
// 确认执行：Math.random=0 全成。
Math.random = () => 0;
const lvBefore = s.slots.weapon.lv;
click('auto');
const writesBeforeAuto = writes;
click('auto:ok');
assert.equal(writes, writesBeforeAuto + 1, '一键强化应只落盘一次');
assert.ok(s.slots.weapon.lv > lvBefore, '一键强化应提升等级');
assert.ok(s.silver < silverBefore, '应消耗银两');
assert.match(html(), /class="eq-slot[^"]*fx-burst[^"]*" data-bag="slot:weapon"/, '连升应给槽位加 fx-burst');
assert.match(html(), /class="eq-stage fx-glow"/);
assert.equal(count(/class="eq-ring-burst"/g) >= 1, true, '应渲染扩散光环');
assert.match(html(), /class="eq-float"[^>]*>连升 \+/);
assert.match(html(), /class="eq-msg">强化成功 \+/);
assert.match(toasts[toasts.length - 1], /强化成功 \+/);
assert.equal(sounds[sounds.length - 1], 'upgradeBig', '连升应播放 upgradeBig 音效');
timers[timers.length - 1].fn();
click('slot:weapon');
assert.doesNotMatch(html(), /fx-burst|eq-ring-burst|eq-float/);

// 8) 全部九槽：确认条 → 轮转强化全部槽位、预算内、一次落盘。
s.silver = 1200;
click('slot:head'); // 切槽时保存滚动前状态，不影响后续
for (const sl of XY.SLOTS) { /* 保留武器当前等级，其余归零 */ if (sl.id !== 'weapon') s.slots[sl.id].lv = 0; }
s.slots.weapon.lv = 0;
click('slot:weapon');
click('autoall');
assert.match(html(), /九槽连强将花最多 1200 两 · 不含强化符/);
const autoAllSilver = s.silver;
click('auto:cancel');
assert.equal(s.silver, autoAllSilver);
const writesBeforeAll = writes;
click('autoall');
click('auto:ok');
assert.equal(writes, writesBeforeAll + 1, '九槽连强应只落盘一次');
assert.ok(s.silver < autoAllSilver && s.silver >= 0);
for (const sl of XY.SLOTS) assert.ok(s.slots[sl.id].lv > 0, '九槽应轮转强化：' + sl.id);
assert.match(html(), /class="eq-msg">九槽连强：尝试 \d+ 次 · 连升 \+/);
assert.match(toasts[toasts.length - 1], /九槽连强/);
assert.match(html(), /eq-ring-burst/);
timers[timers.length - 1].fn();

// 9) 银两 < 500：跳过确认直接执行；银两不足时按钮禁用且点击无效。
s.silver = 100;
s.slots.head.lv = 0;
click('slot:head');
const lowWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '银两不足 500 不弹确认条');
assert.equal(writes, lowWrites + 1);
assert.ok(s.slots.head.lv > 0, '直接强化应生效');
assert.ok(s.slots.head.lv <= 5, '预算 100 两内等级有限');
assert.match(html(), /class="eq-msg">强化成功 \+/);
// 不足一次强化费用：点击无效果。
s.silver = 5;
s.slots.head.lv = 3;
click('slot:head');
const toastN = toasts.length, writeN = writes;
assert.match(html(), /class="eq-cta" data-bag="auto" disabled/, '银两不足时 CTA 应禁用');
click('auto');
assert.equal(s.slots.head.lv, 3);
assert.equal(s.silver, 5);
assert.equal(writes, writeN);
assert.equal(toasts.length, toastN);
Math.random = origRandom;

// 10) 状态层 autoEnhanceAll 单测：预算上限、轮转均衡、满级跳过、单次 save。
s.silver = 10000;
for (const sl of XY.SLOTS) s.slots[sl.id].lv = 0;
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
const lvList = XY.SLOTS.filter(sl => sl.id !== 'relic').map(sl => s.slots[sl.id].lv);
assert.ok(Math.max.apply(null, lvList) - Math.min.apply(null, lvList) <= 1, '应优先强化最低等级槽');
const w1 = writes;
for (const sl of XY.SLOTS) s.slots[sl.id].lv = XY.ENHANCE.max;
const rFull = XY.State.autoEnhanceAll(500);
assert.equal(rFull.tries, 0);
assert.equal(rFull.spend, 0);
assert.equal(writes, w1 + 1, '满级时仍统一落盘一次');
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
for (const key of ['.eq-stage', '.eq-ring', '.eq-hero', '.eq-part', '.eq-relics', '.eq-cta', '.eq-confirm', '.eq-detail', '.eq-float', '.eq-ring-burst', '.fx-glow', '.fx-burst', '.fx-up', '.fx-fail', '@keyframes eqTurn', '@keyframes eqFloat', '@keyframes eqRing', '@keyframes eqPop', '@keyframes eqGlow', 'prefers-reduced-motion']) {
  assert.ok(bagCss.includes(key), 'bag.css 缺少 ' + key);
}
assert.match(audioSrc, /name === 'upgrade'/);
assert.match(audioSrc, /name === 'upgradeBig'/);
assert.ok(uiSrc.includes("['bag','装备','装','bag']"), '首页按钮应改为「装备」');
assert.ok(!uiSrc.includes('查看行囊'), '旧文案「查看行囊」应替换为「查看装备」');
assert.ok(uiSrc.includes('查看装备'), '应保留「查看装备」入口');
assert.match(fs.readFileSync(path.join(ROOT_DIR, 'demo/js/state.js'), 'utf8'), /autoEnhanceAll: autoEnhanceAll/);

console.log('通过装备页回归（方案 A：角色立绘环绕 / 九槽 3D 法阵 / 6 部位高亮 / 一键强化与特效 / 确认条与降级 / 状态层九槽轮转）');
