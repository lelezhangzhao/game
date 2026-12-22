"""取经图与战斗用例：章节切换、主流程挑战、站位/阵形/技能/倍速/自动托管/暂停撤退。"""
import json
import re

from .cases import (
    case, inner_text, row_text, label_of, clear_toast, has_key,
    wait_text, wait_title, btn_disabled, pick_select,
)


def _wait_form_ready(h, name):
    expr = "() => { const b = document.querySelector(%s); return !!b && !b.disabled; }" % json.dumps(
        '.bt-forms [data-id="%s"]' % name
    )
    h.wait_js(expr, label="%s阵可再次切换" % name)


def _form_active(h):
    return h.js(
        "() => { const b = document.querySelector('.bt-forms button.active'); return b ? b.dataset.id : ''; }"
    )


def _skills_visible(h):
    h.wait_js(
        "() => { const k = document.querySelector('.bt-skills'); return !!k && k.hidden === false; }",
        label="技能栏展开",
    )


def _skills_hidden(h):
    h.wait_js(
        "() => { const k = document.querySelector('.bt-skills'); return !!k && k.hidden === true; }",
        label="技能栏收起",
    )


def _skill_texts(h):
    return h.js(
        "() => Array.from(document.querySelectorAll('.bt-skills button')).map(b => { const tx = b.querySelector('.btn-tx'); return (tx ? tx.textContent : b.innerText || b.textContent || '').trim(); })"
    )


def _wait_skill_ready(h, idx):
    expr = "() => { const b = document.querySelector(%s); return !!b && !b.disabled; }" % json.dumps(
        '.bt-skills [data-id="%d"]' % idx
    )
    h.wait_js(expr, label="技能 %d 就绪" % idx)


def _endless_wave(h):
    """控件用例只验证按钮交互：把本段妖潮加厚、敌方伤害归零，
    避免真实时间下测试中途清段（`s.delay` 期间施法/切阵/集火均被忽略）导致偶发失败。"""
    h.js("() => { const es = XY.BALANCE.enemyScale; es.hp = 60; es.atk = 0; XY.battleCounts = () => [4, 4, 4]; }")


def _ring_tangent_js(snap_key):
    """血圈=碰撞圆外切（AC-1）：全部 dPx ≥ Rpx+f.r−0.5 且 ≥1 只贴圈 |dPx−(Rpx+f.r)|≤2.5。
    foeRings 已是屏幕 px（gx=x*W/100、gy=y*H/100、rpx=foeR*W/100），
    dPx = hypot(f.x−Cx, f.y−Cy) ≡ ringDist*W/100，故不对 y 差二次乘 view.h/view.w。"""
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0) || !i.foeRings || !i.foeRings.length) return false;"
        " const Rpx = i.ring.r * i.view.w / 100, Cx = i.ring.x * i.view.w / 100, Cy = i.ring.y * i.view.h / 100;"
        " const rows = i.foeRings.map(f => { const d = Math.hypot(f.x - Cx, f.y - Cy), lim = Rpx + f.r;"
        "   return { gap: d - lim, abs: Math.abs(d - lim) }; });"
        " if (!rows.every(r => r.gap >= -0.5) || !rows.some(r => r.abs <= 2.5)) return false;"
        " window[%s] = { n: rows.length, minGap: Math.min(...rows.map(r => r.gap)),"
        "   minAbs: Math.min(...rows.map(r => r.abs)), r: i.ring.r, w: i.view.w, h: i.view.h };"
        " return true; }" % json.dumps(snap_key)
    )


