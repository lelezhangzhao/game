// 3D 表现层静态契约与无 THREE 回退：three 离线包、源码特性、info() 字段、脚本顺序、降级安全
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const field3dPath = path.join(ROOT, 'demo/js/field3d.js');
const fieldPath = path.join(ROOT, 'demo/js/field.js');
const indexPath = path.join(ROOT, 'demo/index.html');
const threePath = path.join(ROOT, 'demo/vendor/three/three.min.js');
const licensePath = path.join(ROOT, 'demo/vendor/three/LICENSE');
const field3dSrc = fs.readFileSync(field3dPath, 'utf8');
const fieldSrc = fs.readFileSync(fieldPath, 'utf8');
const indexSrc = fs.readFileSync(indexPath, 'utf8');

// 1) 离线 three 文件与源码约束
assert.ok(fs.existsSync(threePath), '缺少离线 Three.js 包 demo/vendor/three/three.min.js');
assert.ok(fs.statSync(threePath).size > 100000, 'three.min.js 体积异常，可能未完整打包');
assert.ok(fs.existsSync(licensePath), '缺少 Three.js LICENSE');
assert.ok(!/Math\.random/.test(field3dSrc), 'field3d.js 不应使用 Math.random（3D 表现需确定性）');
for (const key of ['SkinnedMesh', 'MeshToonMaterial', 'BackSide', 'vertexColors']) {
  assert.ok(field3dSrc.includes(key), 'field3d.js 应使用 ' + key);
}
assert.match(field3dSrc, /className\s*=\s*'bt-3d'/, "field3d.js 应创建 canvas.bt-3d");
assert.ok(field3dSrc.includes('setPixelRatio'), 'field3d.js 应设置 renderer.setPixelRatio(ratio)');
assert.ok(field3dSrc.includes('setSize'), 'field3d.js 应调用 renderer.setSize(w, h, false)');
assert.ok(field3dSrc.includes('outputColorSpace'), 'field3d.js 应设置 outputColorSpace');

