"""核心流程用例：首页 / 队伍 / 战前 / 我的 / 装备 / 云端 / 主流程续行结算。"""
from .cases import (
    case, inner_text, row_text, bag_row, eq_title, label_of, clear_toast,
    wait_text, wait_key, row_map, bag_row_map, fill, pick_select, wait_sel, wait_title, btn_disabled,
    meta_active, has_key,
)
from .fixtures import FIXED_MS, DAY, WEEK, add_exp


def _settings_persisted(h, field, value, label=""):
    h.expect_eq(h.settings()[field], value, label + " 内存设置")
    h.expect_eq(h.stored_settings()[field], value, label + " 持久化设置")


@case("fresh_nav", "fresh", "新号首页、页签与锁定页、角色队伍与空装备槽")
def fresh_nav(h):
    # ?gx=0 页面级降级（AC-2）：开关关闭时首屏以原文文本渲染且不产生 .gx，回到正常路径后恢复图字。
    h.page.goto(h.base_url + "/?gx=0")
    h.page.wait_for_function(
        "() => !!(window.XY && XY.Glyph && XY.UI && XY.State && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)"
    )
    h.expect_eq(h.js("() => XY.Glyph.enabled()"), False, "?gx=0 图字降级开关")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .gx').length"), 0, "?gx=0 首屏不渲染 .gx")
    h.expect_eq(inner_text(h, "#screen h1"), "第一难　双叉岭", "?gx=0 首屏关卡原文")
    h.expect_eq(inner_text(h, '[data-do="prepare"]'), "整备出发", "?gx=0 首屏按钮原文")
    h.page.goto(h.base_url + "/")
    h.page.wait_for_function(
        "() => !!(window.XY && XY.Glyph && XY.UI && XY.State && XY.State.get() && document.getElementById('screen') && document.getElementById('screen').children.length)"
    )
    h.expect_eq(h.js("() => XY.Glyph.enabled()"), True, "回到正常路径图字启用")
    h.expect(h.js("() => document.querySelectorAll('#screen .gx').length > 0"), "正常路径首页渲染 .gx")

    h.wait_title("一路向西")
    h.expect_in("第一难　双叉岭", inner_text(h, "#screen h1"), "首页关卡")
    home_p = inner_text(h, "#screen .camp-body p")
    h.expect_in("一人上路", home_p, "首页进度")
    h.expect_in("下一站 · 寅将军", home_p, "首页下一站")
    h.expect_in("卷一 · 收徒", inner_text(h, ".ribbon"), "卷标")
    h.expect_in("Lv.1", inner_text(h, ".lv-tag"), "等级")
    keys = h.scan()
    for k in [
        "do:hero:tang", "do:hero:wukong", "do:hero:bajie", "do:hero:sha",
        "do:prepare", "do:map", "do:bag", "do:team",
        "do:tab:home", "do:tab:inn", "do:tab:dungeon", "do:tab:world", "do:tab:profile",
    ]:
        h.expect(k in keys, "首页缺少按钮 " + k)

    h.click("do:hero:tang", settle=0.08)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "唐僧 · 水", "唐僧面板")
    rows = row_map(h)
    h.expect("生命 / 防御" in rows and "攻击 / 法力" in rows, "唐僧属性行缺失: %r" % rows)
    h.expect_eq(row_text(h, "全队战力"), str(h.js("() => XY.State.teamPower()")), "全队战力")
    h.expect_eq(row_text(h, "携带异宝"), "尚未获得", "异宝")

    h.click("do:hero:wukong", settle=0.06)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "孙悟空 · 金", "悟空面板")
    h.expect_eq(row_text(h, "入队条件"), "通过第三难", "悟空入队条件")

    h.click("do:hero:bajie", settle=0.06)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "猪八戒 · 木", "八戒面板")
    h.expect_eq(row_text(h, "入队条件"), "通过第四难", "八戒入队条件")

    h.click("do:hero:sha", settle=0.06)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "沙悟净 · 土", "沙僧面板")
    h.expect_eq(row_text(h, "入队条件"), "通过第五难", "沙僧入队条件")

    h.click("do:bag", settle=0.08)
    h.expect_eq(eq_title(h), "装备 · 十槽", "装备页标题")
    h.expect_eq(inner_text(h, ".eq-detail strong"), "头槽为空", "空槽标题")
    h.expect_in("专属 · 仅沙悟净可穿 · 挑战妖王掉落", inner_text(h, ".eq-detail"), "空槽提示")
    h.expect_eq(inner_text(h, ".eq-top > span"), "银两 320", "装备页银两")
    h.expect(btn_disabled(h, "bag:compare"), "空槽时比较应禁用")
    h.click_disabled("bag:compare", check_state=True)
    h.click("bag:back:top", settle=0.08)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "沙悟净 · 土", "返回队伍保持角色")
    h.click("do:back", settle=0.08)
    h.wait_title("一路向西")

    h.click("do:team", settle=0.08)
    h.wait_title("西行队伍")
    h.expect_eq(inner_text(h, ".team-view h2"), "唐僧 · 水", "队伍入口默认唐僧")
    h.click("do:back", settle=0.08)
    h.wait_title("一路向西")

    h.click("do:tab:inn", settle=0.08)
    h.wait_title("客栈")
    npcs = h.js(
        "() => Array.from(document.querySelectorAll('.npc-grid .npc')).map(b => ({dis:!!b.disabled, txt:(b.innerText||'').replace(/\\s+/g,' ')}))"
    )
    h.expect_eq(len(npcs), 6, "客栈 NPC 数")
    h.expect(all(n["dis"] for n in npcs), "新号客栈 NPC 应全部锁定")
    for i in range(6):
        h.click_disabled("raw:npc#%d" % i, check_state=True)

    h.click("do:tab:world", settle=0.08)
    h.wait_title("万象")
    cards = h.js(
        "() => Array.from(document.querySelectorAll('.world-card')).map(b => ({dis:!!b.disabled, txt:(b.innerText||'').replace(/\\s+/g,' ')}))"
    )
    h.expect_eq(len(cards), 4, "万象卡片数")
    h.expect(all(c["dis"] for c in cards), "新号万象卡片应全部锁定")
    for i in range(4):
        h.click_disabled("raw:world#%d" % i, check_state=True)

    h.click("do:tab:dungeon", settle=0.08)
    h.wait_title("历练")
    h.expect_eq(meta_active(h), "tab:dungeon", "历练页签高亮")
    h.expect_eq(h.js("() => document.querySelectorAll('#screen .dw-card.locked').length"), 1, "历练锁定卡片数")
    body = inner_text(h, "#screen")
    h.expect_in("通关第9难解锁", body, "历练解锁提示")
    h.expect_in("十二档挑战：Lv.10 - Lv.120", body, "历练档位范围提示")
    h.expect_eq(
        h.js("() => document.querySelectorAll('#screen .tier-seg, #screen [data-do^=\"fight-\"], #screen [data-do^=\"sweep-\"]').length"),
        0, "锁卡不渲染分段与挑战/扫荡按钮",
    )

    h.click("do:tab:profile", settle=0.08)
    h.wait_title("我的 · 行者")
    h.click("do:back", settle=0.08)
    h.wait_title("一路向西")
    h.click("do:tab:home", settle=0.08)
    h.wait_title("一路向西")


