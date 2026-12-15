/* 入口：boot + 壳层基础能力（屏幕常亮 / 返回键 / 前后台 / 全局错误兜底） */
(function () {
  var lastBackAt = 0;

  function safeToast(text) {
    try { if (window.XY && XY.UI && XY.UI.toast) XY.UI.toast(text); } catch (e) {}
  }

  /* 全局错误兜底：异常不再静默冻结 */
  window.onerror = function (msg) {
    try { if (window.XY) window.XY.LAST_ERROR = String(msg); } catch (e) {}
    safeToast('出了点状况：' + msg);
  };
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    safeToast('异步异常：' + ((r && r.message) || r || '未知'));
  });

  /* 屏幕常亮：App 内由原生 FLAG_KEEP_SCREEN_ON 兜底，浏览器用 Wake Lock */
  var wakeLock = null;
  function keepAwake(on) {
    if (!navigator.wakeLock) return;
    if (on) {
      if (wakeLock) return;
      try {
        navigator.wakeLock.request('screen').then(function (wl) {
          wakeLock = wl;
          wl.addEventListener('release', function () { wakeLock = null; });
        })['catch'](function () {});
      } catch (e) {}
    } else if (wakeLock) {
      try { wakeLock.release(); } catch (e) {}
      wakeLock = null;
    }
  }

  function battling() {
    return !!(window.XY && XY.Battle && XY.Battle.isBattling && XY.Battle.isBattling());
  }

  /* 切后台/锁屏：战斗暂停 + 立即落盘 */
  function onHide() {
    try { if (window.XY && XY.State) XY.State.save(); } catch (e) {}
    if (battling()) { try { XY.Battle.pause(); } catch (e) {} }
  }
  function onShow() {
    // 后台暂停过：弹暂停遮罩，等玩家点「继续」
    if (battling() && XY.Battle.isPaused && XY.Battle.isPaused()) {
      try { document.getElementById('pause-veil').hidden = false; } catch (e) {}
    }
    if (battling()) keepAwake(true);
  }

  /* App 返回键：返回 'exit' 时原生退出，'handled' 留在应用内 */
  function onBack() {
    try {
      var confirmEl = document.getElementById('sheet-confirm');
      if (confirmEl && !confirmEl.hidden) {
        var cancel = document.getElementById('btn-confirm-cancel');
        if (cancel) cancel.click();
        return 'handled';
      }
      var open = document.querySelectorAll('.sheet:not([hidden])');
      if (open.length) {
        for (var i = open.length - 1; i >= 0; i--) {
          var x = open[i].querySelector('[data-close]');
          if (x) x.click(); else open[i].hidden = true;
          if (open[i].id === 'sheet-result' && XY.UI && XY.UI.showOverlay) XY.UI.showOverlay();
        }
        return 'handled';
      }
      if (battling()) {
        XY.Battle.pause();
        XY.UI.confirmSheet('退出战斗？本场进度作废（通关才有银两结算）。', function () {
          XY.Battle.stop();
          XY.UI.showOverlay();
        });
        return 'handled';
      }
      var now = Date.now();
      if (now - lastBackAt < 2000) return 'exit';
      lastBackAt = now;
      safeToast('再按一次退出');
    } catch (e) {}
    return 'handled';
  }

  window.XY = window.XY || {};
  XY.Native = {
    onBack: onBack,
    onAppPause: onHide,
    onAppResume: onShow,
    keepAwake: keepAwake,
    app: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
  };

  /* 本地设置：音效 / 震动，持久化到 localStorage（震动只存状态，暂不接逻辑） */
  var SETTINGS_KEY = 'xy_settings_v1';
  var settings = { sound: true, vibrate: true };
  XY.Settings = {
    get: function () { return settings; },
    load: function () {
      try {
        var raw = localStorage.getItem(SETTINGS_KEY);
        var o = raw ? JSON.parse(raw) : null;
        if (o && typeof o.sound === 'boolean') settings.sound = o.sound;
        if (o && typeof o.vibrate === 'boolean') settings.vibrate = o.vibrate;
      } catch (e) {}
      return settings;
    },
    save: function () {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
    },
    apply: function () {
      try { if (XY.Sound && XY.Sound.setOn) XY.Sound.setOn(settings.sound); } catch (e) {}
    }
  };

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onHide(); else onShow();
  });
  window.addEventListener('pagehide', onHide);

  /* 音效解锁：移动端 AudioContext 需首次用户手势后才能播放 */
  var soundUnlocked = false;
  function unlockSound() {
    if (soundUnlocked) return;
    soundUnlocked = true;
    try { if (XY.Sound && XY.Sound.unlock) XY.Sound.unlock(); } catch (e) {}
    document.removeEventListener('touchstart', unlockSound);
    document.removeEventListener('mousedown', unlockSound);
    document.removeEventListener('keydown', unlockSound);
  }
  document.addEventListener('touchstart', unlockSound);
  document.addEventListener('mousedown', unlockSound);
  document.addEventListener('keydown', unlockSound);

  /* 性能观测：?fps=1 时右上角显示 fps / 近 5 秒帧时间 p95 / JS 堆 */
  function initFpsMeter() {
    if (!/[?&]fps=1(?:&|$)/.test(location.search)) return;
    var el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:4px;right:4px;z-index:9999;font-family:ui-monospace,Menlo,monospace;font-size:10px;line-height:1.4;color:#2b2620;background:rgba(246,243,234,.72);border:1px solid rgba(138,106,28,.35);padding:2px 5px;pointer-events:none;white-space:pre;text-align:right;';
    document.body.appendChild(el);

    var frames = [];
    var last = 0;
    function loop(ts) {
      if (last) frames.push({ t: ts, d: ts - last });
      last = ts;
      if (frames.length > 600) frames.shift();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    setInterval(function () {
      var now = performance.now();
      var recent = [], span5 = [];
      for (var i = 0; i < frames.length; i++) {
        var age = now - frames[i].t;
        if (age <= 1000) recent.push(frames[i].d);
        if (age <= 5000) span5.push(frames[i].d);
      }
      var fps = 0;
      if (recent.length) {
        var sum = 0;
        for (var j = 0; j < recent.length; j++) sum += recent[j];
        fps = Math.round(1000 / (sum / recent.length));
      }
      span5.sort(function (a, b) { return a - b; });
      var p95 = span5.length ? span5[Math.min(span5.length - 1, Math.ceil(span5.length * 0.95) - 1)] : 0;
      var text = 'FPS ' + fps + ' · p95 ' + p95.toFixed(1) + 'ms';
      if (window.performance && performance.memory && performance.memory.usedJSHeapSize) {
        text += ' · 堆 ' + (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + 'MB';
      }
      el.textContent = text;
    }, 500);
  }

  function boot() {
    XY.State.load();
    XY.Settings.load();
    XY.Settings.apply();
    XY.UI.init();
    XY.Cloud.init();
    XY.Balance.check();
    initFpsMeter();
    try {
      var cur = XY.State.get().stage || 1;
      XY.Scene.preload(cur);
      var total = (XY.STAGES && XY.STAGES.length) || 9;
      for (var i = 1; i <= total; i++) if (i !== cur) XY.Scene.preload(i);
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
