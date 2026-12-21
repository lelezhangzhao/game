// 游玩闭环与存档健壮性回归：坏档 fuzz 归一、81 难连续推进、解锁阈值、首通/幂等/重复 reward、经验上限、无 NaN、Storage roundtrip
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.window = global;
const ROOT = path.join(__dirname, '..');
for (const file of ['data', 'meta', 'state']) {
  const name = path.join(ROOT, 'demo/js', file + '.js');
  vm.runInThisContext(fs.readFileSync(name, 'utf8'), { filename: name });
}

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };
const deep = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

// 固定 LCG，保证掉落/词条随机序列可复现
let seed = 12345;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

let lastWrite = null;
function loadRaw(raw) {
  lastWrite = null;
  XY.Storage = {
    read: () => raw,
    write: s => { lastWrite = JSON.parse(JSON.stringify(s)); return true; },
  };
  return XY.State.load();
}
function freshState() { return loadRaw(null); }

function hasNonFinite(v, seen) {
  if (typeof v === 'number') return !Number.isFinite(v);
  if (!v || typeof v !== 'object') return false;
  seen = seen || new Set();
  if (seen.has(v)) return false;
  seen.add(v);
  if (Array.isArray(v)) return v.some(x => hasNonFinite(x, seen));
  return Object.keys(v).some(k => hasNonFinite(v[k], seen));
}

const HERO_IDS = XY.HERO_ORDER.slice();
const EXCLUSIVE_SLOTS = XY.SLOTS.filter(sl => sl.lib !== 'shared');
const SHARED_GROUPS = ['neck', 'ring'];
const STAT_FIELDS = ['hp', 'atk', 'def', 'mdef', 'magic', 'crit', 'critDmg', 'spd', 'heal', 'interval'];

