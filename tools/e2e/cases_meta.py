"""客栈 / 活跃 / 离线 / 万象 / 寻宝 / 时装 / 图鉴 / 历练用例。"""
from .cases import (
    case, inner_text, row_text, label_of, clear_toast, has_key,
    wait_text, wait_title, btn_disabled, meta_active,
)
from .fixtures import DAY, WEEK, FIXED_MS


def _pause_quit(h, title="副本中断"):
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    h.click("do:quit", settle=0.08)
    h.wait_title(title)


def _texts(h, selector):
    return h.js(
        "(sel) => Array.from(document.querySelectorAll(sel)).map(x => (x.textContent || '').trim())",
        selector,
    )


def _result_info(h):
    return h.js(
        "() => { const els = document.querySelectorAll('#screen .dw-result'); const el = els[0];"
        " const prev = el ? el.previousElementSibling : null;"
        " return { count: els.length, prevTier: prev && prev.dataset ? prev.dataset.tier : null,"
        " prevCls: prev ? prev.className : null,"
        " role: el ? el.getAttribute('role') : null, ariaLive: el ? el.getAttribute('aria-live') : null,"
        " keep: el ? el.hasAttribute('data-gx-keep') : false }; }"
    )


def _expect_no_toast(h, label):
    h.expect_eq(h.toast_now(), "", label + "：成功不 toast")
    h.expect_eq(h.js("() => document.getElementById('toast').hidden"), True, label + "：#toast.hidden 为 true")


def _expect_result_strip(h, text, prev_tier, label):
    info = _result_info(h)
    h.expect_eq(info["count"], 1, label + "：全页唯一 .dw-result")
    h.expect_eq(info["prevTier"], str(prev_tier), label + "：结果条紧邻第 " + str(prev_tier + 1) + " 档行")
    h.expect_eq(info["prevCls"], "diff-row", label + "：结果条前一项为 .diff-row")
    h.expect_eq(info["role"], "status", label + "：role=status")
    h.expect_eq(info["ariaLive"], "polite", label + "：aria-live=polite")
    h.expect_eq(info["keep"], True, label + "：data-gx-keep")
    h.expect_eq(h.text(".dw-result"), text, label + "：行内结果文案")


def _row_raw(h, label):
    """读取 row(label, value) 右侧值原始 textContent（不依赖 innerText 对图字块的排版）。"""
    return h.js(
        "(lbl) => { const rows = Array.from(document.querySelectorAll('#screen .row'));"
        " const row = rows.find(r => { const s = r.querySelector('span'); return s && s.textContent.trim() === lbl; });"
        " const b = row && row.querySelector('b'); return b ? b.textContent.trim() : null; }",
        label,
    )


def _row_label(h, tier):
    return h.js(
        "(t) => { const b = document.querySelector('#screen .diff-row[data-tier=\"' + t + '\"] b');"
        " return b ? b.textContent.trim() : null; }",
        tier,
    )


def _row_cleared(h, tier):
    return h.js(
        "(t) => { const s = document.querySelector('#screen .diff-row[data-tier=\"' + t + '\"] small');"
        " return !!s && s.textContent.includes('已首通'); }",
        tier,
    )


def _active_seg(h):
    return h.js(
        "() => { const b = document.querySelector('#screen .tier-seg button.seg.on');"
        " return b ? { key: 'do:' + b.getAttribute('data-do'), pressed: b.getAttribute('aria-pressed') } : null; }"
    )


def _tiers(h):
    return h.js(
        "() => Array.from(document.querySelectorAll('#screen .diff-row')).map(r => Number(r.dataset.tier))"
    )


def _fold_states(h):
    return h.js("() => Array.from(document.querySelectorAll('#screen details.fold')).map(d => !!d.open)")


def _panel_scroll_top(h):
    return h.js("() => { const p = document.querySelector('#screen .panel'); return p ? p.scrollTop : -1; }")


def _set_fold(h, index, is_open):
    h.js(
        "(arg) => { const d = document.querySelectorAll('#screen details.fold')[arg.i]; if (d) d.open = arg.v; }",
        {"i": index, "v": is_open},
    )


def _do_key(key):
    return key[3:] if key.startswith("do:") else key


def _scroll_target_visible(h, key, prefer=40):
    """把 .panel 滚到目标按钮完整可见且 scrollTop 取 prefer（不足则对齐到底），返回实际 scrollTop。"""
    return h.js(
        """(arg) => {
          const panel = document.querySelector('#screen .panel');
          const btn = document.querySelector('#screen [data-do="' + arg.doKey + '"]');
          if (!panel || !btn) return -1;
          panel.scrollTop = 0;
          const pr = panel.getBoundingClientRect();
          const br = btn.getBoundingClientRect();
          const margin = 8;
          const relTop = br.top - pr.top;
          const relBottom = br.bottom - pr.top;
          let top;
          if (relBottom + margin <= pr.height) top = Math.min(arg.prefer, Math.max(0, relTop - margin));
          else top = relBottom - pr.height + margin;
          panel.scrollTop = Math.max(0, Math.round(top));
          return panel.scrollTop;
        }""",
        {"doKey": _do_key(key), "prefer": prefer},
    )


def _target_fully_visible(h, key, label=""):
    res = h.js(
        """(arg) => {
          const panel = document.querySelector('#screen .panel');
          const btn = document.querySelector('#screen [data-do="' + arg.doKey + '"]');
          if (!panel || !btn) return { ok: false, why: 'missing' };
          const pr = panel.getBoundingClientRect();
          const br = btn.getBoundingClientRect();
          const ok = br.width > 0 && br.height > 0
            && br.top >= pr.top - 0.5 && br.bottom <= pr.bottom + 0.5
            && br.left >= 0 && br.right <= window.innerWidth + 0.5
            && br.top >= -0.5 && br.bottom <= window.innerHeight + 0.5;
          return { ok, why: ok ? '' : 'out of panel/viewport',
            br: { top: br.top, bottom: br.bottom, left: br.left, right: br.right },
            pr: { top: pr.top, bottom: pr.bottom, height: pr.height },
            vw: window.innerWidth, vh: window.innerHeight };
        }""",
        {"doKey": _do_key(key)},
    )
    h.expect(res["ok"], (label or key) + " 应完整位于可见区域: %r" % res)


def _strip_layout_check(h):
    """滚到底让 .dw-result 可见后，检查无按钮遮挡、无文档横向溢出、结果条自身不溢出。"""
    return h.js(
        """() => {
          const panel = document.querySelector('#screen .panel');
          const strip = document.querySelector('#screen .dw-result');
          if (!panel || !strip) return { ok: false, hits: ['missing'], inPanel: false, docOverflow: 0, stripOverflow: 0 };
          panel.scrollTop = panel.scrollHeight - panel.clientHeight;
          const sr = strip.getBoundingClientRect();
          const pr = panel.getBoundingClientRect();
          const hits = [];
          for (const b of document.querySelectorAll('#screen button')) {
            const r = b.getBoundingClientRect();
            if (!(r.width > 0 && r.height > 0)) continue;
            const ox = Math.min(sr.right, r.right) - Math.max(sr.left, r.left);
            const oy = Math.min(sr.bottom, r.bottom) - Math.max(sr.top, r.top);
            if (ox > 0.5 && oy > 0.5) hits.push(b.getAttribute('data-do') || 'btn');
          }
          return {
            ok: hits.length === 0, hits,
            inPanel: sr.top >= pr.top - 0.5 && sr.bottom <= pr.bottom + 0.5,
            docOverflow: document.documentElement.scrollWidth - window.innerWidth,
            stripOverflow: strip.scrollWidth - strip.clientWidth,
          };
        }"""
    )


def _dungeon_fail_page(h, name, idx):
    h.wait_title("副本中断")
    h.expect_eq(h.text(".center h2"), "%s · 第%d档 · Lv.%d" % (name, idx + 1, (idx + 1) * 10), "副本中断标题")
    h.expect_eq(h.text(".center p"), "挑战失败，次数未扣除。", "副本失败说明")
    card = h.text("#screen .card")
    h.expect_in("无惩罚重来", card, "无惩罚提示")
    h.expect_in("副本只在通关时消耗次数。可重新挑战，或返回历练页换一档。", card, "无惩罚说明")
    h.expect_eq(label_of(h, "do:back"), "返回历练", "副本中断返回按钮")
    h.expect_eq(label_of(h, "do:retry"), "重新挑战", "副本中断重新挑战按钮")


