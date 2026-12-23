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
# 槽位高度契约 clamp(56px,8.4vh,64px)：390×844 命中上限 64，390×640 命中下限 56。
SKILL_BAR_HEIGHT = {844: 64.0, 640: 56.0}
# 架构 §6.B-7 原写「.bt-dots .sk3d computed width == 15px」，实测该宽度由视口 clamp 驱动
# （390×844 → 15.64px、390×640 → 12.03px，属既有 .bt-dots 尺寸行为，非 S2 引入），
# 精确等值会写死成红断言 → QA 侧改为带容差的小尺寸守门带：只要没被 --sk-tile 连带放大即通过。
DOTS_TILE_RANGE = (11.0, 17.0)

# 单次同步求值：四态类名、dataset 三键、computed style 指纹、图标与兜底状态一次取回，
# 避免多次 evaluate 之间 rAF 推进导致「读到的是两个帧的状态」。
_SKILL_ROWS_JS = r"""() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
  const cs = getComputedStyle(b);
  const ico = b.querySelector('.bt-sk-ico');
  const after = ico ? getComputedStyle(ico, '::after') : null;
  const tx = b.querySelector('.btn-tx');
  const face = b.querySelector('.sk3d-face');
  return {
    id: b.dataset.id, cls: b.className,
    hits: ['ready', 'cool', 'used', 'locked'].filter(k => b.classList.contains('bt-sk-' + k)),
    sk: b.getAttribute('data-sk'), st: b.getAttribute('data-st'), f: b.getAttribute('data-f'),
    disabled: b.disabled, aria: b.getAttribute('aria-label'),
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
})"""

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

# 施放脉冲采样：只问「出现过」与「归过零」，不锁时长（attackUntil 会被下一次 strike() 续期）。
_CASTING_PULSE_JS = r"""async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rows = [];
  for (let k = 0; k < 40; k++) {
    rows.push(document.querySelectorAll('.bt-party button.bt-casting').length);
    await wait(50);
  }
  return { peak: Math.max.apply(null, rows), zero: Math.min.apply(null, rows), frames: rows.length, rows: rows };
}"""

