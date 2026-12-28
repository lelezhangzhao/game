"""取经图与战斗用例：章节切换、主流程挑战、站位/阵形/技能/倍速/自动托管/暂停撤退。"""
import json
import re
from pathlib import Path

from .cases import (
    case, inner_text, row_text, label_of, clear_toast, has_key,
    wait_text, wait_title, btn_disabled, pick_select,
)

# 贴圈/视觉居中截图证据目录（与 cases_3d.py 的 3d_frame_a/b.png 同目录，不入库）
ARTIFACT_DIR = Path(__file__).resolve().parents[2] / ".artifacts" / "button-e2e" / "visual" / "current"


def _wait_form_ready(h, name):
    expr = "() => { const b = document.querySelector(%s); return !!b && !b.disabled; }" % json.dumps(
        '.bt-forms [data-id="%s"]' % name
    )
    h.wait_js(expr, label="%s阵可再次切换" % name)


def _form_active(h):
    return h.js(
        "() => { const b = document.querySelector('.bt-forms button.active'); return b ? b.dataset.id : ''; }"
    )


def _skills_visible(h):
    h.wait_js(
        "() => { const k = document.querySelector('.bt-skills'); return !!k && k.hidden === false; }",
        label="技能栏展开",
    )


def _skills_hidden(h):
    h.wait_js(
        "() => { const k = document.querySelector('.bt-skills'); return !!k && k.hidden === true; }",
        label="技能栏收起",
    )


def _skill_texts(h):
    return h.js(
        "() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => { const tx = b.querySelector('.btn-tx'); return (tx ? tx.textContent : b.innerText || b.textContent || '').trim(); })"
    )


def _wait_skill_ready(h, idx):
    expr = "() => { const b = document.querySelector(%s); return !!b && !b.disabled; }" % json.dumps(
        '.bt-skills [data-id="%d"]' % idx
    )
    h.wait_js(expr, label="技能 %d 就绪" % idx)


def _endless_wave(h):
    """控件用例只验证按钮交互：把本段妖潮加厚、敌方伤害归零，
    避免真实时间下测试中途清段（`s.delay` 期间施法/切阵/集火均被忽略）导致偶发失败。"""
    h.js("() => { const es = XY.BALANCE.enemyScale; es.hp = 60; es.atk = 0; XY.battleCounts = () => [4, 4, 4]; }")


# ── S8 技能栏水墨令符断言（四态指纹 / 图标枚举 / DOM churn 守门）─────────────────
# 12 枚水墨令符按「角色 × 槽位（本命/战技/绝技）」固定归类（02-architecture §2.2）。
SKILL_BAR_ICONS = {
    "tang": ("ganlu", "hushen", "pudu"),
    "wukong": ("jindou", "chongxiao", "dasheng"),
    "bajie": ("tianpeng", "xingyu", "jiuchi"),
    "sha": ("liusha", "hengsao", "juanlian"),
}
# 三主题 e2e 硬枚举的 12 枚图标 id 全集（= SKILL_BAR_ICONS 各英雄三槽的并集，与 XY.SkillIcon.IDS 同集）。
_SKILL_IDS12 = sorted(sum(SKILL_BAR_ICONS.values(), ()))
# 槽位名口径（battle.js:1064 的 label 分支）：无态窗口里槽位名必须是技能名，而不是读秒或「未得」。
SKILL_BAR_NAMES = {
    "tang": ("甘露", "护身", "普度"),
    "wukong": ("筋斗云", "冲霄", "分身连击"),
    "bajie": ("天河水阵", "畜生道雷罚", "天蓬轰击"),
    "sha": ("流沙壁垒", "卷帘横扫", "不动明王"),
}
SLOT_TITLES = ("本命", "战技", "绝技")
# M-2 口径：battle.js:974 notice() 首分支 `s.delay ? (wave===3?'功成':'整装出发')` —— 这两条文案是
# s.delay（波次间隙 / 战场无敌，battle.js:791 每波必现 1.6s）在 DOM 上的唯一同帧可观测面。
DELAY_NOTICES = ("整装出发", "功成")
SKILL_STATE_CLASSES = ("ready", "cool", "used", "locked")
# 展开槽高度由 clamp(66px,9.6vh,80px) 决定；390 宽下小格铺满三列，不随头像高度缩小。
SKILL_BAR_HEIGHT = {844: 80.0, 640: 66.0}
DOTS_TILE_RANGE = (24.0, 27.0)

# 单次同步求值：四态类名、dataset 三键、computed style 指纹、图标与兜底状态一次取回，
# 避免多次 evaluate 之间 rAF 推进导致「读到的是两个帧的状态」。
# M-2：同时取回同帧战场上下文（.bt-notice 文案 / XY.Field.info().foeRings 数量 / 栏可见性），
# 因为 battle.js 在 notice()（L1002）与技能槽三键（L1031-1064）在同一次 render() 里顺序写入，
# JS 单线程 ⇒ 一次同步求值读到的状态串与 delay 信号必定同帧，不需依赖采样时机猜「无态」成因。
_SKILL_ROWS_JS = r"""() => {
  const noticeEl = document.querySelector('.bt-notice');
  const barEl = document.querySelector('.bt-skills');
  const titleEl = document.querySelector('.bt-title');
  const info = XY.Field.info();
  const ctx = {
    nt: noticeEl ? (noticeEl.textContent || '').trim() : '',
    foes: info && info.foeRings ? info.foeRings.length : 0,
    bh: barEl ? !!barEl.hidden : true,
    ttl: titleEl ? (titleEl.textContent || '').trim() : '',
  };
  return Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
  const cs = getComputedStyle(b);
  const ico = b.querySelector('.bt-sk-ico');
  const after = ico ? getComputedStyle(ico, '::after') : null;
  const tx = b.querySelector('.btn-tx');
  const face = b.querySelector('.sk3d-face');
  return {
    id: b.dataset.id, cls: b.className,
    hits: ['ready', 'cool', 'used', 'locked'].filter(k => b.classList.contains('bt-sk-' + k)),
    sk: b.getAttribute('data-sk'), st: b.getAttribute('data-st'), f: b.getAttribute('data-f'),
    hasSt: b.hasAttribute('data-st'),
    disabled: b.disabled, aria: b.getAttribute('aria-label'),
    nt: ctx.nt, foes: ctx.foes, bh: ctx.bh, ttl: ctx.ttl,
    gold: cs.boxShadow.indexOf('rgb(185, 138, 60)') >= 0, filter: cs.filter,
    bg: cs.backgroundImage, conic: cs.backgroundImage.indexOf('conic-gradient(') === 0,
    seal: cs.borderTopColor === 'rgb(178, 58, 42)', gray: cs.filter.indexOf('grayscale') >= 0,
    skfill: parseFloat(cs.getPropertyValue('--skfill')) || 0,
    fill: cs.getPropertyValue('--fill'),
    afterSkfill: after ? (parseFloat(after.getPropertyValue('--skfill')) || 0) : null,
    afterConic: after ? after.backgroundImage.indexOf('conic-gradient(') === 0 : null,
    src: face ? face.getAttribute('src') : null,
    faceOk: !!face && face.complete && face.naturalWidth > 0,
    fbOn: !!b.querySelector('.sk3d-fb-on'),
    fbGx: b.querySelectorAll('.sk3d-fb .gx').length,
    tx: tx ? tx.textContent : '',
  };
  });
}"""

# 四态样式契约法（架构 §6.B-4）：打类名读 computed style，用完立刻复原。
# used / locked（以及 battle_full 存档里不可达的 !skill「未得」分支）不受战斗时序摆布，
# 又能证明四套指纹两两互异。「无态基线」必须显式剥掉 bt-sk-* 再取快照 ——
# 直接拿当前 className 当基线会把真态（例如 cool 的 conic）误算成基线特征。
_STATE_CONTRACT_JS = r"""() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
  const keep = b.className;
  const snap = () => { const c = getComputedStyle(b);
    return { sh: c.boxShadow, fi: c.filter, bi: c.backgroundImage, bc: c.borderTopColor, bgc: c.backgroundColor,
      key: [c.boxShadow, c.filter, c.backgroundImage, c.borderTopColor, c.backgroundColor].join('|') }; };
  const live = snap();
  const out = { id: b.dataset.id, st: b.getAttribute('data-st'), live: live };
  b.className = 'bt-skill has-ico';
  out.none = snap();
  for (const k of ['ready', 'cool', 'used', 'locked']) {
    b.className = 'bt-skill has-ico bt-sk-' + k;
    out[k] = snap();
  }
  b.className = keep;
  out.restored = snap().key === live.key && b.className === keep;
  out.distinct = new Set([out.ready.key, out.cool.key, out.used.key, out.locked.key]).size;
  out.noneNe = ['ready', 'cool', 'used', 'locked'].filter(k => out[k].key !== out.none.key).length;
  return out;
})"""

# 冷却推进采样（≥8 次）：--skfill 为「剩余遮罩角」，随冷却推进应非递增。
_SKFILL_SEQ_JS = r"""async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const b = document.querySelector('.bt-skills [data-id="0"]');
  const rows = [];
  for (let k = 0; k < 9; k++) {
    const cs = getComputedStyle(b);
    const after = getComputedStyle(b.querySelector('.bt-sk-ico'), '::after');
    rows.push({ f: parseFloat(cs.getPropertyValue('--skfill')), dsf: b.getAttribute('data-f'), st: b.getAttribute('data-st'),
      after: parseFloat(after.getPropertyValue('--skfill')),
      conic: cs.backgroundImage.indexOf('conic-gradient(') === 0,
      afterConic: after.backgroundImage.indexOf('conic-gradient(') === 0,
      tx: b.querySelector('.btn-tx').textContent });
    await wait(120);
  }
  return rows;
}"""

# DOM churn 观察器：只统计生产渲染路径会写的键；harness 每步 stamp 的 data-e2e、
# 以及技能栏整体显隐的 hidden 单列（不属于「重绘」），不污染 churn 结论。
_CHURN_JS = r"""(mode) => {
  if (mode === 'on') {
    const root = document.querySelector('.bt-skills');
    if (!root) return false;
    const WATCH = ['data-sk', 'data-st', 'data-f', 'class', 'style'];
    const rec = { childList: 0, icoWrites: 0, chars: 0, attrs: {}, other: {}, hidden: 0, txWrites: 0 };
    const obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') {
          rec.childList += m.addedNodes.length + m.removedNodes.length;
          const cls = m.target && m.target.classList;
          if (cls && cls.contains('bt-sk-ico') && (m.addedNodes.length || m.removedNodes.length)) rec.icoWrites++;
          if (cls && cls.contains('btn-tx')) rec.txWrites++;
        } else if (m.type === 'attributes') {
          const n = m.attributeName;
          if (n === 'hidden') rec.hidden++;
          else if (WATCH.indexOf(n) >= 0) rec.attrs[n] = (rec.attrs[n] || 0) + 1;
          else rec.other[n] = (rec.other[n] || 0) + 1;
        } else rec.chars++;
      }
    });
    obs.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
    window.__xyQaChurn = { obs: obs, rec: rec };
    return true;
  }
  const c = window.__xyQaChurn;
  if (!c) return null;
  c.obs.takeRecords();
  c.obs.disconnect();
  window.__xyQaChurn = null;
  return c.rec;
}"""

# 头像脉冲只随施法出现，普攻不能触发或续期。
_CASTING_PULSE_JS = r"""async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rows = [];
  for (let k = 0; k < 40; k++) {
    if (document.querySelector('.bt-party button.bt-atk-pulse:not(.bt-casting), .bt-party button.bt-casting:not(.bt-atk-pulse)'))
      throw new Error('头像脉冲必须与本人施法状态一致');
    rows.push(document.querySelectorAll('.bt-party button.bt-atk-pulse').length);
    await wait(50);
  }
  return { peak: Math.max.apply(null, rows), zero: Math.min.apply(null, rows), frames: rows.length, rows: rows };
}"""

# ×3 速下施法窗口只有约 200ms，事后再读 DOM 会漏采；
# 故施放前挂 class 观察器（状态翻转时必发回调）+ rAF 兜底采样，事后断言「出现过且被摘除」。
_CAST_PULSE_ON_JS = r"""() => {
  const party = document.querySelector('.bt-party');
  if (!party) return false;
  const rec = { on: 0, off: 0, peak: 0, last: 0, prev: 0, ticks: 0 };
  // 在战斗 click 处理器之后同步读取 render 结果，避免 ×3 速下错过施放窗口。
  document.getElementById('screen').addEventListener('click', event => {
    if (!event.target.closest('.bt-skills [data-do="skill"][data-id="0"]')) return;
    const ganlu = party.querySelector('[data-id="tang"] .bt-dots i:first-child');
    const fired = party.querySelectorAll('.bt-dots i.bt-fired');
    const after = getComputedStyle(ganlu, '::after');
    rec.onlyGanlu = fired.length === 1 && fired[0] === ganlu;
    rec.waitMask = ganlu.classList.contains('bt-wait') && after.content !== 'none' &&
      after.backgroundImage.startsWith('conic-gradient(');
    const face = getComputedStyle(ganlu.querySelector('.sk3d-face'));
    rec.faceClean = face.filter === 'none' && face.outlineStyle === 'none';
  }, { once: true });
  const cnt = () => document.querySelectorAll('.bt-party button.bt-atk-pulse').length;
  const tick = () => { const n = cnt(); rec.ticks++; if (n > rec.prev) rec.on++; if (n === 0 && rec.prev > 0) rec.off++;
    if (n > rec.peak) rec.peak = n; rec.last = n; rec.prev = n; };
  const obs = new MutationObserver(tick);
  obs.observe(party, { attributes: true, attributeFilter: ['class'], subtree: true });
  let stop = false;
  const loop = () => { if (stop) return; tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.__xyQaCast = { rec: rec, stop() { stop = true; obs.disconnect(); tick(); return rec; } };
  return true;
}"""

_CAST_PULSE_OFF_JS = r"""() => { const c = window.__xyQaCast; if (!c) return null; window.__xyQaCast = null; return c.stop(); }"""

# ── M-2 无态窗口取证（波次间隙 / 战场无敌）─────────────────────────────────────
# 成因：battle.js:1031 的 ready 条件含 `s.foes.length && !s.delay`，而 L1048 的 st 三元链在
# `skill && !used && lock<=0 && cdLeft<=0` 但战场不可打时得到 `''` → 三槽同时「无 bt-sk-* + disabled」，
# 与架构 §2.4「未得 = 无状态类」同形。合法的无态成因共三类：
#   (a) 未得 `!skill` → battle.js:1064 槽位名写「未得」；
#   (b) 波次间隙 `s.delay`（battle.js:791 每段必现 1.6 游戏秒；L974 notice() 首分支写「整装出发/功成」）；
#   (c) 刷怪间隙 `s.foes.length===0 && s.spawned<s.count`（battle.js:787 早退，此时既无 delay 也无目标）。
# s.delay 不在 XY.Battle 暴露面上（battle.js:1114 只有 start/pause/stop/hint/counts/isBattling），
# 同帧可观测面只有：
#   ① .bt-notice 文案 ∈ DELAY_NOTICES（battle.js:974 notice() 首分支，直接由 s.delay 得出）
#   ② XY.Field.info().foeRings.length === 0（field.js:1056 draw() 每帧重建 targets，L1244 由
#      targets 产出 foeRings；s.foes 为空 ⇒ foeRings 为空，故 foeRings>0 是「场上确有可打目标」的充分证据）
# 取窗口靠可控构造而非碰运气：进战前把第 1 段削成「4 只 1 血」（hp=0.001 + counts=[4,1,1]），
# battle.js:791 的 s.delay=1.6 必出现；页内后台轮询（10ms）在 delay 帧同帧抓三槽快照并立刻
# XY.Battle.pause() 停帧（battle.js:802 frame() 首行 return → render 全冻结），使 1.6 秒瞬态
# 变成可反复求值、可承载真实点击的确定样本。
# 轮询器自跑（不 await）⇒ 取样时刻不受 Python↔浏览器往返耗时摆布；抓到 delay 帧时若三槽还没被
# 生产路径渲染过（本用例此刻尚无英雄被选中），按本套件既有手法（见 _pick_visual_center）在页内
# 派发一次真实 MouseEvent click 选中唐僧，再同帧重取 —— 选中只影响 render() 是否写槽位，不伪造状态。
# 局限：窗口真实长度 = 1.6/倍速 游戏秒，故本块固定在 ×1 速、尚未施法的时刻运行；
#       foeRings 只统计 gx!=null 的目标，故只用于「有目标」的正向证明，不反过来推断「无目标」。
_DELAY_SEED_JS = r"""() => {
  const es = XY.BALANCE.enemyScale;
  es.hp = 0.001;                        // makeFoe 的 Math.max(1,…) 保证 1 血（不会出现 0 血除零）
  XY.battleCounts = () => [4, 1, 1];    // 第 1 段 4 只 1 血 → 打完即 battle.js:791 置 s.delay；第 2 段起交回 4 只厚血
  return { hp: es.hp, atk: es.atk, counts: XY.battleCounts(null, 4) };
}"""

