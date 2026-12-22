# 前后端部署方案（腾讯云 · tencent 服务器）

> 状态：**已定稿并上线**（D1 a / D2 全部接口 / D3 MySQL 新库 / D4 GitHub Actions）· 2026-12-10 拍板并完成首次部署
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
├── server/         # 后端 FastAPI（alembic/ 在内；.env 只在服务器，永不覆盖）
├── web/            # 前端静态产物（打包暂存；发布时同步到 /var/www/xiyou）
├── venv/           # Python 虚拟环境（不打进发布包）
├── releases/       # 每次发布的压缩包留档
└── backups/        # 发布前代码备份 + 每日数据库导出
```

- API 端口 **8010**（当前空闲，只绑 127.0.0.1）；静态文件由 nginx 直出，不新增监听端口。
- systemd `--user` 单元 `xiyou-api.service`，模板渲染方式沿用 stock（`@ROOT@/@PY@`），`TimeoutStopSec=10`；`loginctl enable-linger` 已就绪。
- 静态站目录 **/var/www/xiyou**（nginx worker 为 www-data，无权读 /home/ubuntu；发布时由 release.sh 同步并保持 `ubuntu:www-data 750`）。

## 3. 前端部署

- **Web 试玩**：nginx 子路径 `/xiyou/`，`root /var/www` 直出 `/var/www/xiyou`（每次发布由 release.sh 同步）；`index.html` 走 `no-cache`；gzip 沿用 nginx 全局配置。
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
| POST / GET | `/api/v1/leaderboard/report` · `/api/v1/leaderboard` | 排行榜：上报取最大值（upsert max），Top N 带用户名 |

- 存档模型：`user_id + slot（1–3）+ payload(JSON) + revision + device_id + updated_at`；客户端离线优先，联网后双向合并。
- 支付 / 内购等 V3 拍板后再设计，服务端只预留票据校验位。

## 5. Nginx（独立 location 文件 + 一行 include）

域名 443 server 已由 `stock-website.conf` 定义，nginx 不允许重复 server_name，游戏路由用独立 location 文件挂进去：

- 新文件 `/etc/nginx/xiyou-locations.conf`（仓库模板 `deploy/nginx/xiyou-locations.conf`）。
- `stock-website.conf` 的 443 server 内加一行 `include /etc/nginx/xiyou-locations.conf;`（**唯一侵入点**，改前备份、`nginx -t` 失败即回滚）。
- 限流复用已有 `stock_website` zone（5r/s，burst 20），不新增 zone。

```nginx
location = /xiyou { return 301 /xiyou/; }

location ^~ /xiyou/ {
    root /var/www;                            # 静态发布在 /var/www/xiyou
    index index.html;
    try_files $uri $uri/ /xiyou/index.html;   # SPA 回退
    add_header Cache-Control "no-cache" always;
}

location ^~ /xiyou/api/ {
    proxy_pass http://127.0.0.1:8010/api/;    # 前缀替换：/xiyou/api/ → /api/
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 30s;
    limit_req zone=stock_website burst=20 nodelay;
    limit_req_status 429;
    client_max_body_size 2m;
}
```

- HTTPS 复用 `makefuturable.xyz` 现有证书（2027-03-10 到期），**零新增证书成本**。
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

## 8. 已拍板（2026-12-10）

| # | 决定 |
|---|---|
| D1 | **a**：`/xiyou/` 子路径，复用现有证书 |
| D2 | **后端全部接口一次做全**：健康 / 公告 / 配置版本 / 账号 / 云存档 / 排行榜，不分批 |
| D3 | **MySQL 新建 `xiyou` 库**，`xiyou_app`（DML）/ `xiyou_migrator`（迁移）账号分离 |
| D4 | **b GitHub Actions 自动发**：master push 打包 → scp → `release.sh`（备份、迁移、重启、健康检查、失败回滚） |

交付顺序：`deploy/` 脚手架（nginx / systemd / pack / release / setup）→ `server/` 全部接口 → 服务器初始化 + 首次发布 → 公网验收。

## 9. 上线记录（2026-12-10）

- **入口**：Web `https://makefuturable.xyz/xiyou/`（`/xiyou` 301）；API `https://makefuturable.xyz/xiyou/api/v1/*`。
- **静态**：发布到 `/var/www/xiyou`（`ubuntu:www-data` 750），首页/CSS/JS 全 200；`/home/ubuntu` 下不再对外（www-data 不可读，首验 500 后改为 /var/www）。
- **API**：systemd --user `xiyou-api` active，`127.0.0.1:8010` 单 worker；公网直连 8010 不可达（curl 000）。
- **MySQL**：`xiyou` 库（utf8mb4）+ `xiyou_app`（DML）/ `xiyou_migrator`（迁移）；Alembic 0001 已应用（users / saves / notices / scores / alembic_version）。凭据只在 `~/xiyou/mysql-credentials.json`（600）与 `server/.env`（600），不入库。
- **nginx**：唯一侵入点 = `stock-website.conf` 443 server 内一行 `include /etc/nginx/xiyou-locations.conf;`（备份 `/root/stock-website.conf.bak-xiyou`，`nginx -t` 通过后 reload）；限流复用 `stock_website` zone。
- **验收**：公网冒烟 8 项 PASS（health / register / login / save PUT rev1 / save GET / leaderboard report / top），测试账号已清理（users=0）；stock 三入口（首页 / `/stock/` / API health）回归 200。
- **自动发布**：`.github/workflows/deploy.yml`（master push 命中 `server/**` `demo/**` `deploy/**` 或手动 Run）。专用 deploy key `~/.ssh/xiyou_deploy` 公钥已入服务器 `authorized_keys`；仓库配置 secrets `TENCENT_HOST` / `TENCENT_USER` / `TENCENT_SSH_KEY` 后生效，未配置时 workflow 自动 skip（不报红）。
- **发布链路**：`deploy/pack.sh` → `dist/xiyou-release.tar.gz`（约 33K，排除 `.env` / 截图）→ `deploy/release.sh`（备份 → 解压 → 同步 /var/www/xiyou → pip → alembic → restart → health 20 次重试 → 失败自动回滚）。
- **前端接入（同日）**：demo 新增「云端」面板（`demo/js/cloud.js`）：账号注册/登录（401 自动 refresh）、云存档上传/恢复（revision 乐观锁 + 冲突双向选择，通关自 动上传）、战力榜上报/Top10、公告 toast + 面板展示、配置版本脚注。验收：本地同构 代理 e2e 10 项 PASS、公网 headless 回归 11 项 PASS（战斗/阵型/行囊/关卡/云端未登录态，0 console 错误）、公网后端冒烟 8 项 PASS；3 个浏览器 agent 交叉验证账号/存档/排行/375px 布局全部通过（共用浏览器进程导致登录态互相覆盖，属测试环境限制）。测试数据已清理（users=0）。

## 10. 增量发布（2026-12-11：数值热更 + UI P0 + App 壳）

- **数值热更**：新增 `GET /xiyou/api/v1/config/file/{name}`（白名单 `^[a-z0-9_-]{1,32}\.json$` + 目录边界校验，读 `server/app/static/config/`）；`manifest.json` 升至 v2，`files` 挂 `balance`（四英雄基础值 / 敌强度 hp·atk·def 系数 / 强化六参数 / 经济三项 / 五行倍率）。前端 `demo/js/balance.js`：启动同步读 localStorage `xy_balance_cache_v1` 立即生效（白名单字段覆盖），异步比对 manifest，升版才拉文件写缓存并 toast「下次进入生效」；`main.js` boot 调用 `XY.Balance.check()`。`data.js` 参数化（`XY.BALANCE`，默认值与旧硬编码等价）、`battle.js` 银两读 econ。
- **UI P0（ui-proposal 全部）**：战斗区双线立轴 + 四角回纹（`.field-frame`）、HUD 卷轴血条 + 金色经验条、技能环三态（朱环就绪 / conic 扇形冷却 / 虚环「锁」）、阵型朱砂实心钮 + 冷却环形读秒（`--cd` + conic/mask）、集火双圈 + 左上「集」字签、出发/结算双线卡、未收徒虚线卡；原生 `confirm` 全部换自绘 `XY.UI.confirmSheet`（重来 / 云端恢复 / 冲突覆盖 3 处）。
- **App 壳**：`app/` Capacitor 6（appId `xyz.makefuturable.xiyou`，webDir `www`，`scripts/copy-web.js` 从 `demo/` 同步）；`npm install` → `npx cap add android` → `./gradlew assembleDebug` 本机产出 debug APK 3.9MB（`dist/xiyou-debug.apk`，不入库）；`android/` `www/` `node_modules/` 已 gitignore。`cloud.js` / `balance.js` 的 `apiBase()` 识别壳内 `https://localhost` → 公网 API。
- **验收**：本地 P0 + 热更 16 项 PASS；公网既有回归 11 项 + 新增 12 项（热更缓存 / 双线框 / 卷轴血条 / 技能「锁」/ 阵型朱砂 / 集火签 / 确认层）全 PASS，0 console 错误。
- **发布坑位**：`scp` 必须传到 `~/xiyou/releases/xiyou-release.tar.gz`；`release.sh` 默认读该路径，传到 `~/xiyou/` 会发布旧包（首次已踩，已核实修正）。

## 11. 手机安装包（APK 下载）

- **产物**：`app/` Capacitor 6 → `./gradlew assembleDebug` → `app-debug.apk`（3.8MB，包名 `xyz.makefuturable.xiyou`，应用名「西游八十一难」，versionName `0.1.5`（3D 行军版：世界滚动卷轴 / 自动行军 / 相机跟随 / 遭遇战 aggro·stand·ambush / 沿途景物视差，versionCode 6），minSdk 由 Capacitor 默认 23）。图标：`app/scripts/gen-icons.py`（朱砂印章五密度 + adaptive 背景 `#A8322A`）。
- **下载入口**：`https://makefuturable.xyz/xiyou-dl/`（安装说明页）→ `xiyou-0.1.5.apk`（Android 内测、每次覆盖安装走同一链）；旧版 `0.1.0`–`0.1.3` 全部保留。目录 `/var/www/xiyou-dl/` 独立于 `/var/www/xiyou`，不随 release 清理；nginx include 新增 `location ^~ /xiyou-dl/ { alias /var/www/xiyou-dl/; }`（仓库源 `deploy/nginx/xiyou-locations.conf`，已同步服务器并 reload）。
- **发布 APK**：`scp app/android/app/build/outputs/apk/debug/app-debug.apk tencent:/var/www/xiyou-dl/xiyou-<版本>.apk`（644）。
- **验证**：公网 HEAD 200（Content-Length 4015877）；`aapt dump badging` 确认 versionCode 5 / versionName 0.1.4；APK 内 `assets/public/js/main.js`（XY.Native 桥）与 `index.html`（pause-veil）确认基础能力代码在包内；真机 Redmi 9435294a `adb install -r` Success，`dumpsys window` 确认窗口 flags 含 `KEEP_SCREEN_ON`（屏幕常亮生效）。
- **构建坑位（2026-12-11 踩过）**：改完 `demo/` 必须走 `npm run build:android`（= copy-web + **cap sync android** + gradlew assembleDebug）；只跑 `gradlew assembleDebug` 会把 `android/app/src/main/assets/public/` 里的旧资产打进 APK（gradle 不读 `app/www`）。核对方式：`unzip -p app-debug.apk assets/public/js/main.js | grep XY.Native`。

## 12. CI/CD 自动发布与上线（2026-12-16）

- **GitHub Actions `ci-cd`**（`.github/workflows/deploy.yml`）：push master 命中 `server/**`、`demo/**`、`docs/privacy.html`、`deploy/**`、`tools/**` 触发。`test` job：`tools/check-js.sh` → `node tools/{auto-chain,battle,support}-test.js` → `pytest` → `tools/smoke.sh`（已修复冒烟断言为「一路向西」）；`publish` job（`needs: test`，通过才执行）：`deploy/pack.sh` → 用内置 `GITHUB_TOKEN` 创建 `deploy-<run>-<attempt>-<sha>` Release 并上传 `xiyou-release.tar.gz`。无需仓库 Secrets（此前 SSH secrets 方案弃用）。
- **服务器自动部署**：`deploy/autodeploy.sh` + `deploy/units/xiyou-autodeploy.{service,timer}`，systemd --user 定时器每 60 秒轮询 `releases.atom` 最新 `deploy-*`，下载后调 `release.sh`（备份/健康检查/失败回滚）；状态与日志在 `~/xiyou/autodeploy.state`、`~/xiyou/backups/autodeploy.log`、`~/xiyou/autodeploy.failed`。
- **网络坑位**：腾讯云默认解析的 `github.com` IP 偶发不可达，且到 GitHub 下载约 15 KB/s；脚本优先 `--resolve` 到实测可达 IP（140.82.121.3 / 140.82.112.3）并支持断点续传、长超时（900s），一次拉包约 3–4 分钟。
- **上线**：CI 提交通过后自动部署，Web `https://makefuturable.xyz/xiyou/version.json` 跟随最新提交；本次已上线更名「一路向西」、唐僧辅助四技能、全自动续关。APK v0.3.1（versionCode 11，7,028,464 B，application-label=一路向西）已上架 `/xiyou-dl/`，下载页 `deploy/apk/index.html` 换 v0.3.1，`icon.png` 换师徒四人新图标。

## 13. v0.4.0 发布记录（2026-12-16：可玩性 A 批）

- **内容**：存档 v2 迁移 + 5 页签（西行/客栈/历练/万象/我的）+ 客栈（签到/活跃/离线）+ 日常副本①②（五庄观·人参果园、火焰山·炼器坊）+ 普通寻宝（概率公示/保底/记录）+ 西游图鉴 + 首批 8 套人物时装与 2 套坐骑/宠物皮肤，详见 `xiyou-journey/playability-plan.md` 第 14 节。
- **CI**：`.github/workflows/deploy.yml` Demo regression 在原有 auto-chain / battle / support 基础上新增 meta / gacha / dungeon / fashion / meta-ui 五套 node 回归。
- **APK**：v0.4.0（versionCode 12，application-label=一路向西，6.8 MB）经 `npm run build:android` 构建并上传 `/var/www/xiyou-dl/xiyou-0.4.0.apk`；`deploy/apk/index.html` 换 v0.4.0 文案与 A 批更新说明并手动 scp 到 `/var/www/xiyou-dl/index.html`（`deploy/apk` 不随自动部署）。

## 14. v0.4.1 发布记录（2026-12-16：木雕青铜 3D 图标）

- **图标资产**：按用户选定第 2 套「木雕青铜」风格，P0 共 11 枚图标（底栏 5：west/inn/trial/world/profile；客栈 6：sign/offline/dungeon/gacha/wardrobe/codex，万象复用后 3 枚）。1024 白底母版存 `app/assets/icons-src/wood/`（WebP q90，跟踪入库）；`tools/icons-build.py`（Pillow + numpy + scipy）完成白底/蓝灰投影抠除、前景色外延防白边、bbox 裁切居中，输出 `demo/assets/icons/*.webp`（256×256 RGBA WebP q86 method 6，合计 128.6KB）。
- **前端接入**：新增 `demo/js/icons.js`（`XY.Icon`：`BASE/LIST/has/img/html`，`<img>` 带 `onerror` 回退汉字 `ico3d-fb-on`），`demo/index.html` 在 `portraits.js` 后引入；`demo/js/ui.js` 的 `TAB_ITEMS` 与 `tabs()`、`demo/js/ui-meta.js` 的 `icoTag()` 与客栈 NPC / 万象卡片渲染统一接入；`demo/css/meta.css` 木质底托 + 描金边 + 选中朱砂底托上浮 + 按压下沉 + 未解锁灰化 + fallback 样式 + 小屏/矮屏媒体查询 + `prefers-reduced-motion`。
- **测试与 CI**：新增 `tools/icon-test.js`（11 个 WebP 格式与体积预算 <200KB、`XY.Icon` 行为与兜底、`ui.js`/`ui-meta.js` 引用顺序一致性、`index.html`/`meta.css` 引用）；`tools/meta-ui-test.js` 加载 `icons` 并断言首页/客栈/万象图标与兜底、版本号断言改读 `XY.VERSION`；`tools/smoke.sh` 增 DOM 含 `assets/icons/west.webp` 与 11 个图标 200 检查；workflow Demo regression 增 `node tools/icon-test.js`。
- **验收**：`check-js.sh` OK；9 套 node 回归（auto-chain / battle / support / meta / gacha / dungeon / fashion / meta-ui / icon）全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（17 js + 11 icons 200）；本地 headless 375×812 与 360×640 截图验收 5 页签 / 客栈 6 NPC / 万象 3 卡片图标全部加载、无横向溢出、0 console 错误（含未解锁灰化与移除 locked 后彩图核对）。
- **APK 与下载页**：版本升 v0.4.1（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 13 / versionName 0.4.1）；`npm run build:android` 构建 APK 7,195,934 B（application-label=一路向西，包内含 11 个 `assets/public/assets/icons/*.webp` 与 `assets/public/js/icons.js`）；上传 `/var/www/xiyou-dl/xiyou-0.4.1.apk`，`deploy/apk/index.html` 更新为 v0.4.1 文案与更新说明并手动 scp 替换 `/var/www/xiyou-dl/index.html`；公网验证下载页 200、APK 200（Content-Length 7195934）。
- **真机**：经 Windows adb `install -r` 升级 Redmi 9435294a，dumpsys 确认 versionCode=13 / versionName=0.4.1，已 `am start` 启动。

## 15. v0.4.2 发布记录（2026-12-16：鎏金竖牌按钮）

- **内容**：按用户选定方案二「鎏金竖牌」重写 `demo/css/meta.css` 3D 图标按钮：底栏 5 页签、客栈 6 NPC、万象 3 卡片统一为竖牌网格（宣纸牌面 + 双线金框、图标作底、墨绿描金铭牌承载标题/副标题；选中暖金底 + 朱砂铭牌 + 图标上浮；未解锁灰牌虚线 + 灰铭牌且 `opacity:1`；兜底汉字与红点保留）；`.world-grid` 改 2 列与 `.npc-grid` 同网格、第 3 张居中；`max-height:700` / `max-width:380` 媒体查询与 `prefers-reduced-motion` 重写。除版本号外无 JS 逻辑改动。
- **测试与 CI**：`tools/icon-test.js` 增 `.npc-grid`/`.world-grid` 2 列、铭牌选择器、`.locked:disabled{opacity:1}` 断言；`tools/meta-ui-test.js` 增页签图标 + 兜底逐字断言、客栈 6 NPC 数量、万象 3 卡片与清空 `cleared` 后锁定渲染断言。
- **验收**：`check-js.sh` OK；9 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；本地 headless 375×812 / 360×640 验收（首页/客栈/万象，锁定与解锁 1..27 态，fallback 断图）0 横向溢出、文案无截断溢出、第 3 张万象卡居中、8 个兜底汉字可见、0 console 错误。
- **APK 与下载页**：版本升 v0.4.2（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 14 / versionName 0.4.2）；`npm run build:android` 构建 APK 7,196,555 B（application-label=一路向西，包内含新 `assets/public/css/meta.css`）；上传 `/var/www/xiyou-dl/xiyou-0.4.2.apk`，`deploy/apk/index.html` 更新为 v0.4.2 文案与更新说明并手动 scp 替换 `/var/www/xiyou-dl/index.html`；公网验证下载页 200、APK 200（Content-Length 7196555）。
- **真机**：经 Windows adb `install -r` 升级 Redmi 9435294a，dumpsys 确认 versionCode=14 / versionName=0.4.2，已 `am start` 启动。

## 16. v0.4.3 发布记录（2026-12-16：战斗提速 · 单人佛光）

