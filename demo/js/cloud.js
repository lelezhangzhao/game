/* 云端：账号 / 云存档 / 排行榜 / 公告 / 配置版本（后端 /xiyou/api/v1） */
XY.Cloud = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var LS_AUTH = 'xy_auth_v1';
  var LS_DEV = 'xy_device_v1';
  var REV_KEY = 'xy_cloud_rev_';
  var SEASON = 's1';

  var state = {
    auth: null,      // { access_token, refresh_token, username }
    tab: 'account',  // account | save | rank
    notices: null,   // null = 未拉取
    manifest: null,
    cloud: null,     // GET /save 的结果
    conflict: null,  // 409 冲突详情 { revision, payload }
    rank: null,
    rankLoading: false,
    busy: false
  };

  /* ---------- 基础 ---------- */
  function apiBase() {
    var path = location.pathname || '';
    if (path.indexOf('/xiyou') === 0) return '/xiyou/api/v1';
    if (/makefuturable\.xyz$/.test(location.hostname || '')) return '/xiyou/api/v1';
    // Capacitor App 壳：https://localhost / capacitor://localhost
    if (location.hostname === 'localhost' && (location.protocol === 'https:' || location.protocol === 'capacitor:')) return 'https://makefuturable.xyz/xiyou/api/v1';
    return 'http://127.0.0.1:8011/api/v1';
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtTime(iso) {
    return iso ? String(iso).slice(0, 16).replace('T', ' ') : '';
  }

  function deviceId() {
    var id = localStorage.getItem(LS_DEV);
    if (!id) {
      id = 'web-' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(LS_DEV, id); } catch (e) {}
    }
    return id;
  }

  function loadAuth() {
    try { state.auth = JSON.parse(localStorage.getItem(LS_AUTH) || 'null'); } catch (e) { state.auth = null; }
  }

  function saveAuth(pair) {
    state.auth = {
      access_token: pair.access_token,
      refresh_token: pair.refresh_token,
      username: (pair.user && pair.user.username) || (state.auth && state.auth.username) || ''
    };
    try { localStorage.setItem(LS_AUTH, JSON.stringify(state.auth)); } catch (e) {}
  }

  function revFor() { return parseInt(localStorage.getItem(REV_KEY + (state.auth ? state.auth.username : '')) || '0', 10) || 0; }
  function setRev(v) { try { localStorage.setItem(REV_KEY + (state.auth ? state.auth.username : ''), String(v)); } catch (e) {} }

  /* ---------- 请求（401 自动 refresh 重试一次） ---------- */
  function request(method, path, body, retried) {
    var headers = { 'Content-Type': 'application/json' };
    if (state.auth && state.auth.access_token) headers.Authorization = 'Bearer ' + state.auth.access_token;
    return fetch(apiBase() + path, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (resp) {
      return resp.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) {}
        if (resp.status === 401 && !retried && state.auth && state.auth.refresh_token) {
          return refreshToken().then(function () { return request(method, path, body, true); });
        }
        if (!resp.ok) {
          var detail = data && data.detail;
          var err = new Error(typeof detail === 'string' ? detail : (detail && detail.message) || ('HTTP ' + resp.status));
          err.status = resp.status;
          err.detail = detail;
          throw err;
        }
        return data;
      });
    });
  }

  function refreshToken() {
    return fetch(apiBase() + '/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: state.auth.refresh_token })
    }).then(function (resp) {
      if (!resp.ok) { logout(); throw new Error('登录已过期，请重新登录'); }
      return resp.json().then(function (pair) { saveAuth(pair); });
    });
  }

  function logout() {
    state.auth = null;
    state.cloud = null;
    state.conflict = null;
    try { localStorage.removeItem(LS_AUTH); } catch (e) {}
  }

  /* ---------- 账号 ---------- */
  function submitAuth(which) {
    if (state.busy) return;
    var u = $('cloud-user').value.trim();
    var p = $('cloud-pass').value;
    var msg = $('cloud-msg');
    if (!u || !p) { msg.textContent = '请输入用户名与密码'; return; }
    state.busy = true;
    msg.textContent = which === 'register' ? '注册中…' : '登录中…';
    request('POST', '/auth/' + which, { username: u, password: p })
      .then(function (pair) {
        saveAuth(pair);
        state.conflict = null;
        XY.UI.toast(which === 'register' ? '注册成功，已登录' : '登录成功：' + state.auth.username);
        renderBody();
        loadCloudSave();
      })
      .catch(function (err) {
        msg.textContent = err.status ? err.message : '无法连接云端（离线也能单机玩）';
      })
      .then(function () { state.busy = false; });
  }

  /* ---------- 云存档 ---------- */
  function applyPayload(raw) {
    var data;
    try { data = JSON.parse(raw); } catch (e) { XY.UI.toast('云端存档解析失败'); return false; }
    XY.Battle.stop();
    var S = XY.State.reset();
    Object.keys(data).forEach(function (k) { S[k] = data[k]; });
    S.stage = Math.min(Math.max(1, parseInt(S.stage, 10) || 1), XY.STAGES.length);
    S.maxStage = Math.min(Math.max(1, parseInt(S.maxStage, 10) || 1), XY.STAGES.length);
    XY.State.save();
    XY.UI.showOverlay();
    XY.UI.renderHud();
    return true;
  }

  function doPush(revision, quiet) {
    var payload = JSON.stringify(XY.State.get());
    return request('PUT', '/save', {
      slot: 1,
      payload: payload,
      revision: revision === undefined ? revFor() : revision,
      device_id: deviceId()
    }).then(function (r) {
      setRev(r.revision);
      state.conflict = null;
      if (!quiet) XY.UI.toast('已上传云存档（第 ' + r.revision + ' 版）');
      loadCloudSave();
      return r;
    });
  }

  function doPull() {
    return request('GET', '/save?slot=1').then(function (r) {
      state.cloud = r;
      if (!r.revision || !r.payload) { XY.UI.toast('云端还没有存档'); renderBody(); return; }
      XY.UI.confirmSheet('用云端存档（第 ' + r.revision + ' 版）覆盖本地进度？', function () {
        if (applyPayload(r.payload)) {
          setRev(r.revision);
          state.conflict = null;
          XY.UI.toast('已恢复云端存档');
        }
        renderBody();
      });
    });
  }

  function handlePushError(err) {
    if (err.status === 409 && err.detail && typeof err.detail === 'object') {
      state.conflict = err.detail;
      XY.UI.toast('云端存档有新版本，请选择覆盖方向');
      renderBody();
      return;
    }
    XY.UI.toast(err.status ? err.message : '无法连接云端');
  }

  function loadCloudSave() {
    if (!state.auth) return;
    request('GET', '/save?slot=1').then(function (r) {
      state.cloud = r;
      if (state.tab === 'save' && !$('sheet-cloud').hidden) renderBody();
    }).catch(function () {});
  }

  /* 通关自动上传（失败静默；冲突提示去面板处理） */
  function autoSync() {
    if (!state.auth || state.busy) return;
    doPush(undefined, true).catch(function (err) {
      if (err.status === 409 && err.detail && typeof err.detail === 'object') {
        state.conflict = err.detail;
        XY.UI.toast('云端存档有更新，去「云端」处理');
      }
    });
  }

  function hookAutoSync() {
    var prev = XY.Battle.hooks.end;
    XY.Battle.hooks.end = function (result) {
      if (prev) prev(result);
      if (result && result.win) autoSync();
    };
  }

  /* ---------- 排行榜 ---------- */
  function loadRank() {
    if (state.rankLoading) return;
    state.rankLoading = true;
    request('GET', '/leaderboard?metric=power&season=' + SEASON + '&limit=10')
      .then(function (r) { state.rank = r.items || []; })
      .catch(function () { state.rank = state.rank || []; })
      .then(function () {
        state.rankLoading = false;
        if (state.tab === 'rank' && !$('sheet-cloud').hidden) renderBody();
      });
  }

  function reportPower() {
    request('POST', '/leaderboard/report', { metric: 'power', season: SEASON, value: XY.State.teamPower() })
      .then(function (r) {
        XY.UI.toast('已上报战力 ' + r.value);
        state.rank = null;
        loadRank();
        renderBody();
      })
      .catch(function (err) { XY.UI.toast(err.status ? err.message : '无法连接云端'); });
  }

  /* ---------- 公告 / 配置版本 ---------- */
  function loadNotices() {
    request('GET', '/notice').then(function (r) {
      state.notices = r.items || [];
      if (state.notices.length) {
        var key = String(state.notices[0].id || state.notices[0].title);
        var seen = sessionStorage.getItem('xy_notice_seen');
        if (seen !== key) {
          sessionStorage.setItem('xy_notice_seen', key);
          XY.UI.toast('公告 · ' + state.notices[0].title);
        }
      }
      if (state.tab === 'account' && !$('sheet-cloud').hidden) renderBody();
    }).catch(function () { state.notices = []; });
  }

  function loadManifest() {
    request('GET', '/config/manifest').then(function (r) {
      state.manifest = r;
      $('cloud-note').textContent = '配置 v' + r.version + (r.updated_at ? ' · ' + r.updated_at : '');
    }).catch(function () {
      $('cloud-note').textContent = '云端未连接 · 单机可玩';
    });
  }

  /* ---------- 渲染 ---------- */
  function renderTabs() {
    var tabs = $('cloud-tabs');
    if (!tabs) return;
    tabs.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.tab === state.tab);
    });
  }

  function renderBody() {
    var body = $('cloud-body');
    if (!body) return;
    if (state.tab === 'save') renderSave(body);
    else if (state.tab === 'rank') renderRank(body);
    else renderAccount(body);
  }

  function renderAccount(body) {
    var html = '';
    if (state.auth) {
      html += '<div class="cloud-card">' +
        '<div class="kv"><span>已登录</span><b>' + esc(state.auth.username) + '</b></div>' +
        '<div class="kv"><span>本地进度</span><b>第 ' + XY.State.get().stage + ' 难 · 战力 ' + XY.State.teamPower() + '</b></div>' +
        '<div class="cloud-actions"><button id="cloud-logout">退出登录</button></div>' +
        '</div>';
    } else {
      html += '<div class="cloud-form">' +
        '<input id="cloud-user" autocomplete="username" maxlength="32" placeholder="用户名（3–32 位字母数字下划线）">' +
        '<input id="cloud-pass" type="password" autocomplete="current-password" maxlength="72" placeholder="密码（8–72 位）">' +
        '<div class="cloud-row">' +
          '<button class="ghost" id="cloud-register">注 册</button>' +
          '<button class="primary" id="cloud-login">登 录</button>' +
        '</div>' +
        '<div class="cloud-msg" id="cloud-msg"></div>' +
        '<div class="cloud-empty">登录后可上传 / 恢复云存档、上战力榜；不登录也能继续单机玩。</div>' +
        '</div>';
    }
    html += '<div class="notice-list">';
    if (state.notices === null) {
      html += '<div class="cloud-empty">公告加载中…</div>';
    } else if (state.notices.length) {
      state.notices.slice(0, 3).forEach(function (n) {
        html += '<div class="n-title">公告 · ' + esc(n.title) + '</div><div class="n-body">' + esc(n.body) + '</div>';
      });
    } else {
      html += '<div class="cloud-empty">暂无公告</div>';
    }
    html += '</div>';
    body.innerHTML = html;

    var login = $('cloud-login');
    var reg = $('cloud-register');
    var out = $('cloud-logout');
    if (login) login.addEventListener('click', function () { submitAuth('login'); });
    if (reg) reg.addEventListener('click', function () { submitAuth('register'); });
    if (out) out.addEventListener('click', function () { logout(); XY.UI.toast('已退出登录'); renderBody(); });
  }

  function renderSave(body) {
    if (!state.auth) {
      body.innerHTML = '<div class="cloud-empty">登录后可用云存档：整包进度上传 / 恢复，带版本号防覆盖。</div>';
      return;
    }
    var st = XY.State.get();
    var c = state.cloud;
    var html = '<div class="cloud-card">' +
      '<div class="kv"><span>本地进度</span><b>第 ' + st.stage + ' 难 · 战力 ' + XY.State.teamPower() + '</b></div>' +
      '<div class="kv"><span>云端存档</span><b>' + (c === null ? '查询中…' : (c.revision ? '第 ' + c.revision + ' 版 · ' + fmtTime(c.updated_at) : '还没有云存档')) + '</b></div>' +
      '<div class="kv"><span>本地记录的版本</span><b>' + revFor() + '</b></div>';
    if (state.conflict) {
      html += '<div class="hintline" style="color:var(--accent)">云端有更新的存档（第 ' + state.conflict.revision + ' 版），选一个方向：</div>' +
        '<div class="cloud-actions">' +
          '<button id="cloud-take-remote" class="main">用云端覆盖本地</button>' +
          '<button id="cloud-force-push">用本地覆盖云端</button>' +
        '</div>';
    }
    html += '<div class="cloud-actions">' +
      '<button id="cloud-push">上传到云端</button>' +
      '<button id="cloud-pull">从云端恢复</button>' +
      '</div>' +
      '<div class="hintline">登录状态下通关自动上传；冲突时以上方选择为准。</div>' +
      '</div>';
    body.innerHTML = html;

    var push = $('cloud-push');
    var pull = $('cloud-pull');
    var takeRemote = $('cloud-take-remote');
    var forcePush = $('cloud-force-push');
    if (push) push.addEventListener('click', function () { doPush().catch(handlePushError); });
    if (pull) pull.addEventListener('click', function () { doPull().catch(function () { XY.UI.toast('无法连接云端'); }); });
    if (takeRemote) takeRemote.addEventListener('click', function () {
      if (!state.conflict) return;
      var c = state.conflict;
      XY.UI.confirmSheet('用云端第 ' + c.revision + ' 版覆盖本地进度？', function () {
        if (applyPayload(c.payload)) {
          setRev(c.revision);
          state.conflict = null;
          XY.UI.toast('已用云端存档覆盖本地');
        }
        loadCloudSave();
        renderBody();
      });
    });
    if (forcePush) forcePush.addEventListener('click', function () {
      if (!state.conflict) return;
      doPush(state.conflict.revision).catch(handlePushError);
    });
  }

  function renderRank(body) {
    if (state.rank === null && !state.rankLoading) loadRank();
    var html = '<div class="cloud-card">' +
      '<div class="kv"><span>赛季</span><b>' + SEASON + ' · 战力榜</b></div>' +
      (state.auth
        ? '<div class="kv"><span>我的战力</span><b>' + XY.State.teamPower() + '</b></div>' +
          '<div class="cloud-actions"><button id="cloud-report" class="main">上报我的战力</button></div>'
        : '<div class="hintline">登录后可上报战力参与排行。</div>') +
      '</div>';
    if (state.rank === null) {
      html += '<div class="cloud-empty">榜单加载中…</div>';
    } else if (!state.rank.length) {
      html += '<div class="cloud-empty">还没有人上榜，来做第一个。</div>';
    } else {
      html += '<ol class="rank-list">';
      state.rank.forEach(function (it) {
        var me = state.auth && it.username === state.auth.username;
        html += '<li class="' + (me ? 'me' : '') + '">' +
          '<span class="no">' + it.rank + '</span>' +
          '<span class="nm">' + esc(it.username) + (me ? '（我）' : '') + '</span>' +
          '<span class="v">' + it.value + '</span></li>';
      });
      html += '</ol>';
    }
    body.innerHTML = html;
    var btn = $('cloud-report');
    if (btn) btn.addEventListener('click', reportPower);
  }

  /* ---------- 入口 ---------- */
  function open() {
    renderTabs();
    $('sheet-cloud').hidden = false;
    if (state.notices === null) loadNotices();
    if (state.tab === 'save') loadCloudSave();
    if (state.tab === 'rank') loadRank();
    renderBody();
  }

  function init() {
    loadAuth();
    var btn = $('btn-cloud');
    if (btn) btn.addEventListener('click', open);
    var tabs = $('cloud-tabs');
    if (tabs) {
      tabs.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          state.tab = b.dataset.tab;
          renderTabs();
          if (state.tab === 'save') loadCloudSave();
          if (state.tab === 'rank') loadRank();
          renderBody();
        });
      });
    }
    hookAutoSync();
    loadManifest();
    loadNotices();
  }

  return { init: init, apiBase: apiBase };
})();