_DELAY_RESTORE_JS = r"""() => {
  const es = XY.BALANCE.enemyScale;
  es.hp = 60;                           // 交回 _endless_wave 语义：后续段落仍不会在测试中途清段
  XY.battleCounts = () => [4, 4, 4];
  return { hp: es.hp, counts: XY.battleCounts(null, 4) };
}"""

# 同帧读取器：一次同步求值里同时取回 notice 文案 / foeRings 数量 / 栏可见性 / 三槽
# （类名、data-st、disabled、槽位名、data-f、--skfill），行字段口径与 _SKILL_ROWS_JS 中
# _assert_skill_mutex 实际消费的键保持一致，避免「无态分支」与「常规分支」两套判据漂移。
# JS 单线程 ⇒ 同一份样本内部自洽：状态串与 delay 信号必然同帧，不需要靠采样时机猜成因。
_DELAY_FRAME_JS = r"""() => {
  window.__xyQaFrame = () => {
    const n = document.querySelector('.bt-notice');
    const t = document.querySelector('.bt-title');
    const bar = document.querySelector('.bt-skills');
    const info = XY.Field.info();
    const nt = n ? (n.textContent || '').trim() : '';
    const warn = n ? n.classList.contains('bt-warn') : false;
    const foes = info && info.foeRings ? info.foeRings.length : 0;
    const bh = bar ? !!bar.hidden : true;
    const ttl = t ? (t.textContent || '').trim() : '';
    // 与 battle.js:974 一一对应（DELAY_NOTICES 的页内镜像）：s.delay 期间 notice 只会是这两条。
    const delayish = nt === '整装出发' || nt === '功成';
    const rows = Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
      const cs = getComputedStyle(b);
      const tx = b.querySelector('.btn-tx');
      return {
        id: b.dataset.id, cls: b.className,
        hits: ['ready', 'cool', 'used', 'locked'].filter(k => b.classList.contains('bt-sk-' + k)),
        hasSt: b.hasAttribute('data-st'), st: b.getAttribute('data-st'),
        f: b.getAttribute('data-f'), skfill: parseFloat(cs.getPropertyValue('--skfill')) || 0,
        disabled: b.disabled, aria: b.getAttribute('aria-label'),
        tx: tx ? tx.textContent : '',
        nt: nt, foes: foes, bh: bh, ttl: ttl,
      };
    });
    return { nt: nt, ttl: ttl, warn: warn, foes: foes, bh: bh, delayish: delayish, rows: rows };
  };
  return true;
}"""

# 后台轮询器：每 10ms 同帧取样，全程累计「渲染帧 / 有态帧 / 无态帧 / 漏洞帧」，
# 抓到第一个 delay 帧就把三槽渲染出来（必要时页内点一次唐僧卡）并停帧冻结。
# bad（必须为 0）= 空 data-st 但同帧 foeRings>0、notice 不在 DELAY_NOTICES、槽位名又不是「未得」
#   —— 即「无态既非 delay/无敌也非未得」的真漏洞。
# renderedFrames / readyFrames / statelessFrames 用来证明上面这条判据不是空跑（分支不可恒真）。
_DELAY_POLL_JS = r"""() => {
  const R = window.__xyQaResult = {
    caught: false, done: false, polled: 0, delayFrames: 0, statelessFrames: 0,
    renderedFrames: 0, readyFrames: 0, bad: 0, badSample: null, healed: false,
    notices: [], frozen: null, again: null, pausePanel: false, battling: false,
  };
  const rendered = (f) => f.rows.length === 3 && f.rows.every(r => r.hasSt);
  const tally = (f) => {
    R.polled++;
    if (R.notices.indexOf(f.nt) < 0) R.notices.push(f.nt);
    if (f.delayish) R.delayFrames++;
    if (!rendered(f)) return false;
    R.renderedFrames++;
    const zero = f.rows.filter(r => !r.hits.length);
    if (zero.length) R.statelessFrames++;
    if (!zero.length) R.readyFrames++;
    const bad = (!f.delayish && f.foes > 0) ? zero.filter(r => r.tx !== '未得') : [];
    if (bad.length) { R.bad++; if (!R.badSample) R.badSample = { nt: f.nt, foes: f.foes, polled: R.polled, rows: bad }; }
    return true;
  };
  (async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let k = 0; k < 1500; k++) {
      const f = window.__xyQaFrame();
      tally(f);
      if (f.delayish && !R.caught) {
        if (!rendered(f)) {
          const card = document.querySelector('.bt-party [data-do="select"][data-id="tang"]');
          if (card && !card.disabled) {
            card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            R.healed = true;
          }
        }
        const g = window.__xyQaFrame();
        tally(g);
        if (rendered(g) && g.rows.every(r => r.disabled) && g.foes === 0) {
          XY.Battle.pause();               // battle.js:106 → 停 rAF，render 冻结（无 resume 出口，只能真实点「继续西行」）
          R.caught = true;
          R.frozen = g;
          R.again = window.__xyQaFrame();
          const p = document.querySelector('.bt-pause');
          R.pausePanel = !!p && p.hidden === false;
          R.battling = XY.Battle.isBattling();
          break;
        }
      }
      await wait(10);
    }
    R.done = true;
  })();
  return true;
}"""

# 停帧后独立往返重读（与 R.frozen / R.again 逐字段比对，证明样本已被测试固定住）。
_DELAY_READ_JS = r"""() => (window.__xyQaFrame ? window.__xyQaFrame() : null)"""

# 无态槽真实点击前后的动态面（交给 harness.click_disabled 的 dynamic 前后比对）。
_DELAY_SLOTS_JS = r"""() => window.__xyQaFrame().rows.map(r => [r.id, r.cls, r.st, r.f, String(r.disabled), r.tx, r.aria, r.nt, r.foes])"""

# 现场（未停帧）无态窗口判据：notice ∈ DELAY_NOTICES 且三槽已被生产路径渲染、全部零命中且 disabled、
# foeRings 归零、技能栏可见。只消费同帧可观测面，不读 s.delay（不在 XY.Battle 暴露面上）。
_DELAY_LIVE_WAIT_JS = r"""() => {
  const f = window.__xyQaFrame ? window.__xyQaFrame() : null;
  if (!f || !f.delayish || f.rows.length !== 3) return false;
  return f.rows.every(r => r.hasSt && !r.hits.length && r.disabled) && f.foes === 0 && !f.bh;
}"""

# 离开无态窗口：不再 delay、场上确有目标、三槽重新各自拿到 1 个四态类。
_DELAY_OVER_WAIT_JS = r"""() => {
  const f = window.__xyQaFrame ? window.__xyQaFrame() : null;
  return !!f && !f.delayish && f.foes > 0 && f.rows.length === 3
    && f.rows.every(r => r.hits.length === 1 && r.hasSt && r.st === r.hits[0]);
}"""

_DELAY_SUMMARY_KEYS = (
    "caught", "done", "polled", "delayFrames", "statelessFrames", "renderedFrames",
    "readyFrames", "bad", "healed", "notices", "pausePanel", "battling",
)

_FIT_JS = r"""() => { const de = document.documentElement;
  return { sw: de.scrollWidth, cw: de.clientWidth, rows: Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
    const cs = getComputedStyle(b), r = b.getBoundingClientRect();
    const tx = b.querySelector('.btn-tx'), face = b.querySelector('.sk3d-face');
    const tr = tx ? tx.getBoundingClientRect() : null, fr = face ? face.getBoundingClientRect() : null;
    return { id: b.dataset.id, h: +r.height.toFixed(2),
      slack: tr ? +(r.bottom - parseFloat(cs.borderTopWidth) - tr.bottom).toFixed(2) : null,
      gap: (tr && fr) ? +(tr.top - fr.bottom).toFixed(2) : null,
      txH: tr ? +tr.height.toFixed(2) : null }; }) }; }"""

# 三主题专属四态指纹（S4 新增，不改 _STATE_CONTRACT_JS / _SKILL_ROWS_JS）：
# 在当前 body[data-skill-theme] 下，逐槽打 bt-sk-{ready,cool,used,locked} 类名、
# 读 getComputedStyle 的原始 boxShadow / borderTopColor / backgroundImage / filter / backgroundColor，
# 用完立即复原 className。返回每槽四态 key + distinct + restored，供主题内互异与跨主题同状态互异比对。
_THEME_FINGERPRINT_JS = r"""() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
  const keep = b.className;
  const snap = () => { const c = getComputedStyle(b);
    return { sh: c.boxShadow, bc: c.borderTopColor, bi: c.backgroundImage, fi: c.filter, bgc: c.backgroundColor,
      key: [c.boxShadow, c.borderTopColor, c.backgroundImage, c.filter, c.backgroundColor].join('|') }; };
  const live = snap();
  const out = { id: b.dataset.id, theme: document.body.dataset.skillTheme };
  for (const k of ['ready', 'cool', 'used', 'locked']) { b.className = 'bt-skill has-ico bt-sk-' + k; out[k] = snap(); }
  b.className = keep;
  out.restored = snap().key === live.key && b.className === keep;
  out.distinct = new Set([out.ready.key, out.cool.key, out.used.key, out.locked.key]).size;
  return out;
})"""

# DEF-2 正向断言专用（S5 新增）：读 ready 态的 animation-* computed 值。
# 沿用 _THEME_FINGERPRINT_JS 的「临时改类名 → 读 → 复原」纪律，因此不依赖真实战斗时序
# （不需要槽位真的处于 ready），只要 bt-sk-ready 类名在，常规/主题 ready 规则就会命中，
# animationName / animationDuration / animationIterationCount 可确定性取到；kept 自证零残留。
_READY_ANIM_JS = r"""() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
  const keep = b.className;
  b.className = 'bt-skill has-ico bt-sk-ready';
  const c = getComputedStyle(b);
  const out = { id: b.dataset.id, theme: document.body.dataset.skillTheme,
    name: c.animationName, dur: c.animationDuration, iter: c.animationIterationCount };
  b.className = keep;
  out.kept = b.className === keep;
  return out;
})"""

# 三主题下战斗底栏布局守门（S4 新增）：页面根无横向溢出，.bt-dots/.bt-controls/.bt-forms 均未被挤压。
_LAYOUT_JS = r"""() => {
  const de = document.documentElement;
  const box = sel => { const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect();
    return { sw: e.scrollWidth, cw: e.clientWidth, w: +r.width.toFixed(2), h: +r.height.toFixed(2), kids: e.children.length }; };
  return { sw: de.scrollWidth, cw: de.clientWidth,
    dots: box('.bt-dots'), controls: box('.bt-controls'), forms: box('.bt-forms') }; }"""

_DOTS_JS = r"""() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-dots .sk3d'));
  return { n: els.length,
    sizes: els.map(e => { const c = getComputedStyle(e); return [parseFloat(c.width), parseFloat(c.height)]; }),
    facesFit: els.every(e => { const f = e.querySelector('.sk3d-face');
      if (!f) return false;
      const c = getComputedStyle(f);
      return f.offsetWidth === e.clientWidth && f.offsetHeight === e.clientHeight &&
        c.borderRadius === '26%' && c.borderTopWidth === '0px' && c.outlineStyle === 'none'; }),
    sk: Array.from(new Set(els.map(e => getComputedStyle(e).getPropertyValue('--sk')))),
    srcs: els.map(e => { const f = e.querySelector('.sk3d-face'); return f ? f.getAttribute('src') : ''; }),
    ok: els.every(e => { const f = e.querySelector('.sk3d-face'); return !!f && f.complete && f.naturalWidth > 0; }) }; }"""

# 12 枚母版全部可加载：图片失败时 .sk3d-fb 兜底汉字会进入「必须显示 Ns 读秒」的位置，
# 会同时打破读秒正则与可见 CJK 门禁 → 先把它拦在前面（技能栏是首个踩到该风险的位置）。
_ICONS_UNLOADED_JS = r"""async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rows = XY.SkillIcon.IDS.map(id => { const i = new Image(); i.src = XY.SkillIcon.BASE + id + '.webp'; return { id: id, el: i }; });
  for (let k = 0; k < 60 && !rows.every(o => o.el.complete); k++) await wait(50);
  return rows.filter(o => !(o.el.complete && o.el.naturalWidth > 0)).map(o => o.id);
}"""


def _skill_rows(h):
    """技能栏三槽的四态类名 / dataset 三键 / computed style 指纹快照。"""
    return h.js(_SKILL_ROWS_JS)


def _churn_on(h):
    h.js(_CHURN_JS, "on")


def _churn_off(h):
    return h.js(_CHURN_JS, "off")


def _cast_pulse_on(h):
    h.js(_CAST_PULSE_ON_JS)


def _cast_pulse_off(h):
    return h.js(_CAST_PULSE_OFF_JS)


def _assert_skill_icons(h, hero, ids, rows):
    """§6.B-1/2：三槽 src 枚举 + dataset.sk 一致 + 技能栏不再输出通用 .btn-ico。"""
    want = SKILL_BAR_ICONS[hero]
    h.expect_eq([r["src"] for r in rows], ["assets/skills/%s.webp" % i for i in want], "%s 三槽 .sk3d-face src 枚举" % hero)
    h.expect_eq([r["sk"] for r in rows], list(want), "%s dataset.sk 与图标 id 一致" % hero)
    h.expect(all(i in ids for i in want), "%s 三枚图标 id 均在 XY.SkillIcon.IDS 全集内" % hero)
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-skills .btn-ico').length"), 0, "%s 技能栏不再输出通用 .btn-ico" % hero)
    h.expect(all(r["faceOk"] for r in rows), "%s 三枚技能 webp 均已加载（complete && naturalWidth>0）" % hero)
    h.expect_eq(sum(1 for r in rows if r["fbOn"]), 0, "%s 无槽位落到 .sk3d-fb-on 图片兜底" % hero)
    h.expect_eq(sum(r["fbGx"] for r in rows), 3, "%s 兜底字符本身已图字化（.sk3d-fb .gx，不产生裸 CJK）" % hero)