def _wait_ring_tangent(h, snap_key, tag, timeout=10000):
    h.wait_js(
        _ring_tangent_js(snap_key),
        timeout=timeout,
        label="%s血圈外切：全部 dPx≥Rpx+f.r−0.5 且 ≥1 只贴圈" % tag,
    )
    snap = h.js("() => window[%s]" % json.dumps(snap_key))
    h.expect(
        snap is not None and snap["minGap"] >= -0.5,
        "%s血圈外切：全部怪 dPx ≥ Rpx + f.r − 0.5（快照 %r）" % (tag, snap),
    )
    h.expect(
        snap is not None and snap["minAbs"] <= 2.5,
        "%s血圈贴圈：≥1 只 |dPx − (Rpx + f.r)| ≤ 2.5（快照 %r）" % (tag, snap),
    )


@case("atlas_nav", "fresh", "取经图章节前后切换、关卡选择、解锁状态与战前入口")
def atlas_nav(h):
    h.wait_title("一路向西")
    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .pin').length"), 9, "首卷关卡数")
    place = inner_text(h, ".place h2")
    h.expect_in("双叉岭", place, "默认关卡")
    h.expect_in("可挑战", place, "默认可挑战")
    h.expect_eq(btn_disabled(h, "do:prev"), True, "首卷上一卷禁用")
    h.expect_eq(btn_disabled(h, "do:next"), False, "首卷下一卷可点")
    clear_toast(h)
    h.click_disabled("do:prev", check_state=True)
    for sid in range(1, 10):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:select:2", settle=0.08)
    wait_text(h, ".place h2", "两界山")
    place = inner_text(h, ".place h2")
    h.expect_in("请先通过上一难", place, "锁定关卡提示")
    h.expect_eq(label_of(h, "do:go"), "未解锁", "锁定关卡按钮")
    h.expect_eq(btn_disabled(h, "do:go"), True, "锁定关卡进入禁用")
    clear_toast(h)
    h.click_disabled("do:go", check_state=True)

    h.click("do:select:1", settle=0.08)
    wait_text(h, ".place h2", "双叉岭")
    h.expect_eq(label_of(h, "do:go"), "查看敌情", "可挑战关卡按钮")
    h.expect_eq(btn_disabled(h, "do:go"), False, "可挑战关卡进入可点")
    h.click("do:go", settle=0.1)
    h.wait_title("双叉岭 · 战前")
    h.expect_eq(inner_text(h, ".center h2"), "寅将军", "战前妖王")
    h.click("do:back", settle=0.1)
    h.wait_title("取经图")

    h.click("do:next", settle=0.1)
    wait_text(h, ".place h2", "宝象国")
    place = inner_text(h, ".place h2")
    h.expect_in("请先完成上卷", place, "跨卷锁定提示")
    h.expect_eq(btn_disabled(h, "do:go"), True, "未解锁卷进入禁用")
    clear_toast(h)
    h.click_disabled("do:go", check_state=True)
    for sid in range(10, 19):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:prev", settle=0.1)
    wait_text(h, ".place h2", "双叉岭")
    h.expect_eq(btn_disabled(h, "do:prev"), True, "回到首卷上一卷禁用")
    h.expect_eq(btn_disabled(h, "do:next"), False, "回到首卷下一卷可点")

    for start in (19, 28, 37, 46, 55):
        pick_select(h, str(start))
        for sid in range(start, start + 9):
            h.click("do:select:%d" % sid, settle=0.05)
            wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    pick_select(h, "73")
    wait_text(h, ".place h2", "通天河畔")
    h.expect_eq(btn_disabled(h, "do:next"), True, "末卷下一卷禁用")
    h.expect_eq(btn_disabled(h, "do:prev"), False, "末卷上一卷可点")
    clear_toast(h)
    h.click_disabled("do:next", check_state=True)
    for sid in range(73, 82):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))

    h.click("do:prev", settle=0.1)
    wait_text(h, ".place h2", "铜台府")
    for sid in range(64, 73):
        h.click("do:select:%d" % sid, settle=0.05)
        wait_text(h, ".place h2", h.js("() => XY.STAGES[%d].name" % (sid - 1)))
    h.click("do:next", settle=0.1)
    wait_text(h, ".place h2", "通天河畔")
    h.expect_eq(btn_disabled(h, "do:next"), True, "末卷再次确认下一卷禁用")

    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_controls", "battle_full", "主线战斗布阵、头像施法、阵形切换、倍速、托管与暂停撤退", timeout=25000)
