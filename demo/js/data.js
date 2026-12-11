/* 西游 · 八十一难 — Demo 数据层（无构建，全局 XY） */
window.XY = window.XY || {};

/* 五行：克 → 被克 */
XY.FIVE = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' };
XY.ELEM_RATE = { strong: 1.3, weak: 0.8 };

/* 数值热更参数：可在云端 config/balance.json 覆盖，balance.js 启动时应用本地缓存 */
XY.BALANCE = {
  enhance: { max: 120, rateMax: 99, rateMin: 1, costBase: 24, costLv: 11, costQuad: 0.35 },
  enemyScale: { hp: 1, atk: 1, def: 1 },
  econ: { clearBase: 90, clearLv: 45, failBack: 0.6 }
};

XY.elemRate = function (atkElem, defElem) {
  if (!atkElem || !defElem) return 1;
  if (XY.FIVE[atkElem] === defElem) return XY.ELEM_RATE.strong;
  if (XY.FIVE[defElem] === atkElem) return XY.ELEM_RATE.weak;
  return 1;
};

/* 角色：普攻自动，技能圈 4 格（原生 / 法宝 / 坐骑 / 宠物） */
XY.HEROES = {
  tang: {
    id: 'tang', name: '唐僧', short: '唐', elem: '水', role: '辅助 · 治疗',
    hp: 1500, atk: 80, def: 70, mdef: 80, interval: 1.35, coef: 0.8, magic: true,
    unlockAt: 1,
    skill: { id: 'ganlu', name: '甘露', short: '露', cd: 12, kind: 'heal', desc: '全队回复 22% 生命' },
    ult: { id: 'pudu', name: '普度', rage: 100, kind: 'guard', desc: '全队免伤 40%，持续 5 秒' },
    line: '开局只有你一个人。佛光微弱，但够撑到五行山。'
  },
  wukong: {
    id: 'wukong', name: '孙悟空', short: '悟', elem: '金', role: '物理单体爆发',
    hp: 1250, atk: 165, def: 60, mdef: 55, interval: 1.1, coef: 0.9, magic: false,
    unlockAt: 3,
    skill: { id: 'jindou', name: '筋斗突袭', short: '斗', cd: 10, kind: 'strike', coef: 3.2, desc: '单体 320% 物伤，残血直接斩杀' },
    ult: { id: 'dasheng', name: '大圣威', rage: 100, kind: 'pierce', desc: '全体破甲 30%，自身攻速 +50%，8 秒' },
    line: '师父，俺老孙来也。'
  },
  bajie: {
    id: 'bajie', name: '猪八戒', short: '戒', elem: '木', role: '法术单体爆发',
    hp: 1100, atk: 150, def: 45, mdef: 70, interval: 1.25, coef: 0.85, magic: true,
    unlockAt: 4,
    skill: { id: 'tianpeng', name: '天蓬咒', short: '咒', cd: 9, kind: 'strike', coef: 2.6, slow: true, desc: '单体 260% 法伤并减速 40%' },
    ult: { id: 'jiuchi', name: '九齿钉耙', rage: 100, kind: 'aoe', coef: 2.6, desc: '全体 260% 法伤，护盾目标翻倍' },
    line: '师父，有俺老猪在，饭管够……妖也管够。'
  },
  sha: {
    id: 'sha', name: '沙悟净', short: '净', elem: '土', role: '物理群攻',
    hp: 1400, atk: 120, def: 85, mdef: 60, interval: 1.2, coef: 0.7, magic: false,
    unlockAt: 5,
    skill: { id: 'liusha', name: '流沙卷', short: '沙', cd: 9, kind: 'aoe', coef: 1.5, bleed: true, desc: '群体 150% 物伤并流血' },
    ult: { id: 'juanlian', name: '卷帘怒', rage: 100, kind: 'aoe', coef: 1.8, desc: '全体 180% 物伤，流血目标额外 +60%' },
    line: '大师兄，师父，我断后。'
  }
};
XY.HERO_ORDER = ['tang', 'wukong', 'bajie', 'sha'];

/* 首卷 9 难：收徒 / 异宝按关卡解锁 */
XY.STAGES = [
  { id: 1, name: '双叉岭', boss: '寅将军', elem: '土', lv: 1, note: '一人上路' },
  { id: 2, name: '两界山', boss: '五行山神', elem: '土', lv: 2, note: '山神的试探' },
  { id: 3, name: '五行山', boss: '破山猿', elem: '金', lv: 3, unlock: 'wukong', note: '收悟空' },
  { id: 4, name: '高老庄', boss: '猪刚鬣', elem: '木', lv: 4, unlock: 'bajie', note: '收八戒' },
  { id: 5, name: '流沙河', boss: '沙悟净', elem: '土', lv: 5, unlock: 'sha', note: '收沙僧' },
  { id: 6, name: '黄风岭', boss: '黄风怪', elem: '木', lv: 6, note: '三昧神风' },
  { id: 7, name: '白虎岭', boss: '白骨夫人', elem: '金', lv: 7, relic: 'zhaoyao', note: '得法宝 · 照妖镜' },
  { id: 8, name: '蛇盘山', boss: '小白龙', elem: '水', lv: 8, mount: 'bailongma', note: '得坐骑 · 白龙马' },
  { id: 9, name: '波月洞', boss: '黄袍怪', elem: '土', lv: 9, pet: 'nezha', note: '得宠物 · 哪吒' }
];

