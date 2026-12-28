// 三技回归：四英雄固定 3 技（本命/战技/绝技）、12 枚 3D 技能图标、异宝仅属性、十式书/装配退场
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
for (const file of ['data', 'skill-icons', 'state', 'balance']) {
  const name = path.join(ROOT, 'demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}

// 1) 图标注册表：BASE、12 元素数组 IDS、12 键 BY_KIND 双射
const SI = XY.SkillIcon;
assert.ok(SI && typeof SI === 'object', '应导出 XY.SkillIcon');
assert.equal(SI.BASE, 'assets/skills/');
assert.ok(Array.isArray(SI.IDS) && SI.IDS.length === 12, 'IDS 应为 12 元素数组');
const IDS12 = ['chongxiao', 'dasheng', 'ganlu', 'hengsao', 'hushen', 'jiuchi',
  'jindou', 'juanlian', 'liusha', 'pudu', 'tianpeng', 'xingyu'];
assert.deepEqual(SI.IDS.slice().sort(), IDS12.slice().sort(), 'IDS 集合应为 12 技 id');
const KINDS12 = ['heal', 'barrier', 'pudu', 'dash', 'rush', 'combo',
  'water', 'thunder', 'bombard', 'taunt', 'circle', 'reflect'];
assert.equal(Object.keys(SI.BY_KIND).length, 12, 'BY_KIND 应恰 12 键');
assert.deepEqual(Object.keys(SI.BY_KIND).sort(), KINDS12.slice().sort(), 'BY_KIND 应覆盖 12 个在用 kind');
const mapped = Object.values(SI.BY_KIND);
assert.ok(mapped.every(v => SI.IDS.includes(v)), 'BY_KIND 值应 ∈ IDS');
assert.equal(new Set(mapped).size, 12, 'BY_KIND 应为 IDS 双射');

// 2) 图标资产：12 枚 WebP 存在、体积预算、魔数；母版仍 40 枚
const dir = path.join(ROOT, 'demo/assets/skills');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.webp')).sort();
assert.equal(files.length, 12, 'demo/assets/skills 应恰 12 枚 .webp');
assert.deepEqual(files.map(f => f.replace(/\.webp$/, '')), IDS12.slice().sort(), '资产文件名集合应等于 IDS');
let total = 0;
for (const id of IDS12) {
  const f = path.join(dir, id + '.webp');
  assert.ok(fs.existsSync(f), '缺少图标 ' + id + '.webp');
  const buf = fs.readFileSync(f);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', id + ' 非 WebP(RIFF)');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', id + ' 非 WEBP');
  assert.ok(buf.length > 500 && buf.length < 20000, id + ' 体积异常: ' + buf.length);
  total += buf.length;
}
assert.ok(total <= 204800, '12 枚技能图标总字节应 ≤ 200KB，实际 ' + total);
const srcFiles = fs.readdirSync(path.join(ROOT, 'app/assets/skills-src')).filter(f => f.endsWith('.webp'));
assert.equal(srcFiles.length, 40, 'app/assets/skills-src 应仍为 40 枚母版');

// 3) battle.js kind 分支：40 个 case、无 aegis/suppress、保留 revive/boost 休眠
const battleSrc = read('demo/js/battle.js');
const KINDS = new Set(Array.from(battleSrc.matchAll(/case '([a-z]+)'/g), m => m[1]));
assert.equal(KINDS.size, 40, 'battle.js 应含 40 个 kind 分支');
assert.ok(!KINDS.has('aegis') && !KINDS.has('suppress'), 'aegis / suppress 应退场');
assert.ok(KINDS.has('revive') && KINDS.has('boost'), '休眠分支 revive / boost 应保留');

// 4) 四英雄三技：skill/third/ult 齐备、12 唯一 id、third 字段与 kind 冻结、tang.support 退场
assert.deepEqual(Array.from(XY.HERO_ORDER), ['tang', 'wukong', 'bajie', 'sha']);
const expectedIds = {
  tang: ['ganlu', 'hushen', 'pudu'],
  wukong: ['jindou', 'chongxiao', 'dasheng'],
  bajie: ['tianpeng', 'xingyu', 'jiuchi'],
  sha: ['liusha', 'hengsao', 'juanlian']
};
const ids = new Set();
for (const hid of XY.HERO_ORDER) {
  const h = XY.HEROES[hid];
  for (const slot of ['skill', 'third', 'ult']) {
    const sk = h[slot];
    assert.ok(sk && typeof sk === 'object', hid + '.' + slot + ' 缺失');
    for (const k of ['id', 'name', 'kind', 'desc']) assert.equal(typeof sk[k], 'string', hid + '.' + slot + ' 缺 ' + k);
    assert.ok(sk.id && !ids.has(sk.id), 'id 重复或为空: ' + sk.id);
    ids.add(sk.id);
    assert.ok(KINDS.has(sk.kind), sk.id + ' kind 无对应分支: ' + sk.kind);
    assert.ok(SI.IDS.includes(sk.id), sk.id + ' 应在 IDS');
    assert.ok(Number.isFinite(sk.cd) && sk.cd > 0, sk.id + ' cd 应 > 0');
    if (sk.short != null) assert.match(sk.short, /^[\u4e00-\u9fff]$/, sk.id + ' short 应为单字');
  }
  assert.deepEqual([h.skill.id, h.third.id, h.ult.id], expectedIds[hid], hid + ' 三技 id 冻结');
  for (const k of ['id', 'name', 'short', 'kind', 'cd', 'uses', 'desc']) {
    assert.ok(k in h.third, hid + '.third 应含 ' + k);
  }
  assert.ok(Number.isInteger(h.third.uses) && h.third.uses >= 1, hid + '.third.uses 应为正整数');
  assert.ok(Number.isFinite(h.third.cd) && h.third.cd > 0, hid + '.third.cd 应 > 0');
}
assert.equal(ids.size, 12, '四英雄三技应共 12 个唯一 id');
assert.deepEqual(XY.HERO_ORDER.map(id => XY.HEROES[id].third.kind), ['barrier', 'rush', 'thunder', 'circle'], '四战技 kind 冻结');
assert.ok(!('support' in XY.HEROES.tang), 'tang.support 应退场');
assert.equal(XY.HEROES.sha.ult.desc, '冷却 24 秒：6 秒内分摊队友伤害并反伤', 'sha.ult.desc 原样保留');

// 5) skill-icons.js 不含十式书常量
const siSrc = read('demo/js/skill-icons.js');
assert.ok(!/SKILL_BOOK|SkillBook/.test(siSrc), 'skill-icons.js 不应含 SKILL_BOOK / SkillBook');

// 6) html() / iconId() 契约：id 优先、休眠 kind 返回空串
const ganlu = XY.HEROES.tang.skill;
const html = SI.html(ganlu);
assert.match(html, /class="sk3d"/);
assert.match(html, /class="sk3d-wall"/);
assert.match(html, /class="sk3d-face"[^>]*src="assets\/skills\/ganlu\.webp"/);
assert.match(html, /class="sk3d-gloss"/);
assert.match(html, /class="sk3d-fb"[^>]*>露</);
assert.match(html, /onerror=/);
assert.equal(SI.iconId(null), '', '空技能应返回空图标 id');
assert.equal(SI.iconId({ kind: 'unknown' }), '', '未知 kind 应返回空图标 id');
assert.equal(SI.iconId({ id: 'ganlu', kind: 'heal' }), 'ganlu', 'iconId 应 id 优先');
assert.equal(SI.iconId({ id: 'huanhun', kind: 'revive' }), '', '休眠 kind / 非 IDS id 应返回空串');
assert.equal(SI.html(null), '', '无技能图标应返回空串');

// 7) 异宝：27 项仅 {id, name}，无技能字段
const arts = [].concat(Object.values(XY.RELICS), Object.values(XY.MOUNTS), Object.values(XY.PETS));
assert.equal(arts.length, 27, '异宝应共 27 件');
for (const v of arts) {
  assert.deepEqual(Object.keys(v).sort(), ['id', 'name'], '异宝仅 {id,name}: ' + v.id);
  for (const k of ['skill', 'cd', 'uses', 'kind', 'desc']) assert.ok(!(k in v), v.id + ' 不应含 ' + k);
}

// 8) 退场与旧档清洗：fresh 无 skillKit、旧档删除 skillKit 与 item.skill（幂等）
let raw = null;
XY.Storage = { read: () => raw, write: () => true };
raw = null;
const fresh = XY.State.load();
assert.ok(!('skillKit' in fresh), '新档不应含 skillKit');
const legacy = {
  level: 5,
  skillKit: { v: 1, pick: { tang: ['jinzhong', null, null] } },
  heroGear: {
    tang: {
      slots: {
        relic: { lv: 0, equipped: 0, items: [{ uid: 11, slot: 'relic', skill: 'zhaoyao', from: 7, name: '照妖镜', q: 2, school: 'phys', set: 'qujing', affixes: {} }] },
        mount: { lv: 0, equipped: 0, items: [{ uid: 12, slot: 'mount', skill: 'bailongma', from: 8, name: '白龙马', q: 2, school: 'guard', set: 'huoyun', affixes: {} }] },
        pet: { lv: 0, equipped: 0, items: [{ uid: 13, slot: 'pet', skill: 'nezha', from: 9, name: '哪吒', q: 2, school: 'burst', set: 'pansi', affixes: {} }] }
      },
      worn: { neck: null, ring: null, ring2: null },
      presets: [null, null, null]
    }
  },
  sharedGear: {
    neck: { items: [{ uid: 21, slot: 'neck', skill: 'x', q: 0, lv: 0, school: 'magic', affixes: {}, name: '旧链', set: 'qujing', from: 1 }] },
    ring: { items: [{ uid: 22, slot: 'ring', skill: 'y', q: 0, lv: 0, school: 'burst', affixes: {}, name: '旧戒', set: 'qujing', from: 1 }] }
  }
};
raw = JSON.parse(JSON.stringify(legacy));
let S = XY.State.load();
assert.ok(!('skillKit' in S), '旧档 skillKit 应被删除');
for (const hid of XY.HERO_ORDER) {
  for (const kind of ['relic', 'mount', 'pet']) {
    for (const it of S.heroGear[hid].slots[kind].items) {
      assert.ok(it && !('skill' in it), hid + '.' + kind + ' item 应清除 skill');
    }
  }
}
for (const g of ['neck', 'ring']) {
  for (const it of S.sharedGear[g].items) assert.ok(it && !('skill' in it), '公共首饰 ' + g + ' item 应清除 skill');
}
const tRelic = S.heroGear.tang.slots.relic.items[0];
assert.equal(tRelic.uid, 11, '清洗不应改写 uid');
assert.equal(tRelic.from, 7, '清洗不应改写 from');
assert.equal(tRelic.name, '照妖镜', '清洗不应改写 name');
raw = JSON.parse(JSON.stringify(S));
S = XY.State.load();
assert.ok(!('skillKit' in S), '二次 load 仍无 skillKit');
assert.ok(!('skill' in S.heroGear.tang.slots.relic.items[0]), '二次 load 清洗应幂等');
for (const k of ['heroGearSkills', 'heroSkills', 'setSkillPick', 'normalizeKit']) {
  assert.equal(XY.State[k], undefined, 'XY.State.' + k + ' 应退场');
}
assert.equal(XY.SKILL_BOOK, undefined, 'XY.SKILL_BOOK 应退场');
assert.equal(XY.SkillBook, undefined, 'XY.SkillBook 应退场');
assert.equal(XY.BALANCE.skills, undefined, 'XY.BALANCE.skills 应退场');

// 9) 热更兼容：旧 cfg.skills 字段静默忽略且返回 true
assert.equal(XY.Balance.apply({ skills: { mode: 'hero' } }), true, '旧 skills 字段应静默忽略并返回 true');
assert.equal(XY.BALANCE.skills, undefined, 'apply 后 XY.BALANCE.skills 仍为 undefined');

// 10) 静态接线与样式
const index = read('demo/index.html');
const at = name => index.indexOf('js/' + name + '.js');
assert.equal(at('skills'), -1, 'index.html 不应再加载 js/skills.js');
assert.ok(at('skill-icons') >= 0, 'index.html 应加载 js/skill-icons.js');
assert.ok(at('data') >= 0 && at('data') < at('skill-icons') && at('skill-icons') < at('balance'), '脚本顺序应 data < skill-icons < balance');
assert.ok(at('skill-icons') < at('state'), 'skill-icons.js 应先于 state.js');
const ui = read('demo/js/ui.js');
assert.ok(!ui.includes('function skills('), 'ui.js 不应再有 skills(id) 页');
assert.ok(!ui.includes('kitpick:'), 'ui.js 不应再有 kitpick 动作');
assert.ok(!ui.includes("btn('kit'"), 'ui.js 不应再有十式入口');
assert.ok(ui.includes('h.third.name'), 'ui.js 队伍页应展示战技');
const bagSrc = read('demo/js/bag.js');
assert.ok(bagSrc.includes('异宝 · 仅提供属性（不提供技能）'), 'bag.js 异宝详情应显示仅属性文案');
assert.ok(battleSrc.includes("['本命', '战技', '绝技']"), 'battle.js 槽名应为 本命/战技/绝技');
assert.ok(battleSrc.includes("['fate', 'fight', 'ult']"), 'battle.js SKILL_ICO 应为 fate/fight/ult');
assert.ok(battleSrc.includes('[cfg.skill, cfg.third, cfg.ult]'), 'battle.js 三技组装配应为 skill/third/ult');
assert.ok(!battleSrc.includes('CAST_FX'), 'battle.js 不应再有 CAST_FX');
assert.ok(!battleSrc.includes("case 'aegis'"), 'battle.js 不应再有 aegis 分支');
assert.ok(!battleSrc.includes("case 'suppress'"), 'battle.js 不应再有 suppress 分支');
assert.ok(battleSrc.includes("case 'revive'"), 'battle.js 应保留休眠 revive 分支');
const fieldSrc = read('demo/js/field.js');
for (const name of ['foAegis(', 'foChant(', 'jinBao(', 'shaPillar(']) {
  assert.ok(!fieldSrc.includes(name), 'field.js 不应再有 ' + name + ' 定义');
}
assert.ok(fieldSrc.includes('foRevive('), 'field.js 应保留 foRevive');
const balanceSrc = read('demo/js/balance.js');
assert.ok(!balanceSrc.includes('cfg.skills'), 'balance.js 不应再读 cfg.skills');
const battleCss = read('demo/css/battle.css');
assert.match(battleCss, /\.bt-dots\{[^}]*grid-template-columns:repeat\(3,/, '.bt-dots 应改为 3 列');
assert.match(battleCss, /\.bt-skills\{[^}]*grid-template-columns:repeat\(3,/, '.bt-skills 应改为 3 列');
for (const token of ['.sk3d{', '.sk3d-wall{', '.sk3d-face{', '.sk3d-gloss{', '.sk3d-fb{', '@keyframes skSweep',
  'border-radius:26%', 'rotateY(', 'perspective:', '.bt-dots .sk3d{', '.bt-skills .sk3d{']) {
  assert.ok(battleCss.includes(token), 'battle.css 缺少 ' + token);
}
assert.match(battleCss, /prefers-reduced-motion:reduce\)\{[^}]*\.sk3d-gloss::after\{animation:none/, '应尊重减弱动效');
const styleCss = read('demo/css/style.css');
for (const token of ['.sk-book{', '.sk-fix{', '.sk-cell{']) {
  assert.ok(!styleCss.includes(token), 'style.css 不应再有十式页样式 ' + token);
}
assert.ok(!fs.existsSync(path.join(ROOT, 'demo/js/skills.js')), 'demo/js/skills.js 应已删除');

// S8 静态契约 1：battle.css 必须自带技能栏四态类名、conic 冷却遮罩与 --skfill 令牌
//（e2e 的四态指纹断言直接建立在这些选择器与函数名之上）。
for (const token of ['.bt-sk-ready{', '.bt-sk-cool{', '.bt-sk-used{', '.bt-sk-locked{', 'conic-gradient(', '--skfill', '@property --skfill{']) {
  assert.ok(battleCss.includes(token), 'battle.css 缺少技能栏四态契约令牌 ' + token);
}
assert.ok(battleCss.includes('.bt-skills button{height:clamp(66px,9.6vh,80px)'), 'battle.css 技能槽高度应为 clamp(66px,9.6vh,80px)');
assert.match(battleCss, /\.bt-skills\{[^}]*--sk-tile:clamp\(40px,6\.5vh,54px\)/, '展开图标应随视口高度在 40~54px 间缩放');
assert.match(battleCss, /\.bt-dots \.sk3d\{--sk:26px;width:100%;height:100%/, '三槽小图标应铺满格子');
assert.doesNotMatch(battleCss, /\.bt-party\b[^{}>,\n]*\simg\s*[,\{]/, '头像规则不应匹配嵌套的 .sk3d-face');
assert.match(battleCss, /\.bt-dots \.bt-wait::after\{[^}]*conic-gradient\([^}]*var\(--fill\)/, '小格冷却遮罩应在前景使用 --fill');
assert.match(battleCss, /\.bt-dots \.bt-fired\{[^}]*animation:skDotFire/, '施放小格应有独立动效');
assert.match(battleSrc, /h\.castSlot\s*=\s*i;/, '施放时记录技能槽索引');
const fired = battleSrc.match(/h\.dots\[i\]\.classList\.toggle\('bt-fired',([^)]*)\)/);
assert.deepEqual(fired?.[1].replace(/\s/g, '').split('&&').sort(), ['h.castSlot===i', 'h.castUntil>s.t'], '仅在施放窗口内点亮对应技能槽');

// S8 静态契约 2：battle.js 必须保留 dataset 三键守卫与施放脉冲类名（DOM churn 与四态互斥的前提）。
// 头像脉冲与施法金光共用施法状态。
for (const token of ['b.dataset.sk', 'b.dataset.st', 'b.dataset.f', "classList.toggle('bt-atk-pulse'", "ico.innerHTML"]) {
  assert.ok(battleSrc.includes(token), 'battle.js 缺少 ' + token);
}
assert.ok(/if \(b\.dataset\.sk !== sk\)[\s\S]{0,200}ico\.innerHTML/.test(battleSrc), 'battle.js 图标注入应受 dataset.sk 守卫（防每帧重写）');
assert.ok(/const st = !skill \? '' : used \? 'used' : h\.lock>0 \? 'locked' : cdLeft>0 \? 'cool' : ready \? 'ready' : ''/.test(battleSrc), 'battle.js 四态优先级应为 未得>用尽>受制>冷却>就绪');

// S8 静态契约 3：减弱动效覆写必须是文件末尾的独立 @media 块（不并入既有块），且覆盖新增动画。
const rmBlocks = [];
for (let i = battleCss.indexOf('@media(prefers-reduced-motion:reduce){'); i >= 0; i = battleCss.indexOf('@media(prefers-reduced-motion:reduce){', i + 1)) rmBlocks.push(i);
assert.ok(rmBlocks.length >= 3, 'battle.css 应存在多个独立减弱动效块（实测 ' + rmBlocks.length + '）');
const rmTail = rmBlocks[rmBlocks.length - 1];
assert.ok(rmTail > battleCss.indexOf('@keyframes skCastPop'), '减弱动效块应置于技能栏动画定义之后（末尾独立块）');
const rmTailCss = battleCss.slice(rmTail);
assert.ok(rmTailCss.includes('.bt-sk-ico{animation:none}'), '末尾减弱动效块应关闭 .bt-sk-ico 动画');
assert.ok(rmTailCss.includes('button.bt-atk-pulse{animation:none}'), '末尾减弱动效块应关闭 bt-atk-pulse 脉冲');
assert.ok(rmTailCss.includes('button.bt-sk-ready{animation:none}'), '末尾减弱动效块应关闭 ready 呼吸辉光');
// ── S4 追加段：三主题资产红线（A 段 L1-243 一字未动）────────────────────────
// 断言对象：demo/assets/skills{,-dunhuang,-glaze} 各 12 枚 192×192 WEBP；
// 单枚 >500 && <20000、每套 sum<=204800；app/assets/skills-src 顶层 .webp 仍 40。
// 纯静态文件断言，不引入时序 / 随机 / DOM（防 flaky）。IDS12 复用 A 段 L19 定义。
function webpDims(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', '非 WebP(RIFF)');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', '非 WEBP');
  const fourcc = buf.toString('ascii', 12, 16);
  if (fourcc === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { w, h };
  }
  if (fourcc === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (fourcc === 'VP8 ') {
    const idx = buf.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
    assert.ok(idx >= 0, 'VP8 关键帧起始码 0x9d 0x01 0x2a 缺失');
    return { w: buf.readUInt16LE(idx + 3) & 0x3fff, h: buf.readUInt16LE(idx + 5) & 0x3fff };
  }
  throw new Error('未知 WEBP chunk FourCC: ' + fourcc);
}
const THEME_ASSET_DIRS = {
  ink: path.join(ROOT, 'demo/assets/skills'),
  dunhuang: path.join(ROOT, 'demo/assets/skills-dunhuang'),
  glaze: path.join(ROOT, 'demo/assets/skills-glaze'),
};
const themeReport = {};
for (const tname of Object.keys(THEME_ASSET_DIRS)) {
  const tdir = THEME_ASSET_DIRS[tname];
  const tfiles = fs.readdirSync(tdir).filter(f => f.endsWith('.webp')).sort();
  assert.equal(tfiles.length, 12, tname + ' 目录应恰 12 枚 .webp，实际 ' + tfiles.length);
  assert.deepEqual(tfiles.map(f => f.replace(/\.webp$/, '')), IDS12.slice().sort(),
    tname + ' 资产文件名集合应等于 IDS12');
  let tsum = 0, tmax = 0;
  for (const id of IDS12) {
    const f = path.join(tdir, id + '.webp');
    assert.ok(fs.existsSync(f), tname + ' 缺少 ' + id + '.webp');
    const buf = fs.readFileSync(f);
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF', tname + '/' + id + ' 非 WebP(RIFF)');
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP', tname + '/' + id + ' 非 WEBP');
    const dim = webpDims(buf);
    assert.equal(dim.w, 192, tname + '/' + id + ' 宽应为 192，实际 ' + dim.w);
    assert.equal(dim.h, 192, tname + '/' + id + ' 高应为 192，实际 ' + dim.h);
    assert.ok(buf.length > 500 && buf.length < 20000,
      tname + '/' + id + ' 体积应在 (500,20000)，实际 ' + buf.length);
    tsum += buf.length;
    if (buf.length > tmax) tmax = buf.length;
  }
  assert.ok(tsum <= 204800, tname + ' 12 枚 sum 应 ≤ 204800，实际 ' + tsum);
  themeReport[tname] = { sum: tsum, max: tmax };
  console.log('[skill-theme] ' + tname + ' assets: 12 icons, sum=' + tsum + ' B (<= 204800), max=' + tmax + ' B (< 20000)');
}
// 母版目录顶层仍恰 40 枚 .webp（B/C 母版只入 {ink,dunhuang,glaze}/ 子目录，不进顶层）
const srcTopWebp = fs.readdirSync(path.join(ROOT, 'app/assets/skills-src')).filter(f => f.endsWith('.webp'));
assert.equal(srcTopWebp.length, 40, 'app/assets/skills-src 顶层 .webp 仍应 40，实际 ' + srcTopWebp.length);
for (const sub of ['dunhuang', 'glaze']) {
  const pngs = fs.readdirSync(path.join(ROOT, 'app/assets/skills-src', sub)).filter(f => f.endsWith('.png'));
  assert.equal(pngs.length, 12, 'app/assets/skills-src/' + sub + ' 应 12 枚 PNG 母版');
  assert.deepEqual(pngs.map(f => f.replace(/\.png$/, '')).sort(), IDS12.slice().sort(),
    'app/assets/skills-src/' + sub + ' 母版文件名集合应等于 IDS12');
}
console.log('[skill-theme] 三主题实测 sum/max: ink ' + themeReport.ink.sum + '/' + themeReport.ink.max +
  ' · dunhuang ' + themeReport.dunhuang.sum + '/' + themeReport.dunhuang.max +
  ' · glaze ' + themeReport.glaze.sum + '/' + themeReport.glaze.max +
  ' · skills-src 顶层 webp=' + srcTopWebp.length);

// ── R3 收口段（run 20261223-1925-skill-theme-assets 评审 Minor-2）─────────────
// 本轮 5e1547c 把 reduce 覆写从「末尾 3 块」扩到「末尾恰 4 块」，并让 B/C 的 ready 态
// 走新增 @keyframes skReadyRingTheme。A 段 L236 的 `rmBlocks.length >= 3` 与 L242 的
// includes('button.bt-sk-ready{animation:none}') 子串断言，在新结构下既分不清「常规块」
// 与「主题级块」，也对「偷偷加块 / 漏块」同时失明（DEF-2 的成因正是这个口子）。
// 本段只**追加**断言：A 段（含 L236 的 >=3、L242 的子串）逐字未动，收紧口径由 R3-1 承担。
// 变异测试自证：删掉尾部第 4 个 reduce 块 → R3-1 红；把常规区 animation-name 改回
// animation:none → R3-2 红；两者还原后复绿（证据见 results/…/03-qa-notes.md 的 R3 分节）。

// R3-1 减弱动效块数量精确等值：末尾恰有 4 个独立块（原 3 + 主题化尾块），多一块少一块都红。
assert.equal(rmBlocks.length, 4,
  'battle.css 独立减弱动效块应恰为 4 个（实测 ' + rmBlocks.length + ' 个）');

// R3-2 主题级 ready 常规规则必须是「真脉冲」，不得退化为 animation:none。
// 锚定在「最后一个 reduce 块之前」的常规区，避免被尾块里的主题级 animation:none 顶替通过。
const r3PreTail = battleCss.slice(0, rmTail);
assert.ok(r3PreTail.indexOf('@keyframes skReadyRingTheme{') >= 0,
  'battle.css 应在末尾 reduce 块之前定义 @keyframes skReadyRingTheme');
assert.ok(/@keyframes skReadyRingTheme\{[\s\S]*?var\(--sk-gold\)/.test(r3PreTail),
  'skReadyRingTheme 关键帧应用 var(--sk-gold) 驱动环色（随主题令牌，不硬编码色值）');
for (const r3Theme of ['dunhuang', 'glaze']) {
  const r3Re = new RegExp('body\\[data-skill-theme="' + r3Theme +
    '"\\] \\.battle \\.bt-skills button\\.bt-sk-ready\\{([^}]*)\\}');
  const r3M = r3PreTail.match(r3Re);
  assert.ok(r3M,
    'battle.css 常规区缺少 ' + r3Theme + ' 主题 ready 规则（body[data-skill-theme] 选择器）');
  assert.ok(r3M[1].includes('animation-name:skReadyRingTheme'),
    r3Theme + ' 主题 ready 规则应含 animation-name:skReadyRingTheme，实测 ' + r3M[1]);
  assert.ok(!/animation\s*:\s*none/.test(r3M[1]),
    r3Theme + ' 主题 ready 常规规则不得写 animation:none（DEF-2 退化），实测 ' + r3M[1]);
  assert.ok(r3M[1].includes('box-shadow:'),
    r3Theme + ' 主题 ready 规则应保留静态 box-shadow 主题环色（reduce 期/非动画期指纹依赖），实测 ' + r3M[1]);
}

// R3-3 尾部 reduce 块结构契约：常规（非 body 前缀）ready 关闭项用边界锚定与主题级块区分，
// 两条主题级 animation:none 各自独立存在——把 A 段 L242 的软子串口径在本段变硬。
assert.ok(/[{}]\.battle \.bt-skills button\.bt-sk-ready\{animation:none\}/.test(rmTailCss),
  '末尾 reduce 块应含常规（非 body 前缀）.battle .bt-skills button.bt-sk-ready{animation:none}');
for (const r3Theme of ['dunhuang', 'glaze']) {
  assert.ok(rmTailCss.includes('body[data-skill-theme="' + r3Theme +
      '"] .battle .bt-skills button.bt-sk-ready{animation:none}'),
    '末尾 reduce 块应关闭 ' + r3Theme + ' 主题 ready 呼吸脉冲（减弱动效不回吃）');
}
console.log('[skill-r3] reduce 块=' + rmBlocks.length +
  ' · skReadyRingTheme 常规区命中且两主题 animation:none 覆写齐备');

async function testBattleItems() {
  const bar = { hidden:true, children:[], innerHTML:'' };
  XY.Glyph = { render:t => t };
  const screen = { querySelector:() => bar, removeEventListener() {} };
  const ctx = { XY, performance, document:{ getElementById:() => screen }, cancelAnimationFrame() {}, requestAnimationFrame() {} };
  // 仅绕过画布挂载，保留真实 start / begin / 断点和伤害链路。
  vm.runInNewContext(battleSrc.replace("root.classList.add('battle');", 'return s;')
    .replace('return { start, pause,', 'return { useItem, renderItems, hurt, strike, makeFoe, damageFoe, finish, start, pause,'),ctx);
  vm.runInNewContext(read('demo/js/dungeon.js'),ctx);
  const B = XY.Battle, stage = XY.STAGES[0];
  const state = XY.State.reset();
  state.heroes = ['tang','wukong','bajie'];
  state.run = { kind:'main', id:1, mode:'farm', formation:'雁行', failed:false };
  XY.Storage.write = data => { raw = JSON.parse(JSON.stringify(data)); return true; };
  let error, silver, calls = 0, wallet = null;
  XY.UI = { checkpoint:p => { state.run.point = p; }, toast:m => { error = m; }, end:(_,n) => { silver = n; } };
  XY.Field = { stop() {} };
  XY.Cloud = { eligible:() => !!wallet, ingots:() => wallet, boost:() => true,
    trade:async (op,id) => { assert.equal(op,'use'); calls++; wallet.items[id]--; return wallet; } };
  const battle = B.start(stage,{items:{attack:true}},'雁行',false);
  assert.equal(battle.items.attack,false,'非目标账号不恢复断点道具');
  B.renderItems();
  assert.ok(bar.hidden);
  wallet = { items:{peach:2,revive:2,attack:2,guard:0} };
  const [a,b,c] = battle.team;
  const power = XY.State.teamPower();
  await B.useItem('peach'); await B.useItem('revive'); await B.useItem('guard');
  assert.equal(calls,0,'无目标或无库存不得扣除');
  a.hp = 1; b.hp = c.hp = 0;
  B.damageFoe(B.makeFoe('elite',1,1,10),10000);
  assert.equal(state.exp,6,'精英击杀经验翻倍');
  const request = B.useItem('peach');
  assert.equal(battle.usingItem,'peach');
  await Promise.all([request,B.useItem('attack')]);
  assert.equal(calls,1,'并发交易只执行一次');
  assert.equal(a.hp,1+Math.round(a.max*.5));
  assert.equal(b.hp,0);
  assert.equal(raw.exp,0,'断点不得提前保存本段经验');
  await B.useItem('revive'); await B.useItem('revive');
  assert.equal(b.hp,b.max); assert.equal(c.hp,0); assert.equal(wallet.items.revive,1);
  const trade = XY.Cloud.trade;
  XY.Cloud.trade = async () => { throw Error('交易失败'); };
  await B.useItem('attack');
  assert.equal(error,'交易失败'); assert.equal(battle.items.attack,false); assert.ok(!battle.usingItem);
  XY.Cloud.trade = trade;
  wallet.items.guard = 2;
  a.stats.crit = 0;
  const foe = B.makeFoe('elite',battle.ringC.x,battle.ringC.y,100000);
  const base = B.strike(a,foe,10);
  await B.useItem('attack'); await B.useItem('attack'); await B.useItem('guard'); await B.useItem('guard');
  assert.ok(base > 0 && Math.abs(B.strike(a,foe,10)-base*1.3)<1.2);
  const hp = a.hp;
  B.hurt(a,100,false,true);
  assert.equal(a.hp,hp-70); assert.equal(XY.State.teamPower(),power);
  assert.equal(wallet.items.attack,1); assert.equal(wallet.items.guard,1);
  const resumed = B.start(stage,raw.run.point,'雁行',false);
  assert.ok(resumed.items.attack && resumed.items.guard && resumed.items.revive);
  resumed.earned = 300;
  B.finish(true);
  assert.equal(silver,600);
  assert.ok(XY.State.reward(stage).some(line => line.startsWith('经验 +'+2*XY.LEVEL.clearExp(stage))));
  assert.ok(XY.State.reward(stage).some(line => line.startsWith('经验 +'+2*XY.LEVEL.repeatExp(stage))));
  const tier = XY.Dungeon.get('daily').diffs[0];
  const rewards = XY.Dungeon.grantReward(state,0);
  assert.ok(rewards.includes('银两 +'+2*tier.silver) && rewards.includes('经验 +'+2*tier.exp));
  assert.equal(XY.State.addExp(10).gained,10,'普通发奖不翻倍');
  assert.ok(!B.start(stage,null,'雁行',false).items.attack,'新一轮刷关重置道具');
}
testBattleItems().then(() => console.log('skill-test OK: 三技 12 图标 ' + (total / 1024).toFixed(1) + ' KB / 40 kind / 17 特效 / 异宝仅属性 / 技能栏四态静态契约 / 战斗道具与限时加成'))
  .catch(err => { console.error(err); process.exitCode = 1; });

