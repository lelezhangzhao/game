/* 护法圈回归（node 第 15 套）：
 * 1) 抖动/排序（AC-1） 2) 逼近与硬墙（AC-1/AC-2/AC-6） 3) hitAt 节流
 * 4) 圈参数/扩圈坡道/形态优先级（AC-4/AC-6） 5) scroll 圈伤 ×0.8（AC-7）
 * 6) 贴圈与 foeRings 一致性（AC-1） 7) 分离 r_p+r_q 与确定性（AC-3） 8) 扩圈到期与 expandRate=0（AC-4）
 * 9) 短画布允许出画 场景 A/B/C（AC-5） 10) 隔圈攻 1.6s 节拍与 wasTouch 吸附（AC-6）
 * 11) 容量 24/30/34 与 100 怪压力（AC-8）
 * 12) 怪物视觉居中于自身碰撞圆（FOE_D_K=1.8）与 foeViews 契约
 * 13) 触圈叮噹声（上升沿 / 0.4s 冷却 / 同帧优先级 / 参数与静音安全）
 * —— 以下为本次「圈沿刀轮」新增段（14→21）；既有 14 段仅新增 1 条 foeRings 类型断言（基线 109626 → 109627），其余逐字未动 ——
 * 15) 刀轮契约：等级三档 4/5/6 刀与 bladeMoon/bladeFang/bladeCleaver、三层结构、刀心半径=Rpx、相位∈(0,tick]、每 5 次攻击一圈、变速不断角
 * 16) 附魔判据：12 技能真实 cast 的 heroes[].buff/ring 优先级短路与轨道系数
 * 17) 碰撞四态：A 进入 impactQ / B 预兆 preQ / C tick 命中 hitQ 独立获槽 / D 退出 exitFade + scroll/fake 语义
 * 18) 交击限流：spikes≤3（prio desc→seq asc）、exits≤2、boss 扩散环≤1、blits≤58
 * 19) 降级与振动：prefers-reduced-motion 静止均分角 / vibe 门禁链与 0.5 战斗秒冷却
 * 20) 确定性：同 t 双 draw 的 foeRings+blades JSON 全等、40 帧脚本两次独立 mount 逐帧全等
 * 21) 容量与预算：100 怪 blits≤58、count≤14、bladeFx 无陈旧泄漏、count 三段式口径（wheel===null 不计刀轮）
 * 缺陷修复记录（历史，本套现全绿 exit 0）：
 *   DEF-B（§19 reduced-motion 下 spikes/exits 未归零）、DEF-C（§17 blades.exits 声明的 D 段残光永不绘制）
 *     → 已由生产提交 8227b43 修复；
 *   评审 M1（draw 期 tint 懒建画布）、M2（reduced-motion 漏门：scroll 掠光 / preQ / gloss）、m2（附魔角覆盖表与逐把影）
 *     → 已由生产提交 29fca39 修复；
 *   评审 M3/M4（恒真死门禁 liveSparks、只写不读的死 Map touchFx）→ 已由生产提交 c23353c 删除，
 *     §17 静态守卫相应收紧为「field.js 源码（去注释）不得再出现该标识符」。
 * 断言计数（实测）：既有 14 段 109627 条 + 新增 7 段 1211 条（§15 156 / §16 364 / §17 80 / §18 26 / §19 77 / §20 8 / §21 500）= 110838。
 * 桩：battle-test 的 DOM/State/UI/Settings/LCG/performance + effect-test 的 canvas/ctx/FakePath2D；
 * 加载真实 data.js → state.js → glyphs.js → field.js → battle.js，经 XY.Field.info() 读真实 ring/order/foeRings。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.performance = { now: () => 0 };
let frame, click, battle, result, checkpoint;
// §15–§21 刀轮逐层取证开关：非 null 时 makeCtx().drawImage 追记一条 {cw,tx,ty,sw,sh,rot,tint,alpha,comp}。
// 既有 14 段不读 REC，行为逐字不变（仅多几次属性赋值）。
// R2 评审收口（T2）：追加 rot（rotate 累加）与 tint（tint 缓存画布上记录建它的 multiply fillStyle 色）——
//   没有 rot 就无法反解 field.js:856 的拖尾角 `ang−dir·trailAng` 与 :860 的半相位影角；没有 tint 就无法断言 0xffd45e 等精确色。
// RST：与 REC 并行的 stroke 取证（{alpha,lw,style,arc}），供 §19「reduced 下接触弧退回 .55+.25·sin(t·9.4)」硬断言使用。
const TILE = 192, ATLAS_W = 1920, WEATLAS_W = 1280;
let REC = null, RST = null, LAST_RST = null;

function makeCtx(owner) {
  // 其余行为与原实现一致。
  const st = { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0, arc: null };
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '',
    textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: '',
    save() {}, restore() {},
    translate(x, y) { st.tx = x; st.ty = y; st.sx = st.sy = 1; st.rot = 0; },
    rotate(a) { st.rot += a; }, scale(x, y) { st.sx = x; st.sy = y == null ? x : y; },
    setTransform() {},
    clearRect() {}, beginPath() { st.arc = null; }, rect() {}, clip() {}, moveTo() {}, lineTo() {},
    closePath() {}, ellipse() {}, bezierCurveTo() {}, quadraticCurveTo() {},
    arc(x, y, r, a0, a1) { st.arc = { x, y, r, a0, a1 }; },
    fill() {},
    stroke() { if (RST) RST.push({ alpha: ctx.globalAlpha, lw: ctx.lineWidth, style: ctx.strokeStyle, angle: st.rot, arc: st.arc }); },
    fillRect() {
      // tint 缓存画布的身份：tintCache/blit 懒建路径都是 multiply + 6 位 hex fillStyle（field.js:694 / :482）。
      if (owner && ctx.globalCompositeOperation === 'multiply' &&
        /^#[0-9a-f]{6}$/.test(String(ctx.fillStyle))) owner.__tint = parseInt(String(ctx.fillStyle).slice(1), 16);
    },
    strokeRect() {},
    drawImage(img, sx, sy, sw, sh, x, y, width) {
      if (RST && img.src==='assets/foe-sabers.webp') {
        const scale=width/sw;
        const tilt=Math.atan2(y+39*scale,x+58*scale)*180/Math.PI;
        RST.push({sx, sy, angle:st.rot, tilt});
      }
      if (REC) REC.push({
        cw: img && img.width, ch: img && img.height, tx: st.tx, ty: st.ty,
        sw: TILE * st.sx, sh: TILE * st.sy, rot: st.rot,
        tint: (img && typeof img.__tint === 'number') ? img.__tint : 0xffffff,
        alpha: ctx.globalAlpha, comp: ctx.globalCompositeOperation
      });
    },
    fillText() {}, strokeText() {},
    measureText() { return { width: 10 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
  return ctx;
}
function makeCanvas() {
  const cv = { width: 0, height: 0, style: {}, remove() {} };
  cv.getContext = () => makeCtx(cv);
  return cv;
}
class FakePath2D {
  moveTo() {} lineTo() {} closePath() {} arc() {} ellipse() {} rect() {}
  bezierCurveTo() {} quadraticCurveTo() {}
}

const node = {
  children: [], style: { setProperty() {} }, classList: { toggle() {} },
  textContent: '', hidden: false, disabled: false, dataset: {},
  clientWidth: 400, clientHeight: 712,
  querySelector: () => node, querySelectorAll: () => Array(3).fill(node),
  getAttribute: () => null, setAttribute() {}, appendChild() {}, remove() {}
};
const root = {
  classList: { add() {}, toggle() {} }, innerHTML: '',
  querySelector: () => node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; }
};
global.window = global;
let wheelLoaded = false;
global.Image = class { get naturalWidth() { return wheelLoaded ? 1536 : 0; } };
global.document = { getElementById: () => root, createElement: () => makeCanvas() };
global.Path2D = FakePath2D;
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };

for (const file of ['data', 'state', 'glyphs', 'field', 'battle']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  let src = fs.readFileSync(name, 'utf8');
  // §15–21 单独压测满编刀轨预算：给刀轨函数注入四个挂点，不向战场添加角色。
  if (file === 'field') src = src.replace('heroBlades(s,units,t);',
    'heroBlades(s,s.fullBladeLoad ? s.team.map(u=>({ally:true,u,d:size*.5,cx:screenX(u.x),cy:screenY(u.y)})) : units,t);');
  vm.runInThisContext(src, { filename: name });
}

XY.Storage = { read: () => null, write: () => true };
XY.portrait = () => '';
XY.UI = {
  checkpoint(point) { checkpoint = point; },
  end(win, earned, stats) { result = { win, earned, stats }; },
  mode() {}
};
const prefs = { speed: 1 };
XY.Settings = { get: () => prefs, save() {} };
let seed = 15;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
XY.State.load();
const state = XY.State.get();
state.heroes = ['tang', 'wukong', 'bajie', 'sha'];

// battle.js 不导出 s：包装 Field.mount / Field.draw 捕获战斗态（与 battle-test 同法）。
const realField = XY.Field;
XY.Field = Object.assign({}, realField, {
  mount(host, s) { battle = s; return realField.mount(host, s); },
  draw(s) { if (s) battle = s; return realField.draw(s); }
});

// 驱动时钟：严格累加 1000/30 时，约 27% 的调用 (now-last)/1000 = 0.03333333333333331 < 1/30，
// 被 frame() 的 dt>=1/30 门限吞掉（不更新 last），下一次调用变成 0.05+0.0167 双步，逐帧断言失真。
// 加 0.02ms 偏移（dt≈0.0333533 < 0.05）保证每次调用恰好推进一帧、恰走一次 advance()。
const FRAME_MS = 1000 / 30 + 0.02;
let clock = 0;
const step = (n = 1) => { for (let i = 0; i < n; i++) frame(clock += FRAME_MS); };
const press = dataset => click({ target: { closest: () => ({ dataset }) } });
let template = null;

function totalExp() {
  const i = XY.State.expInfo();
  let sum = 0;
  for (let l = 1; l < i.level; l++) sum += XY.LEVEL.need(l);
  return sum + i.exp;
}
function beginBattle(stage = XY.STAGES[4], form = '锋矢') {
  clock = 0;
  battle = null;
  result = null;
  XY.Battle.start(stage, null, form, false);
  assert.ok(battle && battle.stage && battle.ring, '未捕获 battle 状态');
  return battle;
}
function setupNormal(stage = XY.STAGES[4]) {
  beginBattle(stage);
  battle.nextSpawn = 0;
  step(1); // 触发一次真实 spawn，取 makeFoe 产物模板（保留 hate Map）
  const tpl = battle.foes.find(e => e.kind === 'normal') || battle.foes[0];
  assert.ok(tpl && tpl.hate instanceof Map, '真实 spawn 应产出带 hate Map 的怪');
  battle.spawned = battle.count;
  battle.foes = [];
  template = tpl;
  return battle;
}
function mkFoe(x, y, hp, extra) {
  return Object.assign({}, template, {
    kind: 'normal', name: '巡山小妖', x, y, hp, max: hp,
    bleed: 0, slow: 0, root: 0, hitUntil: 0, attackUntil: 0,
    next: 1e9, ability: 1e9, hate: new Map(), target: null, hitAt: -9,
    touchSfx: false, touchSfxAt: -9,
    seq: ++battle.seq, base: true, fake: false, clone: false
  }, extra || {});
}

/* ── 1) 抖动/排序（AC-1） ── */
function testJitter() {
  setupNormal();
  const inf0 = XY.Field.info();
  assert.ok(inf0 && inf0.ring, 'Field.info().ring 应可用');
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect;
  assert.ok(Math.abs(aspect - 1.78) < 1e-9, `画布 400×712 时 aspect 应为 1.78（实际 ${aspect}）`);
  const B = XY.BALANCE.ring, R = inf0.ring.r, lim = R + XY.foeR('normal');
  // v0.4.37 突围：home() 质心内收（×.5）+ 离圆心几何下限 MINR=6.5 ⇒ 锋矢四人 far=6.5、far+pad=10.5 < r0 18 ⇒ R 由 r0 决定
  assert.equal(R, 18, '四人锋矢初始半径应为 18（r0 胜出，几何下限 10.5）');
  assert.ok(Math.abs(c.x - 46) < 1e-9 && Math.abs(c.y - 52) < 1e-9, '圆心应为四人质心 (46,52)');

  const foes = [];
  // 10 只均布于 R+碰撞圆半径
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 2 / 10;
    foes.push(mkFoe(c.x + Math.cos(a) * lim, c.y + Math.sin(a) * lim / aspect, 1e9));
  }
  // 4 只挤在圈顶，原始间距 0.3
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * 0.3;
    foes.push(mkFoe(c.x + dx, c.y - Math.sqrt(lim * lim - dx * dx) / aspect, 1e9));
  }
  battle.foes = foes;
  assert.equal(battle.foes.length, 14, '应放置 14 只 normal 怪');

  const posSnap = () => foes.map(e => ({ x: e.x, y: e.y }));
  const ordSnap = () => XY.Field.info().order.map(p => [p[0], p[1]]);
  const hist = [{ pos: posSnap(), order: null }];
  for (let k = 1; k <= 300; k++) {
    step(1);
    hist.push({ pos: posSnap(), order: ordSnap() });
  }

  // 逐怪逐帧位移 hypot(dx, dy*aspect) ≤ 0.4
  let maxStep = 0, maxAt = null;
  for (let k = 31; k <= 300; k++) {
    for (let i = 0; i < 14; i++) {
      const a = hist[k - 1].pos[i], b = hist[k].pos[i];
      const d = Math.hypot(b.x - a.x, (b.y - a.y) * aspect);
      if (d > maxStep) { maxStep = d; maxAt = [k, i]; }
      assert.ok(d <= 0.4, `第 ${k} 帧怪 ${i} 位移 ${d.toFixed(4)} > 0.4`);
    }
  }
  // 速度方向点积 < 0（忽略 |v|<1e-3）次数 ≤ 4
  let flips = 0;
  const flipAt = [];
  for (let k = 32; k <= 300; k++) {
    for (let i = 0; i < 14; i++) {
      const p0 = hist[k - 2].pos[i], p1 = hist[k - 1].pos[i], p2 = hist[k].pos[i];
      const v1x = p1.x - p0.x, v1y = (p1.y - p0.y) * aspect;
      const v2x = p2.x - p1.x, v2y = (p2.y - p1.y) * aspect;
      if (Math.hypot(v1x, v1y) < 1e-3 || Math.hypot(v2x, v2y) < 1e-3) continue;
      if (v1x * v2x + v1y * v2y < 0) { flips++; if (flipAt.length < 10) flipAt.push([k, i]); }
    }
  }
  assert.ok(flips <= 4, `速度方向翻转 ${flips} 次 > 4：${JSON.stringify(flipAt)}`);

  // order：对齐 field.js §2.8.4 比较器（Math.round(foot*100) 量化分桶，同桶用 seq 平局）：
  //   - 相邻 foot 必须非降；
  //   - 同桶（量化值相等，即 |Δfoot|<0.01）时 seq 升序；
  //   - 相邻桶（|Δfoot|=0.01，跨桶）按 foot 定序，不要求 seq 升序：§6.2 字面「|Δfoot|≤0.01 时 seq 升序」
  //     与 §2.8.4 量化比较器存在张力（实测即使静止摆放，相邻桶逆 seq 也普遍存在，见报告）。
  let orderFlips = 0, tieChecks = 0, nearPairs = 0;
  for (let k = 31; k <= 300; k++) {
    const ord = hist[k].order;
    assert.equal(ord.length, 15, 'order 应含单主角 + 14 怪');
    assert.equal(ord.filter(([seq])=>seq<0).length,1,'战场上只显示一个主角');
    for (let j = 1; j < ord.length; j++) {
      const s0 = ord[j - 1][0], f0 = ord[j - 1][1], s1 = ord[j][0], f1 = ord[j][1];
      assert.ok(f1 >= f0 - 1e-9, `第 ${k} 帧 order 应按 foot 非降（${f0} → ${f1}）`);
      if (Math.abs(f1 - f0) <= 0.01 + 1e-9) {
        nearPairs++;
        if (Math.round(f0 * 100) === Math.round(f1 * 100)) {
          tieChecks++;
          assert.ok(s0 < s1, `第 ${k} 帧同 foot 桶(${f0},${f1}) 时 seq 应升序：${s0} 在 ${s1} 前`);
        }
      }
    }
  }
  for (let k = 31; k <= 300; k++) {
    const prev = new Map(hist[k - 1].order.map((p, idx) => [p[0], idx]));
    const cur = hist[k].order;
    for (let a = 0; a < cur.length; a++) {
      for (let b = a + 1; b < cur.length; b++) {
        if (prev.get(cur[a][0]) > prev.get(cur[b][0])) orderFlips++;
      }
    }
  }
  assert.ok(orderFlips <= 2, `info().order 相对顺序翻转 ${orderFlips} 次 > 2`);
  console.log(`  抖动：最大帧位移 ${maxStep.toFixed(4)} @${JSON.stringify(maxAt)}，方向翻转 ${flips}，排序翻转 ${orderFlips}，并列 foot 校验 ${tieChecks} 次（相邻桶 ${nearPairs}）`);
}

/* ── 2) 逼近与硬墙（AC-1/AC-2） ── */
function testHardWall() {
  setupNormal();
  const inf0 = XY.Field.info();
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect, B = XY.BALANCE.ring, lim = inf0.ring.r + XY.foeR('normal');
  const angles = [30, 90, 150, 210, 270, 330].map(a => a * Math.PI / 180);
  const D = 42;
  const foes = angles.map((a, i) => mkFoe(c.x + Math.cos(a) * D, c.y + Math.sin(a) * D / aspect, i === 0 ? 100 : 1e9));
  const outside = mkFoe(88, 14, 1e9, { root: 1e9 });
  battle.foes = [...foes, outside];
  const outHp0 = outside.hp;
  const touched = foes.map(() => false);
  const prev = foes.map(e => ({ x: e.x, y: e.y, hp: e.hp }));
  let prevNext = battle.ring.next, ticks = 0, killed = false;
  const tickTimes = [];
  const exp0 = totalExp();
  for (let f = 1; f <= 240; f++) {
    // 圈外定身会被驱散，长时观察时将对照怪放回远处。
    outside.x=88; outside.y=14;
    for (let i = 0; i < foes.length; i++) prev[i] = { x: foes[i].x, y: foes[i].y, hp: foes[i].hp };
    step(1);
    const inf = XY.Field.info();
    const limNow = inf.ring.r + XY.foeR('normal');
    const ticked = battle.ring.next > prevNext + 1e-9;
    if (ticked) {
      ticks++;
      tickTimes.push(battle.t);
      assert.ok(Math.abs((battle.ring.next - prevNext) - B.tick) < 1e-9, `圈伤节拍相位应恰 +${B.tick}s（实际 +${battle.ring.next - prevNext}）`);
    }
    prevNext = battle.ring.next;
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
      if (!touched[i] && d <= limNow + 1e-6) touched[i] = true;
      if (touched[i]) assert.ok(d >= limNow - 1e-3, `第 ${f} 帧怪 ${i} 触圈后被压入墙内 d=${d.toFixed(4)} < ${limNow}`);
      if (ticked) {
        const pd = Math.hypot(prev[i].x - c.x, (prev[i].y - c.y) * aspect);
        if (pd <= limNow + 1e-6) assert.ok(e.hp < prev[i].hp, `第 ${f} 帧节拍：触圈怪 ${i} 应掉血（${prev[i].hp} → ${e.hp}）`);
        else assert.equal(e.hp, prev[i].hp, `第 ${f} 帧节拍：圈外怪 ${i} 不应掉血`);
      } else {
        assert.equal(e.hp, prev[i].hp, `第 ${f} 帧非节拍怪 ${i} 不应掉血`);
      }
    }
    assert.equal(outside.hp, outHp0, `第 ${f} 帧圈外固定怪不应掉血`);
    if (foes[0].hp <= 0 && !killed) {
      killed = true;
      assert.ok(Math.abs(battle.t-foes[0].firstHit-5)<.1, '连续贴圈的小怪应扛住约五秒伤害');
      assert.equal(battle.kills, 1, '击杀应计入 s.kills');
      assert.equal(battle.stats.forms[battle.form].kills, 1, '击杀应计入 tally().kills');
      assert.equal(battle.expGained, 2, '减半出怪后基础击杀经验应翻倍');
      assert.equal(totalExp() - exp0, 2, '击杀经验应即时入账');
      assert.ok(!battle.foes.includes(foes[0]), '死亡怪应从 s.foes 移除');
    }
    if (ticks >= 5 && killed) break;
  }
  assert.ok(ticks >= 5, `应至少经历 5 次圈伤节拍（实际 ${ticks}）`);
  assert.ok(killed, '低血怪应被圈伤击杀');
  for (let i = 1; i < tickTimes.length; i++) {
    const gap = tickTimes[i] - tickTimes[i - 1];
    // 节拍按帧离散触发（dt≈0.03335），实测帧间隔在 0.43~0.54 之间；相位由上方 ring.next 恰 +0.5 断言保证
    assert.ok(gap > 0.42 && gap < 0.58, `圈伤节拍间隔 ${gap.toFixed(4)} 应约 0.5s`);
  }
  for (let i = 1; i < foes.length; i++) {
    assert.ok(touched[i], `怪 ${i} 应已触圈`);
    assert.ok(foes[i].hp < 1e9, `怪 ${i} 触圈后应掉血`);
  }
  console.log(`  硬墙：节拍 ${ticks} 次（间隔约 0.5s），低血怪击杀 kills=${battle.kills} expGained=${battle.expGained}，6 怪均触圈且未被压入墙内`);
}

/* ── 3) hitAt 节流 ── */
function testHitThrottle() {
  setupNormal();
  const inf0 = XY.Field.info();
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect, B = XY.BALANCE.ring, lim = inf0.ring.r + XY.foeR('normal');
  const tang = battle.team.find(h => h.id === 'tang');
  // 贴圈时逐帧流血；排除刀轮本身的周期伤害。
  battle.ring.next = Infinity;
  const foeA = mkFoe(c.x, c.y - lim / aspect, 1e9, { root: 5, bleed: 5, slow: 5, next: Infinity });
  // 3 只贴圈怪（唐僧方向）：每帧 next=0 触发触圈攻 → 对 tang hurt 3 次/帧
  const attackers = [-0.35, 0, 0.35].map(a => mkFoe(
    c.x + Math.cos(Math.PI + a) * lim,
    c.y + Math.sin(Math.PI + a) * lim / aspect,
    1e9));
  battle.foes = [foeA, ...attackers];
  const hpA0 = foeA.hp, tangHp0 = tang.hp;
  let aRefresh = 0, tangRefresh = 0;
  for (let f = 1; f <= 20; f++) {
    for (const e of attackers) e.next = 0;
    const a0 = { at: foeA.hitAt, until: foeA.hitUntil };
    const t0 = { at: tang.hitAt, until: tang.hitUntil };
    const hpg = { foeA: foeA.hp, tang: tang.hp };
    step(1);
    if (foeA.hitAt !== a0.at) {
      aRefresh++;
      assert.ok(battle.t - a0.at >= 0.18 - 1e-9, `foeA 第 ${f} 帧刷新间隔 ${(battle.t - a0.at).toFixed(4)} < 0.18`);
      assert.ok(Math.abs((foeA.hitUntil - foeA.hitAt) - 0.18) < 1e-9, 'foeA hitUntil - hitAt 应为 .18');
    } else {
      assert.equal(foeA.hitUntil, a0.until, `foeA 第 ${f} 帧未刷新时 hitUntil 不应变化`);
    }
    if (tang.hitAt !== t0.at) {
      tangRefresh++;
      assert.ok(battle.t - t0.at >= 0.18 - 1e-9, `tang 第 ${f} 帧刷新间隔 ${(battle.t - t0.at).toFixed(4)} < 0.18`);
      assert.ok(Math.abs((tang.hitUntil - tang.hitAt) - 0.18) < 1e-9, 'tang hitUntil - hitAt 应为 .18');
    } else {
      assert.equal(tang.hitUntil, t0.until, `tang 第 ${f} 帧未刷新时 hitUntil 不应变化`);
    }
    assert.equal(foeA.hp, hpg.foeA - 1, `foeA 第 ${f} 帧应被 bleed 的 damageFoe 扣 1`);
    assert.ok(tang.hp < hpg.tang, `tang 第 ${f} 帧应受到 3 次触圈攻 hurt`);
  }
  // 20 帧 = 0.667s；0.18s 节流下理论最少 4 次刷新（第 1/7/13/19 帧）
  assert.equal(aRefresh, 4, `20 次 damageFoe 应只刷新 hitUntil 4 次（实际 ${aRefresh}）`);
  assert.equal(tangRefresh, 4, `60 次 hurt 应只刷新 hitUntil 4 次（实际 ${tangRefresh}）`);
  assert.equal(hpA0 - foeA.hp, 20, 'bleed 20 帧应扣 20 血（伤害不节流）');
  foeA.y = c.y - 60 / aspect;
  step(1);
  assert.equal(foeA.hp, hpA0 - 20, '离圈当帧停止流血');
  assert.deepEqual([foeA.bleed,foeA.slow,foeA.root],[0,0,0],'离圈移除流血、减速和定身');
  assert.ok(tangHp0 - tang.hp > 0, 'tang 应实际掉血');
  console.log(`  节流：foeA 20 次 damageFoe 刷新 hitUntil ${aRefresh} 次；tang 60 次 hurt 刷新 ${tangRefresh} 次（节拍均 ≥0.18s，差值≈0.18）`);
}

