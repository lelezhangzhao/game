/* 护法圈回归（node 第 15 套）：
 * 1) 抖动/排序（AC-1） 2) 逼近与硬墙（AC-1/AC-2/AC-6） 3) hitAt 节流
 * 4) 圈参数/扩圈坡道/形态优先级（AC-4/AC-6） 5) scroll 圈伤 ×0.8（AC-7）
 * 6) 贴圈与 foeRings 一致性（AC-1） 7) 分离 r_p+r_q 与确定性（AC-3） 8) 扩圈到期与 expandRate=0（AC-4）
 * 9) 短画布允许出画 场景 A/B/C（AC-5） 10) 隔圈攻 2.0s 节拍与 wasTouch 吸附（AC-6）
 * 11) 容量 31/39/42 与 100 怪压力（AC-8）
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
function beginBattle(stage = XY.STAGES[4]) {
  clock = 0;
  battle = null;
  result = null;
  XY.Battle.start(stage, null, '锋矢', false);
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
  assert.equal(R, 32, '四人锋矢初始半径应为 32');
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
  assert.equal(infA.ring.r, 32, '初始半径应为 32');
  assert.equal(infA.ring.form, null, '初始不应有形态');
  const tang = battle.team.find(h => h.id === 'tang');
  const sha = battle.team.find(h => h.id === 'sha');

  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });                                   // 甘露
  assert.equal(tang.cd[0], 14, '甘露应进入 14s 冷却');
  assert.ok(battle.ring.rUntil > battle.t, '甘露 rUntil 应晚于当前时刻');
  assert.ok(Math.abs(battle.ring.rAdd - 9.6) <= 1e-9, `甘露应加半径 30%（rAdd=${battle.ring.rAdd}）`);
  assert.ok(Math.abs(battle.ring.rDur - 0.25) <= 1e-12, `甘露坡道时长应 0.25s（实际 ${battle.ring.rDur}）`);
  // AC-4：0.25s smoothstep 缓入坡道（u=min(1,f·dt/0.25)，r=32+9.6·u²(3−2u)）
  const dtF = FRAME_MS / 1000, smooth = u => u * u * (3 - 2 * u);
  const rampR = [];
  let prevR = XY.Field.info().ring.r;
  assert.ok(Math.abs(prevR - 32) <= 1e-9, `甘露前半径应 32（实际 ${prevR}）`);
  for (let f = 1; f <= 10; f++) {
    step(1);
    const r = XY.Field.info().ring.r;
    rampR.push(r);
    const exp = 32 + 9.6 * smooth(Math.min(1, f * dtF / 0.25));
    const expPrev = 32 + 9.6 * smooth(Math.min(1, (f - 1) * dtF / 0.25));
    assert.ok(r >= prevR - 1e-12, `甘露扩圈第 ${f} 帧应单调非降（${prevR} → ${r}）`);
    assert.ok(Math.abs(r - exp) <= 1e-6, `甘露扩圈第 ${f} 帧 r=${r} 应≈${exp}`);
    assert.ok(Math.abs((r - prevR) - (exp - expPrev)) <= 1e-6,
      `甘露第 ${f} 帧增量 ${(r - prevR).toFixed(6)} 应匹配 smoothstep ${(exp - expPrev).toFixed(6)}`);
    prevR = r;
  }
  assert.ok(Math.abs(rampR[0] - 32.467) <= 0.01, `坡道首帧 r≈32.467（实际 ${rampR[0]}）`);
  assert.ok(rampR[0] < 41.6 - 0.5, `坡道首帧应明显小于目标 41.6（实际 ${rampR[0]}）`);
  assert.ok(Math.abs(rampR[6] - 41.480) <= 0.01, `坡道第 7 帧 r≈41.480（实际 ${rampR[6]}）`);
  for (let f = 8; f <= 10; f++) {
    assert.ok(Math.abs(rampR[f - 1] - 41.6) <= 1e-6, `坡道第 ${f} 帧起 u=1 应达 41.6（实际 ${rampR[f - 1]}）`);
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
  assert.ok(inf.ring.r > 32.5, '普度后 info().ring.r 仍应 > 32.5');

  press({ do: 'select', id: 'sha' });
  press({ do: 'skill', id: '0' });                                   // 流沙壁垒
  assert.equal(sha.cd[0], 9, '流沙壁垒应进入 9s 冷却');
  assert.equal(battle.ring.guard, 'sand', '流沙壁垒应置 ring.guard=sand');
  assert.ok(battle.ring.guardUntil > battle.t, '流沙壁垒 guardUntil 应未过期');
  step(1);
  assert.equal(battle.ring.guard, 'sand', '沙障应持续');
  assert.ok(battle.ring.guardUntil > battle.t, '沙障 guardUntil 应 > battle.t');
  console.log(`  参数A：甘露坡道 r 首帧=${rampR[0].toFixed(4)} 第7帧=${rampR[6].toFixed(4)} 第8帧起=${rampR[7].toFixed(4)}；普度后 r=${inf.ring.r.toFixed(4)}（>32.5，form=null），护身/普度 bell、流沙壁垒 sand 均生效`);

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
  assert.ok(inf0 && inf0.ring && inf0.ring.r >= 32, 'env 场景护法圈应生效');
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

  // AC-7：圈伤 ×0.8 —— normal 与 scroll 同为 lim=35.6，同点/同 tick/同 scale，唯一差异 B.scroll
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
  // 贴圈（右侧 lim）与贴顶（上方 35.6/1.78=20，恰为 35.6 环）各 1 只
  const f1 = mkFoe(c.x + lim0, c.y, 1e9, { root: 1e9 });
  const f2 = mkFoe(c.x, c.y - lim0 / aspect, 1e9, { root: 1e9 });
  battle.foes = [f1, f2];
  assert.ok(Math.abs(Math.hypot(f2.x - c.x, (f2.y - c.y) * aspect) - lim0) <= 1e-9, 'f2 初始应贴 35.6 环');
  press({ do: 'select', id: 'tang' });
  press({ do: 'skill', id: '0' });
  step(10);
  const infA = XY.Field.info();
  assert.ok(Math.abs(infA.ring.r - 41.6) <= 1e-6, `坡道走满后 r 应 41.6（实际 ${infA.ring.r}）`);
  const limA = infA.ring.r + XY.foeR('normal');
  assert.ok(Math.abs(limA - 45.2) <= 1e-6, `甘露 lim 应 45.2（实际 ${limA}）`);
  for (const [name, e] of [['f1', f1], ['f2', f2]]) {
    const d = Math.hypot(e.x - c.x, (e.y - c.y) * aspect);
    assert.ok(d >= limA - 1e-6, `${name} 甘露后 ringDist ${d.toFixed(4)} 应 ≥ 45.2−1e-6`);
    assert.ok(Math.abs(d - limA) <= 0.05, `${name} 甘露后应贴 45.2 环（|d−lim|=${Math.abs(d - limA).toFixed(4)}）`);
  }
  const snap = [{ x: f1.x, y: f1.y }, { x: f2.x, y: f2.y }];
  let guard = 0;
  while (battle.t < battle.ring.rUntil && guard++ < 400) step(1);
  assert.ok(guard < 400, `甘露应于 400 帧内到期（已 ${guard} 帧）`);
  step(1);
  const infB = XY.Field.info();
  assert.ok(Math.abs(infB.ring.r - 32) <= 1e-9, `到期后 r 应回到 32（实际 ${infB.ring.r}）`);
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

  // expandRate=0 → 无坡道，甘露首帧即 41.6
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
    assert.ok(Math.abs(firstR - 41.6) <= 1e-6, `expandRate=0 甘露首帧 r 应即 41.6（实际 ${firstR}）`);
  } finally {
    B.expandRate = oldRate;
  }
  console.log(`  坡道到期：甘露后 f1/f2 d=${d1b.toFixed(4)}/${d2b.toFixed(4)} → 到期 r=${infB.ring.r}（±1e-9）且不回吸；expandRate=0 首帧 r=${firstR.toFixed(4)}`);
}

/* ── 9) 短画布允许出画 场景 A/B/C（AC-5） ── */
function testShortCanvas() {
  const oldW = node.clientWidth, oldH = node.clientHeight;
  try {
    // 场景 A：360×247（a=247/360≈0.686111），甘露后 lim=45.2，8 怪初始半径 31 全触圈
    node.clientWidth = 360; node.clientHeight = 247;
    setupNormal();
    const aspA = 247 / 360;
    assert.ok(Math.abs(battle.aspect - aspA) <= 1e-12, `场景A aspect 应 247/360（实际 ${battle.aspect}）`);
    const infA0 = XY.Field.info();
    assert.equal(infA0.view.w, 360, '场景A view.w 应 360');
    assert.equal(infA0.view.h, 247, '场景A view.h 应 247');
    const cA = { x: infA0.ring.x, y: infA0.ring.y };
    assert.ok(Math.abs(cA.x - 46) <= 1e-9 && Math.abs(cA.y - 52) <= 1e-9, `场景A 圆心应 (46,52)（实际 ${cA.x},${cA.y}）`);
    assert.equal(infA0.ring.r, 32, '场景A 初始半径应 32');
    const angsA = [15, 60, 105, 150, 195, 240, 285, 330].map(a => a * Math.PI / 180);
    const foesA = angsA.map(a => mkFoe(cA.x + Math.cos(a) * 31, cA.y + Math.sin(a) * 31 / aspA, 1e9, { root: 1e9 }));
    for (const e of foesA) assert.ok(e.x >= 3 && e.x <= 97 && e.y >= 3 && e.y <= 97, `场景A 初始怪应在 [3,97]（${e.x},${e.y}）`);
    battle.foes = foesA;
    press({ do: 'select', id: 'tang' });
    press({ do: 'skill', id: '0' });
    step(12);
    const infA = XY.Field.info();
    assert.ok(Math.abs(infA.ring.r - 41.6) <= 1e-6, `场景A 甘露后 r 应 41.6（实际 ${infA.ring.r}）`);
    const limA = infA.ring.r + XY.foeR('normal');
    assert.ok(Math.abs(limA - 45.2) <= 1e-6, `场景A lim 应 45.2（实际 ${limA}）`);
    const wallA = [];
    for (const e of foesA) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), '场景A 怪坐标应有限');
      assert.ok(e.x >= 3 - 1e-9 && e.x <= 97 + 1e-9, `场景A x=${e.x} 出画 [3,97]`);
      assert.ok(e.y >= 3 - 1e-9 && e.y <= 97 + 1e-9, `场景A y=${e.y} 出画 [3,97]`);
      const d = Math.hypot(e.x - cA.x, (e.y - cA.y) * aspA);
      assert.ok(d >= limA - 1e-6, `场景A ringDist ${d.toFixed(4)} 应 ≥ 45.2−1e-6`);
      if (Math.abs(e.y - 3) <= 1e-9 || Math.abs(e.y - 97) <= 1e-9) wallA.push(e);
    }
    assert.ok(wallA.length >= 1, '场景A 应有 ≥1 只贴 y 边（y∈{3,97}）');
    for (const e of wallA) {
      const d = Math.hypot(e.x - cA.x, (e.y - cA.y) * aspA);
      assert.ok(Math.abs(d - limA) <= 0.05, `场景A 贴边怪应同时贴 45.2 环（|d−lim|=${Math.abs(d - limA).toFixed(4)}）`);
    }

    // 场景 B：390×372（a=372/390≈0.953846），boss lim=38 + 3 normal lim=35.6
    node.clientWidth = 390; node.clientHeight = 372;
    setupNormal();
    const aspB = 372 / 390;
    assert.ok(Math.abs(battle.aspect - aspB) <= 1e-12, `场景B aspect 应 372/390（实际 ${battle.aspect}）`);
    const infB0 = XY.Field.info();
    assert.equal(infB0.view.w, 390, '场景B view.w 应 390');
    assert.equal(infB0.view.h, 372, '场景B view.h 应 372');
    const cB = { x: infB0.ring.x, y: infB0.ring.y };
    const limBoss = infB0.ring.r + XY.foeR('boss');
    assert.ok(Math.abs(limBoss - 38) <= 1e-12, `场景B boss lim 应 38（实际 ${limBoss}）`);
    const foesB = [
      mkFoe(cB.x + limBoss - 1, cB.y, 1e9, { root: 1e9, kind: 'boss' }),
      mkFoe(cB.x - 35, cB.y, 1e9, { root: 1e9 }),
      mkFoe(cB.x, cB.y + 35 / aspB, 1e9, { root: 1e9 }),
      mkFoe(cB.x, cB.y - 35 / aspB, 1e9, { root: 1e9 }),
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
    assert.ok(Math.abs(infC.ring.r - 41.6) <= 1e-6, `场景C 甘露后 r 应 41.6（实际 ${infC.ring.r}）`);
    const limC = infC.ring.r + XY.foeR('normal');
    assert.ok(Number.isFinite(cf1.x) && Number.isFinite(cf1.y), '场景C 怪坐标应有限（无 NaN）');
    assert.ok(cf1.y < 3, `场景C 怪应被写到 y<3（实际 y=${cf1.y}）`);
    assert.ok(Math.abs(cf1.x - 90) <= 1e-6, `场景C 怪 x 应保持 90（实际 ${cf1.x}）`);
    const expY = 10 - limC / aspA;
    assert.ok(Math.abs(cf1.y - expY) <= 0.05, `场景C y=${cf1.y} 应≈10−lim/a=${expY}`);
    const dC1 = Math.hypot(cf1.x - 90, (cf1.y - 10) * aspA);
    assert.ok(dC1 >= limC - 1e-6, `场景C ringDist ${dC1} 应 ≥ 45.2−1e-6`);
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
      assert.ok(dz >= 35.6 - 1e-6, `d≈0 ${n} ringDist ${dz} 应 ≥ 35.6−1e-6`);
      assert.ok(Math.abs(dz - 35.6) <= 1e-6, `d≈0 ${n} 应被推到 35.6 环上（dz=${dz}）`);
    }
    assert.ok(Math.abs(z1.x - z2.x) <= 1e-12 && Math.abs(z1.y - z2.y) <= 1e-12,
      `d≈0 两次运行应同坐标（${z1.x},${z1.y} vs ${z2.x},${z2.y}）`);
    console.log(`  短画布：A 360×247 8 怪 0 出画、贴边 ${wallA.length} 只（|d−45.2|≤0.05）；B 390×372 boss+3 normal 0 出画贴 lim；C → (${snapC.x.toFixed(2)},${snapC.y.toFixed(2)}) 固定点且两次一致；d≈0 → (${z1.x.toFixed(2)},${z1.y.toFixed(2)}) 两次一致`);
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

