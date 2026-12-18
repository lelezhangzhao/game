---
name: ad-pipeline
description: 串行多智能体需求流水线：需求 → 方案(proposer) → 架构(architect) → 执行(implementer) → 可选专项(ui-agent 等) → 方案验收(proposer 二次派发)。当用户提出新功能、行为改动或跨模块需求时使用；用户说"走流水线""先出方案""让 agent 串行做"时强制使用。
---

# ad-pipeline — 串行多智能体需求流水线

把一次需求变成**有状态的串行流水线**：主代理只做调度和写状态，不直接改生产代码；每个阶段由独立子代理完成，阶段之间用 `results/pipeline/<run-id>/` 下的事实文件交接；最后再次派发 `proposer` 做验收，失败生成返工单退回执行者，最多 2 轮。

角色规格在 `.qoder/agents/`：`proposer.md`（方案 + 验收）、`architect.md`（架构）、`implementer.md`（执行）、`ui-agent.md`（界面专项），并复用 `reviewer.md`（独立抽查）。

## 适用分级

- **L 全流程**：功能/行为改动、跨模块、数值/存档/接口/部署变更、界面变更。走 方案→架构→执行（含声明的专项）→验收。
- **S 精简**：局部低风险改动。走 方案简版→执行→验收（跳过独立架构文件或合并到方案）。
- **XS 直接做**：错别字、单行修正、纯查询、格式化。不触发流水线，但仍遵守 `AGENTS.md`。

主代理在开始前判断级别并写入 `00-requirement.md` 与 `state.json`；用户明确说"走流水线/先看方案"时至少为 L，且方案阶段后停下等确认。级别存疑时按更高级别处理。

## 目录与状态

产物目录 `results/pipeline/<run-id>/`（`results/` 已被 `.gitignore` 忽略，运行产物不入库）。`<run-id>` 形如 `20261218-1430-<slug>`。

```
00-requirement.md    原始需求、级别、开工时 git status 快照
01-proposal.md       方案、AC-1…、建议插入角色
02-architecture.md   架构拆解、步骤、AC 映射、插入声明
03-ui-notes.md       可选：UI 专项产物
04-implementation.md 实现报告（commit/测试/CI/部署）
05-acceptance.md     AC 逐条结论 + VERDICT
06-rework-<n>.md     验收不通过时的返工单（n=1,2）
state.json           当前阶段、attempts、verdict、产物列表
```

状态字段与各文件模板见 [references/contracts.md](references/contracts.md)。**主代理负责读写这些文件**；子代理返回结构化文本，由主代理落盘（implementer/ui-agent 可写代码，但报告由主代理统一记录，避免竞争）。

## 阶段状态机（严格串行，一次只派一个 Agent）

1. **intake**：把用户需求原文写入 `00-requirement.md`，记录 `git status --short` 基线（并行工作区已有脏文件/未跟踪内容不得卷入），写 `state.json`。
2. **proposal**：派 `proposer`（方案模式），输入需求文件与相关 `strategy.md`/wiki/代码路径；保存 `01-proposal.md`。若"需要用户确认"或用户要求先看方案 → `state.stage=awaiting_user`，停下；否则进入架构。
3. **architecture**：派 `architect`，输入 `00`、`01` 与仓库架构资料；保存 `02-architecture.md`。门禁：每条 AC 都映射到实施步骤与验证命令，且明确"不做什么"。架构发现方案不可实施 → 停止并上报主代理，必要时让 proposer 修订一次方案，不连续循环。
4. **implementation**：派 `implementer`，输入 `00/01/02`、run 目录、允许改动路径、验证命令、是否需构建/发版/部署；保存 `04-implementation.md`。若 `02-architecture.md` 声明插入 `ui-agent`/`reviewer`，按声明顺序**串行**插入并分别保存产物（如 `03-ui-notes.md`）。实现阶段必须以显式路径提交推送；返回 `BLOCKED` 时主代理判断回 architect 修订或停下等用户。
5. **acceptance**：**重新独立派发** `proposer`（验收模式，不能复用方案阶段的上下文/结论），输入 `00/01/04`、专项产物与提交/CI/部署证据；保存 `05-acceptance.md`。
   - `VERDICT: PASS` → `state.stage=done`。
   - `VERDICT: FAIL` → 保存返工单到 `06-rework-<n>.md`，`attempts += 1`；若 `attempts <= 2` 回到 implementation（只改返工单范围），否则 `state.stage=blocked`，停下向用户报告。
6. **done**：主代理只读复核最终 HEAD、门禁结果、CI/部署证据（不能只信子代理自述），汇总回复。

## 派发子代理的固定要求

- **必须显式传入**：run 目录路径、当前阶段、上游产物文件路径与必要摘要、允许改动范围、输出格式、仓库硬约束（`AGENTS.md`、`strategy.md` 已定口径、`docs/button-e2e.md`、显式路径提交、密钥红线）。
- **只传路径与摘要**：不把上游整份大文件粘贴进 prompt；下游只读它需要的事实。
- **权限**：`proposer`/`architect` 只读；`implementer`/`ui-agent` 可写；主代理只写 `results/pipeline/` 产物，不直接改生产代码。
- **类型可用性**：可派发的 `subagent_type` 来自 `.qoder/agents/*.md`；新增角色后需重启 IDE 或开新会话确认出现在 Agent 工具类型列表。当前 harness 实测 `Agent` 工具只认内置类型（`Browser`/`CodeReview`/`plan-agent`），自定义角色不能直接派发时：主代理可读取该角色 md 规格代为执行，但**验收阶段必须保留独立子代理**（优先派 `CodeReview` 对改动做证据化抽查，`review_scope=explicit_target` 并指明目标文件/commit/怀疑点），并在 `state.json` 的 `degraded` 字段如实记录；不得把退化冒充独立验收。
- **独立验收**：最终验收不能由 implementer 自己、也不能由主代理口头完成；`proposer` 验收必须逐 AC 给证据并自己跑关键只读命令复核。

## 并行工作区与成本

- 流水线可能在有未提交脏文件的工作区运行：intake 记录基线；每个写文件角色开工先 `git status --short`；提交只用显式路径，禁止 `git add -A`；不回退/覆盖他人改动（`.qoder/repowiki`、`.tmp-check/`、`.artifacts/` 等运行产物不提交）。
- 文档类小改动可不跑 L 级；用户明确是"小修/错别字"时走 XS。
- 方案 ≤ 1 页要点；架构用编号步骤；返工最多 2 轮，避免无限循环。
- 主代理回复必须带证据：产物路径、commit、门禁退出码与用例计数、CI 核验结论、部署/APK 验证状态、验收逐条结果与未验证项。

## 关键约束

- 不修改方案里的验收标准来"通过"；验收不符就返工或如实上报。
- 不伪造测试、CI、部署或真机证据；未验证写「未验证」。
- 每次构建（Web 发版 / APK 打包）后必须全量逐按钮真实点击（`python3 tools/button-e2e.py`，APK 构建内置 `verify:buttons`），流水线验收必须核对该证据。
- 涉及发版必须同步五处版本号与 `strategy.md`「当前状态」/`deploy-plan.md`；涉及生产部署、APK 真机按 `deploy-plan.md` 与 `app/` 构建流程执行并在验收阶段核对证据。
