"""真实点击 Playwright 测试底座：确定性环境、按钮归一化、覆盖登记与断言辅助。"""
import json
import re
import time
from pathlib import Path

from . import fixtures
from .fixtures import FIXED_MS

AUDIO_STUB_JS = Path(__file__).with_name("audio_stub.js").read_text(encoding="utf-8")

INIT_JS = r"""
(() => {
  const FIXED = __FIXED_MS__;
  const RealDate = Date;
  function FakeDate(...args) {
    if (!(this instanceof FakeDate)) return new RealDate(FIXED).toString();
    if (args.length === 0) return new RealDate(FIXED);
    return new RealDate(...args);
  }
  FakeDate.prototype = RealDate.prototype;
  Object.setPrototypeOf(FakeDate, RealDate);
  FakeDate.now = () => FIXED;
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  window.Date = FakeDate;

  const rng = { mode: 'lcg', state: 0x1234567, value: 0, values: [] };
  Math.random = function () {
    if (rng.mode === 'const') return rng.value;
    if (rng.mode === 'seq') return rng.values.length ? rng.values.shift() : 0;
    rng.state = (rng.state * 1664525 + 1013904223) >>> 0;
    return rng.state / 4294967296;
  };
  window.__setRandom = value => {
    if (value === null || value === undefined) { rng.mode = 'lcg'; rng.state = 0x1234567; rng.values = []; }
    else { rng.mode = 'const'; rng.value = Number(value); }
  };
  window.__setRandomSeq = values => { rng.mode = 'seq'; rng.values = Array.from(values, Number); };
  window.__constRandom = v => () => Number(v);

  try {
    window.__vibrations = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: pattern => { window.__vibrations.push(pattern); return true; }
    });
  } catch (_) {}
  try {
    window.__clipboardAttempts = [];
    window.__clipboardText = '';
    window.__clipboardFail = false;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async text => {
          window.__clipboardAttempts.push(String(text));
          if (window.__clipboardFail) throw new Error('clipboard denied');
          window.__clipboardText = String(text);
        }
      }
    });
  } catch (_) {}
  try {
    window.__wakeRequests = 0;
    window.__wakeReleases = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          window.__wakeRequests++;
          return { released: false, onrelease: null, release() { if (!this.released) { this.released = true; window.__wakeReleases++; } } };
        }
      }
    });
  } catch (_) {}

  function keyOf(el, counters) {
    if (el.closest('#cloud-tabs') && el.dataset.tab) return 'cloud:tab:' + el.dataset.tab;
    if (el.id && el.id.indexOf('cloud-') === 0) return 'cloud:' + el.id.slice(6);
    if (el.dataset.bag !== undefined) {
      const v = el.dataset.bag;
      if (v === 'back') {
        if (el.closest('.eq-top')) return 'bag:back:top';
        if (el.closest('.eq-actions')) return 'bag:back:foot';
        return 'bag:back';
      }
      return 'bag:' + v;
    }
    if (el.dataset.do !== undefined) {
      const d = el.dataset.do;
      if (d === 'battle-item') return 'do:' + d + '@' + el.dataset.battleItem;
      if (el.dataset.id !== undefined) return 'do:' + d + '@' + el.dataset.id;
      return 'do:' + d;
    }
    if (el.classList.contains('npc')) return 'raw:npc#' + (counters.npc++);
    if (el.classList.contains('world-card')) return 'raw:world#' + (counters.world++);
    return 'raw:btn#' + (counters.btn++);
  }

  // 图字（方案 B）：`.gx .sr-only` 为 position:absolute，Chrome 会把其 display 块化为 block，
  // innerText 因而在每个 `.gx` 边界插入换行（如 `5% ×0` 读成 `5% \n×\n0`）。
  // 读取期间临时把 `.sr-only` 还原为行内定位（语义文本不变，读后立即移除），
  // 让 label 与 S5 前 `aria-label || innerText` 逐字一致，同时保留块级子元素
  // （如 NPC 标题/副标）原本的换行分隔，不改变 `strict_labels` 语义。
  function plainTextWith(style, el) {
    try {
      return el.innerText || el.textContent || '';
    } finally {
      style.remove();
    }
  }

  window.__xyE2EText = el => {
    if (!el) return '';
    const style = document.createElement('style');
    style.textContent = '.gx .sr-only{position:static!important}';
    (document.head || document.documentElement).appendChild(style);
    return plainTextWith(style, el);
  };

  window.__xyE2EScan = stamp => {
    const seen = {};
    const counters = { npc: 0, world: 0, btn: 0 };
    const out = [];
    if (stamp) document.querySelectorAll('#screen [data-e2e]').forEach(el => el.removeAttribute('data-e2e'));
    // 先按原始样式测量可见性，再临时挂 `.sr-only` 样式读 label，避免读数影响尺寸判定。
    const visible = [];
    for (const el of Array.from(document.querySelectorAll('#screen button'))) {
      if (el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      visible.push(el);
    }
    const style = document.createElement('style');
    style.textContent = '.gx .sr-only{position:static!important}';
    (document.head || document.documentElement).appendChild(style);
    try {
      for (const el of visible) {
        const key = keyOf(el, counters);
        const label = (el.getAttribute('aria-label') || el.innerText || el.textContent || el.getAttribute('title') || '')
          .trim().replace(/\s+/g, ' ');
        seen[key] = (seen[key] || 0) + 1;
        if (stamp) el.setAttribute('data-e2e', key);
        out.push({ key, label, disabled: !!el.disabled });
      }
    } finally {
      style.remove();
    }
    const duplicates = Object.keys(seen).filter(k => seen[k] > 1);
    return { buttons: out, duplicates };
  };

  // 可见 CJK 扫描（方案 B §6.3）：正常模式下 #screen 内任何可见且未 keep 的 CJK 文本
  // 都意味着图字化遗漏（或未入表回退成文本）。?gx=0 / xy_glyph_off=1 降级时按 enabled() 跳过。
  window.__xyE2EScanCJK = caseName => {
    if (!window.XY || !XY.Glyph || XY.Glyph.enabled() === false) return { skipped: true, violations: [] };
    const root = document.querySelector('#screen');
    const out = { skipped: false, case: caseName || '', total: 0, violations: [] };
    if (!root) return out;
    const RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
    const SKIP = '.sr-only, [data-gx-keep], [hidden], script, style, option, textarea, input';
    const LIMIT = 20;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const raw = node.nodeValue || '';
      if (!RE.test(raw)) continue;
      const el = node.parentElement;
      if (!el) continue;
      if (el.closest(SKIP)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      if (range.getClientRects().length === 0) continue;
      out.total++;
      if (out.violations.length >= LIMIT) continue;
      const parts = [];
      let cur = el, guard = 0;
      while (cur && cur !== root && guard < 6) {
        let seg = cur.tagName ? cur.tagName.toLowerCase() : '';
        if (cur.id) seg = '#' + cur.id;
        else if (cur.classList && cur.classList.length) seg += '.' + Array.prototype.slice.call(cur.classList, 0, 2).join('.');
        parts.unshift(seg);
        cur = cur.parentElement;
        guard++;
      }
      if (cur === root) parts.unshift('#screen');
      out.violations.push({
        case: caseName || '',
        tag: el.tagName ? el.tagName.toLowerCase() : '',
        cls: typeof el.className === 'string' ? el.className : '',
        path: parts.join(' > '),
        text: raw.replace(/\s+/g, ' ').trim().slice(0, 48)
      });
    }
    return out;
  };

  window.__xyE2ESnapshot = () => {
    const s = window.XY && XY.State && XY.State.get ? XY.State.get() : null;
    const screen = document.getElementById('screen');
    const toast = document.getElementById('toast');
    return JSON.stringify({
      state: s,
      href: location.href,
      cls: screen ? screen.className : '',
      page: screen && screen.querySelector('[data-page]') ? screen.querySelector('[data-page]').getAttribute('data-page') : '',
      h2: screen ? Array.from(screen.querySelectorAll('h2')).map(x => x.textContent) : [],
      toast: toast && !toast.hidden ? toast.textContent : ''
    });
  };
})();
""".replace("__FIXED_MS__", str(FIXED_MS))

