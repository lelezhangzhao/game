// 3D 按钮图标（木雕青铜）资源与注册表回归
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.window = global;
global.XY = {};
const ROOT = path.join(__dirname, '..');
const LEGACY = ['west', 'inn', 'trial', 'world', 'profile', 'sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex', 'map', 'bag', 'team'];
const NEW = ['back', 'march', 'fight', 'retry', 'revive', 'sweep', 'claim', 'enhance', 'preset', 'compare', 'activity', 'exchange', 'check', 'cancel', 'pause', 'speed', 'auto', 'arrow', 'wing', 'shell', 'cone', 'cloud', 'mail', 'sound', 'vibrate', 'diag', 'rank', 'charm', 'nocharm', 'equip', 'fate', 'artifact', 'mount', 'pet', 'ult', 'next'];
const LIST = LEGACY.concat(NEW);

// 1) 资源：50 个透明 WebP 存在、格式正确、体积在预算内
const dir = path.join(ROOT, 'demo/assets/icons');
let total = 0;
for (const name of LIST) {
  const f = path.join(dir, name + '.webp');
  assert.ok(fs.existsSync(f), '缺少图标 ' + name + '.webp');
  const buf = fs.readFileSync(f);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', name + ' 非 WebP(RIFF)');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', name + ' 非 WEBP');
  assert.ok(buf.length > 3000 && buf.length < 40000, name + ' 体积异常: ' + buf.length);
  total += buf.length;
}
assert.ok(total < 384 * 1024, '图标总体积应 < 384KB，实际 ' + total);

// 2) 注册表行为：命中返回 img + 汉字兜底，未命中回退汉字，加载失败可回退
const iconsSrc = fs.readFileSync(path.join(ROOT, 'demo/js/icons.js'), 'utf8');
vm.runInThisContext(iconsSrc, { filename: 'demo/js/icons.js' });
assert.deepEqual(XY.Icon.LIST, LIST);
for (const name of LIST) {
  assert.ok(XY.Icon.has(name), '应注册 ' + name);
  assert.match(XY.Icon.GLYPHS[name] || '', /^[\u4e00-\u9fa5]$/, '应给 ' + name + ' 配单字兜底');
}
assert.ok(!XY.Icon.has('nope'));
const hit = XY.Icon.html('west', '行');
assert.match(hit, /src="assets\/icons\/west\.webp"/);
assert.match(hit, /ico3d-fb[^>]*>行</);
assert.match(hit, /onerror=/);
assert.doesNotMatch(hit.split('>')[0] || '', /ico3d-fb-on/);
const dflt = XY.Icon.html('march');
assert.match(dflt, /src="assets\/icons\/march\.webp"/);
assert.match(dflt, /ico3d-fb[^>]*>征</, '未传汉字时应使用 GLYPHS 兜底');
const miss = XY.Icon.html('nope', '字');
assert.doesNotMatch(miss, /<img/);
assert.match(miss, /ico3d-fb-on/);
assert.match(miss, />字</);

// 3) 构建清单与注册表一致
const buildSrc = fs.readFileSync(path.join(ROOT, 'tools/icons-build.py'), 'utf8');
assert.ok(buildSrc.includes('NAMES = LEGACY + NEW'));
for (const name of LIST) assert.ok(buildSrc.includes("'" + name + "'"), 'icons-build.py 缺少 ' + name);