@case("scout_forms", "fresh", "战前页阵形切换、持久化与装备返回")
def scout_forms(h):
    h.wait_title("一路向西")
    h.click("do:prepare", settle=0.08)
    h.wait_title("双叉岭 · 战前")
    h.expect_eq(inner_text(h, ".center h2"), "寅将军", "战前妖王")
    cp = inner_text(h, ".center p")
    expectation = {"第一难": cp, "土": cp, "一人上路": cp}
    for needle in expectation:
        h.expect_in(needle, cp, "战前信息")
    expected_counts = h.js(
        "() => XY.Battle.counts(XY.STAGES[0], XY.State.get().heroes.length).join(' → ') + ' → 妖王'"
    )
    h.expect_eq(row_text(h, "三段妖潮"), expected_counts, "三段妖潮")
    h.expect_in("点敌集火", inner_text(h, "#screen .panel"), "应对之策")
    h.expect_in("随机装备 ×1", row_text(h, "通关所得"), "通关所得")

    descs = {
        "锋矢": "攻+20% · 减伤20%",
        "雁行": "范围+40% · 横扫",
        "龟甲": "减伤40% · 攻-20%",
        "锥形": "集火+50% · 防后排",
    }
    for name in ["锋矢", "雁行", "龟甲", "锥形"]:
        h.click("do:form:" + name, settle=0.04)
        _settings_persisted(h, "formation", name, "阵形 " + name)
        h.expect_eq(h.attr('[data-do="form:%s"]' % name, "aria-pressed"), "true", name + " aria-pressed")
        h.expect_eq(
            h.js("() => { const h3 = Array.from(document.querySelectorAll('#screen .card h3')).find(x => x.textContent.includes('战中可切换')); return h3 ? h3.textContent : ''; }"),
            name + " · 战中可切换",
            name + " 说明标题",
        )
        h.expect_eq(
            h.js("() => { const h3 = Array.from(document.querySelectorAll('#screen .card h3')).find(x => x.textContent.includes('战中可切换')); return h3 && h3.nextElementSibling ? h3.nextElementSibling.textContent : ''; }"),
            descs[name],
            name + " 说明文案",
        )

    h.click("do:bag", settle=0.08)
    h.expect_eq(eq_title(h), "装备 · 十槽", "战前打开装备")
    h.click("bag:back:top", settle=0.08)
    h.wait_title("双叉岭 · 战前")
    h.expect_in("锥形 · 战中可切换", inner_text(h, "#screen .panel"), "返回战前保持阵形")
    h.click("do:back", settle=0.08)
    h.wait_title("一路向西")


