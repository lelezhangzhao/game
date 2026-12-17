"""装备与套装用例：九槽切换、换装比较、强化、一键强化、预设。"""
import re

from .cases import (
    case, inner_text, bag_row, eq_title, label_of, clear_toast, has_key,
    wait_title, btn_disabled,
)


def _open_bag(h):
    h.wait_title("一路向西")
    h.click("do:bag", settle=0.1)
    h.expect_eq(eq_title(h), "装备 · 九槽", "装备页标题")


def _slot_items_js():
    return (
        "() => { const s = XY.State.get(); const out = {};"
        " XY.SLOTS.forEach(sl => { const b = s.slots[sl.id]; const it = b.items[0];"
        " out[sl.id] = { lv: b.lv, equipped: b.equipped, n: b.items.length,"
        " name: it ? XY.QUALITY[it.q].name + ' · ' + it.name : '' }; }); return out; }"
    )


@case("bag_gear_compare", "geared", "九槽切换、角色展示与换装比较装备")
def bag_gear_compare(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 50000", "装备页银两")
    h.expect_eq(h.attr(".eq-stage", "data-slot"), "head", "默认选中头槽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "头槽在穿")

    hero_names = h.js("() => { const o = {}; XY.HERO_ORDER.forEach(id => o[id] = XY.HEROES[id].name); return o; }")
    for hid in ["tang", "wukong", "bajie", "sha"]:
        h.click("bag:hero:" + hid, settle=0.04)
        h.expect_eq(
            h.js("() => document.querySelector('.eq-hero-chip.on').dataset.bag"),
            "hero:" + hid,
            hid + " 角色高亮",
        )
        h.expect_eq(h.attr(".eq-stage .eq-hero img", "alt"), hero_names[hid], hid + " 立绘")

    serial = h.js(
        "() => { const s = XY.State.get(); return XY.SLOTS.map(sl => {"
        " const b = s.slots[sl.id], it = b.items[b.equipped];"
        " return { id: sl.id, name: it ? XY.QUALITY[it.q].name + ' · ' + it.name : sl.name + '槽为空' }; }); }"
    )
    for row in serial:
        sid = row["id"]
        h.click("bag:slot:" + sid, settle=0.03)
        h.expect_eq(h.attr(".eq-stage", "data-slot"), sid, sid + " 槽选中")
        h.expect_eq(inner_text(h, ".eq-detail strong"), row["name"], sid + " 槽详情")
    h.click("bag:slot:head", settle=0.03)

    h.click("bag:compare", settle=0.06)
    h.expect_eq(eq_title(h), "比较 · 头槽", "比较页标题")
    h.expect_eq(label_of(h, "bag:item:0"), "良 · 毗卢帽 · 防装", "备选 0")
    h.expect_eq(label_of(h, "bag:item:1"), "灵 · 锦襕帽 · 物攻", "备选 1")
    h.expect_in("灵 · 锦襕帽", inner_text(h, ".bag-card.alt"), "默认候选")
    h.click("bag:item:0", settle=0.04)
    h.expect(btn_disabled(h, "bag:equip"), "已穿项确认应禁用")
    clear_toast(h)
    h.click_disabled("bag:equip", check_state=True)
    h.click("bag:item:1", settle=0.04)
    h.expect(not btn_disabled(h, "bag:equip"), "换装项确认应可点")
    h.click("bag:equip", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "换上后回装备页")
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 1, "头槽装备索引")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换上锦襕帽")

    h.click("bag:compare", settle=0.06)
    h.expect_eq(label_of(h, "bag:item:0"), "良 · 毗卢帽 · 防装", "再次比较备选 0")
    h.expect_in("良 · 毗卢帽", inner_text(h, ".bag-card.alt"), "默认候选为在穿另一件")
    h.click("bag:equip", settle=0.06)
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 0, "换回旧帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "换回毗卢帽")

    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_enhance", "enhance_test", "单次强化：符档选择、成功与失败、消耗与提示")
def bag_enhance(h):
    _open_bag(h)
    h.click("bag:enhance", settle=0.06)
    h.expect_eq(eq_title(h), "强化 · 头槽", "强化页标题")
    focus = inner_text(h, ".bag-dark.focus")
    h.expect_in("+ 40", focus, "当前强化等级")
    h.expect_in("→　+ 41", focus, "下一等级")
    base = h.js("() => XY.State.enhanceRate(40) + '%'")
    h.expect_eq(bag_row(h, "基础成功率"), base, "基础成功率")
    h.expect_eq(bag_row(h, "本次成功率"), base, "初始本次成功率")
    h.expect_eq(bag_row(h, "持有 / 消耗"), "50000 / 586 两", "初始消耗")

    for t in [0, 5, 10, 20, 30, 50]:
        h.click("bag:tier:%d" % t, settle=0.03)
        h.expect(
            h.js("(t) => document.querySelector('[data-bag=\"tier:' + t + '\"]').classList.contains('chosen')", t),
            "符档 %d 应高亮" % t,
        )
        want = h.js("(t) => XY.State.enhanceRate(40, t) + '%'", t)
        h.expect_eq(bag_row(h, "本次成功率"), want, "符档 %d 成功率" % t)
    h.click("bag:tier:5", settle=0.03)

    h.set_random(0)
    h.click("bag:up", settle=0.08)
    h.expect_toast("强化成功 · +41")
    h.expect_in("强化成功 · +41", inner_text(h, ".bag-dark.focus"), "成功浮层文案")
    h.expect_in("强化成功 · +41", h.text("#screen [aria-live=\"polite\"]"), "成功 aria-live")
    s = h.state()
    h.expect_eq(s["slots"]["head"]["lv"], 41, "强化后等级")
    h.expect_eq(s["silver"], 49414, "成功后银两")
    h.expect_eq(s["charms"]["5"], 0, "消耗 5% 符")
    h.expect(
        h.js("() => document.querySelector('[data-bag=\"tier:0\"]').classList.contains('chosen')"),
        "符耗尽后回落到不用符",
    )
    h.expect_eq(label_of(h, "bag:tier:5"), "5% ×0", "5% 符耗尽标签")

    h.set_random(0.999)
    h.click("bag:up", settle=0.08)
    h.expect_toast("强化失败，等级保留 · +41")
    h.expect_in("强化失败，等级保留", inner_text(h, ".bag-dark.focus"), "失败浮层文案")
    h.expect_in("强化失败，等级保留 · +41", h.text("#screen [aria-live=\"polite\"]"), "失败 aria-live")
    s = h.state()
    h.expect_eq(s["slots"]["head"]["lv"], 41, "失败不掉级")
    h.expect_eq(s["silver"], 48806, "失败仍扣银两")

    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "返回装备页")
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+41", "九槽槽位等级")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 48806", "装备页银两同步")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_auto_confirm", "geared", "一键强化九槽与本槽连强：确认框、取消与执行结果")
def bag_auto_confirm(h):
    _open_bag(h)
    h.expect_eq(
        h.attr(".eq-cta", "aria-label"),
        "一键强化全部九槽：先补齐再各强 1 次",
        "一键强化说明",
    )
    h.expect_eq(inner_text(h, ".eq-cta small"), "补齐 +0→+2 后齐强 · 最多 50000 两 · 不含符", "一键强化副标")
    h.expect_eq(h.attr(".eq-all", "aria-label"), "本槽连强：头槽", "本槽连强说明")

    h.click("bag:auto", settle=0.05)
    h.expect_eq(
        inner_text(h, ".eq-confirm span"),
        "九槽齐强：先补齐 +0→+2，再九槽各强 1 次 · 最多 50000 两 · 不含强化符",
        "九槽确认文案",
    )
    h.click("bag:auto:cancel", settle=0.05)
    h.expect(not has_key(h, "bag:auto:ok"), "取消后确认框消失")
    before_state = h.state()
    h.expect_eq(before_state["slots"]["head"]["lv"], 2, "取消不改头槽等级")
    h.expect_eq(before_state["silver"], 50000, "取消不扣银两")

    h.click("bag:autoslot", settle=0.05)
    h.expect_eq(
        inner_text(h, ".eq-confirm span"),
        "本槽强化将花最多 50000 两 · 不含强化符",
        "本槽确认文案",
    )
    h.click("bag:auto:cancel", settle=0.05)
    h.expect(not has_key(h, "bag:auto:ok"), "取消本槽确认")

    h.set_random(0)
    h.click("bag:auto", settle=0.05)
    h.click("bag:auto:ok", settle=0.1)
    expect_all = "九槽齐强：补齐 +0→+2（升 15 · 尝试 15）· 一轮成功 9/9 · 花 623 两"
    h.expect_toast(expect_all)
    h.expect_eq(inner_text(h, ".eq-msg"), expect_all, "九槽结果文案")
    s = h.state()
    for sid, box in s["slots"].items():
        h.expect_eq(box["lv"], 3, "九槽强化后 " + sid)
    h.expect_eq(s["silver"], 49377, "九槽强化后银两")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 49377", "银两显示同步")

    h.click("bag:autoslot", settle=0.05)
    h.expect_eq(
        inner_text(h, ".eq-confirm span"),
        "本槽强化将花最多 49377 两 · 不含强化符",
        "本槽二次确认文案",
    )
    h.click("bag:auto:ok", settle=0.12)
    toast = h.toast_now()
    msg = inner_text(h, ".eq-msg")
    h.expect_eq(msg, toast, "本槽结果文案与 toast 一致")
    m = re.match(r"^强化成功 \+3 → \+(\d+)（成功 (\d+) 次 / 尝试 (\d+) 次 · 花 (\d+) 两）$", msg or "")
    h.expect(bool(m), "本槽连强文案格式: %r" % msg)
    lv, ups, tries, spend = [int(x) for x in m.groups()]
    s = h.state()
    h.expect_eq(ups, tries, "全成功时成功数等于尝试数")
    h.expect_eq(lv, 3 + ups, "头槽等级=起始+成功数")
    h.expect_eq(s["slots"]["head"]["lv"], lv, "头槽实际等级")
    h.expect_eq(s["silver"], 49377 - spend, "本槽花费扣减")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 %d" % s["silver"], "本槽银两显示")
    for sid in ["body", "shoe", "weapon", "neck", "ring", "relic", "mount", "pet"]:
        h.expect_eq(s["slots"][sid]["lv"], 3, "其他槽不受本槽连强影响 " + sid)

    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_low_silver", "low_silver", "银两不足时自动停止、对齐中途停止与强化按钮禁用")
