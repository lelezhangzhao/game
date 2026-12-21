"""可玩性闭环与脏存档容错用例：新号核心循环、主 tab、重载持久化、坏档归一。"""
import json

from .cases import case, inner_text, row_text, label_of, wait_text, wait_title

_INIT_COND = (
    "() => !!(window.XY && XY.UI && XY.State && XY.State.get() && document.getElementById('screen')"
    " && document.getElementById('screen').children.length)"
)

_INVARIANT_JS = r"""
() => {
  const s = XY.State.get();
  const stat = XY.State.heroStats('tang');
  const fields = ['hp', 'atk', 'def', 'mdef', 'magic', 'crit', 'critDmg', 'spd', 'heal', 'interval'];
  const power = XY.State.teamPower();
  let serialized = '';
  try { serialized = JSON.stringify(s); } catch (_) { serialized = 'NaN'; }
  return {
    level: s.level, exp: s.exp, stage: s.stage, maxStage: s.maxStage,
    heroes: Array.isArray(s.heroes) ? s.heroes.slice() : s.heroes,
    levelInt: Number.isInteger(s.level) && s.level >= 1 && s.level <= XY.LEVEL.max,
    expInt: Number.isInteger(s.exp) && s.exp >= 0,
    heroesOk: Array.isArray(s.heroes) && s.heroes.length > 0 && s.heroes.every(id => !!XY.HEROES[id]),
    stageOk: Number.isInteger(s.stage) && s.stage >= 1 && s.stage <= XY.STAGES.length,
    maxStageOk: Number.isInteger(s.maxStage) && s.maxStage >= 1 && s.maxStage <= XY.STAGES.length,
    keysOk: Array.isArray(s.keys) && s.keys.every(k => typeof k === 'string'),
    clearedOk: !!s.cleared && typeof s.cleared === 'object' && !Array.isArray(s.cleared),
    metaOk: !!s.meta && typeof s.meta === 'object' && !Array.isArray(s.meta),
    metaV: s.meta ? s.meta.v : null,
    powerOk: Number.isFinite(power) && power > 0,
    power: power,
    statOk: fields.every(k => Number.isFinite(stat[k])),
    noNaN: !/NaN|Infinity/.test(serialized),
  };
}
"""


def _assert_invariants(h, label):
    inv = h.js(_INVARIANT_JS)
    h.expect(inv["levelInt"], "%s：等级为 1..%d 内整数，实际 %r" % (label, h.js("() => XY.LEVEL.max"), inv["level"]))
    h.expect(inv["expInt"], "%s：经验为非负整数，实际 %r" % (label, inv["exp"]))
    h.expect(inv["heroesOk"], "%s：heroes 为合法非空数组，实际 %r" % (label, inv["heroes"]))
    h.expect(inv["stageOk"], "%s：stage 在 1..81，实际 %r" % (label, inv["stage"]))
    h.expect(inv["maxStageOk"], "%s：maxStage 在 1..81，实际 %r" % (label, inv["maxStage"]))
    h.expect(inv["keysOk"], "%s：keys 为字符串数组" % label)
    h.expect(inv["clearedOk"], "%s：cleared 为对象" % label)
    h.expect(inv["metaOk"], "%s：meta 为对象" % label)
    h.expect_eq(inv["metaV"], 2, "%s：meta 版本" % label)
    h.expect(inv["powerOk"], "%s：teamPower 有限且 > 0，实际 %r" % (label, inv["power"]))
    h.expect(inv["statOk"], "%s：heroStats 字段均有限" % label)
    h.expect(inv["noNaN"], "%s：状态序列化不含 NaN/Infinity" % label)
    return inv


