/* 三段遭遇。所有计时均用战斗秒，只有段首快照写入存档。 */
XY.Battle = (function () {
  'use strict';
  const formations = {
    锋矢: { atk: 1.08, taken: 1, color: '#ad4129', pos: [[13,52],[43,52],[26,21],[30,83]] },
    雁行: { atk: 1, taken: .88, color: '#a84029', pos: [[13,66],[41,48],[23,20],[31,84]] },
    龟甲: { atk: .83, taken: .72, color: '#217362', pos: [[15,51],[36,51],[25,21],[25,81]] },
    锥形: { atk: 1.2, taken: 1.15, color: '#855928', pos: [[14,28],[43,49],[14,74],[29,63]] }
  };
  const patterns = {
    6: '神风致盲，雁行避风', 7: '三道幻影 · 点脚下有影的真身', 8: '龙吟震退前排，龟甲抵挡',
    9: '每失去两成半血量便升起星盾', 16: '风墙击退前排', 18: '真火灼烧全队，治疗减半',
    23: '冰河冻结前排，治疗减半', 27: '后排中毒，治疗锐减', 33: '镜像复制师徒，先破幻身',
    36: '每三十秒收走一名队友', 42: '长鼻卷住后排，连续碾压', 45: '三魔共享生命，同时出手',
    51: '雾中难以命中，雁行避雾', 52: '浓雾遮蔽，命中降低六成', 61: '寒、暑、尘每十五秒轮换',
    63: '每十秒捣药回复 8% 生命', 72: '珠光无视防御，冲击全队', 80: '复制最强队友，镜像增强两成',
    81: '抢救落水经卷，逐段晒干、修补。点经卷加快进度，龟甲抵挡大浪。'
  };
  const counters = { 7:'显露真身', 9:'星盾失效', 16:'风墙已定', 18:'真火已灭', 23:'冰雾消散', 27:'毒伤反弹',
    33:'镜像崩解', 36:'反扣妖王', 42:'斩断缠绕', 45:'三魔分离', 52:'浓雾散尽', 61:'锁定寒气', 63:'转药为甘露', 72:'珠光被收', 80:'镜像反噬' };
  const tasks = ['打捞经卷','晒干湿经','修补残页'];
  const slots = ['原生','法宝','坐骑','宠物'];
  let s, root, raf, last;
  const $ = sel => root.querySelector(sel);
  const allies = () => s.team.filter(h => h.hp > 0);
  const enemies = () => s.foes.filter(e => e.hp > 0);
  const alive = u => u && u.hp > 0;
  const rate = u => u.hp / u.max;
  const boss = () => s.wave === 3 && !s.env;
  const sound = name => XY.Sound?.play(name);
  const keyed = stage => !!stage.counter && XY.State.get().keys.includes(stage.counter);
  function hint(stage) {
    const tip = patterns[stage.id] || '点敌集火，再点取消。重击倒数时切到龟甲减伤';
    return tip + (stage.need ? ` · ${stage.need}${keyed(stage) ? '可破' : '可克制'}` : '');
  }
  function stop() {
    cancelAnimationFrame(raf);
    if (root) root.removeEventListener('click', click);
    s = root = null;
  }
  function finish(win) {
    if (!s || s.over) return;
    s.over = true;
    cancelAnimationFrame(raf);
    sound(win ? 'kill' : 'death');
    XY.UI.end(win, s.earned);
  }
  function pause() {
    if (!s || s.over) return;
    cancelAnimationFrame(raf);
    s.paused = true;
    $('.bt-pause').hidden = false;
  }
  function start(stage, checkpoint, formation, auto) {
    stop();
    const st = XY.State.get(), cp = checkpoint || {}, ec = XY.BALANCE.econ;
    const gear = [XY.RELICS[st.relic], XY.MOUNTS[st.mount], XY.PETS[st.pet]];
    const team = XY.HERO_ORDER.filter(id => st.heroes.includes(id)).map((id,i) => {
      const cfg = XY.HEROES[id], stats = XY.State.heroStats(id);
      const saved = cp.revived ? null : cp.team?.[id];
      return { id, cfg, stats, max:stats.hp, hp:Math.min(stats.hp, saved?.hp ?? stats.hp), rage:saved?.rage || 0,
        skills:[cfg.skill, ...gear], cd:saved?.cd?.slice() || [0,0,0,0], uses:saved?.uses || 0, next:.3+i*.19, lock:0 };
    });
    s = { stage, id:stage.id, env:stage.id === 81, team, wave:cp.wave || 1, earned:cp.earned || 0,
      total:Math.round(ec.clearBase + stage.lv * ec.clearLv), form:cp.formation || (formations[formation] ? formation : '锋矢'),
      auto:auto !== false, speed:1, formCd:0, selected:null, counter:keyed(stage) };
    root = document.getElementById('screen');
    mount();
    root.addEventListener('click', click);
    begin();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function begin() {
    const { wave, id, stage } = s;
    // 妖王先出招，异宝蓄满后再破法。重刷同场取得的宝物时直接生效。
    s.breakAt = boss() && stage.need && keyed(stage) && id !== 45 ? ({9:60,36:32,61:31}[id] ?? 15) : 0;
    s.counter = keyed(stage) && !s.breakAt;
    const snapshot = {};
    s.team.forEach(h => {
      h.lock = 0;
      snapshot[h.id] = { hp:h.hp, rage:h.rage, cd:h.cd.slice(), uses:h.uses };
    });
    XY.UI.checkpoint({ stageId:id, wave, team:snapshot, earned:s.earned, formation:s.form });
    Object.assign(s, { t:0, delay:0, focus:null, boost:0, guard:0, haste:0, pierce:0, shield:0, turned:0, phase:1,
      copies:false, heavy:10, cycle:0, round:0, pulse:1, fog:0, status:'', statusUntil:0, event:0 });
    // 按剧情应有的阵容定标，不随实际穿戴上调，回刷时保留成长优势。
    const scale = XY.BALANCE.enemyScale;
    const dps = [0,39,50,66,435,665,780,560,940,1070][id] || 960 + (id-6)*43;
    const seconds = [0,65,100,155][wave] * (stage.trial || stage.trait ? 1.52 : 1) * (id === 52 && !s.counter && boss() ? .5 : 1);
    const hp = Math.round(dps * seconds * scale.hp);
    s.damage = (id <= 3 ? 14 + id*2 : [0,0,0,0,43,60][id] || 74 + (id-6)*2.25) * scale.atk;
    const split = boss() && id === 45 && s.counter;
    const names = s.env ? [tasks[wave-1]] : split ? ['青狮','白象','大鹏'] : boss() ? [stage.boss] :
      wave === 1 ? ['巡山小妖','拦路小妖'] : ['先锋','巡山精英','护卫'];
    s.foes = names.map((name,i) => {
      const max = Math.ceil(hp / names.length);
      return { name, hp:max, max, pos:names.length === 1 ? 1 : names.length === 2 ? i*2 : i, bleed:0, slow:0 };
    });
    s.main = s.foes[0];
    s.initial = s.foes.reduce((sum,e) => sum+e.max,0);
    s.nextAttack = 1.5;
    if (boss()) {
      sound('roar');
      if (id === 7 && !s.counter) illusions();
      if ((id === 33 || id === 80) && !s.counter) {
        const heroes = allies().sort((a,b) => XY.power(b.stats)-XY.power(a.stats));
        (id === 80 ? heroes.slice(0,1) : heroes).forEach((h,i) => {
          const max = Math.round(h.max*(id === 80 ? 1.2 : 1));
          s.foes.push({name:h.cfg.name+'幻身', portrait:h.id, hp:max, max, pos:[0,2,3,4][i], bleed:0, slow:0, clone:h});
        });
      }
    }
    $('.bt-title').textContent = `${stage.name}　${wave} / 3`;
    $('.bt-area').style.backgroundPosition = ['','30% 35%','50% 35%','70% 35%'][wave];
    drawFoes();
    report(s.env ? tasks[wave-1] : ['','山道伏兵 · 点敌人集火','精英拦路 · 怒满自动施放绝技',stage.boss+' · 重击前切龟甲'][wave]);
    render();
  }
  function illusions() {
    s.focus = null;
    s.copies = true;
    s.main.pos = Math.floor(Math.random()*3);
    s.foes = [0,1,2].map(pos => pos === s.main.pos ? s.main : {pos, fake:true, hp:1, max:1, name:'幻影'});
  }
  function reveal() {
    s.foes = [s.main];
    s.copies = false;
    s.main.pos = 1;
    s.focus = s.main;
    drawFoes();
    report('识破幻影 · 真身已锁定');
  }
  function report(text) { s.status = text; s.statusUntil = s.t+2.6; }
  function heal(amount) {
    allies().forEach(h => {
      h.hp = Math.min(h.max,h.hp+Math.round(h.max*amount));
      flash(h.node,'bt-heal');
    });
  }
  function hurt(h, damage, heavy=false, pure=false) {
    if (!alive(h)) return;
    const armor = 400+30*s.stage.lv, form = formations[s.form];
    const factor = pure ? 1 : armor/(armor+h.stats.def)*form.taken*(s.guard>0 ? .6 : 1)*
      (heavy && s.form === '龟甲' ? .24 : 1)*XY.elemRate(s.stage.elem,h.cfg.elem);
    h.hp = Math.max(0,h.hp-Math.max(1,Math.round(damage*factor)));
    h.rage = Math.min(100,h.rage+4);
    flash(h.node,'bt-hit');
    if (!h.hp) { if (s.selected === h) s.selected = null; report(h.cfg.name+'倒下了'); }
  }
  function target() {
    if (alive(s.focus)) return s.focus;
    const list = enemies();
    return list.find(e => e.clone) || list[0];
  }
  function strike(h,e,coef,magic=h.cfg.magic) {
    if (!alive(e) || e.fake) return;
    const { id, stage } = s;
    if (boss() && !s.counter && ((id === 52 || (id === 51 && s.form !== '雁行')) && Math.random()<.6)) return;
    if (s.fog>0 && s.form !== '雁行' && Math.random()<.45) return;
    const armor = 400+30*stage.lv;
    const def = (35+stage.lv*6)*XY.BALANCE.enemyScale.def*(magic ? .8 : 1)*(s.pierce>0 ? .7 : 1);
    const atk = h.stats.atk + (magic ? (h.stats.magic-60)*.8 : 0);
    const crit = Math.random()*100<h.stats.crit;
    let damage = atk*coef*armor/(armor+def)*XY.elemRate(h.cfg.elem,stage.elem)*(crit ? 1.65 : 1)*formations[s.form].atk;
    if (s.boost>0) damage *= 1.3;
    if (s.shield>0) damage *= .12;
    if (s.copies) damage *= .25;
    if (s.env && s.focus) damage *= 1.5;
    if (e.bleed>0 && h.id === 'sha' && coef === h.cfg.ult.coef) damage *= 1.6;
    if (s.shield>0 && h.id === 'bajie' && coef === h.cfg.ult.coef) damage *= 2;
    if (h.id === 'wukong' && coef === h.cfg.skill.coef && !boss() && rate(e)<.06) damage = e.hp;
    e.hp = Math.max(0,e.hp-Math.max(1,Math.round(damage)));
    if (!e.hp && s.focus === e) s.focus = null;
    flash(e.node,'bt-hit');
    sound(crit ? 'crit' : 'hit');
  }
  function cast(h,i) {
    const skill = h.skills[i];
    if (!skill || h.cd[i]>0 || h.lock>0 || !alive(h) || !target() || s.delay) return;
    if (skill.uses && h.uses>=skill.uses) return;
    h.cd[i] = skill.cd;
    if (skill.uses) h.uses++;
    const buff = (key,seconds) => { s[key] = Math.max(s[key],seconds); };
    const free = () => allies().forEach(u => u.lock=0);
    switch (skill.kind) {
      case 'heal': {
        const penalty = boss() && !s.counter ? ({18:.5,23:.5,27:.3}[s.id] || 1) : 1;
        heal(.22*(1+h.stats.heal/100)*penalty);
        break;
      }
      case 'strike': {
        const e = target();
        strike(h,e,skill.coef);
        if (skill.slow) e.slow = 3;
        break;
      }
      case 'aoe': enemies().forEach(e => { strike(h,e,skill.coef); e.bleed = 4; }); break;
      case 'dispel':
        s.shield = s.fog = 0;
        s.pierce = 8;
        if (s.copies) reveal();
        break;
      case 'charge': s.haste = 6; break;
      case 'fire': enemies().forEach(e => strike(h,e,3,true)); break;
      case 'fan':
        if (boss() && s.id===18) { s.counter=true; s.breakAt=0; }
        buff('boost',8); break;
      case 'ward': buff('guard',6); break;
      case 'smite': strike(h,target(),5.5,true); break;
      case 'venom': enemies().forEach(e => {strike(h,e,1.8,true);e.bleed=10;}); break;
      case 'rush': target().slow=5; strike(h,target(),3.8,false); break;
      case 'shelter': heal(.15); buff('guard',4); break;
      case 'sack': enemies().forEach(e => e.slow=8); free(); break;
      case 'gold': buff('pierce',5); buff('haste',5); break;
      case 'mercy': heal(.25); break;
      case 'flask': s.shield=0; strike(h,target(),4.2,true); break;
      case 'dive': enemies().forEach(e => strike(h,e,2.3,false)); break;
      case 'elixir': heal(.12); buff('haste',8); break;
      case 'decoy': s.fog=0; buff('guard',5); break;
      case 'thunder': enemies().forEach(e => {strike(h,e,2.5,true);e.slow=3;}); break;
      case 'palm': enemies().forEach(e => strike(h,e,4.2,true)); break;
      case 'mirror': s.fog=0; buff('pierce',12); break;
      case 'moon': heal(.18); free(); break;
      case 'earth': buff('guard',10); strike(h,target(),3,true); break;
      case 'circle': s.shield=0; enemies().forEach(e => strike(h,e,2.2,false)); break;
      case 'roar': buff('haste',9); break;
      case 'light': heal(.12); enemies().forEach(e => strike(h,e,3,true)); break;
      case 'mend': heal(.2); buff('pierce',6); break;
      case 'lotus': buff('guard',8); buff('haste',8); break;
      case 'void': free(); strike(h,target(),8,true); break;
    }
    flash(h.node,'bt-cast');
    report(h.cfg.name+' · '+skill.name);
    sound('cast');
  }
  function turn(h,dt) {
    h.cd = h.cd.map(t => Math.max(0,t-dt));
    if (h.lock>0) { h.lock -= dt; return; }
    const weakest = Math.min(...allies().map(rate));
    if (s.auto) {
      if (h.id !== 'tang' || weakest<.7) cast(h,0);
      if (s.wave === 3) {
        if (!s.pierce || s.shield || s.copies) cast(h,1);
        if (s.haste<=0) cast(h,2);
        cast(h,3);
      }
    }
    if (h.rage>=100 && (h.id !== 'tang' || weakest<.5)) {
      h.rage = 0;
      const ult = h.cfg.ult;
      if (ult.kind === 'guard') s.guard = 5;
      else if (ult.kind === 'pierce') s.pierce = 8;
      else enemies().forEach(e => strike(h,e,ult.coef));
      report(h.cfg.name+' · '+ult.name);
      sound('ult');
    }
    h.next -= dt*(1+(s.haste>0 ? .4 : 0)+(s.pierce>0 && h.id === 'wukong' ? .5 : 0));
    if (h.next<=0 && target()) {
      h.next += h.stats.interval;
      h.rage = Math.min(100,h.rage+7);
      strike(h,target(),h.cfg.coef);
      flash(h.node,'bt-swing');
    }
  }
  function mechanism() {
    const { id, t, main } = s;
    if (s.breakAt && (t >= s.breakAt || (id === 9 && rate(main) < .75 && s.cycle > 0))) {
      s.breakAt = 0;
      s.counter = true;
      s.shield = s.fog = 0;
      s.team.forEach(h => h.lock = 0);
      s.foes.filter(e => e.clone).forEach(e => { e.hp = 0; });
      report(`${s.stage.counter} · ${counters[id]}`);
    }
    const counter = s.counter;
    const team = allies(), front = team.find(h => h.id === 'wukong') || team[0];
    const back = team[0];
    if (!boss() || !team.length) return;
    if (id === 9 && !counter && rate(main)<=1-(s.cycle+1)*.25 && s.cycle<3) {
      s.cycle++; s.shield = 8;
    }
    if (id === 7 && s.copies && t%20>10) { reveal(); s.focus = null; report('幻影散去 · 继续迎战'); }
    if (id === 61) s.weather = counter ? 0 : Math.floor(t/15)%3;
    if (t<s.pulse) return;
    const sec = s.pulse++;
    if (counter) {
      if (id === 27 || id === 80) main.hp = Math.max(0,main.hp-main.max*.001);
      if (id === 36 && sec%30 === 1) s.turned = 5;
      if (id === 63 && sec%10 === 0) heal(.08);
      return;
    }
    if (id === 7 && sec%20 === 0) { illusions(); drawFoes(); }
    if (id === 6 && sec%12 === 1) s.fog = 5;
    if (id === 16 && sec%12 === 1) front.lock = 3;
    if (id === 18 || (id === 61 && s.weather === 1)) team.forEach(h => hurt(h,s.damage*.15));
    if (id === 23 && sec%14 === 1) front.lock = 4;
    if (id === 27) hurt(back,s.damage*.35);
    if (id === 36 && sec%30 === 1) team[Math.floor(sec/30)%team.length].lock = 7;
    if (id === 42 && sec%12<4) { back.lock = 1; hurt(back,s.damage*.6); }
    if (id === 61 && s.weather === 0 && sec%5 === 1) front.lock = 1.5;
    if (id === 61 && s.weather === 2) s.fog = 1.2;
    if (id === 63 && sec%10 === 0) main.hp = Math.min(main.max,main.hp+main.max*.08);
  }
  function attack(dt) {
    const party = allies(), foes = enemies();
    if (!party.length || !foes.length || s.turned>0) return;
    const damage = s.damage*(1+(s.phase-1)*.06);
    if (boss() || s.env) {
      s.heavy -= dt;
      if (s.heavy<=0) {
        const pure = s.id === 72 && !s.counter;
        party.forEach(h => hurt(h,damage*(s.id<=3 ? 4 : 2.1),true,pure));
        if (s.id === 8 && s.form !== '龟甲') party[0].lock = 2;
        s.heavy = 23-2*s.phase;
        report(s.form === '龟甲' && !pure ? '龟甲生效 · 已卸去重击' : '重击落下 · 留意全队血量');
        sound('hurt');
      }
    }
    if (s.env || !allies().length) return;
    s.nextAttack -= dt*(foes[0].slow>0 ? .6 : 1);
    if (s.nextAttack>0) return;
    s.nextAttack += 1.6;
    const unit = party[s.round++ % party.length];
    if (boss() && s.id === 45 && !s.counter) party.forEach(h => hurt(h,damage*.6));
    else hurt(unit,damage*1.6*(boss() ? 1 : s.wave === 1 ? .64 : .8));
    foes.forEach(e => { if (e.clone) hurt(unit,e.clone.stats.atk*(s.id === 80 ? 1.2 : .45)); });
  }
  function advance(dt) {
    s.formCd = Math.max(0,s.formCd-dt);
    if (s.delay) {
      s.delay -= dt;
      if (s.delay<=0) {
        if (s.wave === 3) return finish(true);
        s.wave++;
        heal(.25);
        begin();
      }
      return;
    }
    s.t += dt;
    if (s.t<1.2) return;
    for (const key of ['guard','haste','pierce','shield','turned','fog','boost']) s[key] = Math.max(0,s[key]-dt);
    mechanism();
    enemies().forEach(e => {
      if (e.fake) return;
      if (e.bleed>0) { e.bleed -= dt; e.hp = Math.max(0,e.hp-dt*30); }
      e.slow -= dt;
    });
    allies().forEach(h => turn(h,dt));
    if (!alive(s.focus)) s.focus = null;
    if (!allies().length) return finish(false);
    if (!enemies().length || (s.copies && !alive(s.main))) {
      s.delay = 1.6;
      s.earned = Math.round(s.total*[0,.2,.5,1][s.wave]);
      report(s.wave === 3 ? '功成 · 取经路上再进一步' : '此段已过 · 休整回气');
      return;
    }
    s.phase = remaining()<.3 ? 3 : remaining()<.65 ? 2 : 1;
    attack(dt);
    if (!allies().length) finish(false);
  }
  function frame(now) {
    if (!s || s.paused || s.over) return;
    let dt = Math.min(.3,(now-last)/1000)*s.speed;
    if (dt>=1/30) {
      last = now;
      while (dt>0 && s && !s.over) { advance(Math.min(dt,.05)); dt -= .05; }
      if (!s || s.over) return;
      render();
    }
    raf = requestAnimationFrame(frame);
  }
  function remaining() {
    return s.foes.reduce((sum,e) => sum+(e.fake || e.clone ? 0 : e.hp),0)/s.initial;
  }
  function flash(node,cls) {
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls),270);
  }
  function mount() {
    const bg = s.env ? 5 : (s.id-1)%9+1;
    root.innerHTML = `
      <div class="bt-head"><strong class="bt-title"></strong><span>西行</span></div>
      <div class="bt-area" style="background-image:linear-gradient(#f4ecd329,#f4ecd34d),url('assets/bg/s${bg}.webp')">
        <div class="bt-bar"><span class="bt-name"></span><span class="bt-percent"></span><div class="bt-track"><i></i></div></div>
        <div class="bt-notice"></div>
        <div class="bt-ground"><div class="bt-team"></div><div class="bt-enemies"></div></div>
        <div class="bt-focus"></div><button data-do="form" class="bt-form" aria-label="切换阵型"></button>
      </div>
      <div class="bt-hud">
        <div class="bt-log"></div>
        <div class="bt-party">${XY.HERO_ORDER.map(id => `<button data-do="select" data-id="${id}" aria-label="${XY.HEROES[id].name}">
          <img alt="" src="${XY.portrait(id)}"><div class="bt-track"><i></i></div><div class="bt-track bt-rage"><i></i></div>
          <div class="bt-dots">${'<i></i>'.repeat(4)}</div></button>`).join('')}</div>
        <div class="bt-legend">实心　可用　　空心　尚未解锁</div>
        <div class="bt-skills" hidden>${slots.map((slot,i) => `<button data-do="skill" data-id="${i}" aria-label="${slot}"></button>`).join('')}</div>
        <div class="bt-controls"><button data-do="pause">暂停</button><button data-do="speed">× 1</button><button data-do="mode"></button></div>
      </div>
      <div class="bt-pause" hidden><div><strong>暂歇片刻</strong><p>撤退将按失败结算</p><button data-do="quit">撤退</button><button data-do="resume">继续西行</button></div></div>`;
    $('.bt-team').innerHTML = s.team.map(h => `<div class="bt-unit"><img alt="${h.cfg.name}" src="${XY.portrait(h.id)}"></div>`).join('');
    XY.HERO_ORDER.forEach(id => {
      const card = $(`[data-id="${id}"]`), h = s.team.find(u => u.id === id);
      if (!h) { card.disabled = true; return; }
      h.card = card;
      h.node = $('.bt-team').children[s.team.indexOf(h)];
      h.hpBar = card.querySelector('.bt-track i');
      h.rageBar = card.querySelector('.bt-rage i');
      h.dots = card.querySelectorAll('.bt-dots i');
    });
  }
  function drawFoes() {
    $('.bt-enemies').innerHTML = s.foes.map((e,i) => {
      const src = XY.portrait(e.portrait || (boss() ? s.id : 'boss'));
      const content = s.env ? '<span>經</span>' : `<img alt="" src="${src}">`;
      return `<button class="bt-unit bt-foe bt-p${e.pos}${boss() && !e.clone ? ' bt-king' : ''}${s.copies && !e.fake ? ' bt-shadow' : ''}${s.env ? ' bt-scroll' : ''}" data-do="focus" data-id="${i}" aria-label="${s.copies ? '白骨幻影' : e.name}">${content}<i></i></button>`;
    }).join('');
    s.foes.forEach((e,i) => { e.node = $('.bt-enemies').children[i]; });
  }
  function notice() {
    if (s.delay) return s.wave === 3 ? '功成' : '整装出发';
    if (s.warning) return `${s.env ? '巨浪' : s.id === 7 ? '白骨爪' : '重击'} ${s.heavy.toFixed(1)} 秒 · ${s.form === '龟甲' ? '龟甲已就位' : '切龟甲'}`;
    if (s.env) return '护住经卷 · 点经卷加快进度';
    if (!boss()) return s.focus ? '全队集火 · 再点取消' : '点击敌人 · 全队集火';
    if (s.copies) return patterns[7];
    if (s.shield) return '星盾护体 · 法宝可破';
    if (s.id === 61 && !s.counter) return '三犀合力 · '+['寒气冰封','暑热灼烧','尘沙遮眼'][s.weather || 0];
    if (s.breakAt) return `${s.stage.trait} · ${s.stage.counter}蓄力 ${Math.ceil(s.breakAt-s.t)} 秒`;
    if (s.counter) return `${s.stage.counter} · ${counters[s.id]}`;
    if (s.id === 7) return '真身显露 · 留意白骨爪';
    return patterns[s.id] || ['','初战 · 留意重击','变招 · 攻势加快','狂怒 · 全力迎击'][s.phase];
  }
  function text(sel,value) {
    const node = $(sel);
    if (node.textContent !== value) node.textContent = value;
  }
  function render() {
    const { form, wave, selected, auto, focus } = s;
    s.warning = !s.delay && (boss() || s.env) && s.heavy<=7.5;
    const progress = s.env ? 1-remaining() : remaining();
    text('.bt-name',(s.env ? tasks[wave-1] : boss() ? s.stage.boss : wave === 1 ? '山道伏兵' : '巡山精英')+' · '+s.stage.elem);
    text('.bt-percent',Math.ceil(progress*100)+'%');
    $('.bt-bar i').style.width = (progress*100)+'%';
    text('.bt-notice',notice());
    $('.bt-notice').classList.toggle('bt-warn',s.warning && form !== '龟甲');
    const btn = $('.bt-form');
    btn.style.setProperty('--form',formations[form].color);
    btn.style.setProperty('--cd',s.formCd*120+'deg');
    text('.bt-form',form);
    text('.bt-focus',s.formCd>0 ? `切阵冷却 ${Math.ceil(s.formCd)}s` : focus ? (s.env ? '专心护经' : '集火 · '+focus.name) : selected ? '手动施法中' : '点阵钮切阵');
    text('.bt-log',selected ? selected.cfg.name+' / 选择要释放的技能' : s.statusUntil>s.t ? s.status :
      s.warning ? '阵序 · 锋矢 → 雁行 → 龟甲 → 锥形' : ({锋矢:'锋矢 · 全队攻击提升',雁行:'雁行 · 全队减伤，避开风沙',龟甲:'龟甲 · 承伤降低，攻击减弱',锥形:'锥形 · 强攻，承伤增加'})[form]);
    s.foes.forEach(e => {
      e.node.hidden = !alive(e) || !!s.delay;
      e.node.classList.toggle('bt-locked',focus === e);
      e.node.querySelector('i').style.width = s.copies || s.env || s.foes.length===1 ? '0%' : rate(e)*100+'%';
    });
    s.team.forEach(h => {
      const pos = formations[form].pos[XY.HERO_ORDER.indexOf(h.id)];
      h.node.style.left = (s.team.length === 1 ? 25 : pos[0])+'%';
      h.node.style.top = (s.team.length === 1 ? 50 : pos[1])+'%';
      h.node.hidden = !alive(h);
      h.node.classList.toggle('bt-stun',h.lock>0);
      h.card.classList.toggle('bt-picked',h === selected);
      h.card.disabled = !alive(h);
      h.hpBar.style.width = rate(h)*100+'%';
      h.rageBar.style.width = h.rage+'%';
      h.skills.forEach((skill,i) => {
        const used = skill && skill.uses && h.uses>=skill.uses;
        const ready = skill && !used && h.cd[i]<=0 && h.lock<=0;
        h.dots[i].classList.toggle('bt-ready',!!ready);
        h.dots[i].classList.toggle('bt-wait',!!skill && !ready);
        if (h === selected) {
          const b = $('.bt-skills').children[i];
          b.disabled = !ready;
          const label = !skill ? '未得' : used ? '用尽' : h.lock>0 ? '受制' : h.cd[i]>0 ? Math.ceil(h.cd[i])+'s' : skill.name;
          if (b.textContent !== label) b.textContent = label;
        }
      });
    });
    $('.bt-skills').hidden = !selected;
    $('.bt-legend').hidden = !!selected;
    text('.bt-legend',auto ? '实心　可用　　空心　尚未解锁' : '点头像展开技能 · 怒满自动施放绝技');
    text('[data-do="mode"]',auto ? '自动' : '手动');
    text('[data-do="speed"]','× '+s.speed);
  }
  function click(event) {
    const b = event.target.closest('button[data-do]');
    if (!b || !s || s.over || b.disabled) return;
    const {do:action,id} = b.dataset;
    if (s.paused) {
      if (action === 'quit') return finish(false);
      if (action === 'resume') {
        s.paused = false;
        $('.bt-pause').hidden = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
      return;
    }
    if (action === 'pause') return pause();
    if (action === 'mode') { s.auto = !s.auto; s.selected = null; XY.UI.mode(s.auto); }
    if (action === 'speed') s.speed = 3-s.speed;
    if (action === 'form' && !s.formCd) {
      const list = Object.keys(formations);
      s.form = list[(list.indexOf(s.form)+1)%4];
      s.formCd = 3;
      s.statusUntil = 0;
    }
    if (action === 'select') {
      if (s.auto) return XY.UI.toast('切到手动，再点头像施法');
      s.selected = s.selected?.id === id ? null : s.team.find(h => h.id === id);
    }
    if (action === 'skill' && s.selected) cast(s.selected,+id);
    if (action === 'focus' && !s.delay) {
      const e = s.foes[id];
      if (s.copies && !e.fake) reveal();
      else {
        s.focus = s.focus === e ? null : e;
        if (s.focus?.fake) report('幻影无伤 · 再看看脚下');
      }
    }
    render();
  }
  return { start, pause, stop, hint, isBattling:() => !!s && !s.over };
})();