def bag_low_silver(h):
    _open_bag(h)
    h.set_random(0)
    h.click("bag:autoslot", settle=0.1)
    expect_slot = "强化成功 +0 → +3（成功 3 次 / 尝试 3 次 · 花 76 两）"
    h.expect_toast(expect_slot)
    h.expect_eq(inner_text(h, ".eq-msg"), expect_slot, "低银两本槽文案")
    s = h.state()
    h.expect_eq(s["slots"]["head"]["lv"], 3, "本槽连强等级")
    h.expect_eq(s["silver"], 24, "本槽连强余银")

    h.click("bag:auto", settle=0.1)
    expect_all = "对齐中：+0→+0（目标 +3）· 尝试 1 次 · 升 1 · 花 18 两 · 银两不足已停"
    h.expect_toast(expect_all)
    h.expect_eq(inner_text(h, ".eq-msg"), expect_all, "低银两九槽文案")
    s = h.state()
    h.expect_eq(s["slots"]["body"]["lv"], 1, "补齐首个槽升级")
    h.expect_eq(s["slots"]["head"]["lv"], 3, "已选中的头槽不变")
    h.expect_eq(s["silver"], 6, "九槽余银")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 6", "银两显示")

    h.click("bag:enhance", settle=0.06)
    h.expect_eq(eq_title(h), "强化 · 头槽", "强化页标题")
    h.expect_eq(bag_row(h, "持有 / 消耗"), "6 / 41 两", "银两不足消耗")
    h.expect(btn_disabled(h, "bag:up"), "银两不足强化按钮禁用")
    clear_toast(h)
    h.click_disabled("bag:up", check_state=True)
    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "返回装备页")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_presets", "preset_saved", "套装预设：覆盖、保存、一键换套与空位保留")
