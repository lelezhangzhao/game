"""取经图与战斗用例：章节切换、主流程挑战、站位/阵形/技能/倍速/自动托管/暂停撤退。"""
import json
import re
from pathlib import Path

from .cases import (
    case, inner_text, row_text, label_of, clear_toast, has_key,
    wait_text, wait_title, btn_disabled, pick_select,
)

# 贴圈/视觉居中截图证据目录（与 cases_3d.py 的 3d_frame_a/b.png 同目录，不入库）
ARTIFACT_DIR = Path(__file__).resolve().parents[2] / ".artifacts" / "button-e2e" / "visual" / "current"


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


def _blades_wait_js(snap_key):
    """圈沿刀轮稳定帧（AC-1/AC-3/AC-5/AC-7）：同一帧内取快照，避免跳帧比较。
    条件：轮已启用、刀数∈[4,6]、总刀数≤max、blits≤58、刀心半径与 Rpx 差≤1px、≥1 只怪 contact。
    快照只存派生量与计数，断言在 Python 侧完成（失败时报实际值）。"""
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0) || !Array.isArray(i.foeRings) || !Array.isArray(i.foeViews)) return false;"
        " const b = i.blades;"
        " if (!b || !b.enabled || !b.wheel) return false;"
        " const w = b.wheel, Rpx = i.ring.r * i.view.w / 100;"
        " if (!(w.n >= 4 && w.n <= 6) || !(b.count <= b.max) || !(b.blits <= 58)) return false;"
        " if (!(Math.abs(w.rpx - Rpx) <= 1)) return false;"
        " if (!(i.foeRings.length >= 1 && i.foeRings.some(f => f.contact))) return false;"
        " const num = x => typeof x === 'number' && Number.isFinite(x);"
        " const KEYS = JSON.stringify(['fake','kind','r','seq','x','y']);"
        " window[%s] = { enabled: !!b.enabled, reduced: b.reduced, level: b.level, tier: b.tier,"
        "   count: b.count, max: b.max, blits: b.blits, spikes: b.spikes, exits: b.exits,"
        "   wn: w.n, wphase: w.phase, wrpx: w.rpx, wantRpx: Rpx, wtrail: w.trail, wframe: w.frame, wkr: w.r, wrev: w.rev, wdir: w.dir,"
        "   heroN: b.heroes.length, heroSum: b.heroes.reduce((a, x) => a + x.n, 0),"
        "   heroIds: b.heroes.map(x => x.id).join(','),"
        "   heroBadN: b.heroes.filter(x => !(Number.isInteger(x.n) && x.n >= 0 && x.n <= 3)).length,"
        "   heroBadOrb: b.heroes.filter(x => !num(x.orbRpx) || !num(x.orbR)).length,"
        "   heroBadBuff: b.heroes.filter(x => !(x.buff === null || typeof x.buff === 'string')).length,"
        "   frN: i.foeRings.length,"
        "   frBad: i.foeRings.filter(f => !(typeof f.contact === 'boolean' && f.fake === false && num(f.touch)"
        "     && num(f.impactQ) && num(f.preQ) && num(f.hitAlive) && num(f.whiteA)"
        "     && typeof f.spark === 'boolean' && num(f.exitFade) && num(f.x) && num(f.y) && num(f.r))).length,"
        "   frContact: i.foeRings.filter(f => f.contact).length, frFake: i.foeRings.filter(f => f.fake !== false).length,"
        "   frSpark: i.foeRings.filter(f => f.spark).length,"
        "   frPreQMax: i.foeRings.reduce((m, f) => Math.max(m, f.preQ), 0),"
        "   frBadRange: i.foeRings.filter(f => !(f.impactQ >= 0 && f.impactQ <= 1 && f.preQ >= 0 && f.preQ <= 1"
        "     && f.hitAlive >= 0 && f.hitAlive <= 1 && f.whiteA >= 0 && f.whiteA <= 1 && f.exitFade >= 0 && f.exitFade <= 1)).length,"
        "   fvN: i.foeViews.length,"
        "   fvBadKeys: i.foeViews.filter(v => JSON.stringify(Object.keys(v).sort()) !== KEYS).length,"
        "   ringR: i.ring.r, vw: i.view.w };"
        " return true; }" % json.dumps(snap_key)
    )


