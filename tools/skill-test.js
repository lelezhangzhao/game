// 技能十式书回归：40 式结构/当量/指针、装配解析五档优先级、脏档收敛、40 枚 3D 图标与特效接线
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
for (const file of ['data', 'skills', 'state']) {
  const name = path.join(ROOT, 'demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}

// 1) 结构：每人 10 式、40 个唯一 id、单字 short、kind 合法、本命/绝技指针复用、装配候选 3/3/2
const KINDS = new Set(Array.from(read('demo/js/battle.js').matchAll(/case '([a-z]+)'/g), m => m[1]));
assert.equal(KINDS.size, 42, 'battle.js 应含 40 旧 kind + 2 新 kind');
assert.ok(KINDS.has('aegis') && KINDS.has('suppress'), 'battle.js 应新增 aegis / suppress');
assert.deepEqual(Array.from(XY.HERO_ORDER), ['tang', 'wukong', 'bajie', 'sha']);
const ids = new Set();
for (const hid of XY.HERO_ORDER) {
  const book = XY.SKILL_BOOK[hid];
  assert.ok(Array.isArray(book) && book.length === 10, hid + ' 应有 10 式');
  assert.equal(book[0], XY.HEROES[hid].skill, hid + ' 本命应与 HEROES.skill 同一对象');
  assert.equal(book[9], XY.HEROES[hid].ult, hid + ' 绝技应与 HEROES.ult 同一对象');
  assert.equal(XY.SkillBook.of(hid), book);
  assert.deepEqual(['本命', '法宝', '法宝', '法宝', '坐骑', '坐骑', '坐骑', '灵宠', '灵宠', '绝技'],
    book.map((_, i) => XY.SkillBook.slotOf(hid, i)), hid + ' 槽位序列');
  assert.equal(XY.SkillBook.candidates(hid, '法宝').length, 3, hid + ' 法宝候选 3');
  assert.equal(XY.SkillBook.candidates(hid, '坐骑').length, 3, hid + ' 坐骑候选 3');
  assert.equal(XY.SkillBook.candidates(hid, '灵宠').length, 2, hid + ' 灵宠候选 2');
  let qSum = 0;
  for (let i = 0; i < 10; i++) {
    const sk = book[i];
    assert.ok(sk && typeof sk === 'object', hid + '[' + i + '] 缺失');
    for (const k of ['id', 'name', 'kind', 'desc']) assert.equal(typeof sk[k], 'string', sk.id + ' 缺 ' + k);
    assert.ok(sk.id && !ids.has(sk.id), 'id 重复或为空: ' + sk.id);
    ids.add(sk.id);
    if (i >= 1 && i <= 8) assert.equal(typeof sk.short, 'string', sk.id + ' 装配技应有 short');
    if (sk.short != null) assert.match(sk.short, /^[\u4e00-\u9fff]$/, sk.id + ' short 应为单字');
    assert.ok(KINDS.has(sk.kind), sk.id + ' kind 无对应分支: ' + sk.kind);
    assert.ok(sk.desc.length >= 4, sk.id + ' desc 过短');
    assert.ok(Number.isFinite(sk.cd) && sk.cd >= 8 && sk.cd <= 45, sk.id + ' cd 越界: ' + sk.cd);
    if (sk.uses != null) assert.ok(Number.isInteger(sk.uses) && sk.uses >= 1 && sk.uses <= 6, sk.id + ' uses 越界');
    if (i >= 1 && i <= 8) {
      assert.ok(sk.uses != null, sk.id + ' 装配技应有每场次数上限');
      assert.ok(typeof sk.unlock === 'string' || ['hushen', 'longma', 'huanhun'].includes(sk.id), sk.id + ' 缺解锁钩子');
      assert.match(sk.id, /[a-z]/, sk.id);
    }
    const q = XY.SkillBook.q(hid, i);
    assert.ok(q >= 6 && q <= 24, sk.id + ' Q 应在 [6,24]: ' + q);
    qSum += q;
  }
  assert.ok(qSum >= 150 && qSum <= 200, hid + ' 十式 Q 总和应在 [150,200]: ' + qSum);
}
assert.equal(ids.size, 40, '全书应有 40 个唯一 id');
assert.equal(Object.keys(XY.SKILL_Q).length, 40, 'XY.SKILL_Q 应覆盖全部 40 式');
assert.equal(XY.BALANCE.skills.mode, 'gear', '默认数值档应为 gear');

// 2) 存档与装配解析：fresh 全 null、gear 档与旧行为等价、显式装配/锁定/模式/脏档收敛
let saved = null;
let raw = null;
XY.Storage = { read: () => raw, write: s => { saved = s; return true; } };
const load = value => { raw = value; return XY.State.load(); };
let S = load(null);
for (const hid of XY.HERO_ORDER) assert.deepEqual(S.skillKit.pick[hid], [null, null, null], hid + ' 新档装配应为三 null');
assert.equal(S.skillKit.v, 1);
assert.deepEqual(XY.State.heroSkills('tang').map(s => s.id), ['hushen', 'longma', 'huanhun'], 'gear 档唐僧走固定 support');
assert.deepEqual(XY.State.heroSkills('bajie'), [undefined, undefined, undefined], 'gear 档无装备为空');
const addArt = (hid, slot, uid, skill) => {
  const box = S.heroGear[hid].slots[slot];
  box.items = [{ uid, slot, q: 1, school: 'magic', affixes: {}, name: slot, set: 'qujing', from: 1, lv: 0, skill }];
  box.equipped = 0;
};
addArt('wukong', 'relic', 501, 'zhaoyao');
addArt('wukong', 'mount', 502, 'bailongma');
addArt('wukong', 'pet', 503, 'nezha');
assert.deepEqual(XY.State.heroSkills('wukong'), XY.State.heroGearSkills('wukong'), 'gear 档未装配应等价 heroGearSkills');
assert.equal(XY.State.heroSkills('wukong')[0].id, 'zhaoyao');
assert.equal(XY.State.setSkillPick('wukong', 0, 'jingang'), false, '未解锁的装配应拒绝');
assert.equal(XY.State.setSkillPick('tang', 0, 'jinzhong'), false, '未满足 trial27 的金钟罩应拒绝');
assert.deepEqual(XY.State.heroSkills('tang').map(s => s.id), ['hushen', 'longma', 'huanhun'], '拒绝后保持原装配');
assert.deepEqual(XY.State.heroSkills('wukong').map(s => s && s.id), ['zhaoyao', 'bailongma', 'nezha'], '未装配槽保持异宝');

// 解锁钩子：满条件后 8 格全开，边界逐项校验
S.level = 80;
S.maxStage = 28;
S.cleared = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(i + 1), true]));
S.meta.wardrobe.owned = ['a', 'b', 'c'];
const bookW = XY.SKILL_BOOK.wukong;
assert.ok(bookW.slice(1, 9).every(sk => XY.SkillBook.unlocked(sk, S)), '满条件后 8 格应全解锁');
assert.equal(XY.SkillBook.unlocked({ unlock: 'trial27' }, Object.assign({}, S, { maxStage: 27 })), false, 'trial27 需 maxStage>27');
assert.equal(XY.SkillBook.unlocked({ unlock: 'clear30' }, Object.assign({}, S, { cleared: { 1: true } })), false, 'clear30 需 30 难');
assert.equal(XY.SkillBook.unlocked({ unlock: 'look3' }, Object.assign({}, S, { meta: { wardrobe: { owned: ['a', 'b'] } } })), false, 'look3 需 3 套');
assert.equal(XY.SkillBook.unlocked({ unlock: 'arts3' }, Object.assign({}, S, { heroGear: {} })), false, 'arts3 需 3 件异宝');
assert.equal(XY.State.setSkillPick('tang', 0, 'jinzhong'), true, '满足解锁的装配应成功');
assert.deepEqual(XY.State.heroSkills('tang').map(s => s.id), ['jinzhong', 'longma', 'huanhun'], '显式装配替换对应槽');
assert.equal(XY.State.setSkillPick('tang', 0, 'nope'), false, '未知 id 拒绝');
assert.equal(XY.State.setSkillPick('tang', 3, 'jinggu'), false, '越界槽位拒绝');
assert.equal(XY.State.setSkillPick('tang', -1, 'jinggu'), false, '负槽位拒绝');
assert.equal(XY.State.get().skillKit.pick.tang[0], 'jinzhong', '非法调用不改动已装配');
XY.State.save();
assert.equal(saved.skillKit.pick.tang[0], 'jinzhong', 'save 应写入 skillKit');
assert.equal(XY.State.setSkillPick('wukong', 0, 'yinyang'), true, '解锁后可装配');
assert.equal(XY.State.heroSkills('wukong')[0].id, 'yinyang');

