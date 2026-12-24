"""3D 渲染品质用例：info 诊断字段、像素统计/帧差、视口 resize 自适应与回退开关。"""
import json
from pathlib import Path

from .cases import case, wait_text
from . import visual

ARTIFACT_DIR = Path(__file__).resolve().parents[2] / ".artifacts" / "button-e2e" / "visual" / "current"


def _snap(h):
    return h.js(
        """() => {
          const i = XY.Field3D.info();
          const cv = document.querySelector('.bt-3d');
          const f = XY.Field.info();
          return {
            info: i,
            canvas: cv ? { width: cv.width, height: cv.height, cw: cv.clientWidth, ch: cv.clientHeight } : null,
            mode: XY.Field.mode(),
            fieldMode: f ? f.mode : null
          };
        }"""
    )


@case(
    "verify_3d_quality",
    "battle_full",
    "3D 渲染品质：info 新字段、像素/帧差、视口 resize 自适应与回退开关",
    timeout=45000,
)
def verify_3d_quality(h):
    h.wait_title("一路向西")
    h.expect_eq(h.js("() => XY.Field3D.enabled()"), False, "自动化环境默认回退 2D")
    h.js("() => { window.__xyForce3d = true; }")
    h.click("do:prepare", settle=0.1)
    h.wait_title("西梁女国 · 战前")
    h.click("do:enter", settle=0.1)
    wait_text(h, ".bt-title", "西梁女国 · 第1段")
    h.wait_js(
        """() => {
          if (XY.Field.mode() !== '3d') return false;
          const i = XY.Field3D.info();
          if (!i) return false;
          const num = v => typeof v === 'number' && Number.isFinite(v);
          return i.revision === '187'
            && num(i.units) && i.units > 0
            && num(i.models) && i.models >= 4
            && num(i.width) && i.width > 0 && num(i.height) && i.height > 0
            && num(i.ratio) && i.ratio >= 1 && i.ratio <= 2
            && num(i.pixelWidth) && i.pixelWidth > 0 && num(i.pixelHeight) && i.pixelHeight > 0
            && num(i.calls) && i.calls > 0
            && num(i.triangles) && i.triangles > 0
            && num(i.geometries) && i.geometries > 0
            && num(i.textures)
            && num(i.frameMs) && i.frameMs >= 0
            && i.glError === 0;
        }""",
        timeout=10000,
        label="3D info 新字段齐全且渲染输出正常",
    )

    s = _snap(h)
    info, cv = s["info"], s["canvas"]
    h.expect_eq(s["mode"], "3d", "Field.mode() 为 3d")
    h.expect_eq(s["fieldMode"], "3d", "Field.info().mode 为 3d")
    h.expect_eq(info["revision"], "187", "three 修订号")
    h.expect(info["units"] > 0, "3D 角色单位数 > 0（实际 %r）" % info["units"])
    h.expect(info["models"] >= 4, "3D 模型种类数 >= 4（实际 %r）" % info["models"])
    h.expect(info["width"] > 0 and info["height"] > 0, "3D 视口宽高 > 0（实际 %rx%r）" % (info["width"], info["height"]))
    h.expect(1.0 <= info["ratio"] <= 2.0, "3D 像素比 ratio ∈ [1,2]（实际 %r）" % info["ratio"])
    h.expect(cv is not None, ".bt-3d canvas 存在")
    h.expect_eq(info["pixelWidth"], cv["width"], "info.pixelWidth 与 .bt-3d canvas.width 一致")
    h.expect_eq(info["pixelHeight"], cv["height"], "info.pixelHeight 与 .bt-3d canvas.height 一致")
    h.expect(
        abs(info["pixelWidth"] - round(info["width"] * info["ratio"])) <= 1,
        "pixelWidth ≈ width × ratio（%r vs %r×%r）" % (info["pixelWidth"], info["width"], info["ratio"]),
    )
    h.expect(
        abs(info["pixelHeight"] - round(info["height"] * info["ratio"])) <= 1,
        "pixelHeight ≈ height × ratio（%r vs %r×%r）" % (info["pixelHeight"], info["height"], info["ratio"]),
    )
    h.expect(abs(info["width"] - cv["cw"]) <= 1, "info.width 与 .bt-3d 客户区宽度一致（%r vs %r）" % (info["width"], cv["cw"]))
    h.expect(info["calls"] > 0, "WebGL draw calls > 0（实际 %r）" % info["calls"])
    h.expect(info["triangles"] > 0, "WebGL triangles > 0（实际 %r）" % info["triangles"])
    h.expect(info["geometries"] > 0, "WebGL geometries > 0（实际 %r）" % info["geometries"])
    h.expect(info["textures"] >= 0, "WebGL textures 为数（实际 %r）" % info["textures"])
    h.expect_eq(info["glError"], 0, "WebGL glError 为 0")
    h.expect(0 <= info["frameMs"] < 60000, "frameMs 有限且合理（实际 %r）" % info["frameMs"])

    # ---- 像素统计与帧差（对 .bt-ground 真实渲染区域截图两帧）----
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    fa = ARTIFACT_DIR / "3d_frame_a.png"
    fb = ARTIFACT_DIR / "3d_frame_b.png"
    ground = h.page.locator(".bt-ground")
    ground.screenshot(path=str(fa))
    h.page.wait_for_timeout(350)
    ground.screenshot(path=str(fb))
    pa = visual.pixel_stats(fa)
    pb = visual.pixel_stats(fb)
    fd = visual.frame_diff(fa, fb)
    h.expect(pa["width"] > 0 and pa["height"] > 0, "3D 截图尺寸 > 0（%rx%r）" % (pa["width"], pa["height"]))
    h.expect(pa["colors"] >= 20, "3D 帧颜色数 >= 20（实际 %d）" % pa["colors"])
    # 全屏 WebGL 场景在 CI 软件渲染下众数色占比可低至 ~2%（实测 98.06%），上限留 1% 余量防过噪。
    h.expect(
        0.01 <= pa["non_bg_ratio"] <= 0.99,
        "3D 帧非背景覆盖率 ∈ [1%%, 99%%]（实际 %.2f%%）" % (pa["non_bg_ratio"] * 100.0),
    )
    h.expect(pb["colors"] >= 20, "3D 第二帧颜色数 >= 20（实际 %d）" % pb["colors"])
    h.expect(
        0.01 <= pb["non_bg_ratio"] <= 0.99,
        "3D 第二帧非背景覆盖率 ∈ [1%%, 99%%]（实际 %.2f%%）" % (pb["non_bg_ratio"] * 100.0),
    )
    h.expect(fd["diff_pixels"] > 0, "3D 两帧存在像素差异（实际差异 %d px）" % fd["diff_pixels"])
    print(
        "[visual] 3D 帧统计: 尺寸=%dx%d 颜色=%d 非背景=%.1f%% 帧差=%d px (%.3f%%)"
        % (pa["width"], pa["height"], pa["colors"], pa["non_bg_ratio"] * 100.0, fd["diff_pixels"], fd["diff_ratio"] * 100.0)
    )

    # ---- 视口 resize：360×640 后 info 尺寸更新且 canvas 后备尺寸/ratio 一致 ----
    bw, bh = info["width"], info["height"]
    h.page.set_viewport_size({"width": 360, "height": 640})
    h.wait_js(
        "() => { const i = XY.Field3D.info(); return !!i && i.width > 0 && i.height > 0"
        " && (i.width !== %s || i.height !== %s); }" % (json.dumps(bw), json.dumps(bh)),
        timeout=4000,
        label="视口变化后 3D info 尺寸更新",
    )
    h.page.wait_for_timeout(150)
    s2 = _snap(h)
    info2, cv2 = s2["info"], s2["canvas"]
    h.expect(s2["mode"] == "3d" and s2["fieldMode"] == "3d", "resize 后仍为 3D 模式")
    h.expect(info2["width"] > 0 and info2["width"] <= 360, "resize 后 3D 宽度合法（实际 %r）" % info2["width"])
    h.expect(info2["height"] > 0 and info2["height"] <= 640, "resize 后 3D 高度合法（实际 %r）" % info2["height"])
    h.expect(
        info2["width"] != bw or info2["height"] != bh,
        "resize 后 3D 尺寸发生变化（%rx%r -> %rx%r）" % (bw, bh, info2["width"], info2["height"]),
    )
    h.expect(cv2 is not None, "resize 后 .bt-3d canvas 仍存在")
    h.expect_eq(info2["pixelWidth"], cv2["width"], "resize 后 pixelWidth 与 canvas.width 一致")
    h.expect_eq(info2["pixelHeight"], cv2["height"], "resize 后 pixelHeight 与 canvas.height 一致")
    h.expect(1.0 <= info2["ratio"] <= 2.0, "resize 后 ratio ∈ [1,2]（实际 %r）" % info2["ratio"])
    h.expect(
        abs(info2["pixelWidth"] - round(info2["width"] * info2["ratio"])) <= 1,
        "resize 后 pixelWidth ≈ width × ratio（%r vs %r×%r）" % (info2["pixelWidth"], info2["width"], info2["ratio"]),
    )
    h.expect(
        abs(info2["pixelHeight"] - round(info2["height"] * info2["ratio"])) <= 1,
        "resize 后 pixelHeight ≈ height × ratio（%r vs %r×%r）" % (info2["pixelHeight"], info2["height"], info2["ratio"]),
    )
    h.expect_eq(info2["glError"], 0, "resize 后 glError 仍为 0")
    print(
        "[visual] 3D resize: %dx%d (canvas %dx%d, ratio %s) -> %dx%d (canvas %dx%d, ratio %s)"
        % (
            bw, bh, cv["width"], cv["height"], info["ratio"],
            info2["width"], info2["height"], cv2["width"], cv2["height"], info2["ratio"],
        )
    )

    # ---- 回退开关：关闭强制开关后 enabled() 为 false ----
    h.expect_eq(
        h.js("() => { window.__xyForce3d = false; return XY.Field3D.enabled(); }"),
        False,
        "关闭 __xyForce3d 后回退 2D",
    )