@case("verify_play_core_loop", "fresh", "新号核心闭环：出发战斗、倍速托管、撤退回营、主 tab、重载持久化", timeout=30000)
def verify_play_core_loop(h):
    h.wait_title("一路向西")
    s = h.state()
    h.expect_eq(s["stage"], 1, "新号初始关卡")
    h.expect_eq(s["level"], 1, "新号初始等级")
    h.expect_eq(s["heroes"], ["tang"], "新号初始队伍")
    h.expect_eq(s["silver"], 320, "新号初始银两")
    h.expect_eq(s["incense"], 3, "新号初始香火")
    h.expect_eq(s["cleared"], {}, "新号初始通关记录为空")

    h.click("do:prepare", settle=0.1)
    h.wait_title("双叉岭 · 战前")
    h.expect_eq(inner_text(h, ".center h2"), "寅将军", "战前妖王")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "双叉岭 · 第1段")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "进入战斗")

    # 倍速 1 → 2 → 3，label 与设置同步持久化
    h.expect_eq(label_of(h, "do:speed"), "× 1", "初始倍速 label")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 2", "倍速 ×2 label")
    h.click("do:speed", settle=0.05)
    h.expect_eq(label_of(h, "do:speed"), "× 3", "倍速 ×3 label")
    h.expect_eq(h.settings()["speed"], 3, "倍速写入内存设置")
    h.expect_eq(h.stored_settings()["speed"], 3, "倍速持久化")

    # 托管/手动切换：label 翻转且设置持久化
    mode_before = label_of(h, "do:mode")
    auto_before = h.settings()["auto"]
    h.expect(mode_before in ("自动", "手动"), "托管按钮初始文案 %r" % (mode_before,))
    h.click("do:mode", settle=0.05)
    h.expect_eq(label_of(h, "do:mode"), "手动" if mode_before == "自动" else "自动", "托管按钮文案翻转")
    h.expect_eq(h.settings()["auto"], not auto_before, "托管设置翻转")
    h.expect_eq(h.stored_settings()["auto"], not auto_before, "托管设置持久化")

    # 真实点击战场地面（选敌/空白）不报错且战斗继续
    box = h.page.locator(".bt-ground").bounding_box()
    h.expect(box is not None and box["width"] > 0 and box["height"] > 0, "战场地面可见")
    h.page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
    h.page.wait_for_timeout(80)
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "点地面后战斗仍在进行")

    # 暂停 → 撤退 → 结算回营
    # 倍速 ×3 下 CI 动作耗时更长，暂停前战斗可能已推进到第 2/3 段：
    # 暂停后（战斗冻结）读取当前段标题，撤退结算页段标题须与之保持一致。
    h.click("do:pause", settle=0.08)
    h.wait_js("() => { const p = document.querySelector('.bt-pause'); return !!p && p.hidden === false; }", label="暂停面板打开")
    bt_title = inner_text(h, ".bt-title")
    h.expect(bt_title in ("双叉岭 · 第1段", "双叉岭 · 第2段", "双叉岭 · 第3段"), "暂停时战斗段标题 %r" % (bt_title,))
    settle_title = bt_title.replace("第1段", "第一段").replace("第2段", "第二段").replace("第3段", "第三段")
    h.click("do:quit", settle=0.08)
    h.wait_title("全队倒下")
    h.expect_eq(inner_text(h, ".center h2"), settle_title, "撤退按失败结算")
    h.expect_eq(label_of(h, "do:play"), "免费续行", "失败页续行按钮")
    h.expect_eq(label_of(h, "do:leave"), "结算回营", "失败页结算按钮")
    h.click("do:leave", settle=0.1)
    h.wait_title("第一难 · 回营")
    h.expect_eq(inner_text(h, ".center h2"), "整备后再战", "回营副标题")
    h.expect(row_text(h, "返还银两").startswith("+"), "回营返还银两显示")
    h.expect("Lv." in row_text(h, "等级"), "回营等级行")
    h.expect(row_text(h, "现有银两").isdigit(), "回营现有银两为数字")
    s = h.state()
    h.expect_eq(s["run"], None, "结算清除行程")
    h.expect_eq(s["stage"], 1, "未通关仍停在第一难")
    h.expect(not s["cleared"].get("1"), "未通关不记 cleared")
    h.expect(s["silver"] >= 320, "结算后银两不应减少")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")

    # 主 tab 均可到达且标题非空
    for key, title in (
        ("do:tab:inn", "客栈"),
        ("do:tab:dungeon", "历练"),
        ("do:tab:world", "万象"),
        ("do:tab:profile", "我的 · 行者"),
    ):
        h.click(key, settle=0.1)
        h.wait_title(title)
        h.expect_eq(h.title(), title, "主 tab 标题 %s" % key)
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")

    # 存档已落盘，reload 后关键字段保持
    keys_in_storage = h.js("() => Object.keys(localStorage)")
    h.expect("xy_demo_v2:guest" in keys_in_storage, "存档已写入 localStorage（xy_demo_v2:guest）")
    s_before = h.state()
    h.page.reload()
    h.wait_js(_INIT_COND, timeout=8000, label="reload 后应用重新初始化")
    h.wait_title("一路向西")
    s_after = h.state()
    for field in ("stage", "maxStage", "level", "exp", "silver", "incense", "heroes", "cleared"):
        h.expect_eq(s_after.get(field), s_before.get(field), "reload 后存档字段 %s 保持" % field)
    h.expect_eq(s_after["meta"]["v"], 2, "reload 后 meta 版本保持 v2")


