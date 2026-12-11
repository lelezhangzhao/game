/* 场景美术：九难水墨战场（XY.Scene.bg(stageId) / XY.Scene.ambient(c, t)） */
XY.Scene = (function () {
  var W = 375, H = 440;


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

  function qPt(p0, p1, p2, t) {
    var it = 1 - t;
    return {
      x: it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0],
      y: it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1]
    };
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

  /* 地标剪影：一难一景 */
  var MARKS = {
    fork: function (g, sc) {
      // 双叉岭 · 松林夹道 + 岔路木牌
      pine(g, 34, 302, 30, sc.mid);
      pine(g, 58, 294, 20, sc.far);
      pine(g, 340, 300, 26, sc.mid);
      pine(g, 316, 292, 17, sc.far);
      g.strokeStyle = sc.ink;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(97, 302); g.lineTo(99, 274); g.stroke();
      g.fillStyle = sc.ink;
      g.fillRect(87, 268, 24, 8);
      g.fillStyle = 'rgba(246,243,234,.85)';
      g.font = '6px serif';
      g.textAlign = 'center';
      g.fillText('叉', 99, 275);
    },
    gate: function (g, sc) {
      // 两界山 · 中裂双峰（崖壁 + 裂缝云雾）
      g.fillStyle = sc.mid;
      g.beginPath();
      g.moveTo(110, 246); g.lineTo(138, 150); g.lineTo(152, 168); g.lineTo(170, 88);
      g.lineTo(188, 140); g.lineTo(200, 246);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(212, 246); g.lineTo(226, 132); g.lineTo(244, 158); g.lineTo(262, 84);
      g.lineTo(282, 150); g.lineTo(302, 246);
      g.closePath(); g.fill();
      // 崖壁皴笔
      g.strokeStyle = sc.ink;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(160, 120); g.lineTo(150, 170); g.lineTo(158, 212); g.stroke();
      g.beginPath(); g.moveTo(176, 150); g.lineTo(170, 196); g.stroke();
      g.beginPath(); g.moveTo(244, 150); g.lineTo(254, 186); g.lineTo(250, 216); g.stroke();
      g.beginPath(); g.moveTo(270, 130); g.lineTo(266, 170); g.stroke();
      // 裂缝云雾
      g.strokeStyle = 'rgba(246,243,234,.9)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(190, 176); g.quadraticCurveTo(202, 168, 214, 176); g.stroke();
      g.beginPath(); g.moveTo(186, 198); g.quadraticCurveTo(202, 190, 218, 198); g.stroke();
    },
    five: function (g, sc) {
      // 五行山 · 佛手五柱
      var xs = [146, 176, 206, 236, 266], hs = [58, 86, 100, 86, 58];
      g.fillStyle = sc.mid;
      xs.forEach(function (x, i) {
        var top = 224 - hs[i];
        g.beginPath();
        g.moveTo(x - 13, 226);
        g.quadraticCurveTo(x - 15, top, x, top - 4);
        g.quadraticCurveTo(x + 15, top, x + 13, 226);
        g.closePath();
        g.fill();
      });
      g.strokeStyle = 'rgba(184,137,44,.45)';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(206, 112, 20, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      g.beginPath(); g.arc(206, 104, 27, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      // 柱脚云海
      g.strokeStyle = 'rgba(246,243,234,.85)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(120, 224); g.quadraticCurveTo(206, 214, 292, 224); g.stroke();
    },
    village: function (g, sc) {
      // 高老庄 · 屋舍宝塔
      house(g, 246, 242, 42, 20, sc.mid);
      house(g, 292, 244, 28, 14, sc.far);
      pagoda(g, 330, 244, sc.mid);
      g.strokeStyle = sc.ink;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(34, 272); g.quadraticCurveTo(80, 266, 126, 274); g.stroke();
      g.beginPath(); g.moveTo(30, 284); g.quadraticCurveTo(78, 278, 128, 286); g.stroke();
      g.beginPath(); g.moveTo(38, 296); g.quadraticCurveTo(82, 290, 124, 298); g.stroke();
    },
    dune: function (g, sc) {
      // 流沙河 · 沙丘叠浪 + 芦苇
      smoothFill(g, [[-10, 322], [70, 310], [150, 324], [240, 308], [320, 322], [385, 314]], 'rgba(122,92,51,.16)');
      smoothFill(g, [[-10, 352], [90, 340], [190, 354], [290, 340], [385, 352]], 'rgba(122,92,51,.10)');
      g.strokeStyle = 'rgba(51,86,111,.25)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-10, 340);
      g.quadraticCurveTo(120, 332, 250, 342);
      g.quadraticCurveTo(330, 348, 385, 342);
      g.stroke();
      g.strokeStyle = sc.ink;
      g.lineWidth = 1.2;
      g.lineCap = 'round';
      [[30, 398], [52, 406], [74, 400]].forEach(function (p, i) {
        g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] - 3, p[1] - 14, p[0] + 2 - i, p[1] - 24); g.stroke();
        g.beginPath(); g.moveTo(p[0] + 1, p[1] - 12); g.quadraticCurveTo(p[0] + 7, p[1] - 16, p[0] + 9, p[1] - 20); g.stroke();
      });
    },
    wind: function (g, sc) {
      // 黄风岭 · 大风涡 + 斜风线 + 怪树
      g.strokeStyle = 'rgba(122,92,51,.32)';
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      for (var a = 0; a <= Math.PI * 3.6; a += 0.12) {
        var rr = 4 + a * 4.4;
        var px = 300 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr * 0.62;
        if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
      for (var i = 0; i < 4; i++) {
        g.strokeStyle = 'rgba(122,92,51,' + (0.22 - i * 0.04) + ')';
        g.beginPath();
        g.moveTo(214 + i * 8, 182 + i * 12);
        g.quadraticCurveTo(248 + i * 10, 174 + i * 12, 286 + i * 12, 180 + i * 12);
        g.stroke();
      }
      g.strokeStyle = sc.mid;
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(52, 318); g.quadraticCurveTo(46, 284, 60, 256); g.stroke();
      g.beginPath(); g.moveTo(60, 256); g.quadraticCurveTo(74, 246, 82, 234); g.stroke();
      g.beginPath(); g.moveTo(54, 272); g.quadraticCurveTo(40, 260, 36, 246); g.stroke();
    },
    bone: function (g, sc) {
      // 白虎岭 · 白骨丘 + 枯树爪枝
      g.fillStyle = 'rgba(214,206,188,.92)';
      g.beginPath(); g.ellipse(300, 216, 42, 34, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = sc.mid;
      g.beginPath(); g.ellipse(287, 202, 5, 6.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(313, 202, 5, 6.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(300, 208); g.lineTo(296, 218); g.lineTo(304, 218); g.closePath(); g.fill();
      g.strokeStyle = sc.mid;
      g.lineWidth = 1.2;
      for (var i = -2; i <= 2; i++) {
        g.beginPath(); g.moveTo(300 + i * 6, 224); g.lineTo(300 + i * 6, 230); g.stroke();
      }
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(66, 306); g.lineTo(84, 250); g.stroke();
      for (var k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(84, 258);
        g.quadraticCurveTo(98 + k * 6, 242 - k * 4, 106 + k * 10, 228 - k * 8);
        g.stroke();
      }
    },
    snake: function (g, sc) {
      // 蛇盘山 · 蛇绕孤峰
      g.fillStyle = sc.mid;
      g.beginPath();
      g.moveTo(150, 234); g.lineTo(206, 82); g.lineTo(262, 234);
      g.closePath(); g.fill();
      g.strokeStyle = sc.tint;
      g.lineWidth = 5;
      g.lineCap = 'round';
      [[0, 172], [0, 196], [0, 222]].forEach(function (p, i) {
        g.beginPath();
        g.ellipse(206, p[1], 36 - i * 7, 9, 0.05, Math.PI * 1.06, Math.PI * 1.94);
        g.stroke();
      });
      g.fillStyle = sc.tint;
      g.beginPath(); g.arc(206, 94, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(20,26,32,.8)';
      g.beginPath(); g.arc(203.5, 92, 1.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(208.5, 92, 1.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = sc.tint;
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(206, 101); g.lineTo(206, 106); g.stroke();
      g.beginPath(); g.moveTo(206, 106); g.lineTo(203, 109); g.stroke();
      g.beginPath(); g.moveTo(206, 106); g.lineTo(209, 109); g.stroke();
    },
    moon: function (g, sc) {
      // 波月洞 · 冷月 + 洞窟拱门
      var mg = g.createRadialGradient(292, 96, 8, 292, 96, 44);
      mg.addColorStop(0, 'rgba(246,243,234,1)');
      mg.addColorStop(0.82, 'rgba(242,240,230,.95)');
      mg.addColorStop(1, 'rgba(242,240,230,0)');
      g.fillStyle = mg;
      g.beginPath(); g.arc(292, 96, 44, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(51,86,111,.28)';
      g.lineWidth = 1;
      g.beginPath(); g.arc(292, 96, 33, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(24,30,38,.30)';
      g.beginPath();
      g.moveTo(238, 240);
      g.quadraticCurveTo(258, 160, 328, 168);
      g.quadraticCurveTo(372, 176, 386, 240);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(12,16,22,.32)';
      g.beginPath();
      g.moveTo(270, 240);
      g.quadraticCurveTo(292, 192, 322, 202);
      g.quadraticCurveTo(350, 210, 358, 240);
      g.closePath(); g.fill();
      for (var i = 0; i < 4; i++) {
        var sx = 272 + i * 16;
        g.beginPath();
        g.moveTo(sx, 178 + (i % 2) * 6);
        g.lineTo(sx + 3, 190 + (i % 2) * 8);
        g.lineTo(sx + 6, 178 + (i % 2) * 6);
        g.closePath(); g.fill();
      }
      g.strokeStyle = 'rgba(51,86,111,.30)';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-10, 360); g.quadraticCurveTo(120, 352, 250, 362); g.quadraticCurveTo(330, 368, 385, 362); g.stroke();
    }
  };

  /* 十难场景表：色板 + 天际线 + 地标 + 氛围 */
  var SCENES = {
    1: { sky: ['#f4eedb', '#e7dfc6'], far: 'rgba(63,107,82,.14)', mid: 'rgba(45,60,48,.22)',
      ink: 'rgba(45,50,42,.35)', tint: 'rgba(63,107,82,.5)', accent: '#3f6b52',
      farPts: [[-10, 246], [48, 156], [98, 244], [152, 122], [208, 244], [262, 164], [320, 246], [375, 212]],
      midPts: [[-10, 292], [64, 240], [140, 288], [232, 244], [308, 290], [375, 262]],
      mark: 'fork', amb: 'leaf' },
    2: { sky: ['#f2ecda', '#e5ddc2'], far: 'rgba(122,92,51,.15)', mid: 'rgba(58,50,40,.24)',
      ink: 'rgba(58,50,40,.35)', tint: 'rgba(122,92,51,.5)', accent: '#7a5c33',
      farPts: [[-10, 252], [62, 198], [132, 248], [200, 208], [270, 250], [332, 212], [375, 248]],
      midPts: [[-10, 296], [90, 258], [180, 296], [270, 262], [375, 292]],
      mark: 'gate', amb: 'bird' },
    3: { sky: ['#f5efdc', '#e8e0c6'], far: 'rgba(184,137,44,.16)', mid: 'rgba(50,42,30,.24)',
      ink: 'rgba(50,42,30,.36)', tint: 'rgba(184,137,44,.55)', accent: '#b8892c',
      farPts: [[-10, 250], [70, 206], [150, 250], [230, 210], [310, 252], [375, 232]],
      midPts: [[-10, 296], [80, 262], [170, 298], [260, 264], [375, 296]],
      mark: 'five', amb: 'bird' },
    4: { sky: ['#f6eeda', '#ecd9ba'], far: 'rgba(63,107,82,.12)', mid: 'rgba(52,48,36,.22)',
      ink: 'rgba(52,48,36,.36)', tint: 'rgba(168,50,42,.4)', accent: '#a8322a',
      farPts: [[-10, 252], [80, 218], [160, 254], [240, 220], [320, 254], [375, 236]],
      midPts: [[-10, 298], [100, 268], [200, 300], [300, 270], [375, 296]],
      mark: 'village', amb: 'lantern', lights: [[252, 228], [298, 236], [330, 208]] },
    5: { sky: ['#f3ead3', '#e3d6b4'], far: 'rgba(122,92,51,.14)', mid: 'rgba(96,72,40,.24)',
      ink: 'rgba(96,72,40,.38)', tint: 'rgba(51,86,111,.45)', accent: '#7a5c33',
      farPts: [[-10, 254], [70, 222], [140, 256], [210, 226], [280, 256], [340, 228], [375, 250]],
      midPts: [[-10, 300], [90, 272], [180, 302], [270, 274], [375, 300]],
      mark: 'dune', amb: 'shimmer' },
    6: { sky: ['#f2e6c4', '#e0d0a0'], far: 'rgba(122,92,51,.18)', mid: 'rgba(88,64,32,.26)',
      ink: 'rgba(88,64,32,.4)', tint: 'rgba(122,92,51,.55)', accent: '#7a5c33',
      farPts: [[-10, 250], [80, 212], [160, 252], [240, 216], [320, 254], [375, 234]],
      midPts: [[-10, 298], [96, 266], [190, 300], [282, 268], [375, 298]],
      mark: 'wind', amb: 'sand' },
    7: { sky: ['#edeae0', '#d9d4c6'], far: 'rgba(90,94,100,.14)', mid: 'rgba(42,44,48,.26)',
      ink: 'rgba(42,44,48,.4)', tint: 'rgba(90,94,100,.5)', accent: '#5a5e64',
      farPts: [[-10, 256], [70, 216], [150, 256], [230, 220], [310, 256], [375, 238]],
      midPts: [[-10, 300], [90, 270], [180, 302], [270, 272], [375, 300]],
      mark: 'bone', amb: 'ash' },
    8: { sky: ['#eef0e8', '#d6ded6'], far: 'rgba(51,86,111,.16)', mid: 'rgba(28,44,52,.26)',
      ink: 'rgba(28,44,52,.4)', tint: 'rgba(51,86,111,.55)', accent: '#33566f',
      farPts: [[-10, 252], [66, 190], [140, 252], [214, 196], [290, 254], [348, 218], [375, 246]],
      midPts: [[-10, 298], [90, 260], [180, 300], [270, 266], [375, 298]],
      mark: 'snake', amb: 'mist' },
    9: { sky: ['#e9ecf1', '#c8d2da'], far: 'rgba(51,86,111,.20)', mid: 'rgba(24,30,38,.32)',
      ink: 'rgba(24,30,38,.42)', tint: 'rgba(51,86,111,.55)', accent: '#33566f',
      farPts: [[-10, 250], [74, 196], [150, 252], [226, 200], [302, 254], [375, 224]],
      midPts: [[-10, 298], [90, 262], [180, 300], [270, 268], [375, 298]],
      mark: 'moon', amb: 'ripple' }
  };

  var curId = 1;
  function scene() { return SCENES[curId] || SCENES[1]; }

  /* 路面：土道 + 踏脚石 */
  function paintRoad(c, sc) {
    c.strokeStyle = 'rgba(122,92,51,.14)';
    c.lineWidth = 16;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(40, 388);
    c.quadraticCurveTo(160, 362, 232, 302);
    c.quadraticCurveTo(300, 244, 386, 252);
    c.stroke();
    c.fillStyle = 'rgba(96,72,40,.16)';
    var s1 = [[40, 388], [160, 362], [232, 302]];
    var s2 = [[232, 302], [300, 244], [386, 252]];
    for (var i = 1; i <= 5; i++) {
      var p = qPt(s1[0], s1[1], s1[2], i / 6);
      c.beginPath(); c.ellipse(p.x, p.y, 3.4, 1.7, -0.5, 0, Math.PI * 2); c.fill();
    }
    for (var j = 1; j <= 4; j++) {
      var q = qPt(s2[0], s2[1], s2[2], j / 5);
      c.beginPath(); c.ellipse(q.x, q.y, 3.4, 1.7, -0.9, 0, Math.PI * 2); c.fill();
    }
  }

  /* 地面：草丛 + 碎石 */
  function paintGround(c) {
    c.strokeStyle = 'rgba(30,27,22,.18)';
    c.lineWidth = 1;
    c.lineCap = 'round';
    [[30, 402], [58, 420], [92, 396], [128, 424], [168, 408], [206, 428], [252, 400], [292, 422], [330, 404], [362, 426]].forEach(function (p, i) {
      var h = 5 + (i % 3) * 2;
      c.beginPath(); c.moveTo(p[0] - 2, p[1]); c.quadraticCurveTo(p[0] - 1, p[1] - h, p[0] + 1, p[1] - h - 1); c.stroke();
      c.beginPath(); c.moveTo(p[0] + 3, p[1]); c.quadraticCurveTo(p[0] + 4, p[1] - h + 1, p[0] + 6, p[1] - h); c.stroke();
    });
    c.fillStyle = 'rgba(30,27,22,.14)';
    [[46, 432], [120, 436], [210, 438], [300, 434], [352, 438]].forEach(function (p, i) {
      c.beginPath(); c.ellipse(p[0], p[1], 3 + (i % 2), 1.6, 0.3, 0, Math.PI * 2); c.fill();
    });
  }

  /* 静态场景层：天空、山、地标、路面、前景、暗角 */
  function paintStatic(c, sc) {
    var grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sc.sky[0]);
    grad.addColorStop(1, sc.sky[1]);
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);
    smoothFill(c, sc.farPts, sc.far);
    smoothFill(c, sc.midPts, sc.mid);
    (MARKS[sc.mark] || function () {})(c, sc);
    paintRoad(c, sc);
    paintGround(c);
    smoothFill(c, [[-10, 430], [60, 414], [150, 434], [240, 420], [330, 436], [385, 424]], 'rgba(30,27,22,.09)', H + 10);
    var vg = c.createRadialGradient(W / 2, H * 0.52, H * 0.32, W / 2, H * 0.52, H * 0.78);
    vg.addColorStop(0, 'rgba(30,27,22,0)');
    vg.addColorStop(1, 'rgba(30,27,22,.10)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  var bgCache = null, bgKey = 0;
  function buildBg(id) {
    id = id || 1;
    curId = id;
    if (bgCache && bgKey === id) return bgCache;
    var oc = document.createElement('canvas');
    oc.width = W * 2;
    oc.height = H * 2;
    var g = oc.getContext('2d');
    g.scale(2, 2);
    paintStatic(g, SCENES[id] || SCENES[1]);
    bgCache = oc;
    bgKey = id;
    return oc;
  }

  /* 动态氛围：流云 / 飞鸟 / 各难风物 */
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

  function drawAmbient(c, t) {
    var sc = scene();
    for (var i = 0; i < 3; i++) {
      var cx = ((t * (5 + i * 2) + i * 160) % (W + 120)) - 60;
      drawCloud(c, cx, 52 + i * 26, 12 + i * 3, 0.08 + i * 0.02, i % 2 === 1);
    }
    for (var b = 0; b < 3; b++) {
      var bx = W + 40 - ((t * (14 + b * 3) + b * 130) % (W + 90));
      var by = 74 + b * 16 + Math.sin(t * 0.9 + b * 2) * 5;
      drawBird(c, bx, by, 4.2 - b * 0.7, Math.sin(t * 4 + b * 1.7));
    }
    if (sc.amb === 'leaf') {
      for (var li = 0; li < 7; li++) {
        var lx = W + 20 - ((t * (12 + li * 4) + li * 67) % (W + 60));
        var ly = 70 + ((li * 47 + t * (16 + li * 3)) % 240) + Math.sin(t * 1.6 + li) * 8;
        c.fillStyle = 'rgba(63,107,82,' + (0.25 + (li % 3) * 0.08) + ')';
        c.save();
        c.translate(lx, ly);
        c.rotate(Math.sin(t * 2 + li) * 0.8 + 0.4);
        c.beginPath(); c.ellipse(0, 0, 2.6, 1.1, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    } else if (sc.amb === 'sand') {
      for (var si = 0; si < 9; si++) {
        var sx = ((t * (46 + si * 7) + si * 57) % (W + 70)) - 35;
        var sy = 116 + ((si * 43) % 220);
        var sl = 14 + (si % 4) * 6;
        c.strokeStyle = 'rgba(122,92,51,' + (0.13 + 0.07 * Math.sin(t * 2.4 + si * 1.3)).toFixed(3) + ')';
        c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + sl * 0.5, sy - 2, sx + sl, sy - 1); c.stroke();
      }
    } else if (sc.amb === 'shimmer') {
      for (var mi = 0; mi < 5; mi++) {
        var ph = (t * 0.5 + mi * 0.21) % 1;
        var mx = 60 + ((mi * 67 + t * 6) % 300);
        var my = 344 + (mi % 3) * 14;
        c.strokeStyle = 'rgba(51,86,111,' + (0.22 * (1 - ph)).toFixed(3) + ')';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(mx - 14 - 10 * ph, my);
        c.quadraticCurveTo(mx, my - 3, mx + 14 + 10 * ph, my);
        c.stroke();
      }
    } else if (sc.amb === 'lantern') {
      (sc.lights || []).forEach(function (p, i2) {
        var la = 0.4 + 0.3 * Math.sin(t * 3 + i2 * 2.1);
        c.fillStyle = 'rgba(168,50,42,' + la.toFixed(3) + ')';
        c.beginPath(); c.arc(p[0], p[1] + 4, 2, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(168,50,42,' + (la * 0.5).toFixed(3) + ')';
        c.lineWidth = 1;
        c.beginPath(); c.arc(p[0], p[1] + 4, 4.5, 0, Math.PI * 2); c.stroke();
      });
    } else if (sc.amb === 'ash') {
      for (var ai = 0; ai < 6; ai++) {
        var ax = W + 20 - ((t * (8 + ai * 3) + ai * 71) % (W + 60));
        var ay = 80 + ((ai * 53 + t * (12 + ai * 2)) % 260) + Math.sin(t * 1.2 + ai * 2) * 10;
        c.fillStyle = 'rgba(230,226,214,' + (0.5 + 0.2 * Math.sin(t * 2 + ai)).toFixed(3) + ')';
        c.beginPath(); c.arc(ax, ay, 1.3 + (ai % 2) * 0.7, 0, Math.PI * 2); c.fill();
      }
    } else if (sc.amb === 'mist') {
      for (var mi2 = 0; mi2 < 4; mi2++) {
        var mxx = ((t * (8 + mi2 * 3) + mi2 * 120) % (W + 160)) - 80;
        var myy = 226 + mi2 * 22;
        c.strokeStyle = 'rgba(230,235,232,.5)';
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(mxx, myy);
        c.quadraticCurveTo(mxx + 40, myy - 6, mxx + 90, myy);
        c.stroke();
      }
    } else if (sc.amb === 'ripple') {
      for (var ri = 0; ri < 6; ri++) {
        var rx = 40 + ((ri * 63 + t * 8) % 320);
        var ry = 356 + (ri % 4) * 12;
        var ra = 0.14 + 0.10 * Math.sin(t * 2 + ri * 1.8);
        c.strokeStyle = 'rgba(190,205,214,' + Math.max(0.05, ra).toFixed(3) + ')';
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(rx - 12, ry); c.quadraticCurveTo(rx, ry - 2.5, rx + 12, ry); c.stroke();
      }
    }
  }

  return { bg: buildBg, ambient: drawAmbient };
})();
