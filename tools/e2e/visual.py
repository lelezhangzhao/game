"""显示审计与视觉基线工具：元素几何 / 可访问性 / 截断 / 资源 / 对比度审计 + 截图基线比较。

被 `cases_visual.py`（10 屏逐元素审计与基线对比）与 `cases_3d.py`（3D 帧像素统计/帧差）复用。
依赖 Pillow；缺失时抛出带安装提示的 RuntimeError（避免模块导入期失败，`--list` 不依赖 PIL）。
"""
import hashlib
import json
import os
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BASELINE_DIR = REPO_ROOT / "tools" / "verify" / "baselines" / "visual"
MANIFEST_PATH = BASELINE_DIR / "manifest.json"
CURRENT_DIR = REPO_ROOT / ".artifacts" / "button-e2e" / "visual" / "current"

VIEWPORT = {"width": 390, "height": 844}
CHANNEL_TOLERANCE = 24          # 差异像素判定：任一 RGB 通道差 > 24
MAX_DIFF_RATIO = 0.01           # 严格比较：差异像素占比 <= 1.0%
# UA 不一致降级比较（32×32 均值色块）阈值依据，均为本机实测（基线 = Chrome 133）：
# - CI 已安装本机同款中文字体包（fonts-noto-cjk / fonts-noto-cjk-extra / fonts-noto-color-emoji /
#   fonts-arphic-ukai / fonts-arphic-uming / fonts-droid-fallback），字体与基线一致；
# - 仅浏览器版本差异（Chromium 140，字体齐全）10 屏：mean_diff ≤ 0.42、max_diff ≤ 16、强差异块 0%；
# - 基线 10 屏中最相似的不同页（profile vs codex）：mean_diff 15.14、强差异块 4.98%，
#   其余跨页对更不相似；
# - 错误页面（基线 home vs bag）：mean_diff 72.22、强差异块 584/1024=57.03%，max_diff 208。
# 阈值取 mean_diff ≤ 12 且强差异块占比 ≤ 3%：高于版本差异与字体重排噪声，低于最相似跨页
# （15.14 / 4.98%）避免漏报错页或局部回归；两项任一超出即判定失败。
# 缺 CJK 字体的环境请先安装上述字体包；缺字体导致的重排/豆腐字可能超出阈值而失败属于预期。
DOWNGRADE_MAX_MEAN_DIFF = 12       # UA 不一致降级：32×32 均值色块最大通道差均值 <= 12
DOWNGRADE_OUTLIER_BLOCK_DIFF = 48  # 强差异块判定：单块最大通道差 > 48
DOWNGRADE_MAX_OUTLIER_RATIO = 0.03  # 强差异块占比 <= 3%
UPDATE_CMD = 'bash tools/verify.sh --update-baselines --area visual --reason "更新原因"'
PIL_HINT = "缺少 Pillow（PIL）：无法执行视觉像素审计与基线比较，请安装：pip install pillow==11.0.0"


def _pil():
    """懒加载 Pillow；缺失时给出清晰错误。"""
    try:
        from PIL import Image, ImageChops  # noqa: F401
    except Exception as exc:  # pragma: no cover - 环境缺依赖时走这里
        raise RuntimeError("%s（%s）" % (PIL_HINT, exc))
    return Image, ImageChops


# ---------------------------------------------------------------------------
# 像素统计 / 帧差（供 3D 用例与基线比较复用）
# ---------------------------------------------------------------------------

def _is_diff_pixel(px):
    return px[0] > CHANNEL_TOLERANCE or px[1] > CHANNEL_TOLERANCE or px[2] > CHANNEL_TOLERANCE