def battle_controls(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.expect_eq(h.attr('[data-do="form:锋矢"]', "aria-pressed"), "true", "战前默认阵形")
    _endless_wave(h)
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "主线战斗已开始")
    run = h.state()["run"]
    h.expect_eq(run["kind"], "main", "行程类型")
    h.expect_eq(run["id"], 28, "行程关卡")
    h.expect_eq(run["formation"], "锋矢", "行程阵形")
    h.expect_eq(run["failed"], False, "行程失败标记")

    h.expect_eq(_form_active(h), "锋矢", "默认阵形高亮")
    labels = [label_of(h, "do:form@" + name) for name in ("锋矢", "雁行", "龟甲", "锥形")]
    h.expect_eq(labels, ["锋矢阵", "雁行阵", "龟甲阵", "锥形阵"], "阵形按钮文案")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-forms button')).every(b => !b.disabled)"),
        True,
        "阵形按钮初始均可点",
    )
    h.expect_eq(label_of(h, "do:speed"), "× 1", "初始倍速")
    h.expect_eq(label_of(h, "do:mode"), "手动", "初始托管文案")
    for key, text in [
        ("do:select@tang", "唐僧 Lv.15"),
        ("do:select@wukong", "孙悟空 Lv.15"),
        ("do:select@bajie", "猪八戒 Lv.15"),
        ("do:select@sha", "沙悟净 Lv.15"),
    ]:
        h.expect_eq(label_of(h, key), text, key + " 文案")
        h.expect_eq(btn_disabled(h, key), False, key + " 可点")

    # 倍速：×1 -> ×2 -> ×3（后续阵形冷却按 3 倍速等待）
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "二倍速文案")
    h.expect_eq(h.settings()["speed"], 2, "二倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 2, "二倍速持久化")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 3", "三倍速文案")
    h.expect_eq(h.settings()["speed"], 3, "三倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 3, "三倍速持久化")

    # 战中阵形切换：每次切换 3 秒冷却（3 倍速约 1 秒）
    switches = [
        ("雁行", "水阵扩展、悟空横扫", "龟甲"),
        ("龟甲", "护住唐僧、沙僧挡怪", "锥形"),
        ("锥形", "悟空集火突袭、后排易伤", "锋矢"),
        ("锋矢", "正面攻防加成", None),
    ]
    for name, tip, next_name in switches:
        h.click("do:form@" + name, settle=0.05)
        h.expect_eq(_form_active(h), name, name + " 高亮")
        h.expect_in(name + "：" + tip, h.text(".bt-focus"), name + " 阵形说明")
        h.expect_eq(btn_disabled(h, "do:form@" + name), True, name + " 切换后进入冷却")
        if next_name:
            _wait_form_ready(h, next_name)

    # 点击唐僧头像：展开三槽技能栏
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(h.attr(".bt-party .bt-picked", "data-id"), "tang", "唐僧头像选中")
    h.expect_eq(_skill_texts(h), ["甘露", "护身", "普度"], "唐僧技能栏文案")
    for idx in (0, 1, 2):
        h.expect_eq(btn_disabled(h, "do:skill@%d" % idx), False, "唐僧技能 %d 可点" % idx)

    # 取消选中，再重新选中
    h.click("do:select@tang", settle=0.08)
    _skills_hidden(h)
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .bt-picked').length"), 0, "取消头像选中")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)

    # 唐僧逐个施放三槽技能
    h.click("do:skill@0", settle=0.08)
    h.expect_in("唐僧 · 甘露", inner_text(h, ".bt-legend"), "甘露施放提示")
    _skills_hidden(h)
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(btn_disabled(h, "do:skill@0"), True, "甘露冷却禁用")
    h.expect(re.match(r"^\d+s$", inner_text(h, '.bt-skills [data-id="0"]')), "甘露冷却读秒")

    h.click("do:skill@1", settle=0.08)
    h.expect_in("唐僧 · 护身", inner_text(h, ".bt-legend"), "护身施放提示")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 2)
    h.click("do:skill@2", settle=0.08)
    h.expect_in("唐僧 · 普度", inner_text(h, ".bt-legend"), "普度施放提示")

    # 孙悟空：本命、战技、绝技三槽逐一施放
    h.click("do:select@wukong", settle=0.08)
    _skills_visible(h)
    h.expect_eq(h.attr(".bt-party .bt-picked", "data-id"), "wukong", "孙悟空头像选中")
    h.expect_eq(_skill_texts(h), ["筋斗云", "冲霄", "分身连击"], "孙悟空技能栏文案")
    for idx, skill_name in [(0, "筋斗云"), (1, "冲霄"), (2, "分身连击")]:
        if idx != 0:
            h.click("do:select@wukong", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in("孙悟空 · " + skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 猪八戒：三槽逐一施放
    h.click("do:select@bajie", settle=0.08)
    _skills_visible(h)
    h.expect_eq(_skill_texts(h), ["天河水阵", "畜生道雷罚", "天蓬轰击"], "猪八戒技能栏文案")
    for idx, skill_name in [(0, "天河水阵"), (1, "畜生道雷罚"), (2, "天蓬轰击")]:
        if idx != 0:
            h.click("do:select@bajie", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in("猪八戒 · " + skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 沙悟净：三槽逐一施放
    h.click("do:select@sha", settle=0.08)
    _skills_visible(h)
    h.expect_eq(_skill_texts(h), ["流沙壁垒", "卷帘横扫", "不动明王"], "沙悟净技能栏文案")
    for idx, skill_name in [(0, "流沙壁垒"), (1, "卷帘横扫"), (2, "不动明王")]:
        if idx != 0:
            h.click("do:select@sha", settle=0.08)
            _skills_visible(h)
        _wait_skill_ready(h, idx)
        h.click("do:skill@%d" % idx, settle=0.08)
        h.expect_in("沙悟净 · " + skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

    # 倍速回到 ×1
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 1", "倍速回到一倍")
    h.expect_eq(h.settings()["speed"], 1, "一倍速设置")
    h.expect_eq(h.stored_settings()["speed"], 1, "一倍速持久化")

    # 自动/手动托管切换；自动状态下点选头像只接管该英雄，不切回手动
    h.expect_eq(label_of(h, "do:mode"), "手动", "当前手动托管")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "切到自动托管")
    h.expect_eq(h.settings()["auto"], True, "自动托管设置")
    h.expect_eq(h.stored_settings()["auto"], True, "自动托管持久化")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(label_of(h, "do:mode"), "自动", "自动时点选头像保持自动")
    h.expect_eq(h.settings()["auto"], True, "点选头像不改自动设置")
    h.expect_eq(h.stored_settings()["auto"], True, "点选头像不改持久化设置")
    h.expect_in("自动跟随", h.text(".bt-focus"), "自动跟随提示保留")
    h.expect_in("手动接管唐僧", h.text(".bt-focus"), "点选英雄提示手动接管")
    h.click("do:select@tang", settle=0.08)
    _skills_hidden(h)
    h.expect_in("自动跟随", h.text(".bt-focus"), "取消选中后仍自动跟随")
    h.expect("手动接管" not in h.text(".bt-focus"), "取消选中后移除手动接管提示")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动", "切回手动托管")
    h.expect_eq(h.settings()["auto"], False, "手动托管设置")
    h.expect_eq(h.stored_settings()["auto"], False, "手动托管持久化")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "再次自动托管")

    # 暂停、继续、再暂停并撤退
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    pause_text = inner_text(h, ".bt-pause")
    h.expect_in("暂歇片刻", pause_text, "暂停面板标题")
    h.expect_in("撤退将按失败结算", pause_text, "暂停面板提示")
    h.click("do:resume", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === true; }", label="继续西行关闭暂停面板")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "继续后战斗仍在进行")
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="再次暂停")
    h.click("do:quit", settle=0.1)

    h.wait_title("全队倒下")
    run = h.state()["run"]
    wave = (run.get("point") or {}).get("wave") or 1
    h.expect_eq(
        inner_text(h, ".center h2"),
        "西梁女国 · 第%s段" % "一二三四五六七八九"[wave - 1],
        "失败续行标题",
    )
    h.expect_eq(
        inner_text(h, ".center p"),
        "全队倒下，自动西行中断。请香火复活续行，或结算回营整备。",
        "失败续行说明",
    )
    run = h.state()["run"]
    h.expect(run is not None, "失败后保留行程")
    h.expect_eq(run["failed"], True, "撤退标记失败")
    earned = run["earned"]
    refund = earned // 2
    h.expect_eq(row_text(h, "本场已获"), "%d 两" % earned, "本场已获")
    h.expect_eq(row_text(h, "回营返还 50%"), "%d 两" % refund, "回营返还")
    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "返还银两"), "+%d" % refund, "结算返还银两")
    h.expect_eq(row_text(h, "现有银两"), str(50000 + refund), "结算现有银两")
    s = h.state()
    h.expect_eq(s["silver"], 50000 + refund, "结算后银两")
    h.expect_eq(s["run"], None, "结算清除行程")
    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_kill_exp", "battle_full", "击杀小怪即时获得经验并升级刷新 HUD，失败撤退回滚本段击杀经验", timeout=15000)
