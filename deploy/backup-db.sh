#!/usr/bin/env bash
# MySQL 备份：导出 xiyou 库并 gzip 到 backups/db，保留 7 天。
# crontab 示例见 deploy/README.md。密码只经环境变量传入，不落日志、不出现在进程参数。
set -euo pipefail

ROOT=/home/ubuntu/xiyou
BACKUP_DIR="$ROOT/backups/db"
DB_NAME=xiyou
RETENTION_DAYS=7
CRED_FILE="$ROOT/mysql-credentials.json"
ENV_FILE="$ROOT/server/.env"

umask 077
mkdir -p "$BACKUP_DIR"

DB_USER=""
DB_PASS=""
DB_HOST=127.0.0.1
DB_PORT=3306

# 取凭据：优先 mysql-credentials.json 的 migrator 账号，其次 server/.env 的 DSN。
if [ -f "$CRED_FILE" ]; then
  read -r DB_USER DB_PASS < <(python3 - "$CRED_FILE" <<'PY'
import json, sys
data = json.load(open(sys.argv[1]))
user = data.get("migrator") or data.get("app")
password = data.get("migrator_password") or data.get("app_password")
if not user or not password:
    raise SystemExit("mysql-credentials.json 缺少 migrator/app 凭据")
print(user, password)
PY
)
elif [ -f "$ENV_FILE" ]; then
  read -r DB_USER DB_PASS DB_HOST DB_PORT < <(python3 - "$ENV_FILE" <<'PY'
import re, sys
from urllib.parse import unquote, urlparse

dsn = ""
for line in open(sys.argv[1], encoding="utf-8"):
    line = line.strip()
    if line.startswith("XIYOU_DB_MIGRATE_DSN="):
        dsn = line.split("=", 1)[1]
        break
    if line.startswith("XIYOU_DB_DSN=") and not dsn:
        dsn = line.split("=", 1)[1]
if not dsn:
    raise SystemExit("server/.env 缺少 XIYOU_DB_MIGRATE_DSN / XIYOU_DB_DSN")
url = urlparse(dsn)
if not url.username or not url.password:
    raise SystemExit("DSN 缺少用户名或密码")
print(unquote(url.username), unquote(url.password), url.hostname or "127.0.0.1", url.port or 3306)
PY
)
else
  echo "未找到凭据文件：$CRED_FILE 或 $ENV_FILE" >&2
  exit 2
fi

[ -n "$DB_USER" ] && [ -n "$DB_PASS" ] || { echo "凭据解析失败" >&2; exit 2; }

TS=$(date +%Y%m%d-%H%M%S)
OUT="$BACKUP_DIR/$DB_NAME-$TS.sql.gz"
TMP="$OUT.part"

cleanup() { rm -f "$TMP"; }
trap cleanup EXIT

# 密码走 MYSQL_PWD（mysqldump 支持），避免出现在命令行参数中。
export MYSQL_PWD="$DB_PASS"

echo "== backup $DB_NAME -> $OUT ($(date '+%F %T'))"
mysqldump \
  --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" \
  --single-transaction --quick --routines --triggers \
  --default-character-set=utf8mb4 \
  --no-tablespaces \
  "$DB_NAME" | gzip -c > "$TMP"

gzip -t "$TMP"
mv "$TMP" "$OUT"
trap - EXIT

# 清理 7 天前的旧备份。
find "$BACKUP_DIR" -maxdepth 1 -type f -name "$DB_NAME-*.sql.gz" -mtime +"$RETENTION_DAYS" -print -delete

echo "== done: $(du -h "$OUT" | cut -f1)"
