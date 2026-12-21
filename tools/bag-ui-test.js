// 装备页回归：方案 D 人形居中 + 十槽左右各 5 格 + 水墨金箔浮雕图标（全身立绘 / 一键强化与特效 / 子页流程）
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 图字（glyphs.js）加载后文本被 .gx 块包裹：断言前还原 .sr-only 原文（架构 §2.10）
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });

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

for (const file of ['data', 'balance', 'fashion', 'meta', 'state', 'portraits', 'glyphs', 'icons', 'equip-icons', 'bag']) {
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
s.heroGear.tang.worn = { neck: 10, ring: 11, ring2: 12 };
s.sharedGear.neck.items = [
  { uid: 10, slot: 'neck', q: 0, lv: 0, school: 'magic', affixes: {}, name: '骷髅念珠', set: 'qujing', from: 1 }
];
s.sharedGear.ring.items = [
  { uid: 11, slot: 'ring', q: 0, lv: 0, school: 'burst', affixes: {}, name: '定风环', set: 'qujing', from: 1 },
  { uid: 12, slot: 'ring', q: 0, lv: 0, school: 'burst', affixes: {}, name: '凤鸣戒', set: 'qujing', from: 1 }
];
const wornShared = (hid, sid, state = s) => {
  const uid = state.heroGear[hid] && state.heroGear[hid].worn && state.heroGear[hid].worn[sid];
  if (uid == null) return null;
  const group = sid === 'neck' ? 'neck' : 'ring';
  return state.sharedGear[group].items.find(it => it.uid === uid) || null;
};
const lvOf = (sl, hid = 'tang') => XY.State.isShared(sl.id)
  ? (() => { const it = wornShared(hid, sl.id); return it ? (it.lv || 0) : null; })()
  : s.heroGear[hid].slots[sl.id].lv;
const setLv = (sl, lv, hid = 'tang') => {
  if (XY.State.isShared(sl.id)) { const it = wornShared(hid, sl.id); if (it) it.lv = lv; }
  else s.heroGear[hid].slots[sl.id].lv = lv;
};
const setAllLv = (lv, hid = 'tang') => { for (const sl of XY.SLOTS) setLv(sl, lv, hid); };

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
const html = () => ungx(root.innerHTML);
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
assert.match(html(), /class="eq-share eq-share-btn" data-bag="pool" aria-label="打开公共首饰库">公共首饰 3 件 ›<\/button>/, '角色栏应显示公共首饰库入口与件数');
assert.equal(count(/<i class="eq-own(?: shared)?"/g), 10, '十槽各有归属徽标');
assert.equal(count(/<i class="eq-own shared"/g), 3, '项链与双戒显示公共徽标');
assert.equal(count(/<i class="eq-own" aria-hidden="true">唐<\/i>/g), 7, '头衣鞋武与三异宝显示唐僧专属徽标');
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
setAllLv(5);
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
for (const sl of XY.SLOTS) assert.equal(lvOf(sl), 6, '齐强后十槽各 +1：' + sl.id);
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
setAllLv(7);
s.heroGear.tang.slots.head.lv = 3;
click('slot:head');
assert.match(html(), /补齐 \+3→\+7 后齐强 · 最多 1200 两 · 不含符/);
const alignWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '一键强化补齐也不弹确认条');
assert.equal(writes, alignWrites + 1, '补齐+齐强应只落盘一次');
for (const sl of XY.SLOTS) assert.equal(lvOf(sl), 8, '补齐后十槽同级 +8：' + sl.id);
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
setAllLv(0);
s.silver = 100;
click('slot:head');
const lowWrites = writes;
click('auto');
assert.doesNotMatch(html(), /class="eq-confirm"/, '银两充足/不足均不弹确认条');
assert.equal(writes, lowWrites + 1);
assert.ok(s.heroGear.tang.slots.head.lv > 0, '低银两直接齐强应生效');
let lowOpen = 0;
for (const sl of XY.SLOTS) if (lvOf(sl) > 0) lowOpen++;
assert.equal(lowOpen, 5, '100 两可成功 5 槽各一次');
assert.match(html(), /class="eq-msg">十槽齐强：\+0 起各强 1 次 · 成功 5\/10 · 花 90 两 · 银两不足已停/);
// 不足一次强化费用：点击无效果。
s.silver = 5;
setAllLv(3);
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
const lvList = XY.SLOTS.filter(sl => sl.id !== 'relic').map(sl => lvOf(sl));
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
for (const sl of XY.SLOTS) assert.equal(lvOf(sl), 8);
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
for (const sl of XY.SLOTS) assert.equal(lvOf(sl), 8);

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
for (const sl of XY.SLOTS) if (sl.id !== 'head') assert.equal(lvOf(sl), 7);
assert.equal(rc.perSlot.head.tries, 2);
assert.equal(rc.perSlot.weapon.tries, 0);
assert.ok(rc.after.spread <= rc.before.spread);

// 10e) 全败时仍始终优先最低等级槽。
setAllLv(5); s.heroGear.tang.slots.head.lv = 0;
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
for (const sl of XY.SLOTS) if (sl.id !== 'relic') assert.equal(lvOf(sl), 5);

// 10g) 极低成功率触发 200 次上限。
setAllLv(20); s.heroGear.tang.slots.head.lv = 0; s.silver = 1e9; Math.random = () => 0.9999;
const rf = XY.State.autoEnhanceAll(1e9);
assert.equal(rf.tries, 200);
assert.equal(rf.stopped, 'cap');
assert.equal(rf.phases.align.complete, false);
assert.equal(rf.perSlot.head.tries, 200);
Math.random = origRandom;

// 10h) 专属槽仍按角色独立：切换角色显示各自七槽，强化/预设/比较互不影响。
for (const hid of ['tang', 'wukong']) {
  for (const sl of XY.State.heroSlots()) {
    const b = s.heroGear[hid].slots[sl.id];
    b.lv = 0; b.items = []; b.equipped = 0;
  }
  s.heroGear[hid].worn = { neck: null, ring: null, ring2: null };
  s.heroGear[hid].presets = [null, null, null];
}
s.sharedGear = { neck: { items: [] }, ring: { items: [] } };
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
  assert.equal(g.slots.weapon.items[0].owner, hid, hid + ' 旧武器归属本人');
  assert.equal(g.slots.weapon.equipped, 0);
  assert.equal(g.slots.head.lv, 1);
  assert.equal(Object.keys(g.slots).length, 7, hid + ' 专属仅七槽');
  for (const sid of ['neck', 'ring', 'ring2']) assert.ok(!(sid in g.slots), hid + ' 专属槽不含 ' + sid);
  assert.deepEqual({ ...g.worn }, { neck: null, ring: null, ring2: null }, hid + ' 公共首饰初始空戴');
}
assert.equal(old.sharedGear.neck.items.length, 0, '旧档无公共项链');
assert.equal(old.sharedGear.ring.items.length, 0, '旧档无公共戒指');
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