def pixel_stats(image_path):
    """统计一张截图的尺寸、颜色数、众数背景色与「非背景」像素占比。

    背景色 = 出现次数最多的 RGB 颜色（并列时取字典序最小，保证确定性）；
    非背景像素 = 与背景色任一通道差 > 24 的像素。
    """
    Image, ImageChops = _pil()
    img = Image.open(str(image_path)).convert("RGB")
    w, h = img.size
    total = w * h
    raw_colors = img.getcolors(maxcolors=max(total, 1)) or []
    counts = {}
    for count, color in raw_colors:
        counts[color] = counts.get(color, 0) + count
    if not counts:
        return {
            "width": w, "height": h, "total": total, "colors": 0,
            "bg": [0, 0, 0], "non_bg": 0, "non_bg_ratio": 0.0,
        }
    bg = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
    bg_img = Image.new("RGB", (w, h), bg)
    diff = ImageChops.difference(img, bg_img)
    non_bg = sum(1 for px in diff.getdata() if _is_diff_pixel(px))
    return {
        "width": w,
        "height": h,
        "total": total,
        "colors": len(counts),
        "bg": list(bg),
        "non_bg": non_bg,
        "non_bg_ratio": (non_bg / total) if total else 0.0,
    }


def frame_diff(a, b):
    """比较两帧：任一通道差 > 24 记为差异像素；尺寸不一致直接抛错。"""
    Image, ImageChops = _pil()
    ia = Image.open(str(a)).convert("RGB")
    ib = Image.open(str(b)).convert("RGB")
    if ia.size != ib.size:
        raise ValueError("帧尺寸不一致：%r vs %r" % (ia.size, ib.size))
    w, h = ia.size
    total = w * h
    diff = ImageChops.difference(ia, ib)
    diff_pixels = sum(1 for px in diff.getdata() if _is_diff_pixel(px))
    return {
        "width": w,
        "height": h,
        "total": total,
        "diff_pixels": diff_pixels,
        "diff_ratio": (diff_pixels / total) if total else 0.0,
    }


def _mean_grid_diff_32(a, b, size=32):
    """降级比较：两图缩到 32×32 均值色块，返回最大/平均色差与强差异块统计。

    - max_diff：所有块单块最大通道差的最大值（仅用于报告）
    - mean_diff：所有块单块最大通道差的均值
    - outlier_blocks / outlier_ratio：单块最大通道差 > DOWNGRADE_OUTLIER_BLOCK_DIFF 的块数与占比
      （缺字体/渲染差异只影响少数文字局部块，真实 UI 回归会造成大面积强差异块）
    """
    Image, _ = _pil()
    ia = Image.open(str(a)).convert("RGB")
    ib = Image.open(str(b)).convert("RGB")
    if ia.size != ib.size:
        raise ValueError("基线尺寸不一致：%r vs %r" % (ia.size, ib.size))
    resample = getattr(Image, "Resampling", Image).BOX
    ga = list(ia.resize((size, size), resample).getdata())
    gb = list(ib.resize((size, size), resample).getdata())
    max_diff = 0
    total_diff = 0
    outlier_blocks = 0
    for pa, pb in zip(ga, gb):
        d = max(abs(pa[0] - pb[0]), abs(pa[1] - pb[1]), abs(pa[2] - pb[2]))
        if d > max_diff:
            max_diff = d
        if d > DOWNGRADE_OUTLIER_BLOCK_DIFF:
            outlier_blocks += 1
        total_diff += d
    blocks = len(ga)
    mean_diff = total_diff / float(blocks) if blocks else 0.0
    return {
        "max_diff": max_diff,
        "mean_diff": mean_diff,
        "blocks": blocks,
        "outlier_blocks": outlier_blocks,
        "outlier_ratio": (outlier_blocks / float(blocks)) if blocks else 0.0,
        "outlier_diff": DOWNGRADE_OUTLIER_BLOCK_DIFF,
    }


def _downgrade_pass(grid):
    """UA 不一致降级判定：全局平均色差与强差异块占比需同时满足阈值。"""
    return (
        grid["mean_diff"] <= DOWNGRADE_MAX_MEAN_DIFF
        and grid["outlier_ratio"] <= DOWNGRADE_MAX_OUTLIER_RATIO
    )


