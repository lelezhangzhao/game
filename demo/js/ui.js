/* UI：HUD 技能圈 / 行囊强化 / 关卡 / 结算 / 日志 */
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
        '<div class="portrait"><span class="short">' + h.short + '</span>' +
          '<span class="elem e-' + h.elem + '">' + h.elem + '</span><i></i></div>' +
        '<div class="name">' + (index === 0 ? h.name : '?') + '</div>' +
        '<div class="rage"><i></i></div>' +
        '<div class="skills">' +
          [0, 1, 2, 3].map(function (i) {
            return '<button class="skill' + (i ? ' empty' : '') + '" data-slot="' + i + '">' +
              '<span class="t">' + (i === 0 ? h.skill.short : '·') + '</span>' +
              '<span class="cd"></span><span class="cdtext"></span></button>';
          }).join('') +
        '</div>';
      hud.appendChild(unit);
      hudEls[id] = {
        root: unit,
        portrait: unit.querySelector('.portrait'),
        hp: unit.querySelector('.portrait i'),
        name: unit.querySelector('.name'),
        rage: unit.querySelector('.rage i'),
        skills: unit.querySelectorAll('.skill')
      };
    });
    bindHudClicks();
  }

  function bindHudClicks() {
    Object.keys(hudEls).forEach(function (id) {
      var box = hudEls[id];
      box.portrait.addEventListener('click', function () {
        if (!XY.State.get().heroes.includes(id)) { toast('第 ' + XY.HEROES[id].unlockAt + ' 难收服该角色'); return; }
        if (!XY.Battle.castUlt(id)) toast('怒气未满');
      });
      box.skills.forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var slot = parseInt(btn.dataset.slot, 10);
          if (!XY.State.get().heroes.includes(id)) { toast('第 ' + XY.HEROES[id].unlockAt + ' 难收服该角色'); return; }
          var ok = slot === 0 ? XY.Battle.castSkill(id) : castTeamSlot(id, slot);
          if (!ok) {
            if (slot === 0) toast('冷却中');
          } else {
            btn.classList.add('cast');
            setTimeout(function () { btn.classList.remove('cast'); }, 360);
          }
        });
      });
    });
  }

  function castTeamSlot(heroId, slot) {
    if (heroId !== 'tang') { toast('异宝由唐僧佩戴'); return false; }
    if (slot === 1) {
      if (!XY.State.get().relic) { toast('第 7 难点亮法宝格'); return false; }
      var r = XY.Battle.castTeam('relic');
      if (!r) toast(XY.Battle.hud().teamCd.relicUses >= 3 ? '本场次数用尽' : '冷却中');
      return r;
    }
    if (slot === 2) {
      if (!XY.State.get().mount) { toast('第 8 难收服坐骑'); return false; }
      if (!XY.Battle.castTeam('mount')) toast('冷却中');
      return true;
    }
    if (slot === 3) {
      if (!XY.State.get().pet) { toast('第 9 难请到宠物'); return false; }
      if (!XY.Battle.castTeam('pet')) toast('冷却中');
      return true;
    }
    return false;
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
        box.hp.style.height = '0%';
        box.rage.style.width = '0%';
        box.skills.forEach(function (btn, i) {
          if (i === 0) {
            btn.classList.remove('empty');
            btn.querySelector('.t').textContent = XY.HEROES[id].skill.short;
          } else {
            // 出发前也把已得的异宝点亮，让玩家看到技能圈在长
            var cfg = id !== 'tang' ? null : (i === 1 ? XY.RELICS[st.relic] : i === 2 ? XY.MOUNTS[st.mount] : XY.PETS[st.pet]);
            btn.classList.toggle('empty', !cfg);
            btn.querySelector('.t').textContent = cfg ? cfg.short : '·';
          }
          btn.classList.remove('ready');
          btn.querySelector('.cd').style.height = '0%';
          btn.querySelector('.cdtext').textContent = '';
        });
        return;
      }
      box.hp.style.height = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100)) + '%';
      box.rage.style.width = Math.min(100, u.rage) + '%';

      box.skills.forEach(function (btn, i) {
        var cdEl = btn.querySelector('.cd');
        var cdText = btn.querySelector('.cdtext');
        if (i === 0) {
          var cd = u.skillCd, total = XY.HEROES[id].skill.cd;
          btn.classList.toggle('empty', false);
          btn.querySelector('.t').textContent = XY.HEROES[id].skill.short;
          btn.classList.toggle('ready', cd <= 0 && u.alive);
          cdEl.style.height = cd > 0 ? Math.min(100, (cd / total) * 100) + '%' : '0%';
          cdText.textContent = cd > 0 ? Math.ceil(cd) : '';
        } else {
          // 异宝只挂唐僧，其余角色后三格留空
          var own = id === 'tang';
          var cfg = !own ? null : (i === 1 ? XY.RELICS[st.relic] : i === 2 ? XY.MOUNTS[st.mount] : XY.PETS[st.pet]);
          var has = !!cfg;
          btn.classList.toggle('empty', !has);
          btn.querySelector('.t').textContent = has ? cfg.short : '·';
          var remain = i === 1 ? h.teamCd.relic : i === 2 ? h.teamCd.mount : h.teamCd.pet;
          var ready = has && remain <= 0;
          if (i === 1 && has) ready = ready && h.teamCd.relicUses < cfg.uses;
          btn.classList.toggle('ready', ready);
          cdEl.style.height = has && remain > 0 ? Math.min(100, (remain / cfg.cd) * 100) + '%' : '0%';
          cdText.textContent = has && remain > 0 ? Math.ceil(remain) : '';
        }
      });
    });

    // 顶栏
    var stageInfo = h.stage || XY.STAGES[st.stage - 1];
    $('silver').textContent = fmt(st.silver);
    $('charm').textContent = Object.keys(st.charms).reduce(function (a, k) { return a + st.charms[k]; }, 0);
    $('stage-no').textContent = '第 ' + stageInfo.id + ' 难';
    $('stage-name').textContent = stageInfo.name;
    $('stage-boss').textContent = '妖王 ' + stageInfo.boss;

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
  function openSheet(id) { $(id).hidden = false; }
  function closeSheet(id) { $(id).hidden = true; }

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

  /* ---------- 关卡 ---------- */
  function renderStages() {
    var st = XY.State.get();
    var list = $('stage-list');
    list.innerHTML = '';
    XY.STAGES.forEach(function (s) {
      var li = document.createElement('li');
      var unlocked = s.id <= st.maxStage;
      var cleared = !!st.cleared[s.id];
      li.className = (unlocked ? '' : 'lock') + (s.id === st.stage ? ' cur' : '');
      li.innerHTML =
        '<span class="n">' + s.id + '</span>' +
        '<span class="nm">' + s.name + ' · ' + s.boss + (s.note ? '（' + s.note + '）' : '') + '</span>' +
        '<span class="st">' + (cleared ? '已过' : unlocked ? '可打' : '未解锁') + '</span>';
      if (unlocked) {
        li.addEventListener('click', function () {
          if (XY.Battle.hud().active) { toast('战斗中不能换关'); return; }
          st.stage = s.id; XY.State.save();
          closeSheet('sheet-stages');
          showOverlay();
          renderHud();
        });
      }
      list.appendChild(li);
    });
  }

  /* ---------- 出发 / 结算 ---------- */
  function showOverlay() {
    var st = XY.State.get();
    var s = XY.STAGES[st.stage - 1];
    $('hint-title').textContent = '第 ' + s.id + ' 难 · ' + s.name;
    $('hint-sub').textContent = s.note + ' · 队伍战力 ' + XY.State.teamPower() + '（' + XY.State.get().heroes.length + ' 人）';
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

    $('btn-fight').addEventListener('click', startBattle);
    $('btn-bag').addEventListener('click', function () { renderBag(); openSheet('sheet-bag'); });
    $('btn-stages').addEventListener('click', function () { renderStages(); openSheet('sheet-stages'); });
    $('btn-reset').addEventListener('click', function () {
      if (!confirm('清空存档，从头再来？')) return;
      XY.Battle.stop();
      XY.State.reset();
      buildHud(); showOverlay(); renderHud();
      toast('存档已清空');
    });
    $('btn-auto').addEventListener('click', function () {
      var st = XY.State.get();
      var name = XY.SLOT_MAP[st.lastSlot || 'weapon'].name;
      var r = XY.State.autoEnhance(st.lastSlot || 'weapon');
      $('bag-note').textContent = name + '槽 自动强化：尝试 ' + r.tries + ' 次，升 ' + r.ups + ' 级，当前 +' + r.lv;
      renderBag(); renderHud();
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

    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeSheet(btn.dataset.close); });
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

  return { init: init, renderHud: renderHud, renderBag: renderBag, renderStages: renderStages, toast: toast, log: logLine, showOverlay: showOverlay };
})();
