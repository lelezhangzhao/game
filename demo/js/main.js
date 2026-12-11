/* 入口 */
(function () {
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
