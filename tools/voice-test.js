'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const base = 'https://makefuturable.xyz/xiyou/api/v1';
const url = base + '/dev/builds/123/download';
const ticket = { configured:true, url:'wss://asr.cloud.tencent.com/asr/v2/1?test' };
let ws, node, trackStops = 0, callback, download;
const results = [], stops = [];
const cb = {partial:t => results.push(t), final:t => results.push('final:' + t), error:assert.fail};
const plugin = {
  async microphone() {},
  listen({words}, fn) { assert(words.includes('护法圈')); callback = fn; },
  async stop({cancel}) { stops.push(cancel); },
  async install(data) { download = data; }
};
global.window = {Capacitor:{Plugins:{Tiangong:plugin}}, addEventListener(){}};
global.document = {addEventListener(){}};
global.location = {href:base};
global.XY = {Cloud:{dev:async path => { assert.equal(path, '/asr/sign'); return ticket; }}, apiBase:() => base};
global.AudioContext = class {
  constructor({sampleRate}) { this.sampleRate = sampleRate; }
  async resume() {}
  async close() {}
  createMediaStreamSource() { return {connect(){}}; }
  createScriptProcessor() { return node = {connect(){}, disconnect(){}}; }
};
Object.defineProperty(global, 'navigator', {value:{mediaDevices:{getUserMedia:async () => ({
  getTracks:() => [{stop(){ trackStops++; }}]
})}}});
global.WebSocket = class {
  static OPEN = 1;
  constructor() { ws = this; this.sent = []; this.readyState = 1; }
  send(data) { this.sent.push(data); }
  close() { this.closed = true; }
  receive(data) { this.onmessage({data:JSON.stringify({code:0,...data})}); }
};
require('../demo/js/voice.js');
const voice = XY.Voice;

(async () => {
  await voice.start(cb);
  node.onaudioprocess({inputBuffer:{getChannelData:() => [-1,0,1]}});
  assert.equal(ws.sent.length, 0);
  ws.receive({});
  assert.deepEqual([...ws.sent[0]], [-32768,0,32767]);
  ws.receive({result:{index:0,voice_text_str:'护法'}});
  ws.receive({result:{index:0,voice_text_str:'护法圈'}});
  voice.stop(false);
  assert.equal(trackStops, 1);
  assert.equal(ws.sent[1], '{"type":"end"}');
  ws.receive({result:{index:1,voice_text_str:'加大'},final:1});
  assert(ws.closed);
  assert.deepEqual(results, ['护法','护法圈','final:护法圈加大']);
  await voice.start(cb);
  voice.stop(true);
  assert(ws.closed && !node.onaudioprocess && trackStops === 2);
  const pending = voice.start(cb);
  voice.stop(true);
  await pending;
  assert(ws.closed);
  ticket.configured = false;
  await voice.start(cb);
  const stale = callback;
  voice.stop(true);
  await voice.start(cb);
  stale({done:true,text:'取消'});
  voice.stop(false);
  callback({done:true,text:'悟空'});
  assert.deepEqual(results.slice(3), ['final:悟空']);
  assert.deepEqual(stops.slice(0,2), [true,false]);
  const token = crypto.randomUUID(), sha = 'f'.repeat(64);
  for (const bad of [url + '?x',url + '/extra',url.replace('.xyz/', '.xyz.evil/'),url.replace('https:', 'http:')]) {
    await assert.rejects(voice.install(bad, token, sha));
  }
  await assert.rejects(voice.install(url, token, ''));
  assert.equal(download, undefined);
  await voice.install(url, token, sha);
  assert(download.token === token && download.url === url && download.sha256 === sha);
  delete window.Capacitor;
  global.fetch = async (path, options) => {
    assert.equal(options.redirect, 'error');
    assert(options.headers.Authorization === 'Bearer ' + token);
    return new Response('bad apk');
  };
  await assert.rejects(voice.install(url, token, sha), /校验失败/);
  console.log('voice: PASS');
})();
