"""matrix 单一事实源校验与影响面 fixture 自测。"""
import json
import re
from pathlib import Path

from . import impact

REQUIRED_AREAS = ["difficulty", "playability", "time", "3d", "display", "foundation"]
ALLOWED_PROFILES = ["default", "ci", "release", "apk"]
DEFAULT_PROFILES = ["default", "ci", "release"]
REQUIRED_BUDGET_KEYS = ["fast_s", "changed_s", "full_s", "apk_s"]

REQUIRED_ITEM_IDS = [
    "syntax",
    "node:auto-chain", "node:battle", "node:ring", "node:support", "node:level",
    "node:meta", "node:gacha", "node:dungeon", "node:fashion", "node:meta-ui",
    "node:icon", "node:effect", "node:bag-ui", "node:music", "node:skill",
    "node:difficulty", "node:time", "node:playability", "node:field3d",
    "pytest", "smoke", "browser:buttons",
]

IGNORE_SAMPLES = [
    ".qoder/repowiki/x", "xiyou-journey/x", ".artifacts/verify/latest.json",
    "results/x", "dist/x", "app/android/x", "server/.venv/x",
    "server/.pytest_cache/x", "tools/__pycache__/x.pyc",
]
NON_IGNORE_SAMPLES = [
    ".github/workflows/deploy.yml", ".githooks/pre-commit",
    "app/package.json", "app/scripts/example.js",
]


class MatrixError(Exception):
    pass


