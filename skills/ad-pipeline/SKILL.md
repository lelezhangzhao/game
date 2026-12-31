---
name: ad-pipeline
description: 串行多智能体需求流水线：需求 → 制作人方案(proposer) → 技术总监架构(architect) → 客户端执行(implementer) → 按需插入专项岗位(策划/UI/TA/音频/服务端/QA/运营) → 制作人验收(proposer 二次派发)。当用户提出新功能、行为改动或跨模块需求时使用；用户说"走流水线""先出方案""让 agent 串行做"时强制使用。默认按推荐方案直接执行到收尾，不因「需要用户确认」停下、不在结尾要求用户确认（所有 agent 强制）。
---

# ad-pipeline — 串行多智能体需求流水线（游戏岗位版）

把一次需求变成**有状态的串行流水线**：主代理只做调度和写状态（承担**项目经理 PM** 职责），不直接改生产代码；每个阶段由对应游戏岗位的子代理完成，阶段之间用 `results/pipeline/<run-id>/` 下的事实文件交接；最后再次派发 `proposer` 做验收，失败生成返工单退回对应岗位，最多 2 轮。

角色规格在 `.qoder/agents/`。

## 岗位与职责映射

**常驻流水线**

| 角色卡 | 游戏公司岗位 | 职责 | 权限 |
|---|---|---|---|
| `proposer` | 制作人 / 主策划 | 立项方案、范围与非目标、验收标准 `AC-1…`、最终验收签发 | 只读 |
| `architect` | 技术总监 / 主程 | 方案 → 可执行架构、岗位与文件归属矩阵、AC 映射、插入岗位声明 | 只读 |
| `implementer` | 客户端程序（H5 主程） | 核心玩法代码（战斗/成长/存档/玩法系统）、门禁、显式路径提交推送 | 可写 |

**按需插入的专项岗位**（由架构声明顺序，串行执行，各出 `03-<role>-notes.md`）

| 角色卡 | 游戏公司岗位 | 负责范围 | 权限 |
|---|---|---|---|
| `designer` | 系统 / 数值 / 关卡 / 文案策划 | 系统规则与循环、数值公式与平衡、81 难关卡与波次、文案口径（只出设计文档与断言） | 只读 |
| `ui-agent` | UI 设计师 / 界面开发 | `demo/css`、`ui*.js`、`bag.js` 界面层、水墨 token、图标与皮肤展示、按钮 e2e 同步 | 可写 |
| `ta-agent` | 技术美术 TA | `field.js` / `field3d.js` 渲染层、3D 低模与动画、特效、性能基线与 3D→2D 降级 | 可写 |
| `audio-agent` | 音频设计师 | `audio.js` / `music.js` 程序化音效与音乐、duck/挂起恢复/静音降级、音频测试 | 可写 |
| `server-agent` | 服务端程序 | `server/` FastAPI、云存档 CAS、鉴权、热更配置与 Alembic、pytest | 可写 |
| `qa-agent` | QA 测试工程师 | 测试矩阵与用例、`tools/e2e/` 夹具与用例、全按钮 e2e 门禁、验证矩阵/五领域测试/基线、缺陷单 | 可写测试 |
| `ops-agent` | 运营发行 / Live Ops | 五处版本号一致、APK 构建与上架、CI/Release/自动部署核验、CI 单步 verify 门禁、`.githooks`、`verify:apk`、隐私与商店合规、发版记录 | 可写发布 |
| `reviewer` | 独立评审（代码 / 安全） | 证据化的正确性/一致性/健壮性/安全评审与 Top5 | 只读 |

主代理（PM）不做岗位专业判断：方案与架构来自对应角色卡，越界改动由架构归属矩阵裁决。

## 适用分级

- **L 全流程**：功能/行为改动、跨模块、数值/存档/接口/部署变更、界面变更。走 方案→架构→执行（含声明的专项）→验收。
- **S 精简**：局部低风险改动。走 方案简版→执行→验收（跳过独立架构文件或合并到方案）。
- **XS 直接做**：错别字、单行修正、纯查询、格式化。不触发流水线，但仍遵守 `AGENTS.md`。

