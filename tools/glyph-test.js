/**
 * 图字回归（第 16 套，纯 Node 无浏览器）—— 架构 §6.1 14 条断言。
 * 1) 数据块结构  2) 字符覆盖（含子进程 `python3 tools/glyphs-build.py --check` 源码字符提取漂移门禁）  3) .gx 结构  4) 混排重建  5) setText(el,value)
 * 6) 缺字回退    7) ?gx=0 / localStorage 降级开关  8) SYM 5 键与 digits 0-9
 * 9) field 4 键与 field.js 调用一致  10) 体积  11) CSS 比对  12) 源码扫描
 * 13) index 顺序  14) 图集不变量（独立 mini-VM：glyphs → field3d → field）
 * 桩：vm.createContext 隔离沙箱（window/XY/location/localStorage/console 全部自建），不污染宿主全局。
 */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const ROOT = path.join(__dirname, '..');
const JS_DIR = path.join(ROOT, 'demo/js');
const glyphsPath = path.join(JS_DIR, 'glyphs.js');
const glyphsSrc = fs.readFileSync(glyphsPath, 'utf8');
const glyphsBuf = fs.readFileSync(glyphsPath);
const fieldSrc = fs.readFileSync(path.join(JS_DIR, 'field.js'), 'utf8');
const field3dSrc = fs.readFileSync(path.join(JS_DIR, 'field3d.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'demo/css/style.css'), 'utf8');
const charsTxt = fs.readFileSync(path.join(ROOT, 'tools/glyphs-chars.txt'), 'utf8');

// 与架构 §2.10 一致的 ungx：把 .gx 块还原为 .sr-only 内文
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => {
  const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/);
  return k ? k[1] : '';
});
const countGx = html => (String(html).match(/class="gx"/g) || []).length;

// 在隔离 vm 上下文里加载 glyphs.js（自建 window/XY/console[/location/localStorage] 桩）
function loadGlyphs(opts) {
  const o = opts || {};
  const warns = [];
  const sandbox = { console: { warn: (...a) => warns.push(a.map(String).join(' ')), log() {}, error() {}, info() {} } };
  if (o.location) sandbox.location = o.location;
  if (o.localStorage) sandbox.localStorage = o.localStorage;
  const ctx = vm.createContext(sandbox);
  vm.runInContext('globalThis.window = globalThis; globalThis.XY = {};', ctx);
  vm.runInContext(glyphsSrc, ctx, { filename: 'demo/js/glyphs.js' });
  return { ctx, XY: ctx.XY, G: ctx.XY.Glyph, D: ctx.XY.Glyphs, warns };
}

// 元素桩：记录 textContent / innerHTML 写入次数；real=true 时带 closest/setAttribute（真实路径）
function mkEl(real, keep) {
  const el = { _tc: 0, _ih: 0, __gxText: undefined };
  let tc = '', ih = '';
  Object.defineProperty(el, 'textContent', { get: () => tc, set: v => { tc = String(v); el._tc++; } });
  Object.defineProperty(el, 'innerHTML', { get: () => ih, set: v => { ih = String(v); el._ih++; } });
  if (real) {
    el.closest = sel => (keep && sel === '[data-gx-keep]') ? { keep: true } : null;
    el.setAttribute = () => {};
  }
  return el;
}

const main = loadGlyphs();
const { G, D } = main;

let failed = 0;
function test(no, name, fn) {
  const tag = String(no).padStart(2, '0') + '/14';
  try {
    const detail = fn();
    console.log('PASS ' + tag + ' ' + name + (detail ? ' — ' + detail : ''));
  } catch (e) {
    failed++;
    console.error('FAIL ' + tag + ' ' + name + '：' + (e && e.message ? e.message : String(e)));
    if (e && e.stack) console.error(e.stack.split('\n').slice(1, 4).join('\n'));
  }
}