# ---------------------------------------------------------------------------
# JS 元素审计（几何 / 可访问名 / 重叠 / 截断 / 字号 / 图片 / 画布 / 资源 / 对比度）
# ---------------------------------------------------------------------------

AUDIT_JS = r"""
async () => {
  const issues = [];
  const warnings = [];
  const screen = document.getElementById('screen');
  if (!screen) {
    return {
      issues: ['[screen] 缺少 #screen 容器'], warnings: [],
      summary: { screenTextLen: 0, children: 0, buttons: 0, interactive: 0, images: 0, canvases: 0, textNodes: 0, contrastPairs: 0 },
    };
  }
  const MAX_PER_LIST = 48;
  function push(arr, tag, msg) {
    if (arr.length < MAX_PER_LIST) arr.push('[' + tag + '] ' + msg);
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden]')) return false;
    // 折叠 <details> 的内容：Chrome 通过 content-visibility 隐藏，子元素仍有布局盒但不绘制
    const closedDetails = el.closest('details:not([open])');
    if (closedDetails && !el.closest('summary')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    if (Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    // 被滚动/裁剪容器完全裁掉的元素不算可见（布局盒可能仍在视口内，但不会绘制）
    const c = clippedRect(el);
    return c.width > 0.01 && c.height > 0.01;
  }
  // 元素在滚动/溢出裁剪祖先内的实际可见矩形（与所有 overflow != visible 的祖先求交）
  function clippedRect(el) {
    const r = el.getBoundingClientRect();
    let l = r.left, t = r.top, rt = r.right, b = r.bottom;
    let node = el.parentElement;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      const ox = cs.overflowX, oy = cs.overflowY;
      if (ox !== 'visible' || oy !== 'visible') {
        const nr = node.getBoundingClientRect();
        if (ox !== 'visible') { l = Math.max(l, nr.left); rt = Math.min(rt, nr.right); }
        if (oy !== 'visible') { t = Math.max(t, nr.top); b = Math.min(b, nr.bottom); }
      }
      node = node.parentElement;
    }
    return {
      left: l, top: t, right: rt, bottom: b,
      width: Math.max(0, rt - l), height: Math.max(0, b - t),
    };
  }
  function describe(el) {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.dataset && el.dataset.do !== undefined) s += '[data-do="' + el.dataset.do + '"]';
    if (el.dataset && el.dataset.bag !== undefined) s += '[data-bag="' + el.dataset.bag + '"]';
    const cls = (typeof el.className === 'string' ? el.className : '').trim();
    if (cls) s += '.' + cls.split(/\s+/).slice(0, 2).join('.');
    const t = ((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'))) || el.innerText || el.textContent || '')
      .trim().replace(/\s+/g, ' ').slice(0, 18);
    if (t) s += '“' + t + '”';
    return s;
  }
  function parseColor(str) {
    if (!str) return null;
    const m = String(str).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.slice(0, 3).some(n => !Number.isFinite(n))) return null;
    const cl = n => Math.max(0, Math.min(255, n));
    const ca = a => Math.max(0, Math.min(1, a));
    return {
      r: cl(parts[0]), g: cl(parts[1]), b: cl(parts[2]),
      a: parts.length > 3 && Number.isFinite(parts[3]) ? ca(parts[3]) : 1,
    };
  }
  function hex(c) {
    const h = n => ('0' + Math.round(Math.max(0, Math.min(255, n))).toString(16)).slice(-2);
    return '#' + h(c.r) + h(c.g) + h(c.b);
  }
  function luminance(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function contrastRatio(a, b) {
    const la = luminance(a), lb = luminance(b);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  function directText(el) {
    let out = '';
    for (const n of el.childNodes) if (n.nodeType === 3) out += n.nodeValue;
    return out.trim();
  }
  function effectiveOpacity(el) {
    let o = 1, node = el;
    while (node && node.nodeType === 1) {
      const op = parseFloat(getComputedStyle(node).opacity);
      if (Number.isFinite(op)) o *= op;
      if (o < 0.5) return o;
      node = node.parentElement;
    }
    return o;
  }
  // 上溯找非透明纯色背景；遇到渐变/背景图/找不到纯色背景都返回 null（跳过，不误报）
  function resolveBackground(el) {
    const layers = [];
    let node = el;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parseColor(cs.backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 0.999) return layers;
      }
      if (node === document.documentElement) break;
      node = node.parentElement;
    }
    return null;
  }
  function composite(layers) {
    const base = layers[layers.length - 1];
    let out = { r: base.r, g: base.g, b: base.b };
    for (let i = layers.length - 2; i >= 0; i--) {
      const l = layers[i];
      out = {
        r: l.r * l.a + out.r * (1 - l.a),
        g: l.g * l.a + out.g * (1 - l.a),
        b: l.b * l.a + out.b * (1 - l.a),
      };
    }
    return out;
  }

  // 1) 无横向溢出
  const docEl = document.documentElement;
  if (docEl.scrollWidth > window.innerWidth + 1) {
    push(issues, 'overflow', '页面横向溢出 documentElement.scrollWidth=' + docEl.scrollWidth + ' > innerWidth=' + window.innerWidth);
  }
  if (screen.scrollWidth > screen.clientWidth + 1) {
    push(issues, 'overflow', '#screen 横向溢出 scrollWidth=' + screen.scrollWidth + ' > clientWidth=' + screen.clientWidth);
  }

  // 2) 可见交互元素：bbox >= 16 且可访问名非空
  const interactiveSel = 'button, [data-do], [data-bag], summary, a[href], input, select, textarea';
  const interactiveEls = [];
  const seenInteractive = new Set();
  for (const el of Array.from(screen.querySelectorAll(interactiveSel))) {
    if (seenInteractive.has(el)) continue;
    seenInteractive.add(el);
    if (!visible(el)) continue;
    interactiveEls.push(el);
    const r = el.getBoundingClientRect();
    if (r.width < 16 || r.height < 16) {
      push(issues, 'tap', '交互元素过小 ' + describe(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + ' < 16');
    }
    let name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent || '').trim();
    if (!name) {
      const im = el.querySelector('img[alt]');
      if (im) name = (im.getAttribute('alt') || '').trim();
    }
    if (!name && el.tagName === 'INPUT') name = (el.value || '').trim();
    if (!name) push(issues, 'a11y', '交互元素缺少可访问名 ' + describe(el));
  }

  // 3) 同屏按钮两两重叠 <= 较小者 25%（隐藏/父子嵌套/被滚动裁剪掉的除外；disabled 仍检查）
  const btnEls = Array.from(screen.querySelectorAll('button')).filter(visible);
  const boxes = btnEls.map(el => ({ el, r: clippedRect(el) }));
  let overlapPairs = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 0 || h <= 0) continue;
      const inter = w * h;
      const minArea = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if (minArea > 0 && inter > minArea * 0.25) {
        overlapPairs++;
        push(issues, 'overlap', '按钮重叠 ' + describe(a.el) + ' 与 ' + describe(b.el) + ' 交集 ' + Math.round(inter / minArea * 100) + '% > 25%');
      }
    }
  }

  // 4) 文本截断：仅对显式 overflow:hidden/clip 或 ellipsis 的按钮/标签类检查
  const truncSel = '#screen button, #screen .btn-tx, #screen .row b, #screen .tabbar > button > span';
  for (const el of Array.from(document.querySelectorAll(truncSel))) {
    if (!visible(el) || el.classList.contains('sr-only')) continue;
    const txt = (el.innerText || el.textContent || '').trim();
    if (!txt) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'inline') continue;
    const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis';
    const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
    if (!clipX && !clipY) continue;
    if (clipX && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) {
      push(issues, 'trunc', '文本横向截断 ' + describe(el) + ' scrollWidth=' + el.scrollWidth + ' > clientWidth=' + el.clientWidth);
    }
    if (clipY && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2) {
      push(issues, 'trunc', '文本纵向截断 ' + describe(el) + ' scrollHeight=' + el.scrollHeight + ' > clientHeight=' + el.clientHeight);
    }
  }

  // 4b) 关键文本元素字号 > 0
  const fontSel = '#screen h1, #screen h2, #screen h3, #screen button, #screen .btn-tx, #screen .row b, #screen .tabbar > button > span, #screen p, #screen small, #screen strong';
  for (const el of Array.from(document.querySelectorAll(fontSel))) {
    if (!visible(el)) continue;
    const txt = (el.innerText || el.textContent || '').trim();
    if (!txt) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (!(fs > 0)) push(issues, 'font', '文本元素字号无效 ' + describe(el) + ' fontSize=' + getComputedStyle(el).fontSize);
  }

  // 5) 图片 complete && naturalWidth > 0；画布尺寸 > 0；同源静态资源 2xx
  const imgs = Array.from(screen.querySelectorAll('img'));
  for (const img of imgs) {
    if (img.closest('[hidden]')) continue;
    if (!img.complete || !(img.naturalWidth > 0)) {
      push(issues, 'img', '图片未加载 ' + describe(img) + ' src=' + String(img.getAttribute('src') || '').slice(0, 60)
        + ' complete=' + img.complete + ' naturalWidth=' + img.naturalWidth);
    }
  }
  const canvases = Array.from(document.querySelectorAll('canvas'));
  for (const cv of canvases) {
    if (!(cv.width > 0 && cv.height > 0)) {
      push(issues, 'canvas', '画布尺寸为 0 ' + describe(cv) + ' width=' + cv.width + ' height=' + cv.height);
    }
  }
  const origin = location.origin;
  const resEntries = performance.getEntriesByType('resource');
  const sameOrigin = [];
  const pendingFetch = [];
  for (const e of resEntries) {
    let u;
    try { u = new URL(e.name, location.href); } catch (_) { continue; }
    if (u.origin !== origin) continue;
    if (u.pathname.indexOf('/__blank') === 0) continue;
    sameOrigin.push(e);
    const status = e.responseStatus;
    if (typeof status === 'number' && status !== 0) {
      if (status < 200 || status >= 300) push(issues, 'res', '同源资源非 2xx: ' + status + ' ' + u.pathname);
    } else if (u.protocol === 'http:' || u.protocol === 'https:') {
      pendingFetch.push(u.href);
    }
  }
  for (const href of pendingFetch.slice(0, 40)) {
    try {
      const rs = await fetch(href, { cache: 'force-cache' });
      if (!rs.ok) push(issues, 'res', '同源资源 fetch 非 2xx: ' + rs.status + ' ' + href);
    } catch (_) {
      push(issues, 'res', '同源资源 fetch 失败: ' + href);
    }
  }

  // 6) 对比度（WCAG AA）：跳过渐变/背景图/半透明/disabled
  const contrastGroups = new Map();
  let contrastPairs = 0, contrastSkipped = 0;
  const allEls = Array.from(screen.querySelectorAll('*'));
  for (const el of allEls) {
    const text = directText(el);
    if (!text) continue;
    if (!visible(el)) continue;
    // 装饰性占位符号（如「？」「—」）不含可读文字，不计入关键文本对比度
    if (!/[0-9A-Za-z\u4e00-\u9fff]/.test(text)) { contrastSkipped++; continue; }
    if (el.disabled || el.closest('button:disabled, [disabled]')) { contrastSkipped++; continue; }
    if (effectiveOpacity(el) < 0.5) { contrastSkipped++; continue; }
    const cs = getComputedStyle(el);
    const fg = parseColor(cs.color);
    if (!fg || fg.a < 0.5) { contrastSkipped++; continue; }
    const layers = resolveBackground(el);
    if (!layers) { contrastSkipped++; continue; }
    const bg = composite(layers);
    let fgc = fg;
    if (fg.a < 0.999) {
      fgc = {
        r: fg.r * fg.a + bg.r * (1 - fg.a),
        g: fg.g * fg.a + bg.g * (1 - fg.a),
        b: fg.b * fg.a + bg.b * (1 - fg.a),
      };
    }
    const ratio = contrastRatio(fgc, bg);
    const fontSize = parseFloat(cs.fontSize) || 0;
    let weight = cs.fontWeight;
    weight = weight === 'bold' ? 700 : (weight === 'normal' ? 400 : (parseInt(weight, 10) || 400));
    const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
    const threshold = large ? 3.0 : 4.5;
    contrastPairs++;
    const key = hex(fgc) + '|' + hex(bg) + '|' + (large ? 'L' : 'N');
    let g = contrastGroups.get(key);
    if (!g) {
      g = {
        ratio, fg: hex(fgc), bg: hex(bg), large, threshold, count: 0,
        sample: text.replace(/\s+/g, ' ').slice(0, 20),
      };
      contrastGroups.set(key, g);
    }
    g.count++;
  }
  for (const g of contrastGroups.values()) {
    const r = Math.round(g.ratio * 100) / 100;
    if (g.ratio < 3.0) {
      push(issues, 'contrast', '对比度不足 ' + r.toFixed(2) + ' < 3.0（fg ' + g.fg + ' / bg ' + g.bg
        + '，' + g.count + ' 处，如“' + g.sample + '”）');
    } else if (g.ratio < g.threshold) {
      push(warnings, 'contrast', '对比度偏低 ' + r.toFixed(2) + ' < ' + g.threshold.toFixed(1) + '（fg ' + g.fg + ' / bg ' + g.bg
        + '，' + g.count + ' 处，如“' + g.sample + '”）');
    }
  }

  // 7) 元素清单计数
  const textEls = allEls.filter(el => visible(el) && directText(el).length > 0);
  const titleEl = screen.querySelector('header.mast h2') || screen.querySelector('.center h2') || screen.querySelector('h2');
  const summary = {
    title: titleEl ? (titleEl.textContent || '').trim() : '',
    screenTextLen: (screen.innerText || screen.textContent || '').trim().length,
    children: screen.children.length,
    buttons: btnEls.length,
    interactive: interactiveEls.length,
    images: imgs.length,
    imagesLoaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length,
    canvases: canvases.length,
    textNodes: textEls.length,
    contrastPairs,
    contrastSkipped,
    contrastGroups: contrastGroups.size,
    overlapPairs,
    resources: sameOrigin.length,
    issues: issues.length,
    warnings: warnings.length,
  };
  return { issues, warnings, summary };
}
"""