def _assert_skill_mutex(h, rows, tag, names=None):
    """§6.B-3/4 四态类与 dataset/disabled/aria 咬合 + M-2 无态语义（按同帧战场上下文分支）。

    M-2 口径（不再是「无条件恰好 1 个」的隐式采样假设）：
      · 非无态窗口（同帧 foeRings>0 且 notice 不在 DELAY_NOTICES）：每槽命中数恰好 1，且 data-st 与类名一致；
      · 无态窗口（delay / 场上无可打目标）：零命中槽必须 data-st==='' 且 disabled===true，
        槽位名仍是技能名（不是读秒、不是「未得」）；带 cd/uses/lock 的槽保留 cool/used/locked 属预期；
      · 两分支共用：任一槽最多 1 个四态类；data-st 空串 ⟺ 零命中；零命中只能来自 delay/无敌 或 「未得」。
    names 传入该角色三槽技能名时，额外把无态槽位名钉到技能名集合（而不只是「非读秒 / 非未得」）。
    """
    h.expect(bool(rows), "%s 同帧快照取到技能槽（M-2 分支前提）" % tag)
    if not rows:
        return
    nt = rows[0]["nt"]
    foes = rows[0]["foes"]
    delayish = nt in DELAY_NOTICES
    window = delayish or foes == 0
    hits = [len(r["hits"]) for r in rows]
    h.expect_eq([bool(r["hasSt"]) for r in rows], [True] * len(rows), "%s 三槽均已写入 data-st（栏已由生产路径渲染过，快照 %r）" % (tag, [r["cls"] for r in rows]))
    h.expect(all(n <= 1 for n in hits), "%s 四态类互斥：任一槽最多 1 个 bt-sk-*（快照 %r）" % (tag, [r["cls"] for r in rows]))
    zero = [r for r in rows if not r["hits"]]
    one = [r for r in rows if r["hits"]]
    if window:
        for r in zero:
            h.expect_eq(r["st"], "", "%s 无态窗口槽%s data-st 为空串（notice=%r foeRings=%r）" % (tag, r["id"], nt, foes))
            h.expect(r["disabled"], "%s 无态窗口槽%s 必须 disabled（战场不可施法，notice=%r）" % (tag, r["id"], nt))
            h.expect(not re.match(r"^\d+s$", r["tx"]), "%s 无态窗口槽%s 槽位名不是读秒（%r）" % (tag, r["id"], r["tx"]))
            h.expect(r["tx"] != "未得", "%s 无态窗口槽%s 槽位名不是「未得」（那是 !skill 的另一成因，需与 delay/无敌区分）" % (tag, r["id"]))
            if names is not None:
                h.expect(r["tx"] in list(names), "%s 无态窗口槽%s 槽位名仍为技能名 %r（候选 %r）" % (tag, r["id"], r["tx"], list(names)))
    else:
        h.expect_eq(hits, [1] * len(rows), "%s 非无态窗口：每槽恰好 1 个 bt-sk-*（快照 %r，notice=%r foeRings=%r）" % (tag, [r["cls"] for r in rows], nt, foes))
        h.expect_eq([r["st"] for r in rows], [r["hits"][0] for r in rows], "%s data-st 与四态类名一致" % tag)
    # 两分支共用的咬合契约（把「无态只与 delay/无敌同时出现」锁成契约）
    h.expect_eq([r["st"] == "" for r in rows], [len(r["hits"]) == 0 for r in rows], "%s data-st 空串 ⟺ bt-sk-* 零命中（快照 %r）" % (tag, [(r["st"], r["hits"]) for r in rows]))
    for r in one:
        h.expect_eq(r["st"], r["hits"][0], "%s 槽%s data-st=%r 与唯一类名 bt-sk-%s 一致" % (tag, r["id"], r["st"], r["hits"][0]))
    for r in zero:
        h.expect(
            window or r["tx"] == "未得",
            "%s 槽%s 出现无态但同帧既非 delay/无敌也非「未得」（notice=%r foeRings=%r tx=%r cls=%r）" % (tag, r["id"], nt, foes, r["tx"], r["cls"]),
        )
    h.expect_eq([r["disabled"] for r in rows], [r["st"] != "ready" for r in rows], "%s 仅 ready 槽可点，其余一律 disabled" % tag)
    for r in rows:
        h.expect_eq(r["f"], str(round(r["skfill"])), "%s 槽%s dataset.f == Math.round(--skfill)（实测 %r/%r）" % (tag, r["id"], r["f"], r["skfill"]))
        h.expect((r["aria"] or "").endswith(r["tx"]), "%s 槽%s aria-label 尾段与槽位名同步（%r/%r）" % (tag, r["id"], r["aria"], r["tx"]))


def _assert_ready_fingerprint(h, rows, tag):
    """§6.B-3 真态 ready：绲金外发光、无 conic 遮罩、无灰度、无朱印、--skfill 归零。"""
    h.expect_eq([r["st"] for r in rows], ["ready"] * 3, "%s 三槽真态 ready" % tag)
    h.expect(all(r["gold"] for r in rows), "%s ready 指纹：boxShadow 含 rgb(185, 138, 60)" % tag)
    h.expect(all(not r["conic"] and r["filter"] == "none" for r in rows), "%s ready 无冷却遮罩、无灰度" % tag)
    h.expect(all(not r["seal"] for r in rows), "%s ready 描边非朱印" % tag)
    h.expect(all(r["skfill"] == 0 and r["afterSkfill"] == 0 for r in rows), "%s ready --skfill=0deg 且前景层同值" % tag)
    h.expect(all(r["afterConic"] is False for r in rows), "%s ready 前景遮罩层无 conic 残留" % tag)
    h.expect(all(not re.match(r"^\d+s$", r["tx"]) for r in rows), "%s ready 槽位名为技能名而非读秒" % tag)


def _assert_cool_fingerprint(h, rows, tag):
    """§6.B-3 真态 cool：conic 遮罩 + --skfill>0deg + 读秒 + disabled；未施放槽不受牵连。"""
    cool = rows[0]
    h.expect_eq(cool["hits"], ["cool"], "%s 施放后本命槽唯一命中 cool（快照 %r）" % (tag, cool["cls"]))
    h.expect(cool["conic"], "%s cool 指纹：background-image 以 conic-gradient( 开头（%r）" % (tag, cool["bg"][:52]))
    h.expect(cool["skfill"] > 0, "%s cool 的 --skfill > 0deg（实测 %r）" % (tag, cool["skfill"]))
    h.expect(bool(re.match(r"^\d+s$", cool["tx"])), "%s cool 槽位名为读秒（%r）" % (tag, cool["tx"]))
    h.expect(cool["disabled"], "%s cool 槽 disabled" % tag)
    h.expect(not cool["gold"] and not cool["gray"] and not cool["seal"], "%s cool 不带金边/灰度/朱印" % tag)
    h.expect(
        cool["afterConic"] is True and abs(cool["afterSkfill"] - cool["skfill"]) < 0.05,
        "%s 前景遮罩层 .bt-sk-ico::after 与槽同角度（@property inherits:true，实测 %r/%r）" % (tag, cool["afterSkfill"], cool["skfill"]),
    )
    for r in rows[1:]:
        h.expect_eq(r["hits"], ["ready"], "%s 未施放槽仍为 ready（槽间互不污染，%s）" % (tag, r["id"]))


def _assert_state_contract(h, tag):
    """§6.B-4：used / locked（及 battle_full 不可达的「未得」）用契约法校验，用完复原。"""
    got = h.js(_STATE_CONTRACT_JS)
    h.expect_eq(len(got), 3, "%s 三槽均可做四态契约校验" % tag)
    h.expect_eq([g["restored"] for g in got], [True] * 3, "%s 契约校验后 className 与样式完全复原" % tag)
    h.expect_eq([g["distinct"] for g in got], [4] * 3, "%s ready/cool/used/locked 四套指纹两两互异" % tag)
    for g in got:
        h.expect("rgb(185, 138, 60)" in g["ready"]["sh"], "%s 槽%s ready 契约=绲金外发光" % (tag, g["id"]))
        h.expect(g["cool"]["bi"].startswith("conic-gradient("), "%s 槽%s cool 契约=conic 遮罩（%r）" % (tag, g["id"], g["cool"]["bi"][:44]))
        h.expect("grayscale" in g["used"]["fi"], "%s 槽%s used 契约=灰度令符（%r）" % (tag, g["id"], g["used"]["fi"]))
        h.expect_eq(g["locked"]["bc"], "rgb(178, 58, 42)", "%s 槽%s locked 契约=朱印描边" % (tag, g["id"]))
        h.expect(
            g["none"]["fi"] == "none" and g["none"]["bi"] == "none"
            and "rgb(185, 138, 60)" not in g["none"]["sh"] and g["none"]["bc"] != "rgb(178, 58, 42)",
            "%s 槽%s 无态基线（未得/未选中）不带任何四态指纹（快照 %r）" % (tag, g["id"], g["none"]),
        )
        h.expect(g["noneNe"] >= 3, "%s 槽%s 无态与四态至少 3 项互异（实测 %r）" % (tag, g["id"], g["noneNe"]))


def _assert_cool_progress(h, seq):
    """§6.B-5：冷却推进中 --skfill 非递增，且前景层同值、dataset.f 同步、槽位名恒为读秒。"""
    h.expect(len(seq) >= 8, "--skfill 采样次数 ≥ 8（实际 %d）" % len(seq))
    h.expect_eq([r["st"] for r in seq], ["cool"] * len(seq), "采样期间本命槽始终处于 cool")
    vals = [r["f"] for r in seq]
    h.expect(all(vals[i] >= vals[i + 1] for i in range(len(vals) - 1)), "--skfill 剩余遮罩角随冷却推进非递增: %r" % (vals,))
    h.expect(vals[0] - vals[-1] >= 20, "采样窗口内遮罩角确有推进（否则等于没测）: %r" % (vals,))
    h.expect(all(r["dsf"] == str(round(r["f"])) for r in seq), "采样期间 dataset.f 始终等于 round(--skfill): %r" % ([(r["dsf"], r["f"]) for r in seq],))
    h.expect(all(abs((r["after"] or 0) - r["f"]) < 0.05 for r in seq), "前景遮罩层与槽读到同一个 --skfill: %r" % ([(r["after"], r["f"]) for r in seq],))
    h.expect(all(r["conic"] and r["afterConic"] for r in seq), "遮罩同时落在 button 背景层与 .bt-sk-ico::after 前景层")
    h.expect(all(re.match(r"^\d+s$", r["tx"]) for r in seq), "采样期间槽位名恒为读秒（不被兜底汉字打断）: %r" % ([r["tx"] for r in seq],))


def _assert_skfill_registered(h):
    """--skfill 必须由 @property 注册（<angle> + inherits:true + initial-value:0deg），
    且与 .bt-dots 的 --fill（已恢复比例）分属不同元素/不同方向 —— 禁止同值断言。"""
    fact = h.js(
        "() => { const i = document.querySelector('.bt-dots i'); const b = document.querySelector('.bt-skills button');"
        " return { root: getComputedStyle(document.documentElement).getPropertyValue('--skfill'),"
        "   skillFill: b ? getComputedStyle(b).getPropertyValue('--fill') : null,"
        "   skillSkfill: b ? getComputedStyle(b).getPropertyValue('--skfill') : null,"
        "   dotFill: i ? getComputedStyle(i).getPropertyValue('--fill') : null }; }"
    )
    h.expect_eq(fact["root"], "0deg", "--skfill 已由 @property 注册（未注册时根节点读到空串）")
    h.expect_eq(fact["skillSkfill"], "0deg", "ready 槽 --skfill 归零")
    h.expect(fact["skillFill"] in ("", None), "--fill 不写在技能槽上（它属于 .bt-dots 恢复环）: %r" % (fact,))
    h.expect(fact["dotFill"] not in ("", None), ".bt-dots i 仍持有自身 --fill: %r" % (fact,))


def _assert_bar_fit(h, tag, want_h):
    """§6.B-6 + 版式契约：无横向溢出、槽位高度落 clamp 契约值、槽位名不被裁切、图标不压字。"""
    lay = h.js(_FIT_JS)
    h.expect(lay["sw"] <= lay["cw"], "%s 技能栏不产生横向溢出（scroll %r ≤ client %r）" % (tag, lay["sw"], lay["cw"]))
    h.expect_eq(len(lay["rows"]), 3, "%s 技能栏恒三槽" % tag)
    h.expect(all(abs(r["h"] - want_h) <= 0.5 for r in lay["rows"]), "%s 槽位高度 == %s（clamp(66px,9.6vh,80px)，实测 %r）" % (tag, want_h, [r["h"] for r in lay["rows"]]))
    h.expect(all(r["slack"] >= 0 for r in lay["rows"]), "%s .btn-tx 未被裁切（tx.bottom ≤ 内容盒底，实测 %r）" % (tag, [r["slack"] for r in lay["rows"]]))
    h.expect(all(r["gap"] >= 0 for r in lay["rows"]), "%s 图标不压槽位名（tx.top ≥ face.bottom，实测 %r）" % (tag, [r["gap"] for r in lay["rows"]]))
    h.expect(all(r["txH"] >= 11 for r in lay["rows"]), "%s 槽位名行高可读（line-height:1.35，实测 %r）" % (tag, [r["txH"] for r in lay["rows"]]))


def _assert_dots_tile(h, ids, tag):
    """取布局尺寸，排除头像攻击脉冲与牌面透视变换对包围盒的影响。"""
    dots = h.js(_DOTS_JS)
    h.expect_eq(dots["n"], 12, "%s 护法圈三槽点位共 12 枚令符图标" % tag)
    h.expect_eq(sorted(dots["srcs"]), sorted("assets/skills/%s.webp" % i for i in ids), "%s 12 枚槽位点图标 == XY.SkillIcon.IDS 全集" % tag)
    h.expect_eq(dots["ok"], True, "%s 槽位点 webp 均已加载" % tag)
    h.expect_eq(dots["sk"], ["26px"], "%s .bt-dots .sk3d 令牌为 --sk:26px" % tag)
    h.expect_eq(dots["facesFit"], True, "%s .sk3d-face 铺满图标，不受头像尺寸、圆边框及选中描边影响" % tag)
    lo, hi = DOTS_TILE_RANGE
    h.expect(all(lo <= n <= hi for size in dots["sizes"] for n in size), "%s .bt-dots .sk3d 宽高在 %s~%s 容差带内（实测 %r）" % (tag, lo, hi, dots["sizes"]))


def _assert_static_skills(h, rec, ms, tag):
    """§6.B 无 DOM churn：静止 ≥ms 内技能栏子树零增删、三键零变更、图标零重写。"""
    h.expect(rec is not None, "%s ≥%dms 静止观察器已回收" % (tag, ms))
    if rec is None:
        return
    h.expect_eq(rec["attrs"], {}, "%s 静止期 data-sk/data-st/data-f/class/style 零变更（快照 %r）" % (tag, rec))
    h.expect_eq(rec["childList"], 0, "%s 静止期 .bt-skills 子树无节点增删" % tag)
    h.expect_eq(rec["icoWrites"], 0, "%s 静止期 .bt-sk-ico innerHTML 零写入" % tag)
    h.expect_eq(rec["txWrites"], 0, "%s 静止期 .btn-tx 零重写（读秒不跳帧抖动）" % tag)
    h.expect_eq(rec["chars"], 0, "%s 静止期无文本节点改动" % tag)
    h.expect_eq(rec["hidden"], 0, "%s 静止期技能栏不反复显隐" % tag)


