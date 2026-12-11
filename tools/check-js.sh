#!/usr/bin/env bash
# 零依赖语法门禁：逐个 node --check demo/js/*.js
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

for f in "$root"/demo/js/*.js; do
  node --check "$f"
done

echo OK