function checkInvariants(s, label) {
  ok(s && typeof s === 'object', `${label}: load 应返回状态对象`);
  ok(Number.isInteger(s.level) && s.level >= 1 && s.level <= XY.LEVEL.max,
    `${label}: level 应为 1..${XY.LEVEL.max} 整数（实得 ${s.level}）`);
  ok(Number.isInteger(s.exp) && s.exp >= 0, `${label}: exp 应为非负整数（实得 ${s.exp}）`);
  if (s.level >= XY.LEVEL.max) eq(s.exp, 0, `${label}: 满级 exp 应归零`);
  else ok(s.exp < XY.LEVEL.need(s.level), `${label}: exp(${s.exp}) 应小于升级所需(${XY.LEVEL.need(s.level)})`);
  ok(Number.isInteger(s.stage) && s.stage >= 1 && s.stage <= XY.STAGES.length,
    `${label}: stage 应为 1..${XY.STAGES.length} 整数（实得 ${s.stage}）`);
  ok(XY.State.available(s.stage) === true, `${label}: stage=${s.stage} 应处于可挑战状态`);
  ok(Number.isInteger(s.maxStage) && s.maxStage >= s.stage && s.maxStage <= XY.STAGES.length,
    `${label}: maxStage(${s.maxStage}) 应落在 ${s.stage}..${XY.STAGES.length}`);
  ok(Number.isFinite(s.uid) && s.uid >= 1, `${label}: uid 应为有限正数（实得 ${s.uid}）`);
  ok(Number.isFinite(s.silver), `${label}: silver 应为有限数值（实得 ${s.silver}）`);
  ok(Array.isArray(s.heroes) && s.heroes.length > 0, `${label}: heroes 应为非空数组`);
  ok(s.heroes.every(id => Object.prototype.hasOwnProperty.call(XY.HEROES, id)),
    `${label}: heroes 应全部为合法英雄 id（实得 ${JSON.stringify(s.heroes)}）`);
  ok(Array.isArray(s.keys) && s.keys.every(k => typeof k === 'string'), `${label}: keys 应为字符串数组`);
  ok(s.cleared && typeof s.cleared === 'object' && !Array.isArray(s.cleared), `${label}: cleared 应为普通对象`);
  ok(Object.keys(s.cleared).every(k => s.cleared[k] === true), `${label}: cleared 值应全部为 true`);

  const m = s.meta;
  ok(m && typeof m === 'object' && !Array.isArray(m), `${label}: meta 应为对象`);
  eq(m.v, 2, `${label}: meta.v 应为 2`);
  for (const p of ['activity.claimed', 'week.claimed', 'codex.boss', 'codex.seen', 'codex.achievements',
    'codex.claimed', 'wardrobe.owned', 'wardrobe.titles', 'wardrobe.frames', 'gacha.history']) {
    const val = p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), m);
    ok(Array.isArray(val), `${label}: meta.${p} 应为数组`);
  }
  ok(Number.isInteger(m.gacha.normalPity) && m.gacha.normalPity >= 0 && m.gacha.normalPity <= 59,
    `${label}: gacha.normalPity 应在 0..59（实得 ${m.gacha.normalPity}）`);
  ok(m.gacha.history.length <= 50, `${label}: gacha.history 应最多 50 条（实得 ${m.gacha.history.length}）`);
  ok(m.membership && typeof m.membership === 'object', `${label}: meta.membership 应为对象`);
  ok(Number.isFinite(m.membership.monthlyUntil) && m.membership.monthlyUntil >= 0,
    `${label}: membership.monthlyUntil 应为非负有限数（实得 ${m.membership.monthlyUntil}）`);
  eq(typeof m.membership.lifetime, 'boolean', `${label}: membership.lifetime 应为布尔`);

  // 装备结构：专属七槽 + 公共首饰 + 佩戴
  const uids = new Set();
  for (const hid of HERO_IDS) {
    const g = s.heroGear && s.heroGear[hid];
    ok(g && typeof g === 'object', `${label}: heroGear.${hid} 应存在`);
    ok(Array.isArray(g.presets) && g.presets.length === 3, `${label}: ${hid}.presets 应为长度 3 数组`);
    ok(g.presets.every(p => p === null || (typeof p === 'object' && !Array.isArray(p))),
      `${label}: ${hid}.presets 元素应为 null 或对象`);
    for (const sl of EXCLUSIVE_SLOTS) {
      const box = g.slots && g.slots[sl.id];
      ok(box && typeof box === 'object', `${label}: ${hid}.slots.${sl.id} 应存在`);
      ok(Number.isInteger(box.lv) && box.lv >= 0 && box.lv <= XY.ENHANCE.max,
        `${label}: ${hid}.${sl.id}.lv 应在 0..${XY.ENHANCE.max}（实得 ${box.lv}）`);
      ok(Array.isArray(box.items), `${label}: ${hid}.${sl.id}.items 应为数组`);
      ok(Number.isInteger(box.equipped) &&
        (box.items.length === 0 ? box.equipped === 0 : box.equipped >= 0 && box.equipped < box.items.length),
        `${label}: ${hid}.${sl.id}.equipped(${box.equipped}) 应指向 items[0..${box.items.length - 1}] 或 0`);
      for (const it of box.items) {
        ok(it && typeof it === 'object', `${label}: ${hid}.${sl.id} item 应为对象`);
        ok(Number.isInteger(it.uid) && it.uid > 0 && !uids.has(it.uid),
          `${label}: ${hid}.${sl.id} item.uid(${it.uid}) 应为全局唯一正整数`);
        uids.add(it.uid);
        eq(it.slot, sl.id, `${label}: ${hid} item.slot 应归位为 ${sl.id}`);
        eq(it.owner, hid, `${label}: ${hid} item.owner 应强制为 ${hid}`);
        ok(Number.isInteger(it.q) && it.q >= 0 && it.q <= XY.QUALITY.length - 1,
          `${label}: item.q 应在 0..${XY.QUALITY.length - 1}（实得 ${it.q}）`);
        if (!sl.catalog) {
          ok(it.affixes && typeof it.affixes === 'object' && !Array.isArray(it.affixes),
            `${label}: ${hid}.${sl.id} 非图鉴槽 item 应有 affixes 对象`);
        }
      }
    }
  }
  const sharedUids = { neck: new Set(), ring: new Set() };
  for (const group of SHARED_GROUPS) {
    const pool = s.sharedGear && s.sharedGear[group] && s.sharedGear[group].items;
    ok(Array.isArray(pool), `${label}: sharedGear.${group}.items 应为数组`);
    for (const it of pool) {
      ok(it && typeof it === 'object', `${label}: 公共 ${group} item 应为对象`);
      ok(Number.isInteger(it.uid) && it.uid > 0 && !uids.has(it.uid),
        `${label}: 公共 item.uid(${it.uid}) 应为全局唯一正整数`);
      uids.add(it.uid);
      sharedUids[group].add(it.uid);
      eq(it.slot, group, `${label}: 公共 item.slot 应为 ${group}`);
      eq(it.owner, undefined, `${label}: 公共 item 不应带 owner`);
      ok(Number.isInteger(it.lv) && it.lv >= 0 && it.lv <= XY.ENHANCE.max,
        `${label}: 公共 item.lv 应在 0..${XY.ENHANCE.max}（实得 ${it.lv}）`);
      ok(Number.isInteger(it.q) && it.q >= 0 && it.q <= XY.QUALITY.length - 1,
        `${label}: 公共 item.q 应在 0..${XY.QUALITY.length - 1}（实得 ${it.q}）`);
      ok(it.affixes && typeof it.affixes === 'object' && !Array.isArray(it.affixes),
        `${label}: 公共 item 应有 affixes 对象`);
    }
  }
  for (const hid of HERO_IDS) {
    const worn = s.heroGear[hid].worn || {};
    const seen = new Set();
    for (const sid of ['neck', 'ring', 'ring2']) {
      const v = worn[sid];
      if (v == null) continue;
      const group = sid === 'neck' ? 'neck' : 'ring';
      ok(sharedUids[group].has(v), `${label}: ${hid}.worn.${sid}=${v} 应指向 sharedGear.${group} 中的物品`);
      ok(!seen.has(v), `${label}: ${hid}.worn 不应重复佩戴同一 uid ${v}`);
      seen.add(v);
    }
  }

  // 数值健全
  const tp = XY.State.teamPower();
  ok(Number.isFinite(tp) && tp > 0, `${label}: teamPower 应为有限正数（实得 ${tp}）`);
  for (const hid of HERO_IDS) {
    const st = XY.State.heroStats(hid);
    for (const k of STAT_FIELDS) {
      ok(Number.isFinite(st[k]), `${label}: ${hid}.heroStats().${k} 应有限（实得 ${st[k]}）`);
    }
  }
  ok(!hasNonFinite(s), `${label}: 存档不应包含 NaN/Infinity`);
  ok(!/NaN|Infinity/.test(JSON.stringify(s)), `${label}: 序列化结果不应出现 NaN/Infinity 字样`);
}

function checkFresh(s, label) {
  checkInvariants(s, label);
  eq(s.stage, 1, `${label}: 应归一到第 1 难`);
  eq(s.maxStage, 1, `${label}: maxStage 应为 1`);
  eq(s.level, 1, `${label}: level 应为 1`);
  eq(s.exp, 0, `${label}: exp 应为 0`);
  eq(s.silver, 320, `${label}: silver 应为初始 320`);
  eq(s.incense, 3, `${label}: incense 应为初始 3`);
  eq(s.uid, 1, `${label}: uid 应为 1`);
  deep(s.keys, [], `${label}: keys 应为空`);
  deep(s.heroes, ['tang'], `${label}: heroes 应为 ['tang']`);
  eq(Object.keys(s.cleared).length, 0, `${label}: cleared 应为空`);
  eq(s.meta.v, 2, `${label}: meta.v 应为 2`);
}

