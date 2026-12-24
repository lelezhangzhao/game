/**
 * 页面层级静态门禁（第 24 套 node，无浏览器）——对齐 02-architecture §页面层级 / AC-6。
 * 「最多跳一次」：子页面（metaPage 段）必须锚定主页面 tab（home|inn|dungeon|world|profile）
 *  或显式 back=主页面/白名单；段函数 actions 不得正向调用其它段（防子页面→子页面整页跳转）。
 * 覆盖本次新增 equipCodex（套装图鉴）分段：back:world + tab:world，world:back:XY.UI.home。
 * 纯静态解析 demo/js/ui-meta.js、demo/js/ui.js 的 metaPage(/page( 调用点，不依赖运行期 navInfo。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const uiMetaSrc = fs.readFileSync(path.join(ROOT, 'demo/js/ui-meta.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT, 'demo/js/ui.js'), 'utf8');

let groups = 0, passed = 0, failed = 0, asserts = 0;
function A(fn) { asserts++; fn(); }
function test(name, fn) {
  groups++;
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (e) { failed++; const where = e && e.stack ? (e.stack.split('\n').find(l => l.includes('nav-test.js')) || '').trim() : ''; console.log('FAIL ' + name + ' — ' + (e && e.message ? e.message.split('\n').slice(0, 4).join(' | ') : e) + (where ? ' @' + where : '')); process.exitCode = 1; }
}

// ---------- 词法：跳过字符串 / 模板（含 ${} 嵌套），拆分顶层实参 ----------
function skipString(src, i, q) { i++; while (i < src.length) { const c = src[i]; if (c === '\\') { i += 2; continue; } if (c === q) return i + 1; i++; } return i; }
function skipTemplate(src, i) { i++; while (i < src.length) { const c = src[i]; if (c === '\\') { i += 2; continue; } if (c === '`') return i + 1; if (c === '$' && src[i + 1] === '{') { i += 2; let d = 1; while (i < src.length && d > 0) { const cc = src[i]; if (cc === "'" || cc === '"') { i = skipString(src, i, cc); continue; } if (cc === '`') { i = skipTemplate(src, i); continue; } if (cc === '{') d++; else if (cc === '}') d--; i++; } continue; } i++; } return i; }
function parseArgs(src, openIdx) {
  let i = openIdx + 1, depth = 0; const args = []; let cur = '';
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"') { const e = skipString(src, i, c); cur += src.slice(i, e); i = e; continue; }
    if (c === '`') { const e = skipTemplate(src, i); cur += src.slice(i, e); i = e; continue; }
    if (c === '(' || c === '[' || c === '{') { depth++; cur += c; i++; continue; }
    if (c === ')' || c === ']' || c === '}') { if (depth === 0 && c === ')') { args.push(cur); return args; } depth--; cur += c; i++; continue; }
    if (c === ',' && depth === 0) { args.push(cur); cur = ''; i++; continue; }
    cur += c; i++;
  }
  return args;
}
// 顶层调用点：前面不是 . / 标识符 / function 关键字（排除定义本身）
function callSites(src, name) {
  const out = [];
  const re = new RegExp('(?<![A-Za-z0-9_.])' + name + '\\s*\\(', 'g');
  let m;
  while ((m = re.exec(src))) {
    const before = src.slice(Math.max(0, m.index - 12), m.index);
    if (/function\s*$/.test(before)) continue; // 排除 `function name(`
    out.push(m.index + m[0].length - 1); // '(' 的下标
  }
  return out;
}
// 收集 `const/let NAME = { ... }` 顶层对象字面量（供 opts 变量解析）
function objectVars(src) {
  const map = {};
  const re = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    const braceIdx = src.indexOf('{', m.index + m[0].length - 1);
    const args = parseArgsAtObject(src, braceIdx);
    map[m[1]] = args;
  }
  return map;
}
function parseArgsAtObject(src, braceIdx) {
  let i = braceIdx + 1, depth = 0, cur = '';
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"') { const e = skipString(src, i, c); i = e; continue; }
    if (c === '`') { const e = skipTemplate(src, i); i = e; continue; }
    if (c === '(' || c === '[' || c === '{') { depth++; i++; continue; }
    if (c === ')' || c === ']' || c === '}') { if (depth === 0 && c === '}') return src.slice(braceIdx, i + 1); depth--; i++; continue; }
    i++;
  }
  return src.slice(braceIdx);
}

const MAIN_TABS = ['home', 'inn', 'dungeon', 'world', 'profile'];
const BACK_WHITELIST = ['XY.UI.home', 'home', 'world', 'inn', 'dungeonTab', 'signPage', 'tierBack'];
// 段（子页面）渲染函数：其 actions 不得正向调用其它段
const SUBS = ['gacha', 'wardrobe', 'codex', 'equipCodex', 'signPage', 'activityPage', 'offlinePage', 'dungeonWin', 'dungeonFail'];
const META_PAGE = objectVars(uiMetaSrc);

function optsText(callArgs) {
  const a = (callArgs[3] || '').trim();
  if (a.startsWith('{')) return a;
  const m = a.match(/^[A-Za-z_$][\w$]*$/);
  if (m && META_PAGE[m[0]]) return META_PAGE[m[0]];
  return a;
}
function hasMainTab(t) { return MAIN_TABS.some(x => new RegExp("tab:\\s*'" + x + "'").test(t)); }
function hasWhitelistBack(t) { return BACK_WHITELIST.some(x => new RegExp('back:\\s*' + x.replace(/\./g, '\\.') + '(\\s*[,}]|\\s*\\|\\|)').test(t)); }

// ============================================================================
test('AC-6 metaPage 每个调用点 opts 必含主 tab 或白名单 back', () => {
  const sites = callSites(uiMetaSrc, 'metaPage');
  A(() => assert.ok(sites.length >= 18, 'metaPage 调用点应 ≥18（含 3 个套装图鉴），实测 ' + sites.length));
  for (const oi of sites) {
    const args = parseArgs(uiMetaSrc, oi);
    const t = optsText(args);
    A(() => assert.ok(hasMainTab(t) || hasWhitelistBack(t), 'metaPage@' + uiMetaSrc.slice(0, oi).split('\n').length + ' opts 需 tab:主页面 或 back:白名单，实测片段=' + t.replace(/\s+/g, ' ').slice(0, 80)));
  }
});

test('AC-6 world 万象：tab:world 且 back:XY.UI.home', () => {
  const sites = callSites(uiMetaSrc, 'metaPage').filter(oi => /^'万象'/.test((parseArgs(uiMetaSrc, oi)[0] || '').trim()));
  A(() => assert.equal(sites.length, 1, '应有 1 个 万象 metaPage 调用'));
  const t = optsText(parseArgs(uiMetaSrc, sites[0]));
  A(() => assert.ok(/tab:\s*'world'/.test(t), '万象应 tab:world'));
  A(() => assert.ok(/back:\s*XY\.UI\.home\b/.test(t), '万象应 back:XY.UI.home（回到主页面根）'));
});

test('AC-6 equipCodex 套装图鉴：三调用均 tab:world 且 back:world', () => {
  const sites = callSites(uiMetaSrc, 'metaPage').filter(oi => /^'套装图鉴'/.test((parseArgs(uiMetaSrc, oi)[0] || '').trim()));
  A(() => assert.equal(sites.length, 3, '套装图鉴应有 3 个 metaPage 调用（locked / noengine / 正常）'));
  for (const oi of sites) {
    const t = optsText(parseArgs(uiMetaSrc, oi));
    A(() => assert.ok(/tab:\s*'world'/.test(t), '套装图鉴应 tab:world @line ' + uiMetaSrc.slice(0, oi).split('\n').length));
    A(() => assert.ok(/back:\s*world\b/.test(t), '套装图鉴应 back:world（一级回万象主页面）@line ' + uiMetaSrc.slice(0, oi).split('\n').length));
  }
});

// 段函数体：取 `function NAME(...) {` 到下一个顶层 `function ` 声明前
function fnBody(src, name) {
  const m = new RegExp('function\\s+' + name + '\\s*\\(').exec(src);
  if (!m) return null;
  const startIdx = m.index;
  const rest = src.slice(startIdx);
  const nextFn = rest.slice(1).search(/\n\s*function\s+[A-Za-z_$][\w$]*\s*\(/);
  const endAbs = nextFn < 0 ? src.length : startIdx + 1 + nextFn;
  return src.slice(startIdx, endAbs);
}

test('AC-6 段函数 actions 不正向调用其它段（防子页面→子页面）', () => {
  for (const self of SUBS) {
    const body = fnBody(uiMetaSrc, self);
    A(() => assert.ok(body !== null, '应存在段函数 ' + self));
    if (body == null) continue;
    for (const other of SUBS) {
      if (other === self) continue;
      const re = new RegExp('(?<![A-Za-z0-9_.])' + other + '\\s*\\(');
      A(() => assert.ok(!re.test(body), '段 ' + self + ' 不应调用其它段 ' + other + '()（子页面→子页面违例）'));
    }
  }
});

test('AC-6 ui.js page() back 目标不得是 ui-meta 段函数（跨文件子→子）', () => {
  const sites = callSites(uiSrc, 'page');
  A(() => assert.ok(sites.length >= 8, 'ui.js page 调用点应 ≥8，实测 ' + sites.length));
  for (const oi of sites) {
    const args = parseArgs(uiSrc, oi);
    const back = (args[4] || '').trim();
    const tab = (args[7] || '').trim();
    // back 若为标识符，不得命中段名
    for (const sub of SUBS) {
      A(() => assert.ok(!new RegExp('^' + sub + '$').test(back.replace(/\s+/g, '')), 'ui.js page back=' + back + ' 不应直接指向段 ' + sub));
    }
    // 若显式传了 tab 字符串，必须是主页面 tab
    const tm = tab.match(/^'([^']*)'$/);
    if (tm) A(() => assert.ok(MAIN_TABS.includes(tm[1]), 'ui.js page tab=' + tm[1] + ' 必须是主页面 tab'));
  }
});

test('AC-6 back 链：段→万象(world)→home（最多跳一次，可回到主页面根）', () => {
  // 组合证明：equipCodex.back=world，world.back=XY.UI.home → 两次 back 回到 home 根
  const worldOpts = optsText(parseArgs(uiMetaSrc, callSites(uiMetaSrc, 'metaPage').filter(oi => /^'万象'/.test((parseArgs(uiMetaSrc, oi)[0] || '').trim()))[0]));
  const eqOpts = optsText(parseArgs(uiMetaSrc, callSites(uiMetaSrc, 'metaPage').filter(oi => /^'套装图鉴'/.test((parseArgs(uiMetaSrc, oi)[0] || '').trim()))[0]));
  A(() => assert.ok(/back:\s*world\b/.test(eqOpts), '套装图鉴 back=world'));
  A(() => assert.ok(/back:\s*XY\.UI\.home\b/.test(worldOpts), 'world back=XY.UI.home'));
  A(() => assert.ok(/tab:\s*'world'/.test(eqOpts) && /tab:\s*'world'/.test(worldOpts), '两者同处 world 主页面（同页分段，非整页跳转）'));
});

console.log('');
console.log('nav-test: ' + passed + '/' + groups + ' 组通过，' + asserts + ' 条断言，exit=' + (process.exitCode || 0));
process.exit(process.exitCode || 0);