- **内容**：按用户选定方案 A：`demo/js/data.js` `XY.battleCounts(stage, teamSize)` 支持按出战人数缩怪（单人第 1/2/3 难 `[26,26,30]` / `[28,28,34]` / `[30,34,38]`，其他单人关 ×0.24 下限 24；双人 ×0.36 下限 36；三人及以上与显式 `counts` 副本不变；缺省读当前队伍人数）；`demo/js/battle.js` 段内怪数按 `s.team.length` 取、`s.mobHp` 改用全队基准 `counts(stage,4)` 作除数保持每只 1~1.5 击必杀；唐僧单人（`team.length===1`）普攻命中触发佛光溅射（目标 12 半径内最多 2 只非妖王/经卷/幻影小妖，50% 系数）且每次普攻显示金色法轮；单人绝技触发不再要求残血，报告名「佛光普照」并追加全体 250% 法伤（保留回血+护盾；多人仍为「普度」）；战斗速度按钮改为 ×1→×2→×3 循环；`demo/js/field.js` 新增 `buddha` 贴图（金环+八瓣法轮）与 `0xffd45e` 色值；`demo/js/ui.js` 战前页「三段妖潮」按 `state().heroes.length` 显示、队伍页唐僧卡补佛光/佛光普照说明。
- **测试**：`tools/battle-test.js` 增 `battleCounts` 人数缩放/显式 counts 断言，81 难关卡总数按人数分段断言（单人 70~110、双人 120~180、三人及以上 300~500），新增 ×1→×2→×3→×1 循环、单人佛光特效与「佛光普照」触发、单人耗时 ≤220s、多人不触发佛光断言。
- **实测时长**（×1 自动，测试基线）：第 1~3 难 65.1 / 74.1 / 71.4s（原 498 / 554 / 601s）；第 4 难 147.3s（目标 ~2.5 分钟）；第 5 难及以后与改动前一致；奖励/银两/掉落与妖王机制不变。
- **验收**：`check-js.sh` OK；9 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；本地 headless 375×812：战前页显示 `26 → 26 → 30 → 妖王`（双人存档第 4 难显示 `50 → 50 → 50 → 妖王`）、队伍页含佛光/佛光普照说明、战斗速度按钮循环 `× 2 / × 3 / × 1`、佛光与佛光普照特效截图确认、0 console 错误。
- **APK 与下载页**：版本升 v0.4.3（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 15 / versionName 0.4.3）；`CI=true npm run build:android </dev/null` 构建 APK 7,197,351 B（application-label=一路向西，包内含 0.4.3 data.js 与佛光逻辑）；上传 `/var/www/xiyou-dl/xiyou-0.4.3.apk`，`deploy/apk/index.html` 更新为 v0.4.3 文案与更新说明并手动 scp 替换 `/var/www/xiyou-dl/index.html`；公网验证下载页 200、含 v0.4.3/xiyou-0.4.3.apk、APK 200（Content-Length 7197351）。
- **真机**：经 Windows adb `install -r` 升级 Redmi 9435294a，dumpsys 确认 versionCode=15 / versionName=0.4.3，已 `am start` 启动。

## 17. v0.4.4 发布记录（2026-12-16：唐僧施法光圈修复）

- **问题**：「唐僧的施法效果有问题，每次都是打完最后的怪，屏幕出现很多光圈」。根因：`demo/js/battle.js` `advance()` 在 `s.delay` 转段等待分支提前 `return`，不推进 `s.t`、不按 `until` 过滤 `s.effects`，清场时特效冻结 1.6s；同时「佛光普照」旧实现逐怪 `effect('buddha',u,12)`，一波最后十只怪同帧死亡叠出满屏光圈；单人绝技未判断是否有敌人，转段空放。
- **修复**：delay 分支补 `s.t += dt` 与 `s.effects = s.effects.filter(f => f.until > s.t)`；绝技释放条件加 `enemies().length`；单人「佛光普照」改为全体 `strike` 后仅一道 `effect('buddha', h, 28, .6)` 中心法轮；普攻佛光溅射与图集/版本号其余不变。
- **测试**：`tools/battle-test.js` 增断言：转段 `delay < .9` 不得存在 `buddha` 特效、`delay < .5` 时 `effects` 应全部淡出（多队 `guard` 1s 特效在转段初段允许存在）。
- **本地复验**：Playwright 捕获 wave1 清场：`delay=1.55` 时 `effects=(buddha28, guard9, heal8)` → `delay=1.08` 仅剩 `buddha28` → `delay=0.98` 为空；截图确认仅唐僧身周单道金色法轮淡出；0 console 错误。`check-js.sh` OK、9 套 node 回归全过、`pytest` 19 passed、`smoke.sh` PASS。
- **APK 与下载页**：版本升 v0.4.4（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 16 / versionName 0.4.4）；`CI=true npm run build:android </dev/null` 构建 APK 7,197,400 B（application-label=一路向西，包内 `assets/public/js/battle.js` 含转段过滤/单道法轮/敌人判断，`data.js` 为 0.4.4）；上传 `/var/www/xiyou-dl/xiyou-0.4.4.apk`，`deploy/apk/index.html` 更新为 v0.4.4 文案与更新说明并手动 scp 替换 `/var/www/xiyou-dl/index.html`。

## 18. v0.4.5 发布记录（2026-12-16：倍速记忆）

- **需求**：「游戏倍速改完后要保存，不要每关都改」。原实现 `battle.js` 每次 `start()` 固定 `speed:1`，速度按钮仅改当前战斗。
- **实现**：`demo/js/main.js` 设置对象新增 `speed:1`（读取 `xy_settings_v1` 时校验仅接受 1/2/3）；`demo/js/battle.js` `start()` 从 `XY.Settings.get().speed` 初始化（缺省/非法回退 1），点击 `speed` 按钮切换后立即写回设置并 `XY.Settings.save()`；`tools/battle-test.js` mock `XY.Settings` 断言切换写回与保存次数，并验证新战斗沿用已保存倍速。
- **验收**：`check-js.sh` OK；9 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；本地 headless 375px：默认 ×1 → 点两次 ×3 且 `xy_settings_v1` speed=3 → 刷新重进新战斗按钮与 `s.speed` 仍为 ×3，0 console 错误。
- **APK 与下载页**：版本升 v0.4.5（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 17 / versionName 0.4.5）；`CI=true npm run build:android </dev/null` 构建 APK 7,197,495 B（application-label=一路向西，包内 main.js/battle.js/data.js 均为 0.4.5）；上传 `/var/www/xiyou-dl/xiyou-0.4.5.apk`，`deploy/apk/index.html` 更新为 v0.4.5 文案并手动 scp 替换 `/var/www/xiyou-dl/index.html`。

## 19. v0.4.6 发布记录（2026-12-16：三方案合入 · 去能量条 5 槽冷却 · 120 级等级系统）

> 注记：历史记录旧词已按全仓口径改写为『能量』，代码字段保留英文 `rage` 防回归。

- **需求**：「三个方案同步上线，用 3 个 agent 来实现；不要能量条了，技能冷却完了就能释放；能量条的位置改成经验条，人物最高等级也是 120 级，给个等级系统」。
- **三方案合并落地**：由 3 个 plan-agent 并行产出规格后合入主实现——① 数值/公式（`balance.json` 与 `data.js`：`XY.power` 新公式、强化 18/7/0.18、`econ.failBack` 0.5、护甲 `400+6*lv`、重击 14/2.4、妖王 1.9×、敌方倍率按新战力重调）；② 战斗机制（重击每 2 次清全队护盾、每 3 次全队禁疗 6s、每次重击全队 DoT 4s×0.25 倍；转段回复 5% 生命；新敌种 hexer 禁疗妖 / breaker 破盾妖；前 5 难首次失败免香火 `run.freeUsed`，第 6 难起消耗 1 香火复活并保留 checkpoint 冷却/次数）；③ 成长/等级（见下）。
- **去能量条与 5 槽冷却制**：删除 `heroes.*.rage` 与全部 rage/满额逻辑；角色技能固定 5 槽 `[本命, 法宝, 坐骑, 灵宠, 绝技]`（唐僧：甘露/护身/龙马/还魂/普度），每槽独立冷却 `h.cd[5]` 与每场限次 `h.uses[id]`（`normalizeCd`/`normalizeUses` 兼容旧档）；技能冷却完毕即可手动释放，AI 冷却就绪自动施放绝技；孙悟空新增 `combo` 分身连击、八戒 `bombard` 天蓬轰击、沙僧 `reflect` 不动明王、唐僧第 5 槽 `pudu` 普度；还魂 25% 复活并禁疗减半 10s、护身 12% 护盾+8% 防御 4s。
- **经验条与 120 级等级系统**：`XY.LEVEL`（`max 120`、`need(L)=round(50+15k+0.35k²)` k=L-1 钳制到 119、满级 `need=6791`、属性倍率 `mult(L)=1+(L-1)*0.003`，满级约 +35.7%）；`State` 新增全局共享 `level/exp`（旧档自动补 1 级/0 经验并清洗：等级 1..120、非满级经验钳制 `< need`、满级经验归零），`heroStats` 对 hp/atk/def/mdef 乘等级倍率；`expNeed/expInfo/addExp` 导出，`addExp` 支持多级连升与指定目标；主线首通 `80+14lv`、重复 `40+7lv`，副本/签到/活跃/周常/图鉴均发经验；战斗 HUD 原能量条位置改为 4 名英雄经验条（`.bt-exp`）+ Lv 标签，首页/队伍/结算/西行手记均展示等级与经验（升级 toast、自动续行 toast 合并「升至 Lv.X」）。
- **测试与验收**：新增 `tools/level-test.js`（曲线/钳制/旧档清洗/多级连升/满级丢弃/倍率/战力公式/主线与宝箱经验/旧能量字段源码断言）并入 CI；更新 `battle-test.js`（5 槽/去能量条/经验条/81 难等级）、`support-test.js`（五技能/限次/护盾/还魂/自动普度）、`dungeon-test.js`（倍率与经验奖励）、`auto-chain-test.js`（首通升级 toast + 前 5 难免费续行 + 第 6 难付费复活）；本地全量门禁：`check-js.sh` OK、10 套 node 回归全过（battle 81 关 7.6s）、`pytest` 19 passed、`smoke.sh` PASS、本地 Playwright 375px（首页 `Lv.1 0/50`、队伍页等级加成与「冷却 X 秒」、战斗 4 条经验条/20 圆点/5 技能按钮、无「旧能量」文案、0 业务 console 错误）；临时模拟验证正常养成 3 种子 81 关 0 失败 0 阵亡（最低血 31%~78%、最终 Lv.60），不强化不升级从第 27 难起 52 关失败。
- **APK 与下载页**：版本升 v0.4.6（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 18 / versionName 0.4.6）；`CI=true npm run build:android </dev/null` 构建 APK 7,201,304 B（aapt 确认 versionCode 18 / versionName 0.4.6，包内 data.js=0.4.6、state.js 含 `XY.LEVEL`、battle.js 含 `bt-exp` 且无 rage）；上传 `/var/www/xiyou-dl/xiyou-0.4.6.apk`，`deploy/apk/index.html` 更新为 v0.4.6 文案与更新说明并 scp 替换 `/var/www/xiyou-dl/index.html`；公网下载页与 APK 200 已校验；Windows adb `install -r` 升级真机 Redmi 9435294a（dumpsys versionName=0.4.6，已 `am start`）。

## 20. v0.4.7 发布记录（2026-12-16：技能特效重做 · 营地牌匾）

- **需求**：「技能效果要改一下，唐僧的要出现佛字，佛头，以及跟佛相关的图像。其他 3 人的你用 3 个 agent 给我方案并实现」「取经图、行囊、队伍这些按钮也要更新成图片加汉字的形式，你先用 3 个 agent 给 3 个方案并实现」。
- **按钮三方案（3 个 plan-agent）**：① 木雕青铜横向牌匾（选定）：沿用 3D 木雕青铜图标资产管线，新增 map/bag/team 三枚图标作圆徽 + 鎏金汉字，木牌底托青铜描金；② 水墨印章卷轴内联 SVG：朱砂印章框 + 卷轴底 + 手书汉字，零图片资源但风格偏离现有 3D 图标底栏；③ 竖立木牌挂签：与客栈/万象竖牌同构，但占地高、首页底部放不下三枚。
- **技能三方案（3 个 plan-agent，悟空/八戒/沙僧）与唐僧佛系特效**：
  - 唐僧（主实现设计）：`field.js` 新增 `fo`（毛笔「佛」字）、`foHead`（佛头螺髻背光）、`falun`（八燿法轮）与 `lotus` 莲瓣，6 种专属特效：foHeal（甘露：法轮 + 佛头 + 佛字 + 6 莲瓣）、foGuard（护身：法轮 + 佛头 + 佛字 + 8 莲瓣环）、foBoost（龙马：法轮 + 佛头 + 大佛字 + 10 金火花）、foRevive（还魂：暖白大佛字 + 佛头 + 莲瓣/绿火花）、foPudu（普度：双法轮 + 巨型佛字 + 佛头 + 8 莲瓣 + 12 金火花，保留单人 `buddha` 佛光普照）、foHit（单人普攻佛光溅射小法轮 + 佛字）。
  - 悟空：金箍棒 `jingu` 普攻（雁行横扫加长棒）、筋斗云 `jindou` 起落（dash 弧线云朵 + 起点云爆 + 火眼金睛环）、分身连击 `wukong_combo`（起手火眼 + 残影 + 云尘，三击按角度挥棒 + 朱红拖影，第三击显朱印「斗」），连击持续期三残影 + 脚下火眼脉动。
  - 八戒：九齿钉耙 `rake` 天蓬轰击四连（起手星盾提示 + 每次落耙显星核/莲瓣/进度星 + 击穿星盾环）、天河水阵 `tianhe`（地面压扁 + 竖向水柱 + 水球 + 金星 + 莲瓣向心收束）、普攻 `watersplash`（水花 + 4 莲瓣水珠）。
  - 沙僧：降妖宝杖 `staff` 普攻（双层挥扫 + 沙涡）、流沙壁垒 `sandBurst`（「沙」字 + 沙涡 + 8 沙丘环墙）及持续期地面沙漩涡/半环沙丘、受击格挡 `sandBlock` 沙丘盾、不动明王 `mingBurst`（法相 + 火焰背光 + 金钟 + 「定」字 + 6 赤金火花）及持续期金钟罩/头顶「定」字/倒计时环/分摊连线、反伤 `reflectHit` 金钟回弹。
- **渲染与战斗接线**：`demo/js/field.js` `paint()` 改为两段式先收集帧再按 10 列动态分行（85 帧 → 10×9=90 格，1920×1728，修复旧 8×8=64 格裁掉末段 `dash`/`buddha` 的隐藏问题）；新增 19 帧与 17 个 `special` 专属特效（先查专属表再回落旧通用逻辑），新增持续状态地面/前方两层绘制（沙僧 taunt/reflect 连线、悟空 combo 残影、攻击武器切换），导出 `info()` 供回归；`demo/js/battle.js` `effect(type,u,r,time,extra)` 支持 `extra` 字段与 `life` 优先级，begin 重置格挡/反伤节流，在普攻/五技能/受击/转段全链路挂接新特效（伤害、随机序列、冷却与 AI 不变）。
- **图标与营地牌匾**：用 ImageGen 生成 map/bag/team 三枚 1024 白底母版存入 `app/assets/icons-src/wood/`，`tools/icons-build.py` NAMES 扩至 14 枚，输出 256 RGBA WebP（map 9,762 B / bag 16,790 B / team 16,884 B，14 枚合计 175,102 B < 200 KB 预算）；`demo/js/icons.js` LIST 注册三枚；`demo/js/ui.js` 新增 `HUB_ITEMS`/`hubIco`/`plaque`，首页三按钮改 `<button class="hub-plaque" data-do=... aria-label=...>`（圆徽图标 + `.hub-tx` 汉字 + `ico3d-fb` 汉字兜底）；`demo/css/meta.css` 新增高特异性 `#screen.camp .hub.hub3 .hub-plaque` 木牌（胡桃木渐变 + 青铜描金双线 + 象牙玉牌圆徽 + 鎏金宋体汉字 + hover/active/focus-visible + 360px 紧凑 + reduced-motion）。
- **测试与 CI**：新增 `tools/effect-test.js`（源码约束：无新增 Math.random / 特效层不 new Path2D / 无 rage；17 专属特效注册表与命中色完整；画布桩真实执行 paint 校验 85 帧/10×9/1920×1728 与所有 blit 帧引用；逐 24 种特效多时间点渲染断言产出 drawImage；持续状态层绘制量断言）；更新 `tools/icon-test.js`（14 枚 + HUB_ITEMS 映射与牌匾样式）、`tools/meta-ui-test.js`（三牌匾 DOM 结构/图标/兜底/aria-label/文案）、`tools/smoke.sh`（图标 ≥14 + DOM 含 hub-plaque）；CI Demo regression 增 `node tools/effect-test.js`。
- **验收**：`tools/check-js.sh` OK；11 套 node 回归（auto-chain / battle 81 难 / support / level / meta / gacha / dungeon / fashion / meta-ui / icon / effect）全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（17 js + 14 icons 200 + 牌匾渲染）；本地 Playwright 375×667 / 360×640：首页三牌匾宽 114px / 360px 下 10~350px 无溢出、图片 naturalWidth=256，真实战斗 18s 触发 foPudu/foBoost/wukong_hit/wukong_combo/jindou/watersplash/tianhe/jiuchi/staffHit/sandBurst/sandBlock/mingBurst/reflectHit 等新特效，逐角色特效截图确认佛字/佛头/法轮、金箍棒/筋斗云/斗印、九齿钉耙/天河、沙涡「沙」字/金钟「定」字可见，0 业务 console 错误（仅云服务本地不可达）。
- **APK 与下载页**：版本升 v0.4.7（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 19 / versionName 0.4.7）；`CI=true npm run build:android </dev/null` 构建 APK 7,255,259 B（aapt 确认 versionCode 19 / versionName 0.4.7，包内含 map/bag/team 图标、field.js 新特效、meta.css 牌匾、data.js=0.4.7）；上传 `/var/www/xiyou-dl/xiyou-0.4.7.apk`（7,255,259 B），`deploy/apk/index.html` 更新为 v0.4.7 文案与更新说明并 scp 替换 `/var/www/xiyou-dl/index.html`；公网下载页与 APK 200 已校验；真机 Redmi 9435294a 本轮 `adb devices` 无设备连接（Windows adb 返回 device not found），待接机后 `install -r` 安装。

## 21. v0.4.8 发布记录（2026-12-17：行囊改装备 · 九槽 3D 法阵与一键强化）