def battle_kill_exp(h):
    h.wait_title("一路向西")
    h.js("() => { const s = XY.State.get(); s.level = 15; s.exp = XY.LEVEL.need(15) - 1; }")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0)
    # 新数值节奏下首杀可能早于初始 HUD 断言：进入后立即停帧，断言完再由 UI「继续西行」恢复。
    h.js("() => XY.Battle.pause()")
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(label_of(h, "do:select@tang"), "唐僧 Lv.15", "战斗初始等级")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-party .bt-lv')).every(e => e.textContent.trim() === 'Lv.15')"),
        True,
        "HUD 初始等级",
    )
    h.click("do:resume", settle=0.1)
    # 等击杀小怪：日志出现击杀与经验，全队 HUD 实时升到 Lv.16。
    h.wait_js(
        "() => { const el = document.querySelector('.bt-log');"
        " return !!el && /击杀 [1-9]/.test(el.textContent) && /经验 \\+\\d+/.test(el.textContent); }",
        timeout=8000,
        label="击杀小怪出现经验日志",
    )
    h.wait_js(
        "() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-lv')).map(e => e.textContent.trim());"
        " if (!els.length || !els.every(t => t === els[0])) return false;"
        " const m = /^Lv\\.(\\d+)$/.exec(els[0]); return !!m && +m[1] >= 16; }",
        timeout=8000,
        label="击杀升级后 HUD 等级刷新",
    )
    lv = h.js(
        "() => { const els = Array.from(document.querySelectorAll('.bt-party .bt-lv')).map(e => e.textContent.trim());"
        " const button = document.querySelector('[data-do=\"select\"][data-id=\"tang\"]');"
        " return { text: els[0], all: els.every(t => t === els[0]), label: button ? button.getAttribute('aria-label') : '', level: XY.State.get().level }; }"
    )
    h.expect_eq(lv["all"], True, "全队 HUD 等级一致")
    h.expect_eq(lv["label"], "唐僧 " + lv["text"], "升级后头像可访问文案同步")
    h.expect_eq(lv["level"], int(lv["text"].split(".")[1]), "击杀经验即时升级")
    # 撤退按失败回滚本段击杀经验（含刚升的等级）。
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    h.click("do:quit", settle=0.1)
    h.wait_title("全队倒下")
    s = h.state()
    h.expect_eq(s["level"], 15, "失败撤退回滚击杀升级")
    h.expect_eq(s["exp"], 328, "失败撤退回滚击杀经验")
    h.click("do:leave", settle=0.1)
    h.wait_title("第二十八难 · 回营")
    h.expect_eq(row_text(h, "等级"), "Lv.15 · 经验 328/329", "回营展示回滚后的等级")
    h.expect_eq(row_text(h, "返还银两"), "+0", "未过段返还银两")
    h.click("do:next", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("battle_auto_form", "battle_full", "自动托管按推荐自动切阵并进入冷却，手动托管不自动切阵", timeout=20000)
def battle_auto_form(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.expect_eq(label_of(h, "do:mode"), "手动", "初始手动托管")
    rec = h.js(
        "() => { const m = document.querySelector('.bt-focus').textContent.match(/推荐([^ ｜]+)/); return m ? m[1] : ''; }"
    )
    h.expect_in(rec, ["锋矢", "雁行", "龟甲", "锥形"], "读取推荐阵形")
    away = "雁行" if rec != "雁行" else "龟甲"
    h.click("do:form@" + away, settle=0.05)
    h.expect_eq(_form_active(h), away, "手动改为非推荐阵形")
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "切到自动托管")
    h.expect_eq(h.settings()["auto"], True, "自动托管设置")
    h.expect_eq(h.stored_settings()["auto"], True, "自动托管持久化")
    h.wait_js(
        "() => { const b = document.querySelector('.bt-forms button.active'); const m = document.querySelector('.bt-focus').textContent.match(/推荐([^ ｜]+)/); return !!b && !!m && b.dataset.id === m[1]; }",
        timeout=6000,
        label="自动托管切到推荐阵形",
    )
    h.expect_in("自动跟随", h.text(".bt-focus"), "自动跟随提示")
    h.expect_eq(
        h.js("() => { const dots = Array.from(document.querySelectorAll('.bt-party [data-id=\"wukong\"] .bt-dots i')); return dots.length === 3 && dots.every(i => i.classList.contains('bt-wait')); }"),
        True,
        "自动托管第一段三槽技能自动进入冷却",
    )
    h.wait_js(
        "() => { const el = document.querySelector('.bt-legend'); return !!el && el.textContent.includes('自动托管 · 技能与阵形自动切换'); }",
        timeout=6000,
        label="自动托管提示文案",
    )
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('.bt-forms button')).every(b => b.disabled)"),
        True,
        "自动切阵后进入冷却",
    )
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动", "切回手动托管")
    h.expect_eq(h.settings()["auto"], False, "手动托管设置")
    _wait_form_ready(h, away)
    h.click("do:form@" + away, settle=0.05)
    h.expect_eq(_form_active(h), away, "手动再次改为非推荐阵形")
    _wait_form_ready(h, rec)
    h.expect_eq(_form_active(h), away, "手动托管冷却结束后不自动切阵")


