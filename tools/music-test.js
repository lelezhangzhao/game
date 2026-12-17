// 背景音乐回归：源码约束、共享 AudioContext、未手势不建上下文、场景幂等与切换、duck、挂起/恢复、cue 回落、URL 静音与降级
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const stubSrc = fs.readFileSync(path.join(__dirname, 'e2e/audio_stub.js'), 'utf8');
const audioSrc = fs.readFileSync(path.join(ROOT, 'demo/js/audio.js'), 'utf8');
const musicSrc = fs.readFileSync(path.join(ROOT, 'demo/js/music.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');
const mainSrc = fs.readFileSync(path.join(ROOT, 'demo/js/main.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT, 'demo/js/ui.js'), 'utf8');
const battleSrc = fs.readFileSync(path.join(ROOT, 'demo/js/battle.js'), 'utf8');

// 0) 源码静态约束
assert.ok(!/Date\.now/.test(musicSrc), 'music.js 不得使用 Date.now（e2e 冻结时间）');
assert.ok(!/Math\.random/.test(musicSrc), 'music.js 不得使用 Math.random（保持确定性）');
assert.ok(!/new Date/.test(musicSrc), 'music.js 不得使用 new Date');
const posAudio = html.indexOf('js/audio.js');
const posMusic = html.indexOf('js/music.js');
const posUi = html.indexOf('js/ui.js');
assert.ok(posAudio > 0 && posMusic > posAudio && posUi > posMusic, 'index.html 应把 music.js 置于 audio.js 之后、ui.js 之前');
for (const needle of ['music:true', 'urlMusicOff', 'urlSoundOff', 'XY.Music?.setOn(settings.music)', 'XY.Music?.unlock()', "XY.Music?.suspend('lifecycle')", "XY.Music?.resume('lifecycle')"]) {
  assert.ok(mainSrc.includes(needle), 'main.js 应接入 ' + needle);
}
for (const needle of ["XY.Music.scene(tab === 'inn' ? 'inn' : 'camp')", "row('音乐',toggle('music'))", "t[1] === 'music' ? 'sound' : t[1]"]) {
  assert.ok(uiSrc.includes(needle), 'ui.js 应接入 ' + needle);
}
for (const needle of ['XY.Music?.battleStart', "XY.Music?.battleVariant('boss')", 'XY.Music?.duck(true)', 'XY.Music?.duck(false)', 'XY.Music?.battleEnd(win)']) {
  assert.ok(battleSrc.includes(needle), 'battle.js 应接入 ' + needle);
}
assert.ok(!battleSrc.slice(battleSrc.indexOf('function stop()'), battleSrc.indexOf('function finish(win)')).includes('XY.Music'), 'battle.stop 不应改音乐（Battle.start 开头会先 stop）');

function makeEnv(search) {
  let clock = 0;
  let nextId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  const sandbox = {
    console,
    location: { search: search || '' },
    performance: { now: () => clock },
    __audioRealTime: false,
    setTimeout(fn, ms) {
      const id = nextId++;
      timeouts.set(id, { fn, at: clock + Math.max(0, ms || 0) });
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms) {
      const id = nextId++;
      const period = Math.max(1, ms || 1);
      intervals.set(id, { fn, ms: period, next: clock + period });
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    Promise,
    Float32Array
  };
  vm.createContext(sandbox);
  vm.runInContext('window = globalThis; XY = {};', sandbox);
  vm.runInContext(stubSrc, sandbox, { filename: 'tools/e2e/audio_stub.js' });
  vm.runInContext(audioSrc, sandbox, { filename: 'demo/js/audio.js' });
  vm.runInContext(musicSrc, sandbox, { filename: 'demo/js/music.js' });

  function syncCtx() {
    const cs = sandbox.__audio.contexts;
    for (let i = 0; i < cs.length; i++) cs[i].currentTime = clock / 1000;
  }
  const env = {
    sandbox,
    audio: sandbox.__audio,
    get clock() { return clock; },
    get ctx() { return sandbox.__audio.contexts[0] || null; },
    get Sound() { return sandbox.XY.Sound; },
    get Music() { return sandbox.XY.Music; },
    intervals,
    timeouts,
    advance(ms) {
      let left = ms;
      while (left > 0) {
        const d = Math.min(5, left);
        clock += d;
        left -= d;
        syncCtx();
        for (const [id, t] of Array.from(timeouts.entries())) {
          if (t.at <= clock) {
            timeouts.delete(id);
            t.fn();
          }
        }
        for (const [id, iv] of Array.from(intervals.entries())) {
          let guard = 0;
          while (intervals.has(id) && iv.next <= clock && guard++ < 50) {
            iv.next += iv.ms;
            iv.fn();
          }
        }
        syncCtx();
      }
      return env;
    }
  };
  return env;
}

function assertAllStopped(env, scene) {
  assert.ok(env.audio.oscs.every(o => o.startedAt === null || (o.stoppedAt != null && o.stoppedAt > o.startedAt)), scene + ': 所有振荡器应调度 stop');
  assert.ok(env.audio.sources.every(s => s.startedAt === null || (s.stoppedAt != null && s.stoppedAt > s.startedAt)), scene + ': 所有噪声源应调度 stop');
  assert.ok(env.audio.oscs.every(o => o.frequency.value > 0 && Number.isFinite(o.frequency.value)), scene + ': 频率有效');
}

// 1) 未手势不建 AudioContext；手势后只建一个共享上下文并开始营地循环
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('camp');
  assert.equal(env.audio.contexts.length, 0, '首屏 scene 不应创建 AudioContext');
  let st = M.status();
  assert.equal(st.on, true, '默认开启音乐');
  assert.equal(st.unlocked, false, '未手势未解锁');
  assert.equal(st.desired, 'camp', '记录目标场景');
  assert.equal(st.current, null, '未解锁不播放');
  assert.equal(st.playing, false);
  assert.equal(st.context, false);
  M.unlock();
  assert.equal(env.audio.contexts.length, 1, '手势后创建唯一 AudioContext');
  st = M.status();
  assert.equal(st.unlocked, true);
  assert.equal(st.current, 'camp');
  assert.equal(st.playing, true);
  assert.equal(st.context, true);
  assert.equal(st.level, 0.55);
  assert.equal(env.intervals.size, 1, '启动唯一调度 interval');
  env.advance(1200);
  assert.ok(env.audio.oscs.length >= 4, '营地 1.2s 应调度多个音符，实际 ' + env.audio.oscs.length);
  assertAllStopped(env, 'camp');
  assert.ok(env.audio.gains.some(g => g.connected.some(n => n.kind === 'comp')), '音效 master 应接共享压缩器');
  assert.ok(env.audio.gains.some(g => g.gain.events.some(e => e[0] === 'lin' && e[1] === 0.55)), '音乐总线应设基础增益 0.55');
}

// 2) 音效与音乐共享同一 AudioContext 且开关互不牵连
{
  const env = makeEnv('');
  const S = env.Sound, M = env.Music;
  S.unlock();
  assert.equal(env.audio.contexts.length, 1);
  M.scene('battle');
  M.unlock();
  assert.equal(env.audio.contexts.length, 1, '音乐复用音效已建上下文');
  assert.equal(M.status().current, 'battle');
  S.setOn(false);
  assert.equal(M.status().playing, true, '关闭音效不影响音乐播放');
  S.play('hit');
  M.scene('inn');
  assert.equal(M.status().current, 'inn');
  assert.equal(env.audio.contexts.length, 1);
  M.setOn(false);
  assert.equal(M.status().playing, false);
  S.setOn(true);
  S.play('hit');
  assert.equal(env.audio.contexts.length, 1, '关闭音乐后音效仍复用原上下文');
}

// 3) scene 幂等、四场景切换、循环回绕与节点预算
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('camp');
  M.unlock();
  env.advance(600);
  const t0 = M.status().transitions;
  const s0 = M.status().step;
  M.scene('camp');
  M.scene('camp');
  assert.equal(M.status().transitions, t0, '重复 scene 应幂等');
  assert.equal(M.status().step, s0, '重复 scene 不应重置步进');
  M.scene('inn');
  assert.equal(M.status().current, 'inn');
  assert.equal(M.status().desired, 'inn');
  assert.equal(M.status().transitions, t0 + 1, '切场景只计一次切换');
  M.scene('battle');
  assert.equal(M.status().current, 'battle');
  M.scene('boss');
  assert.equal(M.status().current, 'boss');
  M.battleVariant('battle');
  assert.equal(M.status().current, 'battle');
  M.battleVariant('boss');
  assert.equal(M.status().current, 'boss');
  M.battleStart(false);
  assert.equal(M.status().current, 'battle');
  M.battleStart(true);
  assert.equal(M.status().current, 'boss');
  M.scene('nope');
  assert.equal(M.status().current, 'boss', '未知场景应忽略');
  env.advance(9000);
  const st = M.status();
  assert.ok(st.step >= 0 && st.step < 32, '步进应在 0..31 循环：' + st.step);
  assert.equal(env.audio.contexts.length, 1, '切场景不重建上下文');
  assertAllStopped(env, 'all');
  const perSec = env.audio.oscs.length / (env.clock / 1000);
  assert.ok(perSec < 80, '合成节点预算应受控，实际 ' + perSec.toFixed(1) + '/s');
  assert.ok(M.log().length > 0, '调试事件日志可读');
}

// 4) duck 暂停压低
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('battle');
  M.unlock();
  assert.equal(M.status().level, 0.55);
  M.duck(true);
  assert.equal(M.status().ducked, true);
  assert.equal(M.status().level, +(0.55 * 0.35).toFixed(4));
  const tr = M.status().transitions;
  M.duck(true);
  assert.equal(M.status().transitions, tr, '重复 duck 幂等');
  assert.ok(env.audio.gains.some(g => g.gain.events.some(e => e[0] === 'lin' && Math.abs(e[1] - 0.1925) < 0.0002)), '压低应有增益渐变');
  M.duck(false);
  assert.equal(M.status().ducked, false);
  assert.equal(M.status().level, 0.55);
}

// 5) suspend/resume 生命周期：停调度、不 suspend 共享 AudioContext、多原因等待
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('camp');
  M.unlock();
  env.advance(300);
  assert.equal(env.intervals.size, 1);
  M.suspend('lifecycle');
  let st = M.status();
  assert.equal(st.playing, false);
  assert.equal(st.current, null);
  assert.equal(JSON.stringify(st.paused), JSON.stringify(['lifecycle']));
  assert.equal(env.intervals.size, 0, '挂起应停止调度 interval');
  assert.equal(env.audio.suspends, 0, '不应 suspend 共享 AudioContext');
  M.scene('inn');
  assert.equal(M.status().desired, 'inn');
  assert.equal(M.status().current, null);
  assert.equal(env.intervals.size, 0);
  M.resume('lifecycle');
  st = M.status();
  assert.equal(st.playing, true);
  assert.equal(st.current, 'inn', '恢复后播放挂起期间的最新目标场景');
  assert.equal(st.paused.length, 0);
  assert.equal(env.intervals.size, 1);
  assert.equal(env.audio.contexts.length, 1);
  M.suspend('a');
  M.suspend('b');
  M.resume('a');
  assert.equal(M.status().playing, false, '仍有挂起原因时不恢复');
  M.resume('b');
  assert.equal(M.status().playing, true);
  env.advance(600);
  assertAllStopped(env, 'resume');
}

