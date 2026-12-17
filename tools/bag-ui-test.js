// 装备页回归：方案 D 人形居中 + 十槽左右各 5 格 + 水墨金箔浮雕图标（全身立绘 / 一键强化与特效 / 子页流程）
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

for (const file of ['data', 'balance', 'fashion', 'meta', 'state', 'portraits', 'icons', 'equip-icons', 'bag']) {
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
s.heroGear.tang.slots.weapon.items = [
  { uid: 1, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '金箍棒', set: 'qujing', from: 3 },
  { uid: 2, slot: 'weapon', q: 3, school: 'burst', affixes: { crit: 5, atk: 4 }, name: '九环锡杖', set: 'huoyun', from: 5 }
];
s.heroGear.tang.slots.weapon.equipped = 0;
s.heroGear.tang.slots.head.items = [
  { uid: 3, slot: 'head', q: 1, school: 'guard', affixes: { hp: 20 }, name: '毗卢帽', set: 'qujing', from: 1 }
];
s.heroGear.tang.slots.head.equipped = 0;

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

// 0) 图标与全身立绘模块：十槽 SVG 各不相同、共享 defs、四角色全身立绘齐全。
assert.equal(XY.EquipIcon.slots.length, 10, '应有十槽图标');
const iconsSeen = new Set();
for (const id of ['head', 'neck', 'body', 'ring', 'ring2', 'shoe', 'weapon', 'relic', 'pet', 'mount']) {
  const svg = XY.EquipIcon.html(id);
  assert.match(svg, /^<svg viewBox="0 0 64 64"/, id + ' 图标应为 64×64 SVG');
  assert.equal(XY.EquipIcon.html(id), svg, id + ' 图标应命中缓存');
  iconsSeen.add(svg);
}
assert.equal(iconsSeen.size, 10, '十槽图标应各不相同');
for (const token of ['id="eqInk"', 'id="eqGold"', 'id="eqJade"', 'id="eqSh"']) {
  assert.ok(XY.EquipIcon.defs().includes(token), '共享 defs 缺少 ' + token);
}
const bodies = {};
for (const hid of ['tang', 'wukong', 'bajie', 'sha']) {
  const uri = XY.fullBody(hid, null);
  assert.match(uri, /^data:image\/svg\+xml;charset=utf-8,/, hid + ' 全身立绘应为 SVG data URI');
  assert.match(decodeURIComponent(uri), /viewBox="0 0 140 260"/, hid + ' 全身立绘视框应为 140×260');
  bodies[hid] = uri;
}
assert.equal(new Set(Object.values(bodies)).size, 4, '四角色全身立绘应各不相同');
assert.notEqual(bodies.tang, XY.portrait('tang', null), '全身立绘应与原有半身头像区分');
{
  const w = s.meta.wardrobe;
  const oldEq = w.equipped.tang;
  if (!w.owned.includes('tang_changan')) w.owned.push('tang_changan');
  w.equipped.tang = 'tang_changan';
  const skin = XY.Fashion.skinFor(s, 'tang');
  assert.ok(skin, '穿上时装应返回 skin');
  assert.notEqual(XY.fullBody('tang', skin), bodies.tang, '时装配色应进入全身立绘');
  w.equipped.tang = oldEq;
}

// 1) 初始为装备主页：标题/返回/银两 + 全身立绘居中 + 左右各 5 格十槽 + 法阵 + 一键强化。
assert.equal(root.dataset.page, 'gear');
assert.match(html(), /装备 · 十槽/);
assert.match(html(), /class="eq-top"/);
assert.match(html(), /class="eq-back has-ico" data-bag="back">[\s\S]*?assets\/icons\/back\.webp[\s\S]*?btn-tx">返回</);
assert.match(html(), /银两 2000/);
assert.equal(count(/data-bag="hero:/g), 4, '应有 4 个角色切换 chip');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:tang"[^>]*aria-pressed="true"/);
assert.match(html(), /class="eq-hero-chip absent"[^>]*data-bag="hero:bajie"/);
assert.match(html(), /每人独立十槽/);
assert.match(html(), /class="eq-rune"/, '应渲染法阵 SVG');
assert.match(html(), /class="eq-defs"/, '应渲染装备图标共享 defs');
assert.match(html(), /class="eq-stage" data-slot="weapon" data-kind="gear"/, '初始应选中多藏品槽 weapon');
assert.equal(count(/class="eq-slot/g), 10, '应渲染全部十槽');
assert.equal(count(/class="eq-glyph"/g), 10, '十槽各有水墨金箔图标容器');
assert.equal(count(/<svg viewBox="0 0 64 64"/g), 10, '十槽图标应各为 64×64 SVG');
assert.doesNotMatch(html(), /class="eq-face"|class="eq-part"|class="eq-relics"|class="eq-name"/, '方案 D 不应保留旧 3D 面层/部位/底部异宝/槽名');
const ringHtml = (html().match(/<div class="eq-ring">([\s\S]*?)<\/div>\s*<div class="eq-cta-wrap">/) || [])[1] || '';
assert.equal((ringHtml.match(/class="eq-slot/g) || []).length, 10, '十槽应全部位于 .eq-ring 两列');
assert.match(ringHtml, /class="eq-hero"><img/, '全身立绘应位于两列之间的 .eq-ring 中');
const heroAt = ringHtml.indexOf('class="eq-hero"');
assert.ok(ringHtml.indexOf('data-slot="head"') < heroAt, '左列应在立绘之前');
assert.ok(heroAt < ringHtml.indexOf('data-slot="weapon"'), '右列应在立绘之后');
let prevAt = -1;
for (const sid of ['head', 'neck', 'body', 'ring', 'shoe']) {
  const at = ringHtml.indexOf('data-slot="' + sid + '"');
  assert.ok(at > prevAt, '左列顺序应为 head→neck→body→ring→shoe，缺 ' + sid);
  prevAt = at;
}
prevAt = heroAt;
for (const sid of ['weapon', 'relic', 'pet', 'ring2', 'mount']) {
  const at = ringHtml.indexOf('data-slot="' + sid + '"');
  assert.ok(at > prevAt, '右列顺序应为 weapon→relic→pet→ring2→mount，缺 ' + sid);
  prevAt = at;
}
assert.equal(count(/eq-slot eq-relic/g), 3, '法宝/坐骑/宠物三异宝槽仍在十槽之中');
assert.equal(heroImg(), XY.fullBody('tang', XY.Fashion.skinFor(s, 'tang')), '应显示唐僧全身立绘');
assert.match(html(), /alt="唐僧"/);
assert.match(html(), /class="eq-slot chosen q2" data-bag="slot:weapon"/, '选中槽应带 chosen 与品质色');
assert.match(html(), /class="eq-cta" data-bag="auto"/);
assert.match(html(), /一键强化 <em>十槽<\/em>/);
assert.match(html(), /class="eq-cta"[\s\S]*?assets\/icons\/enhance\.webp/);
assert.match(html(), /data-bag="autoslot"[^>]*>[\s\S]*?assets\/icons\/enhance\.webp[\s\S]*?btn-tx">本槽连强</);
assert.doesNotMatch(html(), /data-bag="autoall"|>全部十槽</, '旧的全部九槽按钮应改为本槽连强');
assert.match(html(), /十槽同为 \+0 · 各强 1 次 · 最多 2000 两 · 不含符/);
assert.match(html(), /class="eq-detail" aria-live="polite">[\s\S]*灵 · 金箍棒[\s\S]*取经人套/, '详情应展示在穿装备');
assert.match(html(), /data-bag="presets"/);
assert.match(html(), /data-bag="compare"/);
assert.match(html(), /data-bag="enhance"/);
for (const ic of ['preset', 'codex', 'compare', 'enhance']) assert.match(html(), new RegExp('assets/icons/' + ic + '\\.webp'), '装备页底栏应含 3D 图标 ' + ic);

// 2) 切换角色：chip 选中态与立绘同步；每人独立十槽，未入队角色空槽。
click('hero:wukong');
assert.equal(root.dataset.page, 'gear');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:wukong"[^>]*aria-pressed="true"/);
assert.match(html(), /class="eq-hero-chip"[^>]*data-bag="hero:tang"/);
assert.equal(heroImg(), XY.fullBody('wukong', XY.Fashion.skinFor(s, 'wukong')), '应切换为悟空全身立绘');
assert.notEqual(heroImg(), XY.fullBody('tang', null));
assert.equal(s.heroGear.wukong.slots.weapon.items.length, 0, '悟空应有自己的空十槽');
assert.match(html(), /class="eq-slot[^"]*empty[^"]*" data-bag="slot:weapon"/, '切到悟空后不应显示唐僧的武器');
click('slot:weapon');
assert.match(html(), /武器槽为空/);
click('hero:bajie');
assert.match(html(), /class="eq-hero-chip on absent"[^>]*data-bag="hero:bajie"/, '未入队角色也可切换展示');
click('hero:tang');
assert.match(html(), /class="eq-hero-chip on"[^>]*data-bag="hero:tang"/);
assert.match(html(), /灵 · 金箍棒/);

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
assert.equal(s.heroGear.tang.slots.weapon.equipped, 1, '应换上第二件武器');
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
assert.equal(s.heroGear.tang.presets[0].weapon, 2);
click('back');
assert.equal(root.dataset.page, 'gear');
click('compare');
click('item:0');
click('equip');
assert.equal(s.heroGear.tang.slots.weapon.equipped, 0);
click('presets');
click('apply:0');
assert.equal(s.heroGear.tang.slots.weapon.equipped, 1, '一键换套应恢复记录的武器');
assert.equal(root.dataset.page, 'gear');

// 6) 用符强化子页：选符、成功/失败、等级与符消耗、特效类名与音效。
s.heroGear.tang.slots.weapon.lv = 20; // 让基础成功率低于 99%，可观察到用符提升
click('enhance');
assert.equal(root.dataset.page, 'enhance');
assert.match(html(), /强化 · 武器槽/);
assert.match(html(), /data-bag="tier:5"[^>]*class="has-ico"[\s\S]*?assets\/icons\/charm\.webp[\s\S]*?btn-tx">5% ×2</);
assert.match(html(), /data-bag="tier:0" class="chosen has-ico"[\s\S]*?assets\/icons\/nocharm\.webp/, '不用符按钮应带 nocharm 图标');
const baseRate = XY.State.enhanceRate(s.heroGear.tang.slots.weapon.lv);
click('tier:5');
assert.match(html(), /data-bag="tier:5" class="chosen has-ico"[\s\S]*?assets\/icons\/charm\.webp/, '选中的强化符档位应带 charm 图标');
assert.ok(XY.State.enhanceRate(s.heroGear.tang.slots.weapon.lv, 5) > baseRate, '用符应提高成功率');
const origRandom = Math.random;
Math.random = () => 0; // 必成
const lv0 = s.heroGear.tang.slots.weapon.lv;
const charms0 = s.charms[5];
click('up');
assert.equal(s.heroGear.tang.slots.weapon.lv, lv0 + 1, '强化成功应 +1 级');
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
const lv1 = s.heroGear.tang.slots.weapon.lv;
click('up');
assert.equal(s.heroGear.tang.slots.weapon.lv, lv1, '失败不掉级');
assert.equal(s.charms[5], 0);
assert.match(html(), /class="bag-dark focus fx-fail"/);
assert.match(html(), /强化失败，等级保留 · \+/);
assert.match(html(), /data-bag="tier:0" class="chosen has-ico"/, '符耗尽后自动回到不用符');
assert.equal(sounds[sounds.length - 1], 'hurt', '失败应播放 hurt 音效');
click('back');
assert.equal(root.dataset.page, 'gear');

// 7) 装备主页一键强化（默认十槽齐强）：点击立即执行（无确认条）→ 十槽各强 1 次、一次落盘、逐槽特效。
for (const sl of XY.SLOTS) s.heroGear.tang.slots[sl.id].lv = 5;
s.silver = 2000;
click('slot:weapon');
assert.match(html(), /class="eq-detail" aria-live="polite"[\s\S]*九环锡杖/);
assert.match(html(), /十槽同为 \+5 · 各强 1 次 · 最多 2000 两 · 不含符/);
const silverBefore = s.silver;
const silWrites = writes;
const cast0 = sounds.filter(x => x === 'cast').length;
// 直接执行：Math.random=0 全成，不出现确认条、不播放确认提示音。
Math.random = () => 0;
const cost5 = XY.ENHANCE.cost(5);
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '一键强化不应展开确认条');
assert.doesNotMatch(html(), /data-bag="auto:ok"/, '一键强化不应渲染确认按钮');
assert.equal(writes, silWrites + 1, '齐强应只落盘一次');
assert.equal(sounds.filter(x => x === 'cast').length, cast0, '直接强化不应播放确认提示音');
for (const sl of XY.SLOTS) assert.equal(s.heroGear.tang.slots[sl.id].lv, 6, '齐强后十槽各 +1：' + sl.id);
assert.equal(s.silver, silverBefore - cost5 * 10, '应花费十槽各一次的费用');
assert.match(html(), /class="eq-slot[^"]*fx-burst[^"]*" data-bag="slot:weapon"/, '焦点槽应加 fx-burst');
assert.equal(count(/fx-bump/g), 9, '其余九槽应加 fx-bump');
assert.match(html(), /class="eq-stage fx-glow"/);
assert.equal(count(/class="eq-ring-burst"/g) >= 1, true, '应渲染扩散光环');
assert.match(html(), /class="eq-float"[^>]*>齐升 \+10/);
assert.match(html(), /class="eq-msg">十槽齐强：/);
assert.match(toasts[toasts.length - 1], /十槽齐强：\+5 起各强 1 次 · 成功 10\/10/);
assert.equal(sounds[sounds.length - 1], 'upgradeBig', '齐升应播放 upgradeBig 音效');
timers[timers.length - 1].fn();
click('slot:weapon');
assert.doesNotMatch(html(), /fx-burst|fx-bump|eq-ring-burst|eq-float/);

// 8) 等级不一致：CTA 显示补齐目标，点击一键强化直接补齐并齐强；本槽连强保留单槽确认与执行。
s.silver = 1200;
for (const sl of XY.SLOTS) s.heroGear.tang.slots[sl.id].lv = 7;
s.heroGear.tang.slots.head.lv = 3;
click('slot:head');
assert.match(html(), /补齐 \+3→\+7 后齐强 · 最多 1200 两 · 不含符/);
const alignWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '一键强化补齐也不弹确认条');
assert.equal(writes, alignWrites + 1, '补齐+齐强应只落盘一次');
for (const sl of XY.SLOTS) assert.equal(s.heroGear.tang.slots[sl.id].lv, 8, '补齐后十槽同级 +8：' + sl.id);
assert.equal(s.silver, 1200 - (XY.ENHANCE.cost(3) + XY.ENHANCE.cost(4) + XY.ENHANCE.cost(5) + XY.ENHANCE.cost(6) + XY.ENHANCE.cost(7) * 10), '补齐齐强应扣对应银两');
assert.match(html(), /class="eq-msg">十槽齐强：补齐 \+3→\+7/);
timers[timers.length - 1].fn();
// 本槽连强：只影响当前选中槽（银两 ≥500 时保留单槽确认条）。
s.silver = 1200;
click('slot:weapon');
const headLv = s.heroGear.tang.slots.head.lv;
const weaponLv = s.heroGear.tang.slots.weapon.lv;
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
assert.ok(s.heroGear.tang.slots.weapon.lv > weaponLv, '本槽连强应提升选中槽');
assert.equal(s.heroGear.tang.slots.head.lv, headLv, '本槽连强不应改动其他槽');
assert.match(html(), /class="eq-msg">强化成功 \+/);
assert.match(html(), /class="eq-slot[^"]*fx-burst[^"]*" data-bag="slot:weapon"/);
timers[timers.length - 1].fn();

// 9) 银两充足也直接执行（无 500 两确认门槛）；银两不足时按钮禁用且点击无效。
for (const sl of XY.SLOTS) s.heroGear.tang.slots[sl.id].lv = 0;
s.silver = 100;
click('slot:head');
const lowWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '银两充足/不足均不弹确认条');
assert.equal(writes, lowWrites + 1);
assert.ok(s.heroGear.tang.slots.head.lv > 0, '低银两直接齐强应生效');
let lowOpen = 0;
for (const sl of XY.SLOTS) if (s.heroGear.tang.slots[sl.id].lv > 0) lowOpen++;
assert.equal(lowOpen, 5, '100 两可成功 5 槽各一次');
assert.match(html(), /class="eq-msg">十槽齐强：\+0 起各强 1 次 · 成功 5\/10 · 花 90 两 · 银两不足已停/);
// 不足一次强化费用：点击无效果。
s.silver = 5;
for (const sl of XY.SLOTS) s.heroGear.tang.slots[sl.id].lv = 3;
click('slot:head');
const toastN = toasts.length, writeN = writes;
assert.match(html(), /class="eq-cta" data-bag="auto" disabled/, '银两不足时 CTA 应禁用');
click('auto');
assert.equal(s.heroGear.tang.slots.head.lv, 3);
assert.equal(s.silver, 5);
assert.equal(writes, writeN);
assert.equal(toasts.length, toastN);
Math.random = origRandom;

// 10) 状态层 autoEnhanceAll：对齐到最高等级 + 齐强一轮、低等级优先、满级跳过、单次 save。
const setAllLv = lv => { for (const sl of XY.SLOTS) s.heroGear.tang.slots[sl.id].lv = lv; };
s.silver = 10000;
setAllLv(0);
s.heroGear.tang.slots.relic.lv = XY.ENHANCE.max;
Math.random = () => 0;
const w0 = writes;
const r = XY.State.autoEnhanceAll(500);
assert.equal(writes, w0 + 1, 'autoEnhanceAll 只落盘一次');
assert.ok(r.spend <= 500 && r.spend > 0, '应受预算约束');
assert.equal(r.ups, r.tries, 'Math.random=0 时全成');
assert.equal(s.silver, 10000 - r.spend);
assert.equal(r.perSlot.relic.tries, 0, '满级槽不应再消耗');
assert.equal(s.heroGear.tang.slots.relic.lv, XY.ENHANCE.max);
assert.equal(XY.SLOTS.reduce((n, sl) => n + r.perSlot[sl.id].tries, 0), r.tries);
assert.equal(r.phases.align.tries, 0);
assert.equal(r.phases.align.complete, true);
assert.equal(r.phases.round.tries, 9, '九槽各齐强一次');
assert.equal(r.equal, true);
const lvList = XY.SLOTS.filter(sl => sl.id !== 'relic').map(sl => s.heroGear.tang.slots[sl.id].lv);
assert.ok(Math.max.apply(null, lvList) - Math.min.apply(null, lvList) <= 1, '应优先强化最低等级槽');
const w1 = writes;
setAllLv(XY.ENHANCE.max);
const rFull = XY.State.autoEnhanceAll(500);
assert.equal(rFull.tries, 0);
assert.equal(rFull.spend, 0);
assert.equal(rFull.stopped, 'full');
assert.equal(writes, w1 + 1, '满级时仍统一落盘一次');

// 10b) 同级起点：对齐 0 次，十槽各尝试 1 次。
setAllLv(7); s.silver = 10000; Math.random = () => 0;
const wa = writes;
const ra = XY.State.autoEnhanceAll(10000);
assert.equal(ra.target, 7);
assert.equal(ra.phases.align.tries, 0);
assert.equal(ra.phases.align.complete, true);
assert.equal(ra.phases.round.tries, 10);
assert.equal(ra.tries, 10); assert.equal(ra.ups, 10);
assert.equal(ra.spend, XY.ENHANCE.cost(7) * 10);
assert.equal(ra.equal, true);
assert.equal(ra.stopped, null);
for (const sl of XY.SLOTS) assert.equal(s.heroGear.tang.slots[sl.id].lv, 8);
assert.equal(writes, wa + 1);

// 10c) 等级不一致：先低等级优先补齐到最高等级 target，再十槽各 1 次。
setAllLv(7); s.heroGear.tang.slots.head.lv = 3; s.silver = 100000; Math.random = () => 0;
const alignSpend = [3, 4, 5, 6].reduce((n, lv) => n + XY.ENHANCE.cost(lv), 0);
const rb = XY.State.autoEnhanceAll(100000);
assert.equal(rb.target, 7);
assert.equal(rb.before.min, 3); assert.equal(rb.before.max, 7); assert.equal(rb.before.spread, 4);
assert.equal(rb.phases.align.ups, 4); assert.equal(rb.phases.align.tries, 4);
assert.equal(rb.phases.align.complete, true);
assert.equal(rb.phases.round.tries, 10); assert.equal(rb.phases.round.ups, 10);
assert.equal(rb.tries, 14); assert.equal(rb.ups, 14);
assert.equal(rb.spend, alignSpend + XY.ENHANCE.cost(7) * 10);
assert.equal(rb.perSlot.head.before, 3); assert.equal(rb.perSlot.head.after, 8);
assert.equal(rb.perSlot.head.tries, 5);
assert.equal(rb.equal, true); assert.equal(rb.stopped, null);
for (const sl of XY.SLOTS) assert.equal(s.heroGear.tang.slots[sl.id].lv, 8);

// 10d) 对齐中途银两不足：只砸最低槽，不越过它去升高级槽。
setAllLv(7); s.heroGear.tang.slots.head.lv = 0; s.silver = 60; Math.random = () => 0;
const rc = XY.State.autoEnhanceAll(60);
assert.equal(rc.tries, 2);
assert.equal(rc.phases.align.complete, false);
assert.equal(rc.phases.align.tries, 2);
assert.equal(rc.phases.round.tries, 0);
assert.equal(rc.stopped, 'silver');
assert.equal(s.heroGear.tang.slots.head.lv, 2);
assert.equal(s.silver, 17);
for (const sl of XY.SLOTS) if (sl.id !== 'head') assert.equal(s.heroGear.tang.slots[sl.id].lv, 7);
assert.equal(rc.perSlot.head.tries, 2);
assert.equal(rc.perSlot.weapon.tries, 0);
assert.ok(rc.after.spread <= rc.before.spread);

// 10e) 全败时仍始终优先最低等级槽。
setAllLv(0); s.heroGear.tang.slots.head.lv = 0; s.heroGear.tang.slots.weapon.lv = 5; for (const sl of XY.SLOTS) if (sl.id !== 'head') s.heroGear.tang.slots[sl.id].lv = 5;
s.silver = 1000; Math.random = () => 0.9999;
const rd = XY.State.autoEnhanceAll(1000);
assert.equal(rd.ups, 0);
assert.equal(rd.tries, 55);
assert.equal(rd.perSlot.head.tries, rd.tries);
assert.equal(rd.perSlot.weapon.tries, 0);
assert.equal(s.heroGear.tang.slots.head.lv, 0);
assert.equal(s.silver, 10);
assert.equal(rd.stopped, 'silver');

// 10f) 满级槽不参与对齐且不阻塞齐强。
setAllLv(4); s.heroGear.tang.slots.relic.lv = XY.ENHANCE.max; s.silver = 10000; Math.random = () => 0;
const re = XY.State.autoEnhanceAll(10000);
assert.equal(re.phases.round.total, 9);
assert.equal(re.phases.round.tries, 9);
assert.equal(re.perSlot.relic.tries, 0);
assert.equal(s.heroGear.tang.slots.relic.lv, XY.ENHANCE.max);
for (const sl of XY.SLOTS) if (sl.id !== 'relic') assert.equal(s.heroGear.tang.slots[sl.id].lv, 5);

// 10g) 极低成功率触发 200 次上限。
setAllLv(20); s.heroGear.tang.slots.head.lv = 0; s.silver = 1e9; Math.random = () => 0.9999;
const rf = XY.State.autoEnhanceAll(1e9);
assert.equal(rf.tries, 200);
assert.equal(rf.stopped, 'cap');
assert.equal(rf.phases.align.complete, false);
assert.equal(rf.perSlot.head.tries, 200);
Math.random = origRandom;

// 10h) 每人独立装备：切换角色显示各自十槽，强化/预设/比较互不影响。
for (const hid of ['tang', 'wukong']) {
  for (const sl of XY.SLOTS) {
    const b = s.heroGear[hid].slots[sl.id];
    b.lv = 0; b.items = []; b.equipped = 0;
  }
  s.heroGear[hid].presets = [null, null, null];
}
s.heroGear.tang.slots.weapon.items = [{ uid: 501, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '金箍棒', set: 'qujing', from: 3 }];
s.heroGear.tang.slots.weapon.equipped = 0;
s.heroGear.wukong.slots.weapon.items = [{ uid: 502, slot: 'weapon', q: 1, school: 'guard', affixes: { def: 5 }, name: '如意棒', set: 'qujing', from: 1 }];
s.heroGear.wukong.slots.weapon.equipped = 0;
s.silver = 5000; s.charms[5] = 2;
click('hero:tang');
click('slot:weapon');
assert.match(html(), /灵 · 金箍棒/);
click('presets');
click('store:0');
assert.equal(s.heroGear.tang.presets[0].weapon, 501);
assert.equal(s.heroGear.wukong.presets[0], null, '预设按角色独立');
click('back');
assert.equal(root.dataset.page, 'gear');
click('hero:wukong');
assert.match(html(), /良 · 如意棒/);
assert.doesNotMatch(html(), /金箍棒/);
Math.random = () => 0;
click('enhance');
assert.equal(root.dataset.page, 'enhance');
assert.match(html(), /孙悟空 · 武器槽/);
assert.match(html(), /强化等级跟着角色与槽位走/);
click('tier:5');
click('up');
assert.equal(s.heroGear.wukong.slots.weapon.lv, 1, '悟空强化只作用于本人槽位');
assert.equal(s.heroGear.tang.slots.weapon.lv, 0, '唐僧槽位强化不受影响');
assert.equal(s.heroGear.wukong.slots.head.lv, 0, '悟空其他槽位不受影响');
click('back');
assert.equal(root.dataset.page, 'gear');
click('hero:tang');
click('compare');
assert.match(html(), /角色强化/);
assert.doesNotMatch(html(), /共享强化|队伍属性/);
click('back');
assert.equal(root.dataset.page, 'gear');
Math.random = origRandom;

// 10i) 旧共享存档迁移：整套装备+预设清洗后复制给四位英雄，tang 保留原 uid，其余重编号并重映射预设。
const legacyRaw = {
  stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null,
  heroes: ['tang'], silver: 777, charms: { 5: 2, 10: 0, 20: 0, 30: 0, 50: 0 },
  slots: {
    weapon: { lv: 3, items: [{ uid: 901, q: 2, school: 'phys', affixes: { atk: 10 }, name: '旧武器', set: 'qujing', from: 3 }], equipped: 0 },
    head: { lv: 1, items: [], equipped: 0 }
  },
  presets: [{ weapon: 901 }, null, null],
  relic: 'zhaoyao', mount: null, pet: null,
  speed: 2, uid: 902, cleared: {}
};
XY.Storage.read = () => legacyRaw;
const old = XY.State.load();
for (const key of ['slots', 'presets', 'relic', 'mount', 'pet']) assert.ok(!(key in old), '旧字段应移除：' + key);
for (const hid of XY.HERO_ORDER) {
  const g = old.heroGear[hid];
  assert.equal(g.slots.weapon.lv, 3, hid + ' 应继承旧共享强化等级');
  assert.equal(g.slots.weapon.items.length, 1);
  assert.equal(g.slots.weapon.items[0].name, '旧武器');
  assert.equal(g.slots.weapon.equipped, 0);
  assert.equal(g.slots.head.lv, 1);
  assert.equal(Object.keys(g.slots).length, 10, hid + ' 应自动补齐十槽');
  assert.equal(g.slots.ring2.lv, 0, hid + ' 新右戒槽应为空槽');
  assert.equal(g.slots.ring2.items.length, 0);
}
assert.equal(old.heroGear.tang.slots.weapon.items[0].uid, 901, 'tang 保留原装备 uid');
assert.equal(old.heroGear.tang.presets[0].weapon, 901, 'tang 预设保持原 uid');
for (const hid of ['wukong', 'bajie', 'sha']) {
  const it = old.heroGear[hid].slots.weapon.items[0];
  assert.notEqual(it.uid, 901, hid + ' 装备应重新编号');
  assert.ok(it.uid >= 902, hid + ' 新 uid 应来自全局自增');
  assert.equal(old.heroGear[hid].presets[0].weapon, it.uid, hid + ' 预设 uid 应重映射');
}
assert.equal(JSON.stringify(XY.State.heroGearStats('tang')), JSON.stringify(XY.State.heroGearStats('wukong')), '迁移后四英雄属性一致');
old.heroGear.tang.slots.weapon.lv = 9;
assert.equal(old.heroGear.wukong.slots.weapon.lv, 3, '迁移后各英雄为独立副本');
assert.equal(old.uid, Math.max(...XY.HERO_ORDER.map(hid => old.heroGear[hid].slots.weapon.items[0].uid)) + 1, 'uid 指针推进');

// 10j) 入队继承：首次收徒复制队长整套十槽/强化/预设（重新编号），已有进度不覆盖。
XY.Storage.read = () => null;
const joined = XY.State.load();
joined.heroes = ['tang'];
joined.heroGear.tang.slots.weapon.lv = 4;
joined.heroGear.tang.slots.weapon.items = [{ uid: 801, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '传家棒', set: 'qujing', from: 3 }];
joined.heroGear.tang.slots.weapon.equipped = 0;
joined.heroGear.tang.presets[0] = { weapon: 801 };
XY.State.unlockFor(XY.STAGES.find(st => st.unlock === 'wukong'), true);
assert.deepEqual(Array.from(joined.heroes), ['tang', 'wukong']);
assert.equal(joined.heroGear.wukong.slots.weapon.lv, 4, '新徒弟继承队长强化等级');
assert.equal(joined.heroGear.wukong.slots.weapon.items[0].name, '传家棒');
assert.notEqual(joined.heroGear.wukong.slots.weapon.items[0].uid, 801, '继承装备应重新编号');
assert.equal(joined.heroGear.wukong.presets[0].weapon, joined.heroGear.wukong.slots.weapon.items[0].uid, '继承预设应重映射 uid');
assert.equal(joined.heroGear.bajie.slots.weapon.lv, 0, '未入队英雄不应获得继承');
joined.heroes = ['tang'];
joined.heroGear.bajie.slots.head.lv = 6;
XY.State.unlockFor(XY.STAGES.find(st => st.unlock === 'bajie'), true);
assert.equal(joined.heroGear.bajie.slots.head.lv, 6, '目标已有进度时入队不应覆盖');
assert.equal(joined.heroGear.bajie.slots.weapon.lv, 0, '已有进度时不继承队长整套');

// 10k) 异宝按角色入槽并决定各自战斗技能；掉落/奖励按入队英雄各自结算。
const realm = XY.State.load();
realm.heroes = ['tang', 'wukong'];
const relicStage = XY.STAGES.find(st => st.relic);
XY.State.unlockFor(relicStage, true);
for (const hid of XY.HERO_ORDER) {
  const b = realm.heroGear[hid].slots.relic;
  assert.equal(b.items.length, 1, hid + ' 应获得法宝');
  assert.equal(b.items[0].skill, relicStage.relic);
  assert.equal(b.equipped, 0);
}
assert.equal(XY.State.heroGearSkills('tang')[0], XY.RELICS[relicStage.relic], '唐僧法宝技能来自本人槽位');
assert.equal(XY.State.heroGearSkills('wukong')[0], XY.RELICS[relicStage.relic]);
realm.heroGear.wukong.slots.relic.items.push({ uid: 999, slot: 'relic', skill: 'fake', q: 2, school: 'phys', affixes: {}, name: '测试镜', set: 'huoyun', from: 99 });
XY.State.equip('relic', 1, 'wukong');
assert.equal(XY.State.heroGearSkills('wukong')[0], undefined, '异宝技能按本人当前穿戴读取');
assert.equal(XY.State.heroGearSkills('tang')[0], XY.RELICS[relicStage.relic], '唐僧不受悟空换装影响');
for (const hid of XY.HERO_ORDER) for (const sl of XY.SLOTS) {
  const b = realm.heroGear[hid].slots[sl.id];
  b.lv = 0; b.items = []; b.equipped = 0;
  realm.heroGear[hid].presets = [null, null, null];
}
realm.heroGear.tang.slots.weapon.items = [{ uid: 998, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '测试棒', set: 'qujing', from: 3 }];
realm.heroGear.tang.slots.weapon.equipped = 0;
assert.ok(XY.State.heroStats('tang').atk > XY.HEROES.tang.atk, '唐僧装备属性生效');
assert.equal(XY.State.heroStats('wukong').atk, XY.HEROES.wukong.atk, '悟空属性不受唐僧装备影响');
const countItems = hid => XY.SLOTS.reduce((n, sl) => n + realm.heroGear[hid].slots[sl.id].items.length, 0);
Math.random = () => 0;
const beforeDrop = { tang: countItems('tang'), wukong: countItems('wukong'), bajie: countItems('bajie'), sha: countItems('sha') };
const loot = XY.State.drop(7, true);
assert.equal(loot.grants.length, 2, '每位入队英雄各自一件掉落');
assert.deepEqual(Array.from(loot.grants, g => g.hero), ['tang', 'wukong']);
assert.equal(countItems('tang'), beforeDrop.tang + 1, '唐僧获得独立掉落');
assert.equal(countItems('wukong'), beforeDrop.wukong + 1, '悟空获得独立掉落');
assert.equal(countItems('bajie'), beforeDrop.bajie, '未入队八戒不掉落');
assert.equal(countItems('sha'), beforeDrop.sha, '未入队沙僧不掉落');
const multiReward = XY.State.reward(XY.STAGES[0]);
assert.equal(multiReward.filter(l => /^唐僧 · |^孙悟空 · /.test(l)).length, 2, '多人奖励文案按英雄分行');
realm.heroes = ['tang'];
const soloReward = XY.State.reward(XY.STAGES[1]);
assert.equal(soloReward.filter(l => /^唐僧 · /.test(l)).length, 0, '单人奖励保持原格式');
Math.random = origRandom;
// 10l) 掉落覆盖七件常装：第 7 个常装槽为右戒，名称取右戒名称池。
const ringState = XY.State.load();
const rr = Math.random;
Math.random = () => 0.9;
const ringDrop = XY.State.makeGear(1);
Math.random = rr;
assert.equal(ringState.heroGear.tang.slots.ring2.lv, 0, '右戒槽默认空');
assert.equal(ringDrop.slot, 'ring2', '第七件常装为右戒槽');
assert.ok(XY.ITEM_NAMES.ring2.includes(ringDrop.name), '右戒掉落名称来自右戒名称池');
XY.Storage.read = () => null;

// 10m) 槽位套装数据与掉落：衣/链/戒各 10 套、品质三阶、双戒共用戒池、makeGear 末尾抽样。
assert.equal(XY.SLOT_SETS.length, 30, '槽位套装共 30 套');
for (const group of ['body', 'neck', 'ring']) {
  assert.equal(XY.SLOT_SETS.filter(x => x.slot === group).length, 10, group + ' 应有 10 套槽位套装');
  assert.equal(XY.SLOT_SET_POOL[group].length, 10);
}
assert.equal(JSON.stringify(XY.SLOT_SET_POOL.ring2), JSON.stringify(XY.SLOT_SET_POOL.ring), '右戒共用戒指池');
assert.equal(new Set(XY.SLOT_SETS.map(x => x.id)).size, 30, '槽位套装 id 唯一');
assert.equal(new Set(XY.SLOT_SETS.map(x => x.name)).size, 30, '槽位套装名称唯一');
for (const def of XY.SLOT_SETS) {
  assert.equal(def.stats.length, 3, def.id + ' 应有三阶词条');
  for (const k of def.stats) assert.ok(['hp', 'def', 'atk', 'magic', 'crit', 'spd', 'heal'].includes(k), def.id + ' 词条非法 ' + k);
}
assert.deepEqual([0, 1, 2, 3, 4, 5].map(XY.slotSetTier), [1, 1, 1, 2, 2, 3], '品质三阶映射');
{
  XY.Storage.read = () => null;
  const dropState = XY.State.load();
  Math.random = () => 0.15;
  const g = XY.State.makeGear(1);
  Math.random = origRandom;
  assert.equal(g.slot, 'body');
  assert.equal(g.q, 0);
  assert.equal(g.school, 'guard');
  assert.equal(g.set, 'qujing');
  assert.equal(g.name, '锦襕袈裟', '既有掉落随机序列不应被槽位套装扰动');
  assert.equal(g.slotSet, 'sb02', '掉落按槽位套装池抽样');
  const box = dropState.heroGear.tang.slots.body;
  box.items = [Object.assign({}, g, { uid: 7001 })];
  box.equipped = 0;
  const silver0 = dropState.silver;
  Math.random = () => 0.15;
  const dup = XY.State.drop(1, true);
  assert.equal(dup.type, 'silver', '同槽位套装重复掉落折银');
  assert.equal(dropState.silver, silver0 + XY.QUALITY[0].silver);
  box.items[0].slotSet = 'sb03';
  Math.random = () => 0.15;
  const fresh2 = XY.State.drop(1, true);
  Math.random = origRandom;
  assert.equal(fresh2.type, 'gear', '槽位套装不同不视为重复');
  assert.equal(fresh2.item.slotSet, 'sb02');
  assert.equal(box.items.length, 2);
}

// 10n) 旧档回填 slotSet：幂等、纠正非法值、四英雄同装属性一致。
{
  const legacy = {
    stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null,
    heroes: ['tang'], silver: 0, charms: { 5: 0, 10: 0, 20: 0, 30: 0, 50: 0 },
    speed: 2, uid: 3000, cleared: {},
    slots: {
      body: { lv: 2, equipped: 0, items: [{ uid: 3101, q: 3, school: 'guard', affixes: { def: 5 }, name: '旧袍', set: 'qujing', from: 4 }] },
      neck: { lv: 0, equipped: 0, items: [{ uid: 3102, q: 1, school: 'magic', affixes: { magic: 3 }, name: '旧链', set: 'huoyun', from: 12 }] },
      ring: { lv: 0, equipped: 0, items: [{ uid: 3103, q: 2, school: 'burst', affixes: { crit: 2 }, name: '旧戒', set: 'pansi', from: 37 }] },
      ring2: { lv: 0, equipped: 0, items: [{ uid: 3104, slot: 'ring2', q: 4, school: 'burst', affixes: { crit: 3 }, name: '旧戒二', set: 'guizhen', from: 73, slotSet: 'sb01' }] }
    }
  };
  XY.Storage.read = () => legacy;
  const loaded = XY.State.load();
  for (const hid of XY.HERO_ORDER) {
    const sl = loaded.heroGear[hid].slots;
    for (const sid of ['body', 'neck', 'ring', 'ring2']) {
      const it = sl[sid].items[0];
      assert.ok(it.slotSet, hid + ' ' + sid + ' 应回填 slotSet');
      const pool = sid === 'ring2' ? XY.SLOT_SET_POOL.ring : XY.SLOT_SET_POOL[sid];
      assert.ok(pool.includes(it.slotSet), hid + ' ' + sid + ' slotSet 应属于槽位池');
    }
    assert.notEqual(sl.ring2.items[0].slotSet, 'sb01', hid + ' 非法 slotSet 应被替换为戒池');
  }
  assert.equal(JSON.stringify(XY.State.heroGearStats('tang')), JSON.stringify(XY.State.heroGearStats('wukong')), '回填后四英雄属性一致');
  const once = JSON.stringify(loaded.heroGear);
  XY.Storage.read = () => JSON.parse(JSON.stringify(loaded));
  const again = XY.State.load();
  assert.equal(JSON.stringify(again.heroGear), once, 'slotSet 回填应幂等');
  // v0.4.18 每人独立存档缺 slotSet，且各英雄 uid 不同：回填结果应一致。
  const rawPer = { stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null, heroes: ['tang'], silver: 0, charms: { 5: 0, 10: 0, 20: 0, 30: 0, 50: 0 }, speed: 2, uid: 5000, cleared: {}, heroGear: {} };
  for (const hid of XY.HERO_ORDER) {
    rawPer.heroGear[hid] = {
      slots: {
        body: { lv: 0, equipped: 0, items: [{ uid: 4100 + hid.length, slot: 'body', q: 4, school: 'guard', affixes: { hp: 5 }, name: '同款袍', set: 'qujing', from: 8 }] },
        ring: { lv: 0, equipped: 0, items: [{ uid: 4200 + hid.length, slot: 'ring', q: 3, school: 'burst', affixes: { crit: 2 }, name: '同款戒', set: 'pansi', from: 28 }] }
      },
      presets: [null, null, null]
    };
  }
  XY.Storage.read = () => rawPer;
  const per = XY.State.load();
  const ssSet = new Set();
  for (const hid of XY.HERO_ORDER) {
    ssSet.add(per.heroGear[hid].slots.body.items[0].slotSet);
    assert.equal(JSON.stringify(XY.State.heroGearStats(hid)), JSON.stringify(XY.State.heroGearStats('tang')), hid + ' 缺 slotSet 旧档回填后属性一致');
  }
  assert.equal(ssSet.size, 1, '回填 hash 不含 uid，四英雄同款装备 slotSet 一致');
}

// 10o) 槽位套装加成：品质三阶累计、候选覆盖、双戒同套 +1 阶、scale=0 关闭与图录计数。
{
  XY.Storage.read = () => null;
  const st = XY.State.load();
  const slots = st.heroGear.tang.slots;
  for (const sid of ['body', 'neck', 'ring', 'ring2']) { slots[sid].items = []; slots[sid].equipped = 0; slots[sid].lv = 0; }
  const mk = (slot, q, slotSet, uid) => ({ uid: uid || 5000 + q, slot, q, school: 'guard', affixes: {}, name: '测' + slot, set: 'qujing', from: 1, slotSet });
  const pure = cand => {
    const old = XY.BALANCE.slotSetScale;
    XY.BALANCE.slotSetScale = 0;
    const r = XY.State.heroGearStats('tang', cand);
    XY.BALANCE.slotSetScale = old;
    return r;
  };
  const slotDelta = cand => {
    const a = XY.State.heroGearStats('tang', cand), b = pure(cand), o = {};
    Object.keys(a).forEach(k => { const d = Math.round((a[k] - b[k]) * 100) / 100; if (d) o[k] = d; });
    return o;
  };
  slots.body.items = [mk('body', 0, 'sb01')];
  assert.deepEqual(slotDelta(), { hp: 30 }, 'q0 凡品一阶只给首词条');
  slots.body.items = [mk('body', 3, 'sb01')];
  assert.deepEqual(slotDelta(), { hp: 30, def: 7 }, 'q3 仙品二阶累计前两条');
  slots.body.items = [mk('body', 5, 'sb01')];
  assert.deepEqual(slotDelta(), { hp: 30, def: 7, heal: 6 }, 'q5 圣品三阶三条全开');
  slots.body.items = [mk('body', 0, 'sb01')];
  assert.deepEqual(slotDelta(mk('body', 5, 'sb01', 5999)), { hp: 30, def: 7, heal: 6 }, '候选换装按候选 slotSet 结算');
  assert.deepEqual(slotDelta(mk('body', 0, 'sb02', 5998)), { def: 3.5 }, '候选换套按新套结算');
  assert.deepEqual(XY.State.slotSetItemStats(mk('body', 5, 'sr01'), 0), {}, '错槽位套装不生效');
  slots.body.items = [];
  slots.ring.items = [mk('ring', 1, 'sr01', 5101)];
  slots.ring2.items = [mk('ring2', 1, 'sr01', 5102)];
  assert.deepEqual(slotDelta(), { crit: 1, atk: 24 }, '双戒同套各 +1 阶（一阶→二阶）');
  slots.ring2.items = [mk('ring2', 0, 'sr10', 5103)];
  assert.deepEqual(slotDelta(), { crit: 0.5, atk: 6 }, '双戒不同套不共鸣');
  slots.ring.items = [mk('ring', 5, 'sr01', 5104)];
  slots.ring2.items = [mk('ring2', 5, 'sr01', 5105)];
  assert.deepEqual(slotDelta(), { crit: 1, atk: 24, spd: 3 }, '双戒共鸣封顶三阶');
  const oldScale = XY.BALANCE.slotSetScale;
  XY.BALANCE.slotSetScale = 0;
  assert.deepEqual(XY.State.slotSetItemStats(mk('body', 5, 'sb01'), 0), {}, 'scale=0 关闭槽位套装');
  XY.BALANCE.slotSetScale = oldScale;
  st.heroGear.wukong.slots.neck.items = [mk('neck', 2, 'sn03', 5201), mk('neck', 0, 'sn03', 5202)];
  const counts = XY.State.slotSetCounts();
  assert.equal(counts.sr01, 2, '双戒同名套计两件');
  assert.equal(counts.sn03, 2, '图录统计含未穿装备');
}

// 10p) 数值热更白名单：slotSetScale / slotSetPair 可覆盖，负数与非数值忽略。
{
  const oScale = XY.BALANCE.slotSetScale, oPair = XY.BALANCE.slotSetPair;
  assert.equal(XY.Balance.apply({ slotSetScale: 0.5, slotSetPair: 2 }), true);
  assert.equal(XY.BALANCE.slotSetScale, 0.5);
  assert.equal(XY.BALANCE.slotSetPair, 2);
  XY.Balance.apply({ slotSet: { scale: 0.2, pair: 0 } });
  assert.equal(XY.BALANCE.slotSetScale, 0.2);
  assert.equal(XY.BALANCE.slotSetPair, 0);
  XY.Balance.apply({ slotSetScale: -1, slotSetPair: 'x' });
  assert.equal(XY.BALANCE.slotSetScale, 0.2, '负数忽略');
  assert.equal(XY.BALANCE.slotSetPair, 0, '非数值忽略');
  XY.BALANCE.slotSetScale = oScale; XY.BALANCE.slotSetPair = oPair;
}

// 11) 装备主页返回调用 onBack。
click('back');
assert.equal(onBackCalls, 1, '装备主页返回应触发 onBack');

// 11b) 套装 · 图录页：入口按钮、30 套分组与已得状态、详情/比较/预设槽位套装文案。
{
  XY.Storage.read = () => null;
  const cs = XY.State.load();
  const mk = (slot, q, slotSet, name, uid) => ({ uid, slot, q, school: 'guard', affixes: { hp: 5 }, name, set: 'qujing', from: 1, slotSet });
  cs.heroGear.tang.slots.body.items = [mk('body', 3, 'sb01', '蝉衣袍', 6001)];
  cs.heroGear.tang.slots.body.equipped = 0;
  cs.heroGear.tang.slots.neck.items = [mk('neck', 1, 'sn03', '宝相链', 6002)];
  cs.heroGear.tang.slots.neck.equipped = 0;
  cs.heroGear.tang.slots.ring.items = [mk('ring', 3, 'sr01', '凌霄戒', 6003), mk('ring', 0, 'sr10', '破军戒', 6004)];
  cs.heroGear.tang.slots.ring.equipped = 0;
  cs.heroGear.tang.slots.ring2.items = [mk('ring2', 3, 'sr01', '凌霄戒二', 6005)];
  cs.heroGear.tang.slots.ring2.equipped = 0;
  cs.heroGear.wukong.slots.body.items = [mk('body', 0, 'sb05', '火浣袍', 6006)];
  cs.heroGear.wukong.slots.body.equipped = 0;
  let back2 = 0;
  XY.Bag.open(() => { back2++; }, 'tang');
  const root2 = screen.firstElementChild;
  const click2 = bag => root2.onclick({ target: clickEl(bag) });
  const html2 = () => root2.innerHTML;
  const count2 = re => (html2().match(re) || []).length;
  assert.equal(root2.dataset.page, 'gear');
  assert.match(html2(), /data-bag="sets"/);
  assert.match(html2(), /data-bag="sets"[^>]*>[\s\S]*?assets\/icons\/codex\.webp[\s\S]*?btn-tx">图录</, '图录按钮应带 codex 图标');
  click2('slot:body');
  assert.match(html2(), /class="eq-detail"[\s\S]*取经人套 · 衣装「蝉衣」二阶 生命\+30 · 防御\+7/, '详情应展示槽位套装与当前加成');
  click2('slot:ring');
  assert.match(html2(), /戒指「凌霄」三阶·共鸣/, '双戒同套详情显示共鸣三阶');
  click2('sets');
  assert.equal(root2.dataset.page, 'sets');
  assert.match(html2(), /套装 · 图录/);
  assert.equal(count2(/class="eq-set-row/g), 30, '图录应列出 30 套');
  assert.equal(count2(/data-group="/g), 3, '衣装/项链/戒指三组');
  assert.match(html2(), /槽位套装图录　5 \/ 30/);
  assert.match(html2(), /衣装 · 2 \/ 10/);
  assert.match(html2(), /项链 · 1 \/ 10/);
  assert.match(html2(), /戒指 · 2 \/ 10/);
  for (const g of ['body', 'neck', 'ring']) {
    const m = html2().match(new RegExp('data-group="' + g + '">([\\s\\S]*?)</section>'));
    assert.ok(m, g + ' 分组存在');
    assert.equal((m[1].match(/class="eq-set-row/g) || []).length, 10, g + ' 组应有 10 行');
  }
  assert.match(html2(), /class="eq-set-row owned" data-sset="sb01"[\s\S]*?蝉衣套<em>已得 ×1<\/em>[\s\S]*?一阶 生命\+30 · 二阶 防御\+7 · 三阶 治疗\+6%/);
  assert.match(html2(), /class="eq-set-row" data-sset="sb02"[\s\S]*?未得/);
  assert.match(html2(), /class="eq-set-row owned" data-sset="sr01"[\s\S]*?已得 ×2/);
  click2('back');
  assert.equal(root2.dataset.page, 'gear');
  click2('slot:ring');
  click2('compare');
  assert.equal(root2.dataset.page, 'compare');
  assert.match(html2(), /槽位套装/);
  assert.match(html2(), /戒指「凌霄」三阶·共鸣 → 戒指「破军」一阶/);
  click2('back');
  assert.equal(root2.dataset.page, 'gear');
  click2('presets');
  assert.match(html2(), /class="bag-dark"[\s\S]*槽位套装　衣 蝉衣二阶 · 项链 宝相一阶 · 左戒 凌霄三阶 · 右戒 凌霄三阶/);
  click2('back');
  assert.equal(root2.dataset.page, 'gear');
  click2('back');
  assert.equal(back2, 1, '图录/预设返回后装备主页仍调用 onBack');
  XY.Storage.read = () => null;
}

// 12) 静态约束：方案 D 样式与图标/全身立绘接入；bag.js 无随机数；文案与音效接入。
const bagSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/bag.js'), 'utf8');
const bagCss = fs.readFileSync(path.join(ROOT_DIR, 'demo/css/bag.css'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/index.html'), 'utf8');
const audioSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/audio.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'demo/js/ui.js'), 'utf8');
assert.doesNotMatch(bagSrc, /Math\.random/, 'bag.js 不应使用 Math.random');
for (const re of [/perspective\(/, /rotateX\(/, /rotateY\(/, /translateZ\(/, /preserve-3d/, /\.eq-face/, /\.eq-part/, /\.eq-relics/, /--ry:/]) {
  assert.doesNotMatch(bagCss, re, '方案 D 不应保留旧方案 A 样式 ' + re);
}
for (const key of ['.eq-stage', '.eq-ring', '.eq-hero', '.eq-hero>img', '.eq-slot', '.eq-glyph', '.eq-defs', '.eq-rune', '.eq-cta', '.eq-confirm', '.eq-detail', '.eq-float', '.eq-ring-burst', '.fx-glow', '.fx-burst', '.fx-up', '.fx-bump', '.fx-fail', '@keyframes eqTurn', '@keyframes eqFloat', '@keyframes eqRing', '@keyframes eqPop', '@keyframes eqBump', '@keyframes eqGlow', '@keyframes eqShake', '@keyframes eqFocusPop', 'prefers-reduced-motion', '@media(max-width:360px)', '@media(max-height:700px)']) {
  assert.ok(bagCss.includes(key), 'bag.css 缺少 ' + key);
}
// 390×844 方案 D 布局规格：人形居中、左5右5 两列 60×60 槽、42px 图标、法阵居中。
assert.match(bagCss, /\.eq-ring\{[^}]*height:404px/);
assert.match(bagCss, /\.eq-hero\{[^}]*top:84px;width:128px;height:236px;margin-left:-64px/);
assert.match(bagCss, /\.eq-hero>img\{[^}]*height:236px/);
assert.match(bagCss, /\.eq-slot\{[^}]*width:60px;height:60px;[^}]*border-radius:14px/);
assert.match(bagCss, /\.eq-slot \.eq-glyph\{[^}]*width:42px;height:42px/);
assert.match(bagCss, /\.eq-rune\{[^}]*top:212px;width:96%/);
assert.match(bagCss, /\.eq-slot\[data-slot="head"\]\{left:20px;top:20px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="neck"\]\{left:20px;top:96px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="body"\]\{left:20px;top:172px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="ring"\]\{left:20px;top:248px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="shoe"\]\{left:20px;top:324px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="weapon"\]\{right:20px;top:20px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="relic"\]\{right:20px;top:96px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="pet"\]\{right:20px;top:172px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="ring2"\]\{right:20px;top:248px\}/);
assert.match(bagCss, /\.eq-slot\[data-slot="mount"\]\{right:20px;top:324px\}/);
assert.match(bagCss, /\.eq-slot\.chosen\{[^}]*outline:2px solid #b9472b;outline-offset:2px/);
assert.match(bagCss, /\.eq-slot\.empty\{[^}]*border-style:dashed/);
assert.match(bagCss, /\.eq-slot\.empty \.eq-glyph\{[^}]*opacity:\.22/);
// 360 小屏与矮屏规格：槽 54×54、人物 114×212、容器 328×306 / 336，矮屏压缩一屏不滚。
assert.match(bagCss, /@media\(max-width:360px\)\{[\s\S]*?\.eq-ring\{height:306px\}[\s\S]*?\.eq-hero\{top:47px;width:114px;height:212px;margin-left:-57px\}[\s\S]*?\.eq-slot\{width:54px;height:54px;border-radius:12px\}[\s\S]*?\.eq-slot\[data-slot="head"\]\{left:16px;top:6px\}[\s\S]*?\.eq-slot\[data-slot="ring2"\]\{right:16px;top:186px\}[\s\S]*?\.eq-slot\[data-slot="mount"\]\{right:16px;top:246px\}/);
assert.match(bagCss, /@media\(max-height:700px\)\{[\s\S]*?\.xy-bag\{padding-top:10px;padding-bottom:10px;gap:6px\}[\s\S]*?\.eq-stage\{padding:4px 6px 6px;gap:4px\}[\s\S]*?\.eq-detail\{padding:5px 10px;min-height:0\}/);
assert.match(bagCss, /@media\(max-height:700px\) and \(min-width:361px\)\{[\s\S]*?\.eq-ring\{height:336px\}[\s\S]*?\.eq-hero\{top:62px;width:114px;height:212px;margin-left:-57px\}[\s\S]*?\.eq-slot\{width:54px;height:54px;border-radius:12px\}[\s\S]*?\.eq-slot\[data-slot="head"\]\{left:20px;top:12px\}[\s\S]*?\.eq-slot\[data-slot="weapon"\]\{right:20px;top:12px\}[\s\S]*?\.eq-slot\[data-slot="ring2"\]\{right:20px;top:192px\}[\s\S]*?\.eq-slot\[data-slot="mount"\]\{right:20px;top:252px\}/);
// reduced-motion 仅关闭动画/过渡并隐藏浮字，不压平布局。
const reduced = (bagCss.match(/@media \(prefers-reduced-motion: reduce\)\{[\s\S]*?\n\}/) || [''])[0];
assert.match(reduced, /animation:none!important;transition:none!important/);
assert.match(reduced, /\.eq-float\{display:none\}/);
assert.doesNotMatch(bagCss, /prefers-reduced-motion[\s\S]*transform-style:flat/);
assert.doesNotMatch(reduced, /transform:none/);
// 图标模块接入与全身立绘调用。
assert.ok(indexSrc.includes('<script src="js/equip-icons.js"></script>'), 'index.html 应引入 equip-icons.js');
assert.ok(indexSrc.indexOf('js/equip-icons.js') < indexSrc.indexOf('js/bag.js'), 'equip-icons.js 应在 bag.js 之前加载');
assert.match(bagSrc, /XY\.EquipIcon\.html/, 'bag.js 应使用 XY.EquipIcon.html');
assert.match(bagSrc, /XY\.fullBody/, 'bag.js 应使用 XY.fullBody 全身立绘');
assert.doesNotMatch(bagSrc, /eq-face|eq-part|eq-relics|eq-name/, 'bag.js 不应再渲染旧面层/部位/槽名');
assert.doesNotMatch(bagSrc, /autoall/, '旧 autoall 分支应移除');
assert.match(bagSrc, /十槽齐强/);
assert.match(audioSrc, /name === 'upgrade'/);
assert.match(audioSrc, /name === 'upgradeBig'/);
assert.ok(uiSrc.includes("['bag','装备','装','bag']"), '首页按钮应改为「装备」');
assert.ok(!uiSrc.includes('查看行囊'), '旧文案「查看行囊」应替换为「查看装备」');
assert.ok(uiSrc.includes('查看装备'), '应保留「查看装备」入口');
assert.match(fs.readFileSync(path.join(ROOT_DIR, 'demo/js/state.js'), 'utf8'), /autoEnhanceAll: autoEnhanceAll/);

console.log('通过装备页回归（方案 D 人形居中 + 十槽左右各 5 格 + 水墨金箔浮雕图标 / 直接一键强化与逐槽特效 / 本槽确认条与降级 / 状态层对齐齐强）');