@case("inn_rich_sign_offline", "rich", "客栈 NPC 入口、签到、离线收益与各玩法页跳转")
def inn_rich_sign_offline(h):
    h.wait_title("一路向西")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    subs = _texts(h, ".npc-grid .npc small")
    h.expect_eq(
        subs,
        ["签到 · 日常周常", "离线收益", "十二档 · 每十级一档", "乾坤袋 · 寻宝", "风华值 170", "图鉴 27/81"],
        "客栈 NPC 副标题",
    )
    h.expect_eq(h.js("() => Array.from(document.querySelectorAll('.npc-grid .npc')).every(b => !b.disabled)"), True, "客栈 NPC 均已解锁")

    h.click("do:sign", settle=0.1)
    h.wait_title("签到")
    strip = h.text(".meta-strip")
    h.expect_in("签到进度 1/7", strip, "签到进度")
    h.expect_in("今日可签到", strip, "签到状态")
    h.expect_eq(label_of(h, "do:signNow"), "今日签到", "签到按钮")
    h.click("do:signNow", settle=0.1)
    h.expect_toast("签到成功 · 银两 +1500、经验 +100")
    strip = h.text(".meta-strip")
    h.expect_in("签到进度 2/7", strip, "签到后进度")
    h.expect_in("今日已签到", strip, "签到后状态")
    h.expect_eq(label_of(h, "do:signNow"), "今日已签", "签到后按钮文案")
    s = h.state()
    h.expect_eq(s["silver"], 51500, "签到银两")
    h.expect_eq(s["level"], 15, "签到等级")
    h.expect_eq(s["exp"], 100, "签到经验")
    h.expect_eq(s["meta"]["sign"]["day"], 2, "签到进度日")
    h.expect_eq(s["meta"]["sign"]["last"], DAY, "签到日期")
    clear_toast(h)
    h.click_disabled("do:signNow", check_state=True)
    h.click("do:back", settle=0.1)
    h.wait_title("客栈")

    h.click("do:offline", settle=0.1)
    h.wait_title("离线收益")
    h.expect_eq(inner_text(h, ".center h2"), "8.0 / 8h", "离线时长标题")
    h.expect_eq(inner_text(h, ".center p"), "上限 8h", "离线收益说明")
    h.expect_eq(row_text(h, "离线时长"), "9.0 小时", "离线时长")
    h.expect_eq(row_text(h, "预计银两"), "+4600", "预计银两")
    h.expect_eq(row_text(h, "满 8 小时赠礼"), "香火 ×1（可领取）", "满 8 小时赠礼")
    h.expect_eq(row_text(h, "当前上限"), "8 小时", "当前上限")
    h.expect_eq(label_of(h, "do:claim"), "领取离线收益", "离线领取按钮")
    h.click("do:claim", settle=0.1)
    h.expect_toast("领取成功 · 银两 +4600、香火 +1")
    s = h.state()
    h.expect_eq(s["silver"], 56100, "离线领取银两")
    h.expect_eq(s["incense"], 6, "离线领取香火")
    h.expect_eq(s["meta"]["offline"]["at"], FIXED_MS, "离线时间重置")
    h.expect_eq(s["meta"]["activity"]["pts"], 70, "离线活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["offline"], 1, "离线活跃计数")
    h.expect_eq(s["meta"]["week"]["tasks"]["offline3"], 1, "离线周常计数")
    h.expect_eq(label_of(h, "do:claim"), "尚在累积", "离线领取后文案")
    clear_toast(h)
    h.click_disabled("do:claim", check_state=True)
    h.click("do:back", settle=0.1)
    h.wait_title("客栈")

    h.click("do:goDungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(meta_active(h), "tab:dungeon", "历练页签高亮")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")
    s = h.state()
    h.expect_eq(s["silver"], 56100, "跳转后银两")
    h.expect_eq(s["incense"], 6, "跳转后香火")
    h.expect_eq(s["stage"], 28, "跳转后关卡")


@case("activity_week", "rich_week", "日常宝箱、周常任务、周宝箱逐一领取与无奖励时一键领取禁用")
def activity_week(h):
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:sign", settle=0.1)
    h.wait_title("签到")
    h.click("do:activity", settle=0.1)
    h.wait_title("活跃")
    strip = h.text(".meta-strip")
    h.expect_in("今日活跃 100/100", strip, "今日活跃")
    h.expect_in("本周活跃 300/300", strip, "本周活跃")

    h.click("do:chest-30", settle=0.08)
    h.expect_toast("已领取：银两 +800、强化符 10% ×1、经验 +100")
    s = h.state()
    h.expect_eq(s["silver"], 50800, "30 宝箱银两")
    h.expect_eq(s["charms"]["10"], 1, "30 宝箱强化符")
    h.expect_eq(s["level"], 15, "30 宝箱等级")
    h.expect_eq(s["exp"], 100, "30 宝箱经验")

    h.click("do:chest-60", settle=0.08)
    h.expect_toast("已领取：功德 +60、强化符 20% ×1、经验 +200")
    s = h.state()
    h.expect_eq(s["meta"]["merit"], 560, "60 宝箱功德")
    h.expect_eq(s["charms"]["20"], 1, "60 宝箱强化符")
    h.expect_eq(s["level"], 15, "60 宝箱等级")
    h.expect_eq(s["exp"], 300, "60 宝箱经验")

    h.click("do:chest-100", settle=0.08)
    h.expect_toast("已领取：银两 +1500、功德 +80、寻宝令 +1、经验 +300 · 升至 Lv.16")
    s = h.state()
    h.expect_eq(s["silver"], 52300, "100 宝箱银两")
    h.expect_eq(s["meta"]["merit"], 640, "100 宝箱功德")
    h.expect_eq(s["meta"]["tickets"], 16, "100 宝箱寻宝令")
    h.expect_eq(s["level"], 16, "100 宝箱等级")
    h.expect_eq(s["exp"], 271, "100 宝箱经验")

    h.click("do:weekChest", settle=0.08)
    h.expect_toast("已领取：灵蕴 +30、限定寻宝券 +1、经验 +300 · 升至 Lv.17")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 430, "周宝箱灵蕴")
    h.expect_eq(s["meta"]["limitedTickets"], 3, "周宝箱限定券")
    h.expect_eq(s["level"], 17, "周宝箱等级")
    h.expect_eq(s["exp"], 217, "周宝箱经验")

    h.click("do:task-clear15", settle=0.08)
    h.expect_toast("周活跃 +60：灵蕴 +10、经验 +100")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 440, "主线任务灵蕴")
    h.expect_eq(s["level"], 17, "主线任务等级")
    h.expect_eq(s["exp"], 317, "主线任务经验")

    h.click("do:task-dungeon6", settle=0.08)
    h.expect_toast("周活跃 +60：银两 +500、灵蕴 +10、经验 +100 · 升至 Lv.18")
    s = h.state()
    h.expect_eq(s["silver"], 52800, "副本任务银两")
    h.expect_eq(s["meta"]["essence"], 450, "副本任务灵蕴")
    h.expect_eq(s["level"], 18, "副本任务等级")
    h.expect_eq(s["exp"], 37, "副本任务经验")

    h.click("do:task-gacha10", settle=0.08)
    h.expect_toast("周活跃 +60：灵蕴 +10、经验 +100")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 460, "寻宝任务灵蕴")
    h.expect_eq(s["exp"], 137, "寻宝任务经验")

    h.click("do:task-enhance20", settle=0.08)
    h.expect_toast("周活跃 +60：灵蕴 +10、经验 +100")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 470, "强化任务灵蕴")
    h.expect_eq(s["exp"], 237, "强化任务经验")

    h.click("do:task-offline3", settle=0.08)
    h.expect_toast("周活跃 +60：功德 +50、灵蕴 +10、经验 +100")
    s = h.state()
    h.expect_eq(s["meta"]["merit"], 690, "离线任务功德")
    h.expect_eq(s["meta"]["essence"], 480, "离线任务灵蕴")
    h.expect_eq(s["exp"], 337, "离线任务经验")
    h.expect_eq(s["meta"]["activity"]["claimed"], [30, 60, 100], "日常宝箱领取记录")
    h.expect_eq(
        sorted(s["meta"]["week"]["claimed"]),
        sorted(["chest", "clear15", "dungeon6", "gacha10", "enhance20", "offline3"]),
        "周常领取记录",
    )

    h.expect_eq(btn_disabled(h, "do:claimAll"), True, "空态一键领取禁用")
    clear_toast(h)
    h.click_disabled("do:claimAll", check_state=True)
    h.expect_eq(h.toast_now(), "", "空态禁用点击不弹 toast")
    for key in ("do:chest-30", "do:weekChest", "do:task-clear15"):
        h.click_disabled(key, check_state=True)

    h.click("do:back", settle=0.1)
    h.wait_title("签到")
    h.click("do:back", settle=0.1)
    h.wait_title("客栈")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("activity_claimall_disabled", "rich_week", "一键领取：可领时启用、领取后禁用、禁用点击无 toast 无状态变化", timeout=20000)
def activity_claimall_disabled(h):
    h.wait_title("一路向西")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:sign", settle=0.1)
    h.wait_title("签到")
    h.click("do:activity", settle=0.1)
    h.wait_title("活跃")
    h.expect_eq(btn_disabled(h, "do:claimAll"), False, "可领态一键领取启用")

    h.click("do:claimAll", settle=0.1)
    h.expect_toast_contains("已领取 9 项：")
    s = h.state()
    m = s["meta"]
    h.expect_eq(m["activity"]["claimed"], [30, 60, 100], "日常宝箱领取记录")
    h.expect_eq(
        sorted(m["week"]["claimed"]),
        sorted(["chest", "clear15", "dungeon6", "gacha10", "enhance20", "offline3"]),
        "周常领取记录",
    )

    h.expect_eq(btn_disabled(h, "do:claimAll"), True, "领取后一键领取禁用")
    clear_toast(h)
    h.click_disabled("do:claimAll", check_state=True)
    h.expect_eq(h.toast_now(), "", "禁用点击不弹 toast")
    h.expect_eq(h.js("() => document.getElementById('toast').hidden"), True, "禁用点击 #toast.hidden")

    h.click("do:back", settle=0.1)
    h.wait_title("签到")
    h.click("do:back", settle=0.1)
    h.wait_title("客栈")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("meta_keep_scroll_fold", "rich", "元页同视图重绘保滚动与折叠；离开再回恢复默认", timeout=20000)
def meta_keep_scroll_fold(h):
    h.wait_title("一路向西")
    h.page.set_viewport_size({"width": 390, "height": 640})

    # 1. 活跃：折叠状态保持 + 领取任务后保持滚动
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:sign", settle=0.1)
    h.wait_title("签到")
    h.click("do:activity", settle=0.1)
    h.wait_title("活跃")
    h.expect_eq(_fold_states(h), [True], "活跃来源默认展开")
    _set_fold(h, 0, False)
    h.click("do:task-clear15", settle=0.08)
    h.expect_toast_contains("周活跃 +60")
    h.expect_eq(_fold_states(h), [False], "同视图重绘保持折叠关闭")
    h.expect("clear15" in h.state()["meta"]["week"]["claimed"], "clear15 领取入账")

    _set_fold(h, 0, True)
    before = _scroll_target_visible(h, "do:task-enhance20")
    h.expect(before > 0, "活跃页滚动定位 enhance20: %r" % before)
    _target_fully_visible(h, "do:task-enhance20")
    h.click("do:task-enhance20", settle=0.08)
    h.expect_toast_contains("周活跃 +60")
    h.expect_eq(_fold_states(h), [True], "同视图重绘保持折叠展开")
    after = _panel_scroll_top(h)
    h.expect(abs(after - before) <= 2, "活跃页同视图重绘保滚动: before=%r after=%r" % (before, after))
    h.expect("enhance20" in h.state()["meta"]["week"]["claimed"], "enhance20 领取入账")

    _set_fold(h, 0, False)
    h.click("do:back", settle=0.1)
    h.wait_title("签到")
    h.click("do:activity", settle=0.1)
    h.wait_title("活跃")
    h.expect_eq(_fold_states(h), [True], "离开再回活跃来源恢复默认展开")
    h.expect_eq(_panel_scroll_top(h), 0, "离开再回活跃页滚动归零")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")

    # 2. 寻宝：4 处折叠 + 抽卡后保持
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen details.fold').length"), 4, "寻宝页 4 处折叠")
    h.expect_eq(_fold_states(h), [False, False, False, False], "寻宝折叠默认闭合")
    h.expect_eq(h.expand_details(), 4, "展开寻宝 4 处折叠")
    h.expect_eq(_fold_states(h), [True, True, True, True], "寻宝折叠已展开")
    h.set_gacha_rng(0)
    before = _scroll_target_visible(h, "do:pullT1")
    h.expect(before > 0, "寻宝页滚动定位 pullT1: %r" % before)
    _target_fully_visible(h, "do:pullT1")
    h.click("do:pullT1", settle=0.1)
    h.expect_toast_contains("寻宝完成")
    h.expect_eq(_fold_states(h), [True, True, True, True], "寻宝同视图重绘保持折叠")
    h.expect_eq(h.expand_details(), 0, "寻宝重绘后折叠均已展开")
    after = _panel_scroll_top(h)
    h.expect(abs(after - before) <= 2, "寻宝同视图重绘保滚动: before=%r after=%r" % (before, after))
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    h.expect_eq(_fold_states(h), [False, False, False, False], "离开再回寻宝折叠恢复默认")
    h.expect_eq(_panel_scroll_top(h), 0, "离开再回寻宝滚动归零")

    # 3. 图鉴：减字 P2（ca8559b）已由 9 卷 fold 改为 9×9 点阵（details.fold 为 0），仅剩滚动保持可测
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    h.expect_eq(_fold_states(h), [], "图鉴页无 details.fold（减字 P2 后为点阵）")
    before = _scroll_target_visible(h, "do:codex-10")
    h.expect(before > 0, "图鉴页滚动定位 codex-10: %r" % before)
    _target_fully_visible(h, "do:codex-10")
    # 前置活跃任务 clear15/enhance20 各给经验 +100（exp=200）；图鉴 +200 → 400 触发升至 Lv.16（Lv15 需求 329，余 71）
    h.click("do:codex-10", settle=0.08)
    h.expect_toast("里程碑奖励：银两 +2000、经验 +200 · 升至 Lv.16")
    s = h.state()
    h.expect_eq(s["silver"], 52000, "图鉴 10 里程碑银两")
    h.expect_eq(s["level"], 16, "图鉴 10 里程碑等级（含前置任务经验 +200）")
    h.expect_eq(s["exp"], 71, "图鉴 10 里程碑经验（400 - Lv15 需求 329）")
    after = _panel_scroll_top(h)
    h.expect(abs(after - before) <= 2, "图鉴同视图重绘保滚动: before=%r after=%r" % (before, after))
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    h.expect_eq(_panel_scroll_top(h), 0, "离开再回图鉴滚动归零")

    # 4. 时装：穿戴后保持滚动，离开再回归零
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    h.expect_eq(btn_disabled(h, "do:wear-tang_jinlan"), False, "锦襕袈裟可穿")
    before = _scroll_target_visible(h, "do:wear-tang_jinlan")
    h.expect(before > 0, "时装页滚动定位 tang_jinlan: %r" % before)
    _target_fully_visible(h, "do:wear-tang_jinlan")
    h.click("do:wear-tang_jinlan", settle=0.08)
    h.expect_toast("已换上 · 锦襕袈裟")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["tang"], "", "唐僧回退默认款")
    after = _panel_scroll_top(h)
    h.expect(abs(after - before) <= 2, "时装同视图重绘保滚动: before=%r after=%r" % (before, after))
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    h.expect_eq(_panel_scroll_top(h), 0, "离开再回时装滚动归零")

    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("world_rich", "rich", "万象卡片状态与寻宝、时装、图鉴页入口")