- **需求**：「行囊改成装备，点进去后要显示角色，并在角色对应位置显示装备，装备要有 3D 效果，一键强化也要放到这个页面，强化也要有效果。你先看下其他游戏类 APP 的效果图，给我 3 个可选的方案」。
- **三方案与选定**：调研 MMO 装备界面（斜向菱形槽位、角色部位映射、强化反馈）后，由 3 个 plan-agent 并行给出：① 立绘环绕 · 法阵星盘（**选定**）：角色立绘居中，六件常装左右环绕（左头/衣/鞋、右武器/项链/戒指），三件异宝底部一排，点选槽位在立绘对应部位打光；② 百宝台 · 铁匠铺强化台：装备陈列柜 + 强化锤台；③ 西游卷轴 · 朱印玉牌：卷轴竖排 + 印章槽位。用户确认采用方案 ①。
- **装备页实现**（`demo/js/bag.js` 重写，`demo/css/bag.css` 追加 `.eq-*`）：入口 `ui.js` `HUB_ITEMS` 改 `['bag','装备','装','bag']`、结算/队伍两处「查看行囊」改「查看装备」，沿用 `bag.webp`；主页为「装备 · 九槽」：4 角色立绘 chip（`XY.portrait` + `Fashion.skinFor`，含未入队灰态与「九槽全队共享」）、内联 SVG 法阵星盘 60s 慢转、3×3 `eq-ring`（左 3 常装 + 居中 `.eq-hero` 立绘 + 右 3 常装）、6 个 `.eq-part` 部位光斑（选中槽对应部位 `eqPulse` 高亮）、底部 3 异宝格、`.eq-cta` 一键强化 + `.eq-all` 全部九槽、`eq-confirm` 确认条与 `.eq-detail`（`aria-live="polite"`）；保留 compare / enhance / presets 子页并修正切换与空槽比较；DOM 查询、音效与震动均有可空守卫。
- **3D 与降级**：槽位纯 CSS 立体 `perspective(520px) rotateX(7deg) rotateY(±6~7deg)`、多层硬阴影假厚度、品质 `--q` 描边与选中 `translateZ(14px) scale(1.05)`、`::after` 扫光、hover 抬升 / active 按压、`focus-visible`；360px 与 height≤700 紧凑适配；`prefers-reduced-motion` 关闭 3D 变换、法阵 / 脉冲 / 光效动画与飘字。
- **一键强化与特效**：`state.js` 新增 `autoEnhanceAll(budget)`（最低等级槽轮转、≤200 次、预算约束、单次落盘、`perSlot` 统计）；装备页单槽 `autoEnhance` 与九槽连强共用 `fx` 状态：ups≥2 槽位 `fx-burst` + 舞台 `fx-glow` + 1–3 个扩散光环 `.eq-ring-burst` + 飘字「连升 +N」/「+lv」/「未成」+ `upgradeBig` / `upgrade` / `hurt` 音效与震动，950ms 定时清理类名与节点；银两 ≥500 先弹页内确认条（本槽 / 九槽连强将花最多 X 两·不含强化符），<500 直接执行；`enhance()` 子页同步成功 / 失败特效与静音降级文案；`audio.js` 新增 `upgrade` / `upgradeBig` 合成音效。
- **顺带修复**：`demo/js/dungeon.js` `consume(s,id,now)` 透传时间参数，修复跨 UTC 日界后单测 / 扣次时内部 `tick(s)` 用系统时间把次数重置累加的问题（`dungeon-test` 跨日失败根因）。
- **测试与 CI**：新增 `tools/bag-ui-test.js`（Node+vm+DOM 桩：装备主页结构 / 角色切换立绘 / 槽位与部位高亮 / compare·item·equip·presets·store·apply / enhance 用符成败与特效清理 / 确认条 / 低银两直强 / 九槽连强单次落盘 / `autoEnhanceAll` 预算·轮转·满级跳过 / 返回 / 静态约束 bag.js 无 Math.random、bag.css 3D 与 reduced-motion 规则、audio 音效、ui 文案）；更新 `tools/icon-test.js`（装备 / 装）、`tools/meta-ui-test.js`（牌匾文案）、`tools/smoke.sh`（DOM 含 `hub-tx">装备<`）；CI 增 `node tools/bag-ui-test.js`。
- **验收**：`check-js.sh` OK；12 套 node 回归（auto-chain / battle / support / level / meta / gacha / dungeon / fashion / meta-ui / icon / effect / bag-ui）全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；本地 Playwright 375×667 与 360×640：首页牌匾「装备」无「行囊」、空态 / 满槽装备页无横向溢出、切悟空立绘一致、`.eq-slot` computed transform 为 3D 矩阵、法阵 `eqTurn`、选中头部 / 武器对应 `.eq-part` `eqPulse` 高亮、确认条 → 一键强化 `fx-burst` / `eq-ring-burst` / 「连升 +19」/ `fx-glow` → 1200ms 后清理、全部九槽轮转均 >0、`prefers-reduced-motion` 无光环飘字且 transform / animation 为 none，0 业务 console 错误（仅云服务本地不可达）。
- **APK 与下载页**：版本升 v0.4.8（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 20 / versionName 0.4.8）；`CI=true npm run build:android </dev/null` 构建 APK 7,262,736 B（aapt 确认 versionCode 20 / versionName 0.4.8，包内 data.js=0.4.8、bag.js 含 `autoEnhanceAll` / `eq-ring-burst`、bag.css 含 3D 与 reduced-motion、ui.js 含装备入口）；上传 `/var/www/xiyou-dl/xiyou-0.4.8.apk`（7,262,736 B），`deploy/apk/index.html` 更新为 v0.4.8 文案与更新说明并 scp 替换 `/var/www/xiyou-dl/index.html`（公网下载页与 APK 200 已校验）；Windows adb `install -r` 升级真机 Redmi 9435294a，`dumpsys` 确认 versionCode=20 / versionName=0.4.8，已 `am start` 启动。

## 22. v0.4.9 发布记录（2026-12-17：九槽对齐齐强 · 本槽连强 · 头衣鞋真 3D）

- **需求**：「一键强化默认所有装备一起强化一次，如果装备等级不一致，优先强化低等级的装备，直到所有装备等级一致」「装备界面的头衣鞋也要有3D效果，你先用3个agent给我方案」。
- **三方案与选定**：3 个 plan-agent 并行给出：① 严格补齐优先（一键只对齐，对齐后再点才齐强）；② 对齐后齐强（**选定**）：一次点击先按最低等级优先补齐到当前最高等级 T，对齐完成后再九槽各强 1 次，预算/银两不足或达 200 次上限即停，主 CTA 显示「补齐 +lo→+hi 后齐强」或「九槽同为 +N · 各强 1 次」；③ 单轮轮转（保持每槽 1 次并跳过已高等级槽，不保证对齐）。
- **状态层**（`demo/js/state.js` `autoEnhanceAll`）：两阶段 align（循环选 `lv < target` 的最低等级槽，并列按 `XY.SLOTS` 顺序，失败留在最低槽重试）与 round（对齐后对初始 active 槽各尝试 1 次），每步检查银两/预算/200 次 CAP；满级槽不参与不阻塞；结束时写 `perSlot[].after`、`save()` 一次；返回 `{tries,ups,spend,perSlot,target,phases:{align,round},before,after,equal,stopped}`，`stopped` 为 `silver|cap|full|null`。
- **装备页**（`demo/js/bag.js`）：主 CTA `data-bag="auto"` 文案「一键强化 九槽」+ 副文等值/不等/满级三态，`aria-label="一键强化全部九槽：先补齐再各强 1 次"`，禁用判定改为最低未满级槽费用；原单槽连强改为次按钮 `.eq-all` `data-bag="autoslot"`「本槽连强」；确认条 `confirmMode='all'|'slot'` 文案分别显示九槽齐强（先补齐/同级）与本槽强化，阈值仍 ≥500 银两；九槽槽位新增 `.eq-face` 扫光面层；`fx` 扩展 all 模式 `slotId/focusId/upBy/alignDone/target`，`fxOn` 焦点槽 `fx-burst/fx-up`、其余成功槽 `fx-bump`、全败 `fx-fail`，飘字「齐升 +N」/「+1」/「未成」+ `upgradeBig`/`upgrade`/`hurt`，950ms 清理含 `.fx-bump`；执行结果文案含补齐 +from→+to（升 U · 尝试 T）、一轮成功 rd.ups/rd.total、花费与停止原因。
- **3D 样式**（`demo/css/bag.css`）：`.eq-slot` 改 `transform-style:preserve-3d; overflow:visible; transform:perspective(560px) rotateX(var(--rx)) rotateY(var(--ry)) translateZ(0)` + 5 层硬阴影；六槽 `--ry` 左右镜像 ±14/15/14°；`::before` 底面厚度板（`bottom:-5px`、`translateZ(-2px)`、`skewX`）、左/右列 `::after` 侧壁（`±4px`、`skewY`）；扫光移至 `.eq-slot .eq-face::after`；`.eq-glyph/.eq-lv/.eq-name` 分别 `translateZ(18/12/8px)`，选中图标 `translateZ(28px) scale(1.14)`；empty 改子元素 opacity 避免压平 preserve-3d；chosen 保留 `rotateY(calc(var(--ry) * .3))`、hover 峰值 `*1.35`、active 回偏航；新增 `eqBump` 动画，`eqPop/eqShake` 用 560px 与 `--rx/--ry`，`.fx-fail` 改为子元素灰度；360px 媒体查询降至 `--rx:5deg`、`--ry ±9/10°`、子层 `6/4/2px` 并隐藏侧壁；reduced-motion 设 `transform-style:flat`、子元素 none、伪元素/面层隐藏。
- **测试与 CI**：`tools/bag-ui-test.js` 改写 sections 1/7/8/9/10/12（eq-face 9 个、主 CTA 九槽 + 本槽连强、无旧 `autoall/全部九槽` 按钮、同级确认与九槽各 +1 只落盘一次、`fx-burst` 1 + `fx-bump` 8 + 「齐升 +9」、head3 其余 7 的补齐齐强与确认条、autoslot 单槽确认执行、低银两直执行、disabled、预算 500、满级 full、对齐补齐、银两 60 停、全败 head 优先 55 次、满级槽不阻塞、200 cap；静态 preserve-3d / eq-face::after / head 14deg / body 15deg / reduced-motion flat 等）。
- **验收**：`check-js.sh` OK；12 套 node 回归全过；`pytest` 19 passed；`smoke.sh` PASS；本地 Playwright 390×844 注入九槽不等（head+3 其余+5）实测：六槽 `preserve-3d`、computed matrix3d 非平面、glyph/lv/name `translateZ` 28/12/8、faceAfter 存在；确认条「九槽齐强：先补齐 +3→+5，再九槽各强 1 次 · 最多 2000 两 · 不含强化符」→ 确认后九槽全 +6、银两 2000→1388（612 两 = 补齐 2 次 + 齐强 9 次）、`fx-burst` 1 + `fx-bump` 8 + `fx-glow` 1 + 3 光环 + 「齐升 +11」+ `upgradeBig`，1100ms 后特效清零；本槽连强确认条 → head +6→+17；375/360 无横向溢出（scrollWidth=clientWidth）；reduced-motion 下 `transform-style:flat`、glyph transform none、伪元素 content none；0 业务 console 错误（仅云服务本地不可达）。
- **APK 与下载页**：版本升 v0.4.9（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 21 / versionName 0.4.9）；`CI=true npm run build:android </dev/null` 构建 APK 7,265,187 B（aapt 确认 versionCode 21 / versionName 0.4.9，包内 data.js=0.4.9）；上传 `/var/www/xiyou-dl/xiyou-0.4.9.apk`（7,265,187 B），`deploy/apk/index.html` 更新为 v0.4.9 文案与更新说明并以 `sudo install` 替换 root 属主 `/var/www/xiyou-dl/index.html`；公网下载页与 APK 200 已校验；Windows adb `install -r` 升级真机 Redmi 9435294a（`dumpsys` versionCode=21 / versionName=0.4.9，已 `am start` 启动）。

## 23. v0.4.10 发布记录（2026-12-17：全界面按钮 3D 图标化 · 27 枚新图标）

- **需求**：「还有一些按钮没有图形化，你用3个agent review所有的界面，看有哪些按钮，再给这些按钮生成对应的3D化图片加文字，最后再整体 review 一下」。
- **3 agent 全界面审计**：并行 review 首页 / 取经图 / 战前 / 战斗 / 暂停 / 复苏 / 弃场 / 结算 / 队伍 / 装备四子页与确认条 / 我的 / 云存档三页签 / 客栈 / 签到 / 活跃 / 离线 / 历练及副本胜败 / 万象 / 寻宝（含展开详情与抽卡）/ 时装 / 图鉴，盘点出 27 个仍是纯文字的按钮，统一为「木雕青铜 3D 图标 + 文字」；人物 / 地图节点 / 装备槽 / 战斗技能头像 / 候选芯片 / 章节‹›符号键等结构化元素保持原样（非文字按钮）。
- **新 27 枚图标**（`back` 返、`march` 征、`fight` 战、`retry` 再、`revive` 活、`sweep` 扫、`claim` 领、`enhance` 强、`preset` 套、`compare` 比、`activity` 勤、`exchange` 兑、`check` 确、`cancel` 消、`pause` 停、`speed` 速、`auto` 控、`arrow` 锋、`wing` 雁、`shell` 龟、`cone` 锥、`cloud` 云、`mail` 邮、`sound` 音、`vibrate` 振、`diag` 诊、`rank` 榜）与旧 14 枚合共 41 枚；母版 1024×1024 RGB WebP 存入 `app/assets/icons-src/wood/`；`tools/icons-build.py` 按双规格构建（旧 14：256px/q86/pad10/mark_x 0.82；新 27：160px/q80/pad6/mark_x 0.70 去右下角水印），输出 `demo/assets/icons/{name}.webp`；`demo/js/icons.js` `XY.Icon` LIST / GLYPHS 同步 41 枚，`html()` 输出带 `onerror` 自动切 `ico3d-fb-on` 单字汉字兜底的 `<i class="ico3d"><img …><b class="ico3d-fb">字</b></i>`。
- **全站接入**：`ui.js` 新增 `btnIco`/`BTN_ICON`/`actionIcon`（按 action 前缀映射 fight-/sweep-/pull/redeem·buy-/wear-/codex-/toggle:auto|sound|vibrate/四阵形锋雁龟锥）并改造通用 `btn()` 输出 `has-ico` + `.btn-ico` + `.btn-tx`，恢复/结算「查看装备 / 再次挑战 / 前往下一难」分别配 retry/march；`ui-meta.js` 新增 `icoTag`/`btnIco`，签到 / 活跃宝箱与周常任务 / 离线 / 历练挑战扫荡 / 寻宝抽卡兑换 / 时装穿戴 / 图鉴里程碑全部配图标；`bag.js` 新增 `ico`/`btn` 并覆盖确认条（确/消）、主 CTA 九槽与「本槽连强」、预设 / 比较 / 强化 / 装备与 `eq-back` 返回；`battle.js` 四阵形圆钮（`FORM_ICO`）、暂停 / 倍速 / 自动手动控钮、暂停层撤退(back)/继续西行(march) 图标 + `.btn-tx` 动态文案；`cloud.js` `BTN_ICO` 覆盖返回 / 本地 / 导入 / 远程 / 同步 / 拉取 / 账号 / 登出 / 注册 / 登录 / 上报战力与三页签（我/云/榜）。所有注入均带 `XY.Icon` 空守卫 + 汉字兜底，保持旧单测兼容。
- **样式与降级**：`meta.css` 末尾统一 `.has-ico` / `.ico3d.btn-ico`（金底圆徽 + 126% 叠图、兜底字号、active 下沉 .94、focus-visible、disabled 灰化、primary 金底）、各页适配（actions / story row / camp-body / wide / chest / shop-row / diff-row / gacha-btns / story crew 阵形圆钮 56px 等）、380/360 媒体与 `prefers-reduced-motion` 关闭过渡；`bag.css` 新增 `.eq-back`/`.eq-cta`/`.eq-all`/`.eq-confirm`/`.eq-actions` 图标尺寸与 360 适配；`battle.css` `.bt-form` 改竖排圆钮（无底无框图标 + 小字），`.bt-controls`/`.bt-pause` 图标 23px；`style.css` 限定 `.story .crew .unit[aria-pressed=true] img` 避免阵形图标被选中红描边。
- **测试与 CI**：`tools/icon-test.js` 重写——LEGACY+NEW=41、总量预算 <384KB、GLYPHS 单字兜底、`html()` 兜底、与 `icons-build.py` NAMES 一致、全站按钮图标注册与界面引用校验（新 27 枚全被引用）、`battle.js` mode/speed `.btn-tx` 写入、CSS 规则断言（含 reduced-motion）；`tools/bag-ui-test.js` 加载 `icons` 并断言 eq-back/autoslot/equip/auto:ok/auto:cancel/preset/compare/enhance 含图标与 `.btn-tx`；`tools/meta-ui-test.js` 断言首页及各子页按钮图标；`tools/smoke.sh` 图标 ≥41 并 grep `btn-ico` / `assets/icons/march.webp` / `btn-tx">整备出发<`。
- **验收**：`check-js.sh` OK；12 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（41 图标 200）；本地 Playwright 全界面巡检（390×844 + 360×640 双视口共 132 个界面状态，覆盖登录态云存档与全部确认/结算/暂停/复苏分支）：1058/1058 可见按钮均有加载成功的 3D 图标 + 完整文字，41 枚图标全部 200，0 console 错误、0 横向溢出、0 文字裁切 / 图标越界；断图兜底拦截 `march.webp` 后首页按钮自动显示汉字「征」+「整备出发」；43 张截图拼 7 张接触表目视 review 全部正常。
- **APK 与下载页**：版本升 v0.4.10（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 22 / versionName 0.4.10）；`CI=true npm run build:android </dev/null` 构建 APK 7,436,635 B（aapt 确认 versionCode 22 / versionName 0.4.10、application-label=一路向西，包内 data.js=0.4.10、41 枚图标含 march/retry/back/check/cancel/rank）；上传 `/var/www/xiyou-dl/xiyou-0.4.10.apk`（7,436,635 B），`deploy/apk/index.html` 更新为 v0.4.10 文案与更新说明（约 7.1 MB）并以 `sudo install` 替换 root 属主 `/var/www/xiyou-dl/index.html`；公网下载页 HTTP 200（含 v0.4.10 / xiyou-0.4.10.apk）与 APK HTTP 200（Content-Length 7436635）已校验。
- **真机**：经 Windows adb `install -r` 升级真机 Redmi 9435294a 返回 Success，`dumpsys package` 确认 versionCode=22 / versionName=0.4.10，已 `am start` 启动。

## 24. v0.4.11 发布记录（2026-12-17：用符强化/换装/技能栏图标补齐 · 全按钮真实点击 e2e）

