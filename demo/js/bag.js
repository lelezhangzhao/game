XY.Bag = (() => {
  const labels = { hp:'生命', def:'防御', atk:'物攻', magic:'法攻', crit:'暴击', spd:'攻速', heal:'治疗' };
  const GLYPH = { head:'头', body:'衣', shoe:'鞋', weapon:'武', neck:'链', ring:'戒', ring2:'戒', relic:'法', mount:'骑', pet:'宠' };
  const RUNE = `<svg class="eq-rune" viewBox="0 0 200 200" aria-hidden="true"><g class="spin"><circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="3 4" opacity=".55"/><rect x="40" y="40" width="120" height="120" fill="none" stroke="currentColor" stroke-width="1" transform="rotate(45 100 100)" opacity=".32"/><path d="M100 6V22M100 178V194M6 100H22M178 100H194M34 34L45 45M155 155L166 166M166 34L155 45M45 155L34 166" stroke="currentColor" stroke-width="1.2" opacity=".45"/></g><circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" stroke-width=".8" opacity=".28"/></svg>`;
  let lastHero = null;
  const num = n => Math.round(n * 10) / 10;
  const fmt = (k, n) => (n > 0 ? '+' : '') + num(n) + (['crit','spd','heal'].includes(k) ? '%' : '');
  const safe = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const slotIcon = id => (XY.EquipIcon && XY.EquipIcon.html) ? XY.EquipIcon.html(id) : `<b>${GLYPH[id] || ''}</b>`;
  const eqDefs = () => (XY.EquipIcon && XY.EquipIcon.defs) ? XY.EquipIcon.defs() : '';
  const row = (label, value, cls = '') => `<div class="bag-row"><span>${label}</span><b class="${cls}">${value}</b></div>`;
  const ico = (name, glyph, cls = 'btn-ico') => (XY.Icon && XY.Icon.html) ? XY.Icon.html(name, '', cls) : `<i class="ico3d ${cls} ico3d-fb-on"><b class="ico3d-fb">${glyph || ''}</b></i>`;
  const btn = (action, label, cls = '', disabled = false, icon = '') => `<button type="button" data-bag="${action}" class="${[cls, icon ? 'has-ico' : ''].filter(Boolean).join(' ')}" ${disabled ? 'disabled' : ''}>${icon ? ico(icon) + `<span class="btn-tx">${label}</span>` : label}</button>`;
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
    let slot = XY.SLOTS.find(sl => slots()[sl.id].items.length > 1) || XY.SLOTS.find(sl => slots()[sl.id].items.length) || XY.SLOTS[0];
    let page = 'gear', choice = 0, tier = 0, message = '';
    let fx = null, confirmMode = null, fxTimer = null;
    const screen = document.getElementById('screen');
    screen.innerHTML = '<section class="xy-bag"></section>';
    const root = screen.firstElementChild;
    const box = () => slots()[slot.id];
    const current = () => box().items[box().equipped];
    const setFor = item => state.sets.find(set => set.id === item.set);
    const tag = it => `${XY.QUALITY[it.q].name} · ${safe(it.name)}`;
    const affixes = it => Object.entries(it.affixes || {}).map(([k,v]) => labels[k] + fmt(k,v)).join('　');
    const slotSetDef = it => (it && it.slotSet && XY.SLOT_SET_MAP && XY.SLOT_SET_MAP[it.slotSet]) || null;
    const slotSetPair = it => {
      const def = slotSetDef(it);
      if (!def || def.slot !== 'ring') return 0;
      const otherId = it.slot === 'ring' ? 'ring2' : 'ring';
      const ob = slots()[otherId];
      const other = ob && ob.items[ob.equipped];
      return other && other.slotSet === it.slotSet ? state.slotSetPairStep() : 0;
    };
    const slotSetTier = (it, pair) => Math.min(3, XY.slotSetTier(it.q) + (pair || 0));
    const slotSetTag = it => {
      const def = slotSetDef(it);
      if (!def) return '无';
      const pair = slotSetPair(it);
      return `${XY.SLOT_SET_GROUP_NAMES[def.slot]}「${def.name}」${XY.SLOT_SET_TIER_NAMES[slotSetTier(it, pair)]}${pair ? '·共鸣' : ''}`;
    };
    const slotSetBrief = it => {
      const def = slotSetDef(it);
      if (!def) return '';
      const st = state.slotSetItemStats(it, slotSetPair(it));
      const bonus = Object.entries(st).map(([k,v]) => labels[k] + fmt(k,v)).join(' · ');
      return slotSetTag(it) + (bonus ? ` ${bonus}` : '');
    };
    const slotSetSummary = () => {
      const parts = [];
      ['body', 'neck', 'ring', 'ring2'].forEach(id => {
        const b = slots()[id], it = b && b.items[b.equipped];
        const def = slotSetDef(it);
        if (!def) return;
        const sl = XY.SLOT_MAP[id];
        parts.push(`${sl ? sl.name : id} ${def.name}${XY.SLOT_SET_TIER_NAMES[slotSetTier(it, slotSetPair(it))]}`);
      });
      return parts.length ? `<small>槽位套装　${parts.join(' · ')}</small>` : '';
    };
    const slotSetCompare = item => {
      const cur = current();
      if (!slotSetDef(cur) && !slotSetDef(item)) return '';
      const a = slotSetTag(cur), b = slotSetTag(item);
      return row('槽位套装', a === b ? a + ' 不变' : a + ' → ' + b);
    };

    function gear(it) {
      if (!it) return '尚未获得';
      const stats = state.gearStats(it, box().lv);
      const ssBrief = slot.catalog ? '' : slotSetBrief(it);
      const info = slot.catalog ? slot.catalog[it.skill].desc : `${setFor(it).name}套 · ${ssBrief ? ssBrief + ' · ' : ''}词条 ${affixes(it)}`;
      return `<strong>${tag(it)}</strong><small>${XY.SCHOOL_MAP[it.school].name} · ${labels[slot.main]} ${fmt(slot.main,stats[slot.main])} · 第${Number(it.from)}难</small><small>${info}</small>`;
    }
    function sets(candidate, limit) {
      const counts = state.setCounts(hero, candidate);
      const list = state.sets.filter(set => counts[set.id]).sort((a,b) => counts[b.id]-counts[a.id]);
      if (!list.length) return '尚未成套<small>集齐同套 2 / 4 / 6 件，激活本角色加成</small>';
      return list.slice(0,limit).map(set => {
        const count = counts[set.id];
        const bonus = set.stats.map((k,i) => {
          const n = 2*(i+1);
          return `<span class="${count >= n ? 'lit' : ''}">${n}件${labels[k]}${fmt(k, state.units[k]*n)}</span>`;
        }).join(' · ');
        return `<strong>${set.name}套　${Math.min(count, 6)} / 6</strong><small>${bonus}</small>`;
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
        return `<button type="button" class="eq-hero-chip${id === hero ? ' on' : ''}${has ? '' : ' absent'}" data-bag="hero:${id}" aria-pressed="${id === hero}" aria-label="${h.name}${has ? '' : '（未入队）'}"><img src="${XY.portrait(id, sk)}" alt=""><span>${h.short}</span></button>`;
      }).join('');
      return `<div class="eq-heroes" role="group" aria-label="切换角色展示">${chips}<small class="eq-share">每人独立十槽</small></div>`;
    }
    function slotCard(sl) {
      const b = slots()[sl.id], it = b.items[b.equipped];
      const cls = `eq-slot${sl.catalog ? ' eq-relic' : ''}${sl === slot ? ' chosen' : ''}${it ? ' q' + it.q : ' empty'}${fxOn(sl.id)}`;
      return `<button type="button" class="${cls}" data-bag="slot:${sl.id}" data-slot="${sl.id}" aria-pressed="${sl === slot}" aria-label="${sl.name}槽 ${b.lv ? '+' + b.lv : ''} ${it ? XY.QUALITY[it.q].name + '·' + safe(it.name) : '空槽'}"><span class="eq-glyph" aria-hidden="true">${slotIcon(sl.id)}</span><b class="eq-lv">${b.lv ? '+' + b.lv : '—'}</b></button>`;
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
        out += `<span class="eq-float${ups ? '' : ' fail'}" aria-hidden="true">${txt}</span>`;
      }
      return out;
    }
    function canAuto() { return box().lv < XY.ENHANCE.max && s.silver >= XY.ENHANCE.cost(box().lv); }
    function openLevels() {
      const open = XY.SLOTS.map(sl => slots()[sl.id].lv).filter(lv => lv < XY.ENHANCE.max);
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
        : `十槽同为 +${o.hi} · 各强 1 次 · 最多 ${s.silver} 两 · 不含符`);
      const confirmText = confirmMode === 'slot' ? `本槽强化将花最多 ${s.silver} 两 · 不含强化符` : '';
      const confirm = confirmMode ? `<div class="eq-confirm" role="group" aria-label="确认强化"><span>${confirmText}</span><button type="button" class="has-ico" data-bag="auto:ok">${ico('check','确')}<span class="btn-tx">确认</span></button><button type="button" class="has-ico" data-bag="auto:cancel">${ico('cancel','消')}<span class="btn-tx">取消</span></button></div>` : '';
      return `<div class="eq-stage${fx && fx.ups > 0 ? ' fx-glow' : ''}" data-slot="${slot.id}" data-kind="${slot.catalog ? 'relic' : 'gear'}">
        ${RUNE}
        ${eqDefs()}
        <div class="eq-ring">
          ${left}
          <div class="eq-hero"><img src="${body}" alt="${XY.HEROES[hero].name}"></div>
          ${right}
        </div>
        <div class="eq-cta-wrap">
          <button type="button" class="eq-cta" data-bag="auto" ${canAutoAll() ? '' : 'disabled'} aria-label="一键强化全部十槽：先补齐再各强 1 次"><b>${ico('enhance','强')}<span class="btn-tx">一键强化 <em>十槽</em></span></b><small>${sub}</small></button>
          <button type="button" class="eq-all has-ico" data-bag="autoslot" ${canAuto() ? '' : 'disabled'} aria-label="本槽连强：${slot.name}槽">${ico('enhance','强')}<span class="btn-tx">本槽连强</span></button>
        </div>
        ${confirm}
        ${fxLayer()}
      </div>`;
    }
    function detail() {
      const it = current();
      const hint = slot.catalog ? `第 ${XY.STAGES.find(st => st[slot.id]).id} 难首通开启` : '挑战妖王，随机获得装备';
      return `<div class="eq-detail" aria-live="polite">${it ? gear(it) : `<strong>${slot.name}槽为空</strong><small>${hint}</small>`}${message ? `<div class="eq-msg">${safe(message)}</div>` : ''}</div>`;
    }
    function overview() { return `${heroBar()}${stage()}${detail()}`; }
    function compare() {
      const item = box().items[choice], before = state.heroGearStats(hero), after = state.heroGearStats(hero, item);
      const diff = Object.keys(labels).map(k => {
        const v = num(after[k] - before[k]);
        return v ? row('角色' + labels[k], fmt(k,v), v < 0 ? 'loss' : '') : '';
      }).join('');
      return `<div class="bag-card">在穿　${gear(current())}</div>
        <div class="bag-options bag-stock">${box().items.map((it,i) => btn('item:'+i,tag(it)+' · '+XY.SCHOOL_MAP[it.school].name,choice===i?'chosen':'',false,'equip')).join('')}</div>
        <div class="bag-card alt">候选　${gear(item)}</div>
        <h3>换上后</h3>${diff || row('角色属性','不变')}${slotSetCompare(item)}${row('角色强化','+'+box().lv+' 不变')}
        <div class="bag-card">${sets(item)}</div>`;
    }
    function enhance() {
      const lv = box().lv, full = lv >= XY.ENHANCE.max, cost = XY.ENHANCE.cost(lv);
      const fxc = fxOn(slot.id);
      const quiet = reduceMotion();
      const floatTxt = fx && !quiet ? `<span class="eq-float${fx.ups ? '' : ' fail'}" aria-hidden="true">${fx.ups ? '+' + fx.lv : '未成'}</span>` : '';
      return `<div class="bag-dark focus${fxc}">${XY.HEROES[hero].name} · ${slot.name}槽<strong>+ ${lv}　${full ? '已满级' : '→　+ '+(lv+1)}</strong>${floatTxt || (fx && quiet ? `<small>${fx.ups ? '强化成功 · +' + fx.lv : '强化失败，等级保留'}</small>` : '')}</div>
        ${row('基础成功率',full ? '—' : state.enhanceRate(lv)+'%')}
        <div class="bag-options">${[0,...XY.ENHANCE.charmTiers].map(t => btn('tier:'+t, t ? `${t}% ×${s.charms[t]}` : '不用符', tier===t?'chosen':'', t && !s.charms[t], t ? 'charm' : 'nocharm')).join('')}</div>
        ${row('本次成功率',full ? '—' : state.enhanceRate(lv,tier)+'%')}
        ${row('持有 / 消耗',s.silver+' / '+(full ? 0 : cost)+' 两', !full && s.silver < cost ? 'loss' : '')}
        <div class="bag-card alt">强化等级跟着角色与槽位走<small>基础概率 × ${(1+tier/100).toFixed(2)}，最高 99%。失败消耗银两与所选符，不掉级，不累积保底。</small></div>
        <div aria-live="polite">${message}</div>`;
    }
    function presets() {
      return presetsOf().map((p,i) => `<div class="bag-card"><strong>预设 · ${'甲乙丙'[i]} · ${XY.HEROES[hero].name}</strong>
        <small>${p ? XY.SLOTS.map(sl => safe(slots()[sl.id].items.find(it => it.uid === p[sl.id])?.name || '—')).join(' / ') : '尚未记录'}</small>
        <div class="bag-actions">${btn('store:'+i,p?'覆盖为当前':'保存当前','',false,'preset')}${btn('apply:'+i,'一键换套','primary',!p,'preset')}</div></div>`).join('') + '<div class="bag-dark">'+sets()+slotSetSummary()+'</div>';
    }
    function setCodex() {
      const owned = state.slotSetCounts();
      const total = XY.SLOT_SETS.filter(s => owned[s.id]).length;
      const scale = state.slotSetScale();
      const head = `<div class="bag-card"><strong>槽位套装图录　${total} / ${XY.SLOT_SETS.length}</strong><small>衣装 / 项链 / 戒指各 10 套，左右双戒共用戒指池；品阶定阶：凡良灵一阶 · 仙神二阶 · 圣三阶；双戒同套 +${state.slotSetPairStep()} 阶；在穿即生效，与原卷主题 / 流派 2 / 4 / 6 件加成并行。</small></div>`;
      return head + ['body', 'neck', 'ring'].map(group => {
        const list = XY.SLOT_SETS.filter(s => s.slot === group);
        const have = list.filter(s => owned[s.id]).length;
        const rows = list.map(s => {
          const n = owned[s.id] || 0;
          const tiers = s.stats.map((stat, i) => {
            const val = state.units[stat] * (i + 1) * scale;
            return `${XY.SLOT_SET_TIER_NAMES[i + 1]} ${labels[stat]}${fmt(stat, val)}`;
          }).join(' · ');
          return `<div class="eq-set-row${n ? ' owned' : ''}" data-sset="${s.id}"><strong>${s.name}套<em>${n ? '已得 ×' + n : '未得'}</em></strong><small>${tiers}</small></div>`;
        }).join('');
        return `<section class="bag-card eq-set-group" data-group="${group}"><strong>${XY.SLOT_SET_GROUP_NAMES[group]} · ${have} / ${list.length}</strong>${rows}</section>`;
      }).join('');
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
      const before = box().lv;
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
            message = `对齐中：+${al.from}→+${r.after.min}（目标 +${al.to}）· 尝试 ${al.tries} 次 · 升 ${al.ups} · 花 ${r.spend} 两${stopTail}`;
          }
          const upBy = {};
          XY.SLOTS.forEach(sl => { upBy[sl.id] = r.perSlot[sl.id].ups; });
          let maxUp = 0;
          XY.SLOTS.forEach(sl => { if (upBy[sl.id] > maxUp) maxUp = upBy[sl.id]; });
          let focusId = (maxUp > 0 && upBy[slot.id] === maxUp) ? slot.id : null;
          if (!focusId) XY.SLOTS.forEach(sl => { if (!focusId && maxUp > 0 && upBy[sl.id] === maxUp) focusId = sl.id; });
          if (!focusId) focusId = slot.id;
          fx = { mode: 'all', slotId: slot.id, tries: r.tries, ups: r.ups, spend: r.spend, before, upBy, focusId, alignDone: al.complete, target: r.target, lv: 0 };
        }
      } else {
        const r = state.autoEnhance(slot.id, s.silver, hero);
        if (!r.tries) { message = '银两不足，无法强化'; fx = null; }
        else {
          message = r.ups
            ? `强化成功 +${before} → +${r.lv}（成功 ${r.ups} 次 / 尝试 ${r.tries} 次 · 花 ${r.spend} 两）`
            : `强化未成：尝试 ${r.tries} 次 · 等级保留 +${before} · 花 ${r.spend} 两`;
          fx = { mode: 'slot', slotId: slot.id, tries: r.tries, ups: r.ups, spend: r.spend, before, lv: r.lv };
        }
      }
      XY.UI.toast(message);
    }
    function render() {
      const title = { gear:'装备 · 十槽', compare:'比较 · '+slot.name+'槽', enhance:'强化 · '+slot.name+'槽', presets:'套装 · 预设', sets:'套装 · 图录' };
      const content = { gear: overview, compare, enhance, presets, sets: setCodex };
      const isGear = page === 'gear';
      let foot = '';
      if (isGear) foot = btn('presets','套装预设','',false,'preset') + btn('sets','图录','',false,'codex') + btn('compare','换装 · 比较','',!current(),'compare') + btn('enhance','用符强化 ▸','',false,'enhance');
      else if (page === 'compare') foot = btn('equip','确认换上','primary',choice===box().equipped,'check');
      else if (page === 'enhance') foot = btn('up','强化一次','primary',box().lv>=XY.ENHANCE.max || s.silver<XY.ENHANCE.cost(box().lv),'enhance');
      else if (page === 'presets' || page === 'sets') foot = btn('back','返回装备','',false,'back');
      root.dataset.page = page;
      root.innerHTML = `<header class="eq-top"><button type="button" class="eq-back has-ico" data-bag="back">${ico('back','返')}<span class="btn-tx">${isGear ? '返回' : '装备'}</span></button><strong>${title[page]}</strong><span>银两 ${s.silver}</span></header><div class="bag-scroll eq-scroll">${content[page]()}</div>${foot ? `<footer class="bag-actions eq-actions">${foot}</footer>` : ''}`;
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
        case 'compare': page = action; choice = (box().equipped + 1) % Math.max(1, box().items.length); break;
        case 'item': choice = +arg; break;
        case 'equip': state.equip(slot.id, choice, hero); page = 'gear'; break;
        case 'presets': case 'enhance': case 'sets': page = action; tier = 0; break;
        case 'store': state.preset(+arg, true, hero); XY.UI.toast('已记录当前穿戴'); break;
        case 'apply': state.preset(+arg, false, hero); page = 'gear'; XY.UI.toast('已换套，空位保留原穿戴'); break;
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
          const before = box().lv, r = state.enhance(slot.id, tier, false, hero);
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
      if (play) playFx();
    };
    render();
  }
  return { open };
})();