def world_rich(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.expect_eq(
        _texts(h, ".world-card small"),
        ["寻宝令 15 · 保底 60 抽", "已藏 4 套 · 风华 170", "已入册 27/81", "主题套 9 卷"],
        "万象卡片状态",
    )
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    strip = h.text(".meta-strip")
    for needle in ("寻宝令 15", "银两 50000", "保底 60 抽"):
        h.expect_in(needle, strip, "寻宝页状态")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    strip = h.text(".meta-strip")
    h.expect_in("风华值 170", strip, "时装风华值")
    h.expect_in("已收集 4/10", strip, "时装收集度")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    strip = h.text(".meta-strip")
    h.expect_in("已入册 27/81", strip, "图鉴入册")
    h.expect_in("已见妖王 27", strip, "图鉴已见")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


def _market_cards(h):
    prefix = 'do:mh-view-'
    return sorted(key[len(prefix):] for key in h.scan() if key.startswith(prefix))


def _market_view(h, key):
    nav = h.js('() => XY.UI.navInfo()')
    h.expect_eq(nav['depth'], 0, '商城保留主页面壳')
    h.expect(not has_key(h, 'do:' + key), '查看前不可直接交易')
    h.click('do:mh-view-' + key, settle=0)
    h.wait_sel('.mh-sheet .mh-actions')
    h.expect_eq(h.js('() => XY.UI.navInfo()'), nav, '详情不增加页面层级')


def _market_close(h):
    h.click('do:mh-close', settle=0)
    h.expect_eq(h.text('.mh-sheet'), None, '关闭后回到货架')


@case("market_ingots", "ingots", "仙丹阁联网、购买、计时使用、共享限购与同页返回")
def market_ingots(h):
    h.allow_console(r"status of 503")
    h.wait_title("一路向西")
    h.click("do:tab:inn")
    h.click("do:goMarket")
    h.wait_title("商城")
    h.expect_eq(label_of(h, 'do:back'), '返回', '商城页头返回按钮文案')
    h.expect(h.js("() => { const b = document.querySelector('.mast-lead button[data-do=\"back\"]'); const m = document.querySelector('.mast'); if (!b || !m) return false; const r = b.getBoundingClientRect(), mr = m.getBoundingClientRect(); return r.left - mr.left < 30 && r.top - mr.top < 30 && r.width >= 40 && r.height >= 40; }"), '商城返回按钮位于页头左上角')
    h.click('do:mh-tab-ingot')
    h.click('do:ingotLoad')
    h.expect_toast('钱包暂不可用')
    h.mock.wallet_error = None
    h.click('do:ingotLoad')
    h.wait_sel('[data-do="mh-view-ingotBuy-peach"]')
    _market_view(h, 'ingotBuy-silver')
    h.click_disabled('do:ingotUse-silver')
    h.click('do:mh-close')
    h.expect_eq(h.mock.requests('POST', '/save/ingots'), [], '取消不发起交易')
    _market_view(h, 'ingotBuy-peach')
    h.mock.wallet_error = '交易暂不可用'
    h.click('do:ingotBuy-peach')
    h.expect_toast('交易暂不可用')
    h.mock.wallet_error = None
    h.expect_eq(h.mock.wallet['balance'], 1900, '交易失败不扣款')
    _market_close(h)
    before = h.state()
    h.click('do:mh-tab-silver')
    _market_view(h, 'buy-silver5')
    h.click('do:buy-silver5')
    _market_close(h)
    h.click('do:mh-tab-ingot')
    balance = 1900
    for item, price in [('peach', 50), ('revive', 200), ('attack', 150), ('guard', 150),
                        ('xp', 300), ('silver', 300), ('ticket', 300), ('silver5', 150), ('silver10', 300)]:
        key = 'ingotBuy-' + item
        _market_view(h, key)
        if item == 'peach':
            # 暂留首笔请求，真实再点一次，确保在途期间不能重发。
            pending = []
            h.page.route('**/save/ingots', lambda route: pending.append(route), times=1)
            with h.page.expect_request('**/save/ingots'):
                h.click('do:' + key)
            h.click_disabled('do:' + key)
            pending[0].continue_()
        else:
            h.click('do:' + key)
        balance -= price
        h.wait_js('() => XY.Cloud.ingots().balance === ' + str(balance), label='云钱包刷新')
        h.expect_eq(h.mock.wallet['balance'], balance, item + ' 扣款')
        h.expect_in('金元宝 ' + str(balance), inner_text(h, '.mh-wallet'), '钱包余额刷新')
        if item in ('xp', 'silver'):
            h.click('do:ingotUse-' + item)
            h.expect(h.js('id => XY.Cloud.boost(id)', item), '双倍已生效')
            h.click_disabled('do:ingotUse-' + item)
        elif item in ('ticket', 'silver5', 'silver10'):
            h.expect_eq(label_of(h, 'do:' + key), '售罄', '共享限购已耗尽')
            h.click_disabled('do:' + key)
            _market_close(h)
            h.click('do:mh-tab-merit' if item == 'ticket' else 'do:mh-tab-silver')
            _market_view(h, 'buy-' + item)
            h.click_disabled('do:buy-' + item)
            _market_close(h)
            h.click('do:mh-tab-ingot')
        else:
            h.expect_eq(h.mock.wallet['items'][item], 1, item + ' 库存')
        if item not in ('ticket', 'silver5', 'silver10'):
            _market_close(h)
        h.expect_eq(meta_active(h), 'tab:inn', '交易保留客栈底栏')
        h.wait_title('商城')
    _market_view(h, 'ingotBuy-peach')
    h.expect_eq(label_of(h, 'do:ingotBuy-peach'), '金元宝不足', '余额耗尽后无法购买')
    h.click_disabled('do:ingotBuy-peach')
    h.click('do:mh-close')
    h.expect_eq(len(h.mock.requests('POST', '/save/ingots')), 12, '失败一次、购买九次、使用两次，无重复提交')
    after = h.state()
    h.expect_eq(after['meta']['tickets'], before['meta']['tickets'] + 1, '寻宝令直接到账')
    for rate, delta in [('5', 2), ('10', 1)]:
        h.expect_eq(after['charms'][rate], before['charms'][rate] + delta, '强化符共享限购')
    h.expect(h.js('() => XY.UI.back()'), '仙市返回')
    h.wait_title('客栈')


@case('market_rich', 'rich', '客栈商城分类、取消、银两与功德交易')
def market_rich(h):
    h.wait_title('一路向西')
    h.click('do:tab:inn')
    h.click('do:goMarket')
    h.wait_title('商城')
    h.wait_sel('.mh .mh-banner')
    h.expect_eq(h.attr('[data-do="mh-tab-all"]', 'aria-pressed'), 'true', '默认精选')
    h.expect_eq(len(_market_cards(h)), 17, '游客精选为 17 件不同商品')
    h.expect_eq(h.js('() => XY.Music.status().desired'), 'market', '商城独立配乐')
    _market_view(h, 'redeem-wukong_bimawen')
    h.wait_sel('.mh-preview')
    h.click('do:mh-close')
    h.expect(not has_key(h, 'do:mh-tab-ingot') and not has_key(h, 'do:ingotLoad'), '游客不可见金元宝入口')
    h.expect('金元宝' not in inner_text(h, '.mh-wallet'), '游客钱包无金元宝')
    h.click('do:mh-tab-silver')
    h.expect_eq(_market_cards(h), ['buy-silver10', 'buy-silver5'], '银两货架')
    h.expect_eq(h.js('() => XY.Music.status().cue'), 'silver', '切银两分类短句')
    before = h.state()
    _market_view(h, 'buy-silver5')
    h.expect_eq(h.js('() => XY.Music.status().ducked'), True, '详情压低背景曲')
    h.click('do:mh-close')
    h.expect_eq(h.js('() => XY.Music.status().ducked'), False, '关闭详情恢复音量')
    h.expect_eq(h.state(), before, '取消购买不扣费、不发货、不占限额')
    for rate in (5, 10):
        key = f'buy-silver{rate}'
        price = h.js('id => XY.Gacha.offers(XY.State.get()).find(x => x.id === id).price', f'silver{rate}')
        _market_view(h, key)
        h.click('do:' + key)
        after = h.state()
        h.expect_eq(h.js('() => XY.Music.status().cue'), 'buy', '成功交易短句')
        h.expect_eq(after['charms'][str(rate)], before['charms'][str(rate)] + 1, '强化符到账')
        h.expect_eq(after['silver'], before['silver'] - price, '按进度扣银两')
        before = after
        _market_close(h)
    h.click('do:mh-tab-merit')
    for item in ('charm5', 'charm10', 'charm20', 'silverBag', 'ticket'):
        key = 'buy-' + item
        _market_view(h, key)
        h.click('do:' + key)
        h.expect_toast_contains('兑换成功')
        _market_close(h)
    after = h.state()
    h.expect_eq(after['meta']['merit'], 0, '五件功德商品扣款')
    h.expect_eq(after['meta']['tickets'], before['meta']['tickets'] + 1, '寻宝令到账')
    h.expect_eq(after['silver'], before['silver'] + 5000, '银两袋到账')
    for rate in ('5', '10', '20'):
        h.expect_eq(after['charms'][rate], before['charms'][rate] + 1, '功德强化符到账')
    h.click('do:mh-tab-all')
    h.wait_sel('.mh-banner')
    h.click('do:back', settle=0.1)
    h.wait_title('客栈')


@case('market_preview', 'market_mixed', '首页商城余额不足、筛选、已拥有、预览不写档与逐层返回')
def market_preview(h):
    h.wait_title('一路向西')
    h.click('do:goMarket')
    h.wait_title('商城')
    before = h.state()
    stored = h.js("() => localStorage.getItem('xy_demo_v2:guest')")
    for tab, key in [('silver', 'buy-silver5'), ('merit', 'buy-ticket')]:
        h.click('do:mh-tab-' + tab)
        _market_view(h, key)
        h.click_disabled('do:' + key)
        h.click('do:mh-close')
    h.click('do:mh-filter')
    h.expect_eq(_market_cards(h), [], '功德不足时无可购商品')
    h.expect_in('暂无可购商品', inner_text(h, '.mh'), '空货架提示')
    h.click('do:mh-filter')
    h.click('do:mh-tab-essence')
    cards = _market_cards(h)
    h.expect_eq(len(cards), 10, '外观货架含全部已拥有与未拥有外观')
    h.click('do:mh-filter')
    h.expect_eq(_market_cards(h), ['redeem-wukong_bimawen'], '只保留未拥有且买得起的外观')
    h.click('do:mh-filter')
    h.expect_eq(_market_cards(h), cards, '取消筛选恢复全货架')
    owned = before['meta']['wardrobe']['owned']
    for key in cards:
        _market_view(h, key)
        h.wait_sel('.mh-sheet .mh-preview img')
        h.expect_in('收藏预览' if key.startswith(('redeem-pet_', 'redeem-mount_')) else '试穿预览',
                    inner_text(h, '.mh-preview'), '外观预览类型')
        if key[len('redeem-'):] in owned:
            h.expect_in('已拥有', inner_text(h, '.mh-sheet'), '已拥有不可重复购买')
            h.click_disabled('do:' + key)
        elif key != 'redeem-wukong_bimawen':
            h.click_disabled('do:' + key)
        h.click('do:mh-close')
    h.expect_eq(h.state(), before, '查看、预览和取消不改变进度或穿戴')
    h.expect_eq(h.js("() => localStorage.getItem('xy_demo_v2:guest')"), stored, '预览不改本机存档')
    _market_view(h, 'redeem-wukong_bimawen')
    h.click('do:redeem-wukong_bimawen')
    h.expect_toast('已兑换 · 弼马温')
    meta = h.state()['meta']
    h.expect_eq(meta['essence'], 100, '仅确认时扣灵蕴')
    h.expect_eq(meta['wardrobe']['owned'].count('wukong_bimawen'), 1, '仅解锁一次')
    _market_close(h)
    _market_view(h, 'redeem-wukong_bimawen')
    h.click('do:back', settle=0.1)
    h.expect_eq(h.text('.mh-sheet'), None, '页头返回先关闭详情')
    h.expect_eq(_market_cards(h), cards, '仍在外观货架')
    h.expect_eq(meta_active(h), 'tab:home', '保留西行底栏')
    h.click('do:back', settle=0.1)
    h.wait_title('一路向西')


@case("gacha_rich", "rich", "寻宝单抽/十连、保底进度、灵蕴兑换与功德商店", timeout=20000)
def gacha_rich(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    h.set_gacha_rng(0)

    h.click("do:pullT1", settle=0.1)
    h.expect_toast("寻宝完成 1 抽 · 最高凡品")
    h.expect_eq(h.text(".gacha-result h3"), "本次寻宝 · 消耗寻宝令 1", "单抽消耗")
    h.expect_in("神品保底进度：59/60 抽", h.text(".gacha-result p"), "单抽保底")
    s = h.state()
    m = s["meta"]
    h.expect_eq(m["tickets"], 14, "单抽寻宝令")
    h.expect_eq(s["charms"]["5"], 3, "单抽强化符")
    h.expect_eq(m["gacha"]["normalPulls"], 1, "单抽累计抽数")
    h.expect_eq(m["gacha"]["normalPity"], 1, "单抽保底计数")
    h.expect_eq(len(m["gacha"]["history"]), 1, "单抽记录")
    h.expect_eq(m["activity"]["pts"], 75, "单抽活跃度")
    h.expect_eq(m["activity"]["counts"]["gacha"], 1, "单抽活跃计数")
    h.expect_eq(m["week"]["tasks"]["gacha10"], 3, "单抽周常计数")

    pulls = "() => XY.Music.log().filter(e => e.ev === 'cue' && e.value.startsWith('gacha')).map(e => e.value)"
    previous = h.js(pulls)
    h.click("do:pullT10", settle=0.1)
    h.expect_eq(h.js(pulls), previous + ['gacha3'], '十连仅增加一次最高品阶乐句')
    h.expect_toast("寻宝完成 10 抽 · 最高灵品")
    h.expect_eq(h.js("() => XY.Music.status().cue"), "gacha3", "十连仅奏最高灵品")
    h.click("do:skipPull")
    h.expect_eq(h.js("() => XY.Music.status().cue"), None, "跳过寻宝乐句")
    h.expect_eq(h.text(".gacha-result h3"), "本次寻宝 · 消耗寻宝令 9", "十连消耗")
    h.expect_in("神品保底进度：49/60 抽", h.text(".gacha-result p"), "十连保底")
    s = h.state()
    m = s["meta"]
    h.expect_eq(m["tickets"], 5, "十连寻宝令")
    h.expect_eq(s["charms"]["5"], 12, "十连强化符")
    h.expect_eq(m["essence"], 410, "十连灵蕴")
    h.expect_eq(m["gacha"]["normalPulls"], 11, "十连累计抽数")
    h.expect_eq(m["gacha"]["normalPity"], 11, "十连保底计数")
    h.expect_eq(len(m["gacha"]["history"]), 11, "十连记录")
    h.expect_eq(m["activity"]["pts"], 100, "十连活跃度")
    h.expect_eq(m["activity"]["counts"]["gacha"], 5, "十连活跃计数")
    h.expect_eq(m["week"]["tasks"]["gacha10"], 10, "十连周常计数")

    h.click("do:pullS1", settle=0.1)
    h.expect_toast("寻宝完成 1 抽 · 最高凡品")
    h.expect_eq(h.text(".gacha-result h3"), "本次寻宝 · 消耗银两 1500", "银两单抽消耗")
    h.expect_in("神品保底进度：48/60 抽", h.text(".gacha-result p"), "银两单抽保底")
    s = h.state()
    m = s["meta"]
    h.expect_eq(s["silver"], 48500, "银两单抽后银两")
    h.expect_eq(s["charms"]["5"], 13, "银两单抽强化符")
    h.expect_eq(m["gacha"]["normalPulls"], 12, "银两单抽累计抽数")
    h.expect_eq(m["gacha"]["normalPity"], 12, "银两单抽保底计数")
    h.expect_eq(len(m["gacha"]["history"]), 12, "银两单抽记录")

    h.click("do:pullS10", settle=0.1)
    h.expect_toast("寻宝完成 10 抽 · 最高灵品")
    h.expect_eq(h.text(".gacha-result h3"), "本次寻宝 · 消耗银两 13500", "银两十连消耗")
    h.expect_in("神品保底进度：38/60 抽", h.text(".gacha-result p"), "银两十连保底")
    s = h.state()
    m = s["meta"]
    h.expect_eq(s["silver"], 35000, "银两十连后银两")
    h.expect_eq(s["charms"]["5"], 22, "银两十连强化符")
    h.expect_eq(m["essence"], 420, "银两十连灵蕴")
    h.expect_eq(m["gacha"]["normalPulls"], 22, "银两十连累计抽数")
    h.expect_eq(m["gacha"]["normalPity"], 22, "银两十连保底计数")
    h.expect_eq(len(m["gacha"]["history"]), 22, "银两十连记录")

    h.expand_details()
    redeem_expected = [
        ("do:redeem-tang_jinchan", "灵蕴 500", True),
        ("do:redeem-wukong_bimawen", "灵蕴 300", False),
        ("do:redeem-bajie_jingtan", "灵蕴 500", True),
        ("do:redeem-sha_jinshen", "灵蕴 500", True),
        ("do:redeem-mount_zhaoye", "灵蕴 600", True),
        ("do:redeem-pet_lianhua", "灵蕴 600", True),
    ]
    for key, label, disabled in redeem_expected:
        h.expect_eq(label_of(h, key), label, key + " 文案")
        h.expect_eq(btn_disabled(h, key), disabled, key + " 禁用状态")
    for owned_id in ("tang_changan", "wukong_dasheng", "bajie_gaolaozhuang", "sha_liusha"):
        h.expect(not has_key(h, "do:redeem-" + owned_id), "已拥有时装不应出现兑换按钮: " + owned_id)
    clear_toast(h)
    for key, _label, disabled in redeem_expected:
        if disabled:
            h.click_disabled(key, check_state=True)

    h.click("do:redeem-wukong_bimawen", settle=0.1)
    h.expect_toast("已兑换 · 弼马温")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 120, "兑换后灵蕴")
    h.expect_eq(len(s["meta"]["wardrobe"]["owned"]), 5, "兑换后收藏数")
    h.expect("wukong_bimawen" in s["meta"]["wardrobe"]["owned"], "已拥有弼马温")
    h.expect_eq(h.js("() => XY.Fashion.glamour(XY.State.get())"), 200, "兑换后风华值")

    buys = [
        ("do:buy-charm5", "兑换成功 · 强化符 5% ×1"),
        ("do:buy-charm10", "兑换成功 · 强化符 10% ×1"),
        ("do:buy-charm20", "兑换成功 · 强化符 20% ×1"),
        ("do:buy-silverBag", "兑换成功 · 银两 +5000"),
        ("do:buy-ticket", "兑换成功 · 寻宝令 +1"),
    ]
    for key, toast in buys:
        h.expand_details()
        h.click(key, settle=0.1)
        h.expect_toast(toast)
    s = h.state()
    m = s["meta"]
    h.expect_eq(m["merit"], 0, "功德商店后功德")
    h.expect_eq(s["charms"]["5"], 23, "功德兑换强化符 5%")
    h.expect_eq(s["charms"]["10"], 1, "功德兑换强化符 10%")
    h.expect_eq(s["charms"]["20"], 1, "功德兑换强化符 20%")
    h.expect_eq(s["silver"], 40000, "功德兑换银两")
    h.expect_eq(m["tickets"], 6, "功德兑换寻宝令")
    h.expect_eq(m["gacha"]["meritWeek"], {"id": WEEK, "ticket": 1}, "每周寻宝令兑换计数")

    h.expand_details()
    for key, _label, _disabled in redeem_expected:
        if key == "do:redeem-wukong_bimawen":
            h.expect(not has_key(h, key), "已兑换后不再显示按钮")
        else:
            h.expect_eq(btn_disabled(h, key), True, key + " 灵蕴不足禁用")
    for key, _toast in buys:
        h.expect_eq(btn_disabled(h, key), True, key + " 功德不足禁用")

    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.expect_eq(
        _texts(h, ".world-card small"),
        ["寻宝令 6 · 保底 38 抽", "已藏 5 套 · 风华 200", "已入册 27/81", "主题套 9 卷"],
        "兑换后万象状态",
    )
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("gacha_poor", "gacha_poor", "资源不足时寻宝、兑换、商店按钮全部禁用", timeout=15000)
def gacha_poor(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    h.expand_details()
    disabled_keys = [
        "do:pullT1", "do:pullT10", "do:pullS1", "do:pullS10",
        "do:redeem-tang_jinchan", "do:redeem-wukong_bimawen", "do:redeem-bajie_jingtan",
        "do:redeem-sha_jinshen", "do:redeem-mount_zhaoye", "do:redeem-pet_lianhua",
        "do:buy-charm5", "do:buy-charm10", "do:buy-charm20", "do:buy-silverBag", "do:buy-ticket",
    ]
    for key in disabled_keys:
        h.expect_eq(btn_disabled(h, key), True, key + " 应禁用")
    for owned_id in ("tang_changan", "wukong_dasheng", "bajie_gaolaozhuang", "sha_liusha"):
        h.expect(not has_key(h, "do:redeem-" + owned_id), "已拥有时装不应出现兑换按钮: " + owned_id)
    clear_toast(h)
    for key in disabled_keys:
        h.click_disabled(key, check_state=True)
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("wardrobe_rich", "rich", "时装穿戴、默认款回退与风华值")
def wardrobe_rich(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    strip = h.text(".meta-strip")
    h.expect_in("风华值 170", strip, "初始风华值")
    h.expect_in("已收集 4/10", strip, "初始收集度")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('#screen .fit-head h3')).map(x => x.textContent.trim())"),
        ["唐僧", "孙悟空", "猪八戒", "沙悟净", "坐骑 · 宠物皮肤"],
        "时装分区标题",
    )
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('#screen .fit-head p')).map(x => x.textContent.trim())"),
        ["当前：长安游僧", "当前：锁子黄金甲", "当前：天蓬元帅", "当前：卷帘大将", "只计风华，不改战斗数值"],
        "时装当前穿着",
    )
    for key in ("do:wear-tang_changan", "do:wear-wukong_suozi", "do:wear-bajie_tianpeng", "do:wear-sha_juanlian"):
        h.expect_eq(label_of(h, key), "已穿", key + " 初始文案")
        h.expect_eq(btn_disabled(h, key), True, key + " 初始禁用")
    for key in ("do:wear-tang_jinlan", "do:wear-wukong_dasheng", "do:wear-bajie_gaolaozhuang", "do:wear-sha_liusha"):
        h.expect_eq(label_of(h, key), "穿戴", key + " 初始文案")
        h.expect_eq(btn_disabled(h, key), False, key + " 初始可点")
    clear_toast(h)
    h.click_disabled("do:wear-tang_changan", check_state=True)

    p_sel = "() => Array.from(document.querySelectorAll('#screen .fit-head p')).map(x => x.textContent.trim())"
    h.click("do:wear-tang_jinlan", settle=0.08)
    h.expect_toast("已换上 · 锦襕袈裟")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["tang"], "", "唐僧回退默认款")
    h.expect_eq(h.js(p_sel)[0], "当前：锦襕袈裟", "唐僧当前穿着")
    h.click("do:wear-tang_changan", settle=0.08)
    h.expect_toast("已换上 · 长安游僧")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["tang"], "tang_changan", "唐僧穿长安游僧")
    h.expect_eq(h.js(p_sel)[0], "当前：长安游僧", "唐僧当前穿着")

    h.click("do:wear-wukong_dasheng", settle=0.08)
    h.expect_toast("已换上 · 齐天大圣")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["wukong"], "wukong_dasheng", "悟空穿齐天大圣")
    h.expect_eq(h.js(p_sel)[1], "当前：齐天大圣", "悟空当前穿着")
    h.click("do:wear-wukong_suozi", settle=0.08)
    h.expect_toast("已换上 · 锁子黄金甲")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["wukong"], "", "悟空回退默认款")
    h.expect_eq(h.js(p_sel)[1], "当前：锁子黄金甲", "悟空当前穿着")

    h.click("do:wear-bajie_gaolaozhuang", settle=0.08)
    h.expect_toast("已换上 · 高老庄新郎")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["bajie"], "bajie_gaolaozhuang", "八戒穿高老庄新郎")
    h.expect_eq(h.js(p_sel)[2], "当前：高老庄新郎", "八戒当前穿着")
    h.click("do:wear-bajie_tianpeng", settle=0.08)
    h.expect_toast("已换上 · 天蓬元帅")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["bajie"], "", "八戒回退默认款")
    h.expect_eq(h.js(p_sel)[2], "当前：天蓬元帅", "八戒当前穿着")

    h.click("do:wear-sha_liusha", settle=0.08)
    h.expect_toast("已换上 · 流沙客")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["sha"], "sha_liusha", "沙僧穿流沙客")
    h.expect_eq(h.js(p_sel)[3], "当前：流沙客", "沙僧当前穿着")
    h.click("do:wear-sha_juanlian", settle=0.08)
    h.expect_toast("已换上 · 卷帘大将")
    h.expect_eq(h.state()["meta"]["wardrobe"]["equipped"]["sha"], "", "沙僧回退默认款")
    h.expect_eq(h.js(p_sel)[3], "当前：卷帘大将", "沙僧当前穿着")

    s = h.state()
    h.expect_eq(h.js("() => XY.Fashion.glamour(XY.State.get())"), 170, "最终风华值")
    h.expect_eq(len(s["meta"]["wardrobe"]["owned"]), 4, "最终收藏数")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.expect_eq(
        _texts(h, ".world-card small"),
        ["寻宝令 15 · 保底 60 抽", "已藏 4 套 · 风华 170", "已入册 27/81", "主题套 9 卷"],
        "万象时装状态",
    )
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("codex_rich", "rich", "图鉴里程碑 10/25 领取、禁用态与卷册条目")
def codex_rich(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    strip = h.text(".meta-strip")
    h.expect_in("已入册 27/81", strip, "图鉴入册")
    h.expect_in("已见妖王 27", strip, "图鉴已见")
    for key, label, disabled in [
        ("do:codex-10", "领取", False),
        ("do:codex-25", "领取", False),
        ("do:codex-50", "27/50", True),
        ("do:codex-75", "27/75", True),
        ("do:codex-81", "27/81", True),
    ]:
        h.expect_eq(label_of(h, key), label, key + " 文案")
        h.expect_eq(btn_disabled(h, key), disabled, key + " 禁用状态")

    h.click("do:codex-10", settle=0.08)
    h.expect_toast("里程碑奖励：银两 +2000、经验 +200")
    h.expect_eq(label_of(h, "do:codex-10"), "已领", "10 里程碑已领")
    s = h.state()
    h.expect_eq(s["silver"], 52000, "10 里程碑银两")
    h.expect_eq(s["level"], 15, "10 里程碑等级")
    h.expect_eq(s["exp"], 200, "10 里程碑经验")
    h.expect_eq(s["meta"]["codex"]["claimed"], [10], "10 里程碑领取记录")
    clear_toast(h)
    h.click_disabled("do:codex-10", check_state=True)

    h.click("do:codex-25", settle=0.08)
    h.expect_toast("里程碑奖励：灵蕴 +30、经验 +500 · 升至 Lv.17")
    h.expect_eq(label_of(h, "do:codex-25"), "已领", "25 里程碑已领")
    s = h.state()
    h.expect_eq(s["meta"]["essence"], 430, "25 里程碑灵蕴")
    h.expect_eq(s["level"], 17, "25 里程碑等级")
    h.expect_eq(s["exp"], 17, "25 里程碑经验")
    h.expect_eq(s["meta"]["codex"]["claimed"], [10, 25], "25 里程碑领取记录")
    clear_toast(h)
    for key in ("do:codex-25", "do:codex-50", "do:codex-75", "do:codex-81"):
        h.click_disabled(key, check_state=True)
    h.expand_details()
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .codex-entry.seen').length"), 27, "已见条目数")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .codex-entry.locked').length"), 54, "未解锁条目数")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("codex81", "codex81", "图鉴 81/81 最终里程碑领取称号与奖励")
def codex81(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    strip = h.text(".meta-strip")
    h.expect_in("已入册 81/81", strip, "图鉴入册")
    h.expect_in("已见妖王 81", strip, "图鉴已见")
    for key in ("do:codex-10", "do:codex-25", "do:codex-50", "do:codex-75"):
        h.expect_eq(label_of(h, key), "已领", key + " 已领文案")
        h.expect_eq(btn_disabled(h, key), True, key + " 已领禁用")
    h.expect_eq(label_of(h, "do:codex-81"), "领取", "81 里程碑可领")
    h.expect_eq(btn_disabled(h, "do:codex-81"), False, "81 里程碑可点")
    h.click("do:codex-81", settle=0.08)
    h.expect_toast("里程碑奖励：香火 +2、称号「西行圆满」、经验 +2000 · 升至 Lv.20")
    s = h.state()
    h.expect_eq(s["incense"], 7, "最终里程碑香火")
    h.expect_in("西行圆满", s["meta"]["wardrobe"]["titles"], "称号入账")
    h.expect_eq(s["level"], 20, "最终里程碑等级")
    h.expect_eq(s["exp"], 98, "最终里程碑经验")
    h.expect_eq(sorted(s["meta"]["codex"]["claimed"]), [10, 25, 50, 75, 81], "里程碑领取记录")
    h.expect_eq(label_of(h, "do:codex-81"), "已领", "81 里程碑已领文案")
    clear_toast(h)
    h.click_disabled("do:codex-81", check_state=True)
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_sweep", "rich", "历练页扫荡原地结果条（无 toast/唯一/紧邻第N档行/无障碍/聚合）与次数、奖励、首通解锁与用尽禁用")
def dungeon_sweep(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(meta_active(h), "tab:dungeon", "历练页签高亮")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-card.locked').length"), 0, "无锁定副本")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-card[data-dungeon=\"daily\"]').length"), 1, "单一日常副本卡")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "初始副本次数")
    h.expect_eq(_texts(h, ".tier-seg button"), ["第1至4档", "第5至8档", "第9至12档"], "三段分段文案")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    h.expect_eq(_tiers(h), [0, 1, 2, 3], "第 1 段渲染第 1-4 档")
    h.expect_eq(_row_label(h, 0), "第1档 · Lv.10", "第 1 档标题")
    h.expect_eq(_row_cleared(h, 0), True, "第 1 档已首通")
    h.expect_eq(_row_cleared(h, 1), False, "第 2 档未首通")
    h.set_random(0.99)

    h.click("do:sweep-0", settle=0.1)
    _expect_no_toast(h, "第1档扫荡")
    _expect_result_strip(
        h,
        "上次扫荡 · 第1档：银两 +4000、强化符 20% ×1、功德 +10、经验 +200　今日剩余 1 次",
        0,
        "第1档扫荡",
    )
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(s["silver"], 54000, "第1档扫荡银两")
    h.expect_eq(s["level"], 15, "第1档扫荡等级")
    h.expect_eq(s["exp"], 200, "第1档扫荡经验")
    h.expect_eq(s["meta"]["merit"], 510, "第1档扫荡功德")
    h.expect_eq(s["charms"]["20"], 1, "第1档扫荡强化符")
    h.expect_eq(d["left"], 1, "第1档扫荡剩余次数")
    h.expect_eq(d["tierV"], 2, "副本方案版本")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "第1档扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "第1档扫荡活跃计数")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "第1档扫荡后次数徽章")
    h.expect(h.js("() => !!document.querySelector('#screen .dw-card[data-dungeon=daily] .badge .gx')"), "副本次数徽章走图字化（.gx）")
    h.expect_eq(btn_disabled(h, "do:sweep-0"), False, "第 1 档仍可再扫")
    h.expect_eq(btn_disabled(h, "do:fight-0"), False, "第 1 档仍可挑战")
    for key in ("do:fight-1", "do:sweep-1", "do:fight-2", "do:sweep-2", "do:fight-3", "do:sweep-3"):
        h.expect_eq(btn_disabled(h, key), True, key + " 等级未到禁用")

    h.click("do:sweep-0", settle=0.1)
    _expect_no_toast(h, "第1档再扫荡")
    _expect_result_strip(
        h,
        "上次扫荡 · 第1档：银两 +4000、强化符 20% ×1、功德 +10、经验 +200　今日剩余 0 次",
        0,
        "第1档再扫荡",
    )
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(s["silver"], 58000, "再扫荡银两")
    h.expect_eq(s["level"], 16, "再扫荡升级")
    h.expect_eq(s["exp"], 71, "再扫荡经验")
    h.expect_eq(s["meta"]["merit"], 520, "再扫荡功德")
    h.expect_eq(s["charms"]["20"], 2, "再扫荡强化符")
    h.expect_eq(d["left"], 0, "再扫荡次数归零")
    h.expect_eq(s["meta"]["activity"]["pts"], 95, "再扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 2, "再扫荡活跃计数")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 0 次"], "次数用尽徽章")
    for key in ("do:fight-0", "do:sweep-0", "do:fight-1", "do:sweep-1",
                "do:fight-2", "do:sweep-2", "do:fight-3", "do:sweep-3"):
        h.expect_eq(btn_disabled(h, key), True, key + " 次数用尽禁用")
    clear_toast(h)
    h.click_disabled("do:fight-0", check_state=True)
    h.click_disabled("do:sweep-0", check_state=True)
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_sweep_keep", "sweep_all", "扫荡原地更新：节点保持、结果条、不弹 toast、保滚动与不遮挡", timeout=20000)
def dungeon_sweep_keep(h):
    h.wait_title("一路向西")
    h.page.set_viewport_size({"width": 390, "height": 640})
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.set_random(0.99)
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "初始副本次数")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    h.expect_eq(_tiers(h), [8, 9, 10, 11], "第 3 段渲染第 9-12 档")

    # 滚到底并等两帧，确保 Playwright 点击不触发 scrollIntoView
    h.js("() => { const p = document.querySelector('#screen .panel'); p.scrollTop = p.scrollHeight - p.clientHeight; }")
    h.js("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    scroll_info = h.js(
        """() => {
          const p = document.querySelector('#screen .panel');
          const b = document.querySelector('#screen [data-do="sweep-9"]');
          if (!p || !b) return { scrollTop: -1, inView: false };
          const r = b.getBoundingClientRect();
          const inView = r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
          window.__swKeep = { panel: p, btn: b, row: document.querySelector('#screen .diff-row[data-tier="9"]'),
            panelTop: p.scrollTop,
            btnRect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
          return { scrollTop: p.scrollTop, inView };
        }"""
    )
    h.expect(scroll_info["scrollTop"] > 0, "390x640 历练页可滚动: %r" % scroll_info)
    h.expect(scroll_info["inView"], "滚动后 sweep-9 应完整在视口内: %r" % scroll_info)

    h.click("do:sweep-9", settle=0.1)

    keep = h.js(
        """() => {
          const b = document.querySelector('#screen [data-do="sweep-9"]');
          const row = document.querySelector('#screen .diff-row[data-tier="9"]');
          const panel = document.querySelector('#screen .panel');
          const k = window.__swKeep;
          const r = b ? b.getBoundingClientRect() : null;
          return {
            btnSame: b === k.btn, btnConnected: !!(k.btn && k.btn.isConnected),
            rowSame: row === k.row, rowConnected: !!(k.row && k.row.isConnected),
            panelSame: panel === k.panel,
            panelCount: document.querySelectorAll('#screen .panel').length,
            panelTop: panel ? panel.scrollTop : -1,
            beforeTop: k.panelTop,
            btnRect: r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null,
            beforeRect: k.btnRect,
          };
        }"""
    )
    h.expect_eq(keep["btnSame"], True, "被点 sweep-9 节点引用不变")
    h.expect_eq(keep["btnConnected"], True, "被点按钮仍挂载")
    h.expect_eq(keep["rowSame"], True, "被扫 .diff-row 节点引用不变")
    h.expect_eq(keep["rowConnected"], True, "被扫行仍挂载")
    h.expect_eq(keep["panelSame"], True, ".panel 节点引用不变（未整页重建）")
    h.expect_eq(keep["panelCount"], 1, "全页唯一 .panel")

    h.expect_eq(h.toast_now(), "", "扫荡成功不 toast")
    h.expect_eq(h.js("() => document.getElementById('toast').hidden"), True, "扫荡成功 #toast.hidden 为 true")
    h.expect_eq(h.dialogs, [], "扫荡成功未弹 confirm/alert")
    h.expect_eq(h.js("() => getComputedStyle(document.getElementById('toast')).pointerEvents"), "none", "toast 不拦截点击")

    _expect_result_strip(
        h,
        "上次扫荡 · 第10档：银两 +57000、强化符 20% ×7、功德 +260、经验 +2250　今日剩余 1 次",
        9,
        "第10档扫荡",
    )
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "扫荡后副本次数徽章")
    h.expect(
        h.js("() => !!document.querySelector('#screen .dw-card[data-dungeon=daily] .badge .gx')"),
        "副本次数徽章走图字化（.gx）",
    )

    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 1, "第10档扫荡剩余次数")
    h.expect_eq(d["tierV"], 2, "副本方案版本")
    h.expect_eq(s["meta"]["merit"], 760, "扫荡功德")
    h.expect_eq(s["charms"]["20"], 7, "扫荡强化符 20%")
    h.expect_eq(s["level"], 120, "扫荡后等级保持满级")
    h.expect_eq(s["exp"], 0, "满级经验不再累积")
    h.expect_eq(s["silver"], 107000, "扫荡银两")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "扫荡活跃计数")

    h.expect(keep["beforeTop"] > 0, "滚动基线应大于 0: %r" % keep["beforeTop"])
    h.expect(
        abs(keep["panelTop"] - keep["beforeTop"]) <= 2,
        "原地更新保滚动: before=%r after=%r" % (keep["beforeTop"], keep["panelTop"]),
    )
    for edge in ("left", "top", "right", "bottom"):
        delta = abs(keep["btnRect"][edge] - keep["beforeRect"][edge]) if keep["btnRect"] else 999
        h.expect(delta <= 0.5, "被扫行按钮 %s 位移 %.2fpx 应 <= 0.5px" % (edge, delta))

    layout = _strip_layout_check(h)
    h.expect_eq(layout["ok"], True, "结果条不与任何可见按钮重叠: %r" % (layout["hits"],))
    h.expect_eq(layout["inPanel"], True, "滚到底后结果条完整位于面板内")
    h.expect(layout["docOverflow"] <= 0.5, "文档无横向溢出: %r" % layout["docOverflow"])
    h.expect(layout["stripOverflow"] <= 1, "结果条自身无横向溢出: %r" % layout["stripOverflow"])

    h.expect_eq(btn_disabled(h, "do:sweep-10"), False, "同卡另一档仍可扫")
    h.expect_eq(btn_disabled(h, "do:sweep-8"), False, "同卡低档仍可扫")

    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    _expect_result_strip(
        h,
        "上次扫荡 · 第10档：银两 +57000、强化符 20% ×7、功德 +260、经验 +2250　今日剩余 1 次",
        9,
        "切页签回历练",
    )
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "切页签回后副本次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "切页签回仍第 3 段")

    # 刷新：lastSweep 仅内存 → 结果条消失；存档状态保留（必须用 page.reload，h.reload 会清 localStorage）
    h.page.reload()
    h.wait_js(
        "() => !!(window.XY && XY.State && XY.State.get && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)",
        timeout=8000,
        label="重载初始化",
    )
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-result').length"), 0, "刷新后结果条消失")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "刷新后副本次数保留")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 1, "刷新后剩余次数保留")
    h.expect_eq(s["meta"]["merit"], 760, "刷新后功德保留")
    h.expect_eq(s["charms"]["20"], 7, "刷新后强化符保留")
    h.expect_eq(s["level"], 120, "刷新后等级保留")
    h.expect_eq(s["exp"], 0, "刷新后经验保留")
    h.expect_eq(s["silver"], 107000, "刷新后银两保留")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_sweep_chain", "sweep_all", "连点扫荡不吞：两次后耗尽禁用与同卡全禁用", timeout=20000)