- **需求**：「每次构建完成后，你都要自己实际点一下 app 里的每一个按钮，看看是否正常，以及逻辑是否正确。要求你要仓库里补充这部分的测试方案，用 3 个 agent 给方案」。
- **3 方案与选定**：3 个 plan-agent 并行给出：A（Playwright 数据驱动 + 全量矩阵，业务断言最完整）、B（Node 零依赖 CDP 单脚本，依赖最少但调试与断言成本高）、C（发版级门禁 + 防漏清单 + APK 构建后验证，防漏最可靠）。**选定**：以 C 的覆盖门禁与构建 / CI 接入为骨架，吸收 A 的 Python Playwright 确定性 fixture 与业务断言。
- **e2e 实现**：`tools/button-e2e.py` CLI + `tools/e2e/` 模块——`server.py` 同源单服务器（静态挂 `/xiyou/`、`/xiyou/api/v1/**` 走内存 Mock、`/xiyou/__blank` 清/写存档）；`mock_api.py` 账号 / 云存档 CAS 与 409 冲突 / 排行榜 / 公告；`fixtures.py` 固定时间 `2026-01-15T12:00:00+08:00` 与 20+ 确定性存档；`harness.py` 注入假时钟 / 固定种子 LCG / vibrate・clipboard・wakeLock 桩，每用例独立 context（390×844、`zh-CN`、`reduced_motion=reduce`），扫描 `#screen` 可见 `button` 并归一化 key（`cloud:*`、`bag:*`、`do:<act>[@id]`、`raw:npc#N` 等），真实点击 / 禁用点击、断言、console 与 page error 零噪声门禁、失败截图；`report.py` 汇总按钮流与未覆盖清单，退出码 0 通过 / 1 失败 / 2 环境错误 / 3 有未覆盖按钮。
- **用例矩阵**：38 个用例（`cases_core` 3、`cases_cloud` 5、`cases_bag` 6、`cases_flow` 7、`cases_meta` 15、`cases_battle` 2），覆盖首页 / 取经图 / 战前 / 战斗 / 暂停 / 复苏 / 弃场 / 结算 / 装备四子页与确认条 / 我的 / 云存档三页签与冲突 / 客栈 / 签到 / 活跃 / 离线 / 历练及副本胜败 / 万象 / 寻宝 / 时装 / 图鉴；全量运行要求 207 个发现按钮全部真实点击（16 个按钮流）。
- **发现并修复**：① 「我的」页返回营地按钮抛 `back is not a function`（`ui.js` `profile()` 传字符串 `'home'`，改传 `home` 函数）；② 装备比较页 `.bag-options` 被 column flex 压至高度 0 无法点击（`bag.css` 加 `flex:none; flex-wrap:wrap`）；③ 装备 fixture 物品缺 `slot` 致 `State.gearStats` 访问 `XY.SLOT_MAP[item.slot].base` 异常（`fixtures.py` 补齐槽位字段）；④ 副本失败文案按两套页面（`ui-meta.js`「挑战失败，次数未扣除。」/ `ui.js`「副本挑战失败，不扣次数。」）分别断言；⑤ 3D 图标按钮 `textContent` 含隐藏兜底汉字，技能栏改取 `.btn-tx` / `innerText`；⑥ 空白页补 `<link rel="icon" href="data:,">` 消除 `/favicon.ico` 404。
- **配套图标（同一版本）**：9 枚新木雕青铜图标（charm / nocharm / equip / fate / artifact / mount / pet / ult / next）补齐用符强化、换装候选、技能栏 5 槽与取经图章节翻页；全站图标 50 枚，`icon-test.js` / `smoke.sh` 断言同步。
- **测试与 CI**：`server/requirements-dev.txt` 加 `playwright==1.55.0`；`.gitignore` 加 `.artifacts/`；`.github/workflows/deploy.yml` test job 在 smoke 后运行 `python3 tools/button-e2e.py`（复用 runner 预装 Chrome）并总是上传 `.artifacts/button-e2e` artifact；`app/package.json` 新增 `verify:buttons`（`python3 ../tools/button-e2e.py --root www`）并串到 `build:android` 的 gradle 构建之后，未通过则构建失败。新增方案文档 `docs/button-e2e.md`，同步更新 `README.md`、`wiki/Testing.md`、`strategy.md`。
- **验收**：`check-js.sh` OK；12 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（50 图标 200）；`python3 tools/button-e2e.py` 全量 38/38 通过、207/207 按钮已点击、未覆盖 0、466 步骤、1408 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量运行按钮 e2e 38/38 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.11（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 23 / versionName 0.4.11）；`CI=true npm run build:android </dev/null` 构建 APK 7,495,707 B（aapt 确认 versionCode 23 / versionName 0.4.11，包内 data.js=0.4.11、50 枚图标）；`deploy/apk/index.html` 已更新 v0.4.11 文案与下载链接并 `sudo install` 至 `/var/www/xiyou-dl/index.html`；上传 `/var/www/xiyou-dl/xiyou-0.4.11.apk`（7,495,707 B）；公网下载页 HTTP 200（含 v0.4.11 / xiyou-0.4.11.apk）与 APK HTTP 200（Content-Length 7495707）已校验。
- **真机**：经 Windows adb `install -r` 升级真机 Redmi 9435294a 返回 Success，`dumpsys package` 确认 versionCode=23 / versionName=0.4.11，已 `am start` 启动。
- **CI 与自动部署**：首次 run 45 前的 run 因额外 `playwright install --with-deps chromium` 步骤失败，移除后复用 runner 预装 Chrome（CI 修正提交 `95740f6`）；run 45（`95740f6`）`test` 与 `publish` 全绿（`Button click e2e` 步骤 success、artifact 已上传），发布 Release `deploy-45-1-95740f6`；腾讯云 `xiyou-autodeploy.timer` 于 17:00:31 部署完成（release ok、API health ok），公网校验 `version.json=95740f6`、`data.js` VERSION `0.4.11`、`icons.js` 含 9 枚新图标、下载页与 `xiyou-0.4.11.apk`（7,495,707 B）均 200。

## 25. v0.4.12 发布记录（2026-12-17：装备页一键强化直接执行）

- **需求**：「装备页面，点一键强化就立刻强化，不需要确认」。
- **实现**：`demo/js/bag.js` 装备主页主 CTA「一键强化 九槽」(`data-bag="auto"`) 移除银两 ≥500 才展开确认条的分支，点击即校验 `canAutoAll()` 后直接 `runAuto('all')`（内部 `state.autoEnhanceAll` 一次落盘、toast 结果、逐槽特效），不再出现 `auto:ok/auto:cancel` 确认条；`confirmMode` 仅保留 `slot`（本槽连强仍保留单槽确认条，`auto:ok` 缺省回退 `slot`）；确认条 `aria-label` 改为「确认强化」。对齐后齐强算法与银两不足禁用/停止逻辑不变。
- **测试更新**：`tools/bag-ui-test.js` 第 7/8/9 节改为断言点击 `auto` 不渲染 `.eq-confirm` / `auto:ok`、不播 `cast` 确认音、单次落盘、九槽同级各 +1 与等级不一致时补齐 +3→+7 后齐强且扣银两正确；本槽连强仍覆盖确认条确认/取消。e2e `cases_bag.py` 用例 `bag_auto_confirm` 改名 `bag_auto_run`：先点 `bag:auto` 直接校验「九槽齐强：补齐 +0→+2（升 15 · 尝试 15）· 一轮成功 9/9 · 花 623 两」及银两 49377、九槽 +3，再走本槽连强确认条取消与执行；`docs/button-e2e.md`、`wiki/Testing.md` 基线同步为 38 用例 / 207/207 按钮 / 463 步骤 / 1407 断言。
- **验收**：`check-js.sh` OK；12 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（50 图标 200）；`python3 tools/button-e2e.py` 38/38 通过、207/207 按钮已点击、未覆盖 0、463 步骤、1407 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 38/38 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.12（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 24 / versionName 0.4.12）；APK 7,495,626 B（aapt 确认 package `xyz.makefuturable.xiyou` versionCode 24 / versionName 0.4.12，包内 `data.js`=`0.4.12`、`bag.js` 无 `confirmMode = 'all'`、50 枚图标）；`deploy/apk/index.html` 更新为 v0.4.12 文案与下载链接并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.12.apk`；公网下载页 200（含 v0.4.12 / xiyou-0.4.12.apk）与 APK HTTP 200（Content-Length 7495626）已校验。
- **真机**：经 Windows adb `install -r` 升级真机 Redmi 9435294a 返回 Success，`dumpsys package` 确认 versionCode=24 / versionName=0.4.12，已 `am start` 启动。
- **CI 与自动部署**：run 46（`1fd5b86`）`test` 与 `publish` 全绿（`Button click e2e` 通过并上传 artifact），发布 Release `deploy-46-1-1fd5b86`；腾讯云 `xiyou-autodeploy.timer` 于 17:31:52 部署完成（release ok、API health ok），公网校验 `version.json=1fd5b86`、`data.js=0.4.12`、`bag.js` 点击直接 `runAuto('all')`（无 `confirmMode = 'all'`）、下载页与 `xiyou-0.4.12.apk`（7,495,626 B）均 200。

## 26. v0.4.13 发布记录（2026-12-17：装备页方案 D 两列九槽改版）

- **需求**：「APP 的装备页面为什么还没有改成 3D 效果的，在人物两排的页面」——设计评审产出的方案 D（居中全身立绘 + 九槽左右两列 + 水墨金箔 3D 浮雕图标）此前仅在原型 `.tmp-check/equip-design/schemes-sides.html`，未落到主代码。
- **实现**：新增 `demo/js/equip-icons.js`（`XY.EquipIcon`：九槽 64×64 viewBox 水墨金箔 SVG 图标 `html(slot)` 带缓存、`defs()` 共享 `eqInk/eqGold/eqJade/eqSh`）；`demo/js/portraits.js` 新增 `XY.fullBody(id, skin)`（140×260 四角色全身立绘 data URI SVG，专属武器 / 头饰，时装 skin 同步配色与配饰，Map 缓存，保留原 `XY.portrait` 头像）；`demo/js/bag.js` 装备主页按方案 D 重排——`.eq-ring` 内左列 `head→neck→body→ring→shoe` 5 槽 + 居中全身立绘 `.eq-hero` + 右列 `weapon→relic→pet→mount` 4 槽，`stage()` 输出 `eqDefs()` 与 9 个 `.eq-glyph`，移除旧 `eq-face/eq-part/eq-relics/eq-name` 结构；`demo/css/bag.css` 重写为方案 D 版式（390 下 ring 348×404、槽 60×60 圆角 14 图标 42、左列 left:20 top 20/96/172/248/324、右列 right:20 top 58/134/210/286、立绘 128×236 top:84 居中、法阵 top:212 宽 96% opacity .36；360 下槽 54×54 图标 38 立绘 114×212 ring 306；`max-height:700px` 通用压缩 + ≥361 矮屏 ring 336 重排，390×640 与 360×640 一屏不滚）；品阶 1.5px var(--q) 描边、q4/q5 微光、选中朱砂 outline、空槽虚线淡显、+N 深绿金边角标、强化特效 `.fx-*`/`.eq-float`/`.eq-ring-burst` 保留，`prefers-reduced-motion` 仅关动画并隐藏 `.eq-float` 不改布局；`demo/index.html` 在 `bag.js` 前引入 `equip-icons.js`。
- **测试更新**：`tools/bag-ui-test.js` 加载列表加 `equip-icons`，新增 0) 段 `XY.EquipIcon`（九槽 64×64 SVG、缓存、各异、defs）与 `XY.fullBody`（四角色 data URI / 140×260 / 各异 / 与时装 skin 不同且恢复穿戴）单测；第 1 段改方案 D DOM 断言（eq-defs、9 glyph、`.eq-ring` 左 5 右 4 顺序、立绘居中用 fullBody、无旧结构）；第 2 段立绘断言改 `XY.fullBody`；第 12 段静态约束整体改为方案 D（禁旧 perspective/rotateX/rotateY/translateZ/preserve-3d/--ry/eq-face/eq-part/eq-relics；断言 390/360/矮屏规格、reduced-motion、脚本顺序、bag.js 用 EquipIcon/fullBody）。`tools/e2e/cases_bag.py` `bag_gear_compare` 描述改名并加布局几何断言（9 槽 60×60 不重叠不越界、左 5 在立绘左 / 右 4 在立绘右、9 个 64×64 图标 SVG、defs 就位、全身立绘为 SVG、无横向溢出），全量断言 1407 → 1442；`docs/button-e2e.md`、`wiki/Testing.md` 基线同步为 38 用例 / 207/207 按钮 / 463 步骤 / 1442 断言。
- **验收**：`check-js.sh` OK；12 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（50 图标 200）；`python3 tools/button-e2e.py` 38/38 通过、207/207 按钮已点击、未覆盖 0、463 步骤、1442 断言、退出码 0；本地多视口几何验收 390×844 / 375×844 / 360×740 / 360×640 / 390×640 × no-preference/reduce 共 10 组全 PASS（九槽不重叠不越界、无横向溢出、一屏不滚、四角色全身立绘截图目视正常）；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 38/38 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.13（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 25 / versionName 0.4.13）；APK 7,500,836 B（aapt 确认 package `xyz.makefuturable.xiyou` versionCode 25 / versionName 0.4.13，包内含 `equip-icons.js` 与新版 `bag.css`）；`deploy/apk/index.html` 更新为 v0.4.13 文案与下载链接并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.13.apk`；公网下载页 200（含 v0.4.13 / xiyou-0.4.13.apk）与 APK HTTP 200（Content-Length 7500836）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 无设备连接（重启 adb / mDNS 无发现，PnP 仅见 Redmi Note 12 Turbo 蓝牙音频设备，无 USB/MTP/ADB 设备），本轮未装真机；待接 USB 后 `adb install -r` 并 `dumpsys package` 确认 versionCode=25 / versionName=0.4.13。
- **CI 与自动部署**：run 47（`f14457d`）`test` 与 `publish` 全绿（`Button click e2e` 通过并上传 artifact），发布 Release `deploy-47-1-f14457d`；腾讯云 `xiyou-autodeploy.timer` 因 GitHub 连接超时重试，于 18:12:38 部署完成（release ok、API health ok），公网校验 `version.json=f14457d`、`data.js=0.4.13`、`equip-icons.js` 200（含 `XY.EquipIcon`）、`bag.js` 含 `XY.fullBody`/`XY.EquipIcon`、`bag.css` 含矮屏规则、下载页与 `xiyou-0.4.13.apk`（7,500,836 B）均 200。

## 27. v0.4.14 发布记录（2026-12-17：背景音乐系统）

