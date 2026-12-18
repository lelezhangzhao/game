/* 数值热更：启动读本地缓存立即生效；异步比对 manifest，有新版则拉取并缓存，下次进入生效 */
XY.Balance = (function () {
  var LS_KEY = 'xy_balance_cache_v2';

  function apiBase() {
    return XY.apiBase();
  }

  function num(v) { return typeof v === 'number' && isFinite(v); }
  function numList(v, len) {
    return Array.isArray(v) && v.length === len && v.every(num);
  }

  /* 仅取白名单字段覆盖，避免脏数据打穿 */
  function apply(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    try {
      if (cfg.heroes) {
        Object.keys(cfg.heroes).forEach(function (id) {
          var base = XY.HEROES[id];
          var patch = cfg.heroes[id];
          if (!base || !patch) return;
          ['hp', 'atk', 'def', 'mdef', 'interval', 'coef'].forEach(function (k) {
            if (num(patch[k])) base[k] = patch[k];
          });
        });
      }
      if (cfg.enemyScale) {
        var es = XY.BALANCE.enemyScale;
        if (num(cfg.enemyScale.hp)) es.hp = cfg.enemyScale.hp;
        if (num(cfg.enemyScale.atk)) es.atk = cfg.enemyScale.atk;
        if (num(cfg.enemyScale.def)) es.def = cfg.enemyScale.def;
      }
      if (cfg.enhance) {
        var en = XY.BALANCE.enhance;
        ['max', 'rateMax', 'rateMin', 'costBase', 'costLv', 'costQuad'].forEach(function (k) {
          if (num(cfg.enhance[k])) en[k] = cfg.enhance[k];
        });
        XY.ENHANCE.max = en.max;
      }
      if (cfg.enemy) {
        var eg = XY.BALANCE.enemy;
        [['D1', 9], ['Dmg1', 9], ['Dv', 8], ['Dmgv', 8]].forEach(function (pair) {
          var k = pair[0];
          if (numList(cfg.enemy[k], pair[1])) eg[k] = cfg.enemy[k].slice();
        });
        ['trialHp', 'trialDmg', 'bossNorm', 'bossPeak'].forEach(function (k) {
          if (num(cfg.enemy[k]) && cfg.enemy[k] > 0) eg[k] = cfg.enemy[k];
        });
      }
      if (cfg.combat) {
        var cb = XY.BALANCE.combat;
        ['armorBase', 'armorLv', 'defBase', 'defLv', 'critDmgOver', 'critDmgCap', 'spdCap', 'magicMix', 'healShare', 'healScale'].forEach(function (k) {
          var ok = k === 'healScale' ? cfg.combat[k] > 0 : cfg.combat[k] >= 0;
          if (num(cfg.combat[k]) && ok) cb[k] = cfg.combat[k];
        });
      }
      if (cfg.level) {
        var lv = XY.BALANCE.level;
        if (num(cfg.level.perLevel) && cfg.level.perLevel >= 0) { lv.perLevel = XY.LEVEL.perLevel = cfg.level.perLevel; }
        if (num(cfg.level.breakStep) && cfg.level.breakStep >= 0) { lv.breakStep = XY.LEVEL.breakStep = cfg.level.breakStep; }
        if (num(cfg.level.breakEvery) && cfg.level.breakEvery >= 1) { lv.breakEvery = XY.LEVEL.breakEvery = Math.floor(cfg.level.breakEvery); }
      }
      if (cfg.econ) {
        var ec = XY.BALANCE.econ;
        ['clearBase', 'clearLv', 'failBack'].forEach(function (k) {
          if (num(cfg.econ[k])) ec[k] = cfg.econ[k];
        });
      }
      var ssScale = cfg.slotSetScale, ssPair = cfg.slotSetPair;
      if (cfg.slotSet && typeof cfg.slotSet === 'object') {
        if (ssScale == null) ssScale = cfg.slotSet.scale;
        if (ssPair == null) ssPair = cfg.slotSet.pair;
      }
      if (num(ssScale) && ssScale >= 0) XY.BALANCE.slotSetScale = ssScale;
      if (num(ssPair) && ssPair >= 0) XY.BALANCE.slotSetPair = ssPair;
      if (cfg.elemRate) {
        if (num(cfg.elemRate.strong)) XY.ELEM_RATE.strong = cfg.elemRate.strong;
        if (num(cfg.elemRate.weak)) XY.ELEM_RATE.weak = cfg.elemRate.weak;
      }
      if (cfg.skills && (cfg.skills.mode === 'gear' || cfg.skills.mode === 'hero')) {
        XY.BALANCE.skills = XY.BALANCE.skills || { mode: 'gear' };
        XY.BALANCE.skills.mode = cfg.skills.mode;
      }
      return true;
    } catch (e) { return false; }
  }

  function loadCache() {
    var raw = null;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) {}
    if (!raw) return 0;
    try {
      var pack = JSON.parse(raw);
      if (pack && pack.config && apply(pack.config)) return pack.version || 0;
    } catch (e) {}
    return 0;
  }

  function check() {
    var cachedVer = 0;
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) cachedVer = parseInt((JSON.parse(raw) || {}).version, 10) || 0;
    } catch (e) {}
    fetch(apiBase() + '/config/manifest')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) {
        if (!m || !(m.version > cachedVer)) return null;
        var entry = null;
        (m.files || []).forEach(function (f) { if (f && f.name === 'balance') entry = f; });
        if (!entry) return null;
        var url = entry.url || ('/config/file/balance.json');
        return fetch(apiBase() + url)
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (cfg) {
            if (!cfg) return null;
            try {
              localStorage.setItem(LS_KEY, JSON.stringify({ version: m.version, config: cfg }));
            } catch (e) {}
            if (XY.UI && XY.UI.toast) XY.UI.toast('数值配置 v' + m.version + ' 已更新，下次进入生效');
            return cfg;
          });
      })
      .catch(function () {});
  }

  loadCache();

  return { apply: apply, check: check, loadCache: loadCache, apiBase: apiBase };
})();
