/* 入口：boot + 壳层基础能力（屏幕常亮 / 返回键 / 前后台 / 全局错误兜底） */
(function () {
  var lastBackAt = 0;

  function safeToast(text) {
    try { if (window.XY && XY.UI && XY.UI.toast) XY.UI.toast(text); } catch (e) {}
  }

  /* 全局错误兜底：异常不再静默冻结 */
  window.onerror = function (msg) {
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

  function boot() {
    XY.State.load();
    XY.UI.init();
    XY.Cloud.init();
    XY.Balance.check();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
