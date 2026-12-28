const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../demo/js/cloud.js'), 'utf8');
const owner = 'lelezhangzhao';

async function setup(username) {
  const store = new Map(), calls = [], nodes = {};
  if (username) store.set('xy_auth_v1', JSON.stringify({ username, access_token: 'test' }));
  const state = { stage: 1, meta: { tickets: 2, gacha: {} }, charms: { 5: 2, 10: 0 } };
  const XY = { apiBase: () => '', State: { get: () => state, load() {} }, Glyph: { render: x => x }, UI: {} };
  const env = {
    XY, state, calls, nodes, now: 0, remote: { revision: 0, payload: null },
    wallet: { version: 0, balance: 1000, items: {}, until: { xp: 1010, silver: 0 }, used: {}, now: 1000 },
    record: () => JSON.parse(store.get('xy_demo_v2:user:' + owner)),
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    AbortController, setTimeout: () => 1, clearTimeout() {}, performance: { now: () => env.now },
    window: { addEventListener(name, fn) { env[name] = fn; } },
    document: { getElementById: id => nodes[id], querySelectorAll: () => [], addEventListener(name, fn) { env[name] = fn; } },
    async fetch(url, options) {
      const body = options.body && JSON.parse(options.body);
      calls.push([options.method, url, body]);
      const reply = (data, status = 200) => ({ ok: status === 200, status, json: async () => data });
      if (url === '/notice') return reply({ items: [] });
      if (url === '/save?slot=1') return reply(env.remote);
      if (url === '/save') {
        assert.equal(body.slot, 1);
        assert.equal(body.revision, env.remote.revision);
        env.remote = { revision: body.revision + 1, payload: body.payload };
        env.onPush?.();
        return reply(env.remote);
      }
      assert.equal(url, '/save/ingots');
      if (!body) return reply(env.wallet);
      if (body.version !== env.wallet.version) return reply({ detail: '请刷新钱包' }, 409);
      if (body.revision !== undefined && body.revision !== env.remote.revision) return reply({ detail: '请先同步云存档' }, 409);
      await env.onTrade?.();
      env.wallet = { ...env.wallet, version: body.version + 1 };
      if (body.revision === undefined) return reply(env.wallet);
      const p = JSON.parse(env.remote.payload);
      if (body.id === 'ticket') {
        p.meta.tickets++;
        p.meta.gacha.meritWeek = { id: 'W1', ticket: 1 };
      } else {
        p.charms[body.id.slice(6)]++;
        p.meta.gacha.marketDay = { ...p.meta.gacha.marketDay, id: '1', [body.id]: 1 };
      }
      env.remote = { revision: body.revision + 1, payload: JSON.stringify(p) };
      return reply({ ...env.wallet, save: env.remote });
    }
  };
  vm.runInNewContext(source, env);
  await XY.Cloud.init();
  return env;
}

(async () => {
  for (const username of [null, 'Lelezhangzhao']) {
    const { XY: { Cloud }, calls } = await setup(username);
    assert.equal(Cloud.eligible(), false);
    assert.equal(Cloud.ingots(), null);
    await assert.rejects(Cloud.trade('buy', 'xp'));
    assert.ok(!calls.some(c => c[1] === '/save/ingots'));
  }
  const env = await setup(owner);
  const { XY: { Cloud, Storage }, calls, state, record } = env;
  assert.equal(Cloud.eligible(), true);
  assert.equal(Cloud.boost('xp'), true);
  env.now = 10;
  assert.equal(Cloud.boost('xp'), false);
  env.wallet.balance = 900;
  await env.online();
  assert.equal(Cloud.ingots().balance, 900);
  env.wallet.balance = 800;
  env.document.hidden = true;
  env.visibilitychange();
  const count = calls.length;
  env.document.hidden = false;
  env.visibilitychange();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, count + 2);
  assert.equal(Cloud.ingots().balance, 800);
  const buy = Cloud.trade('buy', 'xp');
  await assert.rejects(Cloud.trade('buy', 'xp'), /重复/);
  assert.equal((await buy).version, 1);
  await Cloud.trade('use', 'xp');
  assert.deepEqual(calls.at(-1)[2], { action: 'use', id: 'xp', version: 1 });
  assert.ok(!calls.some(c => c[0] === 'PUT'));
  env.wallet.version++;
  await assert.rejects(Cloud.trade('buy', 'xp'), /刷新/);
  assert.equal(Cloud.ingots().version, 3);
  assert.equal(calls.filter(c => c[0] === 'POST').length, 3);

  env.onPush = () => { state.stage++; Storage.write(state); };
  await assert.rejects(Cloud.trade('buy', 'ticket'), /进度已变化/);
  assert.equal(record().dirty, true);
  env.onPush = null;
  env.onTrade = () => { state.stage++; state.meta.tickets--; Storage.write(state); };
  await Cloud.trade('buy', 'ticket');
  assert.equal(calls.at(-1)[2].revision, 2);
  assert.equal(state.stage, 3);
  assert.equal(state.meta.tickets, 2);
  assert.equal(state.meta.gacha.meritWeek.ticket, 1);
  assert.equal(record().revision, 3);
  assert.equal(record().dirty, true);
  assert.equal(record().payload, JSON.stringify(state));
  env.onTrade = null;
  await Cloud.trade('buy', 'silver5');
  await Cloud.trade('buy', 'silver10');
  assert.equal(state.charms[5], 3);
  assert.equal(state.charms[10], 1);
  assert.equal(state.meta.gacha.marketDay.silver5, 1);
  assert.equal(record().dirty, false);
  assert.equal(record().payload, env.remote.payload);
  env.remote = { revision: env.remote.revision + 1, payload: JSON.stringify({ stage: 9 }) };
  await assert.rejects(Cloud.trade('buy', 'ticket'), /同步云存档/);
  assert.equal(record().conflict.revision, env.remote.revision);
  await assert.rejects(Cloud.trade('buy', 'ticket'), /存档同步/);
  await Cloud.trade('buy', 'peach');
  assert.equal(state.stage, 3);

  const other = await setup(owner);
  const { nodes, XY } = other;
  nodes.screen = nodes['cloud-body'] = nodes['cloud-logout'] = {};
  const account = { dataset: { tab: 'account' }, classList: { toggle() {} } };
  other.document.querySelectorAll = () => [account];
  XY.Cloud.open();
  account.onclick();
  other.onTrade = () => nodes['cloud-logout'].onclick();
  await assert.rejects(XY.Cloud.trade('buy', 'xp'), /账号已切换/);
  assert.equal(XY.Cloud.ingots(), null);
  console.log('cloud-test passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
