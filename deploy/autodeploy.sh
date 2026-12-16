#!/usr/bin/env bash
# 服务器端自动发布（拉模式 CD）：
# 轮询 GitHub Releases 中由 Actions 测试通过后发布的 deploy-* 产物，
# 下载最新包并调用 release.sh 部署（release.sh 自带备份与失败回滚）。
set -euo pipefail

ROOT=/home/ubuntu/xiyou
REPO=lelezhangzhao/game
FEED="https://github.com/${REPO}/releases.atom"
DOWNLOAD="https://github.com/${REPO}/releases/download"
STATE="$ROOT/autodeploy.state"
FAILED="$ROOT/autodeploy.failed"
LOG="$ROOT/backups/autodeploy.log"
PKG="$ROOT/releases/xiyou-release.tar.gz"
TMP="$ROOT/releases/xiyou-release.tar.gz.tmp"

# 在 systemd --user 单元内运行也能调用 systemctl --user。
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$XDG_RUNTIME_DIR/bus" ]; then
  export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
fi

mkdir -p "$ROOT/releases" "$ROOT/backups"
exec 9>"$ROOT/.autodeploy.lock"
flock -n 9 || exit 0

log() { printf '%s %s\n' "$(date -Iseconds)" "$*" >>"$LOG"; }

xml="$(curl -fsS -m 20 "$FEED")" || { log "fetch feed failed"; exit 0; }
tag="$(printf '%s' "$xml" | python3 -c '
import re, sys
s = sys.stdin.read()
for entry in re.findall(r"<entry>(.*?)</entry>", s, re.S):
    m = re.search(r"href=\"[^\"]*/releases/tag/(deploy-[^\"]+)\"", entry)
    if m:
        print(m.group(1)); break
')"
[ -n "$tag" ] || exit 0

# 同一条发布只部署一次；失败过的同一条不反复重试（新提交产生新 tag 会继续）。
[ "$(cat "$STATE" 2>/dev/null || true)" = "$tag" ] && exit 0
[ "$(cat "$FAILED" 2>/dev/null || true)" = "$tag" ] && exit 0

log "found $tag, downloading"
# 腾讯云到 GitHub 的下载较慢（约十几 KB/s），用断点续传 + 长超时等待包下完。
if ! curl -fsSL --retry 3 --retry-delay 5 -C - -m 900 -o "$TMP" "$DOWNLOAD/$tag/xiyou-release.tar.gz"; then
  log "download failed: $tag"
  rm -f "$TMP"
  exit 1
fi
if ! tar -tzf "$TMP" >/dev/null 2>&1; then
  log "invalid package: $tag"
  rm -f "$TMP"
  exit 1
fi
mv "$TMP" "$PKG"

if bash "$ROOT/deploy/release.sh" "$PKG" >>"$LOG" 2>&1; then
  printf '%s\n' "$tag" > "$STATE"
  rm -f "$FAILED"
  log "deployed $tag"
else
  printf '%s\n' "$tag" > "$FAILED"
  log "release.sh failed for $tag (rolled back by release.sh)"
  exit 1
fi
