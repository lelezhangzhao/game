# 西游 · 八十一难 — App 壳（Capacitor）

把 `demo/` 的 H5 原样装进 Capacitor WebView，复用同一份代码与云端接口（`https://makefuturable.xyz/xiyou/api/v1`）。

## 结构

```
app/
├── package.json          # @capacitor/core|cli|android 6.x
├── capacitor.config.json # appId xyz.makefuturable.xiyou，webDir www
├── scripts/copy-web.js   # demo/ → app/www
├── scripts/gen-icons.py  # 生成朱砂印章图标（Pillow + Noto Serif CJK）
└── www/                  # 生成物（git 忽略）
```

## 命令

```bash
cd app
npm install                 # 首次
npm run add:android         # 生成 android/ 工程（仅首次，需要 Android SDK）
python3 scripts/gen-icons.py  # 覆盖默认图标（每次 add:android 后跑一次）
npm run sync:android        # 每次改完 demo/ 后同步 web 资源
npm run build:android       # Gradle 打 debug APK（需要 JDK 17 + SDK 34）
```

## 说明

- App 内 `location` 为 `https://localhost`，`apiBase()` 已识别并指向公网 `/xiyou/api/v1`；离线时自动退化为单机。
- 未安装 Android SDK 的机器只能完成 `sync-web` 与 `cap sync`，`assembleDebug` 需 SDK 环境。
- iOS 壳同理：`npx cap add ios`（需 macOS/Xcode）。
- 图标 / 启动图：`scripts/gen-icons.py` 生成五密度 `ic_launcher(.round/_foreground).png` 并把 adaptive 背景改为朱砂 `#A8322A`；`android/` 不入库，重建工程后重跑脚本即可。
- 版本号：`android/app/build.gradle` 的 `versionCode` / `versionName`（当前 7 / `0.1.6`），每次发版递增。
- `www/` 为生成物（已 gitignore），由 `npm run sync-web` 生成，禁止手改。
- **手机安装**：安装页 `https://makefuturable.xyz/xiyou-dl/`（仓库源文件 `deploy/apk/index.html`）。发布命令：`scp android/app/build/outputs/apk/debug/app-debug.apk tencent:/var/www/xiyou-dl/xiyou-<版本>.apk`（目录独立于 release，不会被清理；nginx location `^~ /xiyou-dl/` alias `/var/www/xiyou-dl/`）。
