(() => {
  const audioDefaults = {masterVolume:100, musicVolume:100, battleVolume:100, ambientVolume:100, uiVolume:100,
    dynamicMusic:true, bossIntro:true, lowPerf:false};
  const settings = {...audioDefaults, v:3, sound:true, music:true, vibrate:true, auto:true, formation:'锋矢', speed:2, skillTheme:'ink'};
  const key = 'xy_settings_v1';
  let restoredAuto = false;
  const urlSoundOff = /[?&]sound=0(?:&|$)/.test(location.search);
  const urlMusicOff = /[?&]music=0(?:&|$)/.test(location.search);
  try {
    const old = JSON.parse(localStorage.getItem(key));
    const oldV = Number(old?.v) || 0;
    const legacyAuto = !!old && oldV < 2;
    const legacySpeed = !!old && oldV < 3;
    for (const k of ['sound','vibrate','auto']) if (typeof old?.[k] === 'boolean') settings[k] = old[k];
    for (const [k, value] of Object.entries(audioDefaults)) {
      const v = old?.[k];
      if (typeof value === 'boolean' && typeof v === 'boolean') settings[k] = v;
      if (typeof value === 'number' && Number.isFinite(v)) settings[k] = Math.max(0, Math.min(100, Math.round(v)));
    }
    if (typeof old?.music === 'boolean') settings.music = old.music;
    else if (old && old.sound === false) settings.music = false;
    if (['锋矢','雁行','龟甲','锥形'].includes(old?.formation)) settings.formation = old.formation;
    if (legacySpeed) {
      const mapped = {1:2, 2:4, 3:6}[old?.speed];
      if (mapped) settings.speed = mapped;
    } else if ([2,4,6].includes(old?.speed)) settings.speed = old.speed;
    if (!['ink','dunhuang','glaze'].includes(old?.skillTheme)) settings.skillTheme = 'ink'; else settings.skillTheme = old.skillTheme;
    // v1 版本点选头像会误把「自动托管」持久化关闭：首次迁移一次性恢复自动施法。
    if (legacyAuto && old.auto === false) { settings.auto = true; restoredAuto = true; }
    if (!!old && oldV < 3) {
      try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
    }
  } catch {}
  // URL 静音是启动种子：优先级高于本地旧档，避免启动 setOn 把它覆盖回去。
  if (urlSoundOff) settings.sound = false;
  if (urlMusicOff) settings.music = false;
  XY.Settings = {
    get: () => settings,
    resetAudio() { Object.assign(settings, audioDefaults); this.save(); },
    save() {
      XY.Music?.configure?.(settings);
      XY.Sound.setOn(settings.sound);
      XY.Music?.setOn(settings.music);
      try { localStorage.setItem(key, JSON.stringify(settings)); }
      catch { XY.UI.toast('设置无法写入，请检查存储空间'); }
    }
  };
  let lastBack = 0, lock;
  async function keepAwake(on) {
    if (!on) { lock?.release(); lock = null; return; }
    if (!navigator.wakeLock || lock || document.hidden) return;
    try {
      const token = await navigator.wakeLock.request('screen');
      if (!XY.Battle.isBattling()) return token.release();
      lock = token;
      token.onrelease = () => { if (token === lock) lock = null; };
    } catch {}
  }
  function pause() {
    if (XY.Battle.isBattling()) XY.Battle.pause();
    XY.Music?.suspend('lifecycle');
    keepAwake(false);
  }
  function resume() {
    XY.Music?.resume('lifecycle');
    if (XY.Battle.isBattling()) keepAwake(true);
  }
  XY.Native = {
    app: !!window.Capacitor?.isNativePlatform?.(), keepAwake,
    onAppPause:pause, onAppResume:resume,
    onBack() {
      if (XY.Battle.isBattling()) XY.Battle.pause();
      else if (!XY.UI.back()) {
        if (Date.now() - lastBack < 2000) return 'exit';
        lastBack = Date.now(); XY.UI.toast('再按一次退出');
      }
      return 'handled';
    }
  };
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
  window.addEventListener('pagehide', pause);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') XY.Native.onBack(); });
  document.addEventListener('pointerdown', () => {
    XY.Sound.unlock(); XY.Music?.unlock();
    if (XY.Music?.status?.().desired === 'title') {
      setTimeout(() => { if (XY.Music.status().desired === 'title') XY.Music.scene('start'); }, 3000);
    }
  }, {once:true});
  document.addEventListener('click', e => {
    if (settings.vibrate && e.target.closest('button')) navigator.vibrate?.(10);
  }, true);
  window.addEventListener('error', e => { XY.LAST_ERROR = e.message; XY.UI.toast('运行异常：' + e.message); });
  window.addEventListener('unhandledrejection', e => XY.UI.toast('操作未完成：' + (e.reason?.message || '请重试')));
  XY.Music?.configure?.(settings);
  XY.Sound.setOn(settings.sound);
  XY.Music?.setOn(settings.music);
  XY.State.load();
  if (XY.Meta && XY.Meta.boot) {
    XY.Meta.boot(XY.State.get());
    XY.State.save();
  }
  if (XY.SkillIcon && XY.SkillIcon.setTheme) XY.SkillIcon.setTheme(settings.skillTheme);
  XY.UI.home();
  if (!XY.State.get?.()?.run) XY.Music?.scene?.('title');
  if (restoredAuto) XY.UI.toast('已恢复自动施法 · 可在「我的」切换');
  XY.Cloud.init();
  XY.Balance.check();
})();