- **需求**：「要加入音乐 系统，你用3个agent给方案，并实现」——先用 3 个 plan-agent 并行给音乐方案，综合选型后完整落地并测试。
- **3 方案与选定**：3 个 plan-agent 并行评估：A 零资源事件表 WebAudio 实时合成、B 预置音频资源 / OfflineAudioContext 预渲染 PCM、C 状态机化 / 优先级 / 可观测 `status()` / 测试接口与降级。**选定混合方案**：C 的状态机 / 优先级 / 可观测 / 测试接口 + A 的零资源实时合成（不做 OfflineAudioContext 预渲染 PCM）。
- **实现**：新增 `demo/js/music.js`（`XY.Music` 独立 IIFE）——与 `XY.Sound` 共享唯一 `AudioContext`、`master(0.5)→DynamicsCompressor→destination` 与白噪声缓冲（`audio.js` 拆出不受音效 ON 限制的 `ensureCtx()` 并导出 `ensureCtx/context/master/noise`）；音乐自有 `bus`（0.55）与 `cueBus`；四套 32 步八分音符五声调式循环：`camp` 72 BPM D 宫、`inn` 84 BPM G 宫、`battle` 112 BPM A 羽、`boss` 126 BPM E 羽（lead/pluck/pulse/bass + 噪声 tick/kick，`pat()`/`drumPat()` 解析，节点全部 start+stop 定时释放）；结算 cue `settleWin`/`settleFail`（1550ms 后回落 `desired`）；`setInterval(tick,25)` + 0.16s lookahead 绝对时间，无 `Math.random`/`Date.now`/`new Date`；状态机 `ON/unlocked/desired/current/playing/cueName/paused/ducked/transitions/events`，`scene()` 幂等，优先级 cue 30 / battle·boss 40 / camp·inn 10；API `scene/cue/unlock/setOn/isOn/suspend/resume/duck/battleStart/battleVariant/battleEnd/status/log`；`suspend('lifecycle')` 停调度淡出不 `ctx.suspend`，`duck()` 增益 ×0.35，未手势/关闭音乐/静音种子不建 AudioContext，无 AudioContext 环境优雅降级。
- **接入**：`demo/index.html` 在 `audio.js` 后、`ui.js` 前引入 `music.js`；`main.js` settings 增 `music:true`、旧档无 music 字段时按 `sound===false` 迁移为音乐关闭、`?sound=0`/`?music=0` 启动种子优先于旧档（顺带修复启动 `setOn` 覆盖 `?sound=0` 旧缺陷）、save/boot 同步 `XY.Music?.setOn(settings.music)`、pause/resume 调 `suspend/resume('lifecycle')`、首次 `pointerdown` 同时解锁 Sound/Music；`ui.js` `page()` 页面→场景映射（`meta`+`tab==='inn'`→`inn`，其余非 battle/gear/sync 页面→`camp`，bag/cloud 不改音乐），`profile()` 增加「音乐」开关行，`actionIcon` 支持 `toggle:music` 复用 `sound` 图标（不新增图标资源）；`battle.js` 五处挂钩（`start()` `battleStart`、`summonBoss()` `battleVariant('boss')`、`pause()` `duck(true)`、继续 `duck(false)`、`finish(win)` `battleEnd(win)`，`stop()` 不改音乐）。
- **测试更新**：新增 `tools/music-test.js`（9 组单测：源码静态约束、未手势不建 ctx、共享 ctx 与音效开关解耦、scene 幂等/四场景切换/节点预算、duck、suspend/resume 多原因、setOn、battleEnd cue 与抢占、URL 静音、无 AudioContext 降级）；新增 `tools/e2e/audio_stub.js` 确定性 WebAudio 桩（Mock AudioContext/Param/节点，记录 `window.__audio`，node 单测与 e2e 共用）并在 `harness.py` 注入；`fixtures.py` DEFAULT_SETTINGS 加 `music:true`、battle 三 fixture 加 `music:false`、新增 `legacy_muted` fixture；`cases_core.py` `profile_prefs` 增加 `do:toggle:music` 切换；新增 `tools/e2e/cases_audio.py` 两用例 `music_flow`、`music_legacy_muted` 并在 `cases.py` 注册；`meta-ui-test.js` Settings 桩与 `toggle:music` 图标断言同步；`.github/workflows/deploy.yml` 追加 `node tools/music-test.js`；`docs/button-e2e.md`、`wiki/Testing.md` 同步基线 40 用例 / 208/208 按钮 / 482 步骤 / 1519 断言（13 套 node）。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS（19 个 js 与 50 枚图标 200）；`python3 tools/button-e2e.py` 40/40 通过、208/208 按钮已点击、未覆盖 0、482 步骤、1519 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 40/40 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.14（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 26 / versionName 0.4.14）；APK 7,506,343 B（aapt 确认 package `xyz.makefuturable.xiyou` versionCode 26 / versionName 0.4.14、`application-label` 一路向西，包内 `data.js`=`0.4.14`、含 `assets/public/js/music.js` 13,250 B）；`deploy/apk/index.html` 更新为 v0.4.14 文案、下载链接与更新说明并以 `sudo install` 替换 root 属主 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.14.apk`（7,506,343 B）；公网下载页 HTTP 200（含 v0.4.14 / xiyou-0.4.14.apk）与 APK HTTP 200（Content-Length 7506343）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb（`%LOCALAPPDATA%\StockAndroidTools\platform-tools\adb.exe`）`devices` 与 `mdns services` 均无设备连接，本轮未装真机；待接 USB 后 `adb install -r` 并 `dumpsys package` 确认 versionCode=26 / versionName=0.4.14。
- **CI 与自动部署**：run 48（`87a1697`）`test` 与 `publish` 全绿（`Button click e2e` 通过并上传 artifact），发布 Release `deploy-48-1-87a1697`；腾讯云 `xiyou-autodeploy.timer` 于 18:42:09 部署完成（release ok、API health ok），公网校验 `version.json=87a1697`、`data.js=0.4.14`、`music.js` 200（13,250 B，含 `XY.Music`）、`index.html` 引入 `audio.js`+`music.js`、`audio.js` 含 `ensureCtx`、下载页与 `xiyou-0.4.14.apk`（7,506,343 B）均 200。

## 28. v0.4.15 发布记录（2026-12-17：自动托管阵形自动切换）

- **需求**：「阵形也要自动切换」——自动托管（自动施法）下阵形也应按局面推荐自动切换。
- **实现**：`demo/js/battle.js` 抽出 `switchForm(name)`（校验 `formNames` 且不等于当前阵形、`s.shift = true` 平滑换位、`s.stats.switches++`、`s.formCd = 3`、`s.statusUntil = 0`），手动切阵与自动切阵共用；`advance()` 在 `s.auto && !s.formCd && s.t >= 1.2 && s.foes.length` 时自动 `switchForm(recommend())`（`recommend()` 保持既有规则：主将阶段重击 ≤6 龟甲 / 迷雾 雁行 / 取经卷 锋矢 / 默认 锥形，普通阶段影袭绕后 龟甲 / 妖群 ≥24 雁行 / 回春·招魂·禁疗·破盾 锥形 / 默认 锋矢）；`render()` 的 `.bt-focus` 自动时追加「· 自动跟随」，`.bt-legend` 默认提示自动时改为「自动托管 · 技能与阵形自动切换」；手动模式（含点选头像自动退回手动）不触发自动切阵且保留手动 3 秒冷却；`s.delay` 转段期间不切阵。
- **测试更新**：`tools/battle-test.js` 第 7 难关流程改为断言自动托管 ≥1 次自动切阵且断点恢复保留阵形 / 切换次数，并在 81 关回归后增加独立用例块（手动模式 20 帧不自动切阵、`select('雁行')` 后冷却内 `select('龟甲')` 不生效、自动模式按推荐自动切阵并进入 3 秒冷却）；`tools/e2e/cases_battle.py` 新增 `battle_auto_form`(battle_full) 用例（手动改非推荐阵 → 切自动托管冷却后自动切到推荐阵并断言「自动跟随」/「自动托管 · 技能与阵形自动切换」/ 按钮冷却禁用 → 切回手动再改非推荐阵，冷却结束后不自动切阵）；`docs/button-e2e.md`、`wiki/Testing.md` 基线同步为 41 用例 / 208 按钮 / 488 步骤 / 1539 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；`tools/smoke.sh` PASS（19 个 js 与 50 枚图标 200）；`python3 tools/button-e2e.py` 41/41 通过、208/208 按钮已点击、未覆盖 0、488 步骤、1539 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 41/41 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.15（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 27 / versionName 0.4.15）；APK 7,506,473 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 27 / versionName 0.4.15 / `application-label` 一路向西，包内 `data.js`=`0.4.15`、`battle.js` 含 `switchForm`、`music.js` 13,250 B）；`deploy/apk/index.html` 更新为 v0.4.15 文案、下载链接与更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.15.apk`；公网下载页 200（含 v0.4.15 / xiyou-0.4.15.apk）与 APK HTTP 200（Content-Length 7506473）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=27 / versionName=0.4.15，已 `am start` 启动。
- **CI 与自动部署**：run 49（`68765b3`）`test` 与 `publish` 全绿（`Button click e2e` 通过并上传 artifact），发布 Release `deploy-49-1-68765b3`；腾讯云 `xiyou-autodeploy.timer` 于 19:01:04 部署完成（release ok、API health ok），公网校验 `version.json=68765b3`、`data.js=0.4.15`、`battle.js` 200（43,774 B，含 `switchForm` 3 处与「自动跟随」「自动托管 · 技能与阵形自动切换」）、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.15.apk`（7,506,473 B）均 200。

## 29. v0.4.16 发布记录（2026-12-17：击杀小怪即时获得经验）

- **需求**：「打怪获取经验时，打死小怪也要可以获取经验」——战斗中击杀小怪也应即时获得经验。
- **实现**：`demo/js/data.js` 新增 `XY.LEVEL.killExp(stage, foe)`——普通/特殊小怪（normal/armor/resist/assassin/ranged/flying/healer/summoner/hexer/breaker）+1，elite +3，boss +5；幻影（`fake`）、镜像幻身（`clone`）与八十一难经卷（`scroll`）0；版本 0.4.16。`demo/js/battle.js`：`damageFoe()` 击杀分支按 `killExp` 即时 `XY.State.addExp(gain)` 并累计 `s.expGained`；`snapshotExp()` 在每段 `begin()` 与段末 `s.delay=1.6` 记录 `s.expBase = {level, exp}`，`finish(false)` 在 `XY.UI.end` 前回滚 `level/exp` 到 `expBase`，失败/撤退（含香火复活、免费/付费重试、副本重试）不重复刷取本段击杀经验，已过段保留，通关继续叠加首通/重复通关与副本经验；`mount()` 缓存 `.bt-lv`，`render()` 日志改为 `${form}　伤害 X　击杀 N　经验 +G`（满级显示「经验 已满级」）、实时刷新 `.bt-lv`、`aria-label` 与经验条。
- **测试更新**：`tools/level-test.js` 新增 killExp 全怪物类型/排除项断言；`tools/battle-test.js` 首难断言击杀即时经验计入总经验且累计到 `expGained`，并在 81 关回归后新增暂停撤退回滚块（击杀后经验即时增长，`pause`+`quit` 后 `level/exp` 精确回到段首）；`tools/e2e/cases_battle.py` 新增 `battle_kill_exp`(battle_full) 用例（设 Lv.15 经验 328 → 击杀首怪日志出现击杀与经验、全队 `.bt-lv` 实时升 Lv.16、头像 `aria-label` 同步 Lv.16 → 暂停撤退全队倒下后 `level=15/exp=328`、回营页「Lv.15 · 经验 328/329」与返还 +0）；`docs/button-e2e.md`、`wiki/Testing.md`、`wiki/Gameplay.md` 同步说明与基线 42 用例 / 208 按钮 / 495 步骤 / 1558 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；`tools/smoke.sh` PASS（19 个 js 与 50 枚图标 200）；`python3 tools/button-e2e.py` 42/42 通过、208/208 按钮已点击、未覆盖 0、495 步骤、1558 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 42/42 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.16（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 28 / versionName 0.4.16）；APK 7,506,935 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 28 / versionName 0.4.16，包内 `data.js`=`0.4.16` 含 `killExp`、`battle.js` 含 `killExp`/`expBase`/`expGained`/「经验 已满级」）；`deploy/apk/index.html` 更新为 v0.4.16 文案、下载链接与更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.16.apk`；公网下载页 200（含 v0.4.16 / xiyou-0.4.16.apk）与 APK HTTP 200（Content-Length 7506935）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=28 / versionName=0.4.16，已 `am start` 启动（ResumedActivity=xyz.makefuturable.xiyou/.MainActivity）。
- **CI 与自动部署**：run 50（`b71ce4e`）`test` 与 `publish` 全绿并发布 Release `deploy-50-1-b71ce4e`；腾讯云 `xiyou-autodeploy.timer` 于 19:25:52 部署完成（release ok、API health ok），公网校验 `version.json=b71ce4e`、`data.js=0.4.16` 含 `killExp`、`battle.js` 200（44,780 B，含 `killExp` 2 处 / `expBase` 4 处 / `expGained` 4 处 /「经验 已满级」）、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.16.apk`（7,506,935 B）均 200。

## 30. v0.4.17 发布记录（2026-12-17：每人独立一套装备）

- **需求**：「要每个人都有一套自己的装备」——把全队共享的九槽装备改为师徒四人各自独立的一套（含强化等级、藏品、穿戴、预设、三异宝与战斗技能）。
- **实现**：`demo/js/state.js` 新增 `S.heroGear = { tang, wukong, bajie, sha }`，每人独立 `slots[slotId]={lv,items[],equipped}` 与 `presets=[null,null,null]`；旧档 `S.slots/S.presets/S.relic/S.mount/S.pet` 载入时由 `migrateGear(raw)` 迁移（tang 保留原 uid/预设，其余三英雄 `cloneGear(shared,false)` 重编号并重映射预设，旧指针保留用于兼容解锁判断）；`unlockFor(stage, defer)` 新英雄首次入队时 `inheritGear(stage.unlock, leader)`（队长有装备进度且目标无进度时整份克隆重编号）；`drop(stageLv, defer)` 对 `XY.HERO_ORDER` 中已入队英雄各掉一件并返回 `main.grants` 数组（空槽/更高品阶自动穿戴，重复/低档折银），`reward(stage)` 多人结果逐行显示 `<英雄名> · <品阶> · <装备>`（唐僧/孙悟空/猪八戒/沙悟净）；`unlockFor` 为四英雄各自添加异宝并按 skill 去重，`heroGearSkills(heroId)` 读该英雄三异宝槽 `equipped` 的 `it.skill`，`battle.js` 每人第 2/3/4 格取自己穿戴的异宝技能（唐僧仍为固定辅助技）；`enhance/autoEnhance/autoEnhanceAll/equip/preset` 增 `heroId` 作用域参数，`setCounts(heroId, candidate)/heroGearStats(heroId, candidate)/heroStats(heroId)/teamPower()` 按角色独立、移除 `teamGearStats`；`demo/js/bag.js` `Bag.open(onBack, heroId)` 优先传参→`lastHero`→`s.heroes[0]||HERO_ORDER[0]`，角色栏文案「每人独立九槽」，强化焦点 `${name} · ${slot.name}槽`，套装「激活本角色加成」、比较行「角色X/角色属性/角色强化」、预设卡片带角色名；`demo/js/ui.js` `bag(back, heroId)` 透传当前角色；版本 0.4.17。
- **测试更新**：`tools/bag-ui-test.js` 覆盖每人独立九槽/旧档迁移/入队继承，`tools/battle-test.js` 按角色异宝技能断言；`tools/e2e/fixtures.py` 四英雄各一份 `heroGear`（uid 偏移 10，`s.uid=1000`）；`tools/e2e/cases_bag.py` 全部路径改 `heroGear.tang` 并新增 `bag_hero_gear` 用例（17 步 / 35 断言：切角色强化、换装与预设互不影响）；`tools/e2e/cases_flow.py` 多人掉落逐行断言（唐僧/孙悟空/猪八戒/沙悟净 · 圣 · 归真冠）；`wiki/Gameplay.md`、`wiki/Testing.md`、`docs/button-e2e.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 43 用例 / 208 按钮 / 513 步骤 / 1598 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；pytest 19 通过；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 43/43 通过、208/208 按钮已点击、未覆盖 0、513 步骤、1598 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后在 `app/www` 再次全量按钮 e2e 43/43 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.17（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 29 / versionName 0.4.17）；APK 7,508,837 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 29 / versionName 0.4.17，包内 `data.js`=`0.4.17`、`state.js` 含 `heroGear`、`bag.js` 含「每人独立九槽」）；`deploy/apk/index.html` 更新为 v0.4.17 文案、下载链接与更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.17.apk`；公网下载页 200（含 v0.4.17 / xiyou-0.4.17.apk）与 APK HTTP 200（Content-Length 7508837）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=29 / versionName=0.4.17，已 `am start` 启动（ResumedActivity=xyz.makefuturable.xiyou/.MainActivity）。
- **CI 与自动部署**：run 51（`4575816`）`test` 与 `publish` 全绿并发布 Release `deploy-51-1-4575816`；腾讯云 `xiyou-autodeploy.timer` 于 19:50:39 部署完成（release ok、API health ok），公网校验 `version.json=4575816`、`data.js=0.4.17`、`state.js` 含 `heroGear`（29 处）、`bag.js` 含「每人独立九槽」、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.17.apk`（7,508,837 B）均 200。

## 31. v0.4.18 发布记录（2026-12-17：十槽双戒·左右各 5 格）