/* ── 11) 容量 31/39/42 与 100 怪压力（AC-8） ── */
function testCapacity() {
  const capOf = (R, r) => Math.floor(Math.PI / Math.asin(r / (R + r)) + 1e-9);
  const rN = XY.foeR('normal');
  assert.ok(Math.abs(rN - 3.6) <= 1e-12, `XY.foeR('normal') 应 3.6（实际 ${rN}）`);
  assert.equal(capOf(32, rN), 31, 'R=32 容量应 31');
  assert.equal(capOf(41.6, rN), 39, 'R=41.6 容量应 39');
  assert.equal(capOf(45, rN), 42, 'R=45 容量应 42');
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
  console.log(`  容量：cap(32/41.6/45)=31/39/42；normal 稳定帧最小配对 ${minStablePair.toFixed(4)}（≥7.15）；100 怪×60 帧 ${ms.toFixed(1)}ms，全部 ringDist≥lim−1e-6 且有限`);
}

/* ── 12) 视觉外廓避让与 foeViews 契约（AC-1/AC-2/AC-4/AC-5） ── */
function testVisualViews() {
  const K2D = { normal:.44, armor:.44, resist:.44, hexer:.44, breaker:.44, assassin:.47, bone:.47, ranged:.42, flying:.52, elite:.52, boss:.52, healer:.54, summoner:.54, tang:.54, wukong:.51, bajie:.57, sha:.59, scroll:.40 };
  const K_UNKNOWN = 0.71, RING_VIS = 1.04;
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
    const geomOf = inf => {
      const W = inf.view.w, H = inf.view.h;
      return { W, H, Cx: inf.ring.x * W / 100, Cy: inf.ring.y * H / 100, Rpx: inf.ring.r * W / 100, Rvis: RING_VIS * inf.ring.r * W / 100 };
    };
    const gapOf = (v, g) => Math.hypot(v.x - g.Cx, v.y - g.Cy) - (g.Rvis + v.r);
    const checkViews = (inf, label) => {
      assert.ok(Array.isArray(inf.foeViews), `${label} foeViews 应为数组`);
      for (const v of inf.foeViews) {
        assert.deepEqual(Object.keys(v).sort(), ['fake', 'kind', 'r', 'seq', 'x', 'y'], `${label} foeViews 项字段应为 {seq,kind,fake,x,y,r}`);
        assert.ok(Number.isInteger(v.seq) && typeof v.kind === 'string' && typeof v.fake === 'boolean', `${label} foeViews seq/kind/fake 类型应正确`);
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.r) && v.r > 0, `${label} foeViews x/y/r 应有限且 r>0`);
      }
    };
    const kinds = ['normal', 'elite', 'boss', 'flying'];

    // ①②③ schema/覆盖 + gap + r 表：4 kind 贴圈 + fake + clone(portrait tang) + 未知 rawKind(portrait dragon) + scroll(圈心)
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
    const g = geomOf(inf);
    const vBy = new Map(inf.foeViews.map(v => [v.seq, v]));
    const rBy = new Map(inf.foeRings.map(f => [f.seq, f]));
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i], v = vBy.get(e.seq);
      assert.ok(v, `${kinds[i]} 应入 foeViews（seq=${e.seq}）`);
      assert.equal(v.kind, kinds[i], `${kinds[i]} foeViews.kind 应为 ${kinds[i]}`);
      assert.equal(v.fake, false, `${kinds[i]} foeViews.fake 应为 false`);
    }
    const vFake = vBy.get(kFake.seq);
    assert.ok(vFake, 'fake 应入 foeViews');
    assert.equal(vFake.kind, 'normal', 'fake foeViews.kind 应为 normal');
    assert.equal(vFake.fake, true, 'fake foeViews.fake 应为 true');
    const vClone = vBy.get(kClone.seq);
    assert.ok(vClone, 'clone 应入 foeViews');
    assert.equal(vClone.kind, 'tang', 'clone（portrait:tang）foeViews.kind 应为 tang');
    assert.equal(vClone.fake, false, 'clone foeViews.fake 应为 false');
    const vUnknown = vBy.get(kUnknown.seq);
    assert.ok(vUnknown, '未知 rawKind 应入 foeViews');
    assert.equal(vUnknown.kind, 'normal', '未知 rawKind foeViews.kind 应回退 normal');
    assert.equal(vUnknown.fake, false, '未知 rawKind foeViews.fake 应为 false');
    assert.ok(!vBy.has(kScroll.seq), 'scroll 不应入 foeViews');
    assert.ok(rBy.has(kScroll.seq), 'foeRings 应仍含 scroll');
    assert.ok(!rBy.has(kFake.seq), 'foeRings 不应含 fake');
    let minGapMain = Infinity;
    for (const v of inf.foeViews) {
      const gap = gapOf(v, g);
      assert.ok(Number.isFinite(gap) && gap >= -0.5, `主场景 seq=${v.seq} gap=${gap} 应有限且 ≥ −0.5（Rvis=${g.Rvis}）`);
      minGapMain = Math.min(minGapMain, gap);
    }
    const size = Math.min(W0 * .207, H0 * .154, 127);
    const scale = Math.min(.76, 3.8 / Math.sqrt(battle.foes.length));
    const rSpecs = [
      [foes[0], K2D.normal, scale, 'normal'],
      [foes[1], K2D.elite, scale * 1.4, 'elite'],
      [foes[2], K2D.boss, 1.32, 'boss'],
      [foes[3], K2D.flying, scale, 'flying'],
      [kFake, K2D.normal, scale, 'fake'],
      [kClone, K2D.tang, scale, 'clone'],
      [kUnknown, K_UNKNOWN, scale, 'unknown'],
    ];
    for (const [e, k, factor, name] of rSpecs) {
      const d = size * factor, v = vBy.get(e.seq);
      assert.ok(v.r >= (k + 0.15) * d - 1e-9, `${name} r=${v.r} 应 ≥ (K2D+0.15)*d=${(k + 0.15) * d}`);
      assert.ok(v.r <= 0.9 * d, `${name} r=${v.r} 应 ≤ 0.9*d=${0.9 * d}`);
    }
    assert.ok(vUnknown.r >= 0.86 * size * scale - 1e-9, `未知 rawKind r=${vUnknown.r} 应 ≥ 0.86*d=${0.86 * size * scale}`);

    // ① bone：临时 battle.copies=true → rawKind=bone（K2D.bone 0.47、factor 1.32），用完恢复
    setupNormal();
    const hadCopies = Object.prototype.hasOwnProperty.call(battle, 'copies');
    const oldCopies = battle.copies;
    let boneView;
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
      boneView = infB.foeViews[0];
      assert.equal(boneView.seq, bone.seq, 'bone foeViews.seq 应一致');
      assert.equal(boneView.kind, 'bone', 'copies 时 foeViews.kind 应为 bone');
      assert.equal(boneView.fake, false, 'bone foeViews.fake 应为 false');
      const gB = geomOf(infB);
      const gapB = gapOf(boneView, gB);
      assert.ok(Number.isFinite(gapB) && gapB >= -0.5, `bone gap=${gapB} 应有限且 ≥ −0.5`);
      const dB = Math.min(infB.view.w * .207, infB.view.h * .154, 127) * 1.32;
      assert.ok(boneView.r >= (K2D.bone + 0.15) * dB - 1e-9, `bone r=${boneView.r} 应 ≥ 0.62*d=${0.62 * dB}`);
      assert.ok(boneView.r <= 0.9 * dB, `bone r=${boneView.r} 应 ≤ 0.9*d=${0.9 * dB}`);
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
    const gS = geomOf(infS);
    assert.equal(infS.foeViews.length, 0, `scroll 场景 foeViews 应为空，实际 ${infS.foeViews.length}`);
    assert.equal(infS.foeRings.length, 1, 'scroll 场景 foeRings 应含 scroll（1 项）');
    const sr = infS.foeRings[0];
    assert.equal(sr.seq, kScroll2.seq, 'foeRings 项应为 scroll');
    assert.ok(Math.abs(sr.x - gS.Cx) <= 1e-9 && Math.abs(sr.y - gS.Cy) <= 1e-9, `scroll 不应被 push（foeRings 应位于圈心 ${gS.Cx},${gS.Cy}，实际 ${sr.x},${sr.y}）`);
    assert.equal(XY.Field.pick({ clientX: gS.Cx, clientY: gS.Cy }, battle), kScroll2, '圈心拾取应命中 scroll');
    const dS = Math.min(gS.W * .207, gS.H * .154, 127);
    let probes = 0;
    for (let k = 0; k < 32; k++) {
      for (const f of [0.55, 0.65, 0.75, 0.86]) {
        const rad = gS.Rvis + f * dS, a = k * Math.PI * 2 / 32;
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
      const gC = geomOf(infC);
      assert.equal(infC.foeViews.length, 5, `短画布 foeViews 应 5 项，实际 ${infC.foeViews.length}`);
      let minGapC = Infinity, outCanvas = 0;
      for (const v of infC.foeViews) {
        const gap = gapOf(v, gC);
        assert.ok(Number.isFinite(gap) && gap >= -0.5, `短画布 seq=${v.seq} gap=${gap} 应有限且 ≥ −0.5`);
        minGapC = Math.min(minGapC, gap);
        if (v.y + v.r > infC.view.h || v.y - v.r < 0 || v.x + v.r > infC.view.w || v.x - v.r < 0) outCanvas++;
      }
      shortStat = { n: infC.foeViews.length, minGap: minGapC, outCanvas };
    } finally {
      node.clientWidth = oldW; node.clientHeight = oldH;
    }

    // ⑥ jitter 场景 14 normal 300 帧：按 seq 配对逐帧视觉中心位移 ≤2.5px、len 14、每帧 gap≥−0.5、无 NaN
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
    let prevJ = null, maxMove = 0, maxMoveAt = '', jitGapMin = Infinity;
    for (let k = 1; k <= 300; k++) {
      step(1);
      const infJ = XY.Field.info();
      assert.equal(infJ.foeViews.length, 14, `jitter 第 ${k} 帧 foeViews 应 14 项（实际 ${infJ.foeViews.length}）`);
      checkViews(infJ, `jitter 第 ${k} 帧`);
      const gJ = geomOf(infJ), cur = new Map();
      for (const v of infJ.foeViews) {
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y), `jitter 第 ${k} 帧 seq=${v.seq} 视觉中心应有限（无 NaN）`);
        const gap = gapOf(v, gJ);
        assert.ok(Number.isFinite(gap) && gap >= -0.5, `jitter 第 ${k} 帧 seq=${v.seq} gap=${gap} 应 ≥ −0.5`);
        jitGapMin = Math.min(jitGapMin, gap);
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

    console.log(`  视觉外廓：主场景 foeViews=7/foeRings=7 minGap=${minGapMain.toExponential(2)} r表 7 项通过；bone r=${boneView.r.toFixed(2)}；scroll 0 入且 ${probes} 探针 0 命中；短画布 n=${shortStat.n} minGap=${shortStat.minGap.toExponential(2)} 出画 ${shortStat.outCanvas}；jitter 14×300 帧 maxMove=${maxMove.toFixed(4)}px @${maxMoveAt} minGap=${jitGapMin.toExponential(2)}；两次 draw foeViews/foeRings/order 一致`);
  } finally {
    document.createElement = realCreate;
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
XY.Battle.stop();
console.log('ring-test OK: 抖动/硬墙/圈伤/节流/参数/贴圈/分离/坡道到期/短画布/节拍/容量/视觉外廓 全通过');