/* 异宝：只影响技能圈第 2/3/4 格 */
XY.RELICS = {
  zhaoyao: { id: 'zhaoyao', name: '照妖镜', short: '镜', cd: 40, uses: 3, kind: 'dispel', desc: '照出本相：清除敌方增益，本场 3 次' }
};
XY.MOUNTS = {
  bailongma: { id: 'bailongma', name: '白龙马', short: '马', cd: 50, kind: 'charge', desc: '冲锋：全队 +40% 攻速 6 秒' }
};
XY.PETS = {
  nezha: { id: 'nezha', name: '哪吒', short: '吒', cd: 60, kind: 'fire', desc: '乾坤圈：全体 300% 法伤' }
};

/* 装备：6 槽位 */
XY.SLOTS = [
  { id: 'head', name: '头', base: { hp: 120 }, main: 'hp' },
  { id: 'body', name: '衣', base: { hp: 180, def: 8 }, main: 'hp' },
  { id: 'shoe', name: '鞋', base: { def: 14, spd: 3 }, main: 'def' },
  { id: 'weapon', name: '武器', base: { atk: 42 }, main: 'atk' },
  { id: 'neck', name: '项链', base: { magic: 26 }, main: 'magic' },
  { id: 'ring', name: '戒指', base: { crit: 4 }, main: 'crit' }
];
XY.SLOT_MAP = {};
XY.SLOTS.forEach(function (s) { XY.SLOT_MAP[s.id] = s; });

XY.QUALITY = [
  { id: 0, name: '凡', mult: 1.0, silver: 60 },
  { id: 1, name: '良', mult: 1.4, silver: 140 },
  { id: 2, name: '灵', mult: 1.9, silver: 300 }
];

/* 流派：掉率按卷加权（首卷偏防装） */
XY.SCHOOLS = [
  { id: 'guard', name: '防装', bonus: { hp: 0.5, def: 0.5 } },
  { id: 'phys', name: '物攻', bonus: { atk: 0.6 } },
  { id: 'magic', name: '法攻', bonus: { magic: 0.6 } },
  { id: 'burst', name: '爆装', bonus: { crit: 0.8, atk: 0.25 } },
  { id: 'reduce', name: '减伤', bonus: { def: 0.8, hp: 0.25 } },
  { id: 'support', name: '功能', bonus: { heal: 0.6, hp: 0.2 } }
];
XY.SCHOOL_MAP = {};
XY.SCHOOLS.forEach(function (s) { XY.SCHOOL_MAP[s.id] = s; });

/* 首卷流派权重（对应 strategy 第 38 条：1–3 卷） */
XY.SCHOOL_WEIGHTS = [
  { id: 'guard', w: 40 }, { id: 'phys', w: 20 }, { id: 'reduce', w: 20 },
  { id: 'magic', w: 10 }, { id: 'burst', w: 5 }, { id: 'support', w: 5 }
];

XY.ITEM_NAMES = {
  head: ['毗卢帽', '锦襕帽', '莲花冠', '束发箍'],
  body: ['锦襕袈裟', '虎皮裙', '锁子甲', '避尘袍'],
  shoe: ['藕丝步云履', '麻鞋', '踏云靴', '行者履'],
  weapon: ['九环锡杖', '金箍棒', '九齿钉耙', '降妖宝杖'],
  neck: ['骷髅念珠', '定风珠', '观音璎珞', '虎睛链'],
  ring: ['定风环', '金刚镯', '避火罩环', '照妖戒']
};

/* 强化：99% → 1% 线性，银两消耗递增；强化符 5~50% 乘法（参数见 XY.BALANCE.enhance） */
XY.ENHANCE = {
  max: XY.BALANCE.enhance.max,
  rate: function (lv) {
    var e = XY.BALANCE.enhance;
    return Math.max(e.rateMin, e.rateMax - (e.rateMax - e.rateMin) * (lv / Math.max(1, e.max - 1)));
  },
  cost: function (lv) {
    var e = XY.BALANCE.enhance;
    return Math.round(e.costBase + lv * e.costLv + lv * lv * e.costQuad);
  },
  charmTiers: [5, 10, 20, 30, 50]
};