主代理在开始前判断级别并写入 `00-requirement.md` 与 `state.json`；用户明确说"走流水线/先出方案"时至少为 L。**默认按推荐方案直接执行到收尾，方案阶段后不停下等确认**（仅用户明确说"先看方案 / 先别动手"时才停在 `awaiting_user`）。级别存疑时按更高级别处理。

## 目录与状态

产物目录 `results/pipeline/<run-id>/`（`results/` 已被 `.gitignore` 忽略，运行产物不入库）。`<run-id>` 形如 `20261218-1430-<slug>`。

```
00-requirement.md    原始需求、级别、开工时 git status 快照
01-proposal.md       制作人方案、AC-1…、建议插入岗位
02-architecture.md   架构拆解、岗位与文件归属矩阵、步骤、AC 映射、插入声明
03-<role>-notes.md   可选专项产物（design / ui / ta / audio / server / qa / ops）
04-implementation.md 实现报告（commit/测试/CI/部署）
05-acceptance.md     AC 逐条结论 + VERDICT
06-rework-<n>.md     验收不通过时的返工单（n=1,2）
state.json           当前阶段、attempts、verdict、插入岗位、产物列表
```

状态字段与各文件模板见 [references/contracts.md](references/contracts.md)。**主代理负责读写这些文件**；子代理返回结构化文本，由主代理落盘（可写岗位改代码，但报告由主代理统一记录，避免竞争）。

## 阶段状态机（严格串行，一次只派一个 Agent）

1. **intake**：把用户需求原文写入 `00-requirement.md`，记录 `git status --short` 基线与当前分支 / `origin/master` 基点（并行工作区已有脏文件/未跟踪内容不得卷入），写 `state.json`（含本次 feature 临时分支名 `feat/<run-slug>`）。
2. **proposal**：派 `proposer`（方案模式），输入需求文件与相关 `strategy.md`/wiki/代码路径；保存 `01-proposal.md`。方案给出 ≤3 候选与推荐项后，主代理**直接采用推荐项进入架构**（在方案/`state.json` 记录选择与理由），不因「需要用户确认」停下；仅当用户明确要求"先看方案 / 先别动手" → `state.stage=awaiting_user` 停下；仅遇真实阻塞（密钥、权限、不可逆破坏、用户明确要求暂停）才上报。
3. **architecture**：派 `architect`，输入 `00`、`01` 与仓库架构资料；保存 `02-architecture.md`。门禁：每条 AC 都映射到实施步骤与验证命令、给出岗位与文件归属矩阵、明确"不做什么"与插入岗位顺序。架构发现方案不可实施 → 停止并上报主代理，必要时让 proposer 修订一次方案，不连续循环。
4. **implementation**：先派 `implementer` 完成核心逻辑（或按架构顺序先跑只读设计岗 `designer`），保存 `04-implementation.md`；再按 `02-architecture.md` 声明的岗位与顺序**串行**插入专项岗位（如 `ui-agent` → `ta-agent` → `audio-agent` → `server-agent` → `qa-agent` → `ops-agent`），每个岗位单独保存 `03-<role>-notes.md`，且只在自己归属的文件范围内改动。所有实现岗位必须按 `skills/feature-branch-workflow/SKILL.md` 在同 1 个 feature 临时分支 `feat/<run-slug>` 上以显式路径提交并推送该分支（首位可写岗位从最新 `origin/master` 切出；并行脏工作区用独立 `git worktree` 隔离；禁止直接提交 `master`）；返回 `BLOCKED` 时主代理回 architect 修订（最多 1 轮）；仅真实阻塞才停下上报，不向用户抛确认。
5. **acceptance**：**重新独立派发** `proposer`（验收模式，不能复用方案阶段的上下文/结论），输入 `00/01/02`、全部 `03-*.md`、`04` 与提交/CI/部署证据（含 feature 临时分支已合并到 `master` 并删除、统一门禁报告 `04` 的 `latest.json`/`report.json`、五领域聚合、`browser:buttons` 计数（58/58、265/265、未覆盖 0）、CI run `verify.sh --full --profile ci`、基线台账（`tools/verify/baselines/LEDGER.md`）与未验证项）；保存 `05-acceptance.md`。
   - `VERDICT: PASS` → `state.stage=done`。
   - `VERDICT: FAIL` → 保存返工单到 `06-rework-<n>.md`（标注责任岗位），`attempts += 1`；若 `attempts <= 2` 回到 implementation（只改返工单范围与责任岗位），否则 `state.stage=blocked`，停下向用户报告。