def _wait_blades(h, snap_key, tag, timeout=10000):
    """圈沿刀轮契约逐条断言（架构 §E）：等级档→刀数、相位、刀心半径=Rpx、预算、foeRings 新字段、foeViews 不变。"""
    num01 = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) != float("inf")
    h.wait_js(
        _blades_wait_js(snap_key), timeout=timeout,
        label="%s圈沿刀轮稳定帧（n∈[4,6]、|wrpx−Rpx|≤1、blits≤58、≥1 只 contact）" % tag,
    )
    s = h.js("() => window[%s]" % json.dumps(snap_key))
    print("    [blades] %s快照: %s" % (tag, json.dumps(s, ensure_ascii=False)))
    h.expect_eq(s["enabled"], True, "%sblades.enabled 应为 true（战斗态有 ring）" % tag)
    h.expect(s["tier"] in (1, 2, 3), "%sblades.tier∈{1,2,3}（实际 %r）" % (tag, s["tier"]))
    h.expect_eq(s["wn"], [4, 5, 6][int(s["tier"]) - 1], "%s轮上刀数应 = [4,5,6][tier-1]（tier=%r → 实际 %r）" % (tag, s["tier"], s["wn"]))
    h.expect(s["level"] >= 1 and s["level"] <= 120, "%sblades.level 应在 [1,120]（实际 %r）" % (tag, s["level"]))
    h.expect(s["wphase"] > 0 and s["wphase"] <= 0.5 + 1e-9, "%swheel.phase 应∈(0, tick=0.5]（实际 %r）" % (tag, s["wphase"]))
    h.expect(abs(s["wrpx"] - s["wantRpx"]) <= 1, "%s刀心半径与 Rpx=ring.r*view.w/100 差应≤1px（实际 %r vs %r）" % (tag, s["wrpx"], s["wantRpx"]))
    h.expect(s["count"] <= s["max"], "%s总刀数 %r 应≤上限 %r" % (tag, s["count"], s["max"]))
    h.expect(s["blits"] <= 58, "%s本帧刀族 drawImage 次数 %r 应≤预算 58" % (tag, s["blits"]))
    h.expect(s["spikes"] <= 3 and s["exits"] <= 2, "%s交击槽应限流 spikes≤3、exits≤2（实际 %r/%r）" % (tag, s["spikes"], s["exits"]))
    h.expect(isinstance(s["reduced"], bool), "%sblades.reduced 应为布尔（实际 %r）" % (tag, s["reduced"]))
    # harness 全局 reduced_motion="reduce"（harness.py:277）→ 本用例真实验证的是降级链路
    if s["reduced"]:
        h.expect_eq(s["wtrail"], 0, "%sreduced 环境下 wheel.trail 应为 0（架构稳定值矩阵 reduced 行）" % tag)
        # DEF-B 已由生产 8227b43 修复、M2 三处漏门由 29fca39 修复 → 由「打印重现证据」升级为硬断言（不弱化）
        h.expect_eq(s["spikes"], 0, "%sreduced 环境交击获槽 spikes 应归零（架构 line 295 reduced 行）实际 %r" % (tag, s["spikes"]))
        h.expect_eq(s["exits"], 0, "%sreduced 环境 D 段残光获槽 exits 应归零（架构 line 295 reduced 行）实际 %r" % (tag, s["exits"]))
        h.expect_eq(s["frPreQMax"], 0, "%sreduced 环境 foeRings[].preQ 应恒 0（M2：接触弧退回 .55+.25·sin(t·9.4)）实际 %r" % (tag, s["frPreQMax"]))
    print("    [blades] %sreduced 取证: reduced=%r spikes=%r exits=%r trail=%r preQMax=%r\n"
          "    [blades] %sB1 口径取证: blits=%r spikes(获槽)=%r foeRings[].spark 实数=%r\n"
          "      ⇒ spikes/exits = 本帧获槽数，实发还受 blits≤58 截断；非饱和帧（blits<58）二者相等"
          % (tag, s["reduced"], s["spikes"], s["exits"], s["wtrail"], s["frPreQMax"],
             tag, s["blits"], s["spikes"], s["frSpark"]))
    # B1（架构 line 281–282 已改「获槽数」口径）浏览器侧守卫：获槽数 ≥ 环上 spark 标记数，非饱和帧必相等
    h.expect(s["frSpark"] <= s["spikes"],
        "%sfoeRings[].spark 枚数 %r 应≤ spikes 获槽数 %r（B1 口径：实发受 blits≤58 截断）" % (tag, s["frSpark"], s["spikes"]))
    if s["blits"] < 58:
        h.expect_eq(s["frSpark"], s["spikes"],
            "%s非饱和帧（blits=%r<58）实发火花枚数应等于 spikes 获槽数 %r（实际 %r）" % (tag, s["blits"], s["spikes"], s["frSpark"]))
    h.expect_eq(s["heroN"], 4, "%sheroes 应恰 4 位护法（实际 %r）" % (tag, s["heroN"]))
    h.expect(s["heroSum"] <= 8, "%s四人本命飞刀总数 %r 应≤8" % (tag, s["heroSum"]))
    h.expect_eq(s["heroBadN"], 0, "%s每位护法的 n 应为整数且∈[0,3]（越界 %d 项）" % (tag, s["heroBadN"]))
    h.expect_eq(s["heroBadOrb"], 0, "%s每位护法 orbRpx/orbR 应为有限值（非法 %d 项）" % (tag, s["heroBadOrb"]))
    h.expect_eq(s["heroBadBuff"], 0, "%sheroes[].buff 应为 null 或字符串（非法 %d 项）" % (tag, s["heroBadBuff"]))
    h.expect_eq(sorted(s["heroIds"].split(",")), sorted(["bajie", "sha", "tang", "wukong"]), "%sheroes.id 集合应为四护法" % tag)
    h.expect_eq(s["wkr"], s["ringR"], "%swheel.r 应等于 info().ring.r（实际 %r vs %r）" % (tag, s["wkr"], s["ringR"]))
    h.expect(num01(s["wrev"]) and num01(s["wdir"]), "%swheel.rev/dir 应为有限值（角速率契约）" % tag)
    h.expect_eq(s["wframe"], {1: "bladeMoon", 2: "bladeFang", 3: "bladeCleaver"}[int(s["tier"])],
        "%s轮上刀帧名应按等级档取值（tier=%r → 实际 %r）" % (tag, s["tier"], s["wframe"]))
    h.expect(num01(s["wtrail"]), "%swheel.trail 应为有限数值（无预兆帧可为 0，实际 %r）" % (tag, s["wtrail"]))
    h.expect_eq(s["frBad"], 0, "%sfoeRings 新字段类型应全合法（非法 %d 项）" % (tag, s["frBad"]))
    h.expect_eq(s["frBadRange"], 0, "%sfoeRings 四态量应全∈[0,1]（越界 %d 项）" % (tag, s["frBadRange"]))
    h.expect_eq(s["frFake"], 0, "%sfoeRings.fake 应恒 false（fake 怪不入环，违例 %d 项）" % (tag, s["frFake"]))
    h.expect(s["frContact"] >= 1, "%s至少 1 只怪 contact（实际 %r）" % (tag, s["frContact"]))
    h.expect_eq(s["fvBadKeys"], 0, "%sfoeViews 字段集应严格 ['fake','kind','r','seq','x','y']（越界 %d 项）" % (tag, s["fvBadKeys"]))
    return s


