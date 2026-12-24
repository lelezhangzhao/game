/* 实时 WebGL2 低模 3D 角色层（方案 B）。
   Three.js r187 离线 IIFE + 程序化低模骨骼角色（15 骨 SkinnedMesh，共享骨架/顶点色）。
   由 field.js 在可用时挂载，叠加在 Canvas2D 地面层与特效/血条层之间；不可用时自动回退 2D 图集。
   开关：?field3d=1 强制（仍需 WebGL2），?field3d=0 关闭；默认在软件渲染/SwiftShader/自动化环境下降级。 */
XY.Field3D = (function () {
  'use strict';
  const T = window.THREE;
  if (!T) return {enabled:()=>false,mount:()=>false,resize(){},draw(){},stop(){},plan:()=>false,views:()=>[],info:()=>null};

  // 与 field.js 的 dyes 调色板保持一致：主色 / 副色 / 肤色或点缀。
  const PAL = {
    tang:['#ef4934','#881d32','#ffce96'], wukong:['#ffad29','#a43016','#c75d24'],
    bajie:['#586691','#312440','#fba09b'], sha:['#26b0af','#193e64','#d77a48'],
    normal:['#b66748','#562235','#9094ab'], armor:['#7798ae','#24233d','#7496a4'],
    resist:['#9893ff','#502782','#84e5d1'], assassin:['#af3878','#331944','#575078'],
    ranged:['#93be58','#285244','#e08c44'], flying:['#49ccde','#3d307b','#618bda'],
    healer:['#5ad8a2','#176563','#eab5dd'], summoner:['#bb6edf','#421957','#ffdbb3'],
    hexer:['#a68bf0','#3a2a6b','#e2d7ff'], breaker:['#f08a4b','#5a2a26','#ffe2c4'],
    elite:['#ed513d','#5f193b','#b93a44'], boss:['#bb2154','#361243','#78254b'],
    bone:['#ede2ff','#663485','#fff4db'], scroll:['#ffbb53','#9e3624','#fff1bc']
  };
  const INK = '#33203a', GOLD = '#ffc75a', LIGHT = '#fff3bb';
  const MODEL_H = 1.85;
  const BOB = 0.018;
  // 15 骨共用 humanoid rig（与方案 B 的 ≤22 骨约束一致）。
  const BONE_DEFS = [
    ['root', null, 0, 0, 0],
    ['hip', 'root', 0, 0.86, 0],
    ['spine', 'hip', 0, 0.30, 0],
    ['head', 'spine', 0, 0.34, 0],
    ['armL', 'spine', -0.32, 0.22, 0],
    ['foreL', 'armL', 0, -0.30, 0],
    ['armR', 'spine', 0.32, 0.22, 0],
    ['foreR', 'armR', 0, -0.30, 0],
    ['weapon', 'foreR', 0, -0.26, 0],
    ['legL', 'hip', -0.15, -0.04, 0],
    ['shinL', 'legL', 0, -0.40, 0],
    ['legR', 'hip', 0.15, -0.04, 0],
    ['shinR', 'legR', 0, -0.40, 0],
    ['wingL', 'spine', -0.10, 0.26, -0.14],
    ['wingR', 'spine', 0.10, 0.26, -0.14]
  ];
  const BONE_INDEX = {};
  BONE_DEFS.forEach((d, i) => { BONE_INDEX[d[0]] = i; });
  const ANIM = ['hip','spine','head','armL','foreL','armR','foreR','weapon','legL','shinL','legR','shinR','wingL','wingR'];

  let canvas, renderer, scene, camera, host, width = 0, height = 0, ratio = 1;
  let gradient, outlineMat, probed = null, active = false, serial = 0;
  const models = new Map(), pools = new Map(), actors = new Map();
  const bounds = new Map(), planPool = [];
  let lastPlan = [], planN = 0;
  let raycaster, tmp = {}, frameMs = 0;

  function perfNow() {
    try { return (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : 0; } catch (_) { return 0; }
  }

  function probeGL() {
    if (probed) return probed;
    const res = { webgl2: false, software: false, renderer: '' };
    try {
      const c = document.createElement('canvas'), gl = c.getContext('webgl2');
      if (gl) {
        res.webgl2 = true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        res.renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || ''));
        res.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(res.renderer);
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (_) {}
    probed = res;
    return res;
  }
  function urlParam() {
    try { return new URLSearchParams(window.location.search).get('field3d'); } catch (_) { return null; }
  }
  function enabled() {
    if (window.__xyForce3d === true) return probeGL().webgl2;
    if (window.__xyForce3d === false) return false;
    const p = urlParam();
    if (p === '0') return false;
    if (p === '1') return probeGL().webgl2;
    const g = probeGL();
    if (!g.webgl2 || g.software) return false;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return false;
    return true;
  }

  // ---------- 低模几何与调色 ----------
  const gc = new Map();
  function cached(key, make) {
    let g = gc.get(key);
    if (!g) { g = make(); gc.set(key, g); }
    return g;
  }
  const unitBox = () => cached('box', () => new T.BoxGeometry(1, 1, 1));
  const unitIco = () => cached('ico1', () => new T.IcosahedronGeometry(1, 1));
  const unitBlob = () => cached('ico0', () => new T.IcosahedronGeometry(1, 0));
  const unitCyl = () => cached('cyl', () => new T.CylinderGeometry(1, 1, 1, 7));
  const unitCyl6 = () => cached('cyl6', () => new T.CylinderGeometry(1, 1, 1, 6));
  const unitCone = () => cached('cone', () => new T.ConeGeometry(1, 1, 6));
  const unitTorus = (tube, arc) => cached('tor' + tube + ':' + arc, () => new T.TorusGeometry(1, tube, 4, 10, arc));

  function buildParts(kind) {
    const pal = PAL[kind] || PAL.normal;
    const A = pal[0], B = pal[1], S = pal[2];
    const parts = [];
    const _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
    function add(g, col, bone, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
      _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
      parts.push({ g, col, bone: BONE_INDEX[bone] || 0, matrix: new T.Matrix4().compose(_p, _q, _s) });
    }
    const box = (c, b, x, y, z, w, h, d, rx, ry, rz) => add(unitBox(), c, b, x, y, z, w, h, d, rx, ry, rz);
    const ball = (c, b, x, y, z, r, sx = 1, sy = 1, sz = 1, rx, ry, rz) => add(unitIco(), c, b, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz);
    const blob = (c, b, x, y, z, r, sx = 1, sy = 1, sz = 1, rx, ry, rz) => add(unitBlob(), c, b, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz);
    const limb = (c, b, x, y, z, r, h, rx, ry, rz) => add(unitCyl(), c, b, x, y, z, r, h, r, rx, ry, rz);
    const rod = (c, b, x, y, z, r, h, rx, ry, rz) => add(unitCyl6(), c, b, x, y, z, r, h, r, rx, ry, rz);
    const cone = (c, b, x, y, z, r, h, rx = 0, ry = 0, rz = 0) => add(unitCone(), c, b, x, y, z, r, h, r, rx, ry, rz);
    const ring = (c, b, x, y, z, r, tube = 0.1, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2) => add(unitTorus(tube, arc), c, b, x, y, z, r, r, r, rx, ry, rz);

    if (kind === 'scroll') {
      // 经卷：横置卷轴 + 朱漆轴头 + 系带与飘带，整体悬浮。
      rod(LIGHT, 'hip', 0, 0.9, 0, 0.17, 0.95, 0, 0, Math.PI / 2);
      rod(B, 'hip', -0.50, 0.9, 0, 0.19, 0.09, 0, 0, Math.PI / 2);
      rod(B, 'hip', 0.50, 0.9, 0, 0.19, 0.09, 0, 0, Math.PI / 2);
      box(A, 'hip', 0, 0.9, 0, 0.22, 0.39, 0.37);
      box(GOLD, 'hip', 0.12, 0.9, 0.195, 0.09, 0.15, 0.04);
      box(A, 'wingL', -0.36, 0.76, -0.02, 0.08, 0.46, 0.05, 0, 0, 0.32);
      box(A, 'wingR', 0.36, 0.76, -0.02, 0.08, 0.46, 0.05, 0, 0, -0.32);
      return parts;
    }

    const ghost = kind === 'bone', hero = kind === 'tang' || kind === 'wukong' || kind === 'bajie' || kind === 'sha';
    if (kind === 'boss' || kind === 'elite') ring(GOLD, 'head', 0, 1.80, 0, 0.24, 0.12, Math.PI / 2);
    // 躯干/袍摆/四肢
    limb(B, 'hip', 0, 0.70, 0, 0.33, 0.54, 0, 0, 0);
    box(GOLD, 'hip', 0, 0.96, 0, 0.66, 0.09, 0.38);
    box(A, 'spine', 0, 1.22, 0, 0.50, 0.48, 0.32);
    box(B, 'spine', 0, 1.22, 0.155, 0.34, 0.34, 0.06);
    limb(B, 'armL', -0.34, 1.22, 0, 0.075, 0.36);
    limb(B, 'armR', 0.34, 1.22, 0, 0.075, 0.36);
    limb(ghost ? S : B, 'foreL', -0.34, 0.92, 0, 0.065, 0.30);
    limb(ghost ? S : B, 'foreR', 0.34, 0.92, 0, 0.065, 0.30);
    ball(S, 'foreL', -0.34, 0.74, 0, 0.08);
    ball(S, 'foreR', 0.34, 0.74, 0, 0.08);
    limb(B, 'legL', -0.15, 0.64, 0, 0.085, 0.40);
    limb(B, 'legR', 0.15, 0.64, 0, 0.085, 0.40);
    limb(INK, 'shinL', -0.15, 0.26, 0, 0.075, 0.36);
    limb(INK, 'shinR', 0.15, 0.26, 0, 0.075, 0.36);
    box(INK, 'shinL', -0.15, 0.06, 0.05, 0.17, 0.11, 0.28);
    box(INK, 'shinR', 0.15, 0.06, 0.05, 0.17, 0.11, 0.28);

    // 头与眼
    if (!ghost) {
      ball(S, 'head', 0, 1.64, 0, 0.21, 1, 1.02, 0.95);
      box(INK, 'head', -0.085, 1.67, 0.185, 0.045, 0.058, 0.04);
      box(INK, 'head', 0.085, 1.67, 0.185, 0.045, 0.058, 0.04);
    }

    if (kind === 'tang') {
      ring(GOLD, 'head', 0, 1.86, -0.22, 0.30, 0.085);
      ring(GOLD, 'head', 0, 1.73, 0, 0.215, 0.10, Math.PI / 2);
      box(LIGHT, 'spine', 0, 1.10, 0.175, 0.13, 0.52, 0.045, 0, 0, 0.55);
      box(GOLD, 'spine', 0, 1.26, 0.175, 0.13, 0.52, 0.045, 0, 0, 0.55);
      rod(GOLD, 'weapon', 0.42, 1.0, 0.20, 0.032, 1.55);
      ring(GOLD, 'weapon', 0.42, 1.84, 0.20, 0.145, 0.12);
      ring(LIGHT, 'weapon', 0.42, 1.56, 0.20, 0.065, 0.12);
      ring(LIGHT, 'weapon', 0.42, 1.48, 0.20, 0.06, 0.12);
      box(A, 'weapon', 0.42, 0.36, 0.20, 0.075, 0.14, 0.075);
    } else if (kind === 'wukong') {
      ring(GOLD, 'head', 0, 1.74, 0, 0.225, 0.11, Math.PI / 2);
      cone(B, 'head', -0.09, 1.89, 0, 0.07, 0.16, 0, 0, -0.35);
      cone(B, 'head', 0.09, 1.89, 0, 0.07, 0.16, 0, 0, 0.35);
      ball('#ffd296', 'head', 0, 1.57, 0.17, 0.11, 1.05, 0.75, 0.75);
      limb(B, 'hip', 0, 0.78, -0.34, 0.045, 0.32, 0.9);
      limb(B, 'hip', 0, 0.96, -0.55, 0.04, 0.30, -0.6);
      ball(B, 'hip', 0, 1.08, -0.68, 0.06);
      rod('#ed3423', 'weapon', 0.42, 1.02, 0.22, 0.045, 1.74);
      rod(GOLD, 'weapon', 0.42, 0.23, 0.22, 0.058, 0.22);
      rod(GOLD, 'weapon', 0.42, 1.81, 0.22, 0.058, 0.22);
    } else if (kind === 'bajie') {
      ball(A, 'spine', 0, 1.05, 0.08, 0.32, 1.1, 0.95, 1.0);
      ball('#ff848e', 'head', 0, 1.56, 0.20, 0.085, 1, 0.8, 0.8);
      cone(A, 'head', -0.19, 1.82, 0.02, 0.09, 0.20, 0, 0, 0.55);
      cone(A, 'head', 0.19, 1.82, 0.02, 0.09, 0.20, 0, 0, -0.55);
      rod('#6b4a32', 'weapon', 0.42, 0.94, 0.20, 0.035, 1.5);
      box(GOLD, 'weapon', 0.42, 1.66, 0.20, 0.46, 0.10, 0.12);
      for (let i = -2; i <= 2; i++) box(LIGHT, 'weapon', 0.42 + i * 0.10, 1.55, 0.26, 0.045, 0.16, 0.06);
    } else if (kind === 'sha') {
      box(INK, 'head', 0, 1.48, 0.17, 0.28, 0.22, 0.12);
      box('#8f3021', 'spine', 0, 1.38, 0, 0.56, 0.16, 0.36);
      box('#8f3021', 'wingL', -0.12, 1.20, -0.22, 0.22, 0.55, 0.12, 0, 0, -0.12);
      box('#8f3021', 'wingR', 0.12, 1.20, -0.22, 0.22, 0.55, 0.12, 0, 0, 0.12);
      rod(INK, 'weapon', 0.42, 0.95, 0.20, 0.035, 1.5);
      ring(LIGHT, 'weapon', 0.42, 1.72, 0.20, 0.16, 0.14);
      ball(GOLD, 'weapon', 0.42, 1.72, 0.20, 0.07);
    } else if (kind === 'normal') {
      cone(B, 'head', -0.11, 1.85, 0.02, 0.06, 0.20, 0, 0, 0.35);
      cone(B, 'head', 0.11, 1.85, 0.02, 0.06, 0.20, 0, 0, -0.35);
      limb('#6b4a32', 'weapon', 0.40, 0.78, 0.22, 0.055, 0.50, 0, 0, 0);
      limb('#6b4a32', 'weapon', 0.40, 1.08, 0.22, 0.055, 0.50, 0, 0, 0);
      ball('#6b4a32', 'weapon', 0.40, 1.30, 0.22, 0.10);
    } else if (kind === 'armor') {
      ball(B, 'head', 0, 1.73, 0, 0.24, 1, 0.7, 1);
      cone(GOLD, 'head', 0, 1.93, 0, 0.07, 0.22);
      box(GOLD, 'spine', 0, 1.24, 0.17, 0.40, 0.30, 0.07);
      box(B, 'spine', -0.36, 1.42, 0, 0.24, 0.14, 0.30);
      box(B, 'spine', 0.36, 1.42, 0, 0.24, 0.14, 0.30);
      box('#cfe2f2', 'weapon', 0.42, 1.06, 0.20, 0.07, 0.80, 0.03);
      box(GOLD, 'weapon', 0.42, 0.64, 0.20, 0.24, 0.06, 0.07);
      box(INK, 'weapon', 0.42, 0.50, 0.20, 0.06, 0.22, 0.06);
    } else if (kind === 'resist') {
      cone('#84e5d1', 'spine', -0.34, 1.50, 0, 0.10, 0.34, 0, 0, 0.2);
      cone('#84e5d1', 'spine', 0.34, 1.50, 0, 0.10, 0.34, 0, 0, -0.2);
      cone('#84e5d1', 'head', 0, 1.87, 0, 0.10, 0.26);
      rod(INK, 'weapon', 0.42, 0.95, 0.20, 0.03, 1.5);
      blob('#84e5d1', 'weapon', 0.42, 1.80, 0.20, 0.16, 1, 1.35, 1);
    } else if (kind === 'assassin') {
      cone(B, 'head', 0, 1.80, -0.02, 0.28, 0.34);
      box(INK, 'head', 0, 1.56, 0.16, 0.26, 0.14, 0.12);
      box('#d8edff', 'weapon', 0.44, 0.86, 0.30, 0.05, 0.14, 0.48, -0.35);
      box('#d8edff', 'foreL', -0.40, 0.80, 0.26, 0.05, 0.14, 0.42, -0.35);
    } else if (kind === 'ranged') {
      cone(A, 'head', 0, 1.90, 0, 0.42, 0.24);
      ring(GOLD, 'head', 0, 1.78, 0, 0.40, 0.10, Math.PI / 2);
      box(B, 'spine', 0, 1.20, -0.22, 0.18, 0.42, 0.14);
      ring(GOLD, 'foreL', -0.46, 1.0, 0.24, 0.30, 0.08, 0, 0, 0, Math.PI * 1.25);
      box(LIGHT, 'foreL', -0.46, 1.0, 0.24, 0.02, 0.58, 0.02, 0, 0, 0);
    } else if (kind === 'flying') {
      box(B, 'wingL', -0.46, 1.46, -0.10, 0.62, 0.06, 0.34, 0, 0.25, 0.35);
      box(B, 'wingR', 0.46, 1.46, -0.10, 0.62, 0.06, 0.34, 0, -0.25, -0.35);
      box(LIGHT, 'wingL', -0.50, 1.42, -0.08, 0.44, 0.04, 0.22, 0, 0.25, 0.35);
      box(LIGHT, 'wingR', 0.50, 1.42, -0.08, 0.44, 0.04, 0.22, 0, -0.25, -0.35);
      cone(GOLD, 'head', 0, 1.86, 0, 0.07, 0.18);
    } else if (kind === 'healer') {
      cone(B, 'head', 0, 1.82, -0.02, 0.28, 0.36);
      rod(INK, 'weapon', 0.42, 0.95, 0.20, 0.03, 1.45);
      ball('#eab5dd', 'weapon', 0.42, 1.74, 0.20, 0.12);
      ring(GOLD, 'weapon', 0.42, 1.74, 0.20, 0.17, 0.08);
    } else if (kind === 'summoner') {
      cone(B, 'head', 0, 1.88, 0, 0.22, 0.42);
      cone(GOLD, 'head', -0.18, 1.92, 0, 0.05, 0.24, 0, 0, -0.5);
      cone(GOLD, 'head', 0.18, 1.92, 0, 0.05, 0.24, 0, 0, 0.5);
      rod(INK, 'weapon', 0.42, 0.95, 0.20, 0.03, 1.5);
      ball(A, 'weapon', 0.42, 1.80, 0.20, 0.15);
      ring(LIGHT, 'weapon', 0.42, 1.80, 0.20, 0.22, 0.06);
    } else if (kind === 'hexer') {
      box(LIGHT, 'head', 0, 1.64, 0.16, 0.18, 0.24, 0.10);
      ball(A, 'weapon', 0.36, 1.30, 0.32, 0.13);
      ring(B, 'weapon', 0.36, 1.30, 0.32, 0.18, 0.05);
    } else if (kind === 'breaker') {
      box(B, 'spine', -0.38, 1.42, 0, 0.26, 0.18, 0.32);
      box(B, 'spine', 0.38, 1.42, 0, 0.26, 0.18, 0.32);
      ball(A, 'spine', 0, 1.20, 0.04, 0.29, 1.1, 0.9, 0.95);
      rod('#5a3b2b', 'weapon', 0.44, 0.92, 0.22, 0.045, 1.4);
      box(A, 'weapon', 0.44, 1.68, 0.22, 0.46, 0.30, 0.34);
      box(GOLD, 'weapon', 0.44, 1.68, 0.22, 0.50, 0.08, 0.38);
    } else if (kind === 'elite') {
      box(B, 'wingL', -0.16, 1.16, -0.20, 0.28, 0.62, 0.10, 0, 0, -0.14);
      box(B, 'wingR', 0.16, 1.16, -0.20, 0.28, 0.62, 0.10, 0, 0, 0.14);
      for (const dx of [-0.14, 0, 0.14]) cone(GOLD, 'head', dx, 1.96, 0, 0.055, 0.18);
      rod(INK, 'weapon', 0.42, 1.0, 0.20, 0.04, 1.6);
      box('#d9e6f0', 'weapon', 0.42, 1.72, 0.20, 0.38, 0.34, 0.06);
    } else if (kind === 'boss') {
      for (const dx of [-0.20, -0.07, 0.07, 0.20]) cone(GOLD, 'head', dx, 1.97, 0, 0.06, 0.24, 0, 0, dx * 1.5);
      cone(B, 'head', -0.21, 1.86, 0, 0.06, 0.26, 0, 0, -0.65);
      cone(B, 'head', 0.21, 1.86, 0, 0.06, 0.26, 0, 0, 0.65);
      box(B, 'wingL', -0.20, 1.10, -0.24, 0.36, 0.78, 0.12, 0, 0, -0.16);
      box(B, 'wingR', 0.20, 1.10, -0.24, 0.36, 0.78, 0.12, 0, 0, 0.16);
      rod('#3a2140', 'weapon', 0.44, 1.02, 0.22, 0.045, 1.76);
      cone(LIGHT, 'weapon', 0.44, 1.92, 0.22, 0.20, 0.44, 0, 0, 0.9);
      box(GOLD, 'weapon', 0.44, 1.66, 0.22, 0.34, 0.08, 0.10);
    } else if (kind === 'bone') {
      ball(S, 'head', 0, 1.64, 0, 0.24, 1, 1.05, 0.95);
      box(INK, 'head', -0.09, 1.66, 0.20, 0.07, 0.09, 0.05);
      box(INK, 'head', 0.09, 1.66, 0.20, 0.07, 0.09, 0.05);
      box(INK, 'head', 0, 1.54, 0.18, 0.10, 0.05, 0.05);
      cone(B, 'head', 0, 1.88, 0, 0.16, 0.22);
      rod(INK, 'weapon', 0.42, 0.95, 0.20, 0.035, 1.5);
      cone('#d8bcff', 'weapon', 0.42, 1.76, 0.26, 0.26, 0.16, 0.05, 0, 0, 1.3);
    }
    return parts;
  }

  function merge(parts, hull) {
    const pos = [], nor = [], col = [], si = [], sw = [];
    const va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), fn = new T.Vector3();
    const cc = new T.Color(INK);
    const cr = hull ? cc.r : 0, cg = hull ? cc.g : 0, cb = hull ? cc.b : 0;
    for (const part of parts) {
      const src = part.g.index ? part.g.toNonIndexed() : part.g;
      const P = src.attributes.position;
      const start = pos.length;
      const f = hull ? 1.055 : 1;
      const mat = part.matrix;
      for (let i = 0; i < P.count; i++) {
        va.set(P.getX(i) * f, P.getY(i) * f, P.getZ(i) * f).applyMatrix4(mat);
        pos.push(va.x, va.y, va.z);
      }
      if (!hull) cc.set(part.col);
      const r = hull ? cr : cc.r, g = hull ? cg : cc.g, b = hull ? cb : cc.b;
      for (let i = start; i < pos.length; i += 9) {
        va.set(pos[i], pos[i + 1], pos[i + 2]);
        vb.set(pos[i + 3], pos[i + 4], pos[i + 5]);
        vc.set(pos[i + 6], pos[i + 7], pos[i + 8]);
        e1.subVectors(vb, va); e2.subVectors(vc, va); fn.crossVectors(e1, e2).normalize();
        if (hull) {
          const k = 0.022;
          for (let j = 0; j < 9; j += 3) { pos[i + j] += fn.x * k; pos[i + j + 1] += fn.y * k; pos[i + j + 2] += fn.z * k; }
        }
        for (let t = 0; t < 3; t++) {
          nor.push(fn.x, fn.y, fn.z);
          col.push(r, g, b);
          si.push(part.bone, 0, 0, 0);
          sw.push(1, 0, 0, 0);
        }
      }
      if (src !== part.g) src.dispose();
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
    geo.computeBoundingSphere();
    return geo;
  }
  function getModel(kind) {
    let m = models.get(kind);
    if (!m) {
      if (XY.Cast3D?.names?.includes(kind)) {
        m = XY.Cast3D.build(kind);
        models.set(kind, m);
        return m;
      }
      const parts = buildParts(kind);
      m = { geo: merge(parts, false), hull: merge(parts, true) };
      models.set(kind, m);
    }
    return m;
  }

  // ---------- 骨架与角色实例 ----------
  function makeBones() {
    const bones = BONE_DEFS.map(d => { const b = new T.Bone(); b.position.set(d[2], d[3], d[4]); return b; });
    BONE_DEFS.forEach((d, i) => { if (d[1]) bones[BONE_INDEX[d[1]]].add(bones[i]); });
    return bones;
  }
  function newActor(kind) {
    const model = getModel(kind);
    if (model.create) {
      const a = model.create();
      scene.add(a.root);
      return { ...a, kind, seed: serial++ * 1.7 };
    }
    const bones = makeBones(), map = {};
    bones.forEach((b, i) => { map[BONE_DEFS[i][0]] = b; });
    const root = new T.Group();
    root.add(bones[0]);
    root.updateMatrixWorld(true);
    const skeleton = new T.Skeleton(bones);
    const fillMat = new T.MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
    const fill = new T.SkinnedMesh(model.geo, fillMat);
    const hull = new T.SkinnedMesh(model.hull, outlineMat);
    fill.frustumCulled = hull.frustumCulled = false;
    root.add(fill, hull);
    fill.bind(skeleton);
    hull.bind(skeleton);
    scene.add(root);
    return { kind, root, skeleton, bones: map, fillMat, seed: serial++ * 1.7 };
  }
  function acquire(kind) {
    const list = pools.get(kind);
    let a = list && list.length ? list.pop() : null;
    if (!a) { a = newActor(kind); pools.set(kind, list || []); }
    a.root.visible = true;
    return a;
  }
  function release(a) {
    a.root.visible = false;
    pools.get(a.kind).push(a);
  }

  function initScene() {
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(32, 1, 0.1, 80);
    scene.add(camera);
    scene.add(new T.HemisphereLight(0xfff4dc, 0x4b3558, 1.6));
    const key = new T.DirectionalLight(0xfff1cf, 2.2); key.position.set(2.5, 6, 8); scene.add(key);
    const rim = new T.DirectionalLight(0x9fd8ff, 0.8); rim.position.set(-4, 3, 4); scene.add(rim);
    const data = new Uint8Array([105,105,105,255, 185,185,185,255, 255,255,255,255]);
    gradient = new T.DataTexture(data, 3, 1, T.RGBAFormat);
    gradient.minFilter = gradient.magFilter = T.NearestFilter;
    gradient.needsUpdate = true;
    outlineMat = new T.MeshBasicMaterial({ color: 0x2a1830, side: T.BackSide });
    raycaster = new T.Raycaster();
    tmp.ndc = new T.Vector2();
    tmp.v = new T.Vector3();
    tmp.fr = { foot: new T.Vector3(), top: new T.Vector3(), scale: 1 };
    tmp.corner = new T.Vector3();
    tmp.matrix = new T.Matrix4();
    tmp.a = { x: 0, y: 0 };
    tmp.m = { corners: new Array(16).fill(0) };
  }

  // 屏幕点反投影到世界平面 z（不 clone，写入 out）。
  function rayToWorld(sx, sy, z, out) {
    tmp.ndc.set((sx / width) * 2 - 1, 1 - (sy / height) * 2);
    raycaster.setFromCamera(tmp.ndc, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    const k = (z - o.z) / (d.z || -1e-6);
    return out.copy(o).addScaledVector(d, k);
  }

  // 由屏幕锚点 (ax,ay) 与屏幕身高 d 求模型脚点世界坐标与缩放（与旧 draw 锚点逐式一致；写入 out、返回 out）。
  function frameAt(ax, ay, d, out) {
    const planeZ = (ay / height - 0.5) * 2.2;
    rayToWorld(ax, ay, planeZ, out.foot);
    rayToWorld(ax, ay - d * 0.98, planeZ, out.top);
    out.scale = Math.max(0.02, (out.top.y - out.foot.y) / MODEL_H);
    return out;
  }

  function hoverOf(kind) {
    return kind === 'flying' ? 0.14 : kind === 'scroll' ? 0.32 : kind === 'bone' ? 0.05 : 0;
  }

  // 每个顶点只绑定一根骨骼。缓存各骨骼包围盒，逐帧只需变换角点。
  function boundsOf(kind) {
    if (bounds.has(kind)) return bounds.get(kind);
    const model = getModel(kind), boxes = [];
    for (const geo of [model.geo, model.hull]) {
      if (!geo) continue;
      const { position, skinIndex } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        const id = skinIndex.getX(i);
        (boxes[id] ??= new T.Box3()).expandByPoint(tmp.corner.fromBufferAttribute(position, i));
      }
    }
    bounds.set(kind, boxes);
    return boxes;
  }

  // rpx 兜底：优先 p.rpx（field.js place 写入），缺失时读 XY.BATTLE_FOES[kind].r，再缺为 0（确定性）。
  function rpxOf(p) {
    if (p && typeof p.rpx === 'number' && isFinite(p.rpx)) return p.rpx;
    try {
      const foes = XY && XY.BATTLE_FOES;
      const kind = (p && p.u && p.u.kind) || (p && p.kind);
      if (foes && Object.prototype.hasOwnProperty.call(foes, kind) && foes[kind] && typeof foes[kind].r === 'number' && isFinite(foes[kind].r)) return foes[kind].r * width / 100;
    } catch (_) {}
    return 0;
  }

  function measure(p, s, outRec) {
    const a = actorFor(p), root = a.root, skeleton = root.skeleton || a.skeleton;
    const { foot, scale } = frameAt(p.gx, p.gy, p.d, tmp.fr);
    const r = outRec.rpx - p.lw / 2;
    const lift = BOB * Math.sin(s.t * 3.1 + a.seed) + hoverOf(p.kind) * .35;
    root.position.copy(foot);
    root.scale.setScalar(scale);
    animate(a, p, s, scale);
    root.position.y -= (.5 - lift) * MODEL_H * scale;
    root.updateMatrixWorld(true);

    // 沿圈心射线上的点等比缩放。透视投影分母随深度变化，不能直接用屏幕半径比。
    const depth = -tmp.v.copy(foot).applyMatrix4(camera.matrixWorldInverse).z;
    let fit = 1;
    boundsOf(a.kind).forEach(({ min, max }, id) => {
      const m = tmp.matrix.multiplyMatrices(skeleton.bones[id].matrixWorld, skeleton.boneInverses[id]);
      for (let i = 0; i < 8; i++) {
        const v = tmp.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
        v.applyMatrix4(m).applyMatrix4(camera.matrixWorldInverse);
        const z = -v.z;
        v.applyMatrix4(camera.projectionMatrix);
        const dx = (1 + v.x) * width / 2 - p.gx, dy = (1 - v.y) * height / 2 - p.gy;
        const distance = Math.hypot(dx, dy);
        if (distance > r) fit = Math.min(fit, r * depth / (r * depth + z * (distance - r)));
      }
    });
    // 先按完整动作适配血圈，再围绕圈心缩小，保持各怪物的相对大小。
    fit *= p.modelScale ?? .5;
    root.position.lerp(foot, 1 - fit);
    root.scale.multiplyScalar(fit);
    return circleBounds(p, r, outRec);
  }

  function circleBounds(p, r, outRec) {
    outRec.mx = p.gx; outRec.my = p.gy; outRec.r = r;
    outRec.minX = p.gx - r; outRec.maxX = p.gx + r;
    outRec.minY = p.gy - r; outRec.maxY = p.gy + r;
    for (let i = 0; i < 8; i++) {
      outRec.corners[2 * i] = p.gx + r * Math.cos(i * Math.PI / 4);
      outRec.corners[2 * i + 1] = p.gy + r * Math.sin(i * Math.PI / 4);
    }
    return outRec;
  }

  function planRec(i) {
    let rec = planPool[i];
    if (!rec) {
      rec = { seq: 0, kind: '', fake: false, x: 0, y: 0, r: 0, minX: 0, maxX: 0, minY: 0, maxY: 0, corners: new Array(16).fill(0) };
      planPool[i] = rec;
    }
    return rec;
  }

  function mount(container) {
    if (!T || !enabled()) return false;
    try {
      canvas = document.createElement('canvas');
      canvas.className = 'bt-3d';
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = T.SRGBColorSpace;
      initScene();
      container.appendChild(canvas);
      host = container;
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      resize(container.clientWidth || 360, container.clientHeight || 600, ratio);
      frameMs = 0;
      active = true;
      models.clear();
      bounds.clear();
      lastPlan = [];
      return true;
    } catch (_) {
      try { renderer?.dispose(); } catch (_) {}
      canvas?.remove();
      renderer = scene = camera = canvas = host = null;
      active = false;
      bounds.clear();
      lastPlan = [];
      return false;
    }
  }

  function resize(w, h, r) {
    if (!active || !renderer || !w || !h) return;
    width = w; height = h; ratio = r || ratio || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 1.6, 13);
    camera.lookAt(0, 0.4, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  function pose(a, p, s) {
    const t = s.t, u = p.u, B = a.bones;
    for (const name of ANIM) B[name].rotation.set(0, 0, 0);
    B.hip.position.set(0, 0.86, 0);
    const atk = p.attack, hit = p.hit, sw = Math.sin(atk * Math.PI);
    const ph = t * 2.2 + a.seed;
    B.spine.rotation.x = 0.02 * Math.sin(ph) + 0.18 * sw - 0.32 * hit;
    B.spine.rotation.y = 0.05 * Math.sin(t * 1.5 + a.seed);
    B.head.rotation.x = -0.08 * sw + 0.14 * hit + 0.03 * Math.sin(ph * 0.8);
    B.head.rotation.y = 0.05 * Math.sin(t * 1.1 + a.seed);
    B.armL.rotation.x = 0.10 * Math.sin(ph) - 0.35 * sw;
    B.foreL.rotation.x = -0.35 - 0.25 * sw;
    B.armR.rotation.x = -0.32 - 0.15 * Math.sin(ph) - 2.15 * sw;
    B.foreR.rotation.x = -0.52 - 0.55 * sw;
    B.weapon.rotation.x = 0.84 - 1.15 * sw;
    B.legL.rotation.x = 0.05 * Math.sin(ph) - 0.18 * sw;
    B.legR.rotation.x = -0.05 * Math.sin(ph) + 0.26 * sw;
    B.shinL.rotation.x = 0.08 * sw;
    B.shinR.rotation.x = -0.12 * sw;
    if (u.combo > 0) {
      B.weapon.rotation.z = t * 10;
      B.spine.rotation.y += 0.2 * Math.sin(t * 10);
    } else if (p.kind === 'flying') {
      const flap = Math.sin(t * 7 + a.seed);
      B.wingL.rotation.z = 0.25 + 0.65 * flap;
      B.wingR.rotation.z = -0.25 - 0.65 * flap;
    } else if (p.kind === 'elite' || p.kind === 'boss') {
      const sway = 0.06 * Math.sin(ph * 0.7);
      B.wingL.rotation.x = 0.10 + sway; B.wingR.rotation.x = 0.10 + sway;
    } else if (p.kind === 'scroll') {
      B.hip.rotation.y = 0.35 * Math.sin(t * 1.4 + a.seed);
    }
    a.fillMat.emissive.setRGB(hit * 0.55 + sw * 0.16, hit * 0.12 + sw * 0.10, hit * 0.10);
  }

  function draw(s, units, size) {
    if (!active || !renderer || !units) return;
    if (!width || !height) return;
    const live = new Set();
    for (const p of units) {
      const a = actorFor(p);
      live.add(p.u);
      if (p.figurine) {
        const fr = frameAt(p.cx, p.artY, p.side, tmp.fr);
        const side = fr.scale * MODEL_H;
        a.root.position.copy(fr.foot);
        a.root.quaternion.copy(camera.quaternion);
        a.root.rotateZ(-p.tilt);
        a.root.scale.set(side * p.dir, side * (1 + .022 * p.wave), 1);
        a.fillMat.color.setHex(p.tint);
        continue;
      }
      if (!p.ally && p.u.kind !== 'scroll') continue;
      const ax = p.ax ?? p.gx ?? p.cx, ay = p.ay ?? p.gy ?? p.foot;
      const fr = frameAt(ax, ay, p.d, tmp.fr);
      const foot = fr.foot, scale = fr.scale;
      const hover = hoverOf(p.kind);
      const bob = BOB * Math.sin(s.t * 3.1 + a.seed) + hover;
      a.root.position.set(foot.x, foot.y + bob * MODEL_H * scale, foot.z);
      a.root.scale.setScalar(scale);
      animate(a, p, s, scale);
    }
    for (const [u, a] of actors) {
      if (!live.has(u)) { actors.delete(u); release(a); }
    }
    const t0 = perfNow();
    renderer.render(scene, camera);
    frameMs = Math.round((perfNow() - t0) * 100) / 100;
  }

  function actorFor(p) {
    let a = actors.get(p.u);
    const kind = p.figurine?.key || (XY.Cast3D?.resolve ? XY.Cast3D.resolve(p) : p.kind);
    if (p.figurine && !models.has(kind)) {
      const geo = new T.PlaneGeometry(1, 1);
      const map = new T.CanvasTexture(p.figurine.source);
      map.colorSpace = T.SRGBColorSpace;
      models.set(kind, { geo, map, create() {
        const fillMat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
        return { root: new T.Mesh(geo, fillMat), fillMat };
      } });
    }
    if (a && a.kind !== kind) { release(a); a = null; }
    if (!a) { a = acquire(kind); a.x = p.u.x; a.y = p.u.y; actors.set(p.u, a); }
    return a;
  }

  function animate(a, p, s, scale) {
      const dir = p.dir > 0 ? 1 : -1;
      a.root.rotation.y = dir * (1.04 + 0.04 * Math.sin(s.t * 1.7 + a.seed));
      if (a.play) {
        const moving = p.ally ? s.walking : a.x !== p.u.x || a.y !== p.u.y;
        a.x = p.u.x; a.y = p.u.y;
        const t = s.t + a.seed, strike = p.u.combo > 0 ? Math.abs(Math.sin(t * 10)) : Math.sin(p.attack * Math.PI);
        a.root.scale.setScalar(scale * MODEL_H / 4.25);
        a.root.rotation.y = dir * (.52 + .16 * strike);
        a.play(t, moving ? Math.sin(t * 8) : 0, strike, p.hit);
        a.fillMat.emissive.setRGB(p.hit * .55 + strike * .16, p.hit * .12 + strike * .10, p.hit * .10);
      } else pose(a, p, s);
  }

  function stop() {
    for (const a of actors.values()) { a.root.skeleton?.dispose(); a.fillMat.dispose(); scene?.remove(a.root); }
    actors.clear();
    for (const list of pools.values()) {
      for (const a of list) { a.root.skeleton?.dispose(); a.fillMat.dispose(); scene?.remove(a.root); }
    }
    pools.clear();
    for (const m of models.values()) { m.geo.dispose(); m.hull?.dispose(); m.map?.dispose(); }
    models.clear();
    try { gradient?.dispose(); outlineMat?.dispose(); renderer?.dispose(); renderer?.forceContextLoss?.(); } catch (_) {}
    canvas?.remove();
    renderer = scene = camera = canvas = host = null;
    gradient = outlineMat = null;
    width = height = 0; active = false; frameMs = 0;
    bounds.clear();
    lastPlan = [];
  }

  // 敌人先应用动作再适配血圈，脚点只供地面阴影使用。
  function plan(units, s) {
    if (!active || !renderer || !camera || !width || !height || !units) { lastPlan.length = 0; return false; }
    camera.updateMatrixWorld();
    lastPlan.length = 0;
    planN = 0;
    for (const p of units) {
      if (!p) continue;
      p.ax = p.gx ?? p.cx;
      p.ay = p.foot ?? p.ay;
    }
    for (const p of units) {
      if (!p || p.ally || p.u.kind === 'scroll') continue;
      const A = tmp.a;
      A.x = p.gx; A.y = p.foot;
      const fake = !!p.u.fake;
      tmp.m.rpx = rpxOf(p);
      const m = p.figurine ? circleBounds(p, tmp.m.rpx - p.lw / 2, tmp.m) : measure(p, s, tmp.m);
      p.ax = A.x; p.ay = A.y;
      const rec = planRec(planN++);
      rec.seq = p.seq; rec.kind = p.kind; rec.fake = fake;
      rec.x = m.mx; rec.y = m.my; rec.r = m.r;
      rec.minX = m.minX; rec.maxX = m.maxX; rec.minY = m.minY; rec.maxY = m.maxY;
      const cs = rec.corners, ms = m.corners;
      for (let i = 0; i < 16; i++) cs[i] = ms[i];
      lastPlan.push(rec);
    }
    return true;
  }

  function views() {
    return lastPlan || [];
  }

  function readGlError() {
    try {
      const ctx = renderer && renderer.getContext ? renderer.getContext() : null;
      return ctx && ctx.getError ? (ctx.getError() || 0) : 0;
    } catch (_) { return 0; }
  }

  return {
    enabled, mount, resize, draw, stop, plan, views,
    info: () => {
      if (!active) return null;
      const rInfo = (renderer && renderer.info) || {};
      const rRender = rInfo.render || {}, rMem = rInfo.memory || {};
      return {
        mode: '3d', revision: T.REVISION, renderer: probeGL().renderer,
        units: actors.size, models: models.size, width, height,
        ratio,
        pixelWidth: canvas ? canvas.width : 0, pixelHeight: canvas ? canvas.height : 0,
        calls: rRender.calls || 0, triangles: rRender.triangles || 0,
        geometries: rMem.geometries || 0, textures: rMem.textures || 0,
        frameMs, glError: readGlError()
      };
    }
  };
})();
