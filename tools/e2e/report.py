"""e2e 结果汇总：按钮流分组、覆盖门禁、JSON 报告与退出码。"""
import json
import time
from pathlib import Path

from .harness import flow_of

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_ENV = 2
EXIT_UNCOVERED = 3


def _serialize_result(r):
    out = dict(r)
    out["clicked_set"] = sorted(r.get("clicked_set") or [])
    return out


def build_report(results, root, subset=False, env_error=None, started_at=None):
    discovered = {}
    labels = {}
    clicked = set()
    flows = {}
    for r in results:
        for k, label in (r.get("discovered") or {}).items():
            discovered.setdefault(k, k)
            labels.setdefault(k, label)
            flows.setdefault(k, flow_of(k))
        for k in r.get("clicked_set") or []:
            clicked.add(k)
    uncovered = sorted(k for k in discovered if k not in clicked)
    flow_names = sorted(set(flows.values()))
    flow_rows = {}
    for f in flow_names:
        keys = sorted(k for k, fl in flows.items() if fl == f)
        flow_clicked = [k for k in keys if k in clicked]
        flow_missing = [k for k in keys if k not in clicked]
        flow_rows[f] = {
            "discovered": len(keys),
            "clicked": len(flow_clicked),
            "uncovered": flow_missing,
            "keys": keys,
        }
    passed = sum(1 for r in results if r.get("status") == "passed")
    failed = sum(1 for r in results if r.get("status") != "passed")
    report = {
        "version": 1,
        "root": str(root),
        "subset": bool(subset),
        "started_at": started_at or time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "duration_ms": sum(int(r.get("duration_ms") or 0) for r in results),
        "env_error": env_error,
        "summary": {
            "cases": len(results),
            "passed": passed,
            "failed": failed,
            "steps": sum(int(r.get("steps") or 0) for r in results),
            "assertions": sum(int(r.get("assertions") or 0) for r in results),
            "buttons_discovered": len(discovered),
            "buttons_clicked": len([k for k in discovered if k in clicked]),
            "uncovered": uncovered,
        },
        "flows": flow_rows,
        "labels": labels,
        "results": [_serialize_result(r) for r in results],
    }
    return report


def exit_code(report, subset=False, env_error=None):
    if env_error:
        return EXIT_ENV
    results = report.get("results") or []
    if any(r.get("status") != "passed" for r in results):
        return EXIT_FAILED
    if not subset and report.get("summary", {}).get("uncovered"):
        return EXIT_UNCOVERED
    return EXIT_OK


def write_report(report, path):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return str(target)


def format_summary(report):
    s = report["summary"]
    lines = []
    lines.append(
        "按钮 e2e 汇总：%d 个用例，通过 %d，失败 %d；按钮 %d/%d 已点击，未覆盖 %d；步骤 %d，断言 %d"
        % (
            s["cases"], s["passed"], s["failed"],
            s["buttons_clicked"], s["buttons_discovered"], len(s["uncovered"]),
            s["steps"], s["assertions"],
        )
    )
    if report.get("subset"):
        lines.append("（仅运行部分用例：覆盖门禁已跳过，未覆盖清单仅供参考）")
    flow_parts = []
    for name, row in sorted(report.get("flows", {}).items()):
        flow_parts.append("%s %d/%d" % (name, row["clicked"], row["discovered"]))
    if flow_parts:
        lines.append("按钮流覆盖：" + "｜".join(flow_parts))
    if s["uncovered"]:
        lines.append("未点击按钮：")
        labels = report.get("labels") or {}
        for key in s["uncovered"]:
            lines.append("  - %s (%s)" % (key, labels.get(key, "")))
    return "\n".join(lines)
