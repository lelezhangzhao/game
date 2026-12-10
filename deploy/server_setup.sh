#!/usr/bin/env bash
# 一次性服务器初始化（幂等）。本地用法：
#   scp deploy/server_setup.sh tencent:/tmp/xiyou-setup.sh
#   ssh tencent 'bash /tmp/xiyou-setup.sh'
# 前置：发布包已上传到 /home/ubuntu/xiyou/releases/xiyou-release.tar.gz
set -euo pipefail
ROOT=/home/ubuntu/xiyou
PKG=${1:-$ROOT/releases/xiyou-release.tar.gz}

mkdir -p "$ROOT"/{server,web,releases,backups}

echo "== 1/7 MySQL：库 + 应用/迁移双账号"
if ! sudo mysql -N -e "SHOW DATABASES LIKE 'xiyou'" | grep -q '^xiyou$'; then
  APP_PW=$(openssl rand -hex 16)
  MIG_PW=$(openssl rand -hex 16)
  sudo mysql <<SQL
CREATE DATABASE xiyou CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'xiyou_app'@'localhost' IDENTIFIED BY '$APP_PW';
CREATE USER 'xiyou_migrator'@'localhost' IDENTIFIED BY '$MIG_PW';
GRANT SELECT, INSERT, UPDATE, DELETE ON xiyou.* TO 'xiyou_app'@'localhost';
GRANT ALL PRIVILEGES ON xiyou.* TO 'xiyou_migrator'@'localhost';
FLUSH PRIVILEGES;
SQL
  umask 077
  printf '{"app":"xiyou_app","app_password":"%s","migrator":"xiyou_migrator","migrator_password":"%s"}\n' \
    "$APP_PW" "$MIG_PW" > "$ROOT/mysql-credentials.json"
  echo "   database and users created"
else
  echo "   database exists, skip"
fi

echo "== 2/7 首次解压发布包（不含 .env）"
[ -f "$PKG" ] || { echo "package not found: $PKG" >&2; exit 2; }
tar -xzf "$PKG" -C "$ROOT"

# 静态站目录：nginx 以 www-data 运行，不读 /home/ubuntu；发布到 /var/www/xiyou
WEB=/var/www/xiyou
sudo mkdir -p "$WEB"
sudo chown ubuntu:www-data "$WEB"
sudo chmod 750 "$WEB"

echo "== 3/7 生成 server/.env（已存在则保留）"
if [ ! -f "$ROOT/server/.env" ]; then
  APP_PW=$(python3 -c "import json;print(json.load(open('$ROOT/mysql-credentials.json'))['app_password'])")
  MIG_PW=$(python3 -c "import json;print(json.load(open('$ROOT/mysql-credentials.json'))['migrator_password'])")
  JWT=$(openssl rand -hex 32)
  umask 077
  cat > "$ROOT/server/.env" <<EOF
XIYOU_DB_DSN=mysql+pymysql://xiyou_app:${APP_PW}@127.0.0.1:3306/xiyou?charset=utf8mb4
XIYOU_DB_MIGRATE_DSN=mysql+pymysql://xiyou_migrator:${MIG_PW}@127.0.0.1:3306/xiyou?charset=utf8mb4
XIYOU_JWT_SECRET=${JWT}
EOF
  echo "   .env generated"
else
  echo "   .env exists, keep"
fi

echo "== 4/7 venv + 依赖"
[ -d "$ROOT/venv" ] || python3 -m venv "$ROOT/venv"
"$ROOT/venv/bin/pip" install -q --upgrade pip
"$ROOT/venv/bin/pip" install -q -r "$ROOT/server/requirements.txt"

echo "== 5/7 systemd 单元"
sed -e "s|@ROOT@|$ROOT|g" -e "s|@PY@|$ROOT/venv/bin/python|g" \
  "$ROOT/deploy/units/xiyou-api.service" > "$HOME/.config/systemd/user/xiyou-api.service"
systemctl --user daemon-reload
systemctl --user enable xiyou-api

echo "== 6/7 nginx：独立 location 文件 + 一行 include（失败自动回滚）"
sudo install -m 644 "$ROOT/deploy/nginx/xiyou-locations.conf" /etc/nginx/xiyou-locations.conf
NGINX_BAK=/root/stock-website.conf.bak-xiyou
sudo cp /etc/nginx/conf.d/stock-website.conf "$NGINX_BAK"
sudo python3 - <<'PY'
path = "/etc/nginx/conf.d/stock-website.conf"
text = open(path).read()
if "xiyou-locations.conf" in text:
    print("   include exists, skip")
else:
    needle = "    location = /api/v1/events/stream"
    if needle not in text:
        raise SystemExit("insertion point not found in stock-website.conf")
    text = text.replace(needle, "    include /etc/nginx/xiyou-locations.conf;\n\n" + needle, 1)
    open(path, "w").write(text)
    print("   include inserted")
PY
if ! sudo nginx -t; then
  echo "nginx -t failed, restoring stock-website.conf" >&2
  sudo cp "$NGINX_BAK" /etc/nginx/conf.d/stock-website.conf
  sudo nginx -t || true
  exit 1
fi
sudo systemctl reload nginx

echo "== 7/7 首次发布"
bash "$ROOT/deploy/release.sh" "$PKG"

echo "setup done. 公网验收：https://makefuturable.xyz/xiyou/ 与 /xiyou/api/v1/health"