def _visual_outside_js(snap_key, mode):
    """怪物视觉居中于自身碰撞圆且随自身 rpx 缩放（AC-1/AC-2/AC-4/AC-5，替代旧 1.04*Rpx 外推口径）：
    - foeViews 每项 {seq,kind,fake,x,y,r} 字段合法（r>0）、kind 不为 scroll（scroll 不入 views）；
    - 非 fake 视图 seq 必在 foeRings（即非 fake 且非 scroll 的怪）、fake 视图 seq 不在 foeRings；
    - 视口 x 对齐：|v.x − fr.x| ≤ 1px；非飞行 |v.y − fr.y| ≤ 0.035*fr.r（lift=±0.018d，d≤1.8*rpx）；
      飞行 0 < fr.y − v.y ≤ 0.40*fr.r（lift∈[.11,.21]，d≤1.8*rpx → ≤0.378*rpx）；
    - 视觉半径随自身 rpx 缩放：v.r ≤ 1.62*fr.r（r2d=max((k+.15)d, shadowR) 上界）；
    - 3D：视图 x/y 为投影外接盒中心（m.mx/m.my）而非 gx/gy，故不做 x/y 对齐断言；
      只验同帧 Field3D.views() 与 foeViews 逐项一致（|Δ| ≤ 1e-6）且四至/16 角点有限。"""
    is3d = "true" if mode == "3d" else "false"
    return (
        "() => { const i = XY.Field.info();"
        " if (!i || !i.ring || !i.view || !(i.view.w > 0 && i.view.h > 0)"
        " || !Array.isArray(i.foeViews) || !i.foeViews.length || !Array.isArray(i.foeRings)) return false;"
        " const W = i.view.w, H = i.view.h;"
        " const num = x => typeof x === 'number' && Number.isFinite(x);"
        " const fv = i.foeViews;"
        " if (!fv.every(v => Number.isInteger(v.seq) && typeof v.kind === 'string' && typeof v.fake === 'boolean'"
        "   && num(v.x) && num(v.y) && num(v.r) && v.r > 0)) return false;"
        " if (!i.foeRings.every(f => Number.isInteger(f.seq) && num(f.x) && num(f.y) && num(f.r) && f.r > 0)) return false;"
        " const rings = new Map(i.foeRings.map(f => [f.seq, f]));"
        " const snap = { n: fv.length, foRings: i.foeRings.length, fakeN: fv.filter(v => v.fake).length,"
        "   scrollViews: fv.filter(v => v.kind === 'scroll').length, fakeInRings: 0, nonFakeMissing: 0,"
        "   flyingN: 0, maxDx: 0, maxDyRatio: 0, flyMinRatio: 0, flyMaxRatio: 0, maxRRatio: 0,"
        "   viewsN: 0, viewsMatch: false, maxR3Ratio: 0, cornersN: 0, r: i.ring.r, w: W, h: H };"
        " for (const v of fv) {"
        "   const f = rings.get(v.seq);"
        "   if (v.fake) { if (f) snap.fakeInRings++; continue; }"
        "   if (!f) { snap.nonFakeMissing++; continue; }"
        "   const ratio = v.r / f.r;"
        "   if (ratio > snap.maxRRatio) snap.maxRRatio = ratio;"
        "   if (%(is3d)s) continue;"
        "   const dx = Math.abs(v.x - f.x);"
        "   if (dx > snap.maxDx) snap.maxDx = dx;"
        "   if (!(dx <= 1)) return false;"
        "   if (!(ratio <= 1.62 + 1e-9)) return false;"
        "   if (v.kind === 'flying') {"
        "     const dr = (f.y - v.y) / f.r;"
        "     if (!(dr > 0) || !(dr <= 0.40 + 1e-9)) return false;"
        "     snap.flyingN++;"
        "     if (!snap.flyMinRatio || dr < snap.flyMinRatio) snap.flyMinRatio = dr;"
        "     if (dr > snap.flyMaxRatio) snap.flyMaxRatio = dr;"
        "   } else {"
        "     const dr = Math.abs(v.y - f.y) / f.r;"
        "     if (dr > snap.maxDyRatio) snap.maxDyRatio = dr;"
        "     if (!(dr <= 0.035 + 1e-9)) return false;"
        "   }"
        " }"
        " if (snap.scrollViews || snap.fakeInRings || snap.nonFakeMissing) return false;"
        " if (%(is3d)s) {"
        "   const vs = XY.Field3D.views();"
        "   if (!Array.isArray(vs) || vs.length !== fv.length) return false;"
        "   if (!vs.every((r, k) => { const v = fv[k];"
        "     return r.seq === v.seq && r.kind === v.kind && r.fake === v.fake"
        "       && Math.abs(r.x - v.x) <= 1e-6 && Math.abs(r.y - v.y) <= 1e-6 && Math.abs(r.r - v.r) <= 1e-6"
        "       && num(r.minX) && num(r.maxX) && num(r.minY) && num(r.maxY)"
        "       && Array.isArray(r.corners) && r.corners.length === 16 && r.corners.every(num); })) return false;"
        "   const ringsAll = new Map(i.foeRings.map(f => [f.seq, f]));"
        "   for (const r of vs) { const f = ringsAll.get(r.seq); if (f && f.r > 0 && r.r / f.r > snap.maxR3Ratio) snap.maxR3Ratio = r.r / f.r; }"
        "   snap.viewsN = vs.length; snap.viewsMatch = true; snap.cornersN = vs.length * 16;"
        " }"
        " window[%(key)s] = snap; return true; }"
    ) % {"is3d": is3d, "key": json.dumps(snap_key)}


