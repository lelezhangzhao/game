/* 西游 · 八十一难 — Demo 数据层（无构建，全局 XY） */
window.XY = window.XY || {};
XY.VERSION = '0.4.40';

/* 五行：克 → 被克 */
XY.FIVE = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' };
XY.ELEM_COLOR = { 金: '#c98a2a', 木: '#5a8f7d', 水: '#3a7ca5', 火: '#b8321c', 土: '#855928' };
XY.ELEM_RATE = { strong: 1.3, weak: 0.8 };

/* 数值热更参数：可在云端 config/balance.json 覆盖，balance.js 启动时应用本地缓存 */
XY.BALANCE = {
  enhance: { max: 120, rateMax: 99, rateMin: 1, costBase: 18, costLv: 7, costQuad: 0.18 },
  enemyScale: { hp: 1, atk: 1, def: 1 },
  /* 敌方统一 D 锚点：首卷逐难独立，卷 2-9 卷锚点 × 卷内 5% 线性 × 卷末试炼加成 */
  enemy: {
    D1: [17, 20, 25, 131, 193, 239, 271, 323, 306],
    Dv: [516, 723, 1000, 1350, 2100, 3200, 3900, 6600],
    Dmg1: [15, 17, 20, 36, 42, 48, 54, 60, 66],
    Dmgv: [135, 200, 265, 400, 480, 540, 580, 790],
    trialHp: 1.08, trialDmg: 1.06, bossNorm: 92, bossPeak: 120
  },
  /* 战斗换算：护甲 K=400+30lv，敌防 30+11lv；暴击溢出转暴伤；攻速封顶 100；治疗 /200 */
  combat: {
    armorBase: 400, armorLv: 30, defBase: 30, defLv: 11,
    critDmgOver: 0.4, critDmgCap: 110, spdCap: 100,
    magicMix: 0.32, healShare: 0.35, healScale: 200
  },
  /* 护法圈：硬墙、无耐久；圆心=存活英雄质心，半径单位=屏宽百分比；k 为圈伤标定系数；r0 固定，不随施法改变 */
  ring: { r0: 18, rmax: 27, aspect: 1.78, pad: 4, tick: .5, k: .77, solo: 1.5, focus: 1.3, burst: 3, scroll: 0.8,
    prio: { spike: 1, venom: 2, sand: 3, water: 4, fire: 5, thunder: 6, light: 7 } },
  level: { perLevel: 0.004, breakStep: 0.08, breakEvery: 25 },
  econ: { clearBase: 200, clearLv: 100, failBack: 0.5 },
  slotSetScale: 0.25, slotSetPair: 1
};

/* 等级：全队共享，最高 120 级；升级所需经验随等级二次增长，属性线性成长 + 每 25 级突破 +8% */
XY.LEVEL = {
  max: 120,
  perLevel: XY.BALANCE.level.perLevel,
  breakStep: XY.BALANCE.level.breakStep,
  breakEvery: XY.BALANCE.level.breakEvery,
  breaks: [26, 51, 76, 101],
  need: function (level) {
    var k = Math.max(0, Math.min(XY.LEVEL.max - 1, (Math.floor(level) || 1) - 1));
    return Math.round(50 + 15 * k + 0.35 * k * k);
  },
  mult: function (level) {
    var lv = Math.max(1, Math.min(XY.LEVEL.max, Math.floor(level) || 1));
    var k = lv - 1;
    return 1 + k * XY.LEVEL.perLevel + XY.LEVEL.breakStep * Math.floor(k / XY.LEVEL.breakEvery);
  },
  clearExp: function (stage) { return 140 + 28 * ((stage && (stage.lv || stage.id)) || 1); },
  repeatExp: function (stage) { return Math.round(0.6 * XY.LEVEL.clearExp(stage)); },
  killExp: function (stage, foe) {
    if (!foe || foe.fake || foe.clone || foe.kind === 'scroll') return 0;
    if (foe.kind === 'elite') return 3;
    if (foe.kind === 'boss') return 5;
    return 1;
  }
};

XY.elemRate = function (atkElem, defElem) {
  if (!atkElem || !defElem) return 1;
  if (XY.FIVE[atkElem] === defElem) return XY.ELEM_RATE.strong;
  if (XY.FIVE[defElem] === atkElem) return XY.ELEM_RATE.weak;
  return 1;
};

