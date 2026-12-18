/* 技能十式书：每人 10 式（本命 + 法宝3 / 坐骑3 / 灵宠2 + 绝技）+ 3D 技能图标渲染 */
(function () {
  var BOOK = {};
  var Q = { ganlu: 18, hushen: 16, jinzhong: 20, jinggu: 22, longma: 15, yunyu: 14, wufang: 21, huanhun: 24, yinglong: 17, pudu: 24,
            jindou: 19, jingang: 20, zijin: 22, yinyang: 24, chongxiao: 16, fanyun: 18, zhantian: 14, keshui: 15, huoyan: 23, dasheng: 24,
            tianpeng: 18, renshen: 19, bishui: 17, bingcan: 18, zhuangtian: 16, bailong: 15, posha: 16, xingyu: 21, tunxiang: 17, jiuchi: 24,
            liusha: 17, niuzhu: 20, liushax: 18, heyue: 19, hengsao: 20, haozhu: 14, jinxiu: 21, changming: 22, duantuo: 16, juanlian: 24 };
  var UNLOCK = [null, 'lv26', 'trial27', 'clear18', 'arts3', 'lv51', 'look3', 'clear30', 'lv76', null];
  function mid(hero, idx, def) {
    def.slot = ['', '法宝', '法宝', '法宝', '坐骑', '坐骑', '坐骑', '灵宠', '灵宠', ''][idx] || def.slot || '';
    if (UNLOCK[idx]) def.unlock = UNLOCK[idx];
    BOOK[hero][idx] = def;
  }

  function build(hero) {
    BOOK[hero] = [XY.HEROES[hero].skill, null, null, null, null, null, null, null, null, XY.HEROES[hero].ult];
  }
  XY.HERO_ORDER.forEach(build);

  /* 唐僧 · 佛门支援 */
  (function () {
    var sp = XY.HEROES.tang.support;
    BOOK.tang[1] = sp[0];
    BOOK.tang[4] = sp[1];
    BOOK.tang[7] = sp[2];
    mid('tang', 2, { id: 'jinzhong', name: '金钟罩', short: '钟', kind: 'aegis', cd: 26, uses: 2, fx: 'foAegis',
      p: { duration: 6, shield: .16 }, desc: '全队 16% 护盾并减伤，持续 6 秒' });
    mid('tang', 3, { id: 'jinggu', name: '紧箍咒', short: '箍', kind: 'suppress', cd: 24, uses: 2, fx: 'foChant',
      p: { stun: 2.5, pierce: 6 }, desc: '单体定身 2.5 秒，并全队破甲 6 秒' });
    mid('tang', 5, { id: 'yunyu', name: '云舆鹤驭', short: '鹤', kind: 'elixir', cd: 22, uses: 2, fx: 'foBoost',
      desc: '全队回复 12% 并加速 8 秒' });
    mid('tang', 6, { id: 'wufang', name: '五方揭谛', short: '谛', kind: 'ward', cd: 30, uses: 2, fx: 'foGuard',
      desc: '全队减伤 40% 持续 6 秒' });
    mid('tang', 8, { id: 'yinglong', name: '应龙翼护', short: '翼', kind: 'shelter', cd: 20, uses: 3, fx: 'foHeal',
      desc: '群体恢复 15% 并减伤 4 秒' });
  })();

  /* 悟空 · 突进爆发 */
  (function () {
    mid('wukong', 1, { id: 'jingang', name: '金刚镯', short: '镯', kind: 'circle', cd: 22, uses: 2, fx: 'jinBao',
      desc: '破敌方护盾，群体 220% 物伤' });
    mid('wukong', 2, { id: 'zijin', name: '紫金铃', short: '铃', kind: 'fire', cd: 26, uses: 2, fx: 'fire',
      desc: '全体 300% 法伤' });
    mid('wukong', 3, { id: 'yinyang', name: '阴阳二气瓶', short: '瓶', kind: 'void', cd: 40, uses: 1, fx: 'foHit',
      desc: '单体 800% 法伤并解除我方禁锢' });
    mid('wukong', 4, { id: 'chongxiao', name: '冲霄', short: '霄', kind: 'rush', cd: 16, uses: 3, fx: 'wukong_hit',
      desc: '单体 380% 物伤并减速 5 秒' });
    mid('wukong', 5, { id: 'fanyun', name: '翻云', short: '翻', kind: 'dive', cd: 20, uses: 2, fx: 'jindou',
      desc: '全体 230% 物伤' });
    mid('wukong', 6, { id: 'zhantian', name: '战天斗地', short: '战', kind: 'roar', cd: 24, uses: 2, fx: 'foBoost',
      desc: '全队攻速提高，持续 9 秒' });
    mid('wukong', 7, { id: 'keshui', name: '瞌睡虫', short: '虫', kind: 'venom', cd: 18, uses: 3, fx: 'foHit',
      desc: '群体 180% 法伤并流血 10 秒' });
    mid('wukong', 8, { id: 'huoyan', name: '火眼金睛', short: '睛', kind: 'smite', cd: 28, uses: 2, fx: 'wukong_combo',
      desc: '天眼：单体 550% 法伤' });
  })();

  /* 八戒 · 水法范围 */
  (function () {
    mid('bajie', 1, { id: 'renshen', name: '人参果', short: '果', kind: 'mercy', cd: 24, uses: 2, fx: 'foHeal',
      desc: '全队回复 25% 生命' });
    mid('bajie', 2, { id: 'bishui', name: '避水珠', short: '珠', kind: 'mirror', cd: 26, uses: 2, fx: 'foGuard',
      desc: '清除浓雾，全队破甲 12 秒' });
    mid('bajie', 3, { id: 'bingcan', name: '冰蚕宝袍', short: '蚕', kind: 'sack', cd: 22, uses: 2, fx: 'tianhe',
      desc: '群体减速 8 秒并解除我方禁锢' });
    mid('bajie', 4, { id: 'zhuangtian', name: '撞天列宿', short: '撞', kind: 'rush', cd: 15, uses: 3, fx: 'staffHit',
      desc: '单体 380% 物伤并减速 5 秒' });
    mid('bajie', 5, { id: 'bailong', name: '白麟踏浪', short: '麟', kind: 'charge', cd: 20, uses: 2, fx: 'foBoost',
      desc: '全队攻速提高 40% 持续 6 秒' });
    mid('bajie', 6, { id: 'posha', name: '破沙先锋', short: '沙', kind: 'gold', cd: 22, uses: 2, fx: 'sandBurst',
      desc: '全队破甲并加速 5 秒' });
    mid('bajie', 7, { id: 'xingyu', name: '畜生道雷罚', short: '雷', kind: 'thunder', cd: 24, uses: 2, fx: 'foHit',
      desc: '全体 250% 法伤并减速 3 秒' });
    mid('bajie', 8, { id: 'tunxiang', name: '吞象', short: '吞', kind: 'mend', cd: 20, uses: 3, fx: 'foHeal',
      desc: '群体回复 20% 并破甲 6 秒' });
  })();

  /* 沙僧 · 壁垒分摊 */
  (function () {
    mid('sha', 1, { id: 'niuzhu', name: '骷髅念珠', short: '骷', kind: 'ward', cd: 28, uses: 2, fx: 'foGuard',
      desc: '全队减伤 40% 持续 6 秒' });
    mid('sha', 2, { id: 'liushax', name: '流沙旋涡', short: '涡', kind: 'sack', cd: 20, uses: 3, fx: 'shaPillar',
      desc: '群体减速 8 秒并解除我方禁锢' });
    mid('sha', 3, { id: 'heyue', name: '流沙河月', short: '月', kind: 'moon', cd: 26, uses: 2, fx: 'foHeal',
      desc: '全队回复 18% 并解除禁锢' });
    mid('sha', 4, { id: 'hengsao', name: '卷帘横扫', short: '扫', kind: 'circle', cd: 22, uses: 2, fx: 'staffHit',
      desc: '破敌方护盾，群体 220% 物伤' });
    mid('sha', 5, { id: 'haozhu', name: '卷帘号令', short: '令', kind: 'roar', cd: 24, uses: 2, fx: 'foBoost',
      desc: '全队攻速提高，持续 9 秒' });
    mid('sha', 6, { id: 'jinxiu', name: '金甲绣衣', short: '甲', kind: 'earth', cd: 26, uses: 2, fx: 'mingBurst',
      desc: '全队减伤 10 秒并追加单体 300% 法伤' });
    mid('sha', 7, { id: 'changming', name: '长明灯', short: '灯', kind: 'light', cd: 30, uses: 2, fx: 'foHit',
      desc: '群体 300% 法伤并回复全队 12%' });
    mid('sha', 8, { id: 'duantuo', name: '断流驮负', short: '驮', kind: 'shelter', cd: 18, uses: 3, fx: 'foGuard',
      desc: '群体恢复 15% 并减伤 4 秒' });
  })();

  XY.SKILL_BOOK = BOOK;
  XY.SKILL_Q = Q;

  /* ---------- 十式书查询与解锁 ---------- */
  function clearedCount(s) { return s && s.cleared ? Object.keys(s.cleared).length : 0; }
  function artsCount(s) {
    var n = 0;
    ['relic', 'mount', 'pet'].forEach(function (slot) {
      XY.HERO_ORDER.forEach(function (hid) {
        var g = s && s.heroGear && s.heroGear[hid];
        var box = g && g.slots && g.slots[slot];
        n += (box && box.items ? box.items.length : 0);
      });
    });
    return n;
  }
  function unlocked(entry, s) {
    var key = entry && entry.unlock;
    if (!key) return true;
    s = s || (XY.State && XY.State.get ? XY.State.get() : null) || {};
    switch (key) {
      case 'lv26': return (s.level || 1) >= 26;
      case 'lv51': return (s.level || 1) >= 51;
      case 'lv76': return (s.level || 1) >= 76;
      case 'trial27': return (s.maxStage || 1) > 27;
      case 'clear18': return clearedCount(s) >= 18;
      case 'clear30': return clearedCount(s) >= 30;
      case 'arts3': return artsCount(s) >= 3;
      case 'look3': return ((s.meta && s.meta.wardrobe && s.meta.wardrobe.owned) || []).length >= 3;
    }
    return false;
  }
  var GROUP = { 本命: [], 法宝: [1, 2, 3], 坐骑: [4, 5, 6], 灵宠: [7, 8], 绝技: [] };
  function of(heroId) { return BOOK[heroId] || []; }
  function slotOf(heroId, idx) {
    if (idx === 0) return '本命';
    if (idx === 9) return '绝技';
    return idx >= 1 && idx <= 3 ? '法宝' : idx >= 4 && idx <= 6 ? '坐骑' : idx >= 7 && idx <= 8 ? '灵宠' : '';
  }
  function q(heroId, idx) {
    var sk = of(heroId)[idx];
    if (!sk) return 0;
    return sk.q || Q[sk.id] || 0;
  }
  function candidates(heroId, slot) {
    return (GROUP[slot] || []).map(function (i) { return { idx: i, skill: of(heroId)[i] }; })
      .filter(function (x) { return !!x.skill; });
  }
  XY.SkillBook = { of: of, slotOf: slotOf, q: q, candidates: candidates, unlocked: unlocked,
    GROUP: GROUP, UNLOCK: UNLOCK };

  /* ---------- 3D 技能图标 ---------- */
  var SKILL_ICON = 'assets/skills/';
  var IDS = {};
  Object.keys(BOOK).forEach(function (hid) {
    BOOK[hid].forEach(function (sk) { if (sk && sk.id) IDS[sk.id] = true; });
  });
  /* 未入书的 27 件异宝技 / 旧 kind 按同系归到书内图标（对战中一律有 3D 图标） */
  var BY_KIND = {
    heal: 'ganlu', barrier: 'hushen', aegis: 'jinzhong', suppress: 'jinggu', boost: 'zhantian', revive: 'huanhun',
    strike: 'chongxiao', dash: 'jindou', jindou: 'jindou', water: 'tianpeng', taunt: 'liusha', aoe: 'keshui',
    dispel: 'bishui', charge: 'bailong', fire: 'zijin', fan: 'zhantian', ward: 'wufang', smite: 'huoyan',
    venom: 'keshui', rush: 'chongxiao', shelter: 'yinglong', sack: 'liushax', gold: 'posha', mercy: 'renshen',
    flask: 'jingang', dive: 'fanyun', elixir: 'yunyu', decoy: 'bishui', thunder: 'xingyu', palm: 'zijin',
    mirror: 'bishui', moon: 'heyue', earth: 'jinxiu', circle: 'jingang', roar: 'zhantian', light: 'changming',
    mend: 'tunxiang', lotus: 'wufang', void: 'yinyang', pudu: 'pudu', buddha: 'pudu', combo: 'dasheng',
    bombard: 'jiuchi', reflect: 'juanlian', guard: 'niuzhu'
  };
  function iconId(skill) {
    if (!skill) return '';
    if (IDS[skill.id]) return skill.id;
    return BY_KIND[skill.kind] || '';
  }
  function html(skill, cls) {
    var id = iconId(skill);
    if (!id) return '';
    var glyph = (skill.short || skill.name || '').trim().slice(0, 1);
    return '<span class="sk3d' + (cls ? ' ' + cls : '') + '">'
      + '<span class="sk3d-wall"></span>'
      + '<img class="sk3d-face" src="' + SKILL_ICON + id + '.webp" alt="" draggable="false"'
      + ' onerror="this.parentNode.classList.add(\'sk3d-fb-on\');this.remove()">'
      + '<b class="sk3d-fb">' + glyph + '</b>'
      + '<span class="sk3d-gloss"></span></span>';
  }
  XY.SkillIcon = { BASE: SKILL_ICON, IDS: IDS, BY_KIND: BY_KIND, iconId: iconId, html: html };
})();