- **需求**：「我看装备格式一共有9个，再加一个戒指，要左边5个格子，右边5个格子」——9 槽扩为 10 槽（新增右戒），装备页左右各 5 格。
- **实现**：`demo/js/data.js` `XY.SLOTS` 扩为十槽（7 常装：头/衣/鞋/武器/项链/左戒/右戒 + 3 异宝：法宝/坐骑/宠物），原 `ring` 更名「左戒」，新增 `ring2`「右戒」（`base:{crit:4}`、`main:'crit'`），`XY.ITEM_NAMES.ring2` 新增专属名称池；`demo/js/equip-icons.js` 新增 `ring2` 金环红宝石 SVG（十槽图标互不相同）；`demo/js/state.js` `makeGear` 从 `XY.SLOTS.filter(!catalog)` 随机 7 常装且仅 `idx<6` 用关卡主题名（`ring2` 恒用专属名称池），`setCounts` 改 `!catalog` 过滤参与套装 2/4/6 统计，`freshSlots/migrateGear/cloneGear` 遍历十槽旧档自动补空 `ring2` 槽；`demo/js/bag.js` 左列 `head,neck,body,ring,shoe`、右列 `weapon,relic,pet,ring2,mount` 左右各 5 格，文案九槽→十槽（含「每人独立十槽」「一键强化 十槽」「十槽齐强」「装备 · 十槽」，套装计数上限 `min(count,6)/6`）；`demo/css/bag.css` 右列 5 槽坐标对齐左列（默认 top 20/96/172/248/324，360px 宽 6/66/126/186/246，矮屏 12/72/132/192/252）。
- **测试更新**：`tools/bag-ui-test.js` 十槽图标/左右列顺序/强化/旧档补 `ring2` 与 `makeGear` 掉 `ring2` 断言；`tools/e2e/fixtures.py` `SLOT_IDS` 加 `ring2`、`GEAR_ITEMS` 加 `ring2`（uid 908 凤鸣戒）；`tools/e2e/cases_bag.py` 布局 10 槽、齐强 10/10、补齐 +0→+2 升 17/尝试 17/花 699 两与余银 49301、预设含 `ring2`、满级「十槽已满级」；`tools/e2e/cases_core.py`/`cases_flow.py` 改「装备 · 十槽」；`wiki/Gameplay.md`、`wiki/Testing.md`、`wiki/Frontend.md`、`docs/button-e2e.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 43 用例 / 209 按钮 / 514 步骤 / 1605 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；pytest 19 通过；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 43/43 通过、209/209 按钮已点击、未覆盖 0、514 步骤、1605 断言、退出码 0；Playwright 5 视口（390x844/375x844/360x740/360x640/390x640）几何校验十槽无重叠/越界/横向溢出、两列 5 行 y 对齐，截图目视左 5 右 5 正常；`CI=true npm run build:android </dev/null` 构建后 `--root app/www` 全量按钮 e2e 43/43 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.18（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 30 / versionName 0.4.18）；APK 7,509,175 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 30 / versionName 0.4.18）；`deploy/apk/index.html` 更新为 v0.4.18 文案、下载链接与更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.18.apk`；公网下载页 200（含 v0.4.18 / xiyou-0.4.18.apk）与 APK HTTP 200（Content-Length 7509175）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=30 / versionName=0.4.18，已 `am start` 启动。
- **CI 与自动部署**：run 52（`e839053`）`test` 与 `publish` 全绿（2m 49s）并发布 Release `deploy-52-1-e839053`；腾讯云 `xiyou-autodeploy.timer` 于 20:14:21 部署完成，公网校验 `version.json=e839053`、`data.js=0.4.18`（含 `ring2` 槽与名称池）、`bag.js` 含「每人独立十槽」/「装备 · 十槽」、`equip-icons.js` 含 `ring2`、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.18.apk`（7,509,175 B）均 200。

## 32. v0.4.19 发布记录（2026-12-17：槽位套装·衣/链/戒各 10 套与套装图录）

- **需求**：用户问「现在有多少套装，我要衣服有10套套装，戒指 项链有10套套装」，经 3 个 plan-agent 给方案后选定方案 B（品质三阶 + `slotSetScale 0.25` 可热更，新增套装图录页，旧 15 套零改动）。
- **实现**：`demo/js/data.js` 新增 `XY.SLOT_SETS`（衣装 sb01-10 / 项链 sn01-10 / 戒指 sr01-10 各 10 套）、`SLOT_SET_MAP/POOL`（双戒共用戒指池）、`SLOT_SET_TIERS=[0,3,5]` 与 `slotSetTier(q)`（凡/良/灵一阶、仙二阶、神三阶）；`BALANCE` 加 `slotSetScale:0.25`、`slotSetPair:1` 并同步 `balance.js` 白名单与 `server/app/static/config/balance.json`。`state.js` 新增 `slotSetGroup/Pool/DefFor/Valid/Hash`，`cleanBox` 以不含 uid 的 FNV-1a hash 幂等回填旧档，`makeGear` 末尾抽样 `slotSet`，`drop` 判重含 `slotSet`；新增 `slotSetItemStats/slotSetPairStep/slotSetCounts`，`heroGearStats` 四槽结算三阶加成并支持双戒同套共鸣 +1 阶（封顶三阶），与旧 15 套 2/4/6 件并行。`bag.js` 详情/比较/预设显示槽位套装，新增「套装 · 图录」页（30 套三组已得统计与三阶加成），装备页底栏 4 按钮（预设/图录/比较/强化）；`bag.css` 追加图录与底栏适配。
- **测试更新**：`tools/bag-ui-test.js` 新增 10m/10n/10o/10p/11b（30 套数据与掉落判重、旧档回填幂等四英雄属性一致、三阶/双戒共鸣/封顶/热更/计数、图录与详情比较预设 UI）；`tools/e2e/fixtures.py` 新增 `slot_sets`，`tools/e2e/cases_bag.py` 新增 `bag_slot_sets`；同步 `docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Testing.md`、`wiki/Frontend.md`、`docs/roadmap.md`、`strategy.md`，基线 44 用例 / 210 按钮 / 525 步骤 / 1635 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；pytest 19 通过；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 44/44 通过、210/210 按钮已点击、未覆盖 0、525 步骤、1635 断言、退出码 0；Playwright 3 视口（390x844/360x640/360x520）图录页与 4 按钮底栏无重叠/越界/文本溢出、30 行可滚动到底且末行可见，截图目视正常；`CI=true npm run build:android </dev/null` 构建后 `--root app/www` 全量按钮 e2e 44/44 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.19（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 31 / versionName 0.4.19）；APK 7,512,908 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 31 / versionName 0.4.19）；`deploy/apk/index.html` 更新为 v0.4.19 文案、下载链接与更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.19.apk`；公网下载页 200（含 v0.4.19 / xiyou-0.4.19.apk）与 APK HTTP 200（Content-Length 7512908）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=31 / versionName=0.4.19，已 `am start` 启动。
- **CI 与自动部署**：run 53（`0530520`）`test` 与 `publish` 全绿（2m 41s）并发布 Release `deploy-53-1-0530520`；腾讯云 `xiyou-autodeploy.timer` 于 21:13:13 部署完成，公网校验 `version.json=0530520`、`data.js=0.4.19`（含 `SLOT_SETS` / `slotSetTier` / `slotSetScale`）、`bag.js` 含「套装 · 图录」/`slotSet`、`state.js` 含 `slotSetItemStats`/`slotSetCounts`/`heroGear`、`balance.json` 含 `slotSetScale:0.25`/`slotSetPair:1`、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.19.apk`（7,512,908 B）均 200。

## 33. v0.4.20 发布记录（2026-12-18：装备归属区分与公共首饰库）

- **需求**：「要区分下装备，每件头衣鞋只能给固定人穿，戒指、项链可以不限人，用3个agent给方案，以及看看哪些关联功能要改，并实现」——3 个 plan-agent 并行给方案（A 全专属每人独立库、B 全公共无归属、C 分库混合 + 公共首饰库），用户选定**方案 C（分库混合 + 公共首饰库）**并采纳「武器也固定人」。
- **实现**：`demo/js/data.js` `XY.SLOTS` 增 `lib`（`head/body/shoe/weapon/relic/mount/pet` 为 `hero` 专属七槽，`neck/ring/ring2` 为 `shared` 公共三槽），新增 `XY.HERO_WEAPON`（九环锡杖 / 金箍棒 / 九齿钉耙 / 降妖宝杖）、`XY.DROP_SLOTS`、`XY.DROP_WEIGHTS`（头/衣/鞋/武器各 1、项链 0.7、戒指 0.8，首饰合计约 27%），`XY.ITEM_NAMES.ring` 合并原 ring2 名称池（8 项），STAGES 奖励文案补「含公共首饰」；版本 0.4.20。`demo/js/state.js` 重构装备模型：专属七槽存 `heroGear[hid].slots[id]={lv,items[],equipped}`（`item.owner=hid`、专属武器取 `HERO_WEAPON[hid]`），公共三槽统一入 `S.sharedGear={neck:{items:[]},ring:{items:[]}}`（`ring/ring2` 归一 `slot:'ring'`，无 owner，强化等级 `item.lv` 随首饰走 clamp 0..120），每英雄 `heroGear[hid].worn={neck,ring,ring2}` 存 uid（全局唯一、同一件全队仅一人佩戴），预设改十槽 `{slot:uid}` 映射；新增访问/写入口 `isShared/sharedGroup/sharedGear/poolOf/wornUid/wornItem/wornBy/setWear/slotLv/autoWearShared/autoBestAccessories`（`setWear` 校验入队与跨组、同人双戒拒同 uid、清他人引用实现调配；`autoWearShared` 掉落英雄优先再按入队顺序找空槽，满槽仅更高品阶替换最弱；`autoBestAccessories` 枚举项链与双戒组合按 `XY.power` 严格提升求最优）；`migrateGear` 三支：新格式清洗（冲突 uid 重编号、预设重映射、worn 过滤跨组/重复、clamp、回填 `slotSet`），旧每人独立档各人首饰并入公共池（沿用原槽位强化等级，空共享槽 `lv>0` 按 `enhanceCostSum` 折银退回 0..4 共 166、回填 `worn`、预设重映射），更早共享旧档先转每人再入池且二次加载幂等；`inheritGear` 专属四件本命生成 + 复制七槽等级，公共池未佩戴按品阶取 1 链 + 2 戒自动佩戴，不复制预设；`makeGear`/`drop` 按权重掉落，专属同槽按 school/set/品阶/`slotSet` 判重折银、公共同组判重折银，公共件入池并自动佩戴，`grants` 标 `shared/wearHero/wearSlot`，`reward` 行前缀专属用英雄名、公共用「公共项链 / 公共戒指」并追加「折银 +N」/「· X已戴」；`enhance` 公共槽强化佩戴中首饰（未佩戴返回「未佩戴首饰，无法强化」不扣费不写盘），`autoEnhance/autoEnhanceAll` 空共享槽不参与消耗与预算，`preset` 记十槽 uid 并调配共享首饰。`demo/js/bag.js` 十槽渲染 `data-lib=hero/shared` 与归属徽标（专属英雄姓 / 公共「共」），角色栏新增「公共首饰 N 件 ›」入口与「首饰 · 公共库」页（分组、佩戴/卸下/调配、未入队禁用提示、一键最优 `bag:poolbest`），详情「专属 · X本命」/「公共首饰 · 强化 +N 随首饰走」与空槽提示，比较页公共槽标注「另一手已戴」禁用并显示「首饰强化」对比行；`demo/css/bag.css` 追加归属徽标、公共槽、首饰库行样式与 360px/矮屏适配。
- **测试更新**：`tools/bag-ui-test.js` 新增 10q~10y（新/旧档迁移幂等、佩戴与调配、掉落判重折银、强化、预设调配、一键最优、奖励文案）；`tools/e2e/fixtures.py` 新增 `pool_ready` 等 fixture，`tools/e2e/cases_bag.py` 新增 `bag_pool_ownership` / `bag_pool_compare_enhance` / `bag_pool_best` 并更新归属布局断言，`tools/e2e/cases_core.py` 空槽提示更新为「专属 · 仅沙悟净可穿 · 挑战妖王掉落」，`tools/icon-test.js` 同步；`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md` 同步，基线 47 用例 / 221 按钮 / 601 步骤 / 1845 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 47/47 通过、221/221 按钮已点击、未覆盖 0、601 步骤、1845 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建后 `--root app/www` 全量按钮 e2e 47/47 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.20（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 32 / versionName 0.4.20）；APK 7,523,463 B（aapt 确认 `xyz.makefuturable.xiyou` versionCode 32 / versionName 0.4.20，包内 `data.js`=`0.4.20` 含 `HERO_WEAPON`/`DROP_SLOTS`/`DROP_WEIGHTS`、`state.js` 含 `sharedGear`/`setWear`/`autoBestAccessories`/`inheritGear`/`migrateGear`、`bag.js` 含「公共首饰库」/`eq-pool`/「另一手已戴」、`bag.css` 含 `eq-pool`）；`deploy/apk/index.html` 更新为 v0.4.20 文案（装备归属 · 专属七槽固定人 + 公共首饰库全队共享）、下载链接与 4 条更新说明并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.20.apk`；公网下载页 200（含 v0.4.20 / xiyou-0.4.20.apk）与 APK HTTP 200（Content-Length 7523463）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=32 / versionName=0.4.20，已 `am start` 启动（ResumedActivity=xyz.makefuturable.xiyou/.MainActivity）。
- **CI 与自动部署**：run 54（`5676ba7`）`test` 与 `publish` 全绿（`Button click e2e` 通过并上传 artifact，02:25:39Z→02:28:15Z）并发布 Release `deploy-54-1-5676ba7`；腾讯云 `xiyou-autodeploy.timer` 于 10:35:20 部署完成，公网校验 `version.json=5676ba7`、`data.js=0.4.20`（含 `HERO_WEAPON`/`DROP_SLOTS`/`DROP_WEIGHTS`）、`state.js` 含 `sharedGear`（19 处）/`setWear`（6 处）/`autoBestAccessories`（2 处）/`inheritGear`（2 处）、`bag.js` 含「公共首饰库」（3 处）/`eq-pool`（6 处）/「另一手已戴」、`bag.css` 含 `eq-pool`（20 处）、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.20.apk`（7,523,463 B）均 200。

## 34. v0.4.21 发布记录（2026-12-18：自动施法修复、自选关卡与自动续关开关）

- **需求**：「为什么不自动放技能了 / 可以自选关卡 / 成长性现在是什么样，怪物经验，人物等级属性」——修复自动施法失效、支持结算/取经图自选关卡与自动续关开关、梳理当前成长数值（本轮不改数值）。
- **自动施法根因与修复**：旧 `battle.js` `click()` 在 `action==='select'` 时执行 `if (s.auto) {s.auto=false;XY.UI.mode(false);}`，点头像选人即关闭自动并写入 `settings.auto=false`，持久化后后续战斗全为手动。修复：点选仅切换 `s.selected`；`turn()` 自动条件改为 `s.auto && s.t>=1.2 && !(s.selected && s.selected.id === h.id)`（被选中英雄临时手动接管，其余英雄与自动切阵继续自动）；`render()` `.bt-focus` 追加「 · 手动接管X」；`mode` 按钮仍整体切换自动/手动。设置升级 v2：`main.js` 默认 `auto:true`，旧档（无 `v`）若 `auto===false` 一次性恢复 `auto=true` 并落盘，启动提示「已恢复自动施法 · 可在「我的」切换」，v2 档尊重手动关闭。
- **自选关卡与自动续关**：`state.js` 新增 `canChallenge(id)=available(id)||!!S.cleared[id]`，主线 run 校验、`reward()` 与 `ui.start()` 守卫同步；`ui.js` 取经图已渡关标「已渡 · 可重游」、按钮「重温此难」，缺钥匙也可进入战前；`settle(win)` 默认停在结算页（不清屏），展示「下一难」预告、`回营地` / `自选关卡`（`atlas(next||st.id)`）、`查看装备` 与主按钮「前往下一难 / 再次挑战」；仅主线前沿首通且 `settings.autoNext`（「我的」新增「自动续关」开关，默认关）开启时自动进下一难，重游旧关不续行。
- **成长性口径（现状，未改数值）**：全队共享 1..120 级，`need(L)=round(50+15k+0.35k²)`（L1/10/30/60/100/120=50/213/779/2153/4965/6791，1→120 共 305,387）；等级倍率 `1+(L-1)*0.003`（每级 +0.3%，L120 +35.7%）只乘 hp/atk/def/mdef；击杀经验普通/特殊 +1、精英 +3、妖王 +5、幻影/克隆/经卷 0，失败撤退回滚本段未结算击杀经验；通关首通 `80+14L` / 重复 `40+7L`、银两 `90+45L`（失败返 50%）；怪物强度按关卡 id 固定、`armor=400+6L`、五行 1.3/0.8；成长主导为装备（十槽、品质 1~4.2、强化每级 +6%、成功率 99%→约 1%、套装与槽位套装）。
- **测试更新**：`tools/auto-chain-test.js`、`tools/battle-test.js`、`tools/level-test.js` 等覆盖手动接管与设置 v2 迁移；`tools/e2e/fixtures.py` 新增 `legacy_auto_off` 等，`cases_core.py` 新增 `legacy_settings_migrate`，`cases_flow.py` 新增 `settle_choose_next` / `settle_choose_map` / `settle_auto_continue`，`cases_battle.py` `battle_controls` 更新自动态点选断言、`atlas_nav` 覆盖全部 81 图钉；`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 50 用例 / 267 按钮 / 656 步骤 / 1955 断言。
- **验收**：`check-js.sh` OK；13 套 node 回归全过；`cd server && python3 -m pytest -q` 19 passed；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 50/50 通过、267/267 按钮已点击、未覆盖 0、656 步骤、1955 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建成功且 `--root app/www` 全量 e2e 50/50 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.21（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 33 / versionName 0.4.21，build.gradle 被 gitignore 不入库）；APK 7,523,960 B（SHA-256 `483e6948f269c51be6b525de83607f5b0f6e37fd7239bda68931042d3db73f2a`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=33 / versionName=0.4.21，包内 `data.js`=`0.4.21`）；`deploy/apk/index.html` 更新为 v0.4.21 文案、下载链接 `xiyou-0.4.21.apk` 与 4 条更新说明，并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.21.apk`；公网下载页 200（含 v0.4.21 / xiyou-0.4.21.apk）与 APK HTTP 200（Content-Length 7523960）已校验。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a，`adb install -r` 返回 Success，`dumpsys package` 确认 versionCode=33 / versionName=0.4.21，已 `am start` 启动（ResumedActivity=xyz.makefuturable.xiyou/.MainActivity）。
- **CI 与自动部署**：feature commit `4adbcb7` 已 push；run 55（`4adbcb7`）`test` 与 `publish` 全绿（03:03:57Z→03:06:50Z，`Button click e2e` 通过并上传 artifact），发布 Release `deploy-55-1-4adbcb7`；腾讯云 `xiyou-autodeploy.timer` 于 11:09:55 CST 部署完成，公网校验 `version.json=4adbcb7`、`data.js=0.4.21`、`battle.js` 含「手动接管」、`main.js` 含 `v:2`/`autoNext`、`state.js` 含 `canChallenge`（4 处）、`ui.js` 含「自选关卡」/「自动续关」/「已渡 · 可重游」、`style.css` 含 `settle-links`、`/xiyou/api/v1/health` 200。

## 35. v0.4.22 发布记录（2026-12-18：技能与阵形全自动）

- **需求**：「要求技能 ，阵形都可以自动」——自动托管下所有英雄五槽技能都能自动释放、阵形持续自动切换。
- **实现**：`demo/js/battle.js` `turn()` 自动模式改为五槽循环自动施放（唐僧顺序 还魂→甘露→护身→龙马→普度，其余 本命→法宝→坐骑→灵宠→绝技；`cast()` 仍校验限次/禁疗/锁定/目标/还魂需队友倒下）；`advance()` 自动切阵去掉开局 1.2s 等待（冷却 3s 共用）；`recommend()` 增强：小怪段低血<35% 或影袭绕后龟甲、妖群数 ≥`max(8,人数×6)`（雁行时阈值 −2 滞回）雁行、精英/回春/招魂/禁疗/破盾 锥形、默认锋矢；妖王段重击≤6 龟甲、浓雾或第 51 难雁行避雾、取经卷锋矢、默认锥形；`demo/js/ui.js` 「我的」页开关行更名「技能与阵形」。
- **测试更新**：`tools/support-test.js` 新增自动五槽（含异宝）、还魂无人倒下不消耗、妖群 30 只自动转雁行断言；`tools/battle-test.js` 断点恢复改比较 `checkpoint.stats.switches`，新增第 51 难妖王自动选雁行避雾断言；`tools/battle-test.js`/`tools/support-test.js` 固定 `performance.now()` 帧时钟，消除真实时钟大数值浮点步长抖动导致的第 51/18/72 难偶发失败（原 CI run 50218365724 因 `battle-test` 第 51 难偶发失败，修复后本地 battle-test 10 连跑稳定通过）；`tools/e2e/cases_battle.py` `battle_auto_form` 新增自动托管第一段五槽技能自动进入冷却断言；`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 50 用例 / 267 按钮 / 656 步骤 / 1956 断言。
- **验收**：`bash tools/check-js.sh` OK；13 套 node 回归全过（battle-test 10 连跑稳定）；`cd server && .venv/bin/python -m pytest -q` 19 passed；`bash tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 50/50 通过、267/267 按钮已点击、未覆盖 0、656 步骤、1956 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建成功且 `--root app/www` 全量按钮 e2e 50/50 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.22（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 34 / versionName 0.4.22，build.gradle 被 gitignore 不入库）；最终 APK 7,568,418 B（SHA-256 `39435c8f56c6e5f8e28c141ee7172409964a79c6e7aaab5c27d6a672c17b283f`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=34 / versionName=0.4.22，包内 `data.js`=`0.4.22`、`battle.js` 含 `const order = h.id === 'tang' ? [3,0,1,2,4] : [0,1,2,3,4]`、`s.fog || s.id===51`、`const dense = Math.max(8, s.team.length*6)`、`ui.js` 含「技能与阵形」）；`deploy/apk/index.html` 更新为 v0.4.22 文案、下载链接 `xiyou-0.4.22.apk` 与 4 条更新说明（含第 51 难雁行避雾），并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.22.apk`；公网下载页 200（含 v0.4.22 / xiyou-0.4.22.apk / 第 51 难雁行避雾）与 APK HTTP 200（Content-Length 7568418）已校验。
- **真机**：Windows 主机 10.24.96.57 上 Redmi 9435294a 早先已安装过 0.4.22 首轮 APK（`adb install -r` Success，`dumpsys package` 确认 versionCode=34 / versionName=0.4.22，`am start` 启动 ResumedActivity=xyz.makefuturable.xiyou/.MainActivity）；重建最终 APK 后测试时 adb 设备列表为空（设备未连接），最终 APK 暂未 `install -r`，待设备重新连接后补装校验。
- **CI 与自动部署**：feature commits `41e5319`（技能与阵形全自动）与 `3031d2a`（51 难雁行避雾 + 固定测试帧时钟）已 push；run 50221050725（`deploy-57-1-3031d2a`，head `3031d2a`）`test` 全绿（`Demo regression tests` 与 `Button click e2e` success，03:57:55Z→04:00:23Z）、`publish` success（04:00:26Z→04:00:35Z），发布 Release `deploy-57-1-3031d2a`（04:00:31Z）；腾讯云 `xiyou-autodeploy.timer` 于 2026-12-18T12:03:50+08:00 部署完成（state=`deploy-57-1-3031d2a`），公网校验 `version.json=3031d2a`（built_at 2026-12-18T04:00:30Z）、`data.js=0.4.22`、`battle.js` 含 `const order = h.id === 'tang'`/`s.fog || s.id===51`/`const dense = Math.max(8, s.team.length*6)`、`ui.js` 含「技能与阵形」、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.22.apk`（7,568,418 B）均 200。

## 36. v0.4.23 发布记录（2026-12-18：实时 WebGL 低模 3D 战场 · 方案 B）

- **需求**：「方案 B：实时 WebGL 低模 3D」——在 3 套 3D 方案中选定方案 B：Three.js r187 离线 IIFE + 程序化低模骨骼角色 + 实时 WebGL，把战斗人物从 Canvas2D 图集升级为真 3D。
- **实现**：新增 `demo/vendor/three/three.min.js`（749,778 B，r187 离线 IIFE 打包，esbuild `--format=iife --global-name=THREE --minify`，随附 `LICENSE`）与 `demo/js/field3d.js`：15 骨共用 humanoid rig + 18 种程序化低模 SkinnedMesh（tang/wukong/bajie/sha 四位英雄与 normal/armor/resist/assassin/ranged/flying/healer/summoner/hexer/breaker/elite/boss/bone 及 scroll 经卷），顶点色 toon 阶梯光照（`MeshToonMaterial` + 3 阶 DataTexture 渐变）+ 反壳描边（`BackSide`），按单位对象池复用材质与骨架；程序化动画：待机呼吸、攻击挥砍/弓步、受击后仰与 emissive 闪光、飞行振翅、精英/妖王披风摆动、悟空连击转棒、经卷悬浮摆动；屏幕坐标按纵深平面反投影到世界（`planeZ=(foot/height-0.5)*2.2`，两点反算世界身高），对齐 2D 落影与光环。`demo/js/field.js` 三画布叠层（under 2D 地面阵形/持续光环/影子 → Three 3D 角色 → over 2D 特效/伤害字/血条/焦点框），`Field.mount/draw/pick/stop` 契约不变，新增 `Field.mode()`；`?field3d=1` 强制、`?field3d=0` 关闭，默认在无 WebGL2 / 软件渲染器（SwiftShader、llvmpipe 等）/ `navigator.webdriver` 下自动回退 2D 图集（`window.__xyForce3d` 供 e2e 覆盖），挂载失败自动清理并回退；`demo/index.html` 脚本顺序为 `vendor/three/three.min.js` → `js/field3d.js` → `js/field.js`；存档与数值不变。
- **测试更新**：`tools/effect-test.js` 新增 three 离线包存在 / 脚本顺序 / field3d 静态约束（无 `Math.random`、`SkinnedMesh`/`MeshToonMaterial`/`BackSide`/`vertexColors`）/ 无 THREE 时降级为空实现断言；`tools/e2e/cases_battle.py` 新增 `battle_3d_smoke`（默认回退 2D、`window.__xyForce3d=true` 强制 3D、三画布叠层 / revision 187 / 模型与骨骼实例 / 3D 尺寸 / 倍速与托管按钮可用 / 网格点按经 2D 拾取集火选中敌人 / 关闭开关回退 2D），`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 51 用例 / 267 按钮 / 660 步骤 / 1970 断言。
- **验收**：`bash tools/check-js.sh` OK；13 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`bash tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 51/51 通过、267/267 按钮已点击、未覆盖 0、660 步骤、1970 断言、退出码 0；headless SwiftShader 强制 3D 截图确认 18 种低模角色 / 攻击 / 受击 / 托管长时间战斗正常且零 console/page error；`CI=true npm run build:android </dev/null` 构建成功且 `--root app/www` 全量按钮 e2e 51/51 通过（退出码 0）。
- **APK 与下载页**：版本升 v0.4.23（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 35 / versionName 0.4.23，build.gradle 被 gitignore 不入库）；APK 7,764,542 B（SHA-256 `2143028524c6ce24a31b6b924bca6f89b5e57c6a5d05d2a923155128389166cd`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=35 / versionName=0.4.23 / application-label=一路向西；包内 `data.js`=`0.4.23`、`index.html` 引入 three+field3d、`vendor/three/three.min.js` 749,778 B、`js/field3d.js` 24,776 B 含 `SkinnedMesh`、`js/field.js` 含 `XY.Field3D` 5 处；体积较 v0.4.22 +196,124 B，远低于 8.7MB 预算，Web 侧 three 包 749,778 B 低于 1.15MB 预算）；`deploy/apk/index.html` 更新为 v0.4.23 文案（实时 WebGL 低模 3D）、下载链接 `xiyou-0.4.23.apk`、约 7.4 MB 与 4 条更新说明，并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.23.apk`；公网下载页 200（含 v0.4.23 / xiyou-0.4.23.apk / 实时 WebGL 低模 3D / 约 7.4 MB / battle_3d_smoke）与 APK HTTP 200（Content-Length 7764542）已校验。
- **真机**：Windows 主机 10.24.96.57 上 `adb devices` 两次均无设备连接（Redmi 9435294a 离线），最终 APK 未执行 `install -r`，待设备重新连接后补装校验。
- **CI 与自动部署**：feature commit `c0406fd` 已 push；run 58（#50224191793，`deploy-58-1-c0406fd`）`test` 与 `publish` 全绿，发布 Release `deploy-58-1-c0406fd`（`version.json` built_at 2026-12-18T04:26:03Z）；腾讯云 `xiyou-autodeploy.timer` 于 2026-12-18T12:27:03+08:00 发现新版本下载、12:29:44 部署完成（state=`deploy-58-1-c0406fd`），公网校验 `version.json=c0406fd`（built_at 2026-12-18T04:26:03Z）、`data.js=0.4.23`、`index.html` 引入 `vendor/three/three.min.js` 与 `js/field3d.js`、`field3d.js` 含 `SkinnedMesh`/`MeshToonMaterial`/`BackSide`、`field.js` 含 `XY.Field3D`（5 处）、`three.min.js` 200（749,778 B）、`/xiyou/api/v1/health` 200、下载页与 `xiyou-0.4.23.apk`（7,764,542 B）均 200。

## 37. v0.4.24 发布记录（2026-12-18：数值成长与怪物体系重做 · 方案 B）