/* 关卡 id → 怪物血量锚点 D / 伤害锚点（1..81；卷末试炼与词缀关 ×1.08 / ×1.06） */
XY.enemyAnchor = function (id) {
  var e = XY.BALANCE.enemy;
  var n = Math.max(1, Math.min(81, Math.floor(id) || 1));
  var v = Math.floor((n - 1) / 9), p = (n - 1) % 9;
  if (v === 0) return e.D1[p] * (p === 8 ? e.trialHp : 1);
  return e.Dv[v - 1] * (1 + 0.05 * p) * (p === 8 ? e.trialHp : 1);
};
XY.enemyDamage = function (id) {
  var e = XY.BALANCE.enemy;
  var n = Math.max(1, Math.min(81, Math.floor(id) || 1));
  var v = Math.floor((n - 1) / 9), p = (n - 1) % 9;
  if (v === 0) return e.Dmg1[p] * (p === 8 ? e.trialDmg : 1);
  return e.Dmgv[v - 1] * (1 + 0.05 * p) * (p === 8 ? e.trialDmg : 1);
};

/* 角色：普攻自动，技能圈 3 格（本命 / 战技 / 绝技），冷却完毕即可释放 */
XY.HEROES = {
  tang: {
    id: 'tang', name: '唐僧', short: '唐', elem: '水', role: '辅助 · 治疗护盾',
    hp: 1500, atk: 80, def: 70, mdef: 80, interval: 1.35, coef: 0.8, magic: true,
    unlockAt: 1,
    skill: { id: 'ganlu', name: '甘露', short: '露', cd: 14, uses: 6, kind: 'heal', brief: '回血18%·圈伤+15%',
      desc: '回血：全队回复 18% 生命（每场 6 次），刀圈半径不变，伤害 +15% 持续 6 秒' },
    third: { id: 'hushen', name: '护身', short: '盾', cd: 20, uses: 3, kind: 'barrier', brief: '盾12%生命·4s',
      desc: '加盾：全队获得 12% 生命 + 8% 防御护盾，持续 4 秒（每场 3 次），圈上浮起护身装置 4 秒' },
    ult: { id: 'pudu', name: '普度', cd: 22, kind: 'pudu', brief: '回血18%+盾·4s',
      desc: '冷却 22 秒：全队回复 18% 生命并获得护盾，持续 4 秒；刀圈伤害 +10% 持续 4 秒；单人出战化为佛光圈 ×2.5 持续 5 秒（佛光普照）' },
    line: '开局只有你一个人。佛光微弱，但够撑到五行山。'
  },
  wukong: {
    id: 'wukong', name: '孙悟空', short: '悟', elem: '金', role: '物理单体爆发',
    hp: 1250, atk: 165, def: 60, mdef: 55, interval: 1.1, coef: 0.9, magic: false,
    unlockAt: 3,
    skill: { id: 'jindou', name: '筋斗云', short: '斗', cd: 10, kind: 'dash', brief: '圈伤×1.8·6s', mult: 1.8,
      desc: '护法圈化为尖刺圈：圈伤 ×1.8，持续 6 秒' },
    third: { id: 'chongxiao', name: '冲霄', short: '霄', cd: 16, uses: 3, kind: 'rush', brief: '圈伤×1.8·减速5s', mult: 1.8,
      desc: '护法圈化为尖刺圈 ×1.8 持续 6 秒，圈边怪物减速 5 秒（每场 3 次）' },
    ult: { id: 'dasheng', name: '分身连击', cd: 16, kind: 'combo', brief: '圈伤×2·5s', mult: 2,
      desc: '冷却 16 秒：护法圈化为尖刺圈 ×1.5 持续 5 秒，圈伤 ×2 持续 5 秒' },
    line: '师父，俺老孙来也。'
  },
  bajie: {
    id: 'bajie', name: '猪八戒', short: '戒', elem: '木', role: '法术群攻 · 减速',
    hp: 1100, atk: 150, def: 45, mdef: 70, interval: 1.25, coef: 0.85, magic: true,
    unlockAt: 4,
    skill: { id: 'tianpeng', name: '天河水阵', short: '水', cd: 9, kind: 'water', radius: 17, brief: '水圈×1.6·减速5s', mult: 1.6,
      desc: '护法圈化为水圈 ×1.6 持续 5 秒，圈边怪物减速 5 秒' },
    third: { id: 'xingyu', name: '畜生道雷罚', short: '雷', kind: 'thunder', cd: 24, uses: 2, brief: '雷圈×1.8·减速3s', mult: 1.8,
      desc: '护法圈化为雷圈 ×1.8 持续 5 秒，圈边怪物减速 3 秒（每场 2 次）' },
    ult: { id: 'jiuchi', name: '天蓬轰击', cd: 18, kind: 'bombard', radius: 20, brief: '水浪4连·×1.2', mult: 1.2,
      desc: '冷却 18 秒：水浪 4 连爆（每 0.8 秒一次，圈伤 ×1.2），护法圈化为水圈 ×1.2 持续 3.2 秒' },
    line: '师父，有俺老猪在，饭管够……妖也管够。'
  },
  sha: {
    id: 'sha', name: '沙悟净', short: '净', elem: '土', role: '坦克 · 格挡反伤',
    hp: 1400, atk: 120, def: 85, mdef: 60, interval: 1.2, coef: 0.7, magic: false,
    unlockAt: 5,
    skill: { id: 'liusha', name: '流沙壁垒', short: '沙', cd: 9, kind: 'taunt', brief: '格挡45%·4s',
      desc: '格挡 45% 伤害，持续 4 秒，圈上浮起沙障装置 4 秒' },
    third: { id: 'hengsao', name: '卷帘横扫', short: '扫', cd: 22, uses: 2, kind: 'circle', brief: '破盾·圈伤×1.5', mult: 1.5,
      desc: '破除星盾，护法圈化为尖刺圈 ×1.5 持续 6 秒（每场 2 次）' },
    ult: { id: 'juanlian', name: '不动明王', cd: 24, kind: 'reflect', brief: '分摊+反伤·6s',
      desc: '冷却 24 秒：6 秒内分摊队友伤害并反伤' },
    line: '大师兄，师父，我断后。'
  }
};
XY.HERO_ORDER = ['tang', 'wukong', 'bajie', 'sha'];
/* 本命武器：专属武器掉落与入队初始装备按角色固定命名 */
XY.HERO_WEAPON = { tang: '九环锡杖', wukong: '金箍棒', bajie: '九齿钉耙', sha: '降妖宝杖' };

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

