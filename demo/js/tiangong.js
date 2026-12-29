XY.Tiangong = (() => {
  'use strict';
  const $ = id => document.getElementById('tg-' + id);
  const labels = {queued:'排队中', running:'开发中', waiting:'等待确认', testing:'测试中', building:'打包中', planned:'方案已完成', checked:'自检通过', ready:'待验收', approved:'已申请发布', failed:'未完成', cancelled:'已取消'};
  const active = ['queued', 'running', 'waiting', 'testing', 'building'];
  let tasks = [], selected, generation = 0, timer, busy, online, error, recording;
  const current = () => tasks.find(t => t.id === selected);
  const status = t => labels[t.status] || '状态未知';

  function leave() {
    recording?.cancel();
  }

  function reset() {
    leave();
    clearTimeout(timer);
    tasks = [];
    selected = online = error = undefined;
    busy = false;
    generation++;
    if (XY.Cloud.eligible()) refresh();
    else if ($('history')) XY.UI.profile();
  }

  function notify() {
    const count = tasks.filter(t => t.status === 'waiting').length;
    const entry = document.querySelector('[data-do="seg:tiangong"]');
    if (entry && count) entry.textContent = `${count} 项待确认　›`;
    else if (entry) entry.innerHTML = XY.Glyph.render('开发对话　›');
    const tab = document.querySelector('[data-do="tab:profile"]');
    if (tab && count && !tab.querySelector('em')) tab.append(document.createElement('em'));
    if (!count) tab?.querySelector('em')?.remove();
  }

  function connection() {
    if ($('online')) $('online').textContent = error || (online === undefined ? '连接中…' : online ? '工坊在线' : '工坊离线 · 等待接入');
  }

  async function refresh() {
    clearTimeout(timer);
    if (!XY.Cloud.eligible()) return reset();
    if (busy) return;
    const version = ++generation;
    try {
      if (document.hidden) return;
      const data = await XY.Cloud.dev('');
      if (version !== generation || !XY.Cloud.eligible()) return;
      const waiting = data.tasks.some(t => t.status === 'waiting' && !tasks.some(old =>
        old.id === t.id && old.status === 'waiting' && old.question?.id === t.question?.id));
      if (waiting) XY.UI.toast('天工坊有新问题，请到「我的」确认');
      online = data.online;
      error = '';
      const changed = JSON.stringify(tasks) !== JSON.stringify(data.tasks);
      tasks = data.tasks;
      if (changed && $('history')) render();
      connection();
      notify();
    } catch (_) {
      if (version !== generation) return;
      error = '连接失败 · 将自动重试';
      connection();
    } finally {
      if (version === generation) timer = setTimeout(refresh, $('history') ? 4000 : 15000);
    }
  }

  function open() {
    if (!XY.Cloud.eligible()) return;
    selected = undefined;
    XY.UI.page('我的 · 行者', `<section id="tiangong" data-gx-keep>
      <div class="tg-line"><h3>${XY.Glyph.render('天工坊')}</h3><small id="tg-online" role="status"></small></div>
      <fieldset id="tg-controls">
        <div class="tg-line"><select id="tg-history" aria-label="历史对话"></select><button data-do="tg-new">${XY.Glyph.render('新对话')}</button></div>
        <div id="tg-thread"></div><div id="tg-interact"></div>
      </fieldset></section>`, XY.UI.btn('back','返回我的'), {}, XY.UI.profile, 'story', '<span class="seal">我的</span>', 'profile');
    $('history').onchange = e => { selected = e.target.value; render(true); };
    document.querySelector('[data-do="tg-new"]').onclick = () => { selected = null; render(true); };
    render(true);
    connection();
    refresh();
  }

  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }

  function button(parent, key, text, action, primary = false) {
    const el = add(parent, 'button', '', primary ? 'primary' : '');
    el.innerHTML = XY.Glyph.render(text);
    el.dataset.do = 'tg-' + key;
    el.onclick = action;
    return el;
  }

  function renderThread(thread, task) {
    if (thread.taskId !== task?.id) {
      thread.replaceChildren();
      thread.taskId = task?.id;
      if (task) {
        add(thread, 'div', '', 'tg-log');
        add(thread, 'div', '', 'tg-progress').setAttribute('role', 'status');
      }
    }
    if (!task) return;
    const [log, progress] = thread.children;
    const follow = log.scrollHeight - log.clientHeight - log.scrollTop <= 8;
    const prefix = '[进展] ';
    let latest = '';
    task.messages.forEach((msg, i) => {
      const mine = msg.role === 'user';
      const step = msg.role === 'assistant' && msg.text.startsWith(prefix);
      if (mine) latest = '';
      if (step) latest = msg.text.slice(prefix.length).trim();
      const text = step ? 'TRAE · ' + latest : (mine ? '我 · ' : '天工 · ') + msg.text;
      const cls = step ? 'tg-step' : mine ? 'tg-mine' : '';
      const row = log.children[i];
      if (!row) add(log, 'p', text, cls);
      else if (row.textContent !== text || row.className !== cls) {
        row.textContent = text;
        row.className = cls;
      }
    });
    while (log.childElementCount > task.messages.length) log.lastElementChild.remove();
    if (follow) log.scrollTop = log.scrollHeight;
    const hint = {
      queued:'排队中，等待工坊接手', running:latest || 'TRAE 正在开发',
      building:latest || '正在打包测试版', testing:'正在运行测试',
      waiting:task.question?.kind === 'permission' ? '等待你确认操作授权' : '请在下方回复',
      planned:'方案已完成，可继续修改', checked:'自检通过，未打包，可继续修改', ready:'开发完成，等待验收', approved:'已申请发布',
      failed:'任务失败，可补充说明后继续修改', cancelled:'任务已取消'
    }[task.status] || status(task);
    const text = '当前进展 · ' + hint;
    if (progress.textContent !== text) progress.textContent = text;
  }

  function render(force = false) {
    if (!current() && selected !== null) selected = (tasks.find(t => t.status === 'waiting') || tasks[0])?.id;
    const task = current(), history = $('history'), thread = $('thread'), panel = $('interact');
    $('controls').disabled = busy;
    history.replaceChildren(new Option('历史对话 · ' + tasks.length, ''));
    history.options[0].disabled = true;
    tasks.forEach(t => history.add(new Option(`${status(t)} · ${t.messages[0]?.text.slice(0, 32) || t.id}`, t.id)));
    history.value = task?.id || '';
    const key = JSON.stringify([task?.id, task?.status, task?.question, task?.builds]);
    renderThread(thread, task);
    if (!force && panel.dataset.key === key) return;
    leave();
    panel.dataset.key = key;
    panel.replaceChildren();
    if (!task) return composer(panel, '');
    const line = add(panel, 'div', '', 'tg-line');
    add(line, 'strong', '进度 · ' + status(task));
    if (active.includes(task.status) || task.status === 'ready') button(line, 'cancel', '取消任务', () => submit('cancel'));
    if (task.status === 'waiting' && task.question) question(panel, task.question);
    if (task.status === 'checked' || task.status === 'planned') return composer(panel, 'continue');
    if (task.status === 'failed') {
      const request = task.messages.slice().reverse().find(m => m.role === 'user' && !['允许', '拒绝'].includes(m.text.trim()));
      if (request) button(line, 'retry', '重试', () => submit('continue', {text:request.text}));
    }
    task.builds.forEach((build, i) => {
      button(panel, 'download:' + i, '下载安装测试包 ' + (i + 1), async e => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try { await XY.Cloud.installBuild(build); }
        catch (_) { if (btn.isConnected) XY.UI.toast('安装失败，请检查网络与安装权限'); }
        finally { btn.disabled = false; }
      });
    });
    if (task.status === 'ready') {
      const card = add(panel, 'div', '', 'tg-card');
      add(card, 'p', '测试通过后可申请发布。若仍需调整，请在下方继续对话。');
      button(card, 'approve', '确认验收并申请发布', () => submit('approve'), true);
    }
    if (['ready','approved','failed','cancelled'].includes(task.status)) composer(panel, 'continue');
  }

  function question(parent, q) {
    const card = add(parent, 'div', '', 'tg-card');
    add(card, 'strong', {single:'请选择一项', multi:'可选多项', text:'请补充说明', permission:'操作授权'}[q.kind]);
    add(card, 'p', q.text);
    const reply = (text, allow) => submit('reply', {question_id:q.id, text, allow});
    if (q.kind === 'permission') {
      const line = add(card, 'div', '', 'tg-line');
      button(line, 'deny', '拒绝', () => reply('拒绝', false));
      button(line, 'allow', '确认允许', () => reply('允许', true), true);
    } else if (q.kind === 'text') composer(card, 'reply');
    else {
      const inputs = q.options.map(text => {
        const label = add(card, 'label', '');
        const input = add(label, 'input', '');
        input.type = q.kind === 'single' ? 'radio' : 'checkbox';
        input.name = 'tg-choice';
        label.append(text);
        return input;
      });
      button(card, 'choice', '确认选择', () => {
        const choices = q.options.filter((_, i) => inputs[i].checked);
        if (!choices.length) return XY.UI.toast('请先选择');
        reply(choices.join('、'));
      }, true);
    }
  }

  function composer(parent, op) {
    const input = add(parent, 'textarea', '');
    input.placeholder = op ? '补充说明，可修改语音转写…' : '描述想做的改动，可附一张截图…';
    input.maxLength = 8192;
    input.oninput = () => { if (!op) selected = null; };
    input.setAttribute('aria-label', '对话内容');
    const preview = add(parent, 'div', '', 'tg-line');
    const line = add(parent, 'div', '', 'tg-line');
    const hold = button(line, 'voice', '按住说话');
    let image;
    if (!op) {
      const file = add(parent, 'input', '');
      file.hidden = true;
      file.type = 'file';
      file.accept = 'image/png,image/jpeg,image/webp';
      button(line, 'image', '附截图', () => file.click());
      file.onchange = async () => {
        const shot = file.files[0];
        file.value = '';
        if (!shot) return;
        selected = null;
        if (!file.accept.split(',').includes(shot.type) || shot.size > 10000000) return XY.UI.toast('请选择 10 MB 内的 PNG、JPEG 或 WebP');
        send.disabled = true;
        try {
          const bitmap = await createImageBitmap(shot);
          const ratio = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width * ratio;
          canvas.height = bitmap.height * ratio;
          canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close();
          image = canvas.toDataURL('image/jpeg', .78);
          if (image.length > 1398100) image = canvas.toDataURL('image/jpeg', .5);
          if (image.length > 1398100 || !image.startsWith('data:image/jpeg;base64,')) {
            image = undefined;
            preview.replaceChildren();
            return XY.UI.toast('截图过大，请先裁剪');
          }
          preview.replaceChildren();
          add(preview, 'img', '').src = image;
          button(preview, 'remove', '移除截图', () => { image = undefined; preview.replaceChildren(); });
        } catch (_) { XY.UI.toast('无法读取截图'); }
        finally { send.disabled = false; }
      };
    }
    const send = button(line, 'send', op === 'continue' ? '继续修改' : '发送', () => {
      const text = input.value.trim();
      if (!text) return XY.UI.toast('请填写内容');
      submit(op, {text, image, question_id:op === 'reply' ? current().question.id : undefined});
    }, true);
    hold.oncontextmenu = e => e.preventDefault();
    hold.onpointerdown = e => {
      if (recording || e.button !== 0) return;
      e.preventDefault();
      if (!op) selected = null;
      hold.setPointerCapture(e.pointerId);
      const before = input.value;
      const finish = (text, message) => {
        if (recording !== session) return;
        recording = null;
        input.readOnly = false;
        input.value = before + text;
        hold.textContent = '按住说话';
        if (message) XY.UI.toast(message);
      };
      const session = recording = {cancel(){ finish(''); XY.Voice.stop(true); }};
      input.readOnly = true;
      hold.textContent = '上滑取消';
      const cancel = event => e.clientY - event.clientY > 48;
      hold.onpointermove = event => {
        if (recording === session) hold.textContent = cancel(event) ? '松开取消' : '上滑取消';
      };
      hold.onpointercancel = hold.onpointerup = event => {
        if (recording !== session || event.pointerId !== e.pointerId) return;
        if (event.type === 'pointercancel' || cancel(event)) return session.cancel();
        hold.onpointermove = null;
        hold.textContent = '转写中…';
        XY.Voice.stop(false);
      };
      try {
        Promise.resolve(XY.Voice.start({
          partial:text => { if (recording === session) input.value = before + text; },
          final:text => finish(text), error:message => finish('', message)
        })).catch(() => finish('', '语音不可用，请使用文字'));
      } catch (_) { finish('', '语音不可用，请使用文字'); }
    };
  }

  async function submit(op, body = {}) {
    if (busy || recording || !XY.Cloud.eligible()) return;
    if (body.text && [...body.text].length > 8192) return XY.UI.toast('内容过长，请减少至 8192 字以内');
    busy = $('controls').disabled = true;
    const version = ++generation;
    try {
      const task = await XY.Cloud.dev(op ? '/' + encodeURIComponent(selected) + '/' + op : '', body);
      if (version !== generation) return;
      selected = task.id;
      tasks = [task, ...tasks.filter(t => t.id !== task.id)];
      if ($('history')) render(true);
      notify();
    } catch (e) {
      if (version === generation) XY.UI.toast(e.status ? e.message : '提交失败，请检查网络');
    } finally {
      if (version === generation) {
        busy = false;
        if ($('controls')) $('controls').disabled = false;
        refresh();
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
    else if (XY.Cloud.eligible() && !busy) refresh();
  });
  return {open, reset, leave, notify};
})();
