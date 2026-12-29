// 难度曲线回归：normal / weak / strong 三档养成 × 多 seed × 代表关模拟，硬断言 + 确定性基线漂移比较
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 固定帧时钟，避免真实 performance.now() 浮点抖动；与 battle-test.js 同款最小 DOM 桩。
global.performance = { now: () => 0 };
let frame, click, battle, result, checkpoint;
const node = {
  children: [],
  style: { setProperty() {} },
  classList: { toggle() {} },
  querySelector: () => node,
  querySelectorAll: () => Array(3).fill(node),
};
const root = {
  classList: { add() {} },
  querySelector: () => node,
  addEventListener: (_, handler) => { click = handler; },
  removeEventListener: () => { click = null; },
};
global.window = global;
global.document = { getElementById: () => root };
global.requestAnimationFrame = fn => { frame = fn; return 1; };
global.cancelAnimationFrame = () => { frame = null; };
for (const file of ['data', 'state', 'glyphs', 'battle']) {
  const name = path.join(__dirname, '../demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}
XY.Storage = { read: () => null, write: () => true };
XY.portrait = () => '';
XY.Field = { mount() {}, draw: s => { battle = s; }, stop() {}, pick: () => battle.foes.find(e => !e.fake) };
XY.UI = {
  checkpoint(point) { checkpoint = structuredClone(point); },
  end(win, earned, stats) { result = { win, earned, stats }; },
};
const prefs = { speed: 2 };
const settings = { get: () => prefs, saved: 0, save() { settings.saved++; } };
XY.Settings = settings;
let seed = 0;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

const ROOT = path.join(__dirname, '..');
const BASELINE = path.join(__dirname, 'verify/baselines/difficulty.json');
const PREP_SEED = 12345;
const PROFILES = ['normal', 'weak', 'strong'];
const PROFILE_STAGES = { normal: [1, 7, 27, 51, 81], weak: [7, 27, 51], strong: [7, 27, 51] };
const PROFILE_SEEDS = { normal: [15, 101, 202], weak: [15], strong: [15] };
const TOL = { elapsed: 0.20, minHp: 0.15, teamPower: 0.08 };
const UPDATE_CMD = 'bash tools/verify.sh --update-baselines --area difficulty --reason "调整原因"';

// 与 battle-test.js 相同的正常养成曲线：随关卡线性 + 正弦波动的装备强化等级。
function lvNormal(id) {
  return Math.max(0, Math.round(0.365 * (id - 1) + 5 * Math.sin(Math.PI * (id - 1) / 80)));
}
function gearLv(profile, id) {
  const lv = lvNormal(id);
  if (profile === 'normal') return lv;
  if (profile === 'weak') return Math.max(0, lv - 8);
  return Math.min(XY.ENHANCE.max, lv + 10);
}

function simulate(stageId, profile, seed0) {
  // 每次模拟从新档开始，避免上一档的通关奖励 / 升级 / 掉落污染。
  seed = PREP_SEED;
  XY.Storage = { read: () => null, write: () => true };
  const st = XY.State.load();
  const originalStats = XY.State.heroStats;
  if (typeof profile === 'number') {
    const stage = XY.STAGES[stageId-1], target = XY.State.stageTarget(stageId);
    st.heroes = target.heroes;
    st.level = target.level;
    st.keys = XY.STAGES.slice(0,stageId-1).map(x => x.key).filter(Boolean);
    // 统一缩放生命和攻击，按战前实际读数反求倍率，保留技能、阵型与五行差异。
    let f = 1, lo = .25, hi = 2;
    XY.State.heroStats = id => {
      const u = target.stats[target.heroes.indexOf(id)];
      return {...u, hp:u.hp*f, atk:u.atk*f, magic:60+(u.magic-60)*f};
    };
    for (let i=0; i<16; i++) {
      f = (lo+hi)/2;
      if (XY.Battle.stagePower(stage,'锋矢').ratio < profile) lo = f; else hi = f;
    }
    assert.ok(Math.abs(XY.Battle.stagePower(stage,'锋矢').ratio-profile)<.001);
  } else prepareGear(st, stageId, profile);
  const teamPower = XY.State.teamPower();
  seed = seed0;
  result = null;
  checkpoint = null;
  prefs.speed = 2;
  XY.Battle.start(XY.STAGES[stageId - 1], null, '锋矢', true);
  XY.State.heroStats = originalStats;
  return runBattle(teamPower);
}

function prepareGear(st, stageId, profile) {
  st.heroes = XY.HERO_ORDER.slice();
  for (let i = 1; i < stageId; i++) XY.State.reward(XY.STAGES[i - 1]);
  const lv = gearLv(profile, stageId);
  for (const hid of XY.HERO_ORDER) {
    for (const slot of Object.values(st.heroGear[hid].slots)) slot.lv = lv;
    for (const sl of XY.SLOTS) {
      if (sl.lib !== 'shared') continue;
      const item = XY.State.wornItem(hid, sl.id);
      if (item) item.lv = lv;
    }
  }
  for (const hid of st.heroes) {
    for (const kind of ['relic', 'mount', 'pet']) {
      const items = st.heroGear[hid].slots[kind].items;
      if (items.length) XY.State.equip(kind, items.length - 1, hid);
    }
  }
}

function runBattle(teamPower) {
  let minRatio = 1, deaths = 0;
  const prevHp = {};
  const trackTeam = () => {
    if (!battle || !battle.team) return;
    for (const h of battle.team) {
      if (prevHp[h.id] > 0 && h.hp <= 0) deaths++;
      prevHp[h.id] = h.hp;
      const ratio = h.hp / h.max;
      if (ratio < minRatio) minRatio = ratio;
    }
  };
  trackTeam();
  let clock = performance.now(), steps = 0;
  for (let i = 0; !result && i < 6000; i++) {
    frame(clock += 150);
    steps = i + 1;
    trackTeam();
  }
  const win = !!(result && result.win);
  XY.Battle.stop();
  return {
    win,
    elapsed: Math.round(steps * 0.3 * 10) / 10,
    minHp: Math.round(Math.max(0, minRatio) * 1000) / 1000,
    deaths,
    teamPower,
  };
}

function checkCurve() {
  const bounds = [[0,5],[10,20],[30,45],[55,70],[85,95],[95,100],[99,100]];
  const seeds = [101,202,307];
  const misses = [];
  for (const [i,[min,max]] of bounds.entries()) {
    const power = 60+i*10;
    let wins = 0;
    for (const seed of seeds) for (const stage of XY.STAGES) {
      if (simulate(stage.id,power/100,seed).win) wins++;
    }
    const total = seeds.length*XY.STAGES.length, rate = 100*wins/total;
    console.log(`${power}%: ${wins}/${total} = ${rate.toFixed(2)}%`);
    if (rate<min || rate>max) misses.push(power);
  }
  assert.deepEqual(misses, [], '通关率偏离目标的战力档位');
}

function main() {
  if (process.argv.includes('--curve')) return checkCurve();
  const writeBaseline = process.argv.includes('--write-baseline');
  const t0 = Date.now();
  let checks = 0;
  const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
  let baseChecks = 0;

  // 1) 跑完所有 profile × stage × seed，记录指标
  const metrics = {};
  for (const profile of PROFILES) {
    for (const stage of PROFILE_STAGES[profile]) {
      for (const s0 of PROFILE_SEEDS[profile]) {
        const key = `${profile}:${stage}:${s0}`;
        const m = simulate(stage, profile, s0);
        metrics[key] = m;
        console.log(`  ${key.padEnd(15)} win=${m.win ? 'Y' : 'N'} elapsed=${m.elapsed.toFixed(1).padStart(5)}s minHp=${m.minHp.toFixed(3)} deaths=${m.deaths} power=${m.teamPower}`);
        ok(Number.isFinite(m.elapsed) && m.elapsed > 0, `${key} elapsed 应为有限正数`);
        ok(Number.isFinite(m.minHp) && m.minHp >= 0 && m.minHp <= 1, `${key} minHp 应在 [0,1]`);
        ok(Number.isInteger(m.deaths) && m.deaths >= 0, `${key} deaths 应为非负整数`);
        ok(Number.isFinite(m.teamPower) && m.teamPower > 0, `${key} teamPower 应为有限正数`);
      }
    }
  }
  assert.equal(Object.keys(metrics).length, 21, '应产出 21 组指标（normal 5×3 + weak 3 + strong 3）');

  // 2) 硬断言：normal 全胜、节奏区间、最低血量、阵亡、teamPower 随关递增
  for (const stage of PROFILE_STAGES.normal) {
    for (const s0 of PROFILE_SEEDS.normal) {
      const key = `normal:${stage}:${s0}`;
      const m = metrics[key];
      ok(m.win === true, `${key} normal 应通关`);
      if (stage <= 3) ok(m.elapsed > 0 && m.elapsed <= 160, `${key} 时长应 ≤160s（实得 ${m.elapsed}s）`);
      else ok(m.elapsed >= 60 && m.elapsed <= 180, `${key} 时长应在 60-180s（实得 ${m.elapsed}s）`);
      ok(m.minHp >= 0.10, `${key} 最低血量比例应 ≥0.10（实得 ${m.minHp}）`);
      ok(m.deaths <= 1, `${key} 阵亡次数应 ≤1（实得 ${m.deaths}）`);
    }
  }
  for (let i = 1; i < PROFILE_STAGES.normal.length; i++) {
    const prevId = PROFILE_STAGES.normal[i - 1], curId = PROFILE_STAGES.normal[i];
    for (const s0 of PROFILE_SEEDS.normal) {
      const prev = metrics[`normal:${prevId}:${s0}`], cur = metrics[`normal:${curId}:${s0}`];
      ok(cur.teamPower > prev.teamPower,
        `normal 第 ${curId} 难 teamPower(${cur.teamPower}) 应大于第 ${prevId} 难(${prev.teamPower})`);
    }
  }

  // 3) 硬断言：weak 不优于 normal（同关同 seed 15）
  for (const stage of PROFILE_STAGES.weak) {
    const w = metrics[`weak:${stage}:15`];
    const n = metrics[`normal:${stage}:15`];
    ok(w.teamPower < n.teamPower, `weak 第 ${stage} 难 teamPower(${w.teamPower}) 应低于 normal(${n.teamPower})`);
    if (w.win) {
      ok(w.elapsed >= n.elapsed, `weak 第 ${stage} 难 elapsed(${w.elapsed}) 不应快于 normal(${n.elapsed})`);
      ok(w.minHp <= n.minHp, `weak 第 ${stage} 难 minHp(${w.minHp}) 不应高于 normal(${n.minHp})`);
      ok(w.elapsed > n.elapsed || w.minHp < n.minHp,
        `weak 第 ${stage} 难至少一项应严格差于 normal（elapsed ${w.elapsed}/${n.elapsed}, minHp ${w.minHp}/${n.minHp}）`);
      ok(w.deaths >= n.deaths, `weak 第 ${stage} 难 deaths(${w.deaths}) 不应少于 normal(${n.deaths})`);
    }
  }

  // 4) 硬断言：strong 全胜且关键指标不劣于 normal
  for (const stage of PROFILE_STAGES.strong) {
    const s = metrics[`strong:${stage}:15`];
    const n = metrics[`normal:${stage}:15`];
    const w = metrics[`weak:${stage}:15`];
    const key = `strong:${stage}:15`;
    ok(s.win === true, `${key} strong 应通关`);
    ok(s.elapsed <= n.elapsed * 1.05, `${key} elapsed(${s.elapsed}) 不应明显慢于 normal(${n.elapsed})`);
    // 不限次施法后，治疗与换波时序影响单局最低血量，按相同种子配对比较。
    let hpDelta = 0;
    for (const seed of PROFILE_SEEDS.normal) {
      const strong = metrics[`strong:${stage}:${seed}`] || simulate(stage, 'strong', seed);
      const normal = metrics[`normal:${stage}:${seed}`];
      ok(strong.win && strong.deaths <= normal.deaths, `strong:${stage}:${seed} 应通关且阵亡不多于 normal`);
      hpDelta += strong.minHp - normal.minHp;
    }
    hpDelta /= PROFILE_SEEDS.normal.length;
    ok(hpDelta >= -0.02, `第 ${stage} 难 strong 平均最低血量差 ${hpDelta} 不应低于 -0.02`);
    ok(s.deaths <= n.deaths, `${key} deaths(${s.deaths}) 不应多于 normal(${n.deaths})`);
    ok(s.teamPower > n.teamPower, `${key} teamPower(${s.teamPower}) 应高于 normal(${n.teamPower})`);
    ok(s.teamPower > w.teamPower, `${key} teamPower(${s.teamPower}) 应高于 weak(${w.teamPower})`);
  }

  // 5) 基线写入 / 漂移比较
  const payload = {
    version: 1,
    profiles: PROFILES,
    stages: { normal: PROFILE_STAGES.normal, weak: PROFILE_STAGES.weak, strong: PROFILE_STAGES.strong },
    seeds: { normal: PROFILE_SEEDS.normal, weak: PROFILE_SEEDS.weak, strong: PROFILE_SEEDS.strong },
    tolerances: TOL,
    metrics: {},
  };
  for (const profile of PROFILES) {
    for (const stage of PROFILE_STAGES[profile]) {
      for (const s0 of PROFILE_SEEDS[profile]) {
        const key = `${profile}:${stage}:${s0}`;
        payload.metrics[key] = metrics[key];
      }
    }
  }
  const expectedKeys = Object.keys(payload.metrics);

  if (writeBaseline) {
    fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
    fs.writeFileSync(BASELINE, JSON.stringify(payload, null, 2) + '\n');
    console.log(`已写入难度基线 ${path.relative(ROOT, BASELINE)}（${expectedKeys.length} 组指标；硬断言 ${checks} 项通过；耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`);
    return;
  }

  if (!fs.existsSync(BASELINE)) {
    console.error(`缺少难度基线 ${path.relative(ROOT, BASELINE)}`);
    console.error('请先运行：' + UPDATE_CMD);
    process.exitCode = 1;
    return;
  }
  let base;
  try {
    base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  } catch (err) {
    console.error(`难度基线无法解析（${path.relative(ROOT, BASELINE)}）：${err.message}`);
    console.error('请重新生成：' + UPDATE_CMD);
    process.exitCode = 1;
    return;
  }
  const drift = [];
  if (!base || base.version !== 1 || !base.metrics || typeof base.metrics !== 'object' || Array.isArray(base.metrics)) {
    console.error('难度基线格式非法（需 version=1 且包含 metrics 对象）');
    console.error('请重新生成：' + UPDATE_CMD);
    process.exitCode = 1;
    return;
  }
  const baseKeys = Object.keys(base.metrics);
  if (baseKeys.length !== expectedKeys.length) {
    drift.push(`基线指标数 ${baseKeys.length} 与当前 ${expectedKeys.length} 不一致，请确认 profile/关卡/seed 配置`);
  }
  for (const key of expectedKeys) {
    const b = base.metrics[key], c = metrics[key];
    baseChecks++;
    if (!b) { drift.push(`${key} 缺少基线记录`); continue; }
    if (b.win === true && c.win !== true) drift.push(`${key} win 回退：基线 win=true，当前 win=${c.win}`);
    if (Number.isFinite(b.elapsed) && b.elapsed > 0) {
      baseChecks++;
      const dev = Math.abs(c.elapsed - b.elapsed) / b.elapsed;
      if (dev > TOL.elapsed + 1e-9) drift.push(`${key} elapsed 漂移 ${(dev * 100).toFixed(1)}%（当前 ${c.elapsed}s，基线 ${b.elapsed}s，容差 ±${Math.round(TOL.elapsed * 100)}%）`);
    }
    if (Number.isFinite(b.minHp)) {
      baseChecks++;
      const dev = Math.abs(c.minHp - b.minHp);
      if (dev > TOL.minHp + 1e-9) drift.push(`${key} minHp 漂移 ${dev.toFixed(3)}（当前 ${c.minHp}，基线 ${b.minHp}，容差 ±${TOL.minHp}）`);
    }
    if (Number.isFinite(b.teamPower) && b.teamPower > 0) {
      baseChecks++;
      const dev = Math.abs(c.teamPower - b.teamPower) / b.teamPower;
      if (dev > TOL.teamPower + 1e-9) drift.push(`${key} teamPower 漂移 ${(dev * 100).toFixed(1)}%（当前 ${c.teamPower}，基线 ${b.teamPower}，容差 ±${Math.round(TOL.teamPower * 100)}%）`);
    }
  }
  if (drift.length) {
    for (const line of drift) console.error('  ✗ ' + line);
    console.error(`难度基线漂移 ${drift.length} 项；如为有意的平衡调整，请运行：${UPDATE_CMD}`);
    process.exitCode = 1;
    return;
  }
  console.log(`通过难度曲线回归：normal 5 关×3 seed、weak/strong 3 关×1 seed；硬断言 ${checks} 项 + 基线比较 ${baseChecks} 项（win 不回退 / elapsed ±20% / minHp ±0.15 / teamPower ±8%）；耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main();