// hero 模式：未显式装配时按组取首个已解锁候选；显式装配优先
XY.BALANCE.skills.mode = 'hero';
XY.State.setSkillPick('wukong', 0, null);
assert.deepEqual(XY.State.heroSkills('wukong').map(s => s.id), ['jingang', 'chongxiao', 'keshui'], 'hero 模式首候选');
XY.State.setSkillPick('wukong', 0, 'yinyang');
assert.equal(XY.State.heroSkills('wukong')[0].id, 'yinyang', 'hero 模式下显式装配优先');
assert.deepEqual(XY.State.heroSkills('tang').map(s => s.id), ['jinzhong', 'longma', 'huanhun'], 'hero 模式不影响显式装配的唐僧');
XY.BALANCE.skills.mode = 'gear';

// 旧档（无 skillKit）与脏档收敛
const full = JSON.parse(JSON.stringify(S));
delete full.skillKit;
S = load(full);
for (const hid of XY.HERO_ORDER) assert.deepEqual(S.skillKit.pick[hid], [null, null, null], '旧档缺省应为三 null');
S = load({ level: 5, skillKit: { v: 1, pick: { tang: ['jinzhong', 'nope', 'jinggu'], wukong: 'bad', sha: ['x'] } } });
assert.deepEqual(S.skillKit.pick.tang, ['jinzhong', null, 'jinggu'], '脏档保留书内 id、剔除未知与缺失');
assert.deepEqual(S.skillKit.pick.wukong, [null, null, null], '非数组收敛');
assert.deepEqual(S.skillKit.pick.sha, [null, null, null], '短线收敛');
assert.deepEqual(S.skillKit.pick.bajie, [null, null, null], '缺失角色补齐');
assert.deepEqual(XY.State.normalizeKit(null), { v: 1, pick: { tang: [null, null, null], wukong: [null, null, null], bajie: [null, null, null], sha: [null, null, null] } });
assert.equal(XY.State.normalizeKit('junk').v, 1);

