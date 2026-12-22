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


def _dungeon_fail_page(h, name, diff):
    diff_name = ["凡", "灵", "仙"][diff]
    h.wait_title("副本中断")
    h.expect_eq(inner_text(h, ".center h2"), "%s · %s难度" % (name, diff_name), "副本中断标题")
    h.expect_eq(inner_text(h, ".center p"), "挑战失败，次数未扣除。", "副本失败说明")
    h.expect_in("无惩罚重来", inner_text(h, "#screen .card"), "无惩罚提示")


@case("inn_rich_sign_offline", "rich", "客栈 NPC 入口、签到、离线收益与各玩法页跳转")
def inn_rich_sign_offline(h):
    h.wait_title("一路向西")
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    subs = _texts(h, ".npc-grid .npc small")
    h.expect_eq(
        subs,
        ["签到 · 日常周常", "离线收益", "五庄观 · 火焰山", "乾坤袋 · 寻宝", "风华值 170", "图鉴 27/81"],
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

    h.expect_eq(btn_disabled(h, "do:claimAll"), True, "无奖励时一键领取禁用")
    h.click_disabled("do:claimAll", check_state=True)
    for key in ("do:chest-30", "do:weekChest", "do:task-clear15"):
        h.click_disabled(key, check_state=True)

    h.click("do:back", settle=0.1)
    h.wait_title("签到")
    h.click("do:back", settle=0.1)
    h.wait_title("客栈")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("world_rich", "rich", "万象卡片状态与寻宝、时装、图鉴页入口")
def world_rich(h):
    h.wait_title("一路向西")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.expect_eq(
        _texts(h, ".world-card small"),
        ["寻宝令 15 · 保底 60 抽", "已藏 4 套 · 风华 170", "已入册 27/81"],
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

    h.click("do:pullT10", settle=0.1)
    h.expect_toast("寻宝完成 10 抽 · 最高灵品")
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
        ["寻宝令 6 · 保底 38 抽", "已藏 5 套 · 风华 200", "已入册 27/81"],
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
        ["寻宝令 15 · 保底 60 抽", "已藏 4 套 · 风华 170", "已入册 27/81"],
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


@case("dungeon_sweep", "rich", "历练页副本扫荡原地结果条与次数、奖励、活动记录")
def dungeon_sweep(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    h.expect_eq(meta_active(h), "tab:dungeon", "历练页签高亮")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-card.locked').length"), 0, "无锁定副本")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 2 次", "今日剩余 2 次"], "初始副本次数")
    h.set_random(0.99)

    h.click("do:sweep-garden-0", settle=0.1)
    h.expect_eq(inner_text(h, ".dw-result"), "上次扫荡 · 人参果园·凡：银两 +4000、经验 +200　今日剩余 1 次", "果园扫荡行内结果")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(s["silver"], 54000, "果园扫荡银两")
    h.expect_eq(s["level"], 15, "果园扫荡等级")
    h.expect_eq(s["exp"], 200, "果园扫荡经验")
    h.expect_eq(d["left"]["garden"], 1, "果园剩余次数")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "果园扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "果园扫荡活跃计数")
    h.expect_eq(_texts(h, ".dw-card .badge")[0], "今日剩余 1 次", "果园次数徽章")

    h.click("do:sweep-forge-0", settle=0.1)
    h.expect_eq(inner_text(h, ".dw-result"), "上次扫荡 · 炼器坊·凡：强化符 20% ×2、功德 +40、经验 +300　今日剩余 1 次", "炼器坊扫荡行内结果")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(s["meta"]["merit"], 540, "炼器坊扫荡功德")
    h.expect_eq(s["charms"]["20"], 2, "炼器坊扫荡强化符")
    h.expect_eq(s["level"], 16, "炼器坊扫荡等级")
    h.expect_eq(s["exp"], 171, "炼器坊扫荡经验")
    h.expect_eq(d["left"]["garden"], 1, "果园次数不变")
    h.expect_eq(d["left"]["forge"], 1, "炼器坊剩余次数")
    h.expect_eq(s["meta"]["activity"]["pts"], 95, "炼器坊扫荡活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 2, "炼器坊扫荡活跃计数")
    h.expect_eq(_texts(h, ".dw-card .badge")[1], "今日剩余 1 次", "炼器坊次数徽章")
    clear_toast(h)
    for key in ("do:sweep-garden-1", "do:sweep-garden-2", "do:sweep-forge-1", "do:sweep-forge-2"):
        h.click_disabled(key, check_state=True)
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_fight_loop", "rich", "六档副本挑战进入战斗、暂停撤退、重试与返回", timeout=40000)
def dungeon_fight_loop(h):
    h.wait_title("一路向西")
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    combos = [("garden", 0), ("garden", 1), ("garden", 2), ("forge", 0), ("forge", 1), ("forge", 2)]
    for idx, (did, diff) in enumerate(combos):
        name = "五庄观 · 人参果园" if did == "garden" else "火焰山 · 炼器坊"
        h.click("do:fight-%s-%d" % (did, diff), settle=0.08)
        wait_text(h, ".bt-title", name + " · 第1段")
        h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "副本战斗已开始")
        run = h.state()["run"]
        h.expect_eq(run["kind"], "dungeon", "副本行程类型")
        h.expect_eq(run["dungeon"], did, "副本行程副本")
        h.expect_eq(run["diff"], diff, "副本行程难度")
        h.expect_eq(run["failed"], False, "副本行程失败标记")
        _pause_quit(h, "副本中断")
        _dungeon_fail_page(h, name, diff)
        h.expect_eq(h.state()["run"], None, "副本失败后清除行程")
        if idx == 0:
            h.click("do:retry", settle=0.08)
            wait_text(h, ".bt-title", name + " · 第1段")
            run = h.state()["run"]
            h.expect_eq(run["kind"], "dungeon", "重试行程类型")
            h.expect_eq(run["dungeon"], did, "重试副本")
            h.expect_eq(run["diff"], diff, "重试难度")
            h.expect_eq(run["failed"], False, "重试失败标记")
            _pause_quit(h, "副本中断")
            h.expect_in("无惩罚重来", inner_text(h, "#screen .card"), "重试后再失败")
        h.click("do:back", settle=0.08)
        h.wait_title("历练")
    s = h.state()
    h.expect_eq(s["meta"]["dungeon"]["left"]["garden"], 2, "失败不扣果园次数")
    h.expect_eq(s["meta"]["dungeon"]["left"]["forge"], 2, "失败不扣炼器坊次数")
    h.expect_eq(s["run"], None, "最终行程为空")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_win_first_again", "dungeon_win", "副本首次通关结算、再次挑战与扫荡解锁", timeout=20000)
def dungeon_win_first_again(h):
    h.wait_title("继续历练")
    h.expect_eq(inner_text(h, ".center h2"), "五庄观 · 人参果园 · 凡难度", "续行副本标题")
    h.expect_eq(inner_text(h, ".center p"), "从上一段继续，不重复计次。", "续行副本说明")
    h.expect_in("检查点已保存", inner_text(h, ".card"), "续行检查点提示")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "五庄观 · 人参果园 · 第1段")
    h.set_random(0.99)
    h.js("() => XY.UI.end(true, 0, {})")
    h.wait_title("历练告捷")
    h.expect_eq(inner_text(h, ".center h2"), "五庄观 · 人参果园 · 凡难度", "通关副本标题")
    h.expect_eq(inner_text(h, ".center p"), "首次通关！已解锁该难度扫荡。", "首次通关说明")
    h.expect_eq(row_text(h, "获得奖励"), "银两 +4000、经验 +200", "副本奖励")
    h.expect_eq(row_text(h, "当前等级"), "Lv.15", "副本结算等级")
    h.expect_eq(row_text(h, "今日剩余次数"), "1 次", "副本次数扣除")
    h.expect_eq(row_text(h, "通关标记"), "首次通关", "通关标记")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"]["garden"], 1, "果园剩余次数")
    h.expect_eq(d["cleared"].get("garden:0"), True, "果园凡难度已通")
    h.expect_eq(s["silver"], 54000, "通关银两")
    h.expect_eq(s["level"], 15, "通关等级")
    h.expect_eq(s["exp"], 200, "通关经验")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "通关活跃度")
    h.expect_eq(s["meta"]["activity"]["counts"]["dungeon"], 1, "通关活跃计数")
    h.expect_eq(s["run"], None, "通关清除行程")

    h.click("do:again", settle=0.08)
    wait_text(h, ".bt-title", "五庄观 · 人参果园 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "dungeon", "再次挑战行程类型")
    h.expect_eq(run["dungeon"], "garden", "再次挑战副本")
    h.expect_eq(run["diff"], 0, "再次挑战难度")
    h.expect_eq(run["failed"], False, "再次挑战失败标记")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"]["garden"], 1, "再次挑战不扣次数")
    _pause_quit(h, "副本中断")
    h.expect_eq(h.state()["run"], None, "再次挑战撤退清除行程")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"]["garden"], 1, "撤退不扣次数")
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 1 次", "今日剩余 2 次"], "返回后副本次数")
    h.expect_eq(btn_disabled(h, "do:sweep-garden-0"), False, "果园凡难度可扫荡")
    h.expect_eq(btn_disabled(h, "do:sweep-garden-1"), True, "果园灵难度未首通")
    h.expect_eq(btn_disabled(h, "do:sweep-garden-2"), True, "果园仙难度未首通")
    h.expect_eq(btn_disabled(h, "do:sweep-forge-0"), True, "炼器坊未首通")
    h.expect_eq(btn_disabled(h, "do:fight-garden-0"), False, "果园仍可挑战")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("dungeon_win_last_back", "dungeon_last", "副本次数用尽结算、再次挑战禁用与全部挑战禁用", timeout=20000)
def dungeon_win_last_back(h):
    h.wait_title("继续历练")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "五庄观 · 人参果园 · 第1段")
    h.set_random(0.99)
    h.js("() => XY.UI.end(true, 0, {})")
    h.wait_title("历练告捷")
    h.expect_eq(inner_text(h, ".center h2"), "五庄观 · 人参果园 · 凡难度", "通关副本标题")
    h.expect_eq(inner_text(h, ".center p"), "历练完成，奖励已入行囊。", "重复通关说明")
    h.expect_eq(row_text(h, "获得奖励"), "银两 +4000、经验 +200", "副本奖励")
    h.expect_eq(row_text(h, "当前等级"), "Lv.15", "副本结算等级")
    h.expect_eq(row_text(h, "今日剩余次数"), "0 次", "副本次数用尽")
    h.expect_eq(row_text(h, "通关标记"), "已通", "重复通关标记")
    s = h.state()
    d = s["meta"]["dungeon"]
    h.expect_eq(d["left"]["garden"], 0, "果园剩余次数")
    h.expect_eq(s["silver"], 54000, "通关银两")
    h.expect_eq(s["level"], 15, "通关等级")
    h.expect_eq(s["exp"], 200, "通关经验")
    h.expect_eq(s["meta"]["activity"]["pts"], 80, "通关活跃度")
    h.expect_eq(s["run"], None, "通关清除行程")
    h.expect_eq(label_of(h, "do:again"), "今日次数已尽", "次数用尽按钮文案")
    h.expect_eq(btn_disabled(h, "do:again"), True, "次数用尽按钮禁用")
    clear_toast(h)
    h.click_disabled("do:again", check_state=True)
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(_texts(h, ".dw-card .badge"), ["今日剩余 0 次", "今日剩余 2 次"], "返回后副本次数")
    for key in ("do:fight-garden-0", "do:fight-garden-1", "do:fight-garden-2",
                "do:sweep-garden-0", "do:sweep-garden-1", "do:sweep-garden-2"):
        h.expect_eq(btn_disabled(h, key), True, key + " 次数用尽禁用")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_continue_leave", "dungeon_continue", "副本续行页放弃副本返回历练")
def recovery_dungeon_continue_leave(h):
    h.wait_title("继续历练")
    h.expect_eq(inner_text(h, ".center h2"), "五庄观 · 人参果园 · 凡难度", "续行副本标题")
    h.expect_eq(inner_text(h, ".center p"), "从上一段继续，不重复计次。", "续行副本说明")
    h.expect_in("检查点已保存", inner_text(h, ".card"), "续行提示")
    h.expect_eq(label_of(h, "do:leave"), "放弃副本", "放弃副本按钮")
    h.expect_eq(label_of(h, "do:play"), "继续挑战", "继续挑战按钮")
    h.click("do:leave", settle=0.1)
    h.wait_title("历练")
    s = h.state()
    h.expect_eq(s["run"], None, "放弃后清除行程")
    h.expect_eq(s["meta"]["dungeon"]["left"]["garden"], 2, "放弃不扣果园次数")
    h.expect_eq(s["meta"]["dungeon"]["left"]["forge"], 2, "放弃不扣炼器坊次数")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_failed_retry", "dungeon_failed", "副本失败页重新挑战、撤退与返回历练", timeout=20000)
def recovery_dungeon_failed_retry(h):
    h.wait_title("副本中断")
    h.expect_eq(inner_text(h, ".center h2"), "五庄观 · 人参果园 · 凡难度", "副本中断标题")
    h.expect_eq(inner_text(h, ".center p"), "副本挑战失败，不扣次数。", "副本失败说明")
    h.expect_in("无惩罚重来", inner_text(h, "#screen .card"), "无惩罚提示")
    h.expect_eq(label_of(h, "do:leave"), "返回历练", "返回历练按钮")
    h.expect_eq(label_of(h, "do:play"), "重新挑战", "重新挑战按钮")
    h.click("do:play", settle=0.08)
    wait_text(h, ".bt-title", "五庄观 · 人参果园 · 第1段")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "dungeon", "重新挑战行程类型")
    h.expect_eq(run["dungeon"], "garden", "重新挑战副本")
    h.expect_eq(run["diff"], 0, "重新挑战难度")
    h.expect_eq(run["failed"], False, "重新挑战失败标记")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"]["garden"], 2, "重新挑战不扣次数")
    _pause_quit(h, "副本中断")
    h.expect_eq(h.state()["run"], None, "再次失败清除行程")
    h.expect_eq(h.state()["meta"]["dungeon"]["left"]["garden"], 2, "再次失败不扣次数")
    h.click("do:back", settle=0.08)
    h.wait_title("历练")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")


@case("recovery_dungeon_failed_leave", "dungeon_failed", "副本失败页直接返回历练")
def recovery_dungeon_failed_leave(h):
    h.wait_title("副本中断")
    h.click("do:leave", settle=0.1)
    h.wait_title("历练")
    s = h.state()
    h.expect_eq(s["run"], None, "返回历练清除行程")
    h.expect_eq(s["meta"]["dungeon"]["left"]["garden"], 2, "返回历练不扣次数")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")