/* 异宝：仅提供属性（不提供技能）；catalog 仅用于槽位归属判断 */
XY.RELICS = { zhaoyao: { id: 'zhaoyao', name: '照妖镜' } };
XY.MOUNTS = { bailongma: { id: 'bailongma', name: '白龙马' } };
XY.PETS = { nezha: { id: 'nezha', name: '哪吒' } };

/* 每卷前六难对应六件主题装，后三难对应三件异宝。 */
XY.VOLUMES = ['收徒', '火云', '黑水', '女儿', '盘丝', '灭法', '金平', '灵山', '归真'];
XY.SETS = [
  ['qujing', '取经人', 'hp', 'heal', 'def'], ['huoyun', '火云', 'magic', 'atk', 'crit'],
  ['heishui', '黑水', 'magic', 'spd', 'def'], ['nver', '女儿', 'spd', 'hp', 'heal'],
  ['pansi', '盘丝', 'atk', 'spd', 'crit'], ['miefa', '灭法', 'crit', 'atk', 'spd'],
  ['jinping', '金平', 'atk', 'crit', 'magic'], ['lingshan', '灵山', 'heal', 'def', 'hp'],
  ['guizhen', '归真', 'hp', 'magic', 'atk']
].map(function (row) { return { id: row[0], name: row[1], stats: row.slice(2) }; });

