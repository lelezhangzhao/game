XY.Bag = (() => {
  const labels = { hp:'生命', def:'防御', atk:'物攻', magic:'法攻', crit:'暴击', spd:'攻速', heal:'治疗' };
  const num = n => Math.round(n * 10) / 10;
  const fmt = (k, n) => (n > 0 ? '+' : '') + num(n) + (['crit','spd','heal'].includes(k) ? '%' : '');
  const safe = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const row = (label, value, cls = '') => `<div class="bag-row"><span>${label}</span><b class="${cls}">${value}</b></div>`;
  const btn = (action, label, cls = '', disabled = false) => `<button data-bag="${action}" class="${cls}" ${disabled ? 'disabled' : ''}>${label}</button>`;

  function open(onBack) {
    const state = XY.State, s = state.get();
    let slot = XY.SLOTS.find(sl => s.slots[sl.id].items.length > 1) || XY.SLOTS.find(sl => s.slots[sl.id].items.length) || XY.SLOTS[0];
    let page = 'bag', choice = 0, tier = 0, message = '';
    const screen = document.getElementById('screen');
    screen.innerHTML = '<section class="xy-bag"></section>';
    const root = screen.firstElementChild;
    const box = () => s.slots[slot.id];
    const current = () => box().items[box().equipped];
    const setFor = item => state.sets.find(set => set.id === item.set);
    const tag = it => `${XY.QUALITY[it.q].name} · ${safe(it.name)}`;
    const affixes = it => Object.entries(it.affixes || {}).map(([k,v]) => labels[k] + fmt(k,v)).join('　');
    function gear(it) {
      if (!it) return '尚未获得';
      const stats = state.gearStats(it, box().lv);
      const info = slot.catalog ? slot.catalog[it.skill].desc : `${setFor(it).name}套 · 词条 ${affixes(it)}`;
      return `<strong>${tag(it)}</strong><small>${XY.SCHOOL_MAP[it.school].name} · ${labels[slot.main]} ${fmt(slot.main,stats[slot.main])} · 第${Number(it.from)}难</small><small>${info}</small>`;
    }
    function sets(candidate, limit) {
      const counts = state.setCounts(candidate);
      const list = state.sets.filter(set => counts[set.id]).sort((a,b) => counts[b.id]-counts[a.id]);
      if (!list.length) return '尚未成套<small>集齐同套 2 / 4 / 6 件，激活全队加成</small>';
      return list.slice(0,limit).map(set => {
        const count = counts[set.id];
        const bonus = set.stats.map((k,i) => {
          const n = 2*(i+1);
          return `<span class="${count >= n ? 'lit' : ''}">${n}件${labels[k]}${fmt(k, state.units[k]*n)}</span>`;
        }).join(' · ');
        return `<strong>${set.name}套　${count} / 6</strong><small>${bonus}</small>`;
      }).join('');
    }
    function overview() {
      const slots = XY.SLOTS.map(sl => {
        const b = s.slots[sl.id], it = b.items[b.equipped];
        const caption = it ? `${XY.QUALITY[it.q].name} · ${safe(it.name)}` : '空槽';
        return btn('slot:'+sl.id, `${sl.name} <em>+${b.lv}</em><small>${caption}</small>`, sl === slot ? 'chosen' : '');
      }).join('');
      const hint = slot.catalog ? `第 ${XY.STAGES.find(st => st[slot.id]).id} 难首通开启` : '挑战妖王，随机获得装备';
      return `<div class="bag-dark">${sets(null,1)}</div>
        <div class="bag-grid">${slots}</div>
        <div class="bag-card">${current() ? gear(current()) : hint}</div>
        ${row('同槽藏品 ' + box().items.length + ' 件', '换装保留强化等级')}`;
    }
    function compare() {
      const item = box().items[choice], before = state.teamGearStats(), after = state.teamGearStats(item);
      const diff = Object.keys(labels).map(k => {
        const v = num(after[k] - before[k]);
        return v ? row('队伍' + labels[k], fmt(k,v), v < 0 ? 'loss' : '') : '';
      }).join('');
      return `<div class="bag-card">在穿　${gear(current())}</div>
        <div class="bag-options bag-stock">${box().items.map((it,i) => btn('item:'+i,tag(it)+' · '+XY.SCHOOL_MAP[it.school].name,choice===i?'chosen':'')).join('')}</div>
        <div class="bag-card alt">候选　${gear(item)}</div>
        <h3>换上后</h3>${diff || row('队伍属性','不变')}${row('共享强化','+'+box().lv+' 不变')}
        <div class="bag-card">${sets(item)}</div>`;
    }
    function enhance() {
      const lv = box().lv, full = lv >= XY.ENHANCE.max, cost = XY.ENHANCE.cost(lv);
      return `<div class="bag-dark focus">${slot.name}槽<strong>+ ${lv}　${full ? '已满级' : '→　+ '+(lv+1)}</strong></div>
        ${row('基础成功率',full ? '—' : state.enhanceRate(lv)+'%')}
        <div class="bag-options">${[0,...XY.ENHANCE.charmTiers].map(t => btn('tier:'+t, t ? `${t}% ×${s.charms[t]}` : '不用符', tier===t?'chosen':'', t && !s.charms[t])).join('')}</div>
        ${row('本次成功率',full ? '—' : state.enhanceRate(lv,tier)+'%')}
        ${row('持有 / 消耗',s.silver+' / '+(full ? 0 : cost)+' 两', !full && s.silver < cost ? 'loss' : '')}
        <div class="bag-card alt">强化等级跟着槽位走<small>基础概率 × ${(1+tier/100).toFixed(2)}，最高 99%。失败消耗银两与所选符，不掉级，不累积保底。</small></div>
        <div aria-live="polite">${message}</div>`;
    }
    function presets() {
      return s.presets.map((p,i) => `<div class="bag-card"><strong>预设 · ${'甲乙丙'[i]}</strong>
        <small>${p ? XY.SLOTS.map(sl => safe(s.slots[sl.id].items.find(it => it.uid === p[sl.id])?.name || '—')).join(' / ') : '尚未记录'}</small>
        <div class="bag-actions">${btn('store:'+i,p?'覆盖为当前':'保存当前')}${btn('apply:'+i,'一键换套','primary',!p)}</div></div>`).join('') + '<div class="bag-dark">'+sets()+'</div>';
    }
    function render() {
      const title = { bag:'行囊 · 九槽', compare:'比较 · '+slot.name+'槽', enhance:'强化 · '+slot.name+'槽', presets:'套装 · 预设' };
      const content = { bag:overview, compare, enhance, presets };
      let actions = btn('back',page==='bag'?'返回':'只看看');
      if (page==='bag') actions += btn('presets','套装预设') + btn('compare','比较换装','',!current()) + btn('enhance','快速强化','primary');
      if (page==='compare') actions += btn('equip','确认换上','primary',choice===box().equipped);
      if (page==='enhance') actions = btn('back','返回行囊') + btn('up','强化一次','primary',box().lv>=XY.ENHANCE.max || s.silver<XY.ENHANCE.cost(box().lv));
      root.innerHTML = `<header><strong>${title[page]}</strong><span>银两 ${s.silver}</span></header><div class="bag-scroll">${content[page]()}</div><footer class="bag-actions">${actions}</footer>`;
    }
    root.onclick = e => {
      const target = e.target.closest('[data-bag]');
      if (!target || target.disabled) return;
      const [action,arg] = target.dataset.bag.split(':');
      const scroll = root.querySelector('.bag-scroll').scrollTop, oldPage = page;
      const stockScroll = root.querySelector('.bag-stock')?.scrollTop;
      message = '';
      switch (action) {
        case 'slot': slot = XY.SLOT_MAP[arg]; break;
        case 'back': if (page==='bag') return onBack(); page='bag'; break;
        case 'compare': page=action; choice=(box().equipped+1)%box().items.length; break;
        case 'item': choice=+arg; break;
        case 'equip': state.equip(slot.id,choice); page='bag'; break;
        case 'presets': case 'enhance': page=action; tier=0; break;
        case 'store': state.preset(+arg,true); XY.UI.toast('已记录当前穿戴'); break;
        case 'apply': state.preset(+arg,false); page='bag'; XY.UI.toast('已换套，空位保留原穿戴'); break;
        case 'tier': tier=+arg; break;
        case 'up': {
          const r = state.enhance(slot.id,tier);
          message = !r.ok ? r.msg : (r.success ? '强化成功' : '强化失败，等级保留')+' · +'+r.lv;
          if (!s.charms[tier]) tier=0;
          XY.UI.toast(message);
          break;
        }
      }
      render();
      if (page===oldPage) root.querySelector('.bag-scroll').scrollTop=scroll;
      if (action==='item') root.querySelector('.bag-stock').scrollTop=stockScroll;
    };
    render();
  }
  return { open };
})();
