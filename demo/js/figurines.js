window.Figurines = (() => {
  const names = new Set([...XY.Cast3D.names, '说书人', '货郎']);
  const aliases = {
    boss: '寅将军', bone: '白骨夫人', 猪刚鬣: '猪八戒', 幌金绳: '金角大王',
    六健将: '六健将·赤', 三魔合击: '青狮', 折岳连环洞: '豹子精', 九曲盘桓洞: '黄狮精',
    玄英洞: '辟暑大王', 三犀合力: '辟寒大王', 无底船: '金顶大仙', 阿傩伽叶: '阿傩',
    无字真经: '伽叶', 九曲水阵: '水族妖兵·蟹', 水族妖兵: '水族妖兵·鲤', 经卷落水: '老鼋', 补经: '书中仙',
  };
  const cache = new Map();
  const outfits = new Map(XY.Fashion.collectibles().filter(it => XY.HEROES[it.hero]).map(it => [it.skin, it.id]));
  function url(key, skin) {
    if (outfits.has(skin)) return `assets/figurines/${outfits.get(skin)}.webp`;
    const name = aliases[key] || XY.HEROES[key]?.name || XY.BATTLE_FOES[key]?.name || key;
    return names.has(name) ? `assets/figurines/${name}.webp` : '';
  }
  function image(key, skin) {
    const src = url(key, skin);
    if (!src) return null;
    let img = cache.get(src);
    if (!img) {
      img = new Image();
      img.src = src;
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
    } else cache.delete(src);
    cache.set(src, img);
    return img.complete && img.naturalWidth ? img : null;
  }
  return { url, image };
})();
