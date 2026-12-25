// 技能特效回归：图集帧无裁切、专属特效齐全、Canvas2D 全路径可绘制
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const fieldSrc = fs.readFileSync(path.join(ROOT, 'demo/js/field.js'), 'utf8');
const battleSrc = fs.readFileSync(path.join(ROOT, 'demo/js/battle.js'), 'utf8');
const field3dSrc = fs.readFileSync(path.join(ROOT, 'demo/js/field3d.js'), 'utf8');
const glyphsSrc = fs.readFileSync(path.join(ROOT, 'demo/js/glyphs.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');

// 专属特效：唐僧佛系 6 种 + 悟空 3 种 + 八戒 3 种 + 沙僧 5 种
const SPECIAL = [
  'foHeal', 'foGuard', 'foBoost', 'foRevive', 'foPudu', 'foHit',
  'wukong_hit', 'wukong_combo', 'jindou',
  'watersplash', 'tianhe', 'jiuchi',
  'staffHit', 'sandBlock', 'sandBurst', 'mingBurst', 'reflectHit'
];
assert.equal(SPECIAL.length, 17, '专属特效应为 17 项');
const LEGACY = ['heal', 'fire', 'water', 'guard', 'strike', 'dash', 'buddha'];
const NEW_STAMPS = [
  'fo', 'foHead', 'falun', 'jingu', 'jindou', 'huoyan', 'dou',
  'rake', 'tianhe', 'lotus', 'star',
  'staff', 'sandSwirl', 'sandDune', 'mingwang', 'mingFlame', 'bell', 'glyphSha', 'glyphDing',
  'spike',
  // 护法刀轮等级档 4/5/6 帧 + 相位刃光（run 20261223-1338-orbit-blades-proposal 裁决 4：86 → 90 帧，仍 10×9）
  'bladeMoon', 'bladeFang', 'bladeCleaver', 'bladeArc'
];
assert.equal(NEW_STAMPS.length, 24, '新特效帧应为 24 项');

// 1) 源码约束：无新增 Math.random、特效层不 new Path2D、无旧能量字样
assert.ok(!/Math\.random/.test(fieldSrc), 'field.js 不应使用 Math.random');
assert.equal((battleSrc.match(/Math\.random/g) || []).length, 6, 'battle.js 不应新增 Math.random');
assert.ok(!/rage/i.test(battleSrc), 'battle.js 不应出现 rage 字样');
assert.equal((fieldSrc.match(/new Path2D/g) || []).length, 2, 'Path2D 只允许在 paint 中创建');
// 刀族全走图集 blitB，不得新增任何音频调用（触圈铃声仍由 battle 侧 ringDing 单一入口）
assert.ok(!/XY\.Sound|Sound\.play/.test(fieldSrc), 'field.js 不得新增音频调用（XY.Sound / Sound.play）');
// 护法圈：field.info() 暴露 foeRings（血圈=碰撞圆），圆心 gx/gy 与半径 foeR 同源
for (const key of ['foeRings', 'gx', 'foeR']) {
  assert.ok(fieldSrc.includes(key), 'field.js 应含 ' + key + '（foeR 同源 / info().foeRings 暴露 p.gx）');
}
// 视觉居中：info() 暴露 foeViews（视觉中心/裁剪包络半径）；无 RING_VIS/SAFE3D 径向外推残留，
// 身高上限 = FOE_D_K × 自身碰撞圆半径（K2D/K_UNKNOWN 系数表）；planVisuals 不含 Rvis/ringC 外推
for (const key of ['foeViews', 'FOE_D_K', 'K2D', 'K_UNKNOWN', 'planVisuals']) {
  assert.ok(fieldSrc.includes(key), 'field.js 应含 ' + key + '（视觉居中契约）');
}
assert.match(fieldSrc, /FOE_D_K\s*=\s*1\.8/, 'field.js 应定义 FOE_D_K=1.8');
for (const gone of ['RING_VIS', 'SAFE3D', 'SEQ_DIR', 'seqAngle']) {
  assert.ok(!fieldSrc.includes(gone), 'field.js 不应残留旧外推符号 ' + gone);
  assert.ok(!field3dSrc.includes(gone), 'field3d.js 不应残留旧外推符号 ' + gone);
}
assert.ok(!/\bRvis\b/.test(fieldSrc), 'field.js 不应残留 Rvis 径向外推');
assert.match(fieldSrc, /d=\(!ally && u\.kind!=='scroll'\)\?Math\.min\(d0,FOE_D_K\*rpx\):d0/, 'place() 应以 FOE_D_K*rpx 封顶（非友军非 scroll）');
const planBlock = fieldSrc.slice(fieldSrc.indexOf('function planVisuals('), fieldSrc.indexOf('function draw('));
assert.ok(planBlock.length > 200, '应能定位 planVisuals 实现块');
assert.ok(!/Rvis|ringC|ringR|RING_VIS|seqAngle/.test(planBlock), 'planVisuals 不应含径向外推（Rvis/ringC/ringR/RING_VIS/seqAngle）');
assert.ok(/p\.vx\s*=\s*vx/.test(planBlock) && /const vx\s*=\s*p\.gx/.test(planBlock), 'planVisuals 视觉中心 vx 应 = p.gx（居中于自身碰撞圆）');
// 方案 B：Three.js r187 离线低模 3D 层与 2D 回退
assert.ok(fs.existsSync(path.join(ROOT, 'demo/vendor/three/three.min.js')), '缺少离线 Three.js 包');
assert.ok(fs.existsSync(path.join(ROOT, 'demo/vendor/three/LICENSE')), '缺少 Three.js LICENSE');
assert.ok(!/Math\.random/.test(field3dSrc), 'field3d.js 不应使用 Math.random');
for (const key of ['SkinnedMesh', 'MeshToonMaterial', 'BackSide', 'vertexColors']) {
  assert.ok(field3dSrc.includes(key), 'field3d.js 应使用 ' + key);
}
assert.ok(indexSrc.indexOf('vendor/three/three.min.js') < indexSrc.indexOf('js/field3d.js'), 'index 先加载 three 再加载 field3d');
assert.ok(indexSrc.indexOf('js/field3d.js') < indexSrc.indexOf('js/field.js'), 'index 先加载 field3d 再加载 field');
for (const call of ['XY.Field3D.enabled()', 'XY.Field3D.mount(host)', 'XY.Field3D.draw(s,units,size)', 'XY.Field3D.stop()']) {
  assert.ok(fieldSrc.includes(call), 'field.js 应接入 ' + call);
}

// 2) 专属特效注册表与命中颜色齐全
const specialBlock = fieldSrc.slice(fieldSrc.indexOf('const special={'), fieldSrc.indexOf('function effect('));
const defined = [...specialBlock.matchAll(/^ {4}([a-zA-Z_]+)\(e,t,size,x,y,r,left,q,a,color\)\s*\{/gm)].map(m => m[1]);
assert.deepEqual(defined.slice().sort(), SPECIAL.slice().sort(), '专属特效注册表应完整');
for (const name of ['foAegis', 'foChant', 'jinBao', 'shaPillar']) assert.ok(!fieldSrc.includes(name), 'field.js 不应再有 ' + name + ' 定义与颜色');
const colorsBlock = fieldSrc.slice(fieldSrc.indexOf('const colors={'), fieldSrc.indexOf('};', fieldSrc.indexOf('const colors={')));
for (const type of SPECIAL) assert.ok(new RegExp('\\b' + type + ':0x').test(colorsBlock), '缺少特效命中色 ' + type);
// 战斗端所有 effect('...') 调用端都应有渲染实现
const called = [...new Set([...battleSrc.matchAll(/effect\('([a-zA-Z0-9_]+)'/g)].map(m => m[1]))];
for (const type of called) {
  assert.ok(SPECIAL.includes(type) || LEGACY.includes(type), 'battle.js 触发了未实现的特效 ' + type);
}
for (const type of ['foBoost','foRevive','foHit']) assert.ok(called.includes(type));
for (const type of ['foHeal','foGuard','foPudu','jindou','wukong_combo','watersplash','tianhe','jiuchi','sandBlock','sandBurst','mingBurst','reflectHit']) {
  assert.ok(!called.includes(type), '不得重复触发旧版大范围特效 ' + type);
}
const splashArg = /splash\(([^;]*)\)/.exec(battleSrc);
assert.ok(splashArg, 'battle.js 应保留 splash 通用溅射');
assert.match(fieldSrc, /const dur=e\.life\|\|e\.time\|\|\.6/, 'effect 应优先使用 e.life 计算进度');
assert.match(battleSrc, /effect\(type,u,r,time=\.45,extra\)/, 'battle.effect 应支持 extra 扩展字段');

// 3) 画布桩：真实执行 field.mount → paint()，校验图集尺寸与所有 blit 帧
const counter = { draw: 0, text: 0 };
function makeCtx() {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '',
    textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: '',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    clearRect() {}, beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {},
    closePath() {}, arc() {}, ellipse() {}, bezierCurveTo() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {},
    drawImage() { counter.draw++; },
    fillText() { counter.text++; }, strokeText() { counter.text++; },
    measureText() { return { width: 10 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
}
function makeCanvas() {
  return { width: 0, height: 0, style: {}, getContext() { return makeCtx(); }, remove() {} };
}
class FakePath2D {
  moveTo() {} lineTo() {} closePath() {} arc() {} ellipse() {} rect() {}
  bezierCurveTo() {} quadraticCurveTo() {}
}
global.window = global;
global.document = { createElement: () => makeCanvas() };
global.Path2D = FakePath2D;
global.XY = {};
// 方案 B：浏览器加载序 glyphs.js < field3d.js < field.js（field.js 的 glyph() 调 XY.Glyph.fieldPath）
vm.runInThisContext(glyphsSrc, { filename: 'demo/js/glyphs.js' });
// 无 THREE 时加载 field3d.js 应安全降级为空实现，让 field.js 继续走 2D 图集
vm.runInThisContext(field3dSrc, { filename: 'demo/js/field3d.js' });
assert.equal(XY.Field3D.enabled(), false, '无 THREE 时 3D 应自动关闭');
assert.equal(XY.Field3D.mount({ appendChild() {} }), false, '无 THREE 时 mount 应返回 false');
XY.Field3D.draw({}, [], 10); XY.Field3D.resize(100, 100, 1); XY.Field3D.stop();
assert.equal(XY.Field3D.info(), null, '无 THREE 时 info 应为空');
// 仅在 Canvas blit 通过透明度、尺寸与上下文检查后记录帧，保留重复绘制。
const blits = XY.testBlits = [];
vm.runInThisContext(fieldSrc.replace('if (!g) return;', '$& XY.testBlits.push(key);')
  .replace('let runnerView=null;', 'XY.testCast = castLayer; XY.testShake = castShake; let runnerView=null;'), { filename: 'demo/js/field.js' });
const caster = {ring:{}, lead:{id:'tang', attackUntil:3, hitUntil:3, cd:[5]}};
assert.equal(XY.testShake(caster,1),0);
caster.ring.castPulse={hero:'tang',at:1};
assert.ok(XY.testShake(caster,1.05)>0);
for (let frame=6;frame<=300;frame++) assert.equal(XY.testShake(caster,1+frame/60),0);
caster.lead={id:'sha'};
assert.equal(XY.testShake(caster,1.05),0);
function drawSolo(label) {
  blits.length = 0;
  counter.draw = 0;
  XY.Field.draw(scene);
  const heroes = blits.filter(k => /^(tang|wukong|bajie|sha)\d+$/.test(k)).map(k => k.replace(/\d+$/, ''));
  const lead = scene.lead?.hp > 0 ? scene.lead : scene.team.find(u => u.hp > 0);
  assert.deepEqual(heroes, lead ? [lead.id] : [], label + ' 应只绘制主控或首名存活队员一次');
  assert.deepEqual(blits.filter(k => k === 'foHead' || k === 'mingwang'), [], label + ' 不应绘制人物特效');
  return counter.draw;
}

const host = { clientWidth: 375, clientHeight: 667, appendChild() {} };
const ally = (id, x, y) => ({ id, kind: id, hp: 100, max: 100, stats: { interval: 1 }, x, y });
const scene = {
  t: 2, form: '锋矢', formCd: 0,
  team: [ally('tang', 22, 60), ally('wukong', 20, 42), ally('bajie', 30, 72), ally('sha', 22, 54)],
  foes: [{ kind: 'normal', hp: 50, max: 50, x: 80, y: 48 }],
  effects: []
};
for (const id of ['ganlu','hushen','pudu','jindou','chongxiao','dasheng','tianpeng','xingyu','jiuchi','liusha','hengsao','juanlian']) {
  const c=makeCtx(), state={team:scene.team, ring:{casts:{[id]:{at:0,shot:1}}}};
  let depth=0, painted=0, radius;
  c.save=()=>depth++;
  c.restore=()=>{ assert.ok(depth>0); depth--; };
  c.arc=(x,y,r)=>{ if(!radius) { assert.deepEqual([x,y],[0,0]); radius=r; } };
  c.clip=()=>{ assert.equal(depth,1); assert.ok(radius>0 && radius<=.9*60); };
  c.fill=c.stroke=c.fillRect=()=>{ assert.ok(depth>0); painted++; };
  XY.testCast(c,state,.25,60,.8);
  assert.equal(depth,0,id+' 恢复画布');
  assert.ok(painted>0,id+' 施法应可见');
  painted=0;
  XY.testCast(c,state,7,60,.8);
  assert.equal(painted,0,id+' 到期后消失');
}
XY.Field.mount(host, scene);
const info = XY.Field.info();
assert.equal(info.count, 90, '图集应为 90 帧（原 66 + 新 24）');
assert.equal(info.cols, 10);
assert.equal(info.rows, 9);
assert.equal(info.width, 1920);
assert.equal(info.height, 1728);
assert.ok(info.width <= 2048 && info.height <= 2048, '图集尺寸需在 2048 内');
// scene 无 ringC/ringR、未加载 data.js（XY.foeR 回退本地 3.6）：ring 为 null、view/foeRings 契约成立
assert.deepEqual(info.view, { w: 375, h: 667 }, 'info().view 应为容器逻辑尺寸');
assert.equal(info.ring, null, 'scene 无 ringC/ringR 时 info().ring 应为 null');
assert.equal(info.foeRings.length, 1, 'foeRings 应含 1 只非 fake 怪');
assert.equal(info.foeRings[0].x, 300, 'foeRings.x 应为像素坐标 80*375/100');
assert.ok(Math.abs(info.foeRings[0].y - 320.16) <= 1e-9, 'foeRings.y 应为像素坐标 48*667/100');
assert.ok(Math.abs(info.foeRings[0].r - 13.5) <= 1e-9, '无 data.js 时 foeR 回退 3.6 → r=3.6*375/100');
// B5｜无 ring 稳定值（该沙盒缺 State/BALANCE/Settings/navigator/matchMedia/armory → 「缺依赖不崩」最小复现证据）
assert.ok(info.blades, 'info().blades 契约应始终存在（无 ring 时为 idle 值）');
assert.equal(info.blades.enabled, false, '无 ringC/ringR 时 blades.enabled 应为 false');
assert.equal(info.blades.reduced, false, '无 matchMedia 时 blades.reduced 应回退 false');
assert.deepEqual(info.blades.wheel, null, '无 ring 时 blades.wheel 应为 null');
assert.equal(info.blades.blits, 0, '无 ring 时刀族 blitB 实发应为 0');
assert.equal(info.blades.spikes, 0, '无 ring 时 blades.spikes 应为 0');
assert.equal(info.blades.exits, 0, '无 ring 时 blades.exits 应为 0');
assert.equal(info.blades.level, 1, '缺 XY.State 时 blades.level 应回退 1');
assert.equal(info.blades.tier, 1, 'level=1 → tier=1');
assert.equal(info.blades.count, 4, 'tier1 基线刀数 4（无 ring 不加本命刀）');
assert.equal(info.blades.max, 14, 'blades.max 应恒为 14');
assert.equal(info.blades.heroes.length, 4, 'blades.heroes 应为固定 4 项');
assert.ok(info.blades.heroes.every(h => h.orbRpx === 0 && h.buff === null), '无 ring 时 heroes 每项 orbRpx=0 且 buff=null');
// 视觉居中（无 ringC/ringR，不 push）：foeViews 1 项，x=自身碰撞圆心 300、y=gy−d*lift、
// d=min(size*factor, FOE_D_K*rpx=24.3)，r=r2d∈[(K2D.normal+0.15)*d, 0.9*d] 且 ≤1.62*rpx
const fv = info.foeViews;
assert.ok(Array.isArray(fv), 'info().foeViews 应为数组');
assert.equal(fv.length, 1, 'foeViews 应含 1 只可见非友军单位');
assert.deepEqual(Object.keys(fv[0]).sort(), ['fake', 'kind', 'r', 'seq', 'x', 'y'], 'foeViews 项应为 {seq,kind,fake,x,y,r}');
assert.equal(fv[0].seq, info.foeRings[0].seq, 'foeViews.seq 应与 foeRings 同源');
assert.equal(fv[0].kind, 'normal', 'foeViews.kind 应为 normal');
assert.equal(fv[0].fake, false, 'foeViews.fake 应为 false');
assert.equal(fv[0].x, 300, '无环时 foeViews.x 应为自身碰撞圆中心 300（vx=p.gx，不外推）');
const dEff = Math.min(375 * .207, 667 * .154, 127) * Math.min(.76, 3.8 / Math.sqrt(1));
assert.ok(Math.abs(dEff - 58.995) <= 1e-9, `size*scale 应 58.995（实际 ${dEff}）`);
const rpxEff = 3.6 * 375 / 100;
assert.ok(Math.abs(rpxEff - 13.5) <= 1e-9, `rpx 应 13.5（实际 ${rpxEff}）`);
const dVis = Math.min(dEff, 1.8 * rpxEff);
assert.ok(Math.abs(dVis - 24.3) <= 1e-9, `视觉身高 d 应 = min(58.995, FOE_D_K*rpx=24.3) = 24.3（实际 ${dVis}）`);
assert.ok(Number.isFinite(fv[0].y) && Math.abs(fv[0].y - 320.16) <= 0.03 * dVis + 1e-9, `foeViews.y 应≈320.16（|Δ|≤0.03*d=${0.03 * dVis}）`);
assert.ok(fv[0].r >= 0.59 * dVis - 1e-9, `foeViews.r=${fv[0].r} 应 ≥ (K2D.normal+0.15)*d = 0.59d=${0.59 * dVis}`);
assert.ok(fv[0].r <= 0.9 * dVis + 1e-9, `foeViews.r=${fv[0].r} 应 ≤ 0.9d=${0.9 * dVis}`);
assert.ok(fv[0].r <= 1.62 * rpxEff + 1e-9, `foeViews.r=${fv[0].r} 应 ≤ 1.62*rpx=${1.62 * rpxEff}`);
const keys = new Set(info.keys);
for (const [k, pose] of [['tang', 0], ['wukong', 2], ['sha', 1], ['normal', 0], ['boss', 2], ['scroll', 2]]) {
  assert.ok(keys.has(k + pose), '角色帧缺 ' + k + pose);
}
for (const k of NEW_STAMPS) assert.ok(keys.has(k), '缺少新特效帧 ' + k);
for (const k of LEGACY) assert.ok(keys.has(k), '缺少旧特效帧 ' + k);
for (const k of ['dash', 'buddha', 'jingu', 'wukong2', 'fo', 'glyphDing']) assert.ok(keys.has(k), '图集末段帧被裁切：' + k);
// 所有字面量 blit/blitB 帧必须存在于图集（B3：覆盖面扩大到刀族预算发射器）
const literal = [...new Set([...fieldSrc.matchAll(/blitB?\('([a-zA-Z0-9]+)'/g)].map(m => m[1]))];
assert.ok(literal.length >= 25);
for (const k of literal) assert.ok(keys.has(k), 'blit/blitB 引用了未定义帧 ' + k);
// 两次绘制一致（确定性）：同一 scene 重绘，drawImage 次数/排序/外切信息完全一致
counter.draw = 0; XY.Field.draw(scene);
const draw1 = counter.draw;
const order1 = JSON.stringify(XY.Field.info().order);
const rings1 = JSON.stringify(XY.Field.info().foeRings);
const views1 = JSON.stringify(XY.Field.info().foeViews);
const blades1 = JSON.stringify(XY.Field.info().blades);
counter.draw = 0; XY.Field.draw(scene);
assert.equal(counter.draw, draw1, '两次绘制应产生相同 drawImage 次数');
assert.equal(JSON.stringify(XY.Field.info().order), order1, '两次绘制排序应一致');
assert.equal(JSON.stringify(XY.Field.info().foeRings), rings1, '两次绘制外切信息应一致');
assert.equal(JSON.stringify(XY.Field.info().foeViews), views1, '两次绘制视觉居中信息应一致');
assert.equal(JSON.stringify(XY.Field.info().blades), blades1, '两次绘制 blades 契约应逐字节一致');

drawSolo('无 lead');
scene.lead = {};
drawSolo('失效 lead');
scene.lead = scene.team[0];
scene.lead.hp = 0;
drawSolo('阵亡 lead');
scene.team.forEach(u => { u.hp = 0; });
drawSolo('全员阵亡');
scene.team.forEach(u => { u.hp = 100; });
scene.lead = scene.team[2];

// 4) 逐特效渲染：每个特效在其生命周期内都应真实产出 drawImage
const variants = [
  ['foHeal'], ['foGuard'], ['foBoost'], ['foRevive'], ['foPudu'], ['foHit'],
  ['wukong_hit', {}], ['wukong_hit', { sweep: true, dir: 1 }],
  ['jindou', { fx: 10, fy: 20, tx: 80, ty: 40, mode: 'launch', dir: 1 }],
  ['jindou', { fx: 10, fy: 20, tx: 80, ty: 40, mode: 'land', dir: 1 }],
  ['wukong_combo', { hit: 0, dir: 1 }], ['wukong_combo', { hit: 1, dir: 1 }],
  ['wukong_combo', { hit: 2, dir: -1 }], ['wukong_combo', { hit: 3, fin: true, dir: 1 }],
  ['watersplash'], ['tianhe'],
  ['jiuchi', { shot: 0, star: true }], ['jiuchi', { shot: 2, star: false }], ['jiuchi', { shot: 4, star: true }],
  ['staffHit', { dir: 1 }], ['sandBlock'], ['sandBurst'], ['mingBurst'], ['reflectHit', { dir: 1 }],
  ...LEGACY.map(type => [type])
];
for (const [type, extra] of variants) {
  for (const t of [2, 2.35, 2.78]) {
    scene.t = t;
    scene.team.forEach(u => Object.assign(u, { combo: 0, tauntUntil: 0, reflectUntil: 0, attackUntil: 0, hitUntil: 0 }));
    scene.effects = [{ type, x: 60, y: 45, r: 18, t0: 2, life: 0.8, until: 2.8, ...(extra || {}) }];
    drawSolo(`${type} t=${t}`);
    assert.ok(counter.draw > 6, `${type} 在 t=${t} 应产出特效绘制`);
  }
}

// 5) 持续状态层：流沙壁垒沙环、不动明王金钟/定字、悟空连招与武器切换（不额外绘制人物）
scene.t = 2.5;
scene.effects = [];
scene.team.forEach(u => Object.assign(u, { combo: 0, tauntUntil: 0, reflectUntil: 0, attackUntil: 0, hitUntil: 0 }));
const leads = [scene.team[0], scene.team[1], scene.team[3]];
function drawLead(lead) {
  scene.lead = lead;
  return drawSolo(lead.id + ' 持续状态');
}
const baseDraw = leads.map(drawLead);
scene.team[0].reflectUntil = 8;
scene.team[3].tauntUntil = 6; // 持续 4 秒，t=2.5 时沙环已进入可见期
scene.team[1].combo = 2;
scene.team[1].attackUntil = 3;
scene.team[3].attackUntil = 3;
scene.team[0].hitUntil = 3;
const extra = leads.map((lead, i) => drawLead(lead) - baseDraw[i]);
assert.ok(extra.every(n => n > 0), `各主控持续状态应增加绘制量：${extra}`);
assert.ok(extra.reduce((sum, n) => sum + n, 0) > 20, '三名主控的持续状态应显著增加绘制量');
// 残血/阵亡不报错
scene.team[2].hp = 0;
XY.Field.draw(scene);
XY.Field.stop();
assert.equal(XY.Field.info(), null, 'stop 后应清空图集信息');

console.log('通过技能特效回归：90 帧图集无裁切，24 新帧 + 17 专属特效 + 7 旧特效全部可绘制；字面量 blit/blitB 帧 ' + literal.length + ' 个均在图集；无 ring 时 blades 稳定值（enabled=false/wheel=null/blits=0/heroes 4 项 orbRpx=0 buff=null）；info().foeRings/view/ring/foeViews/blades 契约（视觉居中 + FOE_D_K=1.8，r∈[0.59d,0.9d] 且 ≤1.62*rpx）与两次绘制逐字节一致；field.js 零音频调用');
