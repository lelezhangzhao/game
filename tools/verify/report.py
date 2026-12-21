"""验证报告：JSON/自包含 HTML/latest 摘要与领域汇总。"""
import html
import json
import os
import time
from pathlib import Path

LATEST_REL = ".artifacts/verify/latest.json"


def aggregate_areas(matrix, item_results):
    areas = {
        name: {"items": 0, "passed": 0, "failed": 0, "duration_s": 0.0, "budget_s": 0}
        for name in (matrix.get("areas") or {}).keys()
    }
    for item in item_results:
        for name in item.get("areas") or []:
            if name not in areas:
                continue
            row = areas[name]
            row["items"] += 1
            if item.get("status") == "PASS":
                row["passed"] += 1
            else:
                row["failed"] += 1
            row["duration_s"] += float(item.get("duration_s") or 0)
            row["budget_s"] += item.get("budget_s") or 0
    for row in areas.values():
        row["duration_s"] = round(row["duration_s"], 2)
    return areas


def aggregate_exit(item_results):
    if any(it.get("error_class") == "gate" or it.get("exit_code") == 3 for it in item_results):
        return 3, "gate"
    if any(it.get("error_class") == "env" or it.get("exit_code") == 2 for it in item_results):
        return 2, "env"
    if any(it.get("status") != "PASS" for it in item_results):
        return 1, "fail"
    return 0, None


def assemble_report(
    *, matrix, run_id, mode, profile, base, root, started_at, duration_s,
    git_head, dirty, changed_files, forced_full_reason, item_results, warnings,
):
    exit_code, error_class = aggregate_exit(item_results)
    return {
        "version": 1,
        "run_id": run_id,
        "mode": mode,
        "profile": profile,
        "base": base,
        "root": root,
        "started_at": started_at,
        "duration_s": duration_s,
        "git_head": git_head,
        "dirty": bool(dirty),
        "changed_files": changed_files,
        "forced_full_reason": forced_full_reason,
        "areas": aggregate_areas(matrix, item_results),
        "items": item_results,
        "warnings": list(warnings)[:50],
        "verdict": "PASS" if exit_code == 0 else "FAIL",
        "exit_code": exit_code,
        "error_class": error_class,
    }


def write_json(data, path):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return target


def write_json_atomic(data, path):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + ".tmp.%d" % os.getpid())
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(str(tmp), str(target))
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass
    return target


def latest_summary(report, report_rel, report_html_rel, finished_at=None):
    failed_items = [it["id"] for it in report.get("items", []) if it.get("status") != "PASS"]
    return {
        "version": 1,
        "run_id": report.get("run_id"),
        "report": report_rel,
        "report_html": report_html_rel,
        "verdict": report.get("verdict"),
        "exit_code": report.get("exit_code"),
        "error_class": report.get("error_class"),
        "git_head": report.get("git_head"),
        "dirty": report.get("dirty"),
        "mode": report.get("mode"),
        "profile": report.get("profile"),
        "areas": report.get("areas"),
        "failed_items": failed_items,
        "duration_s": report.get("duration_s"),
        "started_at": report.get("started_at"),
        "finished_at": finished_at or time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    }


def _read_failure_excerpt(repo_root, rel_log, max_lines=8, max_chars=1600):
    if not repo_root or not rel_log:
        return ""
    path = Path(rel_log)
    if not path.is_absolute():
        path = Path(repo_root) / path
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return ""
    text = "\n".join(lines[-max_lines:])
    if len(text) > max_chars:
        text = text[-max_chars:]
    return text


