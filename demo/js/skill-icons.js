/* 技能 3D 图标注册表：每位英雄固定 3 技（本命 / 战技 / 绝技）共 12 枚图标（assets/skills/*.webp） */
(function () {
  var SKILL_ICON = 'assets/skills/';
  var theme = 'ink';
  var THEME_DIR = { ink: SKILL_ICON, dunhuang: 'assets/skills-dunhuang/', glaze: 'assets/skills-glaze/' };
  var IDS = [
    'chongxiao', 'dasheng', 'ganlu', 'hengsao', 'hushen', 'jiuchi',
    'jindou', 'juanlian', 'liusha', 'pudu', 'tianpeng', 'xingyu'
  ];
  /* 12 个在用 kind 的图标归类；休眠 kind 不归类（返回空串，由 portraits.js SVG 兜底） */
  var BY_KIND = {
    heal: 'ganlu', barrier: 'hushen', pudu: 'pudu',
    dash: 'jindou', rush: 'chongxiao', combo: 'dasheng',
    water: 'tianpeng', thunder: 'xingyu', bombard: 'jiuchi',
    taunt: 'liusha', circle: 'hengsao', reflect: 'juanlian'
  };
  var gx = function (t) { return XY.Glyph ? XY.Glyph.render(t) : t; };
  function iconId(skill) {
    if (!skill) return '';
    if (IDS.indexOf(skill.id) >= 0) return skill.id;
    return BY_KIND[skill.kind] || '';
  }
  function html(skill, cls) {
    var id = iconId(skill);
    if (!id) return '';
    var glyph = (skill.short || skill.name || '').trim().slice(0, 1);
    return '<span class="sk3d' + (cls ? ' ' + cls : '') + '">'
      + '<span class="sk3d-wall"></span>'
      + '<img class="sk3d-face" src="' + (THEME_DIR[theme] || SKILL_ICON) + id + '.webp" alt="" draggable="false"'
      + ' onerror="this.parentNode.classList.add(\'sk3d-fb-on\');this.remove()">'
      + '<b class="sk3d-fb">' + gx(glyph) + '</b>'
      + '<span class="sk3d-gloss"></span></span>';
  }
  function setTheme(t) {
    var valid = ['ink', 'dunhuang', 'glaze'];
    theme = valid.indexOf(t) >= 0 ? t : 'ink';
    if (typeof document !== 'undefined' && document.body) document.body.dataset.skillTheme = theme;
  }
  function getTheme() { return theme; }
  XY.SkillIcon = { BASE: SKILL_ICON, IDS: IDS, BY_KIND: BY_KIND, iconId: iconId, html: html, setTheme: setTheme, getTheme: getTheme };
})();
