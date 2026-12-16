XY.Field = (function () {
  'use strict';
  const TAU = Math.PI * 2, tile = 192;
  const ink = '#301d30', gold = '#ffc75a', light = '#fff3bb', jade = '#5fffd5';
  const heroes = ['tang','wukong','bajie','sha'];
  const dyes = {
    tang:['#ef4934','#881d32','#ffce96'], wukong:['#ffad29','#a43016','#c75d24'],
    bajie:['#586691','#312440','#fba09b'], sha:['#26b0af','#193e64','#d77a48'],
    normal:['#b66748','#562235','#9094ab'], armor:['#7798ae','#24233d','#7496a4'],
    resist:['#9893ff','#502782','#84e5d1'], assassin:['#af3878','#331944','#575078'],
    ranged:['#93be58','#285244','#e08c44'], flying:['#49ccde','#3d307b','#618bda'],
    healer:['#5ad8a2','#176563','#eab5dd'], summoner:['#bb6edf','#421957','#ffdbb3'],
    hexer:['#a68bf0','#3a2a6b','#e2d7ff'], breaker:['#f08a4b','#5a2a26','#ffe2c4'],
    elite:['#ed513d','#5f193b','#b93a44'], boss:['#bb2154','#361243','#78254b'],
    bone:['#ede2ff','#663485','#fff4db'], scroll:['#ffbb53','#9e3624','#fff1bc']
  };
  let host, view, atlas, ctx, renderer, stage, observer, state, width, height, ratio;
  let frames, pool, used, targets;
  const clamp = x => Math.min(1,Math.max(0,x));

  function paint() {
    atlas = document.createElement('canvas');
    atlas.width = atlas.height = tile*8;
    const c = atlas.getContext('2d');
    frames = new Map();
    function stamp(key, fn) {
      const n = frames.size, x = n%8*tile, y = Math.floor(n/8)*tile;
      frames.set(key,{x,y});
      c.save(); c.beginPath(); c.rect(x+1,y+1,tile-2,tile-2); c.clip();
      c.translate(x+tile/2,y+tile/2); c.scale(1.45,1.45);
      c.lineCap = c.lineJoin = 'round'; fn(); c.restore();
    }
    function shape(p, fill, edge=ink, weight=2.5) {
      if (fill) { c.fillStyle=fill; c.fill(p); }
      if (edge) { c.strokeStyle=edge; c.lineWidth=weight; c.stroke(p); }
    }
    function path(d,...args) { shape(new Path2D(d),...args); }
    function oval(x,y,a,b,...args) {
      const p=new Path2D(); p.ellipse(x,y,a,b,0,0,TAU); shape(p,...args);
    }
    function pair(fn) { fn(); c.save(); c.scale(-1,1); fn(); c.restore(); }
    function shade(a,b) {
      const g=c.createLinearGradient(-10,-15,12,37);
      g.addColorStop(0,a); g.addColorStop(1,b); return g;
    }
    function figure(k, pose) {
      const [a,b,skin]=dyes[k], cloth=shade(a,b), hero=heroes.includes(k);
      const monk=k==='tang', ape=k==='wukong', pig=k==='bajie', sand=k==='sha';
      const king=k==='boss'||k==='elite', ghost=k==='bone', wing=k==='flying';
      const swing=[0,5,14][pose];
      if (k==='scroll') {
        c.rotate(.08*(pose-1));
        path('M-24 -32 Q-34 0 -20 32 H23 Q11 0 23 -32Z',skin);
        for(const y of [-32,32]) {
          path(`M-31 ${y}H30`,null,b,12); path(`M-24 ${y-2}H23`,null,gold,5);
        }
        path('M-5 -22L8 -13L-14 -3L5 6L-9 21M-18 10L10 -3',null,b,4); return;
      }
      if (monk||ghost||k==='resist'||k==='healer') {
        oval(0,-14,32,32,null,monk?gold:jade,2); oval(0,-14,29,29,null,light,1);
      }
      if (wing || king) pair(()=>{
        c.save(); c.translate(13,0); c.rotate(-swing*.05);
        path('M0 8 Q28 0 44 -32 Q45 -6 31 4 L42 0 Q34 17 20 19 L29 23 L2 28Z',cloth);
        path('M5 12 Q27 6 37 -11 M10 18 L28 11',null,wing?jade:gold,2); c.restore();
      });
      if (ape) path('M-8 24C-45 52 -57 0 -38 7 Q-31 10 -36 16',null,'#a74b25',7);
      if (ape||k==='assassin'||ghost) {
        c.save(); c.rotate(swing*.02);
        path('M0 1C-28 8 -38 -19 -60 -5 Q-47 -4 -47 6Q-36 1 -22 12L-53 23Q-30 29 0 9Z',ghost?'#d8bcff':'#ed2941'); c.restore();
      }
      pair(()=>{
        c.save(); c.translate(9,26); c.rotate((swing-4)*-.03);
        path('M-8 -5H7L9 12Q21 14 15 20H-4Z',b);
        path('M-5 9L9 7M-3 17H14',null,gold,2); c.restore();
      });
      c.translate(pose===2?5:0,pose===1?-2:0);
      if (hero||k==='summoner'||k==='healer') {
        c.save(); c.translate(25,10); c.rotate((ape?-.65:.13)+swing*.12);
        path('M0 -46V40',null,ink,8); path('M0 -46V40',null,ape?'#ed3423':b,5);
        path('M0 -46V-34 M0 29V40',null,gold,6);
        if (pig) {
          path('M-14 -42H14',null,ink,6);
          for(let i=-12;i<=12;i+=6) path(`M${i} -42v-10`,null,'#bad3ea',3);
        } else if (sand) path('M-15 -60Q0 -41 15 -60Q16 -30 0 -36Q-16 -30 -15 -60Z',light);
        else if (!ape) {
          oval(0,-46,10,12,null,gold,4); oval(0,-46,5,6,monk?'#ef4934':jade);
          pair(()=>oval(10,-39,3,6,null,light,2));
        }
        c.restore();
      }
      if(k==='ranged') {
        path('M29 -20Q55 8 29 37Z',null,gold,3); path('M20 8H53L45 2M53 8L45 14',null,light,3);
      }
      pair(()=>path('M9 1L22 3L31 17L20 23L8 15Z',cloth));
      oval(27,12,6,6,skin);
      if (pig) c.scale(1.16,1);
      path('M-12 -3L12 -3L17 18L23 33Q0 40 -23 33L-16 17Z',cloth);
      path('M-19 31Q0 37 19 31M-11 3L8 20M10 3L-9 18',null,light,2);
      if (monk) path('M-14 8L13 15M-16 14L16 22M-11 4L-14 17M1 9L-2 21',null,gold,1.6);
      if (pig) oval(4,16,13,13,skin);
      if (sand||k==='summoner') for(let i=-3;i<=3;i++) oval(i*5,14-i*i,3.7,3.7,sand?'#72372a':light);
      path('M-16 21Q0 26 16 21',null,b,7); oval(2,23,5,4,gold);
      if (k==='armor'||king) pair(()=>path('M10 0L29 -8L35 9L21 17L11 9Z',cloth,gold,2));
      if (k==='assassin') path('M13 18L50 -16Q41 7 18 23Z','#d8edff');
      c.translate(2,-16); c.rotate(pose===2?.14:-.04);
      if (ghost||monk) path('M-20 7Q-37 21 -24 36L-13 14H14L21 36Q31 18 18 3Z',cloth);
      pair(()=>{
        if (pig||!hero&&!ghost) path('M14 -10L34 -20L29 -1L16 6Z',skin);
        else oval(19,0,6,8,skin);
      });
      oval(0,0,21,19,skin);
      if (ape) {
        path('M-20 -6L-26 -17L-14 -16L-19 -26L-5 -21L4 -33L8 -21L20 -23L17 -9Z',skin);
        path('M0 -5C-18 -20 -24 3 -10 12Q1 22 14 10Q24 -11 0 -5Z','#ffd296',null);
        path('M-21 -9Q-4 -15 0 -9Q7 -16 20 -10',null,gold,5);
      } else if (monk||king||ghost) {
        path('M-20 -9L-24 -27L-11 -19L0 -35L11 -19L23 -27L20 -9Q0 -15 -20 -9Z',cloth,gold,3);
        path('M-6 -18L0 -28L6 -18L0 -10Z',ghost?jade:light,gold,2);
      } else if (pig||sand) {
        oval(-3,-20,8,7,b); path('M-22 -7Q-15 -28 9 -18L21 -7Q2 -14 -22 -7Z',b);
        if(sand) path('M-17 4Q-12 12 0 7Q12 12 18 4L13 22L3 31L-9 24Z','#8f3021');
      } else if (k==='ranged'||k==='healer') {
        path('M-32 -8L-3 -30L32 -8Q0 -2 -32 -8Z',cloth,gold,2);
      } else {
        path('M-23 0Q-26 -27 0 -24Q26 -27 23 0L0 -6Z',cloth);
        if(k!=='assassin') pair(()=>path('M9 -14Q24 -16 25 -33Q34 -10 15 -7Z',light));
      }
      if (k==='assassin') path('M-20 4L20 4L6 21L-14 16Z',b);
      pair(()=>{
        if(hero) {
          oval(9,0,2.5,4,ink,null); oval(10,-1,1,1,'white',null);
          path('M5 -5L14 -8',null,ink,2.5);
        } else path('M4 3L17 -3Q14 8 4 3Z',ghost?ink:king?'#ffdb42':jade,ink,1.6);
      });
      if (pig) { oval(3,9,10,6,'#ff848e'); pair(()=>oval(4,9,1.5,2,b,null)); }
      else if (hero||ghost) path('M-3 9Q2 12 6 8',null,ink,1.8);
      else if(k!=='assassin') pair(()=>path('M3 12L11 8L9 17Z',light,ink,1.5));
    }
    Object.keys(dyes).forEach(k=>{
      for(let i=0;i<3;i++) stamp(k+i,()=>figure(k,i));
    });
    stamp('shadow',()=>oval(0,0,50,35,'#190e20',null));
    stamp('bar',()=>{ c.fillStyle='white'; c.fillRect(-64,-64,128,128); });
    stamp('seal',()=>{
      oval(0,0,57,57,null,'white',2); oval(0,0,48,48,null,'white',1.5);
      for(let i=0;i<8;i++) {
        path('M-7 -53H7M-4 -48L0 -60L4 -48L0 -40Z','white',null);
        path('M0 -42Q31 -22 0 0Q-31 -22 0 -42Z',null,'white',1.7); c.rotate(TAU/8);
      }
    });
    stamp('focus',()=>path('M-46 -27V-43H-29M29 -43H46V-27M-46 27V43H-29M29 43H46V27M-11 -61L0 -48L11 -61Z',gold,'#ffda55',5));
    stamp('strike',()=>path('M-56 33Q24 6 49 -46Q42 12 -56 33Z M-31 38Q14 21 30 9Q17 26 -31 38Z','white',null));
    stamp('spark',()=>path('M0 -60L10 -10L46 0L10 9L0 60L-10 9L-46 0L-10 -10Z','white',null));
    stamp('heal',()=>path('M-12 -42H12V-12H42V12H12V42H-12V12H-42V-12H-12Z','white',null));
    stamp('fire',()=>path('M-21 39Q-46 22 -24 -12Q-23 3 -14 3Q1 -17 -6 -54Q19 -35 16 -4L28 -20Q46 24 18 39Q29 21 4 0Q6 24 -21 39Z','white',null));
    stamp('water',()=>path('M0 -53Q67 24 0 45Q-63 26 0 -53Z','white',null));
    stamp('guard',()=>path('M0 -52L43 -34Q44 27 0 54Q-44 27 -43 -34Z M-20 -3L-4 14L23 -17',null,'white',7));
    stamp('dash',()=>path('M-60 -14L47 -20L62 -14L44 -8Z M-44 8L37 0L52 8Z M-58 21L26 13L36 19Z','white',null));
    stamp('buddha',()=>{
      oval(0,0,55,55,null,'white',5); oval(0,0,39,39,null,'white',2.5); oval(0,0,12,12,'white',null);
      for(let i=0;i<8;i++){ path('M-6 -45L0 -61L6 -45Z','white',null); c.rotate(TAU/8); }
    });
  }

  let base;
  function mount(container,s) {
    stop();
    host=container; pool=[]; targets=[];
    paint();
    ratio=Math.min(window.devicePixelRatio||1,2);
    const P=window.PIXI;
    if (P) {
      try {
        renderer=new P.Renderer({width:1,height:1,resolution:ratio,backgroundAlpha:0});
        stage=new P.Container(); view=renderer.view;
        base=new P.BaseTexture(atlas,{mipmap:P.MIPMAP_MODES.OFF});
        for(const f of frames.values()) f.tex=new P.Texture(base,new P.Rectangle(f.x,f.y,tile,tile));
      } catch (_) {
        releaseGL();
      }
    }
    if (!renderer) {
      view=document.createElement('canvas'); ctx=view.getContext('2d');
    }
    view.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    host.appendChild(view);
    if (window.ResizeObserver) {
      observer=new ResizeObserver(()=>{ if(state) draw(state); }); observer.observe(host);
    }
    draw(s);
  }

  function releaseGL() {
    if (stage) stage.destroy({children:true});
    if (frames) for (const f of frames.values()) f.tex?.destroy();
    base?.destroy(); renderer?.destroy(true);
    stage=base=renderer=null;
  }
  function stop() {
    observer?.disconnect(); view?.remove(); releaseGL();
    observer=host=view=atlas=ctx=state=frames=pool=targets=null;
    width=height=0;
  }

  // 两条路径共用同一图集、绘制顺序和屏幕坐标。WebGL 每帧只更新池内精灵。
  function blit(key,x,y,w,h=w,alpha=1,angle=0,tint=0xffffff) {
    if (alpha<=0 || !w || !h) return;
    const f=frames.get(key);
    if (renderer) {
      let sp=pool[used];
      if (!sp) {
        sp=new window.PIXI.Sprite(f.tex); sp.anchor.set(.5); stage.addChild(sp); pool.push(sp);
      }
      used++; sp.visible=true; sp.texture=f.tex; sp.position.set(x,y);
      sp.scale.set(w/tile,h/tile); sp.alpha=alpha; sp.rotation=angle; sp.tint=tint;
      return;
    }
    ctx.save(); ctx.translate(x,y); ctx.rotate(angle); ctx.scale(w/tile,h/tile); ctx.globalAlpha=alpha;
    if (key==='bar') {
      ctx.fillStyle='#'+tint.toString(16).padStart(6,'0'); ctx.fillRect(-64*1.45,-64*1.45,128*1.45,128*1.45);
    } else if (tint===0xffffff) {
      ctx.drawImage(atlas,f.x,f.y,tile,tile,-tile/2,-tile/2,tile,tile);
    } else {
      f.colors ||= new Map();
      if (!f.colors.has(tint)) {
        const img=document.createElement('canvas'); img.width=img.height=tile;
        const g=img.getContext('2d'); g.drawImage(atlas,f.x,f.y,tile,tile,0,0,tile,tile);
        g.globalCompositeOperation='multiply'; g.fillStyle='#'+tint.toString(16).padStart(6,'0'); g.fillRect(0,0,tile,tile);
        g.globalCompositeOperation='destination-in'; g.drawImage(atlas,f.x,f.y,tile,tile,0,0,tile,tile);
        f.colors.set(tint,img);
      }
      ctx.drawImage(f.colors.get(tint),-tile/2,-tile/2);
    }
    ctx.restore();
  }

  function formation(points,s,size,flash) {
    if (!points.length) return;
    const color=({龟甲:0x65ffde,锋矢:0xff9753,雁行:0x9beaff,锥形:0xffdb60})[s.form]||0xffdc84;
    const x=points.reduce((sum,p)=>sum+p.x,0)/points.length;
    const y=points.reduce((sum,p)=>sum+p.foot,0)/points.length;
    points.sort((a,b)=>Math.atan2(a.foot-y,a.x-x)-Math.atan2(b.foot-y,b.x-x));
    points.forEach((p,i)=>{
      const q=points[(i+1)%points.length], dx=q.x-p.x,dy=q.foot-p.foot;
      if(i!==1||points.length!==2) blit('bar',p.x+dx/2,p.foot+dy/2,Math.hypot(dx,dy)*1.035,1.5+flash*2,.44+flash*.5,Math.atan2(dy,dx),color);
      blit('seal',p.x,p.foot,size*.97,size*.4,.65+flash*.35,0,color);
    });
    const d=size*(1.4+flash);
    blit('seal',x,y,d,d,.26+.55*flash,s.t*.38+flash*2,color);
    if(flash) blit('seal',x,y,d*1.5,d*1.5,flash*.6,-s.t-flash*3);
  }

  const colors={heal:0x53ff9b,fire:0xff6328,water:0x43deff,guard:0xffdd64,strike:0xffbf4b,dash:0xb6fbff,buddha:0xffd45e};
  function effect(e,t,size) {
    const left=e.until-t, color=colors[e.type];
    if (!(left>0) || !color) return;
    const a=clamp(left*4), p=1-clamp(left/.6), x=e.x*width/100, y=e.y*height/100;
    const r=Math.max(size*.48,(e.r||0)*width/100);
    const slash=e.type==='strike'||e.type==='dash';
    if (!slash) blit('seal',x,y+r*.25,r*(1.5+p),r*(1.5+p),.48*a,t*2,color);
    blit(e.type,x,y,r*1.8,r*1.8,a,0,color);
    blit(e.type,x,y,r*1.28,r*1.28,a*.86);
    for(let i=0;i<7;i++) {
      const phase=i*TAU/7+t, d=r*(.48+p*.66);
      blit(i%2||slash?'spark':e.type,x+d*Math.cos(phase),y+d*Math.sin(phase)*.68-r*p*.42,r*.37,r*.47,a,0,i%2?0xffffff:color);
    }
  }

  function draw(s) {
    if (!host || !s) return;
    state=s; targets.length=0; used=0;
    if (width!==host.clientWidth || height!==host.clientHeight) {
      width=host.clientWidth; height=host.clientHeight;
      if (renderer) renderer.resize(width,height);
      else { view.width=width*ratio; view.height=height*ratio; ctx.setTransform(ratio,0,0,ratio,0,0); }
    }
    if (!width || !height) return;
    if(ctx) ctx.clearRect(0,0,width,height);
    const t=s.t, cd=s.formCd||0, size=Math.min(width*.207,height*.154,127);
    const flash=clamp((cd-2.4)/.6), units=[];
    function place(u,i,ally) {
      if (!(u.hp>0)) return;
      let x=u.x,y=u.y;
      const copy=!ally && s.copies;
      const kind=ally?u.id:copy?'bone':u.portrait||u.kind;
      const scale=Math.min(.76,3.8/Math.sqrt(s.foes.length));
      const factor=ally?1:copy||kind==='boss'?1.32:kind==='elite'?scale*1.4:kind==='scroll'?1:scale;
      const d=size*factor, dir=ally?1:-1, wave=Math.sin(t*4+i*2.43);
      const hit=clamp((u.hitUntil-t)/.18)||0, attack=clamp((u.attackUntil-t)/.24)||0;
      const lift=kind==='flying'?.16+.05*wave:.018*wave;
      x=x*width/100; y=y*height/100;
      units.push({u,ally,kind:dyes[kind]?kind:'normal',x,y,foot:y+d*.34,d,dir,wave,hit,attack,
        cx:x+d*dir*(.15*Math.sin(attack*Math.PI)-hit*.08),cy:y-d*lift});
    }
    s.team.forEach((u,i)=>place(u,i,true)); s.foes.forEach((u,i)=>place(u,i,false));
    formation(units.filter(p=>p.ally),s,size,flash);
    units.sort((a,b)=>a.foot-b.foot);
    for(const p of units) {
      if(!p.u.fake) blit('shadow',p.x,p.foot,p.d*.87,p.d*.29,.56);
    }
    for(const p of units) {
      const {u,kind,ally,dir,d,wave,hit,attack,cx,cy}=p;
      const pose=attack?2:wave>0?1:0;
      if(ally && kind==='wukong' && u.combo>0) {
        for(const side of [-1,1]) blit('wukong2',cx+d*.26,cy+side*d*(.4+.13*wave),d*.85,d*.85,.58,side*.18,0xffdf81);
      }
      blit(kind+pose,cx,cy,d*dir,d*(1+.022*wave),1,dir*(attack*.14-hit*.24),hit>.35?0xff8976:0xffffff);
      if(attack) blit('strike',cx+dir*d*.42,cy,d*dir,d,Math.min(1,attack*3),dir*(attack-.5)*2,ally?0xffee87:0xff7755);
      if(hit) blit('spark',cx,cy,d*.64,d*.72,hit,t*7);
      if(!ally) targets.push(p);
    }
    for(const e of s.effects||[]) effect(e,t,size);
    for(const {u,d,cx,cy,ally} of units) {
      const w=d*.54,h=Math.max(3,d*.058),y=Math.max(h,cy-d*.44);
      const hp=clamp(u.hp/(u.max||u.hp));
      blit('bar',cx,y,w+3,h+2,.92,0,0x29152a);
      blit('bar',cx-w*(1-hp)/2,y,w*hp,h,1,0,ally?0x66f2ac:0xff6153);
      if (s.focus===u) {
        const b=d*(1.32+.05*Math.sin(t*8)); blit('focus',cx,cy,b,b);
      }
    }
    if(renderer) {
      for(let i=used;i<pool.length;i++) pool[i].visible=false;
      renderer.render(stage);
    }
  }

  function pick(event,s) {
    if (!view || !s) return null;
    const r=view.getBoundingClientRect(), pt=event.changedTouches?.[0]||event.touches?.[0]||event;
    const x=(pt.clientX-r.left)*width/r.width, y=(pt.clientY-r.top)*height/r.height;
    let best=1,result=null;
    for(const {u,cx,cy,d} of targets) {
      const score=((x-cx)/Math.max(13,d*.34))**2+((y-cy)/Math.max(15,d*.46))**2;
      if(score<=best && u.hp>0 && s.foes.includes(u)) { best=score; result=u; }
    }
    return result;
  }
  return {mount,draw,pick,stop};
})();
