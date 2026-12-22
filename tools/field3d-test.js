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
assert.ok(field3dSrc.includes('getError'), 'info().glError 应读取 WebGL getError()');
assert.ok(field3dSrc.includes('perfNow'), 'field3d.js 应使用 perfNow 计时 frameMs');
assert.match(field3dSrc, /!active\s*\)\s*return null/, 'info() 非 active 时应返回 null');
assert.ok(field3dSrc.includes('pixelWidth: canvas ? canvas.width : 0'), 'pixelWidth 应读取 canvas.width');
assert.ok(field3dSrc.includes('pixelHeight: canvas ? canvas.height : 0'), 'pixelHeight 应读取 canvas.height');
// 单位逻辑点统一走 gx/gy（碰撞圆圆心），旧字段 cx/foot 保留回退
assert.match(field3dSrc, /p\.gx\s*\?\?\s*p\.cx/, 'field3d.js 应取 p.gx ?? p.cx 作为单位横坐标');
assert.match(field3dSrc, /p\.gy\s*\?\?\s*p\.foot/, 'field3d.js 应取 p.gy ?? p.foot 作为单位纵坐标');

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
for (const fn of ['enabled', 'mount', 'resize', 'draw', 'stop', 'info']) {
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
// 假 unit 无 gx/gy（旧字段 cx/foot 回退）仍安全
assert.doesNotThrow(() => F.draw({ t: 0 }, [{ u: 'u1', cx: 1, foot: 2, d: 3, dir: 1, kind: 'normal' }], 10), '无 THREE 时 draw 带无 gx/gy 单位应安全');
assert.doesNotThrow(() => F.resize(100, 100, 1), '无 THREE 时 resize 应安全');
assert.doesNotThrow(() => F.resize(0, 0, 2), '无 THREE 时 resize 零尺寸应安全');
assert.doesNotThrow(() => F.stop(), '无 THREE 时 stop 应安全');
assert.equal(F.info(), null, '无 THREE 时 stop 后 info 仍应为 null');

console.log('通过 3D 表现层静态与回退契约：three 离线包存在、无 Math.random、r187 特性关键字齐全、info() 全字段、gx/gy 坐标回退、index 顺序正确、无 THREE 全接口安全降级');
