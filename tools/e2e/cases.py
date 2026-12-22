"""用例注册表与公共断言小工具。"""
import json
from dataclasses import dataclass
from typing import Callable


@dataclass
class Case:
    name: str
    fixture: str
    description: str
    fn: Callable
    timeout: int = 9000


REGISTRY = []
_LOADED = False


def case(name, fixture, description, timeout=9000):
    def deco(fn):
        REGISTRY.append(Case(name=name, fixture=fixture, description=description, fn=fn, timeout=timeout))
        return fn
    return deco


def load_all():
    global _LOADED
    if not _LOADED:
        from . import cases_core  # noqa: F401
        from . import cases_cloud  # noqa: F401
        from . import cases_bag  # noqa: F401
        from . import cases_flow  # noqa: F401
        from . import cases_meta  # noqa: F401
        from . import cases_battle  # noqa: F401
        from . import cases_audio  # noqa: F401
        from . import cases_skills  # noqa: F401
        from . import cases_play  # noqa: F401
        from . import cases_3d  # noqa: F401
        from . import cases_visual  # noqa: F401
        from . import cases_brand  # noqa: F401
        _LOADED = True
    return list(REGISTRY)


# 图字（方案 B）：Chrome 会把 `.gx .sr-only`（position:absolute）的 display 块化为 block，
# 直接读 innerText 会在每个 `.gx` 边界多出换行符；`window.__xyE2EText`（harness.py）
# 在读取瞬间中和该块化、读后立即恢复，语义与 S5 前 innerText 一致（仍忽略隐藏兜底汉字）。


def inner_text(h, selector):
    return h.js(
        "(sel) => { const el = document.querySelector(sel); return el ? window.__xyE2EText(el).trim() : null; }",
        selector,
    )


def row_text(h, label):
    """读取 `row(label, value)` 渲染出的右侧值（innerText 自动忽略图标兜底汉字）。"""
    return h.js(
        "(lbl) => { const rows = Array.from(document.querySelectorAll('#screen .row'));"
        " const row = rows.find(r => { const s = r.querySelector('span'); return s && s.textContent.trim() === lbl; });"
        " const b = row && row.querySelector('b');"
        " return b ? window.__xyE2EText(b).trim() : null; }",
        label,
    )


def bag_row(h, label):
    return h.js(
        "(lbl) => { const rows = Array.from(document.querySelectorAll('#screen .bag-row'));"
        " const row = rows.find(r => { const s = r.querySelector('span'); return s && s.textContent.trim() === lbl; });"
        " const b = row && row.querySelector('b');"
        " return b ? window.__xyE2EText(b).trim() : null; }",
        label,
    )


def eq_title(h):
    return inner_text(h, ".eq-top strong")


def meta_active(h):
    return h.js(
        "() => { const b = document.querySelector('#screen .tabbar button.on'); return b ? b.getAttribute('data-do') : ''; }"
    )


def label_of(h, key):
    for b in h.js("() => window.__xyE2EScan(false)")["buttons"]:
        if b["key"] == key:
            return b["label"]
    return None


def has_key(h, key):
    return key in h.scan(strict_labels=False)


def clear_toast(h):
    h.js(
        "() => { const t = document.getElementById('toast'); if (t) { t.hidden = true; t.textContent = ''; } }"
    )


def wait_text(h, selector, needle, contains=True, timeout=4000):
    return h.wait_text(selector, needle, contains=contains, timeout=timeout)


def wait_key(h, key, timeout=None):
    return h.wait_key(key, timeout=timeout)


def row_map(h):
    return h.js(
        "() => { const out = {}; document.querySelectorAll('#screen .row').forEach(r => {"
        " const s = r.querySelector('span'), b = r.querySelector('b');"
        " if (s && b) out[s.textContent.trim()] = window.__xyE2EText(b).trim(); }); return out; }"
    )


def bag_row_map(h):
    return h.js(
        "() => { const out = {}; document.querySelectorAll('#screen .bag-row').forEach(r => {"
        " const s = r.querySelector('span'), b = r.querySelector('b');"
        " if (s && b) out[s.textContent.trim()] = window.__xyE2EText(b).trim(); }); return out; }"
    )


def fill(h, selector, value):
    return h.fill(selector, value)


def pick_select(h, value):
    h.page.select_option("#screen select", value)
    h.page.wait_for_timeout(60)
    return h


def wait_sel(h, selector, timeout=None):
    return h.wait_sel(selector, timeout=timeout)


def wait_title(h, text, timeout=None):
    return h.wait_title(text, timeout=timeout)


def btn_disabled(h, key):
    keys = h.scan()
    if key not in keys:
        raise AssertionError("未找到按钮 %s；当前可见: %s" % (key, keys))
    return h.js(
        "(k) => { const b = document.querySelector('[data-e2e=\"' + k + '\"]'); return b ? !!b.disabled : null; }",
        key,
    )
