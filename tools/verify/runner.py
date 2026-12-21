"""验证引擎：CLI 解析、模式/profile 选择、顺序执行、基线更新与 pre-push 门禁。"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

from . import impact
from . import report as report_mod
from . import selfcheck

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_ENV = 2
EXIT_GATE = 3

REPO_ROOT = Path(__file__).resolve().parents[2]
MATRIX_PATH = REPO_ROOT / "tools" / "verify" / "matrix.json"
LATEST_PATH = REPO_ROOT / ".artifacts" / "verify" / "latest.json"
LEDGER_REL = "tools/verify/baselines/LEDGER.md"
MAX_WARNINGS = 50


def build_parser():
    parser = argparse.ArgumentParser(
        prog="tools/verify.py",
        description=(
            "统一验证入口（matrix 单一事实源）。\n"
            "模式：--fast | --changed（默认）| --full；profile：default|ci|release|apk；\n"
            "退出码：0 通过；1 项失败；2 环境错误；3 门禁问题。"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--fast", action="store_true", help="仅跑 fast 项（≤60s，供 pre-commit）")
    mode.add_argument("--changed", action="store_true", help="按改动路径选择受影响项（默认）")
    mode.add_argument("--full", action="store_true", help="按 matrix 顺序跑全部项")
    parser.add_argument(
        "--profile", choices=["default", "ci", "release", "apk"], default="default",
        help="执行 profile；apk 只跑 app/www 浏览器套件并默认 root=app/www",
    )
    parser.add_argument(
        "--base", default=None,
        help="对比基准 REF（默认 origin/master → master → HEAD；无效时退回 git status）",
    )
    parser.add_argument("--fail-fast", action="store_true", help="首个 item 失败即停止")
    parser.add_argument("--root", default=None, help="browser item 静态站点根（相对调用 cwd 解析）")
    parser.add_argument("--item", action="append", default=[], metavar="ID", help="只跑指定 item，可重复（跳过影响面选择）")
    parser.add_argument("--json", action="store_true", help="stdout 只输出摘要 JSON")
    parser.add_argument("--list", action="store_true", help="打印 matrix 项 id/领域/预算/命令")
    parser.add_argument("--explain", action="store_true", help="只打印选中项与选择原因，不执行")
    parser.add_argument("--self-test", action="store_true", help="校验 matrix schema 与影响面 fixture")
    parser.add_argument("--update-baselines", action="store_true", help="更新难度/显示基线并追加 LEDGER.md")
    parser.add_argument("--area", choices=["difficulty", "visual", "all"], default=None)
    parser.add_argument("--reason", default=None, help="--update-baselines 必填原因")
    parser.add_argument("--owner", default=None, help="--update-baselines 台账 owner（默认当前用户）")
    parser.add_argument("--pre-push-check", action="store_true", help="校验 latest.json 报告可过 pre-push")
    return parser


def _mode_from_args(args):
    if args.fast:
        return "fast"
    if args.full:
        return "full"
    return "changed"


def _out_stream(args):
    return sys.stderr if getattr(args, "json", False) else sys.stdout


def _to_text(value):
    if value is None:
        return ""
    if isinstance(value, bytes):
        return value.decode("utf-8", "replace")
    return str(value)


def _combine_output(stdout, stderr):
    parts = []
    if stdout:
        parts.append(_to_text(stdout))
    if stderr:
        parts.append(_to_text(stderr))
    if not parts:
        return ""
    text = parts[0]
    for part in parts[1:]:
        if text and not text.endswith("\n"):
            text += "\n"
        text += part
    return text


_UNSAFE_LOG_CHARS = re.compile(r"[^A-Za-z0-9._-]+")


def safe_log_name(item_id):
    """将 item id 安全化为可用于日志文件名的字符串（跨平台 / CI artifact 兼容）。

    例：browser:buttons → browser-buttons，node:auto-chain → node-auto-chain。
    """
    stem = _UNSAFE_LOG_CHARS.sub("-", str(item_id)).strip("-")
    return stem or "item"


def _load_matrix_or_none(repo_root):
    try:
        return selfcheck.load_matrix(Path(repo_root) / "tools" / "verify" / "matrix.json")
    except selfcheck.MatrixError as exc:
        print("matrix 错误：%s" % exc, file=sys.stderr)
        return None


def _validate_or_print(matrix):
    errors = selfcheck.validate_matrix(matrix)
    if not errors:
        return True
    for err in errors:
        print("selfcheck FAIL: %s" % err, file=sys.stderr)
    print("selfcheck 失败：%d 项（exit 3）" % len(errors), file=sys.stderr)
    return False


def _gather_changes(repo_root, matrix, args):
    base_ref, base_commit = impact.resolve_base(repo_root, args.base)
    head = impact.git_head(repo_root)
    status_all = impact.status_paths(repo_root)
    dirty = impact.compute_dirty(status_all, matrix)
    raw_changed = impact.collect_changed_paths(repo_root, base_ref)
    ignored_status = sorted({p for p in status_all if impact.is_ignored(p, matrix)})
    return {
        "base_ref": base_ref,
        "base_commit": base_commit,
        "git_head": head,
        "dirty": dirty,
        "status_all": status_all,
        "ignored_status": ignored_status,
        "raw_changed": raw_changed,
    }


def cmd_self_test(repo_root):
    matrix = _load_matrix_or_none(repo_root)
    if matrix is None:
        return EXIT_GATE
    errors, checks = selfcheck.run_self_test(matrix, repo_root)
    if errors:
        for err in errors:
            print("FAIL: %s" % err, file=sys.stderr)
        print("SELF-TEST FAIL：%d 项失败 / %d 项检查" % (len(errors), checks), file=sys.stderr)
        return EXIT_GATE
    print("SELF-TEST PASS：%d 项检查全部通过（matrix schema + 影响面 fixture）" % checks)
    return EXIT_OK


def cmd_list(matrix):
    items = matrix.get("items", [])
    node_count = sum(1 for it in items if str(it.get("id", "")).startswith("node:"))
    for it in items:
        flags = []
        if it.get("fast"):
            flags.append("fast")
        if it.get("browser"):
            flags.append("browser")
        flag_text = (" [" + ",".join(flags) + "]") if flags else ""
        print(
            "%-22s areas=%-30s budget=%-5s timeout=%-4s profiles=%s%s cmd=%s"
            % (
                it.get("id"), ",".join(it.get("areas") or []),
                "%ss" % it.get("budget_s"), "%ss" % it.get("timeout_s"),
                ",".join(impact.effective_profiles(it)), flag_text,
                " ".join(it.get("cmd") or []),
            )
        )
    print("共 %d 项（node %d 项）" % (len(items), node_count))
    return EXIT_OK


def cmd_explain(repo_root, matrix, args):
    mode = _mode_from_args(args)
    changes = _gather_changes(repo_root, matrix, args)
    try:
        selection = impact.select_items(
            matrix, changes["raw_changed"], mode=mode, profile=args.profile,
            explicit_ids=args.item or None,
        )
    except impact.UnknownItemError as exc:
        print("错误：%s" % exc, file=sys.stderr)
        return EXIT_GATE
    root = impact.resolve_root(args.profile, args.root, repo_root, cwd=os.getcwd())
    base_label = changes["base_ref"] or "status"
    if changes["base_commit"]:
        base_text = "%s@%s" % (base_label, changes["base_commit"][:7])
    else:
        base_text = base_label
    print(
        "mode=%s profile=%s base=%s git_head=%s dirty=%s root=%s"
        % (
            mode, args.profile, base_text,
            (changes["git_head"] or "unknown")[:7],
            "true" if changes["dirty"] else "false",
            str(root) if root is not None else "-",
        )
    )
    print("changed_files (%d):" % len(selection["changed_files"]))
    if not selection["changed_files"]:
        print("  (none)")
    for entry in selection["changed_files"]:
        print("  - %s [%s]" % (entry["path"], entry["selected_by"]))
    ignored_union = sorted(set(selection["ignored_files"]) | set(changes["ignored_status"]))
    print("ignored_files (%d):" % len(ignored_union))
    if not ignored_union:
        print("  (none)")
    groups = {}
    for path in ignored_union:
        key = path.split("/", 1)[0] if "/" in path else "(root)"
        groups.setdefault(key, []).append(path)
    for key in sorted(groups):
        group = groups[key]
        if len(group) <= 5:
            for path in group:
                print("  - %s" % path)
        else:
            for path in group[:3]:
                print("  - %s" % path)
            print("  ... %s 组共 %d 条，其余从略" % (key, len(group)))
    print("forced_full_reason=%s" % (selection["forced_full_reason"] or "none"))
    print("selection=%s" % selection["summary"])
    print("selected_items (%d):" % len(selection["selected"]))
    if not selection["selected"]:
        print("  (none；仅 selfcheck)")
    for entry in selection["selected"]:
        print("  - %s reason=%s" % (entry["id"], entry["reason"]))
    return EXIT_OK


def _pre_push_fail(reasons):
    print("pre-push-check FAIL（exit 3）：", file=sys.stderr)
    for reason in reasons:
        print("  - %s" % reason, file=sys.stderr)
    print("修复方法：在干净工作区（提交之后）运行并通过以下任一命令，再 push：", file=sys.stderr)
    print("  bash tools/verify.sh --changed", file=sys.stderr)
    print("  bash tools/verify.sh --full", file=sys.stderr)
    return EXIT_GATE


def cmd_pre_push_check(repo_root, matrix):
    latest_path = Path(repo_root) / ".artifacts" / "verify" / "latest.json"
    if not latest_path.is_file():
        return _pre_push_fail(["未找到 %s（请先运行验证生成报告）" % latest_path])
    try:
        latest = json.loads(latest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return _pre_push_fail(["无法读取 latest.json：%s" % exc])
    report_rel = latest.get("report") if isinstance(latest, dict) else None
    if not isinstance(report_rel, str) or not report_rel:
        return _pre_push_fail(["latest.json 缺少 report 路径"])
    report_path = Path(report_rel)
    if not report_path.is_absolute():
        report_path = Path(repo_root) / report_path
    if not report_path.is_file():
        return _pre_push_fail(["latest.json 指向的报告不存在：%s" % report_path])
    try:
        report = json.loads(report_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return _pre_push_fail(["无法读取报告 %s：%s" % (report_path, exc)])
    head = impact.git_head(repo_root)
    reasons = []
    if report.get("verdict") != "PASS":
        reasons.append("verdict=%r（要求 PASS）" % report.get("verdict"))
    if not head:
        reasons.append("无法读取当前 git HEAD")
    elif report.get("git_head") != head:
        reasons.append("git_head=%r != 当前 HEAD %s" % (report.get("git_head"), head))
    if report.get("dirty") is not False:
        reasons.append("dirty=%r（要求 false；工作区需干净，提交后再跑一次验证）" % report.get("dirty"))
    if report.get("mode") not in ("changed", "full"):
        reasons.append("mode=%r（要求 changed 或 full）" % report.get("mode"))
    if any(it.get("status") != "PASS" for it in report.get("items") or []):
        reasons.append("存在未通过 item")
    if reasons:
        return _pre_push_fail(reasons)
    print(
        "pre-push-check PASS：verdict=PASS mode=%s profile=%s git_head=%s dirty=false items=%d"
        % (
            report.get("mode"), report.get("profile"), report.get("git_head"),
            len(report.get("items") or []),
        )
    )
    return EXIT_OK


def _escape_md_cell(text):
    return " ".join(str(text).split()).replace("|", "\\|")


def _append_ledger(repo_root, area, reason, owner):
    ledger = Path(repo_root) / LEDGER_REL
    ledger.parent.mkdir(parents=True, exist_ok=True)
    existing = ledger.read_text(encoding="utf-8") if ledger.exists() else ""
    if not existing.strip():
        header = (
            "# 验证基线更新台账\n\n"
            "| date | area | reason | owner | short_sha |\n"
            "|---|---|---|---|---|\n"
        )
        ledger.write_text(header, encoding="utf-8")
    elif not existing.endswith("\n"):
        with ledger.open("a", encoding="utf-8") as fh:
            fh.write("\n")
    short = impact.git_short_head(repo_root) or "unknown"
    date = time.strftime("%Y-%m-%d")
    row = "| %s | %s | %s | %s | %s |\n" % (
        date, area, _escape_md_cell(reason), _escape_md_cell(owner), short,
    )
    with ledger.open("a", encoding="utf-8") as fh:
        fh.write(row)
    return ledger, row.strip()


def cmd_update_baselines(repo_root, matrix, args):
    if not args.area or not args.reason:
        print("错误：--update-baselines 需要 --area 与 --reason", file=sys.stderr)
        return EXIT_ENV
    steps = []
    if args.area in ("difficulty", "all"):
        steps.append(("difficulty", ["node", "tools/difficulty-test.js", "--write-baseline"], {}))
    if args.area in ("visual", "all"):
        steps.append((
            "visual",
            ["python3", "tools/button-e2e.py", "--case", "verify_visual_elements"],
            {"XY_UPDATE_BASELINES": "1"},
        ))
    out = _out_stream(args)
    for name, cmd, extra_env in steps:
        print("[update-baselines] %s: %s" % (name, " ".join(cmd)), file=out, flush=True)
        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        env.update(extra_env)
        t0 = time.monotonic()
        try:
            proc = subprocess.run(
                cmd, cwd=str(repo_root), env=env, capture_output=True, text=True,
                encoding="utf-8", errors="replace", timeout=900,
            )
        except subprocess.TimeoutExpired:
            print("  FAIL：超时（900s）", file=sys.stderr)
            return EXIT_FAILED
        except OSError as exc:
            print("  FAIL：无法启动：%s" % exc, file=sys.stderr)
            return EXIT_ENV
        elapsed = time.monotonic() - t0
        if proc.returncode != 0:
            print("  FAIL exit=%s %.2fs" % (proc.returncode, elapsed), file=sys.stderr)
            tail = "\n".join(_combine_output(proc.stdout, proc.stderr).splitlines()[-30:])
            if tail:
                print(tail, file=sys.stderr)
            if proc.returncode == 2:
                return EXIT_ENV
            if proc.returncode == 3:
                return EXIT_GATE
            return EXIT_FAILED
        print("  PASS %.2fs" % elapsed, file=out)
    try:
        owner = args.owner or os.environ.get("USER") or "unknown"
        ledger, row = _append_ledger(repo_root, args.area, args.reason, owner)
    except OSError as exc:
        print("写入 LEDGER.md 失败：%s" % exc, file=sys.stderr)
        return EXIT_ENV
    print("已追加基线台账：%s" % ledger.relative_to(repo_root).as_posix(), file=out)
    print("  %s" % row, file=out)
    return EXIT_OK


def cmd_run(repo_root, matrix, args):
    mode = _mode_from_args(args)
    json_mode = bool(args.json)
    out = _out_stream(args)

    changes = _gather_changes(repo_root, matrix, args)
    base_label = changes["base_ref"] or "status"
    git_head = changes["git_head"] or ""
    try:
        selection = impact.select_items(
            matrix, changes["raw_changed"], mode=mode, profile=args.profile,
            explicit_ids=args.item or None,
        )
    except impact.UnknownItemError as exc:
        print("错误：%s" % exc, file=sys.stderr)
        return EXIT_GATE
    root = impact.resolve_root(args.profile, args.root, repo_root, cwd=os.getcwd())
    by_id = {it["id"]: it for it in matrix["items"]}
    selected_items = [by_id[entry["id"]] for entry in selection["selected"]]

    now = time.localtime()
    run_id = time.strftime("%Y%m%d-%H%M%S", now) + "-%d" % os.getpid()
    started_at = time.strftime("%Y-%m-%dT%H:%M:%S%z", now)
    run_dir = Path(repo_root) / ".artifacts" / "verify" / run_id
    logs_dir = run_dir / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)

    warnings = []
    warnings_truncated = [False]

    def add_warning(message):
        message = str(message).strip()
        if not message:
            return
        if len(warnings) >= MAX_WARNINGS:
            warnings_truncated[0] = True
            return
        warnings.append(message)

    total_start = time.monotonic()
    item_results = []
    total_selected = len(selected_items)
    print(
        "验证开始：run_id=%s mode=%s profile=%s items=%d%s"
        % (
            run_id, mode, args.profile, total_selected,
            (" forced_full=" + selection["forced_full_reason"])
            if selection["forced_full_reason"] else "",
        ),
        file=out, flush=True,
    )

    for index, item in enumerate(selected_items, 1):
        cmd = list(item["cmd"])
        if item.get("browser") and root is not None:
            cmd.extend(["--root", str(root)])
        log_path = logs_dir / ("%s.log" % safe_log_name(item["id"]))
        env = os.environ.copy()
        env["XY_VERIFY_RUN_ID"] = run_id
        env["PYTHONUNBUFFERED"] = "1"
        t0 = time.monotonic()
        exit_code = None
        err_class = None
        out_text = ""
        err_text = ""
        try:
            proc = subprocess.run(
                cmd, cwd=str(repo_root), env=env, capture_output=True, text=True,
                encoding="utf-8", errors="replace", timeout=item["timeout_s"],
            )
            exit_code = proc.returncode
            out_text = proc.stdout or ""
            err_text = proc.stderr or ""
        except subprocess.TimeoutExpired as exc:
            exit_code = 124
            err_class = "timeout"
            out_text = _to_text(exc.stdout)
            err_text = _to_text(exc.stderr)
            if err_text and not err_text.endswith("\n"):
                err_text += "\n"
            err_text += "TIMEOUT: 超过 timeout_s=%ss\n" % item["timeout_s"]
        except OSError as exc:
            exit_code = 2
            err_class = "env"
            err_text = "无法启动命令：%s\n" % exc
        except Exception as exc:  # pragma: no cover
            exit_code = 1
            err_class = "fail"
            err_text = "执行异常：%s\n" % exc
        elapsed = time.monotonic() - t0
        log_text = _combine_output(out_text, err_text)
        try:
            log_path.write_text(log_text, encoding="utf-8")
        except OSError as exc:
            print("  写入日志失败：%s" % exc, file=sys.stderr)
        status = "PASS" if exit_code == 0 else "FAIL"
        if status == "FAIL" and err_class is None:
            if exit_code == 2:
                err_class = "env"
            elif exit_code == 3:
                err_class = "gate"
            else:
                err_class = "fail"
        budget_over = elapsed > item["budget_s"]
        if budget_over:
            add_warning(
                "WARN item_budget_over: %s %.2fs > %ss"
                % (item["id"], elapsed, item["budget_s"])
            )
        for line in log_text.splitlines():
            if "WARN " in line:
                add_warning("[%s] %s" % (item["id"], line.strip()))
        rel_log = log_path.relative_to(repo_root).as_posix()
        result = {
            "id": item["id"],
            "area": item["areas"][0],
            "areas": list(item["areas"]),
            "cmd": cmd,
            "status": status,
            "exit_code": exit_code,
            "duration_s": round(elapsed, 2),
            "budget_s": item["budget_s"],
            "budget_over": bool(budget_over),
            "log": rel_log,
            "error_class": err_class,
        }
        item_results.append(result)
        print(
            "[%d/%d] %s ... %s %.2fs"
            % (index, total_selected, item["id"], status, elapsed),
            file=out, flush=True,
        )
        if status != "PASS":
            print(
                "  exit_code=%s error_class=%s log=%s" % (exit_code, err_class, rel_log),
                file=out,
            )
            tail_lines = log_text.splitlines()[-20:]
            if tail_lines:
                print("  日志尾部：", file=out)
                for line in tail_lines:
                    print("    " + line, file=out)
        if args.fail_fast and status != "PASS":
            print(
                "fail-fast：首个失败即停止（剩余 %d 项未执行）"
                % (total_selected - index),
                file=out,
            )
            break

    total_elapsed = time.monotonic() - total_start
    if args.profile == "apk":
        budget_key = "apk_s"
    else:
        budget_key = {"fast": "fast_s", "changed": "changed_s", "full": "full_s"}[mode]
    mode_budget = (matrix.get("budgets") or {}).get(budget_key)
    if mode_budget is not None and total_elapsed > mode_budget:
        add_warning(
            "WARN mode_budget_over: mode=%s profile=%s %.2fs > %ss"
            % (mode, args.profile, total_elapsed, mode_budget)
        )
    if warnings_truncated[0]:
        print("提示：warnings 超过 %d 条，已截断保留前 %d 条" % (MAX_WARNINGS, MAX_WARNINGS), file=out)
    warnings = warnings[:MAX_WARNINGS]

    report_data = report_mod.assemble_report(
        matrix=matrix, run_id=run_id, mode=mode, profile=args.profile,
        base=base_label, root=(str(root) if root is not None else None),
        started_at=started_at, duration_s=round(total_elapsed, 2),
        git_head=git_head, dirty=changes["dirty"],
        changed_files=selection["changed_files"],
        forced_full_reason=selection["forced_full_reason"],
        item_results=item_results, warnings=warnings,
    )
    paths = report_mod.write_report(report_data, run_dir, repo_root)
    failed_ids = [it["id"] for it in item_results if it["status"] != "PASS"]
    summary = {
        "run_id": run_id,
        "mode": mode,
        "profile": args.profile,
        "verdict": report_data["verdict"],
        "exit_code": report_data["exit_code"],
        "error_class": report_data["error_class"],
        "duration_s": report_data["duration_s"],
        "git_head": report_data["git_head"],
        "dirty": report_data["dirty"],
        "report": paths["report"],
        "report_html": paths["report_html"],
        "latest": paths["latest"],
        "failed_items": failed_ids,
        "items": [
            {
                "id": it["id"], "status": it["status"], "exit_code": it["exit_code"],
                "duration_s": it["duration_s"], "budget_over": it["budget_over"],
            }
            for it in item_results
        ],
        "areas": report_data["areas"],
        "warnings": report_data["warnings"],
    }
    if json_mode:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        passed = sum(1 for it in item_results if it["status"] == "PASS")
        failed = len(item_results) - passed
        print(
            "验证完成：%s（exit=%d）用时 %.2fs；通过 %d / 失败 %d"
            % (report_data["verdict"], report_data["exit_code"], total_elapsed, passed, failed),
            file=out,
        )
        if failed_ids:
            print("失败项：%s" % ", ".join(failed_ids), file=out)
        if report_data["warnings"]:
            print("warnings：%d 条（详见报告）" % len(report_data["warnings"]), file=out)
        print("报告：%s" % paths["report"], file=out)
        print("HTML：%s" % paths["report_html"], file=out)
        print("最新：%s" % paths["latest"], file=out)
    return report_data["exit_code"]


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    repo_root = Path(REPO_ROOT)

    if args.self_test:
        return cmd_self_test(repo_root)

    matrix = _load_matrix_or_none(repo_root)
    if matrix is None:
        return EXIT_GATE
    if not _validate_or_print(matrix):
        return EXIT_GATE

    if args.list:
        return cmd_list(matrix)
    if args.update_baselines:
        if not args.area or not args.reason:
            print("错误：--update-baselines 需要 --area 与 --reason", file=sys.stderr)
            return EXIT_ENV
        return cmd_update_baselines(repo_root, matrix, args)
    if args.pre_push_check:
        return cmd_pre_push_check(repo_root, matrix)
    if args.explain:
        return cmd_explain(repo_root, matrix, args)
    return cmd_run(repo_root, matrix, args)