def dungeon_sweep_chain(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.set_random(0.99)
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    h.js(
        "() => { window.__swChain = { panel: document.querySelector('#screen .panel'),"
        " btn: document.querySelector('#screen [data-do=\"sweep-10\"]') }; }"
    )

    h.click("do:sweep-10", settle=0.08)
    h.click("do:sweep-10", settle=0.08)

    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 0, "两次扫荡后次数归零")
    h.expect_eq(d["tierV"], 2, "副本方案版本")
    h.expect_eq(s["meta"]["merit"], 1100, "两次扫荡功德")
    h.expect_eq(s["charms"]["20"], 16, "两次扫荡强化符 20%")
    h.expect_eq(s["level"], 120, "两次扫荡后等级保持满级")
    h.expect_eq(s["exp"], 0, "满级经验不再累积")
    h.expect_eq(s["meta"]["activity"]["pts"], 95, "两次扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 2, "两次扫荡活跃计数")
    h.expect_eq(s["silver"], 186000, "两次扫荡银两")

    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 0 次"], "耗尽后副本次数徽章")
    _expect_result_strip(
        h,
        "上次扫荡 · 第11档：银两 +68000、强化符 20% ×8、功德 +300、经验 +2500　今日剩余 0 次",
        10,
        "连点后结果条",
    )

    keep = h.js(
        """() => {
          const b = document.querySelector('#screen [data-do="sweep-10"]');
          const panel = document.querySelector('#screen .panel');
          return {
            btnSame: b === window.__swChain.btn,
            btnConnected: !!(b && b.isConnected),
            btnDisabled: !!(b && b.disabled),
            panelSame: panel === window.__swChain.panel,
          };
        }"""
    )
    h.expect_eq(keep["btnSame"], True, "连点后 sweep-10 节点引用不变")
    h.expect_eq(keep["btnConnected"], True, "连点后 sweep-10 仍挂载")
    h.expect_eq(keep["btnDisabled"], True, "耗尽后 sweep-10 disabled")
    h.expect_eq(keep["panelSame"], True, "连点后 .panel 未重建")

    for tier in (8, 9, 10, 11):
        h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), True, "fight-%d 耗尽禁用" % tier)
        h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), True, "sweep-%d 耗尽禁用" % tier)

    h.expect_eq(h.toast_now(), "", "连点扫荡不 toast")
    h.expect_eq(h.js("() => document.getElementById('toast').hidden"), True, "连点扫荡 #toast.hidden")

    h.click_disabled("do:sweep-10", check_state=True)
    h.click_disabled("do:fight-10", check_state=True)

    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_fight_loop", "dungeon_high", "十二档副本挑战进入战斗、暂停撤退、重试与返回保留段", timeout=50000)