// 6) setOn 开关与未解锁时序
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('camp');
  M.unlock();
  env.advance(200);
  assert.equal(M.status().playing, true);
  M.setOn(false);
  let st = M.status();
  assert.equal(st.on, false);
  assert.equal(st.playing, false);
  assert.equal(st.current, null);
  assert.equal(env.intervals.size, 0);
  M.scene('inn');
  assert.equal(M.status().desired, 'inn');
  assert.equal(M.status().playing, false);
  M.setOn(true);
  st = M.status();
  assert.equal(st.on, true);
  assert.equal(st.playing, true);
  assert.equal(st.current, 'inn', '重新开启播放当前目标场景');
  assert.equal(env.audio.contexts.length, 1);
  const env2 = makeEnv('');
  const M2 = env2.Music;
  M2.setOn(false);
  M2.scene('camp');
  M2.unlock();
  assert.equal(env2.audio.contexts.length, 0, '音乐关闭时手势解锁不建 AudioContext');
  assert.equal(M2.status().unlocked, true);
  M2.setOn(true);
  assert.equal(M2.status().playing, true);
  assert.equal(env2.audio.contexts.length, 1, '之后开启音乐才建上下文');
}

// 7) 战斗结算 cue：battleEnd -> settleWin/settleFail -> 回落 desired；被高优先级战斗抢占
{
  const env = makeEnv('');
  const M = env.Music;
  M.scene('camp');
  M.unlock();
  M.scene('battle');
  env.advance(200);
  M.duck(true);
  M.battleEnd(true);
  let st = M.status();
  assert.equal(st.desired, 'camp');
  assert.equal(st.current, 'settleWin');
  assert.equal(st.cue, 'settleWin');
  assert.equal(st.playing, true);
  assert.equal(st.ducked, false, '结算时应清除暂停压低');
  assert.equal(env.intervals.size, 0, 'cue 期间不跑循环调度');
  const tr = M.status().transitions;
  M.scene('camp');
  assert.equal(M.status().current, 'settleWin', '页面切营地不应打断结算乐句');
  assert.equal(M.status().transitions, tr);
  env.advance(1700);
  st = M.status();
  assert.equal(st.cue, null);
  assert.equal(st.current, 'camp');
  assert.equal(st.playing, true);
  assert.equal(env.intervals.size, 1);
  assertAllStopped(env, 'cue');
  M.scene('battle');
  M.battleEnd(false);
  st = M.status();
  assert.equal(st.current, 'settleFail');
  assert.equal(st.desired, 'camp');
  M.scene('battle');
  st = M.status();
  assert.equal(st.current, 'battle', '自动续关应抢占结算乐句');
  assert.equal(st.cue, null);
  assert.equal(st.playing, true);
  assert.equal(env.intervals.size, 1);
  M.setOn(false);
  M.battleEnd(true);
  st = M.status();
  assert.equal(st.desired, 'camp');
  assert.equal(st.cue, null);
  assert.equal(st.current, null);
  assert.equal(st.playing, false);
  M.setOn(true);
  st = M.status();
  assert.equal(st.current, 'camp');
  assert.equal(st.playing, true);
}

