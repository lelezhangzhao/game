XY.UI = (() => {
  const screen = document.getElementById('screen');
  const state = XY.State.get;
  const settings = () => XY.Settings.get();
  const stageAt = id => XY.STAGES[id - 1];
  const formations = ['锋矢','雁行','龟甲','锥形'];
  const digits = '零一二三四五六七八九';
  const cn = n => n < 10 ? digits[n] : (n >= 20 ? digits[Math.floor(n/10)] : '') + '十' + (digits[n%10] && n%10 ? digits[n%10] : '');
  const number = st => `第${cn(st.id)}难`;
  const row = (k,v) => `<div class="row"><span>${k}</span><b>${v}</b></div>`;
  const card = (title,body) => `<section class="card"><h3>${title}</h3><p>${body}</p></section>`;
  const btnIco = name => (XY.Icon && XY.Icon.html) ? XY.Icon.html(name, '', 'btn-ico') : '<i class="ico3d btn-ico ico3d-fb-on"><b class="ico3d-fb"></b></i>';
  const BTN_ICON = { prepare:'march', back:'back', go:'march', enter:'fight', bag:'bag', kit:'ult', cloud:'cloud', feedback:'mail', copy:'diag', signNow:'sign', claim:'claim', claimAll:'claim', again:'retry', retry:'retry', leave:'back', discard:'cancel' };
  const actionIcon = action => {
    if (BTN_ICON[action]) return BTN_ICON[action];
    if (/^fight-/.test(action)) return 'fight';
    if (/^sweep-/.test(action)) return 'sweep';
    if (/^pull/.test(action)) return 'gacha';
    if (/^(redeem|buy)-/.test(action)) return 'exchange';
    if (/^wear-/.test(action)) return 'wardrobe';
    if (/^codex-/.test(action)) return 'claim';
    const t = /^toggle:(auto|music|sound|vibrate|autoNext)$/.exec(action);
    if (t) return t[1] === 'music' ? 'sound' : t[1] === 'autoNext' ? 'auto' : t[1];
    return '';
  };
  const btn = (action,text,primary=false,disabled=false,icon,aria='') => {
    const ic = icon === undefined ? actionIcon(action) : icon;
    const cls = [primary ? 'primary' : '', ic ? 'has-ico' : ''].filter(Boolean).join(' ');
    return `<button data-do="${action}"${cls ? ` class="${cls}"` : ''}${aria ? ` aria-label="${aria}"` : ''} ${disabled?'disabled':''}>${ic ? btnIco(ic) + `<span class="btn-tx">${text}</span>` : text}</button>`;
  };
  const FORM_ICON = { 锋矢:'arrow', 雁行:'wing', 龟甲:'shell', 锥形:'cone' };
  const img = (id, skin) => {
    const sk = skin !== undefined ? skin : (XY.Fashion && XY.Fashion.skinFor ? XY.Fashion.skinFor(state(), id) : null);
    return `<img class="portrait" src="${XY.portrait(id, sk)}" alt="">`;
  };
  const bg = st => `assets/bg/s${(st.id-1)%9+1}.webp`;
  const scene = (st,badge) => `<div class="vista" style="background-image:url(${bg(st)})">${badge}</div>`;
  const center = (name,desc) => `<div class="center"><h2>${name}</h2><p>${desc}</p></div>`;
  const TAB_ITEMS = [['home','西行','行','west'],['inn','客栈','栈','inn'],['dungeon','历练','历','trial'],['world','万象','象','world'],['profile','我的','我','profile']];
  const HUB_ITEMS = [['map','取经图','图','map'],['bag','装备','装','bag'],['team','队伍','队','team']];
  const hubIco = (icon, glyph) => (XY.Icon && XY.Icon.html) ? XY.Icon.html(icon, glyph, 'hub-ico') : `<i class="ico3d hub-ico ico3d-fb-on"><b class="ico3d-fb">${glyph}</b></i>`;
  const plaque = ([action, text, glyph, icon]) => `<button class="hub-plaque" data-do="${action}" aria-label="${text}">${hubIco(icon, glyph)}<span class="hub-tx">${text}</span></button>`;
  function tabs(active) {
    let dot = false;
    try { dot = !!(XY.Meta && XY.Meta.hasRedDot && XY.Meta.hasRedDot(state(), Date.now())); } catch {}
    const ico = (icon, glyph) => (XY.Icon && XY.Icon.html) ? XY.Icon.html(icon, glyph) : `<i>${glyph}</i>`;
    return `<nav class="tabbar" aria-label="主导航">` + TAB_ITEMS.map(([id,name,glyph,icon]) =>
      `<button data-do="tab:${id}" class="${active===id?'on':''}" aria-pressed="${active===id}">${ico(icon, glyph)}<span>${name}</span>${id==='inn'&&dot?'<em></em>':''}</button>`
    ).join('') + `</nav>`;
  }
  function gotoTab(name) {
    if (name === 'home') return home();
    if (name === 'profile') return profile();
    if (XY.MetaUI && XY.MetaUI.tab) return XY.MetaUI.tab(name);
    return home();
  }
  let goBack, timer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message; el.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => el.hidden = true, 2600);
  }
  function enter(type,back) {
    goBack = back;
    screen.onclick = null;
    screen.className = type;
    screen.replaceChildren();
    screen.scrollTop = 0;
  }
  function page(title,body,footer,actions,back=home,type='story',right='<span class="seal">西行</span>',tab=null) {
    enter(type,back);
    if (XY.Music) {
      if (type === 'meta') XY.Music.scene(tab === 'inn' ? 'inn' : 'camp');
      else if (type !== 'battle' && type !== 'gear' && type !== 'sync') XY.Music.scene('camp');
    }
    screen.innerHTML = `<header class="mast"><h2>${title}</h2>${right}</header>` +
      (type === 'story' ? `<div class="panel">${body}</div>` : body) +
      (footer ? `<div class="actions">${footer}</div>` : '') +
      (tab ? tabs(tab) : '');
    screen.onclick = e => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const parts = b.dataset.do.split(':');
      const act = parts[0], arg = parts[1];
      if (act === 'tab') return gotoTab(arg);
      if (act === 'back') { if (back) back(); return; }
      actions?.[act]?.(arg);
    };
  }
  function crew(selected) {
    return '<div class="crew">'+XY.HERO_ORDER.map(id => {
      const has = state().heroes.includes(id), h = XY.HEROES[id];
      return `<button class="unit${has?'':' absent'}" data-do="hero:${id}" aria-pressed="${selected===id}">${img(id)}${h.name}</button>`;
    }).join('')+'</div>';
  }
  function home() {
    const s = state();
    if (s.run) return recovery();
    const st = stageAt(s.stage);
    const count = XY.STAGES.filter(x => s.cleared[x.id]).length;
    const lv = XY.State.expInfo ? XY.State.expInfo() : null;
    const lvHTML = lv ? `<div class="lv-row"><span class="lv-tag">Lv.${lv.level}</span><div class="progress lv-bar"><i style="width:${Math.round(lv.pct*100)}%"></i></div><small>${lv.maxed ? '已满级' : lv.exp + ' / ' + lv.need}</small></div>` : '';
    const body = `<div class="camp-art" style="background-position:${positions[(st.id-1)%9][0]}% center"><span class="ribbon">卷${cn(st.volume)} · ${st.volumeName}</span></div>
      <section class="camp-body"><div><h1>${number(st)}　${st.name}</h1>
      <p>${count===81?'九九归真 · 可重游旧地':(count ? cn(count)+'难已渡' : '一人上路')+'　/　下一站 · '+st.boss}</p>${lvHTML}</div>
      ${crew()}${btn('prepare','整备出发',true)}</section>
      <nav class="hub hub3" aria-label="营地功能">${HUB_ITEMS.map(plaque).join('')}</nav>`;
    page('一路向西',body,'',{
      prepare:()=>scout(st,home),map:()=>atlas(st.id),bag:()=>bag(home),team:()=>team('tang'),hero:team
    },null,'camp','<span class="seal">西行</span>','home');
  }
  const positions = [[9,31],[21,54],[32,30],[48,34],[60,56],[69,29],[48,74],[79,66],[93,50]];
  function atlas(id) {
    const st = stageAt(id), vol = st.volume, start = (vol-1)*9;
    const nodes = XY.STAGES.slice(start,start+9).map((item,i) => {
      const [x,y] = positions[i];
      return `<button data-do="select:${item.id}" class="pin ${XY.State.canChallenge(item.id)?'free':''} ${item===st?'chosen':''}" style="left:${x}%;top:${y}%"><i>${cn(i+1)}</i><span>${state().cleared[item.id]?'已渡 · ':''}${item.name}</span></button>`;
    }).join('');
    const ready = XY.State.canChallenge(id);
    const missing = st.need && !state().keys.includes(st.need);
    const source = missing && XY.STAGES.find(x=>x.key === st.need);
    const lock = missing ? `先取${st.need}` : start && !state().cleared[start] ? '请先完成上卷' : st.trial ? '须渡本卷前八难' : '请先通过上一难';
    const body = `<div class="chart"><div class="land">${nodes}</div></div>
      <div class="place"><h2>${st.name}　/　${ready ? (state().cleared[id]?'已渡 · 可重游':'可挑战') : lock}</h2>
      ${row(st.environment?'险境':'妖王',st.boss+' · '+st.elem)}${row(source?'异宝所在':'掉落',source ? source.name : st.reward)}</div>`;
    const nav = `<div class="chapters">${btn('prev','',false,vol===1,'back','上一卷')}<select aria-label="选择卷章">${XY.VOLUMES.map((name,i)=>`<option value="${i*9+1}" ${i+1===vol?'selected':''}>卷${cn(i+1)} · ${name}</option>`).join('')}</select>${btn('next','',false,vol===9,'next','下一卷')}</div>`;
    page('取经图',body,btn('back','回营地')+btn('go',ready?(state().cleared[id]?'重温此难':'查看敌情'):source?'前往取宝':'未解锁',true,!ready&&!source),{
      select:n=>atlas(+n), prev:()=>atlas(start-8),next:()=>atlas(start+10),
      go:()=>ready?scout(st,()=>atlas(id)):source?atlas(source.id):null
    },home,'atlas',nav);
    screen.querySelector('select').onchange = e => atlas(+e.target.value);
    const chart = screen.querySelector('.chart');
    chart.scrollLeft = chart.scrollWidth * positions[id-start-1][0]/100 - chart.clientWidth/2;
  }
  function scout(st,back) {
    const again = () => scout(st,back);
    if (XY.Meta && XY.Meta.seeStage && XY.Meta.seeStage(state(), st.id)) XY.State.save();
    const body = scene(st,img(st.id))+center(st.boss,`${number(st)}　/　${st.elem}　/　${st.note}`)+
      card(st.id===7?'辨真身':'应对之策',XY.Battle.hint(st))+
      (st.need ? card('破法异宝',st.need+' · 已携带') : '')+
      (st.environment ? '' : row('三段妖潮',XY.Battle.counts(st, state().heroes.length).join(' → ')+' → 妖王'))+
      `<div class="crew" aria-label="出战阵形">${formations.map(name=>`<button class="has-ico" data-do="form:${name}" aria-pressed="${settings().formation===name}">${btnIco(FORM_ICON[name])}<span class="btn-tx">${name}</span></button>`).join('')}</div>`+
      card(settings().formation+' · 战中可切换',{
        锋矢:'正面迎敌，攻击提高 20%，受到的伤害降低 20%。',
        雁行:'横向展开清理密集妖群，八戒法术范围扩大 40%，悟空横扫。',
        龟甲:'保护唐僧，减伤 40%，输出降低 20%。适合抵挡重击。',
        锥形:'点选敌人集火，悟空对其伤害提高 50%。留意后排遇袭。'
      }[settings().formation])+row('通关所得',st.reward)+btn('back','返回');
    page(`${st.name} · 战前`,body,btn('bag','更换装备')+btn('enter','进入'+st.name,true),{
      form:name=>{
        const top=screen.querySelector('.panel').scrollTop;
        settings().formation=name; XY.Settings.save(); again();
        screen.querySelector('.panel').scrollTop=top;
        screen.querySelector('.crew + .card').scrollIntoView({block:'nearest'});
      },
      bag:()=>bag(again),enter:()=>start(st)
    },back);
  }
  function team(id) {
    const h=XY.HEROES[id], active=state().heroes.includes(id), stats=XY.State.heroStats(id);
    const lv = XY.State.expInfo ? XY.State.expInfo() : { level:1, exp:0, need:1, pct:0, maxed:false, mult:1 };
    const bonus = Math.round((lv.mult - 1) * 100);
    const summary = `<div class="team-view">${img(id)}<div><h2>${h.name} · ${h.elem}</h2><p>${h.role}</p></div></div>`;
    const details = active ? row('生命 / 防御',stats.hp+' / '+stats.def)+row('攻击 / 法力',stats.atk+' / '+stats.magic)+row('暴击 / 暴伤',Math.round(stats.crit)+'% / '+Math.round(stats.critDmg)+'%')+row('攻速 / 治疗',Math.round(stats.spd)+'% / '+Math.round(stats.heal)+'%') : row('入队条件','通过第'+cn(h.unlockAt)+'难');
    const lvBlock = `<div class="lv-row"><span class="lv-tag">Lv.${lv.level}</span><div class="progress lv-bar"><i style="width:${Math.round(lv.pct*100)}%"></i></div><small>${lv.maxed ? '已满级' : lv.exp + ' / ' + lv.need}</small></div>`;
    const nextBreak = (XY.LEVEL.breaks || []).find(b => b > lv.level);
    const lvInfo = row('等级 / 经验','Lv.'+lv.level+(lv.maxed?' · 已满级':' · '+lv.exp+'/'+lv.need))+lvBlock+row('等级加成','生命 / 攻击 / 防御 +'+bonus+'%'+(nextBreak ? '（Lv.'+nextBreak+' 突破再 +'+Math.round((XY.LEVEL.breakStep||0)*100)+'%）' : ''));
    const kit = (h.support || []).map(sk => card(sk.name+' · '+sk.slot+'位 · '+sk.cd+' 秒',sk.desc)).join('');
    const skillDesc = h.skill.desc + (id === 'tang' ? '<br>佛光：单人出战时普攻溅射周围最多两只小妖（50% 伤害）' : '');
    const ultDesc = h.ult.desc + (id === 'tang' ? '<br>单人出战时化为「佛光普照」：全体 250% 法伤并回复生命' : '');
    page('西行队伍',summary+details+lvInfo+crew(id)+card(h.skill.name+' · '+h.skill.cd+' 秒',skillDesc)+kit+card(h.ult.name+' · 冷却 '+h.ult.cd+' 秒',ultDesc)+
      row('全队战力',XY.State.teamPower())+row('携带异宝',XY.STAGES.filter(st=>st.key && state().keys.includes(st.key)).map(st=>st.key).join('、')||'尚未获得'),btn('back','回营地')+btn('kit','十式',false,false,'ult','技能 · 十式')+btn('bag','查看装备',true),{hero:team,kit:()=>skills(id),bag:()=>bag(()=>team(id),id)});
  }
  const UNLOCK_TX = { lv26:'Lv.26', trial27:'抵达第28难', clear18:'渡18难', arts3:'携3件异宝', lv51:'Lv.51', look3:'得3套风华', clear30:'渡30难', lv76:'Lv.76' };
  function skills(id) {
    const h = XY.HEROES[id], s = state(), book = XY.SkillBook ? XY.SkillBook.of(id) : [];
    const cur = XY.State.heroSkills ? XY.State.heroSkills(id) : (h.support || []);
    const sk3d = sk => (XY.SkillIcon && XY.SkillIcon.html) ? XY.SkillIcon.html(sk) : '';
    const fixed = (i, tag) => {
      const sk = book[i]; if (!sk) return '';
      return `<div class="sk-fix"><span class="sk-ic">${sk3d(sk)}</span><div><b>${sk.name}</b><small>${tag} · ${sk.cd} 秒</small><p>${sk.desc}</p></div></div>`;
    };
    const group = (slot, g, idxs) => {
      const cells = idxs.map(i => {
        const sk = book[i]; if (!sk) return '';
        const open = XY.SkillBook.unlocked(sk, s), on = !!(cur[g] && cur[g].id === sk.id);
        const note = on ? '已装配' : open ? sk.cd + ' 秒 · Q' + XY.SkillBook.q(id, i) : (UNLOCK_TX[sk.unlock] || '未解锁') + '解锁';
        return `<button class="sk-cell${on ? ' on' : ''}" data-do="kitpick:${id}.${i}" aria-pressed="${on}"${open ? '' : ' aria-disabled="true"'}>${`<span class="sk-ic">${sk3d(sk)}</span>`}<b>${sk.name}</b><small>${note}</small></button>`;
      }).join('');
      return `<section class="sk-group"><h3>${slot}<small>${cur[g] ? cur[g].name : '未装配'}</small></h3><div class="sk-row">${cells}</div></section>`;
    };
    const body = `<div class="team-view">${img(id)}<div><h2>${h.name} · ${h.elem}</h2><p>${h.role} · 十式书</p></div></div>${crew(id)}`
      + `<section class="sk-book">${fixed(0, '本命')}${group('法宝', 0, [1, 2, 3])}${group('坐骑', 1, [4, 5, 6])}${group('灵宠', 2, [7, 8])}${fixed(9, '绝技')}</section>`
      + row('当前装配', ['法宝', '坐骑', '灵宠'].map((t, g) => t + ' ' + (cur[g] ? cur[g].name : '未装配')).join('  /  '));
    page('技能 · 十式', body, btn('back', '返回队伍'), {
      hero: hid => { if (XY.HEROES[hid]) skills(hid); },
      kitpick: arg => {
        const [hid, iRaw] = String(arg || '').split('.');
        const i = +iRaw, sk = XY.SkillBook.of(hid)[i];
        if (!sk) return;
        if (!XY.SkillBook.unlocked(sk, state())) { toast(sk.name + ' · ' + (UNLOCK_TX[sk.unlock] || '条件未达') + '解锁'); return; }
        const g = i <= 3 ? 0 : i <= 6 ? 1 : 2;
        if (cur[g] && cur[g].id === sk.id) { toast(sk.name + ' 已装配'); return; }
        XY.State.setSkillPick(hid, g, sk.id);
        XY.State.save();
        toast(sk.name + ' 已装配');
        skills(hid);
      }
    }, () => team(id));
  }
  function bag(back,heroId) { enter('gear',back); XY.Bag.open(back,heroId); }
  function profile() {
    const prefs = settings(), s = state(), m = s.meta || {};
    const toggle = (k,on='开',off='关') => btn('toggle:'+k,prefs[k]?on:off);
    const version = XY.VERSION || '0.4.0';
    const met = XY.Meta ? `<br>功德 ${m.merit||0}　·　灵蕴 ${m.essence||0}　·　寻宝令 ${m.tickets||0}　·　限定券 ${m.limitedTickets||0}` : '';
    const glam = XY.Fashion ? `<br>风华值 ${XY.Fashion.glamour(s)}` : '';
    const lv = XY.State.expInfo ? XY.State.expInfo() : null;
    const lvText = lv ? `　·　等级 Lv.${lv.level}${lv.maxed ? '（已满级）' : '（经验 '+lv.exp+'/'+lv.need+'）'}` : '';
    page('我的 · 行者',card('西行手记',`已渡 ${Object.keys(s.cleared).length} 难　·　战力 ${XY.State.teamPower()}${lvText}<br>银两 ${s.silver}　·　香火 ${s.incense}`+met+glam)+
      row('技能与阵形',toggle('auto','自动','手动'))+row('自动续关',toggle('autoNext','开','关'))+row('音乐',toggle('music'))+row('音效',toggle('sound'))+row(' 振动',navigator.vibrate?toggle('vibrate'):'设备不支持')+
      row('云端与存档',btn('cloud','查看进度　›'))+row('问题反馈',btn('feedback','发送邮件　›'))+row('版本 '+version,btn('copy','复制诊断信息')),
      btn('back','返回营地'),{
        toggle:k=>{prefs[k]=!prefs[k]; XY.Settings.save(); profile();},
        cloud:()=>{enter('sync',profile);XY.Cloud.open(profile);},
        feedback:()=>location.href='mailto:feedback@makefuturable.xyz?subject='+encodeURIComponent('一路向西 · 反馈'),
        copy:async()=>{try {await navigator.clipboard.writeText(`一路向西 ${version} · 第${s.stage}难 · ${innerWidth}×${innerHeight} · ${navigator.userAgent} · ${XY.Cloud.status()} · ${XY.LAST_ERROR||''}`);toast('诊断信息已复制');}catch{toast('无法访问剪贴板');}}
      },home,'story','<span class="seal">我的</span>','profile');
    const cardEl = screen.querySelector('.card p');
    if (cardEl && XY.Cloud) cardEl.append(document.createElement('br'),XY.Cloud.status());
  }
  function start(st) {
    if (!XY.State.canChallenge(st.id) || state().run) return home();
    state().run = { kind:'main', id:st.id, formation:settings().formation, point:null, failed:false, freeUsed:false };
    play();
  }
  function startDungeon(id, diff) {
    if (state().run) { toast('当前有未完成的行程'); return; }
    if (!XY.Dungeon || !XY.MetaUI) return;
    const check = XY.Dungeon.canEnter(state(), id, diff);
    if (!check.ok) { toast(check.msg); return; }
    state().run = { kind:'dungeon', dungeon:id, diff:diff, formation:settings().formation, point:null, failed:false, freeUsed:false };
    play();
  }
  function play() {
    const run = state().run;
    if (!run) return home();
    enter('battle',null);
    if (run.kind === 'dungeon') {
      const st = XY.Dungeon.stage(run.dungeon, run.diff);
      if (!st) { state().run = null; XY.State.save(); return home(); }
      XY.Battle.start(st,run.point && JSON.parse(JSON.stringify(run.point)),run.formation,settings().auto,XY.Dungeon.battleOpts(run.dungeon,run.diff));
    } else {
      XY.Battle.start(stageAt(run.id),run.point && JSON.parse(JSON.stringify(run.point)),run.formation,settings().auto);
    }
    XY.Native.keepAwake(true);
  }
  function checkpoint(point) {
    const run = state().run;
    if (!run || run.failed) return;
    run.point = JSON.parse(JSON.stringify(point));
    run.formation = point.formation;
    if (!XY.State.save()) toast('检查点未保存，请检查存储空间');
  }
  function end(win,earned,stats) {
    const run = state().run;
    if (!run || run.failed) return;
    XY.Battle.stop(); XY.Native.keepAwake(false);
    run.stats = stats;
    run.earned = Math.max(0,Math.floor(earned));
    if (run.kind === 'dungeon') {
      if (win) return XY.MetaUI.dungeonWin();
      run.failed = true;
      XY.State.save();
      return XY.MetaUI.dungeonFail();
    }
    if (XY.Meta && XY.Meta.record) XY.Meta.record(state(), 'stage', 1);
    if (win) return settle(true);
    run.failed = true;
    XY.State.save(); recovery();
  }
  const refund = run => Math.floor(run.earned * XY.BALANCE.econ.failBack);
  function recovery() {
    const s=state(), run=s.run;
    if (run && run.kind === 'dungeon') return recoveryDungeon(s, run);
    const st=stageAt(run.id), failed=run.failed;
    const free = !!(failed && (run.kind || 'main') === 'main' && run.id <= 5 && !run.freeUsed);
    const refundPct = Math.round(XY.BALANCE.econ.failBack * 100);
    const body = scene(st,`<strong>${failed?'自动西行中断':'上次离开的位置'}</strong>`)+center(st.name+' · 第'+cn(run.point?.wave||1)+'段',failed?(free?'全队倒下，自动西行中断。新手护持可直接免费续行，或结算回营整备。':'全队倒下，自动西行中断。请香火复活续行，或结算回营整备。'):'从本段开头继续，不重复发奖。')+
      (failed ? row('本场已获',run.earned+' 两')+row('回营返还 '+refundPct+'%',refund(run)+' 两')+row(free?'新手护持':'剩余香火',free?'本难首次失败 · 免香火':s.incense+' 份')+card(free?'新手护持 · 免香火':'消耗一份香火',free?'前五难首次失败可直接续行本段，不消耗香火，保留之前的收益。':'全队恢复半血重新挑战本段，保留之前的收益。') : row('本地检查点',number(st))+row('出战阵型',run.formation)+card('保存的只有进度','放弃本场不消耗香火，也不会结算收益。'));
    page(failed?'全队倒下':'继续取经',body,btn('leave',failed?'结算回营':'放弃本场')+btn('play',failed?(free?'免费续行':'香火复活'):'继续前行',true,failed&&!free&&!s.incense,failed?'revive':'march'),{
      leave:()=>{
        if(failed) return settle(false);
        page('放弃本场？',card(st.name,'放弃后会清除本场检查点，已通关的进度不受影响。'),btn('back','保留进度')+btn('discard','放弃并回营',true),{discard:()=>{s.run=null;XY.State.save();home();}},recovery);
      },
      play:()=>{
        if (failed) {
          if (!run.failed) return;
          const useFree = free;
          if (useFree) run.freeUsed = true;
          else {
            if (!s.incense) return;
            s.incense--;
          }
          run.failed=false;run.point.revived=true;
          if (!XY.State.save()) {
            if (useFree) run.freeUsed = false;
            else s.incense++;
            run.failed=true;delete run.point.revived;
            return toast(useFree?'无法保存，请稍后重试':'无法保存，未扣除香火');
          }
        }
        play();
      }
    },null);
  }
  function recoveryDungeon(s, run) {
    const def = XY.Dungeon && XY.Dungeon.get(run.dungeon);
    const name = def ? def.name : '副本';
    const diffName = def && def.diffs[run.diff] ? def.diffs[run.diff].name : '';
    const failed = run.failed;
    const leave = () => { s.run = null; XY.State.save(); if (XY.MetaUI) XY.MetaUI.tab('dungeon'); else home(); };
    const body = center(name + ' · ' + diffName + '难度', failed ? '副本挑战失败，不扣次数。' : '从上一段继续，不重复计次。') +
      card(failed ? '无惩罚重来' : '检查点已保存', failed ? '次数只在通关时扣除，可放心重新挑战。' : '继续可接着当前段打；放弃不扣次数。');
    page(failed ? '副本中断' : '继续历练', body, btn('leave', failed ? '返回历练' : '放弃副本') + btn('play', failed ? '重新挑战' : '继续挑战', true, false, failed ? 'retry' : 'march'), {
      leave,
      play: () => {
        if (failed) {
          s.run = null; XY.State.save();
          startDungeon(run.dungeon, run.diff);
        } else play();
      }
    }, leave);
  }
  function tactics(stats) {
    if (!stats?.forms) return '';
    const { forms, switches, matched } = stats;
    if (![switches,matched,...formations.flatMap(name=>{
      const f=forms[name];
      return [f?.time,f?.damage,f?.kills,f?.saved];
    })].every(Number.isFinite)) return '';
    const seconds = formations.reduce((sum,name)=>sum+forms[name].time,0);
    const score = seconds ? Math.round(100*matched/seconds) : 0;
    const rank = score>=85?'S':score>=65?'A':score>=40?'B':'C';
    const rows = formations.map(name=>{
      const f=forms[name];
      return `<tr><th>${name}</th><td>${f.time.toFixed(1)}</td><td>${Math.round(f.damage)}</td><td>${f.kills}</td><td>${Math.round(f.saved)}</td></tr>`;
    });
    return `<section class="card tactics"><h3>战术评级 · ${rank}</h3>
      <p>用时 ${seconds.toFixed(1)} 秒 · 切阵 ${switches} 次<br>按推荐阵形作战的时间占比 ${score}%</p>
      <table><thead><tr><th>阵形</th><th>秒</th><th>伤害</th><th>击杀</th><th>减免</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  }
  function settle(win) {
    const s=state(), run=s.run;
    if (!run || win===run.failed) return;
    const st=stageAt(run.id), silver=win?run.earned:refund(run);
    const lvBefore=s.level||1;
    const beforeStage=s.stage;
    const firstClear=win&&!s.cleared[st.id];
    const front=firstClear&&run.id===beforeStage;
    const gains=win?XY.State.reward(st):[];
    const leveled=(s.level||1)>lvBefore;
    s.silver+=silver;
    const complete=XY.STAGES.every(x=>s.cleared[x.id]);
    // 仅主线前沿首通且开启「自动续关」时直接进入下一难；重游旧关不自动续行。
    const next=firstClear&&!complete?stageAt(s.stage):null;
    if (front && next && settings().autoNext && XY.State.canChallenge(next.id) && !s.cleared[next.id]) {
      s.run={kind:'main', id:next.id, formation:settings().formation, point:null, failed:false, freeUsed:false};
      const saved=XY.State.save();
      XY.Native.keepAwake(true);
      play();
      toast(`${number(st)} 已渡${leveled?' · 升至 Lv.'+s.level:''} · 自动前往 ${number(next)} ${next.name}`+(saved?'':' · 存档失败'));
      return;
    }
    // 清除本场和所有收益在同一次存档中提交。
    s.run=null;
    const saved=XY.State.save();
    const lvNow=XY.State.expInfo?XY.State.expInfo():null;
    const lvLine=lvNow?'Lv.'+lvNow.level+(leveled?' · 升级！':'')+(lvNow.maxed?' · 已满级':' · 经验 '+lvNow.exp+'/'+lvNow.need):'Lv.'+(s.level||1);
    const body=scene(st,`<strong>${win?'已渡':'已撤回'} · ${st.name}</strong>`)+center(win?(complete?'九九归真':'照妖路上又一程'):'整备后再战',saved?'进度已保存到本机':'写入失败，请检查存储空间')+
      tactics(run.stats)+row(win?'本场银两':'返还银两','+'+silver)+gains.map((g,i)=>row('收获 '+(i+1),g)).join('')+row('等级',lvLine)+row('现有银两',s.silver)+
      (next?row('下一难',next.name):'')+(win?`<div class="settle-links">${btn('back','回营地')}${btn('map','自选关卡',false,false,'map')}</div>`:btn('back','回营地'));
    page(`${number(st)} · ${win?'已渡':'回营'}`,body,btn('bag','查看装备')+btn('next',next?'前往下一难':'再次挑战',true,false,next?'march':'retry'),{
      bag:()=>bag(home),map:()=>atlas(next?next.id:st.id),next:()=>scout(next||st,home)
    });
    if (leveled) toast('等级提升 · Lv.'+s.level);
  }
  return {home,toast,checkpoint,end,mode(auto){settings().auto=auto;XY.Settings.save();},back(){if(!goBack)return false;goBack();return true;},
    page,enter,btn,row,card,img,scene,center,cn,number,crew,tabs,startDungeon,play,profile,skills};
})();