def render_html(report, repo_root=None):
    e = lambda value: html.escape("" if value is None else str(value), quote=True)
    verdict = report.get("verdict") or ""
    badge_color = "#157347" if verdict == "PASS" else "#b02a37"

    area_rows = []
    for name, row in (report.get("areas") or {}).items():
        area_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%.2f</td><td>%s</td></tr>"
            % (
                e(name), e(row.get("items", 0)), e(row.get("passed", 0)),
                e(row.get("failed", 0)), float(row.get("duration_s") or 0),
                e(row.get("budget_s", 0)),
            )
        )
    if not area_rows:
        area_rows.append("<tr><td colspan='6'>（无领域数据）</td></tr>")

    item_rows = []
    failures = []
    for index, item in enumerate(report.get("items") or [], 1):
        status = item.get("status")
        row_class = "pass" if status == "PASS" else "fail"
        cmd = " ".join(str(x) for x in (item.get("cmd") or []))
        item_rows.append(
            "<tr class='%s'><td>%d</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
            "<td>%.2f</td><td>%s</td><td>%s</td><td>%s</td><td><code>%s</code></td><td><code>%s</code></td></tr>"
            % (
                row_class, index, e(item.get("id")), e(",".join(item.get("areas") or [])),
                e(status), e(item.get("exit_code")), float(item.get("duration_s") or 0),
                e(item.get("budget_s")), "yes" if item.get("budget_over") else "",
                e(item.get("error_class") or ""), e(cmd), e(item.get("log") or ""),
            )
        )
        if status != "PASS":
            excerpt = _read_failure_excerpt(repo_root, item.get("log"))
            failures.append(
                "<li><strong>%s</strong>：exit_code=%s，error_class=%s，log=<code>%s</code>"
                "<pre>%s</pre></li>"
                % (
                    e(item.get("id")), e(item.get("exit_code")),
                    e(item.get("error_class") or ""), e(item.get("log") or ""),
                    e(excerpt or "（日志为空）"),
                )
            )
    if not item_rows:
        item_rows.append("<tr><td colspan='11'>（未执行任何 item）</td></tr>")

    changed_rows = []
    for entry in report.get("changed_files") or []:
        changed_rows.append(
            "<tr><td><code>%s</code></td><td>%s</td></tr>"
            % (e(entry.get("path")), e(entry.get("selected_by")))
        )
    if not changed_rows:
        changed_rows.append("<tr><td colspan='2'>（无）</td></tr>")

    warnings_html = "".join(
        "<li><code>%s</code></li>" % e(line) for line in (report.get("warnings") or [])
    ) or "<li>（无）</li>"
    failures_html = (
        "<ul>%s</ul>" % "".join(failures) if failures else "<p>（无失败项）</p>"
    )

    return """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>验证报告 %(run_id)s</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;margin:24px;color:#212529;background:#fff;}
h1{font-size:22px;margin:0 0 8px;}
h2{font-size:17px;margin:24px 0 8px;}
table{border-collapse:collapse;width:100%%;font-size:13px;margin-top:8px;}
th,td{border:1px solid #dee2e6;padding:6px 8px;text-align:left;vertical-align:top;}
th{background:#f8f9fa;}
tr.fail td{background:#fff5f5;}
.badge{display:inline-block;padding:2px 10px;border-radius:4px;color:#fff;font-weight:700;background:%(badge_color)s;}
.meta th{width:160px;background:#f8f9fa;}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all;}
pre{background:#f8f9fa;border:1px solid #dee2e6;padding:8px;overflow:auto;font-size:12px;margin:6px 0 0;white-space:pre-wrap;}
</style>
</head>
<body>
<h1>验证报告 <span class="badge">%(verdict)s</span></h1>
<table class="meta">
<tr><th>run_id</th><td><code>%(run_id)s</code></td></tr>
<tr><th>commit</th><td><code>%(git_head)s</code></td></tr>
<tr><th>mode / profile</th><td>%(mode)s / %(profile)s</td></tr>
<tr><th>base</th><td><code>%(base)s</code></td></tr>
<tr><th>root</th><td><code>%(root)s</code></td></tr>
<tr><th>dirty</th><td>%(dirty)s</td></tr>
<tr><th>started_at</th><td>%(started_at)s</td></tr>
<tr><th>duration_s</th><td>%(duration_s)s</td></tr>
<tr><th>forced_full_reason</th><td><code>%(forced_full_reason)s</code></td></tr>
<tr><th>exit_code / error_class</th><td>%(exit_code)s / %(error_class)s</td></tr>
</table>

<h2>领域汇总</h2>
<table>
<thead><tr><th>领域</th><th>items</th><th>passed</th><th>failed</th><th>duration_s</th><th>budget_s</th></tr></thead>
<tbody>%(area_rows)s</tbody>
</table>

<h2>执行项</h2>
<table>
<thead><tr><th>#</th><th>id</th><th>areas</th><th>status</th><th>exit</th><th>duration_s</th><th>budget_s</th><th>budget_over</th><th>error_class</th><th>cmd</th><th>log</th></tr></thead>
<tbody>%(item_rows)s</tbody>
</table>

<h2>失败原因</h2>
%(failures)s

<h2>warnings</h2>
<ul>%(warnings)s</ul>

<h2>changed_files</h2>
<table>
<thead><tr><th>path</th><th>selected_by</th></tr></thead>
<tbody>%(changed_rows)s</tbody>
</table>
</body>
</html>
""" % {
        "run_id": e(report.get("run_id")),
        "verdict": e(verdict),
        "badge_color": badge_color,
        "git_head": e(report.get("git_head")),
        "mode": e(report.get("mode")),
        "profile": e(report.get("profile")),
        "base": e(report.get("base")),
        "root": e(report.get("root") if report.get("root") is not None else "-"),
        "dirty": e("true" if report.get("dirty") else "false"),
        "started_at": e(report.get("started_at")),
        "duration_s": e(report.get("duration_s")),
        "forced_full_reason": e(report.get("forced_full_reason") or "-"),
        "exit_code": e(report.get("exit_code")),
        "error_class": e(report.get("error_class") or "-"),
        "area_rows": "".join(area_rows),
        "item_rows": "".join(item_rows),
        "failures": failures_html,
        "warnings": warnings_html,
        "changed_rows": "".join(changed_rows),
    }


def write_report(report, run_dir, repo_root):
    run_dir = Path(run_dir)
    repo_root = Path(repo_root)
    report_path = run_dir / "report.json"
    html_path = run_dir / "report.html"
    latest_path = repo_root / LATEST_REL

    write_json(report, report_path)
    html_path.write_text(render_html(report, repo_root=repo_root), encoding="utf-8")

    report_rel = report_path.relative_to(repo_root).as_posix()
    html_rel = html_path.relative_to(repo_root).as_posix()
    latest_path_rel = latest_path.relative_to(repo_root).as_posix()
    summary = latest_summary(report, report_rel, html_rel)
    write_json_atomic(summary, latest_path)
    return {"report": report_rel, "report_html": html_rel, "latest": latest_path_rel}
