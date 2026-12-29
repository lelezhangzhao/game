XY.Voice = (function () {
  'use strict';
  const native = () => window.Capacitor?.Plugins?.Tiangong;
  const words = ['天工坊', '护法圈', '战技', '法宝', '集火', '银两', '悟空', '八戒', '沙僧', '唐僧', '卷末试炼', '妖王', '一路向西'];
  let active, sequence = 0;

  function releaseMic(s) {
    if (s.node) {
      s.node.onaudioprocess = null;
      s.node.disconnect();
      s.node = null;
    }
    s.stream?.getTracks().forEach(track => track.stop());
    s.stream = null;
    s.context?.close().catch(() => {});
    s.context = null;
  }

  function finish(s, kind, text) {
    if (s !== active) return;
    active = null;
    clearTimeout(s.timer);
    releaseMic(s);
    if (s.system) native().stop({id:s.id, cancel:true}).catch(() => {});
    if (s.ws) {
      s.ws.onmessage = s.ws.onerror = s.ws.onclose = null;
      s.ws.close();
    }
    if (kind === 'final' && !text) s.cb.error('没有听清，请重试');
    else if (kind) s.cb[kind](text);
  }

  function stop(cancel) {
    const s = active;
    if (!s) return;
    if (cancel) return finish(s);
    if (s.stopping) return;
    if (!s.system && !s.node) return finish(s, 'error', '请按住稍久再说话');
    s.stopping = true;
    releaseMic(s);
    clearTimeout(s.timer);
    const fail = () => finish(s, 'error', '语音识别超时，请重试');
    s.timer = setTimeout(fail, 8000);
    if (s.system) native().stop({id:s.id, cancel:false}).catch(fail);
    else if (s.ready) s.ws.send('{"type":"end"}');
  }

  function streamAudio(s, url) {
    const ws = s.ws = new WebSocket(url);
    const segments = [], pending = [];
    const fail = () => finish(s, 'error', '语音连接失败，请重试');
    ws.onerror = ws.onclose = fail;
    ws.onmessage = event => {
      if (active !== s) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch (_) { return fail(); }
      if (msg?.code !== 0) return fail();
      // Wait for Tencent's handshake before sending binary PCM.
      if (!s.ready) {
        s.ready = true;
        while (pending.length) ws.send(pending.shift());
        if (s.stopping) ws.send('{"type":"end"}');
      }
      const r = msg.result;
      if (typeof r?.voice_text_str === 'string') segments[r.index || 0] = r.voice_text_str;
      if (msg.final === 1) finish(s, 'final', segments.join(''));
      else if (r) s.cb.partial(segments.join(''));
    };
    const source = s.context.createMediaStreamSource(s.stream);
    const node = s.node = s.context.createScriptProcessor(1024, 1, 1);
    node.onaudioprocess = e => {
      if (active !== s || s.stopping) return;
      if (pending.length >= 32 || ws.bufferedAmount > 65536) return fail();
      const input = e.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, input[i] * 32768));
      if (!s.ready) pending.push(pcm);
      else if (ws.readyState === WebSocket.OPEN) ws.send(pcm);
    };
    source.connect(node);
    node.connect(s.context.destination);
  }

  async function start(cb) {
    stop(true);
    const s = active = {cb, id:String(++sequence)};
    s.timer = setTimeout(() => finish(s, 'error', '录音超时，请重试'), 60000);
    try {
      const ticket = await XY.Cloud.dev('/asr/sign', {});
      if (active !== s) return;
      const plugin = native();
      if (plugin) await plugin.microphone();
      if (active !== s) return;
      if (ticket.configured === false) {
        if (!plugin) return finish(s, 'error', '未配置云语音，请在安卓端使用系统识别');
        s.system = true;
        plugin.listen({id:s.id, words}, (result, err) => {
          if (active !== s) return;
          if (err) finish(s, 'error', '系统识别不可用，请使用文字');
          else if (result.done) finish(s, 'final', result.text);
          else s.cb.partial(result.text);
        });
        return;
      }
      if (!/^wss:\/\/asr\.cloud\.tencent\.com\/asr\/v2\/\d+\?/.test(ticket.url)) throw new Error();
      s.context = new AudioContext({sampleRate:16000});
      if (s.context.sampleRate !== 16000) throw new Error();
      await s.context.resume();
      if (active !== s) return;
      const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      if (active !== s) return stream.getTracks().forEach(track => track.stop());
      s.stream = stream;
      streamAudio(s, ticket.url);
    } catch (_) { finish(s, 'error', '语音不可用，请检查网络和麦克风权限'); }
  }

  function interrupt() {
    if (active) finish(active, 'error', '录音已取消');
  }
  window.addEventListener('pagehide', interrupt);
  document.addEventListener('pause', interrupt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });

  async function install(url, token, sha256) {
    const path = new URL(url, location.href);
    const base = new URL(XY.apiBase(), location.href);
    if (path.origin !== base.origin || path.username || path.password || path.search || path.hash ||
        !/^\/(xiyou\/)?api\/v1\/dev\/builds\/[A-Za-z0-9_-]+\/download$/.test(path.pathname) ||
        !token || !/^[a-f0-9]{64}$/i.test(sha256)) throw new Error('安装包参数无效');
    if (native()) return native().install({url:path.href, token, sha256});
    const response = await fetch(path.href, {headers:{Authorization:'Bearer ' + token}, redirect:'error', cache:'no-store'});
    if (!response.ok) throw new Error('安装包下载失败');
    const blob = await response.blob();
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    if (hex !== sha256.toLowerCase()) throw new Error('安装包校验失败');
    const a = document.createElement('a');
    a.download = XY.VERSION ? `xiyou-${XY.VERSION}.apk` : 'xiyou.apk';
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  return {start, stop, install};
})();
