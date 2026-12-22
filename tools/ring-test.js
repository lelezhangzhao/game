/* 护法圈回归（node 第 15 套）：
 * 1) 抖动/排序（AC-1） 2) 逼近与硬墙（AC-1/AC-2/AC-6） 3) hitAt 节流
 * 4) 圈参数/扩圈坡道/形态优先级（AC-4/AC-6） 5) scroll 圈伤 ×0.8（AC-7）
 * 6) 贴圈与 foeRings 一致性（AC-1） 7) 分离 r_p+r_q 与确定性（AC-3） 8) 扩圈到期与 expandRate=0（AC-4）
 * 9) 短画布允许出画 场景 A/B/C（AC-5） 10) 隔圈攻 2.0s 节拍与 wasTouch 吸附（AC-6）
 * 11) 容量 24/30/34 与 100 怪压力（AC-8）
 * 12) 怪物视觉居中于自身碰撞圆（FOE_D_K=1.8）与 foeViews 契约
 * 13) 触圈叮噹声（上升沿 / 0.4s 冷却 / 同帧优先级 / 参数与静音安全）
 * 桩：battle-test 的 DOM/State/UI/Settings/LCG/performance + effect-test 的 canvas/ctx/FakePath2D；
 * 加载真实 data.js → state.js → glyphs.js → field.js → battle.js，经 XY.Field.info() 读真实 ring/order/foeRings。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.performance = { now: () => 0 };
let frame, click, battle, result, checkpoint;

function makeCtx() {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '',
    textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: '',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    clearRect() {}, beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {},
    closePath() {}, arc() {}, ellipse() {}, bezierCurveTo() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {},
    drawImage() {}, fillText() {}, strokeText() {},
    measureText() { return { width: 10 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
}
function makeCanvas() {
  return { width: 0, height: 0, style: {}, getContext() { return makeCtx(); }, remove() {} };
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
global.document = { getElementById: () => root, createElement: () => makeCanvas() };
global.Path2D = FakePath2D;
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };

for (const file of ['data', 'state', 'glyphs', 'field', 'battle']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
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
  assert.equal(R, 24, '四人锋矢初始半径应为 24');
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
    assert.equal(ord.length, 18, 'order 应含 4 英雄 + 14 怪');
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
  const foes = angles.map((a, i) => mkFoe(c.x + Math.cos(a) * D, c.y + Math.sin(a) * D / aspect, i === 0 ? 10 : 1e9));
  const outside = mkFoe(88, 14, 1e9, { root: 1e9 });
  battle.foes = [...foes, outside];
  const outHp0 = outside.hp;
  const touched = foes.map(() => false);
  const prev = foes.map(e => ({ x: e.x, y: e.y, hp: e.hp }));
  let prevNext = battle.ring.next, ticks = 0, killed = false;
  const tickTimes = [];
  const exp0 = totalExp();
  for (let f = 1; f <= 160; f++) {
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
      assert.equal(battle.kills, 1, '击杀应计入 s.kills');
      assert.equal(battle.stats.forms[battle.form].kills, 1, '击杀应计入 tally().kills');
      assert.equal(battle.expGained, 1, '击杀应计入 expGained');
      assert.equal(totalExp() - exp0, 1, '击杀经验应即时入账');
      assert.ok(!battle.foes.includes(foes[0]), '死亡怪应从 s.foes 移除');
    }
    if (ticks >= 5) break;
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
  // 圈外固定流血怪：每帧 bleed → damageFoe(e, dt*30=1) 恰 1 次
  const foeA = mkFoe(c.x, c.y - 60 / aspect, 1e9, { root: 1e9, bleed: 5 });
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
  assert.equal(infA.ring.r, 24, '初始半径应为 24');
  assert.equal(infA.ring.form, null, '初始不应有形态');
  const tang = battle.team.find(h => h.id === 'tang');
  const sha = battle.team.find(h => h.id === 'sha');

  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });                                   // 甘露
  assert.equal(tang.cd[0], 14, '甘露应进入 14s 冷却');
  assert.ok(battle.ring.rUntil > battle.t, '甘露 rUntil 应晚于当前时刻');
  assert.ok(Math.abs(battle.ring.rAdd - 7.2) <= 1e-9, `甘露应加半径 30%（rAdd=${battle.ring.rAdd}）`);
  assert.ok(Math.abs(battle.ring.rDur - 0.25) <= 1e-12, `甘露坡道时长应 0.25s（实际 ${battle.ring.rDur}）`);
  // AC-4：0.25s smoothstep 缓入坡道（u=min(1,f·dt/0.25)，r=24+7.2·u²(3−2u)）
  const dtF = FRAME_MS / 1000, smooth = u => u * u * (3 - 2 * u);
  const rampR = [];
  let prevR = XY.Field.info().ring.r;
  assert.ok(Math.abs(prevR - 24) <= 1e-9, `甘露前半径应 24（实际 ${prevR}）`);
  for (let f = 1; f <= 10; f++) {
    step(1);
    const r = XY.Field.info().ring.r;
    rampR.push(r);
    const exp = 24 + 7.2 * smooth(Math.min(1, f * dtF / 0.25));
    const expPrev = 24 + 7.2 * smooth(Math.min(1, (f - 1) * dtF / 0.25));
    assert.ok(r >= prevR - 1e-12, `甘露扩圈第 ${f} 帧应单调非降（${prevR} → ${r}）`);
    assert.ok(Math.abs(r - exp) <= 1e-6, `甘露扩圈第 ${f} 帧 r=${r} 应≈${exp}`);
    assert.ok(Math.abs((r - prevR) - (exp - expPrev)) <= 1e-6,
      `甘露第 ${f} 帧增量 ${(r - prevR).toFixed(6)} 应匹配 smoothstep ${(exp - expPrev).toFixed(6)}`);
    prevR = r;
  }
  assert.ok(Math.abs(rampR[0] - 24.350) <= 0.01, `坡道首帧 r≈24.350（实际 ${rampR[0]}）`);
  assert.ok(rampR[0] < 31.2 - 0.5, `坡道首帧应明显小于目标 31.2（实际 ${rampR[0]}）`);
  assert.ok(Math.abs(rampR[6] - 31.110) <= 0.01, `坡道第 7 帧 r≈31.110（实际 ${rampR[6]}）`);
  for (let f = 8; f <= 10; f++) {
    assert.ok(Math.abs(rampR[f - 1] - 31.2) <= 1e-6, `坡道第 ${f} 帧起 u=1 应达 31.2（实际 ${rampR[f - 1]}）`);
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
  assert.ok(Math.abs(inf.ring.r - 31.2) <= 1e-6, `普度后 info().ring.r 应仍为 31.2（甘露 rAdd=7.2 未过期，普度 24×20%=4.8 不覆盖；实际 ${inf.ring.r}）`);

  press({ do: 'select', id: 'sha' });
  press({ do: 'skill', id: '0' });                                   // 流沙壁垒
  assert.equal(sha.cd[0], 9, '流沙壁垒应进入 9s 冷却');
  assert.equal(battle.ring.guard, 'sand', '流沙壁垒应置 ring.guard=sand');
  assert.ok(battle.ring.guardUntil > battle.t, '流沙壁垒 guardUntil 应未过期');
  step(1);
  assert.equal(battle.ring.guard, 'sand', '沙障应持续');
  assert.ok(battle.ring.guardUntil > battle.t, '沙障 guardUntil 应 > battle.t');
  console.log(`  参数A：甘露坡道 r 首帧=${rampR[0].toFixed(4)} 第7帧=${rampR[6].toFixed(4)} 第8帧起=${rampR[7].toFixed(4)}；普度后 r=${inf.ring.r.toFixed(4)}（=31.2，form=null），护身/普度 bell、流沙壁垒 sand 均生效`);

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
  assert.ok(inf0 && inf0.ring && inf0.ring.r >= 24, 'env 场景护法圈应生效');
  const c = { x: inf0.ring.x, y: inf0.ring.y };
  const aspect = battle.aspect;
  const d0 = Math.hypot(scroll.x - c.x, (scroll.y - c.y) * aspect);
  assert.ok(d0 <= inf0.ring.r + XY.foeR('scroll') + 1e-6, `scroll 初始应触圈（d=${d0.toFixed(2)}）`);
  const hp0 = scroll.hp;
  let prevNext = battle.ring.next, prevHp = scroll.hp, ticks = 0;
  // AC-7：scroll 全豁免（不走位/不分离/不吸附）→ 150 帧坐标恒 (68,51)
  for (let f = 1; f <= 150; f++) {
    step(1);
    assert.ok(Math.abs(scroll.x - 68) <= 1e-9 && Math.abs(scroll.y - 51) <= 1e-9,
      `第 ${f} 帧 scroll 应恒在 (68,51)（实际 ${scroll.x},${scroll.y}）`);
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

  // AC-7：圈伤 ×0.8 —— normal 与 scroll 同为 lim=27.6（r0=24+3.6），同点/同 tick/同 scale，唯一差异 B.scroll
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
  console.log(`  scroll：150 帧坐标恒 (68,51)，${ticks} 次节拍 hp ${hp0} → ${scroll.hp}，kills=0，expGained=0；单 tick ds/dn=${ds}/${dn}=${(ds / dn).toFixed(5)}（×0.8）`);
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
function testSeparate() {
  // (a) 双怪完全重合（d<1e-4）：2 轮后距离 = r_p+r_q = 7.2，方向由 seq 定向且两次运行同坐标
  const coincident = () => {
    setupNormal();
    const inf = XY.Field.info();
    const c = { x: inf.ring.x, y: inf.ring.y };
    const p = mkFoe(80, 88, 1e9, { root: 1e9 });
    const q = mkFoe(80, 88, 1e9, { root: 1e9 });
    battle.foes = [p, q];
    step(2);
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
  step(1);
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
    step(1);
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
  // 贴圈（右侧 lim）与贴顶（上方 27.6/1.78≈15.51，恰为 27.6 环）各 1 只
  const f1 = mkFoe(c.x + lim0, c.y, 1e9, { root: 1e9 });
  const f2 = mkFoe(c.x, c.y - lim0 / aspect, 1e9, { root: 1e9 });
  battle.foes = [f1, f2];
  assert.ok(Math.abs(Math.hypot(f2.x - c.x, (f2.y - c.y) * aspect) - lim0) <= 1e-9, 'f2 初始应贴 27.6 环');
  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });
  step(10);
  const infA = XY.Field.info();
  assert.ok(Math.abs(infA.ring.r - 31.2) <= 1e-6, `坡道走满后 r 应 31.2（实际 ${infA.ring.r}）`);
  const limA = infA.ring.r + XY.foeR('normal');
  assert.ok(Math.abs(limA - 34.8) <= 1e-6, `甘露 lim 应 34.8（实际 ${limA}）`);
  for (const [name, e] of [['f1', f1], ['f2', f2]]) {
    const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
    assert.ok(d >= limA - 1e-6, `${name} 甘露后 ringDist ${d.toFixed(4)} 应 ≥ 34.8−1e-6`);
    assert.ok(Math.abs(d - limA) <= 0.05, `${name} 甘露后应贴 34.8 环（|d−lim|=${Math.abs(d - limA).toFixed(4)}）`);
  }
  const snap = [{ x: f1.x, y: f1.y }, { x: f2.x, y: f2.y }];
  let guard = 0;
  while (battle.t < battle.ring.rUntil && guard++ < 400) step(1);
  assert.ok(guard < 400, `甘露应于 400 帧内到期（已 ${guard} 帧）`);
  step(1);
  const infB = XY.Field.info();
  assert.ok(Math.abs(infB.ring.r - 24) <= 1e-9, `到期后 r 应回到 24（实际 ${infB.ring.r}）`);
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

  // expandRate=0 → 无坡道，甘露首帧即 31.2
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
    assert.ok(Math.abs(firstR - 31.2) <= 1e-6, `expandRate=0 甘露首帧 r 应即 31.2（实际 ${firstR}）`);
  } finally {
    B.expandRate = oldRate;
  }
  console.log(`  坡道到期：甘露后 f1/f2 d=${d1b.toFixed(4)}/${d2b.toFixed(4)} → 到期 r=${infB.ring.r}（±1e-9）且不回吸；expandRate=0 首帧 r=${firstR.toFixed(4)}`);
}

/* ── 9) 短画布允许出画 场景 A/B/C（AC-5） ── */
function testShortCanvas() {
  const oldW = node.clientWidth, oldH = node.clientHeight;
  try {
    // 场景 A：360×247（a=247/360≈0.686111），甘露后 lim=34.8，8 怪初始半径 27（贴初始 lim=27.6）全触圈
    node.clientWidth = 360; node.clientHeight = 247;
    setupNormal();
    const aspA = 247 / 360;
    assert.ok(Math.abs(battle.aspect - aspA) <= 1e-12, `场景A aspect 应 247/360（实际 ${battle.aspect}）`);
    const infA0 = XY.Field.info();
    assert.equal(infA0.view.w, 360, '场景A view.w 应 360');
    assert.equal(infA0.view.h, 247, '场景A view.h 应 247');
    const cA = { x: infA0.ring.x, y: infA0.ring.y };
    assert.ok(Math.abs(cA.x - 46) <= 1e-9 && Math.abs(cA.y - 52) <= 1e-9, `场景A 圆心应 (46,52)（实际 ${cA.x},${cA.y}）`);
    assert.equal(infA0.ring.r, 24, '场景A 初始半径应 24');
    const angsA = [15, 60, 105, 150, 195, 240, 285, 330].map(a => a * Math.PI / 180);
    const limA0 = infA0.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limA0 - 27.6) <= 1e-12, `场景A 初始 lim 应 27.6（实际 ${limA0}）`);
    const foesA = angsA.map(a => mkFoe(cA.x + Math.cos(a) * 27, cA.y + Math.sin(a) * 27 / aspA, 1e9, { root: 1e9 }));
    for (const e of foesA) assert.ok(e.x >= 3 && e.x <= 97 && e.y >= 3 && e.y <= 97, `场景A 初始怪应在 [3,97]（${e.x},${e.y}）`);
    battle.foes = foesA;
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    step(12);
    const infA = XY.Field.info();
    assert.ok(Math.abs(infA.ring.r - 31.2) <= 1e-6, `场景A 甘露后 r 应 31.2（实际 ${infA.ring.r}）`);
    const limA = infA.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limA - 34.8) <= 1e-6, `场景A lim 应 34.8（实际 ${limA}）`);
    const wallA = [];
    for (const e of foesA) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), '场景A 怪坐标应有限');
      assert.ok(e.x >= 3 - 1e-9 && e.x <= 97 + 1e-9, `场景A x=${e.x} 出画 [3,97]`);
      assert.ok(e.y >= 3 - 1e-9 && e.y <= 97 + 1e-9, `场景A y=${e.y} 出画 [3,97]`);
      const d = Math.hypot(e.x - cA.x, (e.y - cA.y) * aspA);
      assert.ok(d >= limA - 1e-6, `场景A ringDist ${d.toFixed(4)} 应 ≥ 34.8−1e-6`);
      if (Math.abs(e.y - 3) <= 1e-9 || Math.abs(e.y - 97) <= 1e-9) wallA.push(e);
    }
    assert.ok(wallA.length >= 1, '场景A 应有 ≥1 只贴 y 边（y∈{3,97}）');
    for (const e of wallA) {
      const d = Math.hypot(e.x - cA.x, (e.y - cA.y) * aspA);
      assert.ok(Math.abs(d - limA) <= 0.05, `场景A 贴边怪应同时贴 34.8 环（|d−lim|=${Math.abs(d - limA).toFixed(4)}）`);
    }

    // 场景 B：390×372（a=372/390≈0.953846），boss lim=30（24+6）+ 3 normal lim=27.6（24+3.6）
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
    assert.ok(Math.abs(limBoss - 30) <= 1e-12, `场景B boss lim 应 30（实际 ${limBoss}）`);
    assert.ok(Math.abs(limNorm - 27.6) <= 1e-12, `场景B normal lim 应 27.6（实际 ${limNorm}）`);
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

    // 场景 C：360×247，圆心合成 (90,10)（英雄 dashUntil=1e9 钉住）+ normal (90,2) → 墙优先写 (90, −55.88)
    node.clientWidth = 360; node.clientHeight = 247;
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
    assert.ok(Math.abs(infC.ring.x - 90) <= 1e-9 && Math.abs(infC.ring.y - 10) <= 1e-9, `场景C 圆心应 (90,10)（实际 ${infC.ring.x},${infC.ring.y}）`);
    assert.ok(Math.abs(infC.ring.r - 31.2) <= 1e-6, `场景C 甘露后 r 应 31.2（实际 ${infC.ring.r}）`);
    const limC = infC.ring.r + XY.foeR('normal');
    assert.ok(Number.isFinite(cf1.x) && Number.isFinite(cf1.y), '场景C 怪坐标应有限（无 NaN）');
    assert.ok(cf1.y < 3, `场景C 怪应被写到 y<3（实际 y=${cf1.y}）`);
    assert.ok(Math.abs(cf1.x - 90) <= 1e-6, `场景C 怪 x 应保持 90（实际 ${cf1.x}）`);
    const expY = 10 - limC / aspA;
    assert.ok(Math.abs(cf1.y - expY) <= 0.05, `场景C y=${cf1.y} 应≈10−lim/a=${expY}`);
    const dC1 = Math.hypot(cf1.x - 90, (cf1.y - 10) * aspA);
    assert.ok(dC1 >= limC - 1e-6, `场景C ringDist ${dC1} 应 ≥ 34.8−1e-6`);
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
      const dz = Math.hypot(z.x - 90, (z.y - 10) * aspA);
      assert.ok(dz >= 27.6 - 1e-6, `d≈0 ${n} ringDist ${dz} 应 ≥ 27.6−1e-6`);
      assert.ok(Math.abs(dz - 27.6) <= 1e-6, `d≈0 ${n} 应被推到 27.6 环上（dz=${dz}）`);
    }
    assert.ok(Math.abs(z1.x - z2.x) <= 1e-12 && Math.abs(z1.y - z2.y) <= 1e-12,
      `d≈0 两次运行应同坐标（${z1.x},${z1.y} vs ${z2.x},${z2.y}）`);
    console.log(`  短画布：A 360×247 8 怪 0 出画、贴边 ${wallA.length} 只（|d−34.8|≤0.05）；B 390×372 boss+3 normal 0 出画贴 lim；C → (${snapC.x.toFixed(2)},${snapC.y.toFixed(2)}) 固定点且两次一致；d≈0 → (${z1.x.toFixed(2)},${z1.y.toFixed(2)}) 两次一致`);
  } finally {
    node.clientWidth = oldW;
    node.clientHeight = oldH;
  }
}

