/**
 * 套装图鉴 3D 引擎回归（第 23 套 node，纯离线 vm 沙箱，不触真实网络/真实 WebGL）。
 * 对齐 02-architecture §测试与验证 / 03-design-notes §二/§三 / 03-ta-notes（API + BUDGET）：
 *  AC-1 引擎契约（无 THREE 降级 + 有 THREE 全链生命周期）
 *  AC-2 数值口径（九套 setInfo 逐条 = units×n，同 bag.js:164 串式）
 *  AC-4 buildSet 派生兜底（7 例色板 + 幂等 + 不入 sets()）
 *  AC-5 降级安全（无 THREE：enabled()=false、fallbackHTML 无 canvas、纯数据函数不抛）
 *  AC-8 确定性（源码扫描无 Math.random/fetch/XHR/外链；不含 Field3D；含 eq3d-canvas；BUDGET 求和）
 * 缺字同源：tools/glyphs-chars.txt 白名单（与 glyphs-build.py --check 同一字符集）。
 * 沙箱：vm.createContext 隔离（window/XY/document/location 自建），不污染宿主全局。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const readJs = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const indexSrc = readJs('demo/index.html');
const equip3dSrc = readJs('demo/js/equip3d.js');
const threeSrc = readJs('demo/vendor/three/three.min.js');
const dataSrc = readJs('demo/js/data.js');
const equipIconsSrc = readJs('demo/js/equip-icons.js');
const charsWhitelist = new Set([...readJs('tools/glyphs-chars.txt')]);

let groups = 0;
let passed = 0;
let failed = 0;
let asserts = 0;
function A(fn) { asserts++; fn(); }
function test(name, fn) {
  groups++;
  try {
    fn();
    passed++;
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    const where = e && e.stack ? (e.stack.split('\n').find(l => l.includes('equip3d-test.js')) || '').trim() : '';
    console.log('FAIL ' + name + ' — ' + (e && e.message ? e.message.split('\n').slice(0, 4).join(' | ') : e) + (where ? ' @' + where : ''));
    process.exitCode = 1;
  }
}

// ---------- document / canvas 2d 桩（equip3d 只用到这些 DOM API） ----------
function makeGradient() { return { addColorStop() {} }; }
function make2d() {
  return {
    createLinearGradient: makeGradient,
    createRadialGradient: makeGradient,
    fillRect() {}, clearRect() {}, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    drawImage() {}, createPattern() { return null; },
    fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, font: '', textAlign: '', textBaseline: ''
  };
}
function makeCanvas() {
  return {
    width: 0, height: 0, className: '', style: {}, isConnected: true,
    parentNode: null,
    getContext(kind) { return kind === '2d' ? make2d() : null; },
    addEventListener() {}, removeEventListener() {},
    appendChild() {}, removeChild() {}
  };
}
function makeHost() {
  return { clientWidth: 360, clientHeight: 320, childNodes: [], isConnected: true, appendChild() {}, removeChild() {} };
}

// ---------- 沙箱装载 ----------
function loadSandbox(opts) {
  const o = opts || {};
  const sandbox = {
    console: { warn() {}, log() {}, error() {}, info() {} },
    document: {
      createElement(tag) { return tag === 'canvas' ? makeCanvas() : makeHost(); },
      addEventListener() {}, removeEventListener() {}, hidden: false
    },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1, // 不回调，避免 rAF 递归；render 由测试手动调用
    cancelAnimationFrame: () => {},
    location: { search: '' },
    navigator: {},
    devicePixelRatio: 1
  };
  const ctx = vm.createContext(sandbox);
  let captured = null;
  vm.runInContext('globalThis.window = globalThis; globalThis.self = globalThis;', ctx);
  vm.runInContext(dataSrc, ctx, { filename: 'demo/js/data.js' });
  vm.runInContext(equipIconsSrc, ctx, { filename: 'demo/js/equip-icons.js' });
  if (o.withThree) {
    vm.runInContext(threeSrc, ctx, { filename: 'demo/vendor/three/three.min.js' });
    assert.ok(ctx.THREE && ctx.THREE.REVISION, 'three.min.js 应暴露全局 THREE');
    // 仅替换 WebGLRenderer（真实几何/材质/相机全用真 three，产出真实 index.count 供 tris 计算）
    function StubRenderer(params) {
      this.domElement = (params && params.canvas) || null;
      this.info = { render: { calls: 1 }, memory: { geometries: 0, textures: 0 } };
      this.shadowMap = { enabled: false };
      this.capabilities = { isWebGL2: true };
    }
    StubRenderer.prototype.setPixelRatio = function () {};
    StubRenderer.prototype.setSize = function () {};
    StubRenderer.prototype.setClearColor = function () {};
    StubRenderer.prototype.render = function () {};
    StubRenderer.prototype.dispose = function () {};
    StubRenderer.prototype.forceContextLoss = function () {};
    // three UMD 把 WebGLRenderer 定义为 non-configurable getter，无法直接覆盖；
    // 改用命名空间浅拷贝代理，仅替换 WebGLRenderer，其余类/常量全部委托真 three（产出真实几何 tris）。
    ctx.__StubRenderer = StubRenderer;
    vm.runInContext('(function(){var real=THREE;var p=Object.create(null);var names=Object.getOwnPropertyNames(real);for(var i=0;i<names.length;i++){var k=names[i];if(k==="WebGLRenderer")continue;try{Object.defineProperty(p,k,Object.getOwnPropertyDescriptor(real,k));}catch(e){p[k]=real[k];}}p.WebGLRenderer=__StubRenderer;THREE=p;})();', ctx);
    // 可选：捕获 lam()/bas() 材质产物与 _scene 引用（供 AC-3 M1 风格静态断言 / M3 描边计数），
    // 通过重建命名空间覆写 MeshLambertMaterial/MeshBasicMaterial/Scene —— p 的属性是从 real 拷来的
    // non-configurable getter，无法原地 redefine，故整体重建一份 q 仅覆写目标类，其余委托真 three。
    if (o.captureMats) {
      const OrigLam = ctx.THREE.MeshLambertMaterial;
      const OrigBas = ctx.THREE.MeshBasicMaterial;
      const OrigScene = ctx.THREE.Scene;
      const rec = { lam: [], bas: [], scene: null };
      function WL(pp) { const m = new OrigLam(pp); rec.lam.push(m); return m; }
      function WB(pp) { const m = new OrigBas(pp); rec.bas.push(m); return m; }
      function WS() { const s = new OrigScene(); rec.scene = s; return s; }
      WL.prototype = OrigLam.prototype; WB.prototype = OrigBas.prototype; WS.prototype = OrigScene.prototype;
      ctx.__Ov = { MeshLambertMaterial: WL, MeshBasicMaterial: WB, Scene: WS };
      vm.runInContext('(function(){var cur=THREE;var q=Object.create(null);var names=Object.getOwnPropertyNames(cur);for(var i=0;i<names.length;i++){var k=names[i];if(__Ov[k]){q[k]=__Ov[k];continue;}try{Object.defineProperty(q,k,Object.getOwnPropertyDescriptor(cur,k));}catch(e){q[k]=cur[k];}}THREE=q;})();', ctx);
      captured = rec;
    }
  }
  vm.runInContext(equip3dSrc, ctx, { filename: 'demo/js/equip3d.js' });
  return { XY: ctx.XY, ctx, rec: captured };
}

// ============================================================================
// AC-5 / AC-1（无 THREE 降级）：enabled()=false；fallbackHTML 无 canvas；纯数据函数不抛
// ============================================================================
const fb = loadSandbox({ withThree: false }).XY.Equip3D;

test('AC-5 无 THREE: enabled()/ready()/mount()/setSet() 均安全关闭', () => {
  A(() => assert.equal(fb.enabled(), false, '无 THREE 时 enabled() 必须 false'));
  A(() => assert.equal(fb.ready(), false, '无 THREE 时 ready() 必须 false'));
  A(() => assert.equal(fb.mount(makeHost(), {}), false, '无 THREE 时 mount() 必须返 false'));
  A(() => assert.equal(fb.setSet('qujing'), false, '无 THREE 时 setSet() 必须返 false'));
  A(() => { fb.render(2.4); fb.setTier(6); fb.setFocus('all'); fb.setOrbit(0, 0, 1); fb.unmount(); fb.stop(); });
});

test('AC-5 无 THREE: fallbackHTML 含 <svg 且无 canvas、非空', () => {
  const html = fb.fallbackHTML('qujing');
  A(() => assert.ok(typeof html === 'string' && html.length > 0, 'fallbackHTML 应非空'));
  A(() => assert.ok(html.indexOf('<svg') >= 0, 'fallbackHTML 应含 <svg（EquipIcon 产物）'));
  A(() => assert.ok(html.indexOf('canvas') < 0, 'fallbackHTML 不应含 canvas'));
  A(() => assert.ok(/eq3d-fb-cell/.test(html) && /eq3d-fb-stat/.test(html), 'fallbackHTML 应含六格与数值行'));
});

// ---------- AC-2 九套 setInfo 期望（= 03-design-notes §2.2） ----------
const UNITS = { hp: 120, def: 14, atk: 24, magic: 18, spd: 2, crit: 2, heal: 8 };
const PCT = ['crit', 'critDmg', 'spd', 'heal'];
const numf = n => Math.round(n * 10) / 10;
const fmt = (k, n) => (n > 0 ? '+' : '') + numf(n) + (PCT.indexOf(k) >= 0 ? '%' : '');
const EXPECT_INFO = {
  qujing: ['2件生命+240', '4件治疗+32%', '6件防御+84'],
  huoyun: ['2件法攻+36', '4件物攻+96', '6件暴击+12%'],
  heishui: ['2件法攻+36', '4件攻速+8%', '6件防御+84'],
  nver: ['2件攻速+4%', '4件生命+480', '6件治疗+48%'],
  pansi: ['2件物攻+48', '4件攻速+8%', '6件暴击+12%'],
  miefa: ['2件暴击+4%', '4件物攻+96', '6件攻速+12%'],
  jinping: ['2件物攻+48', '4件暴击+8%', '6件法攻+108'],
  lingshan: ['2件治疗+16%', '4件防御+56', '6件生命+720'],
  guizhen: ['2件生命+240', '4件法攻+72', '6件物攻+144']
};
const XY = loadSandbox({ withThree: false }).XY; // 独立实例避免 _built 与派生测试互扰
const E = XY.Equip3D;

test('AC-2 九套 setInfo 逐条 = units×n，串式同 bag.js:164', () => {
  const ids = [...XY.SETS.map(s => s.id)]; // host-realm 数组（避免跨 realm 原型不等）
  A(() => assert.deepEqual([...ids].sort(), [...Object.keys(EXPECT_INFO)].sort(), 'SETS 应为九套且与期望表 id 一致'));
  for (const def of XY.SETS) {
    const info = E.setInfo(def.id);
    A(() => assert.equal(info.rows.length, 3, def.id + ' 应有 3 层（2/4/6 件）'));
    const exp = EXPECT_INFO[def.id];
    for (let i = 0; i < 3; i++) {
      const r = info.rows[i];
      const k = def.stats[i];
      const n = 2 * (i + 1);
      A(() => assert.equal(r.statKey, k, def.id + '[' + i + '] statKey'));
      A(() => assert.equal(r.n, n, def.id + '[' + i + '] n'));
      A(() => assert.equal(r.value, UNITS[k] * n, def.id + '[' + i + '] value=units×n'));
      A(() => assert.equal(r.text, exp[i], def.id + '[' + i + '] text 应等 ' + exp[i] + '，实测 ' + r.text));
      A(() => assert.equal(r.text, n + '件' + r.label + fmt(k, UNITS[k] * n), def.id + '[' + i + '] 串式一致性'));
    }
  }
});

test('AC-1/AC-4 无 THREE: buildSet/sets/setInfo 不抛、九套已注册', () => {
  A(() => assert.equal(E.sets().length, 9, 'sets() 应恒为九套（派生不入表）'));
  A(() => assert.equal(E.setInfo('nope').rows.length, 0, '未知 id 的 setInfo 应返空 rows 不抛'));
  A(() => assert.equal(E.buildSet(null), null, 'buildSet(null) 返 null 不抛'));
});

// ============================================================================
// AC-4 派生兜底：SLOT_SETS[0] + 每个 SCHOOLS 项，7 例色板 + 幂等 + 不入 sets()
// ============================================================================
const EXPECT_PALETTE = {
  sb01: { primary: '#3b90c4', deep: '#296e99', bright: '#62a4da', emissive: '#bfe6f8' },
  guard: { primary: '#c44d3b', deep: '#993829', bright: '#da7a62', emissive: '#f8c3bf' },
  phys: { primary: '#54c43b', deep: '#3d9929', bright: '#70da62', emissive: '#cdf8bf' },
  magic: { primary: '#81ce5a', deep: '#5fb931', bright: '#9ce283', emissive: '#d6f8bf' },
  burst: { primary: '#3b58c4', deep: '#294199', bright: '#6274da', emissive: '#bfcff8' },
  reduce: { primary: '#43a531', deep: '#2d7920', bright: '#4dd241', emissive: '#cbf8bf' },
  support: { primary: '#6fc43b', deep: '#549929', bright: '#88da62', emissive: '#d8f8bf' }
};

test('AC-4 派生七例色板逐键命中（03 §3.1）', () => {
  const deriveXY = loadSandbox({ withThree: false }).XY;
  const d = deriveXY.Equip3D;
  const defs = [deriveXY.SLOT_SETS[0]].concat(deriveXY.SCHOOLS.map(s => ({ id: s.id, name: s.name, stats: Object.keys(s.bonus) })));
  const seven = ['sb01'].concat(deriveXY.SCHOOLS.map(s => s.id));
  A(() => assert.deepEqual(seven, Object.keys(EXPECT_PALETTE), '七例 id 顺序对齐'));
  for (const def of defs) {
    const set = d.buildSet(def);
    A(() => assert.equal(set.pieces.length, 6, def.id + ' 派生件必 6 件'));
    const exp = EXPECT_PALETTE[def.id];
    for (const key of ['primary', 'deep', 'bright', 'emissive']) {
      A(() => assert.equal(set.palette[key], exp[key], def.id + '.' + key + ' 期望 ' + exp[key] + ' 实测 ' + set.palette[key]));
    }
    A(() => assert.equal(set.palette.metal, '#cfd6da', def.id + ' 派生 metal 通用值'));
    A(() => assert.equal(set.palette.gem, '#2ec9b2', def.id + ' 派生 gem 通用值'));
    A(() => assert.equal(set.palette.accent, '#f0b13a', def.id + ' 派生 accent 通用值'));
  }
});

test('AC-4 buildSet 幂等（同 id 两次 deepEqual）且派生不入 sets()', () => {
  const dXY = loadSandbox({ withThree: false }).XY;
  const d = dXY.Equip3D;
  const before = d.sets().slice();
  const a = d.buildSet(dXY.SLOT_SETS[0]);
  const b = d.buildSet(dXY.SLOT_SETS[0]);
  A(() => assert.deepEqual(a, b, '同 id 重复 buildSet 必须幂等（返回同一份结构）'));
  for (const s of dXY.SCHOOLS) d.buildSet({ id: s.id, name: s.name, stats: Object.keys(s.bonus) });
  A(() => assert.deepEqual(d.sets(), before, '派生后 sets() 不变'));
  A(() => assert.equal(d.sets().length, 9, '派生后 sets() 仍恒为 9'));
});

// ============================================================================
// AC-8 确定性 / 隔离性 静态源码扫描
// ============================================================================
test('AC-8 equip3d.js 无随机/网络/外链/Field3D，含 eq3d-canvas', () => {
  A(() => assert.ok(!/Math\.random/.test(equip3dSrc), 'equip3d.js 禁 Math.random（需确定性）'));
  A(() => assert.ok(!/fetch\(/.test(equip3dSrc), 'equip3d.js 禁 fetch('));
  A(() => assert.ok(!/XMLHttpRequest/.test(equip3dSrc), 'equip3d.js 禁 XMLHttpRequest'));
  A(() => assert.ok(!/https?:\/\//.test(equip3dSrc), 'equip3d.js 禁 http(s):// 外链'));
  A(() => assert.ok(!/Field3D/.test(equip3dSrc), 'equip3d.js 应零引用战场 Field3D'));
  A(() => assert.ok(equip3dSrc.includes("className = 'eq3d-canvas'") || /eq3d-canvas/.test(equip3dSrc), 'equip3d.js 应用独立 canvas 类名 eq3d-canvas'));
});

test('AC-8 BUDGET 求和 hero+6*piece+fx+sparks+bg ≤ 30000', () => {
  const m = equip3dSrc.match(/var BUDGET = \{([^}]*)\}/);
  A(() => assert.ok(m, 'equip3d.js 应含 BUDGET 常量'));
  const nums = {};
  for (const kv of m[1].split(',')) {
    const p = kv.split(':');
    if (p.length === 2) nums[p[0].trim()] = Number(p[1].trim());
  }
  const sum = nums.hero + 6 * nums.piece + nums.fx + nums.sparks + nums.bg;
  A(() => assert.ok(sum <= 30000, 'worst-case tris 求和应 ≤30000，实测 ' + sum));
  A(() => assert.ok(nums.wear <= 30000 && nums.gear <= 18000, 'wear/gear 预算上限'));
  A(() => assert.ok(nums.NS <= 24, 'sparks InstancedMesh NS ≤ 24'));
});

test('AC-8 index.html 脚本序 bag.js → equip3d.js → ui.js 相邻', () => {
  const at = f => indexSrc.indexOf('js/' + f + '"');
  const a = at('bag.js'), b = at('equip3d.js'), c = at('ui.js');
  A(() => assert.ok(a > -1 && b > -1 && c > -1, 'index.html 应含 bag/equip3d/ui 脚本'));
  A(() => assert.ok(a < b && b < c, '顺序须 bag(' + a + ') < equip3d(' + b + ') < ui(' + c + ')'));
  // 相邻：equip3d 行紧接 bag 行；ui 行紧接 equip3d 行
  const lines = indexSrc.split('\n');
  const li = f => lines.findIndex(l => l.includes('js/' + f + '"'));
  A(() => assert.equal(li('equip3d.js'), li('bag.js') + 1, 'equip3d.js 应紧随 bag.js 之后一行'));
  A(() => assert.equal(li('ui.js'), li('equip3d.js') + 1, 'ui.js 应紧随 equip3d.js 之后一行'));
});

// ============================================================================
// 缺字同源：SET_ART + 派生兜底串（FX_FALLBACK/SLOT_CHAR/motif）白名单覆盖
// ============================================================================
test('缺字同源：SET_ART 九套 + 派生兜底全串 0 缺字（对齐 glyphs-chars.txt）', () => {
  const han = s => (String(s).match(/\p{Script=Han}/gu) || []);
  const check = (label, s) => { for (const ch of han(s)) A(() => assert.ok(charsWhitelist.has(ch), label + ' 缺字「' + ch + '」')); };
  const SA = E.SET_ART;
  for (const id of Object.keys(SA)) {
    check('SET_ART.' + id + '.motif', SA[id].motif);
    SA[id].pieces.forEach((p, i) => check('SET_ART.' + id + '.pieces[' + i + ']', p));
    check('SET_ART.' + id + '.fx.t2', SA[id].fx.t2);
    check('SET_ART.' + id + '.fx.t4', SA[id].fx.t4);
    check('SET_ART.' + id + '.fx.t6', SA[id].fx.t6);
  }
  // 派生兜底：件名/母题/特效三层（用已注册名 '防装' 避免自造缺字）
  const derived = E.buildSet({ id: 'derive_glyph_probe', name: '防装', stats: ['hp'] });
  derived.pieces.forEach((p, i) => check('derived.pieces[' + i + ']', p.name));
  check('derived.motif', derived.motif);
  check('derived.fx.t2', derived.fx.t2);
  check('derived.fx.t4', derived.fx.t4);
  check('derived.fx.t6', derived.fx.t6);
  // PIECE_KEYS 对应槽位字（SLOT_CHAR）
  const slotChars = { crown: '冠', armor: '甲', boots: '靴', blade: '刀', necklace: '链', ring: '戒' };
  for (const ch of Object.values(slotChars)) check('SLOT_CHAR', ch);
});

// ============================================================================
// AC-1（有 THREE）：全生命周期链 + info()/stats() 回读一致 + tris 预算
// ============================================================================
let glXY, GL;
test('AC-1 有 THREE: 装载 GL 分支并暴露 BUDGET', () => {
  glXY = loadSandbox({ withThree: true }).XY;
  GL = glXY.Equip3D;
  A(() => assert.ok(GL.BUDGET, 'GL 分支应导出 BUDGET'));
  A(() => assert.equal(typeof GL.mount, 'function', 'GL 分支应导出 mount'));
});

test('AC-1 有 THREE: enabled(setEnabled(true)) 后全链无抛', () => {
  if (!GL) { A(() => assert.fail('前置装载失败')); return; }
  GL.setEnabled(true);
  A(() => assert.equal(GL.enabled(), true, 'setEnabled(true) 应强制 enabled'));
  const host = makeHost();
  A(() => assert.equal(GL.mount(host, { setId: 'huoyun' }), true, 'mount 应返 true（stub renderer）'));
  A(() => assert.equal(GL.ready(), true, 'mount 后 ready() 应为 true'));
  let maxWear = 0, maxGear = 0;
  for (const id of glXY.SETS.map(s => s.id)) {
    A(() => assert.equal(GL.setSet(id), true, 'setSet(' + id + ') 应 true'));
    GL.setView('wear', true);
    GL.render(2.4);
    maxWear = Math.max(maxWear, GL.stats().tris);
    GL.setView('gear', true);
    GL.render(2.4);
    maxGear = Math.max(maxGear, GL.stats().tris);
    const info = GL.info();
    A(() => assert.equal(info.setId, id, 'info().setId 回读一致'));
    A(() => assert.equal(info.tris, GL.stats().tris, 'info().tris === stats().tris'));
    A(() => assert.equal(info.meshes, GL.stats().meshes, 'info().meshes === stats().meshes'));
    // 七项聚焦（all + 六件）
    for (const f of ['all'].concat(GL.PIECE_KEYS)) { GL.setFocus(f); GL.render(2.4); }
    for (const t of [2, 4, 6]) { GL.setTier(t); GL.render(2.4); A(() => assert.equal(GL.info().tier, t, 'tier 回读 ' + t)); }
    GL.setOrbit(0.5, 0.2, 1.3); GL.render(2.4);
  }
  // 重切首套验证状态可回到 gear/wear
  GL.setSet(glXY.SETS[0].id); GL.setView('wear', true); GL.render(2.4);
  A(() => assert.ok(maxWear <= 30000, 'wear 视图 tris 须 ≤30000，峰值 ' + maxWear));
  A(() => assert.ok(maxGear <= 18000, 'gear 视图 tris 须 ≤18000，峰值 ' + maxGear));
  A(() => assert.ok(maxWear > 0 && maxGear > 0, 'tris 应被 measure() 真实计算，非 0'));
  GL.resize(400, 300);
  GL.unmount();
  GL.stop();
  A(() => assert.equal(GL.ready(), false, 'stop 后 ready() 应为 false'));
});

// ============================================================================
// 共享驱动辅助（S5 返工新增）：遍历 9 套两视图/七聚焦/三层 tier 触发全部材质与几何站点
// ============================================================================
function driveAllViews(E2, xy2) {
  E2.setEnabled(true);
  E2.mount(makeHost(), { setId: xy2.SETS[0].id });
  for (const id of xy2.SETS.map(s => s.id)) {
    E2.setSet(id);
    for (const v of ['wear', 'gear']) { E2.setView(v, true); E2.render(2.4); }
    for (const f of ['all'].concat(E2.PIECE_KEYS)) { E2.setFocus(f); E2.render(2.4); }
    for (const t of [2, 4, 6]) { E2.setTier(t); E2.render(2.4); }
  }
}
function countOutline(scene) {
  let n = 0;
  if (scene) scene.traverse(o => { if (o.userData && o.userData.outline) n++; });
  return n;
}

// ============================================================================
// AC-3 风格（M1）：材质工厂静态断言 —— 遍历所有 lam()/bas() 产物
// ============================================================================
const GLCAP = loadSandbox({ withThree: true, captureMats: true });
const GEC = GLCAP.XY.Equip3D;
const REC = GLCAP.rec;

test('AC-3 风格(M1): 所有 lam() 产物 = MeshLambert 且 flatShading/vertexColors 真、map 为 null', () => {
  driveAllViews(GEC, GLCAP.XY);
  A(() => assert.ok(REC.lam.length > 0, '应捕获到 lam() 材质产物'));
  let nonLam = 0, badFlat = 0, badVC = 0, badMap = 0;
  for (const m of REC.lam) {
    if (!m.isMeshLambertMaterial) nonLam++;
    if (m.flatShading !== true) badFlat++;
    if (m.vertexColors !== true) badVC++;
    if (m.map != null) badMap++;
  }
  A(() => assert.equal(nonLam, 0, 'lam() 产物必须全为 isMeshLambertMaterial'));
  A(() => assert.equal(badFlat, 0, 'lam() 产物 flatShading 必须恒 true（低多边形硬边风格）'));
  A(() => assert.equal(badVC, 0, 'lam() 产物 vertexColors 必须恒 true（顶点着色去贴图依赖）'));
  A(() => assert.equal(badMap, 0, 'lam() 产物 map 必须为 null（Lambert 不挂图集）'));
});

test('AC-3 风格(M1): bas() 带 map 的站点恰好 2 处（地面 + 阵纹面片）', () => {
  const withMap = REC.bas.filter(m => m.map != null);
  A(() => assert.equal(withMap.length, 2, 'bas() 带 map 站点应恰 2 处（地面 gTex + 阵纹 arrayTex），实测 ' + withMap.length));
});

// ============================================================================
// AC-3 段数分类（M2 / §5.4）：SEG/SEG_KIND/SEG_CAP 契约 + 分类闭合 + >8 白名单指纹
// ============================================================================
const FB2 = loadSandbox({ withThree: false }).XY.Equip3D; // node 无 GL 即可断言 SEG 表
// §5.3 九处豁免（>8 站点）白名单指纹（键→段数，不依赖行号）：新增或上调即 FAIL
const EXEMPT_GT8 = {
  bgGround: 24, bgSun: 16, bgMtn: 12, groundRing: 32,
  cordPath: 20,
  fxRing2a: 24, fxRing2b: 24, fxHalo: 28, fxHaloInner: 24
};
// §5.1 件体粗轮廓宿主（其键禁入 >8 名单）
const PIECE_HOSTS = ['crownBand', 'crownRimUp', 'crownRimDn', 'armorCollar', 'armorBelt', 'armorMirror', 'pendantDisc', 'ringBandTube', 'ringBand'];

test('AC-3 段数(M2): SEG/SEG_KIND/SEG_CAP 存在且每键 kind∈{piece,bg,fx,path} 且 SEG[k]≤SEG_CAP[kind]', () => {
  A(() => assert.ok(FB2.SEG && typeof FB2.SEG === 'object', '应导出 SEG'));
  A(() => assert.ok(FB2.SEG_KIND && typeof FB2.SEG_KIND === 'object', '应导出 SEG_KIND'));
  A(() => assert.ok(FB2.SEG_CAP && typeof FB2.SEG_CAP === 'object', '应导出 SEG_CAP'));
  const KINDS = ['piece', 'bg', 'fx', 'path'];
  for (const kind of KINDS) A(() => assert.ok(FB2.SEG_CAP[kind] != null, 'SEG_CAP 应含 ' + kind));
  for (const k of Object.keys(FB2.SEG)) {
    const kind = FB2.SEG_KIND[k];
    A(() => assert.ok(KINDS.indexOf(kind) >= 0, k + ' kind 必须∈{piece,bg,fx,path}，实测 ' + kind));
    A(() => assert.ok(Number.isInteger(FB2.SEG[k]) && FB2.SEG[k] > 0, k + ' 段数须正整数'));
    A(() => assert.ok(FB2.SEG[k] <= FB2.SEG_CAP[kind], k + '(' + kind + ') 段数 ' + FB2.SEG[k] + ' 须 ≤ CAP ' + FB2.SEG_CAP[kind]));
  }
});

test('AC-3 段数(M2): piece 类段数落 [5,8]（消文档 ≤8 / 代码 24 / 测试不查三态分叉）', () => {
  let pieceCount = 0;
  for (const k of Object.keys(FB2.SEG)) {
    if (FB2.SEG_KIND[k] !== 'piece') continue;
    pieceCount++;
    A(() => assert.ok(FB2.SEG[k] >= 5 && FB2.SEG[k] <= 8, 'piece ' + k + ' 段数须∈[5,8]，实测 ' + FB2.SEG[k]));
  }
  A(() => assert.equal(pieceCount, 9, 'piece 键应恰 9（六件粗轮廓缘），实测 ' + pieceCount));
});

test('AC-3 段数(M2): >8 站点白名单指纹精确 == §5.3 九处豁免；件体粗轮廓禁入 >8', () => {
  const gt8 = {};
  for (const k of Object.keys(FB2.SEG)) if (FB2.SEG[k] > 8) gt8[k] = FB2.SEG[k];
  A(() => assert.equal(Object.keys(gt8).length, 9, '>8 豁免应恰 9 处，实测 ' + Object.keys(gt8).length));
  A(() => assert.deepEqual(gt8, EXEMPT_GT8, '>8 站点指纹（键→段数）须精确匹配 §5.3 九处豁免，实测 ' + JSON.stringify(gt8)));
  for (const host of PIECE_HOSTS) {
    A(() => assert.ok(!(host in gt8), '件体粗轮廓 ' + host + ' 禁出现在 >8 名单'));
  }
});

test('AC-3 段数(M2): 全部 SEG 键均有调用点 SEG.<key> 引用（无裸字面量段数，作用域限 SEG 表站点）', () => {
  const defBlock = equip3dSrc.match(/var SEG = \{[\s\S]*?\};/);
  A(() => assert.ok(defBlock, 'equip3d.js 应含 SEG 定义块'));
  const outside = equip3dSrc.replace(defBlock[0], ''); // 排除定义块本身
  for (const k of Object.keys(FB2.SEG)) {
    const re = new RegExp('SEG\\.' + k + '\\b', 'g');
    const hits = (outside.match(re) || []).length;
    A(() => assert.ok(hits >= 1, '调用点须以 SEG.' + k + ' 引用段数（禁裸字面量），实测外部引用 ' + hits + ' 处'));
  }
});

// ============================================================================
// AC-3 降级三级（M3）：临时压 BUDGET.wear 驱动 level 链，downgraded 可达 + tris 单调降 + level2 描边收缩
// ============================================================================
test('AC-3 降级(M3): 逐级压缩 wear 预算 → downgraded 可达、tris 随 level 单调下降、level2 描边收缩（覆盖此前恒 false 未执行路径）', () => {
  const cap = loadSandbox({ withThree: true, captureMats: true });
  const Eg = cap.XY.Equip3D;
  Eg.setEnabled(true);
  Eg.mount(makeHost(), { setId: 'huoyun' });
  const DEF_W = Eg.BUDGET.wear, DEF_G = Eg.BUDGET.gear;
  A(() => assert.ok(Number.isFinite(DEF_W) && DEF_W > 0, '默认 BUDGET.wear 应为正，实测 ' + DEF_W));
  // L0：默认预算，不降级
  Eg.BUDGET.wear = DEF_W; Eg.BUDGET.gear = DEF_G;
  Eg.setSet('huoyun'); Eg.setView('wear', true); Eg.render(2.4);
  const t0 = Eg.stats().tris, o0 = countOutline(cap.rec.scene);
  A(() => assert.equal(Eg.info().downgraded, false, '默认预算下 downgraded 应为 false'));
  // L1：把预算压到刚好低于 L0，触发至少一级降级
  Eg.BUDGET.wear = t0 - 1;
  Eg.setSet('huoyun'); Eg.setView('wear', true); Eg.render(2.4);
  const t1 = Eg.stats().tris;
  A(() => assert.equal(Eg.info().downgraded, true, '压预算后 downgraded 须 true'));
  A(() => assert.ok(t1 <= t0, 'L1 tris 须 ≤ L0，实测 ' + t1 + ' vs ' + t0));
  // L2：预算压到极小，触达最低质量兜底（仅主件描边）
  Eg.BUDGET.wear = 1;
  Eg.setSet('huoyun'); Eg.setView('wear', true); Eg.render(2.4);
  const t2 = Eg.stats().tris, o2 = countOutline(cap.rec.scene);
  A(() => assert.equal(Eg.info().downgraded, true, 'L2 downgraded 须 true'));
  A(() => assert.ok(t2 <= t1, 'L2 tris 须 ≤ L1（随 level 递增单调下降），实测 ' + t2 + ' vs ' + t1));
  A(() => assert.ok(o2 < o0, 'L2 描边数须显著少于 L0（level2 仅主件描边），实测 ' + o2 + ' vs ' + o0));
  A(() => assert.ok(o2 <= o0 * 0.5, 'L2 描边应收缩到 L0 半数以下，实测 ' + o2 + ' vs ' + o0));
  // 复位（勿在生产代码留后门，测试内临时覆写后还原）
  Eg.BUDGET.wear = DEF_W; Eg.BUDGET.gear = DEF_G; Eg.setSet('huoyun');
});

// ============================================================================
// AC-3 gear 运行期校验（M4）：info().gearTris/gearOver 齐全 + 正常不超 + 压预算触发 gearOver/降级
// ============================================================================
test('AC-3 gear(M4): gearTris/gearOver 字段齐全，正常视图 ≤ BUDGET.gear 且 gearOver=false；压预算置 gearOver 并降级', () => {
  const cap = loadSandbox({ withThree: true, captureMats: true });
  const Eg = cap.XY.Equip3D;
  Eg.setEnabled(true); Eg.mount(makeHost(), { setId: 'qujing' });
  const DEF_W = Eg.BUDGET.wear, DEF_G = Eg.BUDGET.gear;
  Eg.setView('gear', true); Eg.render(2.4);
  const info = Eg.info();
  A(() => assert.ok('gearTris' in info, 'info() 应含 gearTris（M4）'));
  A(() => assert.ok('gearOver' in info, 'info() 应含 gearOver（M4）'));
  A(() => assert.ok(Number.isInteger(info.gearTris) && info.gearTris > 0, 'gearTris 应为正整数，实测 ' + info.gearTris));
  A(() => assert.ok(info.gearTris <= DEF_G, '正常 gear 视图 gearTris 须 ≤ BUDGET.gear(' + DEF_G + ')，实测 ' + info.gearTris));
  A(() => assert.equal(info.gearOver, false, '正常 gear 视图 gearOver 须 false'));
  // 压缩 gear 预算 → 触发 gearOver + 整体降级
  Eg.BUDGET.gear = 1;
  Eg.setSet('qujing'); Eg.setView('gear', true); Eg.render(2.4);
  const o = Eg.info();
  A(() => assert.equal(o.gearOver, true, '压 BUDGET.gear 至 1 后 gearOver 须 true'));
  A(() => assert.equal(o.downgraded, true, 'gear 超预算应把整体降级 downgraded=true'));
  A(() => assert.ok(o.gearTris > 1, 'gearTris 仍反映真实计数，实测 ' + o.gearTris));
  // 复位
  Eg.BUDGET.gear = DEF_G; Eg.BUDGET.wear = DEF_W; Eg.setSet('qujing');
});

// ============================================================================
// m13 tris 软锚：固化 S5 返工后实测峰值，允许小幅上调（×1.10）、禁无解释翻倍/骤降
// ============================================================================
const EXPECT_MAX_TRIS = { wear: 14625, gear: 7599 };
const SOFT_TRIS_SLACK = 1.10;
test('m13 tris 软锚: 9 套峰值不超软锚×1.10（防风格悄然膨胀），且不骤降过半（防测试被悄悄放松）', () => {
  const cap = loadSandbox({ withThree: true, captureMats: true });
  const Eg = cap.XY.Equip3D; const xy = cap.XY;
  driveAllViews(Eg, xy);
  let maxWear = 0, maxGearInfo = 0;
  for (const id of xy.SETS.map(s => s.id)) {
    Eg.setSet(id); Eg.setView('wear', true); Eg.render(2.4); maxWear = Math.max(maxWear, Eg.stats().tris);
    Eg.setView('gear', true); Eg.render(2.4); maxGearInfo = Math.max(maxGearInfo, Eg.info().gearTris);
  }
  A(() => assert.ok(maxWear <= EXPECT_MAX_TRIS.wear * SOFT_TRIS_SLACK, 'wear 峰值 tris ' + maxWear + ' 须 ≤ 软锚 ' + EXPECT_MAX_TRIS.wear + '×1.10'));
  A(() => assert.ok(maxGearInfo <= EXPECT_MAX_TRIS.gear * SOFT_TRIS_SLACK, 'gear 峰值 tris ' + maxGearInfo + ' 须 ≤ 软锚 ' + EXPECT_MAX_TRIS.gear + '×1.10'));
  A(() => assert.ok(maxWear >= EXPECT_MAX_TRIS.wear * 0.5, 'wear 峰值骤降需复核（软锚漂移保护），实测 ' + maxWear));
});

// ---------- 汇总 ----------
console.log('');
console.log('equip3d-test: ' + passed + '/' + groups + ' 组通过，' + asserts + ' 条断言，exit=' + (process.exitCode || 0));
if (failed || process.exitCode) console.log('存在失败用例');
process.exit(process.exitCode || 0);