(function () {
  var scenes = [
    '宝象国 百花羞 木 百花簪|平顶山 金角大王 火 紫金甲|平顶山 银角大王 金 七星靴|乌鸡国 青毛狮子 土 开山斧|乌鸡国 井底冤魂 水 青玉璎珞|莲花洞 幌金绳 金 金刚镯|翠云山 铁扇公主 火 芭蕉扇|号山 六健将 火 避火金睛兽|火云洞 红孩儿 火 二郎神',
    '黑水河 鼍龙 水 鼍龙冠|车迟国 虎力大仙 土 黄罗袍|车迟国 鹿力大仙 木 踏云履|车迟国 羊力大仙 火 三清铃|通天河 灵感大王 水 冰蚕丝|金兜山 独角兕大王 土 金刚圈|毒敌山 琵琶洞前哨 木 倒马毒钩|金兜山 独角青牛 土 独角青牛|琵琶洞 蝎子精 火 持国天王',
    '西梁女国 迎阳驿 水 凤翅金冠|子母河 河神 水 鲛绡纱衣|落胎泉 如意真仙 木 踏波靴|解阳山 聚仙庵 土 如意钩|花果山 假行者 金 照心锁|落伽山 六耳猕猴 金 同心结|小雷音前 黄眉童子 土 人种袋|落伽山 金毛犼 金 金毛犼|小雷音寺 黄眉老佛 土 观音',
    '盘丝洞 蜘蛛精 木 蛛丝冠|黄花观 百眼魔君 木 百眼袍|黄花观 蜈蚣精 火 千足靴|狮驼岭 小钻风 土 巡山令|狮驼岭 青狮 土 狮王牙|狮驼岭 白象 水 象王环|狮驼岭 大鹏 金 阴阳二气瓶|狮驼国 金翅雕 金 金翅雕|狮驼岭 三魔合击 金 太上老君',
    '比丘国 白鹿精 木 鹿角冠|比丘国 国丈 土 国丈袍|无底洞 金鼻白毛老鼠精 土 无底靴|灭法国 妖道国师 水 夜行刀|灭法国 换衣僧 水 隐形珠|隐雾山 豹子精 金 铁背环|隐雾山 折岳连环洞 土 分瓣梅花计|凤仙郡 亢金龙 金 亢金龙|凤仙郡 三事归天 土 如来',
    '玉华县 黄狮精 土 狮头冠|玉华县 九曲盘桓洞 土 盘桓甲|金平府 辟寒大王 水 辟寒履|金平府 辟暑大王 火 辟暑刀|金平府 辟尘大王 土 辟尘珠|青龙山 玄英洞 水 犀角环|金平府 三犀合力 土 犀照镜|天竺国 玉兔 木 玉兔|天竺国 玉兔精 木 地藏王',
    '铜台府 寇员外冤 金 冤魂冠|铜台府 地涌夫人 土 地涌衣|凌云渡 无底船 水 凌云履|灵山脚下 金顶大仙 金 金顶杵|雷音寺 阿傩伽叶 土 贝叶璎珞|藏经阁 无字真经 无 无字环|大雷音 护法金刚 金 金刚琢|灵山 金毛狮 金 金毛狮|燃灯佛塔 燃灯古佛 火 燃灯古佛',
    '通天河畔 老鼋 水 归真冠|河心 九曲水阵 水 归真衣|河底 水族妖兵 水 踏浪靴|河底 巡河夜叉 水 定水杖|通天河 老鼋真身 水 鼋甲链|通天河 经卷落水 水 护经环|晒经石 补经 土 补经笔|灵山 无相心魔 无 九品莲台|通天河 老鼋湿经 水 无相佛'
  ];
  var first = ['毗卢帽', '锦襕袈裟', '藕丝步云履', '九齿钉耙', '骷髅念珠', '定风环', '照妖镜', '白龙马', '哪吒'];
  // 每卷依次为法宝 / 坐骑 / 宠物；破法钥匙独立于主动技能。
  scenes.forEach(function (volume) {
    volume.split('|').forEach(function (row) {
      var parts = row.split(' '), id = XY.STAGES.length + 1;
      XY.STAGES.push({ id: id, name: parts[0], boss: parts[1], elem: parts[2], lv: id, prize: parts[3] });
    });
  });
  // 同场取得的破法物不作入场门槛，避免要求先通关自身。
  var counters = {
    7: ['幻影分身', '照妖镜'], 9: ['奎木狼星', '照妖镜'], 16: ['芭蕉风障', '定风丹'],
    18: ['三昧真火', '芭蕉扇'], 23: ['冰封河面', '定风丹'], 27: ['倒马毒桩', '倒马毒钩'],
    33: ['镜像', '照妖镜'], 36: ['收魂', '人种袋'], 42: ['长鼻缠绕', '开山斧'],
    45: ['三位一体', '阴阳二气瓶'], 52: ['隐雾', '分瓣梅花计'], 61: ['寒暑尘', '犀照镜'],
    63: ['捣药', '玉兔'], 72: ['定海珠光', '金刚琢'], 80: ['镜像自我', '补经笔']
  };
  XY.STAGES.forEach(function (s, i) {
    var pos = i % 9;
    s.volume = Math.floor(i / 9) + 1;
    s.volumeName = XY.VOLUMES[s.volume - 1];
    s.free = s.volume !== 1 && s.volume !== 6;
    s.prize = s.prize || first[i];
    s.trial = pos === 8;
    if (pos >= 6) {
      var kind = ['relic', 'mount', 'pet'][pos - 6];
      var table = [XY.RELICS, XY.MOUNTS, XY.PETS][pos - 6];
      var id = s[kind] || kind + s.volume;
      s[kind] = id;
      if (!table[id]) table[id] = { id: id, name: s.prize };
    }
    if (s.relic || s.id === 62) s.key = s.prize;
    if (s.id === 6) s.key = '定风丹';
    if (s.id === 13) s.key = '开山斧';
    if (counters[s.id]) {
      s.trait = counters[s.id][0];
      s.counter = counters[s.id][1];
      if (s.counter !== s.key) s.need = s.counter;
    }
    var special = s.unlock ? XY.HEROES[s.unlock].name + '入队' : s.key || (pos >= 6 ? s.prize : '');
    s.reward = '随机装备 ×1 · 含公共首饰' + (special ? ' · 首通 ' + special : '');
    s.note = s.trait || s.note || (s.trial ? '卷末试炼' : special || '取经路上');
  });
  XY.STAGES[80].environment = true;
})();