/* ── 10) 隔圈攻 2.0s 节拍与 wasTouch 吸附（AC-6） ── */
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
      assert.ok(Math.abs(foe.next - (battle.t + 2.0)) <= 1e-9, `第 ${f} 帧隔圈攻应设 next=t+2.0（next=${foe.next}, t=${battle.t}）`);
      prevNext = foe.next;
    }
  }
  assert.ok(hits.length >= 2, `180 帧应至少隔圈攻 2 次（实际 ${hits.length}：${hits.map(x => x.toFixed(4))}）`);
  let maxGapDev = 0;
  for (let i = 1; i < hits.length; i++) {
    const gap = hits[i] - hits[i - 1];
    maxGapDev = Math.max(maxGapDev, Math.abs(gap - 2.0));
    assert.ok(gap >= 1.95 && gap <= 2.05, `隔圈攻间隔 ${gap.toFixed(4)} 应 ∈[1.95, 2.05]`);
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

/* ── 11) 容量 24/30/34 与 100 怪压力（AC-8） ── */
function testCapacity() {
  const B = XY.BALANCE.ring;
  assert.equal(B.r0, 24, 'BALANCE.ring.r0 应 24');
  assert.equal(B.rmax, 36, 'BALANCE.ring.rmax 应 36');
  assert.equal(B.pad, 4, 'BALANCE.ring.pad 应 4');
  const capOf = (R, r) => Math.floor(Math.PI / Math.asin(r / (R + r)) + 1e-9);
  const rN = XY.foeR('normal');
  assert.ok(Math.abs(rN - 3.6) <= 1e-12, `XY.foeR('normal') 应 3.6（实际 ${rN}）`);
  assert.equal(capOf(24, rN), 24, 'R=24 容量应 24');
  assert.equal(capOf(31.2, rN), 30, 'R=31.2（甘露）容量应 30');
  assert.equal(capOf(36, rN), 34, 'R=36（rmax）容量应 34');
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
  console.log(`  容量：cap(24/31.2/36)=24/30/34；normal 稳定帧最小配对 ${minStablePair.toFixed(4)}（≥7.15）；100 怪×60 帧 ${ms.toFixed(1)}ms，全部 ringDist≥lim−1e-6 且有限`);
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
    setupNormal();
    const hadCopies = Object.prototype.hasOwnProperty.call(battle, 'copies');
    const oldCopies = battle.copies;
    let boneView, boneGeom;
    try {
      battle.copies = true;
      const infB0 = XY.Field.info();
      const cB = { x: infB0.ring.x, y: infB0.ring.y };
      const limB = infB0.ring.r + XY.foeR('normal');
      const bone = mkFoe(cB.x + limB - 0.5, cB.y, 1e9, { root: 1e9, kind: 'normal' });
      battle.foes = [bone];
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

/* ── 14) 四阵几何（aspect=1.78）：R ≥ far+pad（不挤出英雄）/ 雁行 far+pad ≤ rmax / 影袭 flankDone 一次性锁存 ── */
function testFormationGeometry() {
  const B = XY.BALANCE.ring, ASP = 1.78;
  // 期望值：按 formations 四阵坐标 + aspect 1.78 手算（独立于实现）
  //   far = max ringDist(hero, 质心)，基准 R = max(far+pad, min(rmax, r0+0))
  const EXP = [
    ['锋矢', 16.020000, 24],
    ['雁行', 30.269293, 34.269293],
    ['龟甲', 26.841246, 30.841246],
    ['锥形', 20.287019, 24.287019]
  ];
  assert.equal(B.pad, 4, 'BALANCE.ring.pad 应 4');
  assert.equal(B.rmax, 36, 'BALANCE.ring.rmax 应 36');
  assert.equal(B.r0, 24, 'BALANCE.ring.r0 应 24');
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
      summary.push(`${form} far+pad=${(far + B.pad).toFixed(2)}/R=${rg.r.toFixed(2)}`);
    }
    // 雁行：far+pad≈34.27 ≤ rmax 36；几何下限之上扩圈不可见（甘露 +7.2 仍 34.27）
    state.heroes = ['tang', 'wukong', 'bajie', 'sha'];
    beginBattle(XY.STAGES[4], '雁行');
    const rgY = XY.Field.info().ring;
    assert.ok(Math.abs(rgY.r - 34.269293) <= 1e-5, `雁行基准 R=${rgY.r.toFixed(6)} 应 ≈34.27`);
    assert.ok(Math.abs(rgY.r - (30.269293 + B.pad)) <= 1e-5, '雁行 R 应逐字等于 far+pad（≥r0 24，几何下限胜出）');
    assert.ok(30.269293 + B.pad <= B.rmax + 1e-9, '雁行 far+pad 34.27 应 ≤ rmax 36');
    battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];     // cast 需有目标；圈外固定敌
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });                       // 甘露 rAdd=7.2 → min(rmax, 31.2)=31.2 < 34.27
    assert.ok(Math.abs(battle.ring.rAdd - 7.2) <= 1e-9, `雁行甘露应置 rAdd=7.2（实际 ${battle.ring.rAdd}）`);
    step(10);
    const rgY2 = XY.Field.info().ring;
    assert.ok(Math.abs(rgY2.r - 34.269293) <= 1e-5, `雁行甘露后 R=${rgY2.r.toFixed(6)} 应仍 ≈34.27（几何下限之上扩圈不可见）`);
    // 锋矢：甘露 24→31.2（几何下限 20.02 之下可见）
    beginBattle(XY.STAGES[4], '锋矢');
    battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    assert.ok(Math.abs(battle.ring.rAdd - 7.2) <= 1e-9, `锋矢甘露应置 rAdd=7.2（实际 ${battle.ring.rAdd}）`);
    step(10);
    const rgA = XY.Field.info().ring;
    assert.ok(Math.abs(rgA.r - 31.2) <= 1e-6, `锋矢甘露后 R=${rgA.r.toFixed(6)} 应 31.2`);
    assert.equal(battle.form, '锋矢', '甘露不应切阵型');
    // 普度单独（rAdd=24×20%=4.8）→ R=28.8（< rmax 36）
    beginBattle(XY.STAGES[4], '锋矢');
    battle.foes = [mkFoe(16, 16, 1e9, { root: 1e9 })];
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '2' });
    assert.ok(Math.abs(battle.ring.rAdd - 4.8) <= 1e-9, `普度应置 rAdd=4.8（实际 ${battle.ring.rAdd}）`);
    step(10);
    const rgP = XY.Field.info().ring;
    assert.ok(Math.abs(rgP.r - 28.8) <= 1e-6, `普度单独 R=${rgP.r.toFixed(6)} 应 28.8（< rmax 36）`);
    console.log(`  四阵几何(1.78)：${summary.join(' ')}；雁行 far+pad=34.27≤rmax 36 甘露后仍 34.27（扩圈不可见）；锋矢甘露 24→31.2；普度单独 24→28.8`);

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
XY.Battle.stop();
console.log('ring-test OK: 抖动/硬墙/圈伤/节流/参数/贴圈/分离/坡道到期/短画布/节拍/容量/视觉居中/叮噹声/四阵几何与影袭锁存 全通过');
