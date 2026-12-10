#!/usr/bin/env bash
# 服务器端发布（幂等）：备份 → 解压 → 装依赖 → 迁移 → 重启 → 健康检查（失败回滚）
# 用法：bash /home/ubuntu/xiyou/deploy/release.sh /home/ubuntu/xiyou/releases/xiyou-release.tar.gz
set -euo pipefail
ROOT=/home/ubuntu/xiyou
WEB=/var/www/xiyou
PKG=${1:-$ROOT/releases/xiyou-release.tar.gz}
TS=$(date +%Y%m%d-%H%M%S)
BK="$ROOT/backups/release-$TS"

[ -f "$PKG" ] || { echo "package not found: $PKG" >&2; exit 2; }
mkdir -p "$BK"
[ -d "$ROOT/server" ] && tar -C "$ROOT" -czf "$BK/server-before.tar.gz" server
[ -d "$ROOT/deploy" ] && tar -C "$ROOT" -czf "$BK/deploy-before.tar.gz" deploy
[ -d "$WEB" ] && tar -C "$(dirname "$WEB")" -czf "$BK/web-before.tar.gz" "$(basename "$WEB")"

tar -xzf "$PKG" -C "$ROOT"

# 发布静态站到 /var/www/xiyou（www-data 可读）
mkdir -p "$WEB"
find "$WEB" -mindepth 1 -delete
cp -a "$ROOT/web/." "$WEB/"

set -a
# shellcheck disable=SC1091
. "$ROOT/server/.env"
set +a

"$ROOT/venv/bin/pip" install -q -r "$ROOT/server/requirements.txt"

(cd "$ROOT/server" && "$ROOT/venv/bin/alembic" upgrade head)

systemctl --user restart xiyou-api

ok=""
for _ in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:8010/api/v1/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done

if [ -z "$ok" ]; then
  echo "health check failed after restart, rolling back to $BK" >&2
  [ -f "$BK/server-before.tar.gz" ] && tar -xzf "$BK/server-before.tar.gz" -C "$ROOT"
  [ -f "$BK/deploy-before.tar.gz" ] && tar -xzf "$BK/deploy-before.tar.gz" -C "$ROOT"
  [ -f "$BK/web-before.tar.gz" ] && tar -xzf "$BK/web-before.tar.gz" -C "$(dirname "$WEB")"
  systemctl --user restart xiyou-api || true
  exit 1
fi

echo "release ok: $(date -Iseconds) pkg=$PKG backup=$BK"
curl -fsS http://127.0.0.1:8010/api/v1/health
echo
