/* 数值热更：启动读本地缓存立即生效；异步比对 manifest，有新版则拉取并缓存，下次进入生效 */
XY.Balance = (function () {
  var LS_KEY = 'xy_balance_cache_v1';

  function apiBase() {
    var path = location.pathname || '';
    if (path.indexOf('/xiyou') === 0) return '/xiyou/api/v1';
    if (/makefuturable\.xyz$/.test(location.hostname || '')) return '/xiyou/api/v1';
    // Capacitor App 壳：https://localhost / capacitor://localhost
    if (location.hostname === 'localhost' && (location.protocol === 'https:' || location.protocol === 'capacitor:')) return 'https://makefuturable.xyz/xiyou/api/v1';
    return 'http://127.0.0.1:8011/api/v1';
  }

  function num(v) { return typeof v === 'number' && isFinite(v); }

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
      if (cfg.econ) {
        var ec = XY.BALANCE.econ;
        ['clearBase', 'clearLv', 'failBack'].forEach(function (k) {
          if (num(cfg.econ[k])) ec[k] = cfg.econ[k];
        });
      }
      if (cfg.elemRate) {
        if (num(cfg.elemRate.strong)) XY.ELEM_RATE.strong = cfg.elemRate.strong;
        if (num(cfg.elemRate.weak)) XY.ELEM_RATE.weak = cfg.elemRate.weak;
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
