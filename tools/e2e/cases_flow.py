"""续行与结算用例：失败复活/回营、继续取经/放弃、通关结算与自动续行。"""
from .cases import (
    case, inner_text, row_text, label_of, clear_toast,
    wait_text, wait_title, row_map, btn_disabled, has_key,
)


def _pause_quit(h, title="全队倒下"):
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    h.click("do:quit", settle=0.08)
    h.wait_title(title)


@case("recovery_failed_free", "run_failed_free", "新手护持免费续行、再次失败后香火复活与回营结算")
def recovery_failed_free(h):
    h.wait_title("全队倒下")
    h.expect_eq(inner_text(h, ".center h2"), "两界山 · 第一段", "失败续行标题")
    h.expect_eq(row_text(h, "本场已获"), "120 两", "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "60 两", "返还")
    h.expect_eq(row_text(h, "新手护持"), "本难首次失败 · 免香火", "新手护持")
    h.expect_in("新手护持 · 免香火", inner_text(h, "#screen .card"), "护持说明")
    h.expect_eq(label_of(h, "do:play"), "免费续行", "免费续行按钮")
    h.expect_eq(label_of(h, "do:leave"), "结算回营", "结算回营按钮")

    h.click("do:play", settle=0.1)
    wait_text(h, ".bt-title", "两界山 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["failed"], False, "免费续行后失败标记")
    h.expect_eq(run["freeUsed"], True, "免费续行已用")
    h.expect_eq(h.state()["incense"], 3, "免费续行不耗香火")
    h.expect_eq(run["point"]["wave"], 1, "续行从第一段开始")
    _pause_quit(h)

    h.expect_eq(row_text(h, "本场已获"), "120 两", "二次失败本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "60 两", "二次失败返还")
    h.expect_eq(row_text(h, "剩余香火"), "3 份", "剩余香火")
    h.expect_in("消耗一份香火", inner_text(h, "#screen .card"), "香火说明")
    h.expect_eq(label_of(h, "do:play"), "香火复活", "香火复活按钮")

    h.click("do:leave", settle=0.1)
    h.wait_title("第二难 · 回营")
    h.expect_eq(inner_text(h, ".center h2"), "整备后再战", "回营副标题")
    h.expect_eq(row_text(h, "返还银两"), "+60", "返还银两")
    h.expect_eq(row_text(h, "等级"), "Lv.1 · 经验 0/50", "等级行")
    h.expect_eq(row_text(h, "现有银两"), "380", "现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 380, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")

    h.click("do:next", settle=0.1)
    h.wait_title("两界山 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")
    home_p = inner_text(h, "#screen .camp-body p")
    h.expect_in("一难已渡", home_p, "首页进度")
    h.expect_in("下一站 · 五行山神", home_p, "首页下一站")


@case("recovery_failed_incense", "run_failed_rich", "香火复活续行、保留收益后结算回营")
def recovery_failed_incense(h):
    h.wait_title("全队倒下")
    h.expect_eq(inner_text(h, ".center h2"), "西梁女国 · 第一段", "失败续行标题")
    h.expect_eq(row_text(h, "本场已获"), "120 两", "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "60 两", "返还")
    h.expect_eq(row_text(h, "剩余香火"), "4 份", "剩余香火")
    h.expect_eq(label_of(h, "do:play"), "香火复活", "香火复活按钮")
    h.expect_eq(btn_disabled(h, "do:play"), False, "香火复活可点")

    h.click("do:play", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    s = h.state()
    h.expect_eq(s["run"]["failed"], False, "复活后失败标记")
    h.expect_eq(s["incense"], 3, "消耗一份香火")
    _pause_quit(h)

    h.expect_eq(row_text(h, "剩余香火"), "3 份", "再次失败剩余香火")
    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "返还银两"), "+60", "返还银两")
    h.expect_eq(row_text(h, "等级"), "Lv.15 · 经验 0/329", "等级行")
    h.expect_eq(row_text(h, "现有银两"), "50060", "现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 50060, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")

    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")
    home_p = inner_text(h, "#screen .camp-body p")
    h.expect_in("二十七难已渡", home_p, "首页进度")
    h.expect_in("下一站 · 迎阳驿", home_p, "首页下一站")


@case("recovery_failed_nocus", "run_failed_nocus", "无香火时复活按钮禁用、结算回营与查看装备")
def recovery_failed_nocus(h):
    h.wait_title("全队倒下")
    h.expect_eq(row_text(h, "剩余香火"), "0 份", "剩余香火")
    h.expect_eq(label_of(h, "do:play"), "香火复活", "复活按钮文案")
    h.expect_eq(btn_disabled(h, "do:play"), True, "无香火复活禁用")
    clear_toast(h)
    h.click_disabled("do:play", check_state=True)

    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "现有银两"), "50060", "现有银两")
    h.click("do:bag", settle=0.1)
    h.expect_eq(inner_text(h, ".eq-top strong"), "装备 · 十槽", "结算后查看装备")
    h.click("bag:back:top", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_continue", "run_continue", "继续取经：放弃本场返回、保留进度与确认放弃")
def recovery_continue(h):
    h.wait_title("继续取经")
    h.expect_eq(inner_text(h, ".center h2"), "西梁女国 · 第一段", "续行标题")
    h.expect_eq(inner_text(h, ".center p"), "从本段继续", "续行说明")
    h.expect_eq(row_text(h, "本地检查点"), "第二十八难", "本地检查点")
    h.expect_eq(row_text(h, "出战阵型"), "锋矢", "出战阵型")
    h.expect_in("保存的只有进度", inner_text(h, "#screen .card"), "续行提示卡")
    h.expect_eq(label_of(h, "do:play"), "继续前行", "继续前行按钮")
    h.expect_eq(label_of(h, "do:leave"), "放弃本场", "放弃本场按钮")

    h.click("do:leave", settle=0.1)
    h.wait_title("放弃本场？")
    h.expect_eq(label_of(h, "do:back"), "保留进度", "保留进度按钮")
    h.expect_eq(label_of(h, "do:discard"), "放弃并回营", "放弃并回营按钮")
    h.click("do:back", settle=0.1)
    h.wait_title("继续取经")
    h.expect(h.state()["run"] is not None, "保留进度后行程仍在")

    h.click("do:leave", settle=0.1)
    h.wait_title("放弃本场？")
    h.click("do:discard", settle=0.1)
    h.wait_title("一路向西")
    s = h.state()
    h.expect_eq(s["run"], None, "放弃后清除行程")
    h.expect_eq(s["silver"], 50000, "放弃不改变银两")
    h.expect_in("二十七难已渡", inner_text(h, "#screen .camp-body p"), "首页进度")


@case("recovery_continue_play", "run_continue", "继续前行进入战斗、暂停/继续、撤退失败与结算")
def recovery_continue_play(h):
    h.wait_title("继续取经")
    h.click("do:play", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    s = h.state()
    h.expect_eq(s["run"]["failed"], False, "续行不标记失败")
    h.expect_eq(s["run"]["freeUsed"], False, "续行不消耗护持")

    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    h.click("do:resume", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === true; }", label="继续西行关闭暂停面板")
    _pause_quit(h)

    run = h.state()["run"]
    earned = run["earned"]
    refund = earned // 2
    h.expect_eq(row_text(h, "本场已获"), "%d 两" % earned, "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "%d 两" % refund, "返还")
    h.expect_eq(row_text(h, "剩余香火"), "5 份", "剩余香火")
    h.expect_eq(label_of(h, "do:play"), "香火复活", "香火复活按钮")

    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "返还银两"), "+%d" % refund, "返还银两")
    h.expect_eq(row_text(h, "等级"), "Lv.15 · 经验 0/329", "等级行")
    h.expect_eq(row_text(h, "现有银两"), str(50000 + refund), "现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 50000 + refund, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")
    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("settle_win", "almost_cleared", "第八十一难通关结算：九九归真、首通奖励、图鉴入册与再次挑战")
def settle_win(h):
    h.wait_title("继续取经")
    h.set_random(0)
    h.js("() => XY.UI.end(true, 500, {})")
    h.wait_title("第八十一难 · 已渡")
    h.expect_toast("等级提升 · Lv.21")
    h.expect_eq(inner_text(h, ".center h2"), "九九归真", "通关副标题")
    h.expect_eq(h.js("() => XY.Music.status().desired"), "finale", "首通进入终章")
    h.click("do:skipFinale")
    h.expect_eq(h.js("() => XY.Music.status().desired"), "settleWin", "跳过终章恢复胜利曲")

    h.expect_eq(row_text(h, "本场银两"), "+500", "本场银两")
    h.expect_eq(row_text(h, "收获 1"), "获得 无相佛", "首通异宝")
    h.expect_eq(row_text(h, "收获 2"), "香火 +1", "试炼香火")
    h.expect_eq(row_text(h, "收获 3"), "唐僧 · 圣 · 归真冠", "唐僧随机装备掉落")
    h.expect_eq(row_text(h, "收获 4"), "孙悟空 · 圣 · 归真冠", "孙悟空随机装备掉落")
    h.expect_eq(row_text(h, "收获 5"), "猪八戒 · 圣 · 归真冠", "猪八戒随机装备掉落")
    h.expect_eq(row_text(h, "收获 6"), "沙悟净 · 圣 · 归真冠", "沙悟净随机装备掉落")
    h.expect_eq(row_text(h, "收获 7"), "强化符 5% ×1", "强化符掉落")
    h.expect_eq(row_text(h, "收获 8"), "西游图鉴 · 老鼋湿经 入册", "图鉴入册")
    h.expect_eq(row_text(h, "收获 9"), "经验 +2408 · 升至 Lv.21", "首通经验")
    h.expect_eq(row_text(h, "等级"), "Lv.21 · 升级！ · 经验 45/490", "等级行")
    h.expect_eq(row_text(h, "现有银两"), "50500", "现有银两")
    h.expect("下一难" not in row_map(h), "全集通关不应有下一难")
    labels = [b["label"] for b in h.js("() => window.__xyE2EScan(false)")["buttons"]]
    h.expect(all("前往下一难" not in l for l in labels), "结算页不应出现前往下一难按钮: %r" % (labels,))
    h.expect_eq(label_of(h, "do:next"), "再次挑战", "再次挑战按钮")
    h.expect_eq(label_of(h, "do:map"), "自选关卡", "自选关卡按钮")
    h.expect_eq(label_of(h, "do:back"), "回营地", "回营地按钮")

    s = h.state()
    h.expect_eq(s["cleared"].get("81"), True, "已渡第八十一难")
    h.expect_eq(s["stage"], 81, "通关后关卡")
    h.expect_eq(s["level"], 21, "通关后等级")
    h.expect_eq(s["exp"], 45, "通关后经验")
    h.expect_eq(s["silver"], 50500, "通关后银两")
    h.expect_eq(s["incense"], 6, "试炼香火入账")
    h.expect_eq(s["charms"]["5"], 3, "强化符入账")
    h.expect(81 in s["meta"]["codex"]["boss"], "图鉴收录老鼋湿经")
    h.expect("西行圆满" not in s["meta"]["wardrobe"]["titles"], "称号不随通关直接发放")
    pet_items = s["heroGear"]["tang"]["slots"]["pet"]["items"]
    h.expect(any(it.get("name") == "无相佛" for it in pet_items), "宠物槽获得无相佛")
    head = s["heroGear"]["tang"]["slots"]["head"]
    top = [it for it in head["items"] if it.get("name") == "归真冠" and it.get("q") == 5]
    h.expect(len(top) == 1, "头槽掉落圣品归真冠")
    h.expect_eq(head["items"][head["equipped"]].get("name"), "归真冠", "高品质装备自动穿上")

    h.click("do:next", settle=0.1)
    h.wait_title("通天河 · 战前")
    h.expect_eq(inner_text(h, ".center h2"), "老鼋湿经", "最终难妖王")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")
    h.expect_in("九九归真 · 可重游旧地", inner_text(h, "#screen .camp-body p"), "首页全集通关文案")


@case("settle_choose_map", "stage28_replay", "首页取经图选已渡关卡重游：重温此难 → 战前 → 进入 farm 模式战斗")
def settle_choose_map(h):
    h.wait_title("一路向西")
    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    place = inner_text(h, ".place h2")
    h.expect_in("子母河", place, "自选关卡默认停在下一难")
    h.expect_in("可挑战", place, "下一难可挑战")
    h.click("do:select:28", settle=0.08)
    wait_text(h, ".place h2", "西梁女国")
    place = inner_text(h, ".place h2")
    h.expect_in("已渡 · 可重游", place, "已渡关卡可重游")
    h.expect_eq(label_of(h, "do:go"), "重温此难", "已渡关卡按钮文案")
    h.click("do:go", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "main", "重游行程类型")
    h.expect_eq(run["id"], 28, "重游已渡关卡")
    h.expect_eq(run["mode"], "farm", "取经图重游应为 farm 模式")


@case("settle_auto_continue", "run_stage28", "第二十八难通关后自动续行第二十九难，再撤退回营")
def settle_auto_continue(h):
    h.wait_title("继续取经")
    h.set_random(0)
    h.js("() => XY.UI.end(true, 300, {})")
    wait_text(h, ".bt-title", "子母河 · 第1段")
    h.expect_toast("第二十八难 已渡 · 升至 Lv.17 · 自动前往 第二十九难 子母河")

    s = h.state()
    h.expect_eq(s["stage"], 29, "推进到第二十九难")
    h.expect_eq(s["silver"], 50300, "本场银两入账")
    h.expect_eq(s["level"], 17, "通关升级")
    h.expect_eq(s["exp"], 241, "升级后经验")
    h.expect_eq(s["cleared"].get("28"), True, "第二十八难已渡")
    h.expect_eq(s["charms"]["5"], 3, "强化符翻倍入账")
    h.expect_eq(s["run"]["kind"], "main", "自动续行行程类型")
    h.expect_eq(s["run"]["id"], 29, "自动续行关卡")
    h.expect_eq(s["run"]["failed"], False, "自动续行未失败")
    h.expect_eq(s["run"]["freeUsed"], False, "自动续行不占护持")
    h.expect_eq(s["run"]["point"]["wave"], 1, "自动续行从第一段开始")
    h.expect("mode" not in s["run"], "主线自动续行不应写入 mode 键")
    h.expect_eq(s["run"].get("mode"), None, "主线自动续行 run 不含 mode")
    head = s["heroGear"]["tang"]["slots"]["head"]
    h.expect(any(it.get("name") == "凤翅金冠" and it.get("q") == 3 for it in head["items"]), "头槽掉落仙品凤翅金冠")
    h.expect_eq(head["items"][head["equipped"]].get("name"), "凤翅金冠", "高品质装备自动穿上")

    _pause_quit(h)
    h.expect_eq(inner_text(h, ".center h2"), "子母河 · 第一段", "续行失败标题")
    run = h.state()["run"]
    earned = run["earned"]
    refund = earned // 2
    h.expect_eq(row_text(h, "本场已获"), "%d 两" % earned, "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "%d 两" % refund, "返还")
    h.expect_eq(row_text(h, "剩余香火"), "5 份", "剩余香火")

    h.click("do:leave", settle=0.1)
    h.wait_title("第二十九难 · 回营")
    h.expect_eq(row_text(h, "返还银两"), "+%d" % refund, "返还银两")
    h.expect_eq(row_text(h, "等级"), "Lv.17 · 经验 241/380", "等级行")
    h.expect_eq(row_text(h, "现有银两"), str(50300 + refund), "现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 50300 + refund, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")

    h.click("do:next", settle=0.1)
    h.wait_title("子母河 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("settle_fresh_auto", "fresh_run1", "新档第一难通关自动前往第二难：升级/经验/银两入账，我的页无自动续关开关")
def settle_fresh_auto(h):
    h.wait_title("继续取经")
    h.set_random(0)
    h.js("() => XY.UI.end(true, 80, {})")
    wait_text(h, ".bt-title", "两界山 · 第1段")
    h.expect_toast("第一难 已渡 · 升至 Lv.3 · 自动前往 第二难 两界山")

    s = h.state()
    h.expect_eq(s["cleared"].get("1"), True, "第一难已渡")
    h.expect_eq(s["stage"], 2, "推进到第二难")
    h.expect_eq(s["run"]["kind"], "main", "自动续行行程类型")
    h.expect_eq(s["run"]["id"], 2, "自动前往第二难")
    h.expect_eq(s["run"]["failed"], False, "自动前往未失败")
    h.expect_eq(s["run"]["freeUsed"], False, "自动前往不占护持")
    h.expect_eq(s["run"]["point"]["wave"], 1, "自动前往从第一段开始")
    h.expect("mode" not in s["run"], "主线自动续行不应写入 mode 键")
    h.expect_eq(s["run"].get("mode"), None, "主线自动续行 run 不含 mode")
    h.expect_eq(s["level"], 3, "通关升级")
    h.expect_eq(s["exp"], 53, "升级后经验")
    h.expect_eq(s["silver"], 400, "本场银两入账")

    # 战斗中途停战切到我的页：校验自动续关开关已移除。
    h.js("() => { XY.Battle.stop(); XY.UI.profile(); }")
    h.wait_title("我的 · 行者")
    h.expect(not has_key(h, "do:toggle:autoNext"), "我的页不应再有 toggle:autoNext")
    h.expect("autoNext" not in h.settings(), "设置不应再有 autoNext")
    toggles = sorted(k for k in h.scan(strict_labels=False) if k.startswith("do:toggle:"))
    h.expect_eq(toggles, ["do:toggle:auto", "do:toggle:bossIntro", "do:toggle:dynamicMusic", "do:toggle:lowPerf", "do:toggle:music", "do:toggle:sound", "do:toggle:vibrate"], "我的页开关数量应为 7")


@case("settle_replay_repeat", "stage28_replay", "选关重游第二十八难通关后自动重打同关（farm）：升级经验与 toast")
def settle_replay_repeat(h):
    h.wait_title("一路向西")
    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    h.click("do:select:28", settle=0.08)
    wait_text(h, ".place h2", "西梁女国")
    h.click("do:go", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")

    h.set_random(0)
    h.js("() => XY.UI.end(true, 300, {})")
    h.wait_js(
        "() => { const st = XY.State.get(); const run = st && st.run;"
        " const t = document.querySelector('.bt-title');"
        " return !!(run && run.id === 28 && run.mode === 'farm' && XY.Battle.isBattling()"
        " && t && (t.textContent || '').includes('西梁女国 · 第1段') && st.level === 16 && st.exp === 225); }",
        label="farm 自动重打第二十八难",
    )
    h.expect_toast("第二十八难 已渡 · 升至 Lv.16 · 自动重打 第二十八难 西梁女国")

    s = h.state()
    h.expect_eq(s["run"]["kind"], "main", "重打行程类型")
    h.expect_eq(s["run"]["id"], 28, "farm 重打同关")
    h.expect_eq(s["run"]["mode"], "farm", "farm 模式保持")
    h.expect_eq(s["run"]["failed"], False, "重打未失败")
    h.expect_eq(s["stage"], 29, "关卡停在第二十九难")
    h.expect_eq(s["cleared"].get("28"), True, "第二十八难已渡")
    h.expect_eq(s["level"], 16, "重游升级")
    h.expect_eq(s["exp"], 225, "重游后经验")
    h.expect_eq(s["silver"], 50300, "本场银两入账")


@case("settle_next_locked", "run_next_locked", "下一难不可挑战时停在结算页：无下一难/前往下一难，取经图展示须渡本卷前八难")
def settle_next_locked(h):
    h.wait_title("继续取经")
    h.set_random(0)
    h.js("() => XY.UI.end(true, 300, {})")
    h.wait_title("第十七难 · 已渡")
    h.expect_toast("等级提升 · Lv.16")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), False, "下一难不可挑战不自动开战")
    h.expect_eq(inner_text(h, ".center h2"), "照妖路上又一程", "通关副标题")
    h.expect("下一难" not in row_map(h), "不可挑战时结算不应有下一难行")
    labels = [b["label"] for b in h.js("() => window.__xyE2EScan(false)")["buttons"]]
    h.expect(all("前往下一难" not in l for l in labels), "结算页不应出现前往下一难按钮: %r" % (labels,))
    h.expect_eq(label_of(h, "do:next"), "再次挑战", "再次挑战按钮")
    h.expect_eq(label_of(h, "do:map"), "自选关卡", "自选关卡按钮")
    h.expect_eq(label_of(h, "do:back"), "回营地", "回营地按钮")
    h.expect_eq(label_of(h, "do:bag"), "查看装备", "查看装备按钮")

    s = h.state()
    h.expect_eq(s["run"], None, "结算清除行程")
    h.expect_eq(s["cleared"].get("17"), True, "第十七难已渡")
    h.expect_eq(s["level"], 16, "通关升级")
    h.expect_eq(s["exp"], 41, "升级后经验")
    h.expect_eq(s["silver"], 50300, "本场银两入账")

    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    place = inner_text(h, ".place h2")
    h.expect_in("火云洞", place, "自选关卡落在下一难")
    h.expect_in("须渡本卷前八难", place, "卷末试炼锁因")
    h.expect_eq(label_of(h, "do:go"), "未解锁", "不可挑战时前往按钮文案")
    h.expect_eq(btn_disabled(h, "do:go"), True, "不可挑战时前往按钮禁用")