/* 关卡生成：3 波（杂兵 / 杂兵 / 妖王） */
XY.buildWaves = function (stage) {
  var lv = stage.lv;
  var es = XY.BALANCE.enemyScale;
  var hp = 240 * (1 + 0.6 * (lv - 1) + 0.055 * (lv - 1) * (lv - 1)) * es.hp;
  var atk = 26 * (1 + 0.34 * (lv - 1)) * es.atk;
  var def = 30 * (1 + 0.22 * (lv - 1)) * es.def;
  var mdef = 24 * (1 + 0.22 * (lv - 1)) * es.def;
  var mob = function (tag) {
    return { name: tag, hp: hp * 0.75, atk: atk, def: def, mdef: mdef, interval: 1.65, elem: stage.elem, boss: false };
  };
  // 前 3 关单人推图留余地；第 4 关起四人成团，强度陡增，靠技能与强化
  var hpMult = lv <= 3 ? 5 - lv * 0.35 : 9 + (lv - 4) * 1.4;
  var atkMult = lv <= 3 ? 1.5 : 1.8 + (lv - 4) * 0.16;
  var boss = {
    name: stage.boss, hp: hp * hpMult, atk: atk * atkMult, def: def * 1.3, mdef: mdef * 1.3,
    interval: 1.45, elem: stage.elem, boss: true, phase: 1
  };
  var waves = [
    [mob('小妖'), mob('小妖')],
    lv <= 3 ? [mob('巡山小妖'), mob('巡山小妖')] : [mob('巡山小妖'), mob('巡山小妖'), mob('巡山小妖')]
  ];
  var last = [boss];
  if (lv >= 6) last.push(mob('护法'));
  waves.push(last);
  return waves;
};

/* 主卷行军路线（世界宽 1480）：沿途三处遭遇 = 山道伏兵 / 巡山小队 / 妖王
 * 设计要点：第一组先主动后被动（教学）；第二组三面压上 + 身后埋伏；妖王殿前决战。
 * type: aggro 主动冲脸 / stand 站桩被动（近身或挨打才动）/ ambush 埋伏（延迟从暗处杀出） */
XY.WORLD = { W: 1480, START_X: 168 };

XY.buildRoute = function (stage) {
  var lv = stage.lv;
  var es = XY.BALANCE.enemyScale;
  var hp = 240 * (1 + 0.6 * (lv - 1) + 0.055 * (lv - 1) * (lv - 1)) * es.hp;
  var atk = 26 * (1 + 0.34 * (lv - 1)) * es.atk;
  var def = 30 * (1 + 0.22 * (lv - 1)) * es.def;
  var mdef = 24 * (1 + 0.22 * (lv - 1)) * es.def;
  var mob = function (tag) {
    return { name: tag || '小妖', hp: hp * 0.75, atk: atk, def: def, mdef: mdef, interval: 1.65, elem: stage.elem, boss: false };
  };
  var hpMult = lv <= 3 ? 5 - lv * 0.35 : 9 + (lv - 4) * 1.4;
  var atkMult = lv <= 3 ? 1.5 : 1.8 + (lv - 4) * 0.16;
  var bossSrc = {
    name: stage.boss, hp: hp * hpMult, atk: atk * atkMult, def: def * 1.3, mdef: mdef * 1.3,
    interval: 1.45, elem: stage.elem, boss: true
  };
  var m = function (src, lane, type, delay, slot) {
    return { src: src, lane: lane, type: type || 'aggro', delay: delay || 0, slot: slot || 0 };
  };
  var g2 = lv <= 3
    ? [m(mob('巡山小妖'), 'near', 'aggro', 0, 0), m(mob('巡山小妖'), 'mid', 'aggro', 0, 1),
       m(mob('伏地妖'), 'mid', 'ambush', 0.6, 2)]
    : [m(mob('巡山小妖'), 'near', 'aggro', 0, 0), m(mob('巡山小妖'), 'mid', 'aggro', 0, 1),
       m(mob('巡山小妖'), 'far', 'stand', 0, 2), m(mob('伏地妖'), 'mid', 'ambush', 0.6, 3)];
  var last = [m(bossSrc, 'mid', 'aggro', 0, 1)];
  if (lv >= 6) last.push(m(mob('护法'), 'far', 'stand', 0, 2));
  return [
    { id: 'g1', label: '山道伏兵', triggerX: 436, boss: false,
      wave: [m(mob(), 'mid', 'aggro', 0, 0), m(mob(), 'far', 'stand', 0, 1)] },
    { id: 'g2', label: '巡山小队', triggerX: 896, boss: false, wave: g2 },
    { id: 'boss', label: '妖王', triggerX: 1213, boss: true, wave: last }
  ];
};

/* 战力：只做参考尺 */
XY.power = function (stats) {
  return Math.round(stats.hp / 10 + stats.atk * 2 + stats.magic * 1.6 + stats.def * 1.5 + (stats.crit || 0) * 30);
};

/* 后端 api 前缀：本地开发 / 线上 / App 壳统一从这里取，避免各处配置漂移 */
XY.apiBase = function () {
  var path = location.pathname || '';
  if (path.indexOf('/xiyou') === 0) return '/xiyou/api/v1';
  if (/makefuturable\.xyz$/.test(location.hostname || '')) return '/xiyou/api/v1';
  // Capacitor App 壳：https://localhost / capacitor://localhost
  if (location.hostname === 'localhost' && (location.protocol === 'https:' || location.protocol === 'capacitor:')) return 'https://makefuturable.xyz/xiyou/api/v1';
  return 'http://127.0.0.1:8010/api/v1';
};
