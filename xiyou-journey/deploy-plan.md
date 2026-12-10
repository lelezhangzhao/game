# 前后端部署方案（腾讯云 · tencent 服务器）

> 状态：草案（待拍板 D1–D4）· 2026-12-10
> 服务器信息来自 stock 项目 `wiki/02-服务与部署.md` 与 `stock-domain-deploy` skill，并已 SSH 实查。

## 0. 现状（实查）

| 项 | 现状 |
|---|---|
| 主机 | 腾讯云 VM-0-4-ubuntu，SSH 别名 `tencent`（`ubuntu` 用户，sudo 可用） |
| 系统 | Ubuntu 24.04.4 LTS，4 核 / 3.6G 内存（已用 2.4G，余 1.2G）/ 40G 磁盘（余 20G） |
| Web 入口 | nginx 占 80/443；conf.d 现有 stock-http / stock-mobile / stock-website 三个文件 |
| 后端 | stock-api 127.0.0.1:8000、hub :8615、旧服务 :8765–8767，全部只绑本机 |
| 数据库 | MySQL 127.0.0.1:3306（stock 库在用） |
| 容器 | 未装 Docker（也建议不为游戏引入） |
| 域名/证书 | `makefuturable.xyz` 已备案（粤ICP备2026202630号-1），HTTPS 证书有效至 2027-03-10 |

**结论**：游戏按「轻量、复用、隔离」三原则并入这台机器——复用 nginx / MySQL / 证书，新增独立 service、独立库、独立 conf，不碰 stock 的任何单元和配置。

## 1. 目标架构

```
App（Capacitor 内置 H5，离线可玩）──┐
                                   ├─→ https://makefuturable.xyz/xiyou/api/ ─→ 127.0.0.1:8010 (FastAPI)
Web 试玩 https://makefuturable.xyz/xiyou/（nginx 静态）        │
                                                               └─→ MySQL 库 xiyou（复用现有实例）
```

- 前端一份源码、两份产物：`web/` 既给 nginx 静态试玩，也直接打进 APK（离线资源）。
- v1.0 单机离线：**前端不依赖后端**，断网可完整通关；后端只服务 v1.x 的账号、云存档、公告、配置热更。
- 公会 / 组队 / 排行榜等再往后，本方案先留出接口位，不建实时长连接。

## 2. 目录与端口

```
/home/ubuntu/xiyou/
├── app/            # 后端 FastAPI（.venv + alembic/）
├── web/            # 前端静态产物（demo/ 导出，含 version.json）
├── releases/       # 每次发布的压缩包留档
└── backups/        # 发布前代码备份 + 每日数据库导出
```

- API 端口 **8010**（当前空闲，只绑 127.0.0.1）；静态文件由 nginx 直出，不新增监听端口。
- systemd `--user` 单元 `xiyou-api.service`，模板渲染方式沿用 stock（`@ROOT@/@PY@`），`TimeoutStopSec=10`；`loginctl enable-linger` 已就绪。

## 3. 前端部署

- **Web 试玩**：nginx 子路径 `/xiyou/`，alias 到 `/home/ubuntu/xiyou/web/`；`index.html` 走 `no-cache`，hash/静态资源长缓存；开 gzip。
- **App**：Capacitor 打包同一份 `web/` 进 assets（`appassets` 本地加载），离线可玩；联网时按需调 `/xiyou/api/v1/*`。
- 版本标识：`web/version.json`（build 时间 + git sha）；App 启动可选比对，提示「有新版本」。
- demo 资源全部相对路径（`./css`、`./js`），子路径部署与 App 内嵌都不用改代码。

## 4. 后端部署