@case("profile_prefs", "fresh", "我的页设置切换、诊断复制、反馈与云端入口")
def profile_prefs(h):
    h.click("do:tab:profile", settle=0.08)
    h.wait_title("我的 · 行者")
    card = inner_text(h, "#screen .card")
    for needle in ["已渡 0 难", "战力", "Lv.1", "经验 0/50", "银两 320", "香火 3", "功德 0", "灵蕴 0", "寻宝令 0", "限定券 0", "风华值 0", "本机存档"]:
        h.expect_in(needle, card, "手记")

    # 自动续关开关已移除：设置对象无 autoNext，我的页含 7 个开关。
    h.expect("autoNext" not in h.settings(), "设置不应再有 autoNext")
    keys = h.scan(strict_labels=False)
    h.expect(not any(k == "do:toggle:autoNext" for k in keys), "我的页不应再有 toggle:autoNext")
    toggles = sorted(k for k in keys if k.startswith("do:toggle:"))
    h.expect_eq(
        toggles,
        ["do:toggle:auto", "do:toggle:bossIntro", "do:toggle:dynamicMusic", "do:toggle:lowPerf", "do:toggle:music", "do:toggle:sound", "do:toggle:vibrate"],
        "我的页开关数量应为 7",
    )

    for key, on, off, field in [
        ("do:toggle:auto", "自动", "手动", "auto"),
        ("do:toggle:music", "开", "关", "music"),
        ("do:toggle:sound", "开", "关", "sound"),
        ("do:toggle:vibrate", "开", "关", "vibrate"),
        ("do:toggle:dynamicMusic", "开", "关", "dynamicMusic"),
        ("do:toggle:bossIntro", "开", "关", "bossIntro"),
    ]:
        h.click(key, settle=0.05)
        h.expect_eq(label_of(h, key), off, key + " 第一次标签")
        _settings_persisted(h, field, False, key)
        h.click(key, settle=0.05)
        h.expect_eq(label_of(h, key), on, key + " 第二次标签")
        _settings_persisted(h, field, True, key)
    h.expect(h.js("() => window.__vibrations.length") > 0, "开启振动时点击按钮应触发 navigator.vibrate")

    h.click("do:toggle:lowPerf")
    _settings_persisted(h, "lowPerf", True, "低性能模式")
    fields = ["masterVolume", "musicVolume", "battleVolume", "ambientVolume", "uiVolume"]
    for field in fields:
        h.page.locator('[data-volume="%s"]' % field).press("ArrowLeft")
        _settings_persisted(h, field, 99, field)
    h.click("do:resetAudio")
    _settings_persisted(h, "lowPerf", False, "重置低性能模式")
    for field in fields:
        _settings_persisted(h, field, 100, field)

    # ── S4 三主题切换入口（AC-4 / AC-5 / AC-7 / AC-9）──────────────────────────
    # 「我的」页技能风格行的三枚 do:theme:* 按钮：非 toggle: 前缀，切换即写
    # settings.skillTheme + 持久化 + SkillIcon.setTheme（唯一写 body.dataset.skillTheme）。
    h.expect_eq(h.settings()["skillTheme"], "ink", "默认 skillTheme=ink")
    h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), "ink", "默认 SkillIcon.getTheme=ink")
    h.expect_eq(h.js("() => document.body.dataset.skillTheme"), "ink", "默认 body.dataset.skillTheme=ink")
    theme_keys = sorted(k for k in h.scan(strict_labels=False) if k.startswith("do:theme:"))
    h.expect_eq(
        theme_keys,
        ["do:theme:dunhuang", "do:theme:glaze", "do:theme:ink"],
        "我的页应有三枚可见主题按钮",
    )
    for want in ["dunhuang", "glaze", "ink"]:
        h.click("do:theme:" + want, settle=0.06)
        h.expect_eq(h.settings()["skillTheme"], want, want + " 写入内存设置")
        h.expect_eq(h.stored_settings()["skillTheme"], want, want + " 持久化到 xy_settings_v1")
        h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), want, want + " getTheme 同步")
        h.expect_eq(h.js("() => document.body.dataset.skillTheme"), want, want + " body.dataset 同步")
        h.expect_eq(
            h.js("() => { const a = Array.from(document.querySelectorAll('.sk-theme.is-on')); return a.length === 1 ? a[0].dataset.do : ('count=' + a.length); }"),
            "theme:" + want,
            want + " 唯一 .sk-theme.is-on 命中该钮",
        )
        h.expect_eq(h.attr('[data-do="theme:%s"]' % want, "aria-pressed"), "true", want + " aria-pressed=true")
        # 主题切换是独立维度：不得改变 7 个 toggle 的集合（AC-5 与主题非 toggle: 前缀）
        after = sorted(k for k in h.scan(strict_labels=False) if k.startswith("do:toggle:"))
        h.expect_eq(
            after,
            ["do:toggle:auto", "do:toggle:bossIntro", "do:toggle:dynamicMusic", "do:toggle:lowPerf", "do:toggle:music", "do:toggle:sound", "do:toggle:vibrate"],
            want + " 切换后 toggle 集合仍恰为 7",
        )
    # setTheme 值域校验：非法值落回 ink 且仅写 body.dataset（不影响其余字段）
    h.js("() => XY.SkillIcon.setTheme('x')")
    h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), "ink", "非法主题值 setTheme('x') 落回 ink")
    h.expect_eq(h.js("() => document.body.dataset.skillTheme"), "ink", "非法主题值 body.dataset 落回 ink")

    h.click("do:copy", settle=0.12)
    h.expect_toast("诊断信息已复制")
    h.wait_js("() => window.__clipboardText.includes('一路向西')", label="剪贴板写入")
    copied = h.js("() => window.__clipboardText")
    version = h.js("() => XY.VERSION")
    for needle in ["一路向西 " + version, "第1难", "390×844", "本机存档"]:
        h.expect_in(needle, copied, "诊断信息")
    h.js("() => { window.__clipboardFail = true; }")
    h.click("do:copy", settle=0.12)
    h.expect_toast("无法访问剪贴板")
    h.js("() => { window.__clipboardFail = false; }")

    h.allow_console(r"mailto|Not allowed to launch|Failed to launch|ERR_ABORTED|External protocol|scheme")
    h.click("do:feedback", settle=0.15)
    h.expect_in("/xiyou", h.js("() => location.href"), "反馈后仍停留在游戏页")

    h.click("do:cloud", settle=0.12)
    h.wait_js("() => !!document.querySelector('#cloud-tabs')", label="云存档页")
    h.expect_eq(
        h.js("() => Array.from(document.querySelectorAll('#cloud-tabs button')).map(b => b.dataset.tab).join(',')"),
        "account,save,rank",
        "云端页签",
    )
    h.click("cloud:tab:save", settle=0.1)
    h.wait_text("#cloud-save", "登录后可同步进度")
    h.expect(has_key(h, "cloud:account"), "游客存档页应有前往登录按钮")
    h.click("cloud:account", settle=0.08)
    h.wait_sel("#cloud-user")
    h.click("cloud:back", settle=0.1)
    h.wait_title("我的 · 行者")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")


