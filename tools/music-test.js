// 背景音乐回归：源码约束、共享 AudioContext、未手势不建上下文、场景幂等与切换、duck、挂起/恢复、结算回落、URL 静音与降级，
// 以及全页面预渲染曲目台账/文件、资源播放/交叉淡化/预取缓存/失败回退合成、?music=synth 强制合成。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const stubSrc = fs.readFileSync(path.join(__dirname, 'e2e/audio_stub.js'), 'utf8');
const audioSrc = fs.readFileSync(path.join(ROOT, 'demo/js/audio.js'), 'utf8');
const manifestSrc = fs.readFileSync(path.join(ROOT, 'demo/js/music-manifest.js'), 'utf8');
const musicSrc = fs.readFileSync(path.join(ROOT, 'demo/js/music.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');
const mainSrc = fs.readFileSync(path.join(ROOT, 'demo/js/main.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT, 'demo/js/ui.js'), 'utf8');
const metaUiSrc = fs.readFileSync(path.join(ROOT, 'demo/js/ui-meta.js'), 'utf8');
const cloudSrc = fs.readFileSync(path.join(ROOT, 'demo/js/cloud.js'), 'utf8');
const battleSrc = fs.readFileSync(path.join(ROOT, 'demo/js/battle.js'), 'utf8');

// 0) 源码静态约束
assert.ok(!/Date\.now/.test(musicSrc), 'music.js 不得使用 Date.now（e2e 冻结时间）');
assert.ok(!/Math\.random/.test(musicSrc), 'music.js 不得使用 Math.random（保持确定性）');
assert.ok(!/new Date/.test(musicSrc), 'music.js 不得使用 new Date');
const posAudio = html.indexOf('js/audio.js');
const posManifest = html.indexOf('js/music-manifest.js');
const posMusic = html.indexOf('js/music.js');
const posUi = html.indexOf('js/ui.js');
assert.ok(posAudio > 0 && posManifest > posAudio && posMusic > posManifest && posUi > posMusic,
  'index.html 应把 music-manifest.js 与 music.js 置于 audio.js 之后、ui.js 之前');
for (const needle of ['music:true', 'urlMusicOff', 'urlSoundOff', 'XY.Music?.setOn(settings.music)', 'XY.Music?.unlock()', "XY.Music?.suspend('lifecycle')", "XY.Music?.resume('lifecycle')"]) {
  assert.ok(mainSrc.includes(needle), 'main.js 应接入 ' + needle);
}
for (const needle of ["row('音乐',toggle('music'))", "t[1] === 'music' ? 'sound' : t[1]"]) {
  assert.ok(uiSrc.includes(needle), 'ui.js 应接入 ' + needle);
}
for (const needle of [
  "XY.Music?.scene('camp')", "XY.Music?.scene('atlas')", "XY.Music?.scene('prep')",
  "XY.Music?.scene('team')", "XY.Music?.scene('bag')", "XY.Music?.scene('profile')",
  "XY.Music?.scene('recovery')", "XY.Music?.scene(win ? 'settleWin' : 'settleFail')",
  "XY.Music?.scene(failed ? 'dungeonFail' : 'recovery')"
]) {
  assert.ok(uiSrc.includes(needle), 'ui.js 应接入 ' + needle);
}
assert.ok(!uiSrc.includes("XY.Music.scene(tab === 'inn' ? 'inn' : 'camp')"), 'ui.js 不应再在 page() 中把页面塌缩到 camp');
for (const sid of ['inn', 'sign', 'activity', 'offline', 'dungeon', 'dungeonWin', 'dungeonFail', 'world', 'gacha', 'wardrobe', 'codex']) {
  assert.ok(metaUiSrc.includes("scene: '" + sid + "'"), 'ui-meta.js 应接入 scene: ' + sid);
}
assert.ok(cloudSrc.includes("XY.Music?.scene('cloud')"), 'cloud.js 应接入云存档曲目');
for (const needle of ['XY.Music?.battleStart(stage, s.wave)', "XY.Music?.battleVariant('boss', s.counter)", 'XY.Music?.battleUpdate?.(wave, s.phase, s.warning', 'XY.Music?.duck(true)', 'XY.Music?.duck(false)', 'XY.Music?.battleEnd(win, true)']) {
  assert.ok(battleSrc.includes(needle), 'battle.js 应接入 ' + needle);
}
assert.ok(!battleSrc.slice(battleSrc.indexOf('function stop()'), battleSrc.indexOf('function finish(win)')).includes('XY.Music'), 'battle.stop 不应改音乐（Battle.start 开头会先 stop）');

// 0.5) 全曲库台账、映射、音频文件完整性与总量预算
const mSandbox = { XY: {} };
vm.createContext(mSandbox);
vm.runInContext(manifestSrc, mSandbox, { filename: 'demo/js/music-manifest.js' });
const MANIFEST = mSandbox.XY.MusicManifest;
const EXPECTED_SCENES = [
  'camp', 'atlas', 'prep', 'team', 'bag', 'profile', 'cloud', 'recovery', 'settleWin', 'settleFail',
  'inn', 'sign', 'activity', 'offline', 'dungeon', 'dungeonWin', 'dungeonFail',
  'world', 'gacha', 'wardrobe', 'codex', 'battle', 'boss', 'dungeonBoss', 'rescue', 'dry', 'repair',
  'finale', 'title', 'start', 'login', 'market', 'setCodex', 'forge',
  ...Array.from({length:4}, (_, i) => 'hero' + (i+1)),
  ...Array.from({length:9}, (_, i) => 'boss' + (i+1)),
  ...Array.from({length:12}, (_, i) => 'tier' + (i+1))
];
for (let id = 1; id <= 81; id++) EXPECTED_SCENES.push(MANIFEST.maps[id]);
assert.equal(new Set(Object.values(MANIFEST.maps)).size, 55);
for (const id of EXPECTED_SCENES) assert.ok(MANIFEST.scenes[id], '台账缺少场景 ' + id);
const ids = Object.keys(MANIFEST.scenes);
assert.deepEqual(fs.readdirSync(path.join(ROOT, 'demo', MANIFEST.base)).filter(f => f.endsWith(MANIFEST.ext)).sort(),
  ids.map(id => id + MANIFEST.ext).sort(), '所有 MP3 均应登记');
let totalBytes = 0;
for (const id of ids) {
  const entry = MANIFEST.scenes[id];
  assert.ok(Number.isInteger(entry.root) && entry.root > 0 && entry.root <= 127, id + ' MIDI 根音');
  assert.ok(entry.bpm > 0 && entry.mode && entry.title && entry.page && entry.instruments, id + ' 元数据');
  assert.ok(entry.synth === 'camp' || entry.synth === 'inn' || entry.synth === 'battle' || entry.synth === 'boss', id + ' synth 兜底应指向既有合成曲');
  const file = path.join(ROOT, 'demo', MANIFEST.base, id + MANIFEST.ext);
  assert.ok(fs.existsSync(file), id + ' 音频文件缺失：' + file);
  const buf = fs.readFileSync(file);
  assert.ok(buf.length > 20000, id + ' 音频文件过小：' + buf.length);
  assert.ok(buf[0] === 0x49 || buf[0] === 0xFF, id + ' 应为 MP3 文件');
  totalBytes += buf.length;
  assert.ok(entry.loopSec > 5 && entry.loopSec < 240, id + ' loopSec 合理');
}
assert.ok(totalBytes <= 50 * 1024 * 1024, '全部曲目总大小应 ≤ 50MiB，实际 ' + (totalBytes / 1048576).toFixed(2) + 'MiB');

function makeEnv(search, opts) {
  opts = opts || {};
  let clock = 0;
  let nextId = 1;
  let fetchCalls = 0;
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
  if (opts.assets) {
    sandbox.fetch = function (url) {
      fetchCalls++;
      if (opts.fail) return Promise.resolve({ ok: false, status: 404, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
      return Promise.resolve({
        ok: true, status: 200,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8))
      });
    };
    sandbox.AudioContext.prototype.decodeAudioData = function (ab, ok) {
      const buf = { duration: 240, numberOfChannels: 2, length: 44100 * 240, sampleRate: 44100, data: new Float32Array(16) };
      if (ok) { ok(buf); return Promise.resolve(buf); }
      return Promise.resolve(buf);
    };
  }
  vm.runInContext(audioSrc, sandbox, { filename: 'demo/js/audio.js' });
  if (!opts.noManifest) vm.runInContext(manifestSrc, sandbox, { filename: 'demo/js/music-manifest.js' });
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
    get fetchCalls() { return fetchCalls; },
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

function flush() {
  let p = Promise.resolve();
  for (let i = 0; i < 12; i++) p = p.then(() => {});
  return p;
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
  assert.equal(st.engine, 'synth', '桩环境无 decodeAudioData 时走程序化兜底');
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

// 3) scene 幂等、全场景逻辑路由切换、循环回绕与节点预算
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
  for (const sid of ['atlas', 'prep', 'team', 'bag', 'profile', 'cloud', 'recovery', 'settleWin', 'settleFail',
    'sign', 'activity', 'offline', 'dungeon', 'dungeonWin', 'dungeonFail', 'world', 'gacha', 'wardrobe', 'codex']) {
    const before = M.status().transitions;
    M.scene(sid);
    assert.equal(M.status().current, sid, sid + ' 应切到独立逻辑场景');
    assert.equal(M.status().transitions, before + 1, sid + ' 应只计一次切换');
  }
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

// 5) suspend/resume 生命周期：停调度、不停共享 AudioContext、多原因等待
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

// 7) 战斗结算：battleEnd 进独立结算/续关页面曲；页面切换不被打断；cue API 仍可手动使用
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
  assert.equal(st.desired, 'settleWin');
  assert.equal(st.current, 'settleWin');
  assert.equal(st.cue, null);
  assert.equal(st.playing, true);
  assert.equal(st.ducked, false, '结算时应清除暂停压低');
  const tr = M.status().transitions;
  M.scene('settleWin');
  assert.equal(M.status().transitions, tr, '结算页重复 scene 幂等');
  M.scene('camp');
  assert.equal(M.status().current, 'camp', '离开结算页后切回营地曲');
  M.scene('battle');
  M.battleEnd(false);
  st = M.status();
  assert.equal(st.current, 'recovery', '战败进续关/失败页专属曲');
  assert.equal(st.desired, 'recovery');
  M.scene('dungeonFail');
  assert.equal(M.status().current, 'dungeonFail', '副本失败页独立曲');
  // cue API 仍可手动播放并回落 desired
  M.scene('camp');
  M.cue('settleWin');
  assert.equal(M.status().cue, 'settleWin');
  assert.equal(M.status().current, 'camp', '短句不打断当前曲');
  env.advance(1700);
  st = M.status();
  assert.equal(st.cue, null);
  assert.equal(st.current, 'camp');
  assert.equal(st.playing, true);
  assertAllStopped(env, 'cue');
  M.setOn(false);
  M.scene('battle');
  M.battleEnd(true);
  st = M.status();
  assert.equal(st.desired, 'settleWin');
  assert.equal(st.cue, null);
  assert.equal(st.current, null);
  assert.equal(st.playing, false);
  M.setOn(true);
  st = M.status();
  assert.equal(st.current, 'settleWin');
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

// 9.5) 音效 ringDing 叮噹声：分支/6 层合成、throttle 80ms、pitch clamp [0.5,2]、旧调用与未知 name 安全
{
  assert.ok(audioSrc.includes("name === 'ringDing'"), 'audio.js 应含 ringDing 分支');
  assert.match(audioSrc, /throttle\('ringDing',\s*80\)/, 'ringDing 应 throttle 80ms');
  assert.match(audioSrc, /Math\.min\(2,\s*Math\.max\(0\.5,\s*o\.pitch\)\)/, 'ringDing pitch 应 clamp 到 [0.5,2]');
  assert.match(audioSrc, /Number\.isFinite\(o\.pitch\)\s*&&\s*o\.pitch\s*>\s*0/, 'ringDing 非有限/非正 pitch 应回默认 1');
  assert.match(audioSrc, /function play\(name,\s*v,\s*o\)/, 'play 签名 (name, v, o) 兼容旧调用');
  const env = makeEnv('');
  const S = env.Sound;
  S.unlock();
  assert.equal(env.audio.contexts.length, 1, 'unlock 应建共享上下文');
  // 控制沙箱内 Date.now（throttle 使用 Date）；music.js 已静态断言不用 Date.now
  vm.runInContext('__now = 0; Date.now = function () { return __now; };', env.sandbox);
  const setNow = v => { env.sandbox.__now = v; };
  const snap = () => ({ oscs: env.audio.oscs.length, sources: env.audio.sources.length, filters: env.audio.filters.length });
  const playRing = (vol, pitch, now) => {
    setNow(now);
    const b = snap();
    if (pitch === undefined) S.play('ringDing', vol);
    else S.play('ringDing', vol, { pitch });
    return {
      oscs: env.audio.oscs.slice(b.oscs),
      sources: env.audio.sources.slice(b.sources),
      filters: env.audio.filters.slice(b.filters)
    };
  };
  // 默认 pitch=1：1 hiss（source+bandpass）+ 5 层 tone（osc+gain）；主 tone 2100Hz、hiss 3600Hz
  let r = playRing(.85, undefined, 1000);
  assert.equal(r.oscs.length, 5, 'ringDing 应合 5 层 tone（1 hiss + 5 tone），实际 oscs=' + r.oscs.length);
  assert.equal(r.sources.length, 1, 'ringDing 应含 1 层 hiss 噪声源');
  assert.equal(r.filters.length, 1, 'ringDing hiss 应经 1 个带通滤波器');
  assert.equal(r.filters[0].frequency.value, 3600, '默认 pitch=1 时 hiss 起始频率应 3600Hz');
  assert.equal(r.oscs[0].frequency.value, 2100, '默认 pitch=1 时主 tone 起始频率应 2100Hz');
  assert.equal(r.oscs[4].frequency.value, 150, '底层锤体 tone 不随 pitch 缩放（150Hz）');
  assert.equal(r.oscs[0].type, 'sine', 'ringDing 主 tone 应为 sine');
  // pitch 上限 clamp：5 → 2
  r = playRing(.85, 5, 1200);
  assert.equal(r.oscs.length, 5);
  assert.equal(r.oscs[0].frequency.value, 4200, 'pitch=5 应 clamp 到 2 → 主 tone 4200Hz');
  assert.equal(r.filters[0].frequency.value, 7200, 'pitch=5 clamp 2 → hiss 7200Hz');
  // pitch 下限 clamp：0.1 → 0.5
  r = playRing(.85, .1, 1400);
  assert.equal(r.oscs[0].frequency.value, 1050, 'pitch=0.1 应 clamp 到 0.5 → 主 tone 1050Hz');
  assert.equal(r.filters[0].frequency.value, 1800, 'pitch=0.1 clamp 0.5 → hiss 1800Hz');
  // 非正/NaN/缺 o → 默认 1（各次间隔 ≥80ms 避开 throttle）
  setNow(1600); r = playRing(.85, 0, 1600);
  assert.equal(r.oscs[0].frequency.value, 2100, 'pitch=0 应回默认 1 → 2100Hz');
  setNow(1680); r = playRing(.85, -1, 1680);
  assert.equal(r.oscs[0].frequency.value, 2100, 'pitch=-1 应回默认 1 → 2100Hz');
  setNow(1760); r = playRing(.85, NaN, 1760);
  assert.equal(r.oscs[0].frequency.value, 2100, 'pitch=NaN 应回默认 1 → 2100Hz');
  setNow(1840);
  {
    const b = snap();
    S.play('ringDing', .85, null);
    const nosc = env.audio.oscs.slice(b.oscs);
    assert.equal(nosc[0].frequency.value, 2100, 'o=null（旧调用形态）应回默认 pitch=1 → 2100Hz');
  }
  // throttle 80ms：同毫秒/79ms 内不增节点，达 80ms 后可再响
  setNow(2000);
  {
    const b = snap();
    S.play('ringDing', .85, { pitch: 1 });
    assert.ok(env.audio.oscs.length > b.oscs, 'throttle 窗口起点应出声');
    const c = snap();
    setNow(2000);
    S.play('ringDing', .85, { pitch: 1 });
    assert.equal(env.audio.oscs.length, c.oscs, '同 ms 内重复 ringDing 应被 throttle 拦截');
    setNow(2079);
    S.play('ringDing', .85, { pitch: 1 });
    assert.equal(env.audio.oscs.length, c.oscs, '79ms 内重复 ringDing 应被 throttle 拦截');
    setNow(2080);
    S.play('ringDing', .85, { pitch: 1 });
    assert.equal(env.audio.oscs.length, c.oscs + 5, '满 80ms 后应可再次出声（+5 osc）');
  }
  // 未知 name 与旧调用安全
  setNow(3000);
  assert.doesNotThrow(() => S.play('nope'), '未知 name 不应抛错');
  assert.doesNotThrow(() => S.play('nope', .5, { pitch: 1 }), '未知 name 带参不应抛错');
  assert.doesNotThrow(() => S.play('nope', .5, null), '未知 name o=null 不应抛错');
  setNow(4000);
  {
    const b = snap();
    assert.doesNotThrow(() => S.play('hit'), "旧调用 play('hit') 应安全");
    assert.ok(env.audio.oscs.length > b.oscs, "play('hit') 应产生 tone");
  }
  setNow(4100);
  {
    const b = snap();
    assert.doesNotThrow(() => S.play('crit', .9), "play('crit', .9) 应安全");
    assert.ok(env.audio.oscs.length > b.oscs, "play('crit') 应产生 tone");
  }
  setNow(4200);
  {
    const b = snap();
    assert.doesNotThrow(() => S.play('ult', .8), "play('ult', .8) 应安全");
    assert.ok(env.audio.oscs.length > b.oscs, "play('ult') 应产生 tone");
  }
  assertAllStopped(env, 'ringDing');
  // 静音 OFF：不建节点、不抛错
  const envOff = makeEnv('?sound=0');
  assert.equal(envOff.Sound.isOn(), false, '?sound=0 应关闭音效');
  assert.doesNotThrow(() => envOff.Sound.play('ringDing', .85, { pitch: .9 }), '静音 OFF 下 ringDing 不应抛错');
  assert.doesNotThrow(() => envOff.Sound.play('hit'), '静音 OFF 下旧调用不应抛错');
  assert.equal(envOff.audio.oscs.length, 0, '静音 OFF 不应创建节点');
  assert.equal(envOff.audio.sources.length, 0, '静音 OFF 不应创建噪声源');
  // 无 AudioContext 环境：ringDing 安全降级
  const envNo = makeEnv('');
  vm.runInContext('delete AudioContext; delete webkitAudioContext;', envNo.sandbox);
  assert.doesNotThrow(() => envNo.Sound.play('ringDing', .85, { pitch: 1.3 }), '无 AudioContext 下 ringDing 不应抛错');
  assert.equal(envNo.audio.oscs.length, 0, '无 AudioContext 不应创建 osc');
}

// 主线同图异奏、真实召唤、历练与第 81 难分段。
{
  const env = makeEnv('');
  const M = env.Music;
  M.configure({bossIntro:false, masterVolume:60, musicVolume:50, ambientVolume:-1, uiVolume:130});
  assert.equal(env.audio.contexts.length, 0);
  M.unlock();
  const variants = new Set();
  for (let id = 1; id <= 80; id++) {
    const volume = Math.ceil(id/9);
    M.battleStart({id, volume, trial:true}, 1);
    assert.equal(M.status().current, MANIFEST.maps[id]);
    variants.add(M.status().fight.arrangement);
    M.battleUpdate(3, 3, false, false, true);
    assert.equal(M.status().current, MANIFEST.maps[id], '第三波未召唤时仍是地图曲');
    M.battleVariant('boss', false);
    assert.equal(M.status().current, 'boss' + volume);
    assert.equal(M.status().cue, null);
    M.battleUpdate(3, 2, true, true, false, 1);
    assert.equal(M.status().cue, 'phase2');
    assert.ok(M.status().fight.warning && M.status().fight.low);
    if (id === 61) assert.equal(M.status().environment, 'fire');
    M.battleUpdate(3, 3, false, false, false, 2);
    assert.equal(M.status().cue, 'phase3');
    if (id === 61) assert.equal(M.status().environment, 'sand');
    env.advance(350);
    M.battleUpdate(3, 3, false, false, true);
    assert.equal(M.status().cue, 'counter');
    M.skipCue();
    M.battleUpdate(3, 3, false, false, true);
    assert.equal(M.status().cue, null);
  }
  assert.equal(variants.size, 80);
  assert.equal(M.status().level, .275);
  assert.equal(env.Sound.master().gain.value, .3);
  assert.equal(M.status().settings.ambientVolume, 0);
  assert.equal(M.status().settings.uiVolume, 100);
  M.configure({bossIntro:true});
  for (let diff = 0; diff < 12; diff++) {
    M.battleStart({id:0, dungeon:'daily', diff}, 2);
    assert.equal(M.status().current, 'tier' + (diff+1));
    M.battleVariant('boss');
    assert.equal(M.status().current, 'dungeonBoss');
    assert.equal(M.status().cue, 'bossIntro');
  }
  M.battleStart({id:81, volume:9}, 1);
  assert.equal(M.status().current, 'rescue');
  M.battleUpdate(2, 1);
  assert.equal(M.status().current, 'dry');
  M.battleUpdate(3, 1);
  M.battleVariant('boss');
  assert.equal(M.status().current, 'repair');
  M.battleEnd(true, true);
  assert.equal(M.status().desired, 'repair', '不抢 UI 结算');
  assert.equal(M.status().fight, null);
  assertAllStopped(env, '战斗分层');
}
{
  const env = makeEnv('', {noManifest:true});
  const M = env.Music;
  M.unlock();
  M.battleStart({id:33, volume:4}, 3);
  assert.equal(M.status().current, 'battle');
  M.battleVariant('boss');
  assert.equal(M.status().current, 'boss');
  M.scene('camp');
  const tr = M.status().transitions;
  env.sandbox.XY.State = {get: () => ({heroes:[1,2,3,4]})};
  M.scene('camp');
  assert.equal(M.status().party, 4);
  const phrases = new Set();
  for (const kind of 'login start sign claim offline sweep dungeonFirst dungeonWin dungeonFail silver merit essence ingot buy gacha1 gacha2 gacha3 gacha4 gacha5 gacha6 wear codex equip forgeWin forgeFail forgeAll recruit3 recruit4 recruit5 unlock level win lose revive finaleShort 自定义甲 自定义乙'.split(' ')) {
    const before = env.audio.oscs.length;
    M.cue(kind);
    assert.equal(M.status().cue, kind);
    const phrase = env.audio.oscs.slice(before).map(o => o.frequency.value + '@' + o.startedAt).join(',');
    assert.ok(phrase && !phrases.has(phrase), kind + ' 应有独立短句');
    phrases.add(phrase);
    M.skipCue();
    assert.equal(M.status().cue, null);
  }
  assert.equal(M.status().transitions, tr);
  M.cue('win');
  M.suspend('hidden');
  assert.equal(M.status().cue, null);
}

// 10) 预渲染资源路径：异步解码、双 deck 交叉淡化、loopEnd 用台账 loopSec、幂等、duck/挂起/开关
(async () => {
  const env = makeEnv('', { assets: true });
  const M = env.Music;
  M.scene('profile');
  assert.equal(env.audio.contexts.length, 0, '资源路径同样未手势不建上下文');
  M.unlock();
  assert.equal(env.audio.contexts.length, 1);
  let st = M.status();
  assert.equal(st.engine, 'asset');
  assert.equal(st.current, 'profile');
  assert.equal(st.playing, true);
  await flush();
  await flush();
  assert.ok(M.log().some(e => e.ev === 'play' && e.value === 'profile'), '资源解码后应播放 profile');
  const sources = env.audio.sources;
  const pSrc = sources.find(s => s.loopEnd > 0);
  assert.equal(pSrc.loop, true, '资源以 AudioBufferSourceNode 循环播放');
  assert.ok(Math.abs(pSrc.loopEnd - MANIFEST.scenes.profile.loopSec) < 0.01, 'loopEnd 应取台账 loopSec 以消除 MP3 帧填充，实际 ' + pSrc.loopEnd);
  assert.equal(pSrc.startedAt != null, true);
  assert.equal(pSrc.stoppedAt, null, '当前播放中的资源 deck 应持续循环不被停止');
  assert.ok(env.audio.gains.some(g => g.connected.some(n => n.kind === 'comp')), '资源 deck 汇入共享音乐总线');

  // 切场景：新建 source 并调度旧 deck 停止
  const before = sources.length;
  M.scene('battle');
  await flush();
  await flush();
  assert.equal(M.status().current, 'battle');
  assert.ok(M.log().some(e => e.ev === 'play' && e.value === 'battle'));
  assert.ok(env.audio.sources.length > before, '切场景创建新 deck');
  assert.ok(pSrc.stoppedAt >= 1 && pSrc.stoppedAt < 1.1, '旧 deck 1s 交叉淡化后 stop');
  assert.equal(M.status().engine, 'asset');

  // 幂等
  const tr = M.status().transitions;
  const nSrc = env.audio.sources.length;
  M.scene('battle');
  await flush();
  assert.equal(M.status().transitions, tr, '资源路径重复 scene 幂等');
  assert.equal(env.audio.sources.length, nSrc, '重复 scene 不新建 source');

  // duck 压低仍走总线
  M.duck(true);
  assert.equal(M.status().level, +(0.55 * 0.35).toFixed(4));
  M.duck(false);
  assert.equal(M.status().level, 0.55);

  // 挂起停止 deck；恢复重新播放目标场景
  M.suspend('lifecycle');
  assert.equal(M.status().playing, false);
  assert.equal(M.status().current, null);
  assert.ok(env.audio.sources.every(s => s.startedAt === null || s.stoppedAt != null), '挂起后所有 deck 均已调度停止');
  M.resume('lifecycle');
  await flush();
  await flush();
  assert.equal(M.status().current, 'battle');
  assert.equal(M.status().playing, true);

  // 开关
  M.setOn(false);
  assert.equal(M.status().current, null);
  assert.equal(M.status().playing, false);
  M.setOn(true);
  await flush();
  await flush();
  assert.equal(M.status().current, 'battle');
  assert.equal(M.status().playing, true);

  // 资源失败回退程序化兜底
  const envF = makeEnv('', { assets: true, fail: true });
  envF.Music.scene('camp');
  envF.Music.unlock();
  await flush();
  await flush();
  const stF = envF.Music.status();
  assert.equal(stF.engine, 'synth', '资源失败应回退合成');
  assert.equal(stF.current, 'camp');
  assert.equal(stF.playing, true);
  envF.advance(800);
  assert.ok(envF.audio.oscs.length > 0, '回退合成应调度音符');
  assertAllStopped(envF, 'fallback');

  // ?music=synth 强制合成且不发起资源请求
  const envS = makeEnv('?music=synth', { assets: true });
  envS.Music.scene('profile');
  envS.Music.unlock();
  await flush();
  await flush();
  assert.equal(envS.Music.status().engine, 'synth');
  assert.equal(envS.Music.status().current, 'profile', '强制合成时仍记录逻辑场景');
  assert.equal(envS.fetchCalls, 0, '?music=synth 不应请求音频资源');

  // 预取：解锁后定时预取热门页；访问过的资源只请求一次
  const envP = makeEnv('', { assets: true });
  envP.Music.scene('camp');
  envP.Music.unlock();
  await flush(); await flush();
  const afterCamp = envP.fetchCalls;
  assert.equal(afterCamp, 1, '首屏只加载当前曲');
  envP.advance(1300);
  await flush(); await flush();
  assert.ok(envP.fetchCalls >= 5, '解锁 1.2s 后应预取热门页面曲（camp/prep/battle/boss/inn/atlas）');
  const afterPre = envP.fetchCalls;
  envP.Music.scene('inn');
  await flush(); await flush();
  assert.equal(envP.fetchCalls, afterPre, '已预取曲目切场景不再重复请求');

  envP.Music.prefetch(['boss1','boss2','boss3','boss4']);
  await flush(); await flush();
  assert.ok(envP.Music.status().cacheSize <= 6);
  const afterBoss = envP.fetchCalls;
  envP.Music.configure({lowPerf:true});
  envP.Music.prefetch(['tier12']);
  assert.equal(envP.fetchCalls, afterBoss);
  console.log(`通过音乐系统回归：${ids.length} 曲 ${(totalBytes/1048576).toFixed(2)} MiB、战斗路由与分层、短句、共享上下文、场景幂等、挂起恢复、静音/合成/失败回退与资源交叉淡化`);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