- **需求**：「人物的成长属性跟怪物属性很重要，你要用 3 个 agent 去调研一下现在 3 个最火的网游的成长属性是什么」「我的意思是现在游戏还是失衡了，要重新设计成长属性这些数学」——3 个 agent 并行调研头部网游成长模型后，用户选定**方案 B 节奏重做**。
- **成长数学（`demo/js/data.js`）**：等级倍率改分段突破 `mult(lv)=1+0.004×(lv-1)+0.08×floor((lv-1)/25)`（clamp 1..120，Lv26/51/76/101 各 +8%，满级 ×1.796），升级经验 `need(L)=round(50+15k+0.35k²)`，首通经验 `clearExp=140+28×关等`、重游 `repeatExp=×0.6`，击杀经验小怪 +1 / 精英 +3 / 妖王 +5，通关银两 `200+100×关等`、失败返还 `failBack=0.5`。
- **怪物体系（统一 D 锚点）**：新增 `XY.enemyAnchor/enemyDamage`——`D1=[17,20,25,131,193,239,271,323,306]`、`Dv=[516,723,1000,1350,2100,3200,3900,6600]`、`Dmg1=[15,17,20,36,42,48,54,60,66]`、`Dmgv=[135,200,265,400,480,540,580,790]`，卷内 `×(1+0.05p)`、卷末试炼 `×1.08` 生命 / `×1.06` 伤害，Boss 生命锚点 `bossNorm 92 / bossPeak 120`，第 81 难取经卷 `mobHp×190`；`XY.battleCounts(stage, teamSize)` 按难号给出三段妖潮数（第 28 难 `[130,140,100]`）。
- **战斗公式（`BALANCE.combat`）**：护甲 `K=400+30×关等`、敌防 `30+11×关等`、暴击溢出按 `critDmgOver 0.4` 转暴伤（`critDmgCap 110`）、攻速 `spdCap 100` 封顶、灵力对物理 `magicMix 0.32`、唐僧共享治疗 `healShare 0.35` 且 `healScale 200` 缩放；`state.js` 的 `heroStats` 与 `battle.js` 的乘区全面接入，`bag.js` 词条展示暴伤，`ui.js` 角色页展示暴击/暴伤/攻速/治疗与下次突破提示，`XY.power` 纳入暴击/暴伤/治疗/攻速权重。
- **热更配置**：`balance.js` 缓存键升 `xy_balance_cache_v2` 并扩展白名单 `enemy/combat/level`，`server/app/static/config/balance.json` 同步新字段，`manifest.json` 升 version 3 / balance version 2（旧缓存不会覆盖新数值）。
- **平衡验证**：真实代码 3 种子（15/23/42）正常养成 81/81 全通、终局 Lv88、战力 46,972–50,255、阵亡 0/1/0；不强化首败 18/18/23；低强化（槽封顶 20）首败 61 并卡 61/72/79/80——成长主要由「等级 + 装备」双轨驱动，不再出现一路碾压或必然卡死。
- **测试更新**：`tools/battle-test.js` 按新曲线重标定 81 关并断言每关/每卷时长、最低血量与阵亡；`tools/support-test.js` 新增唐僧治疗共享（修复漏算八戒）、暴击封顶溢出暴伤、攻速封顶断言；`tools/level-test.js`、`tools/auto-chain-test.js` 同步新经验与等级；`tools/meta-ui-test.js` 时装 glamour 改增量断言防随机抖动；`tools/e2e/cases_flow.py` 等级行改 `Lv.17 · 经验 241/380`，`tools/e2e/cases_battle.py` 同步波次/自动托管等待，并消除新节奏暴露的两处真实时间竞态：`battle_controls` 进战前加厚本段妖潮并将敌方伤害归零（`enemyScale.hp=60`/`atk=0`、`battleCounts=[4,4,4]`），避免中途清段进入 `s.delay` 使 `cast()` 被忽略；`battle_kill_exp` 进战即 `XY.Battle.pause()` 停帧后再断言初始 Lv.15，随后真实点击「继续西行」等待击杀升级（新增 1 个点击步骤）；`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 51 用例 / 267 按钮 / **661 步骤** / **1971 断言**。
- **验收**：`bash tools/check-js.sh` OK；`python3 tools/button-e2e.py` 51/51 通过、267/267 按钮已点击、未覆盖 0、661 步骤、1971 断言、退出码 0，`--case battle` 在 demo 与 `app/www` 各连跑 3 次结果一致无 flaky；`cd app && CI=true npm run build:android </dev/null` 退出码 0（gradle BUILD SUCCESSFUL，`--root app/www` 全量按钮 e2e 51/51 / 661 步骤 / 1971 断言）；CI run 60 的 `Demo regression tests`（13 套 node）、`pytest`、`Smoke test demo`、`Button click e2e` 全绿。
- **APK 与下载页**：版本升 v0.4.24（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 36 / versionName 0.4.24，build.gradle 被 gitignore 不入库）；APK 7,766,143 B（较 v0.4.23 +1,601 B；SHA-256 `010cb57d45e72f0faa5fee394fc587924a4db698b30195d4217267d8b0189209`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=36 / versionName=0.4.24 / sdkVersion 22；包内 `data.js`=`0.4.24` 且含 `enemyAnchor`、`bossNorm: 92, bossPeak: 120`）；`deploy/apk/index.html` 为 v0.4.24 文案（数值成长重做 · 方案 B，约 7.4 MB，含「全量真机按钮 e2e 51 用例 / 267 按钮 / 1971 断言通过」），与 `dist/xiyou-0.4.24.apk` 一并 `sudo install -m 644` 到 `/var/www/xiyou-dl/`；公网 `https://makefuturable.xyz/xiyou-dl/` 200（含 0.4.24 / 1971 / 7.4 MB）、`xiyou-0.4.24.apk` HTTP 200 且 Content-Length 7,766,143、服务器端 SHA-256 与本地一致。
- **真机**：Windows 主机 10.24.96.57 上 adb 发现 Redmi 9435294a（device），`adb install -r C:\Users\zhaozhang\xiyou-0.4.24.apk` 返回 Success，`dumpsys package` 确认 versionCode=36 / versionName=0.4.24 / lastUpdateTime=2026-12-18 15:31:15，`am start` 启动后 `topResumedActivity=xyz.makefuturable.xiyou/.MainActivity`。
- **CI 与自动部署**：commit `57c3d19`（数值重做）触发的那轮构建在 `--root app/www` 全量 e2e 仍有上述 2 个时序竞态失败（本地复现 49/51、636 步骤），因此未产生 deploy tag（tag 序列 58 → 60）；稳定性修复 commit `8a84fe1` push 后 run 60 `test` 与 `publish` 全绿，发布 Release `deploy-60-1-8a84fe1`（07:26:45Z）；腾讯云 `xiyou-autodeploy.timer` 于 15:28:12 CST 开始拉取、15:32:47 部署完成（`~/xiyou/autodeploy.state=deploy-60-1-8a84fe1`），公网校验 `version.json=8a84fe1`（built_at 2026-12-18T07:26:43Z）、`data.js=0.4.24`（含 `level:{perLevel:0.004,breakStep:0.08,breakEvery:25}`、`clearExp=140+28×lv`、`repeatExp×0.6`、`enemyAnchor`、`bossNorm: 92, bossPeak: 120`）、`battle.js` 含 `enemyAnchor`/`battleCounts`、`GET /xiyou/api/v1/config/file/balance.json` 200 且键为 `combat/econ/enemy/enemyScale/enhance/heroes/level/slotSetPair/slotSetScale/elemRate`（`enemy` 含 `D1/Dv/Dmg1/Dmgv/bossNorm/bossPeak/trialHp/trialDmg`）、`GET /xiyou/api/v1/config/manifest` 返回 `version:3`、`/xiyou/api/v1/health` 200、`/xiyou/` 200。

## 38. 技能十式书 Web 上线记录（2026-12-18：L1–L5 已完成，L6/L7 待授权）

- **需求**：「我要求每个技能图标也要有3D效果，你给我每个人先设计10个技能 图标跟技能效果跟施法特效，用3个agent」——3 个 agent 并行出方案后由用户选定：图标 C+A 组合（ImageGen 厚涂 3D 母版 + CSS 透视立体磁贴扫光）、施法特效先 A 后 B（本期 2D 拼贴 special，0 新图集帧；WebGL 粒子后续）、数值默认与 v0.4.24 等价（`BALANCE.skills.mode='gear'`，显式装配才生效）、L1–L5 一次推完（L6 热更 / L7 发布未授权）。
- **L1 数据**：新增 `demo/js/skills.js`——四英雄十式书（每人 2 固定：本命 idx0 / 绝技 idx9，与 `HEROES[id].skill/.ult` 同引用；8 装配：法宝 1–3 / 坐骑 4–6 / 灵宠 7–8）+ `XY.SKILL_BOOK` + `BALANCE.skills` 白名单（`mode:'gear'`）；Q 总和 唐僧 191 / 悟空 195 / 八戒 181 / 沙僧 191 均在 [150, 200] 带宽。
- **L2 存档与战斗**：`demo/js/state.js` 新增 `S.skillKit.pick`、`normalizeKit` 脏档收敛、`heroSkills(heroId)`（显式装配且已解锁 > `mode==='hero'` 组内首个候选 > 基线）与 `setSkillPick`；`demo/js/battle.js` 单点改线取 `heroSkills`；旧档缺 `skillKit` 全 null 行为不变。
- **L3 图标**：`app/assets/skills-src/*.webp` 40 枚厚涂母版 → `demo/assets/skills/*.webp` 40 枚（实测 109,652 B，约 107.1 KB）+ `XY.SkillIcon` + `demo/css/battle.css` `.sk3d` 透视磁贴 / 扫光 / `prefers-reduced-motion` 扁平降级。
- **L4 施法特效**：`demo/js/battle.js` 42 kind = 40 旧 + 2 新（`aegis` 金钟罩全队护盾 + 减伤、`suppress` 紧箍咒减速 + 全队破甲）；`CAST_FX = { jinzhong:'foAegis', jinggu:'foChant', jingang:'jinBao', liushax:'shaPillar' }` 在 `cast()` 触发；`demo/js/field.js` 新增 `foAegis / foChant / jinBao / shaPillar` 4 个 special（0 新图集帧）。
- **L5 UI 与 e2e**：`demo/js/ui.js` 队伍页「十式」入口与「技能 · 十式」页（2 固定格 + 法宝 3 / 坐骑 3 / 灵宠 2 共 8 装配格，锁定 `aria-disabled` + toast，已装幂等）、`demo/css/style.css` 样式；`tools/e2e/harness.py` 新增 `flow_of` kit/kitpick → "skills" 流、`fixtures.py` 新增 `skill_book`、`tools/e2e/cases_skills.py` 新增 2 用例；`tools/skill-test.js` 并入 CI 作为第 14 套 node 回归；`xiyou-journey/skill-book.md`、`docs/button-e2e.md`、`wiki/Testing.md` 同步，基线 53 用例 / 300 按钮 / 707 步骤 / 2029 断言。
- **验收**：`bash tools/check-js.sh` OK；14 套 node 回归全过（skill-test：40 式 / 40 图标 107.1 KB / 4 新特效）；`cd server && .venv/bin/python -m pytest -q` 19 passed；`bash tools/smoke.sh` PASS（21 JS + 50 图标 200）；`python3 tools/button-e2e.py` 53/53 通过、300/300 按钮已点击、707 步骤、2029 断言、skills 33/33、退出码 0。
- **CI 排障**：feature commits `2a74214` / `bc54f75` / `599ed71` / `b842038` / `1753d38` 已 push；CI 连续 3 轮 `Button click e2e` 退出码 1、本地全量通过且 job 日志匿名不可读——`599ed71`/`b842038` 在 `tools/button-e2e.py` 增加 GitHub Actions `::error` 注解后运行页直接暴露 `等待条件失败：3D 战场已启用`；根因 CI 新版 Chrome 在 `--disable-gpu` 下不再自动回退 SwiftShader WebGL2（`getContext('webgl2')` 返回 null，Field3D 回退 2D）；`1753d38` 为 `CHROME_ARGS` 增加 `--enable-unsafe-swiftshader`，本地 `--case battle_3d_smoke` 连跑两次通过。
- **CI 与自动部署**：run 65（#50273961975，head `1753d38`）`test` 与 `publish` 全绿，发布 Release `deploy-65-1-1753d38`（created 2026-12-18T10:17:41Z）；腾讯云 `xiyou-autodeploy.timer` 于 18:24:06 CST 部署完成（`~/xiyou/autodeploy.state=deploy-65-1-1753d38`），公网校验 `version.json=1753d38`（built_at 2026-12-18T10:17:40Z）、`/xiyou/` 200（index.html 引用 `js/skills.js`）、`skills.js` 200（10,501 B，含 `XY.SKILL_BOOK`）、`state.js` 200（56,448 B，含 `heroSkills`）、`battle.js` 200（46,005 B，含 `CAST_FX`）、`ui.js` 200（27,340 B，含 `kitpick`）、`battle.css` 200（7,214 B，`.sk3d` 12 处）、`assets/skills/ganlu.webp` 200（2,090 B）、`assets/skills/juanlian.webp` 200（3,480 B）、`GET /xiyou/api/v1/health` 200。
- **未开工（待授权）**：L6 热更（`server/app/static/config/balance.json` 加 `skills` 键、`manifest.json` version 3→4）与 L7 发布（v0.4.25 五处版本、APK 构建与真机、`/xiyou-dl/` 上架）本轮未开工；故 `data.js` 仍为 `0.4.24`、APK 未重打。

## 39. v0.4.25 发布记录（2026-12-18：历练副本波次名修复 + 技能十式书 APK 装机）

