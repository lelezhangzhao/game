/* 客栈 / 签到 / 活跃 / 离线 / 历练 / 万象 / 寻宝 / 时装 / 图鉴 */
XY.MetaUI = (function () {
  const state = XY.State.get;
  const { btn, row, img, toast, page } = XY.UI;
  let lastPull = null;
  // 仅内存：最近一次扫荡（不写存档；初始 null 不渲染结果条，保 dungeon 视觉基线）
  let lastSweep = null; // { index: 0..11, rewards: string[] }
  // 历练 3 段同页分段：null=自动默认段，0|1|2=用户选定（同页重绘，非第 2 跳）
  let dungeonSeg = null;
  // 套装图鉴（万象同页分段，非第 2 跳）：选择态纯内存、不写存档；eq3dLive=3D 台是否已挂载
  const EQ_VIEWS = [['gear', '展示'], ['wear', '穿戴']];
  const EQ_TIERS = [2, 4, 6];
  const EQ_FOCUS = [['all', '全览'], ['crown', '冠'], ['armor', '甲'], ['boots', '靴'], ['blade', '刀'], ['necklace', '链'], ['ring', '戒']];
  const equipSel = {
    setId: (typeof XY !== 'undefined' && XY.SETS && XY.SETS[0]) ? XY.SETS[0].id : null,
    view: 'gear', tier: 6, focus: 'all'
  };
  let eq3dLive = false;
  const eqOrbit = { yaw: 0, pitch: 0, zoom: 1 };
  // M8：3D 活态低频探测句柄（≤1Hz，离屏/卸载/降级即 clear）；避免每帧轮询
  let eq3dWatch = 0;

  function icoTag(icon, glyph, cls) {
    return (XY.Icon && XY.Icon.html) ? XY.Icon.html(icon, glyph, cls) : `<i class="ico3d${cls ? ' ' + cls : ''} ico3d-fb-on"><b class="ico3d-fb">${XY.Glyph ? XY.Glyph.render(glyph || '') : (glyph || '')}</b></i>`;
  }
  const btnIco = (icon, glyph) => icoTag(icon, glyph, 'btn-ico');
  function fmtTime(t) {
    const d = new Date(t), p = n => String(n).padStart(2, '0');
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function rewardText(r) {
    if (!r) return '';
    const out = [];
    if (r.essence) out.push('灵蕴 +' + r.essence);
    if (r.silver) out.push('银两 +' + r.silver);
    if (r.exp) out.push('经验 +' + r.exp);
    if (r.merit) out.push('功德 +' + r.merit);
    if (r.incense) out.push('香火 +' + r.incense);
    if (r.tickets) out.push('寻宝令 +' + r.tickets);
    if (r.limitedTickets) out.push('限定券 +' + r.limitedTickets);
    if (r.charms) Object.keys(r.charms).forEach(t => out.push('强化符 ' + t + '%×' + r.charms[t]));
    if (r.title) out.push('称号「' + r.title + '」');
    return out.join(' + ');
  }
  function strip(s) {
    const m = s.meta;
    return `<div class="meta-strip"><span>${XY.Glyph.render('银两')} <b>${s.silver}</b></span><span>${XY.Glyph.render('香火')} <b>${s.incense}</b></span><span>${XY.Glyph.render('寻宝令')} <b>${m.tickets || 0}</b></span><span>${XY.Glyph.render('灵蕴')} <b>${m.essence || 0}</b></span></div>`;
  }
  function metaPage(title, body, actions, opts) {
    opts = opts || {};
    // m6：任何分段/页切换都会重建 #screen；离开前释放已挂载的 3D 台（仅当存在，不动其它段语义）
    eqStageTeardown();
    // 记录重建前状态（必须用 document.getElementById('screen')；浏览器全局 screen 是 window.screen）
    const root = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('screen') : null;
    const canQuery = !!(root && typeof root.querySelector === 'function');
    const prevPanel = canQuery ? root.querySelector('.panel') : null;
    const prevView = prevPanel && prevPanel.dataset ? prevPanel.dataset.view : null;
    const prevTop = prevPanel && typeof prevPanel.scrollTop === 'number' ? prevPanel.scrollTop : 0;
    const prevRootTop = root && typeof root.scrollTop === 'number' ? root.scrollTop : 0;
    const prevFolds = (root && typeof root.querySelectorAll === 'function')
      ? Array.prototype.map.call(root.querySelectorAll('details.fold'), d => !!d.open) : null;

    if (XY.Music && XY.Music.scene) {
      const sc = opts.scene || (opts.tab === 'inn' ? 'inn' : opts.tab === 'dungeon' ? 'dungeon' : opts.tab === 'world' ? 'world' : 'inn');
      XY.Music.scene(sc);
    }
    const seal = opts.seal || '客栈';
    page(title, `<div class="panel meta-panel" data-view="${seal}">${body}</div>`, opts.footer || '', actions || {},
      opts.back || XY.UI.home, 'meta', `<span class="seal">${seal}</span>`, opts.tab || null, false, opts.headerBack || '');

    if (!canQuery) return; // node 桩等无查询能力环境：模板默认渲染
    const nextPanel = root.querySelector('.panel');
    const nextView = nextPanel && nextPanel.dataset ? nextPanel.dataset.view : null;
    if (!nextPanel || prevView == null || nextView !== prevView) return; // 仅同视图重绘恢复

    // 先恢复 <details> 展开态，再恢复 scrollTop（折叠会改变内容高度，先折叠后滚动才不会被钳制）
    if (prevFolds && typeof root.querySelectorAll === 'function') {
      const nextFolds = root.querySelectorAll('details.fold');
      Array.prototype.forEach.call(nextFolds, (d, i) => { if (i < prevFolds.length) d.open = prevFolds[i]; });
    }
    if (opts.keepScroll) {
      if (typeof nextPanel.scrollTop === 'number') nextPanel.scrollTop = prevTop;
      if (root && typeof root.scrollTop === 'number') root.scrollTop = prevRootTop;
    }
  }

  /* ---------- 客栈 ---------- */
  function inn() {
    const s = state();
    XY.Meta.tick(s);
    const sign = XY.Meta.signInfo(s);
    const act = XY.Meta.activityInfo(s);
    const week = XY.Meta.weekInfo(s);
    const off = XY.Meta.offlineInfo(s);
    const m = s.meta;
    const dotSign = sign.can || act.chests.some(c => c.can) || week.tasks.some(t => t.can) || week.chest.can;
    const npcs = [
      { key: 'sign', glyph: '签', icon: 'sign', title: '翠兰掌柜', sub: '签到 · 日常周常', need: XY.Meta.FEATURES.sign, unlocked: sign.unlocked, dot: dotSign },
      { key: 'offline', glyph: '土', icon: 'offline', title: '土地公', sub: '离线收益', need: XY.Meta.FEATURES.offline, unlocked: off.unlocked, dot: off.dot },
      { key: 'goDungeon', glyph: '书', icon: 'dungeon', title: '说书人', sub: '十二档 · 每十级一档', need: XY.Meta.FEATURES.dungeon_garden, unlocked: XY.Meta.unlocked(s, 'dungeon_garden'), dot: false },
      { key: 'goGacha', glyph: '宝', icon: 'gacha', title: '货郎', sub: '乾坤袋 · 寻宝', need: XY.Meta.FEATURES.gacha, unlocked: XY.Meta.unlocked(s, 'gacha'), dot: XY.Meta.unlocked(s, 'gacha') && (m.tickets || 0) > 0 },
      { key: 'goWardrobe', glyph: '衣', icon: 'wardrobe', title: '织女', sub: XY.Meta.unlocked(s, 'fashion') ? ('风华值 ' + XY.Fashion.glamour(s)) : '时装外观', need: XY.Meta.FEATURES.fashion, unlocked: XY.Meta.unlocked(s, 'fashion'), dot: false },
      { key: 'goCodex', glyph: '鉴', icon: 'codex', title: '书中仙', sub: XY.Meta.unlocked(s, 'codex') ? ('图鉴 ' + m.codex.boss.length + '/81') : '西游图鉴', need: XY.Meta.FEATURES.codex, unlocked: XY.Meta.unlocked(s, 'codex'), dot: XY.Meta.unlocked(s, 'codex') && XY.Meta.codexInfo(s).milestones.some(x => x.can) }
    ];
    const grid = npcs.map(n => n.unlocked
      ? `<button class="npc" data-do="${n.key}">${icoTag(n.icon, n.glyph)}<span><b>${XY.Glyph.render(n.title)}</b><small>${XY.Glyph.render(n.sub)}</small></span>${n.dot ? '<em></em>' : ''}</button>`
      : `<button class="npc locked" disabled>${icoTag(n.icon, n.glyph)}<span><b>${XY.Glyph.render(n.title)}</b><small>${XY.Glyph.render(`通关第${n.need}难解锁`)}</small></span></button>`
    ).join('');
    const body = strip(s) + btn('goMarket', '商城', false, false, 'exchange', '商城') + `<div class="npc-grid">${grid}</div>`;
    metaPage('客栈', body, {
      sign: signPage,
      offline: offlinePage,
      goDungeon: () => tab('dungeon'),
      goMarket: () => market(inn),
      goGacha: () => gacha(),
      goWardrobe: () => wardrobe(),
      goCodex: () => codex()
    }, { tab: 'inn', seal: '客栈', back: XY.UI.home, scene: 'inn' });
  }

  /* ---------- 签到 ---------- */
  function signBrief(r) {
    const out = [];
    if (r.silver) out.push('银' + r.silver);
    if (r.tickets) out.push('令×' + r.tickets);
    if (r.charms) Object.keys(r.charms).forEach(t => out.push('符' + t + '%×' + r.charms[t]));
    if (r.merit) out.push('功' + r.merit);
    if (r.essence) out.push('蕴×' + r.essence);
    if (r.incense) out.push('香×' + r.incense);
    if (r.limitedTickets) out.push('券×' + r.limitedTickets);
    if (r.exp) out.push('经' + r.exp);
    return out.join('·');
  }
  function signPage() {
    const s = state();
    const info = XY.Meta.signInfo(s);
    const head = `<div class="meta-strip"><span>${XY.Glyph.render('签到进度')} <b>${info.day}/7</b></span><span>${XY.Glyph.render(info.can ? '今日可签到' : '今日已签到')}</span></div>`;
    if (!info.unlocked) {
      metaPage('签到', head + `<div class="card locked-panel"><h3>${XY.Glyph.render('签到簿尚未翻开')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.sign}难后，可在翠兰掌柜处每日签到。</p></div>`, {}, {
        back: inn, tab: 'inn', seal: '签到', footer: btn('back', '返回客栈'), scene: 'sign'
      });
      return;
    }
    const cells = XY.Meta.SIGN_DAYS.map((r, i) => {
      const day = i + 1;
      const claimed = day < info.day || (day === info.day && !info.can);
      const today = day === info.day;
      return `<div class="sign-day${claimed ? ' done' : ''}${today ? ' today' : ''}">
        <span>${XY.Glyph.render('第' + day + '日')}</span><b>${XY.Glyph.render(signBrief(r))}</b><small>${XY.Glyph.render(claimed ? '已领' : today ? (info.can ? '今日' : '明日') : '待领')}</small></div>`;
    }).join('');
    const body = head + `<div class="sign-grid">${cells}</div>` +
      `<div class="card"><h3>${XY.Glyph.render(info.can ? '今日签到' : '明日再来')}</h3><p data-gx-keep>${info.can ? '可领：' + info.reward.label : '明日 05:00 后可再签'}</p></div>` +
      `<button class="wide has-ico" data-do="activity">${btnIco('activity', '勤')}<span class="btn-tx">${XY.Glyph.render('日常 · 周常活跃　›')}</span></button>`;
    metaPage('签到', body, {
      activity: activityPage,
      signNow: () => {
        const r = XY.Meta.sign(s);
        if (!r.ok) return toast(r.msg);
        signPage();
        XY.Music?.cue?.('sign');
        toast('签到成功 · ' + r.rewards.join('、'));
      }
    }, {
      back: inn, tab: 'inn', seal: '签到', scene: 'sign', keepScroll: true,
      footer: btn('back', '返回客栈') + btn('signNow', info.can ? '今日签到' : '今日已签', true, !info.can)
    });
  }

  /* ---------- 日常 / 周常活跃 ---------- */
  function activityPage() {
    const s = state();
    const info = XY.Meta.activityInfo(s);
    const week = XY.Meta.weekInfo(s);
    const canClaim = info.chests.some(c => c.can) || week.tasks.some(t => t.can) || week.chest.can;
    const pct = v => Math.max(0, Math.min(100, v)) + '%';
    const chests = info.chests.map(c => `<button class="chest${c.claimed ? ' done' : c.can ? ' can' : ''}" data-do="chest-${c.id}" ${c.can ? '' : 'disabled'}>
      ${btnIco('claim', '领')}<b>${XY.Glyph.mix([{ raw: XY.Glyph.mark(c.pts) }, ' 宝箱'])}</b><small data-gx-keep>${c.label}</small><span>${XY.Glyph.render(c.claimed ? '已领' : c.can ? '领取' : '未达')}</span></button>`).join('');
    const acts = Object.keys(XY.Meta.ACTIONS).map(k => {
      const a = XY.Meta.ACTIONS[k], done = Math.min(a.cap, info.counts[k] || 0);
      return `<div class="act-row${done >= a.cap ? ' done' : ''}"><span>${XY.Glyph.render(a.name)}</span><small>${XY.Glyph.render(`${done}/${a.cap}　+${a.pts} 点`)}</small></div>`;
    }).join('');
    const tasks = week.tasks.map(t => `<div class="shop-row">
      <span><b>${XY.Glyph.render(t.name)}</b><small>${XY.Glyph.render(`${t.cur}/${t.goal} · 周活跃 +${t.pts} · ${rewardText(t.reward)}`)}</small></span>
      <button class="has-ico" data-do="task-${t.id}" ${t.can ? '' : 'disabled'}>${btnIco('claim', '领')}<span class="btn-tx">${XY.Glyph.render(t.claimed ? '已领' : t.can ? '领取' : '进行中')}</span></button>
    </div>`).join('');
    const body = `<div class="meta-strip"><span>${XY.Glyph.render('今日活跃')} <b>${info.pts}/100</b></span><span>${XY.Glyph.render('本周活跃')} <b>${week.pts}/300</b></span></div>
      <div class="progress"><i style="width:${pct(info.pts)}%"></i></div>
      <div class="chest-row">${chests}</div>
      <details class="fold" open><summary>${XY.Glyph.render('今日活跃来源（上限 100）')}</summary>${acts}</details>
      <div class="progress week-bar"><i style="width:${pct(week.pts)}%"></i></div>
      <section class="card week-card"><h3>${XY.Glyph.render('周常任务')}</h3>${tasks}
        <div class="shop-row week-chest"><span><b>${XY.Glyph.mix(['周活跃 ', { raw: XY.Glyph.mark(week.chest.pts) }, ' 宝箱'])}</b><small data-gx-keep>${week.chest.label}</small></span>
          <button class="has-ico" data-do="weekChest" ${week.chest.can ? '' : 'disabled'}>${btnIco('claim', '领')}<span class="btn-tx">${XY.Glyph.render(week.chest.claimed ? '已领' : week.chest.can ? '领取' : '未达')}</span></button></div>
      </section>`;
    const actions = {
      claimAll: () => {
        const r = XY.Meta.claimAll(s);
        if (!r.claimed) return toast('暂无可领取奖励');
        activityPage();
        XY.Music?.cue?.('claim');
        toast('已领取 ' + r.claimed + ' 项：' + r.rewards.join('、'));
      },
      weekChest: () => {
        const r = XY.Meta.claimWeekChest(s);
        if (!r.ok) return toast(r.msg || '无法领取');
        activityPage();
        XY.Music?.cue?.('claim');
        toast('已领取：' + r.rewards.join('、'));
      }
    };
    info.chests.forEach(c => {
      actions['chest-' + c.id] = () => {
        const r = XY.Meta.claimChest(s, c.id);
        if (!r.ok) return toast(r.msg || '无法领取');
        activityPage();
        XY.Music?.cue?.('claim');
        toast('已领取：' + r.rewards.join('、'));
      };
    });
    week.tasks.forEach(t => {
      actions['task-' + t.id] = () => {
        const r = XY.Meta.claimTask(s, t.id);
        if (!r.ok) return toast(r.msg || '无法领取');
        activityPage();
        XY.Music?.cue?.('claim');
        toast('周活跃 +' + r.pts + '：' + r.rewards.join('、'));
      };
    });
    metaPage('活跃', body, actions, {
      back: signPage, tab: 'inn', seal: '活跃', scene: 'activity', keepScroll: true,
      footer: btn('back', '返回签到') + btn('claimAll', '一键领取', true, !canClaim)
    });
  }

  /* ---------- 离线收益 ---------- */
  function offlinePage() {
    const s = state();
    const info = XY.Meta.offlineInfo(s);
    const mem = XY.Meta.membershipInfo(s);
    const hrs = info.elapsed / 3600e3;
    let body;
    if (!info.unlocked) {
      body = `<div class="card locked-panel"><h3>${XY.Glyph.render('土地公打盹中')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.offline}难后解锁离线收益。</p></div>`;
    } else {
      body = `<div class="center off-hero"><h2>${XY.Glyph.render(`${info.hours.toFixed(1)} / ${info.cap}h`)}</h2><p data-gx-keep>上限 ${info.cap}h</p></div>
        <div class="progress"><i style="width:${Math.min(100, info.hours / info.cap * 100)}%"></i></div>
        ${row('离线时长', hrs < 1 ? Math.floor(info.elapsed / 60000) + ' 分钟' : hrs.toFixed(1) + ' 小时')}
        ${row('预计银两', '+' + info.silver)}
        ${row('满 8 小时赠礼', info.incense ? '香火 ×' + info.incense + '（可领取）' : '香火 ×1（未满 8 小时）')}
        ${row('当前上限', info.cap + ' 小时')}
        <details class="fold rate-fold"><summary aria-label="产出公式">?</summary><p data-gx-keep>每小时产出 = 50 + 15 × 已通关最高难。每日回客栈找土地公领一次，别让银两过了上限。</p></details>
        <section class="card"><h3>${XY.Glyph.render('权益')}</h3><p data-gx-keep>月卡+4h（${mem.monthly ? '生效中' : '未开通'}）· 终身卡+4h（${mem.lifetime ? '已生效' : '未开通'}）</p></section>`;
    }
    metaPage('离线收益', body, {
      claim: () => {
        const r = XY.Meta.claimOffline(s);
        if (!r.ok) return toast(r.msg);
        offlinePage();
        XY.Music?.cue?.('offline');
        toast('领取成功 · ' + r.rewards.join('、'));
      }
    }, {
      back: inn, tab: 'inn', seal: '土地', scene: 'offline', keepScroll: true,
      footer: btn('back', '返回客栈') + btn('claim', info.unlocked ? ((info.ready || info.incense) ? '领取离线收益' : '尚在累积') : '未解锁', true,
        !info.unlocked || (!info.ready && !info.incense))
    });
  }

  /* ---------- 历练 ---------- */
  // 展示层聚合：同名「名称 ×N」条目按首次出现位置合并计数；其余原样、顺序不变。不改 dungeon.js 原始 rewards。
  function aggRewards(list) {
    const items = [], pos = {};
    (list || []).forEach(raw => {
      const s = String(raw);
      const m = /^(.*) ×(\d+)$/.exec(s);
      if (!m) { items.push(s); return; }
      const name = m[1], n = parseInt(m[2], 10);
      if (pos[name] == null) { pos[name] = items.length; items.push([name, n]); }
      else items[pos[name]][1] += n;
    });
    return items.map(x => Array.isArray(x) ? x[0] + ' ×' + x[1] : x).join('、');
  }
  function sweepText(index, rewards, left) {
    return '上次扫荡 · 第' + (index + 1) + '档：' + aggRewards(rewards) + '　今日剩余 ' + left + ' 次';
  }
  // 扫荡成功后的原地局部更新：不重建 .panel、不替换按钮节点。
  // 返回 false 时调用方回退 dungeonTab()（node 桩 / 结构异常）。
  function patchSweepCard(idx, r) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
    const root = typeof document.getElementById === 'function' ? document.getElementById('screen') : null;
    if (!root || typeof root.querySelector !== 'function') return false;
    const card = root.querySelector('.dw-card[data-dungeon="daily"]');
    if (!card) return false;
    const row = card.querySelector('.diff-row[data-tier="' + idx + '"]');
    if (!row) return false;
    const canInsert = typeof row.insertAdjacentElement === 'function' ||
      (row.parentNode && typeof row.parentNode.insertBefore === 'function');
    if (!canInsert) return false;

    // 滚动锚定：插入/移除结果条可能触发浏览器 scroll anchoring
    const panel = root.querySelector('.panel');
    const top = panel && typeof panel.scrollTop === 'number' ? panel.scrollTop : null;
    const rootTop = typeof root.scrollTop === 'number' ? root.scrollTop : null;

    const strip = document.createElement('p');
    strip.className = 'dw-result';
    strip.setAttribute('role', 'status');
    strip.setAttribute('aria-live', 'polite');
    strip.setAttribute('data-gx-keep', '');
    strip.textContent = sweepText(idx, r.rewards, r.left);

    const badge = card.querySelector('header .badge');
    const badgeHtml = (badge && XY.Glyph && XY.Glyph.render) ? XY.Glyph.render('今日剩余 ' + r.left + ' 次') : null;

    if (typeof root.querySelectorAll === 'function') {
      Array.prototype.forEach.call(root.querySelectorAll('.dw-result'), el => {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    }
    if (typeof row.insertAdjacentElement === 'function') row.insertAdjacentElement('afterend', strip);
    else row.parentNode.insertBefore(strip, row.nextSibling);

    if (badge && badgeHtml != null) badge.innerHTML = badgeHtml;
    if (r.left <= 0 && typeof card.querySelectorAll === 'function') {
      Array.prototype.forEach.call(card.querySelectorAll('[data-do^="fight-"],[data-do^="sweep-"]'), b => {
        b.disabled = true;
      });
    }
    if (panel && top != null) panel.scrollTop = top;
    if (rootTop != null) root.scrollTop = rootTop;
    return true;
  }
  function dungeonRewards(df) {
    const out = [];
    if (df.silver) out.push(icoTag('exchange', '银', 'mini-ico') + XY.Glyph.mark(String(df.silver)));
    if (df.charms) out.push(icoTag('charm', '符', 'mini-ico') + XY.Glyph.render('×') + XY.Glyph.mark(String(df.charms)));
    if (df.merit) out.push(icoTag('claim', '功', 'mini-ico') + XY.Glyph.mark(String(df.merit)));
    if (df.exp) out.push(icoTag('fate', '经', 'mini-ico') + XY.Glyph.mark(String(df.exp)));
    // 装备 chip：首通必掉、第 12 档必掉，其余 50%（与 grantGear 同口径）
    out.push(icoTag('bag', '装', 'mini-ico') + XY.Glyph.render('装备 ' + ((df.index === 11 || !df.cleared) ? 100 : 50) + '%'));
    return `<span class="reward-chips">${out.join('')}</span>`;
  }
  /* 返回键顺序：非默认段 → 默认段 → 山门（XY.UI.home） */
  function tierBack() {
    if (dungeonSeg != null && dungeonSeg !== XY.Dungeon.defaultSeg(state())) {
      dungeonSeg = null;
      dungeonTab();
      return;
    }
    return XY.UI.home();
  }
  function dungeonTab() {
    const s = state();
    const d = XY.Dungeon.list(s)[0];
    if (!d) return XY.UI.home();
    const actions = {};
    const strip = `<div class="meta-strip"><span>${XY.Glyph.render('日常副本')}</span><span>${XY.Glyph.render('每日 2 次 · 可累积 2 天')}</span></div>`;
    const opts = { tab: 'dungeon', seal: '历练', back: tierBack, scene: 'dungeon', keepScroll: true };
    if (!d.unlocked) {
      const locked = `<section class="dw-card locked"><header><h3>${XY.Glyph.render(d.name)}</h3><span class="badge">${XY.Glyph.render('未解锁')}</span></header>
        <details class="fold dw-desc"><summary>${XY.Glyph.render('副本说明')}</summary><p data-gx-keep>${d.desc}</p></details>
        <div class="lock-note">${XY.Glyph.render(`通关第${d.unlock}难解锁 · 十二档挑战：Lv.10 - Lv.120`)}</div></section>`;
      metaPage('历练', strip + locked, actions, opts);
      return;
    }
    const seg = dungeonSeg == null ? XY.Dungeon.defaultSeg(s) : dungeonSeg;
    const segs = [0, 1, 2].map(i => {
      actions['tier-seg-' + i] = () => { dungeonSeg = i; dungeonTab(); };
      return `<button data-do="tier-seg-${i}" class="seg${i === seg ? ' on' : ''}" aria-pressed="${i === seg}">${XY.Glyph.render(`第${i * 4 + 1}至${i * 4 + 4}档`)}</button>`;
    }).join('');
    const rows = d.diffs.filter(df => df.seg === seg).map(df => {
      const i = df.index;
      actions['fight-' + i] = () => XY.UI.startDungeon('daily', i);
      actions['sweep-' + i] = () => {
        const r = XY.Dungeon.sweep(s, 'daily', i);
        if (!r.ok) return toast(r.msg);
        XY.Music?.cue?.('sweep');
        lastSweep = { index: i, rewards: r.rewards };
        let patched = false;
        try { patched = patchSweepCard(i, r); } catch (e) { patched = false; }
        if (!patched) dungeonTab();
      };
      const res = lastSweep && lastSweep.index === i
        ? `<p class="dw-result" role="status" aria-live="polite" data-gx-keep>${sweepText(i, lastSweep.rewards, d.left)}</p>`
        : '';
      const fightOff = !(d.left > 0 && !df.lvLocked);
      const sweepOff = !(df.cleared && d.left > 0 && !df.lvLocked);
      return `<div class="diff-row" data-tier="${i}">
          <div><b>${XY.Glyph.render(`${df.name} · Lv.${df.lv}`)}</b><small>${dungeonRewards(df)}${df.cleared ? ` · ${XY.Glyph.render('已首通')}` : ''}</small></div>
          <button class="has-ico" data-do="fight-${i}"${fightOff ? ' disabled' : ''}>${btnIco('fight', '战')}<span class="btn-tx">${XY.Glyph.render('挑战')}</span></button>
          <button class="has-ico" data-do="sweep-${i}"${sweepOff ? ' disabled' : ''}>${btnIco('sweep', '扫')}<span class="btn-tx">${XY.Glyph.render('扫荡')}</span></button>
        </div>${res}`;
    }).join('');
    const card = `<section class="dw-card" data-dungeon="daily"><header><h3>${XY.Glyph.render(d.name)}</h3><span class="badge">${XY.Glyph.render(`今日剩余 ${d.left} 次`)}</span></header>
      <details class="fold dw-desc"><summary>${XY.Glyph.render('副本说明')}</summary><p data-gx-keep>${d.desc}</p></details>${rows}</section>`;
    const body = strip + `<div class="tier-seg" role="tablist">${segs}</div>` + card;
    metaPage('历练', body, actions, opts);
  }

  function dungeonWin() {
    const s = state();
    const run = s.run;
    if (!run || run.kind !== 'dungeon') return dungeonTab();
    const id = run.dungeon, diff = run.diff;
    const def = XY.Dungeon.get(id);
    const idx = XY.Dungeon.tierIndex(diff);
    const df = def && idx >= 0 ? def.diffs[idx] : null;
    const lvBefore = s.level || 1;
    const res = XY.Dungeon.finish(s, id, diff, true);
    s.run = null;
    XY.State.save();
    const rewards = res.ok ? res.rewards : [];
    const left = res.left != null ? res.left : XY.Dungeon.leftOf(s);
    const title = (def ? def.name : '说书人 · 历练') + (df ? ` · ${df.name} · Lv.${df.lv}` : '');
    const body = `<div class="center"><h2>${XY.Glyph.render(title)}</h2><p data-gx-keep>${res.ok ? (res.first ? '首次通关！已解锁该档扫荡。' : '历练完成，奖励已入行囊。') : (res.msg || '奖励结算异常')}</p></div>
      ${row('获得奖励', rewards.length ? rewards.join('、') : '无')}
      ${row('当前等级', 'Lv.' + (s.level || 1) + ((s.level || 1) > lvBefore ? ' · 升级！' : ''))}
      ${row('今日剩余次数', left + ' 次')}
      ${row('通关标记', res.ok && res.first ? '首次通关' : '已通')}`;
    if (res.ok) XY.Music?.cue?.(res.first ? 'dungeonFirst' : 'dungeonWin');
    metaPage('历练告捷', body, {
      again: () => {
        s.run = null;
        if (idx < 0) return dungeonTab();
        XY.UI.startDungeon('daily', idx);
      }
    }, {
      back: dungeonTab, tab: 'dungeon', seal: '告捷', scene: 'dungeonWin',
      footer: btn('back', '返回历练') + btn('again', left > 0 ? '再次挑战' : '今日次数已尽', true, left <= 0)
    });
  }

  function dungeonFail() {
    const s = state();
    const run = s.run;
    const id = run && run.kind === 'dungeon' ? run.dungeon : null;
    const diff = run ? run.diff : 0;
    const def = id && XY.Dungeon.get(id);
    const idx = XY.Dungeon.tierIndex(diff);
    const df = def && idx >= 0 ? def.diffs[idx] : null;
    const title = (def ? def.name : '说书人 · 历练') + (df ? ` · ${df.name} · Lv.${df.lv}` : '');
    s.run = null;
    XY.State.save();
    const body = `<div class="center"><h2>${XY.Glyph.render(title)}</h2><p data-gx-keep>挑战失败，次数未扣除。</p></div>
      <section class="card"><h3>${XY.Glyph.render('无惩罚重来')}</h3><p data-gx-keep>副本只在通关时消耗次数。可重新挑战，或返回历练页换一档。</p></section>`;
    XY.Music?.cue?.('dungeonFail');
    metaPage('副本中断', body, {
      retry: () => {
        if (idx >= 0) XY.UI.startDungeon('daily', idx);
        else dungeonTab();
      }
    }, {
      back: dungeonTab, tab: 'dungeon', seal: '挫折', scene: 'dungeonFail',
      footer: btn('back', '返回历练') + btn('retry', '重新挑战', true)
    });
  }

  /* ---------- 万象 ---------- */
  function world() {
    const s = state();
    const m = s.meta;
    const gachaUnlocked = XY.Meta.unlocked(s, 'gacha');
    const fashionUnlocked = XY.Meta.unlocked(s, 'fashion');
    const codexUnlocked = XY.Meta.unlocked(s, 'codex');
    const cx = XY.Meta.codexInfo(s);
    const cards = [
      { key: 'goGacha', glyph: '宝', icon: 'gacha', title: '货郎 · 寻宝', sub: '乾坤袋 · 概率公示', status: gachaUnlocked ? ('寻宝令 ' + (m.tickets || 0) + ' · 保底 ' + (XY.Gacha.NORMAL.pityMax - m.gacha.normalPity) + ' 抽') : '', need: XY.Meta.FEATURES.gacha, unlocked: gachaUnlocked, dot: gachaUnlocked && (m.tickets || 0) > 0 },
      { key: 'goWardrobe', glyph: '衣', icon: 'wardrobe', title: '织女 · 时装', sub: '程序化配色 · 零战力', status: fashionUnlocked ? ('已藏 ' + XY.Fashion.ownedCount(s) + ' 套 · 风华 ' + XY.Fashion.glamour(s)) : '', need: XY.Meta.FEATURES.fashion, unlocked: fashionUnlocked, dot: false },
      { key: 'goCodex', glyph: '鉴', icon: 'codex', title: '书中仙 · 西游图鉴', sub: '八十一难妖王录', status: codexUnlocked ? ('已入册 ' + cx.count + '/' + cx.total) : '', need: XY.Meta.FEATURES.codex, unlocked: codexUnlocked, dot: codexUnlocked && cx.milestones.some(x => x.can) },
      { key: 'goEquip', glyph: '装', icon: 'equip', title: '套装图鉴', sub: '九卷主题套 · 3D 外观', status: '主题套 ' + XY.SETS.length + ' 卷', need: XY.Meta.FEATURES.codex, unlocked: codexUnlocked }
    ];
    const grid = cards.map(c => c.unlocked
      ? `<button class="world-card" data-do="${c.key}">${icoTag(c.icon, c.glyph)}<span><b>${XY.Glyph.render(c.title)}</b><small>${XY.Glyph.render(c.status || c.sub)}</small></span>${c.dot ? '<em></em>' : ''}</button>`
      : `<button class="world-card locked" disabled>${icoTag(c.icon, c.glyph)}<span><b>${XY.Glyph.render(c.title)}</b><small>${XY.Glyph.render(`通关第${c.need}难解锁`)}</small></span></button>`
    ).join('');
    const body = strip(s) + `<div class="world-grid">${grid}</div>
      <section class="card"><h3>${XY.Glyph.render('万象')}</h3><p data-gx-keep>货郎管寻宝，织女管衣裳，书中仙记妖王。主线推进到第 9 难后，万象逐步开放。</p></section>`;
    metaPage('万象', body, { goGacha: gacha, goWardrobe: wardrobe, goCodex: codex, goEquip: equipCodex }, {
      tab: 'world', seal: '万象', back: XY.UI.home, scene: 'world'
    });
  }

  /* ---------- 寻宝 ---------- */
  // 寻宝与仙市沿用同一份限购口径，云端已用次数与本地取大，不重复扣减。
  function marketOffers(s, wallet) {
    return XY.Gacha.offers(s).map(e => {
      const used = Math.max(e.used, wallet?.used?.[e.id] || 0);
      const remaining = e.remaining === null ? null : Math.max(0, e.remaining - (used - e.used));
      return { ...e, used, remaining, canBuy: e.canBuy && remaining !== 0 };
    });
  }

  function gachaRows(s, actions, refresh) {
    const offers = marketOffers(s, XY.Cloud?.eligible?.() && XY.Cloud.ingots());
    function row(key, name, detail, label, enabled, buy) {
      if (!buy) return `<div class="shop-row"><span><b>${XY.Glyph.render(name)}</b><small>${XY.Glyph.render(detail)}</small></span><small class="owned-tag">${XY.Glyph.render(label)}</small></div>`;
      actions[key] = () => {
        const r = buy();
        if (!r.ok) return toast(r.msg);
        refresh();
        XY.Music?.cue?.('buy');
        toast(r.item ? '已兑换 · ' + r.item.name : '兑换成功 · ' + r.rewards.join('、'));
      };
      return `<div class="shop-row"><span><b>${XY.Glyph.render(name)}</b><small>${XY.Glyph.render(detail)}</small></span>
        <button class="has-ico" data-do="${key}" ${enabled ? '' : 'disabled'}>${btnIco('exchange', '兑')}<span class="btn-tx">${XY.Glyph.render(label)}</span></button></div>`;
    }
    const meritShop = offers.filter(e => e.currency === 'merit').map(e => {
      const left = e.remaining === null ? '' : ` · 本周余 ${e.remaining}`;
      return row('buy-' + e.id, e.name, `功德 ${e.price}${left}`, e.remaining === 0 ? '售罄' : '兑换', e.canBuy, () => XY.Gacha.shopBuy(s, e.id));
    }).join('');
    const fashionShop = XY.Fashion.collectibles().map(it => {
      const owned = XY.Fashion.isOwned(s, it.id), cost = it.essence || 300;
      return row('redeem-' + it.id, it.name, `${it.rarity}品 · ${XY.Fashion.HERO_NAMES[it.hero] || it.hero} · 风华 ${it.glamour}`,
        owned ? '已拥有' : `灵蕴 ${cost}`, s.meta.essence >= cost, owned ? null : () => XY.Gacha.redeem(s, it.id));
    }).join('');
    return { fashionShop, meritShop };
  }

  const INGOT_GOODS = [
    ['peach', '蟠桃', 50, 10, '战斗中回复 50% 生命'],
    ['revive', '还魂丹', 200, 3, '满血复活 · 每关 1 次'],
    ['attack', '大力丹', 150, 5, '战斗中使用 · 本关攻击 +30%'],
    ['guard', '金刚符', 150, 5, '战斗中使用 · 本关减伤 30%'],
    ['xp', '悟道丹', 300, 2, '经验双倍 30 分钟'],
    ['silver', '聚宝符', 300, 2, '银两双倍 30 分钟'],
    ['ticket', '寻宝令', 300, 3],
    ['silver5', '强化符 5%', 150, 2],
    ['silver10', '强化符 10%', 300, 1]
  ];

  const MARKET_UNITS = { all: '精选', silver: '银两', merit: '功德', essence: '灵蕴', ingot: '金元宝' };

  function marketGoods(s, wallet) {
    const offers = marketOffers(s, wallet);
    const goods = offers.map(e => {
      const rate = Object.keys(e.reward.charms || {})[0];
      const count = rate ? s.charms[rate] : e.reward.tickets ? s.meta.tickets : s.silver;
      return { ...e, key: 'buy-' + e.id, count: count || 0, limit: e.daily || e.limit,
        icon: rate ? 'charm' : e.reward.tickets ? 'gacha' : 'exchange',
        effect: rate ? '强化时使用 · 提高成功率' : e.reward.tickets ? '可在万象寻宝时使用' : '可用于强化与寻宝',
        delivery: rewardText(e.reward), shared: !!wallet && e.remaining !== null };
    });
    for (const fit of XY.Fashion.collectibles()) {
      const owned = XY.Fashion.isOwned(s, fit.id);
      goods.push({ key: 'redeem-' + fit.id, id: fit.id, name: fit.name, fit, owned,
        currency: 'essence', price: fit.essence || 300, count: owned ? 1 : 0,
        effect: `${XY.Fashion.HERO_NAMES[fit.hero]} · ${fit.rarity}品 · 永久外观 · 风华 +${fit.glamour} · 不加战力` });
    }
    if (wallet) for (const [id, name, price, limit, effect] of INGOT_GOODS) {
      const shared = goods.find(e => e.id === id);
      const used = Math.max(wallet.used[id] || 0, shared?.used || 0);
      const timed = id === 'xp' || id === 'silver';
      const active = timed && XY.Cloud.boost(id);
      const icon = { peach: 'fate', revive: 'revive', attack: 'fight', guard: 'shell', xp: 'artifact', silver: 'exchange' };
      goods.push({ key: 'ingotBuy-' + id, id, name, price, currency: 'ingot', limit,
        remaining: Math.max(0, limit - used), daily: id !== 'ticket', shared: !!shared,
        icon: shared?.icon || icon[id], count: shared?.count ?? (wallet.items[id] || 0), timed, active,
        delivery: shared?.delivery || `${name} ×1`,
        effect: shared ? shared.effect : effect + (timed ? ' · 在此使用' : ' · 战场使用') +
          (active ? ` · 生效至 ${fmtTime(wallet.until[id])}` : '') });
    }
    return goods;
  }

  function market(back) {
    // 本次逛市的选择和滚动锚点只留在闭包中，退出后从精选重新开始。
    let tab = 'all', filter = false, selected = null, top = 0, busy = false, activeRoot;
    const panel = () => document.getElementById('screen').querySelector('.panel');
    const gx = XY.Glyph.render;
    function close() {
      selected = null;
      render();
      const el = panel();
      if (el) el.scrollTop = top;
    }
    function lockButtons() {
      activeRoot.setAttribute('aria-busy', 'true');
      activeRoot.querySelectorAll('button').forEach(b => b.disabled = true);
    }
    async function transact(request, message, cue) {
      if (busy || !activeRoot?.isConnected) return;
      busy = true;
      lockButtons();
      try {
        await request();
        if (cue && activeRoot?.isConnected) XY.Music?.cue?.(cue);
      } catch (err) {
        message = err.message;
      } finally {
        busy = false;
      }
      if (!activeRoot?.isConnected) return;
      render();
      toast(message);
    }
    function render() {
      const s = state(), actions = {};
      const eligible = XY.Cloud?.eligible?.(), wallet = eligible ? XY.Cloud.ingots() : null;
      const balance = { silver: s.silver, merit: s.meta.merit, essence: s.meta.essence };
      if (eligible) balance.ingot = wallet?.balance ?? '—';
      if (tab === 'ingot' && !eligible) tab = 'all';
      const goods = marketGoods(s, wallet);
      const reason = e => e.owned ? '已拥有' : e.remaining === 0 ? '售罄' :
        balance[e.currency] < e.price ? MARKET_UNITS[e.currency] + '不足' : '';
      const price = e => `${MARKET_UNITS[e.currency]} ${e.price}`;
      const limit = e => e.fit ? '限购 1 件' : e.limit ? `${e.daily ? '今日' : '本周'}余 ${e.remaining}/${e.limit}` : '不限购';
      const current = goods.find(e => e.key === selected);
      const funds = Object.keys(balance).map(k => `<span>${gx(MARKET_UNITS[k])} <b>${balance[k]}</b></span>`).join('');
      const tabs = ['all', ...Object.keys(balance)].map(k => {
        actions['mh-tab-' + k] = () => {
          if (tab !== k && k !== 'all') XY.Music?.cue?.(k);
          tab = k; selected = null; render();
        };
        return `<button data-do="mh-tab-${k}" aria-pressed="${k === tab}">${gx(MARKET_UNITS[k])}</button>`;
      }).join('');
      actions['mh-filter'] = () => { filter = !filter; selected = null; render(); };
      const shelf = goods.filter(e => (tab === 'all' || tab === e.currency) && (!filter || !reason(e)));
      const pick = tab === 'all' && (shelf.find(e => e.fit && !reason(e)) || shelf.find(e => !reason(e)) || shelf[0]);
      function icon(e) {
        const fit = e.fit;
        return fit ? `<span class="mh-icon">${img(fit.hero, fit.skin)}</span>` : icoTag(e.icon, e.name[0], 'mh-icon');
      }
      function card(e) {
        const action = 'mh-view-' + e.key;
        actions[action] = () => {
          if (!selected) top = panel()?.scrollTop || 0;
          selected = e.key;
          render();
          document.getElementById('screen').querySelector('.mh-sheet')?.scrollIntoView({ block: 'nearest' });
        };
        const status = reason(e) || (e.fit ? e.fit.rarity + '品 · 永久' : limit(e));
        const text = `<b>${gx(e.name)}</b><small class="mh-tag">${gx(status)}</small><span class="mh-price">${gx(price(e))}</span>`;
        return e === pick ? `<section class="mh-banner"><b>${gx('推荐 · ' + e.name)}</b>
          <small>${gx(status)} · ${gx(price(e))}</small><button data-do="${action}">${gx(e.fit ? '预览外观' : '查看商品')}</button></section>` :
          `<button class="mh-item" data-do="${action}" aria-pressed="${e === current}">${icon(e)}${text}</button>`;
      }
      function detail(e) {
        const cloud = e.currency === 'ingot', fit = e.fit, blocked = reason(e);
        const funds = balance[e.currency], after = funds >= e.price && !blocked ? funds - e.price : '—';
        actions['mh-close'] = close;
        if (!blocked) actions[e.key] = () => {
          if (cloud) return transact(() => XY.Cloud.trade('buy', e.id), '已购买 · ' + e.name, 'buy');
          const fresh = marketGoods(s, XY.Cloud?.eligible?.() && XY.Cloud.ingots()).find(x => x.key === e.key);
          if (!fresh || reason(fresh) || fresh.price !== e.price) {
            render();
            return toast('商品已变化，请重新确认');
          }
          const r = fit ? XY.Gacha.redeem(s, e.id) : XY.Gacha.shopBuy(s, e.id);
          render();
          if (r.ok) XY.Music?.cue?.('buy');
          toast(!r.ok ? r.msg : r.item ? '已兑换 · ' + r.item.name : '兑换成功 · ' + r.rewards.join('、'));
        };
        let use = '';
        if (e.timed) {
          const key = 'ingotUse-' + e.id, enabled = e.count > 0 && !e.active;
          if (enabled) actions[key] = () => transact(() => XY.Cloud.trade('use', e.id), '已使用 · ' + e.name);
          use = `<button data-do="${key}" ${enabled ? '' : 'disabled'}>${gx(e.active ? '生效中' : '使用')}</button>`;
        }
        const preview = fit ? `<div class="mh-preview">${icon(e)}${gx(XY.Fashion.SLOTS.includes(fit.hero) ? '试穿预览' : '收藏预览')}</div>` : '';
        return `<section class="mh-sheet" role="region" aria-label="商品详情"><h3>${gx(e.name)}</h3>${preview}
          <p data-gx-keep>${e.effect}</p><p data-gx-keep>直接到账 ${fit ? '永久外观 ×1' : e.delivery} · 库存 ${e.count}</p>
          <p data-gx-keep>${limit(e)}${e.shared ? ' · 共享限购' : ''}</p>
          <p data-gx-keep><b class="mh-price">价格 ${price(e)}</b> · 余额 ${funds} · 购后余额 ${after}</p>
          <div class="mh-actions"><button data-do="mh-close">${gx('关闭')}</button>${use}
          <button class="primary" data-do="${e.key}" ${blocked ? 'disabled' : ''}>${gx(blocked || (cloud ? '确认购买' : '确认兑换'))}</button></div></section>`;
      }
      let load = '';
      if (eligible && !wallet && (tab === 'all' || tab === 'ingot')) {
        actions.ingotLoad = () => transact(() => XY.Cloud.loadIngots(), '金元宝已加载');
        load = `<div class="mh-actions"><span data-gx-keep>请联网加载金元宝余额</span><button data-do="ingotLoad">${gx('加载金元宝')}</button></div>`;
      }
      const body = `<div class="mh"><div class="mh-wallet">${funds}</div>${pick ? card(pick) : ''}
        <div class="mh-tabs">${tabs}</div><button data-do="mh-filter" aria-pressed="${filter}">${gx('只看可购')}</button>
        ${load}${current ? detail(current) : ''}
        ${tab === 'silver' ? '<small data-gx-keep>银两价格随最高通关进度变化，每日早五点补货。</small>' : ''}
        <div class="mh-grid">${shelf.filter(e => e !== pick).map(card).join('')}</div>
        ${shelf.length || load ? '' : '<p data-gx-keep>暂无可购商品，可关闭筛选查看全部。</p>'}</div>`;
      metaPage('商城', body, actions, { seal: '商城', scene: 'market', keepScroll: true,
        back: current ? close : back || XY.UI.home, tab: back === inn ? 'inn' : 'home',
        headerBack: btn('back', '返回') });
      XY.Music?.duck?.(!!current);
      activeRoot = document.getElementById('screen').querySelector('.mh');
      if (busy) lockButtons();
    }
    render();
  }

  function gacha(showSkip = false) {
    const s = state();
    const N = XY.Gacha.NORMAL;
    const G = XY.Gacha;
    const m = s.meta;
    if (!XY.Meta.unlocked(s, 'gacha')) {
      metaPage('寻宝', strip(s) + `<div class="card locked-panel"><h3>${XY.Glyph.render('乾坤袋尚未开张')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.gacha}难后解锁寻宝。</p></div>`, {}, {
        back: world, tab: 'world', seal: '寻宝', scene: 'gacha'
      });
      return;
    }
    const g = m.gacha;
    const left = N.pityMax - g.normalPity;
    const pulls = lastPull ? `<section class="card gacha-result"><h3>${XY.Glyph.render(`本次寻宝 · ${lastPull.pay === 'ticket' ? '消耗寻宝令 ' + lastPull.cost : '消耗银两 ' + lastPull.cost}`)}</h3>
      ${showSkip === true ? btn('skipPull','跳过乐句') : ''}
      <div class="pulls">${lastPull.results.map(r => `<div class="pull tier-${r.tier}"><b>${XY.Glyph.mark(r.tierName)}</b><span>${XY.Glyph.render(r.name)}</span></div>`).join('')}</div>
      <p data-gx-keep>神品保底进度：${left}/60 抽 · 十连必出灵品以上</p></section>` : '';
    const canT1 = G.canAfford(s, 1, 'ticket'), canT10 = G.canAfford(s, 10, 'ticket');
    const canS1 = G.canAfford(s, 1, 'silver'), canS10 = G.canAfford(s, 10, 'silver');
    const rates = N.table.map(r => `<tr><td>${XY.Glyph.mark(r[0])}</td><td>${r[1]}</td><td data-gx-keep>${r[2]}</td></tr>`).join('');
    const actions = {};
    const { fashionShop, meritShop } = gachaRows(s, actions, gacha);
    const logs = G.history(s, 12).map(h => `<div class="log-row"><span class="tier-tag tier-${h.tier}">${XY.Glyph.mark(h.tierName)}</span><span>${XY.Glyph.render(h.name)}</span><small>${fmtTime(h.t)}</small></div>`).join('') || '<p>' + XY.Glyph.render('尚无寻宝记录。') + '</p>';
    const body = `<div class="meta-strip"><span>${XY.Glyph.render('寻宝令')} <b>${m.tickets || 0}</b></span><span>${XY.Glyph.render('银两')} <b>${s.silver}</b></span><span>${XY.Glyph.render('保底')} <b>${XY.Glyph.render(`${left} 抽`)}</b></span></div>
      ${pulls}
      <section class="card gacha-box">
        <h3>${XY.Glyph.render('货郎 · 乾坤袋')}</h3>
        <div class="gacha-btns">
          ${btn('pullT1', '寻宝令 · 单抽', true, !canT1)}
          ${btn('pullT10', '寻宝令 · 十连（9 折）', true, !canT10)}
          ${btn('pullS1', '银两 · 单抽 1500', false, !canS1)}
          ${btn('pullS10', '银两 · 十连 13500', false, !canS10)}
        </div>
      </section>
      <details class="fold"><summary>${XY.Glyph.render('概率公示')}</summary>
        <p data-gx-keep>单抽 1 寻宝令 / 1500 银两；十连 9 折且必出灵品以上。新手前 10 抽必出灵品以上。</p>
        <table class="rate-table"><thead><tr><th>${XY.Glyph.render('品阶')}</th><th>${XY.Glyph.render('概率')}</th><th>${XY.Glyph.render('可得')}</th></tr></thead><tbody>${rates}</tbody></table>
        <p data-gx-keep>十连保底：若十抽内无灵品以上，最后一抽提升为灵品。神品保底：累计 60 抽必出神品。重复仙 / 神品转灵蕴 60 / 150。</p>
      </details>
      <details class="fold"><summary>${XY.Glyph.render('灵蕴兑换 · 永久时装与皮肤')}</summary>${fashionShop}</details>
      <details class="fold"><summary>${XY.Glyph.render('功德商店')}</summary>${meritShop}</details>
      <details class="fold"><summary>${XY.Glyph.render(`最近寻宝记录（${g.history.length}）`)}</summary><div class="gacha-log">${logs}</div></details>`;
    function doPull(count, pay) {
      const r = XY.Gacha.pull(s, count, pay);
      if (!r.ok) return toast(r.msg);
      lastPull = r;
      const best = r.results.reduce((mx, x) => Math.max(mx, x.tier), 0);
      gacha(true);
      XY.Music?.cue?.('gacha' + (best + 1));
      const skip = document.getElementById('screen')?.querySelector?.('[data-do="skipPull"]');
      if (skip) setTimeout(() => skip.remove(), 1500);
      toast(`寻宝完成 ${count} 抽 · 最高${XY.Gacha.tierName(best)}品`);
    }
    Object.assign(actions, {
      skipPull: () => { XY.Music?.skipCue?.(); gacha(); },
      pullT1: () => doPull(1, 'ticket'),
      pullT10: () => doPull(10, 'ticket'),
      pullS1: () => doPull(1, 'silver'),
      pullS10: () => doPull(10, 'silver')
    });
    metaPage('寻宝', body, actions, { back: world, tab: 'world', seal: '寻宝', scene: 'gacha', keepScroll: true });
  }

  /* ---------- 时装 ---------- */
  function wardrobe() {
    const s = state();
    const F = XY.Fashion;
    if (!XY.Meta.unlocked(s, 'fashion')) {
      metaPage('时装', strip(s) + `<div class="card locked-panel"><h3>${XY.Glyph.render('织女的针线盒还没打开')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.fashion}难后解锁时装外观。</p></div>`, {}, {
        back: world, tab: 'world', seal: '时装', scene: 'wardrobe'
      });
      return;
    }
    const trial = F.trialActive(s);
    const actions = {};
    const heroCards = F.SLOTS.map(hero => {
      const eq = F.equippedItem(s, hero);
      const fits = F.forHero(hero).map(it => {
        const owned = F.isOwned(s, it.id);
        const on = eq && eq.id === it.id;
        actions['wear-' + it.id] = () => {
          const r = F.equip(s, it.id);
          if (!r.ok) return toast(r.msg);
          wardrobe();
          XY.Music?.cue?.('wear');
          toast('已换上 · ' + r.item.name);
        };
        return `<div class="fit${owned ? ' owned' : ' locked'}${on ? ' on' : ''}">
          ${owned ? img(hero, it.skin || null) : '<span class="silhouette">' + XY.Glyph.render('？') + '</span>'}
          <b>${XY.Glyph.render(it.name)}</b>
          <small>${XY.Glyph.render(it.rarity === 'default' ? '初始' : it.rarity + '品 · 风华 ' + it.glamour)}</small>
          ${owned ? `<button class="has-ico" data-do="wear-${it.id}" ${on ? 'disabled' : ''}>${btnIco('wardrobe', '衣')}<span class="btn-tx">${XY.Glyph.render(on ? '已穿' : '穿戴')}</span></button>` : '<small>' + XY.Glyph.render('寻宝 / 灵蕴兑换') + '</small>'}
        </div>`;
      }).join('');
      return `<section class="fit-card">
        <div class="fit-head">${img(hero)}<div><h3>${XY.Glyph.render(F.HERO_NAMES[hero])}</h3><p>${XY.Glyph.render(`当前：${eq ? eq.name : '默认'}${trial && trial.hero === hero ? ' · 试用中：' + trial.name : ''}`)}</p></div></div>
        <div class="fit-grid">${fits}</div>
      </section>`;
    }).join('');
    const skins = F.collectibles().filter(it => !F.SLOTS.includes(it.hero)).map(it => {
      const owned = F.isOwned(s, it.id);
      return `<div class="shop-row"><span><b>${XY.Glyph.render(it.name)}</b><small>${XY.Glyph.render(`${F.HERO_NAMES[it.hero] || it.hero} · ${it.rarity}品 · 风华 ${it.glamour}`)}</small></span>
        <small class="owned-tag">${XY.Glyph.render(owned ? '已拥有' : '寻宝获得')}</small></div>`;
    }).join('');
    const body = `<div class="meta-strip"><span>${XY.Glyph.render('风华值')} <b>${F.glamour(s)}</b></span><span>${XY.Glyph.render('已收集')} <b>${F.ownedCount(s)}/${F.collectibles().length}</b></span></div>
      ${trial ? `<section class="card"><h3>${XY.Glyph.render('体验时装')}</h3><p data-gx-keep>${trial.name} 试用中，至 ${fmtTime(trial.until)} 失效。装备永久时装后以永久时装为准。</p></section>` : ''}
      ${heroCards}
      <section class="fit-card"><div class="fit-head"><div><h3>${XY.Glyph.render('坐骑 · 宠物皮肤')}</h3><p data-gx-keep>只计风华，不改战斗数值</p></div></div>${skins}</section>`;
    metaPage('时装', body, actions, { back: world, tab: 'world', seal: '时装', scene: 'wardrobe', keepScroll: true });
  }

  /* ---------- 西游图鉴 ---------- */
  function codex() {
    const s = state();
    const info = XY.Meta.codexInfo(s);
    if (!info.unlocked) {
      metaPage('西游图鉴', `<div class="card locked-panel"><h3>${XY.Glyph.render('书中仙还在打盹')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.codex}难后解锁西游图鉴，收录沿途妖王。</p></div>`, {}, {
        back: world, tab: 'world', seal: '图鉴', scene: 'codex'
      });
      return;
    }
    const c = s.meta.codex;
    const seenAll = new Set(c.seen.concat(c.boss)).size;
    const milestones = info.milestones.map(m => `<div class="shop-row">
      <span><b>${XY.Glyph.render(`${m.n} 位妖王`)}</b><small>${XY.Glyph.render(rewardText(m.reward) + (m.title ? ' + 称号「' + m.title + '」' : ''))}</small></span>
      <button class="has-ico" data-do="codex-${m.n}" ${m.can ? '' : 'disabled'}>${btnIco('claim', '领')}<span class="btn-tx">${XY.Glyph.render(m.claimed ? '已领' : m.can ? '领取' : (info.count + '/' + m.n))}</span></button>
    </div>`).join('');
    const cell = st => {
      if (c.boss.includes(st.id)) {
        const aria = `${st.boss} · ${XY.UI.number(st)} · ${st.name} · 已降服 · ${XY.Meta.stageFlavor(st)}`;
        return `<div class="codex-entry seen boss" role="img" aria-label="${aria}" title="${aria}"><img class="portrait" src="${XY.portrait(st.id)}" alt=""></div>`;
      }
      if (c.seen.includes(st.id)) {
        const aria = `${st.boss} · ${XY.UI.number(st)} · ${st.name} · 已见踪迹，尚未降服`;
        return `<div class="codex-entry seen" role="img" aria-label="${aria}" title="${aria}"><span class="codex-sil">${XY.Glyph.render('？')}</span></div>`;
      }
      const hint = st.id === 1 ? '西行起点' : '通关第' + XY.UI.cn(st.id - 1) + '难后现形';
      const aria = `第${XY.UI.cn(st.id)}难 · ${hint}`;
      return `<div class="codex-entry locked" role="img" aria-label="${aria}" title="${aria}"><span class="codex-sil">${XY.Glyph.render('？')}</span></div>`;
    };
    const rows = XY.VOLUMES.map((vname, vi) => {
      const start = vi * 9;
      const cells = XY.STAGES.slice(start, start + 9).map(cell).join('');
      return `<div class="codex-row"><span class="codex-vol">${XY.Glyph.render('卷' + XY.UI.cn(vi + 1))}</span><div class="codex-cells" title="${vname}">${cells}</div></div>`;
    }).join('');
    const body = `<div class="meta-strip"><span>${XY.Glyph.render('已入册')} <b>${info.count}/${info.total}</b></span><span>${XY.Glyph.render('已见妖王')} <b>${seenAll}</b></span></div>
      <div class="progress"><i style="width:${Math.min(100, info.count / info.total * 100)}%"></i></div>
      <section class="card"><h3>${XY.Glyph.render('图鉴里程碑')}</h3>${milestones}</section>
      <div class="codex-matrix">${rows}</div>`;
    const actions = {};
    info.milestones.forEach(m => {
      actions['codex-' + m.n] = () => {
        const r = XY.Meta.codexClaim(s, m.n);
        if (!r.ok) return toast(r.msg || '无法领取');
        codex();
        XY.Music?.cue?.('codex');
        toast('里程碑奖励：' + r.rewards.join('、'));
      };
    });
    metaPage('西游图鉴', body, actions, { back: world, tab: 'world', seal: '图鉴', scene: 'codex', keepScroll: true });
  }

  /* ---------- 套装图鉴（万象同页分段 · XY.Equip3D 嵌入台 / 无 WebGL 六宫格降级） ---------- */
  function eqRoot() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
    const root = document.getElementById('screen');
    return (root && typeof root.querySelector === 'function') ? root : null;
  }
  function eqFind(sel) { const root = eqRoot(); return root ? root.querySelector(sel) : null; }
  function eqAll(sel) {
    const root = eqRoot();
    return (root && typeof root.querySelectorAll === 'function') ? Array.prototype.slice.call(root.querySelectorAll(sel)) : [];
  }
  function eqMark(el, cls, on) {
    if (!el || !el.classList) return;
    if (on && el.classList.add) el.classList.add(cls);
    else if (!on && el.classList.remove) el.classList.remove(cls);
  }
  function eqHasEngine() { return !!(typeof XY !== 'undefined' && XY.Equip3D); }
  function eqEnabled() {
    if (!eqHasEngine() || !XY.Equip3D.enabled) return false;
    try { return !!XY.Equip3D.enabled(); } catch (e) { return false; }
  }
  function eqName(id) {
    const list = (typeof XY !== 'undefined' && XY.SETS) ? XY.SETS : [];
    for (let i = 0; i < list.length; i++) { if (list[i].id === id) return list[i].name; }
    return '';
  }
  function eqArt(id) {
    const art = (eqHasEngine() && XY.Equip3D.SET_ART) ? XY.Equip3D.SET_ART[id] : null;
    return art || null;
  }
  // 数值卡：setInfo().rows 逐字经 XY.Glyph.render（与行囊 sets() 同口径），当前件数档高亮
  function eqStatsHTML() {
    const name = eqName(equipSel.setId);
    const head = `<h3>${XY.Glyph.render(name || '套装')}</h3>`;
    if (!eqHasEngine() || !XY.Equip3D.setInfo) return head + '<p data-gx-keep>外观图未加载，套装数值可在行囊 · 套装图录查看。</p>';
    let info = null;
    try { info = XY.Equip3D.setInfo(equipSel.setId); } catch (e) { info = null; }
    const rows = (info && info.rows) || [];
    const art = eqArt(equipSel.setId);
    const fx = (art && art.fx) ? (art.fx['t' + equipSel.tier] || '') : '';
    const line = rows.map(r => `<div class="eq3d-stat${(+r.n === +equipSel.tier) ? ' on' : ''}"><span>${XY.Glyph.render(r.text)}</span></div>`).join('');
    return head +
      ((art && art.motif) ? `<p class="eq3d-motif" data-gx-keep>${art.motif}</p>` : '') +
      `<div class="eq3d-stat-rows">${line}</div>` +
      (fx ? `<p class="eq3d-fx" data-gx-keep>${equipSel.tier} 件特效：${fx}</p>` : '');
  }
  function eqChip(row, val, doStr, label, on) {
    return `<button data-do="${doStr}" data-eq3d-row="${row}" data-eq3d-val="${val}" class="seg${on ? ' on' : ''}" aria-pressed="${!!on}">${XY.Glyph.render(label)}</button>`;
  }
  // 原地局部更新（不重建 .panel / 不替换 canvas 节点）：chip 选中态 + 数值卡
  function eqSyncChips() {
    eqAll('[data-eq3d-row]').forEach(b => {
      const row = b.getAttribute('data-eq3d-row'), val = b.getAttribute('data-eq3d-val');
      let on = false;
      if (row === 'set') on = val === String(equipSel.setId);
      else if (row === 'view') on = val === equipSel.view;
      else if (row === 'tier') on = String(val) === String(equipSel.tier);
      else if (row === 'focus') on = val === String(equipSel.focus);
      eqMark(b, 'on', on);
      if (b.setAttribute) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function eqPatchStats() {
    const box = eqFind('[data-eq3d-stats]');
    if (box) box.innerHTML = eqStatsHTML();
  }
  // 引擎产出的降级六宫格文本在 UI 侧补图字化（长文除外，本段全为短标签）
  function eqGlyphPass(scope) {
    if (!scope || typeof scope.querySelectorAll !== 'function' || !XY.Glyph || !XY.Glyph.render) return;
    Array.prototype.forEach.call(scope.querySelectorAll('.eq3d-fb-title,.eq3d-fb-nm,.eq3d-fb-stat'), el => {
      const t = el.textContent || '';
      const html = XY.Glyph.render(t);
      if (html.indexOf('class="gx"') >= 0) el.innerHTML = html;
    });
  }
  function eqPatchFallback() {
    const host = eqFind('[data-eq3d-stage]');
    if (!host || !eqHasEngine() || !XY.Equip3D.fallbackHTML) return;
    let html = '';
    try { html = XY.Equip3D.fallbackHTML(equipSel.setId) || ''; } catch (e) { html = ''; }
    host.innerHTML = html;
    eqGlyphPass(host);
  }
  function eqOrbitReset() { eqOrbit.yaw = 0; eqOrbit.pitch = 0; eqOrbit.zoom = 1; }
  function eqOrbitApply() {
    if (!eqHasEngine() || !XY.Equip3D.setOrbit) return;
    try { XY.Equip3D.setOrbit(eqOrbit.yaw, eqOrbit.pitch, eqOrbit.zoom); } catch (e) {}
  }
  // 拖拽旋转 / 滚轮放大：在 canvas 内自持调 setOrbit，不建 data-do 按钮（无第 2 层交互入口）
  function eqOrbitBind(host) {
    const cv = (host && host.querySelector) ? host.querySelector('canvas') : null;
    if (!cv || cv.__eq3dOrbit || typeof cv.addEventListener !== 'function') return;
    cv.__eq3dOrbit = true;
    let ptr = null;
    const move = (dx, dy, dz) => {
      eqOrbit.yaw += dx;
      eqOrbit.pitch = Math.max(-0.3, Math.min(0.8, eqOrbit.pitch + dy));
      eqOrbit.zoom = Math.max(0.55, Math.min(1.8, eqOrbit.zoom * dz));
      eqOrbitApply();
    };
    const down = e => {
      const p = (e.touches && e.touches[0]) || e;
      ptr = { x: p.clientX, y: p.clientY };
      if (e.preventDefault && e.cancelable) e.preventDefault();
    };
    const drag = e => {
      if (!ptr) return;
      const p = (e.touches && e.touches[0]) || e;
      move((p.clientX - ptr.x) * 0.012, (ptr.y - p.clientY) * 0.01, 1);
      ptr = { x: p.clientX, y: p.clientY };
      if (e.preventDefault && e.cancelable) e.preventDefault();
    };
    const up = () => { ptr = null; };
    const wheel = e => {
      if (e.preventDefault && e.cancelable) e.preventDefault();
      move(0, 0, e.deltaY > 0 ? 1.08 : 0.925);
    };
    if (typeof window !== 'undefined' && window.PointerEvent) {
      cv.addEventListener('pointerdown', down);
      cv.addEventListener('pointermove', drag);
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
    } else {
      cv.addEventListener('mousedown', down);
      cv.addEventListener('mousemove', drag);
      cv.addEventListener('mouseup', up);
      cv.addEventListener('touchstart', down, { passive: false });
      cv.addEventListener('touchmove', drag, { passive: false });
      cv.addEventListener('touchend', up);
    }
    cv.addEventListener('wheel', wheel, { passive: false });
  }
  // metaPage 渲染后的挂载段：能挂就挂 3D，否则走 fallbackHTML；降级态隐 视图/件数/特写 三行
  function eqStageMount() {
    const host = eqFind('[data-eq3d-stage]');
    const liveWrap = eqFind('[data-eq3d-live]');
    if (!host || !eqHasEngine()) { eq3dLive = false; return; }
    let ok = false;
    if (eqEnabled()) {
      host.innerHTML = '';
      try { ok = !!XY.Equip3D.mount(host, equipSel); } catch (e) { ok = false; }
    }
    eq3dLive = ok;
    if (ok) {
      if (liveWrap && liveWrap.removeAttribute) liveWrap.removeAttribute('hidden');
      eqOrbitReset();
      eqOrbitBind(host);
      eqWatchStart();
    } else {
      if (liveWrap && liveWrap.setAttribute) liveWrap.setAttribute('hidden', '');
      eqPatchFallback();
    }
    eqSyncChips();
    eqPatchStats();
  }
  // M8：引擎因 webglcontextlost / 连续 render 失败自降级（ready()===false）时，UI 侧回退六宫格
  function eqWatchStop() {
    if (eq3dWatch && typeof clearInterval === 'function') clearInterval(eq3dWatch);
    eq3dWatch = 0;
  }
  function eqDegrade() {
    // 停在降级态：释渲染循环/摘 canvas → 切 fallbackHTML → 隐 live 行 → 后续 chip 走 fallback（不重挂）
    eq3dLive = false;
    eqWatchStop();
    try { if (eqHasEngine() && XY.Equip3D.unmount) XY.Equip3D.unmount(); } catch (e) {}
    const liveWrap = eqFind('[data-eq3d-live]');
    if (liveWrap && liveWrap.setAttribute) liveWrap.setAttribute('hidden', '');
    eqPatchFallback();
    eqSyncChips();
  }
  function eqWatchStart() {
    eqWatchStop();
    if (typeof setInterval !== 'function') return;
    eq3dWatch = setInterval(function () {
      if (!eq3dLive) { eqWatchStop(); return; }
      // 离屏不探（引擎自身会 stopLoop，可见后下轮再捕 ready）
      if (typeof document !== 'undefined' && document.hidden) return;
      let degraded = false;
      try { degraded = !!(eqHasEngine() && XY.Equip3D.ready && XY.Equip3D.ready() === false); } catch (e) { degraded = false; }
      if (degraded) eqDegrade();
    }, 1000);
  }
  // m6：离开 equipCodex 分段时释放当前视图（停 rAF / 摘 canvas / 停轮询）；幂等，未挂载时空转
  function eqStageTeardown() {
    eqWatchStop();
    if (eq3dLive) {
      try { if (eqHasEngine() && XY.Equip3D.unmount) XY.Equip3D.unmount(); } catch (e) {}
    }
    eq3dLive = false;
  }

  function equipCodex() {
    const s = state();
    if (!XY.Meta.unlocked(s, 'codex')) {
      metaPage('套装图鉴', `<div class="card locked-panel"><h3>${XY.Glyph.render('套装图鉴还未展开')}</h3><p data-gx-keep>通关第${XY.Meta.FEATURES.codex}难后解锁套装图鉴，可逐卷查看九卷主题套外观。</p></div>`, {}, {
        back: world, tab: 'world', seal: '套装', scene: 'setCodex'
      });
      return;
    }
    const list = (typeof XY !== 'undefined' && XY.SETS) ? XY.SETS : [];
    if (!list.some(x => x.id === equipSel.setId)) equipSel.setId = list.length ? list[0].id : null;
    if (!list.length || !eqHasEngine()) {
      metaPage('套装图鉴', strip(s) + `<div class="card locked-panel"><h3>${XY.Glyph.render('套装图鉴还未展开')}</h3><p data-gx-keep>外观图未加载，本次无法展示九卷主题套。</p></div>`, {}, {
        back: world, tab: 'world', seal: '套装', scene: 'setCodex'
      });
      return;
    }
    const live = eqEnabled();
    const setChips = list.map(set => eqChip('set', set.id, 'equip-set-' + set.id, set.name, set.id === equipSel.setId)).join('');
    const viewChips = EQ_VIEWS.map(pair => eqChip('view', pair[0], 'equip-view-' + pair[0], pair[1], pair[0] === equipSel.view)).join('');
    const tierChips = EQ_TIERS.map(t => eqChip('tier', t, 'equip-tier-' + t, t + ' 件', t === equipSel.tier)).join('');
    const focusChips = EQ_FOCUS.map(pair => eqChip('focus', pair[0], 'equip-focus-' + pair[0], pair[1], pair[0] === equipSel.focus)).join('');
    const body = `<div class="meta-strip"><span>${XY.Glyph.render('主题套')} <b>${list.length}</b></span><span>${XY.Glyph.render('当前')} <b>${XY.Glyph.render(eqName(equipSel.setId))}</b></span><span>${XY.Glyph.render('六件')} <b>6</b></span></div>
      <div class="eq3d-stage" data-eq3d-stage="1"></div>
      <div class="eq3d-chips eq3d-sets" data-eq3d-grp="set">${setChips}</div>
      ${live ? `<div data-eq3d-live="1"><div class="eq3d-chips" data-eq3d-grp="view">${viewChips}</div><div class="eq3d-chips" data-eq3d-grp="tier">${tierChips}</div><div class="eq3d-chips eq3d-focus" data-eq3d-grp="focus">${focusChips}</div></div>` : ''}
      <section class="card eq3d-stats" data-eq3d-stats>${eqStatsHTML()}</section>`;
    const actions = {};
    list.forEach(set => {
      actions['equip-set-' + set.id] = () => {
        equipSel.setId = set.id;
        eqOrbitReset();
        if (eq3dLive) { try { XY.Equip3D.setSet(set.id); } catch (e) { eq3dLive = false; } }
        if (!eq3dLive) eqPatchFallback();
        eqSyncChips();
        eqPatchStats();
      };
    });
    EQ_VIEWS.forEach(pair => {
      actions['equip-view-' + pair[0]] = () => {
        equipSel.view = pair[0];
        equipSel.focus = 'all'; // 引擎 setView 同时清特写，UI 选择态同步
        eqOrbitReset();
        if (eq3dLive) { try { XY.Equip3D.setView(pair[0]); } catch (e) {} }
        eqSyncChips();
      };
    });
    EQ_TIERS.forEach(t => {
      actions['equip-tier-' + t] = () => {
        equipSel.tier = t;
        if (eq3dLive) { try { XY.Equip3D.setTier(t); } catch (e) {} }
        eqSyncChips();
        eqPatchStats();
      };
    });
    EQ_FOCUS.forEach(pair => {
      actions['equip-focus-' + pair[0]] = () => {
        equipSel.focus = pair[0];
        eqOrbitReset();
        if (eq3dLive) { try { XY.Equip3D.setFocus(pair[0]); } catch (e) {} }
        eqSyncChips();
      };
    });
    metaPage('套装图鉴', body, actions, { back: world, tab: 'world', seal: '套装', scene: 'setCodex', keepScroll: true });
    eqStageMount();
  }

  /* ---------- 页签入口 ---------- */
  function tab(name) {
    const s = state();
    if (!s) return XY.UI.home();
    XY.Meta.tick(s);
    if (name === 'inn') return inn();
    if (name === 'dungeon') { dungeonSeg = null; return dungeonTab(); }
    if (name === 'world') return world();
    return XY.UI.home();
  }

  return {
    tab, inn, market, signPage, activityPage, offlinePage,
    dungeonTab, dungeonWin, dungeonFail, world, gacha, wardrobe, codex, equipCodex
  };
})();
