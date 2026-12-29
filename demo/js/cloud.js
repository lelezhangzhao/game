/* 一个账号一个档位。进度、基准版本和待同步标记必须在同一次 setItem 中提交。 */
XY.Cloud = (function () {
  'use strict';
  const AUTH = 'xy_auth_v1', OLD = 'xy_demo_v1', DEVICE = 'xy_device_v1';
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = text => XY.UI && XY.UI.toast(text);
  const battling = () => XY.Battle && XY.Battle.isBattling && XY.Battle.isBattling();
  let tab = 'account', back, notices, ranks, initialized = false, loggingIn = false;
  let session = createSession(readAuth());

  function parse(raw) {
    try { return JSON.parse(raw); } catch (_) { return null; }
  }

  function readAuth() {
    try {
      const a = parse(localStorage.getItem(AUTH));
      return a && a.username && a.access_token ? a : null;
    } catch (_) { return null; }
  }

  function createSession(auth) {
    return {
      auth, key: 'xy_demo_v2:' + (auth ? 'user:' + auth.username : 'guest'),
      record: null, loaded: false, error: '', busy: false, timer: 0, expired: false,
      remote: null, offline: false, message: ''
    };
  }

  function payload(raw) {
    const s = parse(raw);
    return s && typeof s === 'object' && !Array.isArray(s) && Number.isInteger(s.stage) && s.stage > 0 ? s : null;
  }

  function validRemote(r) {
    return r && Number.isSafeInteger(r.revision) && r.revision >= 0 &&
      (r.revision === 0 ? r.payload === null : !!payload(r.payload));
  }

  function decode(raw) {
    const r = parse(raw);
    return r && payload(r.payload) && Number.isSafeInteger(r.revision) && r.revision >= 0 &&
      typeof r.dirty === 'boolean' && (!r.conflict || validRemote(r.conflict)) ? r : null;
  }

  function commit(s, record) {
    try {
      const old = localStorage.getItem(s.key);
      const serialized = JSON.stringify(record);
      if (decode(old) && (!s.record || s.record.payload !== record.payload)) {
        localStorage.setItem(s.key + ':bak', old);
      } else if (!old && !localStorage.getItem(s.key + ':bak')) {
        localStorage.setItem(s.key + ':bak', serialized);
      }
      localStorage.setItem(s.key, serialized);
      s.record = record;
      s.error = '';
      return true;
    } catch (_) {
      if (!s.error) toast('存档写入失败，请检查可用空间或浏览器权限');
      s.error = '保存失败';
      return false;
    }
  }

  function read() {
    const s = session;
    if (s.loaded) return s.record && payload(s.record.payload);
    try {
      const raw = localStorage.getItem(s.key), backup = localStorage.getItem(s.key + ':bak');
      let r = decode(raw);
      if (!r && (raw !== null || backup !== null)) {
        r = decode(backup);
        s.message = r ? '主档损坏，已从备份恢复' : '本地存档损坏，请检查云端备份';
        if (r) {
          r.dirty = true;
          commit(s, r);
        }
      } else if (!r) {
        // 旧版只有一个共享档，首次迁移时固定归属，不随下一次登录复制。
        const legacy = localStorage.getItem(OLD), bak = localStorage.getItem(OLD + '_bak');
        const owner = localStorage.getItem(OLD + ':owner');
        if ((legacy !== null || bak !== null) && (!owner || owner === s.key)) {
          const source = payload(legacy) ? legacy : bak;
          if (payload(source)) {
            r = { payload: source, revision: 0, dirty: true, time: Date.now() };
            s.record = r;
            localStorage.setItem(OLD + ':owner', s.key);
            localStorage.setItem(OLD + ':backup', source);
            localStorage.setItem(s.key + ':bak', JSON.stringify(r));
            commit(s, r);
            s.message = payload(legacy) ? '已备份并迁移旧存档' : '已从旧备份恢复';
          } else s.message = '旧存档损坏，已保留原文件';
        }
      }
      s.record = r;
      s.loaded = true;
      return r && payload(r.payload);
    } catch (_) {
      s.error = '存储不可用';
      return s.record && payload(s.record.payload);
    }
  }

  function write(state) {
    const s = session;
    if (!s.loaded) read();
    let raw;
    try { raw = JSON.stringify(state); } catch (_) { return false; }
    if (!s.loaded || !payload(raw)) return false;
    if (!s.error && s.record && s.record.payload === raw) return true;
    const next = Object.assign({ revision: 0 }, s.record, { payload: raw, dirty: true, time: Date.now() });
    if (!commit(s, next)) return false;
    schedule(s, 5000);
    return true;
  }
  XY.Storage = { read, write };

  function status() {
    const s = session;
    if (s.error) return s.error;
    if (!s.auth) return '本机存档';
    if (s.expired) return '请重新登录';
    if (s.record && s.record.conflict) return '存档冲突';
    if (s.busy) return '同步中';
    if (s.record && s.record.dirty) return '待同步';
    if (s.offline) return '离线';
    if (s.record && s.record.revision) return '已同步';
    return s.remote && s.remote.revision ? '待恢复' : '云存档';
  }

  async function request(method, path, body, s, retry = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (s) headers.Authorization = 'Bearer ' + s.auth.access_token;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response, data;
    try {
      response = await fetch(XY.apiBase() + path, {
        method, headers, body: JSON.stringify(body), signal: controller.signal, cache: 'no-store'
      });
      data = await response.json();
    } finally { clearTimeout(timeout); }
    if (s && session !== s) throw new Error('账号已切换');
    if (response.ok) return data;
    if (s && response.status === 401 && retry && s.auth.refresh_token) {
      if (!s.refresh) s.refresh = refresh(s).finally(() => { s.refresh = null; });
      await s.refresh;
      return request(method, path, body, s, false);
    }
    const detail = data.detail;
    const error = new Error(typeof detail === 'string' ? detail : '请求失败 ' + response.status);
    error.status = response.status;
    error.detail = detail;
    throw error;
  }

  async function refresh(s) {
    const pair = await request('POST', '/auth/refresh', { refresh_token: s.auth.refresh_token });
    if (session !== s || pair.user.username !== s.auth.username) throw new Error('账号已切换');
    s.auth = { username: pair.user.username, access_token: pair.access_token, refresh_token: pair.refresh_token };
    if (readAuth()?.username === s.auth.username) localStorage.setItem(AUTH, JSON.stringify(s.auth));
  }

  const eligible = () => !session.expired && session.auth?.username === 'lelezhangzhao';
  const elapsed = () => typeof performance === 'undefined' ? Date.now() : performance.now();

  function ingots() {
    const s = session;
    if (!eligible() || !s.wallet) return null;
    return { ...s.wallet, now: s.wallet.now + Math.floor(elapsed() - s.received) };
  }

  function boost(id) {
    const w = ingots();
    return !!w && w.until[id] > w.now;
  }

  function receive(s, data) {
    if (session !== s) throw new Error('账号已切换');
    const { balance, version, items, until, used, now } = data;
    if (!Number.isSafeInteger(version) || !Number.isFinite(now) || !items || !until || !used) throw new Error('元宝数据异常');
    if (!s.wallet || version >= s.wallet.version) {
      s.wallet = { balance, version, items, until, used, now };
      s.received = elapsed();
    }
    return ingots();
  }

  async function loadIngots() {
    if (!eligible()) throw new Error('当前账号无法使用元宝');
    const s = session;
    if (!s.loading) {
      s.loading = request('GET', '/save/ingots', undefined, s).then(data => receive(s, data))
        .catch(e => { if (e.status === 401) s.expired = true; throw e; })
        .finally(() => { s.loading = null; });
    }
    return s.loading;
  }

  function startSync() {
    if (!eligible()) return sync();
    return Promise.all([sync(), loadIngots().catch(() => {})]);
  }

  function mergeReward(s, id, sent, remote) {
    if (!validRemote(remote) || remote.revision !== sent.revision + 1) throw new Error('奖励存档版本异常');
    const before = payload(sent.payload), after = payload(remote.payload), state = XY.State.get();
    const ticket = id === 'ticket', period = ticket ? 'meritWeek' : 'marketDay';
    const field = ticket ? 'tickets' : id.slice(6), bag = ticket ? 'meta' : 'charms';
    const delta = after[bag][field] - (before[bag][field] || 0);
    const g = state.meta.gacha, limit = after.meta.gacha[period], old = before.meta.gacha[period];
    if (delta !== 1 || !Number.isInteger(limit?.[id])) throw new Error('奖励存档异常');
    // 请求期间可能已消耗道具、购买同类商品或写入战斗断点，只叠加本次奖励和限购。
    const dirty = JSON.stringify(state) !== sent.payload;
    state[bag][field] = (state[bag][field] || 0) + delta;
    if (g[period]?.id === limit.id) {
      const base = old?.id === limit.id ? old[id] || 0 : 0;
      g[period][id] = limit[id] + Math.max(0, (g[period][id] || 0) - base);
    } else if (g[period]?.id === old?.id) {
      g[period] = { id: limit.id, [id]: limit[id] };
    }
    s.remote = remote;
    if (!commit(s, { payload: JSON.stringify(state), revision: remote.revision, dirty, time: Date.now() })) {
      throw new Error('交易已完成，本机保存失败，请检查云端进度');
    }
  }

  async function trade(action, id) {
    const s = session;
    if (!eligible()) throw new Error('当前账号无法使用元宝');
    if (s.trading) throw new Error('交易中，请勿重复操作');
    const reward = action === 'buy' && ['ticket', 'silver5', 'silver10'].includes(id);
    let locked = false;
    s.trading = true;
    try {
      if (!s.wallet) await loadIngots();
      if (session !== s) throw new Error('账号已切换');
      const body = { action, id, version: s.wallet.version };
      if (reward) {
        if (s.busy || s.error || s.record?.conflict) throw new Error('请先完成存档同步');
        locked = s.busy = true;
        clearTimeout(s.timer);
        s.timer = 0;
        if (!write(XY.State.get())) throw new Error('本机保存失败');
        if (s.record.dirty) await push(s, s.record.revision);
        if (session !== s || s.error || s.record.dirty || s.record.payload !== JSON.stringify(XY.State.get())) {
          throw new Error('进度已变化，请同步后重试');
        }
        body.revision = s.record.revision;
      }
      const sent = s.record;
      const data = await request('POST', '/save/ingots', body, s);
      const wallet = receive(s, data);
      if (reward) mergeReward(s, id, sent, data.save);
      return wallet;
    } catch (e) {
      if (session === s && e.status === 401) s.expired = true;
      if (session === s && e.status === 409) {
        if (locked && validRemote(e.detail)) conflict(s, e.detail);
        else if (locked) {
          locked = s.busy = false;
          await sync();
        }
        // 版本冲突只刷新，不用新版本自动重放扣款。
        if (s.loading) await s.loading.catch(() => {});
        if (session === s) await loadIngots().catch(() => {});
      }
      throw e;
    } finally {
      s.trading = false;
      if (locked) {
        s.busy = false;
        if (session === s) {
          renderSave();
          if (s.record?.dirty && !s.error) schedule(s, 5000);
        }
      }
    }
  }

  function switchAccount(pair) {
    if (battling() || session.error) return toast('请先结束战斗并保存进度');
    const auth = pair && { username: pair.user.username, access_token: pair.access_token, refresh_token: pair.refresh_token };
    try {
      if (auth) localStorage.setItem(AUTH, JSON.stringify(auth));
      else localStorage.removeItem(AUTH);
    } catch (_) { return toast('无法保存账号状态'); }
    clearTimeout(session.timer);
    session = createSession(auth);
    XY.Tiangong?.reset();
    XY.State.load();
    tab = auth ? 'save' : 'account';
    render();
    if (auth) { XY.Music?.cue?.('login'); startSync(); }
  }

  async function login(action) {
    if (loggingIn) return;
    const username = $('cloud-user').value.trim(), password = $('cloud-pass').value;
    const msg = $('cloud-msg');
    if (!username || password.length < 8) { msg.textContent = '请输入用户名和至少 8 位密码'; return; }
    loggingIn = true;
    msg.textContent = '请稍候…';
    try {
      const pair = await request('POST', '/auth/' + action, { username, password });
      if (msg === $('cloud-msg')) switchAccount(pair);
    } catch (e) { msg.textContent = e.status ? e.message : '无法连接云端，可继续单机游玩'; }
    finally { loggingIn = false; }
  }

  function schedule(s, delay) {
    if (!initialized || s !== session || !s.auth || s.expired || s.timer || s.busy || s.record?.conflict) return;
    s.timer = setTimeout(() => { s.timer = 0; if (session === s) sync(); }, delay);
  }

  function backupBoth(s, remote) {
    // 与滚动备份分开，避免下一次普通保存抹掉另一端的进度。
    try {
      localStorage.setItem(s.key + ':conflict', JSON.stringify({ local: s.record, remote, time: Date.now() }));
      return true;
    } catch (_) { toast('无法备份两份进度，已暂停同步'); return false; }
  }

  function conflict(s, remote) {
    if (!validRemote(remote)) throw new Error('云端存档损坏');
    s.remote = remote;
    if (!backupBoth(s, remote)) { s.message = '备份空间不足，已暂停同步'; return; }
    if (commit(s, { ...s.record, conflict: remote })) toast('两份进度不一致，请到存档页选择');
  }

  function restore(s, remote) {
    if (battling() || s.error || !remote?.revision || !validRemote(remote)) return toast('现在无法恢复进度');
    if (s.record && !backupBoth(s, remote)) return;
    if (!commit(s, { payload: remote.payload, revision: remote.revision, dirty: false, time: Date.now() })) return;
    XY.State.load();
    toast('已恢复云端进度');
    render();
  }

  async function push(s, revision) {
    const sent = s.record.payload;
    let device = localStorage.getItem(DEVICE);
    if (!device) {
      device = 'web-' + Math.random().toString(36).slice(2, 12);
      localStorage.setItem(DEVICE, device);
    }
    const result = await request('PUT', '/save', { slot: 1, revision, payload: sent, device_id: device }, s);
    if (result.revision !== revision + 1) throw new Error('版本异常');
    s.remote = { ...result, payload: sent, updated_at: new Date().toISOString() };
    // 上传期间仍可能有战斗断点写入；只确认本次实际发出的快照。
    if (!s.error) commit(s, { ...s.record, revision: result.revision, dirty: s.record.payload !== sent, conflict: null });
  }

  async function sync(action) {
    const s = session;
    if (!s.auth || s.busy || s.expired || s.error) return;
    if (s.record?.conflict && !action) return;
    if (action && battling()) return toast('战斗中不能切换存档');
    clearTimeout(s.timer);
    s.timer = 0;
    s.busy = true;
    s.offline = false;
    s.message = '';
    renderSave();
    try {
      const choice = s.record?.conflict;
      const shown = choice || s.remote, before = s.record;
      if (action === 'local' && choice) {
        if (backupBoth(s, choice)) await push(s, choice.revision);
        return;
      }
      const remote = await request('GET', '/save?slot=1', undefined, s);
      if (!validRemote(remote)) { s.message = '云端存档异常，未覆盖本地'; return; }
      s.remote = remote;
      const r = s.record;
      if (s.error) return;
      if (r && remote.payload === r.payload) {
        if (r.dirty || r.conflict || r.revision !== remote.revision) commit(s, { ...r, revision: remote.revision, dirty: false, conflict: null });
      } else if (action === 'remote' && remote.revision) {
        if (r && (r !== before || shown?.revision !== remote.revision || shown?.payload !== remote.payload)) conflict(s, remote);
        else if ($('cloud-save') && !battling()) restore(s, remote);
      } else if (r && (r.revision !== remote.revision || choice)) {
        conflict(s, remote);
      } else if (r && r.dirty) {
        await push(s, r.revision);
      } else if (!r && remote.revision && $('cloud-save') && !battling() && !XY.State.get().run) {
        restore(s, remote);
      }
    } catch (e) {
      if (session !== s) return;
      if (e.status === 409 && validRemote(e.detail)) conflict(s, e.detail);
      else if (e.status === 401) s.expired = true;
      else {
        s.offline = !e.status || e.status >= 500;
        s.message = e.status ? e.message : '暂时无法同步，本机进度已保留';
      }
    } finally {
      s.busy = false;
      if (s === session) {
        renderSave();
        if (s.offline) schedule(s, 30000);
        else if (!s.message && !s.error && s.record?.dirty) schedule(s, 5000);
      }
    }
  }

  function stamp(value) {
    if (!value) return '';
    const date = new Date(typeof value === 'string' && !value.endsWith('Z') ? value + 'Z' : value);
    return Number.isNaN(date.getTime()) ? '' : '<small data-gx-keep>' + date.toLocaleString('zh-CN') + '</small>';
  }

  function summary(raw) {
    const p = payload(raw);
    return p ? '第 ' + p.stage + ' 难 · 银两 ' + (Number(p.silver) || 0) + (p.run ? ' · 战斗断点' : '') : '暂无进度';
  }

  const ico = (name, glyph, cls = 'btn-ico') => (XY.Icon && XY.Icon.html) ? XY.Icon.html(name, glyph, cls) : `<i class="ico3d ${cls} ico3d-fb-on"><b class="ico3d-fb">${XY.Glyph ? XY.Glyph.render(glyph || '') : (glyph || '')}</b></i>`;
  const BTN_ICO = { back:['back','返'], local:['bag','装'], import:['bag','装'], remote:['cloud','云'], sync:['cloud','云'], pull:['cloud','云'], account:['profile','我'], logout:['profile','我'], register:['profile','我'], login:['profile','我'], report:['rank','榜'] };

  function button(id, text, primary = false) {
    const ic = BTN_ICO[id];
    const cls = [primary ? 'primary' : '', ic ? 'has-ico' : ''].filter(Boolean).join(' ');
    const lbl = XY.Glyph.render(text);
    return '<button id="cloud-' + id + '"' + (cls ? ' class="' + cls + '"' : '') + ' aria-label="' + esc(text) + '">' + (ic ? ico(ic[0], ic[1]) + '<span class="btn-tx">' + lbl + '</span>' : lbl) + '</button>';
  }

  function bind(id, fn) {
    const el = $('cloud-' + id);
    if (el) el.onclick = fn;
  }

  function renderSave() {
    const el = $('cloud-save');
    if (!el) return;
    const s = session, r = s.record, c = r?.conflict, remote = c || s.remote;
    const label = c ? '两份进度不一致' : status();
    let html = '<h2>' + XY.Glyph.render(label) + '</h2><div class="card"><div class="row" data-gx-keep>本机 · ' + esc(s.auth?.username || '游客') + '<b>版本 ' + (r?.revision || 0) + '</b></div><p data-gx-keep>' + summary(r?.payload) + '</p>' + stamp(r?.time) + '</div>';
    if (s.auth) {
      html += '<div class="card"><div class="row" data-gx-keep>云端<b>' + (remote ? '版本 ' + remote.revision : '未查询') + '</b></div><p data-gx-keep>' + (remote ? summary(remote.payload) : '等待连接') + '</p>' + stamp(remote?.updated_at) + '</div>';
      if (s.expired) html += '<p data-gx-keep>登录已过期。请在账号页重新登录，待同步进度不会丢失。</p>';
      else if (c) {
        html += '<p data-gx-keep>已在本机备份两份进度。请选择要保留的一份，稍后再选也可继续本机游玩。</p><div class="actions">' + button('local', '保留本机') + (c.revision ? button('remote', '恢复云端', true) : '') + '</div>';
      } else {
        html += '<div class="actions">' + button('sync', '立即同步', true) + (remote?.revision ? button('pull', '恢复云端') : '') + '</div>';
        if (!r && remote && !remote.revision) {
          const guest = decode(localStorage.getItem('xy_demo_v2:guest'));
          if (guest) html += '<div class="card"><span data-gx-keep>游客 · ' + summary(guest.payload) + '</span><p>' + button('import', '复制游客进度到此账号') + '</p></div>';
        }
      }
    } else html += '<p data-gx-keep>登录后可同步进度。游客与各账号独立保存。</p>' + button('account', '前往登录', true);
    el.innerHTML = html + '<p data-gx-keep>' + esc(s.message) + '</p>';
    el.querySelectorAll('button').forEach(b => { b.disabled = s.busy; });
    bind('account', () => { tab = 'account'; render(); });
    bind('sync', () => sync('check'));
    bind('pull', () => { if (window.confirm('将备份本机进度并恢复云端，确定吗？')) sync('remote'); });
    bind('remote', () => sync('remote'));
    bind('local', () => sync('local'));
    bind('import', () => {
      const guest = decode(localStorage.getItem('xy_demo_v2:guest'));
      if (!battling() && !s.record && guest && write(payload(guest.payload))) { XY.State.load(); sync(); }
    });
  }

  function renderNotices() {
    const el = $('cloud-notices');
    if (!el) return;
    el.innerHTML = '<h2>' + XY.Glyph.render('公告') + '</h2>' + (!notices ? XY.Glyph.render('加载中…') : notices.length ? notices.slice(0, 3).map(n => '<div class="card" data-gx-keep><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p></div>').join('') : XY.Glyph.render('暂无公告'));
  }

  async function loadRank(report) {
    const s = session;
    try {
      if (report) await request('POST', '/leaderboard/report', { metric: 'power', season: 's1', value: XY.State.teamPower() }, s);
      const data = await request('GET', '/leaderboard?metric=power&season=s1&limit=10');
      ranks = data.items || [];
    } catch (e) { ranks = []; toast(e.status ? e.message : '无法连接排行榜'); }
    if ($('cloud-body') && tab === 'rank') render();
  }

  function render() {
    const body = $('cloud-body');
    if (!body) return;
    document.querySelectorAll('#cloud-tabs button').forEach(b => b.classList.toggle('primary', b.dataset.tab === tab));
    const s = session;
    if (tab === 'account' && !s.auth) XY.Music?.scene('login');
    else XY.Music?.scene('cloud');
    if (tab === 'save') {
      body.innerHTML = '<div id="cloud-save"></div>';
      renderSave();
    } else if (tab === 'rank') {
      body.innerHTML = '<h2>' + XY.Glyph.render('第一季 · 战力榜') + '</h2><div class="card">' + (s.auth ? button('report', '上报战力 · ' + XY.State.teamPower(), true) : XY.Glyph.render('登录后可上报战力')) + '</div>' +
        (!ranks ? XY.Glyph.render('加载中…') : ranks.length ? ranks.map(it => '<div class="row" data-gx-keep><span>' + esc(it.rank) + ' · ' + esc(it.username) + '</span><b>' + esc(it.value) + '</b></div>').join('') : XY.Glyph.render('暂无排行'));
      bind('report', () => loadRank(true));
    } else {
      body.innerHTML = '<div class="card">' + (s.auth ? '<div class="row"><b data-gx-keep>' + esc(s.auth.username) + '</b>' + button('logout', '退出登录') + '</div><p data-gx-keep>' + status() + ' · 退出后返回游客进度</p>' :
        '<input id="cloud-user" aria-label="用户名" autocomplete="username" maxlength="32" placeholder="用户名 · 3–32 位字母数字下划线"><input id="cloud-pass" aria-label="密码" type="password" autocomplete="current-password" maxlength="72" placeholder="密码 · 8–72 位"><div class="actions">' + button('register', '注册') + button('login', '登录', true) + '</div><p id="cloud-msg" data-gx-keep>账号进度独立保存，游客进度保留在本机。</p>') + '</div><div id="cloud-notices"></div>';
      bind('logout', () => switchAccount(null));
      bind('login', () => login('login'));
      bind('register', () => login('register'));
      renderNotices();
    }
  }

  function open(onBack) {
    back = onBack || XY.UI.home;
    tab = session.auth ? 'save' : 'account';
    $('screen').innerHTML = '<style>#screen.sync header.mast{flex:none}#cloud-body input{display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:12px;border:1px solid #c9b798;border-radius:8px;background:#fffaf0;color:#173934;font:inherit}#cloud-body{overflow-wrap:anywhere}#cloud-body p{line-height:1.6;font-size:14px}#cloud-body .card{margin-bottom:12px}#cloud-tabs{display:flex;gap:8px;margin:12px 17px 0}#cloud-tabs button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:4px;font-size:14px;min-width:0}#cloud-tabs .btn-ico{width:20px;height:20px}@media(max-width:360px){#cloud-tabs button{font-size:12.5px;gap:2px;padding-inline:4px}#cloud-tabs .btn-ico{width:17px;height:17px}}</style>' +
      '<header class="mast"><h2>' + XY.Glyph.render('存档 · 同步') + '</h2><span class="seal">' + XY.Glyph.render('云存档') + '</span></header><div id="cloud-tabs"><button class="has-ico" data-tab="account">' + ico('profile','我') + '<span class="btn-tx">' + XY.Glyph.render('账号') + '</span></button><button class="has-ico" data-tab="save">' + ico('cloud','云') + '<span class="btn-tx">' + XY.Glyph.render('存档') + '</span></button><button class="has-ico" data-tab="rank">' + ico('rank','榜') + '<span class="btn-tx">' + XY.Glyph.render('排行') + '</span></button></div><div class="panel" id="cloud-body"></div><div class="actions">' + button('back', '返回') + '</div>';
    bind('back', () => back());
    document.querySelectorAll('#cloud-tabs button').forEach(b => {
      b.onclick = () => {
        tab = b.dataset.tab;
        render();
        if (tab === 'rank') loadRank();
        if (tab === 'save') sync();
      };
    });
    render();
    if (session.auth) sync();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    XY.Tiangong?.reset();
    read();
    if (session.message) toast(session.message);
    request('GET', '/notice').then(r => { notices = r.items || []; }).catch(() => { notices = []; }).then(renderNotices);
    window.addEventListener('online', startSync);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) startSync(); });
    return startSync();
  }

  function dev(path, body) {
    if (!eligible()) throw new Error('请重新登录');
    return request(body ? 'POST' : 'GET', '/dev/tasks' + path, body, session);
  }

  async function installBuild({ id, sha256 }) {
    if (!eligible() || !/^[a-f0-9]{64}$/i.test(sha256)) throw new Error('安装包不可用');
    const url = new URL(XY.apiBase() + '/dev/builds/' + encodeURIComponent(id) + '/download', location.href);
    await XY.Voice.install(url.href, session.auth.access_token, sha256);
  }

  return { init, open, status, eligible, ingots, loadIngots, trade, boost, dev, installBuild };
})();