BATTLE_KEYS = {"do:pause", "do:speed", "do:mode", "do:quit", "do:resume"}


def flow_of(key):
    """确定性把按钮 key 归入报告分组（与调用方无关，避免同键跨用例漂移）。"""
    if key.startswith("do:tab:"):
        return "nav"
    if key.startswith("bag:"):
        return "bag"
    if key.startswith("cloud:"):
        return "cloud"
    if key in BATTLE_KEYS or key.startswith(("do:battle-item@", "do:form@", "do:select@", "do:skill@")):
        return "battle"
    if key.startswith("raw:npc"):
        return "inn"
    if key.startswith("raw:world"):
        return "world"
    if key.startswith("raw:btn"):
        return "misc"
    if key.startswith("do:"):
        head = key[3:].split(":")[0].split("@")[0]
        if head.startswith(("ingot", "mh-")) or head == "goMarket":
            return "inn"
        if head == "kit" or head.startswith("kitpick"):
            return "skills"
        if head in ("prepare", "map", "team", "bag", "hero", "enter"):
            return "home"
        if head.startswith("toggle") or head in ("cloud", "copy", "feedback"):
            return "profile"
        if head in ("select", "go", "prev", "next"):
            return "atlas"
        if head == "form":
            return "scout"
        if head in ("sign", "signNow", "offline", "claim", "activity", "goDungeon", "goGacha", "goWardrobe", "goCodex"):
            return "inn"
        if head in ("claimAll", "weekChest") or head.startswith(("chest-", "task-")):
            return "activity"
        if head.startswith(("fight", "sweep")):
            return "dungeon"
        if head.startswith("tier-seg"):
            return "dungeon"
        if head.startswith(("pull", "redeem", "buy")):
            return "gacha"
        if head.startswith("wear"):
            return "wardrobe"
        if head.startswith("codex"):
            return "codex"
        if head in ("leave", "play", "discard", "retry", "again", "back"):
            return "recovery"
    return "misc"


