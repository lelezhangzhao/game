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
  let mode3d, under, uctx, layer, over, octx;
  let frames, pool, used, targets, lastOrder, lastViews = [];
  const clamp = x => Math.min(1,Math.max(0,x));
  // 怪物半径（屏宽 %）：与 battle 同源读 XY.foeR；无 data.js（effect-test 等）时本地回退同值。
  const foeR = k => (typeof XY.foeR === 'function') ? XY.foeR(k) : (k === 'elite' ? 5.04 : k === 'boss' ? 6.0 : 3.6);
  // 怪物视觉居中于自身碰撞圆：身高上限 = FOE_D_K × 自身碰撞圆半径；K2D 为图集裁剪包络系数，表外未知取裁剪框对角上界。
  const FOE_D_K = 1.8, K_UNKNOWN = 0.71;
  const K2D = {
    normal:.44, armor:.44, resist:.44, hexer:.44, breaker:.44,
    assassin:.47, bone:.47, ranged:.42, flying:.52, elite:.52, boss:.52,
    healer:.54, summoner:.54, tang:.54, wukong:.51, bajie:.57, sha:.59, scroll:.40
  };
  // 突围镜头：战斗保留世界坐标，所有图层（地面/图集/over）与点选共用同一屏幕投影；无 camera 时等价旧式 x*width/100。
  const screenX = x => (x - (state?.camera?.x ?? 0)) * width / 100;
  const screenY = y => (y - (state?.camera?.y ?? 0)) * height / 100;
  // 兵典 100 式武器图集（离屏 10×10×128，不并入主图集；wOn=false 时全路径回退旧实现）。
  let watlas = null, wframes = null, wbase = null, wstage = null, wpool = [], wused = 0, wLeft = 0, wOn = false;
  const WTILE = 128, WCOLS = 10, WMAX = 26;
  // m5（评审）：原 `touchFx` 为只写不读的死 Map（仅 delete/clear），状态已由 bladeFx + sweepTouch 承担 → 整体删除。
  // 圈沿刀轮 / 本命飞刀 / 碰撞反馈（纯表现，只读 battle 态；无 ring 时整族不绘）。
  const BLADE = {
    tiers:[{min:1,n:4,frame:'bladeMoon',ks:.58},{min:26,n:5,frame:'bladeFang',ks:.61},{min:51,n:6,frame:'bladeCleaver',ks:.64}],
    sizeMin:32, sizeMax:68, dir:1, pre:.22, hit:.24, enter:.15, exit:.12, gloss:.15,
    ink:0x29152a, alphaInk:.35, alphaBody:1, alphaGloss:.55, alphaTrail:.42,
    // m2 本命刀高光（02-architecture.md S10 裁决）：light/reflect 常量提亮 .85、thunder 8Hz 闪、attack 施法提亮；reduced 下三态退化常量 .55。
    glossHi:.85, thunderHi:.35, attackHi:.35,
    defColor:0xffd27a, bellColor:0xffd166, sandColor:0xe8b45a,
    arcR:1.06, squash:.55, yOff:.06, orbCap:.62, buffWin:3.2,
    maxBlits:58, maxTrail:12, maxSpikes:3, maxExit:2, maxBossRing:1,
    vibe:{boss:12, elite:8, other:0, cd:.5},
    heroes:{
      tang:{n:1,frame:'bladeMoon',korb:.72,dir:1,trail:.45,c1:0xf4cf7a,c2:0xfff3c4,ct:0xfff3c4},
      wukong:{n:3,frame:'bladeFang',korb:.80,dir:1,trail:.90,c1:0xffc24d,c2:0xfffaf0,ct:0xff9a3c},
      bajie:{n:2,frame:'bladeMoon',korb:.86,dir:-1,trail:.70,c1:0x4fb8a8,c2:0xd5f6ee,ct:0x43deff},
      sha:{n:2,frame:'bladeCleaver',korb:.70,dir:1,trail:.40,c1:0xb57a3d,c2:0xf0c57a,ct:0xe8b45a}
    }
  };
  // mount 期预建 tint 的闭合枚举（4 新刀帧 × 会应用到的全部 tint 色；0xffffff 不建画布故略）。
  // M1（评审 R4）：0xf0c57a = 沙僧 heroes.sha.c2，在 heroBlades 作为本命刀 gloss tint 发射，此前未预热 → draw 期懒建 1 块破 T7 增量 0，现补齐。
  const BLADE_TINTS=[0x29152a,0xffd27a,0xffd166,0xe8b45a,0xffc94d,0x43deff,0xff6328,0x9af0ff,0xffd45e,0x8ff08a,
    0xf4cf7a,0xfff3c4,0xffc24d,0xfffaf0,0xff9a3c,0x4fb8a8,0xd5f6ee,0xb57a3d,0xc68d4a,0xf0c57a,0xffe08a,0xffe9a0,0xff8a3d,0xfff0c0];
  // M1 旧帧的「刀族用色」闭合表（枚举来源 = field.js 内刀族 blitB 发射点，见 contactFx/engraveFx）：
  //   spark←contactFx 交击(0xffe08a)+bajie thunder 附魔(0x9af0ff)；seal←boss 扩散环(0xffe9a0)；
  //   falun/lotus/star/bell/mingFlame/sandSwirl←tang light/heal/pudu/barrier + sha reflect/taunt 附魔。
  // 这是硬编码闭合表，禁止运行时 push——保证 mount 一次建满、draw 热路径零懒建（armory A9：去掉 warmNew 例外仍成立）。
  const BLADE_WARM_OLD=[
    ['spark',[0xffe08a,0x9af0ff]], ['seal',[0xffe9a0]], ['falun',[0xffd45e]], ['lotus',[0xfff3c4]],
    ['star',[0xffd45e]], ['bell',[0xffd166]], ['mingFlame',[0xffd166]], ['sandSwirl',[0xc68d4a]]
  ];
  // m2 附魔→拖尾角覆盖表（designer 03-designer-notes.md line 6「12 技能映射」精确值，不用 trail*(1+mul) 近似）：
  //   rush=1.40 / dash=1.10 / bombard=0.80 / heal=0.45×1.3=0.585；其余 buff 用本命原值 BLADE.heroes[id].trail（.45/.90/.70/.40）。
  const TRAIL_OVERRIDE={rush:1.40, dash:1.10, bombard:.80, heal:.585};
  let bLeft=0, bladeReduced=false, vibeAt=-9, lastBlades=null;
  const bladeFx=new Map();
  let bladeStat={blits:0,spikes:0,exits:0,trails:0,bossRing:0};
  let bladeWheelInfo=null, bladeHeroInfo=null;
  const tkOf=()=>(typeof XY!=='undefined'&&XY&&XY.BALANCE&&XY.BALANCE.ring&&XY.BALANCE.ring.tick)||.5;

  function paint() {
    atlas = document.createElement('canvas');
    let c;
    const defs = [];
    frames = new Map();
    function stamp(key, fn) { defs.push([key, fn]); }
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
    function glyph(ch,size=88,y=4) {
      var d = (XY.Glyph && XY.Glyph.fieldPath) ? XY.Glyph.fieldPath(ch,size,y) : null;
      if (!d) { if (XY.Glyph && XY.Glyph._warn) XY.Glyph._warn(ch); return; }
      c.lineJoin = 'round';
      path(d, '#fff', ink, 5);
    }
    function starD(R,r) {
      const pts = [];
      for(let i=0;i<10;i++) {
        const a = -Math.PI/2 + i*Math.PI/5, rr = i%2 ? r : R;
        pts.push((Math.cos(a)*rr).toFixed(2)+' '+(Math.sin(a)*rr).toFixed(2));
      }
      return 'M'+pts.join('L')+'Z';
    }
    // 唐僧：佛字 / 佛头 / 法轮
    stamp('fo',()=>glyph('佛',88,4));
    stamp('foHead',()=>{
      oval(0,-18,52,52,null,ink,3); oval(0,-18,45,45,null,ink,1.6);
      path('M-40 54 Q-39 30 -18 23 L18 23 Q39 30 40 54 Z','#fff',ink,3);
      path('M-11 10 H11 V25 Q0 31 -11 25 Z','#fff',ink,2.2);
      pair(()=> path('M-21 -8 Q-29 -4 -28 10 Q-27 22 -21 25 Q-18 14 -19 0 Z','#fff',ink,2.4));
      oval(0,-4,20,25,'#fff',ink,3);
      oval(0,-33,12,10,'#fff',ink,2.8); oval(0,-42,5,4.5,'#fff',ink,2);
      for(const [hx,hy] of [[-14,-23],[-8,-29],[-1,-33],[6,-32],[13,-26],[-18,-16],[18,-16]]) oval(hx,hy,3,3,'#fff',ink,1.6);
      oval(0,-8,2.6,2.6,ink,null);
      pair(()=> path('M-14 -9 Q-8 -12 -2 -9',null,ink,1.8));
      pair(()=> path('M-13 -3 Q-8 -7 -3 -3',null,ink,2));
      path('M0 -4 L-2 3 Q0 5 3 3',null,ink,1.8);
      path('M-6 10 Q0 14 6 10',null,ink,2.2);
      path('M-8 23 Q0 26 8 23',null,ink,1.6);
    });
    stamp('falun',()=>{
      oval(0,0,56,56,null,'#fff',5); oval(0,0,47,47,null,'#fff',2);
      oval(0,0,13,13,'#fff',ink,3); oval(0,0,5,5,ink,null);
      for(let i=0;i<8;i++){
        path('M-4 -47 H4 L0 -60 Z','#fff',null);
        path('M0 -45 V-14 M0 14 V45',null,'#fff',4);
        c.rotate(TAU/8);
      }
    });
    // 悟空：金箍棒 / 筋斗云 / 火眼金睛金箍 / 斗字朱印
    stamp('jingu',()=>{
      c.save(); c.rotate(-.5);
      path('M-54 -5 H54 V5 H-54 Z','#fff',ink,3);
      path('M-54 -7 H-42 V7 H-54 Z','#fff',ink,2.4);
      path('M42 -7 H54 V7 H42 Z','#fff',ink,2.4);
      path('M-28 0 H-12 M-4 0 H12 M20 0 H36',null,ink,2);
      c.restore();
    });
    stamp('jindou',()=>{
      path('M-54 20 H46 Q60 18 54 6 Q64 -10 44 -10 Q42 -28 20 -24 Q8 -42 -12 -28 Q-34 -36 -36 -14 Q-58 -14 -54 20 Z','#fff',ink,3);
      path('M-36 2 Q-26 -12 -12 0 Q-2 12 12 0 M18 -6 Q30 -18 42 -4',null,ink,2.2);
      path('M-56 29 Q-30 23 -4 29 M24 29 Q44 25 58 31',null,ink,2);
    });
    stamp('huoyan',()=>{
      oval(0,0,52,40,null,'#fff',5); oval(0,0,44,32,null,'#fff',1.8);
      for(const [hx,hy] of [[-46,0],[46,0],[0,-34],[0,34]]) oval(hx,hy,3.4,3.4,'#fff',ink,1.6);
      pair(()=> path('M-34 -18 Q-26 -40 -6 -30 Q-18 -27 -18 -16 Z','#fff',ink,2.4));
      path('M-27 0 Q0 -22 27 0 Q0 22 -27 0 Z','#fff',ink,3);
      oval(0,0,9,11,'#fff',ink,2.2);
      path('M0 -11 Q5 0 0 11 Q-5 0 0 -11 Z',ink,null);
    });
    stamp('dou',()=>{
      path('M-44 -44 H44 V44 H-44 Z',null,'#fff',7);
      path('M-35 -35 H35 V35 H-35 Z',null,'#fff',2);
      glyph('斗',56,4);
    });
    // 八戒：九齿钉耙 / 天河漩涡 / 莲瓣水珠 / 天蓬星盾
    stamp('rake',()=>{
      c.save(); c.rotate(-.58);
      path('M-60 -4 H30 V4 H-60 Z','#7a5637',ink,2.4);
      path('M-60 -6 H-46 V6 H-60 Z','#b98b45',ink,2);
      path('M-56 4 Q-62 12 -50 13 Q-42 9 -48 4 Z','#b8392a',ink,1.8);
      path('M24 -26 H34 V26 H24 Z','#c9933f',ink,2.4);
      for(let i=-4;i<=4;i++){ const y=i*6; path(`M34 ${y-1.7} H48 Q52 ${y} 48 ${y+1.7} H34 Z`,'#dfe8ee',ink,1.4); }
      oval(24,0,4,4,'#8a2f22',ink,1.6);
      c.restore();
    });
    stamp('tianhe',()=>{
      oval(0,0,56,56,null,'#fff',4); oval(0,0,47,47,null,'#fff',1.8);
      for(let i=0;i<4;i++){
        c.save(); c.rotate(i*TAU/4);
        c.beginPath(); c.arc(0,0,36,0,Math.PI*.86); c.strokeStyle='#fff'; c.lineWidth=5; c.lineCap='round'; c.stroke();
        c.beginPath(); c.arc(0,0,24,Math.PI*.5,Math.PI*1.36); c.lineWidth=4; c.stroke();
        c.beginPath(); c.arc(0,0,13,Math.PI,Math.PI*1.86); c.lineWidth=3; c.stroke();
        c.restore();
      }
      for(let i=0;i<8;i++){ path('M-5 -56 Q0 -65 5 -56 Q0 -51 -5 -56 Z','#fff',null); c.rotate(TAU/8); }
      oval(0,0,5,5,'#fff',null);
    });
    stamp('lotus',()=>{
      path('M0 -58 Q30 -30 26 8 Q22 38 0 52 Q-22 38 -26 8 Q-30 -30 0 -58 Z','#fff',ink,2.4);
      path('M0 -44 Q12 -16 8 16 Q4 40 0 46',null,ink,1.6);
      oval(0,-8,7,9,'#fff',ink,2);
    });
    stamp('star',()=>{
      oval(0,0,54,54,null,'#fff',4); oval(0,0,44,44,null,'#fff',1.8);
      path(starD(33,14),'#fff',ink,2.4);
      path('M-18 -8 L-4 2 L-12 16 M6 -20 L2 -4 L16 2',null,ink,2);
    });
    // 沙僧：降妖宝杖 / 流沙漩涡 / 沙丘 / 不动明王法相与火焰背光 / 金钟 / 沙定二字
    stamp('staff',()=>{
      c.save(); c.rotate(-.5);
      path('M-58 -3.5 H30 V3.5 H-58 Z','#5c4632',ink,2.4);
      path('M-58 -5 H-46 V5 H-58 Z','#b98b45',ink,2);
      path('M-56 4 Q-64 10 -54 14 Q-44 12 -46 4 Z','#b8392a',ink,1.8);
      oval(28,0,6,6,'#d9a441',ink,2);
      path('M32 -27 Q60 -15 53 0 Q60 15 32 27 Q41 0 32 -27 Z','#d4e2e7',ink,2.4);
      path('M40 -16 Q47 0 40 16',null,ink,1.6);
      c.restore();
    });
    stamp('sandSwirl',()=>{
      for(let k=0;k<3;k++){
        c.beginPath(); c.arc(0,0,48-k*15,.25+k*.8,.25+k*.8+4.4-k*.5);
        c.strokeStyle='#fff'; c.lineWidth=5-k*.5; c.lineCap='round'; c.stroke();
      }
      oval(0,0,6,6,'#fff',null);
      for(let i=0;i<6;i++){ const a=i*TAU/6+.3, d=42-i%3*8; oval(Math.cos(a)*d,Math.sin(a)*d*.72,3.2,3.2,'#fff',null); }
    });
    stamp('sandDune',()=>{
      path('M-58 38 Q-44 -8 -22 6 Q-10 -30 12 -8 Q34 -34 58 10 V40 H-58 Z','#fff',ink,3);
      path('M-44 22 Q-24 12 -4 22 M10 24 Q30 14 46 24 M-30 32 Q-14 26 2 32',null,ink,2);
    });
    stamp('mingwang',()=>{
      oval(0,-18,52,52,null,'#fff',3); oval(0,-18,45,45,null,'#fff',1.5);
      pair(()=> path('M6 44 Q18 32 30 44 Q20 54 6 52 Z','#fff',ink,2));
      path('M-14 50 Q0 38 14 50 Q0 58 -14 50 Z','#fff',ink,2);
      path('M-36 42 Q-32 18 -14 12 H14 Q32 18 36 42 Q0 50 -36 42 Z','#fff',ink,3);
      path('M-16 26 Q0 36 16 26 M0 28 V42',null,ink,2);
      path('M-6 12 H6 V21 H-6 Z','#fff',ink,2);
      oval(0,-5,15,18,'#fff',ink,3);
      path('M-16 -17 L-12 -33 L-5 -22 L0 -37 L5 -22 L12 -33 L16 -17 Q0 -23 -16 -17 Z','#fff',ink,2.4);
      pair(()=> path('M-10 -5 L-3 -2',null,ink,2.2));
      path('M-4 8 H4',null,ink,2.2);
      oval(0,-9,2,2,ink,null);
    });
    stamp('mingFlame',()=>{
      oval(0,0,38,38,null,'#fff',3);
      for(let i=0;i<12;i++){ path('M-6 -40 Q-11 -53 0 -63 Q11 -53 6 -40 Q0 -46 -6 -40 Z','#fff',null); c.rotate(TAU/12); }
    });
    stamp('bell',()=>{
      oval(0,-41,8,8,null,ink,3.2);
      path('M-34 34 Q-32 2 -24 -10 Q-20 -34 0 -36 Q20 -34 24 -10 Q32 2 34 34 Z','#fff',ink,3);
      path('M-38 34 H38 V41 Q0 48 -38 41 Z','#fff',ink,3);
      path('M-28 12 H28 M-31 24 H31',null,ink,2);
      oval(0,0,6,6,'#fff',ink,2); oval(0,46,5,5,'#fff',ink,2);
    });
    stamp('glyphSha',()=>glyph('沙',88,4));
    stamp('glyphDing',()=>glyph('定',88,4));
    stamp('spike',()=>path('M0 -30 L11 6 L0 -2 L-11 6Z','white',null));
    // 圈沿刀轮等级档 + 本命飞刀：4 枚纯白剪影（tint 由调用方给，只用 path/oval/pair，不用 glyph）。
    function saber(key, edge) {
      stamp(key,()=>{
        path(edge,'white',null);
        path('M-22 22 Q0 15 22 22 L18 28 Q0 24 -18 28 Z','white',null);
        path('M-6 24 H6 L4 52 H-4 Z','white',null);
        oval(0,54,8,6,'white',null);
      });
    }
    saber('bladeMoon','M-9 21 Q7 -12 -20 -61 Q26 -35 10 21 Z');
    saber('bladeFang','M-10 21 L-6 -10 L-11 -9 L-7 -28 L-14 -60 Q15 -36 10 21 Z');
    saber('bladeCleaver','M-11 21 L-15 -60 L17 -39 Q23 -8 10 21 Z');
    stamp('bladeArc',()=>{ // 新月刃光带（无 ink 描边）
      path('M-40 22 Q0 -46 40 22 Q0 -18 -40 22Z','white',null);
    });
    // 两段式：收集全部帧后按 10 列动态分行绘制，避免帧超出画布被裁切。
    const cols = 10, rows = Math.max(1, Math.ceil(defs.length / cols));
    atlas.width = cols * tile; atlas.height = rows * tile;
    c = atlas.getContext('2d');
    defs.forEach(([key, fn], n) => {
      const x = n % cols * tile, y = Math.floor(n / cols) * tile;
      frames.set(key, { x, y });
      c.save(); c.beginPath(); c.rect(x + 1, y + 1, tile - 2, tile - 2); c.clip();
      c.translate(x + tile / 2, y + tile / 2); c.scale(1.45, 1.45);
      c.lineCap = c.lineJoin = 'round'; fn(); c.restore();
    });
  }

  let base;
  // 造型立绘（figurines）缓存：以 <img> 对象为键，一张离屏 tile 画布 + 独立 PIXI 纹理；确定性、无随机。
  // FIG_CAP 与 Figurines.image() 的 24 源 LRU 同量级，防止长局内皮肤/妖王轮换时无界增长（每条目 = 1 张 192² 画布 + 1 个 GPU 纹理）。
  const FIG_CAP = 32;
  const figures = new Map();
  const yaoSheet = typeof Image === 'function' ? new Image() : null;
  if (yaoSheet) yaoSheet.src='assets/yao.webp';
  const yaoColumns = ['rat','wolf','tiger','ox','lion','elephant','eagle','fish','spider','bug','leopard','rhino'];
  function yaoFrame(u) {
    if (!yaoSheet?.naturalWidth) return null;
    const named = u.tier >= 3 ? XY.namedYao.indexOf(u.name) : -1;
    const x = (named < 0 ? yaoColumns.indexOf(u.yao) : named % 12)*tile;
    const y = (named < 0 ? u.tier-1 : 4+Math.floor(named/12))*tile;
    const key = `yao:${x}:${y}`;
    if (!frames.has(key)) {
      const f = {key,source:yaoSheet,x,y};
      if (mode3d) {
        // 三维立绘使用整张纹理，每种造型只裁一次。
        f.source = document.createElement('canvas');
        f.source.width = f.source.height = tile;
        f.source.getContext('2d').drawImage(yaoSheet,x,y,tile,tile,0,0,tile,tile);
        f.x = f.y = 0;
      } else if (renderer) {
        yaoBase ||= new window.PIXI.BaseTexture(yaoSheet);
        f.tex = new window.PIXI.Texture(yaoBase,new window.PIXI.Rectangle(x,y,tile,tile));
      }
      frames.set(key,f);
    }
    return frames.get(key);
  }
  let yaoBase;
  function figure(name) {
    if (!name) return null;
    let skin;
    try { skin = XY.HEROES && XY.HEROES[name] && XY.Fashion?.skinFor ? XY.Fashion.skinFor(XY.State?.get?.(), name) : undefined; } catch (_) { skin = undefined; }
    const image = window.Figurines?.image(name, skin);
    if (!image?.naturalWidth || !image.naturalHeight) return null;
    if (!figures.has(image)) {
      const source = document.createElement('canvas');
      source.width = source.height = tile;
      const scale = tile / Math.max(image.naturalWidth, image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      source.getContext('2d').drawImage(image, (tile-w)/2, (tile-h)/2, w, h);
      let tex = null;
      try { if (renderer && window.PIXI) tex = new window.PIXI.Texture(new window.PIXI.BaseTexture(source)); } catch (_) { tex = null; }
      figures.set(image, { source, tex, x:0, y:0, key:image.src });
      if (figures.size > FIG_CAP) {
        const oldest = figures.keys().next().value;
        const gone = figures.get(oldest);
        figures.delete(oldest);
        gone?.tex?.destroy(true);
      }
    }
    return figures.get(image);
  }
  function mount(container,s) {
    stop();
    host=container; pool=[]; targets=[]; layer=null; lastViews=[];
    paint();
    ratio=Math.min(window.devicePixelRatio||1,2);
    const P=window.PIXI;
    let use3d=false;
    // 方案 B：地面层(2D under) → Three 低模 3D → 特效/血条层(2D over)；不可用时整体回退旧路径。
    if (window.XY && XY.Field3D && XY.Field3D.enabled()) {
      under=document.createElement('canvas'); uctx=under.getContext('2d');
      under.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
      host.appendChild(under);
      if (XY.Field3D.mount(host)) { use3d=true; mode3d=true; }
      else { under.remove(); under=uctx=null; }
    }

    if (!use3d && P) {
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
    if (renderer) {
      over=document.createElement('canvas');
      over.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
      host.appendChild(over);
      octx=over.getContext('2d');
    }
    paintWeapons();
    bladeReduced=reduceMotion(); warmBladeTints();
    if (window.ResizeObserver) {
      observer=new ResizeObserver(()=>{ if(state) draw(state); }); observer.observe(host);
    }
    draw(s);
  }

  function releaseGL() {
    if (stage) stage.destroy({children:true});
    if (frames) for (const f of frames.values()) f.tex?.destroy();
    if (wframes) for (const f of wframes) if (f && f.tex) f.tex.destroy();
    wbase?.destroy();
    for (const f of figures.values()) f.tex?.destroy(true);
    figures.clear();
    yaoBase?.destroy(); yaoBase=null;
    base?.destroy(); renderer?.destroy(true);
    stage=base=renderer=null; wbase=null; wstage=null; wframes=null; wpool=[]; wused=0; wLeft=0; wOn=false;
  }
  function stop() {
    observer?.disconnect(); view?.remove(); releaseGL();
    if(mode3d && window.XY && XY.Field3D) XY.Field3D.stop();
    under?.remove(); over?.remove();
    observer=host=view=atlas=ctx=state=frames=pool=targets=null;
    under=uctx=over=octx=null; mode3d=false; layer=null; lastOrder=null; lastViews=[];
    width=height=0; runnerView=null;
    bLeft=0; vibeAt=-9; bladeReduced=false; lastBlades=null; bladeFx.clear(); bladeStat={blits:0,spikes:0,exits:0,trails:0,bossRing:0}; bladeWheelInfo=null; bladeHeroInfo=null;
    watlas=wframes=wbase=wstage=null; wpool=[]; wused=0; wLeft=0; wOn=false;
  }

  // 两条路径共用同一图集、绘制顺序和屏幕坐标。WebGL 每帧只更新池内精灵。
  // key 允许为主图集帧名（string）或 figurine 独立帧对象（自带 source/tex），两者共用同一池与 tint 逻辑。
  function blit(key,x,y,w,h=w,alpha=1,angle=0,tint=0xffffff) {
    if (alpha<=0 || !w || !h) return;
    const f=typeof key==='string'?frames.get(key):key;
    if (!f) return;
    const g=layer==='skill'?overCtx():mode3d && layer==='under'?uctx:ctx;
    if (renderer && layer!=='skill') {
      if (!f.tex) return;
      let sp=pool[used];
      if (!sp) {
        sp=new window.PIXI.Sprite(f.tex); sp.anchor.set(.5); stage.addChild(sp); pool.push(sp);
      }
      used++; sp.visible=true; sp.texture=f.tex; sp.position.set(x,y);
      sp.scale.set(w/tile,h/tile); sp.alpha=alpha; sp.rotation=angle; sp.tint=tint;
      return;
    }
    if (!g) return;
    g.save(); g.translate(x,y); g.rotate(angle); g.scale(w/tile,h/tile); g.globalAlpha=alpha;
    if (key==='bar') {
      g.fillStyle='#'+tint.toString(16).padStart(6,'0'); g.fillRect(-64*1.45,-64*1.45,128*1.45,128*1.45);
    } else if (tint===0xffffff) {
      g.drawImage(f.source||atlas,f.x,f.y,tile,tile,-tile/2,-tile/2,tile,tile);
    } else {
      f.colors ||= new Map();
      if (!f.colors.has(tint)) {
        const img=document.createElement('canvas'); img.width=img.height=tile;
        const c2=img.getContext('2d'); c2.drawImage(f.source||atlas,f.x,f.y,tile,tile,0,0,tile,tile);
        c2.globalCompositeOperation='multiply'; c2.fillStyle='#'+tint.toString(16).padStart(6,'0'); c2.fillRect(0,0,tile,tile);
        c2.globalCompositeOperation='destination-in'; c2.drawImage(f.source||atlas,f.x,f.y,tile,tile,0,0,tile,tile);
        f.colors.set(tint,img);
      }
      g.drawImage(f.colors.get(tint),-tile/2,-tile/2);
    }
    g.restore();
  }

  const runner = typeof Image === 'function' ? new Image() : null;
  const wheel = typeof Image === 'function' ? new Image() : null;
  const sabers = typeof Image === 'function' ? new Image() : null;
  const saberRows = {normal:0, armor:1, resist:2, assassin:3, ranged:4, flying:5, healer:6, summoner:7, hexer:8, breaker:9, elite:1, boss:9};
  if (runner) {
    sabers.src='assets/foe-sabers.webp';
    runner.src='assets/hero8.webp';
    wheel.src='assets/golden-wheel.webp';
  }
  function wardOrbit(n,phase) {
    return Array.from({length:n},(_,i)=>{
      const a=phase+TAU*i/n;
      return {a,x:Math.cos(a),z:Math.sin(a),i};
    }).sort((a,b)=>a.z-b.z);
  }
  function wardRing(c,y,r,h,color,w) {
    c.save(); c.translate(0,y); c.scale(1,h);
    arcFx(c,0,0,r,0,TAU,color,w); c.restore();
  }
  function wardGold(c,x,w) {
    const g=c.createLinearGradient(x,0,x+w,0);
    ['#733009','#ffb727','#fffbd1','#ee9320','#a74b0a','#ffe887'].forEach((v,i)=>g.addColorStop(i/5,v));
    return g;
  }
  function wardLotus(c,r,open,phase) {
    if(open<=0) return;
    const k=r*(.28+.72*open)/100;
    c.save(); c.translate(0,24); c.scale(k,k*.63);
    const petal=wardGold(c,0,112);
    for(const {a,z} of wardOrbit(10,phase)) {
      c.save(); c.translate(0,-(1-open)*43-10+z*9); c.rotate(a);
      c.beginPath(); c.moveTo(7,0); c.bezierCurveTo(34,-36,67,-24,100,0);
      c.bezierCurveTo(66,31,29,29,7,0); c.closePath();
      c.fillStyle=petal; c.fill(); c.strokeStyle='#ffe390'; c.lineWidth=3; c.stroke();
      facet(c,[[7,0],[55,18],[99,0],[53,4]],'#883009aa');
      facet(c,[[27,0],[64,-8],[99,0]],'#fffacb'); c.restore();
    }
    c.restore();
  }
  function wardRocks(c,phase,rise,flash) {
    for(const {a,x,z} of wardOrbit(3,phase)) {
      const k=(.58+.42*rise)*(1+z*.14), ridge=6*Math.sin(2*a);
      c.save(); c.translate(x*70,z*44+32*(1-rise)); c.scale(k,k);
      c.rotate(x*.26);
      const A=[-20,-18], B=[3,-32], C=[22,-14], D=[16,18], E=[-4,32], F=[-19,12], M=[ridge,-7];
      facet(c,[A,B,C,[20,22],[-3,38],[-22,15]],'#481e10');
      facet(c,[A,B,C,M],'#ffc55b'); facet(c,[A,M,F],'#ce7025');
      facet(c,[M,C,D,E],'#804016'); facet(c,[F,M,E],'#a95116');
      facet(c,[B,C,M],'#ef942a'); facet(c,[A,B,M],'#ffeb93');
      facet(c,[M,[ridge+4,-5],E],'#ffc044'); facet(c,[M,C,[ridge+3,-3]],'#fff2ae');
      c.globalAlpha*=flash; facet(c,[A,B,C,D,E,F],'#ffdc7177');
      facet(c,[F,[ridge,2],D,[ridge,10]],'#fffac4'); c.restore();
    }
  }
  function wardBell(c,p) {
    const hit=Math.max(0,p-.34), shake=Math.sin(hit*52)*Math.exp(-hit*6);
    if(hit>0) wardRing(c,34,62+46*hit,.41,'#ffe994',7-8*hit);
    c.save(); c.translate(0,-65*Math.max(0,1-p/.34)**2); c.rotate(.085*shake);
    const metal=wardGold(c,-70,140);
    arcFx(c,0,-68,12,0,TAU,metal,7);
    c.beginPath(); c.moveTo(-69,32); c.bezierCurveTo(-48,4,-72,-63,0,-63);
    c.bezierCurveTo(72,-63,48,4,69,32); c.ellipse(0,32,69,15,0,0,Math.PI);
    c.save(); c.globalAlpha*=.52; c.fillStyle=metal; c.fill(); c.restore();
    c.strokeStyle='#ffda72'; c.lineWidth=4; c.stroke();
    for(const x of [-1,1]) facet(c,[[34*x,-45],[49*x,-20],[56*x,19],[43*x,4]],'#fff6bcaa');
    for(const [y,r] of [[-36,43],[16,61],[32,69]]) {
      wardRing(c,y+3,r,.22,'#8b440e',7); wardRing(c,y,r,.22,metal,6);
    }
    c.restore();
  }
  function drawWardCast(c,id,p,t) {
    const bloom=Math.min(1,p*2.4), phase=t*.48+TAU*p;
    if(id==='liusha') return wardRocks(c,phase*.62,bloom,Math.sin(Math.PI*p));
    if(id==='hushen') return wardBell(c,p);
    if(id==='ganlu') {
      wardLotus(c,75,bloom,phase*.14);
      for(let i=0;i<5;i++) {
        const q=Math.max(0,(p-i*.055)/(1-i*.055)), x=(i-2)*34+8*Math.sin(phase+i), y=22-105*q+Math.abs(i-2)*12;
        const r=10*Math.min(1,q*6);
        if(!r) continue;
        facet(c,[[x-r*.9,y-3],[x,y-r*1.7],[x+r*.9,y-3]],'#95ffda');
        orb(c,x,y,r,'#087664','#baffef'); orb(c,x-r*.28,y-r*.38,r*.27,'#aaffec','#fff');
      }
      return;
    }
    const red=id==='juanlian', lock=Math.max(0,(p-.56)/.44), r=red?89-15*lock:82;
    if(!red) {
      wardLotus(c,79,bloom,phase*.11);
      wardLotus(c,56,Math.max(0,Math.min(1,(p-.21)*2.6)),.31-phase*.13);
    }
    c.save(); c.scale(1,.72);
    arcFx(c,0,0,r,0,TAU,'#9a511b',4);
    if(red && lock>0) {
      c.save(); c.globalAlpha*=lock;
      for(const d of [61,87]) arcFx(c,0,0,d,0,TAU,wardGold(c,-d,2*d),5);
      for(const {a} of wardOrbit(8,phase)) {
        c.save(); c.rotate(a);
        facet(c,[[58,0],[74,-13],[94,0],[74,13]],'#874214');
        facet(c,[[60,0],[74,-10],[90,0],[74,4]],'#ffcf56'); c.restore();
      }
      c.restore();
    }
    c.restore();
    for(const {x,z,a,i} of wardOrbit(16,phase)) {
      const ruby=red && i%4!==0, size=(9+1.8*z)*(1-.85*lock);
      if(!red && lock>0) arcFx(c,x*r,z*r*.72,8,a-.38,a+.38,'#fff398',size);
      orb(c,x*r,z*r*.72,size,ruby?'#690e13':'#90410b',ruby?'#ff8860':'#fff4a2');
    }
  }
  function orb(c,x,y,r,base,highlight) {
    const g=c.createRadialGradient(x-r*.32,y-r*.42,0,x,y,r);
    g.addColorStop(0,'#fff'); g.addColorStop(.32,highlight); g.addColorStop(1,base);
    c.fillStyle=g; c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
  }
  function facet(c,points,fill) {
    c.fillStyle=fill; c.beginPath();
    for(const [x,y] of points) c.lineTo(x,y);
    c.closePath(); c.fill();
  }
  function arcFx(c,x,y,r,start,end,color,lineWidth) {
    c.strokeStyle=color; c.lineWidth=lineWidth;
    c.beginPath(); c.arc(x,y,r,start,end); c.stroke();
  }
  // 半径占比、单次动画秒数、附魔秒数、绘制函数、刃光颜色。轰击每一击独立刷新。
  const castStyle={
    ganlu:[.45,.68,6,drawWardCast,jade], hushen:[.50,.64,4,drawWardCast,gold], pudu:[.75,.8,4,drawWardCast,light],
    jindou:[.50,.45,6,drawWeaponCast,gold], chongxiao:[.60,.48,6,drawWeaponCast,'#ff6425'], dasheng:[.78,.78,5,drawWeaponCast,'#ff8d26'],
    tianpeng:[.55,.68,5,drawWaterCast,'#46ebff'], xingyu:[.65,.53,5,drawWaterCast,'#c6adff'], jiuchi:[.80,.68,.8,drawWaterCast,'#96faff'],
    liusha:[.50,.58,4,drawWardCast,gold], hengsao:[.65,.56,6,drawWeaponCast,'#ffac4b'], juanlian:[.75,.8,6,drawWardCast,'#ffc062']
  };
  function castImprint(c,s,id,t,age,angle,color) {
    if(id==='hushen') {
      if(s.team.some(h=>h.barrier>0 && h.barrierUntil>t)) arcFx(c,0,0,43,0,TAU,'#ffed9eaa',2.6);
      return;
    }
    if(id==='liusha'||id==='juanlian') {
      const sha=s.team.find(h=>h.id==='sha');
      if(id==='liusha' && sha.tauntUntil>t && age>=.435) {
        c.globalAlpha*=clamp((age-.435)/.145);
        c.scale(.5,.5); wardRocks(c,(t*.48+TAU)*.62,1,clamp(1-(t-sha.guardFxAt)/.18));
      }
      if(id==='juanlian' && sha.reflectUntil>t) {
        wardRing(c,0,56,.72,'#f9b054aa',3);
        const q=(t-sha.reflectFxAt)/.32;
        if(q>=0 && q<1) {
          c.globalAlpha*=1-q; c.rotate(sha.reflectAngle);
          arcFx(c,0,0,42+q*42,-.67,.67,color,7-5*q);
        }
      }
      return;
    }
    c.rotate(angle);
    if(id==='pudu') c.globalAlpha*=.72+.26*Math.sin(t*4);
    if(id==='jiuchi') c.globalAlpha*=clamp(1-age/.64);
    for(let i=0;i<8;i++) {
      c.rotate(TAU/8);
      if(id==='ganlu') {
        if(i%2) orb(c,75+6*Math.sin(t*5+i),0,2.8,'#16ac75',color);
      } else if(id==='xingyu') {
        if((Math.floor(t*6)+i)%4) continue;
        c.beginPath(); c.moveTo(81,0); c.lineTo(79,17); c.lineTo(67,24); c.lineTo(72,38); c.lineTo(57,57);
        c.strokeStyle=color; c.lineWidth=2.4; c.stroke();
      } else if(id==='chongxiao'||id==='hengsao') {
        facet(c,[[71,-8],[87,0],[73,4]],color);
        facet(c,[[71,-8],[87,0],[74,-2]],light);
      } else {
        arcFx(c,0,0,82,-(id==='jindou'?.38:.25),0,color,id==='jiuchi'?6:3);
        if(id==='dasheng'||id==='tianpeng') arcFx(c,0,0,77,-.32,-.08,color,1.7);
      }
    }
  }
  function castLayer(c,s,t,radius,angle) {
    const casts=s.ring.casts;
    if(!casts) return;
    const active=Object.keys(casts).filter(id=>castStyle[id] && t-casts[id].at<castStyle[id][2]);
    if(!active.length) return;
    // 先在当前帧的物理圈心裁剪，再做局部投影。内缩一像素留出抗锯齿余量。
    c.save(); c.beginPath(); c.arc(0,0,Math.max(0,radius*.9-1),0,TAU); c.clip();
    c.scale(radius/100,radius/100);
    const count=active.filter(id=>t-casts[id].at<castStyle[id][1]).length;
    for(const id of active) {
      const [size,duration,life,paint,color]=castStyle[id], {at,shot}=casts[id], age=t-at;
      c.save(); c.globalAlpha*=clamp((life-age)*5)/Math.sqrt(active.length);
      castImprint(c,s,id,t,age,angle,color); c.restore();
      if(age>=duration) continue;
      const p=age/duration;
      c.save(); c.globalAlpha*=clamp((1-p)*4)/Math.sqrt(count);
      c.scale(size,size);
      paint(c,id,bladeReduced?.52:p,bladeReduced?at:t,shot);
      c.restore();
    }
    c.restore();
  }
  function castShake(s,t) {
    const pulse=s.ring?.castPulse;
    if (bladeReduced || !pulse || pulse.hero!==s.lead?.id) return 0;
    const age=t-pulse.at;
    return age>=0 && age<.1 ? Math.sin(Math.PI*age/.1)*.03 : 0;
  }
  let runnerView=null;
  function heroBladeCount(lead) {
    return Math.max(1,Math.ceil(8*clamp(lead.hp/lead.max)));
  }
  function drawRunner(s,t,lead) {
    const c=overCtx(), r=s.ring, radius=s.ringR*width/100;
    const x=screenX(s.ringC.x), y=screenY(s.ringC.y);
    const frame=s.walking && !bladeReduced ? 1+Math.floor(s.runPhase) : 0;
    const spiked=s.team.some(h=>h.castUntil>t) || r.formUntil>t || r.guardUntil>t || r.tickUntil>t || r.rUntil>t || Object.values(r.edges).some(e=>e?.until>t);
    const angle=orbits.get(s).angle;
    c.save();
    c.translate(x,y);
    c.save();
    c.rotate(angle);
    // 刀尖位于原图半径的 96%，对齐实际碰撞边界。
    const scale=radius/(384*.96), n=heroBladeCount(lead);
    // 取图集正右方的单刀，以同一刀尖半径均匀排布。
    for(let i=0;i<n;i++) {
      c.drawImage(wheel,(spiked?768:0)+568,336,200,96,184*scale,-48*scale,200*scale,96*scale);
      c.rotate(TAU/n);
    }
    c.restore();
    castLayer(c,s,t,radius,angle);
    const size=Math.min(width*.18,XY.BALANCE.ring.r0*width/100,112);
    c.fillStyle='rgba(28,16,30,.35)';
    c.beginPath(); c.ellipse(0,size*.39,size*.19,size*.045,0,0,TAU); c.fill();
    c.drawImage(runner,frame*160,s.runDir*160,160,160,size*(castShake(s,t)-.5),-size/2,size,size);
    c.restore();
    runnerView={dir:s.runDir,frame,spiked};
    bladeHeroInfo=idleHeroes();
    for (const h of bladeHeroInfo) {
      const unit=s.team.find(u=>u.id===h.id);
      if (unit) {
        h.buff=engraveOf(s,unit,t);
        h.ring=ringOfEng(h.buff);
      }
    }
    bladeWheelInfo={n,frame:'golden-wheel',rpx:radius,cx:x,cy:y,color:0xffcf57,trail:0,phase:nextPhase(s,tkOf()).phase};
  }

  // 兵器金属光泽。
  function weaponMetal(c,r,colors,spin) {
    const g=c.createLinearGradient(0,-r,0,r);
    g.addColorStop(0,colors[0]); g.addColorStop(.3+.14*Math.sin(spin),colors[1]);
    g.addColorStop(.6,colors[2]); g.addColorStop(1,colors[0]);
    return g;
  }
  function weaponStaff(c,len,spin,moon=false) {
    const tilt=Math.sin(spin), r=moon?4:5;
    const brass=weaponMetal(c,r+2,['#873410','#fffed7','#ffb41e'],spin);
    const body=weaponMetal(c,r,moon?['#14233a','#91fff1','#22878a']:['#731128','#ffb477','#ee3015'],spin);
    c.save(); c.scale(1-.2*tilt*tilt,1);
    for (const side of [-1,1]) {
      const h=r*(1+.25*tilt*side);
      c.save(); c.scale(side,h/r);
      facet(c,[[-1,-r],[len,-h],[len,h],[-1,r]],body);
      c.fillStyle=brass;
      c.fillRect(len-21,-r-1,3,2*r+2); c.fillRect(len-16,-r-2,16,2*r+4);
      c.fillStyle='#a94717'; c.fillRect(len-12,-r-2,2,2*r+4);
      c.fillStyle=side*tilt>0?'#fff0a3':'#bb5612';
      c.beginPath(); c.ellipse(len,0,1+3*Math.abs(tilt),r+2,0,0,TAU); c.fill();
      c.restore();
    }
    if (moon) {
      c.translate(len,0); c.scale(1,.82+.18*Math.cos(spin));
      c.fillStyle=weaponMetal(c,26,['#683223','#fffde2','#efad47'],spin);
      c.beginPath(); c.moveTo(14,-26); c.bezierCurveTo(-16,-17,-16,17,14,26);
      c.quadraticCurveTo(-5,0,14,-26); c.fill();
      facet(c,[[14,-26],[-1,-9],[5,-10]],'#fffbe5');
      orb(c,-4,0,5,'#164250','#80fff6');
    }
    c.restore();
  }
  function drawWeaponCast(c,id,p,t) {
    const u=p*(2-p), spin=5*p+t*3;
    if (id==='jindou') {
      c.scale(1.7,1.7);
      const a=TAU*(.5+.5*p), z=.8+.2*Math.cos(a+.5);
      for (let i=0;i<3;i++) arcFx(c,0,0,32+i*5,a-Math.min(p*3,.7+i*.23),a,i===1?light:gold,4-i);
      c.translate(37*Math.cos(a),37*Math.sin(a)); c.rotate(a+TAU*.25); c.scale(z,z);
      for (const [x,y,r] of [[-14,3,6],[0,1,11],[10,3,8],[-6,5,7]]) orb(c,x,y,r,'#b54c0c','#fff68c');
      arcFx(c,1,0,5,-2.8,2,light,2);
      return;
    }
    if (id==='hengsao') {
      c.rotate(-2.4+3.1*u); c.scale(1.45,1.1+.26*Math.sin(p*3));
      const r=48+17*u;
      c.fillStyle='rgba(255,144,26,.52)'; c.beginPath(); c.arc(0,0,r,-1.95,.42);
      c.quadraticCurveTo(r*.8,-r*.7,r*Math.cos(-1.95),r*Math.sin(-1.95)); c.fill();
      arcFx(c,0,0,r,-1.85,.4,'#ffae35',4); arcFx(c,0,0,r,-1.5,.25,light,2);
      weaponStaff(c,46,spin,true);
      return;
    }
    if (id==='chongxiao') {
      c.scale(1.26,1.26); c.translate(37,-10*u); c.rotate(.6-1.85*u);
      arcFx(c,0,0,30,0,1.1*u,'#ff781b',7); arcFx(c,0,0,33,0,.85*u,light,2);
      weaponStaff(c,31,spin);
      c.translate(28,0);
    } else if (id==='dasheng') {
      for (let i=0;i<3;i++) {
        const q=clamp((p-i*.21)*2.3);
        if (!q || q===1) continue;
        c.save(); c.globalAlpha*=clamp(4*(1-q)); c.rotate([-.8,.8,0][i]+(i===1?-1:1)*(q- .6)*1.4);
        for (const a of [0,TAU*.5]) arcFx(c,0,0,71,a-(i===1?0:q),a+(i===1?q:0),gold,5);
        weaponStaff(c,74,spin+i); c.restore();
      }
      if (p<.6) return;
    } else return;
    const burst=id==='dasheng', f=burst?(p-.6)*2.5:p;
    for (let i=0;i<(burst?18:8);i++) {
      const d=(burst?26+42*f:4+13*f)*(1-.09*(i%4));
      c.save(); c.rotate(i*2.4+f*.45);
      facet(c,[[d-6,0],[d,-2],[d+5,0],[d,2]],i%2?light:burst?gold:'#ff5213'); c.restore();
    }
  }

  const overCtx = () => octx || ctx;
  const RING_FCOLOR={spike:0xffc94d,water:0x43deff,fire:0xff6328,thunder:0x9af0ff,light:0xffd45e,sand:0xe8b45a,venom:0x8ff08a};
  const RING_FSTAMP={spike:'spike',water:'water',fire:'fire',thunder:'spark',light:'falun',sand:'sandSwirl',venom:'lotus'};
  function waterRibbon(c,a,r,y,h,spiral) {
    const rim=[],foot=[];
    for(let i=0;i<=22;i++) {
      const u=i/22, b=a+u*(spiral?3.7:1.56), d=r*(spiral?.49+.51*u:1);
      const x=d*Math.cos(b), z=y+d*.58*Math.sin(b), crest=h*Math.sin(Math.PI*u);
      rim.push([x,z-crest*(1+.21*Math.sin(5*b))]);
      foot.push([x*.94,z+crest*.22]);
    }
    const g=c.createLinearGradient(0,y-r*.6-h,0,y+r*.6);
    g.addColorStop(0,'#92ffffbc'); g.addColorStop(.54,'#1174e78c'); g.addColorStop(1,'#20f5ffad');
    facet(c,rim.concat(foot.reverse()),g);
    c.beginPath(); rim.forEach(([x,z])=>c.lineTo(x,z));
    c.strokeStyle='#70ffff91'; c.lineWidth=5; c.stroke();
    c.strokeStyle='#e2ffff'; c.lineWidth=1.8; c.stroke();
  }
  function drawWaterCast(c,id,p,t,shot) {
    c.lineJoin=c.lineCap='round';
    if(id==='tianpeng') {
      c.scale(1.68,1.68);
      const turn=t*3+p*4, r=42+12*Math.sin(p*Math.PI);
      for(let i=0;i<3;i++) waterRibbon(c,turn+i*TAU/3,r,5,13+i*3,true);
      for(let i=0;i<7;i++) {
        const a=turn+i*TAU/7, u=(p+i*.37)%1, d=32+10*Math.cos(i*4);
        orb(c,d*Math.cos(a),d*.42*Math.sin(a)-31*u,5*Math.sin(u*Math.PI)+.6,'#087aca','#edffff');
      }
    } else if(id==='xingyu') {
      c.scale(1.36,1.36);
      for(let i=0;i<3;i++) {
        const u=clamp((p-i*.07)*4), x=[-41,42,23][i], y=[13,18,43][i];
        const sx=[34,-31,-52][i], sy=[-52,-54,-29][i], flick=Math.floor(t*22)+i*5;
        c.beginPath(); c.moveTo(sx,sy);
        for(let j=1;j<=8;j++) {
          const f=u*j/8, k=Math.sin(f*Math.PI);
          c.lineTo(sx+(x-sx)*f+13*k*Math.sin(flick+j*4),sy+(y-sy)*f+7*k*Math.cos(j*3+i));
        }
        for(const [w,color] of [[15,'#5533ff59'],[7,'#7763ff'],[3,'#eaffff']]) {
          c.strokeStyle=color; c.lineWidth=w; c.stroke();
        }
        if(u<1) continue;
        orb(c,x,y,6,'#5943ff','#ffffff');
        c.save(); c.translate(x,y); c.scale(1,.5);
        for(let j=0;j<3;j++) {
          const a=t*13+j*TAU/3;
          arcFx(c,0,0,11+5*Math.sin(p*12+i),a,a+1.6,j?'#80deff':'#be8aff',3);
        }
        c.restore();
      }
    } else if(id==='jiuchi') {
      const hit=clamp(p/.38), lift=1-hit*hit, u=clamp((p-.38)/.62), side=shot%2?1:-1;
      const a=shot*1.7+u*1.2, r=38+40*Math.sqrt(u), h=22*Math.sin(Math.PI*Math.sqrt(u));
      if(u>0) for(let i=0;i<4;i++) waterRibbon(c,a+i*TAU/4,r,20,h,false);
      c.save(); c.scale(side,1); c.translate(23*lift,14-50*lift-9*u);
      c.rotate(-.61*lift+.09*Math.sin(shot*2)); c.scale(1-.35*lift,1);
      const steel=c.createLinearGradient(0,-9,0,7);
      ['#283969','#c4eaff','#ffffff','#6086bc','#24345b'].forEach((v,i)=>steel.addColorStop(i/4,v));
      facet(c,[[-7,0],[3,0],[41,-55+26*lift],[33,-58+26*lift]],'#442741');
      facet(c,[[-4,0],[-1,0],[38,-56+26*lift],[35,-57+26*lift]],'#ffa946');
      for(let i=-4;i<=4;i++) {
        const x=i*12, tip=27-8*lift-i*i*.27;
        facet(c,[[x-5,2],[x+5,2],[x+4,tip-6],[x-2,tip],[x-4,tip-8]],'#354c81');
        facet(c,[[x-4,4],[x,4],[x+1,tip-8],[x-2,tip]],'#bbdeff');
        facet(c,[[x-4,4],[x-2,4],[x-2,tip]],'#fff');
      }
      facet(c,[[-55,-4],[-47,-9],[47,-9],[55,-4],[51,7],[-51,7]],steel);
      orb(c,0,-2,10,'#9c4519','#fff795'); orb(c,0,-2,6,'#114ab0','#a6ffff');
      c.restore();
      if(u>0) {
        waterRibbon(c,.79,r,23,h*.8,false);
        for(let i=0;i<10;i++) {
          const b=i*2.4+shot;
          orb(c,r*.93*Math.cos(b),26+r*.45*Math.sin(b)-h*(1.3+.6*Math.sin(i*7)),2+i%4,'#147ad0','#eeffff');
        }
      }
    }
  }
  function ringLayer(s,t,W,H) {
    const r=s.ring; if(!r||!s.ringC||!s.ringR) return;
    const cx=screenX(s.ringC.x), cy=screenY(s.ringC.y), Rpx=s.ringR*W/100;
    const form=r.formUntil>t?r.form:null, fc=RING_FCOLOR[form]||0xffd27a;
    const angle=orbits.get(s).angle;
    bladeWheel(s,r,t,cx,cy,Rpx);
    if(r.casts) return;
    if(form&&RING_FSTAMP[form]){
      for(let i=0;i<12;i++){
        const a=i*TAU/12+angle, px=cx+Math.cos(a)*Rpx, py=cy+Math.sin(a)*Rpx;
        const sz=form==='spike'?Rpx*.34:Rpx*.3;
        blit(RING_FSTAMP[form],px,py,sz,sz,.82,a+Math.PI/2,fc);
      }
    }
    if(r.guard&&r.guardUntil>t){
      const fade=Math.min(1,(r.guardUntil-t)*2);
      for(let i=0;i<8;i++){
        const a=i*TAU/8+angle, px=cx+Math.cos(a)*Rpx, py=cy+Math.sin(a)*Rpx;
        if(r.guard==='bell') blit('bell',px,py,Rpx*.5,Rpx*.5,.8*fade,a+Math.PI/2,0xffd166);
        else blit('sandSwirl',px,py,Rpx*.52,Rpx*.3,.8*fade,a+Math.PI/2,0xe8b45a);
      }
    }
    const ed=r.edges||{}, slow=ed.slow&&ed.slow.until>t, bleed=ed.bleed&&ed.bleed.until>t, root=ed.root&&ed.root.until>t;
    if(slow||bleed){
      const col=slow?0x9beaff:0xff6b6b;
      for(let i=0;i<16;i++){
        const a=i*TAU/16+angle, px=cx+Math.cos(a)*Rpx, py=cy+Math.sin(a)*Rpx;
        blit('spark',px,py,Rpx*.16,Rpx*.2,.55,a,i%2?0xffffff:col);
      }
    }
    if(root){
      for(let i=0;i<4;i++){
        const a=i*TAU/4+angle, px=cx+Math.cos(a)*Rpx, py=cy+Math.sin(a)*Rpx;
        blit('glyphDing',px,py,Rpx*.42,Rpx*.42,.8,0,0xffe9a0);
      }
    }
  }
  function drawFoeHealth(c,u,p,t) {
    if(!c || u.hp>=u.max) return;
    const pct=clamp(u.hp/u.max), w=p.rpx*1.5, h=Math.max(2,p.rpx*.13);
    const x=p.gx-w/2, y=p.gy-p.rpx-(runnerView && u.kind!=='scroll'?.31*p.d:0)-h-2;
    const col=({boss:'#ff4d6d',elite:'#ff8a3d',healer:'#5ad8a2',armor:'#8fb3c4',resist:'#a99bff',flying:'#49ccde'}[u.kind])||'#ffb36b';
    c.save();
    c.fillStyle='rgba(41,21,42,.85)'; c.fillRect(x-1,y-1,w+2,h+2);
    c.fillStyle=u.hitUntil>t?'#fff':col; c.fillRect(x,y,w*pct,h);
    c.restore();
  }
  // 接触反馈（over 层）：B 段呼吸弧 + A 段交击 spark/刃光 + C 段 elite×1.3/boss 扩散环 + D 段残光；判定与 contactPlan 同源，全部走 blitB 预算。
  // 早退只由「无 bladeFx 条目」触发（DEF-C）：e.touch===false 仍可能处于 D 段，须先发残光再返回；D 段残光是 exits 计数的唯一绘制点。
  function contactFx(c,p,u,s,t) {
    const C=s.ringC, Rpx=s.ringR*width/100, Cx=screenX(C.x), Cy=screenY(C.y);
    const e=bladeFx.get(p.seq);
    if(!e) return;
    const dx=p.gx-Cx, dy=p.gy-Cy, dPx=Math.max(1,Math.hypot(dx,dy)), ang=Math.atan2(dy,dx);
    const Tx=Cx+dx/dPx*Rpx, Ty=Cy+dy/dPx*Rpx;
    if(!e.touch) {   // D 段：只发残光（不画呼吸弧、不发 spark / A 段刃光 / boss 扩散环）
      if(e.drawExit) blitB('bladeArc',Tx,Ty,p.rpx*1.7,p.rpx*.65,.5*e.exitFade,ang,0xffe08a);
      return;
    }
    // 无兵器图集时以短弧标出接触点，正常刀轮只显示交击火花。
    if(!wOn) {
      c.save(); c.strokeStyle='#ffd27a'; c.lineWidth=2;
      c.globalAlpha=.55+.25*Math.sin(t*9.4)+.15*e.preQ;
      c.beginPath(); c.arc(Cx,Cy,Rpx,ang-.12,ang+.12); c.stroke(); c.restore();
    }
    if(u.kind==='scroll') {
      if(!bladeReduced && e.scrollSweep) blitB('bladeArc',Tx,Ty,p.rpx*1.6,p.rpx*.7,.25,ang,0xffe08a);
      return;
    }
    const scale=(1+.3*Math.max(e.impactQ,e.preQ))*(u.kind==='elite'?1.3:1);
    if(e.spark) blitB('spark',Tx,Ty,p.rpx*.9*scale,p.rpx*.9*scale,.55+.2*Math.sin(t*8.2),t*2.2,0xffe08a);
    if(!bladeReduced && e.impactQ>0) blitB('bladeArc',Tx,Ty,p.rpx*1.9,p.rpx*.7,.25+.35*e.impactQ,ang,0xfff3c4);
    if(!bladeReduced && u.kind==='boss' && e.hitQ>0 && bladeStat.bossRing<BLADE.maxBossRing && blitB('seal',Tx,Ty,p.rpx*(1+(1-e.hitQ)*2.2),p.rpx*(1+(1-e.hitQ)*2.2),.5*e.hitQ,t*1.6,0xffe9a0)) bladeStat.bossRing++;
  }

  // ---------- 兵典 100 式：武器图集 + 护法刀轮 + 敌方兵械环（纯表现，wOn=false 时全路径回退） ----------
  // 武器图集：10×10×128 离屏画布（不 appendChild、不并入主图集 90 帧）；PIXI 预建 100 格 Texture 并置于 stage 最底。
  // 主图集 10×9=90 已装满：新增帧须扩 rows 并同步 tools/glyph-test.js / effect-test.js / armory-test.js 的帧数断言（90/10/9）。
  function paintWeapons() {
    watlas=null; wframes=null; wbase=null; wstage=null; wpool=[]; wused=0; wLeft=0; wOn=false;
    const A=(typeof XY!=='undefined' && XY && XY.ARMORY) || null;
    if(!A || !A.items || !A.items.length || typeof A.drawWeapon!=='function') return;
    try {
      const cv=document.createElement('canvas');
      cv.width=cv.height=WCOLS*WTILE;
      const wc=cv.getContext('2d');
      if(!wc) return;
      const fr=[];
      for(let i=0;i<A.items.length;i++) {
        const it=A.items[i], idx=(it.no|0)-101;
        if(idx<0 || idx>=WCOLS*WCOLS) continue;
        const x=(idx%WCOLS)*WTILE, y=((idx/WCOLS)|0)*WTILE;
        fr[idx]={x,y};
        wc.save();
        wc.beginPath(); wc.rect(x+1,y+1,WTILE-2,WTILE-2); wc.clip();
        wc.translate(x+WTILE/2,y+WTILE/2); wc.scale(1.28,1.28);
        wc.lineCap=wc.lineJoin='round';
        A.drawWeapon(wc,it,0,0,100,0);
        wc.restore();
      }
      watlas=cv; wframes=fr;
      const P=window.PIXI;
      if(renderer && P && P.BaseTexture && P.Texture && P.Rectangle && P.Container) {
        let wb=null;
        try {
          wb=new P.BaseTexture(cv,{mipmap:P.MIPMAP_MODES.OFF});
          const ws=new P.Container();
          for(let i=0;i<fr.length;i++) if(fr[i]) fr[i].tex=new P.Texture(wb,new P.Rectangle(fr[i].x,fr[i].y,WTILE,WTILE));
          wb.update();
          stage.addChildAt(ws,0);
          wbase=wb; wstage=ws;
        } catch (_) { try{ wb && wb.destroy(); }catch(__){} wbase=null; wstage=null; }
      }
      wOn=!!(watlas && (!renderer || (wbase && wstage)));
    } catch (_) {
      watlas=null; wframes=null; wbase=null; wstage=null; wpool=[]; wused=0; wLeft=0; wOn=false;
    }
  }

  // 与 blit 同构的武器发射：no=101..200；w/h 为 128 格整格尺寸；light∈[0,1] 自叠加白闪；wLeft 硬上限同帧次数。
  function blitW(no,x,y,w,h=w,alpha=1,angle=0,light=0) {
    if(!wOn || wLeft<=0 || !(alpha>0) || !(w>0) || !(h>0)) return false;
    const f=wframes && wframes[no-101];
    if(!f) return false;
    wLeft--;
    if(renderer) {
      if(!f.tex) return true;
      let sp=wpool[wused];
      if(!sp) {
        sp=new window.PIXI.Sprite(f.tex); sp.anchor.set(.5); wstage.addChild(sp); wpool.push(sp);
      }
      wused++; sp.visible=true; sp.texture=f.tex; sp.position.set(x,y);
      sp.scale.set(w/WTILE,h/WTILE); sp.alpha=alpha; sp.rotation=angle;
      sp.tint=light>0 ? 0xfff2d6 : 0xffffff;
      return true;
    }
    const g=mode3d && layer==='under' ? uctx : ctx;
    if(!g || !watlas) return false;
    g.save(); g.translate(x,y); g.rotate(angle); g.scale(w/WTILE,h/WTILE); g.globalAlpha=alpha;
    g.drawImage(watlas,f.x,f.y,WTILE,WTILE,-WTILE/2,-WTILE/2,WTILE,WTILE);
    if(light>0) {
      g.globalCompositeOperation='lighter'; g.globalAlpha=alpha*Math.min(1,light);
      g.drawImage(watlas,f.x,f.y,WTILE,WTILE,-WTILE/2,-WTILE/2,WTILE,WTILE);
      g.globalCompositeOperation='source-over';
    }
    g.restore();
    return true;
  }

  // 刀族预算发射：与 blit 同早退判（alpha<=0/无 w,h 不计不画），同帧实发 ≤BLADE.maxBlits；计数与实际一一对应。
  function blitB(key,x,y,w,h=w,alpha=1,angle=0,tint=0xffffff) {
    if (alpha<=0 || !w || !h) return false;
    if (bLeft<=0) return false;
    bLeft--; bladeStat.blits++;
    blit(key,x,y,w,h,alpha,angle,tint);
    return true;
  }
  // 预建 (帧,tint) 缓存画布（仅 2D 路径；PIXI 走 sp.tint）——与 blit 懒建逻辑完全同构，供 mount 期预热。
  function tintCache(key,tint) {
    if (renderer || !frames) return;
    const f=frames.get(key);
    if (!f || tint===0xffffff) return;
    f.colors ||= new Map();
    if (f.colors.has(tint)) return;
    const img=document.createElement('canvas'); img.width=img.height=tile;
    const c2=img.getContext('2d'); c2.drawImage(atlas,f.x,f.y,tile,tile,0,0,tile,tile);
    c2.globalCompositeOperation='multiply'; c2.fillStyle='#'+tint.toString(16).padStart(6,'0'); c2.fillRect(0,0,tile,tile);
    c2.globalCompositeOperation='destination-in'; c2.drawImage(atlas,f.x,f.y,tile,tile,0,0,tile,tile);
    f.colors.set(tint,img);
  }
  function warmBladeTints() {
    if (renderer || !frames) return;
    for (const k of ['bladeMoon','bladeFang','bladeCleaver','bladeArc']) for (const c of BLADE_TINTS) tintCache(k,c);
    for (const [k,cs] of BLADE_WARM_OLD) for (const c of cs) tintCache(k,c);
  }
  const reduceMotion = () => { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  // 当前主角等级：优先 XY.State.expInfo()，其次 s.expBase，默认 1，夹在 [1,120]。
  function curLevel(s) {
    let v=null;
    try {
      if(typeof XY!=='undefined' && XY && XY.State && typeof XY.State.expInfo==='function') {
        const e=XY.State.expInfo();
        if(e && typeof e.level==='number') v=e.level;
      }
    } catch (_) {}
    if(v==null && s && s.expBase && typeof s.expBase.level==='number') v=s.expBase.level;
    v=Math.floor(Number(v)||1);
    if(!(v>=1)) v=1;
    return v>120 ? 120 : v;
  }

  // 圈沿刀轮主色：form > 沙 guard > 钟 guard > 默认（只读 battle ring 态）。
  function bladeColor(r,t) {
    if (r && r.form && r.formUntil>t && RING_FCOLOR[r.form]) return RING_FCOLOR[r.form];
    if (r && r.guard==='sand' && r.guardUntil>t) return BLADE.sandColor;
    if (r && r.guard==='bell' && r.guardUntil>t) return BLADE.bellColor;
    return BLADE.defColor;
  }
  // 相位：真实战斗取 s.ring.next - s.t（battle.js 每 tick 累加），合成夹具无 next 回退 tk-(s.t%tk)。
  function nextPhase(s,tk) {
    const r=s.ring;
    let ph=(r && Number.isFinite(r.next)) ? (r.next - s.t) : (tk - (s.t % tk));
    ph=Math.min(tk,Math.max(0,ph)); if(!(ph>0)) ph=tk;
    const since=tk-ph;
    return {phase:ph, since, preQ: ph<BLADE.pre?1-ph/BLADE.pre:0, hitQ: since<BLADE.hit?1-since/BLADE.hit:0};
  }
  // 每五次等效普攻转一圈。积分战斗时间，换装、加速和减速都不跳角。
  const orbits=new WeakMap();
  function advance(unit,t,rate) {
    let o=orbits.get(unit);
    if(!o || t<o.time) {
      o={time:0,angle:0,rev:0};
      orbits.set(unit,o);
    }
    o.rev=bladeReduced?0:rate/5;
    o.angle=(o.angle+(t-o.time)*TAU*o.rev)%TAU;
    o.time=t;
    return o;
  }
  function updateOrbits(s,t) {
    let sum=0, count=0;
    for(const h of s.team) {
      const speed=1+(s.haste>0?.4:0)+(s.pierce>0 && h.id==='wukong'?.5:0);
      const rate=h.hp>0?speed/h.stats.interval:0;
      advance(h,t,rate);
      if(h.hp>0) { sum+=rate; count++; }
    }
    advance(s,t,count?sum/count:0);
    for(const u of s.foes) {
      const rate=u.kind==='boss'?(u.slow>0?.6:1)/(s.phase===3?1.15:1.45):.5;
      advance(u,t,s.turned>0?0:rate);
    }
  }
  function bladeWheel(s,r,t,cx,cy,Rpx) {
    const lv=curLevel(s), ti=lv<=25?0:lv<=50?1:2, tier=BLADE.tiers[ti];
    const lead=s.lead?.hp>0?s.lead:s.team.find(h=>h.hp>0);
    const n=r.casts && lead?heroBladeCount(lead):tier.n, frame=tier.frame;
    const size=Math.min(BLADE.sizeMax,Math.max(BLADE.sizeMin,Rpx*tier.ks));
    const rc=Rpx, col=bladeColor(r,t), orbit=orbits.get(s);
    const tk=tkOf(), np=nextPhase(s,tk), preQ=bladeReduced?0:np.preQ;
    for(let i=0;i<n;i++) {
      const thk=orbit.angle + i*TAU/n;
      const px=cx+Math.cos(thk)*rc, py=cy+Math.sin(thk)*rc, ang=thk+Math.PI;
      blitB(frame,px,py,size*1.12,size*1.12,BLADE.alphaInk,ang,BLADE.ink);
      blitB(frame,px,py,size,size,BLADE.alphaBody,ang,col);
      if(!bladeReduced) blitB(frame,px,py,size*.72,size*.72,Math.min(1,BLADE.alphaGloss+BLADE.gloss*preQ),ang,0xffffff);
    }
    let trail=0;
    if(!bladeReduced && preQ>0) {
      // m1（PM 裁决）：相位刃光保留「第 0 把刀角」th0（与上方 for(i=0) 同相位），而非 contactPlan 算出的首个接触怪角；
      // contactPlan 后于 ringLayer 运行，若取接触角需重构 draw() 顺序（纯计算前移），风险>收益 → 保留本偏差，wiki 口径记「指向第 0 把刀角度」。
      const th0=orbit.angle, alpha=.18+.30*preQ;
      trail=alpha;
      blitB('bladeArc',cx+Math.cos(th0)*rc*BLADE.arcR,cy+Math.sin(th0)*rc*BLADE.arcR,size*1.5,size*.55,alpha,th0+Math.PI/2,col);
      const th1=th0+TAU/Math.max(1,n);
      blitB('bladeArc',cx+Math.cos(th1)*rc*BLADE.arcR,cy+Math.sin(th1)*rc*BLADE.arcR,size*1.5,size*.55,alpha,th1+Math.PI/2,col);
    }
    bladeWheelInfo={n,frame,ti:ti+1,rpx:rc,cx,cy,color:col,trail,phase:np.phase};
  }
  // 附魔→圈侧驱动字段名（info 用）。
  function ringOfEng(e) {
    return e==='light'||e==='dash'||e==='thunder'||e==='water'||e==='circle' ? 'form'
      : e==='heal'||e==='pudu' ? 'rAdd'
      : e==='barrier'||e==='taunt' ? 'guard'
      : e==='combo' ? 'tickMul' : e==='rush' ? 'edges' : e==='bombard' ? 'bursts' : e==='reflect' ? 'hero' : null;
  }
  // 12 技能附魔判据（只读 battle 态，每英雄短路取最高优先级）。
  function engraveOf(s,u,t) {
    const r=s.ring; if(!r) return null;
    const B=(typeof XY!=='undefined'&&XY&&XY.BALANCE&&XY.BALANCE.ring)||{};
    const r0=(B.r0)||24, ed=r.edges||{};
    if(u.id==='tang') {
      if(r.form==='light'&&r.formUntil>t) return 'light';
      if(r.rUntil>t && (r.rAdd||0) >= r0*.30-1e-6) return 'heal';
      if(r.rUntil>t && (r.rAdd||0) >= r0*.20-1e-6) return 'pudu';
      if(r.guard==='bell'&&r.guardUntil>t) return 'barrier';
      return null;
    }
    if(u.id==='wukong') {
      if(r.tickUntil>t && (r.tickMul||1)>1) return 'combo';
      if(r.form==='spike'&&r.formUntil>t&&ed.slow&&ed.slow.until>t) return 'rush';
      if(r.form==='spike'&&r.formUntil>t) return 'dash';
      return null;
    }
    if(u.id==='bajie') {
      if(r.form==='thunder'&&r.formUntil>t) return 'thunder';
      if(r.form==='water'&&r.bursts&&r.bursts.length&&r.bursts.some(b=>b.at>t)) return 'bombard';
      if(r.form==='water'&&r.formUntil>t) return 'water';
      return null;
    }
    if(u.id==='sha') {
      if((u.reflectUntil||0)>t) return 'reflect';
      if(r.guard==='sand'&&r.guardUntil>t) return 'taunt';
      if(r.form==='spike'&&r.formUntil>t) return 'circle';
      return null;
    }
    return null;
  }
  // 附魔额外装饰（走 blitB 预算；armory-test 满编帧 form 无/无 buff → 不触发）。
  function engraveFx(id,eng,hx,hy,size,t) {
    if(!eng || bladeReduced) return;
    const ang=t*3;
    if(id==='tang') {
      if(eng==='light') blitB('falun',hx,hy,size*2.4,size*2.4,.8,-t*1.4,RING_FCOLOR.light);
      else if(eng==='heal') blitB('lotus',hx-size*1.2,hy,size*1.1,size*1.1,.7,0,0xfff3c4);
      else if(eng==='pudu') {   // m2（designer line 6 pudu→星芒+高光）：「高光 ×1 + lotus 改 star」——star 主征 + 额外一枚高光掠光（blitB 预算内；首行已 bladeReduced 门）
        blitB('star',hx,hy-size*2,size*1.2,size*1.2,.7,t*1.4,0xffd45e);
        blitB('bladeArc',hx,hy,size*1.6,size*.6,.8,-t*1.4,0xffd45e);
      }
      else if(eng==='barrier') blitB('bell',hx,hy,size*2.6,size*2.6,.6,0,0xffd166);
    } else if(id==='wukong') {
      // m2：combo 半相位影与刃光改到 heroBlades 逐把发射（按 designer「半相位影 θ−π/n、α.35、1 枚/把 + 刃光」），本处不再降级为英雄中心 1 枚 bladeMoon。
      if(eng==='dash'||eng==='rush') blitB('bladeArc',hx,hy,size*1.6,size*.6,.5,ang,0xff9a3c);
    } else if(id==='bajie') {
      if(eng==='thunder') blitB('spark',hx,hy,size*1.6,size*1.6,.6,t*6,0x9af0ff);
      else if(eng==='bombard'||eng==='water') blitB('bladeArc',hx,hy,size*1.7,size*.6,.5,ang,0x43deff);
    } else if(id==='sha') {
      if(eng==='reflect') blitB('mingFlame',hx,hy,size*2.6,size*2.6,.6,t*1.2,0xffd166);
      else if(eng==='taunt') blitB('sandSwirl',hx,hy,size*2.4,size*1.2,.6,t*2,0xc68d4a);
      else if(eng==='circle') blitB('staff',hx,hy,size*2.2,size*2.2,.4,ang,0xffffff);
    }
  }
  // 四人本命飞刀（8 把）：轨道绕人、y 压扁 0.55、3 层 + 每把 1 拖尾；阵亡不绘；施法闪提亮。
  function heroBlades(s,units,t) {
    const Rpx=s.ringR*width/100, order=(typeof XY!=='undefined'&&XY&&XY.HERO_ORDER)||heroes, out=[];
    for(let idx=0;idx<order.length;idx++) {
      const id=order[idx], h=BLADE.heroes[id];
      if(!h) continue;
      const p=units.find(q=>q.ally && q.u && q.u.id===id);
      const alive=!!(p && p.u.hp>0);
      const eng=alive?engraveOf(s,p.u,t):null;
      const n=alive?h.n:0;
      const orbRpx=alive?Math.min(p.d*h.korb, Rpx*BLADE.orbCap)*(eng==='barrier'?1.15:eng==='water'?1.08:1):0;
      const orbR=(width&&alive)?orbRpx/(width/100):0;
      if(alive) {
        const hx=p.cx, hy=p.cy + p.d*BLADE.yOff;
        const attack=Math.min(1,Math.max(0,((p.u.attackUntil||0)-t)/.24));
        // m2：拖尾角走「buff→角覆盖表」（TRAIL_OVERRIDE），不再用 h.trail*(1+buffMul) 乘法近似；无覆盖的 buff 回退本命原值 h.trail。
        const trailAng=(eng&&TRAIL_OVERRIDE[eng]!=null)?TRAIL_OVERRIDE[eng]:h.trail;
        const size=Math.max(19,orbRpx*.72), bodyCol=eng==='taunt'?0xc68d4a:h.c1;
        // m2 高光 + M2 reduced 收口：light/reflect→常量 .85、thunder→8Hz 闪、attack→施法提亮；reduced 下三态全部退化为静态常量 .55（BLADE.alphaGloss）。
        let glossA=BLADE.alphaGloss;
        if(!bladeReduced) {
          if(eng==='light'||eng==='reflect') glossA=BLADE.glossHi;
          if(eng==='thunder') glossA+=BLADE.thunderHi*Math.abs(Math.sin(t*50));
          glossA+=BLADE.attackHi*attack;
        }
        glossA=Math.min(1,glossA);
        for(let k=0;k<n;k++) {
          const th=h.dir*orbits.get(p.u).angle + idx*TAU/4 + k*TAU/n;
          const px=hx+Math.cos(th)*orbRpx, py=hy+Math.sin(th)*orbRpx*BLADE.squash, ang=th+(h.dir>0?Math.PI:0);
          blitB(h.frame,px,py,size*1.12,size*1.12,BLADE.alphaInk,ang,BLADE.ink);
          blitB(h.frame,px,py,size,size,BLADE.alphaBody,ang,bodyCol);
          blitB(h.frame,px,py,size*.72,size*.72,glossA,ang,h.c2);
          if(!bladeReduced && bladeStat.trails<BLADE.maxTrail && blitB('bladeArc',px,py,size*1.25,size*.55,BLADE.alphaTrail,ang-h.dir*trailAng,h.ct)) bladeStat.trails++;
          // m2：wukong combo 逐把半相位影（刀后 θ−π/n、α .35、1 枚/把，bladeMoon 残影形状），reduced 下不发射。
          if(!bladeReduced && eng==='combo') {
            const sTh=th-Math.PI/n;
            blitB('bladeMoon',hx+Math.cos(sTh)*orbRpx,hy+Math.sin(sTh)*orbRpx*BLADE.squash,size,size,.35,sTh+Math.PI,bodyCol);
          }
        }
        if(!bladeReduced && eng==='combo') blitB('bladeArc',hx,hy,size*1.6,size*.6,.5,t*3,h.ct);   // m2：combo 刃光（英雄中心）
        engraveFx(id,eng,hx,hy,size,t);
      }
      out.push({id,n,frame:h.frame,orbR,orbRpx,rev:alive?orbits.get(p.u).rev:0,dir:h.dir,color:eng==='taunt'?0xc68d4a:h.c1,buff:eng,ring:ringOfEng(eng)});
    }
    bladeHeroInfo=out;
  }
  // 振动（Node 安全）：reduced / 无 Settings / 未开启 vibrate / 静音 / 无 navigator → 0 次调用。
  function vibe(ms) {
    try {
      if (bladeReduced || !(ms>0)) return;
      const g=(typeof XY!=='undefined'&&XY&&XY.Settings&&XY.Settings.get)?XY.Settings.get():null;
      if(!g || g.vibrate!==true) return;
      if(g.sound===false) return;
      if(typeof navigator==='undefined' || !navigator.vibrate) return;
      navigator.vibrate([ms]);
    } catch (e) {}
  }
  function sweepTouch(live) {
    for(const [seq,e] of bladeFx) if(!live.has(seq) || (!e.touch && e.exitFade<=0)) bladeFx.delete(seq);
  }
  // 接触判定与限流（两遍法：先判定/选槽，再绘制；fake 完全跳过、scroll 仅掠光不占槽）。
  function contactPlan(s,units,t) {
    const tk=tkOf(), np=nextPhase(s,tk), live=new Set(), cand=[];
    for(const p of units) {
      const u=p.u;
      if(p.ally || u.fake) continue;
      live.add(p.seq);
      let e=bladeFx.get(p.seq); if(!e) { e={a0:-9,exit0:-9,prev:false}; bladeFx.set(p.seq,e); }
      e.seq=p.seq; e.kind=u.kind;
      const C=s.ringC, asp=s.aspect||(height/width)||1;
      const dist=Math.hypot(u.x-C.x,(u.y-C.y)*asp);
      const touch=dist<=s.ringR+foeR(u.kind)+1e-6;
      if(touch && !e.prev) { e.a0=t; e.prev=true; e.exit0=-9; }
      if(!touch && e.prev) { e.exit0=t; e.prev=false; }
      e.touch=touch;
      e.contact=touch && u.kind!=='scroll';
      // M2（评审）：装饰性 tick 预兆在 reduced-motion 下归零→ contactFx 接触弧退回 master 原式 .55+.25·sin(t·9.4)，“静态接触弧”名副其实。
      // foeRings 契约口径：preQ = tick 预兆 0..1；reduced 行下恒 0（架构契约表已声明 reduced 行装饰性预兆归零）；impactQ/hitAlive/whiteA 仍照计。
      e.preQ=(touch&&!bladeReduced)?np.preQ:0; e.hitQ=touch?np.hitQ:0;
      e.hitAlive=(u.hitUntil>t)?Math.min(1,Math.max(0,(u.hitUntil-t)/.18)):0;
      e.impactQ=(touch && (t-e.a0)<BLADE.enter)?1-(t-e.a0)/BLADE.enter:0;
      e.whiteA=Math.max(e.hitAlive,e.impactQ);
      e.exitFade=(!touch && e.exit0>=0 && (t-e.exit0)<BLADE.exit)?1-(t-e.exit0)/BLADE.exit:0;
      e.prio=u.kind==='boss'?2:u.kind==='elite'?1:0;
      e.scrollSweep=false; e.spark=false; e.drawExit=false;
      if(u.kind==='scroll') { e.scrollSweep=e.hitQ>0; e.prio=-1; e.contact=false; }
      if(e.contact && (e.impactQ>0 || e.hitQ>0)) cand.push(e);
    }
    cand.sort((a,b)=> b.prio-a.prio || a.seq-b.seq);
    // DEF-B：reduced-motion 下交击槽不分配（e.spark 保持全 false）⇒ blades.spikes=0；whiteA/contact/hitAlive 等数据仍照常计算。
    let alloc=0;
    if(!bladeReduced) for(const e of cand) { if(alloc>=BLADE.maxSpikes) break; e.spark=true; alloc++; }  // M3：删去恒真的 `alloc>=BLADE.liveSparks` 死门禁（架构 line 212 修订，maxSpikes=3 已是唯一上限）
    bladeStat.spikes=alloc;
    // DEF-B：reduced-motion 下残光槽同样不分配 ⇒ blades.exits=0（exitFade 数据仍计算，供 foeRings 契约）。
    // scroll 不占 D 段槽（designer「scroll 不交击」）；只允许 live（仍出现在 foeRings 且会被 contactFx 绘制）的 seq 获槽 ⇒ exits 与实发一一对应。
    const exiting=bladeReduced ? [] : [...bladeFx.values()].filter(e=>e.exitFade>0 && e.kind!=='scroll' && live.has(e.seq));
    const chosen=exiting.sort((a,b)=>a.seq-b.seq).slice(0,BLADE.maxExit);
    const chosenSet=new Set(chosen.map(e=>e.seq));
    for(const e of bladeFx.values()) e.drawExit = e.exitFade>0 && chosenSet.has(e.seq);
    bladeStat.exits=chosenSet.size;
    const topA=cand.find(e=>e.impactQ>0);
    if(topA) { const ms=BLADE.vibe[topA.kind==='boss'?'boss':topA.kind==='elite'?'elite':'other']; if(ms>0 && (t-vibeAt)>=BLADE.vibe.cd) { vibe(ms); vibeAt=t; } }
    sweepTouch(live);
  }
  function idleHeroes() {
    const order=(typeof XY!=='undefined'&&XY&&XY.HERO_ORDER)||heroes;
    return order.map(id=>{const h=BLADE.heroes[id]||{};return{id,n:0,frame:h.frame||'bladeMoon',orbR:0,orbRpx:0,rev:0,dir:h.dir||1,color:h.c1||BLADE.defColor,buff:null,ring:null};});
  }
  // info 契约（02-architecture.md:258-297）。口径（评审 B1，采方案 b，PM/architect 裁决）：blades.spikes / blades.exits = 本帧交击/命中与 D 段残光的**获槽数**（分别 ≤3/≤2），**实发受 blits≤58 截断**可少于获槽数；非饱和帧（blits<58）二者相等。
  // m3（评审）：blades.count 同帧总刀数 = (wheel 实存 ? tier 刀轮数 : 0) + Σ heroes[].n；本帧 ringLayer 早退（enabled 但 s.ring 缺失 → wheel=null）时**不得计入刀轮数**；无 ring 的 idle 回退仍为 tier 基线（=4，见稳定值矩阵）。
  function bladeInfo(s,t) {
    const enabled=!!(s && s.ringC && s.ringR!=null);
    const lv=curLevel(s), tier=lv<=25?1:lv<=50?2:3, w=bladeWheelInfo, heros=bladeHeroInfo||idleHeroes();
    const sumH=heros.reduce((a,h)=>a+h.n,0);
    const wheelObj=(enabled&&w)?{n:w.n,frame:w.frame,r:s.ringR,rpx:w.rpx,cx:w.cx,cy:w.cy,rev:orbits.get(s).rev,dir:BLADE.dir,color:w.color,trail:w.trail,phase:w.phase}:null;
    const wheelCount=wheelObj?wheelObj.n:(enabled?0:BLADE.tiers[tier-1].n);   // m3：enabled 且 wheel===null → 不计刀轮；无 ring idle → tier 基线 4
    return {
      enabled, reduced:bladeReduced, level:lv, tier,
      count: wheelCount + (enabled?sumH:0), max:14,
      wheel: wheelObj,
      heroes: heros,
      spikes: bladeStat.spikes, exits: bladeStat.exits, blits: bladeStat.blits
    };
  }
  function idleBlades() {
    const lv=curLevel(state), tier=lv<=25?1:lv<=50?2:3;
    return {enabled:false,reduced:bladeReduced,level:lv,tier,count:BLADE.tiers[tier-1].n,max:14,wheel:null,heroes:idleHeroes(),spikes:0,exits:0,blits:0};
  }

  // 刀刃从护手延伸到刀尖。与金刀的径向刃段求交，不能用怪物身体代替兵器。
  function enemyWheel(c,p,t) {
    const u=p.u, o=orbits.get(u), w=bladeWheelInfo;
    const n=u.kind==='boss'?8:u.kind==='elite'?5:3;
    const r=p.rpx+.31*p.d, inner=p.rpx*.86, thickness=Math.max(1.5,r*.105);
    const row=saberRows[u.kind] ?? 0, col=p.seq%10;
    // 图格内护手在 (58,39)，刀尖在 (178,39)，刀柄与刀穗不参与交击。
    const tilt=(n===8?40:n===5?35:30)*Math.PI/180;
    const length=r-inner, scale=length/120;
    // 先反转坐标系，再补偿护手偏移，使刀柄位置不随前倾角漂移。
    const guardX=inner*Math.cos(tilt), guardY=inner*Math.sin(tilt);
    const step=TAU/n, phase=(p.seq%7)*TAU/7-o.angle;
    const near=Math.hypot(p.gx-w.cx,p.gy-w.cy)<=r+w.rpx+thickness;
    const gold=orbits.get(state).angle, gap=TAU/w.n;
    let pair=null, clash;
    c.save(); c.translate(p.gx,p.gy); c.rotate(phase-tilt);
    for(let i=0;i<n;i++) {
      c.drawImage(sabers,col*192,row*96,192,96,guardX-58*scale,guardY-39*scale,192*scale,96*scale);
      c.rotate(step);
      if(!near || pair!==null) continue;
      const a=phase+i*step-tilt, dx=Math.cos(a), dy=Math.sin(a);
      const x=p.gx-w.cx+guardX*dx-guardY*dy, y=p.gy-w.cy+guardX*dy+guardY*dx;
      const j=Math.round((Math.atan2(y+dy*length,x+dx*length)-gold)/gap);
      const b=gold+j*gap, gx=Math.cos(b), gy=Math.sin(b);
      // 在双方刃段的重叠区间内找离金刀轴线最近的一点，也覆盖迎面平行相碰。
      const dot=dx*gx+dy*gy, start=x*gx+y*gy;
      let lo=0, hi=length;
      if(Math.abs(dot)<1e-6) {
        if(start<w.rpx*.65 || start>w.rpx) continue;
      } else {
        const h=(w.rpx*.65-start)/dot, k=(w.rpx-start)/dot;
        lo=Math.max(lo,Math.min(h,k)); hi=Math.min(hi,Math.max(h,k));
        if(lo>hi) continue;
      }
      const cross=dx*gy-dy*gx, off=x*gy-y*gx;
      const q=Math.abs(cross)<1e-6?lo:Math.max(lo,Math.min(hi,-off/cross));
      if(Math.abs(off+q*cross)>thickness*.55+w.rpx*.032) continue;
      pair=i*w.n+(j+w.n)%w.n;
      if(pair!==o.pair) {
        o.spark={x:w.cx+x+q*dx,y:w.cy+y+q*dy,t};
        clash={pitch:(n===8?.74:n===5?.88:1)*(pair%2?.91:1.09),priority:n};
      }
    }
    c.restore(); o.pair=pair;
    const f=o.spark;
    if(f && !bladeReduced && t-f.t<.12) blitB('spark',f.x,f.y,r*1.45,r*1.45,1-(t-f.t)/.12,phase,0xffec99);
    return clash;
  }

  // 未加载金刀素材时使用原有兵典图集。
  function foeBladePlan(s,units,t) {
    if(!wOn || !s || !s.ringC || s.ringR==null) return null;
    const A=(typeof XY!=='undefined' && XY && XY.ARMORY) || null;
    if(!A || typeof A.pickFoe!=='function') return null;
    const C=s.ringC, R=s.ringR;
    const asp=s.aspect || ((height&&width)?height/width:1) || 1;
    const stage=s.stage || { id:s.id };
    const big=[], reg=[];
    for(const p of units) {
      const u=p.u;
      if(p.ally || u.fake || u.kind==='scroll' || u.kind==='bone' || p.rawKind==='bone' || !(u.hp>0)) continue;
      if(u.kind==='elite' || u.kind==='boss') { big.push(p); continue; }
      const d=Math.hypot(u.x-C.x,(u.y-C.y)*asp);
      if(d<=R+foeR(u.kind)+1e-6) reg.push(p);
    }
    big.sort((a,b)=>a.seq-b.seq);
    reg.sort((a,b)=>a.seq-b.seq);
    const list=big.concat(reg).slice(0,10);
    const out=new Map();
    for(const p of list) {
      const pl=A.pickFoe(p.u.kind,stage,p.seq);
      if(pl && pl.no) out.set(p.seq,pl);
    }
    return out;
  }

  function drawFoeBlade(c,p,u,t,plan) {
    if(!c || !plan) return;
    const pl=plan.get(p.seq);
    if(!pl) return;
    const A=XY.ARMORY;
    const eb=u.kind==='elite' || u.kind==='boss';
    const a=-orbits.get(u).angle+(p.seq%7)*(TAU/7);
    const R=eb?p.rpx*1.2:p.rpx, tw=p.rpx*(eb?1.05:.95);
    const light=u.hitUntil>t ? 1 : 0;
    blitW(pl.no,p.gx+Math.cos(a)*R,p.gy+Math.sin(a)*R,tw,tw,.96,a+Math.PI/2,light);
    if(pl.count===2) {
      const it=A && A.byNo && A.byNo[pl.no];
      if(it && it.twin) {
        const a2=a-.18;
        blitW(pl.no,p.gx+Math.cos(a2)*R,p.gy+Math.sin(a2)*R,tw*.92,tw*.92,.92,a2+Math.PI/2,light);
      } else {
        const a2=a+Math.PI;
        blitW(pl.no,p.gx+Math.cos(a2)*R,p.gy+Math.sin(a2)*R,tw*.82,tw*.82,.9,a2+Math.PI/2,light);
      }
    }
  }

  const colors={
    heal:0x53ff9b,fire:0xff6328,water:0x43deff,guard:0xffdd64,strike:0xffbf4b,dash:0xb6fbff,buddha:0xffd45e,
    foHeal:0xffe08a,foGuard:0xffd76a,foBoost:0xffe9a0,foRevive:0xffefc0,foPudu:0xffd45e,foHit:0xffe08a,
    wukong_hit:0xffc94d,wukong_combo:0xffb63c,jindou:0xffd98a,
    watersplash:0x43deff,tianhe:0x43deff,jiuchi:0x43deff,
    staffHit:0xe8b45a,sandBlock:0xffd98a,sandBurst:0xe8b45a,mingBurst:0xffd166,reflectHit:0xff8a3d
  };
  // 专属特效：进度 q 从 0 到 1，全部使用常驻图集帧与常量色。
  const special={
    foHeal(e,t,size,x,y,r,left,q,a,color) {
      blit('falun',x,y+r*.3,r*(1.3+q*.9),r*(.52+q*.36),.75*a,t*.6,color);
      blit('seal',x,y+r*.3,r*(1.5+q),r*(.6+q*.4),.35*a,-t*1.2,color);
      blit('lotus',x,y-r*(.22+q*.72),r*1.35,r*1.35,a,0,color);
      blit('fo',x,y-r*(.92+q*.52),r*1.12,r*1.12,a,0,0xfff3c4);
      for(let i=0;i<6;i++) {
        const ang=i*TAU/6+t*.5;
        blit('lotus',x+Math.cos(ang)*r*.95,y+Math.sin(ang)*r*.42-q*r*.55,r*.42,r*.5,a*.85,ang+Math.PI/2,i%2?0xffffff:color);
      }
    },
    foGuard(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.28,r*(1.4+q*1.1),r*(.56+q*.44),.5*a,t*1.8,color);
      blit('falun',x,y+r*.28,r*(1+q*.9),r*(.4+q*.36),.9*a,-t*1.4,color);
      blit('lotus',x,y-r*(.15+q*.55),r*1.25,r*1.25,a,0,color);
      blit('fo',x,y-r*(.98+q*.5),r,r,a,0,0xfff3c4);
      for(let i=0;i<8;i++) {
        const ang=i*TAU/8+t*.6, d=r*(.85+q*.25);
        blit('lotus',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.45-r*(.2+q*.35),r*.36,r*.44,a,ang+Math.PI/2,color);
      }
    },
    foBoost(e,t,size,x,y,r,left,q,a,color) {
      blit('falun',x,y+r*.25,r*(1.25+q*.85),r*(.5+q*.34),.6*a,t*2.2,color);
      blit('lotus',x,y+r*.12,r*.95,r*.95,a*.9,0,color);
      blit('fo',x,y-r*(.34+q*.56),r*1.5,r*1.5,a,(q-.5)*.28,0xfff1b0);
      for(let i=0;i<10;i++) {
        const k=(i/10+q*.9)%1;
        blit('spark',x+Math.sin(i*2.1+t)*r*.75,y+r*.3-k*r*1.55,r*.26,r*.32,a*(1-q*.5),t*3,i%2?0xffffff:0xffe9a0);
      }
    },
    foRevive(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.3,r*(1.4+q),r*(.56+q*.4),.45*a,t*1.5,0xfff0c0);
      blit('falun',x,y+r*.3,r*(1.15+q*.8),r*(.48+q*.34),.9*a,t*1.2,0xfff0c0);
      blit('lotus',x,y-r*(.2+q*.65),r*1.45,r*1.45,a,0,0xfff4cf);
      blit('fo',x,y-r*(1+q*.48),r*1.28,r*1.28,a,0,0xfff7d8);
      for(let i=0;i<10;i++) {
        const ang=i*TAU/10+t*.7;
        blit(i%3?'lotus':'spark',x+Math.cos(ang)*r*(.8+q*.3),y+Math.sin(ang)*r*.38-q*r*.6,i%3?r*.4:r*.26,i%3?r*.48:r*.32,a*.9,ang+Math.PI/2,i%3?0xffd76a:0x8fffc4);
      }
    },
    foPudu(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.24,r*(1.5+q*.9),r*(.6+q*.36),.45*a,t*1.6,color);
      blit('falun',x,y+r*.24,r*(1.05+q*.95),r*(.42+q*.38),.95*a,t*1.8,color);
      blit('falun',x,y-r*.05,r*(.85+q*.7),r*(.85+q*.7),.5*a,-t*2.2,0xfff3c4);
      blit('lotus',x,y-r*(.08+q*.45),r*1.25,r*1.25,a,0,0xfff4c8);
      blit('fo',x,y-r*(.94+q*.46),r*1.35,r*1.35,a,0,0xfff8dd);
      for(let i=0;i<8;i++) {
        const ang=i*TAU/8+t*.55;
        blit('lotus',x+Math.cos(ang)*r*(.75+q*.4),y+Math.sin(ang)*r*.36-q*r*.5,r*.38,r*.46,a,ang+Math.PI/2,i%2?0xffffff:color);
      }
      for(let i=0;i<12;i++) {
        const ang=i*TAU/12-t*.8, d=r*(.3+q*.85);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.6-r*q*.35,r*.2,r*.26,a,ang,i%2?0xffffff:color);
      }
    },
    foHit(e,t,size,x,y,r,left,q,a,color) {
      blit('falun',x,y+r*.25,r*(1+q*.7),r*(.42+q*.3),.8*a,t*2.4,color);
      blit('fo',x,y-r*(.35+q*.5),r*1.15,r*1.15,a,0,0xfff2c0);
      for(let i=0;i<4;i++) {
        const ang=i*TAU/4+t;
        blit(i%2?'lotus':'spark',x+Math.cos(ang)*r*(.72+q*.3),y+Math.sin(ang)*r*.4-r*q*.3,r*.28,r*.36,a,ang+Math.PI/2,color);
      }
    },
    wukong_hit(e,t,size,x,y,r,left,q,a,color) {
      const dir=e.dir>0?1:-1, face=dir>0?0:Math.PI;
      if (e.sweep) {
        blit('jingu',x,y,r*3.2,r*1.05,a*.95,face+dir*(.12-q*.24),color);
        blit('jingu',x,y+r*.06,r*2.6,r*.85,a*.7,face+dir*(.3-q*.2),0xfff1c0);
        blit('jindou',x-dir*r*.3,y+r*.35,r*1.2,r*.6,a*.75,0);
        blit('huoyan',x+r*.2*dir,y-r*.1,r*.85,r*.85,a*.9,0,0xffdb6b);
        for(let i=0;i<4;i++) {
          const ang=i*TAU/4+t*2;
          blit('spark',x+Math.cos(ang)*r*(.8+q*.4),y+Math.sin(ang)*r*.5,r*.24,r*.3,a,ang,0xffe28a);
        }
        return;
      }
      const base=dir>0?-.5:Math.PI+.5;
      blit('jingu',x,y,r*2.4,r*1.25,a,base+dir*(q-.5)*.5,color);
      blit('jingu',x-dir*r*.12,y,r*2,r,a*.75,base+dir*(.28-q*.2),0xfff1c0);
      blit('jindou',x-dir*r*.35,y+r*.3,r*1.12,r*.58,a*.7,0);
      blit('huoyan',x+r*.1*dir,y-r*.15,r*.85,r*.85,a*.9,0,0xffdb6b);
      for(let i=0;i<4;i++) {
        const ang=i*TAU/4+t*2;
        blit('spark',x+dir*r*.15+Math.cos(ang)*r*(.55+q*.35),y+Math.sin(ang)*r*(.4+q*.25),r*.24,r*.3,a,ang,i%2?0xffffff:0xffe28a);
      }
    },
    jindou(e,t,size,x,y,r,left,q,a,color) {
      const dir=e.dir>0?1:-1;
      const sx=screenX(e.fx??e.x), sy=screenY(e.fy??e.y);
      const tx=screenX(e.tx??e.x), ty=screenY(e.ty??e.y);
      if (e.mode==='launch') {
        blit('dash',sx+(tx-sx)*q*.45,sy+(ty-sy)*q*.45,r*1.7,r*.9,a*.7,Math.atan2(ty-sy,tx-sx),color);
        for(let i=0;i<3;i++) {
          const k=.25+i*.25;
          blit('jindou',sx+(tx-sx)*k,sy+(ty-sy)*k-Math.sin(k*Math.PI)*r*.9-q*r*.3,r*(.85-k*.25),r*(.52-k*.14),a*(.75-k*.15),dir*.1,0xffffff);
        }
        blit('jindou',sx,sy+r*.15,r*(1+q*.8),r*(.6+q*.4),a*.9,0,color);
        blit('huoyan',sx,sy,r*(1.1-q*.5),r*(.9-q*.4),a*.8,-t*2,0xffdb6b);
        for(let i=0;i<6;i++) {
          const ang=i*TAU/6+t*2, d=r*(.4+q*.9);
          blit('spark',sx+Math.cos(ang)*d,sy+Math.sin(ang)*d*.6,r*.22,r*.28,a,ang,i%2?0xffffff:color);
        }
        return;
      }
      blit('jindou',x,y+r*.1,r*(1.35-q*.35),r*(.75-q*.2),a,0,0xffffff);
      blit('jindou',x-dir*r*.3,y+r*.25,r*.8,r*.45,a*.8,0,color);
      blit('huoyan',x,y-r*.05,r*(1.05+q*.35),r*(1.05+q*.35),a*.9,-t*2,0xffdb6b);
      for(let i=0;i<6;i++) {
        const ang=i*TAU/6+t;
        blit('spark',x+Math.cos(ang)*r*(.6+q*.6),y+Math.sin(ang)*r*(.42+q*.4),r*.22,r*.28,a,ang,i%2?0xffffff:color);
      }
    },
    wukong_combo(e,t,size,x,y,r,left,q,a,color) {
      const dir=e.dir>0?1:-1;
      if (!e.hit) {
        blit('huoyan',x,y-r*.05,r*(1.1+q*.5),r*(.95+q*.4),a*.95,t*2,0xffd76a);
        blit('jindou',x-dir*r*.2,y+r*.4,r*.9,r*.5,a*.6,0);
        for(let i=0;i<6;i++) {
          const ang=i*TAU/6+t*2, d=r*(.45+q*.7);
          blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.6,r*.24,r*.3,a,ang,i%2?0xffffff:0xffd76a);
        }
        return;
      }
      const hit=e.hit||1, roll=hit===1?-.72:hit===2?.68:-.06, base=roll*dir;
      blit('jingu',x,y,r*2.4,r*1.15,a,base,color);
      blit('jingu',x+dir*r*.1,y+r*.05,r*2,r*.95,a*.8,base*.62,0xfff0b8);
      blit('huoyan',x,y-r*.1,r*.9,r*.9,a*.9,0,0xffdb6b);
      const n=hit===3?8:5;
      for(let i=0;i<n;i++) {
        const ang=i*TAU/n+t*3, d=r*(.5+q*.75);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.65,r*.26,r*.32,a,ang,i%2?0xffffff:0xffd76a);
      }
      if (hit===3) {
        blit('strike',x+dir*r*.2,y,r*1.6,r*1.35,a*.75,base,0xffd4c2);
        blit('dou',x,y-r*.85,r*1.25,r*1.25,a*.95,-.08,0xe0432b);
      }
    },
    watersplash(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.26,r*(1.35+q*.65),r*(.54+q*.28),.5*a,t*2,color);
      blit('tianhe',x,y+r*.28,r*(1.2+q*.5),r*(.48+q*.22),.85*a,t*1.8,color);
      blit('water',x,y-r*(.15+q*.2),r*(.8+q*.35),r*(.8+q*.35),a,0,color);
      for(let i=0;i<4;i++) {
        const ang=i*TAU/4+.6+t;
        blit('lotus',x+Math.cos(ang)*r*(.55+q*.55),y+Math.sin(ang)*r*(.28+q*.26)-r*q*.15,r*.34,r*.42,a,ang+Math.PI/2,i%2?0xffffff:color);
      }
      for(let i=0;i<5;i++) {
        const ang=i*TAU/5-t*1.5, d=r*(.4+q*.7);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.55-r*q*.2,r*.22,r*.28,a,ang,i%2?0xffffff:color);
      }
    },
    tianhe(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.26,r*(1.5+q*.7),r*(.6+q*.28),.55*a,t*1.8,color);
      blit('tianhe',x,y+r*.26,r*(1.35+q*.55),r*(.54+q*.22),.9*a,t*2.2,color);
      blit('tianhe',x,y-r*.15,r*(1+q*.35),r*(1.35+q*.45),.75*a,-t*2.6,0xbff4ff);
      blit('water',x,y-r*(.5+q*.3),r*(.62+q*.2),r*(.9+q*.25),a,0,color);
      blit('star',x,y-r*(.65+q*.35),r*.95,r*.95,a*.95,t*1.4,0xfff0a8);
      for(let i=0;i<8;i++) {
        const ang=i*TAU/8+t*.8, d=r*(1.55-q*.85);
        blit('lotus',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.42-r*(.2+q*.45),r*.34,r*.42,a,ang+Math.PI/2,i%2?0xffffff:color);
      }
      for(let i=0;i<4;i++) {
        const ang=i*TAU/4-t*2;
        blit('spark',x+Math.cos(ang)*r*.6,y+Math.sin(ang)*r*.35-r*q*.3,r*.22,r*.28,a,ang,i%2?0xffffff:color);
      }
    },
    jiuchi(e,t,size,x,y,r,left,q,a,color) {
      const shot=e.shot||0, star=!!e.star;
      if (!shot) {
        const pulse=.5+.5*Math.sin(q*Math.PI);
        blit('seal',x,y+r*.24,r*(1.5+pulse*.3),r*(.6+pulse*.12),.65*a,t*1.6,color);
        blit('tianhe',x,y+r*.26,r*(1.1+pulse*.3),r*(.44+pulse*.12),.6*a,-t*2,color);
        blit('star',x,y-r*.15,r*(1.25+pulse*.25),r*(1.25+pulse*.25),a,t*1.8,0xffe28a);
        for(let i=0;i<4;i++) {
          const ang=i*TAU/4+t;
          blit('star',x+Math.cos(ang)*r*1.05,y+Math.sin(ang)*r*.46-r*.15,r*.32,r*.32,a*.85,ang,0xffe28a);
        }
        return;
      }
      const drop=clamp(q/.42);
      blit('seal',x,y+r*.26,r*(1.45+q*.35),r*(.58+q*.14),.65*a,t*2,color);
      blit('tianhe',x,y+r*.26,r*(1.2+q*.3),r*(.48+q*.12),.85*a,-t*2.4,color);
      blit('rake',x,y-r*(.15+1.5*(1-drop)),r*1.6,r*1.6,a,-.35+drop*.35,0xffffff);
      blit('star',x,y-r*.2,r*(.75+q*.35),r*(.75+q*.35),a*.95,t*2.2,0xffe28a);
      const petals=[0,2,3,4,6][shot]||2;
      for(let i=0;i<petals;i++) {
        const ang=i*TAU/petals+t*.6;
        blit('lotus',x+Math.cos(ang)*r*(.65+q*.5),y+Math.sin(ang)*r*(.36+q*.3)-r*q*.25,r*.36,r*.44,a,ang+Math.PI/2,color);
      }
      const fires=[0,2,3,4,6][shot]||2;
      for(let i=0;i<fires;i++) {
        const ang=i*TAU/fires-t*2.4;
        blit('spark',x+Math.cos(ang)*r*(.5+q*.6),y+Math.sin(ang)*r*(.3+q*.34)-r*q*.2,r*.24,r*.3,a,ang,i%2?0xffffff:0xffe28a);
      }
      for(let i=0;i<4;i++) {
        const lit=i<shot;
        blit('star',x+(i-1.5)*r*.44,y-r*1.08,r*(lit?.34:.24),r*(lit?.34:.24),lit?a:a*.32,0,lit?0xffe28a:0x9fb4b8);
      }
      if (star) {
        blit('seal',x,y-r*.15,r*(1.2+q*.4),r*(1.2+q*.4),.55*a,-t*3,0xfff0a8);
        blit('star',x,y-r*.15,r*(1.25+q*.3),r*(1.25+q*.3),a*.7,-t*2,0xfff0a8);
      }
      if (shot===4) {
        blit('seal',x,y+r*.2,r*(1+q*.7),r*(.4+q*.28),a*.8,t*2,0xfff3c4);
        for(let i=0;i<8;i++) {
          const ang=i*TAU/8+t*1.5;
          blit('spark',x+Math.cos(ang)*r*(.55+q*.45),y+Math.sin(ang)*r*(.3+q*.3)-r*q*.35,r*.22,r*.28,a,ang,i%2?0xffffff:0xffe28a);
        }
      }
    },
    staffHit(e,t,size,x,y,r,left,q,a,color) {
      const dir=e.dir>0?1:-1, face=dir>0?0:Math.PI;
      blit('staff',x,y,r*2.2,r*1.2,a,face+dir*(.8-q*.9),0xffffff);
      blit('staff',x+dir*r*.12,y,r*1.8,r*.95,a*.6,face+dir*(.45-q*.7),0xfff0c8);
      blit('strike',x,y,r*1.6,r*1.5,a*.7,dir>0?0:Math.PI,color);
      blit('sandSwirl',x,y+r*.34,r*1.1,r*.46,a*.75,t*2.4,color);
      for(let i=0;i<6;i++) {
        const ang=i*TAU/6+t*2.2, d=r*(.5+q*.7);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.62,r*.22,r*.28,a,ang,i%2?0xffffff:color);
      }
    },
    sandBlock(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.26,r*(1.2+q*.2),r*(.48+q*.08),.4*a,-t*2,color);
      blit('sandDune',x,y-r*.05,r*1.35,r*1.15,a,0,color);
      blit('sandSwirl',x,y+r*.28,r*(1.25-q*.25),r*(.52-q*.1),a*.85,t*3,0xfff0c8);
      for(let i=0;i<4;i++) {
        const ang=i*TAU/4+t*2.5;
        blit('spark',x+Math.cos(ang)*r*(.5+q*.45),y+Math.sin(ang)*r*(.34+q*.3),r*.22,r*.28,a,ang,i%2?0xffffff:color);
      }
    },
    sandBurst(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.24,r*(1.35+q*.65),r*(.54+q*.26),.45*a,t*1.8,color);
      blit('sandSwirl',x,y+r*.26,r*(1.15+q*.65),r*(.46+q*.26),.9*a,t*2.2,color);
      for(let i=0;i<8;i++) {
        const ang=i*TAU/8+t*.35;
        blit('sandDune',x+Math.cos(ang)*r*(.72+q*.35),y+Math.sin(ang)*r*(.3+q*.15),r*.62,r*.48,a*.9,0,i%2?color:0xfff0c8);
      }
      blit('glyphSha',x,y-r*(.55+q*.35),r*1.15,r*1.15,a,(q-.5)*.12,0xffe9b0);
      for(let i=0;i<12;i++) {
        const ang=i*TAU/12+t*1.4, d=r*(.35+q*1.05);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.5-r*q*.4,r*.16,r*.2,a*.9,ang,i%2?0xffffff:color);
      }
    },
    mingBurst(e,t,size,x,y,r,left,q,a,color) {
      blit('seal',x,y+r*.26,r*(1.5+q*.7),r*(.6+q*.28),.5*a,t*1.6,color);
      blit('mingFlame',x,y-r*.05,r*(1.15+q*.45),r*(1.15+q*.45),.9*a,t*1.2,0xffd166);
      blit('bell',x,y-r*.15,r*(1+q*.95),r*(1+q*.95),.7*a,0,0xffe8a0);
      blit('glyphDing',x,y-r*(1.65-q*.95),r*1.05,r*1.05,a,0,0xfff6d0);
      for(let i=0;i<12;i++) {
        const ang=i*TAU/12+t, d=r*(.45+q*.9);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.6,r*.26,r*.34,a,ang,i%2?0xffffff:0xffd166);
      }
      for(let i=0;i<6;i++) {
        const ang=-i*TAU/6-t*1.5, d=r*(.3+q*.55);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.55-r*q*.15,r*.2,r*.26,a,ang,0xff8a3d);
      }
    },
    reflectHit(e,t,size,x,y,r,left,q,a,color) {
      const dir=e.dir>0?1:-1;
      blit('bell',x,y-r*.05,r*1.15,r*1.15,a,dir*.2,0xffd166);
      blit('seal',x,y,r*(1.1+q*.3),r*(1.1+q*.3),.6*a,-t*3,0xff8a3d);
      for(let i=0;i<6;i++) {
        const ang=i*TAU/6+t*.8, d=r*(.4+q*.8);
        blit('spark',x+Math.cos(ang)*d,y+Math.sin(ang)*d*.7,r*.26,r*.34,a,ang,i%2?0xffffff:0xff8a3d);
      }
    }
  };
  function effect(e,t,size) {
    const left=e.until-t, color=colors[e.type];
    if (!(left>0) || !color) return;
    const x=screenX(e.x), y=screenY(e.y);
    const r=e.r>0 ? Math.min(e.r,state.ringR ?? Infinity)*width/100 : size*.48;
    const dur=e.life||e.time||.6, q=clamp(1-left/dur), a=clamp(left*4);
    const fn=special[e.type];
    if (fn) { fn(e,t,size,x,y,r,left,q,a,color); return; }
    const p=1-clamp(left/.6), slash=e.type==='strike'||e.type==='dash';
    if (!slash) blit('seal',x,y+r*.25,r*(1.5+p),r*(1.5+p),.48*a,t*2,color);
    blit(e.type,x,y,r*1.8,r*1.8,a,0,color);
    blit(e.type,x,y,r*1.28,r*1.28,a*.86);
    for(let i=0;i<7;i++) {
      const phase=i*TAU/7+t, d=r*(.48+p*.66);
      blit(i%2||slash?'spark':e.type,x+d*Math.cos(phase),y+d*Math.sin(phase)*.68-r*p*.42,r*.37,r*.47,a,0,i%2?0xffffff:color);
    }
  }

  // 怪物视觉居中于自身碰撞圆（2D）：图集裁剪包络 r2d 与投影外廓；无径向外推，写 vx/vy/vr、跟随点与 2D foeViews。
  function planVisuals(units, s) {
    const views = [];
    for (const p of units) {
      const u = p.u, d = p.d, k = Object.prototype.hasOwnProperty.call(K2D, p.rawKind) ? K2D[p.rawKind] : K_UNKNOWN;
      const ws = Math.min(d * .87, p.rpx * 1.9), hs = Math.min(d * .29, p.rpx * .55);
      const shadowR = u.fake ? 0 : Math.hypot(ws / 2, d * (.34 + p.lift) + hs / 2);
      const r2d = Math.max((k + .15) * d, shadowR);
      const vx = p.gx, vy = p.gy - d * p.lift;
      p.vx = vx; p.vy = vy; p.vr = r2d;
      p.cx = vx + p.wx; p.cy = vy;
      p.sx = p.ally ? p.x : vx;
      p.sy = p.ally ? p.foot : vy + d * (.34 + p.lift);
      if (!p.ally && u.kind !== 'scroll') views.push({ seq: p.seq, kind: p.kind, fake: !!u.fake, x: vx, y: vy, r: r2d });
    }
    lastViews = views;
  }

  function draw(s) {
    if (!host || !s) return;
    state=s; targets.length=0; used=0; lastViews=[]; wused=0; wLeft=WMAX;
    bLeft=BLADE.maxBlits; bladeStat={blits:0,spikes:0,exits:0,trails:0,bossRing:0}; bladeWheelInfo=null; bladeHeroInfo=null;
    if (width!==host.clientWidth || height!==host.clientHeight) {
      width=host.clientWidth; height=host.clientHeight;
      if (renderer) {
        renderer.resize(width,height);
        if (over) { over.width=width*ratio; over.height=height*ratio; octx.setTransform(ratio,0,0,ratio,0,0); }
      } else {
        view.width=width*ratio; view.height=height*ratio; ctx.setTransform(ratio,0,0,ratio,0,0);
        if(mode3d && under) { under.width=width*ratio; under.height=height*ratio; uctx.setTransform(ratio,0,0,ratio,0,0); }
      }
      if(mode3d && window.XY && XY.Field3D) XY.Field3D.resize(width,height,ratio);
    }
    if (!width || !height) return;
    s.aspect = height / width;
    // 突围镜头：地图背景随 camera 平移（背景原图 16:9，宽/竖屏均等比覆盖两屏地图）。
    if (s.camera && host.style) {
      host.style.backgroundSize = width*9 > height*16 ? 'cover, 200% auto' : 'cover, auto 200%';
      const x = s.camera.x * width / 100, y = s.camera.y * height / 100;
      host.style.backgroundPosition = `center, calc(50% - ${x}px) calc(50% - ${y}px)`;
    }
    if(ctx) ctx.clearRect(0,0,width,height);
    if(mode3d && uctx) uctx.clearRect(0,0,width,height);
    if(octx) octx.clearRect(0,0,width,height);
    layer = mode3d ? 'under' : null;
    const t=s.t, size=Math.min(width*.207,height*.154,127), units=[];
    function place(u,i,ally) {
      if (!(u.hp>0)) return;
      const anchor=ally && s.ringC ? s.ringC : u;
      const x=screenX(anchor.x), y=screenY(anchor.y);
      const gx=x, gy=y, rpx=foeR(u.kind)*width/100, lw=Math.max(2,rpx*.12);
      const copy=!ally && s.copies;
      const rawKind=ally?u.id:copy?'bone':u.portrait||u.kind;
      // 造型立绘取键：复制体用本体名、妖王用 u.name（未命中则回退 figure('boss')）、其他取 kind/portrait；经卷不用立绘。
      const name=copy?s.main.name:rawKind==='boss'?u.name:rawKind;
      const figurine=rawKind==='scroll'?null:
        (u.yao && yaoFrame(u)) || figure(name) || (u.kind==='boss'?figure('boss'):null);
      const scale=Math.min(.76,3.8/Math.sqrt(s.foes.length));
      const factor=ally?1:copy||rawKind==='boss'?1.32:rawKind==='elite'?scale*1.4:rawKind==='scroll'?1:scale;
      const seq=Number.isFinite(u.seq)?u.seq:(ally?-4+i:1000+i);
      // modelScale：全身立绘/低模的造型基准缩放（经卷例外），同时是 field3d 贴圈适配的入参。
      const modelScale=u.yao ? .72+.06*u.tier : u.kind==='scroll'?1:.5;
      const d0=size*factor*(ally?modelScale:1);
      const d=(!ally && u.kind!=='scroll')?Math.min(d0,FOE_D_K*rpx):d0;
      const dir=ally?(s.facing||1):-1, wave=ally?0:Math.sin(t*4+seq*2.43);
      const hit=ally?0:clamp((u.hitUntil-t)/.18)||0, attack=ally?0:clamp((u.attackUntil-t)/.24)||0;
      const lift=rawKind==='flying'?.16+.05*wave:.018*wave;
      const swing=ally?d*castShake(s,t):d*dir*(.15*Math.sin(attack*Math.PI)-hit*.08);
      units.push({u,ally,seq,rawKind,figurine,modelScale,kind:dyes[rawKind]?rawKind:'normal',x:gx,y:gy,foot:gy+d*.34,d,dir,wave,hit,attack,lift,gx,gy,rpx,lw,wx:swing,px:gx+swing,py:gy-d*lift,
        cx:gx+swing,cy:gy-d*lift});
    }
    const lead=s.lead?.hp>0 ? s.lead : s.team.find(u=>u.hp>0);
    if (lead) place(lead,s.team.indexOf(lead),true);
    s.foes.forEach((u,i)=>place(u,i,false));
    planVisuals(units, s);
    if (mode3d && window.XY && XY.Field3D && typeof XY.Field3D.plan === 'function' && XY.Field3D.plan(units,s)) {
      const recs = XY.Field3D.views();
      const bySeq = new Map();
      for (const p of units) if (!p.ally && p.u.kind !== 'scroll') bySeq.set(p.seq, p);
      for (const rec of recs) {
        const p = bySeq.get(rec.seq);
        if (!p) continue;
        p.vx = rec.x; p.vy = rec.y; p.vr = rec.r;
        // 造型立绘走屏幕四边形（billboard），不接收 3D 反推的圈心对齐，保留 walk/attack 摆动。
        if (!p.figurine) { p.cx = rec.x; p.cy = rec.y; }
        p.sx = p.ax; p.sy = p.ay;
      }
      lastViews = recs.map(({seq,kind,fake,x,y,r})=>({seq,kind,fake,x,y,r}));
      for (const p of units) if (p.ally && !p.figurine) { p.cx = p.vx; p.cy = p.vy; }
    }
    updateOrbits(s,t);
    runnerView=null;
    if (lead && s.ringC && s.ringR && runner?.naturalWidth && wheel?.naturalWidth && sabers?.naturalWidth) drawRunner(s,t,lead);
    else {
      ringLayer(s,t,width,height);
      if(lead && s.ringC && s.ringR && s.ring?.casts) {
        const c=overCtx(); c.save(); c.translate(screenX(s.ringC.x),screenY(s.ringC.y));
        castLayer(c,s,t,s.ringR*width/100,orbits.get(s).angle); c.restore();
      }
    }
    const foeBlades=(!runnerView && wOn && s.ringC && s.ringR!=null) ? foeBladePlan(s,units,t) : null;
    units.sort((a,b)=>{
      const fa=Math.round(a.foot*100), fb=Math.round(b.foot*100);
      return fa-fb || a.seq-b.seq;
    });
    lastOrder=units.map(p=>[p.seq, Math.round(p.foot*100)/100]);
    let foeCx=0,foeCy=0,foeN=0;
    for(const f of s.foes) if(f.hp>0){foeCx+=f.x;foeCy+=f.y;foeN++;}
    // 持续状态光环（地面层）：流沙壁垒与不动明王分摊。
    for(const p of units) {
      if(!p.ally || runnerView || s.ring?.casts) continue;
      const u=p.u, d=p.d, px=p.x, foot=p.foot;
      if(u.tauntUntil>t) {
        const fade=Math.min(clamp((t-(u.tauntUntil-4))*6),clamp((u.tauntUntil-t)*2));
        if(fade>0) {
          blit('sandSwirl',px,foot,d*1.15,d*.46,.8*fade,t*2.2,0xffd98a);
          blit('sandSwirl',px,foot,d*.78,d*.32,.55*fade,-t*3,0xe8b45a);
          const ang0=foeN?Math.atan2(screenY(foeCy/foeN)-foot,screenX(foeCx/foeN)-px):0;
          for(let i=0;i<6;i++) {
            const a2=ang0+(i-2.5)*.36;
            blit('sandDune',px+Math.cos(a2)*d*.62,foot+Math.sin(a2)*d*.26-d*.04,d*.42,d*.34,.85*fade,0,i%2?0xe8b45a:0xffd98a);
          }
          for(let i=0;i<8;i++) {
            const a2=i*TAU/8+t*1.6, k=(i/8+t*.5)%1;
            blit('spark',px+Math.cos(a2)*d*(.4+k*.55),foot+Math.sin(a2)*d*.24-k*d*.75,d*.14,d*.18,fade*(1-k*.6),a2,i%2?0xffffff:0xffd98a);
          }
        }
      }
      if(u.reflectUntil>t) {
        const fade=Math.min(clamp((t-(u.reflectUntil-6))*6),clamp((u.reflectUntil-t)*2));
        if(fade>0) {
          blit('seal',px,foot,d*1.45,d*.58,.5*fade,t*1.5,0xffd166);
          blit('mingFlame',px,p.cy-d*.02,d*(1.05+.04*Math.sin(t*4)),d*(1.05+.04*Math.sin(t*4)),.75*fade,t*1.2,0xffd166);
        }
      }
    }
    for(const p of units) {
      if(p.u.fake || (p.ally && runnerView)) continue;
      if(p.ally) blit('shadow',p.sx,p.sy,p.d*.87,p.d*.29,.56);
      else blit('shadow',p.sx,p.gy+(p.sy-p.gy)*p.modelScale,Math.min(p.d*.87,p.rpx*1.16)*p.modelScale,Math.min(p.d*.29,p.rpx*.32)*p.modelScale,.56);
    }
    layer='over';
    for(const p of units) {
      const {u,kind,ally,dir,d,wave,hit,attack,cx,cy}=p;
      if (ally && runnerView) continue;
      const pose=attack?2:wave>0?1:0;
      if(ally && kind==='wukong' && u.combo>0) {
        blit('huoyan',p.x,p.foot,d*1.05,d*.5,.75+.1*Math.sin(t*8),0,0xffd166);
      }
      if(p.figurine) {
        // 造型人物：侧宽/贴地起伏/前倾都按行走相位走，3D 下由 Field3D 以同一组参数做 billboard。
        const step=ally && s.walking?wave:0;
        p.side=ally?d*.84:u.yao?p.rpx*1.38*p.modelScale:Math.min(d,p.rpx*1.45);
        p.artY=cy-p.side*.045*Math.abs(step);
        p.tilt=dir*(attack*.14-hit*.24+step*.075);
        p.tint=hit>.35?0xff8976:0xffffff;
        if(!mode3d) blit(p.figurine,cx,p.artY,p.side*dir,p.side*(1+.022*wave),1,p.tilt,p.tint);
      } else if(!mode3d) {
        // 低模/剪影回退：尺寸严格贴合自身血圈内切，并随 modelScale 收缩（与 Field3D 贴圈适配同源）。
        const stretch=1+.022*wave;
        const limit=p.rpx-p.lw/2-Math.abs(cy-p.gy);
        const side=ally||u.kind==='scroll'?d:Math.min(d,Math.max(0,2*limit/Math.hypot(1,stretch)))*p.modelScale;
        const centerY=ally?cy:p.gy+(cy-p.gy)*p.modelScale;
        blit(kind+pose,cx,centerY,side*dir,side*stretch,1,dir*(attack*.14-hit*.24),hit>.35?0xff8976:0xffffff);
      }
      if(attack) {
        const aa=Math.min(1,attack*3);
        if(ally && kind==='wukong') blit('jingu',cx+dir*d*.42,cy,d*dir*1.05,d*.85,aa,dir*(attack-.5)*1.8,0xffe28a);
        else if(ally && kind==='sha') blit('staff',cx+dir*d*.4,cy,d*dir,d*.9,aa,dir*(attack-.5)*1.6,0xffffff);
        else blit('strike',cx+dir*d*.42,cy,d*dir,d,aa,dir*(attack-.5)*2,ally?0xffee87:0xff7755);
      }
      if(hit) blit('spark',cx,cy,d*.64,d*.72,hit,t*7);
      if(!ally) targets.push(p);
    }
    // 角色前方层：不动明王金钟护罩、定字与倒计时环。
    for(const p of units) {
      if(!p.ally || runnerView || s.ring?.casts) continue;
      const u=p.u;
      if(u.reflectUntil>t) {
        const fade=Math.min(clamp((t-(u.reflectUntil-6))*6),clamp((u.reflectUntil-t)*2));
        if(fade>0) {
          const rem=clamp((u.reflectUntil-t)/6);
          blit('bell',p.cx,p.cy+p.d*.05,p.d*(1.12+.04*Math.sin(t*5)),p.d*(1.32+.04*Math.sin(t*5)),.32*fade,0,0xffd166);
          blit('glyphDing',p.cx,p.cy-p.d*.72,p.d*.52,p.d*.52,fade,0,0xfff2c0);
          blit('seal',p.cx,p.cy,p.d*(1.05+rem*.55),p.d*(1.05+rem*.55),.5*fade,-t*1.8,0xffd166);
        }
      }
    }
    if(!runnerView && s.ringC && s.ringR!=null) heroBlades(s,units,t);
    const actx=overCtx(), ringOn=!!(s.ringC&&s.ringR!=null);
    if (s.effects?.length) {
      // PIXI 精灵不受 Canvas 裁剪影响，技能统一走现有前景画布。
      if (ringOn) {
        layer='skill';
        actx.save();
        actx.beginPath();
        actx.arc(screenX(s.ringC.x),screenY(s.ringC.y),Math.max(0,s.ringR*width*.009-1),0,TAU);
        actx.clip();
      }
      for (const e of s.effects) effect(e,t,size);
      if (ringOn) { actx.restore(); layer='over'; }
    }
    if(ringOn) contactPlan(s,units,t);
    let clash;
    for(const p of units) {
      const {u,d,cx,cy,ally}=p;
      if (ally) {
        if (runnerView) continue;
        const w=d*.54,h=Math.max(3,d*.058),y=Math.max(h,cy-d*.44);
        const hp=clamp(u.hp/(u.max||u.hp));
        blit('bar',cx,y,w+3,h+2,.92,0,0x29152a);
        blit('bar',cx-w*(1-hp)/2,y,w*hp,h,1,0,0x66f2ac);
      } else if (!u.fake) {
        drawFoeHealth(actx,u,p,t);
        if(actx&&ringOn&&!runnerView) {
          contactFx(actx,p,u,s,t);
          drawFoeBlade(actx,p,u,t,foeBlades);
        } else if(actx && runnerView && u.kind!=='scroll') {
          const hit=enemyWheel(actx,p,t);
          if(hit && (!clash || hit.priority>clash.priority)) clash=hit;
        }
      }
      if (s.focus===u) {
        const b=d*(1.32+.05*Math.sin(t*8)); blit('focus',cx,cy,b,b);
      }
    }
    if(renderer) {
      for(let i=used;i<pool.length;i++) pool[i].visible=false;
      for(let i=wused;i<wpool.length;i++) wpool[i].visible=false;
      renderer.render(stage);
    }
    lastBlades=bladeInfo(s,t);
    if(mode3d && window.XY && XY.Field3D) {
      if (runnerView) {
        const leadIndex=units.findIndex(p=>p.ally);
        if (leadIndex>=0) units.splice(leadIndex,1);
      }
      XY.Field3D.draw(s,units,size);
    }
    return clash;
  }

  function pick(event,s) {
    if (!view || !s) return null;
    const r=view.getBoundingClientRect(), pt=event.changedTouches?.[0]||event.touches?.[0]||event;
    const x=(pt.clientX-r.left)*width/r.width, y=(pt.clientY-r.top)*height/r.height;
    let best=1,result=null;
    for(const {u,cx,cy,d,gx,gy,px,py} of targets) {
      const rx=Math.max(13,d*.34), ry=Math.max(15,d*.46);
      const at=(qx,qy)=>((x-qx)/rx)**2+((y-qy)/ry)**2;
      const score=Math.min(at(cx,cy),at(px,py),at(gx,gy));
      if(score<=best && u.hp>0 && s.foes.includes(u)) { best=score; result=u; }
    }
    return result;
  }
  return {mount,draw,pick,stop,bladeAudio:()=>!!runnerView,mode:()=>mode3d?'3d':'2d',info:()=>frames?{
    count:frames.size,cols:10,rows:Math.ceil(frames.size/10),width:atlas.width,height:atlas.height,keys:[...frames.keys()],
    mode:mode3d?'3d':'2d',renderer:!!renderer,over:!!(octx||ctx),
    canvas:1+(mode3d?2:0)+(octx?1:0),
    ring:state&&state.ringC&&state.ringR?{x:state.ringC.x,y:state.ringC.y,r:state.ringR,form:(state.ring&&state.ring.form)||null}:null,
    camera:state?.camera ? {...state.camera} : {x:0,y:0},
    view:width&&height?{w:width,h:height}:null,
    foeRings:(targets||[]).filter(p=>!p.u.fake&&p.gx!=null).map(p=>{const e=bladeFx.get(p.seq)||{};return{seq:p.seq,x:p.gx,y:p.gy,r:p.rpx,kind:p.u.kind,fake:false,contact:!!e.contact,touch:(e.touch&&e.a0!=null&&e.a0>=0&&state)?Math.max(0,state.t-e.a0):0,impactQ:e.impactQ||0,preQ:e.preQ||0,hitAlive:e.hitAlive||0,whiteA:e.whiteA||0,spark:!!e.spark,exitFade:e.exitFade||0};}),
    blades:lastBlades||idleBlades(),
    foeViews:lastViews || [],
    runner:runnerView, order:lastOrder||[]
  }:null};
})();
