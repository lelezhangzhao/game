/**
 * 首页 mast LOGO 与「关于 · 一路向西」页内面板回归（第 17 套，纯 Node 无浏览器）—— 架构 §6.1。
 * 组 A 资产 / 脚本静态（A1–A7）· 组 B 源码静态（B1–B11）· 组 C DOM / 状态机（C1–C21）· 组 D ?gx=0 降级（D1–D3）。
 * 桩：每个上下文独立 vm.createContext 沙箱（window/XY/location/localStorage/console 自建），
 *     加载 data,fashion,meta,state,gacha,dungeon,portraits,glyphs,icons,ui + 后置 Storage/Settings/Native/Cloud/Bag/Battle/Music；
 *     window.open 三态桩（__openCalls/__openMode/__openLastOpenWin）。不污染宿主全局。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ungx = s => String(s).replace(/<span class="gx"[\s\S]*?<\/span><\/span>/g, m => { const k = m.match(/<span class="sr-only">([\s\S]*?)<\/span>/); return k ? k[1] : ''; });

const SITE_URL = 'https://makefuturable.xyz/xiyou-dl/';
const PRIVACY_URL = 'https://makefuturable.xyz/xiyou/privacy.html';
const FIXED_NOW = 1768449600000; // 与 e2e fixtures.FIXED_MS 一致（2026-01-15 12:00 +08:00），保证确定性
const EXPECT_LOGS = ['定向仙丹阁', '护法突围3D', '装备套装3D', '令符三套', '护法刀轮', '技能令符', '护法百式', '界面排版修复', '自动续关与选关重玩', '品牌徽章与元页改进', '护法圈与怪圈一致', '全界面图字化'];

let checks = 0;
let passed = 0;
let failed = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); }
function eq(actual, expected, msg) { checks++; assert.equal(actual, expected, msg); }
function deepEq(actual, expected, msg) { checks++; assert.deepEqual(actual, expected, msg); }
function includes(haystack, needle, msg) {
  checks++;
  assert.ok(String(haystack).includes(needle), (msg || '') + ' 缺少 ' + JSON.stringify(needle));
}
function notIncludes(haystack, needle, msg) {
  checks++;
  assert.ok(!String(haystack).includes(needle), (msg || '') + ' 不应包含 ' + JSON.stringify(needle));
}

function makeCtx(opts = {}) {
  const screen = { className: '', innerHTML: '', scrollTop: 0, onclick: null, replaceChildren() {}, querySelector: () => null };
  const toast = { textContent: '', hidden: true };
  const scenes = [];
  const sb = {
    console, setTimeout: () => 1, clearTimeout: () => {},
    innerWidth: 390, innerHeight: 844, navigator: {},
    location: { search: opts.search || '', href: 'http://127.0.0.1/' + (opts.search || '') },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { getElementById: id => id === 'toast' ? toast : (id === 'screen' ? screen : null) },
    __openCalls: [], __openMode: 'ok', __lastOpenWin: null,
  };
  sb.window = sb;
  sb.window.open = (url, target) => {
    sb.__openCalls.push([String(url), String(target || '')]);
    if (sb.__openMode === 'throw') throw new Error('blocked');
    if (sb.__openMode === 'null') return null;
    const w = { closed: false, opener: {} };
    sb.__lastOpenWin = w;
    return w;
  };
  vm.createContext(sb);
  for (const f of ['data', 'fashion', 'meta', 'state', 'gacha', 'dungeon', 'portraits', 'glyphs', 'icons', 'ui']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'demo/js', f + '.js'), 'utf8'), sb, { filename: f + '.js' });
  }
  sb.XY.Storage = { read: () => null, write: () => true };
  sb.XY.Settings = { get: () => ({ v: 2, auto: true, autoNext: false, formation: '锋矢', sound: false, music: true, vibrate: false }), save() {} };
  sb.XY.Native = { keepAwake() {}, onBack() { return 'handled'; } };
  sb.XY.Cloud = { status: () => '本地', open() {} };
  sb.XY.Bag = { open() {} };
  sb.XY.Battle = { start() {}, stop() {}, isBattling: () => false, hint: () => '应对之策' };
  sb.XY.Music = { scene(n) { scenes.push(n); } };
  const s = sb.XY.State.load();
  sb.XY.Meta.boot(s, FIXED_NOW);
  const click = doStr => screen.onclick({ target: { closest: () => ({ dataset: { do: doStr } }) } });
  return { sb, screen, toast, scenes, click };
}

const mastOf = html => (String(html).match(/<header class="mast">[\s\S]*?<\/header>/) || [''])[0];
const h2Of = html => {
  const m = mastOf(html).match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
  return m ? m[1] : '';
};
const stripTags = s => String(s).replace(/<[^>]+>/g, '').trim();

function test(no, name, fn) {
  try {
    const detail = fn();
    passed++;
    console.log('PASS ' + no + ' ' + name + (detail ? ' — ' + detail : ''));
  } catch (e) {
    failed++;
    console.error('FAIL ' + no + ' ' + name + '：' + (e && e.message ? e.message : String(e)));
    if (e && e.stack) console.error(e.stack.split('\n').slice(1, 4).join('\n'));
  }
}

/* ══════════════ 组 A — 资产 / 脚本静态（fs + 子进程） ══════════════ */

