"""技能十式页用例：3D 图标、解锁门禁、装配持久化与 heroSkills 解析。"""
from .cases import case, inner_text, clear_toast, wait_title


def _open_kit(h):
    h.wait_title("一路向西")
    h.click("do:team", settle=0.08)
    h.wait_title("西行队伍")
    h.click("do:kit", settle=0.1)
    h.wait_title("技能 · 十式")


@case("skill_book_locked", "fresh", "技能十式页：新号唐僧 3 格默认已装 / 5 格未解锁仅提示不写档 + 十式 3D 图标")
def skill_book_locked(h):
    _open_kit(h)
    h.expect_eq(inner_text(h, ".team-view h2"), "唐僧 · 水", "十式页角色")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-fix').length"), 2, "固定本命与绝技")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-cell').length"), 8, "装配候选 8 格")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-cell[aria-disabled=true]').length"), 5, "唐僧未解锁格数")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-cell.on').length"), 3, "唐僧默认 support 高亮")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-book .sk3d img').length"), 10, "十式 3D 图标")
    h.expect(h.js("() => Array.from(document.querySelectorAll('.sk-book .sk3d img')).every(i => (i.getAttribute('src') || '').indexOf('assets/skills/') === 0)"), "技能图标来自 assets/skills")
    h.expect_eq(inner_text(h, ".sk-fix > div > b"), "甘露", "本命")
    h.expect_in("抵达第28难解锁", inner_text(h, ".sk-row"), "未解锁文案")
    h.click_disabled("do:kitpick:tang.2", check_state=False, settle=0.1)
    h.expect_toast("金钟罩 · 抵达第28难解锁")
    h.click_disabled("do:kitpick:tang.3", check_state=False, settle=0.1)
    h.expect_toast("紧箍咒 · 渡18难解锁")
    s = h.state()
    h.expect_eq(s["skillKit"]["pick"]["tang"], [None, None, None], "未解锁点击不写装配")
    h.click("do:hero:wukong", settle=0.1)
    h.wait_title("技能 · 十式")
    h.expect_eq(inner_text(h, ".team-view h2"), "孙悟空 · 金", "切换悟空十式页")
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-cell[aria-disabled=true]').length"), 8, "悟空 8 格全未解锁")
    h.click_disabled("do:kitpick:wukong.1", check_state=False, settle=0.1)
    h.expect_toast("金刚镯 · Lv.26解锁")
    h.expect_eq(h.state()["skillKit"]["pick"]["wukong"], [None, None, None], "悟空未解锁点击不写装配")
    h.click("do:back", settle=0.08)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "孙悟空 · 金", "返回队伍保持角色")


@case("skill_book_pick", "skill_book", "技能十式页：四角色 32 格装配切换、落盘与 heroSkills 生效")
def skill_book_pick(h):
    _open_kit(h)
    h.expect_eq(h.js("() => document.querySelectorAll('.sk-cell[aria-disabled=true]').length"), 0, "满解锁无锁定格")
    h.expect_eq(inner_text(h, ".sk-group h3 small"), "护身", "唐僧默认法宝")
    h.expect_eq(inner_text(h, ".sk-row .sk-cell.on > b"), "护身", "唐僧高亮护身")
    h.click("do:kitpick:tang.2", settle=0.1)
    h.expect_toast("金钟罩 已装配")
    h.expect_eq(h.state()["skillKit"]["pick"]["tang"], ["jinzhong", None, None], "唐僧装配金钟罩")
    h.expect_eq(h.js("() => XY.State.heroSkills('tang').map(s => s && s.id)"), ["jinzhong", "longma", "huanhun"], "唐僧 heroSkills 解析")
    h.expect_eq(inner_text(h, ".sk-group h3 small"), "金钟罩", "装配后组标题更新")
    clear_toast(h)
    h.click("do:kitpick:tang.2", settle=0.1)
    h.expect_toast("金钟罩 已装配")
    h.expect_eq(h.state()["skillKit"]["pick"]["tang"], ["jinzhong", None, None], "重复点击幂等")
    plans = [
        ("tang", "唐僧 · 水", ["jinggu", "wufang", "yinglong"]),
        ("wukong", "孙悟空 · 金", ["yinyang", "zhantian", "huoyan"]),
        ("bajie", "猪八戒 · 木", ["bingcan", "posha", "tunxiang"]),
        ("sha", "沙悟净 · 土", ["heyue", "jinxiu", "duantuo"]),
    ]
    for hid, title, last in plans:
        if hid != "tang":
            h.click("do:hero:" + hid, settle=0.1)
        h.wait_title("技能 · 十式")
        h.expect_eq(inner_text(h, ".team-view h2"), title, hid + " 十式页")
        h.expect_eq(h.js("() => document.querySelectorAll('.sk-book .sk3d img').length"), 10, hid + " 十式 3D 图标")
        for i in range(1, 9):
            h.click("do:kitpick:%s.%d" % (hid, i), settle=0.05)
        h.expect_eq(h.state()["skillKit"]["pick"][hid], last, hid + " 最终装配")
        h.expect_eq(h.js("(hid) => XY.State.heroSkills(hid).map(s => s && s.id)", hid), last, hid + " heroSkills 生效")
    stored = h.js("() => { const r = JSON.parse(localStorage.getItem('xy_demo_v2:guest')); return JSON.parse(r.payload).skillKit.pick.sha; }")
    h.expect_eq(stored, ["heyue", "jinxiu", "duantuo"], "装配落盘")
    h.expect_eq(h.js("() => XY.SKILL_BOOK.tang[0] === XY.HEROES.tang.skill && XY.SKILL_BOOK.tang[9] === XY.HEROES.tang.ult"), True, "本命/绝技指针复用")