/* ── 1) 数据块结构 ── */
test(1, '数据块结构', () => {
  assert.ok(D && typeof D === 'object', 'XY.Glyphs 应为对象');
  assert.equal(D.units, 256, 'units 应为 256');
  assert.ok(typeof D.asc === 'number' && typeof D.desc === 'number', 'asc/desc 应为数字');
  assert.equal(D.asc + D.desc, 256, 'asc+desc 应为 256');
  for (const k of ['chars', 'digits', 'sym', 'field']) assert.ok(D[k] && typeof D[k] === 'object', '缺数据块 ' + k);
  assert.equal(G.SYM, '›▸→×？', 'SYM 应为 ›▸→×？');
  assert.equal(G.SYM.length, 5, 'SYM 应有 5 键');
  const keys = Object.keys(D.chars);
  assert.ok(keys.length > 0, 'chars 不应为空');
  for (const ch of keys) {
    const g = D.chars[ch];
    assert.ok(Array.isArray(g) && g.length === 2, 'chars[' + ch + '] 应为 [d,adv]');
    assert.ok(typeof g[0] === 'string' && g[0].length > 0, 'chars[' + ch + '].d 应非空字符串');
    assert.ok(typeof g[1] === 'number' && g[1] > 0, 'chars[' + ch + '].adv 应 > 0');
  }
  for (const d of '0123456789') assert.ok(D.digits[d], 'digits 缺 ' + d);
  for (const s of G.SYM) {
    const g = D.sym[s];
    assert.ok(Array.isArray(g) && g.length === 2, 'sym[' + s + '] 应为 [d,adv]');
    assert.ok(typeof g[0] === 'string' && g[0].length > 0, 'sym[' + s + '].d 应非空');
    assert.ok(typeof g[1] === 'number' && g[1] > 0, 'sym[' + s + '].adv 应 > 0');
  }
  return 'chars ' + keys.length + ' · units ' + D.units + ' · asc ' + D.asc + ' + desc ' + D.desc + ' = ' + (D.asc + D.desc) +
    ' · sym ' + Object.keys(D.sym).length + ' · digits ' + Object.keys(D.digits).length + ' · field ' + Object.keys(D.field).length;
});

/* ── 2) 字符覆盖 ── */
test(2, '字符覆盖', () => {
  const chars = new Set();
  for (const raw of charsTxt.split(/\r?\n/)) {
    const line = raw.replace(/\r$/, '');
    if (!line || line.startsWith('#')) continue;
    for (const ch of line) chars.add(ch);
  }
  assert.ok(chars.size > 0, 'glyphs-chars.txt 应含字符');
  const missing = [];
  for (const ch of chars) if (!Object.prototype.hasOwnProperty.call(D.chars, ch)) missing.push(ch);
  assert.deepEqual(missing, [], 'chars 表缺字符：' + missing.join(''));
  for (const d of '0123456789') assert.ok(D.digits[d], 'digits 缺数字 ' + d);
  for (const ch of chars) assert.equal(G.has(ch), true, 'has(' + ch + ') 应为 true');
  for (const ch of Object.keys(D.chars)) assert.equal(G.has(ch), true, 'has(' + ch + ') 应为 true');
  for (const s of G.SYM) assert.equal(G.has(s), true, 'has(' + s + ') 应为 true');
  for (const d of '0123456789') assert.equal(G.has(d), true, 'has(' + d + ') 应为 true');
  for (const ch of ['A', 'z', ' ', '·', '龘', '测']) assert.equal(G.has(ch), false, 'has(' + ch + ') 应为 false');
  // 源码字符提取漂移门禁：子进程跑 `python3 tools/glyphs-build.py --check`（无字体、零第三方依赖）
  const res = spawnSync(process.env.PYTHON || 'python3', ['tools/glyphs-build.py', '--check'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000
  });
  if (res.error) {
    throw new Error('glyphs-build.py --check 无法执行（' + (res.error.code || res.error.message) + '）：' +
      res.error.message + '（请确认已安装 python3，或通过 PYTHON 环境变量指定解释器）');
  }
  const brief = s => String(s || '').trim().split(/\r?\n/).filter(Boolean).slice(0, 4).join(' | ') || '(空)';
  assert.equal(res.status, 0, 'glyphs-build.py --check 应 exit 0，实际 ' + res.status +
    '；stdout: ' + brief(res.stdout) + '；stderr: ' + brief(res.stderr));
  assert.ok(res.stdout.includes('[glyph-check] OK'), 'glyphs-build.py --check 输出应含 [glyph-check] OK：' + brief(res.stdout));
  assert.ok(res.stdout.includes('chars=' + chars.size), '--check 输出 chars 应等于 glyphs-chars.txt 去重 ' + chars.size + '：' + brief(res.stdout));
  const okLine = (res.stdout.match(/\[glyph-check\] OK[^\n]*/) || [''])[0].trim();
  return 'txt 去重 ' + chars.size + ' 字全部命中 chars；digits 0-9 齐；has() 全量一致（负例 A/z/空格/·/龘/测 = false）；build --check OK（' + okLine + '）';
});

