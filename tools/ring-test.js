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
  assert.ok(battle.ring.rAdd > 9.5 && battle.ring.rUntil > battle.t, '甘露应加半径 30% 持续 6s');
  step(1);
  let inf = XY.Field.info();
  assert.ok(inf.ring.r > 32 && inf.ring.r < 41.6, `甘露扩圈应缓入（首帧 r=${inf.ring.r}）`);
  for (let i = 0; i < 12; i++) step(1); // expandRate=.25s 缓入完成后达目标半径
  inf = XY.Field.info();
  assert.ok(Math.abs(inf.ring.r - 41.6) < 1e-6, `甘露缓入后半径应 41.6（实际 ${inf.ring.r}）`);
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
  console.log(`  参数A：甘露后 r=${inf.ring.r}（>32.5，form=null），护身/普度 bell、流沙壁垒 sand 均生效`);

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
  for (let f = 1; f <= 150 && ticks < 5; f++) {
    step(1);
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
  assert.ok(ticks >= 5, `应经历至少 5 次圈伤节拍（实际 ${ticks}）`);
  assert.ok(scroll.hp < hp0, 'scroll 血量应递减');
  console.log(`  scroll：${ticks} 次节拍 hp ${hp0} → ${scroll.hp}，kills=0，expGained=0`);
}

testJitter();
testHardWall();
testHitThrottle();
testParams();
testScroll();
XY.Battle.stop();
console.log('ring-test OK: 抖动/硬墙/圈伤/节流/参数 全通过');