- 栈：Python 3.12 + FastAPI + uvicorn（1 worker，约 100–150MB）+ SQLAlchemy + Alembic，与 stock 同栈，运维经验直接复用。
- MySQL：新建独立库 `xiyou`（utf8mb4，与 stock 库物理隔离）；账号分离——`xiyou_app` 只 DML、`xiyou_migrator` 管迁移；迁移只走 Alembic，生产不手工改表。
- 凭据：数据库 DSN、JWT 密钥只存在服务器 `app/.env`，不入库、不进命令行；`.env` 发布时永不覆盖。
- 第一批接口（v1.x）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/health` | 健康检查（部署验收用） |
| POST | `/api/v1/auth/register` `/login` `/refresh` | 账号 + JWT（access 短 / refresh 长） |
| GET / PUT | `/api/v1/save` | 云存档：整包 JSON 快照 + 版本号乐观锁，冲突取新并留旧 |
| GET | `/api/v1/config/manifest` | 数值配置表版本 + 下载地址（热更不动包） |
| GET | `/api/v1/notice` | 公告 |

- 存档模型：`user_id + slot（1–3）+ payload(JSON) + revision + device_id + updated_at`；客户端离线优先，联网后双向合并。
- 支付 / 内购等 V3 拍板后再设计，服务端只预留票据校验位。

## 5. Nginx（新增独立 `xiyou.conf`，不动 stock 三文件）

```nginx
location = /xiyou { return 301 /xiyou/; }

location /xiyou/ {
    alias /home/ubuntu/xiyou/web/;
    index index.html;
    try_files $uri $uri/ /xiyou/index.html;   # SPA 回退
}

location /xiyou/api/ {
    proxy_pass http://127.0.0.1:8010/;
    proxy_read_timeout 30s;
    limit_req zone=api burst=20 nodelay;       # 复用或新建限流 zone
}
```

- HTTPS 复用 `makefuturable.xyz` 现有证书（2027-03-10 到期），**零新增证书成本**。
- 不做 `xiyou.` 子域名：当前证书 SAN 只有 apex + www，新子域名要重签证书，子路径够用。
- `/xiyou/api/` 之外不开放任何代理；8010 永不暴露公网。

## 6. 发布流程（沿用 stock 纪律）

1. 本地按 `CODE_ONLY` 打包（排除 `.git/`、`.tmp-check/`、截图、node_modules）。
2. scp 到 `releases/`；先把线上 `app/` `web/` tar 备份到 `backups/xiyou-<时间戳>/`。
3. 解压覆盖 → 逐文件核对 SHA256。
4. `systemctl --user restart xiyou-api` → 本机 `curl /api/v1/health` 200。
5. 公网验收：`/xiyou/` 首页 200、`/xiyou/api/v1/health` 200、App 内嵌版离线通关冒烟。
- 回滚：恢复备份目录 + restart，目标 5 分钟内完成。
- 生产纪律不变：不跑 pytest、不留临时脚本、诊断脚本走 `ssh 'python -' < 本地文件`。
- 每日 `mysqldump xiyou` 压缩存 `backups/`，保留 7 天（先手动，稳定后加 timer）。

## 7. 资源与风险

| 风险 | 应对 |
|---|---|
| 内存剩 1.2G | uvicorn 单 worker + 无 Docker，预算 150MB 内；建议加 2G swap 兜底 |
| MySQL 与 stock 同实例 | 独立库 + 独立账号 + 独立备份；关注 `max_connections`，游戏连接池上限 5 |
| 单机单点 | 已有关机风险与 stock 共担：发布窗口避开交易时段（9:15–15:30） |
| 存档安全 | 云端只存 JSON 快照 + revision，防覆盖；客户端本地永远保留最近一份 |
| 证书 2027-03 到期 | 到期前按 stock skill 的换证流程重签，同时覆盖 xiyou 路径 |

## 8. 待拍板（D1–D4）

| # | 问题 | 选项 | 建议 |
|---|---|---|---|
| D1 | 公网入口 | a `/xiyou/` 子路径；b `xiyou.makefuturable.xyz` 子域名（要加 DNS + 重签证书）；c 暂不公网，只内网预览 | **a**：证书现成、不动 stock 入口 |
| D2 | 后端第一批范围 | a 健康 + 公告 + 配置版本；b a + 账号 + 云存档；c 再加排行榜 | **b**：v1.x 最需要的联网能力就是「换机不丢档」 |
| D3 | 数据库 | a 复用 MySQL 新建 `xiyou` 库；b SQLite 起步，之后再迁 | **a**：多用户与定时备份都成熟，省一次迁移 |
| D4 | 发布方式 | a 本地脚本 scp 手动发；b GitHub Actions 自动发（服务器开拉取权限） | **a**：单人项目，手动可控，先不引 CI 凭据 |

拍板后按 OPP 只交付一层：先出 `deploy/` 下的 nginx 模板 + systemd 单元 + pack/发布脚本，跑通「health 200 + 空前端页」最小闭环，再灌真实接口。
