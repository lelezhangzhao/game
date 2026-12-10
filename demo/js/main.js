/* 入口 */
(function () {
  function boot() {
    XY.State.load();
    XY.UI.init();
    XY.Cloud.init();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
