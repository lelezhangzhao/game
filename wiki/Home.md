# 一路向西（西游 · 八十一难）Wiki

西游题材竖屏 H5 小游戏：自动技能战斗 + 3D 行军卷轴，同一份 `demo/` 代码同时运行于浏览器与 Capacitor Android App，云端提供账号、云存档与战力榜。

> 当前版本基线：`d53358f`（v0.4.10，2026-12）。文档权威顺序：`strategy.md` 第二章 > `xiyou-journey/` 原型 > `docs/` > 本 Wiki。

## 页面导航

| 页面 | 内容 |
|---|---|
| [架构总览](Architecture) | 目录职责、技术栈、运行形态、模块分层与数据流 |
| [前端代码地图](Frontend) | `demo/` 17 个 JS 模块职责、加载顺序、依赖图、渲染与资源管理 |
| [玩法与数值](Gameplay) | 战斗、五槽冷却、四阵型、等级/装备/强化、寻宝、时装、副本、留存、存档 |
| [后端服务](Backend) | 接口清单、数据模型、鉴权、限流、迁移、安全基线 |
| [部署与运维](Deployment) | CI/CD 发布链路、自动部署、APK 分发、Nginx、备份 |
| [测试与质量门禁](Testing) | tools/ 回归集、pytest、smoke、CI 门禁与缺口 |
| [三 Agent 评审纪要（2026-12）](Review-2026-12) | 前端 / 后端 / 交付链路三份评审汇总、P0–P3 问题与修复优先级 |

## 快速开始

```bash
# Web 预览
python3 -m http.server 8788   # http://localhost:8788/demo/index.html

# 后端本地
cd server && cp .env.example .env
.venv/bin/python -m uvicorn app.main:app --reload --port 8010

# 验证
bash tools/check-js.sh
node tools/auto-chain-test.js && node tools/battle-test.js && node tools/support-test.js
bash tools/smoke.sh
cd server && .venv/bin/python -m pytest -q
```

## 维护约定

- 本 Wiki 为 `wiki/` 目录下的 Markdown，随仓库提交；改动代码后同步更新对应页面。
- 每轮较大版本或评审后，在 `Review-YYYY-MM.md` 追加纪要，已修复项在对应条目标注日期与提交。