// 10j) 入队继承：新徒弟获得本命专属槽强化等级/自动穿戴公共首饰，不复制传家装备与预设。
XY.Storage.read = () => null;
const joined = XY.State.load();
joined.heroes = ['tang'];
joined.uid = 900;
for (const sl of XY.State.heroSlots()) joined.heroGear.tang.slots[sl.id].lv = 2;
joined.heroGear.tang.slots.weapon.lv = 4;
joined.heroGear.tang.slots.head.lv = 3;
joined.heroGear.tang.slots.weapon.items = [{ uid: 801, slot: 'weapon', owner: 'tang', q: 2, school: 'phys', affixes: { atk: 10 }, name: '传家棒', set: 'qujing', from: 3 }];
joined.heroGear.tang.slots.weapon.equipped = 0;
joined.heroGear.tang.presets[0] = { weapon: 801 };
joined.sharedGear.neck.items = [
  { uid: 811, slot: 'neck', q: 1, lv: 1, school: 'magic', affixes: {}, name: '旧链', set: 'qujing', from: 1 },
  { uid: 812, slot: 'neck', q: 3, lv: 2, school: 'magic', affixes: {}, name: '好链', set: 'huoyun', from: 9 }
];
joined.sharedGear.ring.items = [
  { uid: 821, slot: 'ring', q: 0, lv: 0, school: 'burst', affixes: {}, name: '戒一', set: 'qujing', from: 1 },
  { uid: 822, slot: 'ring', q: 2, lv: 1, school: 'burst', affixes: {}, name: '戒二', set: 'huoyun', from: 5 },
  { uid: 823, slot: 'ring', q: 1, lv: 0, school: 'burst', affixes: {}, name: '戒三', set: 'pansi', from: 3 }
];
const joinRnd = Math.random;
Math.random = () => 0;
const uidBeforeJoin = joined.uid;
XY.State.unlockFor(XY.STAGES.find(st => st.unlock === 'wukong'), true);
Math.random = joinRnd;
assert.deepEqual(Array.from(joined.heroes), ['tang', 'wukong']);
const wk = joined.heroGear.wukong;
for (const sl of XY.State.heroSlots()) assert.equal(wk.slots[sl.id].lv, joined.heroGear.tang.slots[sl.id].lv, '新徒弟继承队长槽位强化等级：' + sl.id);
assert.equal(wk.slots.weapon.lv, 4, '新徒弟武器继承 +4');
assert.equal(wk.slots.head.lv, 3, '新徒弟头槽继承 +3');
for (const sid of ['head', 'body', 'shoe', 'weapon']) {
  assert.equal(wk.slots[sid].items.length, 1, '新徒弟获得本命 ' + sid);
  assert.equal(wk.slots[sid].items[0].owner, 'wukong', sid + ' 归属新英雄');
  assert.ok(wk.slots[sid].items[0].uid >= uidBeforeJoin, '继承装备应重新编号');
}
assert.equal(wk.slots.weapon.items[0].name, XY.HERO_WEAPON.wukong, '新徒弟武器为本命武器');
assert.notEqual(wk.slots.weapon.items[0].name, '传家棒', '不复制队长武器');
assert.notEqual(wk.slots.weapon.items[0].uid, 801);
for (const sid of ['relic', 'mount', 'pet']) assert.equal(wk.slots[sid].items.length, 0, '异宝槽不复制');
assert.equal(joined.heroGear.tang.slots.weapon.items[0].uid, 801, '队长装备不变');
assert.deepEqual(Array.from(wk.presets), [null, null, null], '继承不复制预设');
assert.equal(wk.worn.neck, 812, '新徒弟自动佩戴池中最高品项链');
assert.equal(wk.worn.ring, 822, '新徒弟自动佩戴最高品戒指');
assert.equal(wk.worn.ring2, 823, '新徒弟自动佩戴次高品戒指');
assert.equal(joined.heroGear.tang.worn.neck, null, '队长未被自动佩戴改动');
assert.equal(joined.heroGear.bajie.slots.weapon.lv, 0, '未入队英雄不应获得继承');
joined.heroes = ['tang'];
joined.heroGear.bajie.slots.head.lv = 6;
XY.State.unlockFor(XY.STAGES.find(st => st.unlock === 'bajie'), true);
assert.equal(joined.heroGear.bajie.slots.head.lv, 6, '目标已有进度时入队不应覆盖');
assert.equal(joined.heroGear.bajie.slots.weapon.lv, 0, '已有进度时不继承队长整套');

// 10k) 异宝仅提供属性（不提供技能），按角色入槽；掉落/奖励按入队英雄各自结算。
const realm = XY.State.load();
realm.heroes = ['tang', 'wukong'];
const relicStage = XY.STAGES.find(st => st.relic);
const relicGot = XY.State.unlockFor(relicStage, true);
assert.ok(relicGot.includes('relic:' + relicStage.relic), '异宝解锁应返回 relic:<id> 提示');
for (const hid of XY.HERO_ORDER) {
  const b = realm.heroGear[hid].slots.relic;
  assert.equal(b.items.length, 1, hid + ' 应获得法宝');
  const it = b.items[0];
  assert.ok(!('skill' in it), '异宝 item 不应含 skill 字段');
  assert.equal(it.from, relicStage.id, '异宝 from 应为当前关卡');
  assert.equal(it.name, relicStage.prize, '异宝名称应为关卡奖励名');
  assert.equal(b.equipped, 0);
}
assert.deepEqual(XY.State.unlockFor(relicStage, true), [], '重复解锁异宝应幂等');
assert.equal(XY.State.heroGearSkills, undefined, 'heroGearSkills 应已退场');
assert.equal(XY.State.heroSkills, undefined, 'heroSkills 应已退场');
for (const hid of XY.HERO_ORDER) {
  realm.heroGear[hid].worn = { neck: null, ring: null, ring2: null };
  for (const sl of XY.State.heroSlots()) {
    const b = realm.heroGear[hid].slots[sl.id];
    b.lv = 0; b.items = []; b.equipped = 0;
  }
  realm.heroGear[hid].presets = [null, null, null];
}
realm.sharedGear = { neck: { items: [] }, ring: { items: [] } };
realm.heroGear.tang.slots.weapon.items = [{ uid: 998, slot: 'weapon', q: 2, school: 'phys', affixes: { atk: 10 }, name: '测试棒', set: 'qujing', from: 3 }];
realm.heroGear.tang.slots.weapon.equipped = 0;
assert.ok(XY.State.heroStats('tang').atk > XY.HEROES.tang.atk, '唐僧装备属性生效');
assert.equal(XY.State.heroStats('wukong').atk, XY.HEROES.wukong.atk, '悟空属性不受唐僧装备影响');
const countItems = hid => XY.State.heroSlots().reduce((n, sl) => n + realm.heroGear[hid].slots[sl.id].items.length, 0);
Math.random = () => 0;
const beforeDrop = { tang: countItems('tang'), wukong: countItems('wukong'), bajie: countItems('bajie'), sha: countItems('sha') };
const loot = XY.State.drop(7, true);
assert.equal(loot.grants.length, 2, '每位入队英雄各自一件掉落');
assert.deepEqual(Array.from(loot.grants, g => g.hero), ['tang', 'wukong']);
for (const g of loot.grants) {
  assert.equal(g.item.owner, g.hero, '专属掉落归属该英雄');
  assert.equal(g.item.slot, 'head');
}
assert.equal(countItems('tang'), beforeDrop.tang + 1, '唐僧获得独立掉落');
assert.equal(countItems('wukong'), beforeDrop.wukong + 1, '悟空获得独立掉落');
assert.equal(countItems('bajie'), beforeDrop.bajie, '未入队八戒不掉落');
assert.equal(countItems('sha'), beforeDrop.sha, '未入队沙僧不掉落');
const multiReward = XY.State.reward(XY.STAGES[0]);
assert.equal(multiReward.filter(l => /^唐僧 · |^孙悟空 · /.test(l)).length, 2, '多人奖励文案按英雄分行');
realm.heroes = ['tang'];
const soloReward = XY.State.reward(XY.STAGES[1]);
assert.equal(soloReward.filter(l => /^唐僧 · /.test(l)).length, 1, '单人奖励同样带英雄名前缀');
assert.equal(soloReward.filter(l => /^孙悟空 · /.test(l)).length, 0, '未入队英雄不参与结算');
Math.random = origRandom;
// 10l) 新掉落模型：项链/戒指为公共池物品，无 owner、lv=0，槽位归一为 ring。
const ringState = XY.State.load();
const rr = Math.random;
Math.random = () => 0.9;
const ringDrop = XY.State.makeGear(1);
Math.random = rr;
assert.equal(ringDrop.slot, 'ring', '高随机落点为公共戒指池');
assert.equal(ringDrop.lv, 0, '公共首饰初始强化为 0');
assert.ok(!('owner' in ringDrop), '公共首饰无固定归属');
assert.ok(XY.ITEM_NAMES.ring.includes(ringDrop.name), '公共戒指名称来自戒指名称池');
assert.equal(Object.keys(ringState.heroGear.tang.slots).length, 7, '专属仅七槽');
assert.ok(!('ring' in ringState.heroGear.tang.slots), '专属槽不再包含戒指');
assert.equal(ringState.sharedGear.ring.items.length, 0, '新档公共戒指池为空');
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
  Math.random = () => 0.36;
  const g = XY.State.makeGear(1);
  assert.equal(g.slot, 'body');
  assert.equal(g.q, 0);
  assert.equal(g.school, 'guard');
  assert.equal(g.set, 'guard');
  assert.equal(g.name, '虎皮裙');
  assert.equal(g.slotSet, 'sb04', '掉落按槽位套装池抽样');
  assert.equal(g.owner, 'tang');
  assert.ok(!('lv' in g), '专属装备无独立强化字段');
  const box = dropState.heroGear.tang.slots.body;
  box.items = [Object.assign({}, g, { uid: 7001 })];
  box.equipped = 0;
  const silver0 = dropState.silver;
  Math.random = () => 0.36;
  const dup = XY.State.drop(1, true);
  assert.equal(dup.type, 'silver', '同槽位套装重复掉落折银');
  assert.equal(dup.hero, 'tang');
  assert.equal(dropState.silver, silver0 + XY.QUALITY[0].silver);
  box.items[0].slotSet = 'sb03';
  Math.random = () => 0.36;
  const fresh2 = XY.State.drop(1, true);
  Math.random = origRandom;
  assert.equal(fresh2.type, 'gear', '槽位套装不同不视为重复');
  assert.equal(fresh2.item.slotSet, 'sb04');
  assert.equal(fresh2.item.owner, 'tang');
  assert.equal(box.items.length, 2);
}

