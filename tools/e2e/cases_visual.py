"""10 屏逐元素显示审计与视觉基线比较用例。"""
from .cases import case, eq_title, wait_text, wait_title
from . import visual

SCREENS = ["home", "atlas", "bag", "profile", "inn", "world", "gacha", "wardrobe", "codex", "dungeon"]


@case(
    "verify_visual_elements",
    "rich",
    "10 屏逐元素显示审计（溢出/可访问名/重叠/截断/资源/对比度）与视觉基线",
    timeout=45000,
)
def verify_visual_elements(h):
    rows = []

    def shot(name):
        data = visual.audit_elements(h, name)
        visual.check_baseline(h, name)
        summary = data["summary"]
        h.expect_eq(summary.get("label"), name, "审计标签=%s" % name)
        rows.append((name, summary))
        return summary

    # 1) home（首页/营地）
    h.wait_title("一路向西")
    shot("home")

    # 2) atlas（取经图）
    h.click("do:map", settle=0.1)
    h.wait_title("取经图")
    shot("atlas")
    h.click("do:back", settle=0.1)
    h.wait_title("一路向西")

    # 3) bag（装备 · 十槽）
    h.click("do:bag", settle=0.1)
    wait_text(h, ".eq-top strong", "装备 · 十槽", contains=False)
    h.expect_eq(eq_title(h), "装备 · 十槽", "装备页标题")
    shot("bag")
    h.click("bag:back:top", settle=0.1)
    h.wait_title("一路向西")

    # 4) profile（我的 · 行者）
    h.click("do:tab:profile", settle=0.1)
    h.wait_title("我的 · 行者")
    shot("profile")
    h.click("do:tab:home", settle=0.1)
    h.wait_title("一路向西")

    # 5) inn（客栈）
    h.click("do:tab:inn", settle=0.1)
    h.wait_title("客栈")
    shot("inn")

    # 6) world（万象）
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")
    shot("world")

    # 7) gacha（寻宝；metaPage 无页脚返回键，用主 tab 返回万象）
    h.click("do:goGacha", settle=0.1)
    h.wait_title("寻宝")
    shot("gacha")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")

    # 8) wardrobe（时装）
    h.click("do:goWardrobe", settle=0.1)
    h.wait_title("时装")
    shot("wardrobe")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")

    # 9) codex（西游图鉴）
    h.click("do:goCodex", settle=0.1)
    h.wait_title("西游图鉴")
    shot("codex")
    h.click("do:tab:world", settle=0.1)
    h.wait_title("万象")

    # 10) dungeon（历练）
    h.click("do:tab:dungeon", settle=0.1)
    h.wait_title("历练")
    shot("dungeon")

    h.expect_eq(len(rows), 10, "共审计 10 屏")
    h.expect_eq(sorted(name for name, _ in rows), sorted(SCREENS), "10 屏名称齐全")
    total_buttons = sum(int(s.get("buttons") or 0) for _, s in rows)
    total_interactive = sum(int(s.get("interactive") or 0) for _, s in rows)
    total_images = sum(int(s.get("images") or 0) for _, s in rows)
    total_issues = sum(int(s.get("issues") or 0) for _, s in rows)
    total_warnings = sum(int(s.get("warnings") or 0) for _, s in rows)
    h.expect_eq(total_issues, 0, "10 屏审计致命问题总数为 0")
    print("[visual] 10 屏审计汇总:")
    for name, s in rows:
        print(
            "  %-8s 按钮=%-2d 交互=%-2d 图片=%d/%d 画布=%d 文本=%d 对比度=%d(组%d,跳过%d) issues=%d warnings=%d"
            % (
                name,
                int(s.get("buttons") or 0),
                int(s.get("interactive") or 0),
                int(s.get("imagesLoaded") or 0),
                int(s.get("images") or 0),
                int(s.get("canvases") or 0),
                int(s.get("textNodes") or 0),
                int(s.get("contrastPairs") or 0),
                int(s.get("contrastGroups") or 0),
                int(s.get("contrastSkipped") or 0),
                int(s.get("issues") or 0),
                int(s.get("warnings") or 0),
            )
        )
    print(
        "[visual] 10 屏合计: 可见按钮=%d 交互元素=%d 图片=%d 致命问题=%d 警告=%d"
        % (total_buttons, total_interactive, total_images, total_issues, total_warnings)
    )