@case("verify_play_corrupt_save", "fresh", "脏存档容错：非法 JSON 与极端字段重载后正常渲染并归一合法", timeout=20000)
def verify_play_corrupt_save(h):
    h.wait_title("一路向西")
    h.expect_eq(h.js("() => XY.State.KEY"), "xy_demo_v1", "兼容旧存档键常量")
    keys = h.js("() => Object.keys(localStorage)")
    h.expect("xy_demo_v2:guest" in keys, "启动后主存档已写入 xy_demo_v2:guest")
    rec = h.js("() => JSON.parse(localStorage.getItem('xy_demo_v2:guest'))")
    h.expect(
        isinstance(rec, dict) and "payload" in rec and "revision" in rec and "dirty" in rec,
        "读取云存档记录结构 payload/revision/dirty，实际 %r" % (list(rec.keys()) if isinstance(rec, dict) else rec,),
    )
    payload = json.loads(rec["payload"])
    h.expect_eq(payload.get("stage"), 1, "新号存档 payload.stage")
    h.expect_eq(payload.get("heroes"), ["tang"], "新号存档 payload.heroes")

    # 场景 A：主存档为非 JSON 垃圾，且清掉备份/旧档键 → 回退新号并正常渲染
    h.js(
        """() => {
          localStorage.setItem('xy_demo_v2:guest', '{not-valid-json');
          ['xy_demo_v2:guest:bak', 'xy_demo_v1', 'xy_demo_v1_bak', 'xy_demo_v1:owner', 'xy_demo_v1:backup']
            .forEach(k => localStorage.removeItem(k));
        }"""
    )
    h.page.reload()
    h.wait_js(_INIT_COND, timeout=8000, label="非法 JSON 存档 reload 后初始化")
    h.wait_title("一路向西")
    inv = _assert_invariants(h, "非法 JSON 后")
    h.expect_eq(inv["stage"], 1, "非法 JSON 后回到第一难")
    h.expect_eq(inv["level"], 1, "非法 JSON 后回到 Lv.1")
    h.expect_eq(inv["heroes"], ["tang"], "非法 JSON 后回到新号队伍")
    h.expect_eq(h.state()["silver"], 320, "非法 JSON 后银两为新号 320")
    h.click("do:prepare", settle=0.1)
    h.wait_title("双叉岭 · 战前")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")

    # 场景 B：写入可解码但极端字段的存档记录 → 归一后仍可正常出发战斗
    h.js(
        """() => {
          const key = 'xy_demo_v2:guest';
          const bad = {
            stage: 999, maxStage: 999, level: 9999, exp: 999999, silver: -5,
            heroes: 'x', keys: [], cleared: {}, incense: 3
          };
          const rec = { payload: JSON.stringify(bad), revision: 0, dirty: false, time: 1768449600000 };
          localStorage.setItem(key, JSON.stringify(rec));
          localStorage.removeItem(key + ':bak');
          ['xy_demo_v1', 'xy_demo_v1_bak', 'xy_demo_v1:owner', 'xy_demo_v1:backup']
            .forEach(k => localStorage.removeItem(k));
        }"""
    )
    h.page.reload()
    h.wait_js(_INIT_COND, timeout=8000, label="极端字段存档 reload 后初始化")
    h.wait_title("一路向西")
    inv2 = _assert_invariants(h, "极端字段后")
    h.expect_eq(inv2["level"], 120, "level=9999 归一为满级 120")
    h.expect_eq(inv2["exp"], 0, "满级经验归一为 0")
    h.expect_eq(inv2["heroes"], ["tang"], "heroes='x' 归一为 ['tang']")
    h.expect_eq(inv2["stage"], 1, "stage=999 归一为 1")
    h.expect_eq(inv2["maxStage"], 1, "maxStage=999 归一为 1")

    # 归一后点整备出发正常进入战斗
    h.click("do:prepare", settle=0.1)
    h.wait_title("双叉岭 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "双叉岭 · 第1段")
    h.expect_eq(h.js("() => XY.Battle.isBattling()"), True, "脏档归一后可正常进入战斗")
