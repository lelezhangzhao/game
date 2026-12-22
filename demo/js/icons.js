/* 3D 按钮图标（木雕青铜）：注册表 + 带汉字兜底的图标渲染 */
XY.Icon = (() => {
  const BASE = 'assets/icons/';
  const LIST = ['west', 'inn', 'trial', 'world', 'profile', 'sign', 'offline', 'dungeon', 'gacha', 'wardrobe', 'codex', 'map', 'bag', 'team',
    'back', 'march', 'fight', 'retry', 'revive', 'sweep', 'claim', 'enhance', 'preset', 'compare', 'activity', 'exchange',
    'check', 'cancel', 'pause', 'speed', 'auto', 'arrow', 'wing', 'shell', 'cone', 'cloud', 'mail', 'sound', 'vibrate', 'diag', 'rank',
    'charm', 'nocharm', 'equip', 'fate', 'artifact', 'mount', 'pet', 'ult', 'next'];
  const GLYPHS = {
    west: '行', inn: '栈', trial: '历', world: '象', profile: '我', sign: '签', offline: '土', dungeon: '书',
    gacha: '宝', wardrobe: '衣', codex: '鉴', map: '图', bag: '装', team: '队',
    back: '返', march: '征', fight: '战', retry: '再', revive: '活', sweep: '扫', claim: '领', enhance: '强',
    preset: '套', compare: '比', activity: '勤', exchange: '兑', check: '确', cancel: '消', pause: '停', speed: '速',
    auto: '控', arrow: '锋', wing: '雁', shell: '龟', cone: '锥', cloud: '云', mail: '邮', sound: '音', vibrate: '振',
    diag: '诊', rank: '榜', charm: '符', nocharm: '空', equip: '选', fate: '命', artifact: '宝', mount: '骑', pet: '宠',
    ult: '绝', next: '进'
  };
  const has = name => LIST.includes(name);
  const gx = t => (XY.Glyph ? XY.Glyph.render(t) : t);
  function img(name, cls) {
    if (!has(name)) return '';
    return `<img class="ico3d-img${cls ? ' ' + cls : ''}" src="${BASE}${name}.webp" alt="" draggable="false" onerror="this.parentNode.classList.add('ico3d-fb-on');this.remove()">`;
  }
  function html(name, glyph, cls) {
    const c = 'ico3d' + (cls ? ' ' + cls : '') + (has(name) ? '' : ' ico3d-fb-on');
    return `<i class="${c}">${img(name)}<b class="ico3d-fb">${gx(glyph || GLYPHS[name] || '')}</b></i>`;
  }
  return { BASE, LIST, GLYPHS, has, img, html };
})();
