"""装备与套装用例：十槽切换、换装比较、强化、一键强化、预设。"""
import re

from .cases import (
    case, inner_text, bag_row, eq_title, label_of, clear_toast, has_key,
    wait_title, btn_disabled,
)


def _open_bag(h):
    h.wait_title("一路向西")
    h.click("do:bag", settle=0.1)
    h.expect_eq(eq_title(h), "装备 · 十槽", "装备页标题")


def _slot_items_js():
    return (
        "() => { const s = XY.State.get(); const out = {};"
        " XY.SLOTS.forEach(sl => { const b = s.heroGear.tang.slots[sl.id]; const it = b.items[0];"
        " out[sl.id] = { lv: b.lv, equipped: b.equipped, n: b.items.length,"
        " name: it ? XY.QUALITY[it.q].name + ' · ' + it.name : '' }; }); return out; }"
    )


@case("bag_gear_compare", "geared", "十槽左右各 5 格布局、角色全身立绘与换装比较装备")
def bag_gear_compare(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 50000", "装备页银两")
    h.expect_eq(inner_text(h, ".eq-share"), "每人独立十槽", "角色栏独立十槽提示")
    h.expect_eq(h.attr(".eq-stage", "data-slot"), "head", "默认选中头槽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "头槽在穿")

    layout = h.js("""() => {
      const stage = document.querySelector('.eq-stage');
      const ring = document.querySelector('.eq-ring');
      const hero = document.querySelector('.eq-ring .eq-hero');
      const sr = stage.getBoundingClientRect();
      const hr = hero ? hero.getBoundingClientRect() : null;
      const slots = Array.from(document.querySelectorAll('.eq-ring .eq-slot')).map(el => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.slot, x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
      });
      const overlaps = [];
      for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i], b = slots[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
        if (ox > 0.5 && oy > 0.5) overlaps.push(a.id + '+' + b.id);
      }
      const img = document.querySelector('.eq-ring .eq-hero img');
      const svgs = document.querySelectorAll('.eq-ring .eq-glyph svg');
      return {
        n: slots.length, slots, overlaps,
        hero: hr ? { x: hr.left, y: hr.top, w: hr.width, h: hr.height } : null,
        stage: { l: sr.left, t: sr.top, r: sr.right, b: sr.bottom },
        glyphs: svgs.length,
        iconViewBox: svgs.length ? svgs[0].getAttribute('viewBox') : '',
        defs: !!document.querySelector('.eq-defs #eqInk') && !!document.querySelector('.eq-defs #eqSh'),
        heroIsSvg: !!img && img.src.startsWith('data:image/svg+xml'),
        overflowX: document.documentElement.scrollWidth <= window.innerWidth + 0.5,
        stageOverflow: stage.scrollWidth <= stage.clientWidth + 0.5 && ring.scrollWidth <= ring.clientWidth + 0.5,
      };
    }""")
    h.expect_eq(layout["n"], 10, "两列十槽数量")
    h.expect_eq(layout["overlaps"], [], "十槽不应重叠")
    h.expect_eq(layout["glyphs"], 10, "十槽图标 SVG 数量")
    h.expect_eq(layout["iconViewBox"], "0 0 64 64", "水墨图标视框")
    h.expect(layout["defs"], "共享水墨/金箔 defs 应就位")
    h.expect(layout["heroIsSvg"], "全身立绘应为 SVG")
    h.expect(bool(layout["hero"]), "两列之间应有全身立绘容器")
    for slot in layout["slots"]:
        h.expect(abs(slot["w"] - 60) <= 0.6 and abs(slot["h"] - 60) <= 0.6, "槽 %s 尺寸应为 60×60，实际 %.1f×%.1f" % (slot["id"], slot["w"], slot["h"]))
        h.expect(
            slot["x"] >= layout["stage"]["l"] - 1 and slot["right"] <= layout["stage"]["r"] + 1
            and slot["y"] >= layout["stage"]["t"] - 1 and slot["bottom"] <= layout["stage"]["b"] + 1,
            "槽 %s 应在舞台内" % slot["id"],
        )
    by_id = {slot["id"]: slot for slot in layout["slots"]}
    hero = layout["hero"]
    for sid in ["head", "neck", "body", "ring", "shoe"]:
        h.expect(by_id[sid]["right"] <= hero["x"] + 1, "左列 %s 应在立绘左侧" % sid)
    for sid in ["weapon", "relic", "pet", "ring2", "mount"]:
        h.expect(by_id[sid]["x"] >= hero["x"] + hero["w"] - 1, "右列 %s 应在立绘右侧" % sid)
    h.expect(layout["overflowX"] and layout["stageOverflow"], "两列十槽布局不应横向溢出")

    hero_names = h.js("() => { const o = {}; XY.HERO_ORDER.forEach(id => o[id] = XY.HEROES[id].name); return o; }")
    for hid in ["tang", "wukong", "bajie", "sha"]:
        h.click("bag:hero:" + hid, settle=0.04)
        h.expect_eq(
            h.js("() => document.querySelector('.eq-hero-chip.on').dataset.bag"),
            "hero:" + hid,
            hid + " 角色高亮",
        )
        h.expect_eq(h.attr(".eq-stage .eq-hero img", "alt"), hero_names[hid], hid + " 立绘")

    h.click("bag:hero:tang", settle=0.04)
    h.expect_eq(
        h.js("() => document.querySelector('.eq-hero-chip.on').dataset.bag"),
        "hero:tang",
        "回到唐僧再校验十槽",
    )

    serial = h.js(
        "() => { const s = XY.State.get(); return XY.SLOTS.map(sl => {"
        " const b = s.heroGear.tang.slots[sl.id], it = b.items[b.equipped];"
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
    h.expect_eq(eq_title(h), "装备 · 十槽", "换上后回装备页")
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 1, "头槽装备索引")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换上锦襕帽")

    h.click("bag:compare", settle=0.06)
    h.expect_eq(label_of(h, "bag:item:0"), "良 · 毗卢帽 · 防装", "再次比较备选 0")
    h.expect_in("良 · 毗卢帽", inner_text(h, ".bag-card.alt"), "默认候选为在穿另一件")
    h.click("bag:equip", settle=0.06)
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 0, "换回旧帽")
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
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], 41, "强化后等级")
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
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], 41, "失败不掉级")
    h.expect_eq(s["silver"], 48806, "失败仍扣银两")

    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "返回装备页")
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+41", "十槽槽位等级")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 48806", "装备页银两同步")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_auto_run", "geared", "一键强化十槽直接执行（无确认框）与本槽连强确认执行")
def bag_auto_run(h):
    _open_bag(h)
    h.expect_eq(
        h.attr(".eq-cta", "aria-label"),
        "一键强化全部十槽：先补齐再各强 1 次",
        "一键强化说明",
    )
    h.expect_eq(inner_text(h, ".eq-cta small"), "补齐 +0→+2 后齐强 · 最多 50000 两 · 不含符", "一键强化副标")
    h.expect_eq(h.attr(".eq-all", "aria-label"), "本槽连强：头槽", "本槽连强说明")

    h.set_random(0)
    h.click("bag:auto", settle=0.1)
    h.expect(not has_key(h, "bag:auto:ok"), "一键强化直接执行不出现确认框")
    expect_all = "十槽齐强：补齐 +0→+2（升 17 · 尝试 17）· 一轮成功 10/10 · 花 699 两"
    h.expect_toast(expect_all)
    h.expect_eq(inner_text(h, ".eq-msg"), expect_all, "十槽结果文案")
    s = h.state()
    for sid, box in s["heroGear"]["tang"]["slots"].items():
        h.expect_eq(box["lv"], 3, "十槽强化后 " + sid)
    h.expect_eq(s["silver"], 49301, "十槽强化后银两")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 49301", "银两显示同步")

    h.click("bag:autoslot", settle=0.05)
    h.expect_eq(
        inner_text(h, ".eq-confirm span"),
        "本槽强化将花最多 49301 两 · 不含强化符",
        "本槽确认文案",
    )
    h.click("bag:auto:cancel", settle=0.05)
    h.expect(not has_key(h, "bag:auto:ok"), "取消本槽确认")
    before_state = h.state()
    h.expect_eq(before_state["heroGear"]["tang"]["slots"]["head"]["lv"], 3, "取消不改头槽等级")
    h.expect_eq(before_state["silver"], 49301, "取消不扣银两")

    h.click("bag:autoslot", settle=0.05)
    h.expect_eq(
        inner_text(h, ".eq-confirm span"),
        "本槽强化将花最多 49301 两 · 不含强化符",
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
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], lv, "头槽实际等级")
    h.expect_eq(s["silver"], 49301 - spend, "本槽花费扣减")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 %d" % s["silver"], "本槽银两显示")
    for sid in ["body", "shoe", "weapon", "neck", "ring", "ring2", "relic", "mount", "pet"]:
        h.expect_eq(s["heroGear"]["tang"]["slots"][sid]["lv"], 3, "其他槽不受本槽连强影响 " + sid)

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
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], 3, "本槽连强等级")
    h.expect_eq(s["silver"], 24, "本槽连强余银")

    h.click("bag:auto", settle=0.1)
    expect_all = "对齐中：+0→+0（目标 +3）· 尝试 1 次 · 升 1 · 花 18 两 · 银两不足已停"
    h.expect_toast(expect_all)
    h.expect_eq(inner_text(h, ".eq-msg"), expect_all, "低银两十槽文案")
    s = h.state()
    h.expect_eq(s["heroGear"]["tang"]["slots"]["body"]["lv"], 1, "补齐首个槽升级")
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], 3, "已选中的头槽不变")
    h.expect_eq(s["silver"], 6, "十槽余银")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 6", "银两显示")

    h.click("bag:enhance", settle=0.06)
    h.expect_eq(eq_title(h), "强化 · 头槽", "强化页标题")
    h.expect_eq(bag_row(h, "持有 / 消耗"), "6 / 41 两", "银两不足消耗")
    h.expect(btn_disabled(h, "bag:up"), "银两不足强化按钮禁用")
    clear_toast(h)
    h.click_disabled("bag:up", check_state=True)
    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "返回装备页")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_hero_gear", "geared", "每个角色独立十槽：切角色强化、换装与预设互不影响")