6. **done**：主代理只读复核最终 HEAD、门禁结果（统一门禁报告 `04` 的 `latest.json`/`report.json`、五领域聚合、`browser:buttons` 计数（58/58、265/265、未覆盖 0）、CI run `verify.sh --full --profile ci`、基线台账与未验证项）、CI/部署证据（不能只信子代理自述），汇总回复。

## 派发子代理的固定要求

- **必须显式传入**：run 目录路径、当前阶段、上游产物文件路径与必要摘要、允许改动范围（按架构归属矩阵）、输出格式、仓库硬约束（`AGENTS.md`、`strategy.md` 已定口径、`docs/button-e2e.md`、`docs/verification.md`（统一验证入口/五领域/基线/hooks）、页面层级最多跳一次规则、`skills/feature-branch-workflow/SKILL.md`（功能分支工作流，强制）、显式路径提交、密钥红线）。
- **默认自主执行（所有子代理强制）**：派发 prompt 必须显式要求子代理按 skills、角色卡与推荐方案直接执行到底，不因「需要用户确认」停下，不在产出结尾征求用户确认；仅遇真实阻塞或用户明确要求先看方案/暂停时停下上报。
- **只传路径与摘要**：不把上游整份大文件粘贴进 prompt；下游只读它需要的事实。
- **权限边界**：只读岗 `proposer`/`architect`/`designer`/`reviewer`；可写岗 `implementer`/`ui-agent`/`ta-agent`/`audio-agent`/`server-agent`/`qa-agent`（仅测试）/`ops-agent`（仅发布与合规）；主代理只写 `results/pipeline/` 产物，不直接改生产代码。
- **类型可用性**：可派发的 `subagent_type` 来自 `.qoder/agents/*.md`；新增角色后需重启 IDE 或开新会话确认出现在 Agent 工具类型列表。当前 harness 实测 `Agent` 工具只认内置类型（`Browser`/`CodeReview`/`plan-agent`），自定义角色不能直接派发时：主代理可读取该角色 md 规格代为执行，但**验收阶段必须保留独立子代理**（优先派 `CodeReview` 对改动做证据化抽查，`review_scope=explicit_target` 并指明目标文件/commit/怀疑点），并在 `state.json` 的 `degraded` 字段如实记录；不得把退化冒充独立验收。
- **独立验收**：最终验收不能由实现岗自己、也不能由主代理口头完成；`proposer` 验收必须逐 AC 给证据并自己跑关键只读命令复核。
- **界面类需求**：可用 `Browser` 子代理做真机尺寸渲染核对；本地 headless（`tools/smoke.sh`、`python3 tools/button-e2e.py`）优先于并行浏览器子代理。

## 并行工作区与成本

- 流水线可能在有未提交脏文件的工作区运行：intake 记录基线；每个写文件角色开工先 `git status --short` 与 `git branch --show-current`；提交只用显式路径，禁止 `git add -A`；不回退/覆盖他人改动（`.qoder/repowiki`、`.tmp-check/`、`.artifacts/` 等运行产物不提交）；所有实现岗位共用本 run 的 feature 临时分支（见 `skills/feature-branch-workflow/SKILL.md`），脏工作区改用独立 `git worktree` 隔离，禁止在 `master` 直接提交。
- 文档类小改动可不跑 L 级；用户明确是"小修/错别字"时走 XS。
- 方案 ≤ 1 页要点；架构用编号步骤；插入岗位数量以架构归属矩阵需要为准（宁少勿多，避免上下文浪费）；返工最多 2 轮。
- 主代理回复必须带证据：产物路径、commit、门禁退出码与用例计数、CI 核验结论、部署/APK 验证状态、验收逐条结果与未验证项。

## 关键约束