// 4) 引用一致性：页签 / NPC / 牌匾 / 各界面按钮引用的图标全部已注册
const ui = fs.readFileSync(path.join(ROOT, 'demo/js/ui.js'), 'utf8');
const uiMeta = fs.readFileSync(path.join(ROOT, 'demo/js/ui-meta.js'), 'utf8');
const bag = fs.readFileSync(path.join(ROOT, 'demo/js/bag.js'), 'utf8');
const battle = fs.readFileSync(path.join(ROOT, 'demo/js/battle.js'), 'utf8');
const cloud = fs.readFileSync(path.join(ROOT, 'demo/js/cloud.js'), 'utf8');
const tabIcons = [...ui.matchAll(/\['(?:home|inn|dungeon|world|profile)','[^']+','[^']+','([a-z]+)'\]/g)].map(m => m[1]);
assert.deepEqual(tabIcons, ['west', 'inn', 'trial', 'world', 'profile']);
const refIcons = [...uiMeta.matchAll(/icon: '([a-z]+)'/g)].map(m => m[1]);
assert.deepEqual(refIcons, ['sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex', 'gacha', 'wardrobe', 'codex', 'equip']);
const hubItems = [...ui.matchAll(/\['(?:map|bag|team)','([^']+)','([^']+)','([a-z]+)'\]/g)].map(m => ({ text: m[1], glyph: m[2], icon: m[3] }));
assert.deepEqual(hubItems.map(x => x.icon), ['map', 'bag', 'team'], '营地三牌匾应使用 3D 图标 map/bag/team');
assert.deepEqual(hubItems.map(x => x.text), ['取经图', '装备', '队伍']);
assert.deepEqual(hubItems.map(x => x.glyph), ['图', '装', '队']);
for (const name of [...tabIcons, ...refIcons, ...hubItems.map(x => x.icon)]) assert.ok(XY.Icon.has(name), '引用了未注册图标 ' + name);
const used = new Set();
const collect = (src, re) => { for (const m of src.matchAll(re)) used.add(m[1]); };
collect(ui.match(/const BTN_ICON = \{([^}]*)\}/)[1], /'([a-z]+)'/g);
collect(ui.match(/const FORM_ICON = \{([^}]*)\}/)[1], /'([a-z]+)'/g);
for (const name of ['revive', 'march', 'retry']) assert.ok(ui.includes("'" + name + "'"), 'ui.js 动态按钮应引用 ' + name);
collect(uiMeta, /btnIco\('([a-z]+)'/g);
collect(bag, /ico\('([a-z]+)'/g);
collect(bag, /btn\([^\n]*,'([a-z]+)'\)/g);
collect(battle.match(/const FORM_ICO = \{([^}]*)\}/)[1], /'([a-z]+)'/g);
collect(battle.match(/const SKILL_ICO = \[([^\]]*)\]/)[1], /'([a-z]+)'/g);
collect(battle, /uiIco\('([a-z]+)'/g);
collect(cloud.match(/const BTN_ICO = \{([^}]*)\}/)[1], /'([a-z]+)'/g);
collect(cloud, /ico\('([a-z]+)'/g);
for (const name of used) assert.ok(XY.Icon.has(name), '按钮引用了未注册图标 ' + name);
for (const name of NEW) {
  const all = ui + uiMeta + bag + battle + cloud;
  assert.ok(all.includes(name), '新增图标 ' + name + ' 未在界面中引用');
}
assert.ok(battle.includes("text('[data-do=\"mode\"] .btn-tx'"), '战斗模式文案应写入 .btn-tx 子节点');
assert.ok(battle.includes("text('[data-do=\"speed\"] .btn-tx'"), '战斗倍速文案应写入 .btn-tx 子节点');
assert.ok(battle.includes("const label = !skill ? '未得'"), '战斗技能文案应保留动态状态');
assert.ok(battle.includes("b.querySelector('.btn-tx')"), '战斗技能文案应写入 .btn-tx，避免覆盖图标');
assert.ok(bag.includes("btn('item:'+i, tag(it) + ' · ' + XY.SCHOOL_MAP[it.school].name + suffix, choice === i ? 'chosen' : '', optionDisabled(it), 'equip')"), '换装候选列表应使用 equip 图标');
assert.ok(bag.includes("t ? 'charm' : 'nocharm'"), '用符强化档位应使用 charm/nocharm 图标');
assert.ok(ui.includes("btn('prev','',false,vol===1,'back','上一卷')"), '取经图上一卷应使用 back 图标');
assert.ok(ui.includes("btn('next','',false,vol===9,'next','下一卷')"), '取经图下一卷应使用 next 图标');

// 5) 样式与降级：通用图标按钮样式、禁用灰化、缩动效降级与各页适配
const html = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');
assert.ok(html.includes('js/icons.js'), 'index.html 应引入 icons.js');
const css = fs.readFileSync(path.join(ROOT, 'demo/css/meta.css'), 'utf8');
assert.ok(css.includes('.ico3d-fb'), 'meta.css 应有兜底样式');
assert.match(css, /\.npc-grid[^{]*\{[^}]*repeat\(2,1fr\)/, 'npc-grid 应为 2 列网格');
assert.match(css, /\.world-grid[^{]*\{[^}]*repeat\(2,1fr\)/, 'world-grid 应与 npc-grid 同 2 列网格');
assert.match(css, /\.npc > span > b/, '客栈/万象卡片应使用鎏金竖牌铭牌样式');
assert.match(css, /\.npc\.locked:disabled[^{]*\{[^}]*opacity:1/, '未解锁卡片需保持不透明');
assert.ok(ui.includes('hub-plaque'), '首页营地按钮应改为图文牌匾');
assert.match(css, /#screen\.camp \.hub\.hub3 \.hub-plaque\{[^}]*grid-template-columns:auto 1fr/, '牌匾应为图标+汉字双列布局');
assert.match(css, /\.hub-plaque \.hub-ico\{/, '牌匾应有圆徽图标底');
assert.match(css, /\.hub-plaque \.hub-tx\{/, '牌匾应有汉字名');
assert.match(css, /\.has-ico\{[^}]*display:inline-flex/, 'meta.css 应有通用 .has-ico 布局');
assert.match(css, /\.ico3d\.btn-ico\{[^}]*border-radius:50%/, 'meta.css 应有圆形木雕图标底');
assert.match(css, /\.ico3d\.btn-ico \.ico3d-img\{[^}]*position:absolute/, '按钮图标应为叠放图片');
assert.match(css, /button:disabled \.ico3d\.btn-ico \.ico3d-img\{[^}]*grayscale/, '禁用按钮图标应灰化');
assert.match(css, /button\.primary \.ico3d\.btn-ico\{/, '主按钮图标应有高亮底');
assert.match(css, /prefers-reduced-motion[\s\S]*\.ico3d\.btn-ico \.ico3d-img[^{]*\{[^}]*transition:none/, '缩动效时应关闭图标过渡');
const bagCss = fs.readFileSync(path.join(ROOT, 'demo/css/bag.css'), 'utf8');
const battleCss = fs.readFileSync(path.join(ROOT, 'demo/css/battle.css'), 'utf8');
const styleCss = fs.readFileSync(path.join(ROOT, 'demo/css/style.css'), 'utf8');
for (const key of ['.eq-back.has-ico', '.eq-cta .btn-ico', '.eq-all.has-ico', '.eq-confirm button .btn-tx', '.eq-actions button.has-ico', '.bag-options button.has-ico', '.bag-options button .btn-ico', '.bag-stock button.has-ico']) {
  assert.ok(bagCss.includes(key), 'bag.css 缺少 ' + key);
}
for (const key of ['.bt-form .btn-ico', '.bt-form .btn-tx', '.bt-controls .btn-ico', '.bt-pause .btn-ico', '.bt-skills button.has-ico', '.bt-skills .btn-ico', '.bt-skills .btn-tx']) {
  assert.ok(battleCss.includes(key), 'battle.css 缺少 ' + key);
}
assert.match(styleCss, /\.chapters button\.has-ico\{[^}]*justify-content:center/, 'style.css 应适配取经图章节图标按钮');
assert.match(styleCss, /\.chapters button\.has-ico \.btn-ico\{[^}]*width:28px/, 'style.css 应限制章节图标尺寸');
assert.ok(styleCss.includes('.story .crew .unit[aria-pressed=true] img'), '阵形图标不应被 Crew 高亮描边命中');
assert.ok(!styleCss.includes('.story .crew [aria-pressed=true] img'), '旧的宽泛高亮选择器应改用 .unit');

console.log('通过 3D 图标回归：' + LIST.length + ' 个资源共 ' + (total / 1024).toFixed(1) + ' KB，注册表与全界面按钮引用一致（含强化符、换装候选、战斗技能栏与章节翻页）');