def dungeon_fight_loop(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    combos = [(0, 0), (4, 1), (8, 2), (11, 2)]
    for idx, (tier, seg) in enumerate(combos):
        if (_active_seg(h) or {}).get("key") != "do:tier-seg-%d" % seg:
            h.click("do:tier-seg-%d" % seg, settle=0.1)
            h.wait_title("历练")
        h.expect_eq(_active_seg(h), {"key": "do:tier-seg-%d" % seg, "pressed": "true"}, "当前第 %d 段" % (seg + 1))
        h.expect_eq(_tiers(h), [seg * 4 + k for k in range(4)], "第 %d 段渲染档位" % (seg + 1))
        h.click("do:fight-%d" % tier, settle=0.08)
        wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
        h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "副本战斗已开始")
        run = h.state()["run"]
        h.expect_eq(run["kind"], "dungeon", "副本行程类型")
        h.expect_eq(run["dungeon"], "daily", "副本行程副本")
        h.expect_eq(run["diff"], tier, "副本行程档位")
        h.expect_eq(run["failed"], False, "副本行程失败标记")
        _pause_quit(h, "副本中断")
        _dungeon_fail_page(h, "说书人 · 历练", tier)
        h.expect_eq(h.state()["run"], None, "副本失败后清除行程")
        if idx == 0:
            h.click("do:retry", settle=0.08)
            wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
            run = h.state()["run"]
            h.expect_eq(run["kind"], "dungeon", "重试行程类型")
            h.expect_eq(run["dungeon"], "daily", "重试副本")
            h.expect_eq(run["diff"], tier, "重试档位")
            h.expect_eq(run["failed"], False, "重试失败标记")
            _pause_quit(h, "副本中断")
            _dungeon_fail_page(h, "说书人 · 历练", tier)
            h.expect_eq(h.state()["run"], None, "重试后再失败清除行程")
        h.click("do:back", settle=0.08)
        h.wait_title("历练")
        h.expect_eq(_active_seg(h), {"key": "do:tier-seg-%d" % seg, "pressed": "true"}, "返回历练保留第 %d 段" % (seg + 1))
    s = h.state()
    h.expect_eq(s["meta"]["dungeon"]["left"], 2, "失败不扣次数")
    h.expect_eq(s["meta"]["dungeon"]["cleared"].get("daily:0"), True, "首通记录不变")
    h.expect_eq(s["run"], None, "最终行程为空")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_win_first_again", "dungeon_win", "副本首次通关结算、再次挑战与扫荡解锁", timeout=20000)