def load_matrix(path):
    path = Path(path)
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise MatrixError("无法读取 matrix：%s（%s）" % (path, exc))
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise MatrixError("matrix JSON 解析失败：%s" % exc)
    if not isinstance(data, dict):
        raise MatrixError("matrix 顶层必须为 JSON 对象")
    return data


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def validate_matrix(matrix):
    errors = []
    if not isinstance(matrix, dict):
        return ["matrix 顶层必须为 JSON 对象"]

    if matrix.get("version") != 1:
        errors.append("version 必须为 1（实际 %r）" % (matrix.get("version"),))

    areas = matrix.get("areas")
    if not isinstance(areas, dict):
        errors.append("areas 必须为对象")
    else:
        for name in REQUIRED_AREAS:
            if name not in areas:
                errors.append("areas 缺少领域 %s" % name)
            elif not isinstance(areas[name], str) or not areas[name].strip():
                errors.append("areas.%s 必须为非空说明文字" % name)
        for name in areas:
            if name not in REQUIRED_AREAS:
                errors.append("areas 含未知领域 %s" % name)

    budgets = matrix.get("budgets")
    if not isinstance(budgets, dict):
        errors.append("budgets 必须为对象")
    else:
        for key in REQUIRED_BUDGET_KEYS:
            value = budgets.get(key)
            if not _is_number(value) or value <= 0:
                errors.append("budgets.%s 必须为正数（实际 %r）" % (key, value))

    for field in ("ignore", "docs"):
        values = matrix.get(field)
        if not isinstance(values, list) or not values:
            errors.append("%s 必须为非空字符串数组" % field)
        elif any(not isinstance(p, str) or not p.strip() for p in values):
            errors.append("%s 每项必须为非空字符串" % field)

    ignore_list = matrix.get("ignore") if isinstance(matrix.get("ignore"), list) else []
    if ignore_list:
        for sample in IGNORE_SAMPLES:
            if not impact.matches_any(sample, ignore_list):
                errors.append("ignore 未覆盖 %s" % sample)
        for sample in NON_IGNORE_SAMPLES:
            if impact.matches_any(sample, ignore_list):
                errors.append("ignore 不应包含 %s" % sample)

    items = matrix.get("items")
    if not isinstance(items, list) or not items:
        errors.append("items 必须为非空数组")
        items = []

    ids = []
    node_count = 0
    browser_items = []
    covered_areas = set()
    for idx, item in enumerate(items):
        label = "items[%d]" % idx
        if not isinstance(item, dict):
            errors.append("%s 必须为对象" % label)
            continue
        iid = item.get("id")
        if not isinstance(iid, str) or not iid.strip():
            errors.append("%s.id 必须为非空字符串" % label)
        else:
            label = "item %s" % iid
            if iid in ids:
                errors.append("item id 重复：%s" % iid)
            ids.append(iid)
            if re.search(r"[/\\\s]", iid):
                errors.append("%s: id 不能包含路径分隔符或空白" % label)
            if iid.startswith("node:"):
                node_count += 1

        title = item.get("title")
        if not isinstance(title, str) or not title.strip():
            errors.append("%s: title 必须为非空字符串" % label)

        cmd = item.get("cmd")
        if (not isinstance(cmd, list) or not cmd
                or any(not isinstance(x, str) or not x.strip() for x in cmd)):
            errors.append("%s: cmd 必须为非空字符串数组" % label)

        item_areas = item.get("areas")
        if not isinstance(item_areas, list) or not item_areas:
            errors.append("%s: areas 必须为非空数组" % label)
            item_areas = []
        else:
            for area in item_areas:
                if not isinstance(area, str) or area not in REQUIRED_AREAS:
                    errors.append("%s: 未知 area %r" % (label, area))
            if len(set(a for a in item_areas if isinstance(a, str))) != len(item_areas):
                errors.append("%s: areas 不应重复" % label)

        paths = item.get("paths")
        if not isinstance(paths, list) or not paths:
            errors.append("%s: paths 必须为非空字符串数组" % label)
        else:
            for pattern in paths:
                if not isinstance(pattern, str) or not pattern.strip():
                    errors.append("%s: paths 含空项" % label)
                else:
                    try:
                        impact.glob_to_regex(pattern)
                    except Exception as exc:
                        errors.append("%s: 非法 glob %r（%s）" % (label, pattern, exc))

        budget = item.get("budget_s")
        timeout = item.get("timeout_s")
        budget_ok = _is_number(budget) and budget > 0
        timeout_ok = _is_number(timeout) and timeout > 0
        if not budget_ok:
            errors.append("%s: budget_s 必须 > 0（实际 %r）" % (label, budget))
        if not timeout_ok:
            errors.append("%s: timeout_s 必须 > 0（实际 %r）" % (label, timeout))
        if budget_ok and timeout_ok and not timeout > budget:
            errors.append("%s: timeout_s 必须 > budget_s" % label)

        if "fast" in item and not isinstance(item.get("fast"), bool):
            errors.append("%s: fast 必须为布尔值" % label)
        if "browser" in item and not isinstance(item.get("browser"), bool):
            errors.append("%s: browser 必须为布尔值" % label)

        profiles = item.get("profiles")
        if profiles is None:
            effective = list(DEFAULT_PROFILES)
        elif not isinstance(profiles, list) or not profiles:
            errors.append("%s: profiles 必须为非空数组" % label)
            effective = []
        else:
            effective = profiles
            for profile in profiles:
                if not isinstance(profile, str) or profile not in ALLOWED_PROFILES:
                    errors.append("%s: 非法 profile %r" % (label, profile))

        is_browser = bool(item.get("browser"))
        if is_browser:
            browser_items.append(iid)
            if "apk" not in effective:
                errors.append("%s: browser item 的 profiles 必须包含 apk" % label)

        non_apk_only = profiles is None or any(
            p in ("default", "ci", "release") for p in effective
        )
        if non_apk_only:
            for area in item_areas:
                if isinstance(area, str) and area in REQUIRED_AREAS:
                    covered_areas.add(area)

    if node_count < 19:
        errors.append("node 项不足 19 个（实际 %d）" % node_count)
    if not browser_items:
        errors.append("缺少 browser item（browser: true 且 profiles 含 apk）")
    for area in REQUIRED_AREAS:
        if area not in covered_areas:
            errors.append("领域 %s 未被任何非 apk-only item 覆盖" % area)

    missing_ids = [i for i in REQUIRED_ITEM_IDS if i not in ids]
    if missing_ids:
        errors.append("items 缺少架构固定项：%s" % ", ".join(missing_ids))
    else:
        order = [i for i in ids if i in REQUIRED_ITEM_IDS]
        if order != REQUIRED_ITEM_IDS:
            errors.append("items 顺序不符合架构 §4 固定顺序")

    return errors


