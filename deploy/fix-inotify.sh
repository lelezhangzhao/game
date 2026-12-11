#!/usr/bin/env bash
# 修复 IDE（Qoder/VS Code/Trae）在 Linux 上「无法监视文件更改」：
# 默认 max_user_watches=65536 会被残留的 remote-server 进程吃满，
# 导致新建 watcher 失败、保存/审阅快照与磁盘不同步。跑一次即可（需 sudo）。
set -euo pipefail

CONF=/etc/sysctl.d/99-ide-inotify.conf
cat > "$CONF" <<'EOF'
# IDE remote server (VS Code / Qoder / Trae) file watchers
fs.inotify.max_user_watches=524288
fs.inotify.max_user_instances=1024
EOF

sysctl -p "$CONF"
echo "OK -> $CONF (watches=$(cat /proc/sys/fs/inotify/max_user_watches) instances=$(cat /proc/sys/fs/inotify/max_user_instances))"
echo "说明：无需重启；若 IDE 仍提示无法监视，重开一次窗口即可。"