test('A1', 'brand-build.py --check', () => {
  const res = cp.spawnSync(process.env.PYTHON || 'python3', ['tools/brand-build.py', '--check'], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000
  });
  if (res.error) throw new Error('brand-build.py --check 无法执行（' + (res.error.code || res.error.message) + '）：' + res.error.message);
  eq(res.status, 0, 'brand-build.py --check 应 exit 0；stdout=' + String(res.stdout || '').trim() + ' stderr=' + String(res.stderr || '').trim());
  includes(res.stdout, '[brand-check] OK', 'brand-build --check 输出');
  includes(res.stdout, 'size=384x384', 'brand-build --check 输出');
  return String(res.stdout).trim();
});

test('A2', 'demo/assets/brand 仅 logo.webp', () => {
  const files = fs.readdirSync(path.join(ROOT, 'demo/assets/brand')).sort();
  deepEq(files, ['logo.webp'], 'demo/assets/brand 目录内容');
  return files.join(', ');
});

test('A3', 'logo.webp 字节数与容器', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'demo/assets/brand/logo.webp'));
  ok(buf.length >= 15000 && buf.length <= 40000, 'logo.webp 字节数应在 15000–40000，实际 ' + buf.length);
  eq(buf.subarray(0, 4).toString('latin1'), 'RIFF', 'logo.webp 前 4 字节');
  eq(buf.subarray(8, 12).toString('latin1'), 'WEBP', 'logo.webp 第 8–12 字节');
  return buf.length + ' B · RIFF + WEBP';
});

test('A4', 'demo/assets/icons 无 brand/logo 命名条目', () => {
  const dir = fs.readdirSync(path.join(ROOT, 'demo/assets/icons'));
  const hits = dir.filter(f => /brand|logo/i.test(f));
  deepEq(hits, [], 'demo/assets/icons 不应含 brand/logo 命名条目');
  return dir.length + ' 个图标无命中';
});

test('A5', 'index.html script 计数 31 且无 brand.js', () => {
  const src = read('demo/index.html');
  eq((src.match(/<script/g) || []).length, 31, 'index.html <script 计数');
  notIncludes(src, 'brand.js', 'index.html');
  return '31 个 <script>（29 js + pixi/three，含 voice/tiangong），无 brand.js';
});

test('A6', 'demo/js/brand.js 不存在', () => {
  ok(!fs.existsSync(path.join(ROOT, 'demo/js/brand.js')), '不应新增 demo/js/brand.js');
  return '未新增';
});

test('A7', 'app/assets/logo.png 存在（源图只读）', () => {
  ok(fs.existsSync(path.join(ROOT, 'app/assets/logo.png')), 'app/assets/logo.png 应存在');
  return '存在';
});

/* ══════════════ 组 B — 源码静态（ui.js / style.css / data.js） ══════════════ */

const uiSrc = read('demo/js/ui.js');
const cssSrc = read('demo/css/style.css');
const dataSrc = read('demo/js/data.js');
const verMatch = dataSrc.match(/XY\.VERSION = '([^']+)'/);
const VERSION = verMatch ? verMatch[1] : '';
const brandLine = uiSrc.split(/\r?\n/).find(l => l.includes('class="mast-brand"')) || '';

test('B1', 'SITE_URL 常量', () => {
  includes(uiSrc, "const SITE_URL = 'https://makefuturable.xyz/xiyou-dl/';", 'ui.js');
  return SITE_URL;
});