# ×3 速下 skCastPop 的 attackUntil 窗口只有 ~90ms 真实时间，事后再读 DOM 会漏采；
# 故施放前挂 class 观察器（状态翻转时必发回调）+ rAF 兜底采样，事后断言「出现过且被摘除」。
_CAST_PULSE_ON_JS = r"""() => {
  const party = document.querySelector('.bt-party');
  if (!party) return false;
  const rec = { on: 0, off: 0, peak: 0, last: 0, prev: 0, ticks: 0 };
  const cnt = () => document.querySelectorAll('.bt-party button.bt-casting').length;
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

_FIT_JS = r"""() => { const de = document.documentElement;
  return { sw: de.scrollWidth, cw: de.clientWidth, rows: Array.from(document.querySelectorAll('.bt-skills button')).map(b => {
    const cs = getComputedStyle(b), r = b.getBoundingClientRect();
    const tx = b.querySelector('.btn-tx'), face = b.querySelector('.sk3d-face');
    const tr = tx ? tx.getBoundingClientRect() : null, fr = face ? face.getBoundingClientRect() : null;
    return { id: b.dataset.id, h: +r.height.toFixed(2),
      slack: tr ? +(r.bottom - parseFloat(cs.borderTopWidth) - tr.bottom).toFixed(2) : null,
      gap: (tr && fr) ? +(tr.top - fr.bottom).toFixed(2) : null,
      txH: tr ? +tr.height.toFixed(2) : null }; }) }; }"""

_DOTS_JS = r"""() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-dots .sk3d'));
  return { n: els.length,
    w: els.map(e => +e.getBoundingClientRect().width.toFixed(2)),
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


def _assert_skill_mutex(h, rows, tag):
    """§6.B-3/4：同一 button 最多命中一个四态类，且类名/dataset 三键/disabled/aria 互相咬合。"""
    h.expect_eq([len(r["hits"]) for r in rows], [1, 1, 1], "%s 四态类互斥：每槽恰好 1 个（快照 %r）" % (tag, [r["cls"] for r in rows]))
    h.expect_eq([r["st"] for r in rows], [r["hits"][0] for r in rows], "%s data-st 与四态类名一致" % tag)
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
    h.expect(all(abs(r["h"] - want_h) <= 0.5 for r in lay["rows"]), "%s 槽位高度 == %s（clamp(56px,8.4vh,64px)，实测 %r）" % (tag, want_h, [r["h"] for r in lay["rows"]]))
    h.expect(all(r["slack"] >= 0 for r in lay["rows"]), "%s .btn-tx 未被裁切（tx.bottom ≤ 内容盒底，实测 %r）" % (tag, [r["slack"] for r in lay["rows"]]))
    h.expect(all(r["gap"] >= 0 for r in lay["rows"]), "%s 图标不压槽位名（tx.top ≥ face.bottom，实测 %r）" % (tag, [r["gap"] for r in lay["rows"]]))
    h.expect(all(r["txH"] >= 11 for r in lay["rows"]), "%s 槽位名行高可读（line-height:1.35，实测 %r）" % (tag, [r["txH"] for r in lay["rows"]]))


def _assert_dots_tile(h, ids, tag):
    """§6.B-7（QA 口径修正）：12 枚槽位点仍是水墨令符、令牌 --sk:15px，
    渲染宽度只要求落在容差带内（视口 clamp 决定，不被 --sk-tile 连带放大）。"""
    dots = h.js(_DOTS_JS)
    h.expect_eq(dots["n"], 12, "%s 护法圈三槽点位共 12 枚令符图标" % tag)
    h.expect_eq(sorted(dots["srcs"]), sorted("assets/skills/%s.webp" % i for i in ids), "%s 12 枚槽位点图标 == XY.SkillIcon.IDS 全集" % tag)
    h.expect_eq(dots["ok"], True, "%s 槽位点 webp 均已加载" % tag)
    h.expect_eq(dots["sk"], ["15px"], "%s .bt-dots .sk3d 令牌仍为 --sk:15px" % tag)
    lo, hi = DOTS_TILE_RANGE
    h.expect(all(lo <= w <= hi for w in dots["w"]), "%s .bt-dots .sk3d 宽度在 %s~%s 容差带内（实测 %r）" % (tag, lo, hi, dots["w"]))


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
    _assert_skill_mutex(h, tang_rows, "唐僧 ready")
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
    # S8 新增（AC-5/AC-7）：施放应挂 bt-casting 脉冲，且脉冲会消退（不常驻）。
    # 「会消退」的硬证明是下方 wait_js（等全部摘除，超时即失败）；观察器只负责证明「出现过」。
    # 不写「采样末态必须为 0」：X3 速自动托管下 wait_js 归零后其他英雄会立刻再挂上脉冲（实测 last=4），末态属非确定性。
    _cast_pulse_on(h)
    h.click("do:skill@0", settle=0.08)
    h.expect_in("甘露", inner_text(h, ".bt-legend"), "甘露施放提示")
    h.wait_js(
        "() => document.querySelectorAll('.bt-party button.bt-casting').length === 0",
        timeout=6000,
        label="bt-casting 施放脉冲会消退（不常驻）",
    )
    cast = _cast_pulse_off(h)
    h.expect(cast is not None and cast["peak"] >= 1, "施放瞬间 bt-casting 至少挂在 1 张护法卡（采样 %r）" % (cast,))
    h.expect(cast is not None and cast["off"] >= 1, "bt-casting 随后被摘除（采样 %r）" % (cast,))
    h.expect(cast is not None and cast["ticks"] >= 5, "bt-casting 观察器实际采样帧数 ≥ 5（非空转，快照 %r）" % (cast,))
    _skills_hidden(h)
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(btn_disabled(h, "do:skill@0"), True, "甘露冷却禁用")
    h.expect(re.match(r"^\d+s$", inner_text(h, '.bt-skills [data-id="0"]')), "甘露冷却读秒")

    # S8 新增（AC-3/AC-4/AC-5/AC-7）：真态 cool 指纹、--skfill 推进单调性、四态契约法、静止零 churn。
    cool_rows = _skill_rows(h)
    _assert_skill_mutex(h, cool_rows, "甘露冷却")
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
    _assert_skill_mutex(h, wukong_rows, "孙悟空 ready")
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
    _assert_skill_mutex(h, bajie_rows, "猪八戒 ready")
    _assert_ready_fingerprint(h, bajie_rows, "猪八戒 ready")
    # S8 新增（AC-8 布局与可点性）：小屏 390×640 同套版式守门（用最长的槽位名“畜生道雷罚”测裁切），测完必须回 844。
    h.page.set_viewport_size({"width": 390, "height": 640})
    h.page.wait_for_timeout(250)
    small_rows = _skill_rows(h)
    _assert_skill_mutex(h, small_rows, "猪八戒 390×640")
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
    _assert_skill_mutex(h, sha_rows, "沙悟净 ready")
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
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(label_of(h, "do:mode"), "手动", "初始手动托管")
    rec = h.js(
        "() => { const m = document.querySelector('.bt-focus').textContent.match(/荐·([^　 ]+)/); return m ? m[1] : ''; }"
    )
    h.expect_in(rec, ["锋矢", "雁行", "龟甲", "锥形"], "读取推荐阵形")
    away = "雁行" if rec != "雁行" else "龟甲"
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
    h.expect_eq(
        h.js("() => { const dots = Array.from(document.querySelectorAll('.bt-party [data-id=\"wukong\"] .bt-dots i')); return dots.length === 3 && dots.every(i => i.classList.contains('bt-wait')); }"),
        True,
        "自动托管第一段三槽技能自动进入冷却",
    )
    # S8 新增（AC-5/AC-7 补充）：自动托管下 attackUntil 被 strike() 不断续期，因此不锁时长，
    # 只断言 bt-casting 脉冲「出现过」且「归过零」（不常驻、不缺位），并保留采样证据。
    pulse = h.js(_CASTING_PULSE_JS)
    h.expect(pulse["peak"] >= 1, "自动托管施放期出现 bt-casting 脉冲（采样 %r）" % (pulse["rows"],))
    h.expect(pulse["zero"] == 0, "自动托管下 bt-casting 不常驻，脉冲会归零（peak=%r 采样 %r）" % (pulse["peak"], pulse["rows"]))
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
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-forms button')).every(b => b.disabled)"),
        True,
        "自动切阵后进入冷却",
    )
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动", "切回手动托管")
    h.expect_eq(h.settings()["auto"], False, "手动托管设置")
    _wait_form_ready(h, away)
    h.click("do:form@" + away, settle=0.05)
    h.expect_eq(_form_active(h), away, "手动再次改为非推荐阵形")
    _wait_form_ready(h, rec)
    h.expect_eq(_form_active(h), away, "手动托管冷却结束后不自动切阵")