def dungeon_win_first_again(h):
    h.wait_title("继续历练")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "续行副本标题")
    h.expect_eq(h.text(".center p"), "从上一段继续，不重复计次。", "续行副本说明")
    card = h.text("#screen .card")
    h.expect_in("检查点已保存", card, "续行检查点提示")
    h.expect_in("继续可接着当前段打；放弃不扣次数。", card, "续行说明")
    h.expect_eq(label_of(h, "do:leave"), "放弃副本", "续行页放弃按钮")
    h.expect_eq(label_of(h, "do:play"), "继续挑战", "续行页继续按钮")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
    h.set_random(0.99)
    h.js("() => XY.UI.end(true, 0, {})")
    h.wait_title("历练告捷")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "通关副本标题")
    h.expect_eq(h.text(".center p"), "首次通关！已解锁该档扫荡。", "首次通关说明")
    h.expect_eq(
        _row_raw(h, "获得奖励"),
        "银两 +4000、强化符 20% ×1、功德 +10、经验 +200、公共戒指 · 良 · 镇妖戒 · 唐已戴、"
        "公共戒指 · 良 · 镇妖戒 折银 +140、公共戒指 · 良 · 镇妖戒 折银 +140、公共戒指 · 良 · 镇妖戒 折银 +140",
        "副本奖励",
    )
    h.expect_eq(_row_raw(h, "当前等级"), "Lv.15", "副本结算等级")
    h.expect_eq(_row_raw(h, "今日剩余次数"), "1 次", "副本次数扣除")
    h.expect_eq(_row_raw(h, "通关标记"), "首次通关", "通关标记")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 1, "剩余次数")
    h.expect_eq(d["cleared"].get("daily:0"), True, "第 1 档已通")
    h.expect_eq(sorted(d["cleared"].keys()), ["daily:0"], "仅第 1 档首通")
    h.expect_eq(s["silver"], 54420, "通关银两（含装备折银）")
    h.expect_eq(s["level"], 15, "通关等级")
    h.expect_eq(s["exp"], 200, "通关经验")
    h.expect_eq(s["meta"]["merit"], 510, "通关功德")
    h.expect_eq(s["charms"]["20"], 1, "通关强化符")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "通关活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "通关活跃计数")
    h.expect_eq(s["run"], None, "通关清除行程")

    h.click("do:again", settle=0.08)
    wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "dungeon", "再次挑战行程类型")
    h.expect_eq(run["dungeon"], "daily", "再次挑战副本")
    h.expect_eq(run["diff"], 0, "再次挑战档位")
    h.expect_eq(run["failed"], False, "再次挑战失败标记")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"], 1, "再次挑战不扣次数")
    _pause_quit(h, "副本中断")
    _dungeon_fail_page(h, "说书人 · 历练", 0)
    h.expect_eq(h.state()["run"], None, "再次挑战撤退清除行程")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"], 1, "撤退不扣次数")
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "返回后副本次数")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    h.expect_eq(_tiers(h), [0, 1, 2, 3], "第 1 段渲染第 1-4 档")
    h.expect_eq(_row_cleared(h, 0), True, "第 1 档已首通")
    h.expect_eq(btn_disabled(h, "do:sweep-0"), False, "第 1 档可扫荡")
    h.expect_eq(btn_disabled(h, "do:fight-0"), False, "第 1 档仍可挑战")
    for key in ("do:fight-1", "do:sweep-1", "do:fight-2", "do:sweep-2", "do:fight-3", "do:sweep-3"):
        h.expect_eq(btn_disabled(h, key), True, key + " 等级未到禁用")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_win_last_back", "dungeon_last", "副本次数用尽结算、再次挑战禁用与全部挑战禁用", timeout=20000)