def _wait_visual_outside(h, snap_key, tag, mode="2d", timeout=10000):
    h.wait_js(
        _visual_outside_js(snap_key, mode),
        timeout=timeout,
        label="%s视觉居中于自身碰撞圆且随 rpx 缩放（%s）" % (tag, mode),
    )
    snap = h.js("() => window[%s]" % json.dumps(snap_key))
    print("    [visual] %s视觉居中快照: %s" % (tag, json.dumps(snap, ensure_ascii=False)))
    h.expect(
        snap is not None and snap["scrollViews"] == 0 and snap["nonFakeMissing"] == 0 and snap["fakeInRings"] == 0,
        "%s视觉覆盖：scroll 不入 foeViews、非 fake 视图 seq 全在 foeRings、fake 不入 foeRings（快照 %r）" % (tag, snap),
    )
    if mode == "3d":
        h.expect(
            snap is not None and snap["viewsN"] == snap["n"] and snap["viewsMatch"] is True,
            "%s视觉同帧：Field3D.views() 与 foeViews 项数/seq/kind/fake/x/y/r 一致（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["cornersN"] == snap["viewsN"] * 16 and snap["viewsN"] >= 1,
            "%s投影外廓：views 每项外接盒四至/16 角点均为有限数（快照 %r）" % (tag, snap),
        )
    else:
        h.expect(
            snap is not None and snap["maxDx"] <= 1.0,
            "%s视觉居中：|v.x − foeRings.x| ≤ 1px（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["maxDyRatio"] <= 0.035,
            "%s视觉居中：非飞行 |v.y − foeRings.y| ≤ 0.035*rpx（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["flyingN"] >= 0 and snap["flyMaxRatio"] <= 0.40,
            "%s视觉居中：飞行 0 < (gy − v.y) ≤ 0.40*rpx（快照 %r）" % (tag, snap),
        )
        h.expect(
            snap is not None and snap["maxRRatio"] <= 1.62,
            "%s视觉缩放：v.r ≤ 1.62*rpx（快照 %r）" % (tag, snap),
        )