def bag_hero_gear(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-share"), "每人独立十槽", "角色栏独立十槽提示")
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["lv"], 2, "唐僧初始头槽 +2")
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+2", "唐僧头槽槽位等级")

    h.click("bag:hero:wukong", settle=0.05)
    h.expect_eq(
        h.js("() => document.querySelector('.eq-hero-chip.on').dataset.bag"),
        "hero:wukong",
        "切到孙悟空",
    )
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "孙悟空自己的一套装备")
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+2", "孙悟空头槽独立等级")

    h.click("bag:enhance", settle=0.06)
    h.expect_eq(eq_title(h), "强化 · 头槽", "强化页标题")
    h.expect_in("孙悟空 · 头槽", inner_text(h, ".bag-dark.focus"), "强化焦点带当前角色")
    h.expect_in("强化等级跟着角色与槽位走", inner_text(h, ".bag-card.alt"), "强化说明按角色")
    silver_before = h.state()["silver"]
    h.set_random(0)
    h.click("bag:up", settle=0.08)
    h.expect_toast("强化成功 · +3")
    s = h.state()
    h.expect_eq(s["heroGear"]["wukong"]["slots"]["head"]["lv"], 3, "孙悟空头槽 +3")
    h.expect_eq(s["heroGear"]["tang"]["slots"]["head"]["lv"], 2, "唐僧头槽不受影响")
    h.expect(s["silver"] < silver_before, "强化扣除银两")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 %d" % s["silver"], "装备页银两同步")
    h.click("bag:back:top", settle=0.06)
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+3", "孙悟空槽位显示 +3")

    h.click("bag:hero:tang", settle=0.05)
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+2", "切回唐僧仍为 +2")
    h.click("bag:hero:wukong", settle=0.05)
    h.click("bag:compare", settle=0.06)
    h.click("bag:item:1", settle=0.04)
    h.click("bag:equip", settle=0.06)
    h.expect_eq(h.state()["heroGear"]["wukong"]["slots"]["head"]["equipped"], 1, "孙悟空换上锦襕帽")
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 0, "唐僧穿戴不受影响")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "孙悟空详情同步")
    h.expect_eq(h.state()["heroGear"]["wukong"]["slots"]["head"]["items"][1]["uid"], 912, "孙悟空独立 uid")

    h.click("bag:presets", settle=0.06)
    h.expect_eq(eq_title(h), "套装 · 预设", "预设页标题")
    h.expect_eq(inner_text(h, ".bag-card strong"), "预设 · 甲 · 孙悟空", "预设卡片带角色名")
    h.click("bag:store:0", settle=0.06)
    h.expect_toast("已记录当前穿戴")
    h.expect_eq(h.state()["heroGear"]["wukong"]["presets"][0]["head"], 912, "孙悟空预设记录自己的锦襕帽")
    h.expect_eq(h.state()["heroGear"]["tang"]["presets"], [None, None, None], "唐僧预设仍为空")

    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "预设页脚返回装备页")
    h.click("bag:hero:tang", settle=0.05)
    h.click("bag:presets", settle=0.06)
    h.expect_eq(inner_text(h, ".bag-card strong"), "预设 · 甲 · 唐僧", "唐僧预设卡片带角色名")
    h.expect_eq(label_of(h, "bag:store:0"), "保存当前", "唐僧预设 0 仍为空")
    h.expect(btn_disabled(h, "bag:apply:0"), "唐僧预设 0 不可换套")
    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "返回装备页")
    h.expect_eq(inner_text(h, ".eq-slot.chosen .eq-lv"), "+2", "唐僧头槽仍为 +2")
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
    h.expect_eq(eq_title(h), "装备 · 十槽", "换套后回装备页")
    h.expect_toast("已换套，空位保留原穿戴")
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 0, "预设甲换回旧帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "良 · 毗卢帽", "换套后详情")

    h.click("bag:compare", settle=0.06)
    h.click("bag:item:1", settle=0.04)
    h.click("bag:equip", settle=0.06)
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 1, "比较换回锦襕帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换回锦襕帽详情")

    expected = h.js(
        "() => { const s = XY.State.get(), o = {};"
        " XY.SLOTS.forEach(sl => { const b = s.heroGear.tang.slots[sl.id]; const it = b.items[b.equipped];"
        " if (it) o[sl.id] = it.uid; }); return o; }"
    )
    h.expect_eq(set(expected.keys()), {"head", "body", "shoe", "weapon", "neck", "ring", "ring2", "relic", "mount", "pet"}, "预设记录槽位")
    h.expect_eq(expected["head"], 902, "头槽当前在穿锦襕帽")
    h.click("bag:presets", settle=0.06)
    for i in range(3):
        h.click("bag:store:%d" % i, settle=0.06)
        h.expect_toast("已记录当前穿戴")
        h.expect_eq(h.state()["heroGear"]["tang"]["presets"][i], expected, "预设 %d 记录" % i)

    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "预设页脚返回")
    h.click("bag:presets", settle=0.06)
    h.click("bag:apply:1", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "换套乙回装备页")
    h.expect_toast("已换套，空位保留原穿戴")
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 1, "预设乙恢复锦襕帽")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "灵 · 锦襕帽", "换套乙详情")
    h.click("bag:presets", settle=0.06)
    h.click("bag:apply:2", settle=0.06)
    h.expect_eq(h.state()["heroGear"]["tang"]["slots"]["head"]["equipped"], 1, "预设丙恢复锦襕帽")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_slot_sets", "slot_sets", "槽位套装：衣/链/戒各 10 套、图录页、双戒共鸣与比较页槽套变化")