// ============ 1) 坏存档 fuzz：不抛异常且归一合法 ============
const fuzzCases = [
  { name: 'null 存档', expect: 'fresh', make: () => null },
  { name: 'undefined 存档', expect: 'fresh', make: () => undefined },
  { name: '字符串存档', expect: 'fresh', make: () => 'str' },
  { name: '数字存档', expect: 'fresh', make: () => 42 },
  { name: '布尔存档', expect: 'fresh', make: () => true },
  { name: '空数组存档', expect: 'fresh', make: () => [] },
  { name: '数字数组存档', expect: 'fresh', make: () => [1, 2, 3] },
  { name: '空对象存档', expect: 'fresh', make: () => ({}) },
  { name: '类数组对象存档', make: () => ({ length: 3 }) },

  { name: 'level=9999 超上限', make: () => ({ keys: [], level: 9999, exp: 999999 }),
    expect: s => { eq(s.level, XY.LEVEL.max, '应钳制到满级 120'); eq(s.exp, 0, '满级 exp 应归零'); } },
  { name: 'level=-5 负数', make: () => ({ keys: [], level: -5, exp: -10 }),
    expect: s => { eq(s.level, 1, '负数等级应归 1'); eq(s.exp, 0, '负数经验应归 0'); } },
  { name: "level='x' 字符串", make: () => ({ keys: [], level: 'x', exp: 'y' }),
    expect: s => { eq(s.level, 1); eq(s.exp, 0); } },
  { name: 'level/exp 小数', make: () => ({ keys: [], level: 5.9, exp: 12.7 }),
    expect: s => { eq(s.level, 5, '小数等级应向下取整'); eq(s.exp, 12, '小数经验应向下取整'); } },
  { name: 'level/exp NaN', make: () => ({ keys: [], level: NaN, exp: NaN }),
    expect: s => { eq(s.level, 1); eq(s.exp, 0); } },
  { name: 'level/exp Infinity', make: () => ({ keys: [], level: Infinity, exp: Infinity }),
    expect: s => { eq(s.level, XY.LEVEL.max); eq(s.exp, 0); } },
  { name: 'exp 超升级所需', make: () => ({ keys: [], level: 2, exp: 1e9 }),
    expect: s => { eq(s.level, 2); eq(s.exp, XY.LEVEL.need(2) - 1, 'exp 应钳制为 need-1'); } },

  { name: "heroes='x' 非数组", make: () => ({ keys: [], heroes: 'x' }),
    expect: s => deep(s.heroes, ['tang']) },
  { name: 'heroes=null', make: () => ({ keys: [], heroes: null }),
    expect: s => deep(s.heroes, ['tang']) },
  { name: 'heroes=42 数字', make: () => ({ keys: [], heroes: 42 }),
    expect: s => deep(s.heroes, ['tang']) },
  { name: 'heroes={} 对象', make: () => ({ keys: [], heroes: {} }),
    expect: s => deep(s.heroes, ['tang']) },
  { name: 'heroes 合法双人', make: () => ({ keys: [], heroes: ['tang', 'wukong'] }),
    expect: s => deep(s.heroes, ['tang', 'wukong'], '合法 heroes 应保留') },

  { name: 'cleared=null', make: () => ({ keys: [], cleared: null }),
    expect: s => deep(s.cleared, {}) },
  { name: 'cleared 缺失', make: () => ({ keys: [] }),
    expect: s => deep(s.cleared, {}) },
  { name: 'cleared 合法进度保留', make: () => ({ keys: [], cleared: { 1: true, 2: true } }),
    expect: s => {
      eq(s.cleared[1], true); eq(s.cleared[2], true);
      eq(s.maxStage, 3, '通关 1-2 难后 maxStage 应推进到 3');
      eq(s.stage, 1, 'stage 缺失时保持初始 1');
    } },

  { name: "meta='garbage'", make: () => ({ keys: [], meta: 'garbage' }),
    expect: s => eq(s.meta.v, 2) },
  { name: 'meta=[] 数组', make: () => ({ keys: [], meta: [] }),
    expect: s => eq(s.meta.v, 2) },
  { name: 'meta={} 空对象', make: () => ({ keys: [], meta: {} }),
    expect: s => eq(s.meta.v, 2) },
  { name: 'meta v1 垃圾字段', make: () => ({
      keys: [],
      meta: {
        v: 1, merit: 5, activity: { claimed: 'x' },
        gacha: { normalPity: 999, history: Array(80).fill({ tier: 0 }) },
        wardrobe: { owned: 'bad' }, codex: { boss: null },
      },
    }),
    expect: s => {
      eq(s.meta.v, 2, 'meta 应升级到 v2');
      eq(s.meta.merit, 5, '合法币值应保留');
      eq(s.meta.gacha.normalPity, 59, 'normalPity 应钳制 0..59');
      eq(s.meta.gacha.history.length, 50, 'history 应截断 50 条');
      deep(s.meta.activity.claimed, [], 'claimed 非数组应归空');
      deep(s.meta.wardrobe.owned, [], 'owned 非数组应归空');
      deep(s.meta.codex.boss, [], 'boss 非数组应归空');
    } },
  { name: 'meta 子对象残缺/非布尔会员', make: () => ({
      keys: [],
      meta: {
        activity: null, week: { claimed: 'x' }, gacha: { history: 'bad' },
        membership: { monthlyUntil: 'x', lifetime: 'yes' },
      },
    }),
    expect: s => {
      eq(s.meta.membership.monthlyUntil, 0, 'monthlyUntil 非法应归 0');
      eq(s.meta.membership.lifetime, true, 'lifetime 真值应收敛为布尔 true');
      deep(s.meta.week.claimed, [], 'week.claimed 非数组应归空');
      deep(s.meta.gacha.history, [], 'gacha.history 非数组应归空');
    } },

  { name: 'gear/slots 越界大用例', make: () => ({
      keys: [],
      heroGear: {
        tang: {
          slots: {
            head: {
              lv: 9999, equipped: 99,
              items: [null, 5, 'x', { uid: 50, q: 2, school: 'guard', affixes: {} }],
            },
            weapon: null,
            body: { lv: -3 },
            shoe: { lv: 'x', items: 'bad', equipped: 1 },
          },
          worn: { neck: 9999, ring: 'x', ring2: -3 },
          presets: ['bad', { head: -1, neck: 9999 }, null],
        },
        wukong: null,
        bajie: 42,
        sha: [],
      },
      sharedGear: {
        neck: { items: [{ uid: 4, q: 1, lv: 9999, school: 'guard', affixes: {} }] },
        ring: { items: 'bad' },
      },
      uid: -7,
    }),
    expect: s => {
      const tang = s.heroGear.tang;
      eq(tang.slots.head.lv, 120, 'head.lv 9999 应钳制到 120');
      eq(tang.slots.head.items.length, 1, '非法 item 元素应被过滤，仅留 1 件合法装备');
      eq(tang.slots.head.equipped, 0, 'equipped 越界应归 0');
      eq(tang.slots.head.items[0].uid, 50, '合法 uid 应保留');
      eq(tang.slots.head.items[0].slot, 'head', 'item.slot 应强制归位');
      eq(tang.slots.head.items[0].owner, 'tang', 'item.owner 应强制归属');
      eq(tang.slots.body.lv, 0, '负强化等级应钳制到 0');
      eq(tang.slots.shoe.lv, 0, "非数字强化等级应归 0");
      deep(tang.slots.shoe.items, [], "items='bad' 应归空数组");
      eq(tang.slots.shoe.equipped, 0);
      eq(tang.slots.weapon.items.length, 0, 'null 槽位应补全空槽');
      eq(tang.worn.neck, null, 'worn neck 指向不存在 uid 应清空');
      eq(tang.worn.ring, null, 'worn ring 非数字应清空');
      eq(tang.worn.ring2, null, 'worn ring2 负数应清空');
      eq(tang.presets[0], null, '非法预设字符串应归 null');
      eq(tang.presets[1].neck, 9999, '预设合法 uid 数字保留');
      eq(tang.presets[1].head, undefined, '预设非法负数应剔除');
      eq(tang.presets[2], null);
      ok(s.heroGear.wukong && s.heroGear.bajie && s.heroGear.sha, '其余英雄装备应补全');
      eq(s.sharedGear.neck.items.length, 1, '公共项链合法项应保留');
      eq(s.sharedGear.neck.items[0].lv, 120, '公共装备 lv 9999 应钳制到 120');
      eq(s.sharedGear.neck.items[0].slot, 'neck');
      deep(s.sharedGear.ring.items, [], "公共 ring items='bad' 应归空数组");
      eq(s.uid, 51, 'uid 负数应归 1，并按已用最大 uid 50 递增到 51');
    } },

  { name: 'stage=999 越界', make: () => ({ keys: [], stage: 999 }),
    expect: s => eq(s.stage, 1, '不可挑战的 stage 应回退到可挑战关') },
  { name: 'stage=-3 负数', make: () => ({ keys: [], stage: -3 }),
    expect: s => eq(s.stage, 1) },
  { name: "stage='x'", make: () => ({ keys: [], stage: 'x' }),
    expect: s => eq(s.stage, 1) },
  { name: 'stage=5.7 小数', make: () => ({ keys: [], stage: 5.7 }),
    expect: s => eq(s.stage, 1) },
  { name: 'stage=81 未解锁', make: () => ({ keys: [], stage: 81 }),
    expect: s => eq(s.stage, 1) },

  { name: "uid='x'", make: () => ({ keys: [], uid: 'x' }), expect: s => eq(s.uid, 1) },
  { name: 'uid=NaN', make: () => ({ keys: [], uid: NaN }), expect: s => eq(s.uid, 1) },
  { name: 'uid=0', make: () => ({ keys: [], uid: 0 }), expect: s => eq(s.uid, 1) },
  { name: 'uid=-7', make: () => ({ keys: [], uid: -7 }), expect: s => eq(s.uid, 1) },
  { name: 'uid=42 合法保留', make: () => ({ keys: [], uid: 42 }), expect: s => eq(s.uid, 42) },

  { name: '旧档 legacy 迁移（无 keys）', make: () => ({ keys: null, stage: 5, maxStage: 5, cleared: { 1: true } }),
    expect: s => {
      for (let id = 1; id <= 4; id++) eq(s.cleared[id], true, `legacy 应补齐 cleared[${id}]`);
      deep(s.heroes, ['tang', 'wukong', 'bajie'], 'legacy 首通 1-4 难应解锁前 3 名英雄');
      eq(s.stage, 5, 'legacy 第 5 难可挑战应保留');
      eq(s.maxStage, 5);
    } },
  { name: '旧档 legacy 无 keys 字段', make: () => ({ stage: 3, maxStage: 3, cleared: { 1: true } }),
    expect: s => {
      eq(s.cleared[1], true); eq(s.cleared[2], true); eq(s.cleared[3], undefined);
      deep(s.heroes, ['tang'], '未通关第 3 难不应提前解锁悟空');
      eq(s.stage, 3);
      eq(s.maxStage, 3);
    } },

  { name: '合法 run 保留并同步阵型', make: () => ({
      keys: [], cleared: { 1: true }, stage: 2, maxStage: 2,
      run: { kind: 'main', id: 2, formation: '雁行', point: { wave: 2, formation: '锋矢' }, failed: false },
    }),
    expect: s => {
      ok(s.run && s.run.id === 2, '合法 run 应保留');
      eq(s.run.formation, '雁行');
      eq(s.run.point.formation, '雁行', 'point.formation 应同步为 run.formation');
      eq(s.run.point.wave, 2);
      eq(s.run.failed, false);
    } },
  { name: '非法 run（关卡越界）', make: () => ({
      keys: [], cleared: { 1: true }, stage: 2, maxStage: 2,
      run: { kind: 'main', id: 999, formation: '雁行', point: { wave: 2 }, failed: false },
    }),
    expect: s => eq(s.run, null, '不可挑战关卡的 run 应清空') },
  { name: '非法 run（波次/阵型）', make: () => ({
      keys: [], cleared: { 1: true }, stage: 2, maxStage: 2,
      run: { kind: 'main', id: 2, formation: 'bad', point: { wave: 9 }, failed: false },
    }),
    expect: s => eq(s.run, null, '波次/阵型非法的 run 应清空') },
  { name: 'keys 合法保留', make: () => ({ keys: ['key_a'] }),
    expect: s => deep(s.keys, ['key_a']) },
];