/* ── 3) .gx 结构 ── */
test(3, '.gx 结构', () => {
  const html = G.render('整备出发');
  assert.equal(countGx(html), 1, '应恰有 1 个 .gx');
  assert.equal((html.match(/<svg class="gx-svg"/g) || []).length, 1, '应恰有 1 个 svg.gx-svg');
  assert.equal((html.match(/<path /g) || []).length, 1, '应恰有 1 个 path');
  assert.equal((html.match(/class="sr-only"/g) || []).length, 1, '应恰有 1 个 .sr-only');
  assert.ok(html.includes('role="img"'), '应含 role="img"');
  assert.ok(html.includes('aria-label="整备出发"'), '应含 aria-label="整备出发"');
  assert.ok(html.includes('data-text="整备出发"'), '应含 data-text="整备出发"');
  assert.ok(html.includes('aria-hidden="true"'), 'svg 应含 aria-hidden="true"');
  assert.ok(html.includes('focusable="false"'), 'svg 应含 focusable="false"');
  const vb = html.match(/viewBox="([^"]*)"/);
  assert.ok(vb, '应含 viewBox');
  const parts = vb[1].split(/\s+/).map(Number);
  assert.equal(parts.length, 4, 'viewBox 应 4 段');
  assert.equal(parts[0], 0); assert.equal(parts[1], 0); assert.equal(parts[3], 256);
  assert.ok(parts[2] > 0, 'viewBox 宽应 > 0');
  const sumAdv = [...'整备出发'].reduce((n, ch) => n + D.chars[ch][1], 0);
  assert.equal(parts[2], sumAdv, 'viewBox 宽应等于 4 字 adv 之和');
  assert.match(html, /^<span class="gx" role="img" aria-label="整备出发" data-text="整备出发"><svg class="gx-svg" aria-hidden="true" focusable="false" viewBox="0 0 \d+ 256"><path d="[^"]+"\/><\/svg><span class="sr-only">整备出发<\/span><\/span>$/);
  assert.equal((html.match(/<text/g) || []).length, 0, '<text 应为 0');
  assert.equal((html.match(/<use/g) || []).length, 0, '<use 应为 0');
  assert.equal((html.match(/http/g) || []).length, 0, 'http 应为 0');
  return '1 .gx + 1 svg.gx-svg + 1 path + 1 .sr-only；role/aria-label/data-text/aria-hidden/focusable 齐全；viewBox="' + vb[1] + '"（= 4 字 adv 和）；<text/<use/http=0';
});

/* ── 4) 混排重建 ── */
test(4, '混排重建', () => {
  const cases = [
    ['银两 320', ['银两'], ' 320', 1],
    ['第3日', ['第', '日'], '3', 2],
    ['预设 · 甲 · 唐僧', ['预设', '甲', '唐僧'], ' ·  · ', 3],
    ['× 2', ['×'], ' 2', 1],
    ['公共首饰 3 件 ›', ['公共首饰', '件', '›'], ' 3  ', 3]
  ];
  const details = [];
  for (const [text, blocks, outside, n] of cases) {
    const html = G.render(text);
    const gx = html.match(/<span class="gx"[\s\S]*?<\/span><\/span>/g) || [];
    assert.equal(gx.length, n, text + ' 应有 ' + n + ' 个 .gx');
    assert.equal(ungx(html), text, text + ' 文本重建应逐字等于原串');
    const got = [...html.matchAll(/data-text="([^"]*)"/g)].map(m => m[1]);
    assert.deepEqual(got, blocks, text + ' data-text 序列');
    assert.equal(html.replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, ''), outside, text + ' .gx 外文本应为 ' + JSON.stringify(outside));
    for (const t of got) assert.ok(!/[0-9 ·]/.test(t), 'data-text 不应含数字/·/空格：' + t);
    details.push(JSON.stringify(text) + '→' + n + ' 块');
  }
  return details.join('，') + '；重建逐字相等，数字/·/空格均为 .gx 外文本节点';
});

