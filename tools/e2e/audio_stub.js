/* 确定性 WebAudio 桩：供 node 单测（vm）与 Playwright e2e 共用，不产生真实声音。
 * 记录 window.__audio = { contexts, oscs, sources, gains, filters, starts, stops, resumes, suspends }。
 * 浏览器中 currentTime 跟随 performance.now() 前进；node 测试可设 __audioRealTime=false 后手动写 ctx.currentTime。
 */
(function (root) {
  'use strict';
  if (!root) return;
  var log = {
    contexts: [], oscs: [], sources: [], gains: [], filters: [],
    starts: 0, stops: 0, resumes: 0, suspends: 0
  };
  root.__audio = log;

  function Param(v) { this.value = v; this.events = []; }
  Param.prototype.setValueAtTime = function (v, t) { this.value = v; this.events.push(['set', v, t]); };
  Param.prototype.linearRampToValueAtTime = function (v, t) { this.events.push(['lin', v, t]); };
  Param.prototype.exponentialRampToValueAtTime = function (v, t) { this.events.push(['exp', v, t]); };
  Param.prototype.cancelScheduledValues = function (t) { this.events.push(['cancel', t]); };

  function makeNode(kind, ctx) {
    return {
      kind: kind, ctx: ctx, connected: [],
      connect: function (to) { this.connected.push(to); return to; },
      disconnect: function () {}
    };
  }

  function FakeAudioContext() {
    this.sampleRate = 48000;
    this.state = 'running';
    this.destination = { kind: 'destination' };
    this.created = { gain: 0, osc: 0, buffer: 0, source: 0, filter: 0, comp: 0 };
    this._t0 = (root.performance && root.performance.now) ? root.performance.now() : 0;
    this._manualTime = null;
    log.contexts.push(this);
  }
  Object.defineProperty(FakeAudioContext.prototype, 'currentTime', {
    get: function () {
      if (this._manualTime != null) return this._manualTime;
      if (root.__audioRealTime === false) return 0;
      var p = (root.performance && root.performance.now) ? root.performance.now() : 0;
      return (p - this._t0) / 1000;
    },
    set: function (v) { this._manualTime = v; }
  });
  FakeAudioContext.prototype.createGain = function () {
    this.created.gain++;
    var n = makeNode('gain', this);
    n.gain = new Param(1);
    log.gains.push(n);
    return n;
  };
  FakeAudioContext.prototype.createDynamicsCompressor = function () {
    this.created.comp++;
    return makeNode('comp', this);
  };
  FakeAudioContext.prototype.createOscillator = function () {
    this.created.osc++;
    var n = makeNode('osc', this);
    n.type = 'sine';
    n.frequency = new Param(440);
    n.detune = new Param(0);
    n.startedAt = null;
    n.stoppedAt = null;
    n.start = function (t) { this.startedAt = t; log.starts++; };
    n.stop = function (t) { this.stoppedAt = t; log.stops++; };
    log.oscs.push(n);
    return n;
  };
  FakeAudioContext.prototype.createBuffer = function (ch, len, sr) {
    this.created.buffer++;
    var data = typeof Float32Array !== 'undefined' ? new Float32Array(len) : [];
    return {
      numberOfChannels: ch, length: len, sampleRate: sr, data: data,
      getChannelData: function () { return data; }
    };
  };
  FakeAudioContext.prototype.createBufferSource = function () {
    this.created.source++;
    var n = makeNode('source', this);
    n.buffer = null;
    n.startedAt = null;
    n.stoppedAt = null;
    n.start = function (t) { this.startedAt = t; log.starts++; };
    n.stop = function (t) { this.stoppedAt = t; log.stops++; };
    log.sources.push(n);
    return n;
  };
  FakeAudioContext.prototype.createBiquadFilter = function () {
    this.created.filter++;
    var n = makeNode('filter', this);
    n.type = 'lowpass';
    n.frequency = new Param(350);
    n.Q = new Param(1);
    log.filters.push(n);
    return n;
  };
  FakeAudioContext.prototype.resume = function () {
    log.resumes++;
    this.state = 'running';
    return typeof Promise !== 'undefined' ? Promise.resolve() : undefined;
  };
  FakeAudioContext.prototype.suspend = function () {
    log.suspends++;
    this.state = 'suspended';
    return typeof Promise !== 'undefined' ? Promise.resolve() : undefined;
  };
  FakeAudioContext.prototype.close = function () {
    this.state = 'closed';
    return typeof Promise !== 'undefined' ? Promise.resolve() : undefined;
  };

  root.AudioContext = FakeAudioContext;
  root.webkitAudioContext = FakeAudioContext;
})(typeof window !== 'undefined' ? window : globalThis);