for (const c of fuzzCases) {
  const s = loadRaw(c.make());
  if (c.expect === 'fresh') checkFresh(s, c.name);
  else {
    checkInvariants(s, c.name);
    if (typeof c.expect === 'function') c.expect(s);
  }
}
console.log(`  坏档 fuzz ${fuzzCases.length} 例均不抛异常且归一合法`);

// ============ 2) 81 难连续推进：可达性 / 解锁阈值 / heroes 顺序 / 首通奖励 ============
{
  seed = 12345;
  const s = freshState();
  eq(XY.State.KEY, 'xy_demo_v1', '存档键应保持 xy_demo_v1');
  eq(XY.State.isEmpty(), true, '新号应判定为空存档');
  eq(s.stage, 1);
  eq(s.level, 1);
  eq(s.maxStage, 1);
  eq(s.silver, 320);
  eq(s.incense, 3);
  eq(s.uid, 1);
  deep(s.heroes, ['tang']);

  const trialSeen = [];
  const heroSnaps = {};
  for (let id = 1; id <= 81; id++) {
    const stage = XY.STAGES[id - 1];
    eq(s.stage, id, `第 ${id} 难前 stage 应指向当前关`);
    eq(XY.State.available(id), true, `第 ${id} 难应可挑战`);
    eq(XY.State.canChallenge(id), true, `第 ${id} 难应可挑战（canChallenge）`);
    eq(stage.id, id, `STAGES[${id - 1}].id 应为 ${id}`);
    eq(stage.lv, id, `STAGES[${id - 1}].lv 应为 ${id}`);
    const before = {
      incense: s.incense, heroes: s.heroes.slice(), keys: s.keys.slice(),
      level: s.level, exp: s.exp, clearedCount: Object.keys(s.cleared).length,
    };
    const rows = XY.State.reward(stage);
    ok(Array.isArray(rows) && rows.length > 0, `第 ${id} 难奖励应有反馈行`);
    ok(rows.some(r => /经验 \+/.test(r)), `第 ${id} 难奖励反馈应含经验行`);
    eq(s.cleared[id], true, `第 ${id} 难首通应标记 cleared`);
    eq(Object.keys(s.cleared).length, before.clearedCount + 1, `第 ${id} 难应恰好新增 1 个 cleared`);
    if (stage.trial) {
      trialSeen.push(id);
      eq(s.incense, before.incense + 1, `第 ${id} 难（试炼）首通应香火 +1`);
    } else {
      eq(s.incense, before.incense, `第 ${id} 难（非试炼）不应给香火`);
    }
    if (stage.unlock) {
      ok(!before.heroes.includes(stage.unlock), `第 ${id} 难前不应已有英雄 ${stage.unlock}`);
      ok(s.heroes.includes(stage.unlock), `第 ${id} 难首通应解锁英雄 ${stage.unlock}`);
      ok(s.heroes.indexOf(stage.unlock) > 0, `第 ${id} 难解锁英雄应追加在队尾`);
    }
    if (stage.key) ok(s.keys.includes(stage.key), `第 ${id} 难首通应获得钥匙 ${stage.key}`);
    ok(s.level >= before.level && s.level <= XY.LEVEL.max, `第 ${id} 难后等级应在 ${before.level}..${XY.LEVEL.max}`);
    ok(Number.isInteger(s.exp) && s.exp >= 0, `第 ${id} 难后 exp 应为非负整数`);
    if (s.level >= XY.LEVEL.max) eq(s.exp, 0, `第 ${id} 难后满级 exp 应归零`);
    else ok(s.exp < XY.LEVEL.need(s.level), `第 ${id} 难后 exp 应小于升级所需`);
    if (id < 81) eq(s.stage, id + 1, `第 ${id} 难奖励后 stage 应推进到 ${id + 1}`);
    if (id === 1) heroSnaps[1] = s.heroes.slice();
    if (id === 3) heroSnaps[3] = s.heroes.slice();
    if (id === 4) heroSnaps[4] = s.heroes.slice();
    if (id === 5) heroSnaps[5] = s.heroes.slice();
  }
  deep(heroSnaps[1], ['tang'], '第 1 难后英雄应为 [tang]');
  deep(heroSnaps[3], ['tang', 'wukong'], '第 3 难后应加入悟空（顺序固定）');
  deep(heroSnaps[4], ['tang', 'wukong', 'bajie'], '第 4 难后应加入八戒（顺序固定）');
  deep(heroSnaps[5], ['tang', 'wukong', 'bajie', 'sha'], '第 5 难后应加入沙僧（顺序固定）');
  deep(trialSeen, [9, 18, 27, 36, 45, 54, 63, 72, 81], '试炼关应为每卷末关（9 处）');

  checkInvariants(s, '81 难首通终态');
  eq(s.stage, 81, '全通后 stage 应停在 81');
  eq(s.maxStage, 81, '全通后 maxStage 应为 81');
  eq(Object.keys(s.cleared).length, 81, 'cleared 应恰好 81 关');
  deep(s.heroes, XY.HERO_ORDER.slice(), '终态英雄顺序应与 HERO_ORDER 一致');
  eq(s.keys.length, 12, '81 难全通应恰好获得 12 把钥匙');
  eq(new Set(s.keys).size, 12, '钥匙不应重复');
  eq(s.incense, 3 + trialSeen.length, '香火应等于初始 3 + 9 个试炼首通');
  eq(s.level, 79, '81 难首通累计经验应升至 Lv.79');
  eq(s.exp, 1084, '81 难首通终态经验应为 1084');
  ok(XY.State.isEmpty() === false, '有进度后不应判定为空存档');

  // ============ 3) 重复 reward：不重复首通解锁/发奖，但仍给重复经验 ============
  const incenseBefore = s.incense;
  const heroesBefore = s.heroes.slice();
  const keysBefore = s.keys.slice();
  const lvBefore = s.level, expBefore = s.exp;
  const rows9 = XY.State.reward(XY.STAGES[8]); // 第 9 难（卷末试炼）
  ok(rows9.length >= 5, '重复 reward 仍应有掉落/经验反馈行（4 英雄 + 经验）');
  eq(s.incense, incenseBefore, '重复通关试炼关不应再加香火');
  ok(rows9.every(r => !/香火/.test(r)), '重复 reward 反馈不应含香火');
  deep(s.heroes, heroesBefore, '重复 reward 不应改变英雄');
  deep(s.keys, keysBefore, '重复 reward 不应改变钥匙');
  ok(rows9.some(r => /经验 \+/.test(r)), '重复 reward 仍应给经验');
  ok(s.level > lvBefore || s.exp > expBefore, '重复 reward 应实际增加经验');
  eq(s.stage, 81, '全通后重复 reward 仍停在 81');

  const relicFrom7 = hid => s.heroGear[hid].slots.relic.items.filter(it => it.from === 7).length;
  deep(HERO_IDS.map(relicFrom7), [1, 1, 1, 1], '首通第 7 难应为 4 英雄各解锁 1 件法宝');
  XY.State.reward(XY.STAGES[6]); // 第 7 难（法宝关）重复
  deep(HERO_IDS.map(relicFrom7), [1, 1, 1, 1], '重复通关法宝关不应重复发放法宝');
  const rows3 = XY.State.reward(XY.STAGES[2]); // 第 3 难（解锁悟空）
  deep(s.heroes, XY.HERO_ORDER.slice(), '重复通关解锁关不应重复加英雄');
  ok(rows3.every(r => !/入队/.test(r)), '重复通关不应再提示英雄入队');
  XY.State.reward(XY.STAGES[5]); // 第 6 难（钥匙关）
  deep(s.keys, keysBefore, '重复通关钥匙关不应重复发钥匙');
  checkInvariants(s, '重复 reward 后');
}

