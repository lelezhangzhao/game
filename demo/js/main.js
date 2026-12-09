/* 入口 */
(function () {
  function boot() {
    XY.State.load();
    XY.UI.init();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
