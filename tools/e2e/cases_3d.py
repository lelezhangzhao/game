"""3D 渲染品质用例：info 诊断字段、像素统计/帧差、视口 resize 自适应与回退开关。"""
import json
from pathlib import Path

from .cases import case, wait_text
from . import visual

ARTIFACT_DIR = Path(__file__).resolve().parents[2] / ".artifacts" / "button-e2e" / "visual" / "current"

# S5 返工(M5)：穿戴视图 soft-anchor 参考族——主工作区 .artifacts/equip-3d-proposal/V4-B/shot-wear-6.png
# 离线实测常量（不做 pixel 硬基线，swiftshader 跨机不稳；仅断言本帧亮度落在同一暖色族）。
# 实测：lum_mean 214.90 / lum_std 44.21 / nonwhite 0.860 / rgb_mean 220.6,216.4,196.0（暖）。
_WEAR_REF = {"lum_mean": 214.9, "lum_std": 44.2, "nonwhite": 0.860, "rgb": [220.6, 216.4, 196.0]}
_WEAR_BAND = {"lum_min": 120.0, "lum_max": 246.0, "std_min": 8.0, "nonwhite_min": 0.30}


def _lum_stats(path):
    """用 PIL 计算截图亮度均值/标准差、非白比与 RGB 均值（供 wear soft-anchor 同族判定）。"""
    Image, _ = visual._pil()
    im = Image.open(str(path)).convert("RGB")
    px = list(im.getdata())
    n = len(px)
    if n == 0:
        return {"lum_mean": 0.0, "lum_std": 0.0, "nonwhite": 0.0, "rgb": [0, 0, 0]}
    lum = [(p[0] * 299 + p[1] * 587 + p[2] * 114) // 1000 for p in px]
    mean = sum(lum) / n
    var = sum((x - mean) ** 2 for x in lum) / n
    nonwhite = sum(1 for x in lum if x < 245) / n
    rgb = [sum(p[i] for p in px) / n for i in range(3)]
    return {"lum_mean": mean, "lum_std": var ** 0.5, "nonwhite": nonwhite, "rgb": rgb}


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
            && num(i.models) && i.models >= 2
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
    h.expect(info["models"] >= 2, "3D 至少加载主角与敌方两种模型（实际 %r）" % info["models"])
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

    team = h.js("() => XY.HERO_ORDER")

    def check_lead(hero, hidden, label):
        h.expect_eq(h.js("() => Array.from(document.querySelectorAll('.bt-party .bt-lead'), b => b.dataset.id)"),
                    [hero], label + "：唯一主角头像")
        h.expect_eq(h.js("() => document.querySelector('.bt-skills').hidden"), hidden, label + "：技能栏状态")
        field = h.js("() => XY.Field.info()")
        h.expect_eq([seq for seq, _ in field["order"] if seq < 0], [team.index(hero) - 4], label + "：仅主角入场")
        h.expect_eq(field["runner"]["frame"], 0, label + "：少年待机")

    check_lead("wukong", True, "默认悟空居中")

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
    # v0.4.37 figurines 造型层：3D 场景铺满 .bt-ground（天空/地表网格 + 立绘 billboard），
    # 页面底色众数（实测 #ffd27a）在帧内几乎无残留 → 非背景覆盖率天然逼近 100%（实测 99.51%），
    # 原「≤ 99%」上界（旧口径：全屏 WebGL 场景众数色占比 ~2%）已不再是有效判据。
    # 该上界的本意是「防逐帧随机噪声帧」，故改用与噪声可分的确定性指标，不删判据：
    #   ① 非背景覆盖率 ≥ 1%（帧内有真实渲染内容，白屏/空帧会被抓）；
    #   ② 相异色占比 ≤ 60%（纯噪声帧 colors≈total → 比值≈1；实测 42482/145470=29.2%）；
    #   ③ 两帧差异占比 ≤ 50%（动画有界；逐帧随机噪声会接近 100%；实测 8.72%）。
    for tag, p in (("首帧", pa), ("第二帧", pb)):
        h.expect(
            p["non_bg_ratio"] >= 0.01,
            "3D %s非背景覆盖率 ≥ 1%%（实际 %.2f%%）" % (tag, p["non_bg_ratio"] * 100.0),
        )
        h.expect(
            p["colors"] / p["total"] <= 0.60,
            "3D %s相异色占比 ≤ 60%%（非纯噪声帧，实际 %.2f%%）" % (tag, p["colors"] / p["total"] * 100.0),
        )
    h.expect(pb["colors"] >= 20, "3D 第二帧颜色数 >= 20（实际 %d）" % pb["colors"])
    h.expect(fd["diff_pixels"] > 0, "3D 两帧存在像素差异（实际差异 %d px）" % fd["diff_pixels"])
    h.expect(
        fd["diff_ratio"] <= 0.50,
        "3D 两帧差异占比 ≤ 50%%（动画有界、非随机噪声，实际 %.3f%%）" % (fd["diff_ratio"] * 100.0),
    )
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

    h.click("do:select@tang", settle=0.08)
    check_lead("tang", False, "点唐僧切换主角")
    h.click("do:select@tang", settle=0.08)
    check_lead("tang", True, "收起技能栏后仍为唐僧")
    h.click("do:mode", settle=0)
    h.wait_js(
        """() => {
          const {order, runner} = XY.Field.info();
          return runner?.spiked && !!document.querySelector('.bt-party .bt-casting[data-id=wukong]')
            && !!document.querySelector('.bt-party .bt-lead[data-id=tang]')
            && order.filter(([seq]) => seq < 0).length === 1;
        }""",
        label="悟空托管施法时头像点亮，唐僧仍单人居中",
    )
    h.click("do:mode", settle=0)
    h.wait_js("() => !document.querySelector('.bt-party .bt-casting')", label="恢复手动后施法状态消退")

    # 读取同帧 WebGL 像素，不用外廓估算值代替实际渲染结果。
    pixels = h.js("""() => {
      const f = XY.Field3D, cv = document.querySelector('.bt-3d');
      const {width:w, height:h} = f.info(), x = w/2, y = h/2;
      const probe = document.createElement('canvas');
      probe.width = 100; probe.height = 100;
      const ctx = probe.getContext('2d', {willReadFrequently:true});
      let checked = 0;
      for (const [kind, name] of [['boss','牛魔王'], ['normal','巡山小妖'], ['flying','飞妖']]) {
        const u = {kind, name, x, y}, r = XY.foeR(kind)*w/100, d = 1.8*r;
        for (const t of [0, .5, 1]) {
          u.x = x + t*10;
          const units = [{u, kind, rawKind:kind, seq:1, dir:-1, gx:u.x, gy:y, foot:y+.34*d,
            d, rpx:r, lw:Math.max(2,.12*r), attack:t, hit:t===1?1:0}];
          f.plan(units,{t}); f.draw({t},units);
          ctx.clearRect(0,0,100,100);
          ctx.drawImage(cv,50-u.x,50-y,w,h);
          const data = ctx.getImageData(0,0,100,100).data;
          let max = 0;
          for(let i=0;i<10000;i++) if(data[4*i+3]>127)
            max = Math.max(max, Math.hypot(i%100-49.5, Math.floor(i/100)-49.5));
          if (!max || max>r*.5+1) return {kind,t,max,r};
          checked++;
        }
      }
      return checked;
    }""")
    h.expect_eq(pixels, 9, '普通怪、首领、飞怪在移动、出招、受击时实际像素不越圈')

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
        # M7：live 分支（WebGL2 不可用 / enabled()=false）被跳过时计入未验证，不静默记 passed
        h.mark_unverified("equip3d_gallery: headless WebGL2 不可用（enabled()=false），3D 截图与 tris 预算未验证")
        h.expect_eq(len(h.unverified), 1, "live 被跳过应显式记 1 条未验证")
        return
    h.wait_js("() => { try { return !!XY.Equip3D.ready(); } catch(e){ return false; } }", timeout=10000, label="Equip3D.ready()")
    ids = h.js("() => ((window.XY && XY.SETS) || []).map(s => s.id)")
    h.expect_eq(len(ids), 9, "图鉴画廊覆盖 9 套")
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    stage = h.page.locator("#screen .eq3d-stage")
    live_asserts = 0
    for sid in ids:
        # 默认 gear/陈列视图截图（原口径）
        h.js("(id) => { XY.Equip3D.setSet(id); XY.Equip3D.setView('gear', true); XY.Equip3D.render(2.4); }", sid)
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
        h.expect(0 < st["tris"] <= 30000, "%s gear stats().tris<=30000（实际 %r）" % (sid, st["tris"]))
        live_asserts += 4
        # M5：穿戴视图 setView('wear') 后 render(2.4) 截图 + 逐套 tris<=30000 + 同族 soft-anchor
        h.js("(id) => { XY.Equip3D.setSet(id); XY.Equip3D.setView('wear', true); XY.Equip3D.render(2.4); }", sid)
        h.page.wait_for_timeout(140)
        wshot = ARTIFACT_DIR / ("equip3d_%s_wear.png" % sid)
        stage.screenshot(path=str(wshot))
        wps = visual.pixel_stats(wshot)
        h.expect(wps["width"] > 0 and wps["height"] > 0, "%s wear 截图尺寸>0" % sid)
        h.expect(wps["colors"] >= 8, "%s wear 3D 帧颜色数>=8（实际 %d）" % (sid, wps["colors"]))
        h.expect(0.005 <= wps["non_bg_ratio"] <= 0.995, "%s wear 非白屏占比合理（实际 %.2f%%）" % (sid, wps["non_bg_ratio"] * 100.0))
        wst = h.js("() => XY.Equip3D.stats()")
        h.expect(0 < wst["tris"] <= 30000, "%s wear stats().tris<=30000（实际 %r）" % (sid, wst["tris"]))
        # soft-anchor（非 pixel 硬基线）：亮度均值/标准差/非白比落参考同族带，偏暖（R≥B）
        ls = _lum_stats(wshot)
        h.expect(_WEAR_BAND["lum_min"] <= ls["lum_mean"] <= _WEAR_BAND["lum_max"],
                 "%s wear 亮度均值 %.1f 应落同族带 [%s,%s]（参考 %.1f）" % (sid, ls["lum_mean"], _WEAR_BAND["lum_min"], _WEAR_BAND["lum_max"], _WEAR_REF["lum_mean"]))
        h.expect(ls["lum_std"] >= _WEAR_BAND["std_min"],
                 "%s wear 亮度标准差 %.1f 应>= %s（非纯色/非白屏，参考 %.1f）" % (sid, ls["lum_std"], _WEAR_BAND["std_min"], _WEAR_REF["lum_std"]))
        h.expect(ls["nonwhite"] >= _WEAR_BAND["nonwhite_min"],
                 "%s wear 非白像素比 %.2f 应>= %s（参考 %.2f）" % (sid, ls["nonwhite"], _WEAR_BAND["nonwhite_min"], _WEAR_REF["nonwhite"]))
        h.expect(ls["rgb"][0] >= ls["rgb"][2] - 6,
                 "%s wear 应偏暖（R%.1f ≥ B%.1f−6，同参考暖色族）" % (sid, ls["rgb"][0], ls["rgb"][2]))
        live_asserts += 8
    # M7：断言本用例确实观察到 ≥ 1 条 live 断言（否则应走 mark_unverified 分支）
    h.expect(live_asserts >= 1, "equip3d_gallery live 断言条数应>=1（实际 %d）" % live_asserts)
    print("[visual] equip3d_gallery: %d 套 gear+wear 截图、同族 soft-anchor 与三角面预算校验通过（live 断言 %d）" % (len(ids), live_asserts))