@case("legacy_settings_migrate", "legacy_auto_off", "旧版点选头像误关自动托管一次性迁移：恢复自动施法、写入 v3、设置无 autoNext 且手动关闭后不再重置")
def legacy_settings_migrate(h):
    h.wait_title("一路向西")
    h.expect_toast("已恢复自动施法 · 可在「我的」切换")
    st = h.settings()
    h.expect_eq(st["auto"], True, "旧档恢复自动托管")
    h.expect("autoNext" not in st, "设置不应再有 autoNext")
    h.expect_eq(st["v"], 3, "设置迁移版本")
    h.expect_eq(st["speed"], 2, "旧档 speed=1 映射为 ×2")
    stored = h.stored_settings()
    h.expect_eq(stored["auto"], True, "迁移恢复自动托管持久化")
    h.expect_eq(stored["v"], 3, "迁移版本持久化")
    h.expect_eq(stored["speed"], 2, "旧档 speed=1 映射为 ×2 持久化")
    h.expect("autoNext" not in stored, "迁移后设置不应写入 autoNext")

    h.click("do:tab:profile", settle=0.08)
    h.wait_title("我的 · 行者")
    h.expect_eq(label_of(h, "do:toggle:auto"), "自动", "我的页显示自动")
    h.expect(not has_key(h, "do:toggle:autoNext"), "我的页不应再有 toggle:autoNext")
    h.click("do:toggle:auto", settle=0.05)
    h.expect_eq(label_of(h, "do:toggle:auto"), "手动", "手动切换生效")
    h.expect_eq(h.stored_settings()["auto"], False, "手动关闭持久化")
    h.expect_eq(h.stored_settings()["v"], 3, "手动关闭仍为 v3")

    h.page.reload()
    h.wait_title("一路向西")
    h.expect_eq(h.settings()["auto"], False, "v3 设置不再重复迁移")
    h.expect("autoNext" not in h.settings(), "重载后设置仍无 autoNext")
    h.expect_eq(h.stored_settings()["auto"], False, "v3 手动关闭持久化保持")
    h.expect_eq(h.js("() => document.getElementById('toast').hidden"), True, "v3 设置启动不再提示恢复")

    # ── AC-6 旧档无 skillTheme 键的迁移幂等 ──────────────────────────────────
    # 写入不含 skillTheme 的旧 settings JSON（v1）→ 恢复后 skillTheme=ink，
    # 且 sound/music/vibrate/auto/formation 逐字段保持不变，speed 按 1→2/2→4/3→6 翻倍。
    h.js("""() => {
      localStorage.setItem('xy_settings_v1', JSON.stringify({
        v: 1, sound: false, music: false, vibrate: false,
        auto: true, formation: '\u96c1\u884c', speed: 3,
      }));
    }""")
    h.page.reload()
    h.wait_title("一路向西")
    st2 = h.settings()
    h.expect_eq(st2["skillTheme"], "ink", "旧档无 skillTheme 键恢复为 ink")
    h.expect_eq(st2["sound"], False, "迁移 sound 不变")
    h.expect_eq(st2["music"], False, "迁移 music 不变")
    h.expect_eq(st2["vibrate"], False, "迁移 vibrate 不变")
    h.expect_eq(st2["auto"], True, "迁移 auto 不变")
    h.expect_eq(st2["formation"], "雁行", "迁移 formation 不变")
    h.expect_eq(st2["speed"], 6, "旧档 speed=3 映射为 ×6")
    h.expect_eq(h.stored_settings()["skillTheme"], "ink", "迁移后 skillTheme=ink 持久化")
    h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), "ink", "迁移后 getTheme=ink")
    # 设 glaze → save → reload 仍 glaze（新维度随存档往返）
    h.click("do:tab:profile", settle=0.08)
    h.wait_title("我的 · 行者")
    h.click("do:theme:glaze", settle=0.06)
    h.expect_eq(h.stored_settings()["skillTheme"], "glaze", "glaze 选择持久化")
    h.page.reload()
    h.wait_title("一路向西")
    h.expect_eq(h.settings()["skillTheme"], "glaze", "reload 后仍 glaze")
    h.expect_eq(h.stored_settings()["skillTheme"], "glaze", "reload 后 glaze 保持持久化")
    h.expect_eq(h.js("() => XY.SkillIcon.getTheme()"), "glaze", "reload 后 getTheme=glaze")
    h.expect_eq(h.js("() => document.body.dataset.skillTheme"), "glaze", "reload 后 body.dataset=glaze")


@case("legacy_auto_next_ignored", "run_stage28_auto_next_off", "旧设置残留 autoNext:false 被忽略：设置不含 autoNext，第二十八难通关仍自动前往第二十九难")
def legacy_auto_next_ignored(h):
    h.expect("autoNext" not in h.settings(), "旧档残留 autoNext 不应进入设置对象")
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
    head = s["heroGear"]["tang"]["slots"]["head"]
    h.expect(any(it.get("name") == "凤翅金冠" and it.get("q") == 3 for it in head["items"]), "头槽掉落仙品凤翅金冠")
    h.expect_eq(head["items"][head["equipped"]].get("name"), "凤翅金冠", "高品质装备自动穿上")
