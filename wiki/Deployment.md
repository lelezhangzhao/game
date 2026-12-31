# 部署与运维

## CI/CD 发布链路（Pull 模式）

> 分支规则：`master` 是主分支；开发在独立 feature 临时分支（`feat/<slug>`，见 `skills/feature-branch-workflow/SKILL.md`）进行，临时分支 push 不触发本流水线（`deploy.yml` 仅监听 `push: branches: [master]`），验证通过后 merge 到 `master` 再触发 CI → Release → 自动部署，随后删除临时分支。

```
push master / workflow_dispatch
  └─ GitHub Actions ci-cd（.github/workflows/deploy.yml）
       ├─ job test：pip install → check-js.sh → 12 套 node 回归 → pytest → tools/smoke.sh
       └─ job publish（needs: test, master）
            ├─ bash deploy/pack.sh → dist/xiyou-release.tar.gz
            │    ├─ server/（排除 .env / __pycache__ / .pyc / .venv / tests）
            │    ├─ web/（demo/ 排除 screenshots；叠加 docs/privacy.html；写 version.json）
            │    └─ deploy/（脚本 / units / nginx conf / apk 安装页）
            └─ 用 GITHUB_TOKEN 建 Release（tag deploy-<run>-<attempt>-<sha7>）并上传资产
  ▼
服务器 systemd --user：xiyou-autodeploy.timer（每 60s）
  └─ autodeploy.sh
       1. flock -n 防并发；curl releases.atom（--resolve 硬编码 IP，回落 DNS）
       2. 与 STATE 比对，取最新 deploy-* tag；已失败 tag 不重试
       3. 断点续传下载 tarball（最多 900s）→ tar -tzf 校验 → 移入 releases/
       4. bash deploy/release.sh <pkg>
            · tar 备份 server/、deploy/、/var/www/xiyou
            · 解压覆盖 server/ web/ deploy/，同步 web → /var/www/xiyou
            · source server/.env → pip install → alembic upgrade head
            · systemctl --user restart xiyou-api
            · 20×1s curl /api/v1/health；失败回滚备份并重启
       5. 写 autodeploy.state / autodeploy.failed
```

## 运行态与 Nginx

- `/xiyou/` → `/var/www/xiyou`（`try_files` SPA 回退，no-cache）。
- `/xiyou/api/` → `http://127.0.0.1:8010/api/`（`client_max_body_size 2m`，边缘限流复用 `stock_website` zone）。
- `/xiyou-dl/` → `/var/www/xiyou-dl/`（APK 与安装页，独立于 release 清理）。

## APK 手动构建链路

```
app/（JDK 17 + Android SDK）
  npm run sync-web / build:android
    ├─ scripts/copy-web.js：demo/ → app/www（清空重建）
    ├─ npx cap sync android
    └─ ./gradlew assembleDebug → app/android/.../app-debug.apk
  → dist/xiyou-<版本>.apk → 手机未连到 Windows 电脑时必须 scp 到腾讯服务器 /var/www/xiyou-dl/ 并核验 SHA-256 与公网 200（设备已连接时同时 adb install -r 真机核验）
  → deploy/apk/index.html 人工同步到 /var/www/xiyou-dl/index.html
```

**APK 交付兜底（所有 agent 强制）**：手机未连到 Windows 电脑（`adb devices -l` 无在线设备）时，必须上传 APK 到腾讯服务器并核验公网下载，命令与汇报要求见 `.trae/skills/push-after-changes/SKILL.md` 第 6 条；不得因设备未连接跳过交付，真机安装如实标注「未验证（设备未连接）」。

首次：`npm install` → `npm run add:android` → `python3 scripts/gen-icons.py`。

## 数据库备份

- `deploy/backup-db.sh` 独立 cron（每日 03:17），通过 `MYSQL_PWD` 导出到 `backups/db/xiyou-YYYYmmdd-HHMMSS.sql.gz`，保留 7 天。

## 运维基线（已做）

- 脚本普遍 `set -euo pipefail`、路径加引号、无外部输入命令注入。
- `flock` 防并发；状态文件防同 tag 循环重试；凭据由 `openssl rand` 生成并 0600；Actions 无仓库 Secrets。
- DB 账号最小权限；`server_setup.sh` 修改 `stock-website.conf` 前备份并 `nginx -t` 校验失败恢复。

## 发布链路主要风险（评审结论）

| 级别 | 问题 | 位置 |
|---|---|---|
| P0 | `app/android/` 半追踪：2 个定制文件入库其余忽略，`cap add android` 因目录存在失败，`rm -rf` 会丢自定义原生代码；干净克隆无法重建 APK | `app/.gitignore`、`app/android/app/src/main/*` |
| P1 | `release.sh` 仅健康检查失败才回滚；解压/pip/alembic/复制中途失败直接退出无回滚；迁移前无 DB 快照；回滚不清理新版本独有 web 文件 | `deploy/release.sh#L12-L48` |
| P1 | 对外分发 `assembleDebug` 包（debuggable、debug 签名），无 release signingConfig；切签名后老用户须卸载重装丢本地存档 | `app/package.json`、`app/android/app/build.gradle`、`deploy/apk/index.html` |
| P1 | workflow 顶层 `permissions: contents: write` 也授权给了 `test` job | `.github/workflows/deploy.yml#L15-L16` |
| P2 | `release.sh` 未 `umask 077`，备份 tar 含 `server/.env` 且 644；发布备份与 `autodeploy.log` 无保留策略 | `deploy/release.sh#L9-L15`、`deploy/autodeploy.sh#L13` |
| P2 | `server_setup.sh` 未 `mkdir -p ~/.config/systemd/user`、未装 autodeploy 单元、未 `loginctl enable-linger`、未建 `/var/www/xiyou-dl` | `deploy/server_setup.sh#L63-L67`、`deploy/README.md` |
| P2 | Release 资产无 SHA-256 校验；Release/tag 无清理，上传失败留空 Release | `deploy/autodeploy.sh#L73-L78`、`deploy.yml` |
| P2 | DB 备份单机单点，无异地副本与恢复演练；cron 日志目录首次运行前不存在 | `deploy/backup-db.sh` |
| P2 | APK 链路不可追溯：`dist/` 仅到 0.4.9 而安装页已指 0.4.10，无 SHA-256，人工 scp/`sudo install` 口径矛盾 | `deploy/apk/index.html`、`app/README.md` |
| P3 | 多处文档过时/矛盾（版本号 7/0.1.6、隐私政策"待部署"、旧 scp+SSH secrets 流程、deploy-plan 旧品牌与 minSdk） | `app/README.md`、`docs/store-checklist.md`、`strategy.md`、`xiyou-journey/deploy-plan.md` |
| P3 | `.editorconfig` 全局 2 空格与 Python 4 空格冲突；`copy-web.js` 把 `screenshots/` 打进 APK；`allowBackup="true"`；Actions 未固定 SHA；硬编码 GitHub IP | `.editorconfig`、`app/scripts/copy-web.js`、`AndroidManifest.xml`、`deploy.yml` |

## 文档一致性待办

- 版本号收口为 `demo/js/data.js` 的 `XY.VERSION` 单一来源，CI 校验 `app/package.json`、`build.gradle`、`deploy/apk/index.html`、`privacy.html` 一致。
- 统一发布链路描述为 Release 拉取，删除 `strategy.md` / `deploy-plan.md` 中的"待配 secrets / scp"旧文。
- `docs/roadmap.md` L3/L4 等已上线项（九槽装备、强化符、抽卡、日常/周常）应勾选并拆分未完成项。