/* ── 4) 圈参数（AC-6） ── */
function testParams() {
  const B = XY.BALANCE.ring;
  // (A) 甘露 / 护身 / 普度 / 流沙壁垒
  setupNormal();
  const infA = XY.Field.info();
  const cA = { x: infA.ring.x, y: infA.ring.y };
  battle.foes = [mkFoe(cA.x, 16, 1e9, { root: 1e9 })]; // 圈外固定敌（扩圈后仍圈外）
  assert.equal(infA.ring.r, 18, '初始半径应为 18（r0 胜出，锋矢四人几何下限 far+pad=10.5）');
  assert.equal(infA.ring.form, null, '初始不应有形态');
  const tang = battle.team.find(h => h.id === 'tang');
  const sha = battle.team.find(h => h.id === 'sha');

  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });                                   // 甘露
  assert.equal(tang.cd[0], 14, '甘露应进入 14s 冷却');
  assert.ok(battle.ring.rUntil > battle.t, '甘露 rUntil 应晚于当前时刻');
  assert.ok(Math.abs(battle.ring.rAdd - 5.4) <= 1e-9, `甘露应加半径 r0×30%=5.4（rAdd=${battle.ring.rAdd}）`);
  assert.ok(Math.abs(battle.ring.rDur - 0.25) <= 1e-12, `甘露坡道时长应 0.25s（实际 ${battle.ring.rDur}）`);
  // AC-4：0.25s smoothstep 缓入坡道（u=min(1,f·dt/0.25)，r=max(far+pad 10.5, min(rmax 27, 18+5.4·u²(3−2u)))=18+5.4·u²(3−2u)）
  const FLOOR_FS = 10.5;                                 // 锋矢四人几何下限 far+pad（6.5+4），恒 < r0 18
  const dtF = FRAME_MS / 1000, smooth = u => u * u * (3 - 2 * u);
  const expR = f => Math.max(FLOOR_FS, Math.min(B.rmax, 18 + 5.4 * smooth(Math.min(1, f * dtF / 0.25))));
  const rampR = [];
  let prevR = XY.Field.info().ring.r;
  assert.ok(Math.abs(prevR - 18) <= 1e-9, `甘露前半径应 18（实际 ${prevR}）`);
  for (let f = 1; f <= 10; f++) {
    step(1);
    const r = XY.Field.info().ring.r;
    rampR.push(r);
    const exp = expR(f), expPrev = expR(f - 1);
    assert.ok(r >= prevR - 1e-12, `甘露扩圈第 ${f} 帧应单调非降（${prevR} → ${r}）`);
    assert.ok(Math.abs(r - exp) <= 1e-6, `甘露扩圈第 ${f} 帧 r=${r} 应≈${exp}`);
    assert.ok(Math.abs((r - prevR) - (exp - expPrev)) <= 1e-6,
      `甘露第 ${f} 帧增量 ${(r - prevR).toFixed(6)} 应匹配 smoothstep ${(exp - expPrev).toFixed(6)}`);
    prevR = r;
  }
  assert.ok(Math.abs(rampR[0] - 18.263) <= 0.01, `坡道首帧 r≈18.263（实际 ${rampR[0]}）`);
  assert.ok(rampR[0] < 23.4 - 0.5, `坡道首帧应明显小于目标 23.4（实际 ${rampR[0]}）`);
  assert.ok(Math.abs(rampR[6] - 23.332) <= 0.01, `坡道第 7 帧 r≈23.332（实际 ${rampR[6]}）`);
  for (let f = 8; f <= 10; f++) {
    assert.ok(Math.abs(rampR[f - 1] - 23.4) <= 1e-6, `坡道第 ${f} 帧起 u=1 应达 23.4（实际 ${rampR[f - 1]}）`);
  }
  let inf = XY.Field.info();
  assert.equal(inf.ring.form, null, '甘露后 info().ring.form 应为 null');
  assert.equal(battle.ring.form, null, '甘露后 ring.form 应为 null');

  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '1' });                                   // 护身
  assert.equal(tang.cd[1], 20, '护身应进入 20s 冷却');
  assert.equal(battle.ring.guard, 'bell', '护身应置 ring.guard=bell');
  assert.ok(battle.ring.guardUntil > battle.t, '护身 guardUntil 应未过期');
  step(1);
  assert.equal(battle.ring.guard, 'bell', '护身 bell 应持续');
  assert.ok(battle.ring.guardUntil > battle.t, '护身 guardUntil 应 > battle.t');

  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '2' });                                   // 普度
  assert.equal(tang.cd[2], 22, '普度应进入 22s 冷却');
  assert.equal(battle.ring.guard, 'bell', '普度应置 ring.guard=bell');
  assert.ok(battle.ring.guardUntil > battle.t, '普度 guardUntil 应未过期');
  step(1);
  inf = XY.Field.info();
  assert.equal(battle.ring.form, null, '四人普度不应变为光形态');
  assert.equal(inf.ring.form, null, '四人普度 info().ring.form 应为 null');
  assert.ok(Math.abs(inf.ring.r - 23.4) <= 1e-6, `普度后 info().ring.r 应仍为 23.4（甘露 rAdd=5.4 未过期，普度 18×20%=3.6 不覆盖；实际 ${inf.ring.r}）`);

  press({ do: 'select', id: 'sha' });
  press({ do: 'skill', id: '0' });                                   // 流沙壁垒
  assert.equal(sha.cd[0], 9, '流沙壁垒应进入 9s 冷却');
  assert.equal(battle.ring.guard, 'sand', '流沙壁垒应置 ring.guard=sand');
  assert.ok(battle.ring.guardUntil > battle.t, '流沙壁垒 guardUntil 应未过期');
  step(1);
  assert.equal(battle.ring.guard, 'sand', '沙障应持续');
  assert.ok(battle.ring.guardUntil > battle.t, '沙障 guardUntil 应 > battle.t');
  console.log(`  参数A：甘露坡道 r 首帧=${rampR[0].toFixed(4)} 第7帧=${rampR[6].toFixed(4)} 第8帧起=${rampR[7].toFixed(4)}；普度后 r=${inf.ring.r.toFixed(4)}（=23.4，form=null），护身/普度 bell、流沙壁垒 sand 均生效`);

  // (B) focus ×1.3：新开一场；单怪左侧触圈；置 crit=0、放大 atk 避免 round 量化；避开 form.atk/锥形/scroll 乘区
  setupNormal();
  const infB = XY.Field.info();
  const cB = { x: infB.ring.x, y: infB.ring.y };
  const limB = infB.ring.r + XY.foeR('normal');
  const foe = mkFoe(cB.x - (limB - 0.05), cB.y, 1e9, { root: 1e9 });
  battle.foes = [foe];
  for (const h of battle.team) { h.stats.crit = 0; h.stats.atk *= 1000; }
  step(1); // 墙把怪贴到 lim
  assert.equal(battle.focus, null, '初始不应有集火目标');
  let hp = foe.hp;
  battle.ring.next = battle.t + 1e-3;
  step(1);
  const Dn = hp - foe.hp;
  assert.ok(Dn > 0, '非集火单 tick 应造成伤害');
  battle.focus = foe;
  hp = foe.hp;
  battle.ring.next = battle.t + 1e-3;
  step(1);
  const Df = hp - foe.hp;
  assert.ok(Df > 0, '集火单 tick 应造成伤害');
  assert.equal(battle.focus, foe, '集火目标应保持');
  assert.ok(Math.abs(Df / Dn - 1.3) <= 0.01, `focus 比值 ${(Df / Dn).toFixed(5)} 应 ≈ 1.3`);
  assert.ok(Math.abs(Df - 1.3 * Dn) <= 3, `focus 差值 |${Df} - 1.3×${Dn}|=${Math.abs(Df - 1.3 * Dn).toFixed(2)} 应 ≤ 3`);
  console.log(`  参数B：focus 单 tick Dn=${Dn} Df=${Df} Df/Dn=${(Df / Dn).toFixed(5)} |Df-1.3Dn|=${Math.abs(Df - 1.3 * Dn).toFixed(2)}`);

  // (C) 形态优先级：先 spike 后 light ⇒ light；先 light 后 spike ⇒ 仍 light；同优先叠加取 max
  const farFoe = () => [mkFoe(46, 16, 1e9, { root: 1e9 })];
  const withSolo = fn => { // 临时白盒为单人前 3 难，让普度走 solo 光形态分支
    const team4 = battle.team, id0 = battle.id;
    battle.team = [battle.team.find(h => h.id === 'tang')];
    battle.id = 3;
    try { fn(); } finally { battle.team = team4; battle.id = id0; }
  };

  setupNormal();
  battle.foes = farFoe();
  press({ do: 'select', id: 'wukong' });
  press({ do: 'skill', id: '0' });                                   // 筋斗云 → spike 1.8 / 6s
  assert.equal(battle.ring.form, 'spike', '筋斗云应置 spike');
  assert.equal(battle.ring.formMult, 1.8, 'spike 倍率应为 1.8');
  withSolo(() => {
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '2' });                                 // 单人普度 → light 2.5 / 5s
  });
  assert.equal(battle.ring.form, 'light', '先 spike 后 light 应覆盖为 light');
  assert.equal(battle.ring.formMult, 2.5, 'light 倍率应为 2.5');
  assert.ok(battle.status.includes('佛光普照'), `solo 普度状态应为佛光普照（实际 ${battle.status}）`);
  step(1);
  assert.equal(battle.ring.form, 'light', 'light 形态应持续');
  assert.equal(XY.Field.info().ring.form, 'light', 'info().ring.form 应为 light');

  setupNormal();
  battle.foes = farFoe();
  withSolo(() => {
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '2' });                                 // 先 light
  });
  assert.equal(battle.ring.form, 'light', 'solo 普度应置 light');
  const lightMult = battle.ring.formMult, lightUntil = battle.ring.formUntil;
  assert.equal(lightMult, 2.5, 'light 倍率应为 2.5');
  press({ do: 'select', id: 'wukong' });
  press({ do: 'skill', id: '0' });                                   // 后 spike（低优先，应被忽略）
  assert.equal(battle.ring.form, 'light', '先 light 后 spike 应仍为 light');
  assert.equal(battle.ring.formMult, lightMult, 'light 倍率不应被 spike 改写');
  assert.equal(battle.ring.formUntil, lightUntil, 'light 时长不应被 spike 改写');
  step(1);
  assert.equal(battle.ring.form, 'light', 'light 形态应持续');
  assert.equal(XY.Field.info().ring.form, 'light', 'info().ring.form 应为 light');

  setupNormal();
  battle.foes = farFoe();
  press({ do: 'select', id: 'bajie' });
  press({ do: 'skill', id: '0' });                                   // 天河水阵 → water 1.6 / 5s
  assert.equal(battle.ring.form, 'water', '天河水阵应置 water');
  assert.equal(battle.ring.formMult, 1.6, 'water 倍率应为 1.6');
  const waterUntil = battle.ring.formUntil;
  press({ do: 'select', id: 'bajie' });
  press({ do: 'skill', id: '2' });                                   // 天蓬轰击 → water 1.2 / 3.2s
  assert.equal(battle.ring.form, 'water', '同优先应仍为 water');
  assert.equal(battle.ring.formMult, 1.6, '同优先应取较大倍率 1.6');
  assert.equal(battle.ring.formUntil, waterUntil, '同优先应取较长时长');
  step(1);
  assert.equal(battle.ring.form, 'water', 'water 形态应持续');
  assert.equal(battle.ring.formMult, 1.6, 'water 倍率应保持 1.6');
  console.log('  参数C：先 spike 后 light ⇒ light；先 light 后 spike ⇒ 仍 light；water 同优先叠加取 max(1.6, 5s)');
}

/* ── 5) scroll 圈伤（第 81 难 env） ── */
function testScroll() {
  beginBattle(XY.STAGES[80]);
  assert.equal(battle.env, true, '第 81 难应为 env 场景');
  const scroll = battle.main;
  assert.ok(scroll && scroll.kind === 'scroll', 's.main 应为 scroll 经卷');
  assert.ok(battle.foes.includes(scroll), 'scroll 应在 s.foes 中');
  const inf0 = XY.Field.info();
  assert.ok(inf0 && inf0.ring && inf0.ring.r >= 18, 'env 场景护法圈应生效（r ≥ r0 18）');
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect;
  const d0 = Math.hypot(scroll.x - c.x, (scroll.y - c.y) * aspect);
  assert.ok(d0 <= inf0.ring.r + XY.foeR('scroll') + 1e-6, `scroll 初始应触圈（d=${d0.toFixed(2)}）`);
  const hp0 = scroll.hp;
  let prevNext = battle.ring.next, prevHp = scroll.hp, ticks = 0;
  // AC-7：scroll 全豁免（不走位/不分离/不吸附）→ 150 帧坐标恒 (60,51)
  // （v0.4.37 突围：begin() 经卷位 x 由 68 内收到 60，与锥阵 slot1 (60,51) 同位，为有意改动）
  for (let f = 1; f <= 150; f++) {
    step(1);
    assert.ok(Math.abs(scroll.x - 60) <= 1e-9 && Math.abs(scroll.y - 51) <= 1e-9,
      `第 ${f} 帧 scroll 应恒在 (60,51)（实际 ${scroll.x},${scroll.y}）`);
    const ticked = battle.ring.next > prevNext + 1e-9;
    prevNext = battle.ring.next;
    assert.equal(battle.kills, 0, 'env 场景 s.kills 应保持 0');
    assert.equal(battle.stats.forms[battle.form].kills, 0, 'env 场景 tally().kills 应保持 0');
    assert.equal(battle.expGained, 0, 'env 场景不应获得击杀经验');
    assert.equal(battle.main, scroll, 's.main 应始终为 scroll');
    assert.ok(scroll.hp > 0, 'scroll 不应被击杀');
    if (ticked) {
      ticks++;
      assert.ok(scroll.hp < prevHp, `第 ${f} 帧圈伤节拍应扣 scroll 血：${prevHp} → ${scroll.hp}`);
      assert.ok(battle.stats.forms[battle.form].damage > 0, '圈伤应计入 tally().damage');
    } else {
      assert.equal(scroll.hp, prevHp, `第 ${f} 帧非节拍 scroll 不应掉血`);
    }
    prevHp = scroll.hp;
  }
  assert.ok(ticks >= 5, `150 帧应经历至少 5 次圈伤节拍（实际 ${ticks}）`);
  assert.ok(scroll.hp < hp0, 'scroll 血量应递减');

  // AC-7：圈伤 ×0.8 —— normal 与 scroll 同为 lim=21.6（r0=18+3.6），同点/同 tick/同 scale，唯一差异 B.scroll
  setupNormal();
  const infC = XY.Field.info();
  const cC = { x: infC.ring.x, y: infC.ring.y };
  const limC = infC.ring.r + XY.foeR('normal');
  assert.ok(Math.abs(limC - (infC.ring.r + XY.foeR('scroll'))) <= 1e-12, 'normal 与 scroll 触圈 lim 应相同（3.6）');
  const nf = mkFoe(cC.x + limC, cC.y, 1e9, { root: 1e9 });
  const sf = mkFoe(cC.x + limC, cC.y, 1e9, { root: 1e9, kind: 'scroll' });
  battle.foes = [nf, sf];
  for (const h of battle.team) { h.stats.crit = 0; h.stats.atk *= 1000; }
  battle.focus = null;
  step(1); // 贴墙帧（ring.next=0.5 未到，不触发节拍）
  const nHp0 = nf.hp, sHp0 = sf.hp;
  battle.ring.next = battle.t + 1e-3;
  step(1); // 单次圈伤节拍
  const dn = nHp0 - nf.hp, ds = sHp0 - sf.hp;
  assert.ok(dn > 0, `normal 单 tick 应受伤（dn=${dn}）`);
  assert.ok(ds > 0, `scroll 单 tick 应受伤（ds=${ds}）`);
  assert.ok(Math.abs(ds / dn - 0.8) <= 0.01, `scroll/normal 单 tick 伤害比 ${(ds / dn).toFixed(5)} 应 ≈ 0.8`);
  assert.ok(Math.abs(ds - 0.8 * dn) <= Math.max(3, dn * 0.01), `scroll 伤害 ${ds} 应 ≈ 0.8×${dn}`);
  console.log(`  scroll：150 帧坐标恒 (60,51)，${ticks} 次节拍 hp ${hp0} → ${scroll.hp}，kills=0，expGained=0；单 tick ds/dn=${ds}/${dn}=${(ds / dn).toFixed(5)}（×0.8）`);
}

let minStablePair = Infinity, minPairAt = '';
function notePair(d, label) {
  if (d < minStablePair) { minStablePair = d; minPairAt = label; }
}