/* 装备：专属七槽（头/衣/鞋/武器/法宝/坐骑/宠物，仅归属角色可穿）+ 公共三槽（项链/左右双戒，全队共享调配） */
XY.SLOTS = [
  { id: 'head', name: '头', base: { hp: 120 }, main: 'hp', lib: 'hero' },
  { id: 'body', name: '衣', base: { hp: 180, def: 8 }, main: 'hp', lib: 'hero' },
  { id: 'shoe', name: '鞋', base: { def: 14, spd: 3 }, main: 'def', lib: 'hero' },
  { id: 'weapon', name: '武器', base: { atk: 42 }, main: 'atk', lib: 'hero' },
  { id: 'neck', name: '项链', base: { magic: 26 }, main: 'magic', lib: 'shared' },
  { id: 'ring', name: '左戒', base: { crit: 4 }, main: 'crit', lib: 'shared' },
  { id: 'ring2', name: '右戒', base: { crit: 4 }, main: 'crit', lib: 'shared' },
  { id: 'relic', name: '法宝', base: { magic: 14 }, main: 'magic', catalog: XY.RELICS, lib: 'hero' },
  { id: 'mount', name: '坐骑', base: { spd: 3, hp: 80 }, main: 'spd', catalog: XY.MOUNTS, lib: 'hero' },
  { id: 'pet', name: '宠物', base: { atk: 18 }, main: 'atk', catalog: XY.PETS, lib: 'hero' }
];
XY.SLOT_MAP = {};
XY.SLOTS.forEach(function (s) { XY.SLOT_MAP[s.id] = s; });

/* 掉落池：每名入队英雄各掉一件；首饰掉落权重约 27%（项链 0.7 / 戒指 0.8） */
XY.DROP_SLOTS = ['head', 'body', 'shoe', 'weapon', 'neck', 'ring'];
XY.DROP_WEIGHTS = { head: 1, body: 1, shoe: 1, weapon: 1, neck: 0.7, ring: 0.8 };