def _ring_tangent_js(snap_key):
    """血圈=碰撞圆外切（AC-1）：全部 dPx ≥ Rpx+f.r−0.5 且 ≥1 只贴圈 |dPx−(Rpx+f.r)|≤2.5。
    foeRings 已是屏幕 px（gx=x*W/100、gy=y*H/100、rpx=foeR*W/100），
    dPx = hypot(f.x−Cx, f.y−Cy) ≡ ringDist*W/100，故不对 y 差二次乘 view.h/view.w。"""
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0) || !i.foeRings || !i.foeRings.length) return false;"
        " const Rpx = i.ring.r * i.view.w / 100, Cx = i.ring.x * i.view.w / 100, Cy = i.ring.y * i.view.h / 100;"
        " const rows = i.foeRings.map(f => { const d = Math.hypot(f.x - Cx, f.y - Cy), lim = Rpx + f.r;"
        "   return { gap: d - lim, abs: Math.abs(d - lim) }; });"
        " if (!rows.every(r => r.gap >= -0.5) || !rows.some(r => r.abs <= 2.5)) return false;"
        " window[%s] = { n: rows.length, minGap: Math.min(...rows.map(r => r.gap)),"
        "   minAbs: Math.min(...rows.map(r => r.abs)), r: i.ring.r, w: i.view.w, h: i.view.h };"
        " return true; }" % json.dumps(snap_key)
    )


def _wait_ring_tangent(h, snap_key, tag, timeout=10000):
    h.wait_js(
        _ring_tangent_js(snap_key),
        timeout=timeout,
        label="%s血圈外切：全部 dPx≥Rpx+f.r−0.5 且 ≥1 只贴圈" % tag,
    )
    snap = h.js("() => window[%s]" % json.dumps(snap_key))
    h.expect(
        snap is not None and snap["minGap"] >= -0.5,
        "%s血圈外切：全部怪 dPx ≥ Rpx + f.r − 0.5（快照 %r）" % (tag, snap),
    )
    h.expect(
        snap is not None and snap["minAbs"] <= 2.5,
        "%s血圈贴圈：≥1 只 |dPx − (Rpx + f.r)| ≤ 2.5（快照 %r）" % (tag, snap),
    )


def _blades_wait_js(snap_key):
    """圈沿刀轮稳定帧（AC-1/AC-3/AC-5/AC-7）：同一帧内取快照，避免跳帧比较。
    条件：轮已启用、刀数=8、总刀数≤max、blits≤58、刀心半径与 Rpx 差≤1px、≥1 只怪 contact。
    快照只存派生量与计数，断言在 Python 侧完成（失败时报实际值）。"""
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0) || !Array.isArray(i.foeRings) || !Array.isArray(i.foeViews)) return false;"
        " const b = i.blades;"
        " if (!b || !b.enabled || !b.wheel) return false;"
        " const w = b.wheel, Rpx = i.ring.r * i.view.w / 100;"
        " if (w.n !== 8 || !(b.count <= b.max) || !(b.blits <= 58)) return false;"
        " if (!(Math.abs(w.rpx - Rpx) <= 1)) return false;"
        " if (!(i.foeRings.length >= 1 && i.foeRings.some(f => f.contact))) return false;"
        " const num = x => typeof x === 'number' && Number.isFinite(x);"
        " const KEYS = JSON.stringify(['fake','kind','r','seq','x','y']);"
        " window[%s] = { enabled: !!b.enabled, reduced: b.reduced, level: b.level, tier: b.tier,"
        "   count: b.count, max: b.max, blits: b.blits, spikes: b.spikes, exits: b.exits,"
        "   wn: w.n, wphase: w.phase, wrpx: w.rpx, wantRpx: Rpx, wtrail: w.trail, wframe: w.frame, wkr: w.r, wrev: w.rev, wdir: w.dir,"
        "   heroN: b.heroes.length, heroSum: b.heroes.reduce((a, x) => a + x.n, 0),"
        "   heroIds: b.heroes.map(x => x.id).join(','),"
        "   heroBadN: b.heroes.filter(x => !(Number.isInteger(x.n) && x.n >= 0 && x.n <= 3)).length,"
        "   heroBadOrb: b.heroes.filter(x => !num(x.orbRpx) || !num(x.orbR)).length,"
        "   heroBadBuff: b.heroes.filter(x => !(x.buff === null || typeof x.buff === 'string')).length,"
        "   frN: i.foeRings.length,"
        "   frBad: i.foeRings.filter(f => !(typeof f.contact === 'boolean' && f.fake === false && num(f.touch)"
        "     && num(f.impactQ) && num(f.preQ) && num(f.hitAlive) && num(f.whiteA)"
        "     && typeof f.spark === 'boolean' && num(f.exitFade) && num(f.x) && num(f.y) && num(f.r))).length,"
        "   frContact: i.foeRings.filter(f => f.contact).length, frFake: i.foeRings.filter(f => f.fake !== false).length,"
        "   frSpark: i.foeRings.filter(f => f.spark).length,"
        "   frPreQMax: i.foeRings.reduce((m, f) => Math.max(m, f.preQ), 0),"
        "   frBadRange: i.foeRings.filter(f => !(f.impactQ >= 0 && f.impactQ <= 1 && f.preQ >= 0 && f.preQ <= 1"
        "     && f.hitAlive >= 0 && f.hitAlive <= 1 && f.whiteA >= 0 && f.whiteA <= 1 && f.exitFade >= 0 && f.exitFade <= 1)).length,"
        "   fvN: i.foeViews.length,"
        "   fvBadKeys: i.foeViews.filter(v => JSON.stringify(Object.keys(v).sort()) !== KEYS).length,"
        "   ringR: i.ring.r, vw: i.view.w };"
        " return true; }" % json.dumps(snap_key)
    )


def _wait_blades(h, snap_key, tag, timeout=10000):
    """圈沿刀轮契约逐条断言（架构 §E）：等级档→刀数、相位、刀心半径=Rpx、预算、foeRings 新字段、foeViews 不变。"""
    num01 = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) != float("inf")
    h.wait_js(
        _blades_wait_js(snap_key), timeout=timeout,
        label="%s圈沿刀轮稳定帧（n=8、|wrpx−Rpx|≤1、blits≤58、≥1 只 contact）" % tag,
    )
    s = h.js("() => window[%s]" % json.dumps(snap_key))
    print("    [blades] %s快照: %s" % (tag, json.dumps(s, ensure_ascii=False)))
    h.expect_eq(s["enabled"], True, "%sblades.enabled 应为 true（战斗态有 ring）" % tag)
    h.expect(s["tier"] in (1, 2, 3), "%sblades.tier∈{1,2,3}（实际 %r）" % (tag, s["tier"]))
    h.expect_eq(s["wn"], 8, tag + "金色轮盘固定八刃")
    h.expect_eq(s["count"], 8, tag + "仅显示主角刀轮，不叠加个人飞刀")
    h.expect(s["level"] >= 1 and s["level"] <= 120, "%sblades.level 应在 [1,120]（实际 %r）" % (tag, s["level"]))
    h.expect(s["wphase"] > 0 and s["wphase"] <= 0.5 + 1e-9, "%swheel.phase 应∈(0, tick=0.5]（实际 %r）" % (tag, s["wphase"]))
    h.expect(abs(s["wrpx"] - s["wantRpx"]) <= 1, "%s刀心半径与 Rpx=ring.r*view.w/100 差应≤1px（实际 %r vs %r）" % (tag, s["wrpx"], s["wantRpx"]))
    h.expect(s["count"] <= s["max"], "%s总刀数 %r 应≤上限 %r" % (tag, s["count"], s["max"]))
    h.expect(s["blits"] <= 58, "%s本帧刀族 drawImage 次数 %r 应≤预算 58" % (tag, s["blits"]))
    h.expect(s["spikes"] <= 3 and s["exits"] <= 2, "%s交击槽应限流 spikes≤3、exits≤2（实际 %r/%r）" % (tag, s["spikes"], s["exits"]))
    h.expect(isinstance(s["reduced"], bool), "%sblades.reduced 应为布尔（实际 %r）" % (tag, s["reduced"]))
    # harness 全局 reduced_motion="reduce"（harness.py:277）→ 本用例真实验证的是降级链路
    if s["reduced"]:
        h.expect_eq(s["wtrail"], 0, "%sreduced 环境下 wheel.trail 应为 0（架构稳定值矩阵 reduced 行）" % tag)
        # DEF-B 已由生产 8227b43 修复、M2 三处漏门由 29fca39 修复 → 由「打印重现证据」升级为硬断言（不弱化）
        h.expect_eq(s["spikes"], 0, "%sreduced 环境交击获槽 spikes 应归零（架构 line 295 reduced 行）实际 %r" % (tag, s["spikes"]))
        h.expect_eq(s["exits"], 0, "%sreduced 环境 D 段残光获槽 exits 应归零（架构 line 295 reduced 行）实际 %r" % (tag, s["exits"]))
        h.expect_eq(s["frPreQMax"], 0, "%sreduced 环境 foeRings[].preQ 应恒 0（M2：接触弧退回 .55+.25·sin(t·9.4)）实际 %r" % (tag, s["frPreQMax"]))
    print("    [blades] %sreduced 取证: reduced=%r spikes=%r exits=%r trail=%r preQMax=%r\n"
          "    [blades] %sB1 口径取证: blits=%r spikes(获槽)=%r foeRings[].spark 实数=%r\n"
          "      ⇒ spikes/exits = 本帧获槽数，实发还受 blits≤58 截断；非饱和帧（blits<58）二者相等"
          % (tag, s["reduced"], s["spikes"], s["exits"], s["wtrail"], s["frPreQMax"],
             tag, s["blits"], s["spikes"], s["frSpark"]))
    # B1（架构 line 281–282 已改「获槽数」口径）浏览器侧守卫：获槽数 ≥ 环上 spark 标记数，非饱和帧必相等
    h.expect(s["frSpark"] <= s["spikes"],
        "%sfoeRings[].spark 枚数 %r 应≤ spikes 获槽数 %r（B1 口径：实发受 blits≤58 截断）" % (tag, s["frSpark"], s["spikes"]))
    if s["blits"] < 58:
        h.expect_eq(s["frSpark"], s["spikes"],
            "%s非饱和帧（blits=%r<58）实发火花枚数应等于 spikes 获槽数 %r（实际 %r）" % (tag, s["blits"], s["spikes"], s["frSpark"]))
    h.expect_eq(s["heroN"], 4, "%sheroes 应恰 4 位护法（实际 %r）" % (tag, s["heroN"]))
    h.expect(s["heroSum"] <= 8, "%s四人本命飞刀总数 %r 应≤8" % (tag, s["heroSum"]))
    h.expect_eq(s["heroBadN"], 0, "%s每位护法的 n 应为整数且∈[0,3]（越界 %d 项）" % (tag, s["heroBadN"]))
    h.expect_eq(s["heroBadOrb"], 0, "%s每位护法 orbRpx/orbR 应为有限值（非法 %d 项）" % (tag, s["heroBadOrb"]))
    h.expect_eq(s["heroBadBuff"], 0, "%sheroes[].buff 应为 null 或字符串（非法 %d 项）" % (tag, s["heroBadBuff"]))
    h.expect_eq(sorted(s["heroIds"].split(",")), sorted(["bajie", "sha", "tang", "wukong"]), "%sheroes.id 集合应为四护法" % tag)
    h.expect_eq(s["wkr"], s["ringR"], "%swheel.r 应等于 info().ring.r（实际 %r vs %r）" % (tag, s["wkr"], s["ringR"]))
    h.expect(num01(s["wrev"]) and num01(s["wdir"]), "%swheel.rev/dir 应为有限值（角速率契约）" % tag)
    h.expect_eq(s["wframe"], "golden-wheel", tag + "战场使用金色刀轮")
    h.expect(num01(s["wtrail"]), "%swheel.trail 应为有限数值（无预兆帧可为 0，实际 %r）" % (tag, s["wtrail"]))
    h.expect_eq(s["frBad"], 0, "%sfoeRings 新字段类型应全合法（非法 %d 项）" % (tag, s["frBad"]))
    h.expect_eq(s["frBadRange"], 0, "%sfoeRings 四态量应全∈[0,1]（越界 %d 项）" % (tag, s["frBadRange"]))
    h.expect_eq(s["frFake"], 0, "%sfoeRings.fake 应恒 false（fake 怪不入环，违例 %d 项）" % (tag, s["frFake"]))
    h.expect(s["frContact"] >= 1, "%s至少 1 只怪 contact（实际 %r）" % (tag, s["frContact"]))
    h.expect_eq(s["fvBadKeys"], 0, "%sfoeViews 字段集应严格 ['fake','kind','r','seq','x','y']（越界 %d 项）" % (tag, s["fvBadKeys"]))
    return s


def _visual_outside_js(snap_key, mode):
    """怪物视觉居中于自身碰撞圆且随自身 rpx 缩放（AC-1/AC-2/AC-4/AC-5，替代旧 1.04*Rpx 外推口径）：
    - foeViews 每项 {seq,kind,fake,x,y,r} 字段合法（r>0）、kind 不为 scroll（scroll 不入 views）；
    - 非 fake 视图 seq 必在 foeRings（即非 fake 且非 scroll 的怪）、fake 视图 seq 不在 foeRings；
    - 视口 x 对齐：|v.x − fr.x| ≤ 1px；非飞行 |v.y − fr.y| ≤ 0.035*fr.r（lift=±0.018d，d≤1.8*rpx）；
      飞行 0 < fr.y − v.y ≤ 0.40*fr.r（lift∈[.11,.21]，d≤1.8*rpx → ≤0.378*rpx）；
    - 视觉半径随自身 rpx 缩放：v.r ≤ 1.62*fr.r（r2d=max((k+.15)d, shadowR) 上界）；
    - 3D：视图 x/y 为投影外接盒中心（m.mx/m.my）而非 gx/gy，故不做 x/y 对齐断言；
      只验同帧 Field3D.views() 与 foeViews 逐项一致（|Δ| ≤ 1e-6）且四至/16 角点有限。"""
    is3d = "true" if mode == "3d" else "false"
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0)"
        " || !Array.isArray(i.foeViews) || !i.foeViews.length || !Array.isArray(i.foeRings)) return false;"
        " const W = i.view.w, H = i.view.h;"
        " const num = x => typeof x === 'number' && Number.isFinite(x);"
        " const fv = i.foeViews;"
        " if (!fv.every(v => Number.isInteger(v.seq) && typeof v.kind === 'string' && typeof v.fake === 'boolean'"
        "   && num(v.x) && num(v.y) && num(v.r) && v.r > 0)) return false;"
        " if (!i.foeRings.every(f => Number.isInteger(f.seq) && num(f.x) && num(f.y) && num(f.r) && f.r > 0)) return false;"
        " const rings = new Map(i.foeRings.map(f => [f.seq, f]));"
        " const snap = { n: fv.length, foRings: i.foeRings.length, fakeN: fv.filter(v => v.fake).length,"
        "   scrollViews: fv.filter(v => v.kind === 'scroll').length, fakeInRings: 0, nonFakeMissing: 0,"
        "   flyingN: 0, maxDx: 0, maxDyRatio: 0, flyMinRatio: 0, flyMaxRatio: 0, maxRRatio: 0,"
        "   viewsN: 0, viewsMatch: false, maxR3Ratio: 0, cornersN: 0, r: i.ring.r, w: W, h: H };"
        " for (const v of fv) {"
        "   const f = rings.get(v.seq);"
        "   if (v.fake) { if (f) snap.fakeInRings++; continue; }"
        "   if (!f) { snap.nonFakeMissing++; continue; }"
        "   const ratio = v.r / f.r;"
        "   if (ratio > snap.maxRRatio) snap.maxRRatio = ratio;"
        "   if (%(is3d)s) continue;"
        "   const dx = Math.abs(v.x - f.x);"
        "   if (dx > snap.maxDx) snap.maxDx = dx;"
        "   if (!(dx <= 1)) return false;"
        "   if (!(ratio <= 1.62 + 1e-9)) return false;"
        "   if (v.kind === 'flying') {"
        "     const dr = (f.y - v.y) / f.r;"
        "     if (!(dr > 0) || !(dr <= 0.40 + 1e-9)) return false;"
        "     snap.flyingN++;"
        "     if (!snap.flyMinRatio || dr < snap.flyMinRatio) snap.flyMinRatio = dr;"
        "     if (dr > snap.flyMaxRatio) snap.flyMaxRatio = dr;"
        "   } else {"
        "     const dr = Math.abs(v.y - f.y) / f.r;"
        "     if (dr > snap.maxDyRatio) snap.maxDyRatio = dr;"
        "     if (!(dr <= 0.035 + 1e-9)) return false;"
        "   }"
        " }"
        " if (snap.scrollViews || snap.fakeInRings || snap.nonFakeMissing) return false;"
        " if (%(is3d)s) {"
        "   const vs = XY.Field3D.views();"
        "   if (!Array.isArray(vs) || vs.length !== fv.length) return false;"
        "   if (!vs.every((r, k) => { const v = fv[k];"
        "     return r.seq === v.seq && r.kind === v.kind && r.fake === v.fake"
        "       && Math.abs(r.x - v.x) <= 1e-6 && Math.abs(r.y - v.y) <= 1e-6 && Math.abs(r.r - v.r) <= 1e-6"
        "       && num(r.minX) && num(r.maxX) && num(r.minY) && num(r.maxY)"
        "       && Array.isArray(r.corners) && r.corners.length === 16 && r.corners.every(num); })) return false;"
        "   const ringsAll = new Map(i.foeRings.map(f => [f.seq, f]));"
        "   for (const r of vs) { const f = ringsAll.get(r.seq); if (f && f.r > 0 && r.r / f.r > snap.maxR3Ratio) snap.maxR3Ratio = r.r / f.r; }"
        "   snap.viewsN = vs.length; snap.viewsMatch = true; snap.cornersN = vs.length * 16;"
        " }"
        " window[%(key)s] = snap; return true; }"
    ) % {"is3d": is3d, "key": json.dumps(snap_key)}


