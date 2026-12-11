/* 立绘：程序化水墨人物 / 妖怪（2.5D：锚点=脚点，身体按纵深缩放，文字/血条/环保持屏幕字号）
 * 契约：XY.Sprites.hero(c, u, t) / enemy(c, e, t, focusUid)
 * 缩放栈：save → translate(ax+dx, ay+dy) → scale(s,s) → translate(-ax,-ay) → 身体 → restore
 * 动量（bob/lunge/shake）在缩放外层叠加；影子/名/血条/环均出缩放栈。
 */
XY.Sprites = (function () {
  var INK = '#1e1b16', PAPER = '#f6f3ea', ACCENT = '#a8322a', GOLD = '#8a6a1c', JADE = '#3f6b52';
  var ELEM_COLOR = { 金: '#b8892c', 木: '#3f6b52', 水: '#33566f', 火: '#a8322a', 土: '#7a5c33' };


  var HERO_STYLE = {
    tang: { robe: '#efe9db', sash: '#a8322a' },
    wukong: { robe: '#3b3228', sash: '#a8322a' },
    bajie: { robe: '#4a3f33', sash: '#3f6b52' },
    sha: { robe: '#2f3a46', sash: '#8a6a1c' }
  };

  /* 名字：纸色描边 + 墨色主体，远近都读得清 */
  function nameText(c, text, x, y) {
    c.font = '11px serif';
    c.textAlign = 'center';
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(246,243,234,.9)';
    c.strokeText(text, x, y);
    c.fillStyle = '#6d6454';
    c.fillText(text, x, y);
  }

  function drawWeapon(c, x, y, id, swing) {
    c.save();
    c.translate(x + 9, y + 8);
    c.rotate(swing);
    c.lineCap = 'round';
    if (id === 'tang') {
      // 九环锡杖
      c.strokeStyle = GOLD; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, 16); c.lineTo(2, -26); c.stroke();
      c.lineWidth = 1.2;
      for (var ti = 0; ti < 3; ti++) {
        c.beginPath(); c.arc(2 + ti * 3, -27 + ti * 1.4, 2.4, 0.2, Math.PI * 1.7); c.stroke();
      }
    } else if (id === 'wukong') {
      // 如意金箍棒
      c.strokeStyle = '#c9a545'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-2, 18); c.lineTo(6, -24); c.stroke();
      c.strokeStyle = ACCENT; c.lineWidth = 4;
      c.beginPath(); c.moveTo(-2.6, 19); c.lineTo(-1.4, 14); c.stroke();
      c.beginPath(); c.moveTo(5.3, -20); c.lineTo(6.7, -26); c.stroke();
    } else if (id === 'bajie') {
      // 九齿钉耙
      c.strokeStyle = '#6d5a3a'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, 18); c.lineTo(4, -20); c.stroke();
      c.strokeStyle = '#b9ae97'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-3, -22); c.lineTo(11, -24); c.stroke();
      for (var bi = -2; bi <= 10; bi += 4) {
        c.beginPath(); c.moveTo(bi, -22); c.lineTo(bi - 1, -27); c.stroke();
      }
    } else {
      // 降妖宝杖
      c.strokeStyle = '#6d5a3a'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, 18); c.lineTo(3, -22); c.stroke();
      c.strokeStyle = '#b8892c'; c.lineWidth = 2;
      c.beginPath(); c.arc(3, -25, 5, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    }
    c.restore();
  }

  function drawHero(c, u, t) {
    var st = HERO_STYLE[u.id] || HERO_STYLE.tang;
    var ax = u.pos.x, ay = u.pos.y;              // 锚点：脚点（唯一，不含 bob）
    var s = XY.Depth.scale(ay);                  // 纵深缩放（用脚点 y，勿用 y+bob）
    var bob = u.alive ? Math.sin(t * 2.2 + (ax + ay) * 0.07) * 1.2 : 0;
    var shake = u.shakeT > 0 ? Math.sin(t * 110) * 2.4 * (u.shakeT / 0.2) : 0;
    var atk = u.atkT > 0 ? u.atkT / 0.22 : 0;
    var lunge = u.alive && atk > 0 ? Math.sin(atk * Math.PI) * 6 : 0;
    var dx = shake + lunge, dy = bob;            // 动量在缩放外层（屏幕像素）

    c.globalAlpha = u.alive ? 1 : 0.25;
    // 影：贴脚点
    XY.Depth.shadow(c, ax, ay + 8, 20);

    if (!u.alive) {
      c.strokeStyle = 'rgba(109,100,84,.8)'; c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ax - 9, ay + 14 * s); c.lineTo(ax + 9, ay + 14 * s); c.stroke();
      c.globalAlpha = 1;
      return;
    }

    /* ---- 身体：整体随纵深缩放 ---- */
    c.save();
    c.translate(ax + dx, ay + dy);
    c.scale(s, s);
    c.translate(-ax, -ay);
    var x = ax, y = ay;

    // 袍
    c.fillStyle = u.hurtT > 0 ? ACCENT : st.robe;
    c.beginPath();
    c.moveTo(x, y - 13);
    c.quadraticCurveTo(x + 16, y + 7, x + 12, y + 24);
    c.quadraticCurveTo(x, y + 28, x - 12, y + 24);
    c.quadraticCurveTo(x - 16, y + 7, x, y - 13);
    c.closePath(); c.fill();
    // 袈裟／披巾
    c.strokeStyle = st.sash; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 8, y + 1); c.lineTo(x + 9, y + 13); c.stroke();
    // 五行胸徽
    c.fillStyle = ELEM_COLOR[u.elem] || GOLD;
    c.beginPath(); c.arc(x + 1, y + 6, 2, 0, Math.PI * 2); c.fill();

    // 武器
    drawWeapon(c, x, y, u.id, u.atkT > 0 ? Math.sin((1 - atk) * Math.PI) * 0.9 - 0.1 : -0.12);

    // 头
    c.fillStyle = PAPER;
    c.beginPath(); c.arc(x, y - 21, 8.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,27,22,.7)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = 'rgba(30,27,22,.85)';
    c.fillRect(x - 4, y - 23, 1.6, 1.6);
    c.fillRect(x + 2.4, y - 23, 1.6, 1.6);

    // 冠 / 耳 / 箍 / 佛珠
    if (u.id === 'tang') {
      c.fillStyle = INK;
      c.beginPath(); c.arc(x, y - 24, 8.6, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fill();
      c.strokeStyle = GOLD; c.lineWidth = 1.6;
      c.beginPath(); c.arc(x, y - 22.5, 8.4, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      c.fillStyle = ACCENT;
      c.beginPath(); c.arc(x, y - 29, 1.8, 0, Math.PI * 2); c.fill();
    } else if (u.id === 'wukong') {
      c.strokeStyle = GOLD; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y - 23, 7.6, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    } else if (u.id === 'bajie') {
      c.fillStyle = st.robe;
      c.beginPath(); c.ellipse(x - 9.5, y - 22, 3.4, 5.6, -0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + 9.5, y - 22, 3.4, 5.6, 0.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(246,243,234,.45)';
      c.beginPath(); c.ellipse(x - 9.5, y - 22, 1.4, 2.8, -0.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + 9.5, y - 22, 1.4, 2.8, 0.5, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = INK;
      c.beginPath(); c.arc(x, y - 24, 8.5, Math.PI * 1.1, Math.PI * 1.9); c.closePath(); c.fill();
      c.fillStyle = '#b8892c';
      for (var ni = -2; ni <= 2; ni++) {
        c.beginPath(); c.arc(x + ni * 3.4, y - 8 + Math.abs(ni) * 0.8, 1.3, 0, Math.PI * 2); c.fill();
      }
    }

    // 加速尾线
    if (u.hasteT > 0) {
      c.strokeStyle = 'rgba(201,165,69,.6)'; c.lineWidth = 1.4; c.lineCap = 'round';
      for (var si = 0; si < 2; si++) {
        c.beginPath(); c.moveTo(x - 19 - si * 5, y + 4 + si * 6); c.lineTo(x - 29 - si * 5, y + 4 + si * 6); c.stroke();
      }
    }

    c.restore();

    /* ---- UI：出缩放栈，可读性优先 ---- */
    // 怒气满：金色脉冲
    if (u.rage >= 100) {
      c.globalAlpha = 0.32 + 0.22 * Math.sin(t * 6);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax + dx, ay + dy, 20 + 4 * s, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 免伤金罩
    if (u.guardT > 0) {
      c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 8);
      c.strokeStyle = 'rgba(201,165,69,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax + dx, ay + dy - 2 * s, 21 + 6 * s, Math.PI, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    // 名 / 血条（s=1 时与旧布局重合）
    nameText(c, u.short, ax, ay + 14 + 26 * s);
    var w = 40, hpR = Math.max(0, u.hp / u.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(ax - w / 2, ay + 18 + 26 * s, w, 3);
    c.fillStyle = hpR > 0.4 ? JADE : ACCENT; c.fillRect(ax - w / 2, ay + 18 + 26 * s, w * hpR, 3);
    c.globalAlpha = 1;
  }

  function drawEnemy(c, e, t, focusUid) {
    var r = e.boss ? 30 : 20;
    var s = XY.Depth.scale(e.y);
    var R = r * s;                               // UI 环基准半径（随纵深）
    var ec = ELEM_COLOR[e.elem] || INK;
    var bob = Math.sin(t * 3 + e.uid * 9) * 1.6;
    var shake = e.shakeT > 0 ? Math.sin(t * 120) * 2.2 * (e.shakeT / 0.14) : 0;
    var atk = e.atkT > 0 ? e.atkT / 0.2 : 0;
    var lunge = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    var ax = e.x, ay = e.y;
    var dx = -lunge + shake, dy = bob;

    // 影：贴脚点
    XY.Depth.shadow(c, ax, ay + 1, r);

    /* ---- 身体：整体随纵深缩放 ---- */
    c.save();
    c.translate(ax + dx, ay + dy);
    c.scale(s, s);
    c.translate(-ax, -ay);
    var x = ax, y = ay;

    // 角
    c.strokeStyle = ec; c.lineWidth = e.boss ? 3.4 : 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.55, y - r * 0.72); c.quadraticCurveTo(x - r * 0.95, y - r * 1.2, x - r * 0.55, y - r * 1.38); c.stroke();
    c.beginPath(); c.moveTo(x + r * 0.55, y - r * 0.72); c.quadraticCurveTo(x + r * 0.95, y - r * 1.2, x + r * 0.55, y - r * 1.38); c.stroke();

    // 身（墨团）
    c.fillStyle = e.hurtT > 0 ? ACCENT : 'rgba(30,27,22,.88)';
    c.beginPath(); c.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2); c.fill();

    // 眼
    c.fillStyle = e.boss ? '#c9a545' : 'rgba(246,243,234,.9)';
    var er = e.boss ? 2.2 : 1.8;
    c.beginPath(); c.arc(x - r * 0.32, y - r * 0.18, er, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + r * 0.32, y - r * 0.18, er, 0, Math.PI * 2); c.fill();
    // 獗牙
    c.strokeStyle = 'rgba(246,243,234,.75)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(x - r * 0.22, y + r * 0.34); c.lineTo(x - r * 0.3, y + r * 0.56); c.stroke();
    c.beginPath(); c.moveTo(x + r * 0.22, y + r * 0.34); c.lineTo(x + r * 0.3, y + r * 0.56); c.stroke();

    // 王冠 / 骨棒
    if (e.boss) {
      c.fillStyle = '#c9a545';
      c.beginPath();
      c.moveTo(x - 10, y - r - 6);
      c.lineTo(x - 6, y - r - 14); c.lineTo(x - 2, y - r - 7);
      c.lineTo(x + 2, y - r - 15); c.lineTo(x + 6, y - r - 7);
      c.lineTo(x + 10, y - r - 14); c.lineTo(x + 12, y - r - 4);
      c.closePath(); c.fill();
      c.strokeStyle = 'rgba(109,100,84,.9)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + r * 0.7, y + r * 0.3); c.lineTo(x + r * 1.22, y - r * 0.55); c.stroke();
      c.fillStyle = 'rgba(109,100,84,.9)';
      c.beginPath(); c.arc(x + r * 1.26, y - r * 0.62, 4.5, 0, Math.PI * 2); c.fill();
    } else {
      c.strokeStyle = 'rgba(109,100,84,.85)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x + r * 0.7, y + r * 0.35); c.lineTo(x + r * 1.12, y - r * 0.42); c.stroke();
    }

    c.restore();

    /* ---- UI：出缩放栈 ---- */
    // 妖王金环（集火时省略，让位给集火双圈）
    if (e.boss && e.uid !== focusUid) {
      c.globalAlpha = 0.22 + 0.14 * Math.sin(t * 4);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax, ay, R + 7, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    // 五行徽记
    c.fillStyle = PAPER;
    c.beginPath(); c.arc(ax + R * 0.95, ay + R * 0.72, 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,27,22,.5)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = ec; c.font = 'bold 9px serif'; c.textAlign = 'center';
    c.fillText(e.elem, ax + R * 0.95, ay + R * 0.72 + 3.2);

    // 名 / 血条
    nameText(c, e.name, ax, ay + R + 13);
    var w = e.boss ? 80 : 46, hpR = Math.max(0, e.hp / e.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(ax - w / 2, ay + R + 23, w, 3);
    c.fillStyle = ACCENT; c.fillRect(ax - w / 2, ay + R + 23, w * hpR, 3);

    if (e.slowT > 0) { c.fillStyle = 'rgba(51,86,111,.7)'; c.font = '10px monospace'; c.fillText('缓', ax - R - 10, ay); }
    if (e.shield > 0) { c.strokeStyle = 'rgba(138,106,28,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(ax, ay, R + 5, 0, Math.PI * 2); c.stroke(); }
    if (e.uid === focusUid) {
      // 集火双圈：内实线 + 外虚线，左上角「集」字签
      c.strokeStyle = 'rgba(168,50,42,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax, ay, R + 9, 0, Math.PI * 2); c.stroke();
      c.setLineDash([4, 4]);
      c.beginPath(); c.arc(ax, ay, R + (e.boss ? 17 : 15), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#a8322a';
      c.fillRect(ax - R - 26, ay - R - 16, 14, 14);
      c.fillStyle = '#f6f3ea'; c.font = 'bold 10px serif';
      c.fillText('集', ax - R - 19, ay - R - 5);
    }
  }

  return { hero: drawHero, enemy: drawEnemy };
})();
