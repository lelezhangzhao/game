/* 场景美术：水墨战场 · 世界滚动卷轴（XY.Scene.draw(c, stageId, camX, t)）
 * 体积分层（远→近）：
 *   sky tile 750 宽（视差 .22，含天空+远山+月亮）
 *   → 地标条带 世界宽 1480（1:1，沿途重复出现的地标）
 *   → 地平雾带（钉屏）→ 地面基底 375×254（钉屏：渐变+漏斗+行线）
 *   → 世界射线（96px 网格 wrap）+ 四带贴地散布（哈希网格）
 *   → 空中/贴地氛围（云鸟钉屏，叶沙随 camX）→ 前景近景 tile（视差 1.15）→ 暗角
 * 硬禁区：x64-372 / y196-356 只许低 alpha 行线/射线
 */
XY.Scene = (function () {
  var W = 375, H = 440;
  var HORIZON = 186, VPX = 195, VPY = 186;
  var WORLD_W = (XY.WORLD && XY.WORLD.W) || 1480;
  var ANCHORS = [170, 620, 1010, 1330];   // 沿途地标世界锚点
  var RAY_R = 96;                          // 世界射线网格间距

  function norm(y) { return Math.max(0, Math.min(1, (y - 190) / (375 - 190))); }
  function rowY(k) { return HORIZON + 254 * Math.pow(k / 8, 1.35); }   // 186 → 440，越远越密
  function wrap(v, m) { return ((v % m) + m) % m; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function smoothFill(c, pts, color, bottom) {
    bottom = bottom == null ? H : bottom;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    var last = pts[pts.length - 1];
    c.lineTo(last[0], last[1]);
    c.lineTo(last[0], bottom);
    c.lineTo(pts[0][0], bottom);
    c.closePath();
    c.fill();
  }

  function pine(c, x, y, s, color) {
    c.fillStyle = color;
    c.fillRect(x - 0.9, y, 1.8, s * 0.85);
    for (var i = 0; i < 3; i++) {
      var w = s * (0.85 - i * 0.2), yy = y - s * 0.5 * (i + 1);
      c.beginPath();
      c.moveTo(x - w, yy + s * 0.42);
      c.lineTo(x, yy);
      c.lineTo(x + w, yy + s * 0.42);
      c.closePath();
      c.fill();
    }
  }

  function house(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y - h, w, h);
    c.beginPath();
    c.moveTo(x - w * 0.16, y - h);
    c.quadraticCurveTo(x + w / 2, y - h - 11, x + w * 1.16, y - h);
    c.quadraticCurveTo(x + w * 0.5, y - h + 2, x - w * 0.16, y - h);
    c.closePath();
    c.fill();
  }

  function pagoda(c, x, y, color) {
    c.fillStyle = color;
    c.fillRect(x - 6, y - 40, 12, 40);
    for (var i = 0; i < 3; i++) {
      var w = 16 - i * 3, yy = y - 10 - i * 13;
      c.beginPath();
      c.moveTo(x - w, yy);
      c.quadraticCurveTo(x, yy - 9, x + w, yy);
      c.quadraticCurveTo(x, yy + 2, x - w, yy);
      c.closePath();
      c.fill();
    }
    c.beginPath();
    c.moveTo(x, y - 54);
    c.lineTo(x - 2, y - 42);
    c.lineTo(x + 2, y - 42);
    c.closePath();
    c.fill();
  }

  /* 天际地标：一难一景 · 全部站在地平线 base=186 上 */
  var MARKS = {
    fork: function (g, sc) {
      // 双叉岭 · 松林夹道 + 岔路木牌
      pine(g, 34, 186, 26, sc.mid);
      pine(g, 58, 182, 17, sc.far);
      pine(g, 340, 184, 22, sc.mid);
      pine(g, 316, 180, 14, sc.far);
      g.strokeStyle = sc.ink;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(97, 186); g.lineTo(99, 166); g.stroke();
      g.fillStyle = sc.ink;
      g.fillRect(87, 160, 24, 8);
      g.fillStyle = 'rgba(246,243,234,.85)';
      g.font = '6px serif';
      g.textAlign = 'center';
      g.fillText('叉', 99, 167);
    },
    gate: function (g, sc) {
      // 两界山 · 中裂双峰（崖壁 + 裂缝云雾）
      g.fillStyle = sc.mid;
      g.beginPath();
      g.moveTo(110, 186); g.lineTo(138, 120); g.lineTo(152, 132); g.lineTo(170, 86);
      g.lineTo(188, 124); g.lineTo(200, 186);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(212, 186); g.lineTo(226, 112); g.lineTo(244, 130); g.lineTo(262, 84);
      g.lineTo(282, 126); g.lineTo(302, 186);
      g.closePath(); g.fill();
      g.strokeStyle = sc.ink;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(160, 118); g.lineTo(150, 160); g.lineTo(158, 178); g.stroke();
      g.beginPath(); g.moveTo(176, 142); g.lineTo(170, 172); g.stroke();
      g.beginPath(); g.moveTo(244, 140); g.lineTo(254, 164); g.lineTo(250, 180); g.stroke();
      g.beginPath(); g.moveTo(270, 118); g.lineTo(266, 148); g.stroke();
      g.strokeStyle = 'rgba(246,243,234,.9)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(190, 150); g.quadraticCurveTo(202, 144, 214, 150); g.stroke();
      g.beginPath(); g.moveTo(186, 170); g.quadraticCurveTo(202, 164, 218, 170); g.stroke();
    },
    five: function (g, sc) {
      // 五行山 · 佛手五柱
      var xs = [146, 176, 206, 236, 266], hs = [46, 68, 80, 68, 46];
      g.fillStyle = sc.mid;
      xs.forEach(function (x, i) {
        var top = 186 - hs[i];
        g.beginPath();
        g.moveTo(x - 13, 186);
        g.quadraticCurveTo(x - 15, top, x, top - 4);
        g.quadraticCurveTo(x + 15, top, x + 13, 186);
        g.closePath();
        g.fill();
      });
      g.strokeStyle = 'rgba(184,137,44,.45)';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(206, 100, 18, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      g.beginPath(); g.arc(206, 92, 24, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      g.strokeStyle = 'rgba(246,243,234,.85)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(120, 184); g.quadraticCurveTo(206, 176, 292, 184); g.stroke();
    },
    village: function (g, sc) {
      // 高老庄 · 屋舍宝塔
      house(g, 246, 182, 42, 18, sc.mid);
      house(g, 292, 184, 28, 13, sc.far);
      pagoda(g, 330, 184, sc.mid);
    },
    dune: function (g, sc) {
      // 流沙河 · 远岸沙丘叠浪
      smoothFill(g, [[-10, 178], [70, 170], [150, 180], [240, 168], [320, 178], [385, 172]], 'rgba(122,92,51,.16)', 188);
      smoothFill(g, [[-10, 184], [90, 178], [190, 186], [290, 176], [385, 184]], 'rgba(122,92,51,.10)', 188);
      g.strokeStyle = 'rgba(51,86,111,.25)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-10, 180);
      g.quadraticCurveTo(120, 174, 250, 182);
      g.quadraticCurveTo(330, 186, 385, 182);
      g.stroke();
    },
    wind: function (g, sc) {
      // 黄风岭 · 大风涡 + 斜风线
      g.strokeStyle = 'rgba(122,92,51,.32)';
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      for (var a = 0; a <= Math.PI * 3.6; a += 0.12) {
        var rr = 4 + a * 3.6;
        var px = 300 + Math.cos(a) * rr, py = 106 + Math.sin(a) * rr * 0.62;
        if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
      for (var i = 0; i < 4; i++) {
        g.strokeStyle = 'rgba(122,92,51,' + (0.22 - i * 0.04) + ')';
        g.beginPath();
        g.moveTo(214 + i * 8, 156 + i * 8);
        g.quadraticCurveTo(248 + i * 10, 150 + i * 8, 286 + i * 12, 154 + i * 8);
        g.stroke();
      }
    },
    bone: function (g, sc) {
      // 白虎岭 · 白骨丘 + 枯树爪枝
      g.fillStyle = 'rgba(214,206,188,.92)';
      g.beginPath(); g.ellipse(300, 168, 42, 30, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = sc.mid;
      g.beginPath(); g.ellipse(287, 156, 5, 6.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(313, 156, 5, 6.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(300, 162); g.lineTo(296, 172); g.lineTo(304, 172); g.closePath(); g.fill();
      g.strokeStyle = sc.mid;
      g.lineWidth = 1.2;
      for (var i = -2; i <= 2; i++) {
        g.beginPath(); g.moveTo(300 + i * 6, 178); g.lineTo(300 + i * 6, 184); g.stroke();
      }
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(66, 186); g.lineTo(84, 130); g.stroke();
      for (var k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(84, 138);
        g.quadraticCurveTo(98 + k * 6, 122 - k * 4, 106 + k * 10, 108 - k * 8);
        g.stroke();
      }
    },
    snake: function (g, sc) {
      // 蛇盘山 · 蛇绕孤峰
      g.fillStyle = sc.mid;
      g.beginPath();
      g.moveTo(150, 186); g.lineTo(206, 72); g.lineTo(262, 186);
      g.closePath(); g.fill();
      g.strokeStyle = sc.tint;
      g.lineWidth = 5;
      g.lineCap = 'round';
      [[0, 140], [0, 158], [0, 178]].forEach(function (p, i) {
        g.beginPath();
        g.ellipse(206, p[1], 32 - i * 6, 7, 0.05, Math.PI * 1.06, Math.PI * 1.94);
        g.stroke();
      });
      g.fillStyle = sc.tint;
      g.beginPath(); g.arc(206, 81, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(20,26,32,.8)';
      g.beginPath(); g.arc(203.6, 79.6, 1.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(208.4, 79.6, 1.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = sc.tint;
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(206, 96); g.lineTo(206, 106); g.stroke();
      g.beginPath(); g.moveTo(206, 106); g.lineTo(203, 109); g.stroke();
      g.beginPath(); g.moveTo(206, 106); g.lineTo(209, 109); g.stroke();
    },
    moon: function (g, sc) {
      // 波月洞 · 洞窟拱门（冷月在天空层单独画）
      g.fillStyle = 'rgba(24,30,38,.30)';
      g.beginPath();
      g.moveTo(238, 186);
      g.quadraticCurveTo(258, 130, 328, 138);
      g.quadraticCurveTo(372, 146, 386, 186);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(12,16,22,.32)';
      g.beginPath();
      g.moveTo(270, 186);
      g.quadraticCurveTo(292, 152, 322, 160);
      g.quadraticCurveTo(350, 168, 358, 186);
      g.closePath(); g.fill();
      for (var i = 0; i < 4; i++) {
        var sx = 272 + i * 16;
        g.beginPath();
        g.moveTo(sx, 142 + (i % 2) * 6);
        g.lineTo(sx + 3, 154 + (i % 2) * 8);
        g.lineTo(sx + 6, 142 + (i % 2) * 6);
        g.closePath(); g.fill();
      }
      g.strokeStyle = 'rgba(51,86,111,.30)';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-10, 180); g.quadraticCurveTo(120, 174, 250, 182); g.quadraticCurveTo(330, 186, 385, 182); g.stroke();
    }
  };

  /* 九难场景表：色板 + 天幕远山 + 地标 + 地面色 + 氛围 */
  var SCENES = {
    1: { sky: ['#f4eedb', '#e7dfc6'], far: 'rgba(63,107,82,.14)', mid: 'rgba(45,60,48,.22)',
      ink: 'rgba(45,50,42,.35)', tint: 'rgba(63,107,82,.5)', accent: '#3f6b52',
      ground: ['rgba(45,60,48,.10)', 'rgba(63,107,82,.10)', 'rgba(45,60,48,.16)'],
      rowBW: '.055', rayBW: '.055',
      farPts: [[-10, 160], [48, 104], [98, 154], [152, 90], [208, 154], [262, 112], [320, 160], [375, 136]],
      midPts: [[-10, 178], [64, 158], [140, 174], [232, 160], [308, 176], [375, 164]],
      mark: 'fork', amb: 'leaf' },
    2: { sky: ['#f2ecda', '#e5ddc2'], far: 'rgba(122,92,51,.15)', mid: 'rgba(58,50,40,.24)',
      ink: 'rgba(58,50,40,.35)', tint: 'rgba(122,92,51,.5)', accent: '#7a5c33',
      ground: ['rgba(58,50,40,.10)', 'rgba(122,92,51,.10)', 'rgba(58,50,40,.16)'],
      rowBW: '.06', rayBW: '.06',
      farPts: [[-10, 162], [62, 120], [132, 158], [200, 126], [270, 160], [332, 128], [375, 158]],
      midPts: [[-10, 180], [90, 162], [180, 178], [270, 164], [375, 176]],
      mark: 'gate', amb: 'bird' },
    3: { sky: ['#f5efdc', '#e8e0c6'], far: 'rgba(184,137,44,.16)', mid: 'rgba(50,42,30,.24)',
      ink: 'rgba(50,42,30,.36)', tint: 'rgba(184,137,44,.55)', accent: '#b8892c',
      ground: ['rgba(50,42,30,.10)', 'rgba(184,137,44,.10)', 'rgba(50,42,30,.16)'],
      rowBW: '.05', rayBW: '.05',
      farPts: [[-10, 160], [70, 124], [150, 160], [230, 128], [310, 162], [375, 146]],
      midPts: [[-10, 180], [80, 164], [170, 180], [260, 166], [375, 178]],
      mark: 'five', amb: 'bird' },
    4: { sky: ['#f6eeda', '#ecd9ba'], far: 'rgba(63,107,82,.12)', mid: 'rgba(52,48,36,.22)',
      ink: 'rgba(52,48,36,.36)', tint: 'rgba(168,50,42,.4)', accent: '#a8322a',
      ground: ['rgba(52,48,36,.10)', 'rgba(168,50,42,.07)', 'rgba(52,48,36,.15)'],
      rowBW: '.055', rayBW: '.05',
      farPts: [[-10, 162], [80, 132], [160, 162], [240, 134], [320, 162], [375, 150]],
      midPts: [[-10, 180], [100, 168], [200, 182], [300, 170], [375, 178]],
      mark: 'village', amb: 'lantern', lights: [[252, 172], [298, 176], [330, 166]] },
    5: { sky: ['#f3ead3', '#e3d6b4'], far: 'rgba(122,92,51,.14)', mid: 'rgba(96,72,40,.24)',
      ink: 'rgba(96,72,40,.38)', tint: 'rgba(51,86,111,.45)', accent: '#7a5c33',
      ground: ['rgba(96,72,40,.10)', 'rgba(122,92,51,.12)', 'rgba(96,72,40,.17)'],
      rowBW: '.06', rayBW: '.06',
      farPts: [[-10, 164], [70, 138], [140, 164], [210, 142], [280, 164], [340, 144], [375, 158]],
      midPts: [[-10, 182], [90, 172], [180, 184], [270, 174], [375, 182]],
      mark: 'dune', amb: 'shimmer' },
    6: { sky: ['#f2e6c4', '#e0d0a0'], far: 'rgba(122,92,51,.18)', mid: 'rgba(88,64,32,.26)',
      ink: 'rgba(88,64,32,.4)', tint: 'rgba(122,92,51,.55)', accent: '#7a5c33',
      ground: ['rgba(88,64,32,.11)', 'rgba(122,92,51,.13)', 'rgba(88,64,32,.18)'],
      rowBW: '.065', rayBW: '.065',
      farPts: [[-10, 160], [80, 130], [160, 160], [240, 134], [320, 162], [375, 148]],
      midPts: [[-10, 180], [96, 166], [190, 182], [282, 168], [375, 180]],
      mark: 'wind', amb: 'sand' },
    7: { sky: ['#edeae0', '#d9d4c6'], far: 'rgba(90,94,100,.14)', mid: 'rgba(42,44,48,.26)',
      ink: 'rgba(42,44,48,.4)', tint: 'rgba(90,94,100,.5)', accent: '#5a5e64',
      ground: ['rgba(42,44,48,.10)', 'rgba(90,94,100,.10)', 'rgba(42,44,48,.16)'],
      rowBW: '.06', rayBW: '.06',
      farPts: [[-10, 164], [70, 134], [150, 164], [230, 138], [310, 164], [375, 150]],
      midPts: [[-10, 182], [90, 170], [180, 184], [270, 172], [375, 182]],
      mark: 'bone', amb: 'ash' },
    8: { sky: ['#eef0e8', '#d6ded6'], far: 'rgba(51,86,111,.16)', mid: 'rgba(28,44,52,.26)',
      ink: 'rgba(28,44,52,.4)', tint: 'rgba(51,86,111,.55)', accent: '#33566f',
      ground: ['rgba(28,44,52,.10)', 'rgba(51,86,111,.10)', 'rgba(28,44,52,.16)'],
      rowBW: '.055', rayBW: '.055',
      farPts: [[-10, 162], [66, 108], [140, 160], [214, 114], [290, 162], [348, 134], [375, 156]],
      midPts: [[-10, 180], [90, 160], [180, 182], [270, 166], [375, 180]],
      mark: 'snake', amb: 'mist' },
    9: { sky: ['#e9ecf1', '#c8d2da'], far: 'rgba(51,86,111,.20)', mid: 'rgba(24,30,38,.32)',
      ink: 'rgba(24,30,38,.42)', tint: 'rgba(51,86,111,.55)', accent: '#33566f',
      ground: ['rgba(24,30,38,.12)', 'rgba(51,86,111,.10)', 'rgba(24,30,38,.18)'],
      rowBW: '.05', rayBW: '.07',
      farPts: [[-10, 160], [74, 112], [150, 160], [226, 116], [302, 162], [375, 140]],
      midPts: [[-10, 180], [90, 162], [180, 182], [270, 168], [375, 180]],
      mark: 'moon', amb: 'ripple' }
  };

  /* ---------- 离屏缓存层 ---------- */
  var cache = { id: 0, sky: null, land: null, gnd: null, fore: null };

  /* 远山 pts 拉伸到 750 tile 宽，首尾对齐消接缝 */
  function stretch(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) out.push([pts[i][0] * 2, pts[i][1]]);
    out[0][0] = -20;
    out[out.length - 1][0] = 770;
    var ym = (out[0][1] + out[out.length - 1][1]) / 2;
    out[0][1] = ym;
    out[out.length - 1][1] = ym;
    return out;
  }

  function mkCanvas(w, h, dpr) {
    var oc = document.createElement('canvas');
    oc.width = Math.round(w * dpr);
    oc.height = Math.round(h * dpr);
    var g = oc.getContext('2d');
    g.scale(dpr, dpr);
    return { c: oc, g: g };
  }

  /* 天空层：渐变 + 远山（750×208） */
  function paintSky(g, sc) {
    var grad = g.createLinearGradient(0, 0, 0, 210);
    grad.addColorStop(0, sc.sky[0]);
    grad.addColorStop(1, sc.sky[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, 750, 208);
    smoothFill(g, stretch(sc.farPts), sc.far, 192);
    smoothFill(g, stretch(sc.midPts), sc.mid, 192);
    if (sc.mark === 'moon') {
      // 波月洞冷月：随天空慢速滑过
      var mg = g.createRadialGradient(520, 96, 8, 520, 96, 44);
      mg.addColorStop(0, 'rgba(246,243,234,1)');
      mg.addColorStop(0.82, 'rgba(242,240,230,.95)');
      mg.addColorStop(1, 'rgba(242,240,230,0)');
      g.fillStyle = mg;
      g.beginPath(); g.arc(520, 96, 44, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(51,86,111,.28)';
      g.lineWidth = 1;
      g.beginPath(); g.arc(520, 96, 33, 0, Math.PI * 2); g.stroke();
    }
  }

  /* 地标条带：世界宽 1480，沿途重复出现（1:1 视差） */
  /* 沿途小景物种类（按地标类型映射） */
  var DECOR_KIND = {
    fork: ['tree', 'tree', 'grass'], gate: ['rock', 'grass', 'rock'],
    five: ['rock', 'tree', 'grass'], village: ['post', 'post', 'tree'],
    dune: ['grass', 'rock', 'grass'], wind: ['tree', 'grass', 'rock'],
    bone: ['rock', 'grass', 'rock'], snake: ['rock', 'tree', 'rock'],
    moon: ['rock', 'grass', 'post']
  };
  /* 单个沿途小景物：剪影小树 / 立石 / 草簇 / 木桩石灯 */
  function procDecor(g, x, sc, kind, k) {
    var h = hash(k * 7.31);
    if (kind === 'tree') {
      pine(g, x, 187, 13 + h * 13, sc.mid);
    } else if (kind === 'rock') {
      g.fillStyle = sc.mid;
      g.beginPath();
      g.moveTo(x - 4 - h * 3, 187);
      g.lineTo(x - 1 + h * 2, 178 - h * 6);
      g.lineTo(x + 3 + h * 2, 187);
      g.closePath(); g.fill();
      g.strokeStyle = sc.tint; g.lineWidth = 0.8; g.globalAlpha = 0.6;
      g.beginPath(); g.moveTo(x - 1, 181 - h * 4); g.lineTo(x + 2, 187); g.stroke();
      g.globalAlpha = 1;
    } else if (kind === 'grass') {
      g.strokeStyle = sc.ink; g.lineWidth = 1;
      for (var i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(x + i * 2.6, 187);
        g.quadraticCurveTo(x + i * 4, 182 - h * 3, x + i * 6, 179 - h * 3);
        g.stroke();
      }
    } else {
      // post：木桩石灯
      g.fillStyle = sc.mid;
      g.fillRect(x - 0.9, 176, 1.8, 11);
      g.fillRect(x - 2.6, 174.6, 5.2, 2);
      if (h > 0.5) {
        g.fillStyle = sc.tint; g.globalAlpha = 0.5;
        g.fillRect(x - 1.4, 175.6, 2.8, 1.4);
        g.globalAlpha = 1;
      }
    }
  }
  function paintLand(g, sc) {
    var mark = MARKS[sc.mark];
    // 沿途小景物：每 115px 一个，避开地标 60px，错位抖动
    var kinds = DECOR_KIND[sc.mark] || ['grass', 'rock'];
    for (var d = 40; d < WORLD_W; d += 115) {
      var nearMark = false;
      for (var mi = 0; mi < ANCHORS.length; mi++) {
        if (Math.abs(d - ANCHORS[mi]) < 60) { nearMark = true; break; }
      }
      if (nearMark) continue;
      var kk = d / 115;
      var kind = kinds[Math.floor(hash(kk * 5.13) * kinds.length) % kinds.length];
      procDecor(g, d + (hash(kk * 9.7) * 60 - 30), sc, kind, kk);
    }
    if (!mark) return;
    ANCHORS.forEach(function (ax, i) {
      g.save();
      g.translate(ax - 190, 0);
      var k = i === ANCHORS.length - 1 ? 1.12 : (i === 1 ? 0.92 : 1);
      if (k !== 1) {
        g.translate(190, 186);
        g.scale(k, k);
        g.translate(-190, -186);
      }
      mark(g, sc);
      g.restore();
    });
  }

  /* 地面基底：渐变 + 中央漏斗 + 行线（钉屏 375×254） */
  function paintGnd(g, sc) {
    g.translate(0, -HORIZON);
    var grad = g.createLinearGradient(0, 186, 0, H);
    grad.addColorStop(0, sc.ground[0]);
    grad.addColorStop(0.45, sc.ground[1]);
    grad.addColorStop(1, sc.ground[2]);
    g.fillStyle = grad;
    g.fillRect(0, 186, W, H - 186);
    g.fillStyle = 'rgba(246,243,234,.10)';
    g.beginPath();
    g.moveTo(VPX, VPY); g.lineTo(52, H); g.lineTo(338, H);
    g.closePath(); g.fill();
    // 官道砂土带（中轴纵深导向）
    var road = g.createLinearGradient(0, 186, 0, H);
    road.addColorStop(0, 'rgba(122,92,51,0)');
    road.addColorStop(0.5, 'rgba(122,92,51,.05)');
    road.addColorStop(1, 'rgba(122,92,51,.09)');
    g.fillStyle = road;
    g.beginPath();
    g.moveTo(VPX - 4, VPY); g.lineTo(96, H); g.lineTo(280, H); g.lineTo(VPX + 4, VPY);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,27,22,' + sc.rowBW + ')';
    g.lineWidth = 1;
    for (var k = 1; k <= 7; k++) {
      var y = rowY(k);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
  }

  /* 前景近景 tile：高大剪影（视差掠动景深）+ 墨块 + 草簇 + 各关左缘装饰（750×140，y306-446） */
  /* 水墨墨团树：主干微曲 + 2-3 团冠部，比三角松树自然 */
  function foreTree(g, x, base, s, col) {
    g.strokeStyle = col; g.fillStyle = col;
    g.lineWidth = Math.max(2, s * 0.07); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x - s * 0.10, base - s * 0.35, x + s * 0.03, base - s * 0.62); g.stroke();
    g.beginPath(); g.ellipse(x + s * 0.03, base - s * 0.68, s * 0.34, s * 0.18, -0.15, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x - s * 0.16, base - s * 0.56, s * 0.22, s * 0.13, 0.25, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + s * 0.20, base - s * 0.54, s * 0.18, s * 0.11, 0.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + s * 0.01, base - s * 0.80, s * 0.20, s * 0.12, 0.05, 0, Math.PI * 2); g.fill();
  }
  function paintFore(g, sc) {
    g.translate(0, -306);
    // 高大前景剪影：树/石/枯枝/芦苇，掠过屏幕底部带来景深与速度感
    var bigKind = (sc.mark === 'wind' || sc.mark === 'bone') ? 'gnarl' : (sc.mark === 'dune' ? 'reed' : 'tree');
    var bigs = [
      { x: 36, kind: bigKind, s: 58, a: 0.38 },
      { x: 118, kind: 'rock', s: 32, a: 0.30 },
      { x: 208, kind: bigKind, s: 72, a: 0.42 },
      { x: 300, kind: 'rock', s: 44, a: 0.34 },
      { x: 378, kind: bigKind, s: 48, a: 0.32 },
      { x: 470, kind: 'rock', s: 26, a: 0.28 },
      { x: 556, kind: bigKind, s: 66, a: 0.40 },
      { x: 645, kind: 'rock', s: 38, a: 0.33 },
      { x: 712, kind: bigKind, s: 52, a: 0.35 }
    ];
    bigs.forEach(function (b, i) {
      var base = 446, col = 'rgba(30,27,22,' + b.a + ')';
      if (b.kind === 'rock') {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(b.x - b.s * 0.55, base);
        g.quadraticCurveTo(b.x - b.s * 0.3, base - b.s * 0.85, b.x, base - b.s);
        g.quadraticCurveTo(b.x + b.s * 0.32, base - b.s * 0.8, b.x + b.s * 0.5, base);
        g.closePath(); g.fill();
      } else if (b.kind === 'reed') {
        g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round';
        for (var r = -2; r <= 2; r++) {
          g.beginPath();
          g.moveTo(b.x + r * 4, base);
          g.quadraticCurveTo(b.x + r * 6 - 6, base - b.s * 0.5, b.x + r * 8 - 10, base - b.s * (0.62 + 0.09 * (r % 2 ? 1 : 0)));
          g.stroke();
        }
      } else if (b.kind === 'gnarl') {
        g.strokeStyle = col; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(b.x, base); g.quadraticCurveTo(b.x - 6, base - b.s * 0.55, b.x + 4, base - b.s * 0.85); g.stroke();
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(b.x - 1, base - b.s * 0.6); g.quadraticCurveTo(b.x + 14, base - b.s * 0.72, b.x + 22, base - b.s * 0.66); g.stroke();
        g.beginPath(); g.moveTo(b.x + 1, base - b.s * 0.5); g.quadraticCurveTo(b.x - 12, base - b.s * 0.62, b.x - 18, base - b.s * 0.78); g.stroke();
      } else {
        foreTree(g, b.x, base, b.s, col);
      }
    });
    var clusters = [10, 262, 512, 742];
    clusters.forEach(function (cx, i) {
      var a = i % 2 ? '.05' : '.065';
      smoothFill(g, [[cx - 12, 442], [cx + 10, 421], [cx + 36, 434], [cx + 52, 442]], 'rgba(30,27,22,' + a + ')', H + 6);
      smoothFill(g, [[cx - 14, 440], [cx + 2, 427], [cx + 20, 437], [cx + 30, 442]], 'rgba(30,27,22,.04)', H + 6);
    });
    g.strokeStyle = 'rgba(30,27,22,.20)';
    g.lineWidth = 1;
    g.lineCap = 'round';
    [[120, 396], [300, 414], [450, 400], [620, 420], [700, 408]].forEach(function (p, i) {
      var h = 5 + (i % 3) * 2;
      g.beginPath(); g.moveTo(p[0] - 2, p[1]); g.quadraticCurveTo(p[0] - 1, p[1] - h, p[0] + 1, p[1] - h - 1); g.stroke();
      g.beginPath(); g.moveTo(p[0] + 3, p[1]); g.quadraticCurveTo(p[0] + 4, p[1] - h + 1, p[0] + 6, p[1] - h); g.stroke();
    });
    if (sc.mark === 'dune') {
      // 流沙河 · 芦苇滩
      g.strokeStyle = sc.ink;
      g.lineWidth = 1.2;
      [[170, 420], [184, 428], [196, 414], [540, 422], [554, 430], [566, 416]].forEach(function (p, i) {
        g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] - 3, p[1] - 14, p[0] + 2 - i, p[1] - 24); g.stroke();
        g.beginPath(); g.moveTo(p[0] + 1, p[1] - 12); g.quadraticCurveTo(p[0] + 7, p[1] - 16, p[0] + 9, p[1] - 20); g.stroke();
      });
    } else if (sc.mark === 'wind') {
      // 黄风岭 · 怪树俯身迎风
      g.strokeStyle = sc.mid;
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(240, 416); g.quadraticCurveTo(236, 362, 250, 330); g.stroke();
      g.beginPath(); g.moveTo(250, 330); g.quadraticCurveTo(264, 318, 272, 306); g.stroke();
      g.beginPath(); g.moveTo(244, 348); g.quadraticCurveTo(230, 336, 226, 322); g.stroke();
    } else if (sc.mark === 'bone') {
      // 白虎岭 · 兽骨
      g.strokeStyle = 'rgba(214,206,188,.95)';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(246, 408); g.lineTo(272, 402); g.stroke();
      g.fillStyle = 'rgba(214,206,188,.95)';
      [[246, 408], [272, 402]].forEach(function (p) {
        g.beginPath(); g.arc(p[0], p[1], 2.6, 0, Math.PI * 2); g.fill();
      });
    }
  }

  function ensure(id) {
    if (cache.id === id && cache.sky) return;
    var sc = SCENES[id] || SCENES[1];
    var a = mkCanvas(750, 208, 2);
    paintSky(a.g, sc);
    var b = mkCanvas(WORLD_W, 192, 2);
    paintLand(b.g, sc);
    var d = mkCanvas(W, H - HORIZON, 2);
    paintGnd(d.g, sc);
    var e = mkCanvas(750, 140, 2);
    paintFore(e.g, sc);
    cache = { id: id, sky: a.c, land: b.c, gnd: d.c, fore: e.c };
  }

  /* ---------- 世界滚动：射线 + 四带散布 ---------- */
  function drawRays(c, camX, sc) {
    var base = parseFloat(sc.rayBW);
    var k0 = Math.floor((camX - RAY_R) / RAY_R);
    var k1 = Math.ceil((camX + W + RAY_R) / RAY_R);
    for (var k = k0; k <= k1; k++) {
      var sx = k * RAY_R - camX;
      if (sx < -RAY_R || sx > W + RAY_R) continue;
      var strong = ((k % 4) + 4) % 4 === 0;
      var a = base * 1.7;
      var rg = c.createLinearGradient(VPX, VPY, sx, H);
      rg.addColorStop(0, 'rgba(30,27,22,0)');
      rg.addColorStop(1, 'rgba(30,27,22,' + a.toFixed(3) + ')');
      c.strokeStyle = rg;
      c.lineWidth = strong ? 1.3 : 1;
      c.beginPath(); c.moveTo(VPX, VPY); c.lineTo(sx, H); c.stroke();
    }
  }

  /* 四带贴地散布：哈希网格，随 camX 1:1 滚动（近处按 gx 加速） */
  var BANDS = [
    { y: 200, span: 14, ds: 36 },
    { y: 246, span: 30, ds: 46 },
    { y: 306, span: 26, ds: 52 },
    { y: 396, span: 44, ds: 64 }
  ];
  function drawScatter(c, camX, sc) {
    c.lineCap = 'round';
    for (var bi = 0; bi < BANDS.length; bi++) {
      var b = BANDS[bi];
      var off = camX;
      var k0 = Math.floor((off - 30) / b.ds);
      var k1 = Math.ceil((off + W + 30) / b.ds);
      for (var k = k0; k <= k1; k++) {
        var h = hash(k * 12.9898 + bi * 78.233);
        if (h < 0.3) continue;
        var y = b.y + hash(k * 3.3 + bi * 1.9 + 2) * b.span;
        var x = k * b.ds - off;
        var s = 0.55 + 1.45 * norm(y);
        var na = 0.13 + 0.27 * norm(y);          // 远淡近浓
        var h2 = hash(k * 39.346 + bi * 11.135);
        if (h2 < 0.52) {
          // 草丛簇（2-3 叶）
          var hgt = (4 + h * 4) * s;
          c.strokeStyle = 'rgba(30,27,22,' + na.toFixed(3) + ')';
          c.lineWidth = 0.9 * s;
          c.beginPath(); c.moveTo(x - 1.5 * s, y); c.quadraticCurveTo(x - s, y - hgt, x + s, y - hgt - s); c.stroke();
          c.beginPath(); c.moveTo(x + 2.5 * s, y); c.quadraticCurveTo(x + 3 * s, y - hgt + s, x + 4.5 * s, y - hgt); c.stroke();
          if (h > 0.6) {
            c.beginPath(); c.moveTo(x + s, y); c.quadraticCurveTo(x + 1.2 * s, y - hgt * 0.8, x - 0.2 * s, y - hgt * 1.1); c.stroke();
          }
        } else if (h2 < 0.82) {
          // 碎石（单粒或三粒组）
          c.fillStyle = 'rgba(88,70,48,' + (na * 1.5).toFixed(3) + ')';
          c.beginPath(); c.ellipse(x, y, (2.2 + h * 1.8) * s, (1.1 + h) * s, 0.3, 0, Math.PI * 2); c.fill();
          if (h > 0.72) {
            c.beginPath(); c.ellipse(x + 3.4 * s, y + 1.2 * s, 1.4 * s, 0.8 * s, -0.2, 0, Math.PI * 2); c.fill();
          }
        } else {
          // 野花
          c.fillStyle = sc.tint;
          c.globalAlpha = 0.35 + 0.25 * norm(y);
          c.beginPath(); c.arc(x, y - 2 * s, 1.1 * s, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(x + 2.6 * s, y + s, 0.9 * s, 0, Math.PI * 2); c.fill();
          c.globalAlpha = 1;
        }
      }
    }
  }

  /* 地平雾带（钉屏柔化天地缝合） */
  function drawFog(c) {
    var fog = c.createLinearGradient(0, 166, 0, 208);
    fog.addColorStop(0, 'rgba(246,243,234,0)');
    fog.addColorStop(0.52, 'rgba(246,243,234,.38)');
    fog.addColorStop(1, 'rgba(246,243,234,0)');
    c.fillStyle = fog;
    c.fillRect(0, 166, W, 42);
  }

  /* ---------- 动态氛围 ---------- */
  function drawCloud(c, x, y, s, a, flip) {
    c.save();
    c.translate(x, y);
    if (flip) c.scale(-1, 1);
    c.strokeStyle = 'rgba(30,27,22,' + a.toFixed(3) + ')';
    c.lineWidth = 1.1;
    c.beginPath(); c.arc(s, 0, s, Math.PI, Math.PI * 1.72); c.stroke();
    c.beginPath(); c.arc(s * 2.3, 0, s * 0.66, Math.PI * 1.08, Math.PI * 1.8); c.stroke();
    c.beginPath(); c.arc(-s * 0.1, s * 0.35, s * 0.34, Math.PI * 0.15, Math.PI * 1.75); c.stroke();
    c.restore();
  }

  function drawBird(c, x, y, s, flap) {
    c.strokeStyle = 'rgba(30,27,22,.4)';
    c.lineWidth = 1.1;
    c.lineCap = 'round';
    var lift = s * (0.35 + flap * 0.35);
    c.beginPath();
    c.moveTo(x - s, y);
    c.quadraticCurveTo(x - s * 0.45, y - lift, x, y - s * 0.1);
    c.quadraticCurveTo(x + s * 0.45, y - lift, x + s, y);
    c.stroke();
  }

  function drawAmbient(c, t, camX, sc) {
    for (var i = 0; i < 3; i++) {
      var cx = ((t * (5 + i * 2) + i * 160) % (W + 120)) - 60;
      drawCloud(c, cx, 46 + i * 24, 12 + i * 3, 0.08 + i * 0.02, i % 2 === 1);
    }
    for (var b = 0; b < 3; b++) {
      var bx = W + 40 - ((t * (14 + b * 3) + b * 130) % (W + 90));
      var by = 66 + b * 14 + Math.sin(t * 0.9 + b * 2) * 5;
      drawBird(c, bx, by, 4.2 - b * 0.7, Math.sin(t * 4 + b * 1.7));
    }
    if (sc.amb === 'leaf') {
      for (var li = 0; li < 7; li++) {
        var lx = W + 20 - wrap(t * (12 + li * 4) + li * 67 - camX, W + 60);
        var ly = 70 + ((li * 47 + t * (16 + li * 3)) % 240) + Math.sin(t * 1.6 + li) * 8;
        c.fillStyle = 'rgba(63,107,82,' + (0.25 + (li % 3) * 0.08) + ')';
        c.save();
        c.translate(lx, ly);
        c.rotate(Math.sin(t * 2 + li) * 0.8 + 0.4);
        c.beginPath(); c.ellipse(0, 0, 2.6, 1.1, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    } else if (sc.amb === 'sand') {
      // 飞沙：q 从近到远（y 400→210），近大远小，随队伍横掠
      for (var si = 0; si < 9; si++) {
        var q = (t * 0.10 + si * 0.12) % 1;
        var sy = 400 - 190 * q;
        var sx2 = -35 + wrap(t * (46 + si * 7) + si * 57 - camX, W + 70);
        var sn = norm(sy), sl = (14 + (si % 4) * 6) * (0.55 + 1.45 * sn);
        var sa = (0.13 + 0.07 * Math.sin(t * 2.4 + si * 1.3)) * (0.4 + 0.6 * (1 - sn));
        c.strokeStyle = 'rgba(122,92,51,' + Math.max(0.02, sa).toFixed(3) + ')';
        c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(sx2, sy); c.quadraticCurveTo(sx2 + sl * 0.5, sy - 2, sx2 + sl, sy - 1); c.stroke();
      }
    } else if (sc.amb === 'shimmer') {
      for (var mi = 0; mi < 5; mi++) {
        var ph = (t * 0.5 + mi * 0.21) % 1;
        var mx = 60 + wrap(mi * 67 + t * 6 - camX, 300);
        var my = 344 + (mi % 3) * 14;
        c.strokeStyle = 'rgba(51,86,111,' + (0.22 * (1 - ph)).toFixed(3) + ')';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(mx - 14 - 10 * ph, my);
        c.quadraticCurveTo(mx, my - 3, mx + 14 + 10 * ph, my);
        c.stroke();
      }
    } else if (sc.amb === 'lantern') {
      // 村庄灯笼：按世界锚点重放，随 camX 滚动
      ANCHORS.forEach(function (ax, ai) {
        (sc.lights || []).forEach(function (p, i2) {
          var sx3 = ax - 190 + p[0] - camX;
          if (sx3 < -16 || sx3 > W + 16) return;
          var la = 0.4 + 0.3 * Math.sin(t * 3 + i2 * 2.1 + ai);
          c.fillStyle = 'rgba(168,50,42,' + la.toFixed(3) + ')';
          c.beginPath(); c.arc(sx3, p[1] + 4, 2, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(168,50,42,' + (la * 0.5).toFixed(3) + ')';
          c.lineWidth = 1;
          c.beginPath(); c.arc(sx3, p[1] + 4, 4.5, 0, Math.PI * 2); c.stroke();
        });
      });
    } else if (sc.amb === 'ash') {
      for (var ai2 = 0; ai2 < 6; ai2++) {
        var ax2 = W + 20 - wrap(t * (8 + ai2 * 3) + ai2 * 71 - camX, W + 60);
        var ay = 80 + ((ai2 * 53 + t * (12 + ai2 * 2)) % 260) + Math.sin(t * 1.2 + ai2 * 2) * 10;
        c.fillStyle = 'rgba(230,226,214,' + (0.5 + 0.2 * Math.sin(t * 2 + ai2)).toFixed(3) + ')';
        c.beginPath(); c.arc(ax2, ay, 1.3 + (ai2 % 2) * 0.7, 0, Math.PI * 2); c.fill();
      }
    } else if (sc.amb === 'mist') {
      // 雾带贴地平线飘
      for (var mi2 = 0; mi2 < 4; mi2++) {
        var mxx = -80 + wrap(t * (8 + mi2 * 3) + mi2 * 120 - camX * 0.6, W + 160);
        var myy = 194 + mi2 * 14;
        c.strokeStyle = 'rgba(230,235,232,.30)';
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(mxx, myy);
        c.quadraticCurveTo(mxx + 40, myy - 6, mxx + 90, myy);
        c.stroke();
      }
    } else if (sc.amb === 'ripple') {
      for (var ri = 0; ri < 6; ri++) {
        var rx = 40 + wrap(ri * 63 + t * 8 - camX, 320);
        var ry = 356 + (ri % 4) * 12;
        var ra = 0.14 + 0.10 * Math.sin(t * 2 + ri * 1.8);
        c.strokeStyle = 'rgba(190,205,214,' + Math.max(0.05, ra).toFixed(3) + ')';
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(rx - 12, ry); c.quadraticCurveTo(rx, ry - 2.5, rx + 12, ry); c.stroke();
      }
    }
  }

  /* ---------- AI 底图（等距厚涂）：加载失败自动回退旧程序化场景 ---------- */
  var PLATE_BASE = 'assets/bg/s';
  var plates = {};

  function preload(id) {
    if (plates[id]) return plates[id];
    var st = { img: new Image(), ready: false, failed: false };
    st.img.onload = function () { st.ready = true; };
    st.img.onerror = function () { st.failed = true; };
    st.img.src = PLATE_BASE + id + '.webp';
    plates[id] = st;
    return st;
  }

  /* 世界 375×440 → 源图采样：世界地平线 HORIZON 对齐源图 hzR 处，横向 1:1 跟随相机 */
  function drawPlate(c, img, camX, hzR) {
    var K = img.width / WORLD_W;
    var sw = W * K, sh = H * K;
    var sy = img.height * (hzR || 0.42) - HORIZON * K;
    sy = Math.max(0, Math.min(img.height - sh, sy));
    var sx = Math.max(0, Math.min(img.width - sw, camX * K));
    c.imageSmoothingEnabled = true;
    try { c.imageSmoothingQuality = 'high'; } catch (e) {}
    c.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  }

  function drawVignette(c) {
    var vg = c.createRadialGradient(188, 248, 160, 188, 248, 340);
    vg.addColorStop(0, 'rgba(30,27,22,0)');
    vg.addColorStop(1, 'rgba(30,27,22,.10)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  /* ---------- 总调度：一次画完整屏 ---------- */
  function draw(c, id, camX, t) {
    id = id || 1;
    camX = camX || 0;
    t = t || 0;
    ensure(id);
    var sc = SCENES[id] || SCENES[1];
    var plate = preload(id);
    if (plate.ready && !plate.failed) {
      // AI 底图：一张厚涂场景 + 氛围粒子 + 暗角
      drawPlate(c, plate.img, camX, sc.hzR);
      drawAmbient(c, t, camX, sc);
      drawVignette(c);
      return;
    }
    // 旧程序化水墨场景（未加载完成 / 加载失败）
    var oS = wrap(camX * 0.22, 750);
    c.drawImage(cache.sky, -oS, 0, 750, 208);
    c.drawImage(cache.sky, 750 - oS, 0, 750, 208);
    c.drawImage(cache.land, -camX, 0, WORLD_W, 192);
    drawFog(c);
    c.drawImage(cache.gnd, 0, HORIZON, W, H - HORIZON);
    drawRays(c, camX, sc);
    drawScatter(c, camX, sc);
    drawAmbient(c, t, camX, sc);
    var oF = wrap(camX * 1.15, 750);
    c.drawImage(cache.fore, -oF, 306, 750, 140);
    c.drawImage(cache.fore, 750 - oF, 306, 750, 140);
    drawVignette(c);
  }

  return { draw: draw, preload: preload };
})();