// 2) info() 契约字段：S2 已补齐 ratio/pixelWidth/pixelHeight/calls/triangles/geometries/textures/frameMs/glError
const infoStart = field3dSrc.indexOf('info: () => {');
assert.ok(infoStart >= 0, 'field3d.js 应导出 info()');
const infoBlock = field3dSrc.slice(infoStart, infoStart + 1200);
for (const field of [
  'mode', 'revision', 'units', 'models', 'width', 'height',
  'ratio', 'pixelWidth', 'pixelHeight', 'calls', 'triangles',
  'geometries', 'textures', 'frameMs', 'glError'
]) {
  assert.ok(new RegExp('\\b' + field + '\\s*[,:]').test(infoBlock), 'info() 应返回字段 ' + field);
}
assert.ok(!/\bplan\s*:/.test(infoBlock), 'info() 1200 窗内不应出现 plan:（plan/views 在 info: 之前的 return 顶层）');
assert.ok(!/\bviews\s*:/.test(infoBlock), 'info() 1200 窗内不应出现 views:');
assert.ok(field3dSrc.includes('getError'), 'info().glError 应读取 WebGL getError()');
assert.ok(field3dSrc.includes('perfNow'), 'field3d.js 应使用 perfNow 计时 frameMs');
assert.match(field3dSrc, /!active\s*\)\s*return null/, 'info() 非 active 时应返回 null');
assert.ok(field3dSrc.includes('pixelWidth: canvas ? canvas.width : 0'), 'pixelWidth 应读取 canvas.width');
assert.ok(field3dSrc.includes('pixelHeight: canvas ? canvas.height : 0'), 'pixelHeight 应读取 canvas.height');
// 视觉居中（v0.4.31）：脚点锚点 ax/ay 优先（旧 gx/gy → cx/foot 保留回退）；无 RING_VIS/SAFE3D 径向外推残留
assert.match(field3dSrc, /p\.ax\s*\?\?\s*p\.gx\s*\?\?\s*p\.cx/, 'field3d.js 应取 p.ax ?? p.gx ?? p.cx 作为单位横坐标');
assert.match(field3dSrc, /p\.ay\s*\?\?\s*p\.gy\s*\?\?\s*p\.foot/, 'field3d.js 应取 p.ay ?? p.gy ?? p.foot 作为单位纵坐标');
for (const gone of ['RING_VIS', 'SAFE3D', 'SEQ_DIR', 'seqAngle']) {
  assert.ok(!field3dSrc.includes(gone), 'field3d.js 不应残留旧外推符号 ' + gone);
  assert.ok(!fieldSrc.includes(gone), 'field.js 不应残留旧外推符号 ' + gone);
}
assert.ok(!/\bRvis\b/.test(field3dSrc), 'field3d.js 不应残留 Rvis 径向外推');
// v0.4.37 figurines 造型层：贴圈适配由定值内边距（PAD_T/PAD_B/PAD_H/UNKNOWN3D）改为 Cast3D hull 量测 + 蒙皮信息（boneInverses/skinIndex）
for (const key of ['BOB', 'boneInverses', 'skinIndex', 'rayToWorld', 'frameAt', 'hoverOf', 'boundsOf', 'measure', 'plan', 'views', 'hull']) {
  assert.ok(field3dSrc.includes(key), 'field3d.js 应含视觉/3D 标识 ' + key);
}
for (const gone of ['PAD_T', 'PAD_B', 'PAD_H', 'UNKNOWN3D']) {
  assert.ok(!field3dSrc.includes(gone), 'field3d.js 不应残留定值内边距标识 ' + gone);
  assert.ok(!fieldSrc.includes(gone), 'field.js 不应残留定值内边距标识 ' + gone);
}
// plan()：首循环写 p.ax=gx??cx、p.ay=foot??ay；非友军非 scroll 单位锚点 A=(gx,foot) 单次 measure，无多轮外推
const planStart = field3dSrc.indexOf('function plan(units, s)');
assert.ok(planStart >= 0, 'field3d.js 应定义 plan(units, s)');
const planEnd = field3dSrc.indexOf('function views()', planStart);
assert.ok(planEnd > planStart, '应能定位 plan() 块');
const planBlock3d = field3dSrc.slice(planStart, planEnd);
assert.equal((planBlock3d.match(/measure\(/g) || []).length, 1, 'plan() 应仅单次 measure（无多轮迭代外推）');
assert.ok(!/for\s*\([^)]*round|while\s*\(|RING_VIS|SAFE3D|Cx\b|Rvis|seqAngle/.test(planBlock3d), 'plan() 不应含多轮外推/旧外推常量');
assert.match(field3dSrc, /p\.ax\s*=\s*p\.gx\s*\?\?\s*p\.cx\s*;\s*p\.ay\s*=\s*p\.foot\s*\?\?\s*p\.ay/, 'plan() 首循环应写 p.ax=p.gx??p.cx、p.ay=p.foot??p.ay');
assert.ok(/A\.x\s*=\s*p\.gx\s*;\s*A\.y\s*=\s*p\.foot/.test(planBlock3d), 'plan() 锚点应为 A.x=p.gx、A.y=p.foot（居中于自身碰撞圆）');
assert.ok(/p\.ax\s*=\s*A\.x\s*;\s*p\.ay\s*=\s*A\.y/.test(planBlock3d), 'plan() 应回写 p.ax=A.x、p.ay=A.y');
assert.ok(/p\.ally\s*\|\|\s*p\.u\.kind\s*===\s*'scroll'/.test(planBlock3d), 'plan() 应跳过友军与 scroll');
assert.ok(/rec\.x\s*=\s*m\.mx/.test(planBlock3d) && /rec\.y\s*=\s*m\.my/.test(planBlock3d) && /rec\.r\s*=\s*m\.r/.test(planBlock3d), 'rec 应写 measure 外廓 x/y/r');
// views() 直接返回 lastPlan；planRec 字段与 field.js 投影为 2D foeViews 的契约一致
assert.match(field3dSrc, /function views\(\)\s*\{\s*return lastPlan \|\| \[\];\s*\}/, 'views() 应直接返回 lastPlan（与 2D foeViews 同帧契约）');
assert.match(field3dSrc, /rec = \{\s*seq: 0, kind: '', fake: false, x: 0, y: 0, r: 0, minX:/, 'planRec 应含 seq/kind/fake/x/y/r 契约字段');
assert.ok(fieldSrc.includes('lastViews = recs.map(({seq,kind,fake,x,y,r})=>({seq,kind,fake,x,y,r}))'), 'field.js 应把 Field3D.views() 投影为 2D foeViews 同字段契约');
assert.match(field3dSrc, /return\s*\{[\s\S]{0,160}plan\s*,\s*views[\s\S]{0,30}info:\s*\(\)\s*=>/, 'Field3D return 应含 plan, views 且位于 info: 之前');
assert.ok(field3dSrc.includes('{enabled:()=>false,mount:()=>false,resize(){},draw(){},stop(){},plan:()=>false,views:()=>[],info:()=>null}'), '无 THREE stub 应含 plan:()=>false,views:()=>[]');
assert.ok(!/XY\.Field(?!3D)/.test(field3dSrc), 'field3d.js 不应反向引用 XY.Field（仅导出 XY.Field3D）');

// 3) index 加载顺序：three -> field3d -> field（field.js 依赖 XY.Field3D）
const iThree = indexSrc.indexOf('vendor/three/three.min.js');
const i3d = indexSrc.indexOf('js/field3d.js');
const iField = indexSrc.indexOf('js/field.js');
assert.ok(iThree >= 0, 'index.html 应加载 vendor/three/three.min.js');
assert.ok(i3d >= 0, 'index.html 应加载 js/field3d.js');
assert.ok(iThree < i3d, 'index 应先加载 three 再加载 field3d');
assert.ok(i3d < iField, 'index 应先加载 field3d 再加载 field');
for (const call of ['XY.Field3D.enabled()', 'XY.Field3D.mount(host)', 'XY.Field3D.draw(s,units,size)', 'XY.Field3D.stop()']) {
  assert.ok(fieldSrc.includes(call), 'field.js 应接入 ' + call);
}
// 同帧数据流顺序：planVisuals → Field3D.plan → Field3D.views → Field3D.draw（逐字字面量）
const vPlanVisuals = fieldSrc.indexOf('planVisuals(');
const vPlan3d = fieldSrc.indexOf('XY.Field3D.plan(units,s)');
const vViews = fieldSrc.indexOf('XY.Field3D.views()');
const vDraw = fieldSrc.indexOf('XY.Field3D.draw(s,units,size)');
assert.ok(vPlanVisuals >= 0 && vPlan3d >= 0 && vViews >= 0 && vDraw >= 0, 'field.js 应含 planVisuals( / XY.Field3D.plan(units,s) / XY.Field3D.views() / XY.Field3D.draw(s,units,size)');
assert.ok(vPlanVisuals < vPlan3d, 'field.js 应先 planVisuals( 再 XY.Field3D.plan(units,s)');
assert.ok(vPlan3d < vViews, 'field.js 应先 XY.Field3D.plan(units,s) 再 XY.Field3D.views()');
assert.ok(vViews < vDraw, 'field.js 应先 XY.Field3D.views() 再 XY.Field3D.draw(s,units,size)');

// 4) 无 THREE 回退：加载 field3d.js 后全部接口安全且 enabled/mount 为 false、info 为 null
global.window = global;
global.XY = {};
delete global.THREE;
global.document = {
  createElement: () => ({
    getContext: () => null,
    style: {},
    classList: { add() {} },
    remove() {},
  }),
};
global.navigator = { webdriver: true, userAgent: 'field3d-test' };
vm.runInThisContext(field3dSrc, { filename: 'demo/js/field3d.js' });

const F = XY.Field3D;
assert.ok(F && typeof F === 'object', '应导出 XY.Field3D');
for (const fn of ['enabled', 'mount', 'resize', 'draw', 'stop', 'info', 'plan', 'views']) {
  assert.equal(typeof F[fn], 'function', 'XY.Field3D.' + fn + ' 应为函数');
}
assert.equal(F.enabled(), false, '无 THREE 时默认 enabled() 应为 false');
window.__xyForce3d = true;
assert.equal(F.enabled(), false, '无 THREE 时强制 3D 也应降级为 false');
window.__xyForce3d = false;
assert.equal(F.enabled(), false, '无 THREE 时关闭开关仍为 false');
delete window.__xyForce3d;

const appended = [];
assert.equal(F.mount({ appendChild: el => appended.push(el), clientWidth: 390, clientHeight: 844 }), false, '无 THREE 时 mount 应返回 false');
assert.equal(appended.length, 0, '无 THREE 时 mount 不应挂载任何节点');
assert.equal(F.info(), null, '无 THREE 时 info() 应为 null');
assert.doesNotThrow(() => F.draw({}, [], 10), '无 THREE 时 draw 应安全');
assert.equal(F.plan([], {}), false, '无 THREE 时 plan 应返回 false');
assert.deepEqual(F.views(), [], '无 THREE 时 views 应返回 []');
// 假 unit 无 gx/gy（旧字段 cx/foot 回退）仍安全
assert.doesNotThrow(() => F.draw({ t: 0 }, [{ u: 'u1', cx: 1, foot: 2, d: 3, dir: 1, kind: 'normal' }], 10), '无 THREE 时 draw 带无 gx/gy 单位应安全');
assert.doesNotThrow(() => F.resize(100, 100, 1), '无 THREE 时 resize 应安全');
assert.doesNotThrow(() => F.resize(0, 0, 2), '无 THREE 时 resize 零尺寸应安全');
assert.doesNotThrow(() => F.stop(), '无 THREE 时 stop 应安全');
assert.equal(F.info(), null, '无 THREE 时 stop 后 info 仍应为 null');

console.log('通过 3D 表现层静态与回退契约：three 离线包存在、无 Math.random、r187 特性关键字齐全、info() 全字段、p.ax/p.ay 脚点锚点回退、无 RING_VIS/SAFE3D 外推残留、plan() 锚点 A=(gx,foot) 单次 measure、views()=lastPlan 与 2D foeViews 契约一致、return plan/views 在 info 前、无 XY.Field 反向引用、field.js 同帧数据流顺序、index 顺序正确、无 THREE 全接口安全降级（plan/views 安全）');
