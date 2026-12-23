# ad-pipeline 产物与交接契约（游戏岗位版）

运行目录：`results/pipeline/<run-id>/`（不入库）。所有文件由主代理（PM）读写；子代理只返回内容。

## state.json

```json
{
  "run_id": "20261218-1430-bag-sort",
  "level": "L",
  "stage": "proposal",
  "branch": "feat/20261218-1430-bag-sort",
  "attempts": 0,
  "verdict": null,
  "degraded": [],
  "inserted": ["designer", "ui-agent", "qa-agent"],
  "artifacts": {
    "requirement": "00-requirement.md",
    "proposal": "01-proposal.md",
    "architecture": "02-architecture.md",
    "notes": ["03-design-notes.md", "03-ui-notes.md", "03-qa-notes.md"],
    "implementation": "04-implementation.md",
    "acceptance": "05-acceptance.md"
  },
  "created_at": "2026-12-18 14:30:00 +0800",
  "updated_at": "2026-12-18 14:30:00 +0800"
}
```

`stage` 取值：`intake` / `proposal` / `awaiting_user` / `architecture` / `implementation` / `acceptance` / `done` / `blocked`。默认不进入 `awaiting_user`：方案给出推荐项后直接进入 `architecture`；仅用户明确要求"先看方案 / 先别动手"或遇真实阻塞时才停在 `awaiting_user`/`blocked` 上报。
`branch` 记录本次 run 的 feature 临时分支名（`feat/<run-slug>`，从最新 `origin/master` 切出，验收 PASS 并 merge 回 `master` 后删除）。
`inserted` 记录架构声明并已执行的专项岗位（按实际顺序）。
`degraded` 记录因类型不可用而改由主代理代跑的岗位（如 `["designer"]`，须另注明独立验收方式）。

## 00-requirement.md

```markdown
# 需求：<标题>
- 级别：L / S / XS
- 用户原话：
  > <原话>
- 开工 git status 基线：
  <git status --short 输出或「clean」>
- 开工分支与基点：<当前分支 / origin/master 短 hash>
- 本次 feature 临时分支：feat/<run-slug>
```

## 01-proposal.md（proposer · 制作人 / 主策划）

```markdown
# 方案：<标题>
## 目标
## 范围 / 非目标（含 strategy.md 已定口径核对）
## 现状依据（文件:行）
- 页面层级核对：列出受影响链路的跳转次数（0 级五页签 / 1 级子页面 / 同页分段 / 页内面板 / 抽屉浮层），标出 ≥2 跳违规项（规则：主页面 → 子页面最多跳一次）
## 方案选择（≤3，含推荐）
## 风险与边界
## 验收标准
- AC-1：<可执行、可观察、可复现的判定标准 + 命令>
- AC-2：...
## 分叉决策与推荐项（默认按推荐项直接执行，不阻塞等待用户确认；仅真实阻塞或用户明确要求先看方案时标注等待）
- 推荐：<方案名>；理由：<...>；自动执行记录：<主代理落盘后填入所取推荐与理由>
## 建议插入岗位：designer / ui-agent / ta-agent / audio-agent / server-agent / qa-agent / ops-agent / reviewer（可多选，说明原因）
```

## 02-architecture.md（architect · 技术总监 / 主程）

```markdown
# 架构：<标题>
## 现状与约束
## 变更设计（文件路径、接口、数据、迁移）
- 导航层级与状态：新增/改动的同页分段、页内面板、抽屉浮层、子页面及 `XY.UI.navInfo()` / `XY.Native.onBack` 返回键行为；不得出现第 2 次整页跳转
## 岗位与文件归属矩阵
- <文件/目录> → <岗位>（理由）
## 实施步骤
1. <步骤> — 责任岗位 / 改动点 / 验证方法
2. ...
## AC 映射
- AC-1 → 步骤 1 + 命令 `<...>`
## 测试与验证方案
## 风险与回滚
## 插入岗位与顺序
- 插入 designer（输入：… 输出：03-design-notes.md）
- 插入 ui-agent（输入：… 输出：03-ui-notes.md）
## 不做什么
```

