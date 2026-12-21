"""西行队伍技能页用例：三槽技能卡文案与旧技能十式装配入口下线。"""
from .cases import case, inner_text, wait_title


@case("team_skills", "fresh", "西行队伍：唐僧/悟空三槽技能卡展示，旧技能十式装配入口已移除")
def team_skills(h):
    h.wait_title("一路向西")
    h.click("do:team", settle=0.1)
    h.wait_title("西行队伍")
    panel = inner_text(h, ".panel")
    for name in ("甘露", "护身", "普度"):
        h.expect_in(name, panel, "唐僧技能卡 " + name)
    h.expect_eq(h.js("() => document.querySelectorAll('[data-do=\"kit\"]').length"), 0, "旧技能十式入口已移除")
    h.expect_eq(h.js("() => document.querySelectorAll('[data-do^=\"kitpick\"]').length"), 0, "旧装配格已移除")
    h.click("do:hero:wukong", settle=0.1)
    h.wait_title("西行队伍")
    panel = inner_text(h, ".panel")
    for name in ("筋斗云", "冲霄", "分身连击"):
        h.expect_in(name, panel, "悟空技能卡 " + name)
    h.expect_eq(h.js("() => document.querySelectorAll('[data-do=\"kit\"]').length"), 0, "悟空页旧入口已移除")
    h.expect_eq(h.js("() => document.querySelectorAll('[data-do^=\"kitpick\"]').length"), 0, "悟空页旧装配格已移除")