- 不修改方案里的验收标准来"通过"；验收不符就返工或如实上报。
- 不伪造测试、CI、部署或真机证据；未验证写「未验证」。
- 岗位不得越界：UI 岗不改渲染与数值，TA 岗不改玩法逻辑，QA 岗不改生产代码，运营岗不改核心玩法代码。
- **统一验证门禁**：每次修改（代码/界面/配置，Web 发版或 APK 打包）后必须跑 `bash tools/verify.sh`（默认 `--changed`；提交前 `--fast`；涉及 `demo/**`、受保护/未知路径或发版前 `--full`；APK 构建内置 `npm run verify:apk` = `python3 ../tools/verify.py --full --profile apk --root www`）；全量 24 项包含 syntax + 20 套 node + pytest + smoke + `browser:buttons`（全量逐按钮真实点击：58 用例 / 265 按钮 / 0 未覆盖门禁，退出码 3 失败）；推送前 `python3 tools/verify.py --pre-push-check` 必须通过（`.artifacts/verify/latest.json`：verdict=PASS、git_head==HEAD、dirty==false、mode∈{changed,full}），本地钩子安装 `git config core.hooksPath .githooks`；流水线验收必须核对统一报告（`.artifacts/verify/latest.json` / `report.json`）与五领域（难度/可玩性/时间/3D/逐元素显示）证据、基线台账（`tools/verify/baselines/LEDGER.md`）及全量按钮 e2e 覆盖证据；不得改旧用例跳过或放宽基线阈值（详见 `docs/verification.md`）。
- **页面层级：最多跳一次**：主页面 = 底部五页签（西行 / 客栈 / 历练 / 万象 / 我的）；浏览路径最多允许「主页面 → 子页面」1 次整页跳转（页签互切属主页面层，不计跳数）；禁止「子页面 → 子页面」（第 2 次整页跳转）及更深层级；多级内容一律改为同一主页面内显示（同页分段 / 页内面板 / 抽屉浮层），不更换页面壳、不丢失底栏；子页面只能返回主页面或打开页内面板；对局（战斗）为全屏场景，仅允许从主页面或其分段 1 次进入，局内不得再打开其他页面；返回键 `XY.Native.onBack` 顺序为「抽屉/浮层 → 子页面 → 分段 → 主页面根（再次返回退出）」。方案/架构/实现/验收阶段均须核对页面层级，涉及界面改动须跑 `tools/nav-test.js` 与 `python3 tools/button-e2e.py`，并同步 `wiki/Frontend.md`「页面层级（最多跳一次）」。
- **自主执行、不复询确认（所有岗位强制）**：用户下发命令后，直接按本流水线与角色卡要求执行到收尾（intake → 方案 → 架构 → 实现 → 验收 PASS → 提交/推送/合并/清理 → 回复）；方案/架构存在分叉时直接采用标明的推荐项并在 `01-proposal.md`/`02-architecture.md` 记录理由，不把「需要用户确认」当作停点，也不在结尾要求用户确认；drawio/效果图改完即按推荐方案直接落地产出或提交。仅当用户明确说「先看方案 / 先别动手」或遇真实阻塞（密钥、权限、破坏性操作、门禁或推送无法通过）才停下上报。主代理、子代理、`.qoder/agents/` 各岗位、并行会话一律强制。
- **功能分支工作流（所有岗位强制）**：`master` 是主分支，禁止直接开发/提交；每个 run 从最新 `origin/master` 切 1 个独立临时分支 `feat/<run-slug>` 开发（首位可写岗位切出，所有实现岗位在同一临时分支按显式路径提交并推送；临时分支 push 不触发 CI/部署），统一门禁在干净树通过后 merge 到 `master` 并 push（`--ff-only` 优先；`--no-ff` 产生的 merge commit 须重跑门禁），随后删除本地与远端临时分支；只读岗位不创建分支；并行脏工作区用独立 `git worktree` 隔离；禁止在 `master` 直接提交或把并行改动卷进分支/合并。详见 `skills/feature-branch-workflow/SKILL.md`。
- 涉及发版必须同步五处版本号与 `strategy.md`「当前状态」/`deploy-plan.md`；涉及生产部署、APK 真机按 `deploy-plan.md` 与 `app/` 构建流程执行并在验收阶段核对证据。
- **APK 交付兜底（所有 agent 强制执行）**：手机未连到 Windows 电脑（`adb devices -l` 为空或无在线设备）时，必须把生成的 APK 上传到腾讯服务器 `/var/www/xiyou-dl/xiyou-<XY.VERSION>.apk`，核验服务器 SHA-256 与本地一致且公网下载返回 200，并在产物与回复中汇报上传结果；真机安装标注「未验证（设备未连接）」。详见 `.trae/skills/push-after-changes/SKILL.md` 第 6 条。