/* ── 5) setText(el, value) ── */
test(5, 'setText(el,value)', () => {
  // (a) 桩节点（无 closest/setAttribute）：只写 textContent，不写 innerHTML
  const stub = mkEl(false);
  G.setText(stub, '整备出发');
  assert.equal(stub.textContent, '整备出发', '桩节点应写 textContent');
  assert.equal(stub._tc, 1); assert.equal(stub._ih, 0, '桩节点不应写 innerHTML');
  assert.equal(stub.__gxText, '整备出发', '应写 __gxText 守卫');
  G.setText(stub, '整备出发');
  assert.equal(stub._tc, 1, '同值再写不应重复写 textContent');
  G.setText(stub, '银两 320');
  assert.equal(stub.textContent, '银两 320'); assert.equal(stub._tc, 2);
  // (b) 真实路径（closest 返回 null）：首次写入生成 .gx；同值守卫；不同值重排
  const el = mkEl(true);
  G.setText(el, '整备出发');
  assert.equal(el._ih, 1, '首次写入应写 innerHTML');
  assert.equal(el._tc, 0, '首次写入不应写 textContent');
  assert.equal(countGx(el.innerHTML), 1, '首次写入应生成 1 个 .gx');
  assert.equal(ungx(el.innerHTML), '整备出发');
  assert.equal(el.__gxText, '整备出发');
  G.setText(el, '整备出发');
  assert.equal(el._ih, 1, '同值再写不重排（innerHTML 写入次数不增）');
  assert.equal(el._tc, 0);
  G.setText(el, '银两 320');
  assert.equal(el._ih, 2, '不同值应重排');
  assert.equal(countGx(el.innerHTML), 1);
  assert.equal(ungx(el.innerHTML), '银两 320');
  // (c) 缺字纯文本：不生成 .gx，写 textContent
  const plain = mkEl(true);
  G.setText(plain, '龘');
  assert.equal(plain._ih, 0, '无图字时不应写 innerHTML');
  assert.equal(plain._tc, 1); assert.equal(plain.textContent, '龘');
  // (d) data-gx-keep 容器：写纯文本
  const keep = mkEl(true, true);
  G.setText(keep, '整备出发');
  assert.equal(keep._ih, 0, 'keep 容器不应写 innerHTML');
  assert.equal(keep._tc, 1); assert.equal(keep.textContent, '整备出发');
  return '桩节点写 textContent（写入 1→1 同值守卫）；真实路径首次 1 .gx、同值不重排（innerHTML 1→1）、不同值重排（1→2）；缺字/keep 写纯文本（enabled()===false 见第 7 条）';
});

/* ── 6) 未注册字回退 ── */
test(6, '未注册字回退', () => {
  assert.ok(!Object.prototype.hasOwnProperty.call(D.chars, '龘'), '前置：龘 不应在 chars 表');
  G._reset();
  const base = main.warns.length;
  const html = G.render('龘');
  assert.equal(html, '龘', '未注册字应输出原文纯文本');
  assert.equal(countGx(html), 0, '未注册字不应生成 .gx');
  assert.equal(main.warns.length, base + 1, '首缺字应 warn 一次');
  assert.ok(main.warns[base].includes('龘') && main.warns[base].includes('U+9F98'), 'warn 应含字与码点：' + main.warns[base]);
  G.render('龘');
  assert.equal(main.warns.length, base + 1, '同字再缺不应重复 warn');
  const mixed = G.render('整龘备');
  assert.equal(ungx(mixed), '整龘备', '混排缺字重建应保留原文');
  assert.equal(main.warns.length, base + 1, '混排同字也不重复 warn');
  G._reset();
  G.render('龘');
  assert.equal(main.warns.length, base + 2, '_reset() 后应可再 warn');
  G.render('abc 123');
  assert.equal(main.warns.length, base + 2, 'ASCII/数字不应触发缺字 warn');
  return 'render("龘")="龘"、不抛错、.gx=0、warn 1 次（U+9F98）；重复/混排不重复；_reset() 后再次 warn';
});