class Harness:
    def __init__(self, browser, base_url, mock, case_name, shots_dir=None, timeout=5000):
        self.browser = browser
        self.base_url = base_url.rstrip("/")
        self.mock = mock
        self.case_name = case_name
        self.shots_dir = Path(shots_dir) if shots_dir else None
        self.timeout = timeout
        self.context = browser.new_context(
            viewport={"width": 390, "height": 844},
            locale="zh-CN",
            reduced_motion="reduce",
        )
        self.context.add_init_script(INIT_JS + "\n" + AUDIO_STUB_JS)
        self.page = self.context.new_page()
        self.page.set_default_timeout(timeout)
        self.page_errors = []
        self.console_errors = []
        self.console_all = []
        self.console_allowed = []
        self.dialogs = []
        self.dialog_choice = True
        self.page.on("pageerror", self._on_pageerror)
        self.page.on("console", self._on_console)
        self.page.on("dialog", self._on_dialog)
        self.discovered = {}
        self.clicked = set()
        self.case_clicked = []
        self.assertions = 0
        self.step = 0
        self.warnings = []
        self.unverified = []  # S5 返工(M7)：因环境被跳过的 live 断言记账（不静默记 passed）

    # ---------- 事件 ----------
    def _on_pageerror(self, error):
        self.page_errors.append(str(error))

    def _on_console(self, msg):
        entry = {"type": msg.type, "text": msg.text}
        self.console_all.append(entry)
        if msg.type == "error":
            self.console_errors.append(entry)

    def _on_dialog(self, dialog):
        rec = {"type": dialog.type, "message": dialog.message, "accepted": self.dialog_choice}
        self.dialogs.append(rec)
        try:
            if self.dialog_choice:
                dialog.accept()
            else:
                dialog.dismiss()
        except Exception:
            pass

    def allow_console(self, pattern):
        self.console_allowed.append(re.compile(pattern))

    def mark_unverified(self, label):
        """S5 返工(M7)：当 live 分支（WebGL 不可用 / enabled()=false）被跳过时计入未验证，
        不 flip status 为 failed、不静默记 passed；同时写进 warnings 以保证随报告透传。
        返回记录条数供用例末尾断言。"""
        entry = "UNVERIFIED[%s]: %s" % (self.case_name, label)
        self.unverified.append(entry)
        self.warnings.append(entry)
        print("[unverified] " + entry)
        return len(self.unverified)

    def console_failures(self):
        out = []
        for e in self.console_errors:
            if not any(p.search(e["text"]) for p in self.console_allowed):
                out.append(e)
        return out

    # ---------- 启动与 fixture ----------
    def open(self, fixture_name, settle=0.12):
        fx = fixtures.build(fixture_name)
        self.mock.reset()
        if fx.get("mock"):
            fx["mock"](self.mock)
        self.page.goto(self.base_url + "/__blank")
        self.page.evaluate("() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} }")
        storage = fx.get("storage") or {}
        if storage:
            self.page.evaluate(
                "(items) => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); }",
                storage,
            )
        self.page.goto(self.base_url + "/")
        self.page.wait_for_function(
            "() => !!(window.XY && XY.UI && XY.State && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)"
        )
        if settle:
            self.page.wait_for_timeout(int(settle * 1000))
        self.case_fixture = fixture_name
        return self

    def js(self, expression, arg=None):
        if arg is None:
            return self.page.evaluate(expression)
        return self.page.evaluate(expression, arg)

    def reload(self, name=None, storage=None, settle=0.12):
        """在当前 fixture 上改写存储并重载页面。"""
        self.page.goto(self.base_url + "/__blank")
        self.page.evaluate("() => { try { localStorage.clear(); } catch (e) {} }")
        if storage:
            self.page.evaluate(
                "(items) => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); }",
                storage,
            )
        self.page.goto(self.base_url + "/")
        self.page.wait_for_function(
            "() => !!(window.XY && XY.UI && XY.State && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)"
        )
        if settle:
            self.page.wait_for_timeout(int(settle * 1000))

    # ---------- 按钮扫描与真实点击 ----------
    def scan(self, strict_labels=True):
        # 同一次 evaluate 取回按钮扫描与可见 CJK 扫描结果，降低每步开销。
        data = self.page.evaluate(
            "(name) => ({ scan: window.__xyE2EScan(true), cjk: window.__xyE2EScanCJK(name) })",
            self.case_name,
        )
        scanned = data["scan"]
        if scanned["duplicates"]:
            raise AssertionError("当前界面按钮 key 重复: %s" % scanned["duplicates"])
        keys = []
        for b in scanned["buttons"]:
            key, label = b["key"], b["label"]
            if strict_labels and not label:
                raise AssertionError("按钮 %s 缺少可访问名称" % key)
            self.discovered[key] = label
            keys.append(key)
        self._assert_no_visible_cjk(data["cjk"])
        return keys

    def _assert_no_visible_cjk(self, result):
        if not result or result.get("skipped"):
            return
        violations = result.get("violations") or []
        total = int(result.get("total") or 0)
        if not total and not violations:
            return
        total = total or len(violations)
        shown = violations[:10]
        lines = [
            "  - %s「%s」 @ %s" % (v.get("tag", "?"), v.get("text", ""), v.get("path", ""))
            for v in shown
        ]
        tail = ""
        if total > len(shown):
            tail = "\n  …其余 %d 处已截断（共 %d 处，列出前 %d 条）" % (total - len(shown), total, len(shown))
        raise AssertionError(
            "可见 CJK 文本未图字化 %d 处（case=%s）:\n%s%s" % (total, self.case_name, "\n".join(lines), tail)
        )

    def _require(self, key):
        keys = self.scan()
        if key not in keys:
            raise AssertionError("未找到按钮 %s；当前可见: %s" % (key, keys))
        return self.page.locator('[data-e2e="%s"]' % key)

    def click(self, key, settle=0.12, timeout=None):
        loc = self._require(key)
        if loc.is_disabled():
            raise AssertionError("按钮 %s 处于 disabled，不能按可点击断言；请用 click_disabled" % key)
        self.step += 1
        self.clicked.add(key)
        self.case_clicked.append(key)
        loc.click(timeout=timeout or self.timeout)
        if settle:
            self.page.wait_for_timeout(int(settle * 1000))
        return self

    def click_disabled(self, key, dynamic=None, check_state=True, settle=0.06):
        loc = self._require(key)
        if not loc.is_disabled():
            raise AssertionError("按钮 %s 预期 disabled，但其实是可点击状态" % key)
        before = self.page.evaluate("() => window.__xyE2ESnapshot()") if check_state else None
        dyn_before = self.js(dynamic) if dynamic else None
        self.step += 1
        self.clicked.add(key)
        self.case_clicked.append(key)
        try:
            loc.click(force=True, timeout=2000)
        except Exception:
            loc.scroll_into_view_if_needed(timeout=2000)
            box = loc.bounding_box()
            if box:
                self.page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        if settle:
            self.page.wait_for_timeout(int(settle * 1000))
        label = self._label(key)
        if check_state:
            after = self.page.evaluate("() => window.__xyE2ESnapshot()")
            if after != before:
                raise AssertionError("点击 disabled 按钮 %s（%s）后状态发生变化" % (key, label))
        if dynamic:
            dyn_after = self.js(dynamic)
            if dyn_after != dyn_before:
                raise AssertionError("点击 disabled 按钮 %s 后动态状态变化: %r -> %r" % (key, dyn_before, dyn_after))
        return self

    def _label(self, key):
        for b in self.js("() => window.__xyE2EScan(false)")["buttons"]:
            if b["key"] == key:
                return b["label"]
        return ""

    def expand_details(self):
        n = 0
        guard = 0
        while guard < 30:
            guard += 1
            count = self.page.locator("#screen details:not([open]) > summary").count()
            if not count:
                break
            self.page.locator("#screen details:not([open]) > summary").first.click(timeout=self.timeout)
            n += 1
            self.page.wait_for_timeout(40)
        return n

    def click_text_or_key(self, key, text, settle=0.12):
        self._require(key)
        return self.click(key, settle=settle)

    # ---------- 查询与断言 ----------
    def state(self):
        return self.js("() => JSON.parse(JSON.stringify(XY.State.get()))")

    def settings(self):
        return self.js("() => JSON.parse(JSON.stringify(XY.Settings.get()))")

    def stored_settings(self):
        return self.js("() => JSON.parse(localStorage.getItem('xy_settings_v1') || 'null')")

    def text(self, selector):
        return self.js("(sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; }", selector)

    def attr(self, selector, name):
        return self.js("([sel, n]) => { const el = document.querySelector(sel); return el ? el.getAttribute(n) : null; }", [selector, name])

    def title(self):
        return self.js("() => { const h = document.querySelector('#screen header.mast h2') || document.querySelector('#screen .center h2') || document.querySelector('#screen h2'); return h ? h.textContent.trim() : ''; }")

    def toast_now(self):
        return self.js("() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; }")

    def wait_toast(self, expected, contains=False, timeout=2600):
        try:
            self.page.wait_for_function(
                "(arg) => { const t = document.getElementById('toast'); if (!t || t.hidden) return false; return arg.contains ? t.textContent.includes(arg.text) : t.textContent === arg.text; }",
                arg={"text": expected, "contains": contains},
                timeout=timeout,
            )
        except Exception:
            raise AssertionError("toast 期望 %r，实际 %r" % (expected, self.toast_now()))
        self.assertions += 1
        return self

    def expect_toast(self, expected, timeout=2600):
        return self.wait_toast(expected, contains=False, timeout=timeout)

    def expect_toast_contains(self, part, timeout=2600):
        return self.wait_toast(part, contains=True, timeout=timeout)

    def wait_js(self, expression, timeout=None, label=None):
        try:
            self.page.wait_for_function(expression, timeout=timeout or self.timeout)
        except Exception:
            raise AssertionError("等待条件失败%s" % (("：" + label) if label else "：" + expression))
        self.assertions += 1
        return self

    def expect(self, condition, message):
        if not condition:
            raise AssertionError(message)
        self.assertions += 1
        return self

    def expect_eq(self, actual, expected, label=""):
        if actual != expected:
            raise AssertionError("%s 期望 %r，实际 %r" % (label or "值", expected, actual))
        self.assertions += 1
        return self

    def expect_in(self, needle, haystack, label=""):
        if needle not in (haystack or ""):
            raise AssertionError("%s 期望包含 %r，实际 %r" % (label or "文本", needle, haystack))
        self.assertions += 1
        return self

    def expect_not_in(self, needle, haystack, label=""):
        if needle in (haystack or ""):
            raise AssertionError("%s 不应包含 %r，实际 %r" % (label or "文本", needle, haystack))
        self.assertions += 1
        return self

    def set_random(self, value=None):
        return self.js("(v) => window.__setRandom(v)", value)

    def set_gacha_rng(self, value=None):
        if value is None:
            return self.js("() => XY.Gacha.setRng(Math.random)")
        return self.js("(v) => XY.Gacha.setRng(window.__constRandom(v))", value)

    def set_equip3d(self, value):
        # 注入套装图鉴 3D 开关（equip3d.enabled(): true→探 WebGL2 走实时渲染，false→强制降级六宫格）。
        # 同页分段（world→equipCodex 不触发导航），故在点击 goEquip 前设置即可对本段生效。
        return self.js("(v) => { window.__xyEquip3d = v; }", bool(value))

    # ---------- 页面等待与表单 ----------
    def wait_title(self, text, timeout=None):
        needle = json.dumps(text, ensure_ascii=False)
        expr = (
            "() => { const el = document.querySelector('#screen header.mast h2') || document.querySelector('#screen .center h2')"
            " || document.querySelector('#screen h2'); return !!el && el.textContent.trim() === %s; }" % needle
        )
        self.wait_js(expr, timeout=timeout, label="标题=%s" % text)
        return self

    def wait_text(self, selector, needle, contains=True, timeout=4000):
        sel = json.dumps(selector, ensure_ascii=False)
        ndl = json.dumps(needle, ensure_ascii=False)
        expr = ("el.textContent.includes(%s)" % ndl) if contains else ("el.textContent.trim() === %s" % ndl)
        cond = "() => { const el = document.querySelector(%s); return !!el && %s; }" % (sel, expr)
        try:
            self.page.wait_for_function(cond, timeout=timeout)
        except Exception:
            actual = self.text(selector)
            raise AssertionError("%s 期望%s %r，实际 %r" % (selector, "包含" if contains else "等于", needle, actual))
        self.assertions += 1
        return self

    def wait_key(self, key, timeout=None):
        sel = '[data-e2e="%s"]' % key
        try:
            self.page.wait_for_selector(sel, timeout=timeout or self.timeout)
        except Exception:
            raise AssertionError("等待按钮出现超时: %s" % key)
        self.assertions += 1
        return self

    def wait_sel(self, selector, timeout=None):
        try:
            self.page.wait_for_selector(selector, timeout=timeout or self.timeout)
        except Exception:
            raise AssertionError("等待元素出现超时: %s" % selector)
        self.assertions += 1
        return self

    def fill(self, selector, value):
        self.page.fill(selector, value)
        return self

    # ---------- 收尾 ----------
    def finish_case(self):
        if self.page_errors:
            raise AssertionError("页面异常: %s" % "; ".join(self.page_errors))
        bad = self.console_failures()
        if bad:
            raise AssertionError("控制台错误: %s" % "; ".join(e["text"] for e in bad))
        self.assertions += 1

    def screenshot(self):
        if not self.shots_dir:
            return None
        try:
            self.shots_dir.mkdir(parents=True, exist_ok=True)
            path = self.shots_dir / ("%s.png" % self.case_name)
            self.page.screenshot(path=str(path), full_page=False)
            return str(path)
        except Exception:
            return None

    def close(self):
        try:
            self.context.close()
        except Exception:
            pass


def run_case(browser, server, case, shots_dir=None, verbose=False):
    started = time.time()
    h = Harness(browser, server.base_url, server.mock, case.name, shots_dir, timeout=case.timeout)
    error = None
    shot = None
    try:
        h.open(case.fixture)
        case.fn(h)
        h.finish_case()
    except Exception as exc:
        error = "%s: %s" % (type(exc).__name__, exc)
        shot = h.screenshot()
    finally:
        h.close()
    duration = int((time.time() - started) * 1000)
    return {
        "name": case.name,
        "fixture": case.fixture,
        "description": case.description,
        "status": "failed" if error else "passed",
        "error": error,
        "screenshot": shot,
        "duration_ms": duration,
        "steps": h.step,
        "assertions": h.assertions,
        "clicked": sorted(h.case_clicked),
        "discovered": h.discovered,
        "clicked_set": set(h.clicked),
        "console_errors": [e["text"] for e in h.console_errors],
        "page_errors": h.page_errors,
        "dialogs": h.dialogs,
        "warnings": h.warnings,
        "unverified": h.unverified,
    }
