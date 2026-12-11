/* 立绘与特效：程序化水墨人物/妖怪 + 战斗特效池 + 行军尘土
 * 契约：XY.Sprites.hero(c, u, t, camX) / XY.Sprites.enemy(c, e, t, focusUid, camX)
 *      XY.Sprites.groundFx(c, fx, dust) / XY.Sprites.airFx(c, fx, camX)
 * 变换栈：translate(脚点+动量) → rotate(倾摆) → scale(facing*s, s) → translate(-脚点)
 * 行走四通道：垂直踏步 / 左右倾摆(绕脚点) / 交替脚影 / 相位由实际位移推进(防滑步)
 */
XY.Sprites = (function () {
  var W = 375, H = 440;
  var INK = '#1e1b16', PAPER = '#f6f3ea', ACCENT = '#a8322a', GOLD = '#8a6a1c', JADE = '#3f6b52', AZURE = '#33566f';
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

  /* 武器画在身体缩放栈内：facing 翻转由栈自动镜像，无需错手特判 */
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

  function drawHero(c, u, t, camX) {
    var st = HERO_STYLE[u.id] || HERO_STYLE.tang;
    var ax = u.pos.x + (u.kx || 0), ay = u.pos.y;      // 锚点：世界坐标 + 受击击退偏移（调用方已在相机栈内）
    var s = XY.Depth.scale(ay);
    var an = u.anim || {};
    var ph = an.phase || 0;
    var walk = an.walk || 0;
    var facing = an.facing != null ? an.facing : 1;
    if (Math.abs(facing) < 0.12) facing = facing >= 0 ? 0.12 : -0.12;   // 转身宽度过零保护
    var bob = u.alive ? Math.sin(ph) * 1.35 * (0.35 + 0.65 * walk) : 0;
    var tilt = Math.sin(ph) * 0.045 * (0.25 + 0.75 * walk);             // 左右倾摆（绕脚点）
    var shake = u.shakeT > 0 ? Math.sin(t * 110) * 2.4 * (u.shakeT / 0.2) : 0;
    var atk = u.atkT > 0 ? u.atkT / 0.22 : 0;
    var lunge = u.alive && atk > 0 ? Math.sin(atk * Math.PI) * 6 * (facing >= 0 ? 1 : -1) : 0;
    var dx = shake + lunge, dy = bob;

    c.globalAlpha = u.alive ? 1 : 0.25;
    // 脚影：走路时单影随步伐微摆（避免双影抖动）
    if (u.alive && walk > 0.08) {
      var sway = Math.sin(ph) * 1.2 * walk;
      var sa = 0.10 + 0.04 * Math.abs(Math.sin(ph));
      c.fillStyle = 'rgba(30,27,22,' + sa.toFixed(3) + ')';
      c.beginPath(); c.ellipse(ax + sway, ay + 8 * s, 8.5 * s, 3 * s, 0, 0, Math.PI * 2); c.fill();
    } else {
      XY.Depth.shadow(c, ax, ay + 8, 20);
    }

    if (!u.alive) {
      c.strokeStyle = 'rgba(109,100,84,.8)'; c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ax - 9, ay + 14 * s); c.lineTo(ax + 9, ay + 14 * s); c.stroke();
      c.globalAlpha = 1;
      return;
    }

    /* ---- 身体：倾摆 + 朝向翻转 + 纵深缩放 ---- */
    c.save();
    c.translate(ax + dx, ay + dy);
    c.rotate(tilt);
    c.scale(facing * s, s);
    c.translate(-ax, -ay);
    var x = ax, y = ay;

    // 袍：受击前 0.065s 纸白闪 + 朱描边（打击感核心）
    var flash = u.hurtT > 0.115;
    c.fillStyle = flash ? PAPER : (u.hurtT > 0 ? ACCENT : st.robe);
    c.beginPath();
    c.moveTo(x, y - 13);
    c.quadraticCurveTo(x + 16, y + 7, x + 12, y + 24);
    c.quadraticCurveTo(x, y + 28, x - 12, y + 24);
    c.quadraticCurveTo(x - 16, y + 7, x, y - 13);
    c.closePath(); c.fill();
    if (flash) { c.strokeStyle = ACCENT; c.lineWidth = 1.6; c.stroke(); }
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

    // 加速尾线（拖在身后：朝右跑时在左侧）
    if (u.hasteT > 0) {
      c.strokeStyle = 'rgba(201,165,69,.6)'; c.lineWidth = 1.4; c.lineCap = 'round';
      for (var si = 0; si < 2; si++) {
        c.beginPath(); c.moveTo(x - 19 - si * 5, y + 4 + si * 6); c.lineTo(x - 29 - si * 5, y + 4 + si * 6); c.stroke();
      }
    }

    c.restore();

    /* ---- UI：出缩放栈，可读性优先 ---- */
    if (u.rage >= 100) {
      c.globalAlpha = 0.32 + 0.22 * Math.sin(t * 6);
      c.strokeStyle = '#c9a545'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax + dx, ay + dy, 20 + 4 * s, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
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

  function drawEnemy(c, e, t, focusUid, camX) {
    var dying = !e.alive;
    if (dying && !(e.deathT > 0)) return;
    var ax = e.x + (e.kx || 0), ay = e.y;              // 世界坐标 + 击退偏移（调用方已在相机栈内）
    var r = e.boss ? 30 : 20;
    var s = XY.Depth.scale(ay);
    var R = r * s;
    var ec = ELEM_COLOR[e.elem] || INK;
    var an = e.anim || {};
    var ph = an.phase || 0;
    var walk = an.walk || 0;
    var bob = Math.sin(ph) * 1.9 * walk;
    var shake = e.shakeT > 0 ? Math.sin(t * 120) * 2.2 * (e.shakeT / 0.14) : 0;
    var atk = e.atkT > 0 ? e.atkT / 0.2 : 0;
    var lunge = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    var dx = -lunge + shake, dy = bob;
    var alpha = 1, sink = 0, squash = 1;

    if (dying) {
      // 死亡溶解：下沉 + 压扁 + 淡出
      var p = 1 - Math.max(0, Math.min(1, e.deathT / 0.35));
      alpha = 1 - p;
      dy += p * 6 * s;
      squash = 1 - p * 0.28;
    }

    c.globalAlpha = alpha;
    XY.Depth.shadow(c, ax, ay + r * 0.9 * s, r);

    c.save();
    c.translate(ax + dx, ay + dy);
    c.scale(-s * squash, s * squash);   // 妖怪恒朝左（面向队伍）
    c.translate(-ax, -ay);
    var x = ax, y = ay;

    // 角
    c.strokeStyle = ec; c.lineWidth = e.boss ? 3.4 : 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.55, y - r * 0.72); c.quadraticCurveTo(x - r * 0.95, y - r * 1.2, x - r * 0.55, y - r * 1.38); c.stroke();
    c.beginPath(); c.moveTo(x + r * 0.55, y - r * 0.72); c.quadraticCurveTo(x + r * 0.95, y - r * 1.2, x + r * 0.55, y - r * 1.38); c.stroke();

    // 身（墨团）：受击前 0.065s 纸白闪 + 朱描边
    var flash = e.hurtT > 0.115;
    c.fillStyle = flash ? PAPER : (e.hurtT > 0 ? ACCENT : 'rgba(30,27,22,.88)');
    c.beginPath(); c.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2); c.fill();
    if (flash) { c.strokeStyle = ACCENT; c.lineWidth = 2; c.stroke(); }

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

    /* ---- UI：出缩放栈（尸体只留墨迹，不画 UI） ---- */
    c.globalAlpha = alpha;
    if (!dying) {
      // 妖王金环（集火时省略，让位给集火双圈）
      if (e.boss && e.uid !== focusUid) {
        c.globalAlpha = alpha * (0.22 + 0.14 * Math.sin(t * 4));
        c.strokeStyle = '#c9a545'; c.lineWidth = 2;
        c.beginPath(); c.arc(ax, ay, R + 7, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = alpha;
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
    c.globalAlpha = 1;
  }

  /* ---------- 地面特效：法阵/冲击波 + 尸体墨渍 + 行军尘土 ---------- */
  function groundFx(c, fx, dust, splats) {
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i];
      if (f.kind !== 'ring') continue;
      var p = f.t / f.life, rr = f.r0 + (f.r1 - f.r0) * p;
      var ds = XY.Depth.scale(f.y);
      c.globalAlpha = Math.max(0, 1 - p) * 0.9;
      c.strokeStyle = f.color;
      c.lineWidth = Math.max(0.6, f.lw * (1 - p * 0.6) * ds);
      c.beginPath(); c.ellipse(f.x, f.y + 4, rr * ds, rr * 0.35 * ds, 0, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 地面墨渍：击杀残留，2.5s 内渐隐（贴地椭圆团）
    if (splats && splats.length) {
      for (var s = 0; s < splats.length; s++) {
        var sp = splats[s];
        var pp = sp.t / sp.life;
        if (pp >= 1) continue;
        c.globalAlpha = Math.min(0.24, (1 - pp) * 0.3);
        c.fillStyle = '#1e1b16';
        for (var q = 0; q < sp.blobs.length; q++) {
          var bl = sp.blobs[q];
          c.beginPath();
          c.ellipse(sp.x + bl.dx, sp.y + bl.dy, bl.r, bl.r * 0.38, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
    }
    if (dust && dust.length) {
      for (var d = 0; d < dust.length; d++) {
        var u = dust[d];
        var dp = u.t / u.life;
        if (dp >= 1) continue;
        c.globalAlpha = (1 - dp) * 0.16;
        c.fillStyle = 'rgba(122,92,51,1)';
        c.beginPath(); c.arc(u.x, u.y - dp * 3, u.r * (1 + dp * 0.8), 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  /* ---------- 空中特效：刀光/法术/施法字/全屏闪 ---------- */
  function airFx(c, fx, camX) {
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i];
      var p = Math.min(1, f.t / f.life);
      if (f.kind === 'dot') {
        c.globalAlpha = 1 - p;
        c.fillStyle = f.color;
        c.beginPath(); c.arc(f.x, f.y, Math.max(0.4, f.size * (1 - p * 0.5)), 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      } else if (f.kind === 'slash') {
        var ss = f.s || 1;
        c.save();
        c.translate(f.x, f.y);
        c.rotate(f.ang);
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineCap = 'round';
        c.lineWidth = (f.big ? 3.6 : 2.2) * ss * (1 - p * 0.4);
        c.beginPath(); c.arc(0, 0, (f.big ? 20 : 14) * ss, -1 + p * 0.5, 1 + p * 0.5); c.stroke();
        c.globalAlpha = (1 - p) * 0.6;
        c.beginPath(); c.arc(0, 0, (f.big ? 26 : 19) * ss, -0.7 + p * 0.5, 0.7 + p * 0.5); c.stroke();
        // 墨溅：沿弧线切向甩出三滴，增强方向感
        c.globalAlpha = (1 - p) * 0.5;
        c.fillStyle = f.color;
        for (var sj = 0; sj < 3; sj++) {
          var sa = -0.6 + sj * 0.6;
          var sr = (f.big ? 24 : 17) * ss * (1 + p * (0.5 + sj * 0.2));
          c.beginPath(); c.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, Math.max(0.3, (f.big ? 1.8 : 1.2) * ss * (1 - p)), 0, Math.PI * 2); c.fill();
        }
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'glyph') {
        c.save();
        c.globalAlpha = Math.max(0, 1 - p) * 0.92;
        c.font = 'bold ' + f.size + 'px "Noto Serif SC","Songti SC",serif';
        c.textAlign = 'center';
        c.fillStyle = f.color;
        c.fillText(f.ch, f.x, f.y - 8 - p * 30);
        c.globalAlpha *= 0.5;
        c.strokeStyle = f.color; c.lineWidth = 1;
        c.beginPath(); c.arc(f.x, f.y - 20 - p * 30, f.size * 0.72, 0, Math.PI * 2); c.stroke();
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'beam') {
        c.globalAlpha = 1 - p;
        var g = c.createLinearGradient(f.x, f.y, f.x2, f.y2);
        g.addColorStop(0, 'rgba(201,165,69,0)');
        g.addColorStop(0.5, f.color);
        g.addColorStop(1, 'rgba(201,165,69,0)');
        c.strokeStyle = g; c.lineCap = 'round';
        c.lineWidth = 3 * (f.s || 1) * (1 - p * 0.5);
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke();
        c.globalAlpha = (1 - p) * 0.5;
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(f.x, f.y - 3); c.lineTo(f.x2, f.y2 - 3); c.stroke();
        c.globalAlpha = 1;
      } else if (f.kind === 'streak') {
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineWidth = 1.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.len * p, f.y); c.stroke();
        c.globalAlpha = 1;
      } else if (f.kind === 'hoop') {
        var rr = f.r0 + (f.r1 - f.r0) * p;
        c.save();
        c.globalAlpha = 1 - p;
        c.strokeStyle = f.color; c.lineWidth = f.lw || 3;
        c.setLineDash([10, 6]); c.lineDashOffset = -f.t * 120;
        c.beginPath(); c.ellipse(f.x, f.y, rr, rr * 0.55, 0, 0, Math.PI * 2); c.stroke();
        c.restore();
        c.globalAlpha = 1;
      } else if (f.kind === 'flash') {
        // 全屏闪：在相机栈内需补偿 camX
        c.globalAlpha = (1 - p) * f.a;
        c.fillStyle = f.color;
        c.fillRect(camX || 0, 0, W, H);
        c.globalAlpha = 1;
      }
    }
  }

  return { hero: drawHero, enemy: drawEnemy, groundFx: groundFx, airFx: airFx };
})();
