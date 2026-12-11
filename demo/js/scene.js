/* 场景美术：九难水墨战场 · 2.5D 透视（XY.Scene.bg(stageId) / XY.Scene.ambient(c, t)）
 * 分层：L0 天空(0-194) → L1 远山(bottom=188) → L2 天际地标(base=186)
 *      → L3 地平雾带(166-208) → L4 透视地面(全宽渐变+中央漏斗+行线+收敛射线)
 *      → L5 地面纹理(近大远小) → L6 左右缘近景 → L7 暗角
 * 硬禁区：x64-372 / y196-356 只许 alpha≤0.08 的行线/射线；中区 y380-404 留空（保血条）
 */
XY.Scene = (function () {
  var W = 375, H = 440;
  var HORIZON = 186, FAR = 190, NEAR = 375;
  var VPX = 195, VPY = 186;

  function norm(y) { return Math.max(0, Math.min(1, (y - FAR) / (NEAR - FAR))); }
  function rowY(k) { return HORIZON + 254 * Math.pow(k / 8, 1.35); }   // 186 → 440，越远越密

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
      // 崖壁皴笔
      g.strokeStyle = sc.ink;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(160, 118); g.lineTo(150, 160); g.lineTo(158, 178); g.stroke();
      g.beginPath(); g.moveTo(176, 142); g.lineTo(170, 172); g.stroke();
      g.beginPath(); g.moveTo(244, 140); g.lineTo(254, 164); g.lineTo(250, 180); g.stroke();
      g.beginPath(); g.moveTo(270, 118); g.lineTo(266, 148); g.stroke();
      // 裂缝云雾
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
      // 柱脚云海
      g.strokeStyle = 'rgba(246,243,234,.85)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(120, 184); g.quadraticCurveTo(206, 176, 292, 184); g.stroke();
    },
    village: function (g, sc) {
      // 高老庄 · 屋舍宝塔 + 田垄（田垄压进透视地面，行线状低透明度）
      house(g, 246, 182, 42, 18, sc.mid);
      house(g, 292, 184, 28, 13, sc.far);
      pagoda(g, 330, 184, sc.mid);
      g.strokeStyle = 'rgba(52,48,36,.06)';
      g.lineWidth = 1;
      [[198, 26, 130], [212, 30, 132], [226, 34, 128]].forEach(function (r) {
        g.beginPath(); g.moveTo(r[1], r[0]); g.quadraticCurveTo((r[1] + r[2]) / 2, r[0] - 4, r[2], r[0]); g.stroke();
      });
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
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.lineWidth = 2.5;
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
      g.beginPath(); g.moveTo(206, 87); g.lineTo(206, 91); g.stroke();
      g.beginPath(); g.moveTo(206, 91); g.lineTo(203, 94); g.stroke();
      g.beginPath(); g.moveTo(206, 91); g.lineTo(209, 94); g.stroke();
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

  var curId = 1;
  function scene() { return SCENES[curId] || SCENES[1]; }

  /* ---------- L4 透视地面 ---------- */
  function paintGround(c, sc) {
    // 全宽基底渐变（近处略深）
    var g = c.createLinearGradient(0, 186, 0, H);
    g.addColorStop(0, sc.ground[0]);
    g.addColorStop(0.45, sc.ground[1]);
    g.addColorStop(1, sc.ground[2]);
    c.fillStyle = g;
    c.fillRect(0, 186, W, H - 186);

    // 中央漏斗：纸色暖光带，把视线引向消失点
    c.fillStyle = 'rgba(246,243,234,.10)';
    c.beginPath();
    c.moveTo(VPX, VPY); c.lineTo(52, H); c.lineTo(338, H);
    c.closePath(); c.fill();

    // 行线：透视等距（越远越密），硬禁区内 alpha≤0.08
    c.strokeStyle = 'rgba(30,27,22,' + sc.rowBW + ')';
    c.lineWidth = 1;
    for (var k = 1; k <= 7; k++) {
      var y = rowY(k);
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }

    // 收敛射线：全部指向消失点 (195,186)，靠近观众渐显
    var xs = [8, 52, 98, 146, 195, 244, 292, 338, 372];
    xs.forEach(function (tx) {
      var rg = c.createLinearGradient(VPX, VPY, tx, H);
      rg.addColorStop(0, 'rgba(30,27,22,0)');
      rg.addColorStop(1, 'rgba(30,27,22,' + sc.rayBW + ')');
      c.strokeStyle = rg;
      c.beginPath(); c.moveTo(VPX, VPY); c.lineTo(tx, H); c.stroke();
    });

    // 漏斗边线（道路感，略强但不吵）
    [[52, 1.4], [338, 1.4]].forEach(function (e) {
      var rg2 = c.createLinearGradient(VPX, VPY, e[0], H);
      rg2.addColorStop(0, 'rgba(30,27,22,0)');
      rg2.addColorStop(1, 'rgba(30,27,22,.10)');
      c.strokeStyle = rg2;
      c.lineWidth = e[1];
      c.beginPath(); c.moveTo(VPX, VPY); c.lineTo(e[0], H); c.stroke();
    });

    paintTexture(c, sc);
    paintEdges(c, sc);
  }

  /* L5 地面纹理：伪随机 + 近大远小（texScale=0.55+1.45n） */
  function paintTexture(c, sc) {
    c.lineCap = 'round';
    var seed = 7;
    for (var i = 0; i < 26; i++) {
      seed = (seed * 9301 + 49297) % 233280;
      var rnd = seed / 233280;
      var y = 200 + Math.pow(rnd, 0.72) * 224;
      seed = (seed * 9301 + 49297) % 233280;
      var rnd2 = seed / 233280;
      var x = 8 + rnd2 * (W - 16);
      if (y > 196 && y < 356 && x > 64 && x < 372) continue;   // 硬禁区不放纹理
      if (y > 378 && y < 406 && x > 56 && x < 318) continue;   // 中区留空保血条
      var ts = 0.55 + 1.45 * norm(y);
      c.strokeStyle = 'rgba(30,27,22,.10)';
      c.lineWidth = 0.9 * ts;
      var h = (3 + (i % 3) * 2) * ts;
      c.beginPath(); c.moveTo(x - 1, y); c.quadraticCurveTo(x, y - h, x + 1.5, y - h - 1); c.stroke();
      if (i % 2) {
        c.beginPath(); c.moveTo(x + 2.5, y); c.quadraticCurveTo(x + 3, y - h + 1, x + 4.5, y - h); c.stroke();
      }
    }
    // 碎石：仅放在两缘
    c.fillStyle = 'rgba(30,27,22,.12)';
    [[30, 402, 3.2], [48, 418, 3.8], [20, 390, 2.8], [332, 410, 3.4], [352, 424, 4], [360, 394, 3.0]].forEach(function (p) {
      c.beginPath(); c.ellipse(p[0], p[1], p[2], p[2] * 0.5, 0.3, 0, Math.PI * 2); c.fill();
    });
  }

  /* L6 左右缘近景：中区 x56-318 / y380-404 全空 */
  function paintEdges(c, sc) {
    smoothFill(c, [[-10, 442], [12, 422], [38, 434], [50, 442]], 'rgba(30,27,22,.06)', H + 6);
    smoothFill(c, [[-10, 440], [4, 428], [22, 438], [30, 442]], 'rgba(30,27,22,.04)', H + 6);
    smoothFill(c, [[385, 442], [362, 424], [336, 436], [326, 442]], 'rgba(30,27,22,.06)', H + 6);
    smoothFill(c, [[385, 440], [370, 430], [352, 440], [344, 442]], 'rgba(30,27,22,.04)', H + 6);
    c.strokeStyle = 'rgba(30,27,22,.20)';
    c.lineWidth = 1;
    c.lineCap = 'round';
    [[24, 396], [44, 412], [340, 400], [360, 416]].forEach(function (p, i) {
      var h = 5 + (i % 3) * 2;
      c.beginPath(); c.moveTo(p[0] - 2, p[1]); c.quadraticCurveTo(p[0] - 1, p[1] - h, p[0] + 1, p[1] - h - 1); c.stroke();
      c.beginPath(); c.moveTo(p[0] + 3, p[1]); c.quadraticCurveTo(p[0] + 4, p[1] - h + 1, p[0] + 6, p[1] - h); c.stroke();
    });
    if (sc.mark === 'dune') {
      // 流沙河 · 左缘芦苇
      c.strokeStyle = sc.ink;
      c.lineWidth = 1.2;
      [[24, 420], [38, 428], [50, 414]].forEach(function (p, i) {
        c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[0] - 3, p[1] - 14, p[0] + 2 - i, p[1] - 24); c.stroke();
        c.beginPath(); c.moveTo(p[0] + 1, p[1] - 12); c.quadraticCurveTo(p[0] + 7, p[1] - 16, p[0] + 9, p[1] - 20); c.stroke();
      });
    } else if (sc.mark === 'wind') {
      // 黄风岭 · 左缘怪树
      c.strokeStyle = sc.mid;
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(24, 416); c.quadraticCurveTo(20, 362, 34, 330); c.stroke();
      c.beginPath(); c.moveTo(34, 330); c.quadraticCurveTo(48, 318, 56, 306); c.stroke();
      c.beginPath(); c.moveTo(28, 348); c.quadraticCurveTo(14, 336, 10, 322); c.stroke();
    } else if (sc.mark === 'bone') {
      // 白虎岭 · 左缘兽骨
      c.strokeStyle = 'rgba(214,206,188,.95)';
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(26, 408); c.lineTo(52, 402); c.stroke();
      c.fillStyle = 'rgba(214,206,188,.95)';
      [[26, 408], [52, 402]].forEach(function (p) {
        c.beginPath(); c.arc(p[0], p[1], 2.6, 0, Math.PI * 2); c.fill();
      });
    }
  }

  /* 静态场景层 */
  function paintStatic(c, sc) {
    // L0 天空（止于地平线，向下多 8px 融缝）
    var grad = c.createLinearGradient(0, 0, 0, 194);
    grad.addColorStop(0, sc.sky[0]);
    grad.addColorStop(1, sc.sky[1]);
    c.fillStyle = grad;
    c.fillRect(0, 0, W, 194);

    // L1 天幕远山：压在地平线上，不再填满画面
    smoothFill(c, sc.farPts, sc.far, 188);
    smoothFill(c, sc.midPts, sc.mid, 188);

    // L2 天际地标（base=186）
    (MARKS[sc.mark] || function () {})(c, sc);

    // L3 地平雾带：柔化天地缝合
    var fog = c.createLinearGradient(0, 166, 0, 208);
    fog.addColorStop(0, 'rgba(246,243,234,0)');
    fog.addColorStop(0.52, 'rgba(246,243,234,.55)');
    fog.addColorStop(1, 'rgba(246,243,234,0)');
    c.fillStyle = fog;
    c.fillRect(0, 166, W, 42);

    // L4-L6 透视地面 / 纹理 / 两缘近景
    paintGround(c, sc);

    // L7 暗角：(188,248) r160 → 340
    var vg = c.createRadialGradient(188, 248, 160, 188, 248, 340);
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
      drawCloud(c, cx, 46 + i * 24, 12 + i * 3, 0.08 + i * 0.02, i % 2 === 1);
    }
    for (var b = 0; b < 3; b++) {
      var bx = W + 40 - ((t * (14 + b * 3) + b * 130) % (W + 90));
      var by = 66 + b * 14 + Math.sin(t * 0.9 + b * 2) * 5;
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
      // 飞沙：q 从近到远（y 400→210），近大远小
      for (var si = 0; si < 9; si++) {
        var q = (t * 0.10 + si * 0.12) % 1;
        var sy = 400 - 190 * q;
        var sx2 = ((t * (46 + si * 7) + si * 57) % (W + 70)) - 35;
        var sn = norm(sy), sl = (14 + (si % 4) * 6) * (0.55 + 1.45 * sn);
        var sa = (0.13 + 0.07 * Math.sin(t * 2.4 + si * 1.3)) * (0.4 + 0.6 * (1 - sn));
        c.strokeStyle = 'rgba(122,92,51,' + Math.max(0.02, sa).toFixed(3) + ')';
        c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(sx2, sy); c.quadraticCurveTo(sx2 + sl * 0.5, sy - 2, sx2 + sl, sy - 1); c.stroke();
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
      // 雾带贴地平线飘
      for (var mi2 = 0; mi2 < 4; mi2++) {
        var mxx = ((t * (8 + mi2 * 3) + mi2 * 120) % (W + 160)) - 80;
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
