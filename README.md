# 一路向西（西游 · 八十一难）

西游题材竖屏 H5 小游戏：自动技能战斗 + 3D 行军卷轴，同一份 `demo/` 代码同时运行于浏览器与 Capacitor Android App，云端提供账号、云存档与战力榜。

## 目录职责

| 路径 | 职责 |
|---|---|
| `strategy.md` | 唯一主文档：定位、玩法、数值与工程口径 |
| `xiyou-journey/` | 前期设计与 UI 提案（静态 HTML 原型、截图、部署计划） |
| `demo/` | H5 游戏源码（前端唯一真源） |
| `app/` | Capacitor 6 Android 壳；`www/` 与 `android/` 为生成物（已 gitignore） |
| `server/` | FastAPI 后端：账号、云存档、排行榜、公告、数值热更 |
| `deploy/` | 服务器初始化、发布、APK 安装页与数据库备份脚本 |
| `dist/` | 构建产物：APK、发布包 |
| `tools/` | 本地工具：冒烟测试、静态检查、全按钮真实点击 e2e（`tools/button-e2e.py` + `tools/e2e/`） |
| `docs/` | 合规与运营文档：隐私政策、上架清单、路线图、性能基线、全按钮 e2e 测试方案（`button-e2e.md`） |
| `wiki/` | 项目 Wiki：架构、前端/后端/部署/测试文档与评审纪要（`wiki/Home.md` 为入口） |

## 快速开始

### Web 预览

```bash
python3 -m http.server 8788
# 打开 http://localhost:8788/demo/index.html
```

### App 构建（需 JDK 17 + Android SDK）

```bash
cd app && npm run build:android   # 构建后自动对 app/www 跑全量按钮点击 e2e
```

### 后端本地

```bash
cd server
cp .env.example .env        # 填写数据库 DSN 与 JWT_SECRET
.venv/bin/python -m uvicorn app.main:app --reload --port 8010
```

### 测试

```bash
bash tools/check-js.sh
node tools/auto-chain-test.js && node tools/battle-test.js && node tools/support-test.js
bash tools/smoke.sh
cd server && .venv/bin/python -m pytest -q
python3 tools/button-e2e.py     # 全量逐按钮真实点击 + 覆盖门禁（方案见 docs/button-e2e.md）
```

每次构建（Web / APK）后必须跑 `python3 tools/button-e2e.py`：38 个用例逐一点击全部可见按钮并校验业务状态，未覆盖按钮会让门禁失败（退出码 3），`--root app/www` 可校验 APK 同步后的 Web 包。

## 发布流程

- **CI/CD**：push 到 `master` 触发 GitHub Actions `ci-cd`：上述检查（含全按钮 e2e）全部通过后打包并发布 `deploy-*` Release 产物；腾讯云服务器 `xiyou-autodeploy.timer` 每分钟拉取新产物并执行 `deploy/release.sh` 自动部署（健康检查失败自动回滚），详见 `deploy/README.md`。
- **APK**：手动构建，产物放 `dist/xiyou-<版本>.apk`，并更新 `deploy/apk/index.html` 的下载链接与大小。

## 文档权威顺序

1. `strategy.md` 第二章（口径与数值的唯一依据）
2. `xiyou-journey/` 下的 HTML 原型与提案
3. `docs/`（合规、上架、路线图、性能等执行文档）
