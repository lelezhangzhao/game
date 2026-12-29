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
// 段（子页面）渲染函数自动反查（见下方 SUBS）：其 actions/体内不得裸引用其它段
const META_PAGE = objectVars(uiMetaSrc);

function optsText(callArgs) {
  const a = (callArgs[3] || '').trim();
  if (a.startsWith('{')) return a;
  const m = a.match(/^[A-Za-z_$][\w$]*$/);
  if (m && META_PAGE[m[0]]) return META_PAGE[m[0]];
  return a;
}
// 商城详情的 close 只收起同页面板，保留来源页的底栏。
const marketNav = /back:\s*current\s*\?\s*close\s*:\s*back\s*\|\|\s*XY\.UI\.home,\s*tab:\s*back === inn \? 'inn' : 'home'/;
function hasMainTab(t) { return marketNav.test(t) || MAIN_TABS.some(x => new RegExp("tab:\\s*'" + x + "'").test(t)); }
function hasWhitelistBack(t) { return BACK_WHITELIST.some(x => new RegExp('back:\\s*' + x.replace(/\./g, '\\.') + '(\\s*[,}]|\\s*\\|\\|)').test(t)); }

// ---------- S5 返工(M6)：段函数自动反查 + 字面量剥离 ----------
// 规则：调用 metaPage 的顶层页函数 F，若其 opts.back 引用另一个「会调 metaPage 的页函数」P，
// 则 F 是子页面（SUB），P = 父页面（backOf[F]）；否则为主页面锚点（inn/world/dungeonTab：back=XY.UI.home 或 resolver）。
function topLevelFnSpans(src) {
  const re = /^  function ([A-Za-z_$][\w$]*)\s*\(/gm;
  const spans = []; let m;
  while ((m = re.exec(src))) spans.push({ name: m[1], idx: m.index });
  spans.sort((a, b) => a.idx - b.idx);
  return spans;
}
const FN_SPANS = topLevelFnSpans(uiMetaSrc);
function enclosingFn(at) {
  let cur = null;
  for (const s of FN_SPANS) { if (s.idx <= at) cur = s.name; else break; }
  return cur;
}
// 去字符串/模板/注释，仅保留代码标识符，防 scene:'codex' 等字面量误报
function stripLiterals(src) {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], c2 = src[i + 1];
    if (c === '/' && c2 === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && c2 === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === "'" || c === '"') { i = skipString(src, i, c); out += ' '; continue; }
    if (c === '`') { i = skipTemplate(src, i); out += ' '; continue; }
    out += c; i++;
  }
  return out;
}
const META_CALLERS = {};
for (const oi of callSites(uiMetaSrc, 'metaPage')) {
  const fn = enclosingFn(oi);
  if (!fn) continue;
  const t = optsText(parseArgs(uiMetaSrc, oi));
  const bm = t.match(/back:\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)/);
  if (!META_CALLERS[fn]) META_CALLERS[fn] = [];
  META_CALLERS[fn].push(fn === 'market' && marketNav.test(t) ? 'inn' : bm ? bm[1] : null);
}
const CALLER_NAMES = Object.keys(META_CALLERS);
const SUBS = [];
const BACK_OF = {};
for (const fn of CALLER_NAMES) {
  const parent = META_CALLERS[fn].find(b => b && CALLER_NAMES.indexOf(b) >= 0 && b !== fn);
  if (parent) { SUBS.push(fn); BACK_OF[fn] = parent; }
}
// 回归守卫：自动反查须命中已知十段（新增段自动纳入，删段须复核）
const EXPECTED_SUBS = ['signPage', 'activityPage', 'offlinePage', 'dungeonWin', 'dungeonFail', 'gacha', 'market', 'wardrobe', 'codex', 'equipCodex'];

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

test('AC-6 商城详情与交易不离开商城，关闭后按入口返回', () => {
  const market = fnBody('market');
  A(() => assert.match(uiSrc, /goMarket:\s*\(\)\s*=>\s*XY\.MetaUI\.market\(home\)/));
  A(() => assert.match(uiMetaSrc, /goMarket:\s*\(\)\s*=>\s*market\(inn\)/));
  A(() => assert.match(market, marketNav));
  A(() => assert.match(market, /function close\(\)\s*\{\s*selected = null;\s*render\(\)/));
  A(() => assert.equal(callSites(market, 'metaPage').length, 1));
  A(() => assert.doesNotMatch(stripLiterals(market), /\b(?:page|open|play)\s*\(/));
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

// 段函数体：按顶层 function 边界取整段（含箭头函数/嵌套体，修此前 nextFn 截断）
function fnBody(name) {
  for (let i = 0; i < FN_SPANS.length; i++) {
    if (FN_SPANS[i].name === name) {
      const start = FN_SPANS[i].idx;
      const end = i + 1 < FN_SPANS.length ? FN_SPANS[i + 1].idx : uiMetaSrc.length;
      return uiMetaSrc.slice(start, end);
    }
  }
  return null;
}

test('AC-6 段函数体禁裸引用其它段（无括号亦计，含箭头体；仅父→子 back 边合法）', () => {
  A(() => assert.deepEqual([...SUBS].sort(), [...EXPECTED_SUBS].sort(), '自动反查 SUBS 应命中已知十段，实测 ' + JSON.stringify([...SUBS].sort())));
  A(() => assert.ok(SUBS.indexOf('equipCodex') >= 0, 'equipCodex 应被自动识别为段'));
  for (const self of SUBS) {
    const raw = fnBody(self);
    A(() => assert.ok(raw !== null, '应存在段函数 ' + self));
    if (raw == null) continue;
    const body = stripLiterals(raw);
    for (const other of SUBS) {
      if (other === self) continue;
      const re = new RegExp('(?<![A-Za-z0-9_.$])' + other + '(?![A-Za-z0-9_$])');
      const hit = re.test(body);
      // 合法边：引用自身父页（返回）或自身直接子页（一级下钻）；其余子→子均违例
      const isBackNav = BACK_OF[self] === other;
      const isForwardChild = BACK_OF[other] === self;
      A(() => assert.ok(!hit || isBackNav || isForwardChild, '段 ' + self + ' 裸引用其它段 ' + other + '（子页面→子页面违例；' + (hit ? '既非返回父页 ' + BACK_OF[self] + ' 亦非下钻子页 ' + other + '.back=' + BACK_OF[other] : '') + '）'));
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

test('天工坊为我的页分段，历史、确认和下载不打开二级页面', () => {
  const tg = fs.readFileSync(path.join(ROOT, 'demo/js/tiangong.js'), 'utf8');
  A(() => assert.ok(uiSrc.includes("btn('seg:tiangong'")));
  A(() => assert.equal((tg.match(/XY\.UI\.page\(/g) || []).length, 1));
  const args = parseArgs(tg, tg.indexOf('(', tg.indexOf('XY.UI.page(')));
  A(() => assert.equal(args[4].trim(), 'XY.UI.profile'));
  A(() => assert.equal(args[7].trim(), "'profile'"));
});

console.log('');
console.log('nav-test: ' + passed + '/' + groups + ' 组通过，' + asserts + ' 条断言，exit=' + (process.exitCode || 0));
process.exit(process.exitCode || 0);