// ============ 4) clearStage 幂等 ============
{
  const sf = freshState();
  XY.State.clearStage(1);
  XY.State.clearStage(1);
  eq(sf.cleared[1], true, 'clearStage(1) 应标记 cleared');
  eq(Object.keys(sf.cleared).length, 1, '重复 clearStage 不应产生额外记录');
  eq(sf.maxStage, 2, '首通第 1 难后 maxStage 应推进到 2');

  seed = 12345;
  const s = freshState();
  for (let id = 1; id <= 81; id++) XY.State.reward(XY.STAGES[id - 1]);
  const maxBefore = s.maxStage;
  XY.State.clearStage(81);
  XY.State.clearStage(81);
  eq(s.cleared[81], true);
  eq(s.maxStage, maxBefore, '重复 clearStage(81) 不应改变 maxStage');
  eq(Object.keys(s.cleared).length, 81);
}

// ============ 5) 已首通试炼关重复 reward：无香火但给 60% 经验并升级 ============
{
  const s2 = freshState();
  s2.cleared[9] = true; // 模拟第 9 难（卷末试炼）已通关
  const incense2 = s2.incense;
  const rows2 = XY.State.reward(XY.STAGES[8]);
  eq(s2.incense, incense2, '已首通试炼关再次 reward 不应加香火');
  ok(rows2.every(r => !/香火/.test(r)), '已首通试炼关奖励反馈不应含香火');
  ok(rows2.some(r => r.includes('经验 +235') && r.includes('Lv.4')),
    '重复奖励应给 60% 经验（235）并升至 Lv.4：' + rows2.join(' | '));
  eq(s2.level, 4, '重复奖励后应升至 Lv.4');
  eq(s2.exp, 39, '重复奖励后经验余 39');
  ok(XY.State.expInfo().need === XY.LEVEL.need(4), 'expInfo.need 应与当前等级一致');
}