def bag_slot_sets(h):
    _open_bag(h)
    h.expect(has_key(h, "bag:sets"), "装备页底栏应有图录入口")
    h.click("bag:slot:body", settle=0.03)
    detail = inner_text(h, ".eq-detail")
    h.expect_in("取经人套", detail, "详情保留原卷主题套")
    h.expect_in("衣装「蝉衣」二阶", detail, "详情显示槽位套装与阶位")
    h.expect_in("生命+30 · 防御+7", detail, "详情显示槽位套装当前加成")

    h.click("bag:compare", settle=0.06)
    h.expect_eq(eq_title(h), "比较 · 衣槽", "比较页标题")
    h.expect_eq(bag_row(h, "槽位套装"), "衣装「蝉衣」二阶 → 衣装「玄甲」一阶", "比较页槽位套装变化")
    h.click("bag:back:top", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "比较返回装备页")

    h.click("bag:slot:ring", settle=0.03)
    h.expect_in("戒指「凌霄」三阶·共鸣", inner_text(h, ".eq-detail"), "双戒同套详情共鸣三阶")
    h.click("bag:slot:ring2", settle=0.03)
    h.expect_in("戒指「凌霄」三阶·共鸣", inner_text(h, ".eq-detail"), "右戒同样显示共鸣三阶")

    h.click("bag:sets", settle=0.06)
    h.expect_eq(eq_title(h), "套装 · 图录", "图录页标题")
    h.expect_eq(inner_text(h, ".bag-card strong"), "槽位套装图录　4 / 30", "图录已得统计")
    stats = h.js("""() => {
      const rows = Array.from(document.querySelectorAll('.eq-set-row'));
      const groups = {};
      document.querySelectorAll('.eq-set-group').forEach(g => {
        groups[g.dataset.group] = {
          title: (g.querySelector(':scope > strong').textContent || '').trim(),
          rows: g.querySelectorAll('.eq-set-row').length,
        };
      });
      const owned = rows.filter(r => r.classList.contains('owned')).map(r => r.dataset.sset);
      return { n: rows.length, groups, owned, divRows: rows.every(r => r.tagName === 'DIV') };
    }""")
    h.expect_eq(stats["n"], 30, "图录 30 套")
    h.expect_eq(sorted(stats["owned"]), ["sb01", "sb02", "sn01", "sr01"], "已得槽位套装")
    h.expect(stats["divRows"], "图录行应为 div（不新增按钮）")
    h.expect_eq(stats["groups"]["body"], {"title": "衣装 · 2 / 10", "rows": 10}, "衣装分组")
    h.expect_eq(stats["groups"]["neck"], {"title": "项链 · 1 / 10", "rows": 10}, "项链分组")
    h.expect_eq(stats["groups"]["ring"], {"title": "戒指 · 1 / 10", "rows": 10}, "戒指分组")
    h.expect_eq(inner_text(h, '.eq-set-row[data-sset="sb01"] strong'), "蝉衣套已得 ×1", "蝉衣已得")
    h.expect_eq(inner_text(h, '.eq-set-row[data-sset="sb03"] strong'), "虎纹套未得", "未得行")
    h.expect_eq(inner_text(h, '.eq-set-row[data-sset="sr01"] strong'), "凌霄套已得 ×2", "双戒同名套计两件")
    h.expect_eq(inner_text(h, '.eq-set-row[data-sset="sb01"] small'), "一阶 生命+30 · 二阶 防御+7 · 三阶 治疗+6%", "图录三阶加成")
    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "图录页脚返回装备页")

    h.click("bag:presets", settle=0.06)
    h.expect_in("槽位套装", inner_text(h, ".bag-dark"), "预设页槽位套装摘要")
    h.expect_in("衣 蝉衣二阶", inner_text(h, ".bag-dark"), "预设页衣装摘要")
    h.expect_in("左戒 凌霄三阶", inner_text(h, ".bag-dark"), "预设页双戒摘要")
    h.click("bag:back:foot", settle=0.06)
    h.expect_eq(eq_title(h), "装备 · 十槽", "预设页脚返回")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")


@case("bag_maxed_disabled", "maxed", "十槽满级时一键强化与强化按钮禁用")
def bag_maxed_disabled(h):
    _open_bag(h)
    h.expect_eq(inner_text(h, ".eq-cta small"), "十槽已满级", "满级副标")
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
    h.expect_eq(eq_title(h), "装备 · 十槽", "返回装备页")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("一路向西")
