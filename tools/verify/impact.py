"""影响面与路径匹配：glob（支持 **）、改动文件收集、模式/profile 选择。"""
import os
import re
import subprocess
from pathlib import Path

DEFAULT_PROFILES = ("default", "ci", "release")

# 注意：只保护引擎/CI/钩子/app 本体，不把 tools/verify/baselines/** 当作 protected，
# 难度基线等由 item paths 精确命中（仅跑对应 item）。
PROTECTED_PATTERNS = [
    "tools/verify.py",
    "tools/verify.sh",
    "tools/verify/*.py",
    "tools/verify/matrix.json",
    ".github/workflows/**",
    ".githooks/**",
    "app/**",
]

_GLOB_CACHE = {}


class GitError(RuntimeError):
    pass


class UnknownItemError(ValueError):
    def __init__(self, ids):
        self.ids = list(ids)
        super().__init__("未知 item：%s" % ", ".join(self.ids))


def normalize_path(path):
    p = str(path).replace("\\", "/").strip()
    while p.startswith("./"):
        p = p[2:]
    return p


def glob_to_regex(pattern):
    pattern = normalize_path(pattern)
    cached = _GLOB_CACHE.get(pattern)
    if cached is not None:
        return cached
    out = ["^"]
    i = 0
    n = len(pattern)
    while i < n:
        ch = pattern[i]
        if ch == "*":
            if i + 1 < n and pattern[i + 1] == "*":
                j = i + 2
                while j < n and pattern[j] == "*":
                    j += 1
                if j < n and pattern[j] == "/":
                    # **/ 匹配零层或多层目录：demo/**/*.js 可匹配 demo/x.js 与 demo/a/b/x.js
                    out.append("(?:[^/]+/)*")
                    j += 1
                else:
                    out.append(".*")
                i = j
            else:
                out.append("[^/]*")
                i += 1
        elif ch == "?":
            out.append("[^/]")
            i += 1
        elif ch == "[":
            j = pattern.find("]", i + 1)
            if j == -1:
                out.append(re.escape(ch))
                i += 1
            else:
                content = pattern[i + 1:j]
                if content.startswith("!"):
                    content = "^" + content[1:]
                out.append("[" + content + "]")
                i = j + 1
        else:
            out.append(re.escape(ch))
            i += 1
    out.append("$")
    compiled = re.compile("".join(out))
    _GLOB_CACHE[pattern] = compiled
    return compiled


def match_glob(path, pattern):
    return glob_to_regex(pattern).match(normalize_path(path)) is not None


def first_match_glob(path, patterns):
    path = normalize_path(path)
    for pattern in patterns or []:
        if match_glob(path, pattern):
            return pattern
    return None


def matches_any(path, patterns):
    return first_match_glob(path, patterns) is not None


def effective_profiles(item):
    profiles = item.get("profiles")
    if profiles is None:
        return list(DEFAULT_PROFILES)
    return list(profiles)


def is_ignored(path, matrix):
    return matches_any(path, matrix.get("ignore", []))


def is_docs(path, matrix):
    return matches_any(path, matrix.get("docs", []))


def is_protected(path):
    return first_match_glob(path, PROTECTED_PATTERNS) is not None


def compute_dirty(paths, matrix):
    return any(not is_ignored(p, matrix) for p in paths)


def classify_path(path, matrix):
    path = normalize_path(path)
    if is_protected(path):
        return {"kind": "protected", "selected_by": "protected"}
    item_ids = [
        it["id"] for it in matrix.get("items", [])
        if matches_any(path, it.get("paths", []))
    ]
    if item_ids:
        return {"kind": "item", "item_ids": item_ids, "selected_by": "item:" + ",".join(item_ids)}
    if is_docs(path, matrix):
        return {"kind": "docs", "selected_by": "docs"}
    return {"kind": "unknown", "selected_by": "unknown"}


