# AGENTS.md — 西游·八十一难（game）仓库协作硬约束

本文件对在本仓库工作的所有 agent（主代理、子代理、自动化脚本、并行会话）生效，优先级高于个人习惯与历史记忆。

## 必读

1. 动手前先读 [`strategy.md`](strategy.md) 第二章「已定口径」与与任务相关的 `wiki/*.md`；界面/交互改动另读 [`docs/button-e2e.md`](docs/button-e2e.md)。
2. 架构与目录职责见 [`wiki/Architecture.md`](wiki/Architecture.md)，测试与门禁见 [`wiki/Testing.md`](wiki/Testing.md) 与 [`docs/verification.md`](docs/verification.md)（统一验证系统：26 项矩阵 / 模式 / 五领域 / 基线 / hooks），发布与服务器见 [`xiyou-journey/deploy-plan.md`](xiyou-journey/deploy-plan.md)。

## 硬约束（违反 = 任务未完成，不得提交）

1. **文档同步**：同一提交内更新受影响的 `wiki/*.md`；涉及发版/上线时同步 `strategy.md`「当前状态」段与 `xiyou-journey/deploy-plan.md` 对应小节。文档口径冲突以 `strategy.md` 第二章为准。
2. **每次构建后逐按钮真实点击**：Web 发版或 APK 打包完成后必须全量跑 `python3 tools/button-e2e.py`（按钮发现=点击覆盖门禁，退出码 3 即失败；用例与按钮基线见 `docs/button-e2e.md`，`browser:buttons` 现含 72 用例 / 283 按钮 / 0 未覆盖）；任何可见按钮/页面/状态改动必须同步 `tools/e2e/` 的 `fixtures.py` 与 `cases_*.py`；新增同页分段 / 页内面板 / 抽屉浮层按钮必须同步 e2e 用例（含 `do:seg:` 点击覆盖与 `XY.UI.navInfo()` 层级断言），不允许只做静态检查或只测部分按钮。APK 构建内置 `npm run verify:apk`（= `python3 ../tools/verify.py --full --profile apk --root www`，统一入口包装全量浏览器套件；原 `verify:buttons` 保留可单独复跑），未通过不得发布。
3. **每次修改跑统一验证门禁**：每次修改后跑 `bash tools/verify.sh`（默认 `--changed`，按改动路径选受影响项；涉及 `demo/**` 必含全量按钮 e2e 与四套领域 node，未知/受保护路径强制 full）；提交前 `bash tools/verify.sh --fast`（≤60s：语法 + difficulty/time/playability/field3d 四套领域 node + selfcheck）；发版/全量/推送前 `bash tools/verify.sh --full`（26 项：syntax + 22 套 node + pytest 19 + smoke + browser:buttons）；后端改动保留 `cd server && python -m pytest -q`（当前 19 passed）；22 套 node 清单见 `wiki/Testing.md`、`docs/verification.md` 与 `tools/verify/matrix.json`（旧 `bash tools/check-js.sh` / `bash tools/smoke.sh` 已纳入矩阵，不再单独作为主入口）；UI/构建改动须确保 `browser:buttons` 通过（`python3 tools/button-e2e.py`，见硬约束 2）。本地钩子安装：`git config core.hooksPath .githooks`（pre-commit 跑 `--fast`，pre-push 跑 `python3 tools/verify.py --pre-push-check`，要求 `.artifacts/verify/latest.json` 指向的报告 verdict=PASS、git_head==HEAD、dirty==false、mode∈{changed,full}）；推荐流程：改完 → `--fast` → 提交 → `--changed`（涉及 `demo/**` 或发版前 `--full`）→ 推送。
4. **功能分支开发 + 提交即推送**：`master` 是主分支，**禁止直接在 `master` 开发或提交**；每个 feature（功能/修复/文档/技能/发版）必须从最新 `origin/master` 切独立临时分支（`feat/<slug>`，修复 `fix/<slug>`、文档/技能 `docs/<slug>`；见硬约束 11 与 `skills/feature-branch-workflow/SKILL.md`）。在临时分支上按 Conventional Commits 提交并 push（`git add` 只列显式路径，禁止 `git add -A`；禁止 force push、禁止 `--no-verify`；不得裹挟并行会话改动）；验证通过后合并回 `master` 并 push（merge 产生新 merge commit 时须在干净树重跑 `bash tools/verify.sh --changed|--full`，使 `.artifacts/verify/latest.json` 的 `git_head==HEAD` 且 `dirty==false`，否则 pre-push 拒绝），随后删除本地与远端临时分支。推送 `origin/master` 后核验该提交的 GitHub Actions `ci-cd` run：全绿才发布 Release 并触发服务器定时拉取自动部署；失败/取消先修复重推。feature 临时分支 push 不触发 CI/部署；改动不在 workflow `paths` 过滤内时如实标注「不触发 CI / 不涉及部署」。
5. **存档兼容**：`demo/js/state.js` 存档结构变更必须向后兼容旧档并提供幂等迁移，补对应回归断言（如 `tools/bag-ui-test.js`、`tools/meta-test.js`、`tools/skill-test.js`）。
6. **版本同步**：发版时版本号需跨 `demo/js/data.js`（`XY.VERSION`）、`app/package.json`、`app/android/app/build.gradle`（versionCode/versionName）、`deploy/apk/index.html`、`docs/privacy.html` 一致；APK 构建 `CI=true npm run build:android`，产物与下载页/服务器上传按 `deploy-plan.md` 执行并回填证据。
7. **服务器只运行**：不在生产跑测试、不留临时脚本；发布只走 Release 拉取、`release.sh` 与健康检查回滚。
8. **密钥红线**：`server/.env`、token、私钥、服务器凭据、真实账号密码永不入库，也不写进 wiki/日志/对话（`server/.env.example` 仅示例）。
9. **并行会话隔离**：工作区可能混有未提交/未跟踪内容（`.qoder/repowiki`、`.tmp-check/`、`.artifacts/`、`dist/` 等运行产物不入库），只按显式路径提交自己的部分，不触碰或回退他人改动。
10. **页面层级：最多跳一次**：主页面 = 底部五页签（西行 / 客栈 / 历练 / 万象 / 我的）；浏览路径最多允许「主页面 → 子页面」1 次整页跳转（页签互切属主页面层，不计跳数）；禁止「子页面 → 子页面」（第 2 次整页跳转）及更深层级；多级内容一律改为同一主页面内显示（同页分段 / 页内面板 / 抽屉浮层），不更换页面壳、不丢失底栏；子页面只能返回主页面或打开页内面板；对局（战斗）为全屏场景，仅允许从主页面或其分段 1 次进入，局内不得再打开其他页面；返回键 `XY.Native.onBack` 顺序为「抽屉/浮层 → 子页面 → 分段 → 主页面根（再次返回退出）」。任何新增页面/入口/按钮必须遵守本规则，并同步 `tools/nav-test.js`、`tools/e2e/` 与 [`wiki/Frontend.md`](wiki/Frontend.md)「页面层级（最多跳一次）」。
11. **功能分支工作流（所有 agent 强制执行）**：`master` 是主分支，只接受已验证临时分支的合并；任何产生提交的改动都必须：从最新 `origin/master` 切独立临时分支（`feat/<slug>` / `fix/<slug>` / `docs/<slug>`）→ 只在临时分支提交推送（不触发 CI/部署）→ 在干净树跑统一验证通过（`verdict=PASS`、`git_head==HEAD`、`dirty==false`）→ merge 回 `master`（`--ff-only` 优先；`--no-ff` 产生的 merge commit 须重跑门禁）并 push `origin/master` → 删除本地与远端临时分支并确认无残留。主代理、子代理、`.qoder/agents/` 各岗位、并行会话一律强制；只读岗位（proposer/architect/designer/reviewer）不创建分支、不改文件；工作区有并行未提交/已暂存改动时用独立 `git worktree`（`.tmp-check/wt-<slug>`）隔离开发、验证与合并，严禁把他人改动卷进分支或 merge commit。完整命令与检查清单见 [`skills/feature-branch-workflow/SKILL.md`](skills/feature-branch-workflow/SKILL.md)。
12. **自主执行、不复询确认（所有 agent 强制执行）**：用户下发命令后，直接按 skills、ad-pipeline 与岗位角色卡要求执行到收尾（方案 → 架构 → 实现 → 测试 → 提交/推送/合并/清理 → 回复），方案或实现存在分叉时直接采用产物中标明的推荐方案并记录理由，不因「需要用户确认」停下，也不在结尾要求用户确认；drawio/效果图改完即按推荐方案直接落地产出或提交。仅当用户明确说「先看方案 / 先别动手」或遇真实阻塞（密钥、权限、破坏性操作、门禁或推送无法通过）才停下上报。主代理、子代理、`.qoder/agents/` 各岗位、并行会话一律强制。