def _wait_visual_outside(h, snap_key, tag, mode="2d", timeout=10000):
    h.wait_js(
        _visual_outside_js(snap_key, mode),
        timeout=timeout,
        label="%s视觉居中于自身碰撞圆且随 rpx 缩放（%s）" % (tag, mode),
    )
    snap = h.js("() => window[%s]" % json.dumps(snap_key))
    print("    [visual] %s视觉居中快照: %s" % (tag, json.dumps(snap, ensure_ascii=False)))
    h.expect(
        snap is not None and snap["scrollViews"] == 0 and snap["nonFakeMissing"] == 0 and snap["fakeInRings"] == 0,
        "%s视觉覆盖：scroll 不入 foeViews、非 fake 视图 seq 全在 foeRings、fake 不入 foeRings（快照 %r）" % (tag, snap),
    )
    if mode == "3d":
        h.expect(
            snap is not None and snap["viewsN"] == snap["n"] and snap["viewsMatch"] is True,
            "%s视觉同帧：Field3D.views() 与 foeViews 项数/seq/kind/fake/x/y/r 一致（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["cornersN"] == snap["viewsN"] * 16 and snap["viewsN"] >= 1,
            "%s投影外廓：views 每项外接盒四至/16 角点均为有限数（快照 %r）" % (tag, snap),
        )
    else:
        h.expect(
            snap is not None and snap["maxDx"] <= 1.0,
            "%s视觉居中：|v.x − foeRings.x| ≤ 1px（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["maxDyRatio"] <= 0.035,
            "%s视觉居中：非飞行 |v.y − foeRings.y| ≤ 0.035*rpx（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["flyingN"] >= 0 and snap["flyMaxRatio"] <= 0.40,
            "%s视觉居中：飞行 0 < (gy − v.y) ≤ 0.40*rpx（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["maxRRatio"] <= 1.62,
            "%s视觉缩放：v.r ≤ 1.62*rpx（快照 %r）" % (tag, snap),
        )


def _save_ground_shot(h, name):
    """贴圈帧 .bt-ground 截图证据（.artifacts/button-e2e/visual/current/，不入库）。"""
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    p = ARTIFACT_DIR / name
    h.page.locator(".bt-ground").screenshot(path=str(p))
    size = p.stat().st_size if p.is_file() else 0
    h.expect(p.is_file() and size > 0, "贴圈截图已保存：%s（%d 字节）" % (p.name, size))
    print("    [visual] 贴圈截图 %s %d bytes" % (p, size))
    return p