@case("battle_3d_smoke", "battle_full", "WebGL2 低模 3D 战场挂载、骨骼角色渲染、3D 血圈外切、点选集火与 2D 回退开关", timeout=25000)
def battle_3d_smoke(h):
    h.wait_title("一路向西")
    # 自动化/SwiftShader 环境默认关闭 3D，保持全部既有 2D 断言与 50 用例基线。
    h.expect_eq(h.js("() => XY.Field3D.enabled()"), False, "自动化环境默认回退 2D")
    h.js("() => { window.__xyForce3d = true; }")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => XY.Field.mode() === '3d' && !!XY.Field3D.info() && XY.Field3D.info().revision === '187'",
        label="3D 战场已启用",
    )
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground canvas').length"), 3, "3D 三画布叠层")
    h.expect_eq(h.js("() => XY.Field3D.info().units >= 1"), True, "3D 角色骨骼实例已生成")
    h.expect_eq(h.js("() => XY.Field3D.info().models >= 4"), True, "低模角色模型已按种类缓存")
    h.expect_eq(h.js("() => XY.Field3D.info().width > 0 && XY.Field3D.info().height > 0"), True, "3D 层随战场尺寸初始化")
    # 托管与倍速仍由 2D 上层 HUD 正常驱动
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "3D 下倍速按钮可用")
    # 3D 下血圈=碰撞圆外切（AC-1/AC-10）：用 XY.Field.info() 的 foeRings，条件等待至稳定贴圈帧
    _wait_ring_tangent(h, "__ringSnap3d", "3D ", timeout=12000)
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "自动", "3D 下自动托管按钮可用")
    # 3D 层不拦截指针：在战场右侧网格点按，直到经 2D 拾取选中敌人并出现集火文案
    picked = h.js("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const g = document.querySelector('.bt-ground'), r = g.getBoundingClientRect();
      for (let round = 0; round < 10; round++) {
        if (round) await wait(200);
        for (let yy = Math.floor(r.height * 0.2); yy < r.height * 0.8; yy += 12) {
          for (let xx = Math.floor(r.width * 0.45); xx < r.width * 0.95; xx += 12) {
            g.dispatchEvent(new MouseEvent('click', {bubbles: true, clientX: r.left + xx, clientY: r.top + yy}));
            const t = document.querySelector('.bt-legend').textContent.trim();
            if (t.startsWith('集火 · ')) return t;
          }
        }
      }
      return '';
    }""")
    h.expect_in("集火 · ", picked, "3D 下点敌人可集火选中")
    h.expect_eq(h.js("() => { window.__xyForce3d = false; return XY.Field3D.enabled(); }"), False, "关闭开关后回退 2D")


@case("battle_ring", "battle_full", "护法圈：Field.info 圈参数/画布叠层、血圈外切、日志伤害、甘露扩圈与 legend 提示", timeout=15000)
def battle_ring(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => { const i = XY.Field.info();"
        " return !!i && !!i.ring && i.ring.r >= 32 && i.ring.x > 0 && i.ring.y > 0"
        " && !!i.view && i.view.w > 0 && i.view.h > 0 && !!i.foeRings && i.foeRings.length >= 1; }",
        label="护法圈 info 初始可用（view.w/h>0、foeRings≥1）",
    )
    info = h.js(
        "() => { const i = XY.Field.info(); return { over: i.over, mode: i.mode, renderer: !!i.renderer, canvas: i.canvas }; }"
    )
    h.expect_eq(info["over"], True, "over 叠层可用")
    h.expect_in(info["mode"], ("2d", "3d"), "渲染模式")
    expected_canvas = 3 if info["mode"] == "3d" else (2 if info["renderer"] else 1)
    h.expect_eq(info["canvas"], expected_canvas, "画布叠层数与模式一致")

    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "二倍速")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 3", "三倍速")

    # 血圈=碰撞圆外切（AC-1）：条件等待至稳定贴圈帧（全部外切 + 至少 1 只贴圈）
    _wait_ring_tangent(h, "__ringSnap", "", timeout=10000)

    h.wait_js(
        "() => { const el = document.querySelector('.bt-log'); return !!el && /伤害 [1-9]/.test(el.textContent); }",
        timeout=8000,
        label="战斗日志出现伤害",
    )

    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 0)
    h.click("do:skill@0", settle=0.02)
    h.wait_js(
        "() => { const i = XY.Field.info(); const l = document.querySelector('.bt-legend');"
        " return !!i && !!i.ring && i.ring.r >= 41.59 && !!l && l.textContent.includes('唐僧 · 甘露'); }",
        timeout=4000,
        label="甘露后护法圈扩大（0.25s 坡道走满 r>=41.59）且 legend 提示",
    )
