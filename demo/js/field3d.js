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
  // 毛皮或鳞甲、花纹、战袍与背旗。
  const YAO = {
    rat: ['#9484ae','#f99b90','#6b4689'], wolf: ['#829cb7','#e6f3ff','#37658b'],
    tiger: ['#ff922f','#50212a','#bd3722'], ox: ['#ac5940','#502b34','#98332c'],
    lion: ['#ffbc50','#b53420','#bb292f'], elephant: ['#8297bb','#b5ceea','#3255a3'],
    eagle: ['#f3e8c8','#654239','#84322e'], fish: ['#36c9c0','#ff7644','#167d86'],
    spider: ['#51395f','#ff4157','#a62058'], bug: ['#53b985','#213f48','#226454'],
    leopard: ['#f1c361','#492a38','#82522c'], rhino: ['#647c8d','#344055','#315563']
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

    if (kind.startsWith('yao:')) {
      const [, species, rank, chief] = kind.split(':'), tier = Number(rank);
      const [base, mark, clothColor] = YAO[species];
      const fur = chief === '雪狮' ? '#f3fbff' : base;
      const robe = ({虎先锋:'#bc3021',精细鬼:'#712582',伶俐虫:'#139e87',巴山虎:'#815229',倚海龙:'#126aba',云里雾:'#508bc6',雾里云:'#ccc5fa',急如火:'#e43918',快如风:'#1aafa4',兴烘掀:'#f08013',掀烘兴:'#a42b23',斑衣鳜婆:'#b03868',总钻风:'#902222',小钻风:'#427345',刁钻古怪:'#883d27',古怪刁钻:'#446590',雪狮:'#4678b1'})[chief] || clothColor;
      const armed = tier >= 2, royal = tier === 4 && !chief, trim = tier >= 3 ? GOLD : '#aebcc5';
      const plate = royal ? '#302347' : '#38435b', cloth = armed ? robe : '#a97950';
      const heavy = ['ox','elephant','rhino','lion'].includes(species);
      const width = (heavy ? .62 : .5) + (royal ? .08 : 0);
      const H = 'head', W = 'weapon';
      // 交领短褐、束腰与札甲；兵器握点与 weapon 骨原点重合。
      box(cloth,'spine',0,1.2,0,width,.48,.38);
      limb(armed ? plate : '#674239','hip',0,.79,0,width * .56,.36);
      box(armed ? trim : '#e6c38a','hip',0,.97,0,width + .04,.09,.43);
      if (!armed) {
        box('#edcf96','spine',0,1.2,.2,.095,.5,.04,0,0,-.69);
        box('#674239','spine',-.09,1.32,.2,.09,.28,.04,0,0,.69);
        box(cloth,'hip',.09,.72,.29,.15,.34,.04,0,0,.2);
      } else {
        box(plate,'spine',0,1.2,.18,width * .84,.36,.14);
        box(trim,'spine',0,1.22,.26,.19,.19,.04,0,0,.785);
        const jade = '#afffe8', copper = '#e88441', wood = '#632e26';
        if (!chief) {
          rod(wood,W,.39,.86,0,.04,.84,0,0,-.22);
          box(trim,W,.465,1.19,0,.36,.07,.12,0,0,-.22);
          blob(royal ? GOLD : '#d8ecff',W,.53,1.49,0,1,royal ? .24 : .14,.42,.08,0,0,-.22);
        } else if (chief === '精细鬼' || chief === '伶俐虫') {
          const gourd = chief === '精细鬼', glaze = gourd ? '#bc53ed' : jade;
          ball(glaze,W,.48,1.05,0,gourd ? .28 : .21,1,1.12,1);
          if (gourd) {
            ball(glaze,W,.48,1.43,0,.19);
            rod(GOLD,W,.48,1.29,0,.17,.07);
            box('#da2828',W,.69,1.19,0,.08,.37,.05,0,0,.44);
          } else {
            cone(glaze,W,.48,1.29,0,.19,.35);
            rod(glaze,W,.48,1.48,0,.075,.31);
            rod('#259cb5',W,.48,1.02,0,.218,.07);
          }
          rod(GOLD,W,.48,1.62,0,.125,.08);
        } else {
          rod(wood,W,.4,.91,0,.045,1.32,0,0,-.19);
          rod(GOLD,W,.48,1.34,0,.078,.14,0,0,-.19);
          switch (chief) {
            case '虎先锋':
              box(GOLD,W,.48,1.29,0,.38,.08,.13);
              box(copper,W,.57,1.62,0,.22,.63,.09,0,0,-.25);
              cone(copper,W,.71,2,0,.16,.36,0,0,-.55);
              for (let i=0;i<3;i++) ring(GOLD,W,.40+.05*i,1.5+.16*i,0,.067,.26);
              break;
            case '巴山虎':
              for (const d of [-1,1]) blob(copper,W,.53+d*.17,1.57,0,.24,.72,1.32,.32,0,0,d*.45);
              break;
            case '倚海龙':
              box(jade,W,.55,1.53,0,.48,.08,.09);
              for (const d of [-1,0,1]) cone(jade,W,.55+d*.2,1.72,0,.086,d?.41:.67);
              break;
            case '云里雾': case '雾里云':
              ring(GOLD,W,.55,1.68,0,.246,.23);
              if (chief === '云里雾') {
                for (const d of [-1,0,1]) ball(LIGHT,W,.55+d*.145,d?1.61:1.69,0,.13);
              } else ring('#dfaaff',W,.59,1.73,0,.14,.47,0,0,.6,4.3);
              break;
            case '急如火': case '快如风':
              for (let i=-2;i<=2;i++) cone(i===0?GOLD:robe,W,.55+i*.09,1.7,0,.119,.72-.13*Math.abs(i),0,0,-i*(chief==='急如火'?.18:.54));
              break;
            case '兴烘掀':
              rod(copper,W,.55,1.59,0,.22,.68,0,0,1.38);
              for (const d of [-1,1]) rod(GOLD,W,.55+d*.28,1.59-d*.054,0,.245,.08,0,0,1.38);
              break;
            case '掀烘兴':
              box('#435365',W,.55,1.63,0,.51,.44,.09);
              for (const d of [-1,1]) cone(copper,W,.55+d*.21,1.94,0,.09,.31);
              break;
            case '斑衣鳜婆':
              ring(jade,W,.55,1.66,0,.23,.3);
              ball('#fd87be',W,.55,1.66,0,.11);
              break;
            case '小钻风': case '总钻风': {
              const chiefScout = chief === '总钻风';
              box(robe,W,.73,1.65,0,.48,.42,.06,0,0,-.19);
              box(GOLD,W,.73,1.65,.04,.2,.2,.04,0,0,.785);
              cone(GOLD,W,.61,1.98,0,.089,.27);
              box(GOLD,'hip',-.16,.8,.36,.26,.32,.07,0,0,-.2);
              box(wood,'hip',-.16,.8,.4,.16,.22,.02,0,0,-.2);
              if (chiefScout) box(GOLD,W,.73,1.45,0,.47,.06,.07);
              break;
            }
            case '刁钻古怪': case '古怪刁钻':
              if (chief === '刁钻古怪') {
                ball('#ce9c5a',W,.52,1.47,0,.285,1,1.18,1);
                rod(wood,W,.52,1.74,0,.14,.08);
                cone('#ce9c5a',W,.52,1.81,0,.18,.18,Math.PI);
              } else {
                rod('#c08241',W,.54,1.49,0,.265,.37);
                ring(wood,W,.54,1.69,0,.22,.18);
                for (const y of [1.34,1.65]) rod(GOLD,W,.54,y,0,.28,.05);
              }
              break;
            case '雪狮':
              blob('#96d8ff',W,.59,1.75,0,.48,.38,1,.22,0,0,-.2);
              box(LIGHT,W,.5,1.38,0,.5,.07,.09);
              break;
          }
        }
        if (royal) {
          box('#ef3431','spine',0,1.22,.29,.1,.1,.04,0,0,.785);
          box(robe,'spine',0,.98,-.31,.86,.95,.09,.22);
        }
      }
      ball(fur,H,0,1.7,.03,.31,heavy ? 1.22 : 1.05,1,1);
      for (const d of [-1,1]) {
        const side = d < 0 ? 'L' : 'R', arm = 'arm' + side, fore = 'fore' + side;
        const shin = 'shin' + side, wing = 'wing' + side;
        limb(cloth,arm,d * .34,1.22,0,heavy ? .15 : .12,.35);
        rod(armed ? plate : fur,fore,d * .34,.96,0,.105,.3);
        blob(fur,fore,d * .34,.82,0,.135);
        rod(robe,'leg' + side,d * .15,.61,0,.13,.41);
        rod(INK,shin,d * .15,.26,0,.11,.38);
        box(INK,shin,d * .15,.085,.06,.235,.16,.33);
        if (armed) {
          blob(plate,arm,d * .36,1.36,0,royal ? .27 : .2,1.15,.8,1);
          box(trim,arm,d * .37,1.31,.12,royal ? .42 : .3,.07,.13,0,0,-d * .28);
          box(robe,'hip',d * .14,.74,.3,.21,.32,.055,0,0,d * .12);
          if (royal) {
            cone(GOLD,arm,d * .52,1.48,0,.105,.31,0,0,-d * .87);
            box(GOLD,'hip',d * .14,.6,.335,.21,.06,.04);
            rod(GOLD,shin,d * .15,.39,0,.135,.11);
          }
        }
        if (tier === 3 && !chief) {
          rod(GOLD,'spine',d * .41,1.58,-.36,.028,1.04,0,0,-d * .4);
          box(robe,'spine',d * .69,1.8,-.36,.32,.39,.045,0,0,-d * .4);
          box(GOLD,'spine',d * .69,1.8,-.32,.15,.15,.04,0,0,.785);
        }
        // 眉眼朝前，侧面仍保留长吻、牙和角的轮廓。
        const eyeX = d * (heavy ? .155 : .132);
        if (species !== 'bug') {
          box(species === 'spider' ? mark : LIGHT,H,eyeX,1.735,.306,.136,.085,.06,0,d * .35,d * .25);
          box(INK,H,eyeX,1.74,.343,.046,.08,.035);
        }
        if (species === 'rat') {
          blob(fur,H,d * .265,1.91,0,.205,1,1,.55);
          blob(mark,H,d * .265,1.91,.065,.142,1,1,.55);
          box(LIGHT,H,d * .04,1.49,.4,.068,.14,.055);
        } else if (species === 'wolf') {
          cone(fur,H,d * .21,1.96,0,.15,.43,0,0,-d * .23);
          cone(mark,H,d * .27,1.57,.04,.15,.36,0,0,d * -2.22);
        } else if (species === 'tiger' || species === 'leopard') {
          const tiger = species === 'tiger';
          blob(mark,H,d * .236,1.91,0,tiger ? .126 : .095);
          blob(fur,H,d * .236,1.91,.055,.077);
          for (let i = 0; i < 3; i++) {
            if (tiger) box(mark,H,d * .277,1.62 + i * .1,.136,.073,.048,.216,0,d * .42,d * .23);
            else blob(mark,H,d * .264,1.61 + i * .095,.15 - (i % 2) * .12,.065);
          }
        } else if (species === 'ox') {
          rod(INK,H,d * .382,1.81,0,.105,.29,0,0,-d * 1.18);
          cone(LIGHT,H,d * .51,1.99,0,.105,.33,0,0,d * .18);
        } else if (species === 'elephant') {
          blob(mark,H,d * .382,1.67,-.055,.36,.85,1,.37);
          cone(LIGHT,H,d * .145,1.51,.421,.083,.45,1.89,0,-d * .24);
        } else if (species === 'eagle') {
          for (let i = 0; i < 3; i++) blob(i === 2 ? fur : mark,wing,d * (.7 - i * .105),1.47 - i * .128,-.26,1,.56,.134,.09,0,0,d * (.62 - i * .19));
          cone(mark,H,d * .16,1.85,.28,.074,.34,0,0,-d * 1.22);
        } else if (species === 'fish') {
          for (let i = 0; i < 3; i++) cone(mark,H,d * .365,1.78 - i * .11,0,.1,.36,-.46,0,-d * (.9 + i * .47));
        } else if (species === 'spider') {
          for (let i = 0; i < 3; i++) {
            const y = 1.65 - i * .36;
            rod(fur,wing,d * .45,y - .14,-.25,.062,.67,0,0,-d * 1.06);
            cone(mark,wing,d * .81,y - .18,-.25,.088,.49,0,0,-d * 2.7);
            blob(mark,H,d * (.07 + i * .065),1.85,.285 - i * .029,.047);
          }
          cone(LIGHT,H,d * .095,1.5,.32,.079,.29,2.82);
        } else if (species === 'bug') {
          blob('#fa5e36',H,d * .181,1.73,.249,.142,.87,1.24,.7,0,0,-d * .31);
          rod(mark,H,d * .235,2,.02,.036,.49,0,0,-d * .59);
          blob(fur,wing,d * .36,1.15,-.32,.46,.56,1,.55,0,0,d * .36);
          cone(mark,H,d * .106,1.53,.365,.087,.29,1.68,0,d * .55);
        } else if (species === 'rhino') {
          cone(mark,H,d * .28,1.91,0,.1,.28,0,0,-d * .57);
        }
      }
      if (species === 'lion') {
        for (let i = 0; i < 10; i++) {
          const a = i * Math.PI / 5;
          blob(mark,H,.354 * Math.sin(a),1.71 + .34 * Math.cos(a),-.052,.211,1,1.17,1,0,0,-a);
        }
      }
      if (['rat','wolf','tiger','lion','leopard'].includes(species)) {
        const long = species === 'wolf' || species === 'rat';
        blob('#ffe4bb',H,0,1.59,.302,1,long ? .146 : .22,.146,long ? .264 : .157);
        blob(species === 'rat' ? mark : INK,H,0,1.64,long ? .5 : .43,.082);
        if (species === 'tiger') box(mark,H,0,1.895,.254,.067,.182,.05,-.49);
        if (species === 'rat' || species === 'leopard') {
          rod(species === 'rat' ? mark : fur,'hip',0,.7,-.57,.046,.76,1.78);
          rod(species === 'rat' ? mark : INK,'hip',0,.79,-1,.046,.42,-.36);
        }
      } else if (species === 'ox') {
        blob(mark,H,0,1.55,.314,1,.29,.17,.17);
        ring(GOLD,H,0,1.47,.473,.092,.27);
      } else if (species === 'elephant') {
        rod(fur,H,0,1.394,.36,.11,.56,-.26);
        rod(mark,H,0,1.15,.535,.089,.29,1.3);
      } else if (species === 'eagle') {
        cone(GOLD,H,0,1.608,.425,.149,.406,1.93);
      } else if (species === 'fish') {
        blob(mark,H,0,1.987,-.091,1,.092,.245,.38,-.42);
        ring(mark,H,0,1.583,.334,.111,.42);
      } else if (species === 'rhino') {
        blob(fur,H,0,1.567,.35,1,.274,.17,.263);
        cone(LIGHT,H,0,1.812,.499,.132,.51,.36);
      }
      if (chief) {
        rod(robe,H,0,1.92,0,.30,.13);
        if (chief.endsWith('钻风')) {
          cone(chief==='小钻风'?'#bc8841':INK,H,0,2.1,0,.52,.35,0,0,.2);
          ball(GOLD,H,-.04,2.28,0,.073);
        } else if (chief==='精细鬼' || chief==='伶俐虫') {
          ball(robe,H,0,2,0,.235,1,.84,1);
          ball(GOLD,H,0,2.19,0,.072);
          if (chief==='精细鬼') ball(robe,'spine',0,1.1,.09,.36,1.19,.88,1);
          else for (const d of [-1,1]) box(robe,H,d*.39,1.65,-.15,.095,.79,.07,0,0,d*.44);
        } else if (chief==='虎先锋' || chief==='巴山虎' || chief==='倚海龙') {
          for (const d of [-1,1]) {
            cone(chief==='倚海龙'?LIGHT:robe,H,d*.26,2.14,0,.105,.55,0,0,-d*.49);
            box(robe,'spine',d*.28,1.04,-.31,.5,.97,.11,.23,0,d*.3);
          }
        } else if (chief==='斑衣鳜婆') {
          for (let i=-2;i<=2;i++) ball(i%2?GOLD:robe,H,i*.13,2.15-.04*i*i,0,.11);
          for (const d of [-1,1]) ball(LIGHT,H,d*.32,1.47,.13,.085);
        } else if (chief==='雪狮') {
          for (let i=-2;i<=2;i++) cone('#b1eaff',H,i*.122,2.05,0,.09,.54-.1*Math.abs(i),0,0,-i*.32);
        } else if (chief.endsWith('古怪') || chief.endsWith('刁钻')) {
          cone(robe,H,0,2.05,0,.39,.34,0,0,-.31);
          rod('#be8340','spine',-.36,1.41,-.35,.26,.68,0,0,.22);
        } else {
          for (const d of [-1,1]) {
            box(robe,'spine',d*.48,1.5,-.37,.17,1.19,.07,0,0,-d*.71);
            cone(GOLD,H,d*.16,2.1,0,.078,.35,0,0,-d*.34);
          }
        }
      } else if (tier >= 3) {
        rod(GOLD,H,0,1.975,0,royal ? .258 : .17,.104);
        if (royal) {
          for (let i = -1; i <= 1; i++) cone(GOLD,H,i * .164,2.105,0,.094,i ? .29 : .448,0,0,-i * .32);
          blob('#fd3437',H,0,2.02,.24,.089);
        } else blob(robe,H,0,2.078,0,.112);
      }
      return parts;
    }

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
    } else if (u.yao === 'eagle' || u.yao === 'bug' || u.yao === 'spider') {
      const flap = Math.sin(t * 7 + a.seed) * (u.yao === 'spider' ? .09 : .36);
      B.wingL.rotation.z = flap;
      B.wingR.rotation.z = -flap;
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
    const { yao, tier, name } = p.u;
    const variant = yao && tier >= 3 && XY.namedYao.includes(name) ? ':' + name : '';
    const kind = p.figurine?.key || (yao && Object.prototype.hasOwnProperty.call(YAO, yao)
      ? `yao:${yao}:${Math.min(4, Math.max(1, tier | 0))}${variant}`
      : XY.Cast3D?.resolve ? XY.Cast3D.resolve(p) : p.kind);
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
      a.root.rotation.y = dir * ((p.u.yao ? .58 : 1.04) + 0.04 * Math.sin(s.t * 1.7 + a.seed));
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
    for (const a of actors.values()) { (a.root.skeleton || a.skeleton)?.dispose(); a.fillMat.dispose(); scene?.remove(a.root); }
    actors.clear();
    for (const list of pools.values()) {
      for (const a of list) { (a.root.skeleton || a.skeleton)?.dispose(); a.fillMat.dispose(); scene?.remove(a.root); }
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
