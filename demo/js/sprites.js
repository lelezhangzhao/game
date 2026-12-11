/* 立绘：程序化水墨人物 / 妖怪（XY.Sprites.hero(c,u,t) / enemy(c,e,t,focusUid)） */
XY.Sprites = (function () {
  var INK = '#1e1b16', PAPER = '#f6f3ea', ACCENT = '#a8322a', GOLD = '#8a6a1c', JADE = '#3f6b52';
  var ELEM_COLOR = { 金: '#b8892c', 木: '#3f6b52', 水: '#33566f', 火: '#a8322a', 土: '#7a5c33' };


  var HERO_STYLE = {
    tang: { robe: '#efe9db', sash: '#a8322a' },
    wukong: { robe: '#3b3228', sash: '#a8322a' },
    bajie: { robe: '#4a3f33', sash: '#3f6b52' },
    sha: { robe: '#2f3a46', sash: '#8a6a1c' }
  };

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
    var bob = u.alive ? Math.sin(t * 2.2 + (u.pos.x + u.pos.y) * 0.07) * 1.2 : 0;
    var shake = u.shakeT > 0 ? Math.sin(t * 110) * 2.4 * (u.shakeT / 0.2) : 0;
    var atk = u.atkT > 0 ? u.atkT / 0.22 : 0;
    var lunge = u.alive && atk > 0 ? Math.sin(atk * Math.PI) * 6 : 0;
    var x = u.pos.x + shake + lunge, y = u.pos.y + bob;

    c.globalAlpha = u.alive ? 1 : 0.25;
    // 影
    c.fillStyle = 'rgba(30,27,22,.10)';
    c.beginPath(); c.ellipse(u.pos.x, u.pos.y + 25, 20, 6.5, 0, 0, Math.PI * 2); c.fill();

    if (!u.alive) {
      c.strokeStyle = 'rgba(109,100,84,.8)'; c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(u.pos.x - 9, u.pos.y + 16); c.lineTo(u.pos.x + 9, u.pos.y + 16); c.stroke();
      c.globalAlpha = 1;
      return;
    }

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
    // 怒气满：金色脉冲
    if (u.rage >= 100) {
      c.globalAlpha = 0.32 + 0.22 * Math.sin(t * 6);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 24, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 免伤金罩
    if (u.guardT > 0) {
      c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 8);
      c.strokeStyle = 'rgba(201,165,69,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y - 2, 27, Math.PI, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    // 名 / 血条
    c.fillStyle = '#6d6454'; c.font = '11px serif'; c.textAlign = 'center';
    c.fillText(u.short, u.pos.x, u.pos.y + 40);
    var w = 40, hpR = Math.max(0, u.hp / u.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(u.pos.x - w / 2, u.pos.y + 44, w, 3);
    c.fillStyle = hpR > 0.4 ? JADE : ACCENT; c.fillRect(u.pos.x - w / 2, u.pos.y + 44, w * hpR, 3);
    c.globalAlpha = 1;
  }

  function drawEnemy(c, e, t, focusUid) {
    var r = e.boss ? 30 : 20;
    var ec = ELEM_COLOR[e.elem] || INK;
    var bob = Math.sin(t * 3 + e.uid * 9) * 1.6;
    var shake = e.shakeT > 0 ? Math.sin(t * 120) * 2.2 * (e.shakeT / 0.14) : 0;
    var atk = e.atkT > 0 ? e.atkT / 0.2 : 0;
    var lunge = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    var x = e.x - lunge + shake, y = e.y + bob;

    // 影
    c.fillStyle = 'rgba(30,27,22,.10)';
    c.beginPath(); c.ellipse(e.x, e.y + r * 0.9, r * 0.95, r * 0.3, 0, 0, Math.PI * 2); c.fill();

    // 妖王金环
    if (e.boss) {
      c.globalAlpha = 0.22 + 0.14 * Math.sin(t * 4);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(e.x, e.y, r + 7, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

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

    // 五行徽记
    c.fillStyle = PAPER;
    c.beginPath(); c.arc(x + r * 0.95, y + r * 0.72, 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,27,22,.5)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = ec; c.font = 'bold 9px serif'; c.textAlign = 'center';
    c.fillText(e.elem, x + r * 0.95, y + r * 0.72 + 3.2);

    // 名 / 血条
    c.fillStyle = '#6d6454'; c.font = '11px serif';
    c.fillText(e.name, e.x, e.y + r + 13);
    var w = e.boss ? 80 : 46, hpR = Math.max(0, e.hp / e.maxHp);
    c.fillStyle = 'rgba(30,27,22,.15)'; c.fillRect(e.x - w / 2, e.y + r + 23, w, 3);
    c.fillStyle = ACCENT; c.fillRect(e.x - w / 2, e.y + r + 23, w * hpR, 3);

    if (e.slowT > 0) { c.fillStyle = 'rgba(51,86,111,.7)'; c.font = '10px monospace'; c.fillText('缓', e.x - r - 10, e.y); }
    if (e.shield > 0) { c.strokeStyle = 'rgba(138,106,28,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(e.x, e.y, r + 5, 0, Math.PI * 2); c.stroke(); }
    if (e.uid === focusUid) {
      // 集火双圈：内实线 + 外虚线，左上角「集」字签
      c.strokeStyle = 'rgba(168,50,42,.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(e.x, e.y, r + 9, 0, Math.PI * 2); c.stroke();
      c.setLineDash([4, 4]);
      c.beginPath(); c.arc(e.x, e.y, r + 15, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#a8322a';
      c.fillRect(e.x - r - 26, e.y - r - 16, 14, 14);
      c.fillStyle = '#f6f3ea'; c.font = 'bold 10px serif';
      c.fillText('集', e.x - r - 19, e.y - r - 5);
    }
  }

  return { hero: drawHero, enemy: drawEnemy };
})();