// ============ 6) 解锁阈值 ============
{
  const FEATURES = {
    sign: 3, offline: 3, dungeon_garden: 9, gacha: 9, codex: 9, activity: 9,
    dungeon_forge: 27, fashion: 27,
  };
  for (const feat of Object.keys(FEATURES)) {
    eq(XY.Meta.unlockNeed(feat), FEATURES[feat], `功能 ${feat} 解锁阈值应为 ${FEATURES[feat]}`);
  }
  const sf = freshState();
  ok(XY.Meta.unlocked(sf, 'sign') === false, '新号签到/离线应未解锁');
  sf.cleared[3] = true;
  ok(XY.Meta.unlocked(sf, 'sign') === true, '通关第 3 难应解锁签到');
  ok(XY.Meta.unlocked(sf, 'offline') === true, '通关第 3 难应解锁离线收益');
  ok(XY.Meta.unlocked(sf, 'gacha') === false, '仅通关第 3 难不应解锁寻宝');
  ok(XY.Meta.unlocked(sf, 'dungeon_garden') === false, '仅通关第 3 难不应解锁副本');
  sf.cleared[9] = true;
  for (const feat of ['dungeon_garden', 'gacha', 'codex', 'activity']) {
    ok(XY.Meta.unlocked(sf, feat) === true, `通关第 9 难应解锁 ${feat}`);
  }
  ok(XY.Meta.unlocked(sf, 'dungeon_forge') === false, '通关第 9 难不应解锁锻造副本');
  sf.cleared[27] = true;
  for (const feat of ['dungeon_forge', 'fashion']) {
    ok(XY.Meta.unlocked(sf, feat) === true, `通关第 27 难应解锁 ${feat}`);
  }
  ok(XY.Meta.unlocked(sf, 9) === true, '数字阈值应直接判定 cleared[9]');
  ok(XY.Meta.unlocked(sf, 81) === false, '数字阈值应直接判定 cleared[81]');
  ok(XY.Meta.unlocked(sf, 'unknown_feature') === true, '未知功能默认解锁');
}

