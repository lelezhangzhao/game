#!/usr/bin/env bash
# 统一验证入口：转发给 python3 tools/verify.py（参数与退出码保持一致）。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec python3 "$ROOT/tools/verify.py" "$@"
