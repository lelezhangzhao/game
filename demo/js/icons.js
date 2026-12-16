/* 3D 按钮图标（木雕青铜）：注册表 + 带汉字兜底的图标渲染 */
XY.Icon = (() => {
  const BASE = 'assets/icons/';
  const LIST = ['west', 'inn', 'trial', 'world', 'profile', 'sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex', 'map', 'bag', 'team'];
  const has = name => LIST.includes(name);
  function img(name, cls) {
    if (!has(name)) return '';
    return `<img class="ico3d-img${cls ? ' ' + cls : ''}" src="${BASE}${name}.webp" alt="" draggable="false" onerror="this.parentNode.classList.add('ico3d-fb-on');this.remove()">`;
  }
  function html(name, glyph, cls) {
    const c = 'ico3d' + (cls ? ' ' + cls : '') + (has(name) ? '' : ' ico3d-fb-on');
    return `<i class="${c}">${img(name)}<b class="ico3d-fb">${glyph || ''}</b></i>`;
  }
  return { BASE, LIST, has, img, html };
})();