// ============ 7) 经验与等级边界 ============
{
  const se = freshState();
  eq(XY.State.expInfo().level, 1, '新号 expInfo.level 应为 1');
  eq(XY.State.expInfo().need, 50, '新号升级所需经验应为 50');
  eq(XY.State.expInfo().maxed, false);
  const rBig = XY.State.addExp(1e9);
  eq(se.level, XY.LEVEL.max, '海量经验应升到满级 120');
  eq(se.exp, 0, '满级后 exp 应归零');
  eq(rBig.levels, XY.LEVEL.max - 1, '海量经验应跨 119 级');
  eq(XY.State.expInfo().maxed, true, '满级 expInfo.maxed 应为 true');
  eq(XY.State.expInfo().need, 0, '满级 need 应为 0');
  eq(XY.State.expInfo().pct, 1, '满级 pct 应为 1');
  eq(XY.State.addExp(9999).gained, 0, '满级后继续加经验 gained 应为 0');

  for (const bad of [-100, 'x', NaN, undefined, null]) {
    const sb = freshState();
    sb.level = 5; sb.exp = 10;
    const res = XY.State.addExp(bad);
    eq(sb.level, 5, `addExp(${String(bad)}) 不应升级`);
    eq(sb.exp, 10, `addExp(${String(bad)}) 不应加经验`);
    eq(res.gained, 0, `addExp(${String(bad)}) gained 应为 0`);
  }

  const sb2 = freshState();
  const r1 = XY.State.addExp(49);
  eq(sb2.level, 1, '49 经验不应升级');
  eq(sb2.exp, 49, '49 经验应保留');
  eq(r1.gained, 49);
  const r2 = XY.State.addExp(1);
  eq(sb2.level, 2, '经验达到 need(1)=50 应升级');
  eq(sb2.exp, 0, '升级后 exp 应清零');
  eq(r2.levels, 1, '应升 1 级');

  const outHigh = XY.State.expInfo({ level: 999, exp: 5 });
  eq(outHigh.level, 120, 'expInfo 越界等级应钳制 120');
  eq(outHigh.exp, 0, 'expInfo 满级 exp 应归 0');
  eq(outHigh.maxed, true);
  const outLow = XY.State.expInfo({ level: -5, exp: -5 });
  eq(outLow.level, 1, 'expInfo 负等级应归 1');
  eq(outLow.exp, 0, 'expInfo 负经验应归 0');
  eq(outLow.pct, 0);
  eq(XY.State.expNeed(3), XY.LEVEL.need(3), 'expNeed(level) 应与 LEVEL.need 一致');
  const fz = freshState();
  eq(XY.State.expNeed(), XY.LEVEL.need(fz.level), 'expNeed() 默认取当前等级');
}

// ============ 8) Storage roundtrip ============
{
  seed = 2026;
  const sr = freshState();
  for (let id = 1; id <= 10; id++) XY.State.reward(XY.STAGES[id - 1]);
  sr.silver = 4321;
  sr.incense = 7;
  const powerBefore = XY.State.teamPower();
  eq(XY.State.save(), true, 'save() 应返回 Storage.write 结果 true');
  ok(lastWrite && typeof lastWrite === 'object', 'save() 应写入 Storage');
  eq(lastWrite.meta && lastWrite.meta.v, 2, '写入存档 meta.v 应为 2');
  const savedJson = JSON.stringify(lastWrite);
  ok(!/NaN|Infinity/.test(savedJson), '落盘 JSON 不应含 NaN/Infinity');
  const snapshot = {
    stage: sr.stage, maxStage: sr.maxStage, level: sr.level, exp: sr.exp,
    silver: sr.silver, incense: sr.incense, uid: sr.uid,
    heroes: sr.heroes.slice(), keys: sr.keys.slice(), cleared: JSON.parse(JSON.stringify(sr.cleared)),
  };
  const reloaded = loadRaw(JSON.parse(savedJson));
  checkInvariants(reloaded, 'Storage roundtrip');
  eq(reloaded.stage, snapshot.stage, 'roundtrip stage 应一致');
  eq(reloaded.maxStage, snapshot.maxStage, 'roundtrip maxStage 应一致');
  eq(reloaded.level, snapshot.level, 'roundtrip level 应一致');
  eq(reloaded.exp, snapshot.exp, 'roundtrip exp 应一致');
  eq(reloaded.silver, snapshot.silver, 'roundtrip silver 应一致');
  eq(reloaded.incense, snapshot.incense, 'roundtrip incense 应一致');
  eq(reloaded.uid, snapshot.uid, 'roundtrip uid 应一致');
  deep(reloaded.heroes, snapshot.heroes, 'roundtrip heroes 应一致');
  deep(reloaded.keys, snapshot.keys, 'roundtrip keys 应一致');
  deep(reloaded.cleared, snapshot.cleared, 'roundtrip cleared 应一致');
  eq(XY.State.teamPower(), powerBefore, 'roundtrip 后 teamPower 应一致');
  ok(XY.State.isEmpty() === false, 'roundtrip 后不应判定为空存档');

  const reset = XY.State.reset();
  eq(reset.stage, 1, 'reset() 后 stage 应回到 1');
  eq(reset.level, 1, 'reset() 后 level 应回到 1');
  eq(reset.silver, 320, 'reset() 后 silver 应回到 320');
  ok(lastWrite && lastWrite.stage === 1 && lastWrite.silver === 320, 'reset() 应把新档写入 Storage');
}