def dungeon_win_last_back(h):
    h.wait_title("继续历练")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
    h.set_random(0.99)
    h.js("() => XY.UI.end(true, 0, {})")
    h.wait_title("历练告捷")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "通关副本标题")
    h.expect_eq(h.text(".center p"), "历练完成，奖励已入行囊。", "重复通关说明")
    h.expect_eq(_row_raw(h, "获得奖励"), "银两 +4000、强化符 20% ×1、功德 +10、经验 +200", "副本奖励")
    h.expect_eq(_row_raw(h, "当前等级"), "Lv.15", "副本结算等级")
    h.expect_eq(_row_raw(h, "今日剩余次数"), "0 次", "副本次数用尽")
    h.expect_eq(_row_raw(h, "通关标记"), "已通", "重复通关标记")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 0, "剩余次数归零")
    h.expect_eq(s["silver"], 54000, "通关银两")
    h.expect_eq(s["level"], 15, "通关等级")
    h.expect_eq(s["exp"], 200, "通关经验")
    h.expect_eq(s["meta"]["merit"], 510, "通关功德")
    h.expect_eq(s["charms"]["20"], 1, "通关强化符")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "通关活跃度")
    h.expect_eq(s["run"], None, "通关清除行程")
    h.expect_eq(label_of(h, "do:again"), "今日次数已尽", "次数用尽按钮文案")
    h.expect_eq(btn_disabled(h, "do:again"), True, "次数用尽按钮禁用")
    clear_toast(h)
    h.click_disabled("do:again", check_state=True)
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 0 次"], "返回后副本次数")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    for tier in (0, 1, 2, 3):
        h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), True, "fight-%d 次数用尽禁用" % tier)
        h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), True, "sweep-%d 次数用尽禁用" % tier)
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_continue_leave", "dungeon_continue", "副本续行页放弃副本返回历练")
def recovery_dungeon_continue_leave(h):
    h.wait_title("继续历练")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "续行副本标题")
    h.expect_eq(h.text(".center p"), "从上一段继续，不重复计次。", "续行副本说明")
    card = h.text("#screen .card")
    h.expect_in("检查点已保存", card, "续行提示")
    h.expect_in("继续可接着当前段打；放弃不扣次数。", card, "续行说明")
    h.expect_eq(label_of(h, "do:leave"), "放弃副本", "放弃副本按钮")
    h.expect_eq(label_of(h, "do:play"), "继续挑战", "继续挑战按钮")
    h.click("do:leave", settle=0.1)
    h.wait_title("历练")
    s = h.state()
    h.expect_eq(s["run"], None, "放弃后清除行程")
    h.expect_eq(s["meta"]["dungeon"]["left"], 2, "放弃不扣次数")
    h.expect_eq(sorted(s["meta"]["dungeon"]["cleared"].keys()), ["daily:0"], "首通记录保持")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "返回历练后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_failed_retry", "dungeon_failed", "副本失败页重新挑战、撤退与返回历练", timeout=20000)
def recovery_dungeon_failed_retry(h):
    h.wait_title("副本中断")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "副本中断标题")
    h.expect_eq(h.text(".center p"), "副本挑战失败，不扣次数。", "副本失败说明")
    card = h.text("#screen .card")
    h.expect_in("无惩罚重来", card, "无惩罚提示")
    h.expect_in("次数只在通关时扣除，可放心重新挑战。", card, "无惩罚说明")
    h.expect_eq(label_of(h, "do:leave"), "返回历练", "返回历练按钮")
    h.expect_eq(label_of(h, "do:play"), "重新挑战", "重新挑战按钮")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "说书人 · 历练 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "dungeon", "重新挑战行程类型")
    h.expect_eq(run["dungeon"], "daily", "重新挑战副本")
    h.expect_eq(run["diff"], 0, "重新挑战档位")
    h.expect_eq(run["failed"], False, "重新挑战失败标记")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"], 2, "重新挑战不扣次数")
    _pause_quit(h, "副本中断")
    _dungeon_fail_page(h, "说书人 · 历练", 0)
    h.expect_eq(h.state()["run"], None, "再次失败清除行程")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"], 2, "再次失败不扣次数")
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "返回历练后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"], 2, "返回后次数不变")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_failed_leave", "dungeon_failed", "副本失败页直接返回历练")
def recovery_dungeon_failed_leave(h):
    h.wait_title("副本中断")
    h.expect_eq(h.text(".center h2"), "说书人 · 历练 · 第1档 · Lv.10", "副本中断标题")
    h.expect_eq(h.text(".center p"), "副本挑战失败，不扣次数。", "副本失败说明")
    card = h.text("#screen .card")
    h.expect_in("无惩罚重来", card, "无惩罚提示")
    h.expect_eq(label_of(h, "do:leave"), "返回历练", "返回历练按钮")
    h.expect_eq(label_of(h, "do:play"), "重新挑战", "重新挑战按钮")
    h.click("do:leave", settle=0.1)
    h.wait_title("历练")
    s = h.state()
    h.expect_eq(s["run"], None, "返回历练清除行程")
    h.expect_eq(s["meta"]["dungeon"]["left"], 2, "返回历练不扣次数")
    h.expect_eq(sorted(s["meta"]["dungeon"]["cleared"].keys()), ["daily:0"], "首通记录保持")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "返回历练后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.15 默认第 1 段")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_segments_back", "dungeon_high", "历练三段分段切换与返回键：非默认段→默认段→首页", timeout=30000)
def dungeon_segments_back(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(
        h.js("() => document.querySelectorAll('#screen .panel.meta-panel[data-view=\"历练\"]').length"),
        1,
        "历练页单面板",
    )
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .tabbar').length"), 1, "底部单一页签栏")
    h.expect_eq(
        h.js("() => { const b = document.querySelector('#screen .tabbar button.on'); return b ? b.dataset.do : null; }"),
        "tab:dungeon",
        "历练页签高亮",
    )
    h.expect_eq(_texts(h, ".tier-seg button"), ["第1至4档", "第5至8档", "第9至12档"], "三段分段文案")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('#screen .tier-seg button')).map(b => b.getAttribute('aria-pressed'))"),
        ["false", "false", "true"],
        "Lv.120 三段 aria-pressed",
    )
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    h.expect_eq(_tiers(h), [8, 9, 10, 11], "第 3 段渲染第 9-12 档")

    h.click("do:tier-seg-1", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-1", "pressed": "true"}, "切到第 2 段")
    h.expect_eq(_tiers(h), [4, 5, 6, 7], "第 2 段渲染第 5-8 档")
    for tier in (4, 5, 6, 7):
        h.expect_eq(_row_label(h, tier), "第%d档 · Lv.%d" % (tier + 1, (tier + 1) * 10), "第 %d 档标题" % (tier + 1))
    h.expect_eq(h.js("() => XY.Native.onBack()"), "handled", "返回键由 Native.onBack 处理")
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "非默认段返回默认第 3 段")
    h.expect_eq(_tiers(h), [8, 9, 10, 11], "返回默认段渲染第 9-12 档")

    h.click("do:tier-seg-0", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "切到第 1 段")
    h.expect_eq(_tiers(h), [0, 1, 2, 3], "第 1 段渲染第 1-4 档")
    for tier in (0, 1, 2, 3):
        h.expect_eq(_row_label(h, tier), "第%d档 · Lv.%d" % (tier + 1, (tier + 1) * 10), "第 %d 档标题" % (tier + 1))
    h.expect_eq(h.js("() => XY.Native.onBack()"), "handled", "返回键由 Native.onBack 处理（非默认段）")
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "非默认段返回默认第 3 段")
    h.expect_eq(h.js("() => XY.Native.onBack()"), "handled", "默认段再按返回回首页")
    h.wait_title("一路向西")
    h.expect_eq(meta_active(h), "tab:home", "回到首页页签")


@case("dungeon_migrate", "dungeon_legacy", "旧档迁移：left 对象取最大、旧六键映射 daily:0..4、丢弃非法键且幂等", timeout=30000)
def dungeon_migrate(h):
    h.wait_title("一路向西")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["tierV"], 2, "旧档加载即迁移 tierV=2")
    h.expect_eq(d["left"], 4, "left 对象合并取 max(garden=1, forge=4)")
    h.expect_eq(
        sorted(d["cleared"].keys()),
        ["daily:0", "daily:1", "daily:2", "daily:3", "daily:4"],
        "旧六键映射为 daily:0..4（x:9 丢弃）",
    )
    h.expect_eq(s["level"], 50, "等级保持")
    h.expect_eq(sorted(s["cleared"].keys()), ["27", "9"], "已渡难数保持 9/27")

    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-card.locked').length"), 0, "已渡第 9 难解锁历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 4 次"], "迁移后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-1", "pressed": "true"}, "Lv.50 默认第 2 段")
    h.expect_eq(_tiers(h), [4, 5, 6, 7], "第 2 段渲染第 5-8 档")
    h.expect_eq(_row_label(h, 4), "第5档 · Lv.50", "第 5 档标题")
    h.expect_eq(_row_cleared(h, 4), True, "第 5 档已首通（forge:1 迁移）")
    for tier in (5, 6, 7):
        h.expect_eq(_row_cleared(h, tier), False, "第 %d 档未首通" % (tier + 1))
    h.expect_eq(btn_disabled(h, "do:fight-4"), False, "第 5 档可挑战")
    h.expect_eq(btn_disabled(h, "do:sweep-4"), False, "第 5 档可扫荡")
    for tier in (5, 6, 7):
        h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), True, "fight-%d 等级未到禁用" % tier)
        h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), True, "sweep-%d 等级未到禁用" % tier)

    h.click("do:tier-seg-0", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "切到第 1 段")
    h.expect_eq(_tiers(h), [0, 1, 2, 3], "第 1 段渲染第 1-4 档")
    for tier in (0, 1, 2, 3):
        h.expect_eq(_row_cleared(h, tier), True, "第 %d 档已首通（garden 迁移）" % (tier + 1))
        h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), False, "fight-%d 可挑战" % tier)
        h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), False, "sweep-%d 可扫荡" % tier)

    # 刷新后幂等：不重复迁移、不丢次数
    h.page.reload()
    h.wait_js(
        "() => !!(window.XY && XY.State && XY.State.get && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)",
        timeout=8000,
        label="重载初始化",
    )
    h.wait_title("一路向西")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["tierV"], 2, "重载后仍 tierV=2")
    h.expect_eq(d["left"], 4, "重载后次数仍 4")
    h.expect_eq(
        sorted(d["cleared"].keys()),
        ["daily:0", "daily:1", "daily:2", "daily:3", "daily:4"],
        "重载后 cleared 仍仅 daily:0..4",
    )
    h.expect_eq(s["level"], 50, "重载后等级保持")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 4 次"], "重载后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-1", "pressed": "true"}, "重载后默认第 2 段")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_unlock_alt", "dungeon_legacy_forge27", "第 27 难解锁（unlockAlt）与旧档 forge:0→daily:2 迁移、第 3 档解锁可扫", timeout=30000)
def dungeon_unlock_alt(h):
    h.wait_title("一路向西")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["tierV"], 2, "旧档加载即迁移 tierV=2")
    h.expect_eq(d["left"], 2, "left 对象合并取 max(garden=0, forge=2)")
    h.expect_eq(sorted(d["cleared"].keys()), ["daily:0", "daily:2"], "garden:0→daily:0、forge:0→daily:2")
    h.expect_eq(s["level"], 30, "等级保持")
    h.expect_eq(sorted(s["cleared"].keys()), ["27"], "仅已渡第 27 难")

    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(
        h.js("() => document.querySelectorAll('#screen .dw-card.locked').length"),
        0,
        "已渡第 27 难解锁历练（unlockAlt）",
    )
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "迁移后次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-0", "pressed": "true"}, "Lv.30 默认第 1 段")
    h.expect_eq(_tiers(h), [0, 1, 2, 3], "第 1 段渲染第 1-4 档")
    h.expect_eq(_row_label(h, 2), "第3档 · Lv.30", "第 3 档标题")
    h.expect_eq(_row_cleared(h, 0), True, "第 1 档已首通")
    h.expect_eq(_row_cleared(h, 1), False, "第 2 档未首通")
    h.expect_eq(_row_cleared(h, 2), True, "第 3 档已首通（forge:0 迁移）")
    h.expect_eq(_row_cleared(h, 3), False, "第 4 档未首通")
    h.expect_eq(btn_disabled(h, "do:fight-0"), False, "第 1 档可挑战")
    h.expect_eq(btn_disabled(h, "do:sweep-0"), False, "第 1 档可扫荡")
    h.expect_eq(btn_disabled(h, "do:fight-1"), False, "第 2 档可挑战")
    h.expect_eq(btn_disabled(h, "do:sweep-1"), True, "第 2 档未首通不可扫荡")
    h.expect_eq(btn_disabled(h, "do:fight-2"), False, "第 3 档可挑战（Lv.30 解锁）")
    h.expect_eq(btn_disabled(h, "do:sweep-2"), False, "第 3 档可扫荡（tierLocked=false）")
    h.expect_eq(btn_disabled(h, "do:fight-3"), True, "第 4 档等级未到禁用")
    h.expect_eq(btn_disabled(h, "do:sweep-3"), True, "第 4 档等级未到禁用")
    clear_toast(h)
    h.click_disabled("do:sweep-1", check_state=True)
    h.click_disabled("do:fight-3", check_state=True)
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_max_zero_all_disabled", "dungeon_max_zero", "满级 12 档全首通但次数为 0：24 个挑战/扫荡键全禁用且点击无变化", timeout=40000)
def dungeon_max_zero_all_disabled(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 0 次"], "次数用尽徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    clear_toast(h)
    for i, seg in enumerate((2, 0, 1)):
        if i:
            h.click("do:tier-seg-%d" % seg, settle=0.1)
            h.wait_title("历练")
        h.expect_eq(_active_seg(h), {"key": "do:tier-seg-%d" % seg, "pressed": "true"}, "第 %d 段激活" % (seg + 1))
        tiers = [seg * 4 + k for k in range(4)]
        h.expect_eq(_tiers(h), tiers, "第 %d 段渲染档位" % (seg + 1))
        for tier in tiers:
            h.expect_eq(_row_cleared(h, tier), True, "第 %d 档已首通" % (tier + 1))
            h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), True, "fight-%d 次数用尽禁用" % tier)
            h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), True, "sweep-%d 次数用尽禁用" % tier)
            h.click_disabled("do:fight-%d" % tier, check_state=True)
            h.click_disabled("do:sweep-%d" % tier, check_state=True)
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"], 0, "次数保持为 0")
    h.expect_eq(sorted(d["cleared"].keys()), sorted("daily:%d" % i for i in range(12)), "12 档全首通保留")
    h.expect_eq(h.toast_now(), "", "禁用点击不 toast")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_high_segments", "dungeon_high", "满级全首通三段切换：24 键可用、扫描结果条切段与切页签保留", timeout=30000)