## 多智能体岗位分工（对应游戏公司岗位）

串行流水线见 [`skills/ad-pipeline/SKILL.md`](skills/ad-pipeline/SKILL.md)，角色规格见 `.qoder/agents/`；主代理只当**项目经理（PM）**调度与写状态，不改生产代码。每个岗位只在架构给出的「文件归属矩阵」范围内改动，越界即返回 `BLOCKED`：

| 角色卡 | 岗位 | 归属范围 |
|---|---|---|
| `proposer` | 制作人 / 主策划 | 立项方案、`AC-1…`、验收签发（只读） |
| `designer` | 系统 / 数值 / 关卡 / 文案策划 | 规则、公式与常量表、波次、文案口径（只读，出设计文档） |
| `architect` | 技术总监 / 主程 | 架构、归属矩阵、AC 映射、插入岗位（只读） |
| `implementer` | 客户端程序（H5 主程） | `demo/js` 核心逻辑（战斗/成长/存档/玩法系统） |
| `ui-agent` | UI 设计师 / 界面开发 | `demo/css`、`ui*.js`、`bag.js` 界面层、图标与皮肤展示、同页分段/抽屉样式、按钮 e2e 同步 |
| `ta-agent` | 技术美术 TA | `field.js`/`field3d.js`/`portraits.js` 渲染与特效、3D 低模、性能与 3D→2D 降级 |
| `audio-agent` | 音频设计师 | `audio.js`/`music.js` 与音频专项测试 |
| `server-agent` | 服务端程序 | `server/**`（路由/模型/迁移/热更配置/pytest） |
| `qa-agent` | QA 测试工程师 | `tools/*-test.js`、`tools/e2e/**`、`tools/nav-test.js`（页面层级守卫）、`docs/button-e2e.md`（不改生产代码） |
| `ops-agent` | 运营发行 / Live Ops | 版本号五处同步、APK 构建上架、CI/Release/部署核验、隐私与商店合规、发版记录 |
| `reviewer` | 独立评审（代码 / 安全） | 证据化评审与 Top5、页面层级与隐蔽第 2 跳抽查（只读） |

