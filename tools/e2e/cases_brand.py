"""首页 mast LOGO 与「关于 · 一路向西」页内面板用例。"""
from .cases import case, clear_toast

SITE_URL = "https://makefuturable.xyz/xiyou-dl/"
PRIVACY_URL = "https://makefuturable.xyz/xiyou/privacy.html"
READY_JS = (
    "() => !!(window.XY && XY.Glyph && XY.UI && XY.State && XY.State.get()"
    " && document.getElementById('screen') && document.getElementById('screen').children.length)"
)


@case(
    "brand_about",
    "fresh",
    "首页 mast LOGO 与「关于 · 一路向西」页内面板：打开/关闭/返回/外链/降级/小屏/?gx=0",
    timeout=20000,
)
def brand_about(h):
    # 1) 首页 mast LOGO 就绪且图片真实加载（384×384）。
    h.wait_sel("#screen .mast-logo")
    h.wait_js(
        "() => { const i = document.querySelector('.mast-logo-img'); return !!(i && i.complete && i.naturalWidth === 384); }",
        label="mast LOGO 加载",
    )

    # 2) 首页 mast 结构、可访问语义、尺寸与底栏。
    info = h.js(
        """() => {
          const screen = document.getElementById('screen');
          const mast = screen.querySelector('header.mast');
          const h2 = screen.querySelector('header.mast h2');
          const logo = screen.querySelector('.mast-logo');
          const img = logo ? logo.querySelector('.mast-logo-img') : null;
          const sr = logo ? logo.querySelector('.sr-only') : null;
          const seal = screen.querySelector('header.mast .seal');
          const mr = mast ? mast.getBoundingClientRect() : { height: 0 };
          const lr = logo ? logo.getBoundingClientRect() : { width: 0, height: 0 };
          const ir = img ? img.getBoundingClientRect() : { width: 0, height: 0 };
          const pressed = Array.from(screen.querySelectorAll('.tabbar button[aria-pressed="true"]'))
            .map(b => 'do:' + b.dataset.do);
          return {
            title: h2 ? h2.textContent.trim() : '',
            h2cls: h2 ? h2.className : '',
            keep: !!(h2 && h2.hasAttribute('data-gx-keep')),
            h2gx: h2 ? h2.querySelectorAll('.gx').length : -1,
            do: logo ? logo.getAttribute('data-do') : '',
            label: logo ? (logo.getAttribute('aria-label') || '') : '',
            src: img ? (img.getAttribute('src') || '') : '',
            alt: img ? (img.getAttribute('alt') || '') : '',
            w: img ? (img.getAttribute('width') || '') : '',
            h: img ? (img.getAttribute('height') || '') : '',
            onerr: img ? (img.getAttribute('onerror') || '') : '',
            srtext: sr ? sr.textContent : '',
            srhidden: sr ? sr.getAttribute('aria-hidden') : '',
            sealtxt: seal ? window.__xyE2EText(seal).trim() : '',
            ntab: screen.querySelectorAll('.tabbar button[data-do^="tab:"]').length,
            pressed: pressed,
            mastH: mr.height,
            vh: window.innerHeight,
            iw: ir.width,
            ih: ir.height,
            bw: lr.width,
            bh: lr.height
          };
        }"""
    )
    h.expect_eq(info["title"], "一路向西", "首页 mast h2 文本")
    h.expect_in("mast-brand", info["h2cls"], "首页 mast h2 class")
    h.expect_eq(info["keep"], True, "首页 mast h2 带 data-gx-keep")
    h.expect_eq(info["h2gx"], 0, "首页 mast h2 内不渲染 .gx")
    h.expect_eq(info["do"], "about", "LOGO 按钮 data-do")
    h.expect(info["label"].startswith("一路向西"), "LOGO 按钮 aria-label 应以「一路向西」开头，实际 %r" % info["label"])
    h.expect_in("打开", info["label"], "LOGO 按钮 aria-label 应含动作词")
    h.expect_eq(info["src"], "assets/brand/logo.webp", "LOGO 资源路径")
    h.expect_eq(info["alt"], "一路向西", "LOGO alt")
    h.expect_eq(info["w"], "40", "LOGO img width 属性")
    h.expect_eq(info["h"], "40", "LOGO img height 属性")
    h.expect_in("is-fallback", info["onerr"], "LOGO onerror 内联降级")
    h.expect_eq(info["srtext"], "一路向西", "LOGO .sr-only 文本")
    h.expect_eq(info["srhidden"], "true", "LOGO .sr-only aria-hidden")
    h.expect_eq(info["sealtxt"], "西行", "mast seal 文本")
    h.expect_eq(info["ntab"], 5, "首页底栏页签数")
    h.expect_eq(info["pressed"], ["do:tab:home"], "首页底栏高亮")
    expected_mast = min(84.0, max(56.0, info["vh"] * 0.08))
    h.expect(abs(info["mastH"] - expected_mast) <= 1.0, "首页 .mast 高度 %.2f 应≈ %.2f" % (info["mastH"], expected_mast))
    h.expect(abs(info["iw"] - 40) <= 0.5 and abs(info["ih"] - 40) <= 0.5, "LOGO 显示 40×40（实际 %.2f×%.2f）" % (info["iw"], info["ih"]))
    h.expect(info["bw"] >= 44 and info["bh"] >= 44, "LOGO 按钮触区 ≥44×44（实际 %.2f×%.2f）" % (info["bw"], info["bh"]))

    # 3) 键盘 Tab 聚焦 LOGO：:focus-visible 金色描边。
    h.page.keyboard.press("Tab")
    h.page.wait_for_timeout(60)
    focus = h.js(
        """() => {
          const el = document.activeElement;
          const cs = el ? getComputedStyle(el) : null;
          return {
            isMast: !!(el && el.classList && el.classList.contains('mast-logo')),
            style: cs ? cs.outlineStyle : '',
            width: cs ? cs.outlineWidth : ''
          };
        }"""
    )
    h.expect_eq(focus["isMast"], True, "首个 Tab 焦点落在 mast LOGO")
    h.expect_eq(focus["style"], "solid", "LOGO :focus-visible outline-style")
    h.expect_eq(focus["width"], "2px", "LOGO :focus-visible outline-width")

    # 4) 非首页页不渲染 mast LOGO。
    h.click("do:map")
    h.wait_js(
        "() => { const h2 = document.querySelector('#screen header.mast h2');"
        " return !document.querySelector('#screen .mast-logo') && !!h2 && h2.textContent.trim() === '取经图'; }",
        label="取经图无 mast LOGO",
    )

    # 5) 返回首页恢复 LOGO。
    h.click("do:back")
    h.wait_js("() => !!document.querySelector('#screen .mast-logo')", label="返回首页恢复 mast LOGO")

    # 6) 点击 LOGO 打开同页页内面板，4 个新 key 齐备且 CJK 0 违例。
    h.click("do:about")
    h.wait_sel("#brand-sheet")
    keys = h.scan()
    for key in ["do:about", "do:site", "do:privacy", "do:close"]:
        h.expect_in(key, keys, "面板按钮 " + key)

    # 7) 面板内容、语义与底栏保持。
    panel = h.js(
        """() => {
          const screen = document.getElementById('screen');
          const sheet = document.getElementById('brand-sheet');
          const h2 = screen.querySelector('header.mast h2');
          const lis = Array.from(screen.querySelectorAll('.brand-log li'));
          const ver = screen.querySelector('.brand-ver');
          const motto = screen.querySelector('.brand-motto');
          const fold = screen.querySelector('details.fold');
          const links = Array.from(screen.querySelectorAll('.brand-links button')).map(b => 'do:' + b.dataset.do);
          const close = screen.querySelector('.actions button[data-do="close"]');
          const foot = screen.querySelector('.brand-foot');
          const hero = screen.querySelector('.brand-hero-img');
          const seal = screen.querySelector('header.mast .seal');
          const pressed = Array.from(screen.querySelectorAll('.tabbar button[aria-pressed="true"]'))
            .map(b => 'do:' + b.dataset.do);
          return {
            title: h2 ? h2.textContent.trim() : '',
            cls: screen.className,
            logs: lis.length,
            log0: lis.length ? lis[0].textContent.trim() : '',
            logTexts: lis.map(li => li.textContent.trim()),
            ver: ver ? ver.textContent.trim() : '',
            motto: motto ? window.__xyE2EText(motto).trim() : '',
            foldOpen: !!(fold && fold.hasAttribute('open')),
            summary: fold && fold.querySelector('summary') ? window.__xyE2EText(fold.querySelector('summary')).trim() : '',
            links: links,
            close: close ? 'do:' + close.dataset.do : '',
            foot: foot ? foot.textContent.trim() : '',
            role: sheet ? sheet.getAttribute('role') : '',
            label: sheet ? sheet.getAttribute('aria-label') : '',
            mastLogo: screen.querySelectorAll('.mast-logo').length,
            ntab: screen.querySelectorAll('.tabbar button[data-do^="tab:"]').length,
            pressed: pressed,
            sealtxt: seal ? window.__xyE2EText(seal).trim() : '',
            heroLoaded: !!(hero && hero.complete && hero.naturalWidth === 384),
            version: XY.VERSION
          };
        }"""
    )
    version = panel["version"]
    h.expect_eq(panel["title"], "一路向西", "面板 mast 标题")
    h.expect_eq(panel["cls"], "camp", "面板沿用 camp 页面壳")
    h.expect_eq(panel["logs"], 12, "更新记录条数")
    h.expect(panel["log0"].startswith("v" + version), "更新记录首条应以 v%s 开头，实际 %r" % (version, panel["log0"]))
    logs_text = "\n".join(panel["logTexts"])
    for needle in ["定向仙丹阁", "护法突围3D", "装备套装3D", "令符三套", "护法刀轮", "技能令符", "护法百式", "界面排版修复", "自动续关与选关重玩", "品牌徽章与元页改进", "护法圈与怪圈一致", "全界面图字化"]:
        h.expect_in(needle, logs_text, "更新记录文案")
    h.expect_eq(panel["ver"], "v%s · 单机离线可玩" % version, "版本行")
    h.expect_eq(panel["motto"], "八十一难 · 一路向西", "面板题记")
    h.expect_eq(panel["foldOpen"], True, "更新记录 details 默认展开")
    h.expect_eq(panel["summary"], "更新记录", "折叠摘要")
    h.expect_eq(panel["links"], ["do:site", "do:privacy"], "外链按钮")
    h.expect_eq(panel["close"], "do:close", "收起按钮")
    h.expect_in("feedback@makefuturable.xyz", panel["foot"], "落款邮箱")
    h.expect_in("© 2026 一路向西", panel["foot"], "落款版权")
    h.expect_in("制作 makefuturable.xyz", panel["foot"], "落款制作方")
    h.expect_eq(panel["role"], "region", "面板 role")
    h.expect_eq(panel["label"], "一路向西", "面板 aria-label")
    h.expect_eq(panel["mastLogo"], 1, "面板保留 mast LOGO")
    h.expect_eq(panel["ntab"], 5, "面板保留底栏 5 页签")
    h.expect_eq(panel["pressed"], ["do:tab:home"], "面板底栏高亮西行")
    h.expect_eq(panel["sealtxt"], "西行", "面板保留 seal")
    h.expect_eq(panel["heroLoaded"], True, "面板 Hero 图加载 384×384")

    # 8) 注入 window.open 三态桩（不产生真实外链导航）。
    h.js(
        """() => {
          window.__openCalls = [];
          window.__openMode = 'ok';
          window.__lastOpenWin = null;
          window.open = function (url, target) {
            window.__openCalls.push([String(url), String(target || '')]);
            if (window.__openMode === 'throw') throw new Error('blocked');
            if (window.__openMode === 'null') return null;
            const w = { closed: false, opener: {} };
            window.__lastOpenWin = w;
            return w;
          };
        }"""
    )

    # 9) do:site 成功打开 SITE_URL，w.opener=null，不弹 toast。
    h.click("do:site", settle=0.15)
    st = h.js(
        "() => ({ calls: window.__openCalls.map(c => [String(c[0]), String(c[1])]),"
        " last: window.__lastOpenWin ? { opener: window.__lastOpenWin.opener } : null })"
    )
    h.expect_eq(st["calls"][-1], [SITE_URL, "_blank"], "do:site window.open 参数")
    h.expect(st["last"] is not None and st["last"]["opener"] is None, "do:site 打开后 w.opener 应为 null")
    h.expect_eq(h.toast_now(), "", "do:site 成功不弹 toast")
    h.expect_eq(h.js("() => !!document.getElementById('brand-sheet')"), True, "do:site 后面板仍在")

    # 10) do:privacy 成功打开 PRIVACY_URL。
    h.click("do:privacy", settle=0.15)
    st2 = h.js(
        "() => ({ calls: window.__openCalls.map(c => [String(c[0]), String(c[1])]),"
        " last: window.__lastOpenWin ? { opener: window.__lastOpenWin.opener } : null })"
    )
    h.expect_eq(st2["calls"][-1], [PRIVACY_URL, "_blank"], "do:privacy window.open 参数")
    h.expect(st2["last"] is not None and st2["last"]["opener"] is None, "do:privacy 打开后 w.opener 应为 null")
    h.expect_eq(h.toast_now(), "", "do:privacy 成功不弹 toast")
    h.expect_eq(h.js("() => !!document.getElementById('brand-sheet')"), True, "do:privacy 后面板仍在")

    # 11) window.open 抛错：toast 显示 URL，面板不消失。
    h.js("() => { window.__openMode = 'throw'; }")
    clear_toast(h)
    h.click("do:site", settle=0.15)
    h.expect_toast_contains(SITE_URL)
    h.expect_eq(h.toast_now(), "请用浏览器访问：" + SITE_URL, "do:site 失败 toast 全文")
    h.expect_eq(h.js("() => !!document.getElementById('brand-sheet')"), True, "do:site 失败后面板仍在")

    # 12) window.open 返回 null：toast 显示 URL，面板不消失。
    h.js("() => { window.__openMode = 'null'; }")
    clear_toast(h)
    h.click("do:privacy", settle=0.15)
    h.expect_toast_contains(PRIVACY_URL)
    h.expect_eq(h.toast_now(), "请用浏览器访问：" + PRIVACY_URL, "do:privacy 失败 toast 全文")
    h.expect_eq(h.js("() => !!document.getElementById('brand-sheet')"), True, "do:privacy 失败后面板仍在")
    clear_toast(h)

    # 13) do:close 回到首页内容。
    h.click("do:close")
    h.wait_js(
        "() => !document.getElementById('brand-sheet') && !!document.querySelector('#screen .camp-art')"
        " && !!document.querySelector('#screen .mast-logo')",
        label="do:close 回首页",
    )
    h.expect_eq(h.title(), "一路向西", "关闭面板后首页标题")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('#screen .tabbar button[aria-pressed=\"true\"]')).map(b => 'do:' + b.dataset.do)"),
        ["do:tab:home"],
        "关闭面板后底栏高亮西行",
    )
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .mast-logo').length"), 1, "关闭面板后 mast LOGO 仍在")

    # 14) Escape（返回键）关闭面板回首页，不弹退出提示。
    h.click("do:about")
    h.wait_sel("#brand-sheet")
    h.page.keyboard.press("Escape")
    h.wait_js(
        "() => !document.getElementById('brand-sheet') && !!document.querySelector('#screen .camp-art')",
        label="Escape 关闭面板回首页",
    )
    h.expect_eq(h.toast_now(), "", "Escape 返回不弹退出提示")

    # 15) XY.Native.onBack() 由页内面板消费并返回 handled。
    h.click("do:about")
    h.wait_sel("#brand-sheet")
    r = h.js("() => XY.Native.onBack()")
    h.expect_eq(r, "handled", "返回键由页内面板消费")
    h.wait_js(
        "() => !document.getElementById('brand-sheet') && !!document.querySelector('#screen .camp-art')"
        " && !!document.querySelector('#screen .mast-logo')",
        label="onBack 关闭面板回首页",
    )
    h.expect_eq(h.toast_now(), "", "onBack 返回不弹退出提示")

    # 16) 图片加载失败 onerror 降级为文本「一路向西」，可恢复。
    h.js("() => { const i = document.querySelector('#screen .mast-logo-img'); if (i) i.dispatchEvent(new Event('error')); }")
    h.page.wait_for_timeout(80)
    fb = h.js(
        """() => {
          const logo = document.querySelector('#screen .mast-logo');
          const h2 = document.querySelector('#screen header.mast h2');
          return {
            hasLogo: !!logo,
            isFallback: !!(logo && logo.classList.contains('is-fallback')),
            imgLeft: document.querySelectorAll('#screen .mast-logo-img').length,
            h2: h2 ? h2.textContent.trim() : '',
            before: logo ? getComputedStyle(logo, '::before').content : ''
          };
        }"""
    )
    h.expect_eq(fb["hasLogo"], True, "onerror 后 mast-logo 仍在")
    h.expect_eq(fb["isFallback"], True, "onerror 后 mast-logo 加 is-fallback")
    h.expect_eq(fb["imgLeft"], 0, "onerror 后移除 img")
    h.expect_eq(fb["h2"], "一路向西", "降级后 mast h2 文本仍为 一路向西")
    h.expect_in("一路向西", fb["before"], "is-fallback::before content 显示 一路向西")
    h.js("() => XY.UI.home()")
    h.wait_js(
        "() => { const i = document.querySelector('#screen .mast-logo-img');"
        " return !!(i && i.complete && i.naturalWidth === 384); }",
        label="onerror 降级后重新渲染恢复 LOGO",
    )

    # 17) 360×640 小屏：LOGO 36px、按钮 ≥44、.mast 保持 48。
    h.page.set_viewport_size({"width": 360, "height": 640})
    h.page.wait_for_timeout(150)
    sm = h.js(
        """() => {
          const img = document.querySelector('#screen .mast-logo-img');
          const logo = document.querySelector('#screen .mast-logo');
          const mast = document.querySelector('#screen header.mast');
          const ir = img.getBoundingClientRect();
          const lr = logo.getBoundingClientRect();
          const mr = mast.getBoundingClientRect();
          return { iw: ir.width, ih: ir.height, lw: lr.width, lh: lr.height, mh: mr.height };
        }"""
    )
    h.expect(abs(sm["iw"] - 36) <= 0.5 and abs(sm["ih"] - 36) <= 0.5, "小屏 LOGO 显示 36×36（实际 %.2f×%.2f）" % (sm["iw"], sm["ih"]))
    h.expect(abs(sm["mh"] - 48) <= 1.0, "小屏 .mast 高度 48±1（实际 %.2f）" % sm["mh"])
    h.expect(sm["lw"] >= 44 and sm["lh"] >= 44, "小屏 LOGO 按钮触区 ≥44×44（实际 %.2f×%.2f）" % (sm["lw"], sm["lh"]))
    h.page.set_viewport_size({"width": 390, "height": 844})
    h.page.wait_for_timeout(120)

    # 18) ?gx=0 图字降级：mast 与面板仍显示 LOGO 与明文。
    h.page.goto(h.base_url + "/?gx=0")
    h.wait_js(READY_JS, label="?gx=0 就绪")
    h.expect_eq(h.js("() => XY.Glyph.enabled()"), False, "?gx=0 图字降级开关")
    h.wait_sel("#screen .mast-logo")
    g = h.js(
        """() => {
          const logo = document.querySelector('#screen .mast-logo');
          const img = logo ? logo.querySelector('.mast-logo-img') : null;
          const sr = logo ? logo.querySelector('.sr-only') : null;
          const h2 = document.querySelector('#screen header.mast h2');
          return {
            hasLogo: !!logo,
            src: img ? (img.getAttribute('src') || '') : '',
            sr: sr ? sr.textContent : '',
            gx: document.querySelectorAll('#screen .gx').length,
            h2: h2 ? h2.textContent.trim() : ''
          };
        }"""
    )
    h.expect_eq(g["hasLogo"], True, "?gx=0 mast LOGO 仍在")
    h.expect_in("assets/brand/logo.webp", g["src"], "?gx=0 mast LOGO 资源")
    h.expect_eq(g["sr"], "一路向西", "?gx=0 mast .sr-only 文本")
    h.expect_eq(g["gx"], 0, "?gx=0 首页不产生 .gx")
    h.expect_eq(g["h2"], "一路向西", "?gx=0 mast h2 文本")
    h.click("do:about")
    h.wait_sel("#brand-sheet")
    plain = h.js(
        "() => ({ text: document.getElementById('screen').textContent,"
        " gx: document.querySelectorAll('#screen .gx').length, version: XY.VERSION })"
    )
    for needle in ["下载与公告", "信息保护", "收起", "更新记录"]:
        h.expect_in(needle, plain["text"], "?gx=0 面板明文 " + needle)
    h.expect_in("v%s · 单机离线可玩" % plain["version"], plain["text"], "?gx=0 面板版本行明文")
    h.expect_eq(plain["gx"], 0, "?gx=0 面板不产生 .gx")

    # 19) 回到正常路径恢复图字。
    h.page.goto(h.base_url + "/")
    h.wait_js(READY_JS, label="回到正常路径就绪")
    h.wait_sel("#screen .mast-logo")
    h.expect_eq(h.js("() => XY.Glyph.enabled()"), True, "回到正常路径图字启用")


@case("brand_recovery_no_logo", "run_continue", "续行页不显示 mast LOGO 与 do:about", timeout=9000)
def brand_recovery_no_logo(h):
    # 用等价 wait_js 等待续行页标题（不新增 wait_title 调用点）。
    h.wait_js(
        "() => { const h2 = document.querySelector('#screen header.mast h2');"
        " return !!(h2 && h2.textContent.trim() === '继续取经'); }",
        label="续行页标题",
    )
    info = h.js(
        """() => ({
          logos: document.querySelectorAll('#screen .mast-logo').length,
          abouts: document.querySelectorAll('#screen [data-do="about"]').length,
          title: document.querySelector('#screen header.mast h2').textContent.trim()
        })"""
    )
    h.expect_eq(info["logos"], 0, "续行页不应有 mast LOGO")
    h.expect_eq(info["abouts"], 0, "续行页不应有 do:about")
    h.expect_eq(info["title"], "继续取经", "续行页标题")
    keys = h.scan()
    h.expect_not_in("do:about", keys, "续行页按钮不含 do:about")
