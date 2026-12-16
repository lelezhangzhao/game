/* 时装与外观：程序化调色 + 配饰，零战力，只计风华值 */
XY.Fashion = (function () {
  const SLOTS = ['tang', 'wukong', 'bajie', 'sha'];
  const ITEMS = {
    /* 默认款（不占背包，永远拥有） */
    tang_jinlan:    { id: 'tang_jinlan', name: '锦襕袈裟', hero: 'tang', rarity: 'default', glamour: 0, skin: null },
    wukong_suozi:   { id: 'wukong_suozi', name: '锁子黄金甲', hero: 'wukong', rarity: 'default', glamour: 0, skin: null },
    bajie_tianpeng: { id: 'bajie_tianpeng', name: '天蓬元帅', hero: 'bajie', rarity: 'default', glamour: 0, skin: null },
    sha_juanlian:   { id: 'sha_juanlian', name: '卷帘大将', hero: 'sha', rarity: 'default', glamour: 0, skin: null },
    /* 可收集普通时装（8 套，寻宝 / 灵蕴兑换） */
    tang_changan:   { id: 'tang_changan', name: '长安游僧', hero: 'tang', rarity: '仙', glamour: 30, essence: 300,
      skin: { cloth: '#5f7486', accent: '#e3dcc6', accessory: ['beads'] } },
    tang_jinchan:   { id: 'tang_jinchan', name: '金蝉子', hero: 'tang', rarity: '神', glamour: 80, essence: 500,
      skin: { cloth: '#d9a441', accent: '#fff0b8', skin: '#ffe6b8', accessory: ['halo', 'crown'] } },
    wukong_bimawen: { id: 'wukong_bimawen', name: '弼马温', hero: 'wukong', rarity: '仙', glamour: 30, essence: 300,
      skin: { cloth: '#3f7860', accent: '#e7c873', accessory: ['official'] } },
    wukong_dasheng: { id: 'wukong_dasheng', name: '齐天大圣', hero: 'wukong', rarity: '神', glamour: 80, essence: 500,
      skin: { cloth: '#b3261e', accent: '#ffd76a', accessory: ['cape', 'crown'] } },
    bajie_gaolaozhuang: { id: 'bajie_gaolaozhuang', name: '高老庄新郎', hero: 'bajie', rarity: '仙', glamour: 30, essence: 300,
      skin: { cloth: '#b8423a', accent: '#f6c85f', accessory: ['flowers'] } },
    bajie_jingtan:  { id: 'bajie_jingtan', name: '净坛使者', hero: 'bajie', rarity: '神', glamour: 80, essence: 500,
      skin: { cloth: '#7c5a2a', accent: '#ffe08a', accessory: ['halo'] } },
    sha_liusha:     { id: 'sha_liusha', name: '流沙客', hero: 'sha', rarity: '仙', glamour: 30, essence: 300,
      skin: { cloth: '#47606a', accent: '#c9ad7a', accessory: ['scarf'] } },
    sha_jinshen:    { id: 'sha_jinshen', name: '金身罗汉', hero: 'sha', rarity: '神', glamour: 80, essence: 500,
      skin: { cloth: '#a8862f', accent: '#ffe9a8', skin: '#f1cf7a', accessory: ['halo'] } },
    /* 坐骑 / 宠物皮肤（收集向） */
    mount_zhaoye:   { id: 'mount_zhaoye', name: '白龙马 · 照夜白', hero: 'mount', rarity: '神', glamour: 60, essence: 600,
      skin: { cloth: '#eef2f4', accent: '#8fd3ff', accessory: ['cloud'] } },
    pet_lianhua:    { id: 'pet_lianhua', name: '哪吒 · 莲花化身', hero: 'pet', rarity: '神', glamour: 60, essence: 600,
      skin: { cloth: '#e88a9d', accent: '#ffe0a8', accessory: ['lotus'] } }
  };
  const ORDER = Object.keys(ITEMS);
  const HERO_NAMES = { tang: '唐僧', wukong: '孙悟空', bajie: '猪八戒', sha: '沙悟净', mount: '坐骑', pet: '宠物' };

  function wardrobe(s) { return s.meta.wardrobe; }
  function item(id) { return ITEMS[id] || null; }
  function isDefault(id) { return !!(ITEMS[id] && ITEMS[id].rarity === 'default'); }
  function isOwned(s, id) {
    const it = ITEMS[id];
    if (!it) return false;
    return it.rarity === 'default' || wardrobe(s).owned.includes(id);
  }
  function defaultsOf(hero) { return ORDER.filter(id => ITEMS[id].hero === hero && ITEMS[id].rarity === 'default').map(id => ITEMS[id]); }
  function forHero(hero) {
    return defaultsOf(hero).concat(ORDER.filter(id => ITEMS[id].hero === hero && ITEMS[id].rarity !== 'default').map(id => ITEMS[id]));
  }
  function collectibles() { return ORDER.map(id => ITEMS[id]).filter(it => it.rarity !== 'default'); }
  function byRarity(rarity, heroOnly) {
    return collectibles().filter(it => it.rarity === rarity && (!heroOnly || SLOTS.includes(it.hero)));
  }
  function list() { return ORDER.map(id => ITEMS[id]); }

  function equippedItem(s, hero) {
    const w = wardrobe(s);
    const id = w.equipped[hero];
    if (id && ITEMS[id] && ITEMS[id].hero === hero && isOwned(s, id)) return ITEMS[id];
    const def = defaultsOf(hero)[0];
    return def || null;
  }
  function trialActive(s, now) {
    now = now == null ? Date.now() : now;
    const t = wardrobe(s).trial;
    if (!t || !ITEMS[t.id] || !(t.until > now)) return null;
    return ITEMS[t.id];
  }
  function skinFor(s, hero, now) {
    if (!s || !s.meta || !s.meta.wardrobe || !SLOTS.includes(hero)) return null;
    const eq = equippedItem(s, hero);
    if (eq && eq.skin) return eq.skin;
    const trial = trialActive(s, now);
    if (trial && trial.hero === hero) return trial.skin;
    return null;
  }
  function startTrial(s, id, now) {
    now = now == null ? Date.now() : now;
    const it = ITEMS[id];
    if (!it || !SLOTS.includes(it.hero)) return false;
    wardrobe(s).trial = { id, until: now + 3600e3 };
    return true;
  }

  function grant(s, id, defer) {
    const it = ITEMS[id];
    if (!it || it.rarity === 'default') return { ok: false };
    if (wardrobe(s).owned.includes(id)) return { ok: false, dup: true };
    wardrobe(s).owned.push(id);
    if (!defer) XY.State.save();
    return { ok: true, item: it };
  }
  function equip(s, id) {
    const it = ITEMS[id];
    if (!it) return { ok: false, msg: '未见此衣' };
    if (!isOwned(s, id)) return { ok: false, msg: '尚未获得该时装' };
    wardrobe(s).equipped[it.hero] = it.rarity === 'default' ? '' : id;
    XY.State.save();
    return { ok: true, item: it };
  }
  function equippedName(s, hero) {
    const eq = equippedItem(s, hero);
    return eq ? eq.name : '默认';
  }
  function glamour(s) {
    const w = wardrobe(s);
    let total = 0;
    w.owned.forEach(id => { if (ITEMS[id]) total += ITEMS[id].glamour || 0; });
    return total;
  }
  function ownedCount(s) {
    const w = wardrobe(s);
    return w.owned.filter(id => ITEMS[id]).length;
  }

  return {
    SLOTS, ITEMS, ORDER, HERO_NAMES,
    item, list, forHero, defaultsOf, collectibles, byRarity,
    isDefault, isOwned, equippedItem, equippedName, skinFor, trialActive, startTrial,
    grant, equip, glamour, ownedCount
  };
})();