// 3) 图标资产：40 枚 WebP 存在、体积预算、注册表与 27 件异宝 kind 归类
const dir = path.join(ROOT, 'demo/assets/skills');
const iconIds = Object.keys(XY.SkillIcon.IDS);
assert.equal(iconIds.length, 40, '图标注册表应覆盖 40 式');
let total = 0;
for (const id of ids) {
  assert.ok(XY.SkillIcon.IDS[id], 'IDS 缺少 ' + id);
  const f = path.join(dir, id + '.webp');
  assert.ok(fs.existsSync(f), '缺少图标 ' + id + '.webp');
  const buf = fs.readFileSync(f);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', id + ' 非 WebP(RIFF)');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', id + ' 非 WEBP');
  assert.ok(buf.length > 500 && buf.length < 20000, id + ' 体积异常: ' + buf.length);
  total += buf.length;
}
assert.ok(total <= 200 * 1024, '40 枚技能图标总字节应 ≤ 200KB，实际 ' + total);
const arts = [].concat(Object.values(XY.RELICS), Object.values(XY.MOUNTS), Object.values(XY.PETS));
assert.equal(arts.length, 27, '异宝技能应共 27 件');
for (const sk of arts) {
  const hit = XY.SkillIcon.iconId(sk);
  assert.ok(hit && XY.SkillIcon.IDS[hit], '异宝技缺图标归类: ' + sk.id + ' / ' + sk.kind);
}
for (const kind of KINDS) {
  assert.ok(KINDS.has(kind) && XY.SkillIcon.BY_KIND[kind] && XY.SkillIcon.IDS[XY.SkillIcon.BY_KIND[kind]], 'kind 缺 3D 图标归类: ' + kind);
}
assert.equal(XY.SkillIcon.iconId(null), '', '空技能返回空图标 id');
assert.equal(XY.SkillIcon.iconId({ id: 'x', kind: 'unknown-kind' }), '', '未知 kind 无归类');
const html = XY.SkillIcon.html(XY.SKILL_BOOK.tang[0]);
assert.match(html, /class="sk3d"/);
assert.match(html, /class="sk3d-wall"/);
assert.match(html, /class="sk3d-face"[^>]*src="assets\/skills\/ganlu\.webp"/);
assert.match(html, /class="sk3d-gloss"/);
assert.match(html, /class="sk3d-fb"[^>]*>露</);
assert.match(html, /onerror=/);

