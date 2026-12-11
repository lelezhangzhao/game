#!/usr/bin/env bash
# 本地打包：server/ + demo/ + deploy/ → dist/xiyou-release.tar.gz
# 发布包不含：.env、__pycache__、screenshots、.tmp-check
set -euo pipefail
cd "$(dirname "$0")/.."

OUT=dist
rm -rf "$OUT/xiyou-release"
mkdir -p "$OUT/xiyou-release"

rsync -a \
  --exclude '.env' --exclude '__pycache__' --exclude '*.pyc' --exclude '.venv' \
  --exclude 'tests/' --exclude '.venv/' \
  server/ "$OUT/xiyou-release/server/"

rsync -a --exclude 'screenshots/' demo/ "$OUT/xiyou-release/web/"

# 隐私政策对外URL：https://makefuturable.xyz/xiyou/privacy.html
install -m 644 docs/privacy.html "$OUT/xiyou-release/web/privacy.html"

rsync -a deploy/ "$OUT/xiyou-release/deploy/"

SHA=$(git rev-parse --short HEAD 2>/dev/null || echo dev)
TS=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '{"version":"%s","built_at":"%s"}\n' "$SHA" "$TS" > "$OUT/xiyou-release/web/version.json"

tar -C "$OUT/xiyou-release" -czf "$OUT/xiyou-release.tar.gz" .
rm -rf "$OUT/xiyou-release"
ls -lh "$OUT/xiyou-release.tar.gz"
