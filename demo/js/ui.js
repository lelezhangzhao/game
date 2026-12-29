XY.UI = (() => {
  const screen = document.getElementById('screen');
  const state = XY.State.get;
  const settings = () => XY.Settings.get();
  const stageAt = id => XY.STAGES[id - 1];
  const formations = ['锋矢','雁行','龟甲','锥形'];
  const SITE_URL = 'https://makefuturable.xyz/xiyou-dl/';
  const PRIVACY_URL = 'https://makefuturable.xyz/xiyou/privacy.html';
  const BRAND_LOG = [
    { v: '0.4.40', log: '定向仙丹阁' },
    { v: '0.4.39', log: '护法突围3D' },
    { v: '0.4.38', log: '装备套装3D' },
    { v: '0.4.36', log: '令符三套' },
    { v: '0.4.35', log: '护法刀轮' },
    { v: '0.4.34', log: '技能令符' },
    { v: '0.4.33', log: '护法百式' },
    { v: '0.4.32', log: '界面排版修复' },
    { v: '0.4.31', log: '自动续关与选关重玩' },
    { v: '0.4.30', log: '品牌徽章与元页改进' },
    { v: '0.4.29', log: '护法圈与怪圈一致' },
    { v: '0.4.28', log: '全界面图字化' }
  ];
  const digits = '零一二三四五六七八九';
  const cn = n => n < 10 ? digits[n] : (n >= 20 ? digits[Math.floor(n/10)] : '') + '十' + (digits[n%10] && n%10 ? digits[n%10] : '');
  const number = st => `第${cn(st.id)}难`;
  const row = (k,v) => `<div class="row"><span>${XY.Glyph.render(k)}</span><b>${typeof v === 'string' && !v.includes('<') ? XY.Glyph.render(v) : v}</b></div>`;
  const card = (title,body,raw=false) => `<section class="card"><h3>${XY.Glyph.render(title)}</h3><p${raw?'':' data-gx-keep'}>${body}</p></section>`;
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
    if (/^toggle:(dynamicMusic|bossIntro|lowPerf)$/.test(action) || action === 'resetAudio') return 'sound';
    const t = /^toggle:(auto|music|sound|vibrate)$/.exec(action);
    if (t) return t[1] === 'music' ? 'sound' : t[1];
    return '';
  };
  const btn = (action,text,primary=false,disabled=false,icon,aria='') => {
    const ic = icon === undefined ? actionIcon(action) : icon;
    const cls = [primary ? 'primary' : '', ic ? 'has-ico' : ''].filter(Boolean).join(' ');
    const lbl = XY.Glyph.render(text);
    return `<button data-do="${action}"${cls ? ` class="${cls}"` : ''}${aria ? ` aria-label="${aria}"` : ''} ${disabled?'disabled':''}>${ic ? btnIco(ic) + `<span class="btn-tx">${lbl}</span>` : lbl}</button>`;
  };
  const FORM_ICON = { 锋矢:'arrow', 雁行:'wing', 龟甲:'shell', 锥形:'cone' };
  const img = (id, skin) => {
    const sk = skin !== undefined ? skin : (XY.Fashion && XY.Fashion.skinFor ? XY.Fashion.skinFor(state(), id) : null);
    return `<img class="portrait" src="${XY.portrait(id, sk)}" alt="">`;
  };
  const bg = st => `assets/bg/s${(st.id-1)%9+1}.webp`;
  const scene = (st,badge) => `<div class="vista" style="background-image:url(${bg(st)})">${badge}</div>`;
  const center = (name,desc) => `<div class="center"><h2>${XY.Glyph.render(name)}</h2><p data-gx-keep>${desc}</p></div>`;
  const seal = html => String(html).replace(/<span class="seal">([^<]*)<\/span>/, (m,t) => `<span class="seal">${XY.Glyph.render(t)}</span>`);
  const TAB_ITEMS = [['home','西行','行','west'],['inn','客栈','栈','inn'],['dungeon','历练','历','trial'],['world','万象','象','world'],['profile','我的','我','profile']];
  const HUB_ITEMS = [['map','取经图','图','map'],['bag','装备','装','bag'],['team','队伍','队','team']];
  const hubIco = (icon, glyph) => (XY.Icon && XY.Icon.html) ? XY.Icon.html(icon, glyph, 'hub-ico') : `<i class="ico3d hub-ico ico3d-fb-on"><b class="ico3d-fb">${XY.Glyph ? XY.Glyph.render(glyph || '') : (glyph || '')}</b></i>`;
  const plaque = ([action, text, glyph, icon]) => `<button class="hub-plaque" data-do="${action}" aria-label="${text}">${hubIco(icon, glyph)}<span class="hub-tx">${XY.Glyph.render(text)}</span></button>`;
  function tabs(active) {
    let dot = false;
    try { dot = !!(XY.Meta && XY.Meta.hasRedDot && XY.Meta.hasRedDot(state(), Date.now())); } catch {}
    const ico = (icon, glyph) => (XY.Icon && XY.Icon.html) ? XY.Icon.html(icon, glyph) : `<i>${XY.Glyph ? XY.Glyph.render(glyph || '') : (glyph || '')}</i>`;
    return `<nav class="tabbar" aria-label="主导航">` + TAB_ITEMS.map(([id,name,glyph,icon]) =>
      `<button data-do="tab:${id}" class="${active===id?'on':''}" aria-pressed="${active===id}">${ico(icon, glyph)}<span>${XY.Glyph.render(name)}</span>${id==='inn'&&dot?'<em></em>':''}</button>`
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
    XY.Tiangong?.leave();
    goBack = back;
    screen.onclick = null;
    screen.oninput = null;
    XY.Music?.duck?.(back === home && type === 'camp');
    screen.className = type;
    screen.replaceChildren();
    screen.scrollTop = 0;
  }
  function page(title,body,footer,actions,back=home,type='story',right='<span class="seal">西行</span>',tab=null,brand=false,headerBack='') {
    enter(type,back);
    const head = brand
      ? `<h2 class="mast-brand" data-gx-keep><button type="button" class="mast-logo" data-do="about" aria-label="一路向西 · 打开"><img class="mast-logo-img" src="assets/brand/logo.webp" alt="一路向西" width="40" height="40" draggable="false" onerror="this.parentNode.classList.add('is-fallback');this.remove()"><span class="sr-only" aria-hidden="true">一路向西</span></button></h2>`
      : `<h2>${XY.Glyph.render(title)}</h2>`;
    screen.innerHTML = `<header class="mast">${headerBack ? `<div class="mast-lead">${headerBack}${head}</div>` : head}${seal(right)}</header>` +
      (type === 'story' ? `<div class="panel">${body}</div>` : body) +
      (footer ? `<div class="actions">${footer}</div>` : '') +
      (tab ? tabs(tab) : '');
    if (XY.Cloud?.eligible?.()) XY.Tiangong?.notify();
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
  function openExternal(url) {
    let w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) { try { w.opener = null; } catch (e) {} return true; }
    toast('请用浏览器访问：' + url);
    return false;
  }
  function about() {
    const version = XY.VERSION || '0.4.0';
    const log = BRAND_LOG.map(x => `<li data-gx-keep><b>v${x.v}</b> · ${x.log}</li>`).join('');
    const body = `<div class="panel brand-panel"><section id="brand-sheet" class="brand-sheet" role="region" aria-label="一路向西">` +
      `<div class="brand-hero"><img class="brand-hero-img" src="assets/brand/logo.webp" alt="一路向西" width="176" height="176" draggable="false">` +
      `<p class="brand-motto">${XY.Glyph.render('八十一难 · 一路向西')}</p>` +
      `<p class="brand-ver" data-gx-keep>v${version} · 单机离线可玩</p></div>` +
      `<details class="fold" open><summary>${XY.Glyph.render('更新记录')}</summary><ul class="brand-log">${log}</ul></details>` +
      `<div class="brand-links">${btn('site', '下载与公告')}${btn('privacy', '信息保护')}</div>` +
      `<p class="brand-foot" data-gx-keep>制作 makefuturable.xyz · 反馈 feedback@makefuturable.xyz · © 2026 一路向西</p>` +
      `</section></div>`;
    page('一路向西', body, btn('close', '收起', true), {
      about: about, close: home,
      site: () => openExternal(SITE_URL), privacy: () => openExternal(PRIVACY_URL)
    }, home, 'camp', '<span class="seal">西行</span>', 'home', true);
  }
  function crew(selected) {
    return '<div class="crew">'+XY.HERO_ORDER.map(id => {
      const has = state().heroes.includes(id), h = XY.HEROES[id];
      return `<button class="unit${has?'':' absent'}" data-do="hero:${id}" aria-pressed="${selected===id}">${img(id)}${XY.Glyph.render(h.name)}</button>`;
    }).join('')+'</div>';
  }
  function home() {
    const s = state();
    if (s.run) return recovery();
    XY.Music?.scene('camp');
    const st = stageAt(s.stage);
    const count = XY.STAGES.filter(x => s.cleared[x.id]).length;
    const lv = XY.State.expInfo ? XY.State.expInfo() : null;
    const lvHTML = lv ? `<div class="lv-row"><span class="lv-tag">Lv.${lv.level}</span><div class="progress lv-bar"><i style="width:${Math.round(lv.pct*100)}%"></i></div><small>${XY.Glyph.render(lv.maxed ? '已满级' : lv.exp + ' / ' + lv.need)}</small></div>` : '';
    const body = `<div class="camp-art" style="background-position:${positions[(st.id-1)%9][0]}% center"><span class="ribbon">${XY.Glyph.render(`卷${cn(st.volume)} · ${st.volumeName}`)}</span>${btn('goMarket','商城',false,false,'exchange','商城')}</div>
      <section class="camp-body"><div><h1>${XY.Glyph.render(`${number(st)}　${st.name}`)}</h1>
      <p>${XY.Glyph.render(count===81?'九九归真 · 可重游旧地':(count ? cn(count)+'难已渡' : '一人上路')+'　/　下一站 · '+st.boss)}</p>${lvHTML}</div>
      ${crew()}${btn('prepare','整备出发',true)}</section>
      <nav class="hub hub3" aria-label="营地功能">${HUB_ITEMS.map(plaque).join('')}</nav>`;
    page('一路向西',body,'',{
      goMarket:()=>XY.MetaUI.market(home),prepare:()=>scout(st,home),map:()=>atlas(st.id),bag:()=>bag(home),team:()=>team('tang',false),hero:team,about:about
    },null,'camp','<span class="seal">西行</span>','home',true);
  }
  const positions = [[9,31],[21,54],[32,30],[48,34],[60,56],[69,29],[48,74],[79,66],[93,50]];
  function atlas(id) {
    XY.Music?.scene('atlas');
    const st = stageAt(id), vol = st.volume, start = (vol-1)*9;
    const nodes = XY.STAGES.slice(start,start+9).map((item,i) => {
      const [x,y] = positions[i];
      return `<button data-do="select:${item.id}" class="pin ${XY.State.canChallenge(item.id)?'free':''} ${item===st?'chosen':''}" style="left:${x}%;top:${y}%"><i>${XY.Glyph.render(cn(i+1))}</i><span>${XY.Glyph.render(`${state().cleared[item.id]?'已渡 · ':''}${item.name}`)}</span></button>`;
    }).join('');
    const ready = XY.State.canChallenge(id);
    const missing = st.need && !state().keys.includes(st.need);
    const source = missing && XY.STAGES.find(x=>x.key === st.need);
    const lock = missing ? `先取${st.need}` : start && !state().cleared[start] ? '请先完成上卷' : st.trial ? '须渡本卷前八难' : '请先通过上一难';
    const body = `<div class="chart"><div class="land">${nodes}</div></div>
      <div class="place" style="--elem:${(XY.ELEM_COLOR||{})[st.elem] || '#855928'}"><h2>${XY.Glyph.render(`${st.name}　/　${ready ? (state().cleared[id]?'已渡 · 可重游':'可挑战') : lock}`)}</h2>
      ${row(st.environment?'险境':'妖王',st.boss+' · '+st.elem)}${row(source?'异宝所在':'掉落',source ? source.name : st.reward)}</div>`;
    const nav = `<div class="chapters">${btn('prev','',false,vol===1,'back','上一卷')}<select aria-label="选择卷章">${XY.VOLUMES.map((name,i)=>`<option value="${i*9+1}" ${i+1===vol?'selected':''}>卷${cn(i+1)} · ${name}</option>`).join('')}</select>${btn('next','',false,vol===9,'next','下一卷')}</div>`;
    page('取经图',body,btn('back','回营地')+btn('go',ready?(state().cleared[id]?'重温此难':'查看敌情'):source?'前往取宝':'未解锁',true,!ready&&!source),{
      select:n=>atlas(+n), prev:()=>atlas(start-8),next:()=>atlas(start+10),
      go:()=>ready?scout(st,()=>atlas(id),'farm'):source?atlas(source.id):null
    },home,'atlas',nav);
    screen.querySelector('select').onchange = e => atlas(+e.target.value);
    const chart = screen.querySelector('.chart');
    chart.scrollLeft = chart.scrollWidth * positions[id-start-1][0]/100 - chart.clientWidth/2;
  }
  function powerCard(st) {
    const {current:a, recommended:b, difficulty, ratio, gaps} = XY.Battle.stagePower(st,settings().formation);
    const quality = q => q == null ? '未穿戴' : XY.QUALITY[Math.round(q)].name;
    const metric = (label,key) => `${label} ${Math.round(a[key])} / ${Math.round(b[key])}`;
    const lines = [
      `当前 / 推荐（锋矢） · ${b.heroes.length}人基准`,
      `等级 ${a.level} / ${b.level}　均品 ${quality(a.quality)} / ${quality(b.quality)}`,
      `已穿 ${a.count}件　平均强化 +${a.enhance.toFixed(1)} / +${b.enhance}`,
      metric('秒伤','dps')+'　'+metric('秒回含盾','hps'),
      metric('有效生命','ehp'), ...gaps, '仅供估算，不限制挑战'
    ];
    return card(`本关战力 ${a.power} / ${b.power} · ${difficulty} ${Math.round(ratio*100)}%`,
      lines.map(line=>XY.Glyph.render(line)).join('<br>'),true);
  }
  function scout(st,back,mode='main') {
    XY.Music?.scene('prep');
    const again = () => scout(st,back,mode);
    if (XY.Meta && XY.Meta.seeStage && XY.Meta.seeStage(state(), st.id)) XY.State.save();
    const body = scene(st,img(st.id))+center(st.boss,`${number(st)}　/　${st.elem}　/　${st.note}`)+
      powerCard(st)+card(st.id===7?'辨真身':'应对之策',XY.Battle.hint(st))+
      (st.need ? card('破法异宝',st.need+' · 已携带') : '')+
      (st.environment ? '' : row('三段妖潮',XY.Battle.counts(st, state().heroes.length).join(' → ')+' → 妖王'))+
      `<div class="crew" aria-label="出战阵形">${formations.map(name=>`<button class="has-ico" data-do="form:${name}" aria-pressed="${settings().formation===name}">${btnIco(FORM_ICON[name])}<span class="btn-tx">${XY.Glyph.render(name)}</span></button>`).join('')}</div>`+
      card(settings().formation+' · 战中可切换',{
        锋矢:'攻+20% · 减伤20%',
        雁行:'范围+40% · 横扫',
        龟甲:'减伤40% · 攻-20%',
        锥形:'集火+50% · 防后排'
      }[settings().formation])+row('通关所得',st.reward)+btn('back','返回');
    page(`${st.name} · 战前`,body,btn('bag','更换装备')+btn('enter','进入'+st.name,true),{
      form:name=>{
        const top=screen.querySelector('.panel').scrollTop;
        settings().formation=name; XY.Settings.save(); again();
        screen.querySelector('.panel').scrollTop=top;
        screen.querySelector('.crew + .card').scrollIntoView({block:'nearest'});
      },
      bag:()=>bag(again),enter:()=>start(st,mode)
    },back);
  }
  function team(id,preview=true) {
    if (preview) XY.Music?.scene('hero'+(XY.HERO_ORDER.indexOf(id)+1));
    else XY.Music?.scene('team');
    const h=XY.HEROES[id], active=state().heroes.includes(id), stats=XY.State.heroStats(id);
    const lv = XY.State.expInfo ? XY.State.expInfo() : { level:1, exp:0, need:1, pct:0, maxed:false, mult:1 };
    const bonus = Math.round((lv.mult - 1) * 100);
    const summary = `<div class="team-view" style="--elem:${(XY.ELEM_COLOR||{})[h.elem] || '#855928'}">${img(id)}<div><h2>${XY.Glyph.render(h.name + ' · ' + h.elem)}</h2><p>${XY.Glyph.render(h.role)}</p></div></div>`;
    const details = active ? row('生命 / 防御',stats.hp+' / '+stats.def)+row('攻击 / 法力',stats.atk+' / '+stats.magic)+row('暴击 / 暴伤',Math.round(stats.crit)+'% / '+Math.round(stats.critDmg)+'%')+row('攻速 / 治疗',Math.round(stats.spd)+'% / '+Math.round(stats.heal)+'%') : row('入队条件','通过第'+cn(h.unlockAt)+'难');
    const lvBlock = `<div class="lv-row"><span class="lv-tag">Lv.${lv.level}</span><div class="progress lv-bar"><i style="width:${Math.round(lv.pct*100)}%"></i></div><small>${XY.Glyph.render(lv.maxed ? '已满级' : lv.exp + ' / ' + lv.need)}</small></div>`;
    const nextBreak = (XY.LEVEL.breaks || []).find(b => b > lv.level);
    const lvInfo = row('等级 / 经验','Lv.'+lv.level+(lv.maxed?' · 已满级':' · '+lv.exp+'/'+lv.need))+lvBlock+row('等级加成','生命 / 攻击 / 防御 +'+bonus+'%'+(nextBreak ? '（Lv.'+nextBreak+' 突破再 +'+Math.round((XY.LEVEL.breakStep||0)*100)+'%）' : ''));
    const skillCard = sk => {
      const note = id === 'tang' && sk === h.ult ? '<br>单人出战：护法圈化为佛光圈 ×2.5，持续 5 秒' : '';
      const name = sk === h.third ? h.third.name : sk.name;
      return `<section class="card skill-card"><h3>${XY.Glyph.render(name)}<span class="skill-cd">${sk.cd}s</span>${sk.mult ? `<em class="skill-mult">×${sk.mult}</em>` : ''}</h3><p class="skill-brief" data-gx-keep>${sk.brief}</p><details class="fold"><summary>${XY.Glyph.render('细则')}</summary><p data-gx-keep>${sk.desc}${note}</p></details></section>`;
    };
    page('西行队伍',summary+details+lvInfo+crew(id)+skillCard(h.skill)+skillCard(h.third)+skillCard(h.ult)+
      row('全队战力',XY.State.teamPower())+row('携带异宝',XY.STAGES.filter(st=>st.key && state().keys.includes(st.key)).map(st=>st.key).join('、')||'尚未获得'),btn('back','回营地')+btn('bag','查看装备',true),{hero:team,bag:()=>bag(()=>team(id,preview),id)});
  }
  function bag(back,heroId) { XY.Music?.scene('bag'); enter('gear',back); XY.Bag.open(back,heroId); }
  function profile() {
    XY.Music?.scene('profile');
    const prefs = settings(), s = state(), m = s.meta || {};
    const toggle = (k,on='开',off='关') => btn('toggle:'+k,prefs[k]?on:off);
    const volumes = [['masterVolume','总音量'],['musicVolume','音乐音量'],['battleVolume','战斗音量'],['ambientVolume','环境音量'],['uiVolume','界面音量']];
    const sliders = volumes.map(([k,label])=>row(label,`<span class="volume"><input type="range" min="0" max="100" data-volume="${k}" aria-label="${label}" value="${prefs[k]??100}"><output>${prefs[k]??100}</output></span>`)).join('');
    const SKIN_THEMES=[['ink','立体原版'],['dunhuang','敦煌金身'],['glaze','琉璃珐琅']];
    const themeRow=prefs=>SKIN_THEMES.map(([k,n])=>{const on=prefs.skillTheme===k;return '<button class="sk-theme'+(on?' is-on':'')+'" data-do="theme:'+k+'" aria-pressed="'+on+'"><img class="sk-theme-thumb" src="assets/skills'+(k==='ink'?'':'-'+k)+'/ganlu.webp" alt="" draggable="false">'+XY.Glyph.render(n)+'</button>'}).join('');
    const version = XY.VERSION || '0.4.0';
    const met = XY.Meta ? '<br>' + XY.Glyph.render(`功德 ${m.merit||0}　·　灵蕴 ${m.essence||0}　·　寻宝令 ${m.tickets||0}　·　限定券 ${m.limitedTickets||0}`) : '';
    const glam = XY.Fashion ? '<br>' + XY.Glyph.render(`风华值 ${XY.Fashion.glamour(s)}`) : '';
    const lv = XY.State.expInfo ? XY.State.expInfo() : null;
    const lvText = lv ? XY.Glyph.render(`　·　等级 Lv.${lv.level}${lv.maxed ? '（已满级）' : '（经验 '+lv.exp+'/'+lv.need+'）'}`) : '';
    page('我的 · 行者',card('西行手记',XY.Glyph.render(`已渡 ${Object.keys(s.cleared).length} 难　·　战力 ${XY.State.teamPower()}`)+lvText+'<br>'+XY.Glyph.render(`银两 ${s.silver}　·　香火 ${s.incense}`)+met+glam,true)+
      row('技能与阵形',toggle('auto','自动','手动'))+row('技能风格',themeRow(prefs))+row('音乐',toggle('music'))+row('音效',toggle('sound'))+row(' 振动',navigator.vibrate?toggle('vibrate'):'设备不支持')+
      sliders+row('动态音乐',toggle('dynamicMusic'))+row('首领前奏',toggle('bossIntro'))+row('低性能模式',toggle('lowPerf'))+row('分轨设置',btn('resetAudio','恢复默认'))+
      (XY.Cloud?.eligible?.() ? '<div data-gx-keep>'+row('天工坊',btn('seg:tiangong','开发对话　›'))+'</div>' : '')+
      row('云端与存档',btn('cloud','存档 · 同步　›'))+row('问题反馈',btn('feedback','发送邮件　›'))+row('版本 '+version,btn('copy','复制诊断信息')),
      btn('back','返回营地'),{
        resetAudio:()=>{XY.Settings.resetAudio(); refresh();},
        toggle:k=>{prefs[k]=!prefs[k]; XY.Settings.save(); refresh();},
        theme:t=>{if(!(XY.SkillIcon&&XY.SkillIcon.setTheme)){toast('技能风格暂不可用');return;}if(!['ink','dunhuang','glaze'].includes(t))t='ink';prefs.skillTheme=t;XY.Settings.save();XY.SkillIcon.setTheme(t);profile();},
        seg:key=>{if(key==='tiangong') XY.Tiangong.open();},
        cloud:()=>{enter('sync',profile);XY.Cloud.open(profile);},
        feedback:()=>location.href='mailto:feedback@makefuturable.xyz?subject='+encodeURIComponent('一路向西 · 反馈'),
        copy:async()=>{try {await navigator.clipboard.writeText(`一路向西 ${version} · 第${s.stage}难 · ${innerWidth}×${innerHeight} · ${navigator.userAgent} · ${XY.Cloud.status()} · ${XY.LAST_ERROR||''}`);toast('诊断信息已复制');}catch{toast('无法访问剪贴板');}}
      },home,'story','<span class="seal">我的</span>','profile');
    function refresh() {
      const top = screen.querySelector('.panel')?.scrollTop;
      profile();
      if (top) screen.querySelector('.panel').scrollTop = top;
    }
    screen.oninput = e => {
      const input=e.target, k=input.dataset.volume;
      if (!volumes.some(([id])=>id===k)) return;
      prefs[k]=input.valueAsNumber;
      input.nextElementSibling.value=input.value;
      XY.Settings.save();
    };
    const cardEl = screen.querySelector('.card p');
    if (cardEl && XY.Cloud) {
      const st = document.createElement('span');
      st.setAttribute('data-gx-keep', '');
      st.textContent = XY.Cloud.status();
      cardEl.append(document.createElement('br'), st);
    }
  }
  function start(st, mode = 'main') {
    if (!XY.State.canChallenge(st.id) || state().run) return home();
    state().run = { kind:'main', id:st.id, formation:settings().formation, point:null, failed:false, freeUsed:false };
    if (mode === 'farm') state().run.mode = 'farm';
    play();
    if (st.id === 1 && !state().cleared[1]) XY.Music?.cue?.('start');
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
    XY.Music?.cue?.('lose');
  }
  const refund = run => Math.floor(run.earned * XY.BALANCE.econ.failBack);
  function recovery() {
    const s=state(), run=s.run;
    if (run && run.kind === 'dungeon') return recoveryDungeon(s, run);
    XY.Music?.scene('recovery');
    const st=stageAt(run.id), failed=run.failed;
    const free = !!(failed && (run.kind || 'main') === 'main' && run.id <= 5 && !run.freeUsed);
    const refundPct = Math.round(XY.BALANCE.econ.failBack * 100);
    const body = scene(st,`<strong>${XY.Glyph.render(failed?'自动西行中断':'上次离开的位置')}</strong>`)+center(st.name+' · 第'+cn(run.point?.wave||1)+'段',failed?(free?'败 · 免费续行':'败 · 香火续行'):'从本段继续')+
      (failed ? row('本场已获',run.earned+' 两')+row('回营返还 '+refundPct+'%',refund(run)+' 两')+row(free?'新手护持':'剩余香火',free?'本难首次失败 · 免香火':s.incense+' 份')+card(free?'新手护持 · 免香火':'消耗一份香火',free?'前五难首次失败可直接续行本段，不消耗香火，保留之前的收益。':'全队恢复半血重新挑战本段，保留之前的收益。') : row('本地检查点',number(st))+row('出战阵型',run.formation)+card('保存的只有进度','放弃本场不消耗香火，也不会结算收益。'));
    page(failed?'全队倒下':'继续取经',body,btn('leave',failed?'结算回营':'放弃本场')+btn('play',failed?(free?'免费续行':'香火复活'):'继续前行',true,failed&&!free&&!s.incense,failed?'revive':'march'),{
      leave:()=>{
        if(failed) return settle(false);
        page('放弃本场？',card(st.name,'放弃后会清除本场检查点，已通关的进度不受影响。'),btn('back','保留进度')+btn('discard','放弃并回营',true),{discard:()=>{s.run=null;XY.State.save();home();}},recovery);
        XY.Music?.duck?.(true);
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
        if (failed) XY.Music?.cue?.('revive');
      }
    },null);
  }
  function recoveryDungeon(s, run) {
    const def = XY.Dungeon && XY.Dungeon.get(run.dungeon);
    const name = def ? def.name : '副本';
    const idx = XY.Dungeon && XY.Dungeon.tierIndex ? XY.Dungeon.tierIndex(run.diff) : -1;
    const tier = def && idx >= 0 ? def.diffs[idx] : null;
    const failed = run.failed;
    XY.Music?.scene(failed ? 'dungeonFail' : 'recovery');
    const leave = () => { s.run = null; XY.State.save(); if (XY.MetaUI && XY.MetaUI.dungeonTab) XY.MetaUI.dungeonTab(); else if (XY.MetaUI) XY.MetaUI.tab('dungeon'); else home(); };
    const title = name + (tier ? ' · 第' + (idx + 1) + '档 · Lv.' + tier.lv : (def && def.diffs[run.diff] ? ' · ' + def.diffs[run.diff].name : ''));
    const body = center(title, failed ? '副本挑战失败，不扣次数。' : '从上一段继续，不重复计次。') +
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
      return `<tr><th>${XY.Glyph.render(name)}</th><td>${f.time.toFixed(1)}</td><td>${Math.round(f.damage)}</td><td>${f.kills}</td><td>${Math.round(f.saved)}</td></tr>`;
    });
    return `<section class="card tactics"><h3>${XY.Glyph.render(`战术评级 · ${rank}`)}</h3>
      <p>${XY.Glyph.mix([`用时 ${seconds.toFixed(1)} 秒 · 切阵 ${switches} 次`, { raw: '<br>' }, `按推荐阵形作战的时间占比 ${score}%`])}</p>
      <table><thead><tr><th>${XY.Glyph.render('阵形')}</th><th>${XY.Glyph.render('秒')}</th><th>${XY.Glyph.render('伤害')}</th><th>${XY.Glyph.render('击杀')}</th><th>${XY.Glyph.render('减免')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  }
  function settle(win) {
    const s=state(), run=s.run;
    if (!run || win===run.failed) return;
    const mode=run.mode==='farm'?'farm':'main';
    const st=stageAt(run.id), silver=win?run.earned:refund(run);
    const lvBefore=s.level||1;
    const first=win&&!s.cleared[st.id], finale=first&&st.id===81&&mode==='main';
    const recruit=first&&st.unlock&&!s.heroes.includes(st.unlock);
    const gains=win?XY.State.reward(st):[];
    const leveled=(s.level||1)>lvBefore;
    const unlocked=first&&Object.values(XY.Meta?.FEATURES||{}).includes(st.id);
    const cue=!win?'settleFail':st.id===81?'finaleShort':recruit?'recruit'+st.id:unlocked?'unlock':leveled?'level':'win';
    s.silver+=silver;
    const complete=XY.STAGES.every(x=>s.cleared[x.id]);
    // 选关/重玩模式（farm）：通关后始终自动重打同一关，直到失败或手动撤退。
    if (win && mode === 'farm') {
      s.run={kind:'main', id:st.id, formation:settings().formation, point:null, failed:false, freeUsed:false, mode:'farm'};
      const saved=XY.State.save();
      XY.Native.keepAwake(true);
      play();
      XY.Music?.cue?.(cue);
      toast(`${number(st)} 已渡${leveled?' · 升至 Lv.'+s.level:''} · 自动重打 ${number(st)} ${st.name}`+(saved?'':' · 存档失败'));
      return;
    }
    // 主线模式（main）：下一难可挑战时自动续关，直到失败、81 全通或下一关不可挑战。
    if (win && st.id < 81 && XY.State.canChallenge(st.id + 1)) {
      const next=stageAt(st.id + 1);
      s.run={kind:'main', id:next.id, formation:settings().formation, point:null, failed:false, freeUsed:false};
      const saved=XY.State.save();
      XY.Native.keepAwake(true);
      play();
      XY.Music?.cue?.(cue);
      toast(`${number(st)} 已渡${leveled?' · 升至 Lv.'+s.level:''} · 自动前往 ${number(next)} ${next.name}`+(saved?'':' · 存档失败'));
      return;
    }
    // 清除本场和所有收益在同一次存档中提交。
    s.run=null;
    const saved=XY.State.save();
    const lvNow=XY.State.expInfo?XY.State.expInfo():null;
    const lvLine=lvNow?'Lv.'+lvNow.level+(leveled?' · 升级！':'')+(lvNow.maxed?' · 已满级':' · 经验 '+lvNow.exp+'/'+lvNow.need):'Lv.'+(s.level||1);
    const gainsHTML=gains.length?`<div class="settle-gains">${gains.map((g,i)=>row('收获 '+(i+1),g)).join('')}</div>`:'';
    const next=(win && mode==='main' && st.id < 81)?stageAt(st.id + 1):null;
    const body=scene(st,`<strong>${XY.Glyph.render(`${win?'已渡':'已撤回'} · ${st.name}`)}</strong>`)+center(win?(complete?'九九归真':'照妖路上又一程'):'整备后再战',saved?'进度已保存到本机':'写入失败，请检查存储空间')+
      (finale?btn('skipFinale','跳过终章'):'')+tactics(run.stats)+row(win?'本场银两':'返还银两','+'+silver)+gainsHTML+row('等级',lvLine)+row('现有银两',s.silver)+
      (win?`<div class="settle-links">${btn('back','回营地')}${btn('map','自选关卡',false,false,'map')}</div>`:btn('back','回营地'));
    if (finale) XY.Music?.scene('finale');
    else {
      XY.Music?.scene(win ? 'settleWin' : 'settleFail');
      XY.Music?.cue?.(cue);
    }
    page(`${number(st)} · ${win?'已渡':'回营'}`,body,btn('bag','查看装备')+btn('next','再次挑战',true,false,'retry'),{
      skipFinale:()=>{XY.Music?.scene('settleWin');screen.querySelector('[data-do="skipFinale"]')?.remove();},
      bag:()=>bag(home),map:()=>atlas(next?next.id:st.id),next:()=>scout(st,home,mode)
    });
    if (leveled) toast('等级提升 · Lv.'+s.level);
  }
  return {home,toast,checkpoint,end,mode(auto){settings().auto=auto;XY.Settings.save();},back(){if(!goBack)return false;goBack();return true;},
    navInfo(){
      const tab = screen.querySelector('.tabbar .on')?.dataset.do.split(':')[1];
      return {tab, segment:screen.querySelector('#tiangong') ? 'tiangong' : null, depth:tab ? 0 : 1};
    },
    page,enter,btn,row,card,img,scene,center,cn,number,crew,tabs,startDungeon,play,profile};
})();