/* ── 6) 贴圈与 foeRings 一致性（AC-1） ── */
function testTouch() {
  setupNormal();
  const inf0 = XY.Field.info();
  const view = inf0.view;
  assert.ok(view && view.w > 0 && view.h > 0, `info().view 应含正宽高（实际 ${JSON.stringify(view)}）`);
  assert.equal(view.w, 400, 'view.w 应为 400');
  assert.equal(view.h, 712, 'view.h 应为 712');
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect, R0 = inf0.ring.r, W = view.w, H = view.h;
  const kinds = ['normal', 'elite', 'boss', 'flying'];
  const foes = kinds.map((kind, i) => {
    const lim = R0 + XY.foeR(kind);
    const a = 0.3 + i * 1.6;
    return mkFoe(c.x + Math.cos(a) * (lim - 0.5), c.y + Math.sin(a) * (lim - 0.5) / aspect, 1e9, { root: 1e9, kind });
  });
  const fake = mkFoe(20, 20, 1e9, { root: 1e9, fake: true });
  battle.foes = [...foes, fake];
  step(3);
  let maxDev = 0;
  for (let i = 0; i < foes.length; i++) {
    const e = foes[i], kind = kinds[i], lim = R0 + XY.foeR(kind);
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${kind} 坐标应有限`);
    const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
    assert.ok(d >= lim - 1e-6, `${kind} 稳定帧 ringDist ${d.toFixed(6)} 应 ≥ lim ${lim}−1e-6`);
    assert.ok(Math.abs(d - lim) <= 0.05, `${kind} 触圈怪 |ringDist−lim|=${Math.abs(d - lim).toFixed(4)} 应 ≤ 0.05`);
    maxDev = Math.max(maxDev, Math.abs(d - lim));
    assert.ok(e.x >= 3 - 1e-9 && e.x <= 97 + 1e-9 && e.y >= 3 - 1e-9 && e.y <= 97 + 1e-9, `${kind} 应在 [3,97] 内（${e.x},${e.y}）`);
  }
  const inf = XY.Field.info();
  assert.ok(Array.isArray(inf.foeRings), 'info().foeRings 应为数组');
  // §D 追加（仅新字段类型，不改既有断言）：刀轮碰撞字段写入后 foeRings 仍为布尔/有限值，fake 恒 false
  assert.ok(inf.foeRings.every(f => typeof f.contact === 'boolean' && typeof f.spark === 'boolean' &&
    f.fake === false && Number.isFinite(f.touch) && Number.isFinite(f.impactQ) &&
    Number.isFinite(f.preQ) && Number.isFinite(f.hitAlive) && Number.isFinite(f.whiteA) &&
    Number.isFinite(f.exitFade)), 'foeRings 新字段类型应严格（contact/spark/fake 布尔、其余有限值）');
  assert.equal(inf.foeRings.length, 4, `foeRings 应含 4 只（不含 fake），实际 ${inf.foeRings.length}`);
  assert.ok(!inf.foeRings.some(f => f.seq === fake.seq), 'foeRings 不应含 fake');
  const bySeq = new Map(inf.foeRings.map(f => [f.seq, f]));
  const Cx = inf.ring.x * W / 100, Cy = inf.ring.y * H / 100, Rpx = inf.ring.r * W / 100;
  for (let i = 0; i < foes.length; i++) {
    const e = foes[i], kind = kinds[i];
    const fr = bySeq.get(e.seq);
    assert.ok(fr, `${kind} 应出现在 foeRings（seq=${e.seq}）`);
    assert.ok(Math.abs(fr.r - XY.foeR(kind) * W / 100) <= 1e-9, `${kind} foeRings.r=${fr.r} 应 = foeR×W/100 = ${XY.foeR(kind) * W / 100}`);
    const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
    const dPx = Math.hypot(fr.x - Cx, fr.y - Cy);
    assert.ok(Math.abs(dPx - d * W / 100) <= 1e-6, `${kind} foeRings dPx=${dPx} 应 = ringDist×W/100 = ${d * W / 100}`);
    assert.ok(dPx >= Rpx + fr.r - 0.5, `${kind} 外切 dPx=${dPx.toFixed(3)} 应 ≥ Rpx+r=${(Rpx + fr.r).toFixed(3)}−0.5`);
    assert.ok(Math.abs(dPx - (Rpx + fr.r)) <= 0.25, `${kind} 贴圈 |dPx−(Rpx+r)|=${Math.abs(dPx - (Rpx + fr.r)).toFixed(3)} 应 ≤ 0.25px`);
  }
  console.log(`  贴圈：4 kind 稳定帧 max|ringDist−lim|=${maxDev.toFixed(5)}，foeRings=4（不含 fake），rpx/dPx 与 info.ring 一致（Rpx=${Rpx}）`);
}

/* ── 7) 分离 r_p+r_q 与确定性（AC-3） ── */
// 圈外不会保留定身，隔离移动速度以单独验证碰撞分离与缩圈。
function stationaryStep(n) {
  const kinds = [...new Set(battle.foes.map(e=>e.kind))];
  const speeds = kinds.map(k=>XY.BATTLE_FOES[k].speed);
  kinds.forEach(k=>XY.BATTLE_FOES[k].speed=0);
  try { step(n); } finally { kinds.forEach((k,i)=>XY.BATTLE_FOES[k].speed=speeds[i]); }
}
function testSeparate() {
  // (a) 双怪完全重合（d<1e-4）：2 轮后距离 = r_p+r_q = 7.2，方向由 seq 定向且两次运行同坐标
  const coincident = () => {
    setupNormal();
    const inf = XY.Field.info();
    const c = { x: inf.ring.x, y: inf.ring.y };
    const p = mkFoe(80, 88, 1e9, { root: 1e9 });
    const q = mkFoe(80, 88, 1e9, { root: 1e9 });
    battle.foes = [p, q];
    stationaryStep(2);
    return { p, q, c, aspect: battle.aspect };
  };
  const r1 = coincident();
  const asp = r1.aspect;
  const dO = Math.hypot(r1.p.x - r1.q.x, (r1.p.y - r1.q.y) * asp);
  assert.ok(Math.abs(dO - 7.2) <= 1e-6, `重合对 2 轮后距 ${dO.toFixed(6)} 应 = 7.2（±1e-6）`);
  const gDir = ((r1.p.seq * 5 + r1.q.seq) % 16) / 16 * Math.PI * 2;
  assert.ok(Math.abs((r1.p.x - r1.q.x) / dO - Math.cos(gDir)) <= 1e-6, '分离方向 cos 应由 (p.seq*5+q.seq)%16 定向');
  assert.ok(Math.abs(((r1.p.y - r1.q.y) * asp) / dO - Math.sin(gDir)) <= 1e-6, '分离方向 sin 应由 (p.seq*5+q.seq)%16 定向');
  const r2 = coincident();
  assert.ok(Math.abs(r1.p.x - r2.p.x) <= 1e-12 && Math.abs(r1.p.y - r2.p.y) <= 1e-12, '重合对两次运行 p 坐标应一致');
  assert.ok(Math.abs(r1.q.x - r2.q.x) <= 1e-12 && Math.abs(r1.q.y - r2.q.y) <= 1e-12, '重合对两次运行 q 坐标应一致');

  // (b) 近距 d=2（沿 x 轴）→ 外切到 ±3.6：67.4 / 74.6
  setupNormal();
  const pA = mkFoe(70, 80, 1e9, { root: 1e9 });
  const pB = mkFoe(72, 80, 1e9, { root: 1e9 });
  battle.foes = [pA, pB];
  stationaryStep(1);
  assert.ok(Math.abs(pA.x - 67.4) <= 1e-9 && Math.abs(pB.x - 74.6) <= 1e-9, `近距对 x 应分至 67.4/74.6（实际 ${pA.x}/${pB.x}）`);
  assert.ok(Math.abs(pA.y - 80) <= 1e-9 && Math.abs(pB.y - 80) <= 1e-9, '近距对 y 应不变');
  assert.ok(Math.abs(Math.hypot(pA.x - pB.x, (pA.y - pB.y) * battle.aspect) - 7.2) <= 1e-9, '近距对分后距应 = 7.2');

  // (c) 14 怪夹具（同 testJitter）300 帧，k≥60 全部配对 ≥ r_p+r_q−0.05（=7.15）
  setupNormal();
  const infC = XY.Field.info();
  const cC = { x: infC.ring.x, y: infC.ring.y };
  const aspectC = battle.aspect, limC = infC.ring.r + XY.foeR('normal');
  const foesC = [];
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 2 / 10;
    foesC.push(mkFoe(cC.x + Math.cos(a) * limC, cC.y + Math.sin(a) * limC / aspectC, 1e9));
  }
  for (let i = 0; i < 4; i++) {
    const dx = (i - 1.5) * 0.3;
    foesC.push(mkFoe(cC.x + dx, cC.y - Math.sqrt(limC * limC - dx * dx) / aspectC, 1e9));
  }
  battle.foes = foesC;
  assert.equal(battle.foes.length, 14, '应放置 14 只 normal 怪');
  for (let k = 1; k <= 300; k++) {
    step(1);
    if (k < 60) continue;
    for (let i = 0; i < foesC.length; i++) {
      const e = foesC[i];
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `第 ${k} 帧怪 ${i} 坐标应有限`);
      for (let j = i + 1; j < foesC.length; j++) {
        const f = foesC[j];
        const d = Math.hypot(e.x - f.x, (e.y - f.y) * aspectC);
        const lim = XY.foeR(e.kind) + XY.foeR(f.kind);
        notePair(d, `separate k=${k} (${i},${j})`);
        assert.ok(d >= lim - 0.05, `第 ${k} 帧配对 (${i},${j}) 距 ${d.toFixed(4)} 应 ≥ ${lim}−0.05=${(lim - 0.05).toFixed(2)}`);
      }
    }
  }

  // (d) flying / scroll 不被分离写入：重合对 1 步后坐标不变
  for (const exempt of ['flying', 'scroll']) {
    setupNormal();
    const fl = mkFoe(62, 75, 1e9, { root: 1e9, kind: exempt });
    const nm = mkFoe(62, 75, 1e9, { root: 1e9 });
    battle.foes = [fl, nm];
    stationaryStep(1);
    assert.ok(Math.abs(fl.x - 62) <= 1e-9 && Math.abs(fl.y - 75) <= 1e-9,
      `${exempt} 不应被分离写入：重合 1 步后 (${fl.x},${fl.y}) 应仍为 (62,75)`);
    assert.ok(Math.abs(nm.x - 62) <= 1e-9 && Math.abs(nm.y - 75) <= 1e-9,
      `${exempt} 豁免对中的 normal 也不应被分离推动（${nm.x},${nm.y}）`);
  }
  console.log(`  分离：重合对 2 轮 dist=${dO.toFixed(6)} 方向定向且两次一致；近距 d=2 → 67.4/74.6；14 怪 k≥60 最小配对 ${minStablePair.toFixed(4)} @${minPairAt}；flying/scroll 豁免`);
}

/* ── 8) 扩圈到期与 expandRate=0（AC-4） ── */
function testRampExpire() {
  setupNormal();
  const inf0 = XY.Field.info();
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect, lim0 = inf0.ring.r + XY.foeR('normal');
  // 贴圈（右侧 lim）与贴顶（上方 21.6/1.78≈12.13，恰为 21.6 环）各 1 只
  const f1 = mkFoe(c.x + lim0, c.y, 1e9, { root: 1e9 });
  const f2 = mkFoe(c.x, c.y - lim0 / aspect, 1e9, { root: 1e9 });
  battle.foes = [f1, f2];
  assert.ok(Math.abs(Math.hypot(f2.x - c.x, (f2.y - c.y) * aspect) - lim0) <= 1e-9, 'f2 初始应贴 21.6 环');
  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });
  step(10);
  const infA = XY.Field.info();
  assert.ok(Math.abs(infA.ring.r - 23.4) <= 1e-6, `坡道走满后 r 应 23.4（实际 ${infA.ring.r}）`);
  const limA = infA.ring.r + XY.foeR('normal');
  assert.ok(Math.abs(limA - 27.0) <= 1e-6, `甘露 lim 应 27.0（实际 ${limA}）`);
  for (const [name, e] of [['f1', f1], ['f2', f2]]) {
    const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
    assert.ok(d >= limA - 1e-6, `${name} 甘露后 ringDist ${d.toFixed(4)} 应 ≥ 27.0−1e-6`);
    assert.ok(Math.abs(d - limA) <= 0.05, `${name} 甘露后应贴 27.0 环（|d−lim|=${Math.abs(d - limA).toFixed(4)}）`);
  }
  const snap = [{ x: f1.x, y: f1.y }, { x: f2.x, y: f2.y }];
  let guard = 0;
  while (battle.t < battle.ring.rUntil && guard++ < 400) stationaryStep(1);
  assert.ok(guard < 400, `甘露应于 400 帧内到期（已 ${guard} 帧）`);
  stationaryStep(1);
  assert.equal(f1.root,0,'缩圈脱离后应立即解除定身');
  const infB = XY.Field.info();
  assert.ok(Math.abs(infB.ring.r - 18) <= 1e-9, `到期后 r 应回到 18（实际 ${infB.ring.r}）`);
  assert.equal(battle.ring.rAdd, 0, '到期后 rAdd 应清零');
  assert.equal(battle.ring.rFrom, 0, '到期后 rFrom 应清零');
  assert.equal(battle.ring.rDur, 0, '到期后 rDur 应清零');
  const limB = infB.ring.r + XY.foeR('normal');
  const d1b = Math.hypot(f1.x - c.x, (f1.y - c.y) * aspect);
  const d2b = Math.hypot(f2.x - c.x, (f2.y - c.y) * aspect);
  assert.ok(d1b >= limB - 1e-6 && d2b >= limB - 1e-6, `到期后两怪 ringDist 应 ≥ 新 lim ${limB}（${d1b},${d2b}）`);
  assert.ok(Math.abs(f1.x - snap[0].x) <= 1e-6 && Math.abs(f1.y - snap[0].y) <= 1e-6, '到期后 f1 不应被向内吸（坐标不变）');
  assert.ok(Math.abs(f2.x - snap[1].x) <= 1e-6 && Math.abs(f2.y - snap[1].y) <= 1e-6, '到期后 f2 不应被向内吸（坐标不变）');
  assert.ok(d1b >= limA - 1e-9, '到期后 f1 距离不应减小（缩圈不内吸）');

  // expandRate=0 → 无坡道，甘露首帧即 23.4
  const B = XY.BALANCE.ring, oldRate = B.expandRate;
  let firstR;
  try {
    B.expandRate = 0;
    setupNormal();
    const ix = XY.Field.info();
    const cx = ix.ring.x, cy = ix.ring.y, limX = ix.ring.r + XY.foeR('normal');
    battle.foes = [mkFoe(cx + limX, cy, 1e9, { root: 1e9 })];
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    assert.equal(battle.ring.rDur, 0, 'expandRate=0 时 rDur 应为 0');
    step(1);
    firstR = XY.Field.info().ring.r;
    assert.ok(Math.abs(firstR - 23.4) <= 1e-6, `expandRate=0 甘露首帧 r 应即 23.4（实际 ${firstR}）`);
  } finally {
    B.expandRate = oldRate;
  }
  console.log(`  坡道到期：甘露后 f1/f2 d=${d1b.toFixed(4)}/${d2b.toFixed(4)} → 到期 r=${infB.ring.r}（±1e-9）且不回吸；expandRate=0 首帧 r=${firstR.toFixed(4)}`);
}

/* ── 9) 短画布允许出画 场景 A/B/C（AC-5） ── */
function testShortCanvas() {
  const oldW = node.clientWidth, oldH = node.clientHeight;
  try {
    // 场景 A：360×190（a=190/360≈0.527778）——v0.4.37 随行战场后 settle 不再夹到画布 [3,97]，
    //   而是夹到世界带 [worldMin+3, worldMax-3]=[-47,147]；短画布下触圈怪可合法出画但必须严格贴环。
    //   8 怪初始半径 21（贴初始 lim=21.6）全触圈 → 甘露后 lim=27.0 → 纵向 27/0.5278≈51.16 ⇒ y=52−51.16≈0.84 出画。
    node.clientWidth = 360; node.clientHeight = 190;
    setupNormal();
    const aspA = 190 / 360;
    assert.ok(Math.abs(battle.aspect - aspA) <= 1e-12, `场景A aspect 应 190/360（实际 ${battle.aspect}）`);
    const infA0 = XY.Field.info();
    assert.equal(infA0.view.w, 360, '场景A view.w 应 360');
    assert.equal(infA0.view.h, 190, '场景A view.h 应 190');
    const cA = { x: infA0.ring.x, y: infA0.ring.y };
    assert.ok(Math.abs(cA.x - 46) <= 1e-9 && Math.abs(cA.y - 52) <= 1e-9, `场景A 圆心应 (46,52)（实际 ${cA.x},${cA.y}）`);
    assert.equal(infA0.ring.r, 18, '场景A 初始半径应 18（r0 胜出）');
    const angsA = [15, 60, 105, 150, 195, 240, 285, 330].map(a => a * Math.PI / 180);
    const limA0 = infA0.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limA0 - 21.6) <= 1e-12, `场景A 初始 lim 应 21.6（实际 ${limA0}）`);
    const foesA = angsA.map(a => mkFoe(cA.x + Math.cos(a) * 21, cA.y + Math.sin(a) * 21 / aspA, 1e9, { root: 1e9 }));
    for (const e of foesA) assert.ok(e.x >= 3 && e.x <= 97 && e.y >= 3 && e.y <= 97, `场景A 初始怪应在 [3,97]（${e.x},${e.y}）`);
    battle.foes = foesA;
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    step(12);
    const infA = XY.Field.info();
    assert.ok(Math.abs(infA.ring.r - 23.4) <= 1e-6, `场景A 甘露后 r 应 23.4（实际 ${infA.ring.r}）`);
    const limA = infA.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limA - 27.0) <= 1e-6, `场景A lim 应 27.0（实际 ${limA}）`);
    const outA = [];                                   // 合法出画（超出可视 [3,97]）但仍在世界带内
    for (const e of foesA) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), '场景A 怪坐标应有限');
      assert.ok(e.x >= -47 - 1e-9 && e.x <= 147 + 1e-9, `场景A x=${e.x} 出世界带 [-47,147]`);
      assert.ok(e.y >= -47 - 1e-9 && e.y <= 147 + 1e-9, `场景A y=${e.y} 出世界带 [-47,147]`);
      const d = Math.hypot(e.x - cA.x, (e.y - cA.y) * aspA);
      assert.ok(d >= limA - 1e-6, `场景A ringDist ${d.toFixed(4)} 应 ≥ 27.0−1e-6`);
      assert.ok(Math.abs(d - limA) <= 1e-6, `场景A 触圈怪应严格贴 27.0 环（|d−lim|=${Math.abs(d - limA).toExponential(2)}）`);
      if (e.y < 3 - 1e-9 || e.y > 97 + 1e-9 || e.x < 3 - 1e-9 || e.x > 97 + 1e-9) outA.push(e);
    }
    assert.ok(outA.length >= 1, `场景A 短画布（360×190）应有 ≥1 只合法出画（实际 ${outA.length}）`);

    // 场景 B：390×372（a=372/390≈0.953846），boss lim=24（18+6）+ 3 normal lim=21.6（18+3.6）
    node.clientWidth = 390; node.clientHeight = 372;
    setupNormal();
    const aspB = 372 / 390;
    assert.ok(Math.abs(battle.aspect - aspB) <= 1e-12, `场景B aspect 应 372/390（实际 ${battle.aspect}）`);
    const infB0 = XY.Field.info();
    assert.equal(infB0.view.w, 390, '场景B view.w 应 390');
    assert.equal(infB0.view.h, 372, '场景B view.h 应 372');
    const cB = { x: infB0.ring.x, y: infB0.ring.y };
    const limBoss = infB0.ring.r + XY.foeR('boss');
    const limNorm = infB0.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limBoss - 24) <= 1e-12, `场景B boss lim 应 24（实际 ${limBoss}）`);
    assert.ok(Math.abs(limNorm - 21.6) <= 1e-12, `场景B normal lim 应 21.6（实际 ${limNorm}）`);
    const foesB = [
      mkFoe(cB.x + limBoss - 1, cB.y, 1e9, { root: 1e9, kind: 'boss' }),
      mkFoe(cB.x - (limNorm - 1), cB.y, 1e9, { root: 1e9 }),
      mkFoe(cB.x, cB.y + (limNorm - 1) / aspB, 1e9, { root: 1e9 }),
      mkFoe(cB.x, cB.y - (limNorm - 1) / aspB, 1e9, { root: 1e9 }),
    ];
    battle.foes = foesB;
    step(3);
    for (let i = 0; i < foesB.length; i++) {
      const e = foesB[i];
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `场景B 怪 ${i} 坐标应有限`);
      assert.ok(e.x >= 3 - 1e-9 && e.x <= 97 + 1e-9, `场景B 怪 ${i} x=${e.x} 出画`);
      assert.ok(e.y >= 3 - 1e-9 && e.y <= 97 + 1e-9, `场景B 怪 ${i} y=${e.y} 出画`);
      const lim = infB0.ring.r + XY.foeR(e.kind);
      const d = Math.hypot(e.x - cB.x, (e.y - cB.y) * aspB);
      assert.ok(d >= lim - 1e-6, `场景B 怪 ${i} ringDist ${d.toFixed(4)} 应 ≥ lim ${lim}−1e-6`);
      assert.ok(Math.abs(d - lim) <= 0.05, `场景B 怪 ${i} 应贴 lim ${lim}（|d−lim|=${Math.abs(d - lim).toFixed(4)}）`);
    }

    // 场景 C：360×160（a=160/360≈0.444444），圆心合成 (90,10)（英雄 dashUntil=1e9 钉住）+ normal (90,2)
    //   → 触圈后纵向需 27/a≈60.75 才够环，超出世界带下限 −47 ⇒ 走「墙优先」写回：y=−47、x=90+√(lim²−((−47−10)a)²)≈99.34
    //   （r0 18 时代同场景 lim=34.8 用 360×247 即可撞墙；缩圈后把画布压到 360×160 保住墙优先分支覆盖）
    node.clientWidth = 360; node.clientHeight = 160;
    const aspC = 160 / 360;
    const runCorner = () => {
      setupNormal();
      for (const h of battle.team) { h.x = 90; h.y = 10; h.dashUntil = 1e9; }
      const cf = mkFoe(90, 2, 1e9, { root: 1e9 });
      battle.foes = [cf];
      press({ do: 'select', id: 'tang' });
      press({ do: 'skill', id: '0' });
      step(12);
      return cf;
    };
    const cf1 = runCorner();
    const infC = XY.Field.info();
    assert.ok(Math.abs(battle.aspect - aspC) <= 1e-12, `场景C aspect 应 160/360（实际 ${battle.aspect}）`);
    assert.ok(Math.abs(infC.ring.x - 90) <= 1e-9 && Math.abs(infC.ring.y - 10) <= 1e-9, `场景C 圆心应 (90,10)（实际 ${infC.ring.x},${infC.ring.y}）`);
    assert.ok(Math.abs(infC.ring.r - 23.4) <= 1e-6, `场景C 甘露后 r 应 23.4（实际 ${infC.ring.r}）`);
    const limC = infC.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limC - 27.0) <= 1e-6, `场景C lim 应 27.0（实际 ${limC}）`);
    assert.ok(Number.isFinite(cf1.x) && Number.isFinite(cf1.y), '场景C 怪坐标应有限（无 NaN）');
    assert.ok(cf1.y < 3, `场景C 怪应被写到 y<3（实际 y=${cf1.y}）`);
    assert.ok(Math.abs(cf1.y - (-47)) <= 1e-6, `场景C 纵向应贴世界下墙 −47（实际 ${cf1.y}）`);
    const expX = 90 + Math.sqrt(Math.max(0, limC * limC - Math.pow((-47 - 10) * aspC, 2)));
    assert.ok(Math.abs(cf1.x - expX) <= 1e-6, `场景C x=${cf1.x} 应≈90+√(lim²−((−47−10)a)²)=${expX.toFixed(4)}（墙优先，不二次 clamp）`);
    const dC1 = Math.hypot(cf1.x - 90, (cf1.y - 10) * aspC);
    assert.ok(Math.abs(dC1 - limC) <= 1e-6, `场景C ringDist ${dC1.toFixed(6)} 应严格贴 27.0 环（墙优先后仍在环上）`);
    const snapC = { x: cf1.x, y: cf1.y };
    step(1);
    assert.ok(Math.abs(cf1.x - snapC.x) <= 1e-6 && Math.abs(cf1.y - snapC.y) <= 1e-6,
      `场景C 下一帧应为固定点（${snapC.x},${snapC.y} → ${cf1.x},${cf1.y}）`);
    const cf2 = runCorner();
    assert.ok(Math.abs(cf2.x - snapC.x) <= 1e-12 && Math.abs(cf2.y - snapC.y) <= 1e-12,
      `场景C 两次运行应同坐标（${snapC.x},${snapC.y} vs ${cf2.x},${cf2.y}）`);

    // d≈0：两次运行同坐标（seq 定向），全程有限；d=lim 不变量成立
    const runZero = () => {
      setupNormal();
      for (const h of battle.team) { h.x = 90; h.y = 10; h.dashUntil = 1e9; }
      const z = mkFoe(90, 10, 1e9, { root: 1e9 });
      battle.foes = [z];
      step(2);
      return { x: z.x, y: z.y };
    };
    const z1 = runZero(), z2 = runZero();
    for (const [n, z] of [['z1', z1], ['z2', z2]]) {
      assert.ok(Number.isFinite(z.x) && Number.isFinite(z.y), `d≈0 ${n} 坐标应有限（无 NaN）`);
      const dz = Math.hypot(z.x - 90, (z.y - 10) * aspC);
      assert.ok(dz >= 21.6 - 1e-6, `d≈0 ${n} ringDist ${dz} 应 ≥ 21.6−1e-6（未扩圈 lim=18+3.6）`);
      assert.ok(Math.abs(dz - 21.6) <= 1e-6, `d≈0 ${n} 应被推到 21.6 环上（dz=${dz}）`);
    }
    assert.ok(Math.abs(z1.x - z2.x) <= 1e-12 && Math.abs(z1.y - z2.y) <= 1e-12,
      `d≈0 两次运行应同坐标（${z1.x},${z1.y} vs ${z2.x},${z2.y}）`);
    console.log(`  短画布：A 360×190 8 怪 ${outA.length} 只合法出画、其余贴边（|d−27.0|≤1e-6）；B 390×372 boss+3 normal 0 出画贴 lim；C 360×160 墙优先 → (${snapC.x.toFixed(2)},${snapC.y.toFixed(2)}) 固定点且两次一致；d≈0 → (${z1.x.toFixed(2)},${z1.y.toFixed(2)}) 两次一致`);
  } finally {
    node.clientWidth = oldW;
    node.clientHeight = oldH;
  }
}

/* ── 10) 隔圈攻 1.6s 节拍与 wasTouch 吸附（AC-6） ── */
function testCadence() {
  setupNormal();
  const inf0 = XY.Field.info();
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const lim = inf0.ring.r + XY.foeR('normal');
  for (const h of battle.team) { h.max = 1e9; h.hp = 1e9; }
  const foe = mkFoe(c.x + lim, c.y, 1e9, { root: 1e9, next: 0 });
  battle.foes = [foe];
  let prevNext = foe.next;
  const hits = [];
  for (let f = 1; f <= 180; f++) {
    step(1);
    if (foe.next !== prevNext) {
      hits.push(battle.t);
      if (hits.length === 1) assert.ok(battle.team.some(h=>h.hp<h.max), '巡山小妖首次触圈攻击应实际扣血');
      assert.ok(Math.abs(foe.next - (battle.t + 1.6)) <= 1e-9, `第 ${f} 帧隔圈攻应设 next=t+1.6（next=${foe.next}, t=${battle.t}）`);
      prevNext = foe.next;
    }
  }
  assert.ok(hits.length >= 2, `180 帧应至少隔圈攻 2 次（实际 ${hits.length}：${hits.map(x => x.toFixed(4))}）`);
  let maxGapDev = 0;
  for (let i = 1; i < hits.length; i++) {
    const gap = hits[i] - hits[i - 1];
    maxGapDev = Math.max(maxGapDev, Math.abs(gap - 1.6));
    assert.ok(gap >= 1.55 && gap <= 1.65, `隔圈攻间隔 ${gap.toFixed(4)} 应 ∈[1.55, 1.65]`);
  }
  // wasTouch 吸附：2 只同点 normal 被分离推离后由 settle 拉回 lim
  setupNormal();
  const inf2 = XY.Field.info();
  const c2 = { x: inf2.ring.x, y: inf2.ring.y };
  const lim2 = inf2.ring.r + XY.foeR('normal'), asp2 = battle.aspect;
  const p1 = mkFoe(c2.x + lim2, c2.y, 1e9, { root: 1e9 });
  const p2 = mkFoe(c2.x + lim2, c2.y, 1e9, { root: 1e9 });
  battle.foes = [p1, p2];
  step(2);
  for (const [name, e] of [['p1', p1], ['p2', p2]]) {
    const d = Math.hypot(e.x - c2.x, (e.y - c2.y) * asp2);
    assert.ok(Math.abs(d - lim2) <= 1e-6, `wasTouch 吸附 ${name} 应回到 lim（|d−lim|=${Math.abs(d - lim2).toExponential(2)}）`);
  }
  const pairD = Math.hypot(p1.x - p2.x, (p1.y - p2.y) * asp2);
  assert.ok(pairD >= 7.15, `wasTouch 吸附后配对距 ${pairD.toFixed(4)} 应 ≥ 7.15`);
  console.log(`  节拍：隔圈攻 ${hits.length} 次 t=${hits.map(x => x.toFixed(4)).join('/')}（首间隔 ${(hits[1] - hits[0]).toFixed(4)}s，偏差 max ${maxGapDev.toFixed(4)}）；wasTouch 吸附 d=lim，配对距 ${pairD.toFixed(4)}`);
}

/* ── 11) 容量 18/23/26 与 100 怪压力（AC-8） ── */
function testCapacity() {
  const B = XY.BALANCE.ring;
  assert.equal(B.r0, 18, 'BALANCE.ring.r0 应 18（v0.4.37 设局缩圈，与 wiki/Frontend.md 屏宽 18% 一致）');
  assert.equal(B.rmax, 27, 'BALANCE.ring.rmax 应 27（=r0×150%，扩圈上限 27%）');
  assert.equal(B.pad, 4, 'BALANCE.ring.pad 应 4');
  const capOf = (R, r) => Math.floor(Math.PI / Math.asin(r / (R + r)) + 1e-9);
  const rN = XY.foeR('normal');
  assert.ok(Math.abs(rN - 3.6) <= 1e-12, `XY.foeR('normal') 应 3.6（实际 ${rN}）`);
  assert.equal(capOf(18, rN), 18, 'R=18（基准 r0）容量应 18');
  assert.equal(capOf(23.4, rN), 23, 'R=23.4（甘露 18+5.4）容量应 23');
  assert.equal(capOf(27, rN), 26, 'R=27（rmax）容量应 26');
  const pairs = [
    ['normal', 'normal', 7.2], ['normal', 'elite', 8.64], ['normal', 'boss', 9.6],
    ['elite', 'elite', 10.08], ['elite', 'boss', 11.04], ['boss', 'boss', 12.0],
  ];
  for (const [a, b, lim] of pairs) {
    assert.ok(Math.abs(XY.foeR(a) + XY.foeR(b) - lim) <= 1e-12, `${a}+${b} lim 应 ${lim}（实际 ${XY.foeR(a) + XY.foeR(b)}）`);
  }
  assert.ok(Number.isFinite(minStablePair), '应已从 14 怪稳定帧记录 minStablePair');
  assert.ok(minStablePair >= 7.15, `normal 稳定帧最小配对 ${minStablePair.toFixed(4)} @${minPairAt} 应 ≥ 7.15`);

  // 100 怪×60 帧压力：不变量 ringDist ≥ lim−1e-6、无 NaN/Infinity、耗时 ≤ 2s
  setupNormal();
  const inf = XY.Field.info();
  const c = { x: inf.ring.x, y: inf.ring.y };
  const aspect = battle.aspect, lim = inf.ring.r + rN;
  let sd = 987654321;
  const rnd = () => (sd = (sd * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const mobs = [];
  for (let i = 0; i < 100; i++) {
    const a = rnd() * Math.PI * 2, rad = lim + rnd() * 20;
    mobs.push(mkFoe(c.x + Math.cos(a) * rad, c.y + Math.sin(a) * rad / aspect, 1e9, { root: 1e9 }));
  }
  battle.foes = mobs;
  const t0 = process.hrtime.bigint();
  for (let k = 1; k <= 60; k++) {
    step(1);
    for (const e of mobs) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `压力第 ${k} 帧怪坐标应有限（无 NaN/Infinity）`);
      const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
      assert.ok(d >= lim - 1e-6, `压力第 ${k} 帧 ringDist ${d.toFixed(4)} 应 ≥ ${lim}−1e-6`);
    }
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms <= 2000, `100 怪×60 帧耗时 ${ms.toFixed(1)}ms 应 ≤ 2000ms`);
  console.log(`  容量：cap(18/23.4/27)=18/23/26；normal 稳定帧最小配对 ${minStablePair.toFixed(4)}（≥7.15）；100 怪×60 帧 ${ms.toFixed(1)}ms，全部 ringDist≥lim−1e-6 且有限`);
}

/* ── 12) 怪物视觉居中于自身碰撞圆（FOE_D_K=1.8）与 foeViews 契约（AC-1/AC-2/AC-4/AC-5） ── */
function testVisualViews() {
  const K2D = { normal:.44, armor:.44, resist:.44, hexer:.44, breaker:.44, assassin:.47, bone:.47, ranged:.42, flying:.52, elite:.52, boss:.52, healer:.54, summoner:.54, tang:.54, wukong:.51, bajie:.57, sha:.59, scroll:.40 };
  const K_UNKNOWN = 0.71, FOE_D_K = 1.8;
  const sizeOf = (W, H) => Math.min(W * .207, H * .154, 127);
  const scaleOf = count => Math.min(.76, 3.8 / Math.sqrt(count));
  // 与 field.js place() 同口径：d = min(size*factor, FOE_D_K*rpx)（非友军非 scroll），rpx = foeR(u.kind)*W/100
  const geomOf = (inf, count, uKind, rawKind, copies) => {
    const W = inf.view.w, H = inf.view.h, size = sizeOf(W, H), scale = scaleOf(count);
    const factor = copies || rawKind === 'boss' ? 1.32 : rawKind === 'elite' ? scale * 1.4 : rawKind === 'scroll' ? 1 : scale;
    const rpx = XY.foeR(uKind) * W / 100;
    return { W, H, size, scale, factor, rpx, d: uKind === 'scroll' ? size * factor : Math.min(size * factor, FOE_D_K * rpx) };
  };
  // 桩画布无 getBoundingClientRect（Field.pick 需要）：临时包装 createElement 补动态 rect（读 node 当前尺寸），finally 恢复。
  const realCreate = document.createElement;
  document.createElement = (...args) => {
    const c = realCreate(...args);
    if (c && typeof c.getBoundingClientRect !== 'function') {
      c.getBoundingClientRect = () => ({ left: 0, top: 0, right: node.clientWidth, bottom: node.clientHeight, width: node.clientWidth, height: node.clientHeight });
    }
    return c;
  };
  try {
    const checkViews = (inf, label) => {
      assert.ok(Array.isArray(inf.foeViews), `${label} foeViews 应为数组`);
      for (const v of inf.foeViews) {
        assert.deepEqual(Object.keys(v).sort(), ['fake', 'kind', 'r', 'seq', 'x', 'y'], `${label} foeViews 项字段应为 {seq,kind,fake,x,y,r}`);
        assert.ok(Number.isInteger(v.seq) && typeof v.kind === 'string' && typeof v.fake === 'boolean', `${label} foeViews seq/kind/fake 类型应正确`);
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.r) && v.r > 0, `${label} foeViews x/y/r 应有限且 r>0`);
      }
    };
    // 新口径：视觉居中于自身碰撞圆 + 随自身 rpx 缩放：
    //  v.x === foeRings.x（容差 ≤1px）；非飞行 |v.y−gy| ≤ 0.03*d；飞行 (gy−v.y)/d ∈ [0.11,0.21]；
    //  v.r ∈ [(K2D+0.15)*d, 0.9*d] 且 v.r ≤ 1.62*rpx（r2d=max((k+.15)d, shadowR)，由 d≤1.8*rpx 推得 shadowR≤0.82d）
    const checkCentered = (inf, e, v, label, opts) => {
      const g = geomOf(inf, opts.count, opts.uKind, opts.rawKind, !!opts.copies);
      const k = Object.prototype.hasOwnProperty.call(K2D, opts.rawKind) ? K2D[opts.rawKind] : K_UNKNOWN;
      const gx = e.x * g.W / 100, gy = e.y * g.H / 100;
      if (opts.fr) assert.ok(Math.abs(v.x - opts.fr.x) <= 1, `${label} |v.x−foeRings.x|=${Math.abs(v.x - opts.fr.x)} 应 ≤ 1px`);
      assert.ok(Math.abs(v.x - gx) <= 1e-9, `${label} 视觉中心 x=${v.x} 应等于自身碰撞圆心 gx=${gx}`);
      if (opts.flying) {
        const lift = (gy - v.y) / g.d;
        assert.ok(lift >= 0.11 - 1e-9 && lift <= 0.21 + 1e-9, `${label} 飞行 (gy−v.y)/d=${lift} 应 ∈ [0.11,0.21]`);
      } else {
        assert.ok(Math.abs(v.y - gy) <= 0.03 * g.d + 1e-9, `${label} 非飞行 |v.y−gy|=${Math.abs(v.y - gy)} 应 ≤ 0.03*d=${0.03 * g.d}`);
      }
      assert.ok(v.r >= (k + 0.15) * g.d - 1e-9, `${label} r=${v.r} 应 ≥ (K2D+0.15)*d=${(k + 0.15) * g.d}`);
      assert.ok(v.r <= 0.9 * g.d + 1e-9, `${label} r=${v.r} 应 ≤ 0.9*d=${0.9 * g.d}`);
      assert.ok(v.r <= 1.62 * g.rpx + 1e-9, `${label} r=${v.r} 应 ≤ 1.62*rpx=${1.62 * g.rpx}`);
      return g;
    };
    const kinds = ['normal', 'elite', 'boss', 'flying'];

    // ①②③ schema/覆盖 + 居中 + r 表：4 kind 贴圈 + fake + clone(portrait tang) + 未知 rawKind(portrait dragon) + scroll(圈心)
    setupNormal();
    const inf0 = XY.Field.info();
    const c0 = { x: inf0.ring.x, y: inf0.ring.y };
    const asp0 = battle.aspect, R0 = inf0.ring.r, W0 = inf0.view.w, H0 = inf0.view.h;
    const foes = kinds.map((kind, i) => {
      const lim = R0 + XY.foeR(kind), a = 0.3 + i * 1.6;
      return mkFoe(c0.x + Math.cos(a) * (lim - 0.5), c0.y + Math.sin(a) * (lim - 0.5) / asp0, 1e9, { root: 1e9, kind });
    });
    const kFake = mkFoe(20, 20, 1e9, { root: 1e9, fake: true });
    const kClone = mkFoe(c0.x + R0 + XY.foeR('normal') - 0.5, c0.y, 1e9, { root: 1e9, kind: 'normal', portrait: 'tang' });
    const kUnknown = mkFoe(c0.x, c0.y - (R0 + XY.foeR('normal') - 0.5) / asp0, 1e9, { root: 1e9, kind: 'normal', portrait: 'dragon' });
    const kScroll = mkFoe(c0.x, c0.y, 1e9, { root: 1e9, kind: 'scroll' });
    battle.foes = [...foes, kFake, kClone, kUnknown, kScroll];
    step(3);
    const inf = XY.Field.info();
    checkViews(inf, '主场景');
    assert.equal(inf.foeViews.length, 7, `主场景 foeViews 应 7 项（scroll 不入），实际 ${inf.foeViews.length}`);
    assert.equal(inf.foeRings.length, 7, `主场景 foeRings 应 7 项（含 scroll、不含 fake），实际 ${inf.foeRings.length}`);
    const cnt = battle.foes.length; // 11 只：scale = min(.76, 3.8/√11) = .76
    const vBy = new Map(inf.foeViews.map(v => [v.seq, v]));
    const rBy = new Map(inf.foeRings.map(f => [f.seq, f]));
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i], v = vBy.get(e.seq);
      assert.ok(v, `${kinds[i]} 应入 foeViews（seq=${e.seq}）`);
      assert.equal(v.kind, kinds[i], `${kinds[i]} foeViews.kind 应为 ${kinds[i]}`);
      assert.equal(v.fake, false, `${kinds[i]} foeViews.fake 应为 false`);
    }
    const rSpecs = [
      [foes[0], 'normal', 'normal', false, 'normal'],
      [foes[1], 'elite', 'elite', false, 'elite'],
      [foes[2], 'boss', 'boss', false, 'boss'],
      [foes[3], 'flying', 'flying', true, 'flying'],
      [kClone, 'normal', 'tang', false, 'clone'],
      [kUnknown, 'normal', 'dragon', false, 'unknown'],
    ];
    let maxRpxRatio = 0;
    for (const [e, uKind, rawKind, flying, name] of rSpecs) {
      const v = vBy.get(e.seq), fr = rBy.get(e.seq);
      assert.ok(v, `${name} 应入 foeViews（seq=${e.seq}）`);
      assert.ok(fr, `${name} 应在 foeRings（seq=${e.seq}）`);
      const gv = checkCentered(inf, e, v, name, { count: cnt, uKind, rawKind, flying, fr });
      maxRpxRatio = Math.max(maxRpxRatio, v.r / gv.rpx);
    }
    // d 随 kind 递增且受 FOE_D_K*rpx 封顶（本场景 size*factor > 1.8*rpx，三种均恰等于 1.8*rpx）
    const gN = geomOf(inf, cnt, 'normal', 'normal'), gE = geomOf(inf, cnt, 'elite', 'elite'), gB = geomOf(inf, cnt, 'boss', 'boss');
    assert.ok(gN.d < gE.d && gE.d < gB.d, `d 应随 kind 递增：normal ${gN.d} < elite ${gE.d} < boss ${gB.d}`);
    for (const [name, g] of [['normal', gN], ['elite', gE], ['boss', gB]]) {
      assert.ok(g.d <= FOE_D_K * g.rpx + 1e-9, `${name} d=${g.d} 应 ≤ 1.8*rpx=${FOE_D_K * g.rpx}`);
      assert.ok(Math.abs(g.d - FOE_D_K * g.rpx) <= 1e-9, `${name} d=${g.d} 应恰为 1.8*rpx=${FOE_D_K * g.rpx}（size*factor 更大）`);
    }
    const vFake = vBy.get(kFake.seq);
    assert.ok(vFake, 'fake 应入 foeViews');
    assert.equal(vFake.kind, 'normal', 'fake foeViews.kind 应为 normal');
    assert.equal(vFake.fake, true, 'fake foeViews.fake 应为 true');
    assert.ok(!rBy.has(kFake.seq), 'foeRings 不应含 fake');
    const gFake = geomOf(inf, cnt, 'normal', 'normal');
    assert.ok(Math.abs(vFake.x - 20 * W0 / 100) <= 1, `fake 视觉中心 x=${vFake.x} 应≈${20 * W0 / 100}`);
    assert.ok(Math.abs(vFake.y - 20 * H0 / 100) <= 0.03 * gFake.d + 1e-9, `fake |v.y−gy|=${Math.abs(vFake.y - 20 * H0 / 100)} 应 ≤ 0.03*d=${0.03 * gFake.d}`);
    assert.ok(vFake.r >= (K2D.normal + 0.15) * gFake.d - 1e-9 && vFake.r <= 0.9 * gFake.d + 1e-9 && vFake.r <= 1.62 * gFake.rpx + 1e-9, `fake r=${vFake.r} 应 ∈ [0.59d,0.9d] 且 ≤1.62*rpx=${1.62 * gFake.rpx}`);
    const vClone = vBy.get(kClone.seq);
    assert.ok(vClone, 'clone 应入 foeViews');
    assert.equal(vClone.kind, 'tang', 'clone（portrait:tang）foeViews.kind 应为 tang');
    assert.equal(vClone.fake, false, 'clone foeViews.fake 应为 false');
    const vUnknown = vBy.get(kUnknown.seq);
    assert.ok(vUnknown, '未知 rawKind 应入 foeViews');
    assert.equal(vUnknown.kind, 'normal', '未知 rawKind foeViews.kind 应回退 normal');
    assert.equal(vUnknown.fake, false, '未知 rawKind foeViews.fake 应为 false');
    assert.ok(vUnknown.r >= 0.86 * gN.d - 1e-9, `未知 rawKind r=${vUnknown.r} 应 ≥ (K_UNKNOWN+0.15)*d=${0.86 * gN.d}`);
    assert.ok(!vBy.has(kScroll.seq), 'scroll 不应入 foeViews');
    assert.ok(rBy.has(kScroll.seq), 'foeRings 应仍含 scroll');

    // ① bone：临时 battle.copies=true → rawKind=bone（K2D.bone 0.47、factor 1.32），用完恢复
    //   生产前置：copies 仅由 stage 7 幻身开启，那时 bossWave 已置 s.main=s.foes[0]（battle.js:274），
    //   field.js:1411 的 `copy?s.main.name` 取的是本体名 ⇒ 夹具同样需补 s.main，不能留 null。
    setupNormal();
    const hadCopies = Object.prototype.hasOwnProperty.call(battle, 'copies');
    const oldCopies = battle.copies;
    const oldMain = battle.main;
    let boneView, boneGeom;
    try {
      battle.copies = true;
      const infB0 = XY.Field.info();
      const cB = { x: infB0.ring.x, y: infB0.ring.y };
      const limB = infB0.ring.r + XY.foeR('normal');
      const bone = mkFoe(cB.x + limB - 0.5, cB.y, 1e9, { root: 1e9, kind: 'normal' });
      battle.foes = [bone];
      battle.main = bone;                                   // 幻身本体（与生产 s.main=s.foes[0] 同构）
      XY.Field.draw(battle);
      const infB = XY.Field.info();
      checkViews(infB, 'bone 场景');
      assert.equal(infB.foeViews.length, 1, `bone 场景 foeViews 应 1 项，实际 ${infB.foeViews.length}`);
      assert.equal(infB.foeRings.length, 1, `bone 场景 foeRings 应 1 项，实际 ${infB.foeRings.length}`);
      boneView = infB.foeViews[0];
      assert.equal(boneView.seq, bone.seq, 'bone foeViews.seq 应一致');
      assert.equal(boneView.kind, 'bone', 'copies 时 foeViews.kind 应为 bone');
      assert.equal(boneView.fake, false, 'bone foeViews.fake 应为 false');
      const frB = infB.foeRings[0];
      assert.equal(frB.seq, bone.seq, 'bone foeRings.seq 应一致');
      boneGeom = checkCentered(infB, bone, boneView, 'bone', { count: 1, uKind: 'normal', rawKind: 'bone', copies: true, fr: frB });
      assert.ok(boneGeom.d <= FOE_D_K * boneGeom.rpx + 1e-9, `bone d=${boneGeom.d} 应 ≤ 1.8*rpx=${FOE_D_K * boneGeom.rpx}`);
      assert.ok(Math.abs(boneGeom.d - FOE_D_K * boneGeom.rpx) <= 1e-9, `bone d=${boneGeom.d} 应恰为 1.8*rpx=${FOE_D_K * boneGeom.rpx}（factor=1.32 的 size*factor 更大）`);
    } finally {
      battle.main = oldMain;
      if (hadCopies) battle.copies = oldCopies; else delete battle.copies;
    }

    // ④ scroll：不入 foeViews、不 push（圈心拾取命中 scroll，圆环外探针不再命中）
    setupNormal();
    const infS0 = XY.Field.info();
    const cS = { x: infS0.ring.x, y: infS0.ring.y };
    const kScroll2 = mkFoe(cS.x, cS.y, 1e9, { root: 1e9, kind: 'scroll' });
    battle.foes = [kScroll2];
    XY.Field.draw(battle);
    const infS = XY.Field.info();
    checkViews(infS, 'scroll 场景');
    assert.equal(infS.foeViews.length, 0, `scroll 场景 foeViews 应为空，实际 ${infS.foeViews.length}`);
    assert.equal(infS.foeRings.length, 1, 'scroll 场景 foeRings 应含 scroll（1 项）');
    const sr = infS.foeRings[0];
    const gS = { W: infS.view.w, H: infS.view.h, Cx: cS.x * infS.view.w / 100, Cy: cS.y * infS.view.h / 100, Rpx: XY.foeR('scroll') * infS.view.w / 100 };
    assert.equal(sr.seq, kScroll2.seq, 'foeRings 项应为 scroll');
    assert.ok(Math.abs(sr.r - gS.Rpx) <= 1e-9, `scroll foeRings.r=${sr.r} 应 = foeR×W/100 = ${gS.Rpx}`);
    assert.ok(Math.abs(sr.x - gS.Cx) <= 1e-9 && Math.abs(sr.y - gS.Cy) <= 1e-9, `scroll 不应被 push（foeRings 应位于圈心 ${gS.Cx},${gS.Cy}，实际 ${sr.x},${sr.y}）`);
    assert.equal(XY.Field.pick({ clientX: gS.Cx, clientY: gS.Cy }, battle), kScroll2, '圈心拾取应命中 scroll');
    // scroll 无视觉外推/不 push：d0=size（factor=1）；探针从自身碰撞圆 rpx 之外起全部不命中
    const dS = Math.min(gS.W * .207, gS.H * .154, 127);
    let probes = 0;
    for (let k = 0; k < 32; k++) {
      for (const f of [0.55, 0.65, 0.75, 0.86]) {
        const rad = gS.Rpx + f * dS, a = k * Math.PI * 2 / 32;
        const px = gS.Cx + Math.cos(a) * rad, py = gS.Cy + Math.sin(a) * rad;
        const hit = XY.Field.pick({ clientX: px, clientY: py }, battle);
        probes++;
        assert.notEqual(hit, kScroll2, `scroll 外廓探针 k=${k} f=${f} 不应命中未 push 的 scroll`);
      }
    }

    // ⑤ 短画布 390×372（finally 恢复 400×712）：有限/无 NaN/gap≥−0.5，不断言在画布内
    const oldW = node.clientWidth, oldH = node.clientHeight;
    let shortStat;
    try {
      node.clientWidth = 390; node.clientHeight = 372;
      setupNormal();
      const infC0 = XY.Field.info();
      const cC = { x: infC0.ring.x, y: infC0.ring.y };
      const aspC = battle.aspect, R0C = infC0.ring.r;
      const foesC = kinds.map((kind, i) => {
        const lim = R0C + XY.foeR(kind), a = 0.3 + i * 1.6;
        return mkFoe(cC.x + Math.cos(a) * (lim - 0.5), cC.y + Math.sin(a) * (lim - 0.5) / aspC, 1e9, { root: 1e9, kind });
      });
      const bossBottom = mkFoe(cC.x, cC.y + (R0C + XY.foeR('boss') - 0.5) / aspC, 1e9, { root: 1e9, kind: 'boss' });
      battle.foes = [...foesC, bossBottom];
      step(3);
      const infC = XY.Field.info();
      checkViews(infC, '短画布');
      assert.equal(infC.foeViews.length, 5, `短画布 foeViews 应 5 项，实际 ${infC.foeViews.length}`);
      const cntC = battle.foes.length;
      const vCBy = new Map(infC.foeViews.map(v => [v.seq, v]));
      const rCBy = new Map(infC.foeRings.map(f => [f.seq, f]));
      let outCanvas = 0, maxRpxRatioC = 0;
      const shortSpecs = [
        [foesC[0], 'normal', 'normal', false, 'normal'],
        [foesC[1], 'elite', 'elite', false, 'elite'],
        [foesC[2], 'boss', 'boss', false, 'boss'],
        [foesC[3], 'flying', 'flying', true, 'flying'],
        [bossBottom, 'boss', 'boss', false, 'bossBottom'],
      ];
      for (const [e, uKind, rawKind, flying, name] of shortSpecs) {
        const v = vCBy.get(e.seq), fr = rCBy.get(e.seq);
        assert.ok(v, `短画布 ${name} 应入 foeViews（seq=${e.seq}）`);
        assert.ok(fr, `短画布 ${name} 应在 foeRings（seq=${e.seq}）`);
        const g = checkCentered(infC, e, v, `短画布 ${name}`, { count: cntC, uKind, rawKind, flying, fr });
        maxRpxRatioC = Math.max(maxRpxRatioC, v.r / g.rpx);
        if (v.y + v.r > infC.view.h || v.y - v.r < 0 || v.x + v.r > infC.view.w || v.x - v.r < 0) outCanvas++;
      }
      shortStat = { n: infC.foeViews.length, maxRpxRatioC, outCanvas };
    } finally {
      node.clientWidth = oldW; node.clientHeight = oldH;
    }

    // ⑥ jitter 场景 14 normal 300 帧：按 seq 配对逐帧视觉中心位移 ≤2.5px、len 14、居中/rpx 约束、无 NaN
    setupNormal();
    const infJ0 = XY.Field.info();
    const cJ = { x: infJ0.ring.x, y: infJ0.ring.y };
    const aspJ = battle.aspect, limJ = infJ0.ring.r + XY.foeR('normal');
    const foesJ = [];
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 2 / 10;
      foesJ.push(mkFoe(cJ.x + Math.cos(a) * limJ, cJ.y + Math.sin(a) * limJ / aspJ, 1e9));
    }
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 0.3;
      foesJ.push(mkFoe(cJ.x + dx, cJ.y - Math.sqrt(limJ * limJ - dx * dx) / aspJ, 1e9));
    }
    battle.foes = foesJ;
    step(30);
    let prevJ = null, maxMove = 0, maxMoveAt = '', maxRpxRatioJ = 0;
    const foeJBySeq = new Map(foesJ.map(u => [u.seq, u]));
    for (let k = 1; k <= 300; k++) {
      step(1);
      const infJ = XY.Field.info();
      assert.equal(infJ.foeViews.length, 14, `jitter 第 ${k} 帧 foeViews 应 14 项（实际 ${infJ.foeViews.length}）`);
      checkViews(infJ, `jitter 第 ${k} 帧`);
      const cur = new Map();
      const rJBy = new Map(infJ.foeRings.map(f => [f.seq, f]));
      for (const v of infJ.foeViews) {
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y), `jitter 第 ${k} 帧 seq=${v.seq} 视觉中心应有限（无 NaN）`);
        const e = foeJBySeq.get(v.seq);
        assert.ok(e, `jitter 第 ${k} 帧 seq=${v.seq} 应能对应到怪`);
        const fr = rJBy.get(v.seq);
        assert.ok(fr, `jitter 第 ${k} 帧 seq=${v.seq} 应在 foeRings`);
        const g = checkCentered(infJ, e, v, `jitter 第 ${k} 帧 seq=${v.seq}`, { count: battle.foes.length, uKind: 'normal', rawKind: 'normal', flying: false, fr });
        maxRpxRatioJ = Math.max(maxRpxRatioJ, v.r / g.rpx);
        cur.set(v.seq, { x: v.x, y: v.y });
        if (prevJ) {
          const pv = prevJ.get(v.seq);
          assert.ok(pv, `jitter 第 ${k} 帧 seq=${v.seq} 应能与上帧配对`);
          const mv = Math.hypot(v.x - pv.x, v.y - pv.y);
          if (mv > maxMove) { maxMove = mv; maxMoveAt = `seq=${v.seq}@k=${k}`; }
          assert.ok(mv <= 2.5, `jitter 第 ${k} 帧 seq=${v.seq} 视觉中心位移 ${mv.toFixed(4)} 应 ≤ 2.5px`);
        }
      }
      prevJ = cur;
    }

    // ⑦ 确定性：连续两次 draw 的 JSON.stringify(foeViews/foeRings/order) 相等
    setupNormal();
    const infD0 = XY.Field.info();
    const cD = { x: infD0.ring.x, y: infD0.ring.y };
    const limD = infD0.ring.r + XY.foeR('normal');
    battle.foes = [mkFoe(cD.x + limD - 0.5, cD.y, 1e9, { root: 1e9 }), mkFoe(20, 20, 1e9, { root: 1e9, fake: true })];
    step(3);
    const snapOf = () => {
      const i = XY.Field.info();
      return { views: JSON.stringify(i.foeViews), rings: JSON.stringify(i.foeRings), order: JSON.stringify(i.order) };
    };
    XY.Field.draw(battle);
    const s1 = snapOf();
    XY.Field.draw(battle);
    const s2 = snapOf();
    assert.equal(s2.views, s1.views, '连续两次 draw 的 foeViews 应一致');
    assert.equal(s2.rings, s1.rings, '连续两次 draw 的 foeRings 应一致');
    assert.equal(s2.order, s1.order, '连续两次 draw 的 order 应一致');
    assert.ok(JSON.parse(s1.views).length >= 1, '确定性场景 foeViews 应 ≥1 项');

    console.log(`  视觉居中：主场景 foeViews=7/foeRings=7 居中/rpx 约束 7 项通过（max r/rpx=${maxRpxRatio.toFixed(3)}）；d normal ${gN.d.toFixed(2)} < elite ${gE.d.toFixed(2)} < boss ${gB.d.toFixed(2)}；bone d=${boneGeom.d.toFixed(2)} rpx=${boneGeom.rpx.toFixed(2)} r=${boneView.r.toFixed(2)}；scroll 0 入且 ${probes} 探针 0 命中；短画布 n=${shortStat.n} max r/rpx=${shortStat.maxRpxRatioC.toFixed(3)} 出画 ${shortStat.outCanvas}；jitter 14×300 帧 maxMove=${maxMove.toFixed(4)}px @${maxMoveAt} max r/rpx=${maxRpxRatioJ.toFixed(3)}；两次 draw foeViews/foeRings/order 一致`);
  } finally {
    document.createElement = realCreate;
  }
}

/* ── 13) 触圈叮噹声（上升沿 / 0.4s 冷却 / 同帧优先级 / 参数与静音安全） ── */
function testRingDing() {
  const audioFile = path.join(__dirname, '../demo/js/audio.js');
  const audioSrc = fs.readFileSync(audioFile, 'utf8');
  const hadSound = Object.prototype.hasOwnProperty.call(XY, 'Sound');
  const oldSound = XY.Sound;
  const calls = [], allDings = [];
  const installStub = () => {
    calls.length = 0; allDings.length = 0;
    XY.Sound = { play(name, v, o) { calls.push({ name, v, o }); if (name === 'ringDing') allDings.push({ name, v, o }); } };
    return calls;
  };
  const dings = () => calls.filter(c => c.name === 'ringDing');
  // 在圈上按 kind 摆怪（root 冻结移动且 next/ability=1e9，只走触圈声路径）
  const placeOnRing = (kinds) => {
    setupNormal();
    const inf = XY.Field.info();
    const cx = inf.ring.x, cy = inf.ring.y, R = inf.ring.r, asp = battle.aspect;
    const arr = kinds.map((kind, i) => {
      const lim = R + XY.foeR(kind), a = i * 2.1;
      return mkFoe(cx + Math.cos(a) * (lim - 0.5), cy + Math.sin(a) * (lim - 0.5) / asp, 1e9, { root: 1e9, kind });
    });
    battle.foes = arr;
    return { arr, cx, cy, R, asp };
  };
  try {
    // ① 100 怪同帧最多 1 次 ringDing；次帧不重响
    {
      const { cx, cy, R, asp } = placeOnRing([]);
      const lim = R + XY.foeR('normal');
      const mobs = [];
      for (let i = 0; i < 100; i++) {
        const a = i * Math.PI * 2 / 100;
        mobs.push(mkFoe(cx + Math.cos(a) * (lim - 0.5), cy + Math.sin(a) * (lim - 0.5) / asp, 1e9, { root: 1e9 }));
      }
      battle.foes = mobs;
      installStub();
      step(1);
      assert.equal(dings().length, 1, `100 怪同帧应只响 1 次 ringDing，实际 ${dings().length}`);
      assert.equal(dings()[0].v, 0.85, 'normal 触圈音量应为 0.85');
      const p = dings()[0].o && dings()[0].o.pitch;
      assert.ok(Number.isFinite(p) && p >= 0.5 && p <= 2, `pitch=${p} 应有限且 ∈ [0.5,2]`);
      assert.equal(mobs.filter(e => e.touchSfx).length, 100, '100 怪触圈上升沿均应置 touchSfx');
      calls.length = 0;
      step(1);
      assert.equal(dings().length, 0, '持续触圈次帧不应再响 ringDing');
      console.log(`  叮噹声①：100 怪同帧 ringDing=1 次（normal vol=0.85 pitch=${p.toFixed(4)}），次帧 0 次`);
    }
    // ② 同怪 0.4 战斗秒内不重复；③ 离圈后冷却结束再触圈触发第二声
    {
      setupNormal();
      const inf = XY.Field.info();
      const c2 = { x: inf.ring.x, y: inf.ring.y }, lim2 = inf.ring.r + XY.foeR('normal');
      const e = mkFoe(c2.x + lim2 - 0.5, c2.y, 1e9, { root: 1e9 });
      battle.foes = [e];
      installStub();
      step(1);
      assert.equal(dings().length, 1, '首次触圈应响 1 声');
      assert.equal(e.touchSfx, true, '首次触圈应置 touchSfx');
      assert.equal(e.touchSfxAt, battle.t, '首次触圈应写 touchSfxAt=battle.t');
      const expPitch = 1 * (1 + ((e.seq % 5) - 2) * 0.012);
      assert.ok(Math.abs(dings()[0].o.pitch - expPitch) <= 1e-12, `normal pitch=${dings()[0].o.pitch} 应 = ${expPitch}`);
      calls.length = 0;
      e.x = 90; e.y = 90;
      step(1);
      assert.equal(e.touchSfx, false, '离圈后 touchSfx 应复位');
      assert.equal(dings().length, 0, '离圈帧不应响');
      e.x = c2.x + lim2 - 0.5; e.y = c2.y;
      step(1);
      assert.equal(e.touchSfx, true, '冷却内再触圈应置 touchSfx');
      assert.equal(dings().length, 0, `同怪 0.4 战斗秒内不得重复响（Δ=${(battle.t - e.touchSfxAt).toFixed(4)}s）`);
      assert.ok(battle.t - e.touchSfxAt < 0.4, `触圈冷却检查应在 0.4 内，实际 Δ=${battle.t - e.touchSfxAt}`);
      e.x = 90; e.y = 90;
      step(1);
      assert.equal(e.touchSfx, false, '再次离圈应复位 touchSfx');
      const t0 = battle.t;
      let guard = 0;
      while (battle.t - t0 < 0.45 && guard++ < 60) {
        step(1);
        assert.equal(dings().length, 0, '离圈期间不应响 ringDing');
      }
      assert.ok(battle.t - t0 >= 0.45, `等待应超过 0.45 战斗秒，实际 ${(battle.t - t0).toFixed(4)}`);
      e.x = c2.x + lim2 - 0.5; e.y = c2.y;
      step(1);
      assert.equal(dings().length, 1, `离圈冷却结束后再触圈应触发第二声（本帧 ${dings().length}）`);
      assert.equal(allDings.length, 2, `全程应恰好 2 声 ringDing，实际 ${allDings.length}`);
      assert.equal(e.touchSfxAt, battle.t, '第二声应刷新 touchSfxAt');
      assert.ok(Math.abs(allDings[1].o.pitch - expPitch) <= 1e-12, '第二声 pitch 应与首次一致（同 seq）');
      console.log(`  叮噹声②③：同怪 0.4s 冷却生效（Δ=${'<0.4'}），离圈回圈第 2 声 pitch=${allDings[1].o.pitch.toFixed(4)}`);
    }
    // ④ 同帧优先级：boss > elite > normal（与遍历顺序无关）
    {
      const priorityCase = (kinds, label) => {
        const { arr } = placeOnRing(kinds);
        installStub();
        step(1);
        assert.equal(dings().length, 1, `${label} 同帧应只响 1 声，实际 ${dings().length}`);
        return { arr, d: dings()[0] };
      };
      let r = priorityCase(['normal', 'elite', 'boss'], 'normal+elite+boss');
      assert.equal(r.d.v, 1.1, 'boss 优先：音量应为 1.1');
      const boss = r.arr[2];
      const expP = 0.74 * (1 + ((boss.seq % 5) - 2) * 0.012);
      assert.ok(Math.abs(r.d.o.pitch - expP) <= 1e-12, `boss pitch=${r.d.o.pitch} 应 = ${expP}`);
      r = priorityCase(['normal', 'elite'], 'normal+elite');
      assert.equal(r.d.v, 1.0, 'elite 优先于 normal：音量应为 1.0');
      const elite = r.arr[1];
      const expE = 0.88 * (1 + ((elite.seq % 5) - 2) * 0.012);
      assert.ok(Math.abs(r.d.o.pitch - expE) <= 1e-12, `elite pitch=${r.d.o.pitch} 应 = ${expE}`);
      r = priorityCase(['boss', 'elite', 'normal'], 'boss+elite+normal');
      assert.equal(r.d.v, 1.1, 'boss 先到仍应为 1.1');
      r = priorityCase(['normal', 'normal', 'elite'], 'normal+normal+elite');
      assert.equal(r.d.v, 1.0, 'elite 仍优先 normal');
      console.log('  叮噹声④：同帧优先级 boss(1.1) > elite(1.0) > normal(0.85)，与遍历顺序无关');
    }
    // ⑤ scroll 与 fake 不触发；混入 normal 时仅 normal 响
    {
      setupNormal();
      const inf = XY.Field.info();
      const cx = inf.ring.x, cy = inf.ring.y, R = inf.ring.r, asp = battle.aspect;
      const limS = R + XY.foeR('scroll'), limN = R + XY.foeR('normal');
      const scr = mkFoe(cx + limS - 0.5, cy, 1e9, { root: 1e9, kind: 'scroll' });
      const fk = mkFoe(cx - (limN - 0.5), cy, 1e9, { root: 1e9, fake: true });
      battle.foes = [scr, fk];
      installStub();
      step(1);
      assert.equal(dings().length, 0, `scroll/fake 触圈不应触发 ringDing，实际 ${dings().length}`);
      assert.equal(scr.touchSfx, false, 'scroll 不应置 touchSfx');
      assert.equal(fk.touchSfx, false, 'fake 不应置 touchSfx');
      const nm = mkFoe(cx, cy + (limN - 1) / asp, 1e9, { root: 1e9 });
      battle.foes = [scr, fk, nm];
      calls.length = 0;
      step(1);
      assert.equal(dings().length, 1, '混入 normal 同帧应只响 1 声（scroll/fake 跳过）');
      assert.equal(dings()[0].v, 0.85, '仅 normal 触发，音量 0.85');
      assert.equal(scr.touchSfx, false, 'scroll 仍不得置 touchSfx');
      assert.equal(fk.touchSfx, false, 'fake 仍不得置 touchSfx');
      assert.equal(nm.touchSfx, true, 'normal 应置 touchSfx');
      console.log('  叮噹声⑤：scroll / fake 触圈不触发，混入 normal 时仅 normal 响');
    }
    // ⑥ XY.Sound 缺失不抛错；audio.js ringDing 分支 / throttle 80ms / pitch clamp / 静音 OFF 与旧调用安全
    {
      assert.ok(/name === 'ringDing'/.test(audioSrc), 'audio.js 应含 ringDing 分支');
      assert.ok(/throttle\('ringDing',\s*80\)/.test(audioSrc), "audio.js ringDing 应 throttle('ringDing', 80)");
      assert.ok(/Math\.min\(2,\s*Math\.max\(0\.5,\s*o\.pitch\)\)/.test(audioSrc), 'audio.js ringDing 应 clamp pitch 到 [0.5,2] 默认 1');
      assert.ok(/function play\(name,\s*v,\s*o\)/.test(audioSrc), 'audio.js play 应接受 (name, v, o) 以兼容旧调用');
      delete XY.Sound;
      assert.equal(typeof XY.Sound, 'undefined', 'XY.Sound 应可缺失（battle.js 用可选链）');
      setupNormal();
      const inf = XY.Field.info();
      const c6 = { x: inf.ring.x, y: inf.ring.y }, lim6 = inf.ring.r + XY.foeR('normal');
      const e6 = mkFoe(c6.x + lim6 - 0.5, c6.y, 1e9, { root: 1e9 });
      battle.foes = [e6];
      assert.doesNotThrow(() => step(1), 'XY.Sound 缺失时触圈不得抛错');
      assert.equal(e6.touchSfx, true, 'XY.Sound 缺失时触圈状态机仍应运行');
      const makeAudioSandbox = search => {
        const sb = { location: { search }, Math, Number, JSON, Date, console, XY: {} };
        sb.window = sb; sb.globalThis = sb; sb.self = sb;
        vm.runInNewContext(audioSrc, sb, { filename: audioFile });
        return sb;
      };
      const sbOff = makeAudioSandbox('?sound=0');
      const S0 = sbOff.XY && sbOff.XY.Sound;
      assert.ok(S0 && typeof S0.play === 'function', 'audio.js 应挂到 XY.Sound.play');
      assert.equal(S0.isOn(), false, '?sound=0 应使 ON=false');
      assert.doesNotThrow(() => {
        S0.play('ringDing', .85, { pitch: .9 });
        S0.play('ringDing');
        S0.play('hit');
        S0.play('nope');
      }, '静音 OFF 时 ringDing/hit/未知 name 均不得抛错');
      assert.equal(S0.context(), null, '静音 OFF 时不应创建 AudioContext');
      const S1 = makeAudioSandbox('').XY.Sound;
      assert.equal(S1.isOn(), true, '无 ?sound=0 时默认 ON=true');
      assert.doesNotThrow(() => {
        S1.play('ringDing', .85, { pitch: 5 });
        S1.play('ringDing', .85, { pitch: .1 });
        S1.play('ringDing');
        S1.play('ringDing', .85, { pitch: NaN });
        S1.play('hit');
        S1.play('crit');
        S1.play('nope');
      }, '无 AudioContext 环境下 ringDing(含越界 pitch)/旧调用/未知 name 均不得抛错');
      assert.equal(S1.context(), null, '无 AudioContext 时 context 应保持 null');
      console.log('  叮噹声⑥：XY.Sound 缺失不抛错；audio.js ringDing 分支 / throttle 80ms / pitch clamp [0.5,2] / 静音 OFF 与旧调用安全');
    }
  } finally {
    if (hadSound) XY.Sound = oldSound; else delete XY.Sound;
  }
}

/* ── 14) 四阵几何（aspect=1.78）：R ≥ far+pad（不挤出英雄）/ 几何下限胜出时扩圈不可见 / rmax 只截扩圈 / 影袭 flankDone 一次性锁存 ── */
function testFormationGeometry() {
  const B = XY.BALANCE.ring, ASP = 1.78;
  // 期望值：按 formations 四阵坐标 + home() 质心内收 0.5（battle.js）+「离圆心几何下限 MINR=6.5」
  //   对每个内收后 d<6.5 的阵型位沿其自身方向外推到 6.5（质心随之微移）后手算 far（独立于实现）
  //   far = max ringDist(hero, 质心)，基准 R = max(far+pad, min(rmax, r0+0))
  //   v0.4.37 突围内收+下限后四阵 far+pad 最大仅 12.502 < r0 18 ⇒ 基准 R 恒由 r0 决定（留出 ≥5.5 圈边余量）
  const EXP = [
    ['锋矢', 6.5000000000, 18],
    ['雁行', 8.5020677632, 18],
    ['龟甲', 7.5314444996, 18],
    ['锥形', 7.4351046233, 18]
  ];
  assert.equal(B.pad, 4, 'BALANCE.ring.pad 应 4');
  assert.equal(B.rmax, 27, 'BALANCE.ring.rmax 应 27');
  assert.equal(B.r0, 18, 'BALANCE.ring.r0 应 18');
  const savedHeroes = state.heroes.slice();
  const summary = [];
  try {
    for (const [form, farExp, rExp] of EXP) {
      state.heroes = ['tang', 'wukong', 'bajie', 'sha'];
      beginBattle(XY.STAGES[4], form);
      assert.equal(battle.form, form, `start(formation='${form}') 应生效（实际 ${battle.form}）`);
      assert.ok(Math.abs(battle.aspect - ASP) < 1e-9, `画布 400×712 时 aspect 应 1.78（实际 ${battle.aspect}）`);
      const rg = XY.Field.info().ring;
      const alive = battle.team.filter(h => h.hp > 0);
      assert.equal(alive.length, 4, `${form} 应 4 名存活英雄`);
      const cx = alive.reduce((a, h) => a + h.x, 0) / alive.length;
      const cy = alive.reduce((a, h) => a + h.y, 0) / alive.length;
      assert.ok(Math.abs(rg.x - cx) <= 1e-9 && Math.abs(rg.y - cy) <= 1e-9,
        `${form} 圆心应为存活英雄质心（实际 ${rg.x},${rg.y} 期望 ${cx},${cy}）`);
      let far = 0;
      for (const h of alive) far = Math.max(far, Math.hypot(h.x - cx, (h.y - cy) * ASP));
      assert.ok(Math.abs(far - farExp) <= 1e-5, `${form} far=${far.toFixed(6)} 应 ≈${farExp}`);
      // 核心不变量：R ≥ far + pad（不挤出英雄：每名存活英雄 ringDist(h,c)+pad ≤ R）
      assert.ok(rg.r >= far + B.pad - 1e-9, `${form} R=${rg.r.toFixed(6)} 应 ≥ far+pad=${(far + B.pad).toFixed(6)}`);
      for (const h of alive) {
        const d = Math.hypot(h.x - cx, (h.y - cy) * ASP);
        assert.ok(d + B.pad <= rg.r + 1e-9, `${form} 英雄 ${h.id} ringDist ${d.toFixed(4)}+pad 应 ≤ R ${rg.r.toFixed(4)}`);
      }
      // 基准半径 = max(far+pad, min(rmax, r0+0))；且几何下限仍在 rmax 内（留扩圈余量）
      assert.ok(Math.abs(rg.r - Math.max(far + B.pad, Math.min(B.rmax, B.r0))) <= 1e-9,
        `${form} R 应 = max(far+pad, min(rmax, r0+0))（实际 ${rg.r.toFixed(6)}）`);
      assert.ok(Math.abs(rg.r - rExp) <= 1e-5, `${form} 基准 R=${rg.r.toFixed(6)} 应 ≈${rExp}`);
      assert.ok(far + B.pad <= B.rmax + 1e-9, `${form} far+pad=${(far + B.pad).toFixed(4)} 应 ≤ rmax=${B.rmax}`);
      // v0.4.37 新不变量：突围内收后四阵几何下限均低于 r0 ⇒ 基准圈恒由 r0 主导
      assert.ok(far + B.pad <= B.r0 + 1e-9, `${form} far+pad=${(far + B.pad).toFixed(6)} 应 ≤ r0=${B.r0}（内收留出扩圈余量）`);
      assert.equal(rg.r, B.r0, `${form} 基准 R 应恰为 r0 ${B.r0}（实际 ${rg.r}）`);
      summary.push(`${form} far+pad=${(far + B.pad).toFixed(2)}/R=${rg.r.toFixed(2)}`);
    }
    // 几何下限胜出场景：临时把 r0 压到 6（< far+pad），R 由 far+pad 决定，
    //   此时甘露 rAdd=6×30%=1.8 → min(rmax, 7.8)=7.8 < far+pad ⇒ 扩圈不可见（守住 max() 两分支覆盖）。
    //   再把 r0 抬到 25：25+7.5=32.5 被 rmax 27 截断 ⇒ min() 上限分支覆盖（rmax 只压 r0+扩圈，不压几何下限）。
    const savedR0 = B.r0;
    try {
      B.r0 = 6;
      state.heroes = ['tang', 'wukong', 'bajie', 'sha'];
      beginBattle(XY.STAGES[4], '雁行');
      const rgY = XY.Field.info().ring;
      assert.ok(Math.abs(rgY.r - (8.5020677632 + B.pad)) <= 1e-5, `雁行 r0=6 基准 R=${rgY.r.toFixed(6)} 应 ≈far+pad=12.502068（几何下限胜出）`);
      assert.ok(8.5020677632 + B.pad <= B.rmax + 1e-9, '雁行 far+pad 12.50 应 ≤ rmax 27');
      battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];     // cast 需有目标；圈外固定敌
      press({ do: 'select', id: 'tang' });
      press({ do: 'skill', id: '0' });                       // 甘露 rAdd=6×30%=1.8 → min(27,7.8)=7.8 < 12.502
      assert.ok(Math.abs(battle.ring.rAdd - 1.8) <= 1e-9, `r0=6 甘露应置 rAdd=1.8（实际 ${battle.ring.rAdd}）`);
      step(10);
      const rgY2 = XY.Field.info().ring;
      assert.ok(Math.abs(rgY2.r - rgY.r) <= 1e-9, `雁行 r0=6 甘露后 R=${rgY2.r.toFixed(6)} 应仍 ≈12.502068（几何下限之上扩圈不可见）`);
      B.r0 = 25;
      beginBattle(XY.STAGES[4], '雁行');
      battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];
      press({ do: 'select', id: 'tang' });
      press({ do: 'skill', id: '0' });
      assert.ok(Math.abs(battle.ring.rAdd - 7.5) <= 1e-9, `r0=25 甘露应置 rAdd=7.5（实际 ${battle.ring.rAdd}）`);
      step(10);
      const rgCap = XY.Field.info().ring;
      assert.ok(Math.abs(rgCap.r - B.rmax) <= 1e-9, `r0=25 甘露后 R=${rgCap.r.toFixed(6)} 应被 rmax ${B.rmax} 截断`);
    } finally {
      B.r0 = savedR0;
    }
    // 锋矢：甘露 18→23.4（几何下限 10.5 之下可见）
    beginBattle(XY.STAGES[4], '锋矢');
    battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    assert.ok(Math.abs(battle.ring.rAdd - 5.4) <= 1e-9, `锋矢甘露应置 rAdd=5.4（实际 ${battle.ring.rAdd}）`);
    step(10);
    const rgA = XY.Field.info().ring;
    assert.ok(Math.abs(rgA.r - 23.4) <= 1e-6, `锋矢甘露后 R=${rgA.r.toFixed(6)} 应 23.4`);
    assert.equal(battle.form, '锋矢', '甘露不应切阵型');
    // 普度单独（rAdd=18×20%=3.6）→ R=21.6（< rmax 27）
    beginBattle(XY.STAGES[4], '锋矢');
    battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '2' });
    assert.ok(Math.abs(battle.ring.rAdd - 3.6) <= 1e-9, `普度应置 rAdd=3.6（实际 ${battle.ring.rAdd}）`);
    step(10);
    const rgP = XY.Field.info().ring;
    assert.ok(Math.abs(rgP.r - 21.6) <= 1e-6, `普度单独 R=${rgP.r.toFixed(6)} 应 21.6（< rmax 27）`);
    console.log(`  四阵几何(1.78)：${summary.join(' ')}；r0=6 雁行 far+pad=12.50 胜出且甘露不可见；r0=25 甘露被 rmax 27 截断；锋矢甘露 18→23.4；普度单独 18→21.6`);

    // 影袭绕后一次性锁存（无沙僧 2 人队，原缩圈活锁场景）：flankDone 置位后不复位，最终触圈
    {
      state.heroes = ['tang', 'wukong'];
      beginBattle(XY.STAGES[4], '锋矢');
      const tang = battle.team.find(h => h.id === 'tang');
      const rg0 = XY.Field.info().ring;
      const limA = rg0.r + XY.foeR('assassin');
      const e = mkFoe(80, 52, 1e9, { kind: 'assassin' });
      battle.foes = [e];
      const d0 = Math.hypot(e.x - rg0.x, (e.y - rg0.y) * battle.aspect);
      assert.ok(d0 > limA + 1, `影袭初始应在圈外（d=${d0.toFixed(2)} 应 > lim ${limA}）`);
      assert.ok(e.x > tang.x, '影袭初始应在 tang 右侧（满足绕后前置）');
      assert.equal(e.flankDone, false, '新怪 flankDone 初始应 false（makeFoe 增加默认字段）');
      step(1);
      assert.equal(e.flankDone, false, '第 1 帧 x>unit.x 时不应锁存 flankDone');
      assert.ok(e.x < 80, `绕后应向左（-x）移动（实际 x=${e.x.toFixed(3)}）`);
      assert.ok(e.y > 52, `绕后目标 y=80 → 应向下移动（实际 y=${e.y.toFixed(3)}）`);
      let latchedAt = -1, firstTouch = -1, prevX = e.x, resetCount = 0;
      for (let k = 2; k <= 400; k++) {
        step(1);
        if (latchedAt < 0) {
          if (e.flankDone) {
            latchedAt = k;
            assert.ok(e.x <= tang.x + 1e-9, `锁存帧应满足 e.x(${e.x.toFixed(3)}) ≤ unit.x(${tang.x})`);
          } else {
            assert.ok(e.x <= prevX + 1e-9, `未锁存期间绕后应持续向左（k=${k} ${prevX.toFixed(3)}→${e.x.toFixed(3)}）`);
          }
        } else {
          if (!e.flankDone) resetCount++;
          assert.equal(e.flankDone, true, `flankDone 锁存后不得复位（k=${k}）`);
        }
        prevX = e.x;
        const rg = XY.Field.info().ring;
        const d = Math.hypot(e.x - rg.x, (e.y - rg.y) * battle.aspect);
        if (firstTouch < 0 && d <= (rg.r + XY.foeR('assassin')) + 1e-6) firstTouch = k;
        if (firstTouch > 0 && latchedAt > 0) break;
      }
      assert.ok(latchedAt > 0, '影袭应最终走到 e.x ≤ unit.x 并锁存 flankDone');
      assert.equal(resetCount, 0, `flankDone 锁存后被复位 ${resetCount} 次`);
      assert.ok(firstTouch > 0, '锁存后影袭应最终触圈（不活锁）');
      // 触圈后仍保持锁存：再走 60 帧
      for (let k = 1; k <= 60; k++) {
        step(1);
        assert.equal(e.flankDone, true, `触圈后第 ${k} 帧 flankDone 应仍为 true`);
        const rg = XY.Field.info().ring;
        const d = Math.hypot(e.x - rg.x, (e.y - rg.y) * battle.aspect);
        assert.ok(d >= (rg.r + XY.foeR('assassin')) - 1e-6, `触圈后第 ${k} 帧不应被压入圈内（d=${d.toFixed(4)}）`);
      }
      assert.equal(e.flankDone, true, '影袭 flankDone 最终应为 true');
      console.log(`  影袭锁存：第 ${latchedAt} 帧锁存 flankDone（e.x≤unit.x），第 ${firstTouch} 帧触圈，之后 60 帧未复位/未入圈；无活锁`);
    }
  } finally {
    state.heroes = savedHeroes;
  }
}

/* ══ 15)–21) 护法刀轮（AC-1/2/3/4/6/7/8；架构 §D）══
 * 公用车位：合成战斗态 bladeScene() 直接驱动 realField.mount/draw（真实 field.js 单例、
 * 真实 data.js BALANCE/foeR），t 逐帧可控；既有 14 段不受影响（新段在末尾调用序列）。
 * 本沙盒不加载 armory.js → wOn=false → 零武器图集绘制，天然验证「无 ARMORY 也能出刀」。 */
const TAU2 = Math.PI * 2;
const BR = {   // 对齐 field.js:36-50 的 BLADE 表（独立验证用参考值，不反读实现）
  tiers: [4, 5, 6], frames: ['bladeMoon', 'bladeFang', 'bladeCleaver'], ks: [.58, .61, .64],
  sizeMin: 32, sizeMax: 68, rev: (1 + 4 + 2 + 3) / 4 / 5, pre: .22, hit: .24, enter: .15, exit: .12,
  alphaInk: .35, alphaBody: 1, alphaGloss: .55, alphaTrail: .42, gloss: .15,
  ink: 0x29152a, defColor: 0xffd27a, bellColor: 0xffd166, sandColor: 0xe8b45a,
  arcR: 1.06, squash: .55, yOff: .06, orbCap: .62,
  maxBlits: 58, maxTrail: 12, maxSpikes: 3, maxExit: 2, maxBossRing: 1,   // liveSparks 已由生产提交 c23353c 删除（架构 line 212 修订：maxSpikes=3 是唯一上限），本参考表同步删除
  vibe: { boss: 12, elite: 8, other: 0, cd: .5 },
  heroes: { tang: 1, wukong: 3, bajie: 2, sha: 2 },
  heroFrame: { tang: 'bladeMoon', wukong: 'bladeFang', bajie: 'bladeMoon', sha: 'bladeCleaver' },
  korb: { tang: .72, wukong: .80, bajie: .86, sha: .70 },
  c1: { tang: 0xf4cf7a, wukong: 0xffc24d, bajie: 0x4fb8a8, sha: 0xb57a3d },
  // m2（designer line 6「12 技能映射」精确值，02-architecture.md:295 与本表同步）：
  //   拖尾角走 buff→角覆盖表（不是 trail*(1+mul) 近似）；无覆盖 buff 回退本命原值 .45/.90/.70/.40。
  heroTrail: { tang: .45, wukong: .90, bajie: .70, sha: .40 },
  trailOverride: { rush: 1.40, dash: 1.10, bombard: .80, heal: .585 },   // heal = tang.trail .45×1.3
  heroDir: { tang: 1, wukong: 1, bajie: -1, sha: 1 },
  interval: { tang: 1, wukong: .25, bajie: .5, sha: 1 / 3 },
  c2: { tang: 0xfff3c4, wukong: 0xfffaf0, bajie: 0xd5f6ee, sha: 0xf0c57a },   // 本命刀 gloss tint
  ct: { tang: 0xfff3c4, wukong: 0xff9a3c, bajie: 0x43deff, sha: 0xe8b45a },   // 本命刀拖尾 tint
  glossHi: .85, thunderHi: .35, attackHi: .35, heroSizeK: .72, heroSizeFloor: 19,
  arcContact: { base: .55, amp: .25, freq: 9.4, pre: .15 }   // field.js:593 接触弧 α = min(1, .55+.25·sin(t·9.4)+.15·preQ)
};
const tierOf = lv => (lv <= 25 ? 1 : lv <= 50 ? 2 : 3);
const bladeSize = (rpx, ti) => Math.min(BR.sizeMax, Math.max(BR.sizeMin, rpx * BR.ks[ti - 1]));
const nrmAng = a => { const x = a % TAU2; return x < 0 ? x + TAU2 : x; };
const angDiff = (a, b) => Math.abs(nrmAng(a - b + Math.PI) - Math.PI);
const HOST2 = () => ({ clientWidth: 400, clientHeight: 712, style: {}, appendChild() {} });
function mkSynFoe(x, y, kind, seq, extra) {
  return Object.assign({
    kind, name: kind, hp: 1e9, max: 1e9, x, y, seq,
    bleed: 0, slow: 0, root: 0, hitUntil: 0, attackUntil: 0,
    next: 1e9, ability: 1e9, hate: new Map(), target: null, hitAt: -9,
    fake: false, clone: false
  }, extra || {});
}
// ring.next=null → nextPhase 回退 tk-(t%tk)；给定 next 则相位精确可控
function bladeScene(o) {
  const opt = o || {};
  const hp = opt.dead ? 0 : 100;
  const team = ['tang', 'wukong', 'bajie', 'sha'].map((id, i) => ({
    id, kind: id, hp, stats: { interval: BR.interval[id] }, max: 100, x: 50 - 14 + i * 9, y: 50 + 10 + (i % 2) * 5, attackUntil: 0, reflectUntil: 0
  }));
  const ring = Object.assign({
    rAdd: 0, rFrom: 0, rT0: 0, rDur: 0, rUntil: 0, form: null, formMult: 1, formUntil: 0,
    tickMul: 1, tickUntil: 0, guard: null, guardUntil: 0, edges: { slow: null, root: null, bleed: null },
    next: null, bursts: []
  }, opt.ring || {});
  return {
    t: opt.t || 0, id: 5, stage: { id: 5 }, form: '锋矢', formCd: 0, focus: null,
    ring, ringC: { x: 50, y: 50 }, ringR: opt.ringR != null ? opt.ringR : 24,
    fullBladeLoad: true,
    aspect: 712 / 400, speed: 1, team, foes: opt.foes || [], effects: []
  };
}
// 圈上切点（与 contactFx 同式）：Tx=Cx+dx/dPx*Rpx
function tangentPx(sc, foe) {
  const inf = realField.info();
  const W = inf.view.w, H = inf.view.h;
  const Cx = sc.ringC.x * W / 100, Cy = sc.ringC.y * H / 100, Rpx = sc.ringR * W / 100;
  const gx = foe.x * W / 100, gy = foe.y * H / 100;
  const dx = gx - Cx, dy = gy - Cy, d = Math.max(1, Math.hypot(dx, dy));
  return { x: Cx + dx / d * Rpx, y: Cy + dy / d * Rpx, rpx: XY.foeR(foe.kind) * W / 100, Rpx, Cx, Cy, ang: Math.atan2(dy, dx) };
}
function drawSyn(sc) { REC = []; RST = []; realField.draw(sc); const r = REC; LAST_RST = RST; REC = null; RST = null; return r; }
function mountSyn(sc) { realField.mount(HOST2(), sc); const r = REC; REC = null; return r; }
// 刀轮墨影层（α=.35、tint 缓存画布、尺寸 size×1.12、半径严格=Rpx）的刀心角度集
function inkAngles(rec, w, ti) {
  // 保持「绘制序 = 刀序 i=0..n-1」（bladeWheel 内 for(i) 逐把推 ink→body→gloss），
  // 因此返回数组的第 i 个元素即第 i 把刀的刀心角 —— 可按刀身份（而非排序集合）比对相位。
  const size = bladeSize(w.rpx, ti), out = [];
  for (const d of rec) {
    if (d.cw !== TILE || Math.abs(d.alpha - BR.alphaInk) > 1e-9) continue;
    if (Math.abs(d.sw - size * 1.12) > 1e-6 || Math.abs(d.sh - size * 1.12) > 1e-6) continue;
    if (Math.abs(Math.hypot(d.tx - w.cx, d.ty - w.cy) - w.rpx) > 1) continue;
    const th = nrmAng(Math.atan2(d.ty - w.cy, d.tx - w.cx));
    assert.ok(angDiff(d.rot, th + Math.PI) <= 1e-9, '圈沿刀尖应朝公转切向');
    out.push(th);
  }
  return out;
}
// 排序副本（供集合层面交叉验证）
const sortedAngles = A => [...A].sort((a, b) => a - b);
// 同集合比较：两个已排序角度集按“逐元素环差”取最大偏差（集合相等 ⟺ 排序后逐元素相等）
function angSetDev(A, B) {
  if (A.length !== B.length) return Infinity;
  const a = sortedAngles(A), b = sortedAngles(B);
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, angDiff(a[i], b[i]));
  return m;
}
// 同一刀心的三层（墨影/主色/高光）
function layersAt(rec, w, th, ti) {
  const size = bladeSize(w.rpx, ti);
  const px = w.cx + Math.cos(th) * w.rpx, py = w.cy + Math.sin(th) * w.rpx;
  const near = rec.filter(d => Math.hypot(d.tx - px, d.ty - py) <= 1e-6);
  return {
    ink: near.filter(d => Math.abs(d.sw - size * 1.12) <= 1e-6),
    body: near.filter(d => Math.abs(d.sw - size) <= 1e-6),
    gloss: near.filter(d => Math.abs(d.sw - size * .72) <= 1e-6)
  };
}

/* ── R2（评审收口 T2）取证辅助：本命刀四层组解析（§16(F)/§19 共用）──
 * field.js:850-856 对每把存活本命刀在同一 (px,py) 依次发 ink/body/gloss/trail 四层：
 *   ink  sw=sh=size*1.12 α=.35 tint=BLADE.ink
 *   body sw=sh=size      α=1   tint=（taunt?0xc68d4a:h.c1）= info().blades.heroes[].color
 *   gloss sw=sh=size*.72 α=glossA tint=h.c2
 *   trail bladeArc sw=size*1.25 sh=size*.55 α=.42 角=ang−dir×trailAng tint=h.ct
 * 其中 size = max(19, orbRpx×.72)，正转时 th = rot−π，反转时 th = rot，
 * hx = px−cos(th)×orbRpx、hy = py−sin(th)×orbRpx×squash（:852）——英雄中心可纯由记录反解。
 * 归属靠「正向签名同点交集」（ink+body+gloss 三层必须同点位），不依赖绘制下标。 */
function heroGroups(rec, h) {
  const size = Math.max(BR.heroSizeFloor, h.orbRpx * BR.heroSizeK);
  const same = (d, e) => Math.abs(d.tx - e.tx) <= 1e-6 && Math.abs(d.ty - e.ty) <= 1e-6;
  const bodies = rec.filter(d => d.cw === TILE && Math.abs(d.alpha - BR.alphaBody) <= 1e-12 &&
    Math.abs(d.sw - size) <= 1e-9 && Math.abs(d.sh - size) <= 1e-9 && d.tint === h.color);
  const out = [];
  for (const b of bodies) {
    const grp = rec.filter(d => same(d, b));
    const ink = grp.find(d => Math.abs(d.sw - size * 1.12) <= 1e-9 && Math.abs(d.sh - size * 1.12) <= 1e-9 &&
      Math.abs(d.alpha - BR.alphaInk) <= 1e-12 && d.tint === BR.ink);
    const gloss = grp.find(d => Math.abs(d.sw - size * .72) <= 1e-9 && Math.abs(d.sh - size * .72) <= 1e-9 &&
      d.tint === BR.c2[h.id]);
    if (!ink || !gloss) continue;
    const trail = grp.find(d => Math.abs(d.sw - size * 1.25) <= 1e-9 && Math.abs(d.sh - size * .55) <= 1e-9 &&
      Math.abs(d.alpha - BR.alphaTrail) <= 1e-12);
    const th = nrmAng(b.rot - (h.dir > 0 ? Math.PI : 0));
    out.push({
      size, body: b, ink, gloss, trail: trail || null, th, px: b.tx, py: b.ty,
      hx: b.tx - Math.cos(th) * h.orbRpx,
      hy: b.ty - Math.sin(th) * h.orbRpx * BR.squash
    });
  }
  return out;
}
// 在 (x,y) 发同一帧某尺寸/α/tint 的 blitB 记录枚数（拖尾/掠光/影影计数用）
function blitsAt(rec, x, y, w, hh, alpha, tint) {
  return rec.filter(d => d.cw === TILE && Math.abs(d.tx - x) <= 1e-6 && Math.abs(d.ty - y) <= 1e-6 &&
    Math.abs(d.sw - w) <= 1e-9 && Math.abs(d.sh - hh) <= 1e-9 &&
    (alpha == null || Math.abs(d.alpha - alpha) <= 1e-12) &&
    (tint == null || d.tint === tint));
}
// stroke 取证：接触弧 = 唯一以 (Cx,Cy) 为心、半径恰为 Rpx 的 stroke（field.js:594）
function contactArc(rst, Cx, Cy, Rpx) {
  return (rst || []).filter(d => d.arc && Math.abs(d.arc.x - Cx) <= 1e-6 && Math.abs(d.arc.y - Cy) <= 1e-6 &&
    Math.abs(d.arc.r - Rpx) <= 1e-9);
}

/* ── 15) 刀轮契约：等级档 / 数量 / 半径 / 相位 / 个人与平均攻速 / 刃光预兆 ── */
function testBladeContract() {
  const tk = XY.BALANCE.ring.tick;
  const savedLevel = state.level;
  const rows = [];
  try {
    // (a) 三档等级真覆盖：Lv10/Lv40/Lv90 → 4/5/6 刀与 bladeMoon/bladeFang/bladeCleaver
    for (let ti = 1; ti <= 3; ti++) {
      const lv = [10, 40, 90][ti - 1];
      state.level = lv;
      const sc = bladeScene({});
      mountSyn(sc);
      const rec = drawSyn(sc);
      const inf = realField.info(), b = inf.blades, w = b.wheel;
      assert.equal(b.enabled, true, `Lv${lv} 有 ring → blades.enabled 应 true`);
      assert.equal(b.reduced, false, `Lv${lv} 无 matchMedia 桦 → reduced 应 false`);
      assert.equal(b.level, lv, `blades.level 应取真实存档等级（实际 ${b.level}）`);
      assert.equal(b.tier, tierOf(lv), `Lv${lv} 应落 tier${tierOf(lv)}（实际 ${b.tier}）`);
      assert.equal(b.tier, ti, 'tier 与循环档应一致');
      assert.equal(w.n, BR.tiers[ti - 1], `Lv${lv} 圈沿应 ${BR.tiers[ti - 1]} 刀（实际 ${w.n}）`);
      assert.equal(w.frame, BR.frames[ti - 1], `Lv${lv} 帧名应 ${BR.frames[ti - 1]}（实际 ${w.frame}）`);
      assert.equal(w.rev, BR.rev, '圈沿转速应为存活英雄平均攻速的 1/5');
      for (const h of b.heroes) {
        assert.equal(h.rev, 1 / BR.interval[h.id] / 5, `${h.id} 应每攻击 5 次转一圈`);
        assert.equal(h.dir, BR.heroDir[h.id], `${h.id} 公转方向`);
      }
      assert.equal(w.dir, 1, 'wheel.dir 应 +1');
      assert.equal(w.r, sc.ringR, 'wheel.r 应 = state.ringR（逻辑 %）');
      assert.equal(b.max, 14, 'blades.max 应 14');
      assert.equal(b.heroes.length, 4, 'blades.heroes 应固定 4 项');
      assert.deepEqual(b.heroes.map(h => h.id), ['tang', 'wukong', 'bajie', 'sha'], 'heroes 顺序应 = HERO_ORDER');
      assert.deepEqual(b.heroes.map(h => h.n), ['tang', 'wukong', 'bajie', 'sha'].map(id => BR.heroes[id]), '存活英雄本命刀数应 1/3/2/2');
      assert.deepEqual(b.heroes.map(h => h.frame), ['tang', 'wukong', 'bajie', 'sha'].map(id => BR.heroFrame[id]), '本命刀帧名应查表');
      assert.deepEqual(b.heroes.map(h => h.color), ['tang', 'wukong', 'bajie', 'sha'].map(id => BR.c1[id]), '无附魔时主色应取 c1');
      assert.ok(b.heroes.every(h => h.buff === null && h.ring === null), '无技能时 buff/ring 应全 null');
      const sumH = b.heroes.reduce((a, h) => a + h.n, 0);
      assert.equal(sumH, 8, 'Σ heroes[].n 应恰 8（≤ 8）');
      assert.equal(b.count, w.n + sumH, `count 应 = wheel.n + Σ heroes.n（实际 ${b.count}）`);
      assert.ok(b.count <= b.max, `count ${b.count} 应 ≤ max ${b.max}`);
      assert.ok(w.phase > 0 && w.phase <= tk, `wheel.phase ${w.phase} 应 ∈ (0, ${tk}]`);
      // 三层结构与刀心半径（本层禁 lerp）
      const ang0 = sc.t * TAU2 * BR.rev;
      const L = layersAt(rec, w, ang0, ti);
      assert.equal(L.ink.length, 1, '第 0 把墨影层应恰 1 次');
      assert.equal(L.body.length, 1, '第 0 把主色层应恰 1 次');
      assert.equal(L.gloss.length, 1, '第 0 把高光层应恰 1 次');
      assert.equal(L.ink[0].cw, TILE, '墨影层应走 tint 缓存画布（192）');
      assert.equal(L.body[0].cw, TILE, '主色层应走 tint 缓存画布（192）');
      assert.equal(L.gloss[0].cw, ATLAS_W, '高光层白 tint 应直取主图集（1920）');
      assert.equal(L.ink[0].alpha, BR.alphaInk, '墨影层 α 应 .35');
      assert.equal(L.body[0].alpha, BR.alphaBody, '主色层 α 应 1');
      assert.ok(Math.abs(Math.hypot(L.ink[0].tx - w.cx, L.ink[0].ty - w.cy) - w.rpx) <= 1e-6, '刀心半径应严格 = wheel.rpx');
      assert.ok(Math.abs(w.rpx - inf.ring.r * inf.view.w / 100) <= 1, `|wheel.rpx−ringR×view.w/100| ≤ 1px（实际 ${Math.abs(w.rpx - inf.ring.r * inf.view.w / 100)}）`);
      assert.ok(rec.every(d => d.comp !== 'lighter'), '刀族应全程 source-over（无 lighter 加法混合）');
      assert.ok(rec.every(d => d.cw !== WEATLAS_W), '无 armory.js 时不应出现武器图集（1280）绘制');
      assert.equal(realField.info().foeRings.length, 0, '无怪时 foeRings 应空');
      realField.stop();
      assert.equal(realField.info(), null, 'stop 后 info() 应 null');
      rows.push(`Lv${lv}→tier${ti}/${w.n}刀/${w.frame}`);
    }
    // (b) s.expBase 回退：XY.State.expInfo 抛错时仍不崩且走 expBase.level
    const expInfo0 = XY.State.expInfo;
    XY.State.expInfo = () => { throw new Error('no state'); };
    try {
      const sc2 = bladeScene({ ring: null });
      sc2.expBase = { level: 40 };
      mountSyn(sc2);
      drawSyn(sc2);
      const b2 = realField.info().blades;
      assert.equal(b2.level, 40, '缺可用 XY.State 时应回退 s.expBase.level（实际 40）');
      assert.equal(b2.tier, 2, 'expBase 回退后 tier 应为 2');
      assert.equal(b2.wheel.n, 5, 'expBase 回退后应 5 刀');
      realField.stop();
    } finally { XY.State.expInfo = expInfo0; }
    // (c) 缺 XY.State 时 level=1 → tier1/4 刀（不崩）
    const State0 = XY.State;
    delete XY.State;
    try {
      const sc3 = bladeScene({});
      mountSyn(sc3); drawSyn(sc3);
      const b3 = realField.info().blades;
      assert.equal(b3.level, 1, '缺 XY.State 且无 expBase → level 应回退 1');
      assert.equal(b3.wheel.n, 4, '缺 State → tier1 → 4 刀');
      realField.stop();
    } finally { XY.State = State0; }
    // (d) 四人平均每秒攻击 2.5 次，5 次一圈：t 与 t+2 同相位、t+0.5 前进 90°
    state.level = 90;
    const sc4 = bladeScene();
    sc4.ring.next = sc4.t + 0.25;              // phase=.25 → preQ=0、hitQ=0 → spikes=0（半径窗无火花污染）
    mountSyn(sc4);
    const w4info = realField.info().blades;
    assert.equal(w4info.spikes, 0, '角度取证帧应无交击火花（spikes=0）');
    assert.equal(w4info.count, 14, '四人存活 → 6 把圈沿刀和 8 把本命刀');
    const t0 = sc4.t;
    const rec0 = drawSyn(sc4); const w0 = realField.info().blades.wheel;
    const a0 = inkAngles(rec0, w0, 3);
    const t1 = sc4.t += 0.5; sc4.ring.next = sc4.t + 0.25;
    const rec1 = drawSyn(sc4); const w1 = realField.info().blades.wheel;
    const a1 = inkAngles(rec1, w1, 3);
    const t2 = sc4.t += 1.5; sc4.ring.next = sc4.t + 0.25;   // 共 +2.0s
    const rec2 = drawSyn(sc4); const w2 = realField.info().blades.wheel;
    const a2 = inkAngles(rec2, w2, 3);
    assert.equal(a0.length, 6, '刀轮墨影层应给出 6 个独立刀心（实际 ' + a0.length + '）');
    assert.equal(a1.length, 6, 't+0.5 仍应 6 个刀心');
    assert.equal(a2.length, 6, 't+2 仍应 6 个刀心');
    for (let i = 0; i < 6; i++) {
      // 绝对角锚点：thk = t·TAU·rev + i·TAU/n（按刀身份而非排序集合，刃尖均分 60°）
      assert.ok(angDiff(a0[i], t0 * TAU2 * BR.rev + i * TAU2 / 6) <= 1e-9,
        `第 ${i} 把初始绝对角应=t₀·0.5圈/s+i·60°（偏差 ${(angDiff(a0[i], t0 * TAU2 * BR.rev + i * TAU2 / 6) * 180 / Math.PI).toFixed(6)}°）`);
      assert.ok(angDiff(a1[i], t1 * TAU2 * BR.rev + i * TAU2 / 6) <= 1e-9,
        `第 ${i} 把在 t+0.5 的绝对角应=t₁·0.5圈/s+i·60°（偏差 ${(angDiff(a1[i], t1 * TAU2 * BR.rev + i * TAU2 / 6) * 180 / Math.PI).toFixed(6)}°）`);
      assert.ok(angDiff(a2[i], t2 * TAU2 * BR.rev + i * TAU2 / 6) <= 1e-9,
        `第 ${i} 把在 t+2 的绝对角应=t₂·0.5圈/s+i·60°（偏差 ${(angDiff(a2[i], t2 * TAU2 * BR.rev + i * TAU2 / 6) * 180 / Math.PI).toFixed(6)}°）`);
      assert.ok(angDiff(a1[i] - Math.PI / 2, a0[i]) <= 1e-9,
        `t+0.5 第 ${i} 把应整 90°（偏差 ${(angDiff(a1[i] - Math.PI / 2, a0[i]) * 180 / Math.PI).toFixed(6)}°）`);
      assert.ok(angDiff(a2[i], a0[i]) <= 1e-9,
        `t+2 第 ${i} 把应回环同相位（偏差 ${(angDiff(a2[i], a0[i]) * 180 / Math.PI).toFixed(6)}°）`);
    }
    // 集合层面交叉验证（与上面刀身份判定等价但抗层序依赖）
    assert.ok(angSetDev(a2, a0) <= 1e-9, 't+2 角度集应与 t 集全等（集合层面）');
    assert.ok(angSetDev(a1, a0.map(x => nrmAng(x + Math.PI / 2))) <= 1e-9,
      't+0.5 角度集应等于 t 集 +90° 旋转集（集合层面）');
    assert.ok(w0.phase > 0 && w0.phase <= XY.BALANCE.ring.tick, 'phase 应∈(0, tk]');
    // 变速只影响后续增量，不能按新攻速重算前两秒的角度。
    const wu = realField.info().blades.heroes[1];
    const before = heroGroups(rec2, wu);
    assert.equal(before.length, 3, '变速前应取到悟空三把刀');
    sc4.team[3].hp = 0;
    sc4.haste = sc4.pierce = 1;
    const wuRev = 4 * 1.9 / 5, avgRev = (1.4 + 4 * 1.9 + 2 * 1.4) / 3 / 5;
    for (const dt of [0, .125]) {
      sc4.t = t2 + dt;
      const rec = drawSyn(sc4), b = realField.info().blades;
      assert.equal(b.heroes[1].rev, wuRev, '悟空攻速应叠加全队和个人加速');
      assert.equal(b.heroes[3].rev, 0, '阵亡英雄停转');
      assert.equal(b.wheel.rev, avgRev, '平均攻速只计存活三人');
      const angles = inkAngles(rec, b.wheel, 3), after = heroGroups(rec, b.heroes[1]);
      assert.equal(angles.length, a2.length);
      assert.equal(after.length, before.length);
      angles.forEach((a, i) => assert.ok(angDiff(a, a2[i] + dt * TAU2 * avgRev) <= 1e-9, `变速后 ${dt}s 圈沿刀 ${i} 应连续`));
      after.forEach((g, i) => assert.ok(angDiff(g.th, before[i].th + dt * TAU2 * wuRev) <= 1e-12, `变速后 ${dt}s 悟空刀 ${i} 应连续`));
    }
    // (e) 刀心半径与圈半径逐帧一致（含合成扩圈 rAdd 扫 0..rmax）
    let maxDev = 0;
    for (let k = 0; k <= 12; k++) {
      sc4.ringR = 24 + k * 1;                   // 直接注入半径变化（等价于 0.25s 坡道逐帧）
      sc4.t += 1 / 60; sc4.ring.next = sc4.t + 0.25;
      drawSyn(sc4);
      const iw = realField.info();
      maxDev = Math.max(maxDev, Math.abs(iw.blades.wheel.rpx - iw.ring.r * iw.view.w / 100));
    }
    assert.ok(maxDev <= 1e-9, `合成扩圈扫描中 |wheel.rpx−ringR×view.w/100| 最大 ${maxDev} 应 ≤ 1px（实测为零偏差）`);
    realField.stop();
    // (f) 刃光预兆：phase<.22 帧高光 α 高于 phase≥.22 帧（且 wheel.trail 同步）
    const sc5 = bladeScene({ dead: true });
    sc5.ring.next = sc5.t + 0.10;               // preQ = 1-0.10/0.22 = 0.5454…
    mountSyn(sc5);
    const recPre = drawSyn(sc5);
    const i5 = realField.info(), w5 = i5.blades.wheel;
    assert.equal(i5.blades.count, 6, '英雄全阵亡应只剩轮上 6 刀');
    assert.equal(w5.rev, 0, '英雄全阵亡刀轮应停转');
    const preQ = 1 - 0.10 / BR.pre;
    const gPre = layersAt(recPre, w5, 0, 3).gloss;
    assert.equal(gPre.length, 1, '预兆帧高光层应恰 1 次');
    assert.ok(Math.abs(gPre[0].alpha - (BR.alphaGloss + BR.gloss * preQ)) <= 1e-9, `预兆帧高光 α 应 .55+.15×preQ=${(BR.alphaGloss + BR.gloss * preQ).toFixed(6)}（实际 ${gPre[0].alpha}）`);
    assert.ok(Math.abs(w5.trail - (0.18 + 0.30 * preQ)) <= 1e-9, `预兆帧 wheel.trail 应 .18+.30×preQ（实际 ${w5.trail}）`);
    sc5.ring.next = sc5.t + 0.25;               // preQ=0
    const recIdle = drawSyn(sc5);
    const w5b = realField.info().blades.wheel;
    const gIdle = layersAt(recIdle, w5b, 0, 3).gloss;
    assert.ok(Math.abs(gIdle[0].alpha - BR.alphaGloss) <= 1e-12, `非预兆帧高光 α 应 .55（实际 ${gIdle[0].alpha}）`);
    assert.ok(gPre[0].alpha > gIdle[0].alpha, `预兆帧高光 α ${gPre[0].alpha} 应高于非预兆帧 ${gIdle[0].alpha}`);
    assert.equal(w5b.trail, 0, 'preQ=0 时 wheel.trail 应 0（无相位刃光）');
    assert.ok(Math.abs(recIdle.length - recPre.length) === 2, '预兆帧应比非预兆帧多 2 次 bladeArc 相位刃光');
    realField.stop();
    console.log(`  刀轮契约：${rows.join(' / ')}；三层结构/白 tint 直取主图集/无 lighter/零 1280；t+0.5 前进 90°、t+2 回环；扩圈扫描 max |rpx−Rpx|=${maxDev.toExponential(1)}px；预兆高光 α ${gPre[0].alpha.toFixed(6)} > ${gIdle[0].alpha.toFixed(6)}`);
  } finally { state.level = savedLevel; }
}

/* ── 16) 12 技能附魔（真实 XY.Battle cast）+ 优先级短路 + 轨道/主色系数 ── */
function testBladeBuffs() {
  const savedLevel = state.level;
  const cast = (hero, idx) => { press({ do: 'select', id: hero }); press({ do: 'skill', id: String(idx) }); };
  const buffs = () => realField.info().blades.heroes;
  const withSolo = fn => {   // 单人前 3 难 → 普度走 solo 光形态（与 §4 同法）
    const team4 = battle.team, id0 = battle.id;
    battle.team = [battle.team.find(h => h.id === 'tang')];
    battle.id = 3;
    try { return fn(); } finally { battle.team = team4; battle.id = id0; }
  };
  const farFoe = () => { const inf = XY.Field.info(); return [mkFoe(inf.ring.x, 16, 1e9, { root: 1e9 })]; };
  const hitCount = {};
  const seen = new Set();
  try {
    state.level = 90;
    // (A) 逐技能真实 cast → heroes[].buff / .ring 查表
    const cases = [
      ['tang', 0, 'tang', 'heal', 'rAdd'],
      ['tang', 1, 'tang', 'barrier', 'guard'],
      ['tang', 2, 'tang', 'pudu', 'rAdd'],
      ['wukong', 0, 'wukong', 'dash', 'form'],
      ['wukong', 1, 'wukong', 'rush', 'edges'],
      ['wukong', 2, 'wukong', 'combo', 'tickMul'],
      ['bajie', 0, 'bajie', 'water', 'form'],
      ['bajie', 1, 'bajie', 'thunder', 'form'],
      ['bajie', 2, 'bajie', 'bombard', 'bursts'],
      ['sha', 0, 'sha', 'taunt', 'guard'],
      ['sha', 1, 'sha', 'circle', 'form'],
      ['sha', 2, 'sha', 'reflect', 'hero']
    ];
    for (const [hero, idx, wid, wantBuff, wantRing] of cases) {
      setupNormal();
      battle.foes = farFoe();
      step(1);
      assert.ok(buffs().every(h => h.buff === null), `${hero} 施法前应无附魔`);
      cast(hero, idx);
      step(1);
      const id = battle.team.find(h=>h.id===hero).skills[idx].id;
      assert.deepEqual(Object.keys(battle.ring.casts),[id],`${id} 仅触发自己的圈内特效`);
      const hs = buffs();
      const me = hs.find(h => h.id === wid);
      assert.equal(me.buff, wantBuff, `${hero} 技能${idx} → ${wid}.buff 应 ${wantBuff}（实际 ${me.buff}）`);
      assert.equal(me.ring, wantRing, `${wantBuff} 驱动字段应为 ${wantRing}（实际 ${me.ring}）`);
      assert.equal(me.n, BR.heroes[wid], `${wid} 存活时 n 应 ${BR.heroes[wid]}`);
      if (id==='jiuchi') {
        const first = battle.ring.casts.jiuchi;
        const shots = [first];
        for (let frame=0; frame<100; frame++) {
          step(1);
          const fx = battle.ring.casts.jiuchi;
          if (fx !== shots[shots.length-1]) shots.push(fx);
        }
        assert.deepEqual(shots.map(fx=>fx.shot), [1,2,3,4]);
        shots.forEach((fx,i)=>assert.ok(Math.abs(fx.at-first.at-i*.8)<=FRAME_MS/1000, '轰击特效应与每次脉冲同步'));
      }
      seen.add(wantBuff);
      hitCount[wantBuff] = (hitCount[wantBuff] || 0) + 1;
    }
    // (B) light 附魔：单人普度（solo 分支）→ 仍走真实 cast
    setupNormal();
    battle.foes = farFoe();
    step(1);
    withSolo(() => { cast('tang', 2); });
    step(1);
    assert.equal(realField.info().ring.form, 'light', 'solo 普度应置 ring.form=light');
    const lightH = buffs().find(h => h.id === 'tang');
    assert.equal(lightH.buff, 'light', 'solo 普度 → tang.buff 应 light（实际 ' + lightH.buff + '）');
    assert.equal(lightH.ring, 'form', 'light 驱动字段应为 form');
    seen.add('light');
    assert.equal(seen.size, 13, `附魔覆盖应为 13 种（12 技能 + solo light），实际 ${seen.size}`);
    // (C) 优先级短路：tang heal(7.2) > pudu(4.8) > barrier；wukong combo > rush > dash；sha reflect > taunt > circle
    setupNormal();
    battle.foes = farFoe();
    step(1);
    cast('tang', 1);                                   // 先护身（bell）
    cast('tang', 0);                                   // 再甘露（rAdd .30）→ 应 heal
    step(1);
    assert.equal(buffs().find(h => h.id === 'tang').buff, 'heal', 'tang 同时具备 bell+rAdd.30 应短路取 heal');
    assert.equal(buffs().find(h => h.id === 'sha').buff, null, 'bell 不应误触 sha（sha 只认 sand）');
    setupNormal();
    battle.foes = farFoe();
    step(1);
    cast('wukong', 1);                                 // rush：spike + slow
    cast('wukong', 2);                                 // combo：spike + tickMul
    step(1);
    const wu = buffs().find(h => h.id === 'wukong');
    assert.equal(wu.buff, 'combo', 'wukong 同时具备 tick/spike+slow 应短路取 combo');
    press({ do:'select', id:'sha' });
    step(1);
    assert.equal(buffs().find(h => h.id === 'sha').buff, 'circle', '切换主控后 spike 阵形下 sha 应回退 circle');
    setupNormal();
    battle.foes = farFoe();
    step(1);
    cast('sha', 0);                                    // taunt：sand
    cast('sha', 2);                                    // reflect：reflectUntil + spike
    step(1);
    const sh = buffs().find(h => h.id === 'sha');
    assert.equal(sh.buff, 'reflect', 'sha 同时具备 reflect/sand/spike 应短路取 reflect');
    assert.equal(sh.ring, 'hero', 'reflect 驱动字段应为 hero');
    // (D) 阵亡不绘：sha 阵亡 → n=0 / orbRpx=0 / buff=null
    setupNormal();
    battle.foes = farFoe();
    step(1);
    cast('sha', 0);
    const shaU = battle.team.find(h => h.id === 'sha');
    shaU.hp = 0;
    step(1);
    const shaH = buffs().find(h => h.id === 'sha');
    assert.equal(shaH.n, 0, '阵亡英雄 n 应 0（实际 ' + shaH.n + '）');
    assert.equal(shaH.orbRpx, 0, '阵亡英雄 orbRpx 应 0');
    assert.equal(shaH.buff, null, '阵亡英雄 buff 应 null（不判附魔）');
    assert.ok(realField.info().blades.count <= 14, '阵亡后总刀数仍应 ≤14');
    XY.Battle.stop();
    // (E) 轨道系数与主色（合成场景几何不变 → 比值精确）
    const baseOf = ring => {
      const sc = bladeScene({ ring });
      mountSyn(sc);
      drawSyn(sc);
      const hs = realField.info().blades.heroes;
      realField.stop();
      return hs;
    };
    const plain = baseOf(null);
    const bell = baseOf({ guard: 'bell', guardUntil: 1e9 });
    const sand = baseOf({ guard: 'sand', guardUntil: 1e9 });
    const water = baseOf({ form: 'water', formUntil: 1e9 });
    const spikeSlow = baseOf({ form: 'spike', formUntil: 1e9, edges: { slow: { dur: 5, until: 1e9 }, root: null, bleed: null } });
    const lightF = baseOf({ form: 'light', formUntil: 1e9 });
    const thunderF = baseOf({ form: 'thunder', formUntil: 1e9 });
    const bTan = plain.find(h => h.id === 'tang').orbRpx, aTan = bell.find(h => h.id === 'tang').orbRpx;
    assert.ok(Math.abs(aTan / bTan - 1.15) <= 1e-9, `barrier 轨道系数应 1.15（实际 ${(aTan / bTan).toFixed(9)}）`);
    assert.equal(bell.find(h => h.id === 'tang').buff, 'barrier', 'bell → tang barrier');
    const bBa = plain.find(h => h.id === 'bajie').orbRpx, aBa = water.find(h => h.id === 'bajie').orbRpx;
    assert.ok(Math.abs(aBa / bBa - 1.08) <= 1e-9, `water 轨道系数应 1.08（实际 ${(aBa / bBa).toFixed(9)}）`);
    assert.equal(water.find(h => h.id === 'bajie').buff, 'water', 'water 形 → bajie water');
    assert.equal(water.find(h => h.id === 'wukong').buff, null, 'water 不应误触 wukong');
    assert.equal(sand.find(h => h.id === 'sha').color, 0xc68d4a, 'taunt 主色应 0xc68d4a（实际 0x' + sand.find(h => h.id === 'sha').color.toString(16) + '）');
    assert.equal(sand.find(h => h.id === 'sha').buff, 'taunt', 'sand → sha taunt');
    assert.equal(spikeSlow.find(h => h.id === 'wukong').buff, 'rush', 'spike+slow → wukong rush');
    assert.equal(spikeSlow.find(h => h.id === 'sha').buff, 'circle', 'spike → sha circle');
    assert.equal(lightF.find(h => h.id === 'tang').buff, 'light', 'form light → tang light');
    assert.equal(thunderF.find(h => h.id === 'bajie').buff, 'thunder', 'form thunder → bajie thunder');
    // thunder 附魔的高光脉动与拖尾加速不改变刀数/总预算
    assert.ok(thunderF.every(h => Number.isFinite(h.orbRpx) && h.orbRpx > 0), '附魔后轨道半径应仍为正有限值');

    /* ── (F) m2（评审 T2 收口）附魔数值硬断言：拖尾角覆盖表 / 本命刀高光 α / combo 半相位影 / pudu 掠光 ──
     * 取证链：drawImage 记录带 rot/tint（本次 harness 补）⇒ 可反解 field.js:856 的 ang−dir×trailAng
     * 与 :860/:863/:799 的新发射点；全部为硬断言，容差 ≤1e-9（角度）/1e-12（α）。 */
    const R0 = XY.BALANCE.ring.r0 || 24;
    const fxScene = (ring, o) => {
      const opt = o || {};
      const t = opt.t != null ? opt.t : 0.20;      // t=.20 → ph=.30 ≥ BLADE.pre(.22) → 无相位刃光，hero 拖尾不会被 maxTrail=12 截
      const sc = bladeScene({ t, ring });
      if (opt.hero && opt.hero.id) Object.assign(sc.team.find(x => x.id === opt.hero.id), opt.hero.patch);
      mountSyn(sc);
      const rec = drawSyn(sc);
      const inf = realField.info();
      realField.stop();
      return { sc, t, rec, inf };
    };
    const RU = { form: 'spike', formUntil: 1e9, edges: { slow: { dur: 5, until: 1e9 }, root: null, bleed: null } };
    const RS = { form: 'spike', formUntil: 1e9 };
    const RW = { form: 'water', formUntil: 1e9, bursts: [{ at: 1e9 }] };
    const trailRows = [
      ['无附魔', null, {}],
      ['rush', RU, { wukong: BR.trailOverride.rush }],
      ['dash', RS, { wukong: BR.trailOverride.dash }],
      ['bombard', RW, { bajie: BR.trailOverride.bombard }],
      ['heal', { rUntil: 1e9, rAdd: R0 * .30 }, { tang: BR.trailOverride.heal }],
      ['combo（无覆盖→本命）', { tickMul: 2, tickUntil: 1e9 }, {}],
      ['light（无覆盖→本命）', { form: 'light', formUntil: 1e9 }, {}]
    ];
    const trailLog = [];
    for (const [label, ring, over] of trailRows) {
      const { rec, inf, t } = fxScene(ring);
      const idxOf = id => inf.blades.heroes.findIndex(h => h.id === id);
      for (const h of inf.blades.heroes) {
        const want = over[h.id] != null ? over[h.id] : BR.heroTrail[h.id];
        const gs = heroGroups(rec, h);
        assert.equal(gs.length, h.n, `${label}：${h.id} 本命刀四层组（ink+body+gloss 同点）应恰 ${h.n} 组（实测 ${gs.length}）`);
        for (const g of gs) {
          assert.ok(g.trail, `${label}：${h.id} 每把本命刀应有 1 枚拖尾（maxTrail=12 未触顶）`);
          assert.ok(Math.abs(g.trail.rot - (g.body.rot - h.dir * want)) <= 1e-9,
            `${label}：${h.id} 拖尾角应=ang−dir×${want}（实测偏差 ${(g.trail.rot - (g.body.rot - h.dir * want)).toExponential(2)}）`);
        }
        if (label === '无附魔') {                       // 几何身份：所有把共一个英雄中心、半径严格=orbRpx、角=dir×2π×rev×t+idx×2π/4+k×2π/n
          let maxCd = 0, maxRd = 0, maxAd = 0;
          for (const g of gs) {
            maxCd = Math.max(maxCd, Math.hypot(g.hx - gs[0].hx, g.hy - gs[0].hy));
            maxRd = Math.max(maxRd, Math.abs(Math.hypot(g.px - g.hx, (g.py - g.hy) / BR.squash) - h.orbRpx));
            const k = (gs.indexOf(g));
            maxAd = Math.max(maxAd, angDiff(g.th, h.dir * TAU2 * h.rev * t + idxOf(h.id) * TAU2 / 4 + k * TAU2 / h.n));
          }
          assert.ok(maxCd <= 1e-6, `${h.id} 的 ${gs.length} 把刀应绕同一英雄中心（反解中心最大偏差 ${maxCd.toExponential(2)}px）`);
          assert.ok(maxRd <= 1e-9, `${h.id} 刀心到反解英雄中心的半径应严格=orbRpx=${h.orbRpx}（偏差 ${maxRd.toExponential(2)}）`);
          assert.ok(maxAd <= 1e-12, `${h.id} 轨道角应=dir×2π×rev×t+idx×90°+k×2π/n（最大偏差 ${(maxAd * 180 / Math.PI).toFixed(9)}°）`);
        }
        trailLog.push(`${label}/${h.id}:${want}`);
      }
    }
    // (F2) 本命刀 gloss α：基 .55 / light与reflect .85 / thunder .55+.35|sin(t·50)| / attack 期 +.35×clamp((attackUntil−t)/.24)
    const glossRows = [
      ['无附魔', null, {}, { tang: BR.alphaGloss, wukong: BR.alphaGloss, bajie: BR.alphaGloss, sha: BR.alphaGloss }],
      ['light', { form: 'light', formUntil: 1e9 }, {}, { tang: BR.glossHi, wukong: BR.alphaGloss, bajie: BR.alphaGloss, sha: BR.alphaGloss }],
      ['reflect', null, { id: 'sha', patch: { reflectUntil: 1e9 } }, { tang: BR.alphaGloss, wukong: BR.alphaGloss, bajie: BR.alphaGloss, sha: BR.glossHi }],
      ['attack 半窗', null, { id: 'wukong', patch: { attackUntil: 0.20 + 0.12 } }, { tang: BR.alphaGloss, wukong: BR.alphaGloss + BR.attackHi * 0.5, bajie: BR.alphaGloss, sha: BR.alphaGloss }],
      ['attack 上钳', null, { id: 'sha', patch: { attackUntil: 0.20 + 0.48 } }, { tang: BR.alphaGloss, wukong: BR.alphaGloss, bajie: BR.alphaGloss, sha: Math.min(1, BR.alphaGloss + BR.attackHi) }]
    ];
    for (const [label, ring, hero, exp] of glossRows) {
      const { rec, inf } = fxScene(ring, { hero });
      for (const h of inf.blades.heroes) {
        const gs = heroGroups(rec, h);
        assert.equal(gs.length, h.n, `${label}：${h.id} 四层组应 ${h.n} 组`);
        for (const g of gs) {
          assert.ok(Math.abs(g.gloss.alpha - exp[h.id]) <= 1e-12,
            `${label}：${h.id} 本命刀 gloss α 应 ${exp[h.id]}（实测 ${g.gloss.alpha}）`);
        }
      }
    }
    // thunder：8Hz 脉动非常量（取两个不同 t 各自等于公式，且两者不相等）
    const th1 = fxScene({ form: 'thunder', formUntil: 1e9 }, { t: 0.20 });
    const th2 = fxScene({ form: 'thunder', formUntil: 1e9 }, { t: 0.26 });
    const thExp = t => Math.min(1, BR.alphaGloss + BR.thunderHi * Math.abs(Math.sin(t * 50)));
    const thA = heroGroups(th1.rec, th1.inf.blades.heroes.find(h => h.id === 'bajie'));
    const thB = heroGroups(th2.rec, th2.inf.blades.heroes.find(h => h.id === 'bajie'));
    assert.equal(thA.length, BR.heroes.bajie, 'thunder：bajie 四层组应 2 组');
    for (const g of thA) assert.ok(Math.abs(g.gloss.alpha - thExp(0.20)) <= 1e-12, `thunder t=.20 gloss α 应 .55+.35|sin(10)|=${thExp(0.20).toFixed(12)}（实测 ${g.gloss.alpha}）`);
    for (const g of thB) assert.ok(Math.abs(g.gloss.alpha - thExp(0.26)) <= 1e-12, `thunder t=.26 gloss α 应 .55+.35|sin(13)|=${thExp(0.26).toFixed(12)}（实测 ${g.gloss.alpha}）`);
    assert.notEqual(thA[0].gloss.alpha, thB[0].gloss.alpha, 'thunder gloss α 应随 t 脉动（非常量，与 designer「8Hz 闪烁」同口径）');
    assert.ok(Math.abs(thA[0].gloss.alpha - thA[1].gloss.alpha) <= 1e-12, '同帧 bajie 两把刀 gloss α 应相同');
    // (F3) combo 半相位影：逐把 1 枚（bladeMoon、α .35、角 θ−π/n、中心在英雄轨道半径上）+ 中心刃光 1 枚 α .5
    const cb = fxScene({ tickMul: 2, tickUntil: 1e9 });
    const wuH = cb.inf.blades.heroes.find(h => h.id === 'wukong');
    assert.equal(wuH.buff, 'combo', 'combo 场景 wukong buff 应 combo');
    const cbG = heroGroups(cb.rec, wuH);
    assert.equal(cbG.length, 3, `combo：wukong n=3 应解析出 3 组四层（实测 ${cbG.length}）`);
    let ghostAll = 0;
    for (const h of cb.inf.blades.heroes) {
      // 影身份：bladeMoon size×size、α .35、tint=本命主色（ink 层是 size*1.12 且 tint 0x29152a，不会混淆）
      const size = Math.max(BR.heroSizeFloor, h.orbRpx * BR.heroSizeK);
      const gh = cb.rec.filter(d => d.cw === TILE && Math.abs(d.sw - size) <= 1e-9 &&
        Math.abs(d.sh - size) <= 1e-9 && Math.abs(d.alpha - BR.alphaInk) <= 1e-12 && d.tint === h.color);
      ghostAll += gh.length;
      assert.equal(gh.length, h.id === 'wukong' ? h.n : 0,
        `combo：${h.id} 半相位影应 ${h.id === 'wukong' ? h.n + ' 枚（逐把 1 枚）' : '0 枚（非 combo）'}（实测 ${gh.length}）`);
    }
    assert.equal(ghostAll, 3, `combo：全场半相位影总数应恰=wukong n=3（实测 ${ghostAll}）`);
    for (const g of cbG) {
      const sTh = g.th - Math.PI / wuH.n;
      const gx = g.hx + Math.cos(sTh) * wuH.orbRpx, gy = g.hy + Math.sin(sTh) * wuH.orbRpx * BR.squash;
      const gh = blitsAt(cb.rec, gx, gy, g.size, g.size, BR.alphaInk, wuH.color);
      assert.equal(gh.length, 1, `combo：第 ${cbG.indexOf(g)} 把应在 θ−π/3 处恰 1 枚影（实测 ${gh.length}）`);
      assert.ok(Math.abs(angDiff(nrmAng(gh[0].rot - Math.PI), sTh)) <= 1e-12, `combo：影角应=θ−π/n（偏差 ${(angDiff(nrmAng(gh[0].rot - Math.PI), sTh) * 180 / Math.PI).toFixed(9)}°）`);
      assert.ok(Math.abs(Math.hypot(gh[0].tx - g.hx, (gh[0].ty - g.hy) / BR.squash) - wuH.orbRpx) <= 1e-9,
        'combo：影中心应在英雄轨道半径上（非英雄中心）');
      assert.ok(Math.hypot(gh[0].tx - g.hx, gh[0].ty - g.hy) > 10,
        `combo：影不应落在英雄中心（实测距中心 ${Math.hypot(gh[0].tx - g.hx, gh[0].ty - g.hy).toFixed(3)}px）`);
      // 中心刃光：field.js:863 blitB('bladeArc',hx,hy,size*1.6,size*.6,.5,t*3,h.ct)
      const mid = blitsAt(cb.rec, g.hx, g.hy, g.size * 1.6, g.size * .6, .5, BR.ct.wukong);
      assert.ok(mid.length >= 1, 'combo：英雄中心应有 1 枚刃光（α .5）');
      assert.ok(Math.abs(mid[0].rot - cb.t * 3) <= 1e-12, `combo：中心刃光角应=t×3（实测 ${mid[0].rot}）`);
    }
    assert.equal(blitsAt(cb.rec, cbG[0].hx, cbG[0].hy, cbG[0].size * 1.6, cbG[0].size * .6, .5, BR.ct.wukong).length, 1,
      'combo：中心刃光全场应恰 1 枚（不随 n 叠加）');
    // (F4) pudu 额外高光掠光：1 枚 bladeArc（α .8 / size*1.6×size*.6 / tint 0xffd45e / 角 −t×1.4）+ 1 枚 star
    const pd = fxScene({ rUntil: 1e9, rAdd: R0 * .20 });
    const tgH = pd.inf.blades.heroes.find(h => h.id === 'tang');
    assert.equal(tgH.buff, 'pudu', 'pudu 场景 tang buff 应 pudu');
    const pdG = heroGroups(pd.rec, tgH);
    assert.equal(pdG.length, 1, 'pudu：tang n=1 应解析 1 组');
    assert.ok(Math.abs(pdG[0].trail.rot - (pdG[0].body.rot - tgH.dir * BR.heroTrail.tang)) <= 1e-9,
      'pudu：无覆盖 buff → 拖尾角应回退本命 .45');
    const pArc = blitsAt(pd.rec, pdG[0].hx, pdG[0].hy, pdG[0].size * 1.6, pdG[0].size * .6, .8, 0xffd45e);
    assert.equal(pArc.length, 1, `pudu：额外高光掠光应恰 1 枚（实测 ${pArc.length}）`);
    assert.ok(Math.abs(pArc[0].rot + pd.t * 1.4) <= 1e-12, `pudu：掠光角应=−t×1.4（实测 ${pArc[0].rot}）`);
    assert.equal(pArc[0].tint, 0xffd45e, 'pudu：掠光 tint 应 0xffd45e（BLADE_WARM_OLD 的 bladeArc 邻帧色）');
    const pStar = blitsAt(pd.rec, pdG[0].hx, pdG[0].hy - pdG[0].size * 2, pdG[0].size * 1.2, pdG[0].size * 1.2, .7, 0xffd45e);
    assert.equal(pStar.length, 1, `pudu：星芒 star 应恰 1 枚于英雄上方 2×size（实测 ${pStar.length}）`);
    assert.ok(Math.abs(pStar[0].rot - pd.t * 1.4) <= 1e-12, 'pudu：star 角应=t×1.4');
    for (const h of pd.inf.blades.heroes) {
      if (h.id === 'tang') continue;
      const gs = heroGroups(pd.rec, h);
      const size = Math.max(BR.heroSizeFloor, h.orbRpx * BR.heroSizeK);
      assert.equal(blitsAt(pd.rec, gs[0].hx, gs[0].hy, size * 1.6, size * .6, .8, 0xffd45e).length, 0,
        `pudu：${h.id} 中心不应有掠光（eng==='pudu' 仅 tang）`);
    }
    const atkHalf = BR.alphaGloss + BR.attackHi * 0.5, atkClamp = Math.min(1, BR.alphaGloss + BR.attackHi);
    console.log(`  附魔m2：拖尾角覆盖表 ${trailRows.length} 场景×4 人逐把零偏差（${trailLog.slice(0, 4).join(' ')} …）；gloss α 基 ${BR.alphaGloss}/light·reflect ${BR.glossHi}/thunder 脉动 ${thA[0].gloss.alpha.toFixed(6)}≠${thB[0].gloss.alpha.toFixed(6)}/attack ${atkHalf}→上钳 ${atkClamp}；combo 影 ${ghostAll} 枚+中心刃光 1 枚；pudu 掠光 1 枚+star 1 枚`);
    console.log(`  附魔：12 技能真实 cast 逐条命中（heal/barrier/pudu/dash/rush/combo/water/thunder/bombard/taunt/circle/reflect）+ solo light = 13 态；优先级短路 tang/wukong/sha 三组通过；阵亡豁免；barrier 1.15 / water 1.08 / taunt 主色 0xc68d4a`);
  } finally { state.level = savedLevel; }
}
/* ── 17) 碰撞四态（A 进入 / B 预兆 / C tick 命中 / D 退出残光）+ foeRings 新字段语义 ── */
function testBladeCollision() {
  const savedLevel = state.level;
  state.level = 90;
  const RR = 24, ASP = 712 / 400, tk = XY.BALANCE.ring.tick;
  const d2r = d => d * Math.PI / 180;
  // 与 contactPlan 同式的贴圈判据：hypot(dx,dy·asp) ≤ ringR + foeR(kind)（pad=0 即恰外切）
  const place = (f, kind, dg, pad) => {
    const D = RR + XY.foeR(kind) + (pad || 0);
    f.x = 50 + D * Math.cos(d2r(dg));
    f.y = 50 + D * Math.sin(d2r(dg)) / ASP;
    return f;
  };
  const mkAt = (kind, dg, seq, pad, extra) =>
    place(Object.assign(mkSynFoe(0, 0, kind, seq), extra || {}), kind, dg, pad);
  const ringOf = seq => realField.info().foeRings.find(f => f.seq === seq);
  const blitAt = (rec, pt, w, h, alpha) => rec.filter(d =>
    Math.hypot(d.tx - pt.x, d.ty - pt.y) <= 1e-6 &&
    Math.abs(d.sw - w) <= 1e-6 && Math.abs(d.sh - h) <= 1e-6 &&
    Math.abs(d.alpha - alpha) <= 1e-9).length;
  try {
    /* (0) 静态守卫（架构 §D 对 §13 行的要求落在此处；R2 收口：随生产提交 c23353c 删除 liveSparks/touchFx 而同步收紧）：
     *     刀族纯表现 → 不得新增音频调用；touchFx 死 Map 已整体删除；liveSparks 恒真死门禁已删（架构 line 212 修订）。 */
    const fieldSrc = fs.readFileSync(path.join(__dirname, '../demo/js/field.js'), 'utf8');
    const fieldCode = fieldSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[^:]\/\/[^\n]*/g, '');   // 去注释：只审计代码（修订说明里允许出现旧名）
    assert.ok(!/XY\.Sound|Sound\.play/.test(fieldSrc), 'field.js 不得新增音频调用（触圈叮噹仍唯一由 battle/audio 侧触发）');
    assert.ok(!/touchFx/.test(fieldCode), 'touchFx 应已被整体删除（m5/架构 M4：只写不读的死 Map，状态由 bladeFx+sweepTouch 承担）——比旧的「仅禁 .set(」更严');
    assert.ok(!/liveSparks/.test(fieldCode), 'BLADE.liveSparks 死门禁应已从代码中删除（M3：maxSpikes=3 是唯一上限）');
    assert.ok(!/Math\.random/.test(fieldSrc), 'field.js 不得引入随机（确定性回放前提）');

    /* ── (1) A 段：进入上升沿 ── */
    const f = mkAt('normal', 20, 11, 3);              // 起帧在圈外
    const f2 = mkAt('normal', 150, 12, 3);            // 稍后用于 D 段
    const sc = bladeScene({ t: 0, foes: [f, f2] });
    mountSyn(sc);
    let rec = drawSyn(sc), b = realField.info().blades, fr = ringOf(11);
    const blitsOut = b.blits;
    assert.equal(fr.contact, false, '圈外怪 contact 应 false');
    assert.equal(fr.touch, 0, '圈外怪 touch 应 0');
    assert.equal(fr.impactQ, 0, '圈外怪 impactQ 应 0');
    assert.equal(fr.preQ, 0, '圈外怪 preQ 应 0（未贴圈不吃相位预兆）');
    assert.equal(fr.exitFade, 0, '圈外怪 exitFade 应 0');
    assert.equal(fr.spark, false, '圈外怪不应占交击槽');
    assert.equal(b.spikes, 0, '无贴圈怪时 spikes 应 0');
    place(f, 'normal', 20, 0); sc.t = 0.10;
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(11);
    assert.equal(fr.contact, true, '贴圈非 scroll 怪 contact 应 true');
    assert.ok(Math.abs(fr.touch - (sc.t - 0.10)) <= 1e-12, '首帧 touch 应 = t−a0 = 0');
    assert.equal(fr.impactQ, 1, '进入首帧 impactQ 应 1（A 段起点）');
    assert.equal(fr.whiteA, 1, 'whiteA 应 = max(hitAlive,impactQ) = 1');
    assert.equal(fr.spark, true, '进入帧应占 1 个交击槽');
    assert.equal(b.spikes, 1, 'spikes 应恰为获槽数 1');
    let p = tangentPx(sc, f), rpx = XY.foeR('normal') * 400 / 100;
    assert.equal(blitAt(rec, p, rpx * .9 * 1.3, rpx * .9 * 1.3, .55 + .2 * Math.sin(sc.t * 8.2)), 1,
      'A 段火花应实发 1 枚（尺寸 rpx·0.9·(1+0.3·max(impactQ,preQ))）');
    assert.equal(blitAt(rec, p, rpx * 1.9, rpx * .7, .25 + .35 * fr.impactQ), 1, 'A 段刃光应实发 1 枚');
    assert.equal(b.blits - blitsOut, 2, 'A 段进入帧相对圈外应恰增 2 次发射（火花+刃光）');
    // 上升沿递减（enter=.15）
    sc.t = 0.15; rec = drawSyn(sc); fr = ringOf(11); b = realField.info().blades;
    assert.ok(fr.impactQ > 0 && fr.impactQ < 1, 'A 段中段 impactQ 应∈(0,1)');
    assert.ok(Math.abs(fr.impactQ - (1 - (0.15 - 0.10) / 0.15)) <= 1e-12, 'impactQ 应线性 = 1−(t−a0)/enter');
    assert.ok(Math.abs(fr.touch - (0.15 - 0.10)) <= 1e-12, 'touch 应 = 连续接触秒 t−a0');
    assert.equal(fr.whiteA, fr.impactQ, 'hitAlive=0 时 whiteA 应恒等 impactQ');
    sc.t = 0.26; rec = drawSyn(sc); fr = ringOf(11); b = realField.info().blades;
    assert.equal(fr.impactQ, 0, 'A 段过 enter=0.15 后 impactQ 应 0');
    assert.equal(fr.spark, false, 'A 段结束后应释放交击槽');
    assert.equal(b.spikes, 0, 'A 段结束后 spikes 应 0');
    assert.equal(fr.whiteA, 0, '无命中无进入时 whiteA 应 0');

    /* ── (2) B 段：tick 预兆（相位刃光 + foeRings.preQ）── */
    sc.t += 0.02; sc.ring.next = sc.t + 0.08;      // 先推进时钟再排相位 ⇒ phase 恰 = 0.08
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(11);
    const w = b.wheel;
    assert.ok(Math.abs(fr.preQ - (1 - 0.08 / BR.pre)) <= 1e-12, `贴圈怪 preQ 应 = 1−phase/pre（实际 ${fr.preQ} / 期望 ${1 - 0.08 / BR.pre}）`);
    assert.equal(w.trail, .18 + .30 * fr.preQ, 'wheel.trail 应 = 相位刃光实发 α = .18+.30·preQ');
    const size = bladeSize(w.rpx, 3);
    const trails = rec.filter(d => Math.abs(d.sw - size * 1.5) <= 1e-6 && Math.abs(d.sh - size * .55) <= 1e-6);
    assert.equal(trails.length, 2, '相位刃光应恰 2 枚');
    assert.ok(trails.every(d => Math.abs(d.alpha - w.trail) <= 1e-12), '相位刃光 α 应等于 wheel.trail');
    assert.ok(trails.every(d => Math.abs(Math.hypot(d.tx - w.cx, d.ty - w.cy) - w.rpx * BR.arcR) <= 1e-6),
      '相位刃光半径应 = Rpx·arcR(1.06)（与刀心分离，不污染 Rpx 半径窗）');
    assert.equal(ringOf(12).preQ, 0, '同帧圈外怪 preQ 必须 0（preQ 只在贴圈时吃相位）');
    sc.t += 0.01; sc.ring.next = sc.t + 0.01; rec = drawSyn(sc); b = realField.info().blades;
    assert.ok(Math.abs(b.wheel.trail - (.18 + .30 * (1 - 0.01 / BR.pre))) <= 1e-12, '预兆峰值 α 应随 phase 单调');
    assert.ok(b.wheel.trail > w.trail, 'phase 越小预兆越强');

    /* ── (3) C 段：tick 命中（hitQ 独立获槽 + hitAlive/whiteA）──
     * 相位语义（nextPhase）：preQ=phase<0.22 ? 1−phase/0.22 : 0；hitQ=(tk−phase)<0.24 ? 1−(tk−phase)/0.24 : 0（tk=0.5）
     * ⇒ 取 phase=0.24 得到「无 A 段（impactQ=0）、无 B 段（preQ=0）、无 C 段（hitQ=0）」的中性帧，
     *   再取 phase=tk（since=0 ⇒ hitQ=1）得到纯 C 段帧；两帧同一 t，差值只可能来自 hitQ 获槽。 */
    sc.t += 0.02; sc.ring.next = sc.t + 0.24;             // 中性相位：preQ=hitQ=0
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(11);
    const blitsNoHit = b.blits;
    assert.ok(Math.abs(fr.preQ) <= 1e-12, 'phase=0.24(>pre 0.22) 时 preQ 应 0');
    assert.equal(fr.impactQ, 0, 'A 段已过 enter=0.15，impactQ 应 0');
    assert.equal(fr.hitAlive, 0, '未命中时 hitAlive 应 0');
    assert.equal(fr.whiteA, 0, '三态皆无时 whiteA 应 0');
    assert.equal(fr.spark, false, 'impactQ=0 且 hitQ=0 时不应占交击槽');
    assert.equal(b.spikes, 0, '中性帧 spikes 应 0');
    assert.equal(fr.contact, true, '中性帧仍贴圈，contact 应 true（占槽与 contact 是两个判据）');
    sc.ring.next = sc.t + tk;                             // phase=tk → since=0 → hitQ=1、preQ=0
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(11);
    assert.equal(fr.preQ, 0, 'phase=tk 时 preQ 应 0');
    assert.equal(fr.impactQ, 0, 'phase=tk 不改变 impactQ（A 段与 C 段解耦）');
    assert.equal(fr.hitAlive, 0, 'hitQ 不写入 hitAlive（后者来自真实命中记录 hitUntil）');
    assert.equal(fr.whiteA, 0, 'whiteA 不含 hitQ（仅 max(hitAlive,impactQ)）');
    assert.equal(fr.spark, true, 'hitQ>0 应独立获槽（C 段不依赖 A 段上升沿，也不依赖 whiteA）');
    assert.equal(b.spikes, 1, 'C 段 spikes 应为 1');
    f.hitUntil = sc.t + 0.09;                             // hitAlive = 0.09/0.18 = 0.5（同帧重画，槽位不变）
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(11);
    assert.ok(Math.abs(fr.hitAlive - 0.5) <= 1e-12, 'hitAlive 应 = clamp((hitUntil−t)/0.18) = 0.5');
    assert.ok(Math.abs(fr.whiteA - fr.hitAlive) <= 1e-12, 'whiteA 应 = max(hitAlive,impactQ) = hitAlive');
    assert.equal(fr.impactQ, 0, 'C 段命中时 impactQ 仍应 0（a0 已是旧事件）');
    assert.equal(fr.spark, true, '命中帧仍占槽');
    p = tangentPx(sc, f);
    assert.equal(blitAt(rec, p, rpx * .9, rpx * .9, .55 + .2 * Math.sin(sc.t * 8.2)), 1,
      'C 段火花应实发（normal 无 1.3 倍放大，scale=1+.3·max(impactQ,preQ)=1）');
    assert.equal(b.blits - blitsNoHit, 1, 'C 段相对同帧中性相位应恰增 1 次发射（hitQ 换来的火花）');
    // elite 的 1.3 倍放大
    f.kind = 'elite';
    place(f, 'elite', 20, 0);
    rec = drawSyn(sc); fr = ringOf(11);
    const rpxE = XY.foeR('elite') * 400 / 100;
    p = tangentPx(sc, f);
    assert.equal(fr.kind, 'elite', 'foeRings.kind 应透传');
    assert.equal(blitAt(rec, p, rpxE * .9 * 1.3, rpxE * .9 * 1.3, .55 + .2 * Math.sin(sc.t * 8.2)), 1,
      'C 段 elite 火花应 ×1.3 放大');

    /* ── (4) D 段：退出（exitFade 0.12s 衰减、槽位计数）── */
    place(f2, 'normal', 150, 0); sc.t += 0.02; drawSyn(sc);
    assert.equal(ringOf(12).contact, true, 'f2 进入后 contact 应 true');
    place(f2, 'normal', 150, 4); sc.t += 0.02;
    rec = drawSyn(sc); b = realField.info().blades; fr = ringOf(12);
    const recExit = rec, frExit = fr, pExit = tangentPx(sc, f2);
    assert.equal(fr.contact, false, '退出帧 contact 应 false');
    assert.equal(fr.touch, 0, '退出帧 touch 应归 0（a0 事件结束）');
    assert.equal(fr.exitFade, 1, 'D 段进入帧 exitFade 应 1');
    assert.equal(b.exits, 1, 'D 段应占 1 个残光槽（≤maxExit 2）');
    sc.t += 0.06; drawSyn(sc); fr = ringOf(12);
    assert.ok(Math.abs(fr.exitFade - .5) <= 1e-9, 'exitFade 应按 (t−exit0)/exit 线性衰减到 0.5');
    sc.t += 0.07; drawSyn(sc); fr = ringOf(12); b = realField.info().blades;
    assert.equal(fr.exitFade, 0, '过 exit=0.12 后 exitFade 应 0');
    assert.equal(b.exits, 0, 'D 段结束后残光槽应释放');

    /* ── (5) scroll：仅掠光、不占槽、不入 foeViews ── */
    const fScroll = mkAt('scroll', 100, 13);
    const sc2 = bladeScene({ t: 0, ring: { next: tk }, foes: [fScroll] });   // phase=tk → hitQ=1
    mountSyn(sc2);
    rec = drawSyn(sc2); b = realField.info().blades; fr = ringOf(13);
    assert.ok(fr, 'scroll 仍应出现在 foeRings（仅 fake 被过滤）');
    assert.equal(fr.contact, false, 'scroll contact 恒 false');
    assert.equal(fr.spark, false, 'scroll 仅掠光，绝不占交击槽（spark===false）');
    assert.equal(fr.impactQ > 0, true, 'impactQ 是无条件的几何时序量（scroll 亦会取到），但下方断言保证它不驱动 scroll 任何交击发射');
    assert.equal(fr.whiteA, fr.impactQ, 'whiteA 定义=max(hitAlive,impactQ)（契约内通用量，scroll 不入 cand 故不占槽）');
    assert.equal(b.spikes, 0, '只有 scroll 贴圈时 spikes 应 0（contact 被强制 false ⇒ 不入 cand）');
    const pS = tangentPx(sc2, fScroll), rpxS = XY.foeR('scroll') * 400 / 100;
    assert.equal(blitAt(rec, pS, rpxS * 1.6, rpxS * .7, .25), 1, 'scroll 掠光应恰 1 枚 bladeArc（α=.25）');
    assert.equal(blitAt(rec, pS, rpxS * .9, rpxS * .9, .55 + .2 * Math.sin(sc2.t * 8.2)), 0, 'scroll 切点不应有火花发射');
    assert.equal(blitAt(rec, pS, rpxS * 1.9, rpxS * .7, .25 + .35 * fr.impactQ), 0, 'scroll 即使 impactQ>0 也不应发 A 段刃光（contactFx 对 scroll 在掠光后 return）');
    assert.equal(realField.info().foeViews.some(v => v.seq === 13), false, 'scroll 不入 foeViews（既有契约不变）');
    realField.stop();

    /* ── (6) fake：完全不入 foeRings、不占槽 ── */
    const fk = mkAt('normal', 40, 14, 0, { fake: true });
    const nm = mkAt('normal', 220, 15, 0);
    const sc3 = bladeScene({ t: 0, foes: [fk, nm] });
    mountSyn(sc3);
    drawSyn(sc3);
    b = realField.info().blades;
    assert.equal(ringOf(14), undefined, 'fake 怪必须完全不入 foeRings');
    assert.ok(realField.info().foeRings.every(x => x.fake === false), 'foeRings.fake 应恒 false');
    assert.equal(b.spikes, 1, 'fake 不占交击槽（同帧仅 normal 获 1 槽）');
    assert.ok(realField.info().foeViews.some(v => v.seq === 14 && v.fake === true), 'fake 仍应在 foeViews 中携带 fake:true（既有契约）');
    realField.stop();
    console.log('  碰撞四态：A impactQ 1→0.667→0（进入帧恰增 2 发射：火花+刃光）/ B preQ=1−phase/0.22 且 trail=.18+.30·preQ（刃光 2 枚 @Rpx·1.06）/ C hitQ 独立获槽 hitAlive=0.5（增 1 发射，elite×1.3）/ D exitFade 1→0.5→0（槽 1→0）；scroll 仅掠光 spark=false、不占槽、不入 foeViews；fake 完全不入 foeRings');

    /* ── (7) DEF-C（置于段末，令上述取证先输出）：exits 声明的残光必须真的绘制 ── */
    assert.equal(blitAt(recExit, pExit, rpx * 1.7, rpx * .65, .5 * frExit.exitFade), 1,
      '缺陷 DEF-C：blades.exits=1 语义为「本帧处于 D 段且实际绘残光」，但 contactFx 在 !e.touch 处提前 return ⇒ D 段残光永不绘制（field.js:567 早退 vs :582 drawExit 分支为死代码）');
  } finally { state.level = savedLevel; }
}

/* ── 18) 交击限流：spikes≤3（prio desc→seq asc）、exits≤2、boss 扩散环≤1、blits≤58 ── */
function testBladeThrottle() {
  const savedLevel = state.level;
  state.level = 90;
  const RR = 24, ASP = 712 / 400, tk = XY.BALANCE.ring.tick, d2r = d => d * Math.PI / 180;
  const mkAt = (kind, dg, seq, extra) => {
    const D = RR + XY.foeR(kind);
    return Object.assign(mkSynFoe(50 + D * Math.cos(d2r(dg)), 50 + D * Math.sin(d2r(dg)) / ASP, kind, seq), extra || {});
  };
  const move = (f, kind, dg, pad) => {
    const D = RR + XY.foeR(kind) + pad;
    f.x = 50 + D * Math.cos(d2r(dg)); f.y = 50 + D * Math.sin(d2r(dg)) / ASP; return f;
  };
  // 某怪切点上「火花尺寸且 α 命中当前公式」的实发枚数（与 spikes 语义对照）
  const sparkHits = (rec, sc, f) => {
    const p = tangentPx(sc, f), rpx = XY.foeR(f.kind) * 400 / 100;
    const e = realField.info().foeRings.find(x => x.seq === f.seq) || { impactQ: 0, preQ: 0 };
    const scale = (1 + .3 * Math.max(e.impactQ, e.preQ)) * (f.kind === 'elite' ? 1.3 : 1);
    return rec.filter(d => Math.hypot(d.tx - p.x, d.ty - p.y) <= 1e-6 &&
      Math.abs(d.sw - rpx * .9 * scale) <= 1e-6 && Math.abs(d.sh - rpx * .9 * scale) <= 1e-6 &&
      Math.abs(d.alpha - (.55 + .2 * Math.sin(sc.t * 8.2))) <= 1e-9).length;
  };
  try {
    // (a) 预算内：3 怪同帧进入 → 3 槽全部实际绘制（计数与发射一一对应）
    const fa = [mkAt('elite', 20, 101), mkAt('elite', 90, 102), mkAt('elite', 160, 103)];
    const sc = bladeScene({ t: 0, foes: fa });
    mountSyn(sc);
    let rec = drawSyn(sc), b = realField.info().blades;
    assert.equal(b.spikes, 3, '3 怪同帧进入应占满 3 槽');
    assert.deepEqual(fa.map(ff => sparkHits(rec, sc, ff)), [1, 1, 1], '预算未耗尽时 3 槽应全部实发（计数与绘制一一对应）');
    assert.ok(b.blits < BR.maxBlits, '(a) 帧应未饱和（实测 blits=' + b.blits + '，否则「实发=获槽」的前提不成立）');
    assert.equal(fa.reduce((a, ff) => a + sparkHits(rec, sc, ff), 0), b.spikes,
      '§18-a 非饱和帧（blits<58）火花实发枚数应恒等于 spikes 获槽数（口径：02-architecture.md:281）');
    assert.ok(b.blits <= BR.maxBlits, '预算内帧 blits 应 ≤58（实际 ' + b.blits + '）');
    realField.stop();

    // (b) 优先级：boss(2) > elite(1) > normal(0)，同级 seq 升序；候选 6 → 只留 3
    const fb = [mkAt('boss', 15, 5), mkAt('elite', 45, 2), mkAt('elite', 75, 7),
      mkAt('normal', 105, 1), mkAt('normal', 135, 3), mkAt('normal', 165, 4)];
    const sc2 = bladeScene({ t: 0, foes: fb });
    mountSyn(sc2);
    rec = drawSyn(sc2); b = realField.info().blades;
    const info2 = realField.info();
    assert.equal(b.spikes, BR.maxSpikes, '候选 6 只时 spikes 应被 maxSpikes 限到 3');
    assert.deepEqual(info2.foeRings.filter(x => x.spark).map(x => x.seq).sort((x, y) => x - y), [2, 5, 7],
      '获槽集合应为 prio desc → seq asc：boss5 + elite2 + elite7');
    assert.ok(info2.foeRings.filter(x => x.kind === 'normal').every(x => x.spark === false),
      'normal 在 boss/elite 存在时不应抢到槽位');
    assert.equal(b.blits, BR.maxBlits, '候选远超预算时 blits 应恰截到 58（实测 ' + b.blits + '）');
    assert.ok(b.blits <= BR.maxBlits, 'blits 恒 ≤58');
    const drawn = fb.filter(ff => info2.foeRings.find(x => x.seq === ff.seq).spark)
      .reduce((a, ff) => a + sparkHits(rec, sc2, ff), 0);
    /* 评审 B1（采方案 b）硬断言：饱和帧（blits 恰 58）口径 = 「spikes/exits = 获槽数」而非实发数。 */
    assert.equal(b.blits, BR.maxBlits, '§18-b 本帧必须为饱和帧（blits 恰 58），否则截断取证无效');
    assert.ok(drawn <= b.spikes,
      `§18-b 饱和帧火花实发枚数应 ≤ spikes 获槽数（口径：spikes=本帧交击获槽数 ≤3，实发受 blits≤58 截断可少于获槽；实测实发 ${drawn}、获槽 ${b.spikes}）`);
    assert.equal(drawn, 2, `§18-b 饱和帧实发应恰 2 枚（实测 ${drawn}）——与获槽 3 不相等，正是 spikes 不等于实发数的直接证据`);
    assert.ok(drawn < b.spikes, '§18-b 本帧应确实出现「获槽>实发」的截断（否则本组口径断言失去意义）');
    console.log('  限流-截断（B1 口径）：6 候选 → spikes 获槽 ' + b.spikes + '、blits 恰 ' + b.blits + '（饱和），其中火花实发 ' + drawn + ' 枚 ≤ 获槽数 ⇒ 已升级为硬断言（非饱和帧实发===获槽见 §18-a）');

    // (c) 同级内 seq 升序：4 只 normal(9,3,6,1) → 取 1,3,6
    const fc = [mkAt('normal', 10, 9), mkAt('normal', 40, 3), mkAt('normal', 70, 6), mkAt('normal', 100, 1)];
    const sc3 = bladeScene({ t: 0, foes: fc });
    mountSyn(sc3); drawSyn(sc3);
    const info3 = realField.info();
    assert.deepEqual(info3.foeRings.filter(x => x.spark).map(x => x.seq).sort((x, y) => x - y), [1, 3, 6],
      '同 prio 内应严格按 seq 升序取 3 槽（seq=9 落选）');
    assert.equal(info3.blades.spikes, 3, 'spikes 上限 3 与候选数无关');
    realField.stop();

    // (d) boss 扩散环 ≤1：3 只 boss 同帧 tick 命中 → 仅 1 枚 seal
    const fd = [mkAt('boss', 20, 201, { hitUntil: 1e9 }), mkAt('boss', 80, 202, { hitUntil: 1e9 }), mkAt('boss', 140, 203, { hitUntil: 1e9 })];
    const sc4 = bladeScene({ t: 0, ring: { next: tk }, foes: fd });
    mountSyn(sc4);
    rec = drawSyn(sc4); b = realField.info().blades;
    const rpxB = XY.foeR('boss') * 400 / 100;
    let seals = 0;
    for (const ff of fd) {
      const p = tangentPx(sc4, ff);
      seals += rec.filter(d => Math.hypot(d.tx - p.x, d.ty - p.y) <= 1e-6 &&
        Math.abs(d.sw - rpxB) <= 1e-6 && Math.abs(d.sh - rpxB) <= 1e-6 && Math.abs(d.alpha - .5) <= 1e-9).length;
    }
    assert.equal(seals, BR.maxBossRing, '3 只 boss 同帧命中时扩散环应被 maxBossRing 限到 1 枚');
    assert.equal(b.spikes, 3, '3 只 boss 应各占 1 槽（≤maxSpikes）');
    assert.ok(b.blits <= BR.maxBlits, 'boss 场景 blits 仍 ≤58（实际 ' + b.blits + '）');
    realField.stop();

    // (e) exits ≤2：5 只同帧退出 → 数据全在（exitFade>0 共 5）但槽位仅 2
    const fe = [];
    for (let k = 0; k < 5; k++) fe.push(mkAt('normal', 20 + k * 40, 300 + k));
    const sc5 = bladeScene({ t: 0, foes: fe });
    mountSyn(sc5); drawSyn(sc5);
    for (const ff of fe) move(ff, 'normal', 20 + fe.indexOf(ff) * 40, 4);   // 全部退到圈外
    sc5.t += 0.02; drawSyn(sc5);
    let info5 = realField.info();
    assert.equal(info5.blades.exits, BR.maxExit, '5 只同帧退出时残光槽应恰限到 maxExit=2');
    assert.equal(info5.foeRings.filter(x => x.exitFade > 0).length, 5, '限流只作用于绘制，foeRings 的 exitFade 数据应完整保留 5 项');
    // 退出中的怪再入圈 → 上升沿重新计 a0（不与 D 段混淆）
    move(fe[0], 'normal', 20, 0); sc5.t += 0.02; drawSyn(sc5);
    info5 = realField.info();
    assert.equal(info5.foeRings.find(x => x.seq === 300).impactQ, 1, '再入圈应重算 a0 → impactQ 回到 1');
    assert.ok(info5.blades.exits <= BR.maxExit, 'exits 恒 ≤2');

    // (f) 24 帧抖动进出 + 追加 15 只同帧贴圈：spikes/exits/blits 恒定在上限内
    let mS = 0, mE = 0, mB = 0;
    for (let k = 0; k < 24; k++) {
      sc5.t += 1 / 60;
      for (let i = 0; i < fe.length; i++) move(fe[i], fe[i].kind, 20 + i * 18, (k + i) % 3 === 0 ? 4 : 0);
      drawSyn(sc5);
      const i5 = realField.info();
      mS = Math.max(mS, i5.blades.spikes); mE = Math.max(mE, i5.blades.exits); mB = Math.max(mB, i5.blades.blits);
    }
    for (let k = 0; k < 20; k++) sc5.foes.push(mkAt('normal', (k * 17) % 360, 400 + k));
    sc5.t += 1 / 60; drawSyn(sc5);
    const i6 = realField.info();
    mS = Math.max(mS, i6.blades.spikes); mB = Math.max(mB, i6.blades.blits);
    realField.stop();
    assert.ok(mS <= BR.maxSpikes, '抖动 + 35 怪候选下 spikes 峰值应 ≤3（实测 ' + mS + '）');
    assert.ok(mE <= BR.maxExit, 'exits 峰值应 ≤2（实测 ' + mE + '）');
    assert.ok(mB <= BR.maxBlits, 'blits 峰值应 ≤58（实测 ' + mB + '）');
    console.log('  限流：6 候选→spikes 3（boss5/elite2/elite7，normal 全落选）、同级 seq asc 取 {1,3,6}、3 boss 扩散环→1 枚、5 退出→槽 2 而 exitFade 数据仍 5 项、24 帧抖动峰值 spikes/exits/blits=' + mS + '/' + mE + '/' + mB);
  } finally { state.level = savedLevel; }
}

/* ── 19) 降级：vibrate 门禁 / 无 armory 不崩 / prefers-reduced-motion ── */
function testBladeDegrade() {
  const savedLevel = state.level;
  const savedPrefs = Object.assign({}, prefs);
  const hadNav = typeof global.navigator !== 'undefined';
  const nav0 = global.navigator;
  const mm0 = global.matchMedia;
  const S0 = XY.Settings;
  state.level = 90;
  const RR = 24, ASP = 712 / 400, d2r = d => d * Math.PI / 180;
  const mkAt = (kind, dg, seq, pad, extra) => {
    const D = RR + XY.foeR(kind) + (pad || 0);
    return Object.assign(mkSynFoe(50 + D * Math.cos(d2r(dg)), 50 + D * Math.sin(d2r(dg)) / ASP, kind, seq), extra || {});
  };
  const move = (f, kind, dg, pad) => {
    const D = RR + XY.foeR(kind) + pad;
    f.x = 50 + D * Math.cos(d2r(dg)); f.y = 50 + D * Math.sin(d2r(dg)) / ASP; return f;
  };
  const mkScene = seq0 => bladeScene({ t: 0, foes: [mkAt('elite', 20, seq0), mkAt('boss', 70, seq0 + 1), mkAt('normal', 120, seq0 + 2)] });
  let vibCalls = [];
  const installNav = () => { global.navigator = { vibrate: pat => { vibCalls.push(pat); return true; } }; };
  try {
    /* ── (a) vibrate 门禁与冷却（非 reduced）── */
    installNav(); prefs.vibrate = true; vibCalls = [];
    let sc = mkScene(601);
    mountSyn(sc); drawSyn(sc);
    assert.deepEqual(vibCalls, [[12]], '显式开启时同帧应恰 1 次振动且取最高优先怪（boss 12ms）');
    sc.foes.push(mkAt('elite', 200, 604)); sc.t += 0.2; drawSyn(sc);
    assert.equal(vibCalls.length, 1, '0.5 战斗秒冷却内的新上升沿应被抑制（t=0.2）');
    sc.t += 0.2; drawSyn(sc);
    assert.equal(vibCalls.length, 1, '持续贴圈无新上升沿时不应重复振动（t=0.4）');
    sc.foes.push(mkAt('elite', 240, 605)); sc.t += 0.2; drawSyn(sc);   // t=0.6 ≥ cd=0.5
    assert.deepEqual(vibCalls, [[12], [8]], '冷却过后的新上升沿应放行（elite 8ms）');
    realField.stop();
    vibCalls = []; prefs.vibrate = false;
    sc = mkScene(611); mountSyn(sc); drawSyn(sc); realField.stop();
    assert.equal(vibCalls.length, 0, 'XY.Settings.get().vibrate!==true 时 vibrate 应 0 次');
    delete global.navigator; prefs.vibrate = true; vibCalls = [];
    sc = mkScene(621); mountSyn(sc); drawSyn(sc); realField.stop();
    assert.equal(typeof global.navigator, 'undefined', '本用例应确实运行在无 navigator 环境');
    assert.equal(vibCalls.length, 0, '无 navigator.vibrate 时应 0 次且不抛错');
    installNav(); delete XY.Settings; vibCalls = [];
    sc = mkScene(631); mountSyn(sc); drawSyn(sc); realField.stop(); XY.Settings = S0;
    assert.equal(vibCalls.length, 0, '缺 XY.Settings 时应 0 次（取不到 vibrate:true）');
    prefs.vibrate = true; prefs.sound = false; vibCalls = [];
    sc = mkScene(641); mountSyn(sc); drawSyn(sc); realField.stop(); delete prefs.sound;
    assert.equal(vibCalls.length, 0, '静音（sound===false）时应 0 次');
    prefs.vibrate = true; vibCalls = [];
    sc = bladeScene({ t: 0, foes: [mkAt('normal', 30, 651)] });
    mountSyn(sc); drawSyn(sc); realField.stop();
    assert.equal(vibCalls.length, 0, 'normal 怪 vibe.other=0ms → 不应振动');
    prefs.vibrate = false;

    /* ── (b) 无 armory.js（本沙盒天然）：零 1280 绘制且 reduced=false ── */
    sc = bladeScene({ t: 0, foes: [mkAt('elite', 60, 661)] });
    mountSyn(sc);
    let rec = drawSyn(sc);
    assert.ok(rec.every(d => d.cw !== 1280), '无 XY.ARMORY 时整帧应零武器图集（1280）绘制');
    assert.equal(realField.info().blades.reduced, false, '缺 matchMedia 桩时 reduced 应回 false');
    realField.stop();

    /* ── (c) prefers-reduced-motion ── */
    global.matchMedia = q => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} });
    vibCalls = []; prefs.vibrate = true; installNav();
    const fin = mkAt('elite', 20, 501), fex = mkAt('elite', 140, 502);
    const scr = bladeScene({ t: 0, foes: [fin, fex] });
    mountSyn(scr);
    const recA = drawSyn(scr);
    const iA = realField.info(), bA = iA.blades, wA = bA.wheel, frA = iA.foeRings.find(x => x.seq === 501);
    const angA = inkAngles(recA, wA, 3);
    scr.t = 1.0;
    const recB = drawSyn(scr);
    const wB = realField.info().blades.wheel;
    const angB = inkAngles(recB, wB, 3);
    fin.hitUntil = scr.t + 0.09;
    const recC = drawSyn(scr);
    const frC = realField.info().foeRings.find(x => x.seq === 501);
    move(fex, 'elite', 140, 0); scr.t = 1.02; drawSyn(scr);
    move(fex, 'elite', 140, 4); scr.t = 1.04;
    drawSyn(scr);
    const iE = realField.info(), bE = iE.blades;
    const frEx = iE.foeRings.find(x => x.seq === 502);
    /* ── (c2) 评审 M2/T2：reduced 三条硬断言（scroll 掠光归零 / preQ=0 使接触弧退回 master 原式 / 本命刀 gloss 恒 .55）──
     * 同场景做「reduced / 非 reduced」对照，避免只靠单向断言漏过回归。 */
    const setMM = on => { global.matchMedia = q => ({ matches: !!on, media: q, addEventListener() {}, removeEventListener() {} }); };
    // 本组内「非 reduced 对照」场景不允许干扰上方 reduced 场景的 vibrate 取证（§19-a 已逐链路覆盖 vibrate）：
    // 只在对照组内临时关开关，结束即恢复，既有 vibCalls 不变、既有零次断言含义逐字保留。
    const vibGuard = prefs.vibrate; prefs.vibrate = false;
    const heroTrailCount = (rec, hs) => hs.reduce((a, h) => {
      const size = Math.max(BR.heroSizeFloor, h.orbRpx * BR.heroSizeK);
      return a + rec.filter(d => d.cw === TILE && Math.abs(d.sw - size * 1.25) <= 1e-9 &&
        Math.abs(d.sh - size * .55) <= 1e-9 && Math.abs(d.alpha - BR.alphaTrail) <= 1e-12).length;
    }, 0);
    // ① scroll 掠光：reduced 实发 0 枚（静态接触弧保留）；非 reduced 对照实发 1 枚
    const mkScroll = () => { const f = mkAt('scroll', 20, 701, 0); return { f, sc: bladeScene({ t: 0, foes: [f], ring: { next: 0.5 } }) }; };
    setMM(true);
    let q1 = mkScroll();
    mountSyn(q1.sc);
    let recS = drawSyn(q1.sc);
    let pS = tangentPx(q1.sc, q1.f);
    const sweepReduced = blitsAt(recS, pS.x, pS.y, pS.rpx * 1.6, pS.rpx * .7, .25, 0xffe08a).length;
    const arcReducedN = contactArc(LAST_RST, pS.Cx, pS.Cy, pS.Rpx).length;
    realField.stop();
    setMM(false);
    let q2 = mkScroll();
    mountSyn(q2.sc);
    let recN = drawSyn(q2.sc);
    let pN = tangentPx(q2.sc, q2.f);
    const sweepNormal = blitsAt(recN, pN.x, pN.y, pN.rpx * 1.6, pN.rpx * .7, .25, 0xffe08a).length;
    assert.equal(sweepNormal, 1, `非 reduced 对照：scroll 贴圈且 hitQ>0 时应恰发 1 枚掠光（实测 ${sweepNormal}，证明本组夹具确实能触发掠光）`);
    assert.equal(sweepReduced, 0, `reduced：scroll 掠光实发应 0 枚（实测 ${sweepReduced}；field.js:596 首行 bladeReduced 门）`);
    assert.equal(arcReducedN, 1, 'reduced：scroll 的静态接触弧仍应绘制（只删动态掠光，不删静态反馈）');
    // ② preQ 归零且接触弧 α 退回 .55+.25·sin(t·9.4)（不含 +.15·preQ）
    const tE = 0.20, sinE = Math.sin(tE * BR.arcContact.freq);
    const mkElite = () => { const f = mkAt('elite', 60, 711, 0); return { f, sc: bladeScene({ t: tE, foes: [f], ring: { next: tE + 0.10 } }) }; };
    setMM(true);
    let e1 = mkElite();
    mountSyn(e1.sc);
    drawSyn(e1.sc);
    const pE = tangentPx(e1.sc, e1.f);
    const arcR1 = contactArc(LAST_RST, pE.Cx, pE.Cy, pE.Rpx);
    const frR1 = realField.info().foeRings.find(x => x.seq === 711);
    realField.stop();
    setMM(false);
    let e2 = mkElite();
    mountSyn(e2.sc);
    drawSyn(e2.sc);
    const pE2 = tangentPx(e2.sc, e2.f);
    const arcN1 = contactArc(LAST_RST, pE2.Cx, pE2.Cy, pE2.Rpx);
    const frN1 = realField.info().foeRings.find(x => x.seq === 711);
    realField.stop();
    const expArcReduced = Math.min(1, BR.arcContact.base + BR.arcContact.amp * sinE);
    const expArcNormal = Math.min(1, expArcReduced + BR.arcContact.pre * frN1.preQ);
    assert.equal(frR1.preQ, 0, `reduced：foeRings[].preQ 应恒 0（实测 ${frR1.preQ}；field.js:902 (touch&&!bladeReduced)?np.preQ:0）`);
    assert.ok(frN1.preQ > 0, `非 reduced 对照：同相位应 preQ>0（实测 ${frN1.preQ}，证明本组夹具确实能产生预兆）`);
    assert.equal(arcR1.length, 1, `reduced：接触弧应恰 1 条（实测 ${arcR1.length}）`);
    assert.ok(Math.abs(arcR1[0].alpha - expArcReduced) <= 1e-9,
      `reduced：接触弧 α 应退回 master 原式 .55+.25·sin(t·9.4)=${expArcReduced.toFixed(12)}（实测 ${arcR1[0].alpha}，不得含 +.15·preQ）`);
    assert.ok(Math.abs(arcN1[0].alpha - expArcNormal) <= 1e-9, `非 reduced：接触弧 α 应 .55+.25·sin+.15·preQ=${expArcNormal.toFixed(12)}（实测 ${arcN1[0].alpha}）`);
    assert.ok(arcR1[0].alpha < arcN1[0].alpha, `reduced 接触弧应严格弱于非 reduced（${arcR1[0].alpha} < ${arcN1[0].alpha}）`);
    // ③ 本命刀 gloss α 恒 .55（thunder 不闪 / attack 不提亮），取两个不同 t 证明常量
    for (const tG of [0.20, 0.26]) {
      setMM(true);
      const scG = bladeScene({ t: tG, ring: { form: 'thunder', formUntil: 1e9, tickMul: 2, tickUntil: 1e9 } });
      scG.team.find(x => x.id === 'wukong').attackUntil = 1e9;
      mountSyn(scG);
      const recG = drawSyn(scG);
      const infG = realField.info();
      realField.stop();
      for (const h of infG.blades.heroes) {
        const gs = heroGroups(recG, h);
        assert.equal(gs.length, h.n, `reduced t=${tG}：${h.id} 仍应解析出 ${h.n} 组三层（ink/body/gloss）`);
        for (const g of gs) {
          assert.ok(Math.abs(g.gloss.alpha - BR.alphaGloss) <= 1e-12,
            `reduced t=${tG}：${h.id}(buff=${h.buff}) gloss α 应恰 ${BR.alphaGloss}（实测 ${g.gloss.alpha}；thunder 不闪/attack 不提亮，field.js:844 的 !bladeReduced 门）`);
        }
      }
      assert.equal(heroTrailCount(recG, infG.blades.heroes), 0,
        `reduced t=${tG}：本命刀拖尾实发应 0 枚（maxTrail 不占用）`);
      if (tG === 0.20) {
        const wuG = infG.blades.heroes.find(h => h.id === 'wukong');
        const sizeG = Math.max(BR.heroSizeFloor, wuG.orbRpx * BR.heroSizeK);
        assert.equal(wuG.buff, 'combo', 'reduced 场景 wukong 确实应处于 combo（否则影/刃光归零断言无意义）');
        assert.equal(recG.filter(d => d.cw === TILE && Math.abs(d.sw - sizeG) <= 1e-9 && Math.abs(d.sh - sizeG) <= 1e-9 &&
          Math.abs(d.alpha - BR.alphaInk) <= 1e-12 && d.tint === wuG.color).length, 0,
          'reduced：combo 半相位影应 0 枚（field.js:858 的 !bladeReduced 门）');
        const g0 = heroGroups(recG, wuG)[0];
        assert.equal(blitsAt(recG, g0.hx, g0.hy, sizeG * 1.6, sizeG * .6, .5, BR.ct.wukong).length, 0,
          'reduced：combo 中心刃光应 0 枚（field.js:863 的 !bladeReduced 门）');
        const tg0 = heroGroups(recG, infG.blades.heroes.find(h => h.id === 'bajie'))[0];
        assert.equal(blitsAt(recG, tg0.hx, tg0.hy, sizeG, sizeG, .6, 0x9af0ff).length, 0,
          'reduced：engraveFx 装饰（thunder spark）应 0 枚（field.js:795 首行 bladeReduced 门）');
      }
    }
    prefs.vibrate = vibGuard;
    console.log('  降级reduced取证(M2)：scroll 掠光 reduced ' + sweepReduced + ' 枚 vs 非 reduced ' + sweepNormal + ' 枚 / 接触弧 α reduced ' + arcR1[0].alpha.toFixed(6) + ' vs 非 reduced ' + arcN1[0].alpha.toFixed(6) + '（preQ ' + frR1.preQ + ' vs ' + frN1.preQ.toFixed(6) + '）/ 本命刀 gloss 恒 ' + BR.alphaGloss + '（thunder+combo+attack 叠加帧、两个 t）/ 本命拖尾 0 枚');
    setMM(true);   // 回到 reduced，保证下方 DEF-B 口径取证与原来一致
    realField.stop();
    delete global.matchMedia;
    prefs.vibrate = savedPrefs.vibrate === true;
    const sizeR = bladeSize(wA.rpx, 3);
    const winR = recA.filter(d => Math.abs(Math.hypot(d.tx - wA.cx, d.ty - wA.cy) - wA.rpx) <= 1e-6);
    // 先出数，再断言（缺陷断言置末）
    console.log('  降级(reduced)：reduced=' + bA.reduced + ' / 2 层×' + wA.n + ' 把（ink ' +
      winR.filter(d => Math.abs(d.sw - sizeR * 1.12) <= 1e-6).length + ' body ' +
      winR.filter(d => Math.abs(d.sw - sizeR) <= 1e-6).length + ' gloss ' +
      winR.filter(d => Math.abs(d.sw - sizeR * .72) <= 1e-6).length + '）/ 静止均分角 ' +
      angA.map(v => +(v * 180 / Math.PI).toFixed(3)).join(',') + ' / trail=' + wA.trail +
      ' / whiteA=' + frA.whiteA + ' contact=' + frA.contact + ' hitAlive=' + frC.hitAlive.toFixed(4) +
      ' / vibrate ' + vibCalls.length + ' 次 / 实测 spikes=' + bA.spikes + '、exits=' + bE.exits);
    assert.equal(bA.reduced, true, 'matchMedia 命中 → blades.reduced 应 true');
    assert.equal(wA.trail, 0, 'reduced 下 wheel.trail 必须 0（无拖尾/相位刃光）');
    assert.equal(winR.filter(d => Math.abs(d.sw - sizeR * 1.12) <= 1e-6).length, wA.n, 'reduced 应保留墨影层 n 枚');
    assert.equal(winR.filter(d => Math.abs(d.sw - sizeR) <= 1e-6).length, wA.n, 'reduced 应保留主色层 n 枚');
    assert.equal(winR.filter(d => Math.abs(d.sw - sizeR * .72) <= 1e-6).length, 0, 'reduced 下高光层应为 0（2 层/把）');
    assert.equal(recA.filter(d => Math.abs(d.sw - sizeR * 1.5) <= 1e-6 && Math.abs(d.sh - sizeR * .55) <= 1e-6).length, 0,
      'reduced 下相位刃光应 0 枚');
    assert.equal(angA.length, wA.n, 'reduced 刀轮仍应 n 把');
    for (let k = 0; k < angA.length; k++) {
      assert.ok(angDiff(angA[k], k * TAU2 / wA.n) <= 1e-12, `reduced 第 ${k} 把应静止在均分角 ${(k * 180 / wA.n).toFixed(3)}°`);
      assert.ok(angDiff(angA[k], angB[k]) <= 1e-12, `reduced 下 t=0 与 t=1.0 的第 ${k} 把角度应完全一致（静止不转）`);
    }
    assert.equal(frA.contact, true, 'reduced 下 contact 仍应计算（静态接触弧保留）');
    assert.equal(frA.whiteA, 1, 'reduced 下白闪 whiteA 仍应计算（A 段上升沿 = 1）');
    assert.ok(frC.hitAlive > 0, 'reduced 下 hitAlive 仍应计算');
    assert.ok(frEx.exitFade > 0, 'reduced 下 D 段数据仍应计算');
    assert.equal(vibCalls.length, 0, 'reduced-motion 下 navigator.vibrate 应 0 次（vibe 首行 bladeReduced 门禁）');
    assert.ok(recA.every(d => d.cw !== 1280), 'reduced 帧同样应零 1280 绘制');
    /* ↓↓↓ 架构「稳定值矩阵」reduced 行：spikes=0 且 exits=0（DEF-B，置于段末使上述取证先输出）↓↓↓ */
    assert.deepEqual([bA.spikes, bE.exits], [0, 0], '缺陷 DEF-B：reduced-motion 下 blades.spikes / blades.exits 应按架构「稳定值矩阵」reduced 行归零（02-architecture.md:295），实测 spikes=' + bA.spikes + '、exits=' + bE.exits + '（field.js:868-872 与 :874-877 选槽无 bladeReduced 门，:579 照样发射 spark）');
  } finally {
    Object.keys(prefs).forEach(k => { if (!(k in savedPrefs)) delete prefs[k]; });
    Object.assign(prefs, savedPrefs);
    if (hadNav) global.navigator = nav0; else delete global.navigator;
    if (mm0) global.matchMedia = mm0; else delete global.matchMedia;
    XY.Settings = S0;
    state.level = savedLevel;
    realField.stop();
  }
}

/* ── 20) 确定性：同 t 双 draw 全等 + 帧序列可复现 ── */
function testBladeDeterminism() {
  const savedLevel = state.level;
  state.level = 90;
  const RR = 24, ASP = 712 / 400, d2r = d => d * Math.PI / 180;
  const mkAt = (kind, dg, seq) => {
    const D = RR + XY.foeR(kind);
    return mkSynFoe(50 + D * Math.cos(d2r(dg)), 50 + D * Math.sin(d2r(dg)) / ASP, kind, seq);
  };
  const snap = () => {
    const i = realField.info();
    return JSON.stringify({ blades: i.blades, foeRings: i.foeRings, foeViews: i.foeViews, order: i.order });
  };
  const runScript = () => {
    const foes = [mkAt('boss', 20, 701), mkAt('elite', 90, 702), mkAt('normal', 150, 703), mkAt('normal', 210, 704)];
    const sc = bladeScene({ t: 0.4, ring: { next: 0.48 }, foes });
    mountSyn(sc);
    const out = [];
    for (let k = 0; k < 40; k++) {
      sc.t += 1 / 60;
      sc.ring.next = sc.t + (k % 3) * 0.2;
      for (let i = 0; i < foes.length; i++) {
        const f = foes[i];
        const dg = Math.atan2((f.y - 50) * ASP, f.x - 50) * 180 / Math.PI + 3;   // 当前角 +3°（可复现的绕行）
        const D = RR + XY.foeR(f.kind) + ((k + i * 3) % 7 === 0 ? 4 : 0);
        f.x = 50 + D * Math.cos(d2r(dg));
        f.y = 50 + D * Math.sin(d2r(dg)) / ASP;
      }
      if (k % 9 === 8) foes[1].hitUntil = sc.t + 0.1;
      drawSyn(sc);
      out.push(snap());
    }
    realField.stop();
    return out;
  };
  try {
    // (a) 同一 t 两次 draw：foeRings / blades / order / foeViews 的 JSON 逐字全等
    const sc = bladeScene({ t: 0.4, ring: { next: 0.48 }, foes: [mkAt('boss', 20, 801), mkAt('elite', 80, 802), mkAt('normal', 140, 803)] });
    mountSyn(sc);
    drawSyn(sc);
    const i1 = realField.info();
    const s1 = JSON.stringify(i1.foeRings), b1 = JSON.stringify(i1.blades), o1 = JSON.stringify(i1.order), v1 = JSON.stringify(i1.foeViews);
    drawSyn(sc);
    const i2 = realField.info();
    assert.equal(JSON.stringify(i2.foeRings), s1, '同 t 双 draw 的 foeRings JSON 应全等');
    assert.equal(JSON.stringify(i2.blades), b1, '同 t 双 draw 的 blades JSON 应全等');
    assert.equal(JSON.stringify(i2.order), o1, '同 t 双 draw 的 order 应全等');
    assert.equal(JSON.stringify(i2.foeViews), v1, '同 t 双 draw 的 foeViews 应全等（foeViews 字段集必须严格不变）');
    assert.equal(i2.blades.blits, i1.blades.blits, '同 t 双 draw 的 blits 计数应相同');
    realField.stop();
    // (b) 帧序列可复现：两次独立 mount 走同一 40 帧脚本，逐帧快照全等
    const A = runScript(), B = runScript();
    assert.equal(A.length, 40, '脚本应产出 40 帧快照');
    let diff = -1;
    for (let k = 0; k < 40; k++) if (A[k] !== B[k]) { diff = k; break; }
    assert.equal(diff, -1, diff < 0 ? '' : `第 ${diff} 帧 blades/foeRings/foeViews/order 快照不一致 ⇒ 刀族含隐藏态`);
    const uniq = new Set(A).size;
    assert.ok(uniq > 30, '40 帧快照应确有变化（排除恒定假阳性，实际 ' + uniq + ' 种）');
    console.log('  确定性：同 t 双 draw 的 foeRings/blades/order/foeViews/blits 全等；40 帧脚本两次独立 mount 逐帧全等（' + uniq + ' 种快照）');
  } finally { state.level = savedLevel; }
}

/* ── 21) 容量与预算：100 怪 / 抖动进出 / bladeFx 有界 / touchFx 无泄漏 ── */
function testBladeCapacity() {
  const savedLevel = state.level;
  state.level = 90;
  const RR = 24, ASP = 712 / 400, d2r = d => d * Math.PI / 180;
  const foeAt = (kind, dg, seq, pad) => {
    const D = RR + XY.foeR(kind) + pad;
    return mkSynFoe(50 + D * Math.cos(d2r(dg)), 50 + D * Math.sin(d2r(dg)) / ASP, kind, seq);
  };
  const move = (f, dg, pad) => {
    const D = RR + XY.foeR(f.kind) + pad;
    f.x = 50 + D * Math.cos(d2r(dg)); f.y = 50 + D * Math.sin(d2r(dg)) / ASP; return f;
  };
  try {
    // (a) 100 怪全部贴圈 60 帧：预算/数量/字段类型
    const foes = [];
    for (let k = 0; k < 100; k++) {
      const kind = k % 10 === 0 ? 'boss' : k % 5 === 0 ? 'elite' : 'normal';
      foes.push(foeAt(kind, k * 360 / 100, k + 1, -0.5));
    }
    const sc = bladeScene({ t: 0, foes });
    mountSyn(sc);
    let mB = 0, mS = 0, mE = 0, mFR = 0, mCount = 0, mEF = 0;
    for (let k = 0; k < 60; k++) {
      sc.t += 1 / 60; sc.ring.next = sc.t + (k % 4) * 0.13;
      drawSyn(sc);
      const i = realField.info(), b = i.blades;
      mB = Math.max(mB, b.blits); mS = Math.max(mS, b.spikes); mE = Math.max(mE, b.exits);
      mFR = Math.max(mFR, i.foeRings.length); mCount = Math.max(mCount, b.count);
      mEF = Math.max(mEF, i.foeRings.filter(x => x.exitFade > 0).length);
      assert.ok(i.foeRings.every(x => typeof x.contact === 'boolean' && typeof x.spark === 'boolean' &&
        x.fake === false && [x.touch, x.impactQ, x.preQ, x.hitAlive, x.whiteA, x.exitFade].every(Number.isFinite)),
        `第 ${k} 帧 foeRings 新字段应全为有限值/布尔且 fake 恒 false`);
      assert.ok(b.count <= b.max, `第 ${k} 帧 count 应 ≤max=14（实际 ${b.count}）`);
      assert.ok(b.spikes <= BR.maxSpikes && b.exits <= BR.maxExit && b.blits <= BR.maxBlits, `第 ${k} 帧三项上限应恒成立`);
    }
    const base100 = realField.info().blades.blits;   // 100 怪稳态帧发射数（对照组）
    assert.equal(mB, BR.maxBlits, '100 怪贴圈时 blits 应恰被截到 58（实测峰值 ' + mB + '）');
    assert.ok(mS <= BR.maxSpikes, 'spikes 恒 ≤3（实测 ' + mS + '）');
    assert.ok(mE <= BR.maxExit, 'exits 恒 ≤2（实测 ' + mE + '）');
    assert.equal(mFR, 100, 'foeRings 应覆盖全部 100 只非 fake 怪（实测 ' + mFR + '）');
    assert.equal(mCount, 14, '满编总刀数应 = BLADE.max = 14 且不随怪数增长');
    // (b) 90 帧抖动（进出 + 每 6 帧批量移除 12 只）：无陈旧条目、上限恒定
    let stale = 0, mEF2 = 0, mB2 = 0, mS2 = 0, mE2 = 0;
    for (let k = 0; k < 90 && sc.foes.length; k++) {
      if (k % 6 === 5) sc.foes = sc.foes.slice(0, sc.foes.length - 12);
      sc.t += 1 / 60;
      for (let i = 0; i < sc.foes.length; i++) move(sc.foes[i], (i * 37 + k * 11) % 360, (k + i) % 4 === 0 ? 4 : 0);
      drawSyn(sc);
      const i2 = realField.info();
      const live = new Set(sc.foes.map(ff => ff.seq));
      if (i2.foeRings.some(x => !live.has(x.seq))) stale++;
      mEF2 = Math.max(mEF2, i2.foeRings.filter(x => x.exitFade > 0).length);
      mB2 = Math.max(mB2, i2.blades.blits); mS2 = Math.max(mS2, i2.blades.spikes); mE2 = Math.max(mE2, i2.blades.exits);
      assert.ok(i2.blades.blits <= BR.maxBlits, '抖动帧 blits 应 ≤58');
      assert.ok(i2.blades.spikes <= BR.maxSpikes, '抖动帧 spikes 应 ≤3');
      assert.ok(i2.blades.exits <= BR.maxExit, '抖动帧 exits 应 ≤2');
      assert.ok(i2.blades.count <= i2.blades.max, '抖动帧 count 应 ≤14');
      // bladeFx 规模有界的黑盒代理：foeRings 条目 ≤ 在场怪数 + maxExit
      assert.ok(i2.foeRings.length <= live.size + BR.maxExit, 'foeRings 条目数应 ≤ 在场怪数 + maxExit');
    }
    assert.equal(stale, 0, '不应出现「已移除怪仍留在 foeRings」的陈旧帧');
    // (c) 清空后回到基础帧成本（无残留交击/残光）
    const base = base100;
    sc.foes = []; sc.t += 1 / 60; drawSyn(sc);
    let i3 = realField.info();
    assert.equal(i3.foeRings.length, 0, '清空怪后 foeRings 应空');
    assert.equal(i3.blades.spikes, 0, '清空怪后 spikes 应 0');
    assert.equal(i3.blades.exits, 0, '清空怪后 exits 应 0（bladeFx 无残留条目）');
    sc.t += 1 / 60; drawSyn(sc);
    i3 = realField.info();
    assert.ok(i3.blades.blits < base, '空场帧应显著低于 100 怪帧的发射数（' + base + '→' + i3.blades.blits + '）');
    realField.stop();
    assert.equal(realField.info(), null, 'stop 后 info() 应整体 null（含 blades/foeRings；touchFx/bladeFx 已 clear）');
    // (d) 重挂同场景 ⇒ 上升沿与预算计数可复现（无跨 mount 泄漏）
    const f1 = foeAt('normal', 30, 901, 4);
    const sc2 = bladeScene({ t: 0, foes: [f1] });
    mountSyn(sc2); drawSyn(sc2);
    const bFirst = realField.info().blades.blits;
    assert.equal(realField.info().blades.spikes, 0, '首帧圈外怪不占槽');
    move(f1, 30, 0); drawSyn(sc2);
    const i4 = realField.info().blades;
    assert.equal(i4.spikes, 1, '重挂后同 seq 怪再进入应重新占 1 槽（bladeFx 未跨 mount 泄漏）');
    assert.equal(i4.blits, bFirst + 2, '重挂后同帧发射增量应仍为 2（与 §17 A 段同式）');
    drawSyn(sc2);
    assert.equal(realField.info().blades.blits, i4.blits, '同帧重画 blits 应稳定（预算每 draw 复位）');
    realField.stop();
    /* ── (e) 评审 m3/T2-4：blades.count 三段式口径（wheel===null 不计刀轮 / enabled=false 回 tier 基线 / 缺 State → level 1） ── */
    const WSIZE = bladeSize(96, 3);                       // Rpx=24×400/100=96，Lv90 → tier3 ks=.28 → size=26.88
    const wheelInkCount = rec => rec.filter(d => d.tint === BR.ink && Math.abs(d.sw - WSIZE * 1.12) <= 1e-9).length;
    // e1：ringC/ringR 齐备但 s.ring 缺失 → ringLayer 早退 → wheel 必须 null 且 count 只计本命
    const scN = bladeScene({ t: 0.2, ring: { next: null }, foes: [] });
    mountSyn(scN);
    const recW = drawSyn(scN);
    const bW = realField.info().blades;
    assert.equal(wheelInkCount(recW), BR.tiers[2], `e1 前提：有 s.ring 帧应确实绘出 tier3 的 ${BR.tiers[2]} 把刀轮墨影层（实测 ${wheelInkCount(recW)}）`);
    assert.ok(bW.wheel && bW.count === BR.tiers[2] + 8, `e1 前提：有 ring 帧 count 应 = 刀轮 6 + 本命 8 = 14（实测 ${bW.count}）`);
    scN.ring = null; scN.t = 0.3;
    const recX = drawSyn(scN);
    const bX = realField.info().blades;
    const sumHX = bX.heroes.reduce((a, h) => a + h.n, 0);
    assert.equal(bX.enabled, true, 'e1：ringC/ringR 齐备 → enabled 应 true（仅 s.ring 缺失）');
    assert.equal(bX.wheel, null, `e1：本帧 ringLayer 早退 → wheel 必须 null（实测 ${JSON.stringify(bX.wheel)}）`);
    assert.equal(wheelInkCount(recX), 0, `e1：整帧应零刀轮墨影层绘制（ringLayer 早退的直接绘制证据，实测 ${wheelInkCount(recX)}）`);
    assert.equal(bX.count, sumHX, `e1：count 应只计本命 Σheroes[].n=${sumHX}，不得计入已不存在的刀轮（实测 ${bX.count}；契约 line 268/270）`);
    assert.ok(bX.blits <= BR.maxBlits, `e1：blits 仍 ≤58（实测 ${bX.blits}）`);
    assert.ok(bX.blits > 0, `e1：本命刀仍应照常发射（实测 ${bX.blits}）`);
    realField.stop();
    // e2：无 ringC → enabled=false → count 回 tier 基线、刀族零发射
    const scY = bladeScene({ t: 0.2, foes: [] });
    mountSyn(scY);
    scY.ringC = null; scY.t = 0.3;
    drawSyn(scY);
    const bY = realField.info().blades;
    assert.equal(bY.enabled, false, 'e2：缺 ringC → enabled 应 false');
    assert.equal(bY.wheel, null, 'e2：无 ring → wheel 应 null');
    assert.equal(bY.count, BR.tiers[bY.tier - 1], `e2：enabled=false 时 count 应回 tier 基线 ${BR.tiers[bY.tier - 1]}（实测 ${bY.count}）`);
    assert.equal(bY.blits, 0, 'e2：无 ring → 刀族零发射');
    assert.ok(bY.heroes.every(h => h.n === 0 && h.orbRpx === 0 && h.buff === null), 'e2：heroes 应回退 idle 4 项（n/orbRpx/buff = 0/0/null）');
    realField.stop();
    // e3：契约 line 294「无 ring 稳定值」逐键复现（Lv20 → tier1 → count=4）
    state.level = 20;
    const scZ = bladeScene({ t: 0.3, foes: [] });
    scZ.ringC = null;
    mountSyn(scZ); drawSyn(scZ);
    const bZ = realField.info().blades;
    assert.deepEqual([bZ.enabled, bZ.reduced, bZ.level, bZ.tier, bZ.wheel, bZ.count, bZ.max, bZ.spikes, bZ.exits, bZ.blits],
      [false, false, 20, 1, null, 4, 14, 0, 0, 0], `无 ring 稳定值矩阵应逐键成立（实测 ${JSON.stringify(bZ)}）`);
    assert.equal(bZ.heroes.length, 4, 'e3：heroes 仍应 4 项');
    assert.ok(bZ.heroes.every(h => h.orbRpx === 0 && h.buff === null && h.ring === null), 'e3：无 ring 时 heroes 每项 orbRpx/buff/ring 应回退 0/null/null');
    realField.stop();
    // e4：契约 line 296 缺 XY.State → level=1、tier=1、wheel.n=4（count = 4+8）
    state.level = 90;
    const savedState = XY.State;
    XY.State = {};
    const scQ = bladeScene({ t: 0.2, ring: { next: null }, foes: [] });
    mountSyn(scQ); drawSyn(scQ);
    const bQ = realField.info().blades;
    XY.State = savedState;
    assert.deepEqual([bQ.level, bQ.tier, bQ.wheel && bQ.wheel.n, bQ.count],
      [1, 1, BR.tiers[0], BR.tiers[0] + 8], `缺 XY.State → level=1/tier=1/wheel.n=4/count=12（实测 ${JSON.stringify([bQ.level, bQ.tier, bQ.wheel && bQ.wheel.n, bQ.count])}）`);
    realField.stop();
    // e5：等级档边界 1/25/26/50/51/120 的 tier/wheel.n/count 逐行吻合（count = 刀轮 + 本命 8）
    for (const row of [[1, 4], [25, 4], [26, 5], [50, 5], [51, 6], [120, 6]]) {
      state.level = row[0];
      const scB = bladeScene({ t: 0.2, ring: { next: null }, foes: [] });
      mountSyn(scB); drawSyn(scB);
      const bB = realField.info().blades;
      realField.stop();
      assert.deepEqual([bB.level, bB.tier, bB.wheel.n, bB.count], [row[0], tierOf(row[0]), row[1], row[1] + 8],
        `e5：Lv${row[0]} 的 level/tier/wheel.n/count 应逐项吻合（实测 ${JSON.stringify([bB.level, bB.tier, bB.wheel.n, bB.count])}）`);
      assert.ok(bB.blits <= BR.maxBlits, `e5：Lv${row[0]} blits 应 ≤58（实测 ${bB.blits}）`);
      assert.ok(bB.count <= bB.max, `e5：Lv${row[0]} count 应 ≤max=14（实测 ${bB.count}）`);
    }
    state.level = 90;
    console.log('  容量：100 怪贴圈 60 帧 blits 峰值 ' + mB + '（恰截 58）/spikes ' + mS + '/exits ' + mE + '/foeRings ' + mFR + '/count ' + mCount + '(=max)/exitFade>0 峰值 ' + mEF + '；90 帧抖动（移出 12×15 批）陈旧帧 ' + stale + '、峰值 blits/spikes/exits=' + mB2 + '/' + mS2 + '/' + mE2 + '；空场回落 ' + base + '→' + i3.blades.blits + '；重挂上升沿槽位可复现；count 三段式 e1 wheel=null → count=' + sumHX + '（不计刀轮）/e2 无 ringC → count=' + bY.count + '/e3 Lv20 稳定值 count=4/e4 缺 State → count=' + bQ.count);
  } finally { state.level = savedLevel; realField.stop(); }
}

function testEnemyWheels() {
  wheelLoaded = true;
  setupNormal();
  const b = battle;
  b.foes = Array.from({length: 14}, (_,i) => mkFoe(b.ringC.x+37, b.ringC.y, 1e9,
    {kind:i===13?'boss':i===12?'elite':'normal', root:1e9}));
  const draw = () => {
    RST = [];
    assert.ok(!XY.Field.draw(b));
    const blades = RST.filter(e => e.sy===0);
    assert.equal(blades.length, 36);
    assert.equal(new Set(blades.map(e=>e.sx)).size, 10);
    assert.equal(RST.filter(e => e.sy===96).length, 5);
    assert.equal(RST.filter(e => e.sy===864).length, 8);
    for(const [sy,angle] of [[0,30],[96,35],[864,40]]) {
      assert.ok(RST.filter(e=>e.sy===sy).every(e=>Math.abs(e.tilt-angle)<1e-6));
    }
    RST = null;
    return blades[0].angle;
  };
  const a = draw(); b.t += .1;
  assert.ok(draw()<a, '出生后未贴圈的刀阵也应逆向旋转');
  const kinds = ['normal','armor','resist','assassin','ranged','flying','healer','summoner','hexer','breaker'];
  for (const [row,kind] of kinds.entries()) {
    b.foes = Array.from({length:10}, () => mkFoe(b.ringC.x+37,b.ringC.y,1e9,{kind}));
    RST = [];
    XY.Field.draw(b);
    const cells = RST.filter(e=>e.sy===row*96).map(e=>e.sx/192);
    for(let j=0;j<10;j++) assert.equal(cells.filter(x=>x===j).length,3,`${kind} 刀型 ${j}`);
    RST = null;
  }
  const f = b.foes[0]; b.foes = [f];
  f.x = b.ringC.x+b.ringR+XY.foeR('normal');
  let hits = 0;
  for(let i=0;i<120;i++) {
    b.t += 1/30;
    if(XY.Field.draw(b)) hits++;
    assert.ok(!XY.Field.draw(b), '同帧不重复交击');
  }
  assert.ok(hits>0 && hits<15, '只在刀刃交错时触发');
  f.x += 15;
  for(let i=0;i<60;i++) { b.t += 1/30; assert.ok(!XY.Field.draw(b)); }
  wheelLoaded = false;
}

testEnemyWheels();
testJitter();
testHardWall();
testHitThrottle();
testParams();
testScroll();
testTouch();
testSeparate();
testRampExpire();
testShortCanvas();
testCadence();
testCapacity();
testVisualViews();
testRingDing();
testFormationGeometry();

/* 刀轮新增 7 段：逐段独立执行并聚合失败（不弱化任何断言：每段全部断言照常执行，
 * 失败段落记录后仍 process.exitCode=1 并抛错，既有 14 段的失败依旧首错即停）。 */
const bladeSegs = [
  ['§15 刀轮契约', testBladeContract],
  ['§16 附魔判据', testBladeBuffs],
  ['§17 碰撞四态', testBladeCollision],
  ['§18 交击限流', testBladeThrottle],
  ['§19 降级与振动', testBladeDegrade],
  ['§20 确定性', testBladeDeterminism],
  ['§21 容量与预算', testBladeCapacity]
];
const bladeFails = [];
for (const [name, fn] of bladeSegs) {
  try {
    fn();
  } catch (e) {
    if (!e || e.code !== 'ERR_ASSERTION') throw e;      // 沙盒崩溃/非断言错误照常抛出
    bladeFails.push(name + ' → ' + String(e.message).split('\n')[0]);
    console.log('  ✗ ' + name + ' 断言失败：' + String(e.message).split('\n')[0]);
    if (process.env.RING_VERBOSE) console.log(e.message);
  }
}
XY.Battle.stop();
if (bladeFails.length) {
  console.log('ring-test FAILED: 既有 14 段全通过；刀轮新增 7 段 ' + (7 - bladeFails.length) + '/7 通过、' +
    bladeFails.length + ' 段失败：\n  - ' + bladeFails.join('\n  - '));
  process.exitCode = 1;
  throw new Error('blade segments failed: ' + bladeFails.length);
}
console.log('ring-test OK: 21 段全通过 —— 抖动/硬墙/圈伤/节流/参数/贴圈/分离/坡道到期/短画布/节拍/容量/视觉居中/叮噹声/四阵几何与影袭锁存 + 刀轮契约/附魔/碰撞/限流/降级/确定性/容量');