/* ── 7) ?gx=0 与 localStorage.xy_glyph_off='1' ── */
test(7, '降级开关 ?gx=0 / localStorage', () => {
  // 主沙箱无 location/localStorage：默认 enabled
  assert.equal(typeof main.ctx.location, 'undefined', '主沙箱应无 location');
  assert.equal(typeof main.ctx.localStorage, 'undefined', '主沙箱应无 localStorage');
  G._reset();
  assert.equal(G.enabled(), true, '无 location/localStorage 环境默认 enabled');

  // ?gx=0
  const a = loadGlyphs({ location: { search: '?gx=0' } });
  assert.equal(a.G.enabled(), false, '?gx=0 应 enabled()===false');
  assert.equal(a.G.render('整备出发'), '整备出发', 'disabled render 应返回纯文本');
  assert.equal(a.G.render('<b>&"'), '&lt;b&gt;&amp;&quot;', 'disabled render 应转义纯文本');
  assert.equal(a.G.mix(['整备出发', 3, { text: '<x>' }, { raw: '<em>1</em>' }]), '整备出发3&lt;x&gt;<em>1</em>', 'mix: string 退化 esc、raw 保留');
  assert.equal(a.G.mark('12345'), '12345', 'mark 应退化纯文本');
  assert.equal(a.G.mark('12a'), '12a');
  const elA = mkEl(true);
  a.G.setText(elA, '整备出发');
  assert.equal(elA.textContent, '整备出发'); assert.equal(elA._ih, 0, 'disabled setText 应写 textContent');
  a.ctx.location = { search: '?foo=1&gx=0&x=2' }; a.G._reset();
  assert.equal(a.G.enabled(), false, '?foo=1&gx=0&x=2 应关闭');
  a.ctx.location = { search: '?gx=1' }; a.G._reset();
  assert.equal(a.G.enabled(), true, '?gx=1 应保持开启');
  assert.equal(countGx(a.G.render('整备出发')), 1, '_reset() 后应恢复图字渲染');
  a.ctx.location = { search: '' }; a.G._reset();

  // localStorage.xy_glyph_off === '1'
  const store = { value: '1' };
  const b = loadGlyphs({ localStorage: { getItem: k => k === 'xy_glyph_off' ? store.value : null } });
  assert.equal(b.G.enabled(), false, "localStorage.xy_glyph_off='1' 应关闭");
  assert.equal(b.G.render('整备出发'), '整备出发');
  assert.equal(b.G.mix(['整备出发', '<i>']), '整备出发&lt;i&gt;');
  assert.equal(b.G.mark('9'), '9');
  const elB = mkEl(true);
  b.G.setText(elB, '整备出发');
  assert.equal(elB.textContent, '整备出发'); assert.equal(elB._ih, 0, "localStorage 关闭时 setText 写 textContent");
  store.value = null; b.G._reset();
  assert.equal(b.G.enabled(), true, 'localStorage 清除后 _reset() 应恢复');
  assert.equal(countGx(b.G.render('整备出发')), 1);
  store.value = '0'; b.G._reset();
  assert.equal(b.G.enabled(), true, "xy_glyph_off='0' 不应关闭");
  return '无 location/localStorage 默认开；?gx=0 与 localStorage=1 关（render/mix/mark 转义纯文本、setText 写 textContent），_reset() 恢复';
});

/* ── 8) SYM 5 键与 digits 0-9 ── */
test(8, 'SYM 5 键与 digits 0-9', () => {
  assert.equal(G.SYM, '›▸→×？', 'SYM 应为 ›▸→×？');
  const symDetails = [];
  for (const s of G.SYM) {
    const g = D.sym[s];
    assert.ok(Array.isArray(g) && g.length === 2, 'sym[' + s + '] 应为 [d,adv]');
    assert.ok(typeof g[0] === 'string' && g[0].trim().length > 0, 'sym[' + s + '].d 应非空 path');
    assert.ok(typeof g[1] === 'number' && g[1] > 0, 'sym[' + s + '].adv 应 > 0');
    symDetails.push(s + '=' + g[1]);
  }
  for (const d of '0123456789') {
    const g = D.digits[d];
    assert.ok(Array.isArray(g) && g.length === 2, 'digits[' + d + '] 应为 [d,adv]');
    assert.ok(typeof g[0] === 'string' && g[0].length > 0, 'digits[' + d + '].d 应非空');
    assert.ok(typeof g[1] === 'number' && g[1] > 0, 'digits[' + d + '].adv 应 > 0');
  }
  // mark('123') 应是 1 个 .gx + 1 个 path（3 段 M 子路径）+ viewBox 宽 = 3×adv
  const m = G.mark('123');
  assert.equal(countGx(m), 1, 'mark("123") 应为 1 个 .gx');
  assert.ok(m.includes('data-text="123"'), 'mark("123") 应含 data-text="123"');
  assert.equal((m.match(/<path /g) || []).length, 1);
  const d = m.match(/<path d="([^"]+)"/)[1];
  assert.equal((d.match(/M/g) || []).length, 3, '3 位数字应有 3 段 M 子路径');
  assert.equal(m.match(/viewBox="0 0 (\d+) 256"/)[1], String(D.digits['1'][1] * 3), 'viewBox 宽应等于 3×adv');
  return 'sym ' + symDetails.join(' ') + ' 均有非空 path；digits 0-9 全有 [d,adv]（adv ' + D.digits['0'][1] + '）；mark("123")=1 .gx + 3 段 M + viewBox 宽 ' + (D.digits['1'][1] * 3);
});