def _save_ground_shot(h, name):
    """贴圈帧 .bt-ground 截图证据（.artifacts/button-e2e/visual/current/，不入库）。"""
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    p = ARTIFACT_DIR / name
    h.page.locator(".bt-ground").screenshot(path=str(p))
    size = p.stat().st_size if p.is_file() else 0
    h.expect(p.is_file() and size > 0, "贴圈截图已保存：%s（%d 字节）" % (p.name, size))
    print("    [visual] 贴圈截图 %s %d bytes" % (p, size))
    return p


def _pick_visual_center(h):
    """按 foeViews 视觉中心真实派发 click 选取集火目标（AC-2/AC-9）：
    同目标连点会反选（battle.js focus===e ? null : e），多目标时轮转索引并避开上次目标；
    甘露/幻影无伤等 status 2.6 游戏秒与下一波 s.delay 期间点击被忽略，靠多轮重试覆盖。"""
    return h.js("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const g = document.querySelector('.bt-ground');
      const legend = () => { const el = document.querySelector('.bt-legend'); return el ? el.textContent.trim() : ''; };
      let idx = 0, last = -1;
      for (let round = 0; round < 40; round++) {
        const i = XY.Field.info();
        const inView = (i && i.view && Array.isArray(i.foeViews))
          ? i.foeViews.filter(v => v.x >= 0 && v.x <= i.view.w && v.y >= 0 && v.y <= i.view.h) : [];
        const real = inView.filter(v => !v.fake);
        const pool = real.length ? real : inView;
        if (pool.length) {
          let k = idx % pool.length;
          if (pool.length > 1 && pool[k].seq === last) { idx++; k = idx % pool.length; }
          const v = pool[k];
          if (pool.length > 1) idx++;
          last = v.seq;
          const r = g.getBoundingClientRect();
          g.dispatchEvent(new MouseEvent('click', {bubbles: true,
            clientX: r.left + v.x * r.width / i.view.w,
            clientY: r.top + v.y * r.height / i.view.h}));
          if (legend().startsWith('集火·')) return legend();
        }
        await wait(100);
        if (legend().startsWith('集火·')) return legend();
      }
      return legend();
    }""")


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
        ("雁行", "横扫", "龟甲"),
        ("龟甲", "减伤40%", "锥形"),
        ("锥形", "集火", "锋矢"),
        ("锋矢", "攻守", None),
    ]
    for name, tip, next_name in switches:
        h.click("do:form@" + name, settle=0.05)
        h.expect_eq(_form_active(h), name, name + " 高亮")
        h.expect_in(name + "·" + tip, h.text(".bt-focus"), name + " 阵形说明")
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
    h.expect_in("甘露", inner_text(h, ".bt-legend"), "甘露施放提示")
    _skills_hidden(h)
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    h.expect_eq(btn_disabled(h, "do:skill@0"), True, "甘露冷却禁用")
    h.expect(re.match(r"^\d+s$", inner_text(h, '.bt-skills [data-id="0"]')), "甘露冷却读秒")

    h.click("do:skill@1", settle=0.08)
    h.expect_in("护身", inner_text(h, ".bt-legend"), "护身施放提示")
    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 2)
    h.click("do:skill@2", settle=0.08)
    h.expect_in("普度", inner_text(h, ".bt-legend"), "普度施放提示")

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
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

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
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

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
        h.expect_in(skill_name, inner_text(h, ".bt-legend"), skill_name + " 施放提示")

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
        "败 · 香火续行",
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
    # 等击杀小怪：日志出现击杀，经验由头像等级与经验条实时刷新，全队 HUD 升到 Lv.16。
    h.wait_js(
        "() => { const el = document.querySelector('.bt-log');"
        " return !!el && /杀 [1-9]/.test(el.textContent); }",
        timeout=8000,
        label="击杀小怪日志",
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
        "() => { const m = document.querySelector('.bt-focus').textContent.match(/荐·([^　 ]+)/); return m ? m[1] : ''; }"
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
        "() => { const b = document.querySelector('.bt-forms button.active'); const m = document.querySelector('.bt-focus').textContent.match(/荐·([^　 ]+)/); return !!b && !!m && b.dataset.id === m[1]; }",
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
        "() => { const el = document.querySelector('.bt-legend'); return !!el && el.textContent.includes('自动托管'); }",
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
    # 圈沿刀轮在 3D 侧同样成立（同一次 info() 同帧取快照）；刀族不得新增画布
    _wait_blades(h, "__bladesSnap3d", "3D ", timeout=12000)
    h.expect_eq(h.js("() => document.querySelectorAll('.bt-ground canvas').length"), 3, "3D 刀族不新增画布（仍三画布叠层）")
    _save_ground_shot(h, "ring_3d_blades.png")
    # 3D 视觉居中：同帧 Field3D.views() 与 foeViews 逐项一致、投影外接盒四至/16 角点有限；贴圈截图 + glError
    _wait_visual_outside(h, "__viewSnap3d", "3D ", "3d")
    _save_ground_shot(h, "ring_3d_tangent.png")
    h.expect_eq(h.js("() => XY.Field3D.info().glError"), 0, "3D 外廓帧 glError 为 0")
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
            if (t.startsWith('集火·')) return t;
          }
        }
      }
      return '';
    }""")
    h.expect_in("集火·", picked, "3D 下点敌人可集火选中")
    # 3D 下视觉中心点击同样可集火（拾取走 2D 并集，视觉中心纳入）
    picked_vis = _pick_visual_center(h)
    h.expect_in("集火·", picked_vis, "3D 视觉中心点击可集火选中")
    h.expect_eq(h.js("() => { window.__xyForce3d = false; return XY.Field3D.enabled(); }"), False, "关闭开关后回退 2D")


