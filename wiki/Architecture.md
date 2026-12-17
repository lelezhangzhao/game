# 架构总览

## 目录职责

| 路径 | 职责 |
|---|---|
| `strategy.md` | 唯一主文档：定位、玩法、数值与工程口径 |
| `xiyou-journey/` | 前期设计与 UI 提案（静态 HTML 原型、截图、部署计划） |
| `demo/` | H5 游戏源码（前端唯一真源，零构建原生 JS） |
| `app/` | Capacitor 6 Android 壳；`www/` 为生成物（gitignore），`android/` 大部分为生成物（见"已知问题"） |
| `server/` | FastAPI 后端：账号、云存档、排行榜、公告、数值热更 |
| `deploy/` | 服务器初始化、发布、APK 安装页、数据库备份、nginx/systemd 配置 |
| `dist/` | 本地构建产物：APK、发布包（gitignore） |
| `tools/` | 本地与 CI 回归：12 套 node 测试、静态检查、headless 冒烟 |
| `docs/` | 合规与运营：隐私政策、上架清单、路线图、性能基线 |
| `wiki/` | 本 Wiki |

## 技术栈与运行形态

| 层 | 技术 |
|---|---|
| 前端 | 原生 JS（`window.XY` 命名空间）+ Canvas 2D / PIXI WebGL（可回退 2D）+ WebAudio 程序化音效 + 内联 SVG 头像 |
| Android | Capacitor 6 + Gradle（minSdk 22），通过 `XY.Native` 桥接返回键 / 前后台 / 常亮 |
| 后端 | FastAPI 0.115 + SQLAlchemy 2.0 + PyMySQL + Alembic 1.14 + PyJWT(HS256) + bcrypt |
| 数据库 | MySQL 8（`utf8mb4_unicode_ci`），4 张表 `users / saves / notices / scores` |
| 部署 | GitHub Actions 构建 → GitHub Release → 服务器 systemd timer 每分钟拉取 → `release.sh` + 健康检查回滚；Nginx 反代 + 静态直出 |

## 运行时拓扑

```
浏览器 / Capacitor WebView
   │  demo/index.html → XY.* 模块
   │  ├─ localStorage（xy_demo_v2:guest / :user:<name>，含 :bak、:conflict）
   │  └─ fetch https://makefuturable.xyz/xiyou/api/v1/*
   ▼
Nginx（makefuturable.xyz）
   ├─ /xiyou/       → /var/www/xiyou（静态）
   └─ /xiyou/api/   → 127.0.0.1:8010（Uvicorn 单 worker，systemd --user）
                         └─ MySQL 8（xiyou_app 账号，仅 DML）
```

## 关键设计决策

1. **前端零构建**：单 HTML 顺序加载 18 个脚本，统一挂 `window.XY`，便于 Web 与 WebView 同源复用；代价是全局状态耦合，依赖靠加载顺序保证。
2. **本地存档为权威，云端做同步与冲突备份**：`revision` 乐观锁 CAS（PUT 带 revision，409 返回当前档由前端让玩家选择），本地保留 `:bak` 滚动备份与 `:conflict` 双份备份。
3. **数值热更新**：后端 `static/manifest.json` + 白名单字段，前端 `balance.js` 缓存后下次启动生效。
4. **战斗检查点**：每段开局把 `{hp, cd[5], uses, earned, formation, stats}` 写入 `s.run.point` 并落盘，重进从该段续战且不重复发奖。
5. **发布采用 Pull 模式**：CI 只发 Release 产物，服务器主动拉取并自检，无需仓库 Secrets 与 SSH 入站。

## 已知架构级问题（详见评审纪要）

- `app/android/` 半追踪：2 个定制文件入库而其余生成物忽略，干净克隆无法按文档重建 APK。
- 存档无顶层 schema 版本号，且 `Object.assign` 直接摄入外部 JSON，脏字段可致启动崩溃。
- 每个智能体只读评审，无任何 CI 覆盖真实 MySQL 方言与前端渲染层转义检查。
