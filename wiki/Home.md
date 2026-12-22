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
| 协作与岗位（非 Wiki 页面） | 仓库硬约束 `AGENTS.md`；功能分支工作流 `skills/feature-branch-workflow/SKILL.md`（所有 agent 强制：feature 临时分支开发→验证→merge master→删除临时分支）；串行多智能体流水线 `skills/ad-pipeline/SKILL.md`；11 张岗位角色卡 `.qoder/agents/`（见下） |

## 多智能体岗位分工

需求按串行流水线推进：**制作人方案 → 技术总监架构 → 客户端执行（按需串行插入专项岗位）→ 制作人验收**，主代理只当项目经理调度。岗位对标游戏公司分工，职责与归属文件写死在角色卡里，越界即阻塞回架构：

| 角色卡 | 岗位 | 归属 |
|---|---|---|
| `proposer` | 制作人 / 主策划 | 方案、验收标准、签发（只读） |
| `designer` | 系统 / 数值 / 关卡 / 文案策划 | 规则、公式、波次、文案口径（只读出文档） |
| `architect` | 技术总监 / 主程 | 架构、文件归属矩阵（只读） |
| `implementer` | 客户端程序（H5 主程） | `demo/js` 核心玩法逻辑 |
| `ui-agent` | UI 设计师 / 界面开发 | `demo/css`、`ui*.js`、图标皮肤、按钮 e2e 同步 |
| `ta-agent` | 技术美术 TA | `field.js`/`field3d.js`/`portraits.js`、性能与 3D→2D 降级 |
| `audio-agent` | 音频设计师 | `audio.js`/`music.js` 与音频测试 |
| `server-agent` | 服务端程序 | `server/**`（路由/模型/迁移/热更/pytest） |
| `qa-agent` | QA 测试工程师 | `tools/*-test.js`、`tools/e2e/**`（不改生产代码） |
| `ops-agent` | 运营发行 / Live Ops | 版本号、APK 上架、CI/部署核验、合规、发版记录 |
| `reviewer` | 独立评审（代码 / 安全） | 证据化评审与 Top5（只读） |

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
- 岗位卡（`.qoder/agents/*.md`）改动属文档类，不在 CI `paths` 过滤内；同步范围含本页岗位表与 `AGENTS.md`。
- Git 分支：`master` 为主分支，禁止直接开发/提交；每个 feature 从最新 `origin/master` 切独立临时分支（`feat/<slug>`，修复 `fix/<slug>`、文档/技能 `docs/<slug>`）开发，验证通过后 merge 回 `master` 并删除本地与远端临时分支，详见 `skills/feature-branch-workflow/SKILL.md`。