def bag_presets(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "默认在穿")
    h.click("bag:presets", settle=0.06)
    h.expect_eq(eq_title(h), "套装 · 预设", "预设页标题")
    h.expect_eq(label_of(h, "bag:store:0"), "覆盖为当前", "已存预设按钮")
    h.expect_eq(label_of(h, "bag:store:1"), "保存当前", "空预设按钮 1")
    h.expect_eq(label_of(h, "bag:store:2"), "保存当前", "空预设按钮 2")
    h.expect(not btn_disabled(h, "bag:apply:0"), "已存预设可换套")
    clear_toast(h)
    h.click_disabled("bag:apply:1", check_state=True)
    h.click_disabled("bag:apply:2", check_state=True)

    h.click("bag:apply:0", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "换套后回装备页")
    h.expect_toast("已换套，空位保留原穿戴")
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 0, "预设甲换回旧帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "换套后详情")

    h.click("bag:compare", settle=0.06)
    h.click("bag:item:1", settle=0.04)
    h.click("bag:equip", settle=0.06)
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 1, "比较换回锦襕帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换回锦襕帽详情")

    expected = h.js(
        "() => { const s = XY.State.get(), o = {};"
        " XY.SLOTS.forEach(sl => { const b = s.slots[sl.id]; const it = b.items[b.equipped];"
        " if (it) o[sl.id] = it.uid; }); return o; }"
    )
    h.expect_eq(set(expected.keys()), {"head", "body", "shoe", "weapon", "neck", "ring", "relic", "mount", "pet"}, "预设记录槽位")
    h.expect_eq(expected["head"], 902, "头槽当前在穿锦襕帽")
    h.click("bag:presets", settle=0.06)
    for i in range(3):
        h.click("bag:store:%d" % i, settle=0.06)
        h.expect_toast("已记录当前穿戴")
        h.expect_eq(h.state()["presets"][i], expected, "预设 %d 记录" % i)

    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "预设页脚返回")
    h.click("bag:presets", settle=0.06)
    h.click("bag:apply:1", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "换套乙回装备页")
    h.expect_toast("已换套，空位保留原穿戴")
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 1, "预设乙恢复锦襕帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换套乙详情")
    h.click("bag:presets", settle=0.06)
    h.click("bag:apply:2", settle=0.06)
    h.expect_eq(h.state()["slots"]["head"]["equipped"], 1, "预设丙恢复锦襕帽")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_maxed_disabled", "maxed", "九槽满级时一键强化与强化按钮禁用")
def bag_maxed_disabled(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-cta small"), "九槽已满级", "满级副标")
    clear_toast(h)
    h.click_disabled("bag:auto", check_state=True)
    h.click_disabled("bag:autoslot", check_state=True)

    h.click("bag:enhance", settle=0.06)
    h.expect_eq(eq_title(h), "强化 · 头槽", "强化页标题")
    focus = inner_text(h, ".bag-dark.focus")
    h.expect_in("+ 120", focus, "满级等级")
    h.expect_in("已满级", focus, "满级文案")
    h.expect_eq(bag_row(h, "基础成功率"), "—", "满级基础成功率")
    h.expect_eq(bag_row(h, "本次成功率"), "—", "满级本次成功率")
    h.expect_eq(bag_row(h, "持有 / 消耗"), "50000 / 0 两", "满级消耗")
    h.expect(btn_disabled(h, "bag:up"), "满级强化按钮禁用")
    clear_toast(h)
    h.click_disabled("bag:up", check_state=True)
    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 九槽", "返回装备页")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")
