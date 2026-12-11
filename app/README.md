# 西游 · 八十一难 — App 壳（Capacitor）

把 `demo/` 的 H5 原样装进 Capacitor WebView，复用同一份代码与云端接口（`https://makefuturable.xyz/xiyou/api/v1`）。

## 结构

```
app/
├── package.json          # @capacitor/core|cli|android 6.x
├── capacitor.config.json # appId xyz.makefuturable.xiyou，webDir www
├── scripts/copy-web.js   # demo/ → app/www
└── www/                  # 生成物（git 忽略）
```

## 命令

```bash
cd app
npm install                 # 首次
npm run add:android         # 生成 android/ 工程（仅首次，需要 Android Studio/SDK）
npm run sync:android        # 每次改完 demo/ 后同步 web 资源
npm run build:android       # Gradle 打 debug APK（需要 Android SDK + JDK 17）
```

## 说明

- App 内 `location` 为 `https://localhost`，`apiBase()` 已识别并指向公网 `/xiyou/api/v1`；离线时自动退化为单机。
- 未安装 Android SDK 的机器只能完成 `sync-web` 与 `cap sync`，`assembleDebug` 需 SDK 环境。
- iOS 壳同理：`npx cap add ios`（需 macOS/Xcode）。
- 图标 / 启动图后续用 `@capacitor/assets` 从一张 1024 源图生成；数值与进度均在 web 层，无需随壳发版。