/* ── 9) field 4 键与 field.js 调用一致 ── */
test(9, 'field 4 键与 field.js 调用一致', () => {
  const expect = [['佛', 88, 4], ['斗', 56, 4], ['沙', 88, 4], ['定', 88, 4]];
  const keys = expect.map(([ch, size, y]) => ch + ':' + size + ':' + y);
  for (const k of keys) assert.ok(Object.prototype.hasOwnProperty.call(D.field, k), 'field 缺键 ' + k);
  const lens = [];
  for (const [ch, size, y] of expect) {
    const d = G.fieldPath(ch, size, y);
    assert.ok(typeof d === 'string' && d.length > 0, 'fieldPath(' + ch + ',' + size + ',' + y + ') 应非空');
    assert.ok(d.trim().startsWith('M'), 'd 应以 M 开头');
    assert.ok(d.trim().endsWith('Z'), 'd 应以 Z 结尾');
    assert.equal(d, D.field[ch + ':' + size + ':' + y]);
    lens.push(d.length);
  }
  assert.equal(G.fieldPath('佛', 88, 5), null, '缺键应返回 null');
  assert.equal(G.fieldPath('无', 1, 1), null, '缺键应返回 null');
  // field.js 4 个 glyph(...) 调用参数应与 field 键逐一一致
  const calls = [...fieldSrc.matchAll(/glyph\('([^']+)',\s*(\d+),\s*(\d+)\)/g)].map(m => m[1] + ':' + m[2] + ':' + m[3]);
  assert.equal(calls.length, 4, 'field.js 应有 4 个 glyph(...) 调用，实际 ' + calls.length);
  assert.deepEqual(calls.slice().sort(), keys.slice().sort(), 'field.js glyph() 调用参数应与 field 键一致');
  assert.match(fieldSrc, /XY\.Glyph\.fieldPath\(ch\s*,\s*size\s*,\s*y\)/, 'field.js glyph() 应调用 XY.Glyph.fieldPath(ch,size,y)');
  return '键 ' + Object.keys(D.field).join(', ') + '；path 长 ' + lens.join('/') + '；M 开头 Z 结尾；缺键→null；field.js 4 调用（佛:88:4/斗:56:4/沙:88:4/定:88:4）一致';
});

/* ── 10) 体积 ── */
test(10, '体积', () => {
  const raw = glyphsBuf.length;
  const gz = zlib.gzipSync(glyphsBuf, { level: 9 }).length;
  assert.ok(raw <= 640 * 1024, 'raw ' + raw + ' > 640×1024=' + (640 * 1024));
  assert.ok(gz <= 260 * 1024, 'gzip ' + gz + ' > 260×1024=' + (260 * 1024));
  return 'raw ' + raw + ' B（≤ 655360，' + (raw / 1024).toFixed(1) + ' KiB）· gzip(level 9) ' + gz + ' B（≤ 266240，' + (gz / 1024).toFixed(1) + ' KiB）· 压缩率 ' + (gz / raw * 100).toFixed(1) + '%';
});

/* ── 11) CSS 比对 ── */
test(11, 'CSS 比对', () => {
  for (const sel of ['.gx{', '.gx-svg{', '.sr-only{']) assert.ok(cssSrc.includes(sel), 'style.css 缺规则 ' + sel);
  const rule = (cssSrc.match(/\.gx-svg\{([^}]*)\}/) || [])[1];
  assert.ok(rule, '应能解析 .gx-svg 规则体');
  const m = rule.match(/vertical-align:\s*(-?[\d.]+)em/);
  assert.ok(m, '.gx-svg 应含 vertical-align: -N em');
  const val = Number(m[1]);
  const want = -(D.desc / 256);
  assert.ok(Math.abs(val - want) <= 0.002, 'vertical-align ' + val + 'em 与 -desc/256=' + want + ' 差 ' + Math.abs(val - want) + ' > 0.002');
  assert.ok(cssSrc.includes('.gx{display:inline}'), '.gx 应为 display:inline');
  assert.ok(/\.sr-only\{[^}]*position:absolute/.test(cssSrc), '.sr-only 应含 position:absolute');
  assert.ok(/\.gx-svg\{[^}]*height:1em/.test(cssSrc), '.gx-svg 应含 height:1em');
  return 'vertical-align ' + val + 'em vs -desc/256=' + want + '（desc ' + D.desc + '，差 ' + Math.abs(val - want) + ' ≤ 0.002）；.gx/.gx-svg/.sr-only 规则齐全';
});