def audit_elements(h, screen=None):
    """在当前页面执行逐元素显示审计。

    - 致命 issue（溢出/过小/缺可访问名/重叠/截断/资源非 2xx/对比度<3.0 等）→ 断言失败；
    - 对比度 3.0–4.5 等 warning → 写入 h.warnings 并打印 `WARN `；
    - 每屏元素清单计数打印；断言 #screen 有内容且存在可见按钮。
    """
    label = screen or h.case_name
    data = h.js(AUDIT_JS)
    issues = data.get("issues") or []
    warnings = data.get("warnings") or []
    summary = data.get("summary") or {}
    print(
        "[visual] %s 元素清单: 可见按钮=%d 交互元素=%d 图片=%d/%d 画布=%d 文本节点=%d 对比度采样=%d 同源资源=%d"
        % (
            label,
            int(summary.get("buttons") or 0),
            int(summary.get("interactive") or 0),
            int(summary.get("imagesLoaded") or 0),
            int(summary.get("images") or 0),
            int(summary.get("canvases") or 0),
            int(summary.get("textNodes") or 0),
            int(summary.get("contrastPairs") or 0),
            int(summary.get("resources") or 0),
        )
    )
    for w in warnings:
        msg = "visual[%s] 警告: %s" % (label, w)
        h.warnings.append(msg)
        print("WARN " + msg)
    h.expect(
        not issues,
        "元素审计致命问题[%s]（%d 条）: %s" % (label, len(issues), "; ".join(issues[:10])),
    )
    h.expect(summary.get("children", 0) > 0 and summary.get("screenTextLen", 0) > 0, "页面 #screen 应有内容（%s）" % label)
    h.expect(summary.get("buttons", 0) > 0, "页面应存在可见按钮（%s）" % label)
    data["summary"]["label"] = label
    return data