// 10n) 旧共享十槽与每人独立旧档迁移：专属归位、首饰入公共池、slotSet 合法回填、幂等且属性一致。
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
  const wornSeen = new Set();
  for (const hid of XY.HERO_ORDER) {
    const g = loaded.heroGear[hid];
    assert.equal(Object.keys(g.slots).length, 7, hid + ' 专属七槽');
    const body = g.slots.body.items[0];
    assert.ok(body.slotSet, hid + ' body 应回填 slotSet');
    assert.ok(XY.SLOT_SET_POOL.body.includes(body.slotSet), hid + ' body slotSet 应属于槽位池');
    assert.equal(body.owner, hid, hid + ' body 归属本人');
    for (const sid of ['neck', 'ring', 'ring2']) {
      const uid = g.worn[sid];
      assert.ok(uid != null, hid + ' ' + sid + ' 应回填佩戴');
      const group = sid === 'neck' ? 'neck' : 'ring';
      const it = loaded.sharedGear[group].items.find(x => x.uid === uid);
      assert.ok(it, hid + ' ' + sid + ' worn uid 应在公共池');
      assert.equal(it.slot, group);
      assert.ok(!('owner' in it), '公共首饰无 owner');
      const pool = sid === 'neck' ? XY.SLOT_SET_POOL.neck : XY.SLOT_SET_POOL.ring;
      assert.ok(it.slotSet, hid + ' ' + sid + ' 公共首饰应回填 slotSet');
      assert.ok(pool.includes(it.slotSet), hid + ' ' + sid + ' slotSet 应属于池');
      assert.notEqual(it.slotSet, 'sb01', hid + ' 非法 slotSet 应被替换');
      assert.ok(!wornSeen.has(uid), '全队同一首饰仅一人佩戴');
      wornSeen.add(uid);
    }
    assert.notEqual(g.worn.ring, g.worn.ring2, hid + ' 双戒不同 uid');
  }
  assert.equal(loaded.sharedGear.neck.items.length, 4, '四人各一条项链入公共池');
  assert.equal(loaded.sharedGear.ring.items.length, 8, '四人各两枚戒指入公共池');
  assert.equal(loaded.heroGear.tang.slots.body.items[0].uid, 3101, 'tang 保留原 body uid');
  assert.equal(loaded.heroGear.tang.worn.neck, 3102, 'tang 保留原项链 uid');
  assert.equal(loaded.heroGear.tang.worn.ring, 3103);
  assert.equal(loaded.heroGear.tang.worn.ring2, 3104);
  assert.notEqual(loaded.heroGear.wukong.slots.body.items[0].uid, 3101, '其余英雄装备重新编号');
  assert.notEqual(loaded.heroGear.wukong.worn.neck, 3102, '其余英雄首饰副本重新编号');
  assert.equal(JSON.stringify(XY.State.heroGearStats('tang')), JSON.stringify(XY.State.heroGearStats('wukong')), '回填后四英雄属性一致');
  const once = JSON.stringify({ h: loaded.heroGear, s: loaded.sharedGear });
  XY.Storage.read = () => JSON.parse(JSON.stringify(loaded));
  const again = XY.State.load();
  assert.equal(JSON.stringify({ h: again.heroGear, s: again.sharedGear }), once, '迁移应幂等');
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
  const ssSet = new Set(), ringSet = new Set(), perWorn = new Set();
  assert.equal(per.sharedGear.neck.items.length, 0, '旧每人独立档无项链池物品');
  assert.equal(per.sharedGear.ring.items.length, 4, '四英雄戒指入公共池');
  for (const hid of XY.HERO_ORDER) {
    ssSet.add(per.heroGear[hid].slots.body.items[0].slotSet);
    const ring = per.sharedGear.ring.items.find(it => it.uid === per.heroGear[hid].worn.ring);
    assert.ok(ring, hid + ' 旧戒指应回填 worn 并指向公共池');
    assert.ok(!('owner' in ring));
    ringSet.add(ring.slotSet);
    perWorn.add(ring.uid);
    assert.ok(XY.SLOT_SET_POOL.ring.includes(ring.slotSet), hid + ' 戒指 slotSet 属于池');
    assert.ok(!('ring' in per.heroGear[hid].slots), hid + ' 专属槽不含 ring');
    assert.equal(JSON.stringify(XY.State.heroGearStats(hid)), JSON.stringify(XY.State.heroGearStats('tang')), hid + ' 缺 slotSet 旧档回填后属性一致');
  }
  assert.equal(ssSet.size, 1, '回填 hash 不含 uid，四英雄同款装备 slotSet 一致');
  assert.equal(ringSet.size, 1, '四英雄同款旧戒指回填 slotSet 一致');
  assert.equal(perWorn.size, 4, '四英雄佩戴各自旧戒指副本');
}