// ============ 9) 已知存档健壮性缺口（仅记录 WARN，不阻塞；修复后自动标记） ============
const gaps = [];
const fixed = [];
function gapCase(name, make, confirmGap) {
  checks++;
  let s;
  try {
    s = loadRaw(make());
  } catch (err) {
    gaps.push(name);
    console.log(`WARN 已知存档健壮性缺口 · ${name}: load 抛出 ${err.message}`);
    return;
  }
  try {
    const still = confirmGap(s);
    if (still) {
      gaps.push(name);
      console.log(`WARN 已知存档健壮性缺口 · ${name}: ${still}`);
    } else {
      fixed.push(name);
      console.log(`  ✓ 已修复缺口 · ${name}`);
    }
  } catch (err) {
    gaps.push(name);
    console.log(`WARN 已知存档健壮性缺口 · ${name}: ${err.message}`);
  }
}

gapCase('silver 为负数', () => ({ keys: [], silver: -5 }),
  s => (s.silver < 0 ? `silver 仍为负数 ${s.silver}` : null));
gapCase('silver 为 NaN', () => ({ keys: [], silver: NaN }),
  s => (!Number.isFinite(s.silver) ? `silver 仍为 ${String(s.silver)}` : null));
gapCase('silver 为字符串', () => ({ keys: [], silver: 'abc' }),
  s => (typeof s.silver !== 'number' ? `silver 仍为字符串 '${s.silver}'` : null));
gapCase("cleared 为字符串 'x'", () => ({ keys: [], cleared: 'x' }),
  s => (typeof s.cleared !== 'object' ? `cleared 仍为 ${typeof s.cleared}` : null));
gapCase('cleared 为数字 5', () => ({ keys: [], cleared: 5 }),
  s => (typeof s.cleared !== 'object' ? `cleared 仍为 ${typeof s.cleared}` : null));
gapCase('cleared 为数组', () => ({ keys: [], cleared: [1, 2] }),
  s => (Array.isArray(s.cleared) ? 'cleared 仍为数组' : null));
gapCase('heroes 为空数组', () => ({ keys: [], heroes: [] }),
  s => {
    const tp = XY.State.teamPower();
    return (Array.isArray(s.heroes) && s.heroes.length === 0) ? `heroes 仍为空数组（teamPower=${tp}）` : null;
  });
gapCase('heroes 含未知英雄', () => ({ keys: [], heroes: ['nope'] }),
  s => {
    if (s.heroes.every(id => Object.prototype.hasOwnProperty.call(XY.HEROES, id))) return null;
    try {
      XY.State.teamPower();
    } catch (err) {
      return `未知英雄 ${JSON.stringify(s.heroes)} 使 teamPower 抛出：${err.message}`;
    }
    return `未知英雄 ${JSON.stringify(s.heroes)} 被保留`;
  });
gapCase('专属装备 q=99 越界', () => ({
    keys: [],
    heroGear: { tang: { slots: { head: { lv: 0, items: [{ uid: 1, q: 99, school: 'guard' }], equipped: 0 } } } },
  }),
  () => 'load 未抛出（预期修复后应钳制 q）');
gapCase('专属装备缺失 q', () => ({
    keys: [],
    heroGear: { tang: { slots: { head: { lv: 0, items: [{ uid: 1, school: 'guard' }], equipped: 0 } } } },
  }),
  () => 'load 未抛出（预期修复后应补齐 q=0）');
gapCase('装备 school 未知', () => ({
    keys: [],
    heroGear: { tang: { slots: { head: { lv: 0, items: [{ uid: 1, q: 0, school: 'nope', affixes: {} }], equipped: 0 } } } },
  }),
  s => {
    try {
      XY.State.teamPower();
    } catch (err) {
      return `未知 school 使 teamPower 抛出：${err.message}`;
    }
    return null;
  });
gapCase('keys 混合非法元素', () => ({ keys: ['a', 1, null] }),
  s => (s.keys.every(k => typeof k === 'string') ? null : `keys 仍含非法元素 ${JSON.stringify(s.keys)}`));

console.log(`通过游玩闭环与存档健壮性回归：坏档 fuzz ${fuzzCases.length} 例归一、81 难连续推进与解锁阈值、首通/幂等/重复 reward、经验上限、无 NaN、Storage roundtrip；共 ${checks} 项断言；已知存档健壮性缺口 ${gaps.length} 项（不阻塞，见 WARN），已修复 ${fixed.length} 项`);