// 8) URL 静音种子与音效/音乐关闭解耦
{
  const env = makeEnv('?music=0&sound=0');
  assert.equal(env.Sound.isOn(), false, '?sound=0 初始关闭音效');
  assert.equal(env.Music.isOn(), false, '?music=0 初始关闭音乐');
  env.Music.scene('camp');
  env.Sound.unlock();
  env.Music.unlock();
  assert.equal(env.audio.contexts.length, 0, '双静音下手势不建 AudioContext');
  assert.equal(env.Music.status().current, null);
  assert.equal(env.Music.status().unlocked, true);
  env.Music.setOn(true);
  assert.equal(env.Music.status().playing, true);
  assert.equal(env.Music.status().current, 'camp');
  assert.equal(env.audio.contexts.length, 1, '单独开启音乐可建共享上下文');
  const env2 = makeEnv('?sound=0');
  assert.equal(env2.Sound.isOn(), false);
  assert.equal(env2.Music.isOn(), true);
  env2.Music.scene('battle');
  env2.Sound.unlock();
  env2.Music.unlock();
  assert.equal(env2.Music.status().playing, true);
  assert.equal(env2.audio.contexts.length, 1);
  env2.Sound.play('hit');
  assert.equal(env2.Music.status().current, 'battle');
}

// 9) 无 AudioContext 环境优雅降级不抛异常
{
  const env = makeEnv('');
  vm.runInContext('delete AudioContext; delete webkitAudioContext;', env.sandbox);
  const M = env.Music;
  assert.equal(M.status().supported, false);
  M.scene('camp');
  M.unlock();
  assert.equal(M.status().playing, false);
  assert.equal(M.status().current, null);
  M.scene('battle');
  M.duck(true);
  M.battleEnd(true);
  M.suspend('lifecycle');
  M.resume('lifecycle');
  M.setOn(false);
  M.setOn(true);
  assert.equal(env.audio.contexts.length, 0);
  assert.equal(env.Music.status().playing, false);
}

console.log('通过音乐系统回归：共享 AudioContext、未手势不建上下文、场景幂等/切换、duck、挂起恢复、结算 cue、URL 静音与降级');