def run_self_test(matrix, repo_root):
    """返回 (errors, checks)。校验 schema + 影响面 fixture 断言。"""
    errors = validate_matrix(matrix)
    checks = 1
    if errors:
        return errors, checks

    items = matrix["items"]
    all_ids = [it["id"] for it in items]
    fast_ids = [it["id"] for it in items if it.get("fast")]
    repo_root = Path(repo_root).resolve()

    def expect(condition, message):
        nonlocal checks
        checks += 1
        if not condition:
            errors.append(message)

    def sel(paths, **kwargs):
        return impact.select_items(matrix, paths, **kwargs)

    def ids_of(result):
        return [entry["id"] for entry in result["selected"]]

    def reasons_of(result):
        return {entry["id"]: entry["reason"] for entry in result["selected"]}

    # 1) glob（** 语义）
    expect(impact.match_glob("demo/js/x.js", "demo/**/*.js"), "glob: demo/**/*.js 应匹配 demo/js/x.js")
    expect(impact.match_glob("demo/x.js", "demo/**/*.js"), "glob: demo/**/*.js 应匹配 demo/x.js（** 可零层）")
    expect(impact.match_glob("demo/js/a/b/x.js", "demo/**/*.js"), "glob: demo/**/*.js 应匹配深层")
    expect(not impact.match_glob("demo/js/x.css", "demo/**/*.js"), "glob: demo/**/*.js 不应匹配 css")
    expect(not impact.match_glob("demo2/js/x.js", "demo/**/*.js"), "glob: demo/**/*.js 不应匹配 demo2")
    expect(impact.match_glob("demo/index.html", "demo/**"), "glob: demo/** 应匹配任意深度文件")
    expect(impact.match_glob("demo/js/deep/x.js", "demo/**"), "glob: demo/** 应匹配深层文件")
    expect(not impact.match_glob("demo2/index.html", "demo/**"), "glob: demo/** 不应匹配 demo2")
    expect(impact.match_glob("tools/a/b/x.js", "tools/**/*.js"), "glob: tools/**/*.js 应匹配深层")
    expect(impact.match_glob("tools/__pycache__/a.pyc", "**/__pycache__/**"), "glob: **/__pycache__/** 应匹配")
    expect(impact.match_glob("__pycache__/a.pyc", "**/__pycache__/**"), "glob: **/__pycache__/** 应匹配顶层")

    # 2) protected 精确规则（baselines 不受保护）
    for path in (
        "tools/verify.py", "tools/verify.sh", "tools/verify/impact.py",
        "tools/verify/matrix.json", ".github/workflows/deploy.yml",
        ".githooks/pre-commit", "app/package.json", "app/www/index.html",
    ):
        expect(impact.is_protected(path), "protected: %s 应为受保护路径" % path)
    expect(
        not impact.is_protected("tools/verify/baselines/difficulty.json"),
        "protected: tools/verify/baselines/** 不应受保护",
    )
    expect(
        not impact.is_protected("tools/verify/baselines/visual/home.png"),
        "protected: 视觉基线不应受保护",
    )

    # 3) fixture: demo/js/field3d.js
    res = sel(["demo/js/field3d.js"])
    field_ids = ids_of(res)
    expect(not res["forced_full"] and res["forced_full_reason"] is None,
           "fixture field3d.js 不应强制 full")
    for want in ("node:field3d", "node:effect", "browser:buttons"):
        expect(want in field_ids, "fixture field3d.js 应选中 %s（实际 %s）" % (want, field_ids))
    expect(reasons_of(res).get("node:field3d") == "path:demo/js/field3d.js",
           "fixture field3d.js 选择原因应为 path:<首个匹配>")

    # 4) fixture: demo/js/meta.js
    res = sel(["demo/js/meta.js"])
    meta_ids = ids_of(res)
    expect(not res["forced_full"], "fixture meta.js 不应强制 full")
    for want in ("node:time", "node:meta", "browser:buttons"):
        expect(want in meta_ids, "fixture meta.js 应选中 %s（实际 %s）" % (want, meta_ids))

    # 5) docs → 仅 selfcheck（0 items）
    for doc in ("docs/verification.md", "wiki/Testing.md", "AGENTS.md", "skills/ad-pipeline/SKILL.md"):
        res = sel([doc])
        expect(res["selected"] == [], "fixture %s 应仅 selfcheck（0 items）" % doc)
        expect(not res["forced_full"], "fixture %s 不应强制 full" % doc)
        expect(res["summary"] == "docs-only", "fixture %s summary 应为 docs-only" % doc)

    # 6) ignore：不 dirty、不触发选择
    ignored_raw = [".qoder/repowiki/x", "xiyou-journey/x"]
    res = sel(ignored_raw)
    expect(res["changed_files"] == [], "ignore 路径不应进入 changed_files")
    expect(set(res["ignored_files"]) == set(ignored_raw), "ignore 路径应记入 ignored_files")
    expect(not res["forced_full"], "ignore 路径不应强制 full")
    expect(ids_of(res) == fast_ids, "仅 ignore 改动等价无改动→fast 项")
    expect(all(e["reason"] == "no-changes" for e in res["selected"]),
           "仅 ignore 改动的选择原因应为 no-changes")
    expect(impact.compute_dirty(ignored_raw, matrix) is False, "ignore 路径不应计 dirty")

    # 7) unknown → 强制 full
    res = sel(["unknown/file.xyz"])
    expect(res["forced_full"], "unknown 路径应强制 full")
    expect(res["forced_full_reason"] == "unknown:unknown/file.xyz",
           "unknown 路径 forced_full_reason 应为 unknown:<path>")
    expect(ids_of(res) == all_ids, "unknown 强制 full 应按 matrix 顺序全选")

    # 8) protected / 引擎自身 → 强制 full
    res = sel(["tools/verify.py"])
    expect(res["forced_full"], "tools/verify.py 应强制 full")
    expect(res["forced_full_reason"] == "protected:tools/verify.py",
           "tools/verify.py forced_full_reason 应为 protected:<path>")
    expect(ids_of(res) == all_ids, "tools/verify.py 强制 full 应全选")
    for path in (
        "tools/verify.sh", "tools/verify/impact.py", "tools/verify/matrix.json",
        ".github/workflows/deploy.yml", ".githooks/pre-commit", "app/package.json",
    ):
        res = sel([path])
        expect(res["forced_full"] and res["forced_full_reason"] == "protected:" + path,
               "%s 应强制 full 且 reason=protected:%s" % (path, path))

    # 9) difficulty baseline：不被 protected，仅命中 node:difficulty
    res = sel(["tools/verify/baselines/difficulty.json"])
    expect(not res["forced_full"], "difficulty baseline 不应强制 full")
    expect(ids_of(res) == ["node:difficulty"],
           "difficulty baseline 应仅选中 node:difficulty（实际 %s）" % ids_of(res))
    res = sel(["tools/verify/baselines/visual/home.png"])
    expect(not (res["forced_full_reason"] or "").startswith("protected:"),
           "visual baseline 不应因 protected 强制 full")

    # 10) profile apk：任何模式仅 apk 项，默认 root=repo/app/www
    for mode in ("changed", "fast", "full"):
        res = sel(["demo/js/field3d.js"], mode=mode, profile="apk")
        expect(ids_of(res) == ["browser:buttons"],
               "profile apk（mode=%s）应仅选 browser:buttons（实际 %s）" % (mode, ids_of(res)))
        expect(not res["forced_full"], "profile apk 不应强制 full")
    root = impact.resolve_root("apk", None, repo_root)
    expect(root == (repo_root / "app" / "www").resolve(),
           "profile apk 默认 root 应为 repo/app/www（实际 %s）" % root)

    # 11) --item 跳过影响面选择（即使存在 protected 文件）
    res = sel(["tools/verify.py"], mode="changed", explicit_ids=["syntax"])
    expect(ids_of(res) == ["syntax"], "--item syntax 应只跑 syntax")
    expect(not res["forced_full"] and res["forced_full_reason"] is None,
           "--item 指定时应跳过影响面强制 full")

    # 12) 无改动 → fast 项
    res = sel([], mode="changed")
    expect(ids_of(res) == fast_ids, "无改动应跑 fast 项（实际 %s）" % ids_of(res))
    expect(all(e["reason"] == "no-changes" for e in res["selected"]),
           "无改动选择原因应为 no-changes")

    # 13) docs + 代码混合 → 正常按路径选，不走 docs-only
    res = sel(["docs/verification.md", "demo/js/field3d.js"])
    expect("node:field3d" in ids_of(res) and res["summary"] == "paths",
           "docs+代码混合应按路径选择对应 item")

    return errors, checks