def dungeon_high_segments(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次"], "初始次数徽章")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "Lv.120 默认第 3 段")
    for i, seg in enumerate((0, 1, 2)):
        if (_active_seg(h) or {}).get("key") != "do:tier-seg-%d" % seg:
            h.click("do:tier-seg-%d" % seg, settle=0.1)
            h.wait_title("历练")
        h.expect_eq(_active_seg(h), {"key": "do:tier-seg-%d" % seg, "pressed": "true"}, "第 %d 段激活" % (seg + 1))
        tiers = [seg * 4 + k for k in range(4)]
        h.expect_eq(_tiers(h), tiers, "第 %d 段渲染档位" % (seg + 1))
        for tier in tiers:
            h.expect_eq(_row_label(h, tier), "第%d档 · Lv.%d" % (tier + 1, (tier + 1) * 10), "第 %d 档标题" % (tier + 1))
            h.expect_eq(_row_cleared(h, tier), True, "第 %d 档已首通" % (tier + 1))
            h.expect_eq(btn_disabled(h, "do:fight-%d" % tier), False, "fight-%d 可挑战" % tier)
            h.expect_eq(btn_disabled(h, "do:sweep-%d" % tier), False, "sweep-%d 可扫荡" % tier)

    h.set_random(0.99)
    h.click("do:sweep-8", settle=0.1)
    strip = "上次扫荡 · 第9档：银两 +48000、强化符 20% ×6、功德 +230、经验 +2000　今日剩余 1 次"
    _expect_result_strip(h, strip, 8, "第9档扫荡")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "扫荡后次数徽章")
    s = h.state()
    h.expect_eq(s["silver"], 98000, "第9档扫荡银两")
    h.expect_eq(s["meta"]["merit"], 730, "第9档扫荡功德")
    h.expect_eq(s["charms"]["20"], 6, "第9档扫荡强化符 20%")
    h.expect_eq(s["meta"]["dungeon"]["left"], 1, "第9档扫荡剩余次数")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "第9档扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "第9档扫荡活跃计数")

    h.click("do:tier-seg-0", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-result').length"), 0, "切到第 1 段无结果条")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "切段后次数徽章保持")
    h.click("do:tier-seg-2", settle=0.1)
    h.wait_title("历练")
    _expect_result_strip(h, strip, 8, "切回第 3 段结果条恢复")

    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(_active_seg(h), {"key": "do:tier-seg-2", "pressed": "true"}, "切页签回保留第 3 段")
    _expect_result_strip(h, strip, 8, "切页签回结果条保留")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次"], "切页签回次数徽章")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


# ---------- 万象 · 套装图鉴 3D 分段（equipCodex） ----------
def _eq_keys(h, row):
    # 列出当前渲染出的某一 chip 行的全部按钮 key（do:equip-<row>-<val>）。
    return h.js(
        """(r) => Array.from(document.querySelectorAll('#screen button[data-eq3d-row="' + r + '"]')).map(b => 'do:' + b.getAttribute('data-do'))""",
        row,
    )


def _eq_active(h):
    # 读取 set/view/tier/focus 四行当前高亮（.seg.on）的 data-eq3d-val。
    return h.js(
        """() => { const o = {}; ['set','view','tier','focus'].forEach(r => {
          const b = document.querySelector('#screen .seg.on[data-eq3d-row="' + r + '"]');
          o[r] = b ? b.getAttribute('data-eq3d-val') : null;
        }); return o; }"""
    )


def _set_name(h, sid):
    return h.js("(id) => { const s = ((window.XY && XY.SETS) || []).find(x => x.id === id); return s ? s.name : ''; }", sid)


@case("equip_codex_rich", "rich", "万象套装图鉴实时段：goEquip→逐一点击全部渲染按钮（9 套/视图/件数/特写），标题保持、选中态与当前套名同步、三角面预算、无页面异常")
def equip_codex_rich(h):
    h.wait_title("一路向西")
    h.set_equip3d(True)
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goEquip", settle=0.15)
    h.wait_title("套装图鉴")
    h.expect_eq(h.js("() => { const p=document.querySelector('#screen .panel'); return p?p.dataset.view:null; }"), "套装", "分段壳 data-view=套装")
    h.expect_eq(h.js("() => !!document.querySelector('#screen .eq3d-stage')"), True, "3D 舞台容器存在")
    strip = h.text(".meta-strip")
    h.expect_in("主题套", strip, "主题套计数条")
    h.expect_in("六件", strip, "六件套数条")
    live = h.js("() => { try { return !!(window.XY && XY.Equip3D && XY.Equip3D.enabled()); } catch(e){ return false; } }")
    h.wait_js("""() => document.querySelectorAll('#screen button[data-eq3d-row="set"]').length >= 9""", label="9 套装切换按钮渲染")
    # set 行（9）：无论实时/降级都存在，逐一点击
    stats_seen = set()
    for key in _eq_keys(h, "set"):
        h.click(key, settle=0.08)
        h.wait_title("套装图鉴")
        sid = key.split("equip-set-")[1]
        h.expect_eq(_eq_active(h)["set"], sid, key + " 切套选中态同步")
        stxt = h.js("() => { const b=document.querySelector('#screen [data-eq3d-stats]'); return b?(b.textContent||'').trim():''; }")
        h.expect(len(stxt) > 0, key + " 数值卡非空")
        stats_seen.add(stxt)
    h.expect(len(stats_seen) >= 2, "不同套装数值卡存在差异（观察到 %d 种）" % len(stats_seen))
    # live 行（view/tier/focus）仅引擎实时时渲染，需在此用例内全部点击以保覆盖
    if live:
        pre_live = h.assertions
        h.wait_js("""() => document.querySelectorAll('#screen button[data-eq3d-row="view"]').length >= 2""", label="视图切换按钮渲染")
        for key in _eq_keys(h, "view"):
            h.click(key, settle=0.06)
            h.expect_eq(_eq_active(h)["view"], key.split("equip-view-")[1], key + " 视图选中态")
        for key in _eq_keys(h, "tier"):
            h.click(key, settle=0.06)
            h.expect_eq(_eq_active(h)["tier"], key.split("equip-tier-")[1], key + " 件数选中态")
            h.expect_eq(h.js("() => { try { return XY.Equip3D.info().tier; } catch(e){ return null; } }"), int(key.split("equip-tier-")[1]), key + " 引擎 tier 同步")
        for key in _eq_keys(h, "focus"):
            h.click(key, settle=0.06)
            h.expect_eq(_eq_active(h)["focus"], key.split("equip-focus-")[1], key + " 特写选中态")
        tris = h.js("() => { try { return XY.Equip3D.stats().tris; } catch(e){ return 0; } }")
        h.expect(0 < tris <= 30000, "实时段三角面预算 stats().tris<=30000（实际 %r）" % tris)
        # M7：live 分支实际观察到（执行）的断言条数应 >= 1，证明未静默跳过
        h.expect(h.assertions - pre_live >= 1, "equip_codex_rich live 分支断言条数应>=1（实际 %d）" % (h.assertions - pre_live))
    else:
        # M7：WebGL 不可用 / enabled()=false 时 view/tier/focus 未执行 → 显式计入未验证，不静默记 passed
        h.mark_unverified("equip_codex_rich: 引擎 enabled()=false（WebGL 不可用），view/tier/focus live 断言未执行")
    h.expect_eq(len(h.page_errors), 0, "无页面异常")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("equip_codex_nav", "rich", "万象套装图鉴导航层级（最多跳一次）：home→world→equipCodex，分段壳+底栏常驻+XY.Native.onBack×2 逐级回 home")
def equip_codex_nav(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goEquip", settle=0.12)
    h.wait_title("套装图鉴")
    # 条件 1 分段壳：同页分段面板（未新开二级子页面）
    h.expect_eq(h.js("() => { const p=document.querySelector('#screen .panel'); return p?p.dataset.view:null; }"), "套装", "分段壳 data-view=套装")
    # 条件 2 底栏常驻：tabbar 存在且万象高亮
    h.expect_eq(h.js("() => !!document.querySelector('#screen nav.tabbar')"), True, "套装图鉴页底栏常驻")
    h.expect_eq(h.js("() => { const b=document.querySelector('#screen nav.tabbar button.on'); return b?b.getAttribute('data-do'):null; }"), "tab:world", "底栏高亮万象")
    # 条件 3 返回链：XY.Native.onBack 逐级 sub→world→home
    h.expect_eq(h.js("() => XY.Native.onBack()"), "handled", "第一次返回被处理")
    h.wait_title("万象")
    h.expect_eq(h.js("() => !!document.querySelector('#screen nav.tabbar')"), True, "返回万象底栏仍常驻")
    h.expect_eq(h.js("() => XY.Native.onBack()"), "handled", "第二次返回被处理")
    h.wait_title("一路向西")
    h.expect_eq(h.js("() => !!document.querySelector('#screen nav.tabbar')"), True, "回到山门底栏常驻")


@case("equip_codex_fallback", "rich", "万象套装图鉴降级：__xyEquip3d=false 时隐藏 live 行、分段六宫格非空（含 svg 无 canvas）、9 套切换、无页面异常")
def equip_codex_fallback(h):
    h.wait_title("一路向西")
    h.set_equip3d(False)
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goEquip", settle=0.15)
    h.wait_title("套装图鉴")
    h.expect_eq(h.js("() => { try { return XY.Equip3D.enabled(); } catch(e){ return true; } }"), False, "禁用开关后 enabled()=false")
    h.expect_eq(h.js("""() => !!document.querySelector('#screen .seg.on[data-eq3d-row="view"]')"""), False, "降级态隐藏视图 live 行")
    h.expect_eq(h.js("""() => !!document.querySelector('#screen button[data-eq3d-row="focus"]')"""), False, "降级态隐藏特写 live 行")
    for key in _eq_keys(h, "set"):
        h.click(key, settle=0.06)
        h.wait_title("套装图鉴")
        fb = h.js(
            """() => { const s=document.querySelector('#screen .eq3d-stage');
              return { n:(s?s.textContent:'').trim().length, svg: !!(s&&s.querySelector('svg')), canvas: !!(s&&s.querySelector('canvas')) }; }"""
        )
        h.expect(fb["n"] > 0, key + " 降级分段文本非空")
        h.expect_eq(fb["svg"], True, key + " 降级含 svg 图标")
        h.expect_eq(fb["canvas"], False, key + " 降级无 canvas")
    h.expect_eq(len(h.page_errors), 0, "无页面异常")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")
