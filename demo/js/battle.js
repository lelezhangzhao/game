/* 三段遭遇。所有计时均用战斗秒，只有段首快照写入存档。 */
XY.Battle = (function () {
  'use strict';
  const formations = {
    锋矢: { atk: 1.2, taken: .8, color: '#ad4129', pos: [[36,52],[46,43],[46,61],[56,52]], tip: '攻守' },
    雁行: { atk: 1, taken: 1, color: '#a84029', pos: [[35,51],[46,34],[46,68],[54,51]], tip: '横扫' },
    龟甲: { atk: .8, taken: .6, color: '#217362', pos: [[43,51],[42,36],[42,66],[52,51]], tip: '减伤40%' },
    锥形: { atk: 1, taken: 1, color: '#855928', pos: [[32,51],[60,51],[42,66],[47,51]], tip: '集火' }
  };
  const patterns = {
    6: '神风·雁行避风', 7: '三道幻影·点真身', 8: '龙吟·龟甲挡',
    9: '失两成半血·星盾', 16: '风墙击退前排', 18: '真火·治疗减半',
    23: '冰河·治疗减半', 27: '后排中毒·减疗', 33: '镜像·先破幻身',
    36: '每三十秒收队友', 42: '长鼻卷后排', 45: '三魔共血·齐攻',
    51: '雾中难中·雁行', 52: '浓雾·命中大减', 61: '寒暑尘轮换',
    63: '每10s回血8%', 72: '珠光破防·冲全队', 80: '复制最强·镜像增',
    81: '护经卷 · 龟甲挡浪'
  };
  const counters = { 7:'显露真身', 9:'星盾失效', 16:'风墙已定', 18:'真火已灭', 23:'冰雾消散', 27:'毒伤反弹',
    33:'镜像崩解', 36:'反扣妖王', 42:'斩断缠绕', 45:'三魔分离', 52:'浓雾散尽', 61:'锁定寒气', 63:'转药为甘露', 72:'珠光被收', 80:'镜像反噬' };
  const tasks = ['打捞经卷','晒干湿经','修补残页'];
  const formNames = Object.keys(formations);
  const counts = (stage, size) => XY.battleCounts(typeof stage === 'number' ? XY.STAGES[stage-1] : stage, size);
  const dungeonCap = 100;
  const worldMin = -50, worldMax = 150;
  const clamp = (value, min=0, max=100) => Math.max(min,Math.min(max,value));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  let s, root, raf, last;
  const $ = sel => root.querySelector(sel);
  const allies = () => s.team.filter(h => h.hp > 0);
  const enemies = () => s.foes.filter(e => e.hp > 0);
  const alive = u => u && u.hp > 0;
  const rate = u => u.hp / u.max;
  const boss = () => s.main?.kind === 'boss';
  const sound = (name, v, o) => XY.Sound?.play(name, v, o);
  // 单字兜底：有图字引擎时随图字渲染，缺引擎退化为纯文本。
  const gxFb = t => (XY.Glyph ? XY.Glyph.render(t) : t);
  // 技能栏图标：优先 3D 图标（skill-icons.js 提供），否则回退 portraits.js 的内联 SVG，再不会用汉字。
  const icon = skill => skill ? ((XY.SkillIcon && XY.SkillIcon.html(skill)) || (XY.skillIcon ? XY.skillIcon(skill) : `<b>${gxFb((skill.short || skill.name || '').trim().slice(0,1))}</b>`)) : '';
  // 阵形与战控按钮的 3D 木雕图标（未加载 icons.js 时回退汉字）。
  const FORM_ICO = { 锋矢:'arrow', 雁行:'wing', 龟甲:'shell', 锥形:'cone' };
  const skillSlotNames = ['本命', '战技', '绝技'];
  // 历史通用图标名，仅供 icon-test 契约与休眠技回退，不再由 mount 输出（技能栏改用 12 枚 3D 技能图标 XY.SkillIcon）。
  const SKILL_ICO = ['fate', 'fight', 'ult'];
  const uiIco = (name, glyph) => (XY.Icon && XY.Icon.html) ? XY.Icon.html(name, glyph, 'btn-ico') : `<i class="ico3d btn-ico ico3d-fb-on"><b class="ico3d-fb">${gxFb(glyph || '')}</b></i>`;
  function copyStats(saved) {
    const value = n => Number.isFinite(n) ? Math.max(0,n) : 0;
    const forms = {};
    for (const name of formNames) {
      const row = saved?.forms?.[name];
      forms[name] = { damage:value(row?.damage), kills:value(row?.kills), saved:value(row?.saved), time:value(row?.time) };
    }
    return { switches:value(saved?.switches), matched:value(saved?.matched), forms };
  }
  const tally = () => s.stats.forms[s.form];
  const keyed = stage => !!stage.need && XY.State.get().keys.includes(stage.need);
  function normalizeCd(saved) {
    const out = [0, 0, 0];
    if (!Array.isArray(saved)) return out;
    const src = saved.length >= 5 ? [saved[0], 0, saved[4]] : [saved[0], saved[1], saved[2]];
    for (let i = 0; i < 3; i++) {
      const v = Number(src[i]);
      out[i] = Number.isFinite(v) && v > 0 ? v : 0;
    }
    return out;
  }
  function hint(stage) {
    const tip = patterns[stage.id] || '点敌集火 · 重击切龟甲';
    return tip + (stage.need ? ` · ${stage.need}${keyed(stage) ? '可破' : '可克制'}` : '');
  }
  function releaseStick(event) {
    if (!s?.stick || (event?.pointerId != null && event.pointerId !== s.stick.id)) return;
    $('.bt-ground').classList.remove('steering');
    s.stick = null;
    s.walking = false;
  }
  function bindStick(ground) {
    ground.onpointerdown = e => {
      if (e.button !== 0 || s.stick || s.paused || s.delay || s.over || s.usingItem) return;
      s.dragged = false;
      s.stick = { id:e.pointerId, x:e.clientX, y:e.clientY, vx:0, vy:0 };
      ground.setPointerCapture(e.pointerId);
    };
    ground.onpointermove = e => {
      const p = s.stick;
      if (!p || p.id !== e.pointerId) return;
      const dx=e.clientX-p.x, dy=e.clientY-p.y, d=Math.hypot(dx,dy);
      const speed=clamp((d-8)/40,0,1);
      p.vx=dx*speed/(d||1); p.vy=dy*speed/(d||1);
      if (!speed && !s.dragged) return;
      s.dragged=true;
      const rect=ground.getBoundingClientRect();
      ground.style.setProperty('--stick-x', (p.x-rect.left)+'px');
      ground.style.setProperty('--stick-y', (p.y-rect.top)+'px');
      ground.style.setProperty('--knob-x', p.vx*32+'px');
      ground.style.setProperty('--knob-y', p.vy*32+'px');
      ground.classList.add('steering');
    };
    ground.onpointerup = ground.onpointercancel = ground.onlostpointercapture = releaseStick;
    // WebView 不为第二根手指合成 click，松开时仅激活仍在指下的战控按钮。
    root.onpointerup = e => {
      if (e.pointerType!=='touch' || e.isPrimary || !s.stick || e.pointerId===s.stick.id) return;
      const b=e.target.closest('button[data-do]');
      if (b && b.contains(document.elementFromPoint(e.clientX,e.clientY))) b.click();
    };
    globalThis.addEventListener?.('blur', releaseStick);
  }
  function stop() {
    cancelAnimationFrame(raf);
    if (root) {
      root.onpointerup = null;
      globalThis.removeEventListener?.('blur', releaseStick);
      root.removeEventListener('click', click);
      XY.Field.stop();
    }
    s = root = null;
  }
  function finish(win) {
    if (!s || s.over) return;
    releaseStick();
    s.over = true;
    cancelAnimationFrame(raf);
    if (!win && s.expBase && XY.State?.get) {
      const st = XY.State.get();
      if (st) { st.level = s.expBase.level; st.exp = s.expBase.exp; }
    }
    sound(win ? 'kill' : 'death');
    XY.Music?.battleEnd(win, true); // 结算曲由 UI 按主线、历练或终章选择。
    const silver = win && !s.dungeon && XY.Cloud?.boost?.('silver') ? s.earned * 2 : s.earned;
    XY.UI.end(win, silver, s.stats);
  }
  function pause() {
    if (!s || s.over) return;
    cancelAnimationFrame(raf);
    releaseStick();
    s.paused = true;
    $('.bt-pause').hidden = false;
    XY.Music?.duck(true);
  }
  function start(stage, checkpoint, formation, auto, opts) {
    stop();
    const st = XY.State.get(), cp = checkpoint || {}, ec = XY.BALANCE.econ;
    const team = XY.HERO_ORDER.filter(id => st.heroes.includes(id)).map((id,i) => {
      const cfg = XY.HEROES[id], stats = XY.State.heroStats(id);
      const saved = cp.team?.[id];
      const skills = [cfg.skill, cfg.third, cfg.ult];
      const hp = cp.revived ? Math.round(stats.hp*.5) : Math.min(stats.hp, saved?.hp ?? stats.hp);
      return { id, cfg, stats, max:stats.hp, hp, skills, cd:normalizeCd(saved?.cd), next:.3+i*.19, lock:0 };
    });
    const savedItems = (XY.Cloud?.eligible?.() ?? !!XY.Cloud?.ingots?.()) ? cp.items : null;
    const items = { attack:savedItems?.attack === true, guard:savedItems?.guard === true, revive:savedItems?.revive === true };
    s = { stage, id:stage.id, env:stage.id === 81, items, team, wave:cp.wave || 1, earned:cp.earned || 0,
      total:Math.round(ec.clearBase + stage.lv * ec.clearLv), form:formNames.includes(cp.formation) ? cp.formation : formNames.includes(formation) ? formation : '锋矢',
      auto:auto !== false, speed:[2,4,6].includes(XY.Settings?.get?.().speed) ? XY.Settings.get().speed : 2, formCd:0, selected:null, counter:keyed(stage), stats:copyStats(cp.stats), formations,
      opts:opts || null, dungeon:!!(opts && opts.dungeon), bg:opts && opts.bg || 0, expGained:0 };
    XY.Music?.battleStart(stage, s.wave);
    root = document.getElementById('screen');
    begin();
    root.classList.add('battle');
    mount();
    XY.Field.mount($('.bt-ground'),s);
    bindStick($('.bt-ground'));
    root.addEventListener('click', click);
    render();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function snapshotExp() {
    const st = XY.State && XY.State.get ? XY.State.get() : null;
    s.expBase = st ? { level: st.level, exp: st.exp } : null;
  }
  function begin() {
    const { wave, id, stage } = s;
    s.offsetX = s.offsetY = 0;
    s.camera = { x:0, y:0 };
    s.facing = 1;
    s.runDir = 2;
    s.runPhase = 0;
    s.walking = false;
    snapshotExp();
    s.team.forEach((h,i) => {
      const [x,y] = home(h);
      Object.assign(h, { x,y, lock:0, next:.3+i*.19, hitUntil:0, attackUntil:0, barrier:0, barrierUntil:0,
        tauntUntil:0, reflectUntil:0, dashUntil:0, combo:0, bombard:0, guardFxAt:-9, reflectFxAt:-9,
        dotUntil:0, dotDps:0, dotAcc:0, healCutUntil:0, seq:-4+i, target:null, hitAt:-9 });
      if (!Array.isArray(h.cd) || h.cd.length !== 3) h.cd = normalizeCd(h.cd);
    });
    XY.UI.checkpoint({ stageId:id, wave, items:{...s.items}, team:Object.fromEntries(s.team.map(h => [h.id,{
      hp:h.hp, cd:h.cd.slice()
    }])), earned:s.earned, formation:s.form, stats:copyStats(s.stats) });
    Object.assign(s, { t:0, delay:0, focus:null, boost:0, guard:0, haste:0, pierce:0, shield:0, turned:0, phase:1,
      copies:false, heavy:10, heavyN:0, healCutUntil:0, cycle:0, round:0, pulse:1, fog:0, status:'', statusUntil:0, event:0, weather:0,
      main:null, breakAt:0, counter:keyed(stage), effects:[], foes:[], seq:0, eliteIndex:0, formCd:0, shift:null, nextAttack:1.5,
      count:counts(stage, s.team.length)[wave-1], contactAt:-1, spawned:0, kills:0, nextSpawn:.25 });
    s.limit = s.dungeon ? dungeonCap : XY.mobLimit(id);
    s.refills = [];
    // 同屏人数减少后，按每卷接敌频率补偿普通波次输出，不影响妖王。
    s.mobPressure = s.dungeon ? 1 : id<=3 ? 18 : [11, 8.8, 7.6, 8, 6.9, 5, 5, 4.24, 3.5][s.limit-2];
    s.front = id>=4 && !s.dungeon && !s.env ? {
      seats:Math.min(4,s.limit), next:0, interval:1.3, charge:8
    } : null;
    s.ring = { rAdd:0, rUntil:0, form:null, formMult:1, formUntil:0, tickMul:1, tickUntil:0,
      edges:{ slow:null, root:null, bleed:null }, guard:null, guardUntil:0,
      next:XY.BALANCE.ring.tick, bursts:[], casts:{} };
    // 固定关卡强度（统一 D 锚点），让装备成长在回刷时仍有收益。
    const scale = XY.BALANCE.enemyScale, enemy = XY.BALANCE.enemy;
    const o = s.opts || {};
    const budget = s.dungeon ? o : enemyBudget(stage);
    const anchor = o.dps ?? budget.dps;
    s.mobHp = Math.max(1,anchor*[0,46,58,50][wave]*scale.hp/XY.waveBudget(stage, 4)[wave-1]);
    s.bonusKills = XY.waveBudget(stage, s.team.length)[wave-1] - s.count;
    s.bossHp = anchor*(o.bossHpFactor != null ? o.bossHpFactor : (stage.trial || stage.trait ? enemy.bossPeak : enemy.bossNorm))*scale.hp;
    s.damage = (o.damage ?? budget.damage)*scale.atk;
    if (s.env) {
      // 经卷不主动靠近，缩圈后仍需在挂机站位的触圈范围内。
      s.main = makeFoe('scroll',60,51,s.mobHp*190,{name:tasks[wave-1]});
      s.foes.push(s.main);
    }
    s.initial = s.env ? s.main.max : s.count;
    const names = s.opts && s.opts.waveNames || ['山道伏兵','精英拦路'];
    report(s.env ? tasks[wave-1] : ['', '点敌集火', '绝技自动', '妖王来袭'][wave]);
    ringGeom();
    // begin() 后 ringC 必存在；合成态（无 s.ring）早退，避免相机锚与镜头写入 NaN。
    s.cameraAnchor = s.ringC ? { ...s.ringC } : { x:0, y:0 };
  }
  function home(h, form=s.form) {
    if (s.team.length === 1) return [43+s.offsetX,51+s.offsetY];
    const pos = formations[form].pos;
    const [x,y] = pos[XY.HERO_ORDER.indexOf(h.id)];
    // 按实际出战阵容的质心内收，纵向换算为屏宽单位，给所有阵型留出圈边余量。
    let cx=0, cy=0;
    for (const u of s.team) {
      const [px,py] = pos[XY.HERO_ORDER.indexOf(u.id)];
      cx+=px; cy+=py;
    }
    cx/=s.team.length; cy/=s.team.length;
    // 突围内收（系数 .5，designer 定档不回退 1.0）后加「离圆心几何下限」MINR：
    // 个别阵型位（如锥形 sha、龟甲 tang）内收后几乎贴圆心（d≈0.9~2.1）被集火；沿其自身
    // 方向外推到 MINR（≈r0·0.36，仍在圈内，不改圈半径 far+pad/r0 语义），使阵型在圈内均匀
    // 张开、避免过度聚拢；已达标者原样保留。经三 seed(15/23/42) 全 243 关实测：6.5 为 6~7
    // 干净窗口中心（两侧 5.5/7.5 会重新触发第 63 难 seed23 minHp=0 回归），零阵亡、无关低于 10%。
    let dx=(x-cx)*.5, dy=(y-cy)*.5;
    const d=Math.hypot(dx,dy), MINR=6.5;
    if (d < MINR) {
      if (d > 1e-6) { const k=MINR/d; dx*=k; dy*=k; }
      else { const a=XY.HERO_ORDER.indexOf(h.id)/s.team.length*Math.PI*2; dx=Math.cos(a)*MINR; dy=Math.sin(a)*MINR; }
    }
    return [cx+dx+s.offsetX, cy+dy/ringAspect()+s.offsetY];
  }
  const isVanguard = kind => s.wave === 1 && kind === 'normal';
  function makeFoe(kind,x,y,hp,extra) {
    const cfg = XY.BATTLE_FOES[kind];
    const mob = kind !== 'elite' && kind !== 'boss' && kind !== 'scroll';
    const max = Math.max(1,Math.round(hp*cfg.hp*(isVanguard(kind) ? 1.2 : 1)*(mob ? 6 : 1)));
    const e = { kind, mob, name:cfg.name, x,y, hp:max, max, bleed:0, slow:0, root:0, flankDone:false, hitUntil:0, attackUntil:0,
      touchSfx:false, touchSfxAt:-9,
      next:s.t+.65+Math.random()*1.1, ability:s.t+3, hate:new Map(), target:null, hitAt:-9, seq:++s.seq, ...extra };
    if (!s.dungeon && kind !== 'scroll' && !e.clone && !e.fake) {
      XY.mainYao(e, s.stage, s.wave, kind === 'elite' ? s.eliteIndex++ : e.seq-1);
    }
    return e;
  }
  function spawnInView(kind,x,y,hp,extra) {
    return makeFoe(kind,s.camera.x+x,s.camera.y+y,hp,extra);
  }
  function spawn() {
    while (s.refills.length && s.refills[0] <= s.t) s.refills.shift();
    if (s.spawned >= s.count || s.t < s.nextSpawn) return;
    const room = Math.min(s.dungeon ? 14 : s.limit, s.limit-s.foes.length-s.refills.length, s.count-s.spawned);
    if (room <= 0) return;
    const advanced = ['normal','armor','ranged','normal','resist','flying','healer','assassin','normal','summoner','elite','normal'];
    const advancedHex = ['normal','armor','ranged','hexer','normal','resist','flying','breaker','healer','hexer','assassin','summoner','breaker','elite'];
    const early = ['normal','normal','normal','ranged','normal','normal','flying','normal'];
    const table = s.id <= 3 ? early : s.id >= 6 ? advancedHex : advanced;
    for (let i=0;i<room;i++) {
      const n = s.spawned++, lane = 10+Math.random()*80;
      const side = [0,0,1,2,0,3][(Math.floor(n/5)+s.wave-1)%6];
      const [x,y] = s.front ? [98,51+(n%3-1)*15+(lane-50)*.15] : [[98,lane],[lane,2],[lane,98],[2,lane]][side];
      const kind = !s.dungeon && n===s.count-1 && !s.eliteIndex && table.includes('elite')
        ? 'elite' : table[(n+s.wave*3+s.id)%table.length];
      s.foes.push(spawnInView(kind,x,y,s.mobHp,{base:true,waiting:!s.dungeon && s.foes.length>=4}));
    }
    if (s.dungeon) s.nextSpawn = s.t+1.6;
  }
  function summonBoss() {
    s.front = null;
    const {id, stage} = s;
    s.breakAt = stage.need && keyed(stage) && id !== 45 ? ({9:60,36:32,61:31}[id] ?? 15) : 0;
    s.counter = keyed(stage) && !s.breakAt;
    const names = id === 45 && s.counter ? ['青狮','白象','大鹏'] : [stage.boss];
    const hp = s.bossHp*(id === 52 && !s.counter ? .5 : 1);
    s.foes = names.map((name,i) => spawnInView('boss',81,names.length === 1 ? 51 : 29+i*22,hp/names.length,{name}));
    s.main = s.foes[0];
    s.initial = s.foes.reduce((sum,e) => sum+e.max,0);
    Object.assign(s,{heavy:10, heavyN:0, nextAttack:1.5, pulse:1, bossAt:s.t, phase:1, round:0, focus:null});
    sound('roar');
    XY.Music?.battleVariant('boss', s.counter);
    if (id === 7 && !s.counter) illusions();
    if ((id === 33 || id === 80) && !s.counter) {
      const heroes = allies().sort((a,b) => XY.power(b.stats)-XY.power(a.stats));
      (id === 80 ? heroes.slice(0,1) : heroes).forEach((h,i) => {
        s.foes.push(spawnInView('elite',69+i%2*14,23+i*18,h.max*(id === 80 ? 1.2 : 1)/XY.BATTLE_FOES.elite.hp,
          {name:h.cfg.name+'幻身', portrait:h.id, clone:h}));
      });
    }
    report('妖王来袭');
  }
  function illusions() {
    s.focus = null;
    s.copies = true;
    const real = Math.floor(Math.random()*3);
    s.main.x = s.camera.x+73;
    s.main.y = s.camera.y+29+real*22;
    s.foes = [0,1,2].map(i => i === real ? s.main : spawnInView('boss',73,29+i*22,1,{fake:true,name:'幻影'}));
  }
  function reveal() {
    s.foes = [s.main];
    s.copies = false;
    s.focus = s.main;
    report('真身锁定');
  }
  function report(text) { s.status = text; s.statusUntil = s.t+2.6; }
  function effect(type,u,r,time=.45,extra) {
    const life = extra && extra.life != null ? extra.life : time;
    const fx = {type,x:u.x,y:u.y,r,until:s.t+life,t0:s.t,life};
    if (extra) for (const k in extra) if (k !== 'life') fx[k] = extra[k];
    s.effects.push(fx);
  }
  function heal(amount, showEffect=true) {
    if (s.team.length === 1 && s.id <= 3) amount *= .6;
    allies().forEach(h => {
      const cut = (s.healCutUntil > s.t || h.healCutUntil > s.t) ? .5 : 1;
      h.hp = Math.min(h.max,h.hp+Math.round(h.max*amount*cut));
      if (showEffect) effect('heal',h,8);
    });
  }
  function healPenalty() {
    return boss() && !s.counter ? ({18:.5,23:.5,27:.3}[s.id] || 1) : 1;
  }
  function markHit(u) {
    if (s.t - (u.hitAt ?? -9) >= .18) { u.hitAt = s.t; u.hitUntil = s.t + .18; }
  }
  function hurt(h, damage, heavy=false, pure=false, source=null, shared=false) {
    if (!alive(h)) return;
    const combat = XY.BALANCE.combat;
    const armor = combat.armorBase + combat.armorLv*s.stage.lv, form = formations[s.form];
    const defense = source?.kind === 'flying' || source?.kind === 'resist' ? h.stats.mdef : h.stats.def;
    const raw = pure ? damage : damage*armor/(armor+defense)*XY.elemRate(s.stage.elem,h.cfg.elem);
    let factor = s.form === '锋矢' && source && source.x<h.x && !heavy ? 1 : form.taken;
    if (s.form === '锥形' && (h.id === 'tang' || h.id === 'bajie')) factor = 1.25;
    if (heavy && s.form === '龟甲') factor *= .4;
    let dealt = raw*(pure ? 1 : factor*(s.guard>0 ? .6 : 1));
    const sand = s.team.find(u => u.id === 'sha' && alive(u));
    if (!pure && !shared && sand && sand !== h && (s.form === '龟甲' || sand.reflectUntil>s.t)) {
      const share = sand.reflectUntil>s.t ? .4 : .25;
      hurt(sand,damage*share,heavy,false,source,true);
      dealt *= 1-share;
    }
    if (!pure && h.tauntUntil>s.t) {
      dealt *= .55;
      if (h.id==='sha' && s.t - h.guardFxAt >= .18) h.guardFxAt = s.t;
    }
    if (s.items?.guard) dealt *= .7;
    if (h.barrierUntil>s.t && h.barrier>0) {
      const absorbed = Math.min(h.barrier,dealt*(heavy ? .6 : 1));
      h.barrier -= absorbed;
      dealt -= absorbed;
    }
    // 分摊是转移伤害，各自仅累计实际减免量。
    tally().saved += Math.max(0,raw-dealt-(sand && sand !== h && !shared && !pure && (s.form === '龟甲' || sand.reflectUntil>s.t) ? raw*(sand.reflectUntil>s.t ? .4 : .25) : 0));
    h.hp = Math.max(0,h.hp-Math.round(dealt));
    markHit(h);
    if (source && h.reflectUntil>s.t && !source.fake && ringTouch(source)) {
      damageFoe(source,raw*.75);
      if (h.id==='sha' && s.t - h.reflectFxAt >= .15) {
        h.reflectFxAt = s.t;
        const c = ringCenter();
        h.reflectAngle = Math.atan2((source.y-c.y)*ringAspect(),source.x-c.x);
      }
    }
    if (!h.hp) { if (s.selected === h) s.selected = null; report(h.cfg.name+'倒下'); }
  }
  function target(h) {
    const eligible = e => alive(e) && !e.fake && (!h || ringTouch(e));
    if (eligible(s.focus)) return s.focus;
    let best, rank = Infinity;
    for (const e of s.foes) {
      if (!eligible(e)) continue;
      const score = (h ? distance(h,e) : 0)-(e.clone ? 60 : 0)-(e.kind === 'healer' || e.kind === 'summoner' || e.kind === 'hexer' || e.kind === 'breaker' ? 10 : 0);
      if (score<rank) { best = e; rank = score; }
    }
    return best;
  }
  function damageFoe(e,damage) {
    if (!alive(e) || e.fake) return 0;
    // 同一小怪的刀阵、技能、反伤共享耐久；首击可削一格，接战五秒后可打空。
    let floor = 0;
    if (e.mob) {
      e.firstHit ??= s.t;
      floor = Math.max(0, Math.ceil(e.max*(1-(s.t-e.firstHit+1e-6)/5)*.9));
    }
    const amount = Math.min(e.hp-floor,Math.max(1,Math.round(damage)));
    if (amount <= 0) return 0;
    e.hp -= amount;
    markHit(e);
    const row = tally();
    row.damage += amount;
    if (!e.hp) {
      if (e.kind !== 'scroll') row.kills++;
      if (e.base) s.kills++;
      if (s.focus === e) s.focus = null;
      if (!s.dungeon && !s.main) s.refills.push(s.t + .5);
      const bonus = e.base && Math.floor(s.kills*s.bonusKills/s.count) - Math.floor((s.kills-1)*s.bonusKills/s.count);
      const gain = XY.LEVEL.killExp ? XY.LEVEL.killExp(s.stage, e) + Number(bonus || 0) : 0;
      if (gain > 0 && XY.State && XY.State.addExp) {
        const up = XY.State.addExp(gain * (XY.Cloud?.boost?.('xp') ? 2 : 1));
        s.expGained = (s.expGained || 0) + up.gained;
      }
    }
    return amount;
  }
  function strike(h,e,coef,magic=h.cfg.magic,area=false,scale=1) {
    if (!alive(e) || e.fake || !ringTouch(e)) return 0;
    h.attackUntil = s.t+.26;
    const { id, stage } = s;
    if (boss() && !s.counter && ((id === 52 || (id === 51 && s.form !== '雁行')) && Math.random()<.6)) return 0;
    if (s.fog>0 && s.form !== '雁行' && Math.random()<.45) return 0;
    const combat = XY.BALANCE.combat;
    const armor = combat.armorBase + combat.armorLv*stage.lv;
    const def = (combat.defBase + stage.lv*combat.defLv)*XY.BALANCE.enemyScale.def*(magic ? .8 : 1)*(s.pierce>0 ? .7 : 1);
    const atk = h.stats.atk + (h.stats.magic-60)*(magic ? .8 : combat.magicMix);
    const crit = Math.random()*100<h.stats.crit;
    const form = formations[s.form];
    const defense = XY.BATTLE_FOES[e.kind];
    let damage = atk*coef*armor/(armor+def)*XY.elemRate(h.cfg.elem,stage.elem)*(crit ? 1.65+(h.stats.critDmg||0)/100 : 1);
    if (s.form !== '锋矢' || e.x>=h.x) damage *= form.atk;
    if (s.form === '锥形' && h.id === 'wukong' && e === s.focus) damage *= 1.5;
    damage *= (magic ? defense.magicTaken : defense.physical) || 1;
    if (s.boost>0) damage *= 1.3;
    if (s.items?.attack) damage *= 1.3;
    if (s.shield>0) damage *= h.id === 'bajie' && area ? .24 : .12;
    if (s.copies) damage *= .25;
    if (e.kind === 'scroll' && e === s.focus) damage *= 1.5;
    const dealt = damageFoe(e,damage*scale);
    const hate = e.hate.get(h) || 0;
    e.hate.set(h,Math.min(32,hate+(damage*scale)/e.max*18));
    return dealt;
  }
  function splash(h,e,coef,radius,type,slow=0,extra) {
    if (!e) return;
    effect(type,e,radius,(extra&&extra.time)||.45,extra);
    for (const u of enemies()) {
      if (u.fake || !ringTouch(u) || distance(e,u)>radius) continue;
      strike(h,u,coef,h.cfg.magic,true);
      if (slow) u.slow = Math.max(u.slow,slow);
    }
  }
  function halo(h,e) {
    const targets = enemies()
      .filter(u => u !== e && u.kind !== 'boss' && u.kind !== 'scroll' && !u.fake && ringTouch(u) && distance(e,u) <= 12)
      .sort((a,b) => distance(e,a) - distance(e,b))
      .slice(0, 2);
    effect('buddha', e, 10);
    effect('foHit', e, 10, .4);
    for (const u of targets) {
      strike(h,u,h.cfg.coef*.5,h.cfg.magic,true);
      effect('strike',u,5);
    }
  }
  /* ── 护法圈（方案甲）：硬墙、无耐久、圆心=存活英雄质心 ── */
  const ringCfg = () => XY.BALANCE.ring;
  const RING_EPS = 1e-6;
  // 怪物碰撞圆半径：唯一真源 XY.foeR（data.js）；无 data.js 的测试桩本地回退同值。
  const foeR = k => (typeof XY.foeR === 'function') ? XY.foeR(k)
    : (k === 'elite' ? 5.04 : k === 'boss' ? 6.0 : 3.6);
  const foeLim = e => s.ringR + foeR(e.kind);                     // 唯一 lim
  const ringAspect = () => (s && s.aspect) || ringCfg().aspect;
  function ringCenter() {
    const list = allies();
    if (!list.length) return s.ringC || { x: 50, y: 50 };
    let x = 0, y = 0;
    for (const h of list) { x += h.x; y += h.y; }
    return { x: x / list.length, y: y / list.length };
  }
  function ringDist(u, c) { return Math.hypot(u.x - c.x, (u.y - c.y) * ringAspect()); }
  function ringGeom() {
    const r = s.ring;
    if (!r) return null;
    if (r.formUntil <= s.t) { r.form = null; r.formMult = 1; }
    if (r.tickUntil <= s.t) r.tickMul = 1;
    if (r.rUntil <= s.t) r.rAdd = 0;
    if (r.guardUntil <= s.t) r.guard = null;
    for (const k of ['slow', 'root', 'bleed']) {
      const ed = r.edges[k];
      if (ed && ed.until <= s.t) r.edges[k] = null;
    }
    const c = ringCenter(), rad = ringCfg().r0;
    s.ringC = c; s.ringR = rad;
    return { c, r: rad };
  }
  function moveParty(dt) {
    const p=s.stick, c=s.ringC, r=s.ringR, a=ringAspect();
    s.walking=false;
    if (!c || r == null || !s.camera) return;
    if (!p && !s.offsetX && !s.offsetY) return;
    const step=24*dt;
    let dx=(p?.vx||0)*step, dy=(p?.vy||0)*step;
    // 以屏宽为统一单位。只计算迎面受力，背向撤退不减速。
    let pressure=0;
    for (const e of s.foes) {
      if (!alive(e) || e.kind==='scroll' || e.fake) continue;
      const x=e.x-c.x, y=(e.y-c.y)*a, d=Math.hypot(x,y);
      const gap=d-foeLim(e);
      if (!d || gap>step) continue;
      const toward=(dx*x+dy*y)/d;
      if (toward<=0) continue;
      if (e.kind==='boss') {
        const blocked=Math.max(0,toward-Math.max(0,gap));
        dx-=blocked*x/d; dy-=blocked*y/d;
      } else if (toward>Math.hypot(dx,dy)*.35) pressure+=e.kind==='elite'?2:1;
    }
    const drag=1+.25*pressure+.06*pressure*pressure;
    dx=clamp(c.x+dx/drag,worldMin+r,worldMax-r)-c.x;
    dy=clamp(c.y+dy/drag/a,worldMin+r/a,worldMax-r/a)-c.y;
    const distance=Math.hypot(dx,dy*a);
    if (distance<1e-7) return;
    s.walking=true;
    // 以实际屏幕位移驱动八向步态，镜头跟随或沿墙滑行时也保持一致。
    s.runDir=(Math.round(Math.atan2(dy*a,dx)*4/Math.PI)+8)%8;
    s.runPhase=(s.runPhase+distance*12/16)%12;
    if (Math.abs(dx)>1e-5) s.facing=Math.sign(dx);
    s.offsetX+=dx; s.offsetY+=dy;
    for (const h of s.team) { h.x+=dx; h.y+=dy; }
    c.x+=dx; c.y+=dy;
    s.camera.x=clamp(c.x-(s.cameraAnchor?.x ?? 0),worldMin,worldMax-100);
    s.camera.y=clamp(c.y-(s.cameraAnchor?.y ?? 0),worldMin,worldMax-100);
  }
  function ringTouch(e) {
    if (!s.ringC || s.ringR == null) ringGeom();
    if (!s.ringC || s.ringR == null) return false;
    return !e.waiting && ringDist(e, s.ringC) <= foeLim(e) + RING_EPS;
  }
  function ringSetForm(name, mult, dur) {
    const r = s.ring; if (!r) return;
    const P = ringCfg().prio;
    if (r.formUntil <= s.t) { r.form = null; r.formMult = 1; }
    const np = P[name] || 0, cp = r.form ? (P[r.form] || 0) : 0;
    if (!r.form || np > cp) { r.form = name; r.formMult = mult; r.formUntil = s.t + dur; }
    else if (np === cp) { r.formMult = Math.max(r.formMult, mult); r.formUntil = Math.max(r.formUntil, s.t + dur); }
  }
  function ringAddTick(mul, dur) {
    const r = s.ring; if (!r) return;
    if (r.tickUntil <= s.t) r.tickMul = 1;
    r.tickMul = Math.max(r.tickMul, mul);
    r.tickUntil = Math.max(r.tickUntil, s.t + dur);
  }
  // 保留附魔标记，原扩圈比例的一半转为刀圈增伤。
  function ringAddR(pct, dur) {
    const r = s.ring; if (!r) return;
    r.rAdd = Math.max(r.rUntil > s.t ? r.rAdd : 0, ringCfg().r0 * pct);
    r.rUntil = Math.max(r.rUntil, s.t + dur);
  }
  function ringGuard(kind, dur) {
    const r = s.ring; if (!r || (kind !== 'bell' && kind !== 'sand')) return;
    if (r.guardUntil <= s.t) r.guard = null;
    r.guard = kind;
    r.guardUntil = Math.max(r.guardUntil, s.t + dur);
  }
  function ringEdge(kind, dur) {
    const r = s.ring; if (!r || !(kind in r.edges)) return;
    const ed = r.edges[kind] || { dur: 0, until: 0 };
    const live = ed.until > s.t;
    r.edges[kind] = { dur: Math.max(live ? ed.dur : 0, dur), until: Math.max(live ? ed.until : 0, s.t + dur) };
  }
  function ringTick(mul, burst = false) {
    const B = ringCfg(), r = s.ring;
    if (!r) return;
    ringGeom();
    const enchant = r.rUntil > s.t ? 1 + r.rAdd / B.r0 / 2 : 1;
    const m = enchant * (mul == null ? r.formMult : mul) * (burst ? B.burst : 1) * (s.t < r.tickUntil ? r.tickMul : 1);
    const F = s.focus;
    const eSlow = r.edges.slow && r.edges.slow.until > s.t ? r.edges.slow : null;
    const eRoot = r.edges.root && r.edges.root.until > s.t ? r.edges.root : null;
    const eBleed = r.edges.bleed && r.edges.bleed.until > s.t ? r.edges.bleed : null;
    for (const e of enemies()) {
      if (e.fake || !ringTouch(e)) continue;
      if (eSlow) e.slow = Math.max(e.slow || 0, eSlow.dur);
      if (eRoot) e.root = Math.max(e.root || 0, eRoot.dur);
      if (eBleed) e.bleed = Math.max(e.bleed || 0, eBleed.dur);
      for (const h of allies()) {
        if (e.hp <= 0) break;
        const spd = 1 + (s.haste > 0 ? .4 : 0) + (s.pierce > 0 && h.id === 'wukong' ? .5 : 0);
        const scale = B.tick * spd / h.stats.interval * B.k * (s.team.length === 1 ? B.solo : 1) * m
          * (e === F ? B.focus : 1) * (e.kind === 'scroll' ? B.scroll : 1);
        strike(h, e, h.cfg.coef, h.cfg.magic, false, scale);
      }
    }
  }
  function ringBurst(mul) { ringTick(mul, true); }
  function cast(h,i) {
    const skill = h.skills[i];
    if (!skill || (Number(h.cd[i])||0)>0 || h.lock>0 || !alive(h) || !target() || s.delay) return;
    if (s.shield>0 && ['circle','dispel','flask'].includes(skill.kind) && !(alive(s.main) && ringTouch(s.main))) return;
    const dead = skill.kind === 'revive' ? s.team.find(u => !alive(u)) : null;
    if (skill.kind === 'revive' && !dead) return;
    h.cd[i] = Number(skill.cd) || 0;
    const buff = (key,seconds) => { s[key] = Math.max(s[key],seconds); };
    const free = () => allies().forEach(u => u.lock=0);
    const contacts = () => enemies().filter(e=>!e.fake && ringTouch(e));
    /* 在用 12 kind：heal/barrier/pudu/dash/rush/combo/water/thunder/bombard/taunt/circle/reflect；其余 28 个旧 kind（含 revive）保留休眠，不再新增。 */
    switch (skill.kind) {
      case 'heal': {
        heal(.18*(1+h.stats.heal/XY.BALANCE.combat.healScale)*healPenalty(),false);
        ringAddR(.30, 6);
        break;
      }
      case 'barrier':
        allies().forEach(u => {
          const shield = Math.round((u.max*.12 + u.stats.def*.08) * (s.team.length === 1 && s.id <= 3 ? .6 : 1));
          u.barrier = Math.max(u.barrier || 0, shield);
          u.barrierUntil = Math.max(u.barrierUntil || 0, s.t+4);
        });
        ringGuard('bell', 4);
        break;
      case 'boost':
        if (h.id==='tang') effect('foBoost', h, 15, .85);
        buff('boost', 8);
        break;
      case 'revive':
        dead.hp = Math.round(dead.max*.25);
        dead.healCutUntil = s.t+10;
        Object.assign(dead, { hitUntil:0, attackUntil:0, dashUntil:0, lock:0 });
        effect('heal', dead, 10);
        if (h.id==='tang') effect('foRevive', dead, 14, .95);
        break;
      case 'strike': {
        const e = target(h);
        if (!e) break;
        strike(h,e,skill.coef);
        if (skill.slow) e.slow = 3;
        break;
      }
      case 'dash': {
        ringSetForm('spike', 1.8, 6);
        break;
      }
      case 'water': {
        ringSetForm('water', 1.6, 5);
        ringEdge('slow', 5);
        break;
      }
      case 'taunt':
        h.tauntUntil = s.t+4;
        ringGuard('sand', 4);
        break;
      case 'aoe': contacts().forEach(e => { strike(h,e,skill.coef); e.bleed = 4; }); break;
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
      case 'smite': strike(h,target(h),5.5,true); break;
      case 'venom': contacts().forEach(e => {strike(h,e,1.8,true);e.bleed=10;}); break;
      case 'rush': {
        ringSetForm('spike', 1.8, 6);
        ringEdge('slow', 5);
        break;
      }
      case 'shelter': heal(.15); buff('guard',4); break;
      case 'sack': contacts().forEach(e => e.slow=8); free(); break;
      case 'gold': buff('pierce',5); buff('haste',5); break;
      case 'mercy': heal(.25); break;
      case 'flask': s.shield=0; strike(h,target(h),4.2,true); break;
      case 'dive': enemies().forEach(e => strike(h,e,2.3,false)); break;
      case 'elixir': heal(.12); buff('haste',8); break;
      case 'decoy': s.fog=0; buff('guard',5); break;
      case 'thunder': {
        ringSetForm('thunder', 1.8, 5);
        ringEdge('slow', 3);
        break;
      }
      case 'palm': enemies().forEach(e => strike(h,e,4.2,true)); break;
      case 'mirror': s.fog=0; buff('pierce',12); break;
      case 'moon': heal(.18); free(); break;
      case 'earth': buff('guard',10); strike(h,target(h),3,true); break;
      case 'circle': {
        s.shield = 0;
        ringSetForm('spike', 1.5, 6);
        break;
      }
      case 'roar': buff('haste',9); break;
      case 'light': heal(.12); enemies().forEach(e => strike(h,e,3,true)); break;
      case 'mend': heal(.2); buff('pierce',6); break;
      case 'lotus': buff('guard',8); buff('haste',8); break;
      case 'void': free(); strike(h,target(h),8,true); break;
      case 'pudu': {
        heal(.18*healPenalty(),false);
        const solo = s.team.length === 1 && s.id <= 3;
        allies().forEach(u => {
          const shield = Math.round((u.max*.12 + u.stats.def*.08) * (solo ? .6 : 1));
          u.barrier = Math.max(u.barrier || 0, shield);
          u.barrierUntil = Math.max(u.barrierUntil || 0, s.t+4);
        });
        ringGuard('bell', 4);
        ringAddR(.20, 4);
        if (solo) {
          ringSetForm('light', 2.5, 5);
        }
        break;
      }
      case 'combo': {
        ringSetForm('spike', 1.5, 5);
        ringAddTick(2, 5);
        break;
      }
      case 'bombard': {
        ringSetForm('water', 1.2, 3.2);
        s.ring.bursts = [0, .8, 1.6, 2.4].map((dt, i) => ({ at: s.t + dt, mul: 1.2, shot: i + 1 }));
        break;
      }
      case 'reflect':
        h.reflectUntil=s.t+6;
        ringSetForm('spike', 1.2, 6);
        break;
    }
    // 每个技能只保留最近一次施法；轰击由实际伤害脉冲驱动画面。
    if (skill.kind !== 'bombard') s.ring.casts[skill.id] = {at:s.t};
    if (h === s.lead) s.ring.castPulse = {hero:h.id, at:s.t};
    h.castUntil=s.t+.6;
    h.castSlot=i;
    h.attackUntil=s.t+.26;
    const light = skill.kind === 'pudu' && s.team.length === 1 && s.id <= 3;
    report(light ? '佛光普照' : skill.name);
    sound(skill === h.cfg.ult ? 'ult' : 'cast');
  }
  function turn(h,dt) {
    h.cd = h.cd.map(t => Math.max(0,t-dt));
    if (h.lock>0) { h.lock -= dt; return; }
    if (!s.auto || s.t<1.2 || s.selected===h || h.castUntil>s.t || s.delay) return;
    const ready = i => {
      const skill=h.skills[i];
      return skill && !h.cd[i];
    };
    if (!h.skills.some((_,i)=>ready(i))) return;
    // 仅自动托管择机；手动施法仍由 cast 校验冷却和目标。
    const near=enemies().filter(e=>!e.fake && ringTouch(e));
    const group=near.filter(e=>e.kind!=='scroll' && e.kind!=='boss');
    // 护经卷的任务目标也需要持续输出，但没有妖王的普攻和护盾。
    const objective=near.includes(s.main) && (boss() || s.env);
    const heavy=(boss() || s.env) && s.heavy<=.85;
    const focused=group.some(e=>e.next<=s.t+.65 && (group.length>=2 || s.team.length===1 || e.kind==='elite'));
    const bossHit=boss() && s.nextAttack<=.45 && s.heavy>4;
    const guardFree=s.ring.guardUntil<=s.t;
    const formFree=s.ring.formUntil<=s.t;
    const hp=allies().map(rate), low=Math.min(...hp);
    let slot;
    if (h.id==='tang') {
      // 前三难单人普度还会开启佛光，在妖王重击前兼作护盾和反击。
      const soloLight=s.team.length===1 && s.id<=3 && (heavy || (focused && low<.9)) && guardFree;
      const atRisk=low<.75 && (heavy || focused || bossHit) && guardFree && !ready(0);
      if (ready(2) && (low<.4 || hp.filter(v=>v<.65).length>=2 || soloLight || atRisk)) slot=2;
      else if (ready(1) && guardFree && (heavy || focused || bossHit)) slot=1;
      else if (ready(0) && (low<.75 || (low<.85 && (focused || bossHit || heavy)))) slot=0;
    } else if (h.id==='wukong') {
      if (s.shield>0) return;
      if (objective && formFree && ready(0)) slot=0;
      else if (ready(2) && (objective || group.length>=3)) slot=2;
      else if (!formFree) return;
      else if (ready(1) && (group.some(e=>e.kind==='elite') || group.length>=2 || (objective && !ready(0)))) slot=1;
      else if (ready(0) && near.length) slot=0;
    } else if (h.id==='bajie') {
      if (s.shield>0) return;
      if (ready(1) && formFree && (group.length>=4 || (objective && (s.env || s.phase>=2)))) slot=1;
      else if (ready(2) && (objective || group.length>=3) && !s.ring.bursts.length) slot=2;
      else if (ready(0) && formFree && group.filter(e=>!(e.slow>0)).length>=2 && !(s.ring.edges.slow?.until>s.t)) slot=0;
    } else if (h.id==='sha') {
      if (ready(1) && objective && (s.shield>0 || (formFree && s.phase===3 && s.heavy>5))) slot=1;
      else if (ready(0) && (guardFree || rate(h)<.6) && (heavy || focused || bossHit || (rate(h)<.6 && near.length))) slot=0;
      else if (ready(2) && rate(h)>.6 && ((objective && boss() && s.phase===3 && s.nextAttack<=.6) || (low<.4 && group.length>=2))) slot=2;
    }
    if (slot!==undefined) cast(h,slot);
  }
  function mechanism() {
    if (s.dungeon) return;
    const { id, main } = s;
    const t=s.t-s.bossAt;
    if (s.breakAt && (t >= s.breakAt || (id === 9 && rate(main) < .75 && s.cycle > 0))) {
      s.breakAt = 0;
      s.counter = true;
      s.shield = s.fog = 0;
      s.team.forEach(h => h.lock = 0);
      s.foes.filter(e => e.clone).forEach(e => { e.hp = 0; });
      report(counters[id]);
    }
    const counter = s.counter;
    const team = allies(), front = team.find(h => h.id === 'wukong') || team[0];
    const back = team[0];
    if (!boss() || !team.length) return;
    if (id === 9 && !counter && rate(main)<=1-(s.cycle+1)*.25 && s.cycle<3) {
      s.cycle++; s.shield = 8;
    }
    if (id === 7 && s.copies && t%20>10) { reveal(); s.focus = null; report('幻影散去'); }
    if (id === 61) s.weather = counter ? 0 : Math.floor(t/15)%3;
    if (t<s.pulse) return;
    const sec = s.pulse++;
    if (counter) {
      if (id === 27 || id === 80) damageFoe(main,main.max*.001);
      if (id === 36 && sec%30 === 1) s.turned = 5;
      if (id === 63 && sec%10 === 0) heal(.08);
      return;
    }
    if (id === 7 && sec%20 === 0) illusions();
    if (id === 6 && sec%12 === 1) s.fog = 5;
    if (id === 16 && sec%12 === 1) front.lock = 3;
    const touching = ringTouch(main);
    if (touching && (id === 18 || (id === 61 && s.weather === 1))) team.forEach(h => hurt(h,s.damage*.15));
    if (id === 23 && sec%14 === 1) front.lock = 4;
    if (touching && id === 27) hurt(back,s.damage*.35);
    if (id === 36 && sec%30 === 1) team[Math.floor(sec/30)%team.length].lock = 7;
    if (touching && id === 42 && sec%12<4) { back.lock = 1; hurt(back,s.damage*.6); }
    if (id === 61 && s.weather === 0 && sec%5 === 1) front.lock = 1.5;
    if (id === 61 && s.weather === 2) s.fog = 1.2;
    if (id === 63 && sec%10 === 0) main.hp = Math.min(main.max,main.hp+main.max*.08);
  }
  function attack(dt) {
    const party = allies(), foes = enemies();
    if (!party.length || !foes.length || s.turned>0) return;
    const damage = s.damage*(1+(s.phase-1)*.10);
    if (boss() || s.env) {
      s.heavy -= dt;
      if (s.heavy<=0 && !ringTouch(s.main)) s.heavy = 20-2*s.phase;
      if (s.heavy<=0) {
        const pure = s.id === 72 && !s.counter;
        party.forEach(h => hurt(h,damage*(s.id>=1 && s.id<=3 ? 14 : 2.4),true,pure));
        s.heavyN = (s.heavyN||0) + 1;
        if (s.heavyN % 2 === 0) party.forEach(h => { h.barrier = 0; h.barrierUntil = 0; });
        if (s.heavyN % 3 === 0) s.healCutUntil = s.t + 6;
        party.forEach(h => { h.dotUntil = s.t + 4; h.dotDps = damage * .25; });
        if (s.id === 8 && s.form !== '龟甲') party[0].lock = 2;
        s.heavy = 20-2*s.phase;
        report(s.form === '龟甲' && !pure ? '龟甲挡住' : '重击落下');
        sound('hurt');
      }
    }
    if (s.env || !allies().length) return;
    approach(dt,party,foes);
    if (!boss()) return;
    s.nextAttack -= dt*(foes[0].slow>0 ? .6 : 1);
    if (s.nextAttack>0) return;
    s.nextAttack += s.phase === 3 ? 1.15 : 1.45;
    const unit = party[s.round++ % party.length];
    if (alive(s.main) && ringTouch(s.main)) {
      if (s.id === 45 && !s.counter) party.forEach(h => hurt(h,damage*.6));
      else { s.main.attackUntil=s.t+.3; hurt(unit,damage*1.9,false,false,s.main); }
    }
    foes.forEach(e => { if (e.clone && alive(e) && ringTouch(e)) hurt(unit,e.clone.stats.atk*(s.id === 80 ? 1.2 : .45)); });
  }
  function advance(dt) {
    s.formCd = Math.max(0,s.formCd-dt);
    if (s.delay) {
      s.delay -= dt;
      s.t += dt;
      s.effects = s.effects.filter(f => f.until > s.t);
      if (s.delay<=0) {
        if (s.wave === 3) return finish(true);
        s.wave++;
        heal(.05);
        begin();
      }
      return;
    }
    s.t += dt;

    for (const key of ['guard','haste','pierce','shield','turned','fog','boost']) s[key] = Math.max(0,s[key]-dt);
    s.effects=s.effects.filter(f=>f.until>s.t);
    if (!s.main) spawn();
    if (s.auto && !s.formCd && s.foes.length) {
      const want = recommend();
      if (want !== s.form) switchForm(want);
    }
    for(const h of allies()) {
      if(h.dashUntil>s.t && !s.shift) continue;
      const [x,y]=home(h), k=s.shift ? Math.min(1,dt/Math.max(.001,s.formCd-2.4+dt)) : Math.min(1,dt*6);
      h.x+=(x-h.x)*k;h.y+=(y-h.y)*k;
    }
    if(s.formCd<=2.4)s.shift=null;
    ringGeom();
    moveParty(dt);
    if (boss()) mechanism();
    while (s.ring.bursts.length && s.ring.bursts[0].at <= s.t) {
      const b = s.ring.bursts.shift();
      ringBurst(b.mul);
      s.ring.casts.jiuchi = {at:s.t,shot:b.shot};
    }
    while (s.t >= s.ring.next) { ringTick(); s.ring.next += XY.BALANCE.ring.tick; }
    tally().time+=dt;
    if(recommend()===s.form)s.stats.matched+=dt;
    enemies().forEach(e => {
      if (e.fake) return;
      if ((e.bleed>0 || e.root>0 || e.slow>0) && !ringTouch(e)) {
        e.bleed = e.root = e.slow = 0;
        return;
      }
      if (e.bleed>0) { e.bleed -= dt; damageFoe(e,dt*30); }
      if (e.root>0) e.root -= dt;
      e.slow -= dt;
    });
    allies().forEach(h => turn(h,dt));
    for (const h of allies()) {
      if (h.dotUntil > s.t) {
        if (!alive(s.main) || !ringTouch(s.main)) {
          h.dotUntil = h.dotAcc = 0;
          continue;
        }
        const a2 = 150 + 10*s.stage.lv;
        h.dotAcc = (h.dotAcc||0) + h.dotDps*dt*a2/(a2 + h.stats.def)*(s.items?.guard ? .7 : 1);
        const tick = Math.floor(h.dotAcc);
        h.dotAcc -= tick;
        if (tick > 0) {
          h.hp = Math.max(0, h.hp - tick);
          markHit(h);
          if (!h.hp) { if (s.selected === h) s.selected = null; report(h.cfg.name+'倒下'); }
        }
      }
    }
    if (!alive(s.focus)) s.focus = null;
    if (!allies().length) return finish(false);
    s.foes=enemies();
    if (!s.main && !s.dungeon) {
      for (let i=0; i<Math.min(4,s.foes.length); i++) s.foes[i].waiting=false;
    }
    if(!s.main && !s.foes.length){
      if(s.spawned<s.count)return;
      if(s.wave===3){summonBoss();return;}
    }
    if (!s.foes.length || (s.copies && !alive(s.main))) {
      releaseStick();
      s.delay = 1.6;
      s.earned = Math.round(s.total*[0,.2,.5,1][s.wave]);
      snapshotExp();
      report(s.wave === 3 ? '功成' : '此段已过');
      return;
    }
    s.phase = remaining()<.3 ? 3 : remaining()<.65 ? 2 : 1;
    attack(dt);
    if (!allies().length) finish(false);
  }
  function frame(now) {
    if (!s || s.paused || s.over || s.usingItem) return;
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
    if(!s.main)return 1-s.kills/s.count;
    return s.foes.reduce((sum,e) => sum+(e.fake || e.clone ? 0 : e.hp),0)/s.initial;
  }
  function recommend(){
    if (s.main) return s.heavy<=6?'龟甲':(s.fog || s.id===51)?'雁行':s.env?'锋矢':'锥形';
    if (s.foes.some(e=>e.kind==='assassin' && e.x<s.offsetX+33 && e.y>s.offsetY+32 && e.y<s.offsetY+70)) return '龟甲';
    if (allies().some(h => rate(h)<.35)) return '龟甲';
    const dense = Math.max(8, s.team.length*6) - (s.form==='雁行'?2:0);
    if (s.foes.length >= dense) return '雁行';
    return s.foes.some(e=>e.kind==='healer'||e.kind==='summoner'||e.kind==='hexer'||e.kind==='breaker'||e.kind==='elite')?'锥形':'锋矢';
  }
  function switchForm(name) {
    if (!formNames.includes(name) || name === s.form) return false;
    s.form = name; s.shift = true; s.stats.switches++;
    s.formCd = 3;
    s.statusUntil = 0;
    return true;
  }
  function frontTurn(foes){
    const f=s.front;
    if(s.t>=f.charge){
      f.charge+=8;
      const line=foes.filter(e=>alive(e) && !e.waiting).sort((a,b)=>ringDist(a,s.ringC)-ringDist(b,s.ringC));
      const moving=line.filter(e=>!ringTouch(e));
      const rush=moving.concat(line.filter(ringTouch)).slice(0,2);
      for(const e of rush)e.rushUntil=f.charge;
    }
    if(s.t<f.next)return null;
    let turn=null;
    for(const e of foes){
      if(!alive(e)||s.t<e.next||!ringTouch(e))continue;
      const rush=e.rushUntil>s.t, priority=turn && turn.rushUntil>s.t;
      if(!turn || (rush && !priority) || (rush===priority && e.next<turn.next))turn=e;
    }
    if(turn)f.next=s.t+f.interval/f.seats;
    return turn;
  }
  function approach(dt,party,foes){
    const sand=party.find(h=>h.id==='sha');
    ringGeom();
    const turn=s.front && frontTurn(foes);
    // 1) 目标（滞回）/ 技能 / 走位 / 隔圈攻
    for(let i=0;i<foes.length;i++){
      const e=foes[i];
      if(!alive(e))continue;
      const cfg=XY.BATTLE_FOES[e.kind];
      let unit, best=-Infinity;
      for(const h of party){
        if(!alive(h))continue;
        const score=(e.hate.get(h)||0)-distance(h,e)+(e.target===h?3:0)+(e.kind==='assassin' && h.id==='tang'?65:0)+(h===sand?(h.tauntUntil>s.t && distance(h,e)<24 && ringTouch(e)?120:s.form==='龟甲'?20:4):0);
        if(score>best){unit=h;best=score;}
      }
      if(!unit)return;
      e.target=unit;
      if(s.t>=e.ability){
        e.ability=s.t+5;
        if(e.kind==='healer') for(const u of foes)if(alive(u)&&distance(e,u)<16)u.hp=Math.min(u.max,u.hp+u.max*.09);
        if(e.kind==='summoner'&&!e.called&&s.foes.length+s.refills.length<s.limit){
          e.called=true;
          s.foes.push(s.dungeon ? makeFoe('normal',e.x,e.y,s.mobHp) : spawnInView('normal',98,51,s.mobHp,{waiting:s.foes.length>=4}));
        }
      }
      const touch=ringTouch(e);
      if(e.kind==='assassin' && e.x<=unit.x) e.flankDone=true;
      const rush=e.rushUntil>s.t;
      const flank=!s.front && e.kind==='assassin' && !e.flankDone && unit!==sand && e.x>unit.x;
      const goal=flank?{x:Math.max(worldMin+3,s.offsetX+26),y:clamp(s.offsetY+(e.y<s.offsetY+50?22:80),worldMin+3,worldMax-3)}:unit;
      const d=distance(e,goal);
      if(e.kind!=='scroll' && !touch && !(e.root>0) && d>.01){
        const approach=(e.mob && s.id>4 ? 1.4 : 1)*(rush ? 2.5 : 1);
        const k=Math.min(1,dt*cfg.speed*approach*(e.slow>0?.45:1)/Math.max(.01,d));
        e.x+=(goal.x-e.x)*k;e.y+=(goal.y-e.y)*k;
      }else if(touch && e.kind!=='boss' && e.kind!=='scroll' && s.t>=e.next && (!s.front || e===turn)){
        e.next=s.t+(s.front ? s.front.interval : 1.6); e.attackUntil=s.t+.3;
        const coef = s.id<=3 ? .10 : e.kind==='normal' ? .032 : e.mob ? .022 : .07;
        // 高血量时施压，受伤后逐渐收回加伤，避免连续集火击倒同一名英雄。
        const threshold = s.id<=9 ? .55 : .45;
        const pressure = s.front ? 1 + (s.id<=9 ? 2.2 : 1.9)*clamp((unit.hp/unit.max-threshold)/(1-threshold),0,1) : 1;
        const hit = s.damage*cfg.atk*coef*(s.main ? 1 : s.mobPressure)*(isVanguard(e.kind) ? 1.3 : 1)*pressure*(rush ? 1.6 : 1);
        if(rush)e.rushUntil=0;
        // 首卷小怪对高血量主角猛攻，随着血量下降收回加伤，避免围攻秒杀。
        const press = !rush && s.id<=9 && s.wave<3 && unit.id==='tang';
        const extra = press ? Math.min(hit*9, Math.max(0,unit.hp-unit.max*.85)) : 0;
        hurt(unit,hit+extra,false,false,e);
        if(e.kind==='hexer')unit.healCutUntil=s.t+3;
        if(e.kind==='breaker'){unit.barrier=0;unit.barrierUntil=0;}
      }
    }
    // 分离前记录触圈怪（替代 pinned）：触圈/圈内怪经分离推离后仍需贴回 lim（保留切向滑开）；scroll 豁免
    const wasTouch=new Set();
    if(s.ringC && s.ringR!=null) for(const e of foes)
      if(alive(e) && e.kind!=='scroll' && ringDist(e,s.ringC)<=foeLim(e)+RING_EPS) wasTouch.add(e);
    // 2) 成对对称分离（2 轮；环度量圆碰圆 r_p+r_q；任一 flying/scroll 跳过）
    const A=ringAspect();
    for(let round=0;round<2;round++) for(let a=0;a<foes.length;a++){
      const p=foes[a];
      if(!alive(p)||p.kind==='flying'||p.kind==='scroll')continue;
      for(let b=a+1;b<foes.length;b++){
        const q=foes[b];
        if(!alive(q)||q.kind==='flying'||q.kind==='scroll')continue;
        const lim=foeR(p.kind)+foeR(q.kind);
        let dx=p.x-q.x, dy=(p.y-q.y)*A;
        if(Math.abs(dx)>=lim||Math.abs(dy)>=lim)continue;
        let d=Math.hypot(dx,dy); if(d>=lim)continue;
        if(d<1e-4){ const g=((p.seq*5+q.seq)%16)/16*Math.PI*2;
          dx=Math.cos(g)*1e-4; dy=Math.sin(g)*1e-4; d=1e-4; }
        const k=(lim-d)*.5/d;
        p.x+=dx*k; p.y+=dy*k/A; q.x-=dx*k; q.y-=dy*k/A;
      }
    }
    // 3) 边界与含入：clamp 仅作候选、contain 一次写回、墙优先不二次 clamp（scroll 不参与）
    function settle(e){
      const c=s.ringC, lo=worldMin+3, hi=worldMax-3;
      const x=clamp(e.x,lo,hi), y=clamp(e.y,lo,hi);
      if(!c||s.ringR==null){ e.x=x; e.y=y; return; }
      const lim=foeLim(e)+(e.waiting ? 12 : 0), a=ringAspect();
      const dx=x-c.x, dy=(y-c.y)*a, d=Math.hypot(dx,dy);
      if(d>=lim-RING_EPS && !wasTouch.has(e)){ e.x=x; e.y=y; return; }
      let tx, ty;
      if(d<1e-4){ const g=(((e.seq%16)+.5)/16)*Math.PI*2;
        tx=c.x+lim*Math.cos(g); ty=c.y+lim*Math.sin(g)/a; }
      else { const k=lim/d; tx=c.x+dx*k; ty=c.y+dy*k/a; }
      if(ty<lo||ty>hi){
        ty=clamp(ty,lo,hi);
        const delta=(tx>=c.x?1:-1)*Math.sqrt(Math.max(0,lim*lim-Math.pow((ty-c.y)*a,2)));
        tx=c.x+delta;
        if(tx<lo||tx>hi) tx=c.x-delta;
      } else if(tx<lo||tx>hi){
        tx=clamp(tx,lo,hi);
        const delta=(ty>=c.y?1:-1)*Math.sqrt(Math.max(0,lim*lim-Math.pow(tx-c.x,2)))/a;
        ty=c.y+delta;
        if(ty<lo||ty>hi) ty=c.y-delta;
      }
      e.x=tx; e.y=ty;
    }
    for(const e of foes){
      if(!alive(e)||e.kind==='scroll')continue;
      settle(e);
    }
    // 少量敌人可能长时间错开刀尖，首次接触仍需反馈。
    let sfxFoe=null, sfxPri=-1;
    for(const e of foes){
      if(!alive(e)||e.kind==='scroll')continue;
      const on=!e.fake && ringTouch(e);
      if(!on){ e.touchSfx=false; continue; }
      if(e.touchSfx)continue;
      e.touchSfx=true;
      if(s.t-(e.touchSfxAt ?? -9)<0.4)continue;
      const pri=e.kind==='boss'?2:e.kind==='elite'?1:0;
      if(pri>sfxPri){ sfxPri=pri; sfxFoe=e; }
    }
    if(sfxFoe){
      sfxFoe.touchSfxAt=s.t;
      const m=sfxFoe.kind==='boss'?{v:1.1,p:.74}:sfxFoe.kind==='elite'?{v:1.0,p:.88}:{v:.85,p:1};
      const pitch=m.p*(1+((sfxFoe.seq%5)-2)*0.012);
      sound('ringDing', m.v, { pitch });
      s.contactAt = s.t;
    }
  }
  const itemLabels = { peach:'回血', revive:'复活', attack:'强攻', guard:'减伤' };
  function canUseItem(id, wallet) {
    if (!Object.hasOwn(itemLabels,id) || !(wallet?.items?.[id] > 0) || s.items[id] || s.delay || s.usingItem) return false;
    if (id === 'peach') return s.team.some(h => alive(h) && h.hp < h.max);
    if (id === 'revive') return s.team.some(h => !alive(h));
    return true;
  }
  function renderItems(wallet = XY.Cloud?.ingots?.()) {
    const bar = $('.battle-items');
    if (!bar) return;
    if (bar.hidden !== !wallet) bar.hidden = !wallet;
    if (!wallet) return;
    if (!bar.children.length) bar.innerHTML = Object.entries(itemLabels).map(([id,name]) =>
      `<button data-do="battle-item" data-battle-item="${id}">${XY.Glyph.render(name)} <span data-gx-keep></span></button>`).join('');
    for (const b of bar.children) {
      const id = b.dataset.battleItem;
      const label = s.usingItem === id ? '…' : s.items[id] ? (id === 'revive' ? '已用' : '生效') : '×'+(wallet.items[id] || 0);
      if (b.dataset.count !== label) {
        b.dataset.count = label;
        b.querySelector('[data-gx-keep]').textContent = label;
        b.setAttribute('aria-label', itemLabels[id]+' '+label);
      }
      b.disabled = !canUseItem(id,wallet);
    }
  }
  async function useItem(id) {
    if (!canUseItem(id,XY.Cloud?.ingots?.())) return;
    const battle = s;
    s.usingItem = id;
    cancelAnimationFrame(raf);
    releaseStick();
    renderItems();
    let wallet;
    try {
      wallet = await XY.Cloud.trade('use',id);
      if (s !== battle || s.over) return;
      if (id !== 'peach') s.items[id] = true;
      const dead = s.team.find(h => !alive(h));
      const point = XY.State.get().run?.point;
      for (const h of s.team) {
        if (id === 'revive' && h === dead) h.hp = h.max;
        else if (id === 'peach' && alive(h) && h.hp < h.max) h.hp = Math.min(h.max,h.hp+Math.round(h.max*.5));
        else continue;
        effect('heal',h,10);
        const saved = point?.team?.[h.id];
        if (saved) saved.hp = Math.max(saved.hp,h.hp);
      }
      if (point) {
        point.items = {...s.items};
        if (!XY.State.save(s.expBase)) XY.UI.toast('检查点未保存，请检查存储空间');
      }
      report(itemLabels[id]+'生效');
    } catch (err) {
      if (s === battle) XY.UI.toast(err.message || '使用失败');
    } finally {
      if (s === battle && !s.over) {
        s.usingItem = null;
        renderItems(wallet);
        if (!s.paused) {
          last = performance.now();
          raf = requestAnimationFrame(frame);
        }
      }
    }
  }
  function mount() {
    const bg = s.bg || (s.env ? 5 : (s.id-1)%9+1);
    root.innerHTML = `
      <div class="bt-head"><strong class="bt-title"></strong><span>${XY.Glyph.render('西行')}</span></div>
      <div class="bt-area">
        <div class="bt-bar"><span class="bt-name"></span><span class="bt-percent" data-gx-keep></span><div class="bt-track"><i></i></div></div>
        <div class="bt-notice" data-gx-keep></div>
        <div class="bt-ground" style="background-image:linear-gradient(#f4ecd329,#f4ecd34d),url('assets/bg/s${bg}.webp')"></div>
        <div class="bt-focus" data-gx-keep></div>
        <div class="bt-forms">${formNames.map(name=>`<button class="bt-form has-ico" data-do="form" data-id="${name}" aria-label="${name}阵">${uiIco(FORM_ICO[name])}<span class="btn-tx">${XY.Glyph.render(name)}</span></button>`).join('')}</div>
      </div>
      <div class="bt-hud">
        <div class="bt-log" data-gx-keep></div>
        <div class="battle-items" hidden></div>
        <div class="bt-party">${XY.HERO_ORDER.map(id => {
          const kit = s.team.find(u => u.id === id)?.skills || [];
          const slots = [0, 1, 2].map(i => `<i>${icon(kit[i])}</i>`).join('');
          const lvNow = XY.State.expInfo ? XY.State.expInfo().level : 1;
          const hudLabel = ({tang:'唐 · 辅助',wukong:'悟 · 物攻',bajie:'戒 · 法攻',sha:'净 · 防御'})[id];
          return `<button data-do="select" data-id="${id}" aria-label="${XY.HEROES[id].name} Lv.${lvNow}">
          <img alt="" src="${XY.portrait(id, XY.Fashion ? XY.Fashion.skinFor(XY.State.get(), id) : null)}"><b>${XY.Glyph.render(hudLabel)} <span class="bt-lv">Lv.${lvNow}</span></b><div class="bt-track"><i></i></div><div class="bt-track bt-exp"><i></i></div>
          <div class="bt-dots">${slots}</div></button>`;
        }).join('')}</div>
        <div class="bt-legend" data-gx-keep>点头像施法</div>
        <div class="bt-skills" hidden>${skillSlotNames.map((slot,i) => `<button class="bt-skill has-ico" data-do="skill" data-id="${i}" aria-label="${slot}"><span class="bt-sk-ico" aria-hidden="true"></span><span class="btn-tx"></span></button>`).join('')}</div>
        <div class="bt-controls"><button class="has-ico" data-do="pause">${uiIco('pause','停')}<span class="btn-tx">${XY.Glyph.render('暂停')}</span></button><button class="has-ico" data-do="speed">${uiIco('speed','速')}<span class="btn-tx">${XY.Glyph.render('× ' + s.speed)}</span></button><button class="has-ico" data-do="mode">${uiIco('auto','控')}<span class="btn-tx"></span></button></div>
      </div>
      <div class="bt-pause" hidden><div><strong>${XY.Glyph.render('暂歇片刻')}</strong><p>${XY.Glyph.render('撤退将按失败结算')}</p><button class="has-ico" data-do="quit">${uiIco('back','返')}<span class="btn-tx">${XY.Glyph.render('撤退')}</span></button><button class="has-ico" data-do="resume">${uiIco('march','征')}<span class="btn-tx">${XY.Glyph.render('继续西行')}</span></button></div></div>`;

    // 默认与换装立绘共用各自的头肩区域：[左，上，边长]，单位为原图像素。
    const headCrops = {
      tang: [22, 6, 410], wukong: [88, 4, 414],
      bajie: [30, 20, 342], sha: [52, 0, 350]
    };
    XY.HERO_ORDER.forEach(id => {
      const card = $(`[data-id="${id}"]`), h = s.team.find(u => u.id === id);
      const src = window.Figurines?.url(id, XY.Fashion?.skinFor(XY.State.get(), id));
      if (src) {
        const image = new Image();
        image.onload = () => {
          const [x, y, size] = headCrops[id];
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 252;
          canvas.getContext('2d').drawImage(image, x, y, size, size, 0, 0, canvas.width, canvas.height);
          card.querySelector('img').src = canvas.toDataURL();
        };
        image.src = src;
      }
      if (!h) { card.disabled = true; return; }
      h.card = card;

      h.hpBar = card.querySelector('.bt-track i');
      h.expBar = card.querySelector('.bt-exp i');
      h.expTrack = card.querySelector('.bt-exp');
      h.lvTag = card.querySelector('.bt-lv');
      h.dots = card.querySelectorAll('.bt-dots i');
    });
  }
  function notice() {
    if (s.delay) return s.wave === 3 ? '功成' : '整装出发';
    if (s.warning) return `${s.env ? '巨浪' : '重击'}${Math.ceil(s.heavy)}s·${s.form === '龟甲' ? '就位' : '切龟甲'}`;
    if (s.front && s.t>=s.front.charge-.8) return '前方冲锋·注意防御';
    if (s.env) return '护经卷 · 点卷加速';
    if (!boss()) return {雁行:'密群·横扫',锋矢:'正面·攻守',锥形:'集火特殊妖',龟甲:'护住唐僧'}[s.advice];
    if (s.copies) return '点有影真身';
    if (s.shield) return '星盾·法宝可破';
    if (s.id === 61 && !s.counter) return '三犀·'+['寒冰','灼热','沙尘'][s.weather || 0];
    if (s.breakAt) return `${s.stage.need}·${Math.ceil(s.breakAt-s.t+s.bossAt)}s`;
    if (s.counter) return counters[s.id];
    if (s.id === 7) return '真身·留意白骨爪';
    return patterns[s.id] || ['','初战·防重击','变招·加速','猛攻·全力'][s.phase];
  }
  function text(sel,value) {
    const node = $(sel);
    if (!node) return;
    if (/bt-(log|notice|focus|legend|percent)|bt-lv/.test(sel)) node.textContent = value;
    else XY.Glyph.setText(node, value);
  }
  function render() {
    const { form, wave, selected, auto, focus } = s;
    renderItems();
    if (!alive(s.lead)) s.lead = s.team.find(h => h.id === 'wukong' && alive(h)) || s.team.find(alive);
    const clash=XY.Field.draw(s);
    if(clash && s.t-s.contactAt>=.08) sound('ringDing',clash.priority ? 1 : .85,{pitch:clash.pitch});
    s.advice=recommend();
    text('.bt-title',s.stage.name+' · 第'+s.wave+'段');
    s.warning = !s.delay && (boss() || s.env) && s.heavy<=6;
    if (!s.over) XY.Music?.battleUpdate?.(wave, s.phase, s.warning,
      s.team.some(h => alive(h) && rate(h) < .3), s.counter, s.weather, s.delay > 0,
      s.id === 6 ? s.fog > 0 : s.id === 8 ? s.form !== '龟甲' : s.id !== 51 || s.form !== '雁行');
    const progress = s.env ? 1-remaining() : remaining();
    text('.bt-name',(s.env ? tasks[wave-1] : boss() ? s.stage.boss : (s.opts && s.opts.waveNames ? s.opts.waveNames[wave-1] : (wave === 1 ? '山道伏兵' : '巡山精英')))+' · '+s.stage.elem);
    text('.bt-percent',s.main?Math.ceil(progress*100)+'%':`击杀 ${s.kills}/${s.count}`);
    $('.bt-bar i').style.width = (progress*100)+'%';
    text('.bt-notice',notice());
    $('.bt-notice').classList.toggle('bt-warn',(s.warning && form !== '龟甲') || !!(!s.delay && s.front && s.t>=s.front.charge-.8));
    for(const b of $('.bt-forms').children){
      b.classList.toggle('active',b.dataset.id===form);
      b.classList.toggle('advised',b.dataset.id===s.advice);
      b.disabled=!!s.formCd;
    }
    const f=tally();
    const lv = XY.State.expInfo ? XY.State.expInfo() : { level:1, exp:0, need:1, pct:0, maxed:false };
    const lvText = 'Lv.' + lv.level;
    text('.bt-focus',`荐·${s.advice}　${form}·${formations[form].tip}`+(s.auto?' · 自动跟随':'')+(s.auto&&selected?` · 手动接管${selected.cfg.name}`:'')+(s.formCd?` · ${Math.ceil(s.formCd)}s`:''));
    text('.bt-log',`${form}　伤 ${Math.round(f.damage)} · 杀 ${f.kills}`);
    const expPct = lv.maxed ? 100 : Math.round(lv.pct*1000)/10;
    s.team.forEach(h => {
      h.card.classList.toggle('critical',alive(h)&&rate(h)<.3);
      h.card.classList.toggle('bt-picked',h === selected);
      const casting = alive(h) && h.castUntil > s.t;
      h.card.classList.toggle('bt-atk-pulse', casting);
      h.card.classList.toggle('bt-lead',h === s.lead);
      h.card.classList.toggle('bt-casting', casting);
      h.card.disabled = !alive(h);
      h.hpBar.style.width = rate(h)*100+'%';
      if (h.expBar) h.expBar.style.width = expPct+'%';
      if (h.expTrack) h.expTrack.classList.toggle('maxed',!!lv.maxed);
      if (h.lvTag && h.lvTag.textContent !== lvText) h.lvTag.textContent = lvText;
      if (typeof h.card.setAttribute === 'function') {
        const aria = h.cfg.name + ' ' + lvText;
        if (h.card.getAttribute('aria-label') !== aria) h.card.setAttribute('aria-label', aria);
      }
      h.skills.forEach((skill,i) => {
        const cdLeft = Number(h.cd[i]) || 0;
        const ready = !!(skill && alive(h) && cdLeft <= 0 && h.lock <= 0 && s.foes.length && !s.delay);
        if (h.dots[i]) {
          h.dots[i].classList.toggle('bt-ready',ready);
          h.dots[i].classList.toggle('bt-wait',!!skill && !ready);
          h.dots[i].classList.toggle('bt-fired',h.castUntil>s.t && h.castSlot===i);
          if (skill && !ready) h.dots[i].style.setProperty('--fill',`${360*(1-cdLeft/(Number(skill.cd)||1))}deg`);
        }
        if (h === selected) {
          const b = $('.bt-skills').children[i];
          if (!b) return;
          // 3D 技能图标：仅当本命/战技/绝技对应的图标 id 变化时重写 innerHTML（rAF 每帧 render，dataset.sk 守卫防 DOM churn）。
          const sk = (XY.SkillIcon && XY.SkillIcon.iconId) ? (XY.SkillIcon.iconId(skill) || '-') : '-';
          if (b.dataset.sk !== sk) {
            b.dataset.sk = sk;
            const ico = b.querySelector('.bt-sk-ico');
            if (ico) ico.innerHTML = (XY.SkillIcon && XY.SkillIcon.html) ? XY.SkillIcon.html(skill) : '';
          }
          // 四态互斥（优先级写死）：未得 > 受制 > 冷却 > 就绪；类名只挂 button 自身。
          const st = !skill ? '' : h.lock>0 ? 'locked' : cdLeft>0 ? 'cool' : ready ? 'ready' : '';
          if (b.dataset.st !== st) {
            b.dataset.st = st;
            b.classList.toggle('bt-sk-ready',st === 'ready');
            b.classList.toggle('bt-sk-cool',st === 'cool');
            b.classList.toggle('bt-sk-locked',st === 'locked');
          }
          // 冷却遮罩：--skfill 为「剩余」角（与 .bt-dots 的 --fill「已恢复」角方向相反，不得共用），仅 cooling 态有意义。
          const deg = st === 'cool' ? 360 * Math.min(1,Math.max(0,cdLeft / (Number(skill && skill.cd) || 1))) : 0;
          const f = String(Math.round(deg));
          if (b.dataset.f !== f) {
            b.dataset.f = f;
            b.style.setProperty('--skfill',deg.toFixed(1)+'deg');
          }
          b.disabled = !ready;
          const label = !skill ? '未得' : h.lock>0 ? '受制' : cdLeft>0 ? Math.ceil(cdLeft)+'s' : skill.name;
          const tx = b.querySelector('.btn-tx');
          if (tx) XY.Glyph.setText(tx, label);
          const aria = (skillSlotNames[i] || '技能') + ' · ' + label;
          if (b.getAttribute('aria-label') !== aria) b.setAttribute('aria-label', aria);
        }
      });
    });
    $('.bt-skills').hidden = !selected;
    $('.bt-legend').hidden = !!selected;
    text('.bt-legend',s.statusUntil>s.t?s.status:focus?`集火·${focus.name}`:auto?'自动托管':'点头像施法');
    text('[data-do="mode"] .btn-tx',auto ? '自动' : '手动');
    text('[data-do="speed"] .btn-tx','× '+s.speed);
  }
  function click(event) {
    const b = event.target.closest('button[data-do]');
    if(!s || s.over || s.usingItem)return;
    if (!b && !s.paused && !s.delay && event.target.closest('.bt-ground')) {
      if (s.dragged || s.stick) return;
      const e=XY.Field.pick(event,s);
      if(e && s.copies && !e.fake)reveal();
      else {s.focus=s.focus===e?null:e;if(e?.fake)report('幻影无伤');}
      return render();
    }
    if (!b || b.disabled) return;
    const {do:action,id} = b.dataset;
    if (s.paused) {
      if (action === 'quit') return finish(false);
      if (action === 'resume') {
        s.paused = false;
        $('.bt-pause').hidden = true;
        XY.Music?.duck(false);
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
      return;
    }
    if (action === 'pause') return pause();
    if (action === 'battle-item') return useItem(b.dataset.battleItem);
    if (action === 'mode') { s.auto = !s.auto; s.selected = null; XY.UI.mode(s.auto); }
    if (action === 'speed') {
      s.speed = [2,4,6][([2,4,6].indexOf(s.speed) + 1) % 3];
      if (XY.Settings?.get) { XY.Settings.get().speed = s.speed; XY.Settings.save(); }
    }
    if (action === 'form' && !s.formCd && !s.delay) switchForm(id);
    if (action === 'select') {
      const hero = s.team.find(h => h.id === id && alive(h));
      if (!hero) return;
      s.lead = hero;
      s.selected = s.selected === hero ? null : hero;
    }
    if (action === 'skill' && s.selected) {cast(s.selected,+id);s.selected=null;}

    render();
  }
  // 假设正面持续集火、物法各半，按冷却估算治疗与护盾，不计走位和临时增益。
  function estimate(stage, heroes, stats, formation) {
    const {combat:c, ring, enemyScale} = XY.BALANCE, form = formations[formation];
    const armor = c.armorBase + c.armorLv*stage.lv;
    const defense = (c.defBase + c.defLv*stage.lv)*enemyScale.def;
    const solo = heroes.length === 1, monk = stats[heroes.indexOf('tang')];
    const {skill, third, ult} = XY.HEROES.tang;
    let dps = 0, ehp = 0, hps = 0;
    heroes.forEach((id,i) => {
      const h = XY.HEROES[id], u = stats[i];
      const atk = u.atk + (u.magic-60)*(h.magic ? .8 : c.magicMix);
      const crit = 1 + u.crit/100*(.65 + u.critDmg/100);
      const cone = formation === '锥形';
      dps += atk*h.coef/u.interval * armor/(armor+defense*(h.magic ? .8 : 1))
        * crit*XY.elemRate(h.elem,stage.elem)*form.atk*(cone && id==='wukong' ? 1.5 : 1);
      const taken = cone && (id==='tang' || id==='bajie') ? 1.25 : form.taken;
      const mitigation = .5*armor/(armor+u.def) + .5*armor/(armor+u.mdef);
      ehp += u.hp/(mitigation*taken*XY.elemRate(stage.elem,h.elem));
      if (monk) {
        hps += .18*u.hp*((1+monk.heal/c.healScale)/skill.cd + 1/ult.cd)
          + (.12*u.hp+.08*u.def)*(1/third.cd + 1/ult.cd);
      }
    });
    return { dps:dps*ring.k*ring.focus*(solo ? ring.solo : 1), ehp,
      hps:hps*(solo && stage.id<=3 ? .6 : 1) };
  }

  function recommendedStats(stage) {
    const target = XY.State.stageTarget(stage.id);
    return {...target, ...estimate(stage, target.heroes, target.stats, '锋矢')};
  }

  function enemyBudget(stage) {
    const {id} = stage, {dps, ehp, hps} = recommendedStats(stage);
    const cfg = XY.BALANCE.enemy, volume = Math.ceil(id/9);
    // 将持续集火秒伤折为实际接敌输出；治疗和盾按约 40 秒有效利用量折算。
    const uptime = id<=3 ? .25 : [.45,.59,.59,.54,.51,.47,.44,.39,.43][volume-1];
    const pressure = id<=3 ? .005 : [.003,.006,.007,.007,.007,.007,.006,.005,.0045][volume-1];
    const hp = dps*uptime*(id%9===0 ? cfg.trialHp : 1);
    const hit = (ehp + 40*hps)*pressure*(id%9===0 ? cfg.trialDmg : 1);
    // 保留原关卡机制和远程调参的安全范围，避免个别五行组合造成难度突跳。
    const limit = (value, ref) => Math.max(.88*ref, Math.min(1.12*ref, value));
    // 固定卷内压力：后期护盾、群疗和防御叠加，原伤害不足以消耗队伍。首三难和经卷保留教学/收尾强度。
    const stress = id<=3 || id===81 ? 1 : id<=6 ? 2.65 : id===7 ? 1.5 :
      [2.9,1.14,1.13,1.17,1.21,1.28,1.65,2.18,2.65][volume-1];
    // 每卷以缓冲关开场，中后段交替安排强化关，卷末试炼另有加成。
    const rhythm = id<=9 || id===81 ? 1 : [.86,1.10,1.18,1.08,1.23,.92,1.10,1.16,1.03][(id-1)%9];
    return { dps:limit(hp, XY.enemyAnchor(id)), damage:limit(hit, XY.enemyDamage(id))*stress*rhythm };
  }

  function stagePower(stage, formation) {
    const {heroes, level} = XY.State.get(), recommended = recommendedStats(stage);
    const current = estimate(stage, heroes, heroes.map(XY.State.heroStats), formation);
    let count = 0, quality = 0, enhance = 0;
    for (const id of heroes) for (const slot of XY.SLOTS) {
      const item = XY.State.wornItem(id,slot.id);
      if (!item) continue;
      count++;
      quality += item.q;
      enhance += XY.State.slotLv(id,slot.id);
    }
    const d = current.dps/recommended.dps, e = current.ehp/recommended.ehp;
    const h = recommended.hps ? current.hps/recommended.hps : 1;
    const base = d**.45 * e**.35;
    const ratio = recommended.hps ? base*h**.2 : base**(1/.8);
    const tier = [.7,.85,.95,1.05,1.2,1.5].filter(x => ratio>=x).length;
    const gaps = [];
    if (d < .75) gaps.push('输出不足，优先强化武器');
    if (e < .7) gaps.push('生存不足，优先强化衣装');
    if (h < .6) gaps.push('续航不足，补生命或治疗');
    return { ratio, gaps, difficulty:['极难','困难','挑战','标准','轻松','简单','碾压'][tier],
      current:{...current, level, count, quality:count ? quality/count : null, enhance:count ? enhance/count : 0,
        power:Math.round(recommended.power*ratio)}, recommended };
  }

  return { start, pause, stop, hint, counts, stagePower, normalizeCd, isBattling:() => !!s && !s.over };
})();