// 4) 样式与接线：battle.css 磁贴 3D / bag.css 无 3D 属性 / ui.js 十式页 / 脚本顺序 / CAST_FX
const battleCss = read('demo/css/battle.css');
for (const token of ['.sk3d{', '.sk3d-wall{', '.sk3d-face{', '.sk3d-gloss{', '.sk3d-fb{', '@keyframes skSweep',
  'border-radius:26%', 'rotateY(', 'perspective:', '.bt-dots .sk3d{', '.bt-skills .sk3d{']) {
  assert.ok(battleCss.includes(token), 'battle.css 缺少 ' + token);
}
assert.match(battleCss, /prefers-reduced-motion:reduce\)\{[^}]*\.sk3d-gloss::after\{animation:none/, '应尊重减弱动效');
const bagCss = read('demo/css/bag.css');
assert.doesNotMatch(bagCss, /preserve-3d|translateZ|rotateX|rotateY|perspective\(|--ry/, 'bag.css 不应出现 3D 变换属性');
const styleCss = read('demo/css/style.css');
for (const token of ['.sk-book{', '.sk-fix{', '.sk-group', '.sk-row{', '.sk-cell{', '.sk-cell.on{']) {
  assert.ok(styleCss.includes(token), 'style.css 缺少 ' + token);
}
const ui = read('demo/js/ui.js');
assert.match(ui, /function skills\(id\)/, 'ui.js 应有 skills(id) 页');
assert.match(ui, /kitpick:/, 'ui.js 应有 kitpick 动作');
assert.match(ui, /btn\('kit','十式'/, '队伍页应有十式入口');
const index = read('demo/index.html');
const at = name => index.indexOf('js/' + name + '.js');
assert.ok(at('data') >= 0 && at('data') < at('skills') && at('skills') < at('balance'), '脚本顺序应 data < skills < balance');
assert.ok(at('skills') < at('state'), 'skills.js 应先于 state.js');
const fieldSrc = read('demo/js/field.js');
const battleSrc = read('demo/js/battle.js');
const fx = { foAegis: '0xd4a017', foChant: '0xc0392b', jinBao: '0xf2c14e', shaPillar: '0xb08d57' };
for (const [name, color] of Object.entries(fx)) {
  assert.ok(fieldSrc.includes(name + ':' + color), 'field.js colors 缺少 ' + name);
  assert.match(fieldSrc, new RegExp('^ {4}' + name + '\\(e,t,size,x,y,r,left,q,a,color\\)\\s*\\{', 'm'), 'special 签名不符: ' + name);
  assert.ok(read('tools/effect-test.js').includes("'" + name + "'"), 'effect-test SPECIAL 应含 ' + name);
}
assert.match(battleSrc, /const CAST_FX = \{ jinzhong: 'foAegis', jinggu: 'foChant', jingang: 'jinBao', liushax: 'shaPillar' \}/, 'CAST_FX 映射');
assert.match(battleSrc, /case 'aegis':/, 'battle.js 应有 aegis 分支');
assert.match(battleSrc, /u\.barrier = Math\.max\(u\.barrier \|\| 0, shield\)/, 'aegis 应给全队护盾');
assert.match(battleSrc, /buff\('guard', dur\)/, 'aegis 应给全队减伤');
assert.match(battleSrc, /case 'suppress':/, 'battle.js 应有 suppress 分支');
assert.match(battleSrc, /mark\.slow = Math\.max\(mark\.slow \|\| 0/, 'suppress 应复用既有减速');
assert.match(battleSrc, /buff\('pierce', \(skill\.p && skill\.p\.pierce\) \|\| 6\)/, 'suppress 应读 p.pierce 并给全队破甲');
assert.match(battleSrc, /XY\.State\.heroSkills/, 'battle.js 应走 heroSkills 解析');
assert.match(battleSrc, /XY\.SkillIcon && XY\.SkillIcon\.html/, 'battle.js icon 应优先 3D 技能图标');
assert.match(battleSrc, /if \(castFx\) effect\(castFx,/, 'cast() 应注入 CAST_FX 施法特效');
assert.ok(read('demo/js/skills.js').includes("BOOK[hero] = [XY.HEROES[hero].skill"), '十式书构造函数');
console.log('skill-test OK: 40 式 / ' + iconIds.length + ' 图标 ' + (total / 1024).toFixed(1) + ' KB / 4 新特效');