@case("battle_3d_smoke", "battle_full", "WebGL2 低模 3D 战场挂载、骨骼角色渲染、3D 血圈外切、点选集火与 2D 回退开关", timeout=25000)
def battle_3d_smoke(h):
    h.wait_title("一路向西")
    # 自动化/SwiftShader 环境默认关闭 3D，保持全部既有 2D 断言与 50 用例基线。
    h.expect_eq(h.js("() => XY.Field3D.enabled()"), False, "自动化环境默认回退 2D")
    h.js("() => { window.__xyForce3d = true; }")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => XY.Field.mode() === '3d' && !!XY.Field3D.info() && XY.Field3D.info().revision === '187'",
        label="3D 战场已启用",
    )
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground canvas').length"), 3, "3D 三画布叠层")
    h.expect_eq(h.js("() => XY.Field3D.info().units >= 1"), True, "3D 角色骨骼实例已生成")
    h.expect_eq(h.js("() => XY.Field3D.info().models >= 4"), True, "低模角色模型已按种类缓存")
    h.expect_eq(h.js("() => XY.Field3D.info().width > 0 && XY.Field3D.info().height > 0"), True, "3D 层随战场尺寸初始化")
    # 托管与倍速仍由 2D 上层 HUD 正常驱动
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "3D 下倍速按钮可用")
    # 3D 下血圈=碰撞圆外切（AC-1/AC-10）：用 XY.Field.info() 的 foeRings，条件等待至稳定贴圈帧
    _wait_ring_tangent(h, "__ringSnap3d", "3D ", timeout=12000)
    # 3D 视觉居中：同帧 Field3D.views() 与 foeViews 逐项一致、投影外接盒四至/16 角点有限；贴圈截图 + glError
    _wait_visual_outside(h, "__viewSnap3d", "3D ", "3d")
    _save_ground_shot(h, "ring_3d_tangent.png")
    h.expect_eq(h.js("() => XY.Field3D.info().glError"), 0, "3D 外廓帧 glError 为 0")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "3D 下自动托管按钮可用")
    # 3D 层不拦截指针：在战场右侧网格点按，直到经 2D 拾取选中敌人并出现集火文案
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
    h.expect_eq(h.js("() => { window.__xyForce3d = false; return XY.Field3D.enabled(); }"), False, "关闭开关后回退 2D")


@case("battle_ring", "battle_full", "护法圈：Field.info 圈参数/画布叠层、血圈外切、日志伤害、甘露扩圈与 legend 提示", timeout=15000)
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
        " return !!i && !!i.ring && i.ring.r >= 24 && i.ring.x > 0 && i.ring.y > 0"
        " && !!i.view && i.view.w > 0 && i.view.h > 0 && !!i.foeRings && i.foeRings.length >= 1; }",
        label="护法圈 info 初始可用（r≥24、view.w/h>0、foeRings≥1）",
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
        " return !!i && !!i.ring && i.ring.r >= 31.19 && !!l && l.textContent.includes('甘露'); }",
        timeout=4000,
        label="甘露后护法圈扩大（0.25s 坡道走满 r>=31.19，实际 31.2）且 legend 提示",
    )
    # 视觉居中整合（AC-2）：点 foeViews 视觉中心（而非逻辑点/血圈）即可集火
    picked = _pick_visual_center(h)
    h.expect_in("集火·", picked, "2D 视觉中心点击可集火选中")