def _pick_visual_center(h):
    """按 foeViews 视觉中心真实派发 click 选取集火目标（AC-2/AC-9）：
    同目标连点会反选（battle.js focus===e ? null : e），多目标时轮转索引并避开上次目标；
    甘露/幻影无伤等 status 2.6 游戏秒与下一波 s.delay 期间点击被忽略，靠多轮重试覆盖。"""
    return h.js("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const g = document.querySelector('.bt-ground');
      const legend = () => { const el = document.querySelector('.bt-legend'); return el ? el.textContent.trim() : ''; };
      let idx = 0, last = -1;
      for (let round = 0; round < 40; round++) {
        const i = XY.Field.info();
        const inView = (i && i.view && Array.isArray(i.foeViews))
          ? i.foeViews.filter(v => v.x >= 0 && v.x <= i.view.w && v.y >= 0 && v.y <= i.view.h) : [];
        const real = inView.filter(v => !v.fake);
        const pool = real.length ? real : inView;
        if (pool.length) {
          let k = idx % pool.length;
          if (pool.length > 1 && pool[k].seq === last) { idx++; k = idx % pool.length; }
          const v = pool[k];
          if (pool.length > 1) idx++;
          last = v.seq;
          const r = g.getBoundingClientRect();
          g.dispatchEvent(new MouseEvent('click', {bubbles: true,
            clientX: r.left + v.x * r.width / i.view.w,
            clientY: r.top + v.y * r.height / i.view.h}));
          if (legend().startsWith('集火·')) return legend();
        }
        await wait(100);
        if (legend().startsWith('集火·')) return legend();
      }
      return legend();
    }""")


@case("atlas_nav", "fresh", "取经图章节前后切换、关卡选择、解锁状态与战前入口")
def atlas_nav(h):
    h.wait_title("一路向西")
    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .pin').length"), 9, "首卷关卡数")
    place = inner_text(h, ".place h2")
    h.expect_in("双叉岭", place, "默认关卡")
    h.expect_in("可挑战", place, "默认可挑战")
    h.expect_eq(btn_disabled(h, "do:prev"), True, "首卷上一卷禁用")
    h.expect_eq(btn_disabled(h, "do:next"), False, "首卷下一卷可点")
    clear_toast(h)
    h.click_disabled("do:prev", check_state=True)
    for sid in range(1, 10):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:select:2", settle=0.08)
    wait_text(h, ".place h2", "两界山")
    place = inner_text(h, ".place h2")
    h.expect_in("请先通过上一难", place, "锁定关卡提示")
    h.expect_eq(label_of(h, "do:go"), "未解锁", "锁定关卡按钮")
    h.expect_eq(btn_disabled(h, "do:go"), True, "锁定关卡进入禁用")
    clear_toast(h)
    h.click_disabled("do:go", check_state=True)

    h.click("do:select:1", settle=0.08)
    wait_text(h, ".place h2", "双叉岭")
    h.expect_eq(label_of(h, "do:go"), "查看敌情", "可挑战关卡按钮")
    h.expect_eq(btn_disabled(h, "do:go"), False, "可挑战关卡进入可点")
    h.click("do:go", settle=0.1)
    h.wait_title("双叉岭 · 战前")
    h.expect_eq(inner_text(h, ".center h2"), "寅将军", "战前妖王")
    h.click("do:back", settle=0.1)
    h.wait_title("取经图")

    h.click("do:next", settle=0.1)
    wait_text(h, ".place h2", "宝象国")
    place = inner_text(h, ".place h2")
    h.expect_in("请先完成上卷", place, "跨卷锁定提示")
    h.expect_eq(btn_disabled(h, "do:go"), True, "未解锁卷进入禁用")
    clear_toast(h)
    h.click_disabled("do:go", check_state=True)
    for sid in range(10, 19):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:prev", settle=0.1)
    wait_text(h, ".place h2", "双叉岭")
    h.expect_eq(btn_disabled(h, "do:prev"), True, "回到首卷上一卷禁用")
    h.expect_eq(btn_disabled(h, "do:next"), False, "回到首卷下一卷可点")

    for start in (19, 28, 37, 46, 55):
        pick_select(h, str(start))
        for sid in range(start, start + 9):
            h.click("do:select:%d" % sid, settle=0.05)
            wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    pick_select(h, "73")
    wait_text(h, ".place h2", "通天河畔")
    h.expect_eq(btn_disabled(h, "do:next"), True, "末卷下一卷禁用")
    h.expect_eq(btn_disabled(h, "do:prev"), False, "末卷上一卷可点")
    clear_toast(h)
    h.click_disabled("do:next", check_state=True)
    for sid in range(73, 82):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:prev", settle=0.1)
    wait_text(h, ".place h2", "铜台府")
    for sid in range(64, 73):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))
    h.click("do:next", settle=0.1)
    wait_text(h, ".place h2", "通天河畔")
    h.expect_eq(btn_disabled(h, "do:next"), True, "末卷再次确认下一卷禁用")

    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_controls", "battle_full", "主线战斗布阵、头像施法、阵形切换、倍速、托管与暂停撤退", timeout=25000)
def battle_controls(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.expect_eq(h.attr('[data-do="form:锋矢"]', "aria-pressed"), "true", "战前默认阵形")
    _endless_wave(h)
    # M-2：进战前把第 1 段削成「4 只 1 血」（必然打出 battle.js:791 的 s.delay），并先启好页内
    # 后台轮询器（10ms 一帧，同帧取样）——如等到 Python 侧再去抓 1.6 游戏秒的瞬态，就会被
    # CDP 往返耗时与战斗推进拉成概率性测不到。轮询器只在页内做只读求值 + pause，不改生产状态。
    h.js(_DELAY_SEED_JS)
    h.js(_DELAY_FRAME_JS)
    h.js(_DELAY_POLL_JS)
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "主线战斗已开始")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "main", "行程类型")
    h.expect_eq(run["id"], 28, "行程关卡")
    h.expect_eq(run["formation"], "锋矢", "行程阵形")
    h.expect_eq(run["failed"], False, "行程失败标记")

    h.expect_eq(_form_active(h), "锋矢", "默认阵形高亮")
    labels = [label_of(h, "do:form@" + name) for name in ("锋矢", "雁行", "龟甲", "锥形")]
    h.expect_eq(labels, ["锋矢阵", "雁行阵", "龟甲阵", "锥形阵"], "阵形按钮文案")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-forms button')).every(b => !b.disabled)"),
        True,
        "阵形按钮初始均可点",
    )
    h.expect_eq(label_of(h, "do:speed"), "× 1", "初始倍速")
    h.expect_eq(label_of(h, "do:mode"), "手动", "初始托管文案")
    for key, text in [
        ("do:select@tang", "唐僧 Lv.15"),
        ("do:select@wukong", "孙悟空 Lv.15"),
        ("do:select@bajie", "猪八戒 Lv.15"),
        ("do:select@sha", "沙悟净 Lv.15"),
    ]:
        h.expect_eq(label_of(h, key), text, key + " 文案")
        h.expect_eq(btn_disabled(h, key), False, key + " 可点")

    # ── M-2（评审收紧项）波次间隙无态窗口取证 ──────────────────────────────
    # 把「技能栏无态 = 未得 ∪ 战场无敌/整装」从「靠采样时机的隐式假设」变成被测试锁定的契约：
    # ① 冻结样本：页内轮询在 s.delay 首帧同帧取回 notice/foeRings/三槽，并立即 pause 停帧，
    #    证明该样本可被多次独立往返重读且逐字段一致（排除「读到两帧拼接」的可能）。
    # ② 现场样本：真实点击「继续西行」后在无遮罩的 delay 尾巴里对无态禁用槽做 click_disabled，
    #    证明槽位真的可达且点击不产生副作用（pause 面板是 inset:0 全覆盖层，不能拿它做真实点击现场）。
    h.wait_js("() => !!(window.__xyQaResult && window.__xyQaResult.caught)", timeout=15000,
              label="页内轮询已在波次间隙同帧抓到无态样本并停帧")
    win = h.js("() => window.__xyQaResult")
    brief = {k: win[k] for k in _DELAY_SUMMARY_KEYS}
    h.expect_eq(win["bad"], 0, "M-2 契约：整条采样时间线 0 个「空 data-st 却既非 delay、场上又有目标、槽位名又非未得」的帧（%r）" % (brief,))
    h.expect(win["renderedFrames"] >= 1, "M-2 采样非空跑：至少 1 帧三槽已由生产路径渲染（%r）" % (brief,))
    h.expect(win["statelessFrames"] >= 1, "M-2 分支必要：同一条时间线确实出现过无态帧（%r）" % (brief,))
    h.expect_eq(win["renderedFrames"], win["statelessFrames"],
                "冻结前所有已渲染帧都是无态帧（本块选中的英雄只在 delay 帧被渲染，readyFrames=%r）" % (win["readyFrames"],))
    h.expect_eq(win["healed"], True, "M-2 取样时刻不受 Python 往返摆布：轮询器自己把三槽渲染出来后冻结（%r）" % (brief,))
    h.expect_eq(win["pausePanel"], True, "M-2 停帧靠真实暂停面板生效（battle.js:106）")
    h.expect_eq(win["battling"], True, "M-2 冻结时战斗仍在进行（未提前结算）")
    h.expect("整装出发" in win["notices"], "M-2 同帧可观测面命中 DELAY_NOTICES（notice 序列 %r）" % (win["notices"],))
    frozen = win["frozen"]
    h.expect_eq(frozen["nt"], "整装出发", "第 1 段波次间隙 notice 必为「整装出发」（battle.js:974 的 wave!==3 分支）")
    h.expect_eq(frozen["foes"], 0, "无态窗口同帧 foeRings 归零（battle.js:790 的进入条件）")
    h.expect_eq(frozen["bh"], False, "无态样本取自已展开的技能栏（.bt-skills 未隐藏）")
    h.expect_eq(win["again"], frozen, "停帧后同帧二次读取与冻结样本逐字段一致（render 已随 frame() 停摆）")
    h.expect_eq(h.js(_DELAY_READ_JS), frozen, "停帧后独立往返重读仍逐字段一致（无态样本已被测试固定）")
    _assert_skill_mutex(h, frozen["rows"], "波次间隙无态（冻结）", names=SKILL_BAR_NAMES["tang"])
    h.expect_eq([(r["aria"] or "").split(" · ")[0] for r in frozen["rows"]], list(SLOT_TITLES),
                "无态窗口三槽 aria 前缀仍为槽位名（本命/战技/绝技，battle.js:1067）")
    print("    [m-2] 冻结无态样本 title=%r notice=%r foeRings=%r slots=%r summary=%r" % (
        frozen["ttl"], frozen["nt"], frozen["foes"],
        [(r["id"], r["cls"], r["st"], r["disabled"], r["tx"]) for r in frozen["rows"]], brief))

    # 真实「继续西行」恢复 → 在无遮罩的 delay 尾巴里取现场样本并对无态槽做真实禁用点击。
    # 此时尚未复原段厚血，所以就算尾巴赶不上，下一次波次间隙（第 2 段同样 1 血）仍会出现，wait 不会挂死。
    h.click("do:resume", settle=0.05)
    h.wait_js(_DELAY_LIVE_WAIT_JS, timeout=20000, label="现场无态窗口（无遮罩、三槽零命中且禁用）")
    live = h.js(_DELAY_READ_JS)
    _assert_skill_mutex(h, live["rows"], "波次间隙无态（现场）", names=SKILL_BAR_NAMES["tang"])
    h.expect_eq(live["nt"], "整装出发", "现场无态窗口 notice 仍为「整装出发」（%r）" % (live["nt"],))
    h.expect_eq(live["foes"], 0, "现场无态窗口 foeRings 仍为 0")
    print("    [m-2] 现场无态样本 title=%r notice=%r foeRings=%r slots=%r" % (
        live["ttl"], live["nt"], live["foes"],
        [(r["id"], r["cls"], r["st"], r["disabled"], r["tx"]) for r in live["rows"]]))
    h.click_disabled("do:skill@0", dynamic=_DELAY_SLOTS_JS, check_state=True)
    h.expect_eq(
        h.js(_DELAY_SLOTS_JS),
        [[r["id"], r["cls"], r["st"], r["f"], "true" if r["disabled"] else "false", r["tx"], r["aria"], r["nt"], r["foes"]] for r in live["rows"]],
        "真实点击无态禁用槽后三槽动态面逐字段不变（battle.js:1087 直接 return，cast 不会被触发）",
    )

    # 复原：第 3 段起交回 _endless_wave 语义（4 只厚血，后续不再中途清段），并确认已离开无态窗口。
    h.js(_DELAY_RESTORE_JS)
    h.wait_js(_DELAY_OVER_WAIT_JS, timeout=20000, label="离开无态窗口：下一段目标已登场且三槽回到有态")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "无态取证后战斗仍在进行")
    back_rows = _skill_rows(h)
    # 分支不恒真的正面证据：同一断言函数在「非无态窗口」上下文里走的是「恰好 1 个且 data-st==类名」强分支。
    h.expect(all(r["foes"] > 0 and r["nt"] not in DELAY_NOTICES for r in back_rows),
             "M-2 分支不恒真：离开窗口后的同帧上下文属于非无态窗口（%r）" % ([(r["nt"], r["foes"]) for r in back_rows],))
    _assert_skill_mutex(h, back_rows, "无态窗口离开后", names=SKILL_BAR_NAMES["tang"])
    # 收尾：取消轮询器选中的唐僧，回到原流程「尚未选中」基线（下方会再次真实点选展开技能栏）。
    h.click("do:select@tang", settle=0.08)
    _skills_hidden(h)
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .bt-picked').length"), 0, "无态取证收尾：已取消头像选中")

    # 倍速：×1 -> ×2 -> ×3（后续阵形冷却按 3 倍速等待）
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "二倍速文案")
    h.expect_eq(h.settings()["speed"], 2, "二倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 2, "二倍速持久化")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 3", "三倍速文案")
    h.expect_eq(h.settings()["speed"], 3, "三倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 3, "三倍速持久化")

    # 战中阵形切换：每次切换 3 秒冷却（3 倍速约 1 秒）
    switches = [
        ("雁行", "横扫", "龟甲"),
        ("龟甲", "减伤40%", "锥形"),
        ("锥形", "集火", "锋矢"),
        ("锋矢", "攻守", None),
    ]
    for name, tip, next_name in switches:
        h.click("do:form@" + name, settle=0.05)
        h.expect_eq(_form_active(h), name, name + " 高亮")
        h.expect_in(name + "·" + tip, h.text(".bt-focus"), name + " 阵形说明")
        h.expect_eq(btn_disabled(h, "do:form@" + name), True, name + " 切换后进入冷却")
        if next_name:
            _wait_form_ready(h, next_name)

    # 点击唐僧头像：展开三槽技能栏
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(h.attr(".bt-party .bt-picked", "data-id"), "tang", "唐僧头像选中")
    h.expect_eq(_skill_texts(h), ["甘露", "护身", "普度"], "唐僧技能栏文案")
    for idx in (0, 1, 2):
        h.expect_eq(btn_disabled(h, "do:skill@%d" % idx), False, "唐僧技能 %d 可点" % idx)

    # S8 新增（AC-1/AC-2/AC-3/AC-6）：唐僧三槽水墨令符枚举 + 真态 ready 指纹 + 版式/图标资源守门。
    icon_ids = h.js("() => XY.SkillIcon.IDS")
    h.expect_eq(len(icon_ids), 12, "XY.SkillIcon.IDS 为 12 枚技能图标全集（%r）" % (icon_ids,))
    h.expect_eq(h.js(_ICONS_UNLOADED_JS), [], "12 枚技能 webp 母版全部可加载（加载失败会让 .sk3d-fb 兜底汉字进入读秒位）")
    tang_rows = _skill_rows(h)
    _assert_skill_icons(h, "tang", icon_ids, tang_rows)
    _assert_skill_mutex(h, tang_rows, "唐僧 ready", names=SKILL_BAR_NAMES["tang"])
    _assert_ready_fingerprint(h, tang_rows, "唐僧 ready")
    _assert_skfill_registered(h)
    _assert_bar_fit(h, "唐僧 390×844", SKILL_BAR_HEIGHT[844])
    _assert_dots_tile(h, icon_ids, "唐僧 390×844")

    # 取消选中，再重新选中
    # S8 新增（AC-2/AC-6）：同角色重选不得重绘图标（battle.js 的 dataset.sk 三键守卫，§6.B 无 DOM churn）。
    _churn_on(h)
    h.click("do:select@tang", settle=0.08)
    _skills_hidden(h)
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .bt-picked').length"), 0, "取消头像选中")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    same = _churn_off(h)
    h.expect(same is not None, "同角色重选 churn 观察器已回收")
    h.expect_eq(same["icoWrites"], 0, "同角色重选 0 次 .bt-sk-ico innerHTML 写入（快照 %r）" % (same,))
    h.expect_eq(same["attrs"].get("data-sk", 0), 0, "同角色重选 data-sk 零变更（快照 %r）" % (same,))

    # 唐僧逐个施放三槽技能
    # S8 新增（AC-5/AC-7）：施放应挂 bt-atk-pulse 脉冲，且脉冲会消退（不常驻）。
    # 「会消退」的硬证明是下方 wait_js（等全部摘除，超时即失败）；观察器只负责证明「出现过」。
    # 不写「采样末态必须为 0」：X3 速自动托管下 wait_js 归零后其他英雄会立刻再挂上脉冲（实测 last=4），末态属非确定性。
    _cast_pulse_on(h)
    h.click("do:skill@0", settle=0.08)
    h.expect_in("甘露", inner_text(h, ".bt-legend"), "甘露施放提示")
    h.wait_js(
        "() => document.querySelectorAll('.bt-party button.bt-atk-pulse').length === 0",
        timeout=6000,
        label="bt-atk-pulse 施放脉冲会消退（不常驻）",
    )
    cast = _cast_pulse_off(h)
    h.expect(cast and cast.get("onlyGanlu"), "手动甘露仅点亮唐僧本命小格 .bt-fired（采样 %r）" % (cast,))
    h.expect(cast and cast.get("waitMask"), "甘露冷却小格 .bt-wait::after 生成前景 conic-gradient 遮罩")
    h.expect(cast and cast.get("faceClean"), "甘露 .sk3d-face 不受施法头像滤镜及描边影响")
    h.wait_js("() => !document.querySelector('.bt-dots i.bt-fired')", timeout=3000, label="甘露施放窗口结束后小格熄灭")
    h.expect(cast is not None and cast["peak"] >= 1, "施放瞬间 bt-atk-pulse 至少挂在 1 张护法卡（采样 %r）" % (cast,))
    h.expect(cast is not None and cast["off"] >= 1, "bt-atk-pulse 随后被摘除（采样 %r）" % (cast,))
    h.expect(cast is not None and cast["ticks"] >= 5, "bt-atk-pulse 观察器实际采样帧数 ≥ 5（非空转，快照 %r）" % (cast,))
    _skills_hidden(h)
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(btn_disabled(h, "do:skill@0"), True, "甘露冷却禁用")
    h.expect(re.match(r"^\d+s$", inner_text(h, '.bt-skills [data-id="0"]')), "甘露冷却读秒")

    # S8 新增（AC-3/AC-4/AC-5/AC-7）：真态 cool 指纹、--skfill 推进单调性、四态契约法、静止零 churn。
    cool_rows = _skill_rows(h)
    _assert_skill_mutex(h, cool_rows, "甘露冷却", names=SKILL_BAR_NAMES["tang"])
    _assert_cool_fingerprint(h, cool_rows, "甘露冷却")
    _assert_cool_progress(h, h.js(_SKFILL_SEQ_JS))
    _assert_state_contract(h, "甘露冷却")
    # 静止窗口必须靠真实点击「暂停」实现（battle.js 在 s.paused 时直接 return，render 全冻结），
    # 恢复只用真实点击「继续西行」；紧随其后留一组对照，证明观察器不是空跑。
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="静止窗口前暂停面板打开")
    _churn_on(h)
    h.page.wait_for_timeout(1200)
    _assert_static_skills(h, _churn_off(h), 1200, "暂停静止")
    h.click("do:resume", settle=0.08)
    _churn_on(h)
    h.page.wait_for_timeout(500)
    running = _churn_off(h)
    h.expect(
        running is not None and (running["attrs"].get("data-f", 0) + running["attrs"].get("style", 0)) > 0,
        "恢复后冷却遮罩继续推进（对照组：churn 观察器确在工作，快照 %r）" % (running,),
    )

    h.click("do:skill@1", settle=0.08)
    h.expect_in("护身", inner_text(h, ".bt-legend"), "护身施放提示")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 2)
    h.click("do:skill@2", settle=0.08)
    h.expect_in("普度", inner_text(h, ".bt-legend"), "普度施放提示")

    # 孙悟空：本命、战技、绝技三槽逐一施放
    # S8 新增（§6.B 无 DOM churn）：切角色应恰好 3 次图标注入（每槽一次）——既不漏注（0）也不逐帧重写（>3）。
    _churn_on(h)
    h.click("do:select@wukong", settle=0.08)
    _skills_visible(h)
    switch = _churn_off(h)
    h.expect(switch is not None, "切角色 churn 观察器已回收")
    h.expect_eq(switch["icoWrites"], 3, "切角色恰好 3 次 .bt-sk-ico innerHTML 写入（快照 %r）" % (switch,))
    h.expect_eq(switch["attrs"].get("data-sk", 0), 3, "切角色恰好 3 次 data-sk 变更（快照 %r）" % (switch,))
    h.expect_eq(h.attr(".bt-party .bt-picked", "data-id"), "wukong", "孙悟空头像选中")
    h.expect_eq(_skill_texts(h), ["筋斗云", "冲霄", "分身连击"], "孙悟空技能栏文案")
    wukong_rows = _skill_rows(h)
    _assert_skill_icons(h, "wukong", icon_ids, wukong_rows)
    _assert_skill_mutex(h, wukong_rows, "孙悟空 ready", names=SKILL_BAR_NAMES["wukong"])
    _assert_ready_fingerprint(h, wukong_rows, "孙悟空 ready")
    _assert_bar_fit(h, "孙悟空 390×844", SKILL_BAR_HEIGHT[844])
    for idx, skill_name in [(0, "筋斗云"), (1, "冲霄"), (2, "分身连击")]:
        if idx != 0:
            h.click("do:select@wukong", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 猪八戒：三槽逐一施放
    h.click("do:select@bajie", settle=0.08)
    _skills_visible(h)
    h.expect_eq(_skill_texts(h), ["天河水阵", "畜生道雷罚", "天蓬轰击"], "猪八戒技能栏文案")
    bajie_rows = _skill_rows(h)
    _assert_skill_icons(h, "bajie", icon_ids, bajie_rows)
    _assert_skill_mutex(h, bajie_rows, "猪八戒 ready", names=SKILL_BAR_NAMES["bajie"])
    _assert_ready_fingerprint(h, bajie_rows, "猪八戒 ready")
    # S8 新增（AC-8 布局与可点性）：小屏 390×640 同套版式守门（用最长的槽位名“畜生道雷罚”测裁切），测完必须回 844。
    h.page.set_viewport_size({"width": 390, "height": 640})
    h.page.wait_for_timeout(250)
    small_rows = _skill_rows(h)
    _assert_skill_mutex(h, small_rows, "猪八戒 390×640", names=SKILL_BAR_NAMES["bajie"])
    _assert_bar_fit(h, "猪八戒 390×640", SKILL_BAR_HEIGHT[640])
    _assert_dots_tile(h, icon_ids, "猪八戒 390×640")
    h.page.set_viewport_size({"width": 390, "height": 844})
    h.page.wait_for_timeout(250)
    _assert_bar_fit(h, "猪八戒 回 390×844", SKILL_BAR_HEIGHT[844])
    for idx, skill_name in [(0, "天河水阵"), (1, "畜生道雷罚"), (2, "天蓬轰击")]:
        if idx != 0:
            h.click("do:select@bajie", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 沙悟净：三槽逐一施放
    h.click("do:select@sha", settle=0.08)
    _skills_visible(h)
    h.expect_eq(_skill_texts(h), ["流沙壁垒", "卷帘横扫", "不动明王"], "沙悟净技能栏文案")
    sha_rows = _skill_rows(h)
    _assert_skill_icons(h, "sha", icon_ids, sha_rows)
    _assert_skill_mutex(h, sha_rows, "沙悟净 ready", names=SKILL_BAR_NAMES["sha"])
    _assert_ready_fingerprint(h, sha_rows, "沙悟净 ready")
    _assert_state_contract(h, "沙悟净 ready")
    for idx, skill_name in [(0, "流沙壁垒"), (1, "卷帘横扫"), (2, "不动明王")]:
        if idx != 0:
            h.click("do:select@sha", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 倍速回到 ×1
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 1", "倍速回到一倍")
    h.expect_eq(h.settings()["speed"], 1, "一倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 1, "一倍速持久化")

    # 自动/手动托管切换；自动状态下点选头像只接管该英雄，不切回手动
    h.expect_eq(label_of(h, "do:mode"), "手动", "当前手动托管")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "切到自动托管")
    h.expect_eq(h.settings()["auto"], True, "自动托管设置")
    h.expect_eq(h.stored_settings()["auto"], True, "自动托管持久化")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(label_of(h, "do:mode"), "自动", "自动时点选头像保持自动")
    h.expect_eq(h.settings()["auto"], True, "点选头像不改自动设置")
    h.expect_eq(h.stored_settings()["auto"], True, "点选头像不改持久化设置")
    h.expect_in("自动跟随", h.text(".bt-focus"), "自动跟随提示保留")
    h.expect_in("手动接管唐僧", h.text(".bt-focus"), "点选英雄提示手动接管")
    h.click("do:select@tang", settle=0.08)
    _skills_hidden(h)
    h.expect_in("自动跟随", h.text(".bt-focus"), "取消选中后仍自动跟随")
    h.expect("手动接管" not in h.text(".bt-focus"), "取消选中后移除手动接管提示")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动", "切回手动托管")
    h.expect_eq(h.settings()["auto"], False, "手动托管设置")
    h.expect_eq(h.stored_settings()["auto"], False, "手动托管持久化")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "再次自动托管")

    # 暂停、继续、再暂停并撤退
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    pause_text = inner_text(h, ".bt-pause")
    h.expect_in("暂歇片刻", pause_text, "暂停面板标题")
    h.expect_in("撤退将按失败结算", pause_text, "暂停面板提示")
    h.click("do:resume", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === true; }", label="继续西行关闭暂停面板")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "继续后战斗仍在进行")
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="再次暂停")
    h.click("do:quit", settle=0.1)

    h.wait_title("全队倒下")
    run = h.state()["run"]
    wave = (run.get("point") or {}).get("wave") or 1
    h.expect_eq(
        inner_text(h, ".center h2"),
        "西梁女国 · 第%s段" % "一二三四五六七八九"[wave - 1],
        "失败续行标题",
    )
    h.expect_eq(
        inner_text(h, ".center p"),
        "败 · 香火续行",
        "失败续行说明",
    )
    run = h.state()["run"]
    h.expect(run is not None, "失败后保留行程")
    h.expect_eq(run["failed"], True, "撤退标记失败")
    earned = run["earned"]
    refund = earned // 2
    h.expect_eq(row_text(h, "本场已获"), "%d 两" % earned, "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "%d 两" % refund, "回营返还")
    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "返还银两"), "+%d" % refund, "结算返还银两")
    h.expect_eq(row_text(h, "现有银两"), str(50000 + refund), "结算现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 50000 + refund, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")
    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_kill_exp", "battle_full", "击杀小怪即时获得经验并升级刷新 HUD，失败撤退回滚本段击杀经验", timeout=15000)
def battle_kill_exp(h):
    h.wait_title("一路向西")
    h.js("() => { const s = XY.State.get(); s.level = 15; s.exp = XY.LEVEL.need(15) - 1; }")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0)
    # 新数值节奏下首杀可能早于初始 HUD 断言：进入后立即停帧，断言完再由 UI「继续西行」恢复。
    h.js("() => XY.Battle.pause()")
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(label_of(h, "do:select@tang"), "唐僧 Lv.15", "战斗初始等级")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-party .bt-lv')).every(e => e.textContent.trim() === 'Lv.15')"),
        True,
        "HUD 初始等级",
    )
    h.click("do:resume", settle=0.1)
    # 等击杀小怪：日志出现击杀，经验由头像等级与经验条实时刷新，全队 HUD 升到 Lv.16。
    h.wait_js(
        "() => { const el = document.querySelector('.bt-log');"
        " return !!el && /杀 [1-9]/.test(el.textContent); }",
        timeout=8000,
        label="击杀小怪日志",
    )
    h.wait_js(
        "() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-lv')).map(e => e.textContent.trim());"
        " if (!els.length || !els.every(t => t === els[0])) return false;"
        " const m = /^Lv\\.(\\d+)$/.exec(els[0]); return !!m && +m[1] >= 16; }",
        timeout=8000,
        label="击杀升级后 HUD 等级刷新",
    )
    lv = h.js(
        "() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-lv')).map(e => e.textContent.trim());"
        " const button = document.querySelector('[data-do=\"select\"][data-id=\"tang\"]');"
        " return { text: els[0], all: els.every(t => t === els[0]), label: button ? button.getAttribute('aria-label') : '', level: XY.State.get().level }; }"
    )
    h.expect_eq(lv["all"], True, "全队 HUD 等级一致")
    h.expect_eq(lv["label"], "唐僧 " + lv["text"], "升级后头像可访问文案同步")
    h.expect_eq(lv["level"], int(lv["text"].split(".")[1]), "击杀经验即时升级")
    # 撤退按失败回滚本段击杀经验（含刚升的等级）。
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    h.click("do:quit", settle=0.1)
    h.wait_title("全队倒下")
    s = h.state()
    h.expect_eq(s["level"], 15, "失败撤退回滚击杀升级")
    h.expect_eq(s["exp"], 328, "失败撤退回滚击杀经验")
    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "等级"), "Lv.15 · 经验 328/329", "回营展示回滚后的等级")
    h.expect_eq(row_text(h, "返还银两"), "+0", "未过段返还银两")
    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_auto_form", "battle_full", "自动托管按推荐自动切阵并进入冷却，手动托管不自动切阵", timeout=20000)
def battle_auto_form(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    # v0.4.37 护法圈缩圈（r0 24→18 / rmax 36→27）后，第 1 段存活敌兵更快堆到 dense 阈值
    # （battle.js:918 `s.foes.length >= dense`，dense=max(8, 队伍数×6)=24），推荐阵会在
    # 「读 rec → 手动点 away」这两步之间由 锋矢/锥形 翻成 雁行；本用例原本把 away 取为
    # 「非 rec 的雁行」，于是自动托管进场时 active 已等于推荐阵 → 不产生切阵 → 无 formCd
    # （首轮全量取证：失败截图焦点栏为「荐·雁行　雁行·横扫·自动跟随」且无倒计秒）。
    # 与 battle_controls 同法在进战前把本段钉成 4 只高血低伤（foes.length<24 且 atk=0），
    # 使 recommend() 稳定不产出雁行 → away=雁行 必然触发一次自动切阵，切换与冷却可确定性取证。
    _endless_wave(h)
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(label_of(h, "do:mode"), "手动", "初始手动托管")
    rec = h.js(
        "() => { const m = document.querySelector('.bt-focus').textContent.match(/荐·([^　 ]+)/); return m ? m[1] : ''; }"
    )
    h.expect_in(rec, ["锋矢", "雁行", "龟甲", "锥形"], "读取推荐阵形")
    h.expect(rec != "雁行", "钉段后推荐阵不应落到雁行（foes 少于 dense 阈值，实际 %r）" % (rec,))
    away = "雁行"
    h.click("do:form@" + away, settle=0.05)
    h.expect_eq(_form_active(h), away, "手动改为非推荐阵形")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "切到自动托管")
    h.expect_eq(h.settings()["auto"], True, "自动托管设置")
    h.expect_eq(h.stored_settings()["auto"], True, "自动托管持久化")
    h.wait_js(
        "() => { const b = document.querySelector('.bt-forms button.active'); const m = document.querySelector('.bt-focus').textContent.match(/荐·([^　 ]+)/); return !!b && !!m && b.dataset.id === m[1]; }",
        timeout=6000,
        label="自动托管切到推荐阵形",
    )
    h.expect_in("自动跟随", h.text(".bt-focus"), "自动跟随提示")
    # 冷却取证紧跟「观测到自动切阵」这一点：switchForm 置 formCd=3（battle.js:925），×1 速下
    # 只有 3 秒窗口；原用例把该断言放在下面 _CASTING_PULSE_JS（页内 40×50ms=2s 采样）与
    # 图例等待之后，采样+往返会吃掉整个窗口 → 撞上 formCd 归零竞态（v0.4.37 首轮全量即在此
    # 处拿到 False）。上移后同时断言「按钮全禁用」与「焦点栏倒计秒」，比原单点快照更强：
    # 两者必须同帧成立，才说明确实是切阵带来的冷却而非残留禁用态。
    cd = h.js(
        "() => ({ disabled: Array.from(document.querySelectorAll('.bt-forms button')).map(b => b.disabled),"
        " focus: (document.querySelector('.bt-focus') || {}).textContent || '' })"
    )
    h.expect(all(cd["disabled"]) and len(cd["disabled"]) == 4, "自动切阵后四个阵形按钮全部进入冷却（%r）" % (cd["disabled"],))
    h.expect(re.search(r"·\s*\d+s", cd["focus"]), "自动切阵后焦点栏显示冷却倒计秒（%r）" % (cd["focus"],))
    h.expect_eq(
        h.js("() => { const dots = Array.from(document.querySelectorAll('.bt-party [data-id=\"wukong\"] .bt-dots i')); return dots.length === 3 && dots.some(i => !i.classList.contains('bt-wait')); }"),
        True,
        "切回托管后悟空保留未到释放时机的技能",
    )
    # 自动托管可能连续普攻而不施法；每帧核对脉冲归属，手动施法用例覆盖正向触发。
    pulse = h.js(_CASTING_PULSE_JS)
    h.expect(pulse["zero"] == 0, "自动托管下 bt-atk-pulse 不常驻，脉冲会归零（peak=%r 采样 %r）" % (pulse["peak"], pulse["rows"]))
    # S8 新增（AC-5 口径）：冷却中的槽位点用 .bt-dots 的 --fill（已恢复比例），
    # 它只在 i 元素上、且不走 @property 归一化，与技能槽的 --skfill（剩余遮罩角）不得同值比较。
    sep = h.js(
        "() => { const i = document.querySelector('.bt-party [data-id=\"wukong\"] .bt-dots i.bt-wait');"
        " const b = document.querySelector('.bt-skills button');"
        " return { dotFill: i ? getComputedStyle(i).getPropertyValue('--fill') : null,"
        "   dotSkfill: i ? getComputedStyle(i).getPropertyValue('--skfill') : null,"
        "   skillFilled: !!i && !!b && i.style.getPropertyValue('--skfill') === '' }; }"
    )
    h.expect(sep["dotFill"] and sep["dotFill"].endswith("deg"), "自动托管冷却中槽位点仍由 --fill 驱环（%r）" % (sep,))
    h.expect_eq(sep["skillFilled"], True, "--skfill 不写到 .bt-dots 元素上（与 --fill 分离）")
    h.wait_js(
        "() => { const el = document.querySelector('.bt-legend'); return !!el && el.textContent.includes('自动托管'); }",
        timeout=6000,
        label="自动托管提示文案",
    )
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动", "切回手动托管")
    h.expect_eq(h.settings()["auto"], False, "手动托管设置")
    _wait_form_ready(h, away)
    h.click("do:form@" + away, settle=0.05)
    h.expect_eq(_form_active(h), away, "手动再次改为非推荐阵形")
    _wait_form_ready(h, rec)
    h.expect_eq(_form_active(h), away, "手动托管冷却结束后不自动切阵")


@case("battle_ingots", "battle_ingots", "战斗内回血、复活、强攻与减伤，单关限制和断点")
def battle_ingots(h):
    h.wait_title('继续取经')
    h.wait_js('() => !!XY.Cloud.ingots()', label='战斗道具已加载')
    _endless_wave(h)
    h.click('do:play')
    wait_text(h, '.bt-title', '西梁女国 · 第1段')
    for item in ('peach', 'revive', 'attack', 'guard'):
        key = 'do:battle-item@' + item
        h.click(key)
        h.expect_eq(h.mock.wallet['items'][item], 0 if item == 'peach' else 1, item + ' 扣一次库存')
        h.expect(btn_disabled(h, key), item + ' 使用后禁用')
        h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground').length"), 1, '未跳出战场')
    point = h.state()['run']['point']
    h.expect(point['team']['tang']['hp'] > 1, '蟠桃回血')
    h.expect_eq(point['team']['wukong']['hp'], h.js("() => XY.State.heroStats('wukong').hp"), '还魂丹满血复活')
    h.expect_eq(point['items'], {'attack': True, 'guard': True, 'revive': True}, '本关道具写入断点')


@case("battle_3d_smoke", "battle_full", "WebGL2 低模 3D 战场挂载、骨骼角色渲染、3D 血圈外切、点选集火与 2D 回退开关", timeout=25000)
def battle_3d_smoke(h):
    h.wait_title("一路向西")
    # 自动化/SwiftShader 环境默认关闭 3D，保持全部既有 2D 断言与 50 用例基线。
    h.expect_eq(h.js("() => XY.Field3D.enabled()"), False, "自动化环境默认回退 2D")
    h.js("() => { window.__xyForce3d = true; }")
    _endless_wave(h)
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => { const info = XY.Field3D.info(); return XY.Field.mode() === '3d' && info?.revision === '187'"
        " && info.units >= 1 && info.models >= 2; }",
        label="3D 战场首帧角色与模型已就绪",
    )
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground canvas').length"), 3, "3D 三画布叠层")
    h.expect_eq(h.js("() => XY.Field3D.info().units >= 1"), True, "3D 角色骨骼实例已生成")
    h.expect_eq(h.js("() => XY.Field3D.info().models >= 2"), True, "主控与敌方模型均已缓存")
    h.expect_eq(h.js("() => XY.Field3D.info().width > 0 && XY.Field3D.info().height > 0"), True, "3D 层随战场尺寸初始化")
    # 托管与倍速仍由 2D 上层 HUD 正常驱动
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "3D 下倍速按钮可用")
    # 3D 下血圈=碰撞圆外切（AC-1/AC-10）：用 XY.Field.info() 的 foeRings，条件等待至稳定贴圈帧
    _wait_ring_tangent(h, "__ringSnap3d", "3D ", timeout=12000)
    # 圈沿刀轮在 3D 侧同样成立（同一次 info() 同帧取快照）；刀族不得新增画布
    _wait_blades(h, "__bladesSnap3d", "3D ", timeout=12000)
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground canvas').length"), 3, "3D 刀族不新增画布（仍三画布叠层）")
    _save_ground_shot(h, "ring_3d_blades.png")
    # 3D 视觉居中：同帧 Field3D.views() 与 foeViews 逐项一致、投影外接盒四至/16 角点有限；贴圈截图 + glError
    _wait_visual_outside(h, "__viewSnap3d", "3D ", "3d")
    _save_ground_shot(h, "ring_3d_tangent.png")
    h.expect_eq(h.js("() => XY.Field3D.info().glError"), 0, "3D 外廓帧 glError 为 0")
    # 先验证集火，避免自动施法的短时提示覆盖集火文案。
    picked = h.js("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const g = document.querySelector('.bt-ground'), r = g.getBoundingClientRect();
      for (let round = 0; round < 10; round++) {
        if (round) await wait(200);
        for (let yy = Math.floor(r.height * 0.2); yy < r.height * 0.8; yy += 12) {
          for (let xx = Math.floor(r.width * 0.45); xx < r.width * 0.95; xx += 12) {
            g.dispatchEvent(new MouseEvent('click', {bubbles: true, clientX: r.left + xx, clientY: r.top + yy}));
            const t = document.querySelector('.bt-legend').textContent.trim();
            if (t.startsWith('集火·')) return t;
          }
        }
      }
      return '';
    }""")
    h.expect_in("集火·", picked, "3D 下点敌人可集火选中")
    # 3D 下视觉中心点击同样可集火（拾取走 2D 并集，视觉中心纳入）
    picked_vis = _pick_visual_center(h)
    h.expect_in("集火·", picked_vis, "3D 视觉中心点击可集火选中")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "3D 下自动托管按钮可用")
    h.expect_eq(h.js("() => { window.__xyForce3d = false; return XY.Field3D.enabled(); }"), False, "关闭开关后回退 2D")