## 03-<role>-notes.md（专项岗位产物）

| 文件 | 角色卡 | 岗位 | 必含内容 |
|---|---|---|---|
| `03-design-notes.md` | `designer` | 系统 / 数值 / 关卡 / 文案策划 | 系统规则 / 数值公式与常量表 / 关卡波次 / 文案口径 + 可复现验证断言 |
| `03-ui-notes.md` | `ui-agent` | UI 设计师 / 界面开发 | 界面改动与涉及文件、设计 token/适配/组件状态核对、`check-js` + node 测试 + `button-e2e` 计数与退出码 |
| `03-ta-notes.md` | `ta-agent` | 技术美术 TA | 渲染/特效/3D 改动、确定性与 3D→2D 降级核对、`effect-test` 与性能观察、未验证项 |
| `03-audio-notes.md` | `audio-agent` | 音频设计师 | 音效/音乐 cue 与场景清单、手势/duck/恢复/静音语义、`music-test` 结果 |
| `03-server-notes.md` | `server-agent` | 服务端程序 | 后端改动、契约变更（路由/字段/状态码/迁移）、`pytest` 计数、生产方言未验证说明 |
| `03-qa-notes.md` | `qa-agent` | QA 测试工程师 | 测试矩阵（AC→用例→命令）、结果汇总（退出码/用例/按钮/断言计数）、缺陷单、未覆盖项 |
| `03-ops-notes.md` | `ops-agent` | 运营发行 / Live Ops | 发版摘要（版本号/APK 大小/SHA/versionCode/versionName）、CI run 与 Release tag、部署与健康检查、合规核对、回滚路径 |

## 04-implementation.md（implementer · 客户端程序）

```markdown
# 实现报告
## 实现摘要（做/未做）
## 变更文件
## 提交与推送（feature 临时分支名、commit hash、push 结论、merge 到 master 的方式/提交、临时分支已删除确认）
## 测试证据（命令、passed/failed/skipped、用例/按钮/断言计数；涉及界面须含 `node tools/nav-test.js` 与 `python3 tools/button-e2e.py`）
## CI/部署证据（不触发 CI 须写明；部署文件/健康检查/回滚路径）
## 复现步骤与未完成/风险项
```

## 05-acceptance.md（proposer 二次派发 · 制作人独立复核）

```markdown
# 验收报告
## 逐条验收
- AC-1：PASS / FAIL / 未验证 — 证据：<命令输出摘要或 文件:行 或 commit hash>
- AC-2：...
## AGENTS.md 合规检查（wiki/strategy 同步、tools/e2e 用例、显式路径提交、功能分支工作流：feature 临时分支已 merge 到 master 并删除、CI/部署/APK、合规、密钥、页面层级：无第 2 跳整页跳转且同页分段/页内面板/子页面规则与测试同步）
## 越界改动检查（对照 02 岗位归属矩阵）
## VERDICT: PASS / FAIL
## 返工单（FAIL 时必填）
1. [严重度] 问题 — 复现/期望 — 涉及文件 — 责任岗位 — 需补证据/测试
```

## 06-rework-<n>.md

复制 `05-acceptance.md` 的返工单，附 `run_id`、`attempt`、责任岗位与范围限定；不重复粘贴整份验收报告。

## 子代理 prompt 骨架

```text
你是流水线 <阶段> 的 <岗位>（规格见 .qoder/agents/<role>.md）。
run 目录：results/pipeline/<run-id>/
输入文件：<上游产物路径列表>
需求摘要：<1-3 句>
本岗位归属文件（来自 02-architecture.md）：<路径列表；越界即停下上报>
验证命令：<...>
必须遵守：AGENTS.md、strategy.md 已定口径、docs/button-e2e.md、skills/feature-branch-workflow/SKILL.md（feature 临时分支开发/合并/删除，强制）、.trae/skills/push-after-changes/SKILL.md
输出格式：按角色规格（由主代理写入 <产物路径>）
只读岗位禁止修改任何文件与有副作用的 git/构建/部署命令。
```
