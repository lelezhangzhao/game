#!/usr/bin/env python3
"""全按钮真实点击 e2e：启动同源 Mock 服务，用 Playwright 逐屏点击并校验业务逻辑。

用法：
    python3 tools/button-e2e.py                 # 跑全部用例并执行覆盖门禁
    python3 tools/button-e2e.py --list          # 列出用例
    python3 tools/button-e2e.py --case battle   # 仅跑名称包含 battle 的用例（跳过覆盖门禁）
    python3 tools/button-e2e.py --root www      # 指定静态站点根目录
"""
import argparse
import os
import sys
import time
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from e2e import cases  # noqa: E402
from e2e import report as report_mod  # noqa: E402
from e2e.harness import run_case  # noqa: E402
from e2e.mock_api import MockAPI  # noqa: E402
from e2e.server import E2EServer  # noqa: E402

CHROME_ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--enable-unsafe-swiftshader"]


def parse_args(argv=None):
    repo = TOOLS_DIR.parent
    parser = argparse.ArgumentParser(description="《一路向西》全按钮真实点击 e2e")
    parser.add_argument("--root", default=str(repo / "demo"), help="静态站点根目录（需包含 index.html）")
    parser.add_argument(
        "--report",
        default=str(repo / ".artifacts" / "button-e2e" / "report.json"),
        help="JSON 报告输出路径",
    )
    parser.add_argument(
        "--shots",
        default=str(repo / ".artifacts" / "button-e2e" / "shots"),
        help="失败截图输出目录",
    )
    parser.add_argument("--case", action="append", default=[], help="仅运行指定名称/子串用例，可重复")
    parser.add_argument("--list", action="store_true", help="列出全部用例后退出")
    parser.add_argument("--headed", action="store_true", help="有界面模式运行（本地排错）")
    return parser.parse_args(argv)


def launch_browser(playwright, headed=False):
    headless = not headed
    attempts = []

    def try_launch(label, **kwargs):
        try:
            return playwright.chromium.launch(headless=headless, args=CHROME_ARGS, **kwargs)
        except Exception as exc:
            attempts.append("%s: %s" % (label, exc))
            return None

    env_path = os.environ.get("XY_E2E_CHROME") or os.environ.get("CHROME_PATH")
    if env_path:
        browser = try_launch("XY_E2E_CHROME=" + env_path, executable_path=env_path)
        if browser:
            return browser
    browser = try_launch("channel=chrome", channel="chrome")
    if browser:
        return browser
    for candidate in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if Path(candidate).is_file():
            browser = try_launch(candidate, executable_path=candidate)
            if browser:
                return browser
    browser = try_launch("bundled chromium")
    if browser:
        return browser
    raise RuntimeError("无法启动 Chrome/Chromium：" + "；".join(attempts))


def env_fail(args, root, subset, started_at, message):
    rep = report_mod.build_report([], root, subset=subset, env_error=message, started_at=started_at)
    path = report_mod.write_report(rep, args.report)
    print("环境错误：%s" % message, file=sys.stderr)
    print("报告：%s" % path)
    return report_mod.EXIT_ENV


def main(argv=None):
    args = parse_args(argv)
    all_cases = cases.load_all()
    selected = all_cases
    if args.case:
        filters = args.case
        selected = [
            c for c in all_cases
            if any(f == c.name or f in c.name for f in filters)
        ]
        if not selected:
            print("未找到匹配用例：%s" % ", ".join(filters), file=sys.stderr)
            return report_mod.EXIT_ENV
    if args.list:
        for c in all_cases:
            print("%-34s %-18s %s" % (c.name, c.fixture, c.description))
        print("共 %d 个用例" % len(all_cases))
        return report_mod.EXIT_OK

    subset = len(selected) != len(all_cases)
    root = Path(args.root).resolve()
    started_at = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    if not (root / "index.html").is_file():
        return env_fail(args, root, subset, started_at, "未找到 %s/index.html" % root)

    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:
        return env_fail(args, root, subset, started_at, "缺少 playwright：%s" % exc)

    try:
        server = E2EServer(root, MockAPI()).start()
    except Exception as exc:
        return env_fail(args, root, subset, started_at, "启动本地服务失败：%s" % exc)

    results = []
    env_error = None
    shots = Path(args.shots)
    try:
        with sync_playwright() as playwright:
            try:
                browser = launch_browser(playwright, headed=args.headed)
            except Exception as exc:
                env_error = str(exc)
                browser = None
            if browser is not None:
                try:
                    total = len(selected)
                    for index, c in enumerate(selected, 1):
                        print("[%d/%d] %s (%s) ..." % (index, total, c.name, c.fixture), end=" ", flush=True)
                        result = run_case(browser, server, c, shots_dir=shots, verbose=True)
                        results.append(result)
                        status = "通过" if result["status"] == "passed" else "失败"
                        print(
                            "%s %dms 步骤%d 断言%d"
                            % (status, result["duration_ms"], result["steps"], result["assertions"]),
                            flush=True,
                        )
                        if result["status"] != "passed":
                            print("    错误：%s" % result.get("error"), flush=True)
                            if result.get("screenshot"):
                                print("    截图：%s" % result["screenshot"], flush=True)
                finally:
                    try:
                        browser.close()
                    except Exception:
                        pass
    finally:
        server.stop()

    report_data = report_mod.build_report(
        results, root, subset=subset, env_error=env_error, started_at=started_at
    )
    path = report_mod.write_report(report_data, args.report)
    print()
    print(report_mod.format_summary(report_data))
    failed = [r for r in results if r["status"] != "passed"]
    if failed:
        print("失败用例：")
        for r in failed:
            print("  - %s: %s" % (r["name"], r.get("error")))
    if env_error:
        print("环境错误：%s" % env_error, file=sys.stderr)
    if os.environ.get("GITHUB_ACTIONS") == "true":
        # GitHub Actions 注解：失败用例 / 未覆盖按钮直接显示在运行页
        for r in failed:
            print("::error title=button-e2e %s::%s" % (r["name"], str(r.get("error") or "").replace("\n", " ")[:900]))
        if env_error:
            print("::error title=button-e2e env::%s" % str(env_error).replace("\n", " ")[:900])
        uncovered = (report_data.get("summary") or {}).get("uncovered") or []
        if not failed and not env_error and uncovered:
            print("::error title=button-e2e uncovered::%s" % ", ".join(uncovered)[:900])
    print("报告：%s" % path)
    return report_mod.exit_code(report_data, subset=subset, env_error=env_error)


if __name__ == "__main__":
    sys.exit(main())