- **需求**：用户报「游戏中出现 undefined * 火」，修复后要求「安装到手机」。
- **根因与修复**：战斗顶栏 `.bt-name`（`demo/js/battle.js` render）在副本第 3 段 boss 未现身时取 `opts.waveNames[wave-1]`，而 `demo/js/dungeon.js` 两副本 `waveNames` 仅 2 项（`['守园木灵','偷果小妖']` / `['炉前火妖','煽风火妖']`），第 3 段越界为 `undefined` 并与 `elem` 拼成 `undefined · 火`（果园同理为 `undefined · 木`）。修复：`dungeon.js` 补第 3 段波次名 `护果藤妖` / `炉心火妖`；`tools/dungeon-test.js` 增加两副本 `waveNames.length === 3` 断言（commit `fdfe0f8`）。
- **版本与构建**：版本升 v0.4.25（`demo/js/data.js`、`app/package.json`、`app/package-lock.json`、`app/android/app/build.gradle` versionCode 36→37 / versionName 0.4.25，build.gradle 被 gitignore 不入库）；`CI=true npm run build:android </dev/null` 构建成功（同步 `app/www` 后全量按钮 e2e 53/53、300/300 按钮、707 步骤、2029 断言通过）；APK 7,894,347 B（SHA-256 `dc5326a955c32421801f004eb0055241343eaf3f9e4c42ffe3947f5605e5b093`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=37 / versionName=0.4.25 / sdkVersion 22；包内含 `assets/public/js/skills.js` 10,501 B、`assets/public/assets/skills/*.webp` 40 枚、`assets/public/vendor/three/three.min.js` 749,778 B、`js/dungeon.js` 含三条 `waveNames`、`data.js`=`0.4.25`）。
- **测试**：`bash tools/check-js.sh` OK；14 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`bash tools/smoke.sh` PASS；`CI=true npm run build:android` 内嵌 `--root app/www` 全量按钮 e2e 53/53 通过。
- **下载页**：`deploy/apk/index.html` 更新为 v0.4.25 文案（技能十式书 · 历练副本波次名修复、约 7.5 MB、4 条更新说明）并 `sudo install` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.25.apk`；公网下载页 200（含 v0.4.25 / xiyou-0.4.25.apk）与 APK HTTP 200（Content-Length 7,894,347、服务器端 SHA-256 与本地一致）已校验。
- **真机**：Windows 主机 10.24.96.57（`zhaozhang@10.24.96.57`，adb `C:\Users\zhaozhang\AppData\Local\StockAndroidTools\platform-tools\adb.exe`）发现 Redmi 9435294a（device），`adb install -r C:\Users\zhaozhang\xiyou-0.4.25.apk` 返回 Success，`dumpsys package` 确认 versionCode=37 / versionName=0.4.25 / lastUpdateTime=2026-12-18 18:36:40，`am start` 已启动 `xyz.makefuturable.xiyou/.MainActivity`。
- **未开工**：L6 热更（`server/app/static/config/balance.json` 加 `skills` 键、`manifest.json` version 3→4）仍待授权。

## 40. v0.4.26 发布记录（2026-12-21：护法圈改版 + 走位抖动修复 APK 装机）

- **需求**：用户「安装」→ 执行 v0.4.26 APK 发版 + 真机安装（原 S12 授权；run `results/pipeline/20261221-0957-battle-ring-nojit/`）。
- **内容**：护法圈改版（护法圈为硬墙不可打破；怪触圈每 0.5s 受圈伤、怪血圈耗尽即死；取消单体普攻与单体技能，12 技能全部作用于护法圈——尖刺 / 毒 / 壁垒 / 水 / 火 / 雷 / 圣光形态、治疗扩圈、护盾装置，集火圈伤 ×1.3；三槽本命 / 战技 / 绝技全自动，异宝仅属性）；修复怪物走位抖动（2D/3D 分离、目标滞回、`markHit` 节流、稳定排序）。
- **版本与构建**：六处版本同步：`demo/js/data.js` `XY.VERSION='0.4.26'`、`app/package.json`、`app/package-lock.json`（根 version 与 `packages[""]` 两处）、`app/android/app/build.gradle` versionCode 37→38 / versionName `0.4.26`（gitignored 不入库）、`deploy/apk/index.html`；`docs/privacy.html`「适用版本 0.1.6 及之后版本」覆盖 0.4.26 无需改。`CI=true npm run build:android </dev/null` 构建成功（同步 `app/www` 后全量按钮 e2e 53/53、265/265 按钮、670 步骤、2001 断言通过，退出码 0）；APK 7,807,423 B（SHA-256 `cae53a5429cf599b8ba9409223e1b7f548c430c88a47edce205606b0ccc77c78`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=38 / versionName=0.4.26 / sdkVersion 22 / targetSdkVersion 34 / application-label=一路向西；包内含 `assets/public/js/skill-icons.js`、无 `js/skills.js`、`battle.js` 含 `ringTick`/`ringTouch` 6 处、`data.js`=0.4.26 且 `ring.k=.77`、`assets/public/assets/skills/*.webp` 12 枚），复制 `dist/xiyou-0.4.26.apk`（不入库）。
- **测试**：`bash tools/check-js.sh` OK（exit 0）；`node tools/level-test.js` 通过（exit 0）；`bash tools/smoke.sh` PASS（exit 0）；`CI=true npm run build:android` 内嵌全量按钮 e2e 53/53、`265/265` 按钮、670 步骤、2001 断言、退出码 0。
- **下载页**：`deploy/apk/index.html` 更新为 v0.4.26 文案（护法圈改版 · 走位抖动修复、约 7.4 MB、4 条更新说明）并 `sudo install -m 644` 至 `/var/www/xiyou-dl/index.html`，上传 `/var/www/xiyou-dl/xiyou-0.4.26.apk`（旧 APK 保留）；公网校验：`https://makefuturable.xyz/xiyou-dl/` 200（3,348 B，含 `v0.4.26` 与 `xiyou-0.4.26.apk`），`/xiyou-dl/xiyou-0.4.26.apk` 200（Content-Length 7,807,423 与本地一致，下载 SHA-256 与本地/服务器一致 `cae53a54…c77c78`）。
- **真机**：Windows 主机 10.24.96.57（`zhaozhang@10.24.96.57`，adb `C:\Users\zhaozhang\AppData\Local\StockAndroidTools\platform-tools\adb.exe`）设备 Redmi 9435294a（device），`adb install -r C:\Users\zhaozhang\xiyou-0.4.26.apk` 返回 Success，`dumpsys package` 确认 versionCode=38 / versionName=0.4.26 / lastUpdateTime=2026-12-21 13:43:02，`am start` 已启动 `xyz.makefuturable.xiyou/.MainActivity`。
- **CI 与自动部署**：commit `a431ac6` 触发 CI run #70（run id `50737654148`）`test` 与 `publish` 全绿，发布 Release `deploy-70-1-a431ac6`；13:54:07 生产自动部署完成，公网校验 `https://makefuturable.xyz/xiyou/version.json` → `{"version":"a431ac6","built_at":"2026-12-21T05:49:15Z"}`、`/xiyou/api/v1/health` 200、`js/data.js` `XY.VERSION='0.4.26'`、下载页含 `v0.4.26`。
- **未开工**：无（L6 热更不涉及本版：`XY.BALANCE.ring` 不热更）。

## 41. v0.4.28 发布记录（2026-12-21：全界面文字图字化 APK 上架并装机）

- **需求**：用户「现在还有很多以文字显示的内容，要求全部图片化」→ 3 个 agent 调研后选定方案 B（A 类图标位 + B 类静态文字图字化 + C 类动态数值/长文/日志/公告/错误/输入/toast 保留文本）→ 用户「发版验证」授权执行 K8；run `results/pipeline/20261221-1414-text-all-image/`（proposer 验收 `05-acceptance.md` VERDICT PASS）。
- **内容**：`demo/js/glyphs.js`（`XY.Glyphs` 1025 字 Noto Serif CJK 轮廓内联 SVG + 10 数字 + 5 符号，raw 590,404 B / `zlib.gzipSync(level 9)` 208,654 B；预算 ≤640KB raw / ≤260KB gzip）、`demo/index.html` 25 `<script>`（`icons.js:25 < glyphs.js:26 < field.js:34 < main.js:40`）、`style.css` `.gx/.gx-svg/.sr-only`、`field.js` 佛/斗/沙/定 4 字 `XY.Glyph.fieldPath`、battle HUD `戒 · 法攻`/`净 · 防御`、`ui.js`/`ui-meta.js`/`bag.js`/`battle.js`/`cloud.js` 逐页 B 类图字化、70 处 `data-gx-keep`、`?gx=0` / `localStorage.xy_glyph_off='1'` 一键降级。
- **版本与构建**：六处版本同步：`demo/js/data.js` `XY.VERSION='0.4.28'`、`app/package.json`、`app/package-lock.json`（根 + `packages[""]` 两处）、`app/android/app/build.gradle` versionCode 39→40 / versionName `0.4.28`（gitignored 不入库）、`deploy/apk/index.html`；`docs/privacy.html`「适用版本 0.1.6 及之后版本」覆盖 0.4.28 无需改。`CI=true npm run build:android </dev/null` 成功（内嵌 `verify:apk` PASS 204.61s run `20261221-202136-473445`，browser:buttons 58/58、265/265、735 步、2319 断言）；APK 11,540,485 B（较 v0.4.27 11,539,076 B +1,409 B，SHA-256 `2f31e3b2141fef5358b82b0e327b4d1e4d41a5a1b40f8f6e1d32e55f6a3beafb`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=40 / versionName=0.4.28 / sdkVersion 22 / targetSdkVersion 34 / application-label=一路向西）；包内 `assets/public/js/glyphs.js` 590,404 B、`data.js`=`0.4.28`、index 25 `<script>` 含 `js/glyphs.js`、`field.js` 含 `XY.Glyph.fieldPath`、`battle.js` 含 `戒 · 法攻` / `净 · 防御`；复制 `dist/xiyou-0.4.28.apk`（不入库）。
- **测试**：`bash tools/check-js.sh` OK；`node tools/glyph-test.js` 14/14（含 `glyphs-build.py --check` 子进程门禁）；`python3 tools/glyphs-build.py --check` OK（chars=1025 / raw=590,404 / gzip=209,342）；`cd server && python -m pytest -q` 19 passed；`bash tools/smoke.sh` PASS；PM 提交前 `bash tools/verify.sh --full --profile ci` 24/24 PASS、193.30s、exit 0（run `20261221-203812-515163`；areas difficulty 5/5、playability 13/13、time 4/4、3d 3/3、display 10/10、foundation 11/11；warnings 23；e2e 58/58 / 265/265 / 735 步 / 2319 断言 / uncovered []）。
- **下载页**：`deploy/apk/index.html` 为 v0.4.28 文案（v0.4.28（全界面文字图字化）、`xiyou-0.4.28.apk`、约 12 MB、4 条图字化更新说明含「58 用例 / 265 按钮 / 735 步骤 / 2319 断言」）并 `sudo install -m 644` 至 `/var/www/xiyou-dl/index.html`（3,347 B），上传 `/var/www/xiyou-dl/xiyou-0.4.28.apk`（11,540,485 B）；公网 `https://makefuturable.xyz/xiyou-dl/` 200 含 `v0.4.28` / `xiyou-0.4.28.apk` / 约 12 MB（与本地一致），APK HTTP 200 Content-Length 11,540,485、下载/服务器/本地 SHA-256 一致，旧包 0.4.27 保留 200。
- **真机**：Windows 主机 10.24.96.57 设备 Redmi 9435294a，`adb install -r C:\Users\zhaozhang\xiyou-0.4.28.apk` Success，`dumpsys package` versionCode=40 / versionName=0.4.28 / lastUpdateTime=2026-12-21 20:36:34，`am start` 已启动 `xyz.makefuturable.xiyou/.MainActivity`。
- **CI 与自动部署**：commit `eced601`（5 files +12/-12）push 后 CI run 50802962574 `test`/`publish` 全绿，Release `deploy-85-1-eced601`（2026-12-21T12:46:44Z，资产 `xiyou-release.tar.gz`）；腾讯云 `xiyou-autodeploy.timer` 20:48:33 CST 开始拉取、20:56:37 CST 部署完成（`release ok`，health ok，备份 `release-20261221-205634`，`~/xiyou/autodeploy.state=deploy-85-1-eced601`，无 failed）；公网校验详见上述全套（version.json=eced601、data.js=0.4.28 同 SHA、glyphs.js 200 590,404 B 同 SHA、index.html 25 script、ui/battle.js 同本地、health 200、下载页/APK 200 同 SHA）。
- **未验证/未开工**：真机应用内图字化目视/交互截图与读屏器；应用商店上架（内测 APK 分发）；无其他未开工项（L6 热更不涉及本版）。

## 42. v0.4.29 发布记录（2026-12-22：护法圈缓入与怪物碰撞圆统一 APK 上架）

- **需求**：用户「push，安装」→ 确认「代码push，apk安装到手机」；在工作区既有护法圈/怪圈表现改动基础上完成收尾、版本与发布。
- **内容**：`demo/js/data.js` 护法圈新增 `expandRate:.25`、移除全局 `eR/bossER`，`BATTLE_FOES[kind].r` + `XY.foeR(kind)` 统一怪物碰撞圆半径（普通 3.6 / elite 5.04 / boss 6.0）；`battle.js` 扩圈 `ringAddNow()` 按 smoothstep 缓入缓出（`rFrom/rT0/rDur/rUntil`），`foeR/foeLim/RING_EPS` 统一触圈与墙判定，`wasTouch + settle()` 替代 `pinned + wall()`（clamp 候选 → 按碰撞圆贴回 → 边界折回，墙优先不二次 clamp），成对分离改环度量圆碰圆（`lim=foeR(p)+foeR(q)`，重合按 `seq` 角度最小步）；`field.js` `drawFoeArc(c,u,p,t)` 血圈=碰撞圆（圆心 `gx/gy`、外沿 `rpx/lw`）、`ringLayer` 增 tick 圈闪与 `ghostRpx` 扩/缩圈残影、新增 `contactFx`（接触弧 + 火花 + 0.32s 涟漪）、`Field.info()` 增 `view/foeRings`、怪物落影按碰撞圆收缩；`field3d.js` 怪物模型锚点改读 `p.gx/p.gy`。
- **测试与基线**：`tools/ring-test.js` 半径引用由 `BALANCE.ring.eR` 改为 `XY.foeR('normal'/'scroll')`，甘露扩圈断言改验 0.25s 缓入后达 41.6，新增贴圈/分离/坡道到期/短画布/节拍/容量用例共 11 段；`tools/e2e/cases_battle.py` `battle_ring`/`battle_3d_smoke` 各增 3 条 `foeRings` 外切断言（全量 e2e 58/58、265 按钮、735 步、2325 断言）；`tools/battle-test.js` 第 1 卷均耗时下限 75→70（v0.4.29 发布时临时口径，新节奏 73.7s，上限不变；后由 S4 收口按 S0b 用户拍板 3-C1 定为 75→73，并落 4-C1 多 seed minHp 判定：seeds 15/23/42 中 ≥2 个 ≥0.10 且均值 ≥0.10；不改版本号/不重建 APK）；`tools/verify/baselines/difficulty.json` 重标定（weak:27:15 minHp 0.382→0.230）并追加 `LEDGER.md`；`wiki/Architecture.md`、`wiki/Frontend.md`、`wiki/Gameplay.md` 同步。
- **门禁**：`bash tools/verify.sh --full --profile ci` 24/24 PASS、207.16s、exit 0（run `20261222-095719-1663032`；areas difficulty 5/5、playability 13/13、time 4/4、3d 3/3、display 10/10、foundation 11/11；warnings 23；browser:buttons 58/58、265/265 按钮、未覆盖 0、735 步骤、2319 断言）。
- **版本与构建**：六处版本同步：`demo/js/data.js` `XY.VERSION='0.4.29'`、`app/package.json`、`app/package-lock.json`（根 + `packages[""]` 两处）、`app/android/app/build.gradle` versionCode 40→41 / versionName `0.4.29`（gitignored 不入库）、`deploy/apk/index.html`；`docs/privacy.html`「适用版本 0.1.6 及之后版本」覆盖 0.4.29 无需改。`CI=true npm run build:android </dev/null` 成功（内嵌 `verify:apk` PASS：run `20261222-100156-1680616`、browser:buttons 58/58 / 265/265 / 735 步 / 2319 断言、195.97s）；APK 11,542,801 B，SHA-256 `88a914de36ea84359a8ad2e89e2a942d8da65f578fc3590660bfe314318bb819`；aapt 确认 `xyz.makefuturable.xiyou` versionCode=41 / versionName=0.4.29 / sdkVersion 22 / targetSdkVersion 34；包内 `assets/public/js/data.js`=`0.4.29`、`battle.js` 含 `foeLim/ringAddNow`、`field.js` 含 `contactFx/foeRings`；复制 `dist/xiyou-0.4.29.apk`（不入库）。
- **下载页**：`deploy/apk/index.html` 更新为 v0.4.29 文案（护法圈缓入与碰撞圆统一，约 12 MB，4 条更新说明）并 `sudo install -m 644` 至 `/var/www/xiyou-dl/index.html`（3,278 B），上传 `/var/www/xiyou-dl/xiyou-0.4.29.apk`（11,542,801 B, SHA-256 与本地一致）；公网校验：`https://makefuturable.xyz/xiyou-dl/` 200（3,278 B，含 `v0.4.29` / `xiyou-0.4.29.apk`），`/xiyou-dl/xiyou-0.4.29.apk` HTTP 200 Content-Length 11,542,801。
- **真机**：Windows 主机 10.24.96.57 在 10:09 仍可连通并执行 adb（`adb devices` 显示 Redmi 9435294a device），随后 SSH/445/3389 均连接超时；APK 已就绪（`dist/xiyou-0.4.29.apk`），本轮未完成 `adb install -r`，待主机恢复后补装并 `dumpsys package` 确认 versionCode=41 / versionName=0.4.29。
- **CI 与自动部署**：commit `c36d012` push 后 CI run 50951825794 `test` 与 `publish` 全绿（test 02:13:12–02:16:33Z，publish 02:16:39–02:16:50Z），发布 Release `deploy-86-1-c36d012`（2026-12-22T02:12:48Z）；腾讯云 `xiyou-autodeploy.timer` 于 10:16:12 CST 开始拉取（GitHub 连接两次超时重试），10:21:18 CST 部署完成（备份 `release-20261222-102118`，`~/xiyou/autodeploy.state=deploy-86-1-c36d012`）；公网校验 `https://makefuturable.xyz/xiyou/version.json` → `{"version":"c36d012","built_at":"2026-12-22T02:16:44Z"}`、`/xiyou/js/data.js` `XY.VERSION='0.4.29'`、`/xiyou/js/battle.js` 含 `ringAddNow/foeLim`、`/xiyou/js/field.js` 含 `contactFx/foeRings`、`/xiyou/api/v1/health` 200、`/xiyou/` 200。
- **未验证/未开工**：真机安装与启动（Windows 主机不可达）；其余无。
- 后续测试收口（非版本发布，2026-12-22）：commit `9305180`（S4/S5：ring-test 11 段、battle-test 3-C1/4-C1、e2e 外切、difficulty 基线核验与文档同步，11 文件 +636/−43，不改版本号/不重建 APK）；CI run `50965691765` test/publish 全绿，Release `deploy-87-1-9305180`（资产 xiyou-release.tar.gz 6,899,663 B），公网 `version.json=9305180`（built_at 2026-12-22T03:48:38Z，自动部署已拉取）；S6 评审无 Blocker/Major。

## 43. v0.4.30 发布记录（2026-12-22：品牌徽章 · 元页交互 · 护法圈外廓避让 APK 上架并装机）

- **需求**：用户「部署到手机」→ AskUserQuestion 选定口径「正式发版 v0.4.30 再装机」（六处版本同步 + `BRAND_LOG` 新增 0.4.30 条目 + 下载页/公网 APK 上架 + 真机安装 + CI/文档回填）；承接已 push 的 `9cb8865`（首页 LOGO 与「关于 · 一路向西」页内面板）、`23edaae`（元页交互反馈与状态保持）、`3d1e0eb`（2D/3D 视觉外廓避让护法圈）三项仅 H5 发布内容。
- **内容**：`demo/js/data.js` `XY.VERSION='0.4.30'`、`demo/js/ui.js` `BRAND_LOG` 4 条（首条 `{ v: '0.4.30', log: '品牌徽章与元页改进' }`，`BRAND_LOG[0].v === XY.VERSION` 守卫）；页面能力沿用上述三项提交（首页 mast LOGO 徽章 + 关于页内面板、扫荡原地结果条/滚动折叠保持/一键领取空态禁用、2D/3D 视觉外廓避让 `foeViews` + 护法圈 0.25s 缓入）。
- **测试**：`bash tools/verify.sh --fast` 5/5 PASS（run `20261222-143407-2512714`、2.55s）；`node tools/brand-test.js` 42/42（159 断言，EXPECT_LOGS 4 条、B3/C11 4 条）；`tools/e2e/cases_brand.py` `panel["logs"]==4` + 4 条文案 needle；`bash tools/check-js.sh` OK。
- **glyph 门禁修复（CI #95 失败）**：`python3 tools/glyphs-build.py --check` 报「字符清单与源码提取不一致（期望 4140 字节 / 实际 4132 字节）…缺 2 多 0 缺:徽牌」（`BRAND_LOG[0]` 新文案「品牌徽章与元页改进」的「徽」「牌」未登记图字）→ 以 Noto Serif CJK Bold（`/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc`、`--index 2`）重建图字表并补 `tools/glyphs-chars.txt`（`[glyph-build] OK chars=993 digits=10 sym=5 field=4 raw=570955 gzip=203271`），`--check` OK、`node tools/glyph-test.js` 14/14（raw 570,955 B / Node gzip(level 9) 201,910 B）、`node tools/brand-test.js` 42/42（159 断言）、`bash tools/check-js.sh` OK，提交 `5ab2f81`。
- **版本与构建**：六处版本同步：`demo/js/data.js`、`app/package.json`、`app/package-lock.json`（根 + `packages[""]` 两处）、`app/android/app/build.gradle` versionCode 41→42 / versionName `0.4.30`（gitignored 不入库）、`deploy/apk/index.html`；`docs/privacy.html`「适用版本 0.1.6 及之后版本」覆盖 0.4.30 无需改。release 提交 `f4521a8`（9 文件：data.js / ui.js / package.json / package-lock.json / deploy/apk/index.html / tools/brand-test.js / tools/e2e/cases_brand.py / wiki/Frontend.md / wiki/Testing.md）；首包 `CI=true npm run build:android </dev/null` 成功，内嵌 `verify:apk`（`--full --profile apk --root app/www`）run `20261222-143455-2515499`：1/1 PASS、204.65s、exit 0、warnings 11、`git_head=f4521a8`，e2e 64/64 用例 / 269/269 按钮 / 0 未覆盖 / 789 步 / 2630 断言 / 203.1s（203109ms；`brand_about` 11 步 / 109 断言 / 3626ms、`brand_recovery_no_logo` 0 步 / 6 断言 / 405ms），首包 APK 11,572,364 B / SHA-256 `7050b621…e0895`；glyph 修复（`5ab2f81`）后重建 `CI=true npm run build:android </dev/null` 成功（日志 `.artifacts/build-android-0.4.30-fix.log`），内嵌 `verify:apk` run `20261222-145524-2566676`：1/1 PASS、220.22s、exit 0、warnings 11、`git_head=5ab2f81`，e2e 64/64 用例 / 269/269 按钮 / 0 未覆盖 / 789 步 / 2630 断言 / 219.1s（219077ms；`brand_about` 11 步 / 109 断言 / 3742ms、`brand_recovery_no_logo` 0 步 / 6 断言 / 416ms、`verify_visual_elements` 15 步 / 101 断言 / 5505ms，10 屏差异 profile/inn 各 1/329160、其余 0/329160）；**最终上架 APK 11,824,422 B，SHA-256 `c5b00c34776c4e2b2294ac14a0c142e326000e16df535077389a8049049f5ae7`**；aapt 确认 `xyz.makefuturable.xiyou` versionCode=42 / versionName=0.4.30；包内 `data.js`=0.4.30、`ui.js` 含 `mast-logo` / `brand-sheet` / `patchSweepCard`、`BRAND_LOG` 4 条、`field.js` 含 `foeViews`、`assets/brand/logo.webp` 存在、`glyphs.js` 570,955 B；复制 `dist/xiyou-0.4.30.apk`（不入库）。
- **下载页**：`deploy/apk/index.html` 更新为 v0.4.30 文案（品牌徽章 · 元页交互 · 护法圈视觉、约 12 MB、4 条更新说明）并 `sudo install -m 644` 至 `/var/www/xiyou-dl/index.html`（root:root 644），上传 `/var/www/xiyou-dl/xiyou-0.4.30.apk`（最终包 11,824,422 B、SHA-256 与本地一致 `c5b00c34…f5ae7`，替代首包 11,572,364 B）；公网校验：`https://makefuturable.xyz/xiyou-dl/` 200（3,328 B，含 `v0.4.30` / `xiyou-0.4.30.apk`），`/xiyou-dl/xiyou-0.4.30.apk` HTTP 200 Content-Length 11,824,422、下载 SHA-256 与本地/服务器一致 `c5b00c34776c4e2b2294ac14a0c142e326000e16df535077389a8049049f5ae7`。
- **真机**：首包 14:40:54 已装机并截屏确认首页渲染（`.artifacts/phone-v0430.png`）；glyph 修复重建包再次经 Windows 主机 10.24.96.57 设备 Redmi 9435294a `adb install -r C:\Users\zhaozhang\xiyou-0.4.30.apk` 返回 Success，`dumpsys package` 确认 versionCode=42 / versionName=0.4.30 / lastUpdateTime=2026-12-22 15:02:03；`am start -n xyz.makefuturable.xiyou/.MainActivity` 启动、`pidof` 进程存在（29284）；随后 `input keyevent KEYCODE_WAKEUP` 被 MIUI `INJECT_EVENTS` 拒绝（屏幕熄灭、截屏为黑屏 `.artifacts/phone-v0430-fix.png`），启动与进程状态以 `pidof` 为准。
- **CI 与自动部署**：CI run #95（head `7349ce7`，id 50993436386，5m 7s）`test` job 在「Unified verify (full, ci profile)」exit 1（`node:glyph` 报缺「徽」「牌」图字），`publish` 未执行；glyph 修复提交 `5ab2f81` 与文档提交 push 后回填 run #96 / Release / 自动部署证据。
- **未验证/未开工**：真机人工点击交互（MIUI 屏蔽 `input` 注入）；修复包真机首页截屏（屏幕熄灭且 `KEYCODE_WAKEUP` 被 `INJECT_EVENTS` 拒绝；首包已截屏确认同 UI，修复包仅 glyph 表新增 2 字）；应用商店上架；无其他未开工项。