@case("battle_ring", "battle_full", "护法圈：Field.info 圈参数/画布叠层、血圈外切、日志伤害、甘露扩圈与 legend 提示", timeout=15000)
def battle_ring(h):
    h.wait_title("一路向西")
    # 记录 XY.Sound.play 调用（无头环境 audio_stub 不产生音频节点，但 play 调用仍发生）：
    # 记录在包装层完成，不依赖音效开关 ON（battle 的 sound() 先于 audio 静音早退）。
    wrapped = h.js("""() => {
      window.__soundLog = []; window.__ding = [];
      const S = window.XY && XY.Sound;
      if (S && !S.__qaWrapped) {
        const orig = S.play;
        S.play = function (name, v, o) {
          const rec = { name: name, v: v, p: o && o.pitch };
          window.__soundLog.push(rec);
          if (name === 'ringDing') window.__ding.push(rec);
          return orig.apply(this, arguments);
        };
        S.__qaWrapped = true;
      }
      return !!(S && S.__qaWrapped);
    }""")
    h.expect_eq(wrapped, True, "已包装 XY.Sound.play 记录 ringDing 调用")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        "() => { const i = XY.Field.info();"
        " return !!i && !!i.ring && i.ring.r >= 24 && i.ring.x > 0 && i.ring.y > 0"
        " && !!i.view && i.view.w > 0 && i.view.h > 0 && !!i.foeRings && i.foeRings.length >= 1; }",
        label="护法圈 info 初始可用（r≥24、view.w/h>0、foeRings≥1）",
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
    # 圈沿刀轮契约（AC-1/AC-3/AC-5/AC-7）：同帧快照逐条断言 + 刀轮帧截图留证
    _wait_blades(h, "__bladesSnap2d", "2D ")
    _save_ground_shot(h, "ring_2d_blades.png")
    # 视觉居中于自身碰撞圆且随 rpx 缩放（AC-1/AC-2）：贴圈帧截图留证
    _wait_visual_outside(h, "__viewSnap", "", "2d")
    _save_ground_shot(h, "ring_2d_tangent.png")
    # 触圈叮噹声：贴圈帧前后至少 1 次 ringDing，音量/音高在约定范围（pitch clamp [0.5,2]）
    h.wait_js("() => Array.isArray(window.__ding) && window.__ding.length >= 1", timeout=4000, label="触圈叮噹声 ringDing 至少 1 次")
    dings = h.js("() => window.__ding")
    print("    [audio] 2D 触圈叮噹调用记录: %s" % json.dumps(dings, ensure_ascii=False))
    h.expect(
        isinstance(dings, list) and len(dings) >= 1
        and all(d.get("v") in (0.85, 1.0, 1.1) for d in dings)
        and all(isinstance(d.get("p"), (int, float)) and 0.5 <= d["p"] <= 2.0 for d in dings),
        "触圈叮噹声：v∈{0.85,1.0,1.1} 且 pitch∈[0.5,2]（记录 %r）" % (dings,),
    )

    h.wait_js(
        "() => { const el = document.querySelector('.bt-log'); return !!el && /伤 [1-9]/.test(el.textContent); }",
        timeout=8000,
        label="战斗日志出现伤害",
    )

    h.click("do:select@tang", settle=0.08)
    _skills_visible(h)
    _wait_skill_ready(h, 0)
    h.click("do:skill@0", settle=0.02)
    h.wait_js(
        "() => { const i = XY.Field.info(); const l = document.querySelector('.bt-legend');"
        " return !!i && !!i.ring && i.ring.r >= 31.19 && !!l && l.textContent.includes('甘露'); }",
        timeout=4000,
        label="甘露后护法圈扩大（0.25s 坡道走满 r>=31.19，实际 31.2）且 legend 提示",
    )
    # 甘露附魔落到唐僧本命刀（AC-3/AC-6）：buff='heal'、ring 驱动字段='rAdd'，且四人轨道半径仍为有限值
    eng = h.js(
        "() => { const b = XY.Field.info().blades;"
        " const t = b.heroes.filter(x => x.id === 'tang')[0] || {};"
        " return { buff: t.buff === undefined ? 'MISSING' : t.buff, ring: t.ring === undefined ? 'MISSING' : t.ring,"
        "   finiteOrb: b.heroes.filter(x => Number.isFinite(x.orbRpx)).length, n: b.heroes.length,"
        "   blits: b.blits, count: b.count, max: b.max, spikes: b.spikes }; }"
    )
    print("    [blades] 2D 甘露附魔快照: %s" % json.dumps(eng, ensure_ascii=False))
    h.expect_eq(eng["buff"], "heal", "甘露 → 唐僧本命刀附魔 buff=heal（实际 %r）" % (eng["buff"],))
    h.expect_eq(eng["ring"], "rAdd", "heal 附魔的圈侧驱动字段应为 rAdd（实际 %r）" % (eng["ring"],))
    h.expect_eq(eng["finiteOrb"], eng["n"], "附魔后每位护法 orbRpx 均为有限值（%r/%r）" % (eng["finiteOrb"], eng["n"]))
    h.expect(eng["blits"] <= 58 and eng["count"] <= eng["max"] and eng["spikes"] <= 3,
        "附魔帧预算与限流仍成立 blits≤58、count≤max、spikes≤3（快照 %r）" % (eng,))
    # 视觉居中整合（AC-2）：点 foeViews 视觉中心（而非逻辑点/血圈）即可集火
    picked = _pick_visual_center(h)
    h.expect_in("集火·", picked, "2D 视觉中心点击可集火选中")