@case("battle_ring", "battle_full", "护法圈：Field.info 圈参数/画布叠层、血圈外切、日志伤害、甘露固定半径与 legend 提示", timeout=15000)
def battle_ring(h):
    h.wait_title("一路向西")
    # 记录 XY.Sound.play 调用（无头环境 audio_stub 不产生音频节点，但 play 调用仍发生）：
    # 记录在包装层完成，不依赖音效开关 ON（battle 的 sound() 先于 audio 静音早退）。
    wrapped = h.js("""() => {
      window.__soundLog = []; window.__ding = [];
      const S = window.XY && XY.Sound;
      if (S && !S.__qaWrapped) {
        const orig = S.play;
        S.play = function (name, v, o) {
          const rec = { name: name, v: v, p: o && o.pitch };
          window.__soundLog.push(rec);
          if (name === 'ringDing') window.__ding.push(rec);
          return orig.apply(this, arguments);
        };
        S.__qaWrapped = true;
      }
      return !!(S && S.__qaWrapped);
    }""")
    h.expect_eq(wrapped, True, "已包装 XY.Sound.play 记录 ringDing 调用")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => { const i = XY.Field.info();"
        " return !!i && !!i.ring && i.ring.r >= 18 && i.ring.x > 0 && i.ring.y > 0"
        " && !!i.view && i.view.w > 0 && i.view.h > 0 && !!i.foeRings && i.foeRings.length >= 1; }",
        label="护法圈 info 初始可用（r≥18、view.w/h>0、foeRings≥1）",
    )
    info = h.js(
        "() => { const i = XY.Field.info(); return { over: i.over, mode: i.mode, renderer: !!i.renderer, canvas: i.canvas }; }"
    )
    h.expect_eq(info["over"], True, "over 叠层可用")
    h.expect_in(info["mode"], ("2d", "3d"), "渲染模式")
    expected_canvas = 3 if info["mode"] == "3d" else (2 if info["renderer"] else 1)
    h.expect_eq(info["canvas"], expected_canvas, "画布叠层数与模式一致")

    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "二倍速")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 3", "三倍速")

    # 血圈=碰撞圆外切（AC-1）：条件等待至稳定贴圈帧（全部外切 + 至少 1 只贴圈）
    _wait_ring_tangent(h, "__ringSnap", "", timeout=10000)
    # 圈沿刀轮契约（AC-1/AC-3/AC-5/AC-7）：同帧快照逐条断言 + 刀轮帧截图留证
    _wait_blades(h, "__bladesSnap2d", "2D ")
    _save_ground_shot(h, "ring_2d_blades.png")
    # 视觉居中于自身碰撞圆且随 rpx 缩放（AC-1/AC-2）：贴圈帧截图留证
    _wait_visual_outside(h, "__viewSnap", "", "2d")
    _save_ground_shot(h, "ring_2d_tangent.png")
    # 触圈叮噹声：贴圈帧前后至少 1 次 ringDing，音量/音高在约定范围（pitch clamp [0.5,2]）
    h.wait_js("() => Array.isArray(window.__ding) && window.__ding.length >= 1", timeout=4000, label="触圈叮噹声 ringDing 至少 1 次")
    dings = h.js("() => window.__ding")
    print("    [audio] 2D 触圈叮噹调用记录: %s" % json.dumps(dings, ensure_ascii=False))
    h.expect(
        isinstance(dings, list) and len(dings) >= 1
        and all(d.get("v") in (0.85, 1.0, 1.1) for d in dings)
        and all(isinstance(d.get("p"), (int, float)) and 0.5 <= d["p"] <= 2.0 for d in dings),
        "触圈叮噹声：v∈{0.85,1.0,1.1} 且 pitch∈[0.5,2]（记录 %r）" % (dings,),
    )

    h.wait_js(
        "() => { const el = document.querySelector('.bt-log'); return !!el && /伤 [1-9]/.test(el.textContent); }",
        timeout=8000,
        label="战斗日志出现伤害",
    )

    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 0)
    h.click("do:skill@0", settle=0.02)
    h.wait_js(
        "() => { const i = XY.Field.info(); const l = document.querySelector('.bt-legend');"
        " return !!i && !!i.ring && i.ring.r === 18 && !!l && l.textContent.includes('甘露'); }",
        timeout=4000,
        label="甘露后护法圈半径保持 18 且 legend 提示",
    )
    # 甘露附魔落到唐僧本命刀（AC-3/AC-6）：buff='heal'、ring 驱动字段='rAdd'，且四人轨道半径仍为有限值
    eng = h.js(
        "() => { const b = XY.Field.info().blades;"
        " const t = b.heroes.filter(x => x.id === 'tang')[0] || {};"
        " return { buff: t.buff === undefined ? 'MISSING' : t.buff, ring: t.ring === undefined ? 'MISSING' : t.ring,"
        "   finiteOrb: b.heroes.filter(x => Number.isFinite(x.orbRpx)).length, n: b.heroes.length,"
        "   blits: b.blits, count: b.count, max: b.max, spikes: b.spikes }; }"
    )
    print("    [blades] 2D 甘露附魔快照: %s" % json.dumps(eng, ensure_ascii=False))
    h.expect_eq(eng["buff"], "heal", "甘露 → 唐僧本命刀附魔 buff=heal（实际 %r）" % (eng["buff"],))
    h.expect_eq(eng["ring"], "rAdd", "heal 附魔的圈侧驱动字段应为 rAdd（实际 %r）" % (eng["ring"],))
    h.expect_eq(eng["finiteOrb"], eng["n"], "附魔后每位护法 orbRpx 均为有限值（%r/%r）" % (eng["finiteOrb"], eng["n"]))
    h.expect(eng["blits"] <= 58 and eng["count"] <= eng["max"] and eng["spikes"] <= 3,
        "附魔帧预算与限流仍成立 blits≤58、count≤max、spikes≤3（快照 %r）" % (eng,))
    # 视觉居中整合（AC-2）：点 foeViews 视觉中心（而非逻辑点/血圈）即可集火
    picked = _pick_visual_center(h)
    h.expect_in("集火·", picked, "2D 视觉中心点击可集火选中")


