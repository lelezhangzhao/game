/* UI：HUD 技能圈（自动）/ 阵型 / 集火 / 行囊强化 / 关卡 / 结算 / 日志 */
XY.UI = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var hudEls = {};
  var lastHud = 0;
  var toastTimer = null;
  var currentResult = null;

  function fmt(n) { return n >= 10000 ? (n / 10000).toFixed(1) + '万' : Math.round(n); }

  function logLine(text) {
    var log = $('log');
    var d = document.createElement('div');
    d.textContent = text;
    log.appendChild(d);
    while (log.children.length > 3) log.removeChild(log.firstChild);
  }

  function toast(text) {
    var t = $('toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2000);
  }

  /* ---------- HUD ---------- */
  function buildHud() {
    var hud = $('hud');
    hud.innerHTML = '';
    hudEls = {};
    XY.HERO_ORDER.forEach(function (id, index) {
      var h = XY.HEROES[id];
      var unit = document.createElement('div');
      unit.className = 'unit locked';
      unit.dataset.hero = id;
      unit.innerHTML =
        '<div class="portrait" title="怒满自动放大招"><span class="short">' + h.short + '</span>' +
          '<span class="elem e-' + h.elem + '">' + h.elem + '</span></div>' +
        '<div class="name">' + (index === 0 ? h.name : '?') + '</div>' +
        '<div class="hpbar"><i></i></div>' +
        '<div class="rage"><i></i></div>' +
        '<div class="skills" title="技能圈由 AI 自动放（保命优先）">' +
          [0, 1, 2, 3].map(function (i) {
            return '<button class="skill' + (i ? ' empty' : '') + '" data-slot="' + i + '" disabled tabindex="-1">' +
              '<span class="t">' + (i === 0 ? h.skill.short : '锁') + '</span>' +
              '<span class="cd"></span><span class="cdtext"></span></button>';
          }).join('') +
        '</div>';
      hud.appendChild(unit);
      hudEls[id] = {
        root: unit,
        portrait: unit.querySelector('.portrait'),
        hp: unit.querySelector('.hpbar i'),
        hpbar: unit.querySelector('.hpbar'),
        name: unit.querySelector('.name'),
        rage: unit.querySelector('.rage i'),
        ragebar: unit.querySelector('.rage'),
        skills: unit.querySelectorAll('.skill')
      };
    });
  }

  function renderHud() {
    var st = XY.State.get();
    var h = XY.Battle.hud();
    var byId = {};
    h.units.forEach(function (u) { byId[u.id] = u; });

    XY.HERO_ORDER.forEach(function (id) {
      var box = hudEls[id];
      if (!box) return;
      var owned = st.heroes.indexOf(id) >= 0;
      box.root.classList.toggle('locked', !owned);
      var u = byId[id];
      box.root.classList.toggle('dead', !!(u && !u.alive));
      box.name.textContent = owned ? XY.HEROES[id].name : '未收';
      if (!u) {
        box.hp.style.width = '0%';
        box.hpbar.classList.remove('low');
        box.rage.style.width = '0%';
        box.ragebar.classList.remove('full');
        box.skills.forEach(function (btn, i) {
          if (i === 0) {
            btn.classList.remove('empty');
            btn.querySelector('.t').textContent = XY.HEROES[id].skill.short;
          } else {
            // 出发前也把已得的异宝点亮，让玩家看到技能圈在长
            var cfg = id !== 'tang' ? null : (i === 1 ? XY.RELICS[st.relic] : i === 2 ? XY.MOUNTS[st.mount] : XY.PETS[st.pet]);
            btn.classList.toggle('empty', !cfg);
            btn.querySelector('.t').textContent = cfg ? cfg.short : '锁';
          }
          btn.classList.remove('ready');
          btn.querySelector('.cd').style.setProperty('--p', '0%');
          btn.querySelector('.cdtext').textContent = '';
        });
        return;
      }
      var hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      box.hp.style.width = hpPct + '%';
      box.hpbar.classList.toggle('low', hpPct < 40);
      box.rage.style.width = Math.min(100, u.rage) + '%';
      box.ragebar.classList.toggle('full', u.rage >= 100);

      box.skills.forEach(function (btn, i) {
        var cdEl = btn.querySelector('.cd');
        var cdText = btn.querySelector('.cdtext');
        if (i === 0) {
          var cd = u.skillCd, total = XY.HEROES[id].skill.cd;
          btn.classList.toggle('empty', false);
          btn.querySelector('.t').textContent = XY.HEROES[id].skill.short;
          btn.classList.toggle('ready', cd <= 0 && u.alive);
          cdEl.style.setProperty('--p', cd > 0 ? Math.min(100, (cd / total) * 100) + '%' : '0%');
          cdText.textContent = cd > 0 ? Math.ceil(cd) : '';
        } else {
          // 异宝只挂唐僧，其余角色后三格留空
          var own = id === 'tang';
          var cfg = !own ? null : (i === 1 ? XY.RELICS[st.relic] : i === 2 ? XY.MOUNTS[st.mount] : XY.PETS[st.pet]);
          var has = !!cfg;
          btn.classList.toggle('empty', !has);
          btn.querySelector('.t').textContent = has ? cfg.short : '锁';
          var remain = i === 1 ? h.teamCd.relic : i === 2 ? h.teamCd.mount : h.teamCd.pet;
          var ready = has && remain <= 0;
          if (i === 1 && has) ready = ready && h.teamCd.relicUses < cfg.uses;
          btn.classList.toggle('ready', ready);
          cdEl.style.setProperty('--p', has && remain > 0 ? Math.min(100, (remain / cfg.cd) * 100) + '%' : '0%');
          cdText.textContent = has && remain > 0 ? Math.ceil(remain) : '';
        }
      });
    });

    // 顶栏（战斗中跟实际关卡，否则跟存档当前关）
    var stageInfo = (h.active && h.stage) || XY.STAGES[st.stage - 1];
    $('silver').textContent = fmt(st.silver);
    $('charm').textContent = Object.keys(st.charms).reduce(function (a, k) { return a + st.charms[k]; }, 0);
    $('stage-no').textContent = '第 ' + stageInfo.id + ' 难';
    $('stage-name').textContent = stageInfo.name;
    $('stage-boss').textContent = '妖王 ' + stageInfo.boss;

    // 阵型按钮（3 秒冷却，环形读秒）
    var f = h.formation || { name: '锋矢', cd: 0 };
    $('form-name').textContent = f.name;
    $('form-cd').textContent = f.cd > 0 ? Math.ceil(f.cd) + 's' : '';
    $('btn-formation').classList.toggle('cooling', f.cd > 0);
    $('btn-formation').style.setProperty('--cd', Math.max(0, Math.min(100, (f.cd / 3) * 100)));
    $('btn-formation').title = '切换阵型（3 秒冷却）· ' + (f.desc || '');

    // 集火标记
    var ft = $('focus-tag');
    if (h.focus) {
      ft.hidden = false;
      $('focus-name').textContent = h.focus.name;
    } else {
      ft.hidden = true;
    }

    // 波次
    if (h.active) {
      $('wave-label').textContent = '第 ' + h.wave + '/' + h.waves + ' 波';
      $('wave-progress').style.width = ((h.wave - 1) / h.waves * 100 + 8) + '%';
    }
    // Boss 条
    var bar = $('bossbar');
    if (h.boss) {
      bar.hidden = false;
      $('wave-label').hidden = true;
      $('boss-name').textContent = h.boss.name;
      $('boss-hp').style.width = Math.max(0, (h.boss.hp / h.boss.maxHp) * 100) + '%';
      $('wave-progress').style.width = Math.max(0, (h.boss.hp / h.boss.maxHp) * 100) + '%';
    } else {
      bar.hidden = true;
      $('wave-label').hidden = false;
    }
  }

  /* ---------- HUD 节流 ---------- */
  function tickHud(now) {
    if (now - lastHud < 90) return;
    lastHud = now;
    renderHud();
  }

  /* ---------- 行囊 ---------- */
  /* 面板即暂停：战斗中开任意面板停帧，全部关掉后恢复 */
  function battling() { return !!(XY.Battle && XY.Battle.isBattling && XY.Battle.isBattling()); }
  function anySheetOpen() { return !!document.querySelector('.sheet:not([hidden])'); }
  var sheetFocus = {};
  function firstFocusable(root) {
    var list = root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    return list.length ? list[0] : null;
  }
  function openSheet(id) {
    sheetFocus[id] = document.activeElement;
    var el = $(id);
    el.hidden = false;
    if (battling() && XY.Battle.pause) XY.Battle.pause();
    try {
      var f = firstFocusable(el);
      if (f) f.focus();
    } catch (e) {}
  }
  function closeSheet(id) {
    $(id).hidden = true;
    var back = sheetFocus[id];
    delete sheetFocus[id];
    if (battling() && XY.Battle.isPaused && XY.Battle.isPaused() && !anySheetOpen()) {
      XY.Battle.resume();
    }
    try { if (back && back.focus) back.focus(); } catch (e) {}
  }

  /* ---------- 诊断信息（设置面板） ---------- */
  function diagText() {
    var st = (XY.State && XY.State.get && XY.State.get()) || {};
    return [
      '版本：' + ((window.XY && XY.BUILD) || 'dev'),
      'UA：' + navigator.userAgent,
      '屏幕：' + screen.width + '×' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x',
      '关卡：第 ' + (st.stage || 1) + ' 难',
      '最近错误：' + ((window.XY && XY.LAST_ERROR) || '无')
    ].join('\n');
  }

  function copyDiag() {
    var text = diagText();
    function fail() { toast('复制失败，请手动截图'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('诊断信息已复制'); }, fail);
    } else {
      fail();
    }
  }

  function feedback() {
    var subject = encodeURIComponent('西游反馈');
    var body = encodeURIComponent(diagText());
    location.href = 'mailto:feedback@makefuturable.xyz?subject=' + subject + '&body=' + body;
  }

  /* ---------- 自绘确认（替代原生 confirm） ---------- */
  var confirmCb = null;
  function confirmSheet(text, onOk) {
    $('confirm-text').textContent = text;
    confirmCb = onOk;
    openSheet('sheet-confirm');
  }

  /* 取持有的最高档强化符 */
  function bestCharm(st) {
    var tiers = XY.ENHANCE.charmTiers;
    for (var i = tiers.length - 1; i >= 0; i--) {
      if ((st.charms[tiers[i]] || 0) > 0) return tiers[i];
    }
    return 5;
  }

  function renderBag() {
    var st = XY.State.get();
    var body = $('bag-body');
    body.innerHTML = '';
    XY.SLOTS.forEach(function (sl) {
      var box = st.slots[sl.id];
      var lv = box.lv;
      var rate = XY.State.enhanceRate(lv);
      var cost = XY.ENHANCE.cost(lv);
      var row = document.createElement('div');
      row.className = 'slot';
      var items = box.items.map(function (item, i) {
        var q = XY.QUALITY[item.q].name;
        var school = XY.SCHOOL_MAP[item.school].name;
        var st2 = XY.State.gearStats(item, lv);
        var main = Object.keys(st2).sort(function (a, b) { return st2[b] - st2[a]; })[0];
        var mainNames = { hp: '生命', atk: '攻击', def: '防御', magic: '法强', crit: '暴击', spd: '速度', heal: '治疗' };
        return '<div class="gear">' +
          '<span><b>' + item.name + '</b> ' +
            '<span class="tag' + (i === box.equipped ? ' equipped' : '') + '">' + q + '·' + school + '</span> ' +
            '<span style="font-family:var(--mono);font-size:10px">' + (mainNames[main] || main) + ' +' + Math.round(st2[main] || 0) + '</span>' +
          '</span>' +
          (i === box.equipped ? '<span class="tag equipped">已穿</span>' :
            '<button class="use" data-equip="' + sl.id + '" data-idx="' + i + '">穿上</button>') +
        '</div>';
      }).join('');
      if (!items) items = '<div class="gear"><span>还没有装备，去妖王那里拿一件</span></div>';

      var charmTier = bestCharm(st);
      var rateCharm = XY.State.enhanceRate(lv, charmTier);
      var hasCharm = (st.charms[charmTier] || 0) > 0;
      var canEnh = lv < XY.ENHANCE.max;
      row.innerHTML =
        '<div class="slot-head"><span class="t">' + sl.name + '槽</span>' +
          '<span class="lv">+' + lv + (lv >= XY.ENHANCE.max ? ' 满' : '') + '</span></div>' +
        items +
        '<div class="slot-actions">' +
          '<button data-enh="' + sl.id + '"' + (!canEnh ? ' disabled' : '') + '>强化 ' + rate + '% · ' + cost + ' 银</button>' +
          '<button data-enhcharm="' + sl.id + '"' + (!canEnh || !hasCharm ? ' disabled' : '') + '>用符 ' + charmTier + '% → ' + rateCharm + '%</button>' +
          '<span class="rate">符 ' + Object.keys(st.charms).map(function (k) { return k + '%×' + st.charms[k]; }).join(' ') + '</span>' +
        '</div>';
      body.appendChild(row);
    });

    body.querySelectorAll('[data-equip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        XY.State.equip(btn.dataset.equip, parseInt(btn.dataset.idx, 10));
        renderBag(); renderHud();
      });
    });
    body.querySelectorAll('[data-enh]').forEach(function (btn) {
      btn.addEventListener('click', function () { doEnhance(btn.dataset.enh, 0); });
    });
    body.querySelectorAll('[data-enhcharm]').forEach(function (btn) {
      btn.addEventListener('click', function () { doEnhance(btn.dataset.enhcharm, bestCharm(XY.State.get())); });
    });
  }

  function doEnhance(slotId, tier) {
    XY.State.get().lastSlot = slotId;
    var r = XY.State.enhance(slotId, tier);
    var note = $('bag-note');
    if (!r.ok) { note.textContent = r.msg; return; }
    note.textContent = r.success
      ? '成功：' + XY.SLOT_MAP[slotId].name + ' 槽 → +' + r.lv + (r.charm ? '（用了 ' + r.charm + '% 符）' : '')
      : '失败：消耗 ' + r.cost + ' 银两，等级不变（成功率 ' + r.rate + '%）';
    renderBag(); renderHud();
  }

  /* ---------- 关卡：取经图世界地图 ---------- */
  var MAP_POS = {
    1: [8, 22], 2: [18, 36], 3: [44, 26], 4: [60, 23], 5: [73, 32],
    6: [88, 26], 7: [50, 57], 8: [80, 58], 9: [93, 64]
  };
  var MAP_PAGES = 3;
  var mapSel = 0;
  var mapPage = 0;

  function mapPageOf(id) {
    var p = MAP_POS[id] || [50, 50];
    return Math.min(MAP_PAGES - 1, Math.floor(p[0] / (100 / MAP_PAGES)));
  }

  function setMapDots(page) {
    mapPage = page;
    var dots = $('map-dots');
    if (!dots) return;
    var els = dots.querySelectorAll('i');
    for (var i = 0; i < els.length; i++) els[i].className = i === page ? 'on' : '';
  }

  function mapScrollTo(page, quick) {
    var sc = $('map-scroll');
    if (!sc) return;
    var left = page * sc.clientWidth;
    try { sc.scrollTo({ left: left, behavior: quick ? 'auto' : 'smooth' }); }
    catch (e) { sc.scrollLeft = left; }
    setMapDots(page);
  }

  function selectMapStage(id) {
    mapSel = id;
    renderStages();
    mapScrollTo(mapPageOf(id));
  }

  function renderStages() {
    var st = XY.State.get();
    var list = $('stage-list');
    if (!mapSel || mapSel > XY.STAGES.length) mapSel = st.stage;
    list.innerHTML = '';
    XY.STAGES.forEach(function (s) {
      var li = document.createElement('li');
      var pos = MAP_POS[s.id] || [50, 50];
      li.style.left = pos[0] + '%';
      li.style.top = pos[1] + '%';
      var unlocked = s.id <= st.maxStage;
      var cleared = !!st.cleared[s.id];
      var cur = s.id === st.stage;
      li.innerHTML =
        '<button class="map-node' + (unlocked ? '' : ' locked') + (cleared ? ' done' : '') +
          (cur ? ' cur' : '') + (s.id === mapSel ? ' sel' : '') + '"' +
          ' data-stage="' + s.id + '" aria-label="第 ' + s.id + ' 难 ' + s.name + '，' +
          (cleared ? '已渡' : unlocked ? '可战' : '未至') + '">' +
          '<span class="seal">' + s.name + '</span>' +
          (cleared ? '<em class="stamp">渡</em>' : '') +
          (cur ? '<i class="tag">战</i>' : '') +
          (unlocked ? '' : '<span class="fog">未至</span>') +
        '</button>';
      li.addEventListener('click', function () {
        if (XY.Battle.hud().active) { toast('战斗中不能换关'); return; }
        selectMapStage(s.id);
      });
      list.appendChild(li);
    });
    renderMapDetail();
  }

  function renderMapDetail() {
    var el = $('stage-detail');
    if (!el) return;
    var st = XY.State.get();
    var s = XY.STAGES[mapSel - 1] || XY.STAGES[0];
    var unlocked = s.id <= st.maxStage;
    var cleared = !!st.cleared[s.id];
    var rec = [700, 900, 1500, 2200, 3000, 3800, 4600, 5400, 6200][s.id - 1] || 700;
    var silver = (XY.BALANCE.econ.clearBase || 90) + (XY.BALANCE.econ.clearLv || 45) * s.lv;
    el.innerHTML =
      '<div class="md-head"><b>第 ' + s.id + ' 难 · ' + s.name + '</b>' +
        '<span class="md-state' + (unlocked ? '' : ' off') + '">' +
          (cleared ? '已渡' : unlocked ? '可战' : '未至') + '</span></div>' +
      '<div class="md-line">妖王 <b>' + s.boss + '</b> · ' + s.elem + '属 · 推荐战力 <b>' + rec +
        '</b>（当前 ' + XY.State.teamPower() + '）' + (s.note ? ' · ' + s.note : '') + '</div>' +
      '<div class="md-line">掉落：银两 ' + silver + ' 起 · 装备 / 强化符随机' + (cleared ? ' · 已渡可再战' : '') + '</div>' +
      '<div class="md-actions">' +
        (unlocked
          ? '<button class="primary" id="map-go">' + (cleared ? '再 战' : '出 发') + '</button>'
          : '<button disabled>先渡第 ' + st.maxStage + ' 难</button>') +
      '</div>';
    var go = $('map-go');
    if (go) go.addEventListener('click', function () {
      st.stage = s.id; XY.State.save();
      closeSheet('sheet-stages');
      showOverlay();
      renderHud();
    });
  }

  /* ---------- 出发 / 结算 ---------- */
  function showOverlay() {
    var st = XY.State.get();
    var s = XY.STAGES[st.stage - 1];
    $('hint-title').textContent = '第 ' + s.id + ' 难 · ' + s.name;
    $('hint-sub').textContent = s.note + ' · 队伍战力 ' + XY.State.teamPower() + '（' + XY.State.get().heroes.length + ' 人）' +
      ' · 技能自动放，点敌人集火 / 右下角切阵型';
    $('field-overlay').hidden = false;
    $('btn-fight').textContent = '出 发';
    renderHud();
  }

  function startBattle() {
    var st = XY.State.get();
    $('field-overlay').hidden = true;
    XY.Battle.start(st.stage);
  }

  function onEnd(result) {
    currentResult = result;
    var body = $('result-body');
    var lines = '';
    if (result.win) {
      $('result-title').textContent = '第 ' + result.stage.id + ' 难 · ' + result.stage.name + ' 通过';
      lines += '<div class="res-line"><span>银两</span><b>+' + result.silver + '</b></div>';
      result.drops.forEach(function (d) {
        if (d.type === 'gear') {
          lines += '<div class="res-gear">获得 <b>' + d.item.name + '</b> ' +
            '<span class="q">' + XY.QUALITY[d.item.q].name + '阶 · ' + XY.SCHOOL_MAP[d.item.school].name + '</span>' +
            '<div style="font-size:11px;color:var(--muted);margin-top:3px">已放入行囊，可穿上或继续刷</div></div>';
        } else {
          lines += '<div class="res-gear">同槽已有更好的 <b>' + d.item.name + '</b>，自动折银 ' +
            '<span class="q">+' + d.silver + ' 银两</span></div>';
        }
      });
      result.charms.forEach(function (t) {
        lines += '<div class="res-line"><span>强化符</span><b>+' + t + '% ×1</b></div>';
      });
      var names = { wukong: '孙悟空', bajie: '猪八戒', sha: '沙悟净' };
      (result.unlocks || []).forEach(function (u) {
        var parts = u.split(':');
        if (parts[0] === 'hero') lines += '<div class="res-gear">新同伴入队：<b>' + names[parts[1]] + '</b> —— ' + XY.HEROES[parts[1]].line + '</div>';
        if (parts[0] === 'relic') lines += '<div class="res-gear">得法宝：<b>照妖镜</b>，技能圈第 2 格点亮</div>';
        if (parts[0] === 'mount') lines += '<div class="res-gear">得坐骑：<b>白龙马</b>，第 3 格点亮</div>';
        if (parts[0] === 'pet') lines += '<div class="res-gear">得宠物：<b>哪吒</b>，第 4 格点亮</div>';
      });
    } else {
      $('result-title').textContent = '第 ' + result.stage.id + ' 难 · 团灭';
      lines += '<div class="res-line"><span>失败返还</span><b>+' + result.silver + ' 银两（60%）</b></div>' +
        '<div style="font-size:12px;color:var(--muted);margin-top:6px">回去强化槽位、换一套防装，或换关卡刷件装备。</div>';
    }
    body.innerHTML = lines + '<button class="use wide" id="res-bag">去行囊强化 / 换装</button>';
    $('res-bag').addEventListener('click', function () {
      closeSheet('sheet-result');
      renderBag(); openSheet('sheet-bag');
    });
    openSheet('sheet-result');
    var st = XY.State.get();
    $('btn-next').hidden = !result.win || result.stage.id >= XY.STAGES.length;
    // 战斗己结束，把顶部波次条恢复
    $('bossbar').hidden = true;
    $('focus-tag').hidden = true;
    $('wave-label').hidden = false;
    $('wave-label').textContent = result.win ? '已通关' : '团灭';
    $('wave-progress').style.width = '0%';
    renderHud();
  }

  function nextStage() {
    var st = XY.State.get();
    var next = currentResult ? currentResult.stage.id + 1 : st.stage;
    if (next <= st.maxStage && next <= XY.STAGES.length) st.stage = next;
    XY.State.save();
    closeSheet('sheet-result');
    showOverlay();
  }

  function retry() {
    closeSheet('sheet-result');
    $('field-overlay').hidden = true;
    XY.Battle.start(XY.State.get().stage);
  }

  /* ---------- 初始化 ---------- */
  function init() {
    XY.Battle.bind($('field'));
    buildHud();

    XY.Battle.hooks.log = logLine;
    XY.Battle.hooks.toast = toast;
    XY.Battle.hooks.end = onEnd;
    XY.Battle.hooks.hud = function () { tickHud(performance.now()); };
    XY.Battle.hooks.cast = function (id, slot) {
      var box = hudEls[id];
      if (!box) return;
      var el = slot < 0 ? box.portrait : box.skills[slot];
      if (!el) return;
      el.classList.add('cast');
      setTimeout(function () { el.classList.remove('cast'); }, 360);
    };
    XY.Battle.hooks.focus = function () {
      /* 集火反馈由画面红圈 + 左上角标签承担，不再弹 toast 遮技能圈 */
    };

    $('btn-fight').addEventListener('click', startBattle);
    $('btn-formation').addEventListener('click', function () {
      var r = XY.Battle.cycleFormation();
      if (!r.ok) { toast(r.msg); return; }
      renderHud();
    });
    $('btn-bag').addEventListener('click', function () { renderBag(); openSheet('sheet-bag'); });
    $('btn-stages').addEventListener('click', function () {
      openSheet('sheet-stages');
      renderStages();
      mapScrollTo(mapPageOf(mapSel || XY.State.get().stage), true);
    });
    $('map-prev').addEventListener('click', function () { mapScrollTo(Math.max(0, mapPage - 1)); });
    $('map-next').addEventListener('click', function () { mapScrollTo(Math.min(MAP_PAGES - 1, mapPage + 1)); });
    $('map-scroll').addEventListener('scroll', function () {
      var sc = $('map-scroll');
      if (!sc || !sc.clientWidth) return;
      setMapDots(Math.round(sc.scrollLeft / sc.clientWidth));
    });
    $('btn-reset').addEventListener('click', function () {
      confirmSheet('清空存档，从头再来？', function () {
        XY.Battle.stop();
        XY.State.reset();
        buildHud(); showOverlay(); renderHud();
        toast('存档已清空');
      });
    });
    $('btn-auto').addEventListener('click', function () {
      var st = XY.State.get();
      var slotId = st.lastSlot || 'weapon';
      var name = XY.SLOT_MAP[slotId].name;
      confirmSheet(name + ' 自动强化：银两足够就一直强化（失败不掉级），当前 ' + st.silver + ' 银两。继续？', function () {
        var r = XY.State.autoEnhance(slotId, st.silver);
        $('bag-note').textContent = name + '槽 自动强化：尝试 ' + r.tries + ' 次，升 ' + r.ups + ' 级，花 ' + r.spend + ' 银两，当前 +' + r.lv;
        renderBag(); renderHud();
      });
    });
    $('btn-speed').addEventListener('click', function () {
      var v = XY.Battle.getSpeed() === 1 ? 2 : 1;
      XY.Battle.setSpeed(v);
      XY.State.get().speed = v;
      XY.State.save();
      this.textContent = '×' + v;
      this.classList.toggle('on', v === 2);
    });
    $('btn-next').addEventListener('click', nextStage);
    $('btn-retry').addEventListener('click', retry);
    $('btn-result-close').addEventListener('click', function () {
      closeSheet('sheet-result');
      showOverlay();
    });
    $('btn-confirm-cancel').addEventListener('click', function () {
      closeSheet('sheet-confirm');
      confirmCb = null;
    });
    $('btn-confirm-ok').addEventListener('click', function () {
      closeSheet('sheet-confirm');
      var cb = confirmCb;
      confirmCb = null;
      if (cb) cb();
    });

    /* 设置面板：音效 / 震动 / 诊断 */
    function renderSettings() {
      var s = XY.Settings.get();
      $('set-sound').textContent = s.sound ? '开' : '关';
      $('set-sound').classList.toggle('on', s.sound);
      var vib = $('set-vibrate');
      var supported = typeof navigator.vibrate === 'function';
      vib.disabled = !supported;
      vib.textContent = supported ? (s.vibrate ? '开' : '关') : '不支持';
      vib.classList.toggle('on', supported && s.vibrate);
      $('set-vibrate-tip').hidden = supported;
    }
    $('btn-settings').addEventListener('click', function () {
      renderSettings();
      openSheet('sheet-settings');
    });
    $('set-sound').addEventListener('click', function () {
      var s = XY.Settings.get();
      s.sound = !s.sound;
      XY.Settings.save();
      XY.Settings.apply();
      renderSettings();
    });
    $('set-vibrate').addEventListener('click', function () {
      var s = XY.Settings.get();
      s.vibrate = !s.vibrate;
      XY.Settings.save();
      renderSettings();
    });
    $('btn-copy-diag').addEventListener('click', copyDiag);
    $('btn-feedback').addEventListener('click', feedback);

    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeSheet(btn.dataset.close); });
    });

    /* 暂停遮罩：切后台回来时出现，等玩家选择 */
    $('btn-resume').addEventListener('click', function () {
      $('pause-veil').hidden = true;
      if (XY.Battle.isPaused && XY.Battle.isPaused()) XY.Battle.resume();
    });
    $('btn-retreat').addEventListener('click', function () {
      $('pause-veil').hidden = true;
      if (battling()) { XY.Battle.stop(); XY.State.save(); }
      showOverlay(); renderHud();
    });

    var st = XY.State.get();
    var sp = st.speed || 1;
    XY.Battle.setSpeed(sp);
    $('btn-speed').textContent = '×' + sp;
    $('btn-speed').classList.toggle('on', sp === 2);
    showOverlay();
    renderHud();
    logLine('长安出发。目标：灵山，八十一难。');
  }

  return { init: init, renderHud: renderHud, renderBag: renderBag, renderStages: renderStages, toast: toast, log: logLine, showOverlay: showOverlay, confirmSheet: confirmSheet };
})();
