# 部署与备份

生产环境目录：`/home/ubuntu/xiyou`（服务器），静态站 `/var/www/xiyou`，公网入口 `https://makefuturable.xyz/xiyou/`。
发布与初始化脚本见同目录 `release.sh`、`server_setup.sh`、`pack.sh`；本文件只补充数据库备份与恢复。

## 数据库备份

`backup-db.sh` 导出 `xiyou` 库（`--single-transaction --quick --routines --triggers`），
gzip 写入 `/home/ubuntu/xiyou/backups/db/xiyou-YYYYmmdd-HHMMSS.sql.gz`，并自动删除 7 天前的旧包。
凭据优先读取 `/home/ubuntu/xiyou/mysql-credentials.json`（`migrator` 账号），
其次解析 `/home/ubuntu/xiyou/server/.env` 中的 `XIYOU_DB_MIGRATE_DSN` / `XIYOU_DB_DSN`；
密码仅通过 `MYSQL_PWD` 传入，不硬编码、不打印。任一步失败即非零退出。

首次使用：

```bash
chmod +x /home/ubuntu/xiyou/deploy/backup-db.sh
bash /home/ubuntu/xiyou/deploy/backup-db.sh
```

定时任务（每天 03:17）：

```cron
17 3 * * * bash /home/ubuntu/xiyou/deploy/backup-db.sh >> /home/ubuntu/xiyou/backups/db/backup.log 2>&1
```

## 恢复示例

```bash
# 先确认目标库存在；恢复会覆盖同名表，操作前先停 API 或另起临时库验证。
gunzip -c /home/ubuntu/xiyou/backups/db/xiyou-20261211-031700.sql.gz \
  | MYSQL_PWD='<密码>' mysql --host=127.0.0.1 --user=xiyou_migrator xiyou
```

从 `server/.env` 取密码（不显示到终端输出）：

```bash
export MYSQL_PWD="$(python3 -c "import re,urllib.parse as u;\
s=open('/home/ubuntu/xiyou/server/.env').read();\
m=re.search(r'XIYOU_DB_MIGRATE_DSN=mysql\+pymysql://([^:]+):([^@]+)@',s);\
print(u.unquote(m.group(2)))")"
gunzip -c <dump>.sql.gz | mysql --host=127.0.0.1 --user=xiyou_migrator xiyou
unset MYSQL_PWD
```

恢复后建议抽查：`SELECT COUNT(*) FROM users;`、`SELECT COUNT(*) FROM saves;`（表名以实际迁移为准），
并执行一次 `GET /xiyou/api/v1/health` 与登录 / 云存档读写回归。
