XY.Bag = (() => {
  const labels = { hp:'生命', def:'防御', atk:'物攻', magic:'法攻', crit:'暴击', critDmg:'暴伤', spd:'攻速', heal:'治疗' };
  const GLYPH = { head:'头', body:'衣', shoe:'鞋', weapon:'武', neck:'链', ring:'戒', ring2:'戒', relic:'法', mount:'骑', pet:'宠' };
  const RUNE = `<svg class="eq-rune" viewBox="0 0 200 200" aria-hidden="true"><g class="spin"><circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="3 4" opacity=".55"/><rect x="40" y="40" width="120" height="120" fill="none" stroke="currentColor" stroke-width="1" transform="rotate(45 100 100)" opacity=".32"/><path d="M100 6V22M100 178V194M6 100H22M178 100H194M34 34L45 45M155 155L166 166M166 34L155 45M45 155L34 166" stroke="currentColor" stroke-width="1.2" opacity=".45"/></g><circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" stroke-width=".8" opacity=".28"/></svg>`;
  let lastHero = null;
  const num = n => Math.round(n * 10) / 10;
  const fmt = (k, n) => (n > 0 ? '+' : '') + num(n) + (['crit','critDmg','spd','heal'].includes(k) ? '%' : '');
  const safe = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const slotIcon = id => (XY.EquipIcon && XY.EquipIcon.html) ? XY.EquipIcon.html(id) : `<b>${XY.Glyph ? XY.Glyph.render(GLYPH[id] || '') : (GLYPH[id] || '')}</b>`;
  const eqDefs = () => (XY.EquipIcon && XY.EquipIcon.defs) ? XY.EquipIcon.defs() : '';
  const row = (label, value, cls = '') => `<div class="bag-row"><span>${XY.Glyph.render(label)}</span><b class="${cls}">${typeof value === 'string' && !value.includes('<') ? XY.Glyph.render(value) : value}</b></div>`;
  const ico = (name, glyph, cls = 'btn-ico') => (XY.Icon && XY.Icon.html) ? XY.Icon.html(name, '', cls) : `<i class="ico3d ${cls} ico3d-fb-on"><b class="ico3d-fb">${XY.Glyph ? XY.Glyph.render(glyph || '') : (glyph || '')}</b></i>`;
  const btn = (action, label, cls = '', disabled = false, icon = '') => {
    const lbl = XY.Glyph.render(label);
    return `<button type="button" data-bag="${action}" class="${[cls, icon ? 'has-ico' : ''].filter(Boolean).join(' ')}" ${disabled ? 'disabled' : ''}>${icon ? ico(icon) + `<span class="btn-tx">${lbl}</span>` : lbl}</button>`;
  };
  const reduceMotion = () => { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; } };
  const sfx = (name, vol) => { try { if (XY.Sound && XY.Sound.play) XY.Sound.play(name, vol); } catch {} };
  const vibrate = pattern => { try { if (XY.Settings && XY.Settings.get && XY.Settings.get().vibrate && navigator.vibrate) navigator.vibrate(pattern); } catch {} };

  function open(onBack, heroId) {
    const state = XY.State, s = state.get();
    let hero = (heroId && XY.HERO_ORDER.includes(heroId)) ? heroId
      : (lastHero && XY.HERO_ORDER.includes(lastHero)) ? lastHero
      : (s.heroes[0] || XY.HERO_ORDER[0]);
    lastHero = hero;
    const gearOf = () => state.heroGear(hero);
    const slots = () => gearOf().slots;
    const presetsOf = () => gearOf().presets;
    const isSharedId = id => !!(state.isShared && state.isShared(id));
    const poolFor = id => state.poolOf(id) || [];
    const exSlots = XY.SLOTS.filter(sl => !isSharedId(sl.id));
    let slot = exSlots.find(sl => slots()[sl.id] && slots()[sl.id].items.length > 1)
      || exSlots.find(sl => slots()[sl.id] && slots()[sl.id].items.length)
      || XY.SLOTS[0];
    let page = 'gear', choice = 0, tier = 0, message = '';
    let fx = null, confirmMode = null, fxTimer = null;
    const screen = document.getElementById('screen');
    screen.innerHTML = '<section class="xy-bag"></section>';
    const root = screen.firstElementChild;
    const box = () => slots()[slot.id] || null;
    const sharedSlot = () => isSharedId(slot.id);
    const current = () => sharedSlot() ? state.wornItem(hero, slot.id) : (box() ? box().items[box().equipped] : null);
    const curLv = () => state.slotLv(hero, slot.id);
    const itemLv = it => sharedSlot() ? Math.max(0, Number(it && it.lv) || 0) : (box() ? box().lv : 0);
    const setFor = item => state.sets.find(set => set.id === item.set);
    const tag = it => `${XY.QUALITY[it.q].name} · ${safe(it.name)}`;
    const affixes = it => Object.entries(it.affixes || {}).map(([k,v]) => labels[k] + fmt(k,v)).join('　');
    const slotSetDef = it => (it && it.slotSet && XY.SLOT_SET_MAP && XY.SLOT_SET_MAP[it.slotSet]) || null;
    const pairForSlot = (it, sid) => {
      const def = slotSetDef(it);
      if (!def || def.slot !== 'ring') return 0;
      const otherId = sid === 'ring' ? 'ring2' : 'ring';
      const other = state.wornItem(hero, otherId);
      if (!other || other.uid === it.uid || other.slotSet !== it.slotSet) return 0;
      return state.slotSetPairStep();
    };
    const pairForItem = it => {
      const def = slotSetDef(it);
      if (!def || def.slot !== 'ring') return 0;
      const r1 = state.wornItem(hero, 'ring'), r2 = state.wornItem(hero, 'ring2');
      if (r1 && r1.uid === it.uid) return pairForSlot(it, 'ring');
      if (r2 && r2.uid === it.uid) return pairForSlot(it, 'ring2');
      return 0;
    };
    const slotSetTier = (it, pair) => Math.min(3, XY.slotSetTier(it.q) + (pair || 0));
    const slotSetTag = (it, pairArg) => {
      const def = slotSetDef(it);
      if (!def) return '无';
      const pair = pairArg == null ? pairForSlot(it, slot.id) : pairArg;
      return `${XY.SLOT_SET_GROUP_NAMES[def.slot]}「${def.name}」${XY.SLOT_SET_TIER_NAMES[slotSetTier(it, pair)]}${pair ? '·共鸣' : ''}`;
    };
    const slotSetBrief = (it, pairArg) => {
      const def = slotSetDef(it);
      if (!def) return '';
      const pair = pairArg == null ? pairForSlot(it, slot.id) : pairArg;
      const st = state.slotSetItemStats(it, pair);
      const bonus = Object.entries(st).map(([k,v]) => labels[k] + fmt(k,v)).join(' · ');
      return slotSetTag(it, pair) + (bonus ? ` ${bonus}` : '');
    };
    const slotSetSummary = () => {
      const parts = [];
      ['body', 'neck', 'ring', 'ring2'].forEach(id => {
        const it = isSharedId(id) ? state.wornItem(hero, id)
          : (() => { const b = slots()[id]; return b && b.items[b.equipped]; })();
        const def = slotSetDef(it);
        if (!def) return;
        const sl = XY.SLOT_MAP[id];
        const pair = pairForSlot(it, id);
        parts.push(`${sl ? sl.name : id} ${def.name}${XY.SLOT_SET_TIER_NAMES[slotSetTier(it, pair)]}`);
      });
      return parts.length ? `<small data-gx-keep>槽位套装　${parts.join(' · ')}</small>` : '';
    };
    const slotSetCompare = item => {
      const cur = current();
      if (!slotSetDef(cur) && !slotSetDef(item)) return '';
      const a = slotSetTag(cur, pairForSlot(cur, slot.id)), b = slotSetTag(item, pairForSlot(item, slot.id));
      return row('槽位套装', a === b ? a + ' 不变' : a + ' → ' + b);
    };
    const findPoolItem = uid => poolFor('neck').concat(poolFor('ring')).find(it => it.uid === uid) || null;
    const ringTargetSlot = () => {
      const u1 = state.wornUid(hero, 'ring'), u2 = state.wornUid(hero, 'ring2');
      if (u1 == null) return 'ring';
      if (u2 == null) return 'ring2';
      const lv1 = state.slotLv(hero, 'ring'), lv2 = state.slotLv(hero, 'ring2');
      return (lv1 || 0) <= (lv2 || 0) ? 'ring' : 'ring2';
    };
    const canPoolBest = () => {
      if (!s.heroes.includes(hero)) return false;
      const canUse = it => { const w = state.wornBy(it.uid); return !w || w.hero === hero; };
      return poolFor('neck').some(canUse) || poolFor('ring').some(canUse);
    };
    const compareList = () => sharedSlot() ? poolFor(slot.id) : (box() ? box().items : []);
    const optionDisabled = it => {
      if (!sharedSlot()) return false;
      if (!s.heroes.includes(hero)) return true;
      const w = state.wornBy(it.uid);
      return !!(w && w.hero === hero && w.slot !== slot.id);
    };
    const optionSuffix = it => {
      if (!sharedSlot()) return '';
      const w = state.wornBy(it.uid);
      if (!s.heroes.includes(hero)) return ' · 未入队不可佩戴';
      if (w && w.hero === hero && w.slot !== slot.id) return ' · 另一手已戴';
      if (w && w.hero !== hero) return ` · ${XY.HEROES[w.hero].short}佩戴中`;
      return '';
    };
    const compareDisabled = () => {
      if (sharedSlot()) {
        const list = compareList(), it = list[choice];
        if (!it) return true;
        if (!s.heroes.includes(hero)) return true;
        if (state.wornUid(hero, slot.id) === it.uid) return true;
        if (optionDisabled(it)) return true;
        return false;
      }
      return !box() || choice === box().equipped || !box().items[choice];
    };
    const upDisabled = () => {
      const lv = curLv();
      return lv == null || lv >= XY.ENHANCE.max || s.silver < XY.ENHANCE.cost(lv);
    };

    function gear(it, lv, pair) {
      if (!it) return XY.Glyph.render('尚未获得');
      const sl = XY.SLOT_MAP[slot.id] || XY.SLOT_MAP[it.slot] || XY.SLOT_MAP.ring;
      const useLv = lv != null ? lv : (isSharedId(slot.id) ? Math.max(0, Number(it.lv) || 0) : (box() ? box().lv : 0));
      const stats = state.gearStats(it, useLv);
      const ssBrief = sl.catalog ? '' : slotSetBrief(it, pair == null ? pairForSlot(it, slot.id) : pair);
      const info = sl.catalog ? `${ico('artifact','宝')}异宝 · 仅提供属性（不提供技能）` : `${setFor(it).name}套 · ${ssBrief ? ssBrief + ' · ' : ''}词条 ${affixes(it)}`;
      const owner = isSharedId(slot.id)
        ? `公共首饰 · 强化 +${Math.max(0, Number(it.lv) || 0)} 随首饰走`
        : `专属 · ${XY.HEROES[hero].short}本命`;
      return `<strong>${XY.Glyph.render(tag(it))}</strong><small>${XY.Glyph.render(`${XY.SCHOOL_MAP[it.school].name} · ${labels[sl.main]} ${fmt(sl.main,stats[sl.main])} · 第${Number(it.from)}难`)}</small><small data-gx-keep>${info}</small><small class="eq-owner">${XY.Glyph.render(owner)}</small>`;
    }
    function sets(candidate, limit, candidateSlot) {
      const counts = state.setCounts(hero, candidate, candidateSlot);
      const list = state.sets.filter(set => counts[set.id]).sort((a,b) => counts[b.id]-counts[a.id]);
      if (!list.length) return XY.Glyph.mix(['尚未成套', { raw: '<small data-gx-keep>集齐同套 2 / 4 / 6 件，激活本角色加成</small>' }]);
      return list.slice(0,limit).map(set => {
        const count = counts[set.id];
        const bonus = set.stats.map((k,i) => {
          const n = 2*(i+1);
          return `<span class="${count >= n ? 'lit' : ''}">${n}件${labels[k]}${fmt(k, state.units[k]*n)}</span>`;
        }).join(' · ');
        return `<strong>${XY.Glyph.render(set.name + '套　' + Math.min(count, 6) + ' / 6')}</strong><small data-gx-keep>${bonus}</small>`;
      }).join('');
    }

    const fxKind = () => !fx ? '' : (fx.ups >= 2 ? 'burst' : fx.ups === 1 ? 'up' : 'fail');
    const fxOn = id => {
      if (!fx) return '';
      if (fx.mode === 'all') {
        if (fx.ups > 0 && fx.focusId === id) return ' fx-' + fxKind();
        if (fx.upBy && fx.upBy[id] > 0) return ' fx-bump';
        if (fx.ups === 0 && fx.slotId === id) return ' fx-fail';
        return '';
      }
      return fx.slotId === id ? ' fx-' + fxKind() : '';
    };
    function heroBar() {
      const chips = XY.HERO_ORDER.map(id => {
        const h = XY.HEROES[id], has = s.heroes.includes(id);
        const sk = XY.Fashion && XY.Fashion.skinFor ? XY.Fashion.skinFor(s, id) : null;
        return `<button type="button" class="eq-hero-chip${id === hero ? ' on' : ''}${has ? '' : ' absent'}" data-bag="hero:${id}" aria-pressed="${id === hero}" aria-label="${h.name}${has ? '' : '（未入队）'}"><img src="${XY.portrait(id, sk)}" alt=""><span>${XY.Glyph.render(h.short)}</span></button>`;
      }).join('');
      const totalShared = poolFor('neck').length + poolFor('ring').length;
      return `<div class="eq-heroes" role="group" aria-label="切换角色展示">${chips}<button type="button" class="eq-share eq-share-btn" data-bag="pool" aria-label="打开公共首饰库">${XY.Glyph.render('公共首饰 ' + totalShared + ' 件 ›')}</button></div>`;
    }
    function slotCard(sl) {
      const shared = isSharedId(sl.id);
      const lv = state.slotLv(hero, sl.id);
      const it = state.wornItem(hero, sl.id);
      const cls = `eq-slot${sl.catalog ? ' eq-relic' : ''}${shared ? ' eq-shared' : ''}${sl === slot ? ' chosen' : ''}${it ? ' q' + it.q : ' empty'}${fxOn(sl.id)}`;
      return `<button type="button" class="${cls}" data-bag="slot:${sl.id}" data-slot="${sl.id}" data-lib="${shared ? 'shared' : 'hero'}" aria-pressed="${sl === slot}" aria-label="${shared ? '公共' : '专属'}${sl.name}槽 ${lv ? '+' + lv : ''} ${it ? XY.QUALITY[it.q].name + '·' + safe(it.name) : '空槽'}"><span class="eq-glyph" aria-hidden="true">${slotIcon(sl.id)}</span><b class="eq-lv">${lv ? '+' + lv : '—'}</b><i class="eq-own${shared ? ' shared' : ''}" aria-hidden="true">${XY.Glyph.render(shared ? '共' : XY.HEROES[hero].short)}</i></button>`;
    }
    function fxLayer() {
      if (!fx) return '';
      const quiet = reduceMotion();
      const ups = fx.ups || 0;
      let out = '';
      if (!quiet && ups > 0) {
        const n = Math.min(ups, 3);
        for (let i = 0; i < n; i++) out += `<i class="eq-ring-burst" style="--i:${i}" aria-hidden="true"></i>`;
      }
      if (!quiet) {
        const txt = ups
          ? (fx.mode === 'all' ? (ups >= 2 ? '齐升 +' + ups : '+1') : (ups >= 2 ? '连升 +' + ups : '+' + fx.lv))
          : '未成';
        out += `<span data-gx-keep class="eq-float${ups ? '' : ' fail'}" aria-hidden="true">${txt}</span>`;
      }
      return out;
    }
    function canAuto() {
      const lv = curLv();
      return lv != null && lv < XY.ENHANCE.max && s.silver >= XY.ENHANCE.cost(lv);
    }
    function openLevels() {
      const open = [];
      XY.SLOTS.forEach(sl => {
        const lv = state.slotLv(hero, sl.id);
        if (lv != null && lv < XY.ENHANCE.max) open.push(lv);
      });
      return open.length ? { count: open.length, lo: Math.min.apply(null, open), hi: Math.max.apply(null, open) } : null;
    }
    function canAutoAll() {
      const o = openLevels();
      return !!o && s.silver >= XY.ENHANCE.cost(o.lo);
    }
    function stage() {
      const left = ['head','neck','body','ring','shoe'].map(id => slotCard(XY.SLOT_MAP[id])).join('');
      const right = ['weapon','relic','pet','ring2','mount'].map(id => slotCard(XY.SLOT_MAP[id])).join('');
      const skin = XY.Fashion && XY.Fashion.skinFor ? XY.Fashion.skinFor(s, hero) : null;
      const body = XY.fullBody ? XY.fullBody(hero, skin) : XY.portrait(hero, skin);
      const o = openLevels();
      const sub = !o ? '十槽已满级' : (o.lo < o.hi
        ? `补齐 +${o.lo}→+${o.hi} 后齐强 · 最多 ${s.silver} 两 · 不含符`
        : `${o.count === 10 ? '十槽' : o.count + ' 槽'}同为 +${o.hi} · 各强 1 次 · 最多 ${s.silver} 两 · 不含符`);
      const confirmText = confirmMode === 'slot' ? `本槽强化将花最多 ${s.silver} 两 · 不含强化符` : '';
      const confirm = confirmMode ? `<div class="eq-confirm" role="group" aria-label="确认强化"><span data-gx-keep>${confirmText}</span><button type="button" class="has-ico" data-bag="auto:ok">${ico('check','确')}<span class="btn-tx">${XY.Glyph.render('确认')}</span></button><button type="button" class="has-ico" data-bag="auto:cancel">${ico('cancel','消')}<span class="btn-tx">${XY.Glyph.render('取消')}</span></button></div>` : '';
      return `<div class="eq-stage${fx && fx.ups > 0 ? ' fx-glow' : ''}" data-slot="${slot.id}" data-kind="${slot.catalog ? 'relic' : 'gear'}">
        ${RUNE}
        ${eqDefs()}
        <div class="eq-ring">
          ${left}
          <div class="eq-hero"><img src="${body}" alt="${XY.HEROES[hero].name}"></div>
          ${right}
        </div>
        <div class="eq-cta-wrap">
          <button type="button" class="eq-cta" data-bag="auto" ${canAutoAll() ? '' : 'disabled'} aria-label="一键强化全部十槽：先补齐再各强 1 次"><b>${ico('enhance','强')}<span class="btn-tx">${XY.Glyph.mix(['一键强化 ', { raw: '<em>' }, '十槽', { raw: '</em>' }])}</span></b><small>${XY.Glyph.render(sub)}</small></button>
          <button type="button" class="eq-all has-ico" data-bag="autoslot" ${canAuto() ? '' : 'disabled'} aria-label="本槽连强：${slot.name}槽">${ico('enhance','强')}<span class="btn-tx">${XY.Glyph.render('本槽连强')}</span></button>
        </div>
        ${confirm}
        ${fxLayer()}
      </div>`;
    }
    function detail() {
      const it = current();
      const shared = sharedSlot();
      const hint = slot.catalog ? `第 ${XY.STAGES.find(st => st[slot.id]).id} 难首通开启`
        : shared ? '公共首饰 · 全队共享 · 点上方「公共首饰」佩戴'
        : `专属 · 仅${XY.HEROES[hero].name}可穿 · 挑战妖王掉落`;
      const lv = curLv();
      return `<div class="eq-detail" aria-live="polite">${it ? gear(it, lv == null ? 0 : lv, pairForSlot(it, slot.id)) : `<strong>${XY.Glyph.render(slot.name + '槽为空')}</strong><small data-gx-keep>${hint}</small>`}${message ? `<div data-gx-keep class="eq-msg">${safe(message)}</div>` : ''}</div>`;
    }
    function overview() { return `${heroBar()}${stage()}${detail()}`; }
    function compare() {
      const list = compareList();
      const item = list[choice];
      const cur = current();
      const curLvN = curLv() == null ? 0 : curLv();
      const candLv = item ? itemLv(item) : 0;
      const before = state.heroGearStats(hero);
      const after = item ? state.heroGearStats(hero, item, slot.id) : before;
      const diff = Object.keys(labels).map(k => {
        const v = num(after[k] - before[k]);
        return v ? row('角色' + labels[k], fmt(k,v), v < 0 ? 'loss' : '') : '';
      }).join('');
      const optionsHtml = list.map((it,i) => {
        const suffix = optionSuffix(it);
        return btn('item:'+i, tag(it) + ' · ' + XY.SCHOOL_MAP[it.school].name + suffix, choice === i ? 'chosen' : '', optionDisabled(it), 'equip');
      }).join('');
      const enhanceRow = sharedSlot()
        ? row('首饰强化', `${cur ? '+' + curLvN : '—'} → ${item ? '+' + candLv : '—'}`)
        : row('角色强化', `+${box() ? box().lv : 0} 不变`);
      return `<div class="bag-card">${XY.Glyph.render('在穿　')}${gear(cur, curLvN, cur ? pairForSlot(cur, slot.id) : 0)}</div>
        <div class="bag-options bag-stock">${optionsHtml}</div>
        <div class="bag-card alt">${XY.Glyph.render('候选　')}${item ? gear(item, candLv, pairForSlot(item, slot.id)) : XY.Glyph.render('尚未获得')}</div>
        <h3>${XY.Glyph.render('换上后')}</h3>${diff || row('角色属性','不变')}${item ? slotSetCompare(item) : ''}${enhanceRow}
        <div class="bag-card">${sets(item || null, undefined, slot.id)}</div>`;
    }
    function enhance() {
      const raw = curLv();
      const empty = raw == null;
      const lv = empty ? 0 : raw;
      const full = empty || lv >= XY.ENHANCE.max, cost = XY.ENHANCE.cost(lv);
      const fxc = fxOn(slot.id);
      const quiet = reduceMotion();
      const floatTxt = fx && !quiet ? `<span data-gx-keep class="eq-float${fx.ups ? '' : ' fail'}" aria-hidden="true">${fx.ups ? '+' + fx.lv : '未成'}</span>` : '';
      const focus = empty ? `<strong>${XY.Glyph.render('未佩戴首饰')}</strong>` : `<strong>${XY.Glyph.render('+ ' + lv + '　' + (full ? '已满级' : '→　+ ' + (lv + 1)))}</strong>`;
      const tip = sharedSlot() ? '强化等级跟着首饰走，换人佩戴也保留' : '强化等级跟着角色与槽位走';
      return `<div class="bag-dark focus${fxc}">${XY.Glyph.render(XY.HEROES[hero].name + ' · ' + slot.name + '槽')}${focus}${floatTxt || (fx && quiet ? `<small data-gx-keep>${fx.ups ? '强化成功 · +' + fx.lv : '强化失败，等级保留'}</small>` : '')}</div>
        ${row('基础成功率',full ? '—' : state.enhanceRate(lv)+'%')}
        <div class="bag-options">${[0,...XY.ENHANCE.charmTiers].map(t => btn('tier:'+t, t ? `${t}% ×${s.charms[t]}` : '不用符', tier===t?'chosen':'', t && !s.charms[t], t ? 'charm' : 'nocharm')).join('')}</div>
        ${row('本次成功率',full ? '—' : state.enhanceRate(lv,tier)+'%')}
        ${row('持有 / 消耗',s.silver+' / '+(full ? 0 : cost)+' 两', !full && s.silver < cost ? 'loss' : '')}
        <div class="bag-card alt"><span data-gx-keep>${tip}</span><small data-gx-keep>基础概率 × ${(1+tier/100).toFixed(2)}，最高 99%。失败消耗银两与所选符，不掉级，不累积保底。${empty ? ' 未佩戴首饰，请先到公共首饰库佩戴。' : ''}</small></div>
        <div aria-live="polite" data-gx-keep>${message}</div>`;
    }
    function presets() {
      const nameOf = (sl, uid) => {
        if (uid == null) return '—';
        const list = isSharedId(sl.id) ? poolFor(sl.id) : ((slots()[sl.id] && slots()[sl.id].items) || []);
        const it = list.find(x => x.uid === uid);
        return safe(it ? it.name : '—');
      };
      return presetsOf().map((p,i) => `<div class="bag-card"><strong>${XY.Glyph.render('预设 · ' + '甲乙丙'[i] + ' · ' + XY.HEROES[hero].name)}</strong>
        <small data-gx-keep>${p ? XY.SLOTS.map(sl => nameOf(sl, p[sl.id])).join(' / ') : '尚未记录'}</small>
        <div class="bag-actions">${btn('store:'+i,p?'覆盖为当前':'保存当前','',false,'preset')}${btn('apply:'+i,'一键换套','primary',!p,'preset')}</div></div>`).join('') + '<div class="bag-dark">'+sets()+slotSetSummary()+'</div>';
    }
    function setCodex() {
      const owned = state.slotSetCounts();
      const total = XY.SLOT_SETS.filter(s => owned[s.id]).length;
      const scale = state.slotSetScale();
      const head = `<div class="bag-card"><strong>${XY.Glyph.render('槽位套装图录　' + total + ' / ' + XY.SLOT_SETS.length)}</strong><small data-gx-keep>衣装 / 项链 / 戒指各 10 套，左右双戒共用戒指池；品阶定阶：凡良灵一阶 · 仙神二阶 · 圣三阶；双戒同套 +${state.slotSetPairStep()} 阶；在穿即生效，与原卷主题 / 流派 2 / 4 / 6 件加成并行；公共首饰按件计一次。</small></div>`;
      return head + ['body', 'neck', 'ring'].map(group => {
        const list = XY.SLOT_SETS.filter(s => s.slot === group);
        const have = list.filter(s => owned[s.id]).length;
        const rows = list.map(s => {
          const n = owned[s.id] || 0;
          const tiers = s.stats.map((stat, i) => {
            const val = state.units[stat] * (i + 1) * scale;
            return `${XY.SLOT_SET_TIER_NAMES[i + 1]} ${labels[stat]}${fmt(stat, val)}`;
          }).join(' · ');
          return `<div class="eq-set-row${n ? ' owned' : ''}" data-sset="${s.id}"><strong>${XY.Glyph.render(s.name + '套')}<em>${XY.Glyph.render(n ? '已得 ×' + n : '未得')}</em></strong><small data-gx-keep>${tiers}</small></div>`;
        }).join('');
        return `<section class="bag-card eq-set-group" data-group="${group}"><strong>${XY.Glyph.render(XY.SLOT_SET_GROUP_NAMES[group] + ' · ' + have + ' / ' + list.length)}</strong>${rows}</section>`;
      }).join('');
    }
    function poolPage() {
      const unlocked = s.heroes.includes(hero);
      const hshort = XY.HEROES[hero].short;
      const groups = ['neck', 'ring'].map(group => {
        const list = poolFor(group);
        const rows = list.length ? list.map(it => {
          const w = state.wornBy(it.uid);
          const mine = !!(w && w.hero === hero);
          const lv = Math.max(0, Number(it.lv) || 0);
          const ss = slotSetBrief(it, pairForItem(it));
          const who = w ? `${XY.HEROES[w.hero].short}佩戴中` : '未佩戴';
          const whoCls = `eq-pool-who${w ? ' on' : ''}${mine ? ' cur' : ''}`;
          let label, disabled = false;
          if (!unlocked) { label = '未入队'; disabled = true; }
          else if (mine) label = '卸下';
          else label = `给${hshort}戴上`;
          return `<div class="eq-pool-row q${it.q}" data-uid="${it.uid}">
            <div class="eq-pool-info"><strong>${XY.Glyph.render(tag(it))}</strong><small data-gx-keep>${XY.SCHOOL_MAP[it.school].name} · 强化 +${lv}${ss ? ' · ' + ss : ''}</small></div>
            <span class="${whoCls}">${XY.Glyph.render(who)}</span>
            <div class="eq-pool-act">${btn('wear:' + it.uid, label, '', disabled)}</div>
          </div>`;
        }).join('') : '<small class="eq-pool-empty">' + XY.Glyph.render('暂无首饰') + '</small>';
        const gname = (XY.SLOT_SET_GROUP_NAMES && XY.SLOT_SET_GROUP_NAMES[group]) || (group === 'neck' ? '项链' : '戒指');
        return `<section class="eq-pool-group" data-group="${group}"><strong>${XY.Glyph.render(gname + ' · ' + list.length + ' 件')}</strong>${rows}</section>`;
      }).join('');
      return `<div class="bag-card"><strong>${XY.Glyph.render('公共首饰库')}</strong><small data-gx-keep>项链与戒指全队共享，品阶与强化等级跟着首饰走，换人佩戴也保留；戒指可同时佩戴两枚不同首饰，穿戴他人首饰会自动调配。${unlocked ? '' : ' 当前角色未入队，暂不可佩戴。'}</small></div>${message ? `<div data-gx-keep class="eq-msg">${safe(message)}</div>` : ''}${groups}`;
    }
    function playFx() {
      if (!fx) return;
      const kind = fxKind();
      if (kind === 'burst') { sfx('upgradeBig', .8); vibrate([15, 40, 25]); }
      else if (kind === 'up') { sfx('upgrade', .8); vibrate(18); }
      else { sfx('hurt', .8); vibrate(12); }
      if (reduceMotion()) { fx = null; return; }
      if (fxTimer) clearTimeout(fxTimer);
      fxTimer = setTimeout(() => {
        fx = null;
        root.querySelectorAll('.fx-up,.fx-fail,.fx-burst,.fx-bump,.fx-glow').forEach(el => el.classList.remove('fx-up','fx-fail','fx-burst','fx-bump','fx-glow'));
        root.querySelectorAll('.eq-ring-burst,.eq-float').forEach(el => el.remove());
      }, 950);
    }
    function runAuto(mode) {
      const rawBefore = curLv();
      const before = rawBefore == null ? 0 : rawBefore;
      confirmMode = null;
      if (mode === 'all') {
        const r = state.autoEnhanceAll(s.silver, hero);
        if (!r.tries) { message = r.stopped === 'full' ? '十槽已满级' : '银两不足，无法强化'; fx = null; }
        else {
          const al = r.phases.align, rd = r.phases.round;
          const stopTail = r.stopped === 'cap' ? ' · 已达次数上限' : (r.stopped === 'silver' ? ' · 银两不足已停' : '');
          if (!r.ups) {
            const head = al.complete ? '十槽齐强未成' : '对齐未尽';
            const prog = al.tries ? ` · 补齐 +${al.from}→+${r.after.min}/+${al.to}` : '';
            message = `${head}：尝试 ${r.tries} 次 · 花 ${r.spend} 两${prog}${stopTail}`;
          } else if (al.complete) {
            message = al.tries
              ? `十槽齐强：补齐 +${al.from}→+${al.to}（升 ${al.ups} · 尝试 ${al.tries}）· 一轮成功 ${rd.ups}/${rd.total} · 花 ${r.spend} 两${stopTail}`
              : `十槽齐强：+${r.target} 起各强 1 次 · 成功 ${rd.ups}/${rd.total} · 花 ${r.spend} 两${stopTail}`;
          } else {
            message = `对齐中：+${al.from}→+${r.after.min}（目标 +${al.to}）· 尝试 ${r.tries} 次 · 升 ${al.ups} · 花 ${r.spend} 两${stopTail}`;
          }
          const upBy = {};
          XY.SLOTS.forEach(sl => { upBy[sl.id] = r.perSlot[sl.id] ? r.perSlot[sl.id].ups : 0; });
          let maxUp = 0;
          XY.SLOTS.forEach(sl => { if (upBy[sl.id] > maxUp) maxUp = upBy[sl.id]; });
          let focusId = (maxUp > 0 && upBy[slot.id] === maxUp) ? slot.id : null;
          if (!focusId) XY.SLOTS.forEach(sl => { if (!focusId && maxUp > 0 && upBy[sl.id] === maxUp) focusId = sl.id; });
          if (!focusId) focusId = slot.id;
          fx = { mode: 'all', slotId: slot.id, tries: r.tries, ups: r.ups, spend: r.spend, before, upBy, focusId, alignDone: al.complete, target: r.target, lv: 0 };
        }
      } else {
        const r = state.autoEnhance(slot.id, s.silver, hero);
        if (!r.tries) {
          message = (isSharedId(slot.id) && !state.wornItem(hero, slot.id)) ? '未佩戴首饰，无法强化' : '银两不足，无法强化';
          fx = null;
        } else {
          message = r.ups
            ? `强化成功 +${before} → +${r.lv}（成功 ${r.ups} 次 / 尝试 ${r.tries} 次 · 花 ${r.spend} 两）`
            : `强化未成：尝试 ${r.tries} 次 · 等级保留 +${before} · 花 ${r.spend} 两`;
          fx = { mode: 'slot', slotId: slot.id, tries: r.tries, ups: r.ups, spend: r.spend, before, lv: r.lv };
        }
      }
      XY.UI.toast(message);
    }
    function render() {
      const title = { gear:'装备 · 十槽', compare:'比较 · '+slot.name+'槽', enhance:'强化 · '+slot.name+'槽', presets:'套装 · 预设', sets:'套装 · 图录', pool:'首饰 · 公共库' };
      const content = { gear: overview, compare, enhance, presets, sets: setCodex, pool: poolPage };
      const isGear = page === 'gear';
      let foot = '';
      if (isGear) foot = btn('presets','套装预设','',false,'preset') + btn('sets','图录','',false,'codex') + btn('compare','换装 · 比较','',!current(),'compare') + btn('enhance','用符强化 ▸','',false,'enhance');
      else if (page === 'compare') foot = btn('equip','确认换上','primary',compareDisabled(),'check');
      else if (page === 'enhance') foot = btn('up','强化一次','primary',upDisabled(),'enhance');
      else if (page === 'pool') foot = btn('poolbest','一键最优','primary',!canPoolBest()) + btn('back','返回装备','',false,'back');
      else if (page === 'presets' || page === 'sets') foot = btn('back','返回装备','',false,'back');
      XY.Music?.scene?.(page === 'enhance' ? 'forge' : page === 'sets' ? 'setCodex' : 'bag');
      XY.Music?.duck?.(!!confirmMode);
      root.dataset.page = page;
      root.innerHTML = `<header class="eq-top"><button type="button" class="eq-back has-ico" data-bag="back">${ico('back','返')}<span class="btn-tx">${XY.Glyph.render(isGear ? '返回' : '装备')}</span></button><strong>${XY.Glyph.render(title[page])}</strong><span>${XY.Glyph.render('银两 ' + s.silver)}</span></header><div class="bag-scroll eq-scroll">${content[page]()}</div>${foot ? `<footer class="bag-actions eq-actions">${foot}</footer>` : ''}`;
    }
    root.onclick = e => {
      const target = e.target.closest('[data-bag]');
      if (!target || target.disabled) return;
      const [action,arg] = target.dataset.bag.split(':');
      const scroller = root.querySelector('.bag-scroll');
      const scroll = scroller ? scroller.scrollTop : 0;
      const oldPage = page;
      const stockEl = root.querySelector('.bag-stock');
      const stockScroll = stockEl ? stockEl.scrollTop : 0;
      let play = false;
      if (action !== 'auto') confirmMode = null;
      if (action !== 'auto' && action !== 'up') fx = null;
      switch (action) {
        case 'slot': slot = XY.SLOT_MAP[arg]; break;
        case 'hero': if (XY.HERO_ORDER.includes(arg)) { hero = arg; lastHero = arg; choice = 0; tier = 0; message = ''; fx = null; confirmMode = null; } break;
        case 'back': fx = null; confirmMode = null; if (page === 'gear') return onBack(); page = 'gear'; break;
        case 'pool': page = 'pool'; message = ''; break;
        case 'compare': {
          page = action;
          if (sharedSlot()) {
            const list = poolFor(slot.id);
            const curIdx = list.findIndex(it => it.uid === state.wornUid(hero, slot.id));
            choice = curIdx >= 0 ? (curIdx + 1) % Math.max(1, list.length) : 0;
          } else {
            choice = box() ? (box().equipped + 1) % Math.max(1, box().items.length) : 0;
          }
          break;
        }
        case 'item': choice = +arg; break;
        case 'equip': {
          if (sharedSlot()) {
            const it = poolFor(slot.id)[choice];
            if (!it || compareDisabled()) break;
            const ok = state.setWear(hero, slot.id, it.uid);
            message = ok ? '' : '无法佩戴';
          } else {
            state.equip(slot.id, choice, hero);
            message = '';
          }
          if (!message) XY.Music?.cue?.('equip');
          page = 'gear';
          break;
        }
        case 'presets': case 'enhance': case 'sets': page = action; tier = 0; message = ''; break;
        case 'store': state.preset(+arg, true, hero); XY.UI.toast('已记录当前穿戴'); break;
        case 'apply': {
          const moved = state.preset(+arg, false, hero) || 0;
          page = 'gear';
          message = moved ? '首饰已调配' : '';
          XY.Music?.cue?.('equip');
          XY.UI.toast('已换套，空位保留原穿戴' + (moved ? ' · 首饰已调配' : ''));
          break;
        }
        case 'wear': {
          const uid = +arg;
          const it = findPoolItem(uid);
          if (!it || !s.heroes.includes(hero)) break;
          const w = state.wornBy(uid);
          if (w && w.hero === hero) {
            if (state.setWear(hero, w.slot, null)) {
              message = '已卸下';
              XY.Music?.cue?.('equip');
              XY.UI.toast(message);
            }
          } else {
            const group = it.slot === 'neck' ? 'neck' : 'ring';
            const targetSlot = group === 'neck' ? 'neck' : ringTargetSlot();
            if (state.setWear(hero, targetSlot, uid)) {
              message = (w && w.hero !== hero) ? '已调配' : '已戴上';
              XY.Music?.cue?.('equip');
              XY.UI.toast(message);
            } else message = '无法佩戴';
          }
          break;
        }
        case 'poolbest': {
          message = '';
          const r = state.autoBestAccessories(hero);
          if (r.changed) XY.Music?.cue?.('equip');
          message = r.changed ? `一键最优：战力 ${r.powerBefore} → ${r.powerAfter}` : '当前佩戴已是最优';
          XY.UI.toast(message);
          break;
        }
        case 'tier': tier = +arg; break;
        case 'auto': {
          if (arg === 'cancel') { confirmMode = null; break; }
          if (arg === 'ok') { message = ''; runAuto(confirmMode || 'slot'); play = true; break; }
          message = '';
          confirmMode = null;
          if (!canAutoAll()) break;
          runAuto('all'); play = true; break;
        }
        case 'autoslot': {
          message = '';
          if (!canAuto()) break;
          if (s.silver >= 500) { confirmMode = 'slot'; sfx('cast', .6); break; }
          runAuto('slot'); play = true; break;
        }
        case 'up': {
          fx = null;
          const rawB = curLv();
          const before = rawB == null ? 0 : rawB;
          const r = state.enhance(slot.id, tier, false, hero);
          if (!r.ok) message = r.msg;
          else {
            message = (r.success ? '强化成功' : '强化失败，等级保留') + ' · +' + r.lv;
            fx = { mode: 'slot', slotId: slot.id, tries: 1, ups: r.success ? 1 : 0, spend: r.cost, before, lv: r.lv };
          }
          if (!s.charms[tier]) tier = 0;
          XY.UI.toast(message);
          play = true;
          break;
        }
      }
      render();
      const nextScroller = root.querySelector('.bag-scroll');
      if (page === oldPage && nextScroller) nextScroller.scrollTop = scroll;
      if (action === 'item') { const st2 = root.querySelector('.bag-stock'); if (st2) st2.scrollTop = stockScroll; }
      if (play && fx?.tries) XY.Music?.cue?.(!fx.ups ? 'forgeFail' : fx.mode === 'all' ? 'forgeAll' : 'forgeWin');
      if (play) playFx();
    };
    render();
  }
  return { open };
})();