/* ── 12) 源码扫描 ── */
test(12, '源码扫描', () => {
  const files = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();
  assert.ok(files.length >= 20, 'demo/js 脚本数异常：' + files.length);
  const hits = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(JS_DIR, f), 'utf8');
    if (/fillText|strokeText/.test(src)) hits.push(f);
  }
  assert.deepEqual(hits, [], 'demo/js/*.js 不应出现 fillText/strokeText：' + hits.join(', '));
  assert.equal((fieldSrc.match(/new Path2D/g) || []).length, 2, 'field.js 的 new Path2D 应恰 2 处');
  assert.ok(!/<text/.test(glyphsSrc), 'glyphs.js 不应含 <text');
  assert.ok(!/<use/.test(glyphsSrc), 'glyphs.js 不应含 <use');
  assert.ok(!/http/.test(glyphsSrc), 'glyphs.js 不应含 http');
  return 'demo/js ' + files.length + ' 个文件 fillText/strokeText=0；field.js new Path2D=2；glyphs.js <text/<use/http=0';
});

/* ── 13) index 顺序 ── */
test(13, 'index 顺序', () => {
  const srcs = [...indexSrc.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
  const jsScripts = (indexSrc.match(/<script\s+src="js\//g) || []).length;
  const totalScripts = (indexSrc.match(/<script\b/g) || []).length;
  // 口径：基线 22 + glyphs + armory（兵典 100 式）+ equip3d（万象套装图鉴 3D 引擎）+ cast3d + figurines（v0.4.37 造型层）= 27 js（总 29 = 27 js + pixi + three）；
  // 并行音乐提交 16a4068 的 music-manifest.js 已计入基线 22，不是本单新增。
  assert.equal(jsScripts, 27, 'index.html <script src="js/ 应为 27（基线 22 + glyphs + armory + equip3d + cast3d + figurines），实测 ' + jsScripts);
  assert.equal(totalScripts, 29, 'index.html 总 <script> 应为 29（27 js + pixi + three），实测 ' + totalScripts);
  const at = f => indexSrc.indexOf('js/' + f + '"');
  assert.ok(at('icons.js') > -1 && at('glyphs.js') > -1 && at('field.js') > -1, '缺 icons/glyphs/field 脚本');
  assert.ok(at('icons.js') < at('glyphs.js'), 'icons.js 应在 glyphs.js 之前（' + at('icons.js') + ' < ' + at('glyphs.js') + '）');
  assert.ok(at('glyphs.js') < at('field.js'), 'glyphs.js 应在 field.js 之前（' + at('glyphs.js') + ' < ' + at('field.js') + '）');
  assert.equal((indexSrc.match(/js\/glyphs\.js/g) || []).length, 1, 'glyphs.js 应仅出现 1 次');
  // v0.4.37 造型层加载位次：cast3d（three 几何工具）→ figurines（立绘索引）均在 vendor/three 与 field3d 之前、armory 之后
  assert.ok(at('armory.js') > -1 && at('cast3d.js') > -1 && at('figurines.js') > -1 && at('field3d.js') > -1, '缺 armory/cast3d/figurines/field3d 脚本');
  assert.ok(at('cast3d.js') < at('figurines.js'), 'cast3d.js 应在 figurines.js 之前（造型层先建几何后建索引）');
  assert.ok(at('figurines.js') < at('field3d.js'), 'figurines.js 应在 field3d.js 之前（field3d 依赖立绘索引）');
  assert.ok(at('armory.js') < at('cast3d.js') && indexSrc.indexOf('vendor/three') < at('cast3d.js'), 'cast3d.js 应在 armory.js 与 vendor/three 之后');
  assert.equal((indexSrc.match(/js\/cast3d\.js/g) || []).length, 1, 'cast3d.js 应仅出现 1 次');
  assert.equal((indexSrc.match(/js\/figurines\.js/g) || []).length, 1, 'figurines.js 应仅出现 1 次');
  assert.equal(srcs[srcs.length - 1], 'js/main.js', 'main.js 应最后加载，实际 ' + srcs[srcs.length - 1]);
  return '<script src="js/ = ' + jsScripts + '（总 <script> ' + totalScripts + '，含 pixi/three 两个 vendor）；icons(' + at('icons.js') + ') < glyphs(' + at('glyphs.js') + ') < field(' + at('field.js') + ')；glyphs ×1；main.js 最后（共 ' + srcs.length + ' 个脚本）';
});

/* ── 14) 图集不变量（独立 mini-VM：glyphs → field3d → field） ── */
test(14, '图集不变量（mini-VM）', () => {
  const counter = { draw: 0, text: 0, fill: 0, stroke: 0 };
  function makeCtx() {
    return {
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '',
      textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: '',
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      clearRect() {}, beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {},
      closePath() {}, arc() {}, ellipse() {}, bezierCurveTo() {}, quadraticCurveTo() {},
      fill() { counter.fill++; }, stroke() { counter.stroke++; }, fillRect() {}, strokeRect() {},
      drawImage() { counter.draw++; },
      fillText() { counter.text++; }, strokeText() { counter.text++; },
      measureText() { return { width: 10 }; },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; }
    };
  }
  function makeCanvas() { return { width: 0, height: 0, style: {}, getContext() { return makeCtx(); }, remove() {} }; }
  class FakePath2D { moveTo() {} lineTo() {} closePath() {} arc() {} ellipse() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} }

  const sandbox = {
    console: { warn() {}, log() {}, error() {}, info() {} },
    Path2D: FakePath2D,
    performance: { now: () => 0 },
    document: { createElement: () => makeCanvas() }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext('globalThis.window = globalThis; globalThis.XY = {};', ctx);
  vm.runInContext(glyphsSrc, ctx, { filename: 'demo/js/glyphs.js' });
  vm.runInContext(field3dSrc, ctx, { filename: 'demo/js/field3d.js' });
  assert.equal(ctx.XY.Field3D.enabled(), false, '无 THREE 时 field3d 应自动降级');
  vm.runInContext(fieldSrc, ctx, { filename: 'demo/js/field.js' });

  const host = { clientWidth: 375, clientHeight: 667, appendChild() {} };
  const ally = (id, x, y) => ({ id, kind: id, hp: 100, max: 100, stats: { interval: 1 }, x, y });
  const scene = {
    t: 2, form: '锋矢', formCd: 0,
    team: [ally('tang', 22, 60), ally('wukong', 20, 42), ally('bajie', 30, 72), ally('sha', 22, 54)],
    foes: [{ kind: 'normal', hp: 50, max: 50, x: 80, y: 48 }],
    effects: []
  };
  ctx.XY.Field.mount(host, scene);
  const info = ctx.XY.Field.info();
  assert.ok(info, 'Field.info() 应返回图集信息');
  assert.equal(info.count, 90, 'count 应为 90');
  assert.equal(info.cols, 10, 'cols 应为 10');
  assert.equal(info.rows, 9, 'rows 应为 9');
  assert.equal(info.width, 1920, 'width 应为 1920');
  assert.equal(info.height, 1728, 'height 应为 1728');
  const keys = new Set(info.keys);
  for (const k of ['fo', 'glyphSha', 'glyphDing']) assert.ok(keys.has(k), '图集缺关键帧 ' + k);
  assert.equal(counter.text, 0, 'paint 阶段不应 fillText/strokeText');
  ctx.XY.Field.draw(scene);
  assert.equal(counter.text, 0, '绘制阶段不应 fillText/strokeText');
  assert.ok(counter.draw > 0, '绘制应产出 drawImage');
  assert.ok(counter.stroke > 0, '图字 path 应以 Path2D 描边绘制（非文字）');
  ctx.XY.Field.stop();
  assert.equal(ctx.XY.Field.info(), null, 'stop 后应清空图集信息');
  assert.equal(typeof global.XY, 'undefined', '宿主 global.XY 不应被设置');
  assert.equal(typeof global.window, 'undefined', '宿主 global.window 不应被设置');
  assert.equal(typeof global.document, 'undefined', '宿主 global.document 不应被设置');
  return 'count 90 / cols 10 / rows 9 / 1920×1728；keys ' + keys.size + ' 含 fo/glyphSha/glyphDing；counter.text=' + counter.text + '；draw=' + counter.draw + '；host 全局未污染';
});

if (failed) {
  console.error('图字回归失败：' + failed + '/14 条断言未通过');
  process.exit(1);
}
console.log('通过图字回归：14/14 条断言（数据块 / 字符覆盖 / .gx 结构 / 混排重建 / setText / 缺字回退 / 降级开关 / SYM+digits / field 4 键 / 体积 / CSS / 源码扫描 / index 顺序 / 图集不变量）');