# ---------------------------------------------------------------------------
# 截图基线
# ---------------------------------------------------------------------------

def _sha256_file(path):
    digest = hashlib.sha256()
    with open(str(path), "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _load_manifest():
    if not MANIFEST_PATH.is_file():
        return {}
    try:
        data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_manifest(data):
    shots = data.get("shots") or {}
    out = {
        "version": 1,
        "viewport": {"width": VIEWPORT["width"], "height": VIEWPORT["height"]},
        "shots": {k: {"file": shots[k]["file"], "sha256": shots[k]["sha256"]} for k in sorted(shots)},
        "env": {"ua": (data.get("env") or {}).get("ua", "")},
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def check_baseline(h, screen):
    """对当前页面截图并与视觉基线比较（或更新基线）。

    - 截图落盘 `.artifacts/button-e2e/visual/current/<screen>.png`（390×844）；
    - `XY_UPDATE_BASELINES=1`：写入 `tools/verify/baselines/visual/<screen>.png` 并更新 manifest；
    - 普通运行：基线缺失直接失败并提示更新命令；UA 与 manifest 一致时严格比较
      （通道差 > 24 记差异像素，占比 <= 1.0%）；UA 不同时降级为 32×32 均值色块组合指标：
      全局平均色差 <= DOWNGRADE_MAX_MEAN_DIFF 且强差异块（单块最大通道差 > 48）占比
      <= DOWNGRADE_MAX_OUTLIER_RATIO，并打印 `WARN ` 与写入 h.warnings。
    """
    _pil()
    page = h.page
    page.set_viewport_size(dict(VIEWPORT))
    page.wait_for_timeout(60)
    CURRENT_DIR.mkdir(parents=True, exist_ok=True)
    current = CURRENT_DIR / ("%s.png" % screen)
    page.screenshot(path=str(current), full_page=False)
    ua = h.js("() => navigator.userAgent")
    update = os.environ.get("XY_UPDATE_BASELINES") == "1"
    if update:
        BASELINE_DIR.mkdir(parents=True, exist_ok=True)
        target = BASELINE_DIR / ("%s.png" % screen)
        shutil.copyfile(str(current), str(target))
        digest = _sha256_file(target)
        manifest = _load_manifest()
        shots = dict(manifest.get("shots") or {})
        shots[screen] = {"file": target.name, "sha256": digest}
        manifest["shots"] = shots
        manifest["env"] = {"ua": ua}
        _write_manifest(manifest)
        print("[visual] 已更新基线 %s -> %s" % (screen, target.relative_to(REPO_ROOT).as_posix()))
        return {"screen": screen, "mode": "update", "file": target.name, "sha256": digest}

    manifest = _load_manifest()
    entry = ((manifest.get("shots") or {}).get(screen)) if manifest else None
    if not MANIFEST_PATH.is_file() or not entry or not entry.get("file"):
        raise AssertionError(
            "缺少视觉基线 [%s]（manifest: %s）。请运行：%s"
            % (screen, MANIFEST_PATH.relative_to(REPO_ROOT).as_posix(), UPDATE_CMD)
        )
    baseline = BASELINE_DIR / entry["file"]
    if not baseline.is_file():
        raise AssertionError(
            "缺少视觉基线文件 %s。请运行：%s" % (baseline.relative_to(REPO_ROOT).as_posix(), UPDATE_CMD)
        )
    actual_sha = _sha256_file(baseline)
    h.expect(
        actual_sha == entry.get("sha256"),
        "视觉基线 [%s] 文件 sha256 与 manifest 不一致（基线被改动？）；请重新生成：%s" % (screen, UPDATE_CMD),
    )
    Image, _ = _pil()
    cur_img = Image.open(str(current)).convert("RGB")
    base_img = Image.open(str(baseline)).convert("RGB")
    expected_size = (VIEWPORT["width"], VIEWPORT["height"])
    h.expect(
        cur_img.size == expected_size,
        "当前截图尺寸应为 390×844，实际 %r（%s）" % (cur_img.size, screen),
    )
    h.expect(
        base_img.size == cur_img.size,
        "视觉基线 [%s] 尺寸应与当前截图一致：基线 %r vs 当前 %r；请重新生成：%s"
        % (screen, base_img.size, cur_img.size, UPDATE_CMD),
    )
    manifest_ua = (manifest.get("env") or {}).get("ua") or ""
    if manifest_ua == ua:
        diff = frame_diff(current, baseline)
        h.expect(
            diff["diff_ratio"] <= MAX_DIFF_RATIO,
            "视觉基线严格比较失败 [%s]：差异像素 %d/%d（%.3f%%）> 1.0%%；基线 %s；若为有意 UI 改动请运行：%s"
            % (
                screen, diff["diff_pixels"], diff["total"], diff["diff_ratio"] * 100.0,
                baseline.relative_to(REPO_ROOT).as_posix(), UPDATE_CMD,
            ),
        )
        print(
            "[visual] 基线比较 %s: UA 一致，差异像素 %d/%d (%.3f%%) ≤ 1.0%%"
            % (screen, diff["diff_pixels"], diff["total"], diff["diff_ratio"] * 100.0)
        )
        return {"screen": screen, "mode": "strict", "diff_pixels": diff["diff_pixels"], "diff_ratio": diff["diff_ratio"]}

    grid = _mean_grid_diff_32(current, baseline)
    detail = (
        "mean_diff=%.2f（阈值 ≤%d）、max_diff=%s、强差异块(>%d)=%d/%d（%.2f%%，阈值 ≤%.1f%%）、当前 UA=%r / 基线 UA=%r"
        % (
            grid["mean_diff"], DOWNGRADE_MAX_MEAN_DIFF, grid["max_diff"],
            DOWNGRADE_OUTLIER_BLOCK_DIFF, grid["outlier_blocks"], grid["blocks"],
            grid["outlier_ratio"] * 100.0, DOWNGRADE_MAX_OUTLIER_RATIO * 100.0,
            ua, manifest_ua,
        )
    )
    h.expect(
        _downgrade_pass(grid),
        "视觉基线降级比较失败 [%s]：%s；若为有意 UI 改动请运行：%s" % (screen, detail, UPDATE_CMD),
    )
    msg = "视觉基线降级比较（UA 不一致）[%s]：%s，尺寸 %r" % (screen, detail, tuple(cur_img.size))
    h.warnings.append(msg)
    print("WARN " + msg)
    return {
        "screen": screen,
        "mode": "downgrade",
        "max_diff": grid["max_diff"],
        "mean_diff": grid["mean_diff"],
        "outlier_blocks": grid["outlier_blocks"],
        "outlier_ratio": grid["outlier_ratio"],
        "blocks": grid["blocks"],
    }