@case("battle_skill_themes", "battle_full", "三主题战斗图标 src 硬枚举 / 四态指纹主题内与跨主题互异 / 静止无逐帧 churn / 390×844与390×640 底栏不被挤压 / ready 脉冲开关两侧（DEF-2）", timeout=25000)
def battle_skill_themes(h):
    """S4：证明 XY.SkillIcon 主题维度在真实战斗中端到端生效（src 按主题目录拼接）、
    三套主题四态 CSS 指纹各自互异且不互相污染，battle.js 本轮零改动仍无逐帧 churn，
    且三主题在两视口下底栏布局均不被主题色/新行挤压。"""
    theme_dir = {"ink": "assets/skills/", "dunhuang": "assets/skills-dunhuang/", "glaze": "assets/skills-glaze/"}
    _READY = {"ink": "rgb(185, 138, 60)", "dunhuang": "rgb(201, 151, 58)", "glaze": "rgb(226, 182, 92)"}
    _LOCKED = {"ink": "rgb(178, 58, 42)", "dunhuang": "rgb(176, 70, 47)", "glaze": "rgb(212, 85, 58)"}
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    _endless_wave(h)
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    ids_all = h.js("() => XY.SkillIcon.IDS.slice().sort()")
    h.expect_eq(ids_all, _SKILL_IDS12, "XY.SkillIcon.IDS 与测试硬枚举 12 枚一致")
    fp_by_theme = {}
    for tname in ("ink", "dunhuang", "glaze"):
        # setTheme 值域合法→ theme/body.dataset 同步；src 需重挂载才反映新主题（dataset.sk 守卫）。
        h.js("() => XY.SkillIcon.setTheme(%s)" % json.dumps(tname))
        h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), tname, tname + " setTheme 后 getTheme")
        h.expect_eq(h.js("() => document.body.dataset.skillTheme"), tname, tname + " body.dataset 同步")
        h.js("() => XY.Battle.start(XY.STAGES[27], null, '锋矢', false)")
        h.click("do:select@tang", settle=0.06)
        _skills_visible(h)
        rows = _skill_rows(h)
        want = SKILL_BAR_ICONS["tang"]
        h.expect_eq([r["src"] for r in rows], [theme_dir[tname] + i + ".webp" for i in want], "%s 三槽 .sk3d-face src 命中主题目录" % tname)
        h.expect(all(r["faceOk"] for r in rows), "%s 三槽主题 webp 均已加载" % tname)
        dots = h.js(_DOTS_JS)
        h.expect_eq(dots["n"], 12, "%s 护法圈 12 枚 .sk3d" % tname)
        h.expect_eq(sorted(dots["srcs"]), sorted(theme_dir[tname] + i + ".webp" for i in _SKILL_IDS12), "%s 12 枚护法圈 src 硬枚举全命中主题目录" % tname)
        h.expect(all(str(s).startswith(theme_dir[tname]) for s in dots["srcs"]), "%s 护法圈无其它主题 src 残留" % tname)
        # 四态指纹（新增专属 _THEME_FINGERPRINT_JS）
        fps = h.js(_THEME_FINGERPRINT_JS)
        h.expect_eq(len(fps), 3, "%s 三槽主题指纹可读" % tname)
        h.expect_eq([f["theme"] for f in fps], [tname] * 3, "%s 指纹采样时 body.dataset 均为本主题" % tname)
        h.expect_eq([f["restored"] for f in fps], [True] * 3, "%s 主题指纹读取后 className 完全复原" % tname)
        h.expect_eq([f["distinct"] for f in fps], [4] * 3, "%s 主题内 ready/cool/used/locked 四态指纹互异" % tname)
        h.expect(_READY[tname] in fps[0]["ready"]["sh"], "%s ready 环色 == %s（实测 %r）" % (tname, _READY[tname], fps[0]["ready"]["sh"][:64]))
        h.expect_eq(fps[0]["locked"]["bc"], _LOCKED[tname], "%s locked 描边色 == %s（实测 %r）" % (tname, _LOCKED[tname], fps[0]["locked"]["bc"]))
        h.expect(fps[0]["cool"]["bi"].startswith("conic-gradient("), "%s cool 仍为 conic 遮罩（%r）" % (tname, fps[0]["cool"]["bi"][:44]))
        h.expect("grayscale" in fps[0]["used"]["fi"], "%s used 为灰度令符（%r）" % (tname, fps[0]["used"]["fi"]))
        fp_by_theme[tname] = fps[0]
        # 两视口布局：无横向溢出、三个底栏容器未被挤压、子项数不变
        for vh in (844, 640):
            h.page.set_viewport_size({"width": 390, "height": vh})
            h.page.wait_for_timeout(120)
            lay = h.js(_LAYOUT_JS)
            h.expect(lay["sw"] <= lay["cw"], "%s 390×%d 页面无横向溢出（scroll %r ≤ client %r）" % (tname, vh, lay["sw"], lay["cw"]))
            for cn, need in (("dots", None), ("controls", 3), ("forms", 4)):
                b = lay[cn]
                h.expect(b is not None and b["w"] > 0 and b["h"] > 0, "%s 390×%d .bt-%s 未被挤压（%r）" % (tname, vh, cn, b))
                h.expect(b is not None and b["sw"] <= b["cw"] + 1, "%s 390×%d .bt-%s 无内部横向裁切（sw %r ≤ cw %r）" % (tname, vh, cn, b and b["sw"], b and b["cw"]))
                if need is not None:
                    h.expect_eq(b["kids"], need, "%s 390×%d .bt-%s 子项数不变" % (tname, vh, cn))
        h.page.set_viewport_size({"width": 390, "height": 844})
        h.page.wait_for_timeout(120)

    # 三主题同状态互异（不污染）
    h.expect_eq(len({fp_by_theme["ink"]["ready"]["sh"], fp_by_theme["dunhuang"]["ready"]["sh"], fp_by_theme["glaze"]["ready"]["sh"]}), 3, "三主题 ready boxShadow 互异")
    h.expect_eq(len({fp_by_theme["ink"]["locked"]["bc"], fp_by_theme["dunhuang"]["locked"]["bc"], fp_by_theme["glaze"]["locked"]["bc"]}), 3, "三主题 locked 描边色互异")
    h.expect_eq(len({fp_by_theme["ink"]["cool"]["bi"], fp_by_theme["dunhuang"]["cool"]["bi"], fp_by_theme["glaze"]["cool"]["bi"]}), 3, "三主题 cool conic 遮罩互异")

    # churn 复测：battle.js 本轮零改动 → 静止必须无逐帧 churn。
    # 静止靠真实点击「暂停」实现（battle.js 在 s.paused 时 cancelAnimationFrame 且 render 直接 return），
    # 静止窗口与阳性对照均不依赖真实战斗时序，保持确定性。
    _skills_visible(h)
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="churn 前暂停面板打开")
    _churn_on(h)
    h.page.wait_for_timeout(1200)
    _assert_static_skills(h, _churn_off(h), 1200, "主题战斗静止")
    # 阳性对照（确定性）：主动写一次被观察的 data-f 属性，证明观察器确实挂了且会计数（非空跑）。
    _churn_on(h)
    h.js("() => { const b = document.querySelector('.bt-skills button'); b.setAttribute('data-f', b.getAttribute('data-f') === '9' ? '8' : '9'); }")
    ctl = _churn_off(h)
    h.expect(
        ctl is not None and ctl["attrs"].get("data-f", 0) >= 1,
        "churn 观察器阳性对照：主动写一次 data-f 应被记录（快照 %r）" % (ctl,),
    )
    h.click("do:resume", settle=0.08)

    # ── S5 追加（DEF-2 正向断言）：ready 呼吸脉冲的「开 / 关」两侧均必须被锁住 ──────────
    # R1 缺陷 DEF-2 的成因是 B/C 在**常规**规则里直接写 animation:none（脉冲丢失），
    # 而既有 S8 静态契约（skill-test.js:242）只断「文件末尾 reduce 块含
    # button.bt-sk-ready{animation:none}」子串，无法区分常规块与 reduce 块 ——
    # 同类退化无人拦截。本段用真实浏览器 computed 兜住，两侧同时锁定：
    #   非 reduce：ink=skReadyRing、dunhuang/glaze=skReadyRingTheme，且 2.4s / infinite（真脉冲）
    #   reduce  ：三主题 animationName 必须仍为 none（AC-10 减弱动效不吃回归）
    # harness context 固定 reduced_motion="reduce"（harness.py:277），故用 page.emulate_media
    # 在**同一页**内切媒体取非 reduce 态：不另开 context（避免 fixture / init_script 重放
    # 与断言计数口径分裂），读完立即切回 reduce，保持本用例既有观测与截图口径不变。
    # 本块零点击（step 不增）；_READY_ANIM_JS 自行复原 className，对后续无残留。
    _skills_visible(h)
    _ANIM_WANT = {"ink": "skReadyRing", "dunhuang": "skReadyRingTheme", "glaze": "skReadyRingTheme"}
    _THEMES3 = ("ink", "dunhuang", "glaze")
    anim_open = {}
    for tname in _THEMES3:
        h.js("(t) => XY.SkillIcon.setTheme(t)", tname)
        h.page.emulate_media(reduced_motion="no-preference")
        h.page.wait_for_timeout(40)
        anim_open[tname] = h.js(_READY_ANIM_JS)
    h.page.emulate_media(reduced_motion="reduce")
    h.page.wait_for_timeout(40)
    anim_shut = {}
    for tname in _THEMES3:
        h.js("(t) => XY.SkillIcon.setTheme(t)", tname)
        anim_shut[tname] = h.js(_READY_ANIM_JS)
    for tname in _THEMES3:
        rows = anim_open[tname]
        h.expect_eq(len(rows), 3, "%s 非 reduce ready 动画可逐槽读取（三槽）" % tname)
        h.expect_eq([r["name"] for r in rows], [_ANIM_WANT[tname]] * 3,
                    "%s 非 reduce 下 ready animationName 应为 %s（实测 %r）" % (
                        tname, _ANIM_WANT[tname], [r["name"] for r in rows]))
        h.expect_eq([r["dur"] for r in rows], ["2.4s"] * 3,
                    "%s 非 reduce ready 脉冲时长应沿用 A 套 2.4s（实测 %r）" % (
                        tname, [r["dur"] for r in rows]))
        h.expect_eq([r["iter"] for r in rows], ["infinite"] * 3,
                    "%s 非 reduce ready 应为无限循环脉冲（实测 %r）" % (
                        tname, [r["iter"] for r in rows]))
        h.expect_eq([r["kept"] for r in rows], [True] * 3,
                    "%s ready 动画采样后 className 完全复原" % tname)
        h.expect_eq([r["name"] for r in anim_shut[tname]], ["none"] * 3,
                    "%s reduce 下 ready animationName 必须为 none（AC-10，实测 %r）" % (
                        tname, [r["name"] for r in anim_shut[tname]]))
    h.js("() => XY.SkillIcon.setTheme('ink')")