// 10o) 槽位套装加成：品质三阶累计、候选覆盖、双戒同套 +1 阶、scale=0 关闭与公共池图录计数。
{
  XY.Storage.read = () => null;
  const st = XY.State.load();
  const slots = st.heroGear.tang.slots;
  slots.body.items = []; slots.body.equipped = 0; slots.body.lv = 0;
  st.heroGear.tang.worn = { neck: null, ring: null, ring2: null };
  st.sharedGear = { neck: { items: [] }, ring: { items: [] } };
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
  st.sharedGear.ring.items = [mk('ring', 1, 'sr01', 5101), mk('ring', 1, 'sr01', 5102)];
  st.heroGear.tang.worn.ring = 5101;
  st.heroGear.tang.worn.ring2 = 5102;
  assert.deepEqual(slotDelta(), { crit: 1, atk: 24 }, '双戒同套各 +1 阶（一阶→二阶）');
  st.sharedGear.ring.items[1] = mk('ring', 0, 'sr10', 5103);
  st.heroGear.tang.worn.ring2 = 5103;
  assert.deepEqual(slotDelta(), { crit: 0.5, atk: 6 }, '双戒不同套不共鸣');
  st.sharedGear.ring.items[0] = mk('ring', 5, 'sr01', 5104);
  st.sharedGear.ring.items[1] = mk('ring', 5, 'sr01', 5105);
  st.heroGear.tang.worn.ring = 5104;
  st.heroGear.tang.worn.ring2 = 5105;
  assert.deepEqual(slotDelta(), { crit: 1, atk: 24, spd: 3 }, '双戒共鸣封顶三阶');
  const oldScale = XY.BALANCE.slotSetScale;
  XY.BALANCE.slotSetScale = 0;
  assert.deepEqual(XY.State.slotSetItemStats(mk('body', 5, 'sb01'), 0), {}, 'scale=0 关闭槽位套装');
  XY.BALANCE.slotSetScale = oldScale;
  st.sharedGear.neck.items = [mk('neck', 2, 'sn03', 5201), mk('neck', 0, 'sn03', 5202)];
  const counts = XY.State.slotSetCounts();
  assert.equal(counts.sr01, 2, '公共双戒同名套按件计两件（不因佩戴翻倍）');
  assert.equal(counts.sn03, 2, '图录统计含未佩戴公共首饰');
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

// 10q) 新格式迁移：公共池 uid 优先清洗，专属 uid 冲突重编号并重映射预设；clamp/归属/槽位归一/双戒冲突/幂等。
{
  const rawNew = {
    stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null,
    heroes: ['tang', 'wukong'], silver: 0, charms: { 5: 0, 10: 0, 20: 0, 30: 0, 50: 0 },
    speed: 2, uid: 1, cleared: {},
    heroGear: {
      tang: {
        slots: {
          head: {
            lv: 200, equipped: 9,
            items: [{ uid: 10, slot: 'body', owner: 'wukong', q: 1, school: 'guard', affixes: { hp: 1 }, name: '甲', set: 'qujing', from: 1, slotSet: 'sb01' }]
          },
          weapon: { lv: -3, items: [], equipped: 0 }
        },
        worn: { neck: 20, ring: 21, ring2: 21 },
        presets: [{ head: 10, neck: 20, ring: 21, ring2: 30 }, null, null]
      },
      wukong: {
        slots: {},
        worn: { neck: 30, ring: 21, ring2: 31 },
        presets: [null, { ring: 30 }, null]
      }
    },
    sharedGear: {
      neck: {
        items: [
          { uid: 20, slot: 'ring', owner: 'tang', lv: -5, q: 2, school: 'magic', affixes: { magic: 2 }, name: '链A', set: 'huoyun', from: 2, slotSet: 'sb01' },
          { uid: 10, slot: 'neck', owner: 'wukong', lv: 300, q: 1, school: 'magic', affixes: {}, name: '链B', set: 'qujing', from: 1, slotSet: 'sn02' }
        ]
      },
      ring: {
        items: [
          { uid: 21, slot: 'neck', owner: 'tang', lv: 4, q: 1, school: 'burst', affixes: {}, name: '戒A', set: 'pansi', from: 3, slotSet: 'sr01' },
          { uid: 30, slot: 'ring', lv: 2, q: 2, school: 'burst', affixes: {}, name: '戒B', set: 'huoyun', from: 5, slotSet: 'sb02' },
          { uid: 31, slot: 'ring', lv: 1, q: 0, school: 'burst', affixes: {}, name: '戒C', set: 'guizhen', from: 7, slotSet: 'sr01' }
        ]
      }
    }
  };
  XY.Storage.read = () => rawNew;
  const loaded = XY.State.load();
  const tg = loaded.heroGear.tang, wk = loaded.heroGear.wukong;
  assert.equal(tg.slots.head.lv, 120, '专属槽强化等级 clamp 到 120');
  assert.equal(tg.slots.weapon.lv, 0, '负等级归 0');
  assert.equal(Object.keys(tg.slots).length, 7, '专属仅七槽');
  const headIt = tg.slots.head.items[0];
  assert.equal(headIt.owner, 'tang', '专属物品归属强制为容器英雄');
  assert.equal(headIt.slot, 'head', '专属物品槽位强制为容器槽');
  assert.equal(headIt.uid, 32, '与公共项链冲突的专属 uid 重编号');
  assert.deepEqual({ ...tg.presets[0] }, { head: 32, neck: 20, ring: 21, ring2: 30 }, '预设按冲突重映射');
  const neckA = loaded.sharedGear.neck.items[0], neckB = loaded.sharedGear.neck.items[1];
  assert.equal(neckA.uid, 20); assert.equal(neckA.slot, 'neck', '公共项链槽位归一');
  assert.ok(!('owner' in neckA), '公共首饰移除 owner');
  assert.equal(neckA.lv, 0, '公共首饰负强化归 0');
  assert.ok(XY.SLOT_SET_POOL.neck.includes(neckA.slotSet) && neckA.slotSet !== 'sb01', '错组槽位套装回填到项链池');
  assert.equal(neckB.uid, 10); assert.equal(neckB.lv, 120, '公共首饰强化 clamp 到 120');
  assert.equal(neckB.slotSet, 'sn02', '合法项链套装保留');
  const ringA = loaded.sharedGear.ring.items[0], ringB = loaded.sharedGear.ring.items[1], ringC = loaded.sharedGear.ring.items[2];
  assert.equal(ringA.slot, 'ring', '误放项槽位强制归 ring');
  assert.equal(ringA.lv, 4, '公共首饰强化随物品保留');
  assert.ok(!('owner' in ringA));
  assert.ok(XY.SLOT_SET_POOL.ring.includes(ringB.slotSet) && ringB.slotSet !== 'sb02', '错组槽位套装回填到戒指池');
  assert.equal(ringC.slotSet, 'sr01');
  assert.deepEqual({ ...tg.worn }, { neck: 20, ring: 21, ring2: null }, '同人双戒同 uid 剔除右戒');
  assert.deepEqual({ ...wk.worn }, { neck: null, ring: null, ring2: 31 }, '跨组与全局重复引用剔除，保留合法右戒');
  for (const sl of XY.State.heroSlots()) assert.equal(wk.slots[sl.id].lv, 0, '缺失专属槽补齐 +0：' + sl.id);
  assert.deepEqual({ ...wk.presets[1] }, { ring: 30 });
  const allUids = [headIt.uid].concat(loaded.sharedGear.neck.items.map(i => i.uid), loaded.sharedGear.ring.items.map(i => i.uid));
  assert.equal(loaded.uid, Math.max.apply(null, allUids) + 1, 'uid 指针越过全部物品');
  const snapNew = JSON.parse(JSON.stringify(loaded));
  XY.Storage.read = () => snapNew;
  const again = XY.State.load();
  for (const hid of XY.HERO_ORDER) {
    assert.deepEqual({ ...again.heroGear[hid].worn }, { ...loaded.heroGear[hid].worn }, hid + ' worn 二次加载幂等');
    assert.deepEqual(again.heroGear[hid].presets, loaded.heroGear[hid].presets, hid + ' presets 二次加载幂等');
    assert.deepEqual(again.heroGear[hid].slots, loaded.heroGear[hid].slots, hid + ' 专属槽二次加载幂等');
  }
  assert.deepEqual(again.sharedGear, loaded.sharedGear, '公共池二次加载幂等');
  assert.equal(again.uid, loaded.uid, 'uid 二次加载不变');
}

// 10r) 每人独立十槽旧档迁移：首饰合并入公共池、空共享槽强化折银、佩戴指针与预设保留、幂等。
{
  const rawPerOld = {
    stage: 1, maxStage: 1, level: 1, exp: 0, keys: [], incense: 3, run: null,
    heroes: ['tang', 'wukong'], silver: 100, charms: { 5: 0, 10: 0, 20: 0, 30: 0, 50: 0 },
    speed: 2, uid: 100, cleared: {},
    heroGear: {
      tang: {
        slots: {
          head: { lv: 2, equipped: 0, items: [{ uid: 101, slot: 'head', q: 1, school: 'guard', affixes: { hp: 5 }, name: '旧帽', set: 'qujing', from: 1 }] },
          neck: { lv: 3, equipped: 0, items: [{ uid: 110, slot: 'neck', q: 1, school: 'magic', affixes: { magic: 3 }, name: '唐链', set: 'qujing', from: 2 }] },
          ring: { lv: 1, equipped: 1, items: [
            { uid: 111, slot: 'ring', q: 0, school: 'burst', affixes: { crit: 1 }, name: '唐戒1', set: 'huoyun', from: 2 },
            { uid: 112, slot: 'ring', q: 1, school: 'burst', affixes: { crit: 2 }, name: '唐戒2', set: 'huoyun', from: 2 }
          ] },
          ring2: { lv: 4, equipped: 0, items: [{ uid: 113, slot: 'ring2', q: 2, school: 'burst', affixes: { crit: 3 }, name: '唐右戒', set: 'huoyun', from: 2 }] }
        },
        presets: [{ head: 101, neck: 110, ring: 112, ring2: 113 }, null, null]
      },
      wukong: {
        slots: {
          neck: { lv: 5, equipped: 0, items: [] },
          ring2: { lv: 2, equipped: 0, items: [{ uid: 120, slot: 'ring2', q: 1, school: 'burst', affixes: { crit: 1 }, name: '悟右戒', set: 'pansi', from: 3 }] }
        },
        presets: [null, null, null]
      },
      bajie: {
        slots: { ring: { lv: 1, equipped: 0, items: [{ uid: 121, slot: 'ring', q: 0, school: 'burst', affixes: { crit: 1 }, name: '戒戒', set: 'pansi', from: 2 }] } },
        presets: [null, null, null]
      },
      sha: { slots: {}, presets: [null, null, null] }
    }
  };
  const refund5 = [0, 1, 2, 3, 4].reduce((n, lv) => n + XY.ENHANCE.cost(lv), 0);
  XY.Storage.read = () => rawPerOld;
  const pl = XY.State.load();
  assert.equal(pl.silver, 100 + refund5, '空共享项链槽 +5 折银一次');
  assert.equal(pl.sharedGear.neck.items.length, 1, '仅非空共享项链入池');
  const pn = pl.sharedGear.neck.items[0];
  assert.equal(pn.uid, 110); assert.equal(pn.slot, 'neck'); assert.equal(pn.lv, 3, '项链强化等级随物品走');
  assert.ok(!('owner' in pn), '迁移后公共项链无 owner');
  assert.ok(XY.SLOT_SET_POOL.neck.includes(pn.slotSet), '旧项链回填项链套装');
  assert.equal(pl.sharedGear.ring.items.length, 5, '三人戒指全部并入公共戒指池');
  const byUid = {};
  pl.sharedGear.ring.items.forEach(it => { byUid[it.uid] = it; assert.ok(!('owner' in it), '公共戒指无 owner'); assert.equal(it.slot, 'ring', 'ring2 归一 ring 池'); assert.ok(XY.SLOT_SET_POOL.ring.includes(it.slotSet), '旧戒指回填戒指套装'); });
  assert.equal(byUid[111].lv, 1); assert.equal(byUid[112].lv, 1);
  assert.equal(byUid[113].lv, 4, '右戒带原槽位强化等级');
  assert.equal(byUid[120].lv, 2); assert.equal(byUid[121].lv, 1);
  assert.deepEqual({ ...pl.heroGear.tang.worn }, { neck: 110, ring: 112, ring2: 113 }, '旧佩戴指针回填，ring 取 equipped 项');
  assert.deepEqual({ ...pl.heroGear.wukong.worn }, { neck: null, ring: null, ring2: 120 }, '空项链槽不产生佩戴指针');
  assert.deepEqual({ ...pl.heroGear.bajie.worn }, { neck: null, ring: 121, ring2: null });
  assert.deepEqual({ ...pl.heroGear.sha.worn }, { neck: null, ring: null, ring2: null });
  assert.equal(pl.heroGear.tang.slots.head.lv, 2);
  assert.equal(pl.heroGear.tang.slots.head.items[0].owner, 'tang', '旧专属装备归属本人');
  assert.deepEqual({ ...pl.heroGear.tang.presets[0] }, { head: 101, neck: 110, ring: 112, ring2: 113 }, '旧预设原 uid 保留');
  assert.equal(pl.uid, 122, 'uid 指针推进到最大 uid+1');
  const snapPer = JSON.parse(JSON.stringify(pl));
  XY.Storage.read = () => snapPer;
  const pl2 = XY.State.load();
  assert.equal(pl2.silver, pl.silver, '二次加载不再折银');
  assert.deepEqual(pl2.sharedGear, pl.sharedGear, '公共池二次加载幂等');
  assert.deepEqual({ ...pl2.heroGear.tang.worn }, { ...pl.heroGear.tang.worn }, 'worn 二次加载幂等');
  assert.deepEqual(pl2.heroGear.tang.presets, pl.heroGear.tang.presets, 'presets 二次加载幂等');
}

// 10s) setWear / wornBy / autoWearShared：全队唯一佩戴、转移清引用、拒绝非法参数与自动择人替换。
{
  XY.Storage.read = () => null;
  const sw = XY.State.load();
  sw.heroes = ['tang', 'wukong'];
  const mkIt = (uid, slot, q, lv = 0) => ({ uid, slot, q, lv, school: slot === 'neck' ? 'magic' : 'burst', affixes: {}, name: '测' + uid, set: 'qujing', from: 1, slotSet: slot === 'neck' ? 'sn01' : 'sr01' });
  sw.sharedGear.neck.items = [mkIt(1, 'neck', 0), mkIt(2, 'neck', 1), mkIt(3, 'neck', 2)];
  sw.sharedGear.ring.items = [mkIt(10, 'ring', 0), mkIt(11, 'ring', 1), mkIt(12, 'ring', 2), mkIt(13, 'ring', 3)];
  const neck = uid => sw.sharedGear.neck.items.find(it => it.uid === uid);
  const ring = uid => sw.sharedGear.ring.items.find(it => it.uid === uid);
  assert.equal(XY.State.setWear('tang', 'head', 1, true), false, '专属槽拒绝 setWear');
  assert.equal(XY.State.setWear('nobody', 'neck', 1, true), false, '未知英雄拒绝');
  assert.equal(XY.State.setWear('bajie', 'neck', 1, true), false, '未入队英雄拒绝');
  assert.equal(XY.State.setWear('tang', 'neck', 999, true), false, '池中不存在拒绝');
  assert.equal(XY.State.setWear('tang', 'neck', 10, true), false, '组不匹配拒绝');
  const ws = writes;
  assert.equal(XY.State.setWear('tang', 'ring', 11, true), true);
  assert.equal(XY.State.setWear('tang', 'ring2', 11, true), false, '同人另一手同 uid 拒绝');
  assert.equal(XY.State.setWear('tang', 'neck', 1, true), true);
  assert.deepEqual({ ...sw.heroGear.tang.worn }, { neck: 1, ring: 11, ring2: null });
  assert.equal(writes, ws, 'defer 佩戴不写盘');
  assert.equal(XY.State.setWear('wukong', 'neck', 1, true), true, '公共项链可被他人佩戴');
  assert.equal(sw.heroGear.tang.worn.neck, null, '转移时清除原佩戴者引用');
  assert.deepEqual({ ...XY.State.wornBy(1) }, { hero: 'wukong', slot: 'neck' });
  assert.equal(XY.State.setWear('wukong', 'neck', 1, true), true, '重复佩戴同 uid 返回 true');
  assert.equal(writes, ws, '重复佩戴不写盘');
  assert.equal(XY.State.setWear('wukong', 'ring', 11, true), true);
  assert.equal(sw.heroGear.tang.worn.ring, null, '跨人转移戒指清除原引用');
  assert.equal(XY.State.setWear('tang', 'ring2', 11, true), true, '可把他人戒戴到自己另一手');
  assert.equal(sw.heroGear.wukong.worn.ring, null);
  assert.deepEqual({ ...XY.State.wornBy(11) }, { hero: 'tang', slot: 'ring2' });
  assert.equal(XY.State.setWear('tang', 'ring', 11, true), false, '同人另一手已戴同 uid 拒绝');
  assert.equal(XY.State.setWear('tang', 'ring2', null, true), true, '卸下返回 true');
  assert.equal(sw.heroGear.tang.worn.ring2, null);
  assert.equal(XY.State.setWear('tang', 'ring2', null, true), true, '空槽卸下返回 true');
  assert.equal(writes, ws, '卸空槽不写盘');
  XY.State.setWear('tang', 'neck', 2, false);
  assert.equal(writes, ws + 1, '非 defer 佩戴写盘一次');
  assert.equal(sw.heroGear.tang.worn.neck, 2);
  XY.State.setWear('tang', 'neck', null, false);
  assert.equal(writes, ws + 2, '非 defer 卸下写盘一次');
  assert.equal(sw.heroGear.tang.worn.neck, null);
  assert.equal(XY.State.wornBy(null), null);
  assert.equal(XY.State.wornBy(9999), null);
  for (const hid of XY.HERO_ORDER) sw.heroGear[hid].worn = { neck: null, ring: null, ring2: null };
  const wa = writes;
  assert.deepEqual({ ...XY.State.autoWearShared('wukong', neck(2)) }, { hero: 'wukong', slot: 'neck' }, '优先空槽与指定英雄');
  assert.deepEqual({ ...XY.State.autoWearShared('wukong', neck(3)) }, { hero: 'tang', slot: 'neck' }, '指定英雄满槽后找其他空槽');
  assert.equal(XY.State.autoWearShared('wukong', neck(1)), null, '低品不替换');
  sw.sharedGear.neck.items.push(mkIt(4, 'neck', 5));
  assert.deepEqual({ ...XY.State.autoWearShared('tang', neck(4)) }, { hero: 'wukong', slot: 'neck' }, '高品替换全队最弱槽');
  assert.equal(sw.heroGear.wukong.worn.neck, 4);
  assert.equal(sw.heroGear.tang.worn.neck, 3);
  sw.sharedGear.neck.items.push(mkIt(5, 'neck', 2));
  assert.equal(XY.State.autoWearShared('tang', neck(5)), null, '同品不替换');
  assert.equal(XY.State.autoWearShared('tang', neck(4)), null, '已佩戴物品不再分配');
  assert.equal(XY.State.autoWearShared('tang', mkIt(999, 'neck', 9)), null, '不在池中的物品拒绝');
  assert.equal(XY.State.autoWearShared('tang', mkIt(1, 'head', 9)), null, '专属槽物品拒绝');
  assert.equal(writes, wa, 'autoWearShared 全程不写盘');
  sw.heroes = ['tang'];
  sw.heroGear.tang.worn = { neck: null, ring: null, ring2: null };
  sw.heroGear.wukong.worn = { neck: null, ring: null, ring2: null };
  assert.deepEqual({ ...XY.State.autoWearShared('tang', ring(10)) }, { hero: 'tang', slot: 'ring' });
  assert.deepEqual({ ...XY.State.autoWearShared('tang', ring(11)) }, { hero: 'tang', slot: 'ring2' }, '第二枚戒指进右戒');
  assert.deepEqual({ ...XY.State.autoWearShared('tang', ring(12)) }, { hero: 'tang', slot: 'ring' }, '更高品替换较弱左戒');
  assert.equal(sw.heroGear.tang.worn.ring, 12); assert.equal(sw.heroGear.tang.worn.ring2, 11);
  assert.deepEqual({ ...XY.State.autoWearShared('tang', ring(13)) }, { hero: 'tang', slot: 'ring2' }, '更高品替换较弱右戒');
  assert.equal(sw.heroGear.tang.worn.ring, 12); assert.equal(sw.heroGear.tang.worn.ring2, 13);
  assert.equal(writes, wa, '戒指自动佩戴不写盘');
}

// 10t) drop 公共首饰：入公共池、自动佩戴指定英雄/空槽/替换、同组合判重折银。
{
  const oldSlotsRef = XY.DROP_SLOTS, oldWeightsRef = XY.DROP_WEIGHTS, oldRnd = Math.random;
  const seqRand = vals => { let i = 0; return () => vals[i++ % vals.length]; };
  const q1Seq = [0, 0, 0, 0.5, 0.5, 0, 0.5, 0, 0.5, 0];
  const q0Seq = [0, 0.5, 0, 0.5, 0.5, 0, 0.5, 0.2];
  const ringSeq2 = [0, 0, 0, 0.5, 0.5, 0, 0.5, 0, 0.5, 0.2];
  try {
    XY.DROP_SLOTS = ['neck'];
    XY.DROP_WEIGHTS = { neck: 1 };
    XY.Storage.read = () => null;
    const td = XY.State.load();
    td.heroes = ['tang'];
    Math.random = seqRand(q1Seq);
    const d1 = XY.State.drop(1, true);
    assert.equal(d1.grants.length, 1);
    assert.equal(d1.type, 'gear'); assert.equal(d1.shared, true); assert.equal(d1.hero, null);
    assert.equal(d1.item.slot, 'neck'); assert.equal(d1.item.lv, 0); assert.ok(!('owner' in d1.item));
    assert.equal(d1.item.school, 'guard'); assert.equal(d1.item.q, 1); assert.equal(d1.item.name, '观音璎珞');
    assert.equal(d1.wearHero, 'tang'); assert.equal(d1.wearSlot, 'neck', '公开掉落自动给首选英雄佩戴');
    assert.equal(td.sharedGear.neck.items.length, 1);
    const uid1 = d1.item.uid;
    assert.equal(td.heroGear.tang.worn.neck, uid1);
    assert.equal(td.heroGear.wukong.worn.neck, null, '未入队英雄不自动佩戴');
    const silver1 = td.silver;
    const d2 = XY.State.drop(1, true);
    assert.equal(d2.type, 'silver', '同组合公共首饰折银'); assert.equal(d2.shared, true); assert.equal(d2.hero, null);
    assert.equal(d2.silver, XY.QUALITY[1].silver);
    assert.equal(td.sharedGear.neck.items.length, 1, '折银不入池');
    assert.equal(td.silver, silver1 + XY.QUALITY[1].silver);
    td.sharedGear.neck.items[0].slotSet = 'sn02';
    Math.random = seqRand(q1Seq);
    const d3 = XY.State.drop(1, true);
    assert.equal(d3.type, 'gear', '不同槽位套装不算重复');
    assert.equal(d3.wearHero, null, '同品不替换已佩戴'); assert.equal(d3.wearSlot, null);
    assert.equal(td.sharedGear.neck.items.length, 2);
    assert.equal(td.heroGear.tang.worn.neck, uid1, '同品不改变当前佩戴');
    Math.random = seqRand(q1Seq);
    const d4 = XY.State.drop(19, true);
    assert.equal(d4.type, 'gear'); assert.equal(d4.item.q, 2, '高关掉落更高品质');
    assert.equal(d4.wearHero, 'tang'); assert.equal(d4.wearSlot, 'neck', '高品替换最弱项链');
    assert.equal(td.heroGear.tang.worn.neck, d4.item.uid);
    assert.equal(td.sharedGear.neck.items.length, 3);
    Math.random = seqRand(q0Seq);
    const d5 = XY.State.drop(1, true);
    assert.equal(d5.type, 'gear', '不同槽位套装低品仍入池'); assert.equal(d5.item.q, 0);
    assert.equal(d5.wearHero, null); assert.equal(d5.wearSlot, null, '低品不替换');
    assert.equal(td.sharedGear.neck.items.length, 4);
    assert.equal(td.heroGear.tang.worn.neck, d4.item.uid, '低品不改变当前佩戴');
    Math.random = seqRand(q1Seq);
    const d6 = XY.State.drop(1, true);
    assert.equal(d6.type, 'silver', '与池中已有同组合（含低品以上）折银');
    assert.equal(d6.silver, XY.QUALITY[1].silver);
    assert.equal(td.sharedGear.neck.items.length, 4, '折银不再入池');

    XY.DROP_SLOTS = ['ring'];
    XY.DROP_WEIGHTS = { ring: 1 };
    XY.Storage.read = () => null;
    const tdR = XY.State.load();
    tdR.heroes = ['tang'];
    Math.random = seqRand(q1Seq);
    const rv0 = XY.State.drop(1, true);
    assert.equal(rv0.type, 'gear'); assert.equal(rv0.item.slot, 'ring');
    assert.equal(rv0.item.name, '凤鸣环'); assert.equal(rv0.wearHero, 'tang'); assert.equal(rv0.wearSlot, 'ring');
    assert.equal(tdR.sharedGear.ring.items.length, 1);
    const ruid1 = rv0.item.uid;
    assert.equal(tdR.heroGear.tang.worn.ring, ruid1);
    assert.equal(tdR.heroGear.wukong.worn.ring, null);
    Math.random = seqRand(ringSeq2);
    const rv0b = XY.State.drop(1, true);
    assert.equal(rv0b.type, 'gear', '不同槽位套装戒指入池');
    assert.equal(rv0b.wearHero, 'tang'); assert.equal(rv0b.wearSlot, 'ring2', '第二枚戒指自动进右戒');
    assert.equal(tdR.sharedGear.ring.items.length, 2);
    assert.equal(tdR.heroGear.tang.worn.ring, ruid1, '不替换左戒');
    assert.equal(tdR.heroGear.tang.worn.ring2, rv0b.item.uid);
  } finally {
    XY.DROP_SLOTS = oldSlotsRef;
    XY.DROP_WEIGHTS = oldWeightsRef;
    Math.random = oldRnd;
  }
}

// 10u) 强化：公共首饰强化随物品走、未佩戴拒绝、预算自动强化、autoEnhanceAll 空共享槽 perSlot 形状。
{
  const oldRnd = Math.random;
  try {
    XY.Storage.read = () => null;
    const en = XY.State.load();
    en.heroes = ['tang'];
    en.silver = 1000;
    en.charms[5] = 2;
    en.sharedGear.neck.items = [{ uid: 30, slot: 'neck', q: 2, lv: 2, school: 'magic', affixes: {}, name: '测链', set: 'qujing', from: 1, slotSet: 'sn03' }];
    en.sharedGear.ring.items = [{ uid: 31, slot: 'ring', q: 1, lv: 0, school: 'burst', affixes: {}, name: '测戒', set: 'qujing', from: 1, slotSet: 'sr01' }];
    en.heroGear.tang.worn = { neck: 30, ring: null, ring2: null };
    en.heroGear.tang.slots.weapon.items = [{ uid: 32, slot: 'weapon', q: 1, school: 'phys', affixes: {}, name: '测武', set: 'qujing', from: 1 }];
    en.heroGear.tang.slots.weapon.equipped = 0;
    Math.random = () => 0;
    const boxJson = JSON.stringify(en.heroGear.tang.slots);
    const we0 = writes;
    const er = XY.State.enhance('neck', 0, false, 'tang');
    assert.equal(er.ok, true); assert.equal(er.success, true); assert.equal(er.lv, 3);
    assert.equal(er.cost, XY.ENHANCE.cost(2)); assert.equal(er.charm, 0);
    const neckItem = en.sharedGear.neck.items[0];
    assert.equal(neckItem.lv, 3, '强化值写在公共物品上');
    assert.equal(en.silver, 1000 - XY.ENHANCE.cost(2));
    assert.equal(writes, we0 + 1, '单次强化落盘一次');
    assert.equal(JSON.stringify(en.heroGear.tang.slots), boxJson, '公共首饰强化不改专属槽');
    en.heroes = ['tang', 'wukong'];
    assert.equal(XY.State.setWear('wukong', 'neck', 30, true), true);
    assert.equal(en.heroGear.tang.worn.neck, null);
    assert.equal(XY.State.slotLv('wukong', 'neck'), 3, '换人佩戴强化等级随首饰走');
    assert.equal(XY.State.slotLv('tang', 'neck'), null, '未佩戴读取 null');
    const wEmpty = writes, sEmpty = en.silver;
    assert.deepEqual({ ...XY.State.enhance('ring', 0, false, 'wukong') }, { ok: false, msg: '未佩戴首饰，无法强化' });
    assert.equal(en.silver, sEmpty); assert.equal(writes, wEmpty, '未佩戴强化不扣银不写盘');
    assert.deepEqual({ ...XY.State.autoEnhance('ring', 500, 'wukong') }, { tries: 0, ups: 0, spend: 0, lv: 0 });
    assert.equal(en.silver, sEmpty); assert.equal(writes, wEmpty, '未佩戴自动强化不扣银不写盘');
    const budget3 = XY.ENHANCE.cost(3);
    const ae = XY.State.autoEnhance('neck', budget3, 'wukong');
    assert.equal(ae.tries, 1); assert.equal(ae.ups, 1); assert.equal(ae.spend, budget3); assert.equal(ae.lv, 4, '预算只够强化一次');
    assert.equal(neckItem.lv, 4);
    assert.equal(en.silver, sEmpty - budget3);
    assert.equal(writes, wEmpty + 1, 'autoEnhance 统一落盘一次');
    en.heroes = ['tang'];
    assert.equal(XY.State.setWear('tang', 'neck', 30, true), true);
    en.heroGear.tang.slots.weapon.lv = 0;
    en.silver = 10000;
    Math.random = () => 0;
    const wa0 = writes;
    const aa = XY.State.autoEnhanceAll(10000, 'tang');
    assert.equal(writes, wa0 + 1, 'autoEnhanceAll 统一落盘一次');
    assert.equal(aa.target, 4);
    assert.equal(aa.tries, 36); assert.equal(aa.ups, 36);
    assert.equal(aa.phases.align.tries, 28, '七专属槽 0→4 对齐 28 次');
    assert.equal(aa.phases.align.complete, true);
    assert.equal(aa.phases.round.total, 8, '对象为七专属+已戴项链');
    assert.equal(aa.phases.round.tries, 8);
    assert.equal(aa.perSlot.neck.before, 4); assert.equal(aa.perSlot.neck.after, 5); assert.equal(aa.perSlot.neck.tries, 1);
    assert.deepEqual({ ...aa.perSlot.ring }, { tries: 0, ups: 0, spend: 0, before: null, after: null }, '空共享槽 perSlot 保持 null 形状');
    assert.deepEqual({ ...aa.perSlot.ring2 }, { tries: 0, ups: 0, spend: 0, before: null, after: null });
    assert.equal(aa.perSlot.weapon.tries, 5);
    assert.equal(aa.equal, true); assert.equal(aa.stopped, null);
    assert.equal(neckItem.lv, 5);
    assert.equal(en.silver, 10000 - aa.spend);
  } finally {
    Math.random = oldRnd;
  }
}

// 10v) 预设共享调配：记录 wearing 的公共 uid，应用时取回/跨人 moved 计数与非法项跳过。
{
  XY.Storage.read = () => null;
  const ps = XY.State.load();
  ps.heroes = ['tang', 'wukong'];
  const mkP = (uid, slot, q, lv = 0) => ({ uid, slot, q, lv, school: slot === 'neck' ? 'magic' : 'burst', affixes: {}, name: '预' + uid, set: 'qujing', from: 1, slotSet: slot === 'neck' ? 'sn01' : 'sr01' });
  ps.sharedGear.neck.items = [mkP(1, 'neck', 1, 1), mkP(2, 'neck', 2, 0), mkP(3, 'neck', 0, 3)];
  ps.sharedGear.ring.items = [mkP(10, 'ring', 1), mkP(11, 'ring', 1), mkP(12, 'ring', 2), mkP(13, 'ring', 0)];
  ps.heroGear.tang.worn = { neck: 1, ring: 10, ring2: 11 };
  const wp = writes;
  assert.equal(XY.State.preset(0, true, 'tang'), 0);
  assert.equal(writes, wp + 1, '保存预设落盘一次');
  assert.deepEqual({ ...ps.heroGear.tang.presets[0] }, { neck: 1, ring: 10, ring2: 11 }, '预设记录公共首饰 uid');
  assert.equal(XY.State.setWear('wukong', 'ring', 10, true), true);
  assert.equal(XY.State.setWear('wukong', 'neck', 2, true), true);
  assert.deepEqual({ ...ps.heroGear.tang.worn }, { neck: 1, ring: null, ring2: 11 });
  assert.deepEqual({ ...ps.heroGear.wukong.worn }, { neck: 2, ring: 10, ring2: null });
  const wap = writes;
  assert.equal(XY.State.preset(0, false, 'tang'), 1, '从他人身上取回一枚戒指 moved=1');
  assert.equal(writes, wap + 1, '应用预设落盘一次');
  assert.deepEqual({ ...ps.heroGear.tang.worn }, { neck: 1, ring: 10, ring2: 11 }, '恢复当前穿戴的公共首饰');
  assert.equal(ps.heroGear.wukong.worn.ring, null);
  assert.equal(ps.heroGear.wukong.worn.neck, 2, '未记录的他人项链不被取回');
  assert.equal(XY.State.preset(0, false, 'tang'), 0, '已符合预设 moved=0');
  ps.heroGear.tang.presets[1] = { neck: 999, ring: 11, ring2: 10 };
  assert.equal(XY.State.preset(1, false, 'tang'), 0, '缺失 uid 与同人另一手冲突均跳过');
  assert.deepEqual({ ...ps.heroGear.tang.worn }, { neck: 1, ring: 10, ring2: 11 });
  assert.equal(XY.State.setWear('wukong', 'ring', 12, true), true);
  ps.heroGear.tang.presets[2] = { neck: 2, ring: 12, ring2: 999 };
  assert.equal(XY.State.preset(2, false, 'tang'), 2, '从他人取回项链与戒指记 moved=2');
  assert.deepEqual({ ...ps.heroGear.tang.worn }, { neck: 2, ring: 12, ring2: 11 }, '缺失右戒保留原佩戴');
  assert.equal(ps.heroGear.wukong.worn.neck, null);
  assert.equal(ps.heroGear.wukong.worn.ring, null);
  assert.equal(XY.State.wornBy(10), null, '被替换下的戒指无人佩戴');
}

// 10w) 自动最佳首饰：排除他人佩戴、按战力枚举双戒、defer/非 defer 落盘、未入队与空池。
{
  XY.Storage.read = () => null;
  const ab = XY.State.load();
  ab.heroes = ['tang', 'wukong'];
  const mkA = (uid, slot, q, lv, school, affixes) => ({ uid, slot, q, lv, school, affixes, name: '佳' + uid, set: school, from: 1, slotSet: slot === 'neck' ? 'sn01' : 'sr01' });
  ab.sharedGear.neck.items = [
    mkA(101, 'neck', 1, 0, 'magic', { magic: 30 }),
    mkA(102, 'neck', 3, 2, 'magic', { magic: 120 }),
    mkA(103, 'neck', 2, 0, 'magic', { magic: 60 })
  ];
  ab.sharedGear.ring.items = [
    mkA(201, 'ring', 1, 0, 'burst', { crit: 4 }),
    mkA(202, 'ring', 2, 1, 'burst', { crit: 6, atk: 8 }),
    mkA(203, 'ring', 3, 0, 'burst', { crit: 8, atk: 12, spd: 2 }),
    mkA(204, 'ring', 0, 0, 'burst', {})
  ];
  ab.heroGear.wukong.worn = { neck: 102, ring: 204, ring2: null };
  const power0 = XY.power(XY.State.heroGearStats('tang'));
  const wab = writes;
  const r1 = XY.State.autoBestAccessories('tang', true);
  assert.equal(r1.changed, true);
  assert.equal(r1.powerBefore, power0);
  assert.equal(r1.powerAfter, XY.power(XY.State.heroGearStats('tang')));
  assert.ok(r1.powerAfter > r1.powerBefore);
  assert.equal(ab.heroGear.tang.worn.neck, 103, '避开他人佩戴的项链');
  assert.deepEqual([ab.heroGear.tang.worn.ring, ab.heroGear.tang.worn.ring2], [202, 203], '枚举选中最强双戒');
  assert.deepEqual({ ...ab.heroGear.wukong.worn }, { neck: 102, ring: 204, ring2: null }, '不抢他人佩戴');
  assert.equal(writes, wab, 'defer 不写盘');
  const r2 = XY.State.autoBestAccessories('tang', false);
  assert.equal(r2.changed, false, '再次计算无变化');
  assert.equal(r2.powerBefore, r2.powerAfter);
  assert.equal(writes, wab, '无变化不写盘');
  assert.deepEqual({ ...XY.State.autoBestAccessories('bajie', true) }, { changed: false, powerBefore: 0, powerAfter: 0 }, '未入队返回零战力');
  assert.deepEqual({ ...XY.State.autoBestAccessories('nope', true) }, { changed: false, powerBefore: 0, powerAfter: 0 }, '未知英雄返回零战力');
  XY.Storage.read = () => null;
  const ab2 = XY.State.load();
  ab2.heroes = ['tang'];
  ab2.sharedGear.neck.items = [mkA(301, 'neck', 2, 0, 'magic', { magic: 50 })];
  ab2.sharedGear.ring.items = [mkA(302, 'ring', 2, 0, 'burst', { crit: 5 })];
  const wab2 = writes;
  const r3 = XY.State.autoBestAccessories('tang');
  assert.equal(r3.changed, true);
  assert.equal(writes, wab2 + 1, '非 defer 有变化写盘一次');
  assert.deepEqual({ ...ab2.heroGear.tang.worn }, { neck: 301, ring: null, ring2: 302 }, '单枚戒指优先落空槽 ring2（枚举首见组合）');
  XY.Storage.read = () => null;
  const ab3 = XY.State.load();
  ab3.heroes = ['tang'];
  const wab3 = writes;
  const r4 = XY.State.autoBestAccessories('tang');
  assert.equal(r4.changed, false); assert.equal(r4.powerBefore, r4.powerAfter);
  assert.equal(writes, wab3, '空池无变化不写盘');
}

// 10y) 奖励文案：公共首饰带公共前缀/已戴标记/折银，不再按英雄名前缀。
{
  const oldSlotsRef = XY.DROP_SLOTS, oldWeightsRef = XY.DROP_WEIGHTS, oldRnd = Math.random;
  const seqRand = vals => { let i = 0; return () => vals[i++ % vals.length]; };
  const q1Seq = [0, 0, 0, 0.5, 0.5, 0, 0.5, 0, 0.5, 0];
  try {
    XY.DROP_SLOTS = ['neck'];
    XY.DROP_WEIGHTS = { neck: 1 };
    XY.Storage.read = () => null;
    const rw = XY.State.load();
    rw.heroes = ['tang'];
    rw.cleared = { 1: true };
    rw.maxStage = 2;
    rw.stage = 2;
    Math.random = seqRand(q1Seq);
    const rewards1 = XY.State.reward(XY.STAGES[1]);
    assert.equal(rewards1.filter(l => /^唐僧 · |^孙悟空 · /.test(l)).length, 0, '公共掉落不再使用英雄名前缀');
    const pub1 = rewards1.filter(l => /^公共项链 · 良 · .+ · 唐已戴$/.test(l));
    assert.equal(pub1.length, 1, '首件公共项链文案带已戴');
    assert.ok(rewards1.includes('公共项链 · 良 · 观音璎珞 · 唐已戴'));
    assert.equal(rw.sharedGear.neck.items.length, 1);
    assert.equal(rw.heroGear.tang.worn.neck, rw.sharedGear.neck.items[0].uid);
    rw.heroes = ['tang', 'wukong'];
    Math.random = () => 0.5;
    const silverBefore = rw.silver;
    const rewards2 = XY.State.reward(XY.STAGES[1]);
    assert.equal(rewards2.filter(l => /^唐僧 · |^孙悟空 · /.test(l)).length, 0);
    const pubGear = rewards2.filter(l => /^公共项链 · 凡 · .+ · 悟已戴$/.test(l));
    assert.equal(pubGear.length, 1, '新公共项链自动给空槽悟空并标已戴');
    const pubSilver = rewards2.filter(l => /^公共项链 · 凡 · .+ 折银 \+60$/.test(l));
    assert.equal(pubSilver.length, 1, '第二位同组合掉落折银');
    assert.equal(rw.sharedGear.neck.items.length, 2);
    assert.equal(rw.heroGear.wukong.worn.neck, rw.sharedGear.neck.items[1].uid);
    assert.equal(rw.heroGear.tang.worn.neck, rw.sharedGear.neck.items[0].uid, '原佩戴者保持不变');
    assert.equal(rw.silver, silverBefore + XY.QUALITY[0].silver, '折银计入银两');
  } finally {
    XY.DROP_SLOTS = oldSlotsRef;
    XY.DROP_WEIGHTS = oldWeightsRef;
    Math.random = oldRnd;
  }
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
  cs.sharedGear.neck.items = [mk('neck', 1, 'sn03', '宝相链', 6002)];
  cs.sharedGear.ring.items = [
    mk('ring', 3, 'sr01', '凌霄戒', 6003),
    mk('ring', 0, 'sr10', '破军戒', 6004),
    mk('ring', 3, 'sr01', '凌霄戒二', 6005)
  ];
  cs.heroGear.tang.worn = { neck: 6002, ring: 6003, ring2: 6005 };
  cs.heroGear.wukong.slots.body.items = [mk('body', 0, 'sb05', '火浣袍', 6006)];
  cs.heroGear.wukong.slots.body.equipped = 0;
  let back2 = 0;
  XY.Bag.open(() => { back2++; }, 'tang');
  const root2 = screen.firstElementChild;
  const click2 = bag => root2.onclick({ target: clickEl(bag) });
  const html2 = () => ungx(root2.innerHTML);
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

// 11c) 异宝详情：异宝仅提供属性（不提供技能），详情文案正确且不抛错。
{
  XY.Storage.read = () => null;
  const rs = XY.State.load();
  rs.heroes = ['tang'];
  const relicStage = XY.STAGES.find(st => st.relic);
  XY.State.unlockFor(relicStage, true);
  const items = rs.heroGear.tang.slots.relic.items;
  assert.equal(items.length, 1, '唐僧应获得异宝');
  assert.ok(!('skill' in items[0]), '异宝 item 不应含 skill 字段');
  let err = null;
  let root3 = null;
  try {
    XY.Bag.open(() => {}, 'tang');
    root3 = screen.firstElementChild;
    const clickBag = bag => { root3.onclick({ target: clickEl(bag) }); };
    clickBag('slot:relic');
  } catch (e) { err = e; }
  assert.equal(err, null, '异宝详情渲染不应抛错：' + (err && err.message));
  assert.ok(root3 && ungx(root3.innerHTML).includes('异宝 · 仅提供属性（不提供技能）'), '异宝详情应显示「异宝 · 仅提供属性（不提供技能）」');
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
for (const key of ['.eq-share-btn', '.eq-own', '.eq-owner', '.eq-shared', '.eq-pool-group', '.eq-pool-row', '.eq-pool-who', '.eq-pool-act', '.eq-pool-empty']) {
  assert.ok(bagCss.includes(key), 'bag.css 缺少公共首饰样式 ' + key);
}
assert.ok(bagSrc.includes('data-bag="pool"'), 'bag.js 应渲染公共首饰库入口');
assert.ok(bagSrc.includes('公共首饰库'), 'bag.js 应包含公共首饰库页面');
assert.ok(bagSrc.includes('专属'), 'bag.js 应提示专属装备归属');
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

console.log('通过装备页回归（方案 D 人形居中 + 十槽左右各 5 格 + 水墨金箔浮雕图标 / 直接一键强化与逐槽特效 / 本槽确认条与降级 / 状态层对齐齐强 / 专属七槽与公共首饰库归属、迁移与调配）');