test('B2', 'PRIVACY_URL 常量', () => {
  includes(uiSrc, "const PRIVACY_URL = 'https://makefuturable.xyz/xiyou/privacy.html';", 'ui.js');
  return PRIVACY_URL;
});

test('B3', 'BRAND_LOG 12 条与摘要文案', () => {
  eq((uiSrc.match(/\{ v: '/g) || []).length, 12, 'ui.js BRAND_LOG 条目数');
  for (const log of EXPECT_LOGS) includes(uiSrc, log, 'BRAND_LOG 文案');
  return '12 条：' + EXPECT_LOGS.join(' / ');
});

test('B4', 'BRAND_LOG[0].v === data.js XY.VERSION', () => {
  ok(!!verMatch, 'data.js 应含 XY.VERSION 字面量');
  const bm = uiSrc.match(/const BRAND_LOG = \[\s*\{ v: '([^']+)'/);
  ok(!!bm, 'ui.js 应含 BRAND_LOG 首条 v');
  eq(bm ? bm[1] : null, VERSION, 'BRAND_LOG 首条 v 应等于 XY.VERSION');
  return 'v' + VERSION;
});

test('B5', 'openExternal / about 静态特征', () => {
  includes(uiSrc, 'function about(', 'ui.js');
  includes(uiSrc, 'function openExternal(', 'ui.js');
  includes(uiSrc, "window.open(url, '_blank')", 'ui.js');
  includes(uiSrc, 'w.opener = null', 'ui.js');
  includes(uiSrc, '请用浏览器访问：', 'ui.js');
  ok(!/window\.open\([^)]*noopener/.test(uiSrc), 'window.open 调用不应含 noopener');
  return "window.open(url, '_blank') + w.opener = null + toast 前缀";
});

test('B6', 'page() brand=false 与 mast-brand 模板片段', () => {
  ok(/function page\([^)]*brand=false(?:,[^)]*)?\)/.test(uiSrc), 'page() 签名应含 brand=false');
  for (const frag of [
    '<h2 class="mast-brand" data-gx-keep>',
    'data-do="about"',
    'aria-label="一路向西 · 打开"',
    'class="mast-logo-img"',
    'src="assets/brand/logo.webp"',
    'alt="一路向西"',
    'width="40"',
    'height="40"',
    "onerror=\"this.parentNode.classList.add('is-fallback');this.remove()\"",
    '<span class="sr-only" aria-hidden="true">一路向西</span>'
  ]) includes(brandLine, frag, 'mast-brand 模板行');
  return 'brand=false + 10 个模板片段';
});

test('B7', 'mast-brand 模板不走 Glyph.render', () => {
  ok(brandLine.length > 0, '应能定位 mast-brand 模板行');
  notIncludes(brandLine, 'Glyph.render', 'mast-brand 模板行');
  return '无 Glyph.render';
});

test('B8', 'about() 不切歌 / 不随机 / 不联网', () => {
  const start = uiSrc.indexOf('function about(');
  ok(start > -1, '应存在 function about(');
  const end = uiSrc.indexOf('\n  function ', start + 1);
  const body = uiSrc.slice(start, end > start ? end : undefined);
  ok(body.length > 0, '应能截取 about() 函数体');
  notIncludes(body, 'Music', 'about() 函数体');
  ok(!/Math\.random/.test(body), 'about() 函数体不应含 Math.random');
  notIncludes(body, 'fetch(', 'about() 函数体');
  return body.length + ' 字符，无 Music / Math.random / fetch(';
});

test('B9', "home() 的 page() 调用含 about:about 且以 'home',true) 收尾", () => {
  const start = uiSrc.indexOf('function home()');
  ok(start > -1, '应存在 function home()');
  const end = uiSrc.indexOf('const positions', start);
  const body = uiSrc.slice(start, end > start ? end : undefined);
  includes(body, 'about:about', 'home()');
  ok(/'home',true\)/.test(body), "home() 的 page() 调用末尾应为 'home',true)");
  return "about:about · 'home',true)";
});

test('B10', 'style.css 品牌样式规则齐全', () => {
  const parts = [
    '.mast-brand{', '.mast-logo{', '.mast-logo-img{', '.mast-logo.is-fallback::before',
    'min-height:44px', 'width:40px', 'width:36px', 'max-height:700px', 'max-width:360px',
    'prefers-reduced-motion', 'focus-visible', '.brand-sheet{', '.brand-hero{', '.brand-log', '.brand-links', '.brand-foot'
  ];
  for (const p of parts) includes(cssSrc, p, 'style.css');
  return parts.length + ' 项 CSS 片段';
});

test('B11', '.sr-only 定义全仓唯一', () => {
  const cssDir = path.join(ROOT, 'demo/css');
  let total = 0;
  const found = [];
  for (const f of fs.readdirSync(cssDir).filter(x => x.endsWith('.css')).sort()) {
    const src = fs.readFileSync(path.join(cssDir, f), 'utf8');
    const n = (src.match(/^\.sr-only\{/gm) || []).length;
    if (n) found.push(f + ':' + n);
    total += n;
  }
  eq(total, 1, '.sr-only{ 行首定义合计应为 1，实际 ' + (found.join(', ') || '0'));
  return found.join(', ');
});

/* ══════════════ 组 C — DOM / 状态机（默认上下文，enabled gx） ══════════════ */

const c = makeCtx();

test('C1', 'home() 首屏骨架', () => {
  c.sb.XY.UI.home();
  eq(c.screen.className, 'camp', 'home() className');
  const html = c.screen.innerHTML;
  includes(html, 'hub hub3', '首页');
  includes(html, 'data-do="prepare"', '首页');
  eq((html.match(/class="unit/g) || []).length, 4, '首页 4 个队伍 unit');
  return 'camp / hub hub3 / prepare / unit×4';
});

test('C2', 'mast h2 文本与 gx 避让', () => {
  const html = c.screen.innerHTML;
  const mast = mastOf(html);
  includes(mast, 'class="mast-brand"', 'header.mast');
  includes(mast, 'data-gx-keep', 'header.mast');
  const h2 = h2Of(html);
  ok(h2.length > 0, 'header.mast 内应有 h2');
  const h2Text = stripTags(h2);
  eq(h2Text, '一路向西', 'h2 去标签文本');
  notIncludes(h2, 'class="gx"', 'h2 段');
  return 'h2=' + h2Text + ' · mast-brand + data-gx-keep · 无 .gx';
});

test('C3', 'mast-logo 按钮语义', () => {
  const h2 = h2Of(c.screen.innerHTML);
  includes(h2, 'data-do="about"', 'h2');
  includes(h2, 'class="mast-logo"', 'h2');
  includes(h2, 'aria-label="一路向西 · 打开"', 'h2');
  includes(h2, 'type="button"', 'h2');
  return 'about / mast-logo / aria-label="一路向西 · 打开" / type=button';
});

test('C4', 'mast-logo img 与 sr-only', () => {
  const h2 = h2Of(c.screen.innerHTML);
  includes(h2, 'class="mast-logo-img"', 'h2');
  includes(h2, 'src="assets/brand/logo.webp"', 'h2');
  includes(h2, 'alt="一路向西"', 'h2');
  includes(h2, 'width="40"', 'h2');
  includes(h2, 'height="40"', 'h2');
  includes(h2, 'onerror=', 'h2');
  includes(h2, '<span class="sr-only" aria-hidden="true">一路向西</span>', 'h2');
  return 'img 40×40 + onerror + sr-only';
});

test('C5', 'ungx 含 seal 西行', () => {
  includes(ungx(c.screen.innerHTML), '西行', '首页 ungx');
  return '西行';
});

test('C6', '底栏 5 tab 与 home 选中', () => {
  const html = c.screen.innerHTML;
  eq((html.match(/data-do="tab:/g) || []).length, 5, 'tab 按钮数');
  const btn = (html.match(/<button[^>]*data-do="tab:home"[^>]*>/) || [''])[0];
  includes(btn, 'aria-pressed="true"', 'tab:home');
  includes(btn, 'class="on"', 'tab:home');
  return '5 tab / tab:home class=on aria-pressed=true';
});

test('C7', "click('about') 打开同页页内面板", () => {
  c.click('about');
  eq(c.screen.className, 'camp', '面板壳 className');
  const html = c.screen.innerHTML;
  includes(html, 'id="brand-sheet"', '面板');
  includes(html, 'role="region"', '面板');
  includes(html, 'aria-label="一路向西"', '面板');
  return '#brand-sheet role=region aria-label=一路向西';
});

test('C8', '面板保留 mast / 底栏 / seal', () => {
  const html = c.screen.innerHTML;
  includes(html, 'mast-logo', '面板');
  includes(html, 'data-do="about"', '面板');
  eq((html.match(/data-do="tab:/g) || []).length, 5, '面板 tab 数');
  const btn = (html.match(/<button[^>]*data-do="tab:home"[^>]*>/) || [''])[0];
  includes(btn, 'aria-pressed="true"', 'tab:home');
  includes(ungx(html), '西行', '面板 ungx');
  return 'mast-logo / about / 5 tab / pressed / 西行';
});

test('C9', '面板版本行 v${XY.VERSION} · 单机离线可玩', () => {
  includes(c.screen.innerHTML, 'v' + c.sb.XY.VERSION + ' · 单机离线可玩', '面板');
  return 'v' + c.sb.XY.VERSION + ' · 单机离线可玩';
});

test('C10', '折叠 更新记录 与题记', () => {
  const html = c.screen.innerHTML;
  includes(html, '<details class="fold" open>', '面板');
  const plain = ungx(html);
  includes(plain, '更新记录', '面板 ungx');
  includes(plain, '八十一难 · 一路向西', '面板 ungx');
  return 'fold open / 更新记录 / 八十一难 · 一路向西';
});

test('C11', '12 条 BRAND_LOG 与首条版本', () => {
  const html = c.screen.innerHTML;
  eq((html.match(/<li data-gx-keep>/g) || []).length, 12, 'brand-log li 数');
  const first = (html.match(/<li data-gx-keep>([\s\S]*?)<\/li>/) || [])[1] || '';
  ok(first.startsWith('<b>v' + c.sb.XY.VERSION + '</b>'), '首条应以 <b>v' + c.sb.XY.VERSION + '</b> 开头，实际 ' + first.slice(0, 40));
  for (const log of EXPECT_LOGS) includes(html, log, '面板');
  return '12 li / v' + c.sb.XY.VERSION + ' / 12 条文案';
});

test('C12', '外链与收起按钮', () => {
  const html = c.screen.innerHTML;
  includes(html, 'data-do="site"', '面板');
  includes(html, 'data-do="privacy"', '面板');
  includes(html, 'data-do="close"', '面板');
  const plain = ungx(html);
  includes(plain, '下载与公告', '面板 ungx');
  includes(plain, '信息保护', '面板 ungx');
  includes(plain, '收起', '面板 ungx');
  return 'site / privacy / close + 下载与公告 / 信息保护 / 收起';
});

test('C13', '落款信息', () => {
  const html = c.screen.innerHTML;
  includes(html, 'feedback@makefuturable.xyz', '面板');
  includes(html, '© 2026 一路向西', '面板');
  includes(html, '制作 makefuturable.xyz', '面板');
  return '落款 3 项';
});

test('C14', 'scenes 仅 camp（面板不切歌）', () => {
  deepEq(Array.from(c.scenes), ['camp'], 'scenes');
  return JSON.stringify(Array.from(c.scenes));
});

test('C15', "click('site') 打开新窗且不弹 toast", () => {
  c.click('site');
  const calls = c.sb.__openCalls;
  const last = Array.from(calls[calls.length - 1] || []);
  deepEq(last, [SITE_URL, '_blank'], 'window.open 调用参数');
  eq(c.sb.__lastOpenWin && c.sb.__lastOpenWin.opener, null, '打开后 w.opener 应置 null');
  eq(c.toast.hidden, true, '成功后 toast 不应显示');
  includes(c.screen.innerHTML, 'id="brand-sheet"', '面板仍在');
  return JSON.stringify(last) + ' · opener=null';
});

test('C16', "click('privacy') 打开新窗且不弹 toast", () => {
  c.click('privacy');
  const calls = c.sb.__openCalls;
  const last = Array.from(calls[calls.length - 1] || []);
  deepEq(last, [PRIVACY_URL, '_blank'], 'window.open 调用参数');
  eq(c.toast.hidden, true, '成功后 toast 不应显示');
  includes(c.screen.innerHTML, 'id="brand-sheet"', '面板仍在');
  return JSON.stringify(last);
});

test('C17', 'window.open 抛错 → toast 显示 URL', () => {
  c.sb.__openMode = 'throw';
  c.click('site');
  eq(c.toast.hidden, false, '失败时 toast 应显示');
  eq(c.toast.textContent, '请用浏览器访问：' + SITE_URL, 'toast 文案');
  includes(c.screen.innerHTML, 'id="brand-sheet"', '面板仍在');
  return c.toast.textContent;
});

test('C18', 'window.open 返回 null → toast 显示 URL', () => {
  c.sb.__openMode = 'null';
  c.click('privacy');
  eq(c.toast.hidden, false, '失败时 toast 应显示');
  eq(c.toast.textContent, '请用浏览器访问：' + PRIVACY_URL, 'toast 文案');
  includes(c.screen.innerHTML, 'id="brand-sheet"', '面板仍在');
  return c.toast.textContent;
});

test('C19', "click('close') 回首页", () => {
  c.click('close');
  const html = c.screen.innerHTML;
  notIncludes(html, 'brand-sheet', '关闭后');
  includes(html, 'camp-art', '首页');
  includes(html, 'mast-logo', '首页');
  eq((html.match(/data-do="tab:/g) || []).length, 5, '首页 tab 数');
  const btn = (html.match(/<button[^>]*data-do="tab:home"[^>]*>/) || [''])[0];
  includes(btn, 'aria-pressed="true"', 'tab:home');
  includes(ungx(html), '一路向西', '首页 ungx');
  return '回首页 · 无 brand-sheet';
});

test('C20', 'XY.UI.back() 关闭面板回首页', () => {
  c.click('about');
  includes(c.screen.innerHTML, 'id="brand-sheet"', '再次打开面板');
  const r = c.sb.XY.UI.back();
  eq(r, true, 'XY.UI.back() 返回值');
  const html = c.screen.innerHTML;
  notIncludes(html, 'brand-sheet', 'back 后');
  includes(html, 'camp-art', 'back 后回首页');
  return 'back()=true · 无 brand-sheet';
});

test('C21', '续行态（s.run）不渲染 mast-logo 与 about', () => {
  const st = c.sb.XY.State.get();
  st.run = { kind: 'main', id: 28, formation: '锋矢', failed: false, freeUsed: false, earned: 500, point: { stageId: 28, wave: 1, team: {}, earned: 500, formation: '锋矢', stats: {} } };
  c.sb.XY.UI.home();
  const html = c.screen.innerHTML;
  notIncludes(html, 'mast-logo', '续行页');
  notIncludes(html, 'data-do="about"', '续行页');
  const h2Text = stripTags(ungx(h2Of(html)));
  includes(h2Text, '继续取经', '续行页 h2');
  eq(c.scenes[c.scenes.length - 1], 'recovery', 'scenes 末尾');
  return 'h2=' + h2Text + ' · scene=recovery';
});

/* ══════════════ 组 D — ?gx=0 降级（新上下文） ══════════════ */

const d = makeCtx({ search: '?gx=0' });

test('D1', '?gx=0 Glyph.enabled()===false', () => {
  eq(d.sb.XY.Glyph.enabled(), false, '?gx=0 enabled()');
  return 'enabled=false';
});

test('D2', '?gx=0 首页仍显示 LOGO 且无 .gx', () => {
  d.sb.XY.UI.home();
  const html = d.screen.innerHTML;
  includes(html, 'mast-logo', '?gx=0 首页');
  includes(html, 'assets/brand/logo.webp', '?gx=0 首页');
  includes(html, '<span class="sr-only" aria-hidden="true">一路向西</span>', '?gx=0 首页');
  includes(html, 'data-do="about"', '?gx=0 首页');
  notIncludes(html, 'class="gx"', '?gx=0 首页');
  eq(stripTags(h2Of(html)), '一路向西', '?gx=0 h2 文本');
  return 'mast-logo / 无 .gx / h2=一路向西';
});

test('D3', '?gx=0 面板明文与版本行', () => {
  d.click('about');
  const html = d.screen.innerHTML;
  for (const t of ['下载与公告', '信息保护', '收起', '更新记录']) includes(html, t, '?gx=0 面板');
  notIncludes(html, 'class="gx"', '?gx=0 面板');
  includes(html, 'v' + d.sb.XY.VERSION + ' · 单机离线可玩', '?gx=0 面板');
  return '明文 4 项 / 无 .gx / 版本行 v' + d.sb.XY.VERSION;
});

/* ══════════════ 汇总 ══════════════ */

const TOTAL = 42;
if (failed) {
  console.error('品牌 LOGO / 关于面板回归失败：' + failed + '/' + TOTAL + ' 项未通过（断言检查 ' + checks + ' 条）');
  process.exit(1);
}
console.log('通过品牌 LOGO / 关于面板回归：' + passed + '/' + TOTAL + ' 项（A1–A7 / B1–B11 / C1–C21 / D1–D3），断言检查 ' + checks + ' 条');
