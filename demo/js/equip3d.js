/* 套装图鉴 · B 低多边形 3D 参数化引擎（window.XY.Equip3D，ta-agent 归属）。
   风格锚 = strategy.md#44「B 低多边形」：3 头身骨架、MeshLambertMaterial{flatShading,vertexColors}
   硬边切面、共享 OUTLINE_MAT(MeshBasic BackSide) 深褐描边、程序化 CanvasTexture 背景，无外部贴图。
   移植 V4-B 提案引擎为「参数化 + 面板嵌入」形态；与战场 3D 模块零引用、独立 canvas 类名 eq3d-canvas、独立开关。
   确定性：全模块无随机数，时钟 performance.now()/1000，render(t) 注入固定 t；hash/fnv 伪随机替代随机。
   node 可测：无 THREE 时顶层 early-return 假实现，但 enabled()=false 且 fallbackHTML/setInfo/buildSet/sets 纯数据函数仍可用。 */
XY.Equip3D = (function () {
  'use strict';
  var T = (typeof window !== 'undefined') ? window.THREE : null;

  // ---------- 确定性伪随机（禁用任何随机源；hash 系列可复现） ----------
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); }
  function hash2(a, b) { return hash(a * 13.37 + b * 7.13 + 0.5); }
  function fnv1a(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------- 契约常量：BASE / SET_ART / PIECE_KEYS（03-design-notes §一逐字注入） ----------
  var BASE = {
    outline: '#3a2622', paper: '#f7f0de', sky: '#d8ece6',
    mtn1: '#1f9e8d', mtn2: '#3cc4ae', mtn3: '#145f5c'
  };
  var PIECE_KEYS = ['crown', 'armor', 'boots', 'blade', 'necklace', 'ring'];

  // ---------- 段数常量表（03 §五 · §5.4；旋转/环体段数集中，调用点一律引用 SEG.<key>，禁裸字面量） ----------
  // kind: piece=角色/穿戴件体（受 §5.1 剪影判据，闭区间 [5,8]）；bg=背景/贴地装饰面片；fx=特效细环；path=沿路径细分轴。
  // 收段（#1~#8）：crownBand/crownRimUp/crownRimDn/armorCollar/armorBelt/armorMirror/pendantDisc/ringBandTube/ringBand。
  // 豁免（#9~#17，§5.2 三条硬前置）：bgGround/bgSun/bgMtn/cordPath/fxRing2a/fxRing2b/fxHaloTube/fxHalo/fxHaloInner/groundRing。
  // 注：groundRing(RingGeometry 32) 归 bg —— §5.2 其上限 32 与 SEG_CAP.bg 对齐（fx 上限 28 会误判超限）。
  var SEG = {
    crownBand: 8, crownRimUp: 8, crownRimDn: 8, armorCollar: 8, armorBelt: 8, armorMirror: 8,
    pendantDisc: 8, ringBandTube: 5, ringBand: 8,
    bgGround: 24, bgSun: 16, bgMtn: 12, groundRing: 32,
    cordPath: 20,
    fxRing2a: 24, fxRing2b: 24, fxHaloTube: 6, fxHalo: 28, fxHaloInner: 24
  };
  var SEG_KIND = {
    crownBand: 'piece', crownRimUp: 'piece', crownRimDn: 'piece', armorCollar: 'piece', armorBelt: 'piece', armorMirror: 'piece',
    pendantDisc: 'piece', ringBandTube: 'piece', ringBand: 'piece',
    bgGround: 'bg', bgSun: 'bg', bgMtn: 'bg', groundRing: 'bg',
    cordPath: 'path',
    fxRing2a: 'fx', fxRing2b: 'fx', fxHaloTube: 'fx', fxHalo: 'fx', fxHaloInner: 'fx'
  };
  var SEG_CAP = { piece: 8, bg: 32, fx: 28, path: 24 };

  // 九卷色板（7 键 / 套）、母题、六件名、三层特效文案 —— 全部为将被 UI 渲染的串，禁改动。
  var SET_ART = {
    qujing: {
      palette: { primary: '#bca42f', deep: '#8e7c1f', bright: '#ddce4b', metal: '#f0b13a', gem: '#4fc3a8', accent: '#86c65a', emissive: '#faecbd' },
      motif: '旧袈裟 · 金线格纹 · 步步生莲',
      pieces: ['毗卢帽', '锦襕袈裟', '藕丝步云履', '九齿钉耙', '骷髅念珠', '定风环'],
      fx: {
        t2: '足下莲环：六瓣莲纹成环，细金线回旋一周。',
        t4: '顶上宝盖 · 甲前珠链：两片宝盖往复开合，甲前珠链八枚明灭。',
        t6: '金身莲台 · 背光圆轮：八瓣莲台升起，背光圆轮旋转，十八枚金莲瓣绕身飞旋。'
      }
    },
    huoyun: {
      palette: { primary: '#dd3a22', deep: '#b0261a', bright: '#f2603a', metal: '#f0b13a', gem: '#f43a3c', accent: '#2ec9b2', emissive: '#ffdc6b' },
      motif: '丹红贴金 · 云火连环 · 三昧真火',
      pieces: ['赤金云纹冠', '丹红贴金甲', '赤火云头靴', '赤火流云刀', '火云珠链', '赤玉云纹戒'],
      fx: {
        t2: '足下火环：六片青云绕足，三点火光明灭，金色细环回旋。',
        t4: '甲上火纹 · 背后华羽：甲上火纹起伏，背后四片金白华羽开合。',
        t6: '火云光环 · 足下阵纹：背光云火轮旋转，八瓣赤金阵纹展开，二十四枚金火星绕身飞升。'
      }
    },
    heishui: {
      palette: { primary: '#1f81a8', deep: '#135b77', bright: '#229fe2', metal: '#b9c7cf', gem: '#2ec9b2', accent: '#f0b13a', emissive: '#baeefc' },
      motif: '黑水寒流 · 银鳞成片 · 一线清光',
      pieces: ['鼍龙冠', '黄罗袍', '踏云履', '三清铃', '冰蚕丝', '金刚圈'],
      fx: {
        t2: '足下波环：六道水纹回旋成环，八枚水珠贴环游走。',
        t4: '甲上浪纹 · 背后鳞光：甲上水纹明灭，背后两片银鳞半环展开。',
        t6: '青波光轮 · 潮生阵纹：背光青环旋转，八瓣水阵纹展开，二十四点水花绕身飞旋。'
      }
    },
    nver: {
      palette: { primary: '#d84fa6', deep: '#c5268b', bright: '#ea7bba', metal: '#dcae72', gem: '#2ec9b2', accent: '#f0b13a', emissive: '#fbbbe8' },
      motif: '西梁镜台 · 红花罗裳 · 子母河水',
      pieces: ['凤翅金冠', '鲛绡纱衣', '踏波靴', '如意钩', '照心锁', '同心结'],
      fx: {
        t2: '足下花环：六瓣红花贴地展开，红色细线回旋一周。',
        t4: '甲上珠链 · 背后罗扇：甲前珠链八枚往复，背后两片轻纱罗扇开合。',
        t6: '同心宝镜 · 花影阵纹：背光圆镜旋转，八瓣花形阵纹展开，二十四点红光绕身飞旋。'
      }
    },
    pansi: {
      palette: { primary: '#a46ed4', deep: '#873acb', bright: '#c798e7', metal: '#cfd6da', gem: '#2ec9b2', accent: '#f0b13a', emissive: '#d9bff8' },
      motif: '盘丝洞府 · 银丝万条 · 紫雾缠身',
      pieces: ['蛛丝冠', '百眼袍', '千足靴', '巡山令', '狮王牙', '象王环'],
      fx: {
        t2: '足下丝环：六根银丝绕成一环，露珠八枚滚动。',
        t4: '甲上丝纹 · 背后八足：甲上银丝明灭，背后四片细丝半轮展开。',
        t6: '千眼华轮 · 蛛丝阵纹：背光紫轮旋转，八瓣丝纹阵展开，二十四枚银光点绕身飞旋。'
      }
    },
    miefa: {
      palette: { primary: '#444e79', deep: '#2b3454', bright: '#505caa', metal: '#6f7b8c', gem: '#c8434f', accent: '#2ec9b2', emissive: '#c8d2ef' },
      motif: '灭法夜行 · 隐色无形 · 一线刀光',
      pieces: ['鹿角冠', '国丈袍', '无底靴', '夜行刀', '隐形珠', '铁背环'],
      fx: {
        t2: '足下刀环：六道银线贴地回旋，寒星八枚环绕。',
        t4: '甲上寒纹 · 背后隐纱：甲上银纹流动，背后两片玄色纱影开合。',
        t6: '夜行光环 · 分影阵纹：背光玄环旋转，八瓣刀形阵纹展开，二十四道银白光绕身回旋。'
      }
    },
    jinping: {
      palette: { primary: '#b9c7cf', deep: '#91abba', bright: '#dbe4eb', metal: '#dbe4e8', gem: '#2ec9b2', accent: '#f0b13a', emissive: '#cbe2eb' },
      motif: '金平元夜 · 九灯银火 · 冰华照衣',
      pieces: ['狮头冠', '盘桓甲', '辟寒履', '辟暑刀', '辟尘珠', '犀角环'],
      fx: {
        t2: '足下光环：六道银线回旋成环，玉珠八枚绕环轻转。',
        t4: '甲上银纹 · 背后犀光：甲上银纹流动，背后两片月白纱影展开。',
        t6: '元夜灯轮 · 冰华阵纹：背光银轮旋转，八瓣灯形阵纹展开，二十四点金灯绕身高低起伏。'
      }
    },
    lingshan: {
      palette: { primary: '#f2cd69', deep: '#f2bd2c', bright: '#fbe89d', metal: '#e8b64c', gem: '#c58cf0', accent: '#2ec9b2', emissive: '#fce6ba' },
      motif: '雷音佛土 · 紫金身光 · 贝叶真经',
      pieces: ['冤魂冠', '地涌衣', '凌云履', '金顶杵', '贝叶璎珞', '无字环'],
      fx: {
        t2: '足下金环：六瓣金纹回旋，细金线绕成一环。',
        t4: '甲上璎珞 · 背后宝盖：甲前璎珞八枚往复，背后两片金纹宝盖开合。',
        t6: '雷音光轮 · 千灯阵纹：背光金轮旋转，八瓣宝装阵纹展开，二十四点灯光绕身飞旋。'
      }
    },
    guizhen: {
      palette: { primary: '#2f9d6a', deep: '#1e714a', bright: '#39d094', metal: '#b98a3c', gem: '#f4e3a1', accent: '#1f9e8d', emissive: '#bff8d9' },
      motif: '通天河底 · 老鼋青背 · 真经归土',
      pieces: ['归真冠', '归真衣', '踏浪靴', '定水杖', '鼋甲链', '护经环'],
      fx: {
        t2: '足下波纹：六道青纹回旋成环，水珠八枚贴环游走。',
        t4: '甲上鳞纹 · 背后鼋影：甲上金纹流动，背后两片青色鳞影展开。',
        t6: '无相光环 · 真经阵纹：背光白轮旋转，八瓣水纹阵展开，二十四点青光绕身飞旋。'
      }
    }
  };

  // ---------- AC-2 数值口径（内置一份，与 bag.js:2/7/164 逐字相同） ----------
  var UNITS = { hp: 120, def: 14, atk: 24, magic: 18, spd: 2, crit: 2, heal: 8 };
  var LABELS = { hp: '生命', def: '防御', atk: '物攻', magic: '法攻', crit: '暴击', critDmg: '暴伤', spd: '攻速', heal: '治疗' };
  var PCT = ['crit', 'critDmg', 'spd', 'heal'];
  function num(n) { return Math.round(n * 10) / 10; }
  function fmt(k, n) { return (n > 0 ? '+' : '') + num(n) + (PCT.indexOf(k) >= 0 ? '%' : ''); }
  function liveUnits() {
    try {
      if (typeof XY !== 'undefined' && XY.State && XY.State.units) return XY.State.units;
    } catch (_) {}
    return UNITS;
  }

  // 六件 → 背包槽位（head/body/shoe/weapon/neck/ring）
  var SLOT_MAP = { crown: 'head', armor: 'body', boots: 'shoe', blade: 'weapon', necklace: 'neck', ring: 'ring' };
  // 件名兜底槽位字（03 §3.2，非渲染的注册外派生件用）
  var SLOT_CHAR = { crown: '冠', armor: '甲', boots: '靴', blade: '刀', necklace: '链', ring: '戒' };

  // ---------- 派生兜底：色板 / 件名 / 特效（03 §三，确定性、顺序无关） ----------
  var BASE_HSL = [[50, 60, 46], [8, 73, 50], [197, 69, 39], [322, 64, 58], [272, 54, 63], [229, 28, 37], [202, 19, 77], [44, 84, 68], [152, 54, 40]];
  function collideAny(hue, S, L) {
    for (var i = 0; i < BASE_HSL.length; i++) {
      var d = Math.abs(hue - BASE_HSL[i][0]); d = Math.min(d, 360 - d);
      if (d < 40 && Math.abs(S - BASE_HSL[i][1]) < 12 && Math.abs(L - BASE_HSL[i][2]) < 16) return true;
    }
    return false;
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, r, g, b;
    if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; } else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    function f(v) { var n = Math.round((v + m) * 255); return ('0' + n.toString(16)).slice(-2); }
    return '#' + f(r) + f(g) + f(b);
  }
  function derivePalette(id) {
    var hue0 = fnv1a(id) % 360, nL = (fnv1a(id) >>> 8) % 3, L = 42 + 8 * nL, S = 54, hue = hue0;
    for (var k = 0; k <= 12; k++) { hue = (hue0 + 37 * k) % 360; if (!collideAny(hue, S, L)) break; }
    return {
      primary: hslToHex(hue, S, L),
      deep: hslToHex(hue, S + 4, L - 12),
      bright: hslToHex(hue + 4, S + 8, L + 12),
      metal: '#cfd6da', gem: '#2ec9b2', accent: '#f0b13a',
      emissive: hslToHex(hue - 4, Math.min(S + 26, 92), 86)
    };
  }
  function derivePieces(id, name) {
    var base = name || id; var out = [];
    for (var i = 0; i < PIECE_KEYS.length; i++) out.push(base + SLOT_CHAR[PIECE_KEYS[i]]);
    return out;
  }
  var FX_FALLBACK = {
    t2: '脚下光环：细线回旋一周，六点绕环轻转。',
    t4: '甲上灵光：甲上纹理明灭，背后两片半环展开。',
    t6: '背后华轮：背光轮旋转，足下八瓣阵纹展开，二十四枚光点绕身飞旋。'
  };

  // ---------- buildSet：纯数据 def→结构体（不触 GL，node 侧可用） ----------
  var _built = new Map();
  var _registered = [];
  function pieceColor(key, pal) {
    if (key === 'crown') return pal.metal;
    if (key === 'armor') return pal.primary;
    if (key === 'boots') return pal.deep;
    if (key === 'blade') return pal.bright;
    if (key === 'necklace') return pal.metal;
    return pal.metal; // ring
  }
  function buildSet(def) {
    if (!def || !def.id) return null;
    if (_built.has(def.id)) return _built.get(def.id);
    var art = SET_ART[def.id];
    var palette = def.palette || (art && art.palette) || derivePalette(def.id);
    var names = (art && art.pieces) || derivePieces(def.id, def.name);
    var motif = (art && art.motif) || ((def.name || def.id) + '套 · 低多边形外观');
    var fx = (art && art.fx) || { t2: FX_FALLBACK.t2, t4: FX_FALLBACK.t4, t6: FX_FALLBACK.t6 };
    var slot = def.slot && SLOT_MAP[def.slot] ? def.slot : null;
    var primary = slot || 'armor';
    var pieces = [];
    for (var i = 0; i < PIECE_KEYS.length; i++) {
      var key = PIECE_KEYS[i];
      pieces.push({ key: key, name: names[i], slot: SLOT_MAP[key], color: pieceColor(key, palette) });
    }
    var s = {
      id: def.id, name: def.name || def.id, stats: (def.stats || []).slice(),
      motif: motif, palette: palette, slot: def.slot || null, primary: primary,
      pieces: pieces, fx: { t2: fx.t2, t4: fx.t4, t6: fx.t6 }
    };
    _built.set(def.id, s);
    return s;
  }
  function sets() { return _registered.slice(); }
  function getDef(id) {
    if (_built.has(id)) return _built.get(id);
    return null;
  }
  function setInfo(setId) {
    var s = getDef(setId);
    if (!s) {
      var list = (typeof XY !== 'undefined' && XY.SETS) ? XY.SETS : [];
      for (var j = 0; j < list.length; j++) { if (list[j].id === setId) { s = buildSet(list[j]); break; } }
    }
    if (!s) return { id: setId, name: '', rows: [] };
    var U = liveUnits(), rows = [];
    for (var i = 0; i < s.stats.length; i++) {
      var k = s.stats[i], n = 2 * (i + 1), v = (U[k] || 0) * n;
      rows.push({ statKey: k, label: LABELS[k] || k, text: n + '件' + (LABELS[k] || k) + fmt(k, v), n: n, value: v });
    }
    return { id: s.id, name: s.name, rows: rows };
  }
  function PIECE_SLOTS() { return { crown: 'head', armor: 'body', boots: 'shoe', blade: 'weapon', necklace: 'neck', ring: 'ring' }; }

  // fallbackHTML：六槽 XY.EquipIcon.html + 件名 + 数值（无 canvas，纯字符串，node 可测）
  function fallbackHTML(setId) {
    var s = getDef(setId);
    if (!s) {
      var list = (typeof XY !== 'undefined' && XY.SETS) ? XY.SETS : [];
      for (var j = 0; j < list.length; j++) { if (list[j].id === setId) { s = buildSet(list[j]); break; } }
    }
    if (!s) return '';
    var info = setInfo(setId);
    var iconFn = (typeof XY !== 'undefined' && XY.EquipIcon && XY.EquipIcon.html) ? XY.EquipIcon.html : null;
    var cells = '';
    for (var i = 0; i < s.pieces.length; i++) {
      var pc = s.pieces[i];
      var svg = iconFn ? (iconFn(pc.slot) || '') : '';
      cells += '<div class="eq3d-fb-cell" data-slot="' + pc.slot + '">' + svg +
        '<span class="eq3d-fb-nm">' + pc.name + '</span></div>';
    }
    var stats = '';
    for (var r = 0; r < info.rows.length; r++) {
      stats += '<span class="eq3d-fb-stat">' + info.rows[r].text + '</span>';
    }
    return '<div class="eq3d-fallback" data-eq3d="fallback">' +
      '<div class="eq3d-fb-title">' + s.name + '</div>' +
      '<div class="eq3d-fb-grid">' + cells + '</div>' +
      '<div class="eq3d-fb-stats">' + stats + '</div></div>';
  }

  // ---------- 纯数据注册（9 卷；SLOT_SETS/SCHOOLS 不预注册仅供派生） ----------
  try {
    if (typeof XY !== 'undefined' && XY.SETS && XY.SETS.forEach) {
      XY.SETS.forEach(function (def) { var s = buildSet(def); if (s && _registered.indexOf(s.id) < 0) _registered.push(s.id); });
    }
  } catch (_) {}

  function _noop() {}

  // ---------- node / 无 THREE：early-return 假实现（保留纯数据函数） ----------
  if (!T) {
    return {
      enabled: function () { return false; },
      setEnabled: _noop,
      ready: function () { return false; },
      mount: function () { return false; },
      unmount: _noop, stop: _noop, resize: _noop,
      setSet: function () { return false; }, setView: _noop, setTier: _noop, setFocus: _noop, setOrbit: _noop,
      render: _noop,
      info: function () { return { setId: null, name: '', view: 'gear', tier: 6, focus: 'all', enabled: false, ready: false, tris: 0, meshes: 0, downgraded: false, gearTris: 0, gearOver: false }; },
      stats: function () { return { tris: 0, meshes: 0, calls: 0 }; },
      buildSet: buildSet, sets: sets, setInfo: setInfo, fallbackHTML: fallbackHTML, PIECE_SLOTS: PIECE_SLOTS,
      BASE: BASE, SET_ART: SET_ART, PIECE_KEYS: PIECE_KEYS, SEG: SEG, SEG_KIND: SEG_KIND, SEG_CAP: SEG_CAP
    };
  }

  // =======================================================================
  //  GL 引擎（Three.js 在线时）——见后续片段
  // =======================================================================

  // ---------- 模块级常驻（renderer/scene 单次创建，绝不每次 mount 新建） ----------
  var _renderer = null, _scene = null, _camera = null, _canvas = null, _host = null;
  var _ready = false, _mounted = false, _active = false, _raf = 0;
  var _outlineMat = null;
  var _mat = new Map(), _geo = new Map(), _tex = new Map();
  var _backdrop = null, _hero = null, _lightsReady = false;
  var _curSetId = null, _view = 'gear', _tier = 6, _focus = 'all';
  var _orbit = { yaw: 0, pitch: 0, zoom: 1 };
  var _camState = { yaw: 0, pitch: 0.1, dist: 10, target: null };
  var _gearGroup = null, _wearGroup = null;
  var _downgraded = false, _level = 0, _tris = 0, _meshes = 0, _calls = 0;
  var _gearTris = 0, _gearOver = false;
  var _ctxLost = false, _renderFails = 0, _ctxLostWarned = false, _onCtxLost = null, _onCtxRestored = null;
  var _fxParts = null, _enableOverride = null;

  // tris 预算常量（03 §四.4；hero + 6×件 + fx + sparks + 背景 ≤ 30000）
  var BUDGET = { hero: 3500, piece: 2500, fx: 6000, sparks: 200, bg: 1500, wear: 30000, gear: 18000, NS: 24 };

  // ---------- 探活 / 开关（独立开关，不与战场模块共享） ----------
  function hasT() { return !!T; }
  var _probed = null;
  function probeGL() {
    if (_probed) return _probed;
    var res = { webgl2: false, software: false, renderer: '' };
    try {
      var c = document.createElement('canvas'), gl = c.getContext('webgl2');
      if (gl) {
        res.webgl2 = true;
        var ext = gl.getExtension('WEBGL_debug_renderer_info');
        res.renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || ''));
        res.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(res.renderer);
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (_) {}
    _probed = res; return res;
  }
  function urlParam() {
    try { return new URLSearchParams(window.location.search).get('equip3d'); } catch (_) { return null; }
  }
  function enabled() {
    if (_enableOverride === true) return true;
    if (_enableOverride === false) return false;
    if (!hasT()) return false;
    var p = urlParam();
    if (p === '0') return false;
    if (p === '1') return probeGL().webgl2;
    var w = (typeof window !== 'undefined') ? window.__xyEquip3d : undefined;
    if (w === true) return probeGL().webgl2;
    if (w === false) return false;
    var g = probeGL();
    if (!g.webgl2 || g.software) return false;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return false;
    return true;
  }
  function setEnabled(on) { _enableOverride = (on === true || on === false) ? on : null; }

  // ---------- 几何缓存（palette 无关，切套复用；facet 烘焙亮度顶点色） ----------
  function G(key, make) { var g = _geo.get(key); if (!g) { g = make(); _geo.set(key, g); } return g; }
  function facet(baseKey, make, amt, seed) {
    var key = baseKey + '#f' + amt + '#' + seed;
    var g = _geo.get(key); if (g) return g;
    var base = make(); if (base.index) base = base.toNonIndexed();
    var pos = base.attributes.position, col = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i += 3) {
      var cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      var cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      var cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      var h = hash2(seed + i * 0.37, cx * 9.1 + cy * 13.3 + cz * 11.7);
      var t = 1 + (h * 2 - 1) * amt;
      for (var k = 0; k < 3; k++) { col[(i + k) * 3] = t; col[(i + k) * 3 + 1] = t; col[(i + k) * 3 + 2] = t; }
    }
    base.setAttribute('color', new T.BufferAttribute(col, 3));
    base.computeVertexNormals();
    _geo.set(key, base); return base;
  }
  function gCyl(rt, rb, h, seg, amt, seed) { return facet('cy:' + rt + ':' + rb + ':' + h + ':' + seg, function () { return new T.CylinderGeometry(rt, rb, h, seg, 1); }, amt, seed); }
  function gCone(r, h, seg, amt, seed) { return facet('cn:' + r + ':' + h + ':' + seg, function () { return new T.ConeGeometry(r, h, seg); }, amt, seed); }
  function gIco(r, d, amt, seed) { return facet('ic:' + r + ':' + d, function () { return new T.IcosahedronGeometry(r, d); }, amt, seed); }
  function gOcta(r, amt, seed) { return facet('oc:' + r, function () { return new T.OctahedronGeometry(r, 0); }, amt, seed); }
  function gBox(w, h, d, amt, seed) { return facet('bx:' + w + ':' + h + ':' + d, function () { return new T.BoxGeometry(w, h, d); }, amt, seed); }
  function gTorus(r, tube, rs, ts, amt, seed) { return facet('to:' + r + ':' + tube + ':' + rs + ':' + ts, function () { return new T.TorusGeometry(r, tube, rs, ts); }, amt, seed); }
  function gLathe(ri, ro, h, seg, amt, seed) {
    return facet('la:' + ri + ':' + ro + ':' + h + ':' + seg, function () {
      var p = [new T.Vector2(ri, -h / 2), new T.Vector2(ro, -h / 2), new T.Vector2(ro * 1.015, 0), new T.Vector2(ro, h / 2), new T.Vector2(ri, h / 2), new T.Vector2(ri, -h / 2)];
      return new T.LatheGeometry(p, seg);
    }, amt, seed);
  }
  function gSphere(r, ws, hs, phi, theta, amt, seed) { return facet('sp:' + r + ':' + ws + ':' + hs + ':' + phi + ':' + theta, function () { return new T.SphereGeometry(r, ws, hs, 0, phi, 0, theta); }, amt, seed); }
  function gPlane(w, h) { return G('pl:' + w + ':' + h, function () { return new T.PlaneGeometry(w, h); }); }
  function gExtrude(key, shape, depth, bevel, curve) {
    return G('ex:' + key + ':' + depth + ':' + bevel + ':' + curve, function () {
      var g = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 1, curveSegments: curve, steps: 1 });
      g.center(); return g;
    });
  }

  // ---------- 形状（确定性） ----------
  function flameShape(w, h) {
    var s = new T.Shape();
    var P = [[-0.5, 0], [-0.47, 0.22], [-0.355, 0.6], [-0.26, 0.28], [-0.13, 0.46], [-0.035, 0.96], [0.035, 0.96], [0.13, 0.46], [0.26, 0.28], [0.355, 0.6], [0.47, 0.22], [0.5, 0]];
    s.moveTo(P[0][0] * w, P[0][1] * h);
    for (var i = 1; i < P.length; i++) {
      var p = P[i], q = P[i - 1];
      var cx = (p[0] + q[0]) * 0.5 * w, cy = (p[1] + q[1]) * 0.5 * h;
      s.quadraticCurveTo(cx, cy, p[0] * w, p[1] * h);
    }
    s.closePath(); return s;
  }
  function cloudShape(w, h) {
    var s = new T.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(-0.26 * w, 0.04 * h, -0.5 * w, 0.22 * h);
    s.quadraticCurveTo(-0.92 * w, 0.38 * h, -0.88 * w, 0.66 * h);
    s.quadraticCurveTo(-0.84 * w, 0.94 * h, -0.54 * w, 0.9 * h);
    s.quadraticCurveTo(-0.4 * w, 0.88 * h, -0.33 * w, 0.78 * h);
    s.quadraticCurveTo(-0.26 * w, 1.02 * h, 0, 1.04 * h);
    s.quadraticCurveTo(0.26 * w, 1.02 * h, 0.33 * w, 0.78 * h);
    s.quadraticCurveTo(0.4 * w, 0.88 * h, 0.54 * w, 0.9 * h);
    s.quadraticCurveTo(0.84 * w, 0.94 * h, 0.88 * w, 0.66 * h);
    s.quadraticCurveTo(0.92 * w, 0.38 * h, 0.5 * w, 0.22 * h);
    s.quadraticCurveTo(0.26 * w, 0.04 * h, 0, 0);
    return s;
  }

  // ---------- 材质（palette 相关，按颜色缓存共享） ----------
  function lam(color, o) {
    o = o || {};
    var key = color + '|L|' + (o.em || 0) + '|' + (o.op != null ? o.op : 1) + '|' + (o.trans ? 1 : 0) + '|' + (o.side || 0);
    var m = _mat.get(key); if (m) return m;
    m = new T.MeshLambertMaterial({ color: color, flatShading: true, vertexColors: true, emissive: o.em || 0x000000, emissiveIntensity: (o.ei != null ? o.ei : (o.em ? 0.42 : 0)), transparent: !!o.trans, opacity: (o.op != null ? o.op : 1), side: o.side || T.FrontSide });
    _mat.set(key, m); return m;
  }
  function bas(color, o) {
    o = o || {};
    var key = color + '|B|' + (o.op != null ? o.op : 1) + '|' + (o.trans ? 1 : 0) + '|' + (o.side || 0) + '|' + (o.map ? '1' : '0') + '|' + (o.dw === false ? 0 : 1);
    var m = _mat.get(key); if (m) return m;
    m = new T.MeshBasicMaterial({ color: color, transparent: !!o.trans, opacity: (o.op != null ? o.op : 1), side: o.side || T.FrontSide, depthWrite: o.dw !== false, map: o.map || null });
    _mat.set(key, m); return m;
  }
  function mk(geo, material, opts) {
    opts = opts || {};
    var m = new T.Mesh(geo, material);
    if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    if (opts.scale != null) { if (typeof opts.scale === 'number') m.scale.setScalar(opts.scale); else m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]); }
    if (opts.o && opts.outline !== false) { var out = new T.Mesh(geo, _outlineMat); out.scale.setScalar(opts.o); out.userData.outline = true; m.add(out); }
    return m;
  }

  // ---------- 场景 / 相机 / 灯光（单次） ----------
  function initCore() {
    if (_scene) return;
    _scene = new T.Scene();
    _camera = new T.PerspectiveCamera(34, 1, 0.1, 120);
    _camState.target = new T.Vector3(0, 1.2, 0);
    _outlineMat = new T.MeshBasicMaterial({ color: BASE.outline, side: T.BackSide });
    var hemi = new T.HemisphereLight(0xfff8e8, 0xfbeedd, 1.6); _scene.add(hemi);
    var key = new T.DirectionalLight(0xfff2d8, 1.9); key.position.set(-3.2, 6.5, 5.2); _scene.add(key);
    var fill = new T.DirectionalLight(0xcfe8ff, 0.8); fill.position.set(4.5, 2.2, 3.6); _scene.add(fill);
    var rim = new T.DirectionalLight(0xffe0b0, 1.0); rim.position.set(1.2, 4.0, -6.0); _scene.add(rim);
    var low = new T.DirectionalLight(0xfff2e2, 0.26); low.position.set(0.6, -2.4, 5.4); _scene.add(low);
    _lightsReady = true;
  }

  // ---------- 程序化背景（暖纸 + 淡青天空 + 低多边形远山与云，常驻单次） ----------
  function bgTex() {
    var t = _tex.get('bg'); if (t) return t;
    var c = document.createElement('canvas'); c.width = 32; c.height = 512;
    var x = c.getContext('2d'); var gr = x.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0.0, BASE.sky); gr.addColorStop(0.32, '#e6f0e6'); gr.addColorStop(0.56, BASE.paper); gr.addColorStop(1.0, '#eadcc0');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 512);
    t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; _tex.set('bg', t); return t;
  }
  function buildBackdrop() {
    if (_backdrop) return _backdrop;
    initCore();
    _scene.background = bgTex();
    var g = new T.Group();
    var GC = { paper: '#f2e7cf', ring: 'rgba(170,150,110,0.20)' };
    var gc = document.createElement('canvas'); gc.width = gc.height = 256;
    var gx = gc.getContext('2d'); gx.fillStyle = GC.paper; gx.fillRect(0, 0, 256, 256);
    var rg = gx.createRadialGradient(128, 128, 16, 128, 128, 128);
    rg.addColorStop(0, 'rgba(255,249,235,0.95)'); rg.addColorStop(0.6, 'rgba(246,236,213,0.5)'); rg.addColorStop(1, 'rgba(226,209,178,0.5)');
    gx.fillStyle = rg; gx.beginPath(); gx.arc(128, 128, 128, 0, TAU); gx.fill();
    var gTex = new T.CanvasTexture(gc); gTex.colorSpace = T.SRGBColorSpace; _tex.set('ground', gTex);
    var ground = new T.Mesh(G('groundPlane', function () { return new T.CircleGeometry(17, SEG.bgGround); }), bas('#ffffff', { map: gTex }));
    ground.rotation.x = -Math.PI / 2; g.add(ground);
    function range(width, height, seed, col, z, yb) {
      var sh = new T.Shape(), N = SEG.bgMtn; sh.moveTo(-width / 2, 0);
      for (var i = 0; i <= N; i++) { var px = -width / 2 + (i / N) * width; var peak = (i % 2 === 0) ? height * (0.45 + 0.55 * hash(seed + i * 1.7)) : height * (0.1 + 0.16 * hash(seed + i * 2.3)); sh.lineTo(px, peak); }
      sh.lineTo(width / 2, 0); sh.closePath();
      var geo = G('mtn:' + width + ':' + seed, function () { return new T.ShapeGeometry(sh); });
      var mesh = new T.Mesh(geo, bas(col, { trans: true, op: 0.9 })); mesh.position.set(0, yb, z); return mesh;
    }
    g.add(range(46, 3.4, 11, BASE.mtn2, -16, 0.02));
    g.add(range(38, 2.3, 29, BASE.mtn1, -13, 0.02));
    g.add(range(30, 1.4, 47, BASE.mtn3, -10, 0.02));
    var clouds = [];
    var cDefs = [[-7.2, 5.4, -9, 1.3, 0], [-2.0, 6.3, -11, 1.0, 1], [4.4, 5.7, -10, 1.4, 0], [8.6, 6.2, -12, 1.1, 1], [-4.6, 4.9, -7, 0.72, 1], [6.4, 4.6, -6.5, 0.66, 0]];
    var cA = '#fffbf1', cB = '#f4fbf8';
    cDefs.forEach(function (d, i) {
      var cg = new T.Group(); var cm = bas(i % 2 ? cB : cA);
      var puffs = [[0, 0, 0, 0.5], [0.46, -0.05, 0.02, 0.34], [-0.44, -0.06, 0, 0.32]];
      puffs.forEach(function (p, k) { var ic = mk(gIco(p[3], 0, 0.04, 500 + i * 3 + k), cm, { pos: [p[0], p[1], p[2]], scale: [1.25, 0.72, 0.7] }); cg.add(ic); });
      cg.position.set(d[0], d[1], d[2]); cg.scale.setScalar(d[3]);
      cg.userData = { baseX: d[0], sp: 0.1 + (i % 3) * 0.04, ph: i * 1.9, baseY: d[1] };
      g.add(cg); clouds.push(cg);
    });
    var sun = new T.Mesh(G('sunDisc', function () { return new T.CircleGeometry(1.35, SEG.bgSun); }), bas('#fde9ba', { trans: true, op: 0.6 }));
    sun.position.set(5.6, 7.1, -18); g.add(sun);
    _scene.add(g);
    _backdrop = { group: g, clouds: clouds };
    return _backdrop;
  }
  function updateBackdrop(t) {
    if (!_backdrop) return;
    _backdrop.clouds.forEach(function (c) { c.position.x = c.userData.baseX + Math.sin(t * c.userData.sp + c.userData.ph) * 0.5; c.position.y = c.userData.baseY + Math.sin(t * 0.5 + c.userData.ph) * 0.08; });
  }

  // ---------- 英雄骨架（§B 3 头身，只读复用比例；仅取 BASE 中性色，不与件体撞族） ----------
  // 注：每次 buildWearView 新建（几何/材质走模块缓存，仅 Mesh 包装是新的），避免跨套切件堆积。
  function buildHero() {
    initCore();
    var root = new T.Group();
    var body = new T.Group(); root.add(body);
    var tunic = lam(BASE.mtn1), tunicD = lam(BASE.mtn3), cloth = lam(BASE.paper), skin = lam('#ffe2c2'), gold = lam(BASE.mtn2, { em: 0x10201c, ei: 0.3 });
    for (var s = -1; s <= 1; s += 2) body.add(mk(gCyl(0.16, 0.15, 0.44, 7, 0.09, 10 + s), tunicD, { pos: [s * 0.2, 0.62, 0], o: 1.05 }));
    body.add(mk(gCyl(0.36, 0.33, 0.22, 8, 0.09, 20), tunicD, { pos: [0, 0.9, 0], scale: [1, 1, 0.74], o: 1.045 }));
    body.add(mk(gCyl(0.4, 0.36, 0.9, 8, 0.11, 21), tunic, { pos: [0, 1.32, 0], scale: [1.04, 1, 0.74], o: 1.04 }));
    body.add(mk(gLathe(0.17, 0.235, 0.07, 8, 0.07, 22), cloth, { pos: [0, 1.79, 0], scale: [1, 1, 0.9] }));
    body.add(mk(gCyl(0.17, 0.19, 0.16, 7, 0.08, 23), skin, { pos: [0, 1.8, 0.01], o: 1.045 }));
    for (var a = -1; a <= 1; a += 2) {
      body.add(mk(gCyl(0.15, 0.13, 0.5, 7, 0.1, 30 + a), tunic, { pos: [a * 0.46, 1.4, 0.02], rot: [0, 0, a * 0.22], o: 1.05 }));
      body.add(mk(gIco(0.14, 1, 0.09, 34 + a), skin, { pos: [a * 0.6, 1.12, 0.06] }));
    }
    var head = new T.Group(); head.position.set(0, 2.28, 0); body.add(head);
    head.add(mk(gIco(0.5, 1, 0.03, 40), skin, { o: 1.035, scale: [1, 1.02, 0.96] }));
    head.add(mk(gIco(0.52, 1, 0.1, 41), lam(BASE.outline), { pos: [0, 0.05, -0.08], scale: [1, 1, 0.98] }));
    var slots = {};
    for (var i = 0; i < PIECE_KEYS.length; i++) { var g0 = new T.Group(); slots[PIECE_KEYS[i]] = g0; }
    slots.crown.position.set(0, 0.3, 0.02); head.add(slots.crown);
    slots.armor.position.set(0, 1.32, 0.02); body.add(slots.armor);
    slots.boots.position.set(0, 0.06, 0.0); body.add(slots.boots);
    slots.necklace.position.set(0, 1.98, 0.1); slots.necklace.scale.setScalar(0.8); body.add(slots.necklace);
    slots.blade.position.set(-0.66, 1.14, 0.2); slots.blade.rotation.set(-0.06, 0.3, 0.3); body.add(slots.blade);
    slots.ring.position.set(0.64, 1.02, 0.24); slots.ring.rotation.set(0.6, 0.2, 0); slots.ring.scale.setScalar(0.9); body.add(slots.ring);
    _hero = { root: root, body: body, head: head, slots: slots };
    return _hero;
  }

  // ---------- 六件参数化低模（件体主色映射见 03 §1.0；顶点色只取 palette + BASE） ----------
  function buildCrown(pal, ol) {
    var g = new T.Group();
    var metal = lam(pal.metal), bright = lam(pal.bright), gem = lam(pal.gem, { em: pal.gem, ei: 0.5 }), deep = lam(pal.deep);
    g.add(mk(gLathe(0.455, 0.505, 0.125, SEG.crownBand, 0.09, 3), metal, { o: ol ? 1.05 : 0 }));
    g.add(mk(gLathe(0.462, 0.515, 0.035, SEG.crownRimUp, 0.07, 7), bright, { pos: [0, 0.072, 0] }));
    g.add(mk(gLathe(0.45, 0.495, 0.038, SEG.crownRimDn, 0.08, 5), deep, { pos: [0, -0.08, 0] }));
    g.add(mk(gExtrude('cl0.33x0.27', cloudShape(0.33, 0.27), 0.075, 0.016, 3), metal, { pos: [0, 0.105, 0.455], rot: [-0.05, 0, 0], o: ol ? 1.05 : 0 }));
    g.add(mk(gOcta(0.062, 0.08, 13), gem, { pos: [0, 0.135, 0.54], scale: [0.92, 1.05, 0.62] }));
    g.add(mk(gExtrude('fl0.2x0.4', flameShape(0.2, 0.4), 0.055, 0.012, 3), bright, { pos: [0, 0.31, 0.2], rot: [-0.08, 0, 0], o: ol ? 1.05 : 0 }));
    for (var s = -1; s <= 1; s += 2) {
      g.add(mk(gExtrude('fl0.18x0.32', flameShape(0.18, 0.32), 0.055, 0.013, 3), bright, { pos: [s * 0.46, 0.13, 0], rot: [0, s * 0.3, -s * 0.72], o: ol ? 1.05 : 0 }));
      g.add(mk(gOcta(0.042, 0.07, 20 + s), gem, { pos: [s * 0.185, -0.005, 0.505], scale: [1, 1.1, 0.55] }));
      g.add(mk(gOcta(0.04, 0.07, 24 + s), metal, { pos: [s * 0.47, -0.255, 0.03] }));
    }
    g.add(mk(gExtrude('cl0.22x0.18', cloudShape(0.22, 0.18), 0.05, 0.012, 3), metal, { pos: [0, 0.045, -0.455], rot: [0, Math.PI, 0], o: ol ? 1.05 : 0 }));
    return g;
  }
  function buildArmor(pal, ol) {
    var g = new T.Group();
    var primary = lam(pal.primary), metal = lam(pal.metal), bright = lam(pal.bright), deep = lam(pal.deep), gem = lam(pal.gem, { em: pal.gem, ei: 0.5 });
    g.add(mk(gCyl(0.37, 0.34, 0.74, 8, 0.08, 41), deep, { pos: [0, 0.04, 0], scale: [1, 1, 0.74] }));
    g.add(mk(gCyl(0.43, 0.385, 0.66, 8, 0.11, 42), primary, { pos: [0, 0.11, 0], scale: [1.06, 1, 0.8], o: ol ? 1.045 : 0 }));
    g.add(mk(gLathe(0.205, 0.3, 0.075, SEG.armorCollar, 0.08, 43), metal, { pos: [0, 0.45, 0], scale: [1.12, 1, 0.84] }));
    g.add(mk(gLathe(0.37, 0.425, 0.07, SEG.armorBelt, 0.08, 44), metal, { pos: [0, -0.205, 0], scale: [1.07, 1, 0.81] }));
    var mirror = new T.Group(); mirror.position.set(0, 0.02, 0.34);
    mirror.add(mk(gCyl(0.165, 0.185, 0.06, SEG.armorMirror, 0.08, 51), metal, { rot: [Math.PI / 2, 0, 0], o: ol ? 1.05 : 0 }));
    mirror.add(mk(gOcta(0.082, 0.1, 53), gem, { pos: [0, 0, 0.068], scale: [0.9, 1.05, 0.62] }));
    g.add(mirror);
    for (var s = -1; s <= 1; s += 2) {
      var pd = new T.Group(); pd.position.set(s * 0.49, 0.32, 0);
      pd.add(mk(gSphere(0.275, 6, 4, TAU, Math.PI * 0.56, 0.11, 60 + s), primary, { scale: [1.04, 0.95, 1.02], o: ol ? 1.055 : 0 }));
      pd.add(mk(gTorus(0.26, 0.032, 4, 8, 0.07, 62 + s), metal, { rot: [Math.PI / 2, 0, 0], pos: [0, -0.015, 0] }));
      pd.add(mk(gOcta(0.05, 0.08, 64 + s), bright, { pos: [0, 0.26, 0] }));
      g.add(pd);
    }
    var ang = [-0.52, 0.52, -1.42, 1.42, Math.PI - 0.75, Math.PI + 0.75];
    for (var i = 0; i < ang.length; i++) {
      var plate = mk(gBox(0.19, 0.26, 0.04, 0.09, 70 + i), primary, { pos: [Math.sin(ang[i]) * 0.42, -0.42, Math.cos(ang[i]) * 0.36], rot: [0, ang[i], 0] });
      g.add(plate);
    }
    return g;
  }
  function buildBoots(pal, ol) {
    var g = new T.Group();
    var deep = lam(pal.deep), metal = lam(pal.metal), bright = lam(pal.bright), sole = lam(BASE.outline);
    for (var s = -1; s <= 1; s += 2) {
      var b = new T.Group(); b.position.set(s * 0.205, 0, 0); b.rotation.y = s * 0.2;
      b.add(mk(gCyl(0.148, 0.155, 0.055, 8, 0.07, 100 + s), sole, { pos: [0, 0.028, 0.085], scale: [1.02, 1, 1.95] }));
      b.add(mk(gIco(0.165, 1, 0.11, 102 + s), deep, { pos: [0, 0.135, 0.105], scale: [0.95, 0.7, 1.9], o: ol ? 1.05 : 0 }));
      b.add(mk(gCyl(0.135, 0.155, 0.26, 7, 0.1, 104 + s), deep, { pos: [0, 0.3, -0.015], o: ol ? 1.05 : 0 }));
      b.add(mk(gLathe(0.132, 0.18, 0.072, 8, 0.08, 106 + s), metal, { pos: [0, 0.425, -0.015] }));
      b.add(mk(gIco(0.082, 1, 0.09, 114 + s), bright, { pos: [0, 0.205, 0.402] }));
      b.add(mk(gCone(0.054, 0.17, 5, 0.08, 116 + s), bright, { pos: [0, 0.3, 0.385], rot: [-0.66, 0, 0] }));
      g.add(b);
    }
    return g;
  }
  function buildBlade(pal, ol) {
    var g = new T.Group();
    var bright = lam(pal.bright), metal = lam(pal.metal), primary = lam(pal.primary), gem = lam(pal.gem, { em: pal.gem, ei: 0.5 }), grip = lam(pal.deep);
    var bs = new T.Shape();
    bs.moveTo(-0.075, 0); bs.quadraticCurveTo(-0.105, 0.42, -0.075, 0.78); bs.quadraticCurveTo(-0.045, 0.99, 0.17, 1.12); bs.quadraticCurveTo(0.115, 0.94, 0.135, 0.7); bs.quadraticCurveTo(0.155, 0.4, 0.1, 0); bs.closePath();
    var bladeGeo = G('bl:blade', function () { var gg = new T.ExtrudeGeometry(bs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 1, steps: 1, curveSegments: 3 }); gg.translate(0, 0, -0.025); return facet('bl:blade#f', function () { return gg.clone(); }, 0.12, 120); });
    var bladeMesh = mk(bladeGeo, bright, { pos: [0, 0.06, 0], o: ol ? 1.02 : 0 }); g.add(bladeMesh);
    g.add(mk(gExtrude('cl0.3x0.21', cloudShape(0.3, 0.21), 0.095, 0.02, 3), metal, { pos: [0, 0.012, 0], rot: [0, 0, Math.PI], o: ol ? 1.045 : 0 }));
    g.add(mk(gOcta(0.052, 0.09, 123), gem, { pos: [0, 0.02, 0.068], scale: [0.9, 1.05, 0.62] }));
    g.add(mk(gCyl(0.052, 0.058, 0.34, 7, 0.1, 130), grip, { pos: [0, -0.2, 0], o: ol ? 1.05 : 0 }));
    for (var k = 0; k < 3; k++) g.add(mk(gTorus(0.058, 0.014, 4, 8, 0.07, 131 + k), metal, { rot: [Math.PI / 2, 0, 0], pos: [0, -0.1 - k * 0.09, 0] }));
    g.add(mk(gOcta(0.085, 0.08, 132), metal, { pos: [0, -0.4, 0] }));
    g.add(mk(gCone(0.065, 0.22, 6, 0.12, 134), primary, { pos: [0, -0.83, 0], rot: [Math.PI, 0, 0] }));
    return g;
  }
  function buildNecklace(pal, ol) {
    var g = new T.Group();
    var metal = lam(pal.metal), bright = lam(pal.bright), gem = lam(pal.gem, { em: pal.gem, ei: 0.5 }), cord = lam(pal.deep);
    var tube = G('nk:tube', function () {
      var pts = []; for (var i = 0; i <= 12; i++) { var x = -0.29 + 0.58 * (i / 12); var dip = Math.pow(Math.sin(Math.PI * i / 12), 0.85); pts.push(new T.Vector3(x, -0.05 - 0.33 * dip, 0.26 * dip)); }
      return new T.TubeGeometry(new T.CatmullRomCurve3(pts), SEG.cordPath, 0.012, 4, false);
    });
    g.add(new T.Mesh(tube, cord));
    var N = 11;
    for (var i = 1; i < N; i++) {
      var t0 = i / N, x = -0.29 + 0.58 * t0, dip = Math.pow(Math.sin(Math.PI * t0), 0.85);
      var kind = i % 3, mm = kind === 0 ? bright : (kind === 1 ? gem : metal), r = (i === Math.round(N * 0.5)) ? 0.075 : 0.046;
      g.add(mk(gIco(r, 0, 0.13, 140 + i), mm, { pos: [x, -0.05 - 0.33 * dip, 0.26 * dip] }));
    }
    var pend = new T.Group(); pend.position.set(0, -0.4, 0.3);
    pend.add(mk(gExtrude('cl0.21x0.16', cloudShape(0.21, 0.16), 0.06, 0.013, 3), metal, { pos: [0, 0.055, 0], o: ol ? 1.05 : 0 }));
    pend.add(mk(gCyl(0.108, 0.108, 0.055, SEG.pendantDisc, 0.09, 161), bright, { rot: [Math.PI / 2, 0, 0], pos: [0, -0.085, 0] }));
    pend.add(mk(gOcta(0.058, 0.08, 163), gem, { pos: [0, -0.085, 0.062], scale: [0.9, 1.05, 0.6] }));
    g.add(pend);
    return g;
  }
  function buildRing(pal, ol) {
    var g = new T.Group();
    var metal = lam(pal.metal), bright = lam(pal.bright), gem = lam(pal.gem, { em: pal.gem, ei: 0.5 });
    g.add(mk(gTorus(0.115, 0.038, SEG.ringBandTube, SEG.ringBand, 0.11, 170), metal, { o: ol ? 1.06 : 0 }));
    g.add(mk(gCyl(0.078, 0.102, 0.055, 8, 0.09, 172), bright, { pos: [0, 0.128, 0] }));
    for (var k = 0; k < 4; k++) { var a = k / 4 * TAU + Math.PI / 4; g.add(mk(gCone(0.02, 0.062, 4, 0.07, 173 + k), bright, { pos: [Math.cos(a) * 0.075, 0.142, Math.sin(a) * 0.06], rot: [-Math.sin(a), 0, Math.cos(a)] })); }
    g.add(mk(gOcta(0.072, 0.12, 173), gem, { pos: [0, 0.176, 0], scale: [1, 1.02, 0.92] }));
    return g;
  }
  var PIECE_BUILD = { crown: buildCrown, armor: buildArmor, boots: buildBoots, blade: buildBlade, necklace: buildNecklace, ring: buildRing };

  // ---------- 特效（t2 足下一环 / t4 甲上+背后两片 / t6 背光轮+阵纹+sparks） ----------
  function cloudCluster(scale, seed, merged) {
    var c = new T.Group();
    var w = lam('#ffffff', { em: 0x9aa8a4, ei: 0.28 }), tt = lam('#e2f2ee', { em: 0x7c8f8a, ei: 0.28 });
    c.add(mk(gIco(0.16, 0, 0.06, seed), w, { scale: [1.34, 0.58, 0.94] }));
    c.add(mk(gIco(0.12, 0, 0.06, seed + 2), w, { pos: [0.2, -0.01, -0.01] }));
    if (!merged) c.add(mk(gIco(0.115, 0, 0.06, seed + 1), tt, { pos: [-0.195, -0.012, 0.015] }));
    c.scale.setScalar(scale); c.userData.bs = scale; return c;
  }
  function flameOne(w, h, color, seed) {
    var em = color === '#ffdc6b' ? 0x8a5a10 : (color === '#f2603a' ? 0x8a2500 : 0x8a4200);
    return mk(gExtrude('fl' + w + 'x' + h, flameShape(w, h), 0.06, 0.011, 2), lam(color, { em: em, ei: 0.44 }), { pos: [0, h * 0.5, 0], o: 0 });
  }
  function arrayTex(color) {
    var t = _tex.get('arr:' + color); if (t) return t;
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d');
    x.clearRect(0, 0, 256, 256); x.translate(128, 128);
    var grd = x.createRadialGradient(0, 0, 20, 0, 0, 122); grd.addColorStop(0, 'rgba(240,140,40,0.18)'); grd.addColorStop(0.7, 'rgba(240,140,40,0.06)'); grd.addColorStop(1, 'rgba(240,140,40,0)');
    x.fillStyle = grd; x.beginPath(); x.arc(0, 0, 122, 0, TAU); x.fill();
    x.strokeStyle = color; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 114, 0, TAU); x.stroke();
    x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 94, 0, TAU); x.stroke(); x.beginPath(); x.arc(0, 0, 54, 0, TAU); x.stroke();
    for (var i = 0; i < 8; i++) { var a = i / 8 * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 94, Math.sin(a) * 94); x.lineTo(Math.cos(a) * 114, Math.sin(a) * 114); x.stroke(); }
    t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; _tex.set('arr:' + color, t); return t;
  }
  function buildFX(pal, level) {
    var fx = new T.Group(), parts = {};
    var merged = level >= 2, NS = level >= 1 ? 12 : BUDGET.NS;
    var glowA = pal.accent, glowE = pal.emissive;
    // t2
    var t2 = new T.Group(); var cloudRing = new T.Group();
    for (var i = 0; i < 6; i++) { var a = i / 6 * TAU + 0.26; var cl = cloudCluster(1.1 + (i % 2) * 0.12, 300 + i * 7, merged); cl.position.set(Math.cos(a) * 0.98, 0.14, Math.sin(a) * 0.98); cl.rotation.y = -a + Math.PI / 2; cl.userData.ang = a; cloudRing.add(cl); }
    t2.add(cloudRing);
    var ring2a = new T.Mesh(G('tor:0.74:0.02:4:' + SEG.fxRing2a, function () { return new T.TorusGeometry(0.74, 0.02, 4, SEG.fxRing2a); }), bas(glowA, { trans: true, op: 0.7, dw: false })); ring2a.rotation.x = Math.PI / 2; ring2a.position.y = 0.022; t2.add(ring2a);
    var ring2b = new T.Mesh(G('tor:1.16:0.016:4:' + SEG.fxRing2b, function () { return new T.TorusGeometry(1.16, 0.016, 4, SEG.fxRing2b); }), bas(pal.metal, { trans: true, op: 0.78, dw: false })); ring2b.rotation.x = Math.PI / 2; ring2b.position.y = 0.018; t2.add(ring2b);
    var flameGroup = new T.Group(); var fhs = [0.4, 0.3, 0.44, 0.32, 0.4, 0.3];
    for (var j = 0; j < 6; j++) { var fa = j / 6 * TAU + 0.26 + TAU / 12; var fg = new T.Group(); fg.add(flameOne(0.16, fhs[j], glowE, 320 + j * 4)); fg.position.set(Math.cos(fa) * 1.3, 0.1, Math.sin(fa) * 1.3); fg.userData = { ph: j * 1.37, baseRot: Math.PI / 2 - fa, by: 0.1 }; flameGroup.add(fg); }
    t2.add(flameGroup); fx.add(t2); parts.t2 = { group: t2, cloudRing: cloudRing, flameGroup: flameGroup, ring2a: ring2a, ring2b: ring2b };
    // t4
    var t4 = new T.Group(); var sflames = new T.Group();
    for (var s = -1; s <= 1; s += 2) { var sg = new T.Group(); sg.position.set(s * 0.585, 1.83, 0.02); sg.rotation.z = -s * 0.16; sg.add(flameOne(0.26, 0.5, glowE, 340 + s)); sg.add(flameOne(0.16, 0.34, pal.metal, 342 + s)); sg.userData.ph = s * 0.9; sflames.add(sg); }
    t4.add(sflames);
    var wingGroups = [];
    for (var s2 = -1; s2 <= 1; s2 += 2) { var wg = new T.Group(); wg.position.set(s2 * 0.3, 2.08, -0.62); wg.rotation.y = s2 * 0.34; wg.userData.side = s2; wg.userData.feathers = []; var angs = [0.46, 0.78, 1.08, 1.4]; for (var f = 0; f < 4; f++) { var piv = new T.Group(); piv.add(mk(gExtrude('wg' + f, flameShape(0.16, 0.9 - f * 0.12), 0.04, 0.01, 2), lam(pal.metal, { em: 0x8a5a10, ei: 0.3, trans: true, op: 0.95 }), { o: 0 })); piv.rotation.z = s2 > 0 ? angs[f] : Math.PI - angs[f]; piv.position.set(0, -f * 0.02, -f * 0.04); wg.add(piv); wg.userData.feathers.push(piv); } wg.userData.angs = angs; t4.add(wg); wingGroups.push(wg); }
    fx.add(t4); parts.t4 = { group: t4, sflames: sflames, wingGroups: wingGroups };
    // t6
    var t6 = new T.Group(); var halo = new T.Group(); halo.position.set(0, 2.42, -0.78);
    var h1 = new T.Mesh(G('tor:0.98:0.062:' + SEG.fxHaloTube + ':' + SEG.fxHalo, function () { return new T.TorusGeometry(0.98, 0.062, SEG.fxHaloTube, SEG.fxHalo); }), bas(pal.metal)); h1.rotation.x = 0; halo.add(h1);
    var h2 = new T.Mesh(G('tor:0.82:0.026:4:' + SEG.fxHaloInner, function () { return new T.TorusGeometry(0.82, 0.026, 4, SEG.fxHaloInner); }), bas(glowE, { trans: true, op: 0.9 })); halo.add(h2);
    var haloPuffs = [];
    for (var p = 0; p < 12; p++) { var pa = p / 12 * TAU; var pm; if (p % 2 === 0) { pm = new T.Group(); pm.add(flameOne(0.18, 0.4, glowE, 360 + p * 3)); } else { pm = mk(gExtrude('cl0.3x0.22', cloudShape(0.3, 0.22), 0.05, 0.012, 2), lam('#fff6e2', { em: 0x8a7a50, ei: 0.3 }), { o: 0 }); } pm.position.set(Math.cos(pa) * 1.0, Math.sin(pa) * 1.0, 0); pm.rotation.z = pa - Math.PI / 2; pm.userData.bs = 1; halo.add(pm); haloPuffs.push(pm); }
    t6.add(halo);
    var arr = new T.Mesh(gPlane(3.0, 3.0), bas('#ffffff', { map: arrayTex(glowA), trans: true, op: 0.95, dw: false })); arr.rotation.x = -Math.PI / 2; arr.position.y = 0.028; t6.add(arr);
    var sparks = new T.InstancedMesh(G('spark', function () { return new T.OctahedronGeometry(0.058, 0); }), bas('#ffffff'), NS);
    var sparkData = []; var cols = [new T.Color(pal.metal), new T.Color(glowE), new T.Color(glowA)];
    var F0 = Math.PI / 2 + 1.15, SPAN = TAU - 2.3;
    for (var q = 0; q < NS; q++) { sparks.setColorAt(q, cols[q % 3]); sparkData.push({ a: F0 + (q / NS) * SPAN + (hash(400 + q) - 0.5) * 0.35, r: 1.12 + hash(410 + q) * 0.62, sp: 0.28 + hash(420 + q) * 0.34, ph: hash(430 + q), h: 1.5 + hash(450 + q) * 1.3, s: 0.7 + hash(460 + q) * 0.6 }); }
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    t6.add(sparks); fx.add(t6); parts.t6 = { group: t6, halo: halo, haloPuffs: haloPuffs, arrayMesh: arr, sparks: sparks, sparkData: sparkData, NS: NS };
    fx.userData.parts = parts;
    return { group: fx, parts: parts, level: level, NS: NS };
  }
  function updateFX(fxp, t, tier) {
    var p = fxp.parts;
    p.t2.group.visible = tier >= 2;
    if (tier >= 2) {
      p.t2.cloudRing.children.forEach(function (c, i) { var a = c.userData.ang; var rr = 0.98 + 0.03 * Math.sin(t * 1.2 + i); c.position.set(Math.cos(a) * rr, 0.14 + Math.sin(t * 1.6 + i * 1.05) * 0.028, Math.sin(a) * rr); });
      p.t2.flameGroup.children.forEach(function (fg, i) { var k = 0.88 + 0.18 * Math.sin(t * 6.5 + fg.userData.ph); fg.scale.set(1, k, 1); fg.position.y = fg.userData.by + (k - 1) * 0.12; });
      p.t2.ring2a.material.opacity = 0.6 + 0.16 * Math.sin(t * 2.2);
    }
    p.t4.group.visible = tier >= 4;
    if (tier >= 4) {
      p.t4.sflames.children.forEach(function (sg) { var k = 0.9 + 0.16 * Math.sin(t * 7 + sg.userData.ph); sg.scale.set(1, k, 1); });
      p.t4.wingGroups.forEach(function (w, wi) { var s = w.userData.side; var flap = 0.1 * Math.sin(t * 2.2 + wi * 0.6); w.rotation.y = s * (0.34 + flap); });
    }
    p.t6.group.visible = tier >= 6;
    if (tier >= 6) {
      p.t6.halo.rotation.z = t * 0.2; p.t6.halo.position.y = 2.42 + 0.035 * Math.sin(t * 1.7);
      p.t6.arrayMesh.rotation.z = -t * 0.14; p.t6.arrayMesh.material.opacity = 0.88 + 0.08 * Math.sin(t * 2.0);
      var d = _tmpObj;
      for (var i = 0; i < p.t6.NS; i++) {
        var sp = p.t6.sparkData[i]; var cyc = ((t * sp.sp + sp.ph) % 1 + 1) % 1; var y = 0.32 + cyc * sp.h;
        var ang = sp.a + Math.sin(t * 0.6 + i * 1.7) * 0.16 + cyc * 0.28; var rad = sp.r * (0.88 + 0.24 * cyc);
        d.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad); d.scale.setScalar(sp.s * (0.35 + 0.65 * Math.sin(cyc * Math.PI))); d.rotation.set(t * 2 + i, t * 1.3 + i * 0.7, 0); d.updateMatrix();
        p.t6.sparks.setMatrixAt(i, d.matrix);
      }
      p.t6.sparks.instanceMatrix.needsUpdate = true;
    }
  }

  var _tmpObj = new T.Object3D();

  // ---------- 视图装配 ----------
  var VIEWS = { gear: { yaw: 0, pitch: 0.105, dist: 9.5, target: [0, 1.02, 0.32] }, wear: { yaw: 0.24, pitch: 0.04, dist: 7.5, target: [0, 1.55, 0] } };
  var FOCUS_GEAR = { crown: { yaw: 0.26, pitch: 0.06, dist: 2.7, target: [-3.62, 0.66, 0.18] }, armor: { yaw: -0.16, pitch: 0.05, dist: 3.2, target: [-2.18, 1.02, 0.42] }, boots: { yaw: 0.1, pitch: 0.14, dist: 3.0, target: [-0.73, 0.56, 0.58] }, blade: { yaw: 0.16, pitch: 0.05, dist: 3.8, target: [0.73, 1.24, 0.58] }, necklace: { yaw: -0.12, pitch: 0.03, dist: 3.0, target: [2.18, 0.98, 0.42] }, ring: { yaw: 0.16, pitch: 0.08, dist: 3.1, target: [3.62, 0.98, 0.18] } };
  var FOCUS_WEAR = { crown: { yaw: 0.24, pitch: 0.02, dist: 3.2, target: [0, 2.7, 0.02] }, armor: { yaw: 0.18, pitch: 0.02, dist: 3.55, target: [0, 1.52, 0.02] }, boots: { yaw: 0.24, pitch: 0.08, dist: 2.95, target: [0, 0.46, 0.06] }, blade: { yaw: 0.06, pitch: 0.04, dist: 4.25, target: [-0.86, 1.92, 0.1] }, necklace: { yaw: 0.14, pitch: 0.02, dist: 2.4, target: [0, 1.62, 0.1] }, ring: { yaw: 0.34, pitch: 0.02, dist: 2.1, target: [0.64, 1.02, 0.24] } };

  function gearPlinth(colTeal) {
    var slot = new T.Group();
    slot.add(mk(gCyl(0.6, 0.66, 0.09, 6, 0.08, 700), lam(colTeal), { pos: [0, 0.045, 0] }));
    slot.add(mk(gCyl(0.55, 0.58, 0.13, 6, 0.06, 702), lam(BASE.paper), { pos: [0, 0.145, 0] }));
    slot.add(mk(gLathe(0.515, 0.57, 0.035, 6, 0.07, 704), lam('#f0b13a'), { pos: [0, 0.212, 0] }));
    return slot;
  }
  function buildGearView(set) {
    var root = new T.Group();
    var xs = [-3.62, -2.18, -0.73, 0.73, 2.18, 3.62], zs = [0.18, 0.42, 0.58, 0.58, 0.42, 0.18], yaws = [0.22, -0.18, 0.86, 0.1, 0.12, 0.22];
    var defs = [{ scale: 1.0, lift: 0.24 }, { scale: 0.9, lift: 0.7 }, { scale: 1.1, lift: 0.1 }, { scale: 0.95, lift: 0.9, rot: [0, 0.2, 0.3] }, { scale: 1.1, lift: 0.9 }, { scale: 2.1, lift: 0.7, rot: [-0.2, 0, 0] }];
    var items = [];
    for (var i = 0; i < set.pieces.length; i++) {
      var key = set.pieces[i].key, pal = set.palette;
      var slot = gearPlinth(pal.gem); slot.position.set(xs[i], 0, zs[i]); slot.rotation.y = yaws[i]; root.add(slot);
      var mount = new T.Group(); var d = defs[i]; mount.scale.setScalar(d.scale * (key === set.primary ? 1.15 : 1)); mount.position.set(0, 0.225 + d.lift + (key === set.primary ? 0.06 : 0), 0); slot.add(mount);
      var item = PIECE_BUILD[key](pal, _level < 2 || key === set.primary); if (d.rot) item.rotation.set(d.rot[0], d.rot[1], d.rot[2]); mount.add(item);
      items.push({ key: key, slot: slot, item: item, x: xs[i], z: zs[i] });
    }
    root.userData.items = items;
    return root;
  }
  function buildWearView(set) {
    var root = new T.Group(); var hero = buildHero(); root.add(hero.root);
    var pal = set.palette;
    for (var i = 0; i < set.pieces.length; i++) { var key = set.pieces[i].key; var pc = PIECE_BUILD[key](pal, _level < 2 || key === set.primary); if (key === set.primary) pc.scale.multiplyScalar(1.0); hero.slots[key].add(pc); }
    var fxp = buildFX(pal, _level); root.add(fxp.group);
    var ringM = new T.Mesh(G('ringGround', function () { return new T.RingGeometry(1.32, 1.38, SEG.groundRing); }), bas('#bfa678', { trans: true, op: 0.5, side: T.DoubleSide })); ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.02; root.add(ringM);
    root.userData.hero = hero; root.userData.fxp = fxp;
    return root;
  }

  function countTris(obj) { var n = 0; obj.traverse(function (o) { if ((o.isMesh || o.isInstancedMesh) && o.geometry) { var g = o.geometry; var tr = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); if (o.isInstancedMesh) tr *= (o.count || 1); n += tr; } }); return Math.round(n); }
  function countMeshes(obj) { var n = 0; obj.traverse(function (o) { if (o.isMesh || o.isInstancedMesh) n++; }); return n; }

  // 超限确定性降级链：sparks 减半 → 云团合并 → 仅主件描边
  function buildBothViews(set) {
    if (_gearGroup) { disposeUnique(_gearGroup); _gearGroup = null; }
    if (_wearGroup) { disposeUnique(_wearGroup); _wearGroup = null; }
    var budgetW = BUDGET.wear, level = 0, wear, gear;
    for (level = 0; level <= 2; level++) {
      _level = level; wear = buildWearView(set); _wearGroup = wear; _scene.add(wear);
      // level===2 为最低质量兜底：即使仍超限也保留该结果，不再 dispose→重复重建（M3 第三级可达 + 去空转）
      if (countTris(_scene) <= budgetW || level === 2) break;
      disposeUnique(wear); _wearGroup = null;
    }
    _downgraded = _level > 0;
    _fxParts = _wearGroup.userData.fxp;
    gear = buildGearView(set); _gearGroup = gear; _scene.add(gear);
    // M4：gear 视图运行期校验（消 BUDGET.gear 死常量）；超预算且仍有降级余量时把两视图统一降到 level 2（仅主件描边）后重建
    _gearTris = (_backdrop ? countTris(_backdrop.group) : 0) + countTris(_gearGroup);
    if (_gearTris > BUDGET.gear && _level < 2) {
      _level = 2; _downgraded = true;
      disposeUnique(_wearGroup); _wearGroup = buildWearView(set); _scene.add(_wearGroup);
      _fxParts = _wearGroup.userData.fxp;
      disposeUnique(_gearGroup); _gearGroup = buildGearView(set); _scene.add(_gearGroup);
      _gearTris = (_backdrop ? countTris(_backdrop.group) : 0) + countTris(_gearGroup);
    }
    _gearOver = _gearTris > BUDGET.gear;
    applyViewVisibility();
    measure();
  }
  function measure() {
    var active = (_view === 'gear') ? _gearGroup : _wearGroup;
    var t = (_backdrop ? countTris(_backdrop.group) : 0) + (active ? countTris(active) : 0);
    _tris = Math.round(t);
    _meshes = (_backdrop ? countMeshes(_backdrop.group) : 0) + (active ? countMeshes(active) : 0);
  }
  function disposeUnique(group) {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    group.traverse(function (o) {
      if (o.isInstancedMesh && o.dispose) { try { o.dispose(); } catch (_) {} }
      if (o.geometry) { var inCache = false; _geo.forEach(function (g) { if (g === o.geometry) inCache = true; }); if (!inCache && o.geometry.dispose) o.geometry.dispose(); }
    });
  }

  // ---------- 相机 / 视图状态 ----------
  function currentCamGoal() {
    var g;
    if (_view === 'gear') g = (_focus === 'all') ? VIEWS.gear : FOCUS_GEAR[_focus];
    else g = (_focus === 'all') ? VIEWS.wear : FOCUS_WEAR[_focus];
    if (!g) g = (_view === 'gear') ? VIEWS.gear : VIEWS.wear;
    return { yaw: g.yaw + _orbit.yaw, pitch: clamp(g.pitch + _orbit.pitch, -0.35, 0.85), dist: g.dist * _orbit.zoom, target: [g.target[0], g.target[1], g.target[2]] };
  }
  function applyCam(goal, snap) {
    var k = snap ? 1 : 0.16;
    _camState.yaw = lerp(_camState.yaw, goal.yaw, k);
    _camState.pitch = lerp(_camState.pitch, goal.pitch, k);
    _camState.dist = lerp(_camState.dist, goal.dist, k);
    _camState.target.lerp(new T.Vector3(goal.target[0], goal.target[1], goal.target[2]), k);
    var cp = Math.cos(_camState.pitch), sp = Math.sin(_camState.pitch);
    _camera.position.set(_camState.target.x + Math.sin(_camState.yaw) * cp * _camState.dist, _camState.target.y + sp * _camState.dist, _camState.target.z + Math.cos(_camState.yaw) * cp * _camState.dist);
    _camera.lookAt(_camState.target); _camera.updateMatrixWorld();
  }
  function applyViewVisibility() {
    if (_gearGroup) _gearGroup.visible = _view === 'gear';
    if (_wearGroup) _wearGroup.visible = _view === 'wear';
  }

  // ---------- 帧更新 / 渲染 / rAF（离屏停） ----------
  function updateScene(t, snap) {
    applyCam(currentCamGoal(), snap);
    updateBackdrop(t);
    if (_view === 'gear' && _gearGroup) {
      _gearGroup.userData.items.forEach(function (gi, i) { var isFocus = _focus === gi.key; var spin = isFocus ? Math.sin(t * 0.55) * 0.12 : Math.sin(t * 0.5 + i) * 0.03; gi.item.rotation.y = spin; gi.slot.position.y = Math.sin(t + i * 1.1) * 0.008; });
    } else if (_hero) {
      _hero.body.position.y = Math.sin(t * 1.7) * 0.018; _hero.head.rotation.z = Math.sin(t * 0.9) * 0.022;
      if (_fxParts) updateFX(_fxParts, t, _tier);
    }
  }
  function nowT() { try { return (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : 0; } catch (_) { return 0; } }
  function render(t) {
    if (!_ready || !_renderer || !_scene || !_camera || _ctxLost) return;
    var tt = (typeof t === 'number') ? t : nowT();
    updateScene(tt, typeof t === 'number');
    try { _renderer.render(_scene, _camera); _renderFails = 0; }
    catch (_) { _renderFails++; if (_renderFails >= 3) { _ready = false; _active = false; stopLoop(); } return; }
    if (_renderer.info && _renderer.info.render) _calls = _renderer.info.render.calls || 0;
    measure();
  }
  function visibleOK() {
    try {
      if (typeof document !== 'undefined' && document.hidden) return false;
      if (_canvas && _canvas.isConnected === false) return false;
      if (_host && _host.isConnected === false) return false;
    } catch (_) {}
    return true;
  }
  function loop() {
    if (!_active) { _raf = 0; return; }
    if (!visibleOK()) { _raf = 0; return; }
    _raf = requestAnimationFrame(loop);
    render();
  }
  function startLoop() { if (_active && !_raf) _raf = requestAnimationFrame(loop); }
  function stopLoop() { if (_raf) { cancelAnimationFrame(_raf); _raf = 0; } }

  function onVis() { if (document.hidden) stopLoop(); else startLoop(); }

  // ---------- 生命周期 ----------
  function mount(host, opts) {
    opts = opts || {};
    if (!enabled()) return false;
    try {
      if (!host) return false;
      if (!_renderer) {
        _canvas = document.createElement('canvas'); _canvas.className = 'eq3d-canvas';
        _renderer = new T.WebGLRenderer({ canvas: _canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
        _renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        _renderer.outputColorSpace = T.SRGBColorSpace; _renderer.toneMapping = T.NoToneMapping; _renderer.setClearColor(0xf7f0de, 1);
        initCore();
        // M8：WebGL 上下文丢失/恢复兑底（文案不入渲染 DOM、不受缺字约束，仅一次性 console.warn）
        _onCtxLost = function (e) { if (e && e.preventDefault) e.preventDefault(); _ctxLost = true; _ready = false; _active = false; stopLoop(); if (!_ctxLostWarned) { _ctxLostWarned = true; try { console.warn('[equip3d] webgl context lost, degrade to fallback'); } catch (_) {} } };
        _onCtxRestored = function (e) { if (e && e.preventDefault) e.preventDefault(); _ctxLost = false; _renderFails = 0; try { if (_mounted) { _ready = true; _active = true; startLoop(); render(); } } catch (_) {} };
        if (_canvas.addEventListener) { _canvas.addEventListener('webglcontextlost', _onCtxLost, false); _canvas.addEventListener('webglcontextrestored', _onCtxRestored, false); }
      }
      if (_canvas.parentNode !== host) host.appendChild(_canvas);
      _host = host; _mounted = true;
      buildBackdrop();
      if (!_curSetId || opts.setId) setSet(opts.setId || (_registered[0]) || (typeof XY !== 'undefined' && XY.SETS && XY.SETS[0] ? XY.SETS[0].id : null));
      if (opts.view) setView(opts.view, true);
      if (opts.tier) setTier(opts.tier);
      if (opts.focus) setFocus(opts.focus);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
      var w = (host.clientWidth || 360), h = (host.clientHeight || 320);
      resize(w, h);
      _ready = true;
      _active = true; startLoop();
      render();
      return true;
    } catch (_) { _ready = false; _active = false; return false; }
  }
  function unmount() {
    stopLoop(); _active = false; _mounted = false;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    try { if (_canvas && _canvas.parentNode) _canvas.parentNode.removeChild(_canvas); } catch (_) {}
    _host = null;
  }
  function stop() {
    stopLoop(); _active = false; _mounted = false; _ready = false; _curSetId = null;
    if (_gearGroup) { disposeUnique(_gearGroup); _gearGroup = null; }
    if (_wearGroup) { disposeUnique(_wearGroup); _wearGroup = null; }
    _hero = null; _backdrop = null; _fxParts = null;
    try { if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); } catch (_) {}
    try { _tex.forEach(function (t) { if (t.dispose) t.dispose(); }); } catch (_) {}
    try { _geo.forEach(function (g) { if (g.dispose) g.dispose(); }); } catch (_) {}
    try { _mat.forEach(function (m) { if (m.dispose) m.dispose(); }); } catch (_) {}
    _tex.clear(); _geo.clear(); _mat.clear();
    try { if (_canvas && _onCtxLost && _canvas.removeEventListener) _canvas.removeEventListener('webglcontextlost', _onCtxLost, false); if (_canvas && _onCtxRestored && _canvas.removeEventListener) _canvas.removeEventListener('webglcontextrestored', _onCtxRestored, false); } catch (_) {}
    _onCtxLost = _onCtxRestored = null;
    try { if (_outlineMat) _outlineMat.dispose(); } catch (_) {}
    _outlineMat = null;
    try { if (_renderer) { _renderer.dispose(); if (_renderer.forceContextLoss) _renderer.forceContextLoss(); } } catch (_) {}
    try { if (_canvas && _canvas.parentNode) _canvas.parentNode.removeChild(_canvas); } catch (_) {}
    _renderer = _scene = _camera = _canvas = _host = null;
    _tris = 0; _meshes = 0; _calls = 0; _downgraded = false; _level = 0;
    _gearTris = 0; _gearOver = false; _ctxLost = false; _renderFails = 0; _ctxLostWarned = false;
  }
  function resize(w, h) {
    if (!_renderer || !_camera) return;
    var host = _host; w = w || (host && host.clientWidth) || 360; h = h || (host && host.clientHeight) || 320;
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    _renderer.setPixelRatio(ratio);
    _renderer.setSize(w, h, false);
    _camera.aspect = w / h; _camera.updateProjectionMatrix();
    render(); // m7：拖窗不传数字→updateScene snap=false，不吸附相机、不打断动画
  }
  function setSet(id) {
    if (!id) return false;
    var s = getDef(id);
    if (!s) { var list = (typeof XY !== 'undefined' && XY.SETS) ? XY.SETS : []; for (var i = 0; i < list.length; i++) if (list[i].id === id) { s = buildSet(list[i]); break; } }
    if (!s) return false;
    if (!_scene) return false;
    _curSetId = id; _level = 0;
    buildBothViews(s);
    applyCam(currentCamGoal(), true);
    if (_mounted) render(nowT());
    return true;
  }
  function setView(v, snap) { if (v !== 'gear' && v !== 'wear') return; _view = v; _focus = 'all'; _orbit.yaw = 0; _orbit.pitch = 0; _orbit.zoom = 1; applyViewVisibility(); measure(); applyCam(currentCamGoal(), snap !== false); if (_mounted) render(nowT()); }
  function setTier(t) { t = +t; if (t !== 2 && t !== 4 && t !== 6) return; _tier = t; if (_fxParts) updateFX(_fxParts, nowT(), _tier); }
  function setFocus(f) { if (f !== 'all' && PIECE_KEYS.indexOf(f) < 0) return; _focus = f; _orbit.yaw = 0; _orbit.pitch = 0; _orbit.zoom = 1; applyCam(currentCamGoal(), true); if (_mounted) render(nowT()); }
  function setOrbit(yaw, pitch, zoom) { _orbit.yaw = (yaw == null ? 0 : yaw); _orbit.pitch = (pitch == null ? 0 : pitch); _orbit.zoom = (zoom == null ? 1 : clamp(zoom, 0.55, 1.8)); applyCam(currentCamGoal(), true); }
  function nameOf(id) { var s = getDef(id); return s ? s.name : ''; }
  function info() {
    return { setId: _curSetId, name: nameOf(_curSetId), view: _view, tier: _tier, focus: _focus, enabled: enabled(), ready: _ready, tris: _tris, meshes: _meshes, downgraded: _downgraded, gearTris: _gearTris, gearOver: _gearOver };
  }
  function stats() { return { tris: _tris, meshes: _meshes, calls: _calls }; }

  return {
    enabled: enabled, setEnabled: setEnabled, ready: function () { return _ready; },
    mount: mount, unmount: unmount, stop: stop, resize: resize,
    setSet: setSet, setView: setView, setTier: setTier, setFocus: setFocus, setOrbit: setOrbit, render: render,
    info: info, stats: stats,
    buildSet: buildSet, sets: sets, setInfo: setInfo, fallbackHTML: fallbackHTML, PIECE_SLOTS: PIECE_SLOTS,
    BASE: BASE, SET_ART: SET_ART, PIECE_KEYS: PIECE_KEYS, BUDGET: BUDGET,
    SEG: SEG, SEG_KIND: SEG_KIND, SEG_CAP: SEG_CAP
  };
})();