@case(
    "equip3d_gallery",
    "rich",
    "套装图鉴 3D 画廊：__xyEquip3d=true 入段后 9 套逐一 render 截图非白屏 + stats().tris≤30000（WebGL2 不可用则如实标未验证）",
    timeout=60000,
)
def equip3d_gallery(h):
    h.wait_title("一路向西")
    h.set_equip3d(True)
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    h.click("do:goEquip", settle=0.15)
    h.wait_title("套装图鉴")
    ok = h.js("() => { try { return !!XY.Equip3D.enabled(); } catch(e){ return false; } }")
    if not ok:
        print("[visual] equip3d_gallery: 当前 headless 环境 WebGL2 不可用（enabled()=false），3D 截图未验证")
        return
    h.wait_js("() => { try { return !!XY.Equip3D.ready(); } catch(e){ return false; } }", timeout=10000, label="Equip3D.ready()")
    ids = h.js("() => ((window.XY && XY.SETS) || []).map(s => s.id)")
    h.expect_eq(len(ids), 9, "图鉴画廊覆盖 9 套")
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    stage = h.page.locator("#screen .eq3d-stage")
    for sid in ids:
        h.js("(id) => { XY.Equip3D.setSet(id); XY.Equip3D.render(2.4); }", sid)
        h.page.wait_for_timeout(140)
        shot = ARTIFACT_DIR / ("equip3d_%s.png" % sid)
        stage.screenshot(path=str(shot))
        ps = visual.pixel_stats(shot)
        h.expect(ps["width"] > 0 and ps["height"] > 0, "%s 截图尺寸>0（%rx%r）" % (sid, ps["width"], ps["height"]))
        h.expect(ps["colors"] >= 8, "%s 3D 帧颜色数>=8（实际 %d）" % (sid, ps["colors"]))
        h.expect(
            0.005 <= ps["non_bg_ratio"] <= 0.995,
            "%s 3D 帧非白屏覆盖率合理（实际 %.2f%%）" % (sid, ps["non_bg_ratio"] * 100.0),
        )
        st = h.js("() => XY.Equip3D.stats()")
        h.expect(0 < st["tris"] <= 30000, "%s stats().tris<=30000（实际 %r）" % (sid, st["tris"]))
    print("[visual] equip3d_gallery: %d 套 3D 截图 + 三角面预算校验通过" % len(ids))
