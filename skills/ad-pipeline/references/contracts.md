# ad-pipeline 产物与交接契约

运行目录：`results/pipeline/<run-id>/`（不入库）。所有文件由主代理读写；子代理只返回内容。

## state.json

```json
{
  "run_id": "20261218-1430-bag-sort",
  "level": "L",
  "stage": "proposal",
  "attempts": 0,
  "verdict": null,
  "degraded": [],
  "inserted": [],
  "artifacts": {
    "requirement": "00-requirement.md",
    "proposal": "01-proposal.md",
    "architecture": "02-architecture.md",
    "ui": "03-ui-notes.md",
    "implementation": "04-implementation.md",
    "acceptance": "05-acceptance.md"
  },
  "created_at": "2026-12-18 14:30:00 +0800",
  "updated_at": "2026-12-18 14:30:00 +0800"
}
```

`stage` 取值：`intake` / `proposal` / `awaiting_user` / `architecture` / `implementation` / `acceptance` / `done` / `blocked`。
`degraded` 记录因类型不可用而改由主代理代跑的角色（如 `["proposer"]`，须另注明独立验收方式）。

## 00-requirement.md

```markdown
# 需求：<标题>
- 级别：L / S / XS
- 用户原话：
  > <原话>
- 开工 git status 基线：
  <git status --short 输出或「clean」>
```

## 01-proposal.md

```markdown
# 方案：<标题>
## 目标
## 范围 / 非目标
## 现状依据（文件:行）
## 方案选择（≤3，含推荐）
## 风险与边界
## 验收标准
- AC-1：<可执行、可观察、可复现的判定标准>
- AC-2：...
## 需要用户先确认：是/否
## 建议插入角色：ui-agent / reviewer / 无
```

## 02-architecture.md

```markdown
# 架构：<标题>
## 现状与约束
## 变更设计（文件路径、接口、数据、迁移）
## 实施步骤
1. <步骤> — 改动点 / 验证方法
2. ...
## AC 映射
- AC-1 → 步骤 1 + 命令 `<...>`
## 测试与验证方案
## 风险与回滚
## 插入角色与顺序
- 插入 ui-agent（输入：... 输出：03-ui-notes.md）
## 不做什么
```

## 03-ui-notes.md（可选）

界面改动摘要、涉及文件、设计 token/适配/动效核对、对应 node 测试与 `button-e2e`（用例/按钮/断言计数与退出码）、构建/真机验证结果与未验证项。

## 04-implementation.md

```markdown
# 实现报告
## 实现摘要（做/未做）
## 变更文件
## 提交与推送（commit hash、push 结论、远端 HEAD 核对）
## 测试证据（命令、passed/failed/skipped、用例/按钮/断言计数）
## CI/部署证据（不触发 CI 须写明；部署文件/健康检查/回滚路径）
## 复现步骤与未完成/风险项
```

## 05-acceptance.md

```markdown
# 验收报告
## 逐条验收
- AC-1：PASS / FAIL / 未验证 — 证据：<命令输出摘要或 文件:行 或 commit hash>
- AC-2：...
## AGENTS.md 合规检查（wiki/strategy 同步、tools/e2e 用例、显式路径提交、CI/部署/APK、密钥）
## 越界改动检查
## VERDICT: PASS / FAIL
## 返工单（FAIL 时必填）
1. [严重度] 问题 — 复现/期望 — 涉及文件 — 需补证据/测试
```

## 06-rework-<n>.md

复制 `05-acceptance.md` 的返工单，附 `run_id`、`attempt` 与给 implementer 的范围限定；不重复粘贴整份验收报告。

## 子代理 prompt 骨架

```text
你是流水线 <阶段> 角色（规格见 .qoder/agents/<role>.md）。
run 目录：results/pipeline/<run-id>/
输入文件：<上游产物路径列表>
需求摘要：<1-3 句>
允许改动范围：<路径或「只读」>
验证命令：<...>
必须遵守：AGENTS.md、strategy.md 已定口径、docs/button-e2e.md、.trae/skills/push-after-changes/SKILL.md
输出格式：按角色规格（由主代理写入 <产物路径>）
只读角色禁止修改任何文件与有副作用的 git/构建/部署命令。
```