def select_items(matrix, changed_paths, mode="changed", profile="default", explicit_ids=None):
    """纯函数选择：返回 changed_files/ignored_files/selected/forced_full_reason/summary。"""
    items = matrix.get("items", [])
    raw = sorted({normalize_path(p) for p in (changed_paths or []) if str(p).strip()})
    ignored_files = [p for p in raw if is_ignored(p, matrix)]
    kept = [p for p in raw if not is_ignored(p, matrix)]
    classified = {}
    changed_files = []
    for path in kept:
        info = classify_path(path, matrix)
        classified[path] = info
        changed_files.append({"path": path, "selected_by": info["selected_by"]})

    by_id = {it["id"]: it for it in items}
    selected = []
    forced_full_reason = None
    summary = "selected"

    if profile == "apk":
        apk_items = [it for it in items if "apk" in effective_profiles(it)]
        selected = [{"id": it["id"], "reason": "profile:apk"} for it in apk_items]
        summary = "profile:apk"
    elif explicit_ids:
        wanted_list = list(dict.fromkeys(explicit_ids))
        unknown = [i for i in wanted_list if i not in by_id]
        if unknown:
            raise UnknownItemError(unknown)
        wanted = set(wanted_list)
        selected = [
            {"id": it["id"], "reason": "item:" + it["id"]}
            for it in items if it["id"] in wanted
        ]
        summary = "explicit-items"
    elif mode == "full":
        selected = [{"id": it["id"], "reason": "mode:full"} for it in items]
        summary = "mode:full"
    elif mode == "fast":
        selected = [
            {"id": it["id"], "reason": "mode:fast"}
            for it in items if it.get("fast")
        ]
        summary = "mode:fast"
    else:
        if not kept:
            selected = [
                {"id": it["id"], "reason": "no-changes"}
                for it in items if it.get("fast")
            ]
            summary = "no-changes"
        else:
            protected_paths = [p for p in kept if classified[p]["kind"] == "protected"]
            if protected_paths:
                forced_full_reason = "protected:" + protected_paths[0]
                selected = [
                    {"id": it["id"], "reason": "forced-full:" + forced_full_reason}
                    for it in items
                ]
                summary = "forced-full"
            else:
                unknown_paths = [p for p in kept if classified[p]["kind"] == "unknown"]
                if unknown_paths:
                    forced_full_reason = "unknown:" + unknown_paths[0]
                    selected = [
                        {"id": it["id"], "reason": "forced-full:" + forced_full_reason}
                        for it in items
                    ]
                    summary = "forced-full"
                else:
                    reasons = {}
                    for path in kept:
                        info = classified[path]
                        if info["kind"] != "item":
                            continue
                        for iid in info["item_ids"]:
                            reasons.setdefault(iid, "path:" + path)
                    selected = [
                        {"id": it["id"], "reason": reasons[it["id"]]}
                        for it in items if it["id"] in reasons
                    ]
                    summary = "docs-only" if not selected else "paths"

    return {
        "mode": mode,
        "profile": profile,
        "changed_files": changed_files,
        "ignored_files": ignored_files,
        "selected": selected,
        "forced_full": forced_full_reason is not None,
        "forced_full_reason": forced_full_reason,
        "summary": summary,
    }


def resolve_root(profile, cli_root, repo_root, cwd=None):
    if cli_root:
        path = Path(cli_root)
        if not path.is_absolute():
            path = Path(cwd or os.getcwd()) / path
        return path.resolve()
    if profile == "apk":
        return (Path(repo_root) / "app" / "www").resolve()
    return None


def run_git(repo_root, args, check=False):
    cmd = ["git", "-c", "core.quotepath=false"] + list(args)
    try:
        proc = subprocess.run(
            cmd, cwd=str(repo_root), capture_output=True, text=True,
            encoding="utf-8", errors="replace",
        )
    except FileNotFoundError as exc:
        raise GitError("未找到 git 可执行文件：%s" % exc)
    if check and proc.returncode != 0:
        raise GitError(
            "git %s 失败（exit %s）：%s"
            % (" ".join(args), proc.returncode, (proc.stderr or "").strip())
        )
    return proc


def git_head(repo_root):
    proc = run_git(repo_root, ["rev-parse", "HEAD"])
    if proc.returncode != 0:
        return None
    out = proc.stdout.strip()
    return out or None


def git_short_head(repo_root):
    proc = run_git(repo_root, ["rev-parse", "--short", "HEAD"])
    if proc.returncode != 0:
        return None
    out = proc.stdout.strip()
    return out or None


def resolve_base(repo_root, requested=None):
    candidates = [requested] if requested else ["origin/master", "master", "HEAD"]
    for ref in candidates:
        if not ref:
            continue
        proc = run_git(repo_root, ["rev-parse", "--verify", "--quiet", ref + "^{commit}"])
        if proc.returncode == 0 and proc.stdout.strip():
            return ref, proc.stdout.strip()
    return None, None


def _unquote_path(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == '"' and value[-1] == '"':
        value = value[1:-1]
        value = value.replace('\\"', '"').replace("\\\\", "\\")
    return normalize_path(value)


def _split_status_line(line):
    rest = line[3:]
    if " -> " in rest:
        left, right = rest.split(" -> ", 1)
        return [_unquote_path(left), _unquote_path(right)]
    return [_unquote_path(rest)]


def status_paths(repo_root):
    proc = run_git(repo_root, ["status", "--porcelain", "--untracked-files=all"], check=True)
    paths = []
    for line in proc.stdout.splitlines():
        if len(line) < 4:
            continue
        paths.extend(_split_status_line(line))
    return sorted({p for p in paths if p})


def collect_changed_paths(repo_root, base_ref):
    raw = []
    if base_ref:
        proc = run_git(repo_root, ["diff", "--name-only", "--diff-filter=ACMRD", base_ref])
        if proc.returncode == 0:
            raw.extend(normalize_path(x) for x in proc.stdout.splitlines() if x.strip())
        else:
            raw.extend(status_paths(repo_root))
    else:
        raw.extend(status_paths(repo_root))
    proc = run_git(repo_root, ["ls-files", "--others", "--exclude-standard"])
    if proc.returncode == 0:
        raw.extend(normalize_path(x) for x in proc.stdout.splitlines() if x.strip())
    elif not raw:
        raise GitError("git ls-files 失败：%s" % (proc.stderr or "").strip())
    return sorted({p for p in raw if p})