## 收尾 Definition of Done（强制）

每个逻辑改动完成后、回复用户之前：

1. 更新受影响的 `wiki/*.md` / `strategy.md`「当前状态」/ `xiyou-journey/deploy-plan.md`（如涉及）。
2. 跑统一门禁并留存证据（命令 + 退出码 + 用例/断言计数 + `.artifacts/verify/latest.json` 指向的 `report.json` 路径；按需附五领域聚合与 `browser:buttons` 覆盖证据）。
3. 显式路径提交并 push，核验 `origin/master` 与本地 HEAD 一致；涉及线上时核验 CI run、Release/部署与公网产物；涉及 APK 时核验 versionCode/versionName 与真机安装；**手机未连到 Windows 电脑时（所有 agent 强制执行）**，必须把生成的 APK 上传到腾讯服务器 `/var/www/xiyou-dl/xiyou-<XY.VERSION>.apk`，核验服务器 SHA-256 与本地一致且公网 `https://makefuturable.xyz/xiyou-dl/xiyou-<XY.VERSION>.apk` 返回 200，并在回复中汇报上传文件名、路径与核验结果；真机安装如实标注「未验证（设备未连接）」。
4. 回复用户必须附证据：分支（临时分支名 + 合并到 `master` 的提交 + 临时分支已删除确认）、短提交号、push 结果、门禁退出码、CI run 结论、线上/APK 状态与未验证项；涉及 APK 且手机未连到 Windows 时，附腾讯服务器上传文件名、SHA-256 比对与公网 200 核验结果。

门禁或推送失败时必须修复或明确上报阻塞，不得以「改动仍在工作区未提交」结束任务。

## 快速导航

- 主文档与已定口径：`strategy.md`
- 架构与运行时：`wiki/Architecture.md` · 前端：`wiki/Frontend.md`（含「页面层级（最多跳一次）」）· 玩法：`wiki/Gameplay.md` · 后端：`wiki/Backend.md`
- 测试与门禁：`wiki/Testing.md` · 统一验证系统：`docs/verification.md` · 全按钮 e2e：`docs/button-e2e.md`
- 部署与发版：`wiki/Deployment.md` · `xiyou-journey/deploy-plan.md`
- 源码：`demo/`（H5 前端真源）· `server/`（FastAPI）· `app/`（Capacitor Android 壳）· `tools/`（回归测试）· `deploy/`
- 串行多智能体流水线：`skills/ad-pipeline/SKILL.md` · 岗位角色卡：`.qoder/agents/` · 分支工作流（所有 agent 强制）：`skills/feature-branch-workflow/SKILL.md` · 推送约定：`.trae/skills/push-after-changes/SKILL.md`