XY.QUALITY = [
  { id: 0, name: '凡', mult: 1, silver: 60, lines: 1 },
  { id: 1, name: '良', mult: 1.35, silver: 140, lines: 2 },
  { id: 2, name: '灵', mult: 1.8, silver: 300, lines: 2 },
  { id: 3, name: '仙', mult: 2.4, silver: 550, lines: 3 },
  { id: 4, name: '神', mult: 3.2, silver: 900, lines: 3 },
  { id: 5, name: '圣', mult: 4.2, silver: 1500, lines: 4 }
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

XY.schoolWeights = function (lv) {
  if (lv <= 27) return XY.SCHOOL_WEIGHTS;
  var values = lv <= 54 ? [20, 20, 20, 10, 20, 10] : [5, 20, 20, 40, 10, 5];
  return XY.SCHOOLS.map(function (school, i) { return { id: school.id, w: values[i] }; });
};

/* 槽位套装：衣装 / 项链 / 戒指各 10 套，左右双戒共用戒指池。
 * 品质定阶（凡良灵一阶 · 仙神二阶 · 圣三阶），在穿即按 tier 累计 stats。 */
XY.SLOT_SET_TIERS = [0, 3, 5];
XY.SLOT_SET_TIER_NAMES = ['', '一阶', '二阶', '三阶'];
XY.SLOT_SET_GROUP_NAMES = { body: '衣装', neck: '项链', ring: '戒指' };
XY.SLOT_SETS = [
  ['sb01', 'body', '蝉衣', 'hp', 'def', 'heal'], ['sb02', 'body', '玄甲', 'def', 'hp', 'atk'],
  ['sb03', 'body', '虎纹', 'atk', 'crit', 'spd'], ['sb04', 'body', '霞帔', 'magic', 'heal', 'hp'],
  ['sb05', 'body', '火浣', 'atk', 'magic', 'crit'], ['sb06', 'body', '流云', 'spd', 'hp', 'def'],
  ['sb07', 'body', '百衲', 'heal', 'hp', 'def'], ['sb08', 'body', '避水', 'def', 'magic', 'spd'],
  ['sb09', 'body', '紫电', 'magic', 'crit', 'spd'], ['sb10', 'body', '玄裳', 'crit', 'atk', 'heal'],
  ['sn01', 'neck', '舍利', 'magic', 'heal', 'hp'], ['sn02', 'neck', '琉璃', 'magic', 'crit', 'spd'],
  ['sn03', 'neck', '宝相', 'hp', 'def', 'heal'], ['sn04', 'neck', '禅心', 'heal', 'magic', 'crit'],
  ['sn05', 'neck', '玉髓', 'hp', 'magic', 'def'], ['sn06', 'neck', '星陨', 'atk', 'magic', 'crit'],
  ['sn07', 'neck', '龙涎', 'magic', 'heal', 'spd'], ['sn08', 'neck', '凤羽', 'spd', 'crit', 'atk'],
  ['sn09', 'neck', '玄珠', 'def', 'magic', 'hp'], ['sn10', 'neck', '净瓶', 'heal', 'hp', 'magic'],
  ['sr01', 'ring', '凌霄', 'crit', 'atk', 'spd'], ['sr02', 'ring', '焚天', 'atk', 'crit', 'magic'],
  ['sr03', 'ring', '逐风', 'spd', 'crit', 'atk'], ['sr04', 'ring', '磐石', 'def', 'hp', 'crit'],
  ['sr05', 'ring', '寒玉', 'magic', 'crit', 'def'], ['sr06', 'ring', '镇海', 'hp', 'def', 'magic'],
  ['sr07', 'ring', '连理', 'heal', 'hp', 'crit'], ['sr08', 'ring', '龙鳞', 'def', 'atk', 'hp'],
  ['sr09', 'ring', '栖梧', 'magic', 'spd', 'heal'], ['sr10', 'ring', '破军', 'atk', 'spd', 'crit']
].map(function (row) { return { id: row[0], slot: row[1], name: row[2], stats: row.slice(3) }; });
XY.SLOT_SET_MAP = {};
XY.SLOT_SETS.forEach(function (s) { XY.SLOT_SET_MAP[s.id] = s; });
XY.SLOT_SET_POOL = { body: [], neck: [], ring: [], ring2: [] };
XY.SLOT_SETS.forEach(function (s) { XY.SLOT_SET_POOL[s.slot].push(s.id); });
XY.SLOT_SET_POOL.ring2 = XY.SLOT_SET_POOL.ring.slice();
XY.slotSetTier = function (q) {
  var n = Math.floor(Number(q) || 0);
  return n >= XY.SLOT_SET_TIERS[2] ? 3 : n >= XY.SLOT_SET_TIERS[1] ? 2 : 1;
};

XY.ITEM_NAMES = {
  head: ['毗卢帽', '锦襕帽', '莲花冠', '束发箍'],
  body: ['锦襕袈裟', '虎皮裙', '锁子甲', '避尘袍'],
  shoe: ['藕丝步云履', '麻鞋', '踏云靴', '行者履'],
  weapon: ['九环锡杖', '金箍棒', '九齿钉耙', '降妖宝杖'],
  neck: ['骷髅念珠', '定风珠', '观音璎珞', '虎睛链'],
  ring: ['定风环', '金刚镯', '避火罩环', '照妖戒', '凤鸣环', '护心戒', '如意环', '镇妖戒']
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

/* 战斗三段的基础怪数，不含妖王、召唤物和幻影。
 * 原始规模用于血量锚点和经验预算，前四关减量 25%，后续密集妖潮减半。 */
XY.waveBudget = function (stage, teamSize) {
  if (Array.isArray(stage.counts)) return stage.counts;
  if (teamSize == null) {
    var st = XY.State && XY.State.get ? XY.State.get() : null;
    teamSize = st && Array.isArray(st.heroes) ? st.heroes.length : 4;
  }
  if (teamSize <= 1 && stage.id >= 1 && stage.id <= 3) {
    return [[26, 26, 30], [28, 28, 34], [30, 34, 38]][stage.id - 1].slice();
  }
  var base = stage.id === 7 ? [100, 150, 80]
    : [100 + (stage.id % 5) * 10, 100 + (stage.id % 6) * 10, 100 + (stage.id % 7) * 10];
  if (teamSize >= 3) return base;
  var ratio = teamSize <= 1 ? 0.24 : 0.36;
  var floor = teamSize <= 1 ? 24 : 36;
  return base.map(function (n) { return Math.max(floor, Math.round(n * ratio)); });
};

XY.battleCounts = function (stage, teamSize) {
  const budget = XY.waveBudget(stage, teamSize);
  return stage.counts || stage.environment ? budget : budget.map(n => Math.round(n * (stage.id <= 4 ? .75 : .5)));
};

XY.BATTLE_FOES = {
  normal:   { name: '巡山小妖', hp: 1.4, speed: 15, atk: 1, range: 6, r: 3.6 },
  armor:    { name: '铁甲妖', hp: 1.3, speed: 9, atk: 1, range: 6, physical: .5, r: 3.6 },
  resist:   { name: '御法妖', hp: 1.15, speed: 12, atk: 1, range: 7, magicTaken: .5, r: 3.6 },
  assassin: { name: '影袭妖', hp: .8, speed: 25, atk: 1.35, range: 6, r: 3.6 },
  ranged:   { name: '弓妖', hp: .85, speed: 13, atk: .85, range: 27, r: 3.6 },
  flying:   { name: '飞妖', hp: .8, speed: 20, atk: .9, range: 14, r: 3.6 },
  healer:   { name: '回春妖', hp: .9, speed: 11, atk: .6, range: 23, r: 3.6 },
  summoner: { name: '招魂妖', hp: 1.1, speed: 10, atk: .75, range: 24, r: 3.6 },
  hexer:    { name: '禁疗妖', hp: .95, speed: 12, atk: .75, range: 20, r: 3.6 },
  breaker:  { name: '破盾妖', hp: 1.05, speed: 11, atk: .9, range: 8, r: 3.6 },
  elite:    { name: '巡山精英', hp: 2.8, speed: 11, atk: 2.4, range: 8, r: 5.04 },
  boss:     { name: '妖王', hp: 1, speed: 12, atk: 1, range: 12, r: 6.0 },
  scroll:   { name: '经卷', hp: 1, speed: 0, atk: 0, range: 0, r: 3.6 }
};

/* 主线外观独立于战斗 kind。按地界轮换，不消耗战斗随机数。 */
XY.mainYao = (function () {
  const species = { rat:'鼠', wolf:'狼', tiger:'虎', ox:'牛', lion:'狮', elephant:'象', eagle:'鹰',
    fish:'鱼', spider:'蛛', bug:'虫', leopard:'豹', rhino:'犀' };
  const rosters = {};
  function region(sites, ...pool) {
    sites.split(' ').forEach(site => { rosters[site] = pool; });
  }
  region('双叉岭 两界山 五行山 白虎岭', 'tiger','wolf','ox');
  region('高老庄 黄风岭', 'rat','tiger','wolf');
  region('流沙河 蛇盘山 黑水河 通天河 子母河 落胎泉 凌云渡 通天河畔 河心 河底 晒经石', 'fish','rat','eagle');
  region('波月洞 宝象国 平顶山 莲花洞', 'wolf','rat','bug');
  region('乌鸡国 比丘国 灭法国 铜台府', 'lion','rat','leopard');
  region('翠云山 号山 火云洞 金兜山 解阳山', 'ox','wolf','tiger');
  region('车迟国 花果山', 'tiger','leopard','eagle');
  region('毒敌山 琵琶洞 西梁女国 盘丝洞 黄花观', 'spider','bug','rat');
  region('落伽山 小雷音前 小雷音寺 灵山脚下 雷音寺 藏经阁 大雷音 灵山 燃灯佛塔', 'elephant','lion','eagle');
  region('狮驼岭 狮驼国', 'lion','elephant','eagle');
  region('无底洞 天竺国', 'rat','spider','bug');
  region('隐雾山 凤仙郡', 'leopard','wolf','eagle');
  region('玉华县', 'lion','tiger','leopard');
  region('金平府 青龙山', 'rhino','ox','elephant');
  const kings = {
    寅将军:'tiger', 黄风怪:'rat', 黄袍怪:'wolf', 青毛狮子:'lion', 虎力大仙:'tiger', 灵感大王:'fish',
    独角兕大王:'ox', 独角青牛:'ox', 蜘蛛精:'spider', 百眼魔君:'bug', 蜈蚣精:'bug', 青狮:'lion', 白象:'elephant',
    大鹏:'eagle', 金翅雕:'eagle', 金鼻白毛老鼠精:'rat', 豹子精:'leopard', 黄狮精:'lion', 辟寒大王:'rhino',
    辟暑大王:'rhino', 辟尘大王:'rhino', 地涌夫人:'rat', 金毛狮:'lion'
  };
  const chiefs = {
    6:[['虎先锋','tiger']], 11:[['精细鬼','rat'],['伶俐虫','bug']], 12:[['巴山虎','tiger'],['倚海龙','wolf']],
    17:[['云里雾','wolf'],['雾里云','tiger'],['急如火','ox']], 18:[['快如风','wolf'],['兴烘掀','ox'],['掀烘兴','tiger']],
    23:[['斑衣鳜婆','fish']], 40:[['总钻风','lion']], 55:[['刁钻古怪','lion'],['古怪刁钻','leopard']],
    56:[['雪狮','lion']]
  };
  // 顺序对应图集第 5、6 行，三维模型以角色名区分同族同阶的装备。
  XY.namedYao = Object.values(chiefs).flat().map(([name]) => name).concat('小钻风');
  const arms = { armor:'甲卫', resist:'法卫', assassin:'刀客', ranged:'弓手', flying:'飞哨',
    healer:'药师', summoner:'招魂使', hexer:'咒师', breaker:'锤兵' };
  const posts = ['先锋','巡山使','巡哨长','护军','头领','战将','守将','护法','山将','副将'];
  return function (e, stage, wave, index) {
    if (e.kind === 'boss') {
      e.tier = 4;
      if (e.name === '小钻风') e.yao = 'wolf';
      else if (kings[e.name]) e.yao = kings[e.name];
      return;
    }
    const pool = rosters[stage.name];
    e.yao = pool[(index + wave - 1) % pool.length];
    if (e.kind === 'elite') {
      e.tier = 3;
      const chief = index === 0 && chiefs[stage.id]?.[wave-1];
      if (chief) [e.name, e.yao] = chief;
      else e.name = stage.name + ['前军','中军','后军'][wave-1] + posts[index];
    } else {
      e.tier = e.kind === 'normal' ? 1 : 2;
      e.name = stage.name + species[e.yao] + (arms[e.kind] || '妖');
    }
  };
})();

/* 怪物碰撞圆半径（屏宽 %W，唯一真源 BATTLE_FOES[kind].r）；缺字段/非有限/非正回退分档。 */
XY.foeR = function (kind) {
  var f = XY.BATTLE_FOES && XY.BATTLE_FOES[kind];
  if (f && typeof f.r === 'number' && isFinite(f.r) && f.r > 0) return f.r;
  return kind === 'elite' ? 5.04 : kind === 'boss' ? 6.0 : 3.6;
};

/* 旧行军路线使用的编队模板。 */
XY.buildWaves = function (stage) {
  // 收徒后队伍人数不再增长，按装备成长放缓后八卷曲线。
  var lv = stage.lv <= 9 ? stage.lv : 9 + (stage.lv - 9) / 10;
  var es = XY.BALANCE.enemyScale;
  var hp = 240 * (1 + 0.6 * (lv - 1) + 0.055 * (lv - 1) * (lv - 1)) * es.hp;
  var atk = 26 * (1 + 0.34 * (lv - 1)) * es.atk;
  var def = 30 * (1 + 0.22 * (lv - 1)) * es.def;
  var mdef = 24 * (1 + 0.22 * (lv - 1)) * es.def;
  var mob = function (tag) {
    return { name: tag, hp: hp * 0.75, atk: atk, def: def, mdef: mdef, interval: 1.65, elem: stage.elem, boss: false };
  };
  // 前三难单人，第六难起全员到齐。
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
  var lv = stage.lv, waves = XY.buildWaves(stage);
  var mob = function (tag) {
    return Object.assign({}, waves[0][0], { name: tag || '小妖' });
  };
  var bossSrc = waves[2][0];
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

/* 战力：只做参考尺（按各属性战斗贡献重标权重） */
XY.power = function (stats) {
  return Math.round((stats.hp || 0) / 10 + (stats.atk || 0) * 2 + (stats.magic || 0) * 1.2 +
    (stats.def || 0) * 1.8 + (stats.mdef || 0) * 1.2 + (stats.crit || 0) * 22 +
    (stats.critDmg || 0) * 6 + (stats.heal || 0) * 6 + (stats.spd || 0) * 10);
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
