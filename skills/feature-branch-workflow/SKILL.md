---
name: feature-branch-workflow
description: Git 分支工作流硬约束（所有 agent 强制执行）：master 是主分支，任何会产生提交的改动（功能 / 修复 / 文档 / 技能 / 发版）都必须从最新 master 切独立临时分支开发，验证通过后 merge 回 master 并推送，再删除临时分支（本地 + 远端）。主代理、子代理、ad-pipeline 各岗位、并行会话一律强制。
---

# feature-branch-workflow — 功能分支开发硬约束（所有 agent 强制执行）

## 铁律

1. **`master` 是主分支**（唯一长期分支，与线上发布 / 自动部署绑定）：**禁止在 `master` 上直接开发、修改、提交或推送 feature / fix / docs 改动**。`master` 只接受「已通过验证的临时分支合并」。
2. **每个 feature 切一个独立临时分支**：从最新 `origin/master` 切出，命名 `feat/<slug>`（修复 `fix/<slug>`、文档/技能 `docs/<slug>`；`slug` 用小写英文 + 短横线，如 `feat/bag-sort`）。一任务一分支，不复用、不共用。
3. **开发只在临时分支**：所有提交都在该分支上；推送用 `git push -u origin feat/<slug>`。临时分支 push **不会**触发 CI / 自动部署（`.github/workflows/deploy.yml` 只监听 `push: branches: [master]`），未验证改动不会提前上线。
4. **验证通过后才 merge 回 `master`**：验证失败或未验证的改动不得 merge、不得推送 `origin/master`。
5. **merge 后必须删除临时分支**：本地 `git branch -d feat/<slug>` + 远端 `git push origin --delete feat/<slug>`，并确认无残留。
6. **所有 agent 强制执行**：主代理、子代理、`skills/ad-pipeline/SKILL.md` 流水线各岗位、并行会话均无例外。只读岗位（`proposer` / `architect` / `designer` / `reviewer`）不创建分支、不修改文件；可写岗位（`implementer` / `ui-agent` / `ta-agent` / `audio-agent` / `server-agent` / `qa-agent` / `ops-agent`）一律走本流程，不得在 `master` 上提交。
7. **禁止**：`git add -A`、force push、`--no-verify`、绕过 `.githooks`；只按显式路径提交自己的改动；不得把并行会话的未提交改动带入临时分支或 merge 提交。

## 标准流程

### 1) 切临时分支（从最新 master）

```bash
git fetch origin
git switch -c feat/<slug> origin/master     # 分支名按任务类型：feat/ fix/ docs/
git branch --unset-upstream                  # 避免误推到 origin/master；首次 push 时用 -u 明确指定同名远端分支
git push -u origin feat/<slug>
```

**并行会话脏工作区隔离**：当前工作区有他人未提交 / 已暂存改动时，**禁止**在该脏工作区硬切分支或把他人改动带走；改用独立 `git worktree`（放在已 gitignore 的 `.tmp-check/` 下）开发、验证与合并，或等 clean 后再切：

```bash
git worktree add -b feat/<slug> .tmp-check/wt-<slug> origin/master
# 开发、提交、验证均在 .tmp-check/wt-<slug> 内执行
git worktree remove --force .tmp-check/wt-<slug>   # 合并完成并删除分支后清理
```

### 2) 开发与提交（在临时分支）

- 小步提交，Conventional Commits；`git add <显式路径...>`（**禁止 `git add -A`**）。
- 每次 commit 触发 pre-commit（`bash tools/verify.sh --fast`）。
- push 前在**干净树**上跑统一门禁：`bash tools/verify.sh --changed`（涉 `demo/**`、受保护 / 未知路径会强制 full；发版前或不确定时 `--full`）。必须得到 `verdict=PASS`、`git_head == HEAD`、`dirty == false` 的 `.artifacts/verify/latest.json`，否则 pre-push 会以 exit 3 拒绝推送。
- `git push -u origin feat/<slug>`，核对远端与本地 HEAD 一致。

### 3) 验证通过后 merge 到 master

merge 前先 `git fetch origin` 确认 `origin/master` 是否被他人推进：

```bash
git fetch origin
# 情况 A：origin/master 仍是临时分支的基点 → 快进合并（不产生新提交，既有验证结论直接对 HEAD 有效）
#   在临时分支（或独立 worktree）中：
#   git push origin feat/<slug>:refs/heads/master
# 情况 B：origin/master 已被推进 → 把临时分支 rebase/merge 到最新 origin/master，解决冲突后重跑门禁：
git switch feat/<slug>
git merge --no-ff origin/master             # 或 git rebase origin/master（禁 force push，故仅在自己分支上 reword/fixup 后无需强推）
#   （解决冲突 → 提交）
bash tools/verify.sh --changed               # 必须在新的干净 HEAD 上重跑，生成新的 latest.json
git push -u origin feat/<slug>
```

- 若选择在 `master` 上执行 `git merge --no-ff feat/<slug>`（本地合并）：**merge 会生成新的 merge commit**，pre-push 要求 `latest.json.git_head == HEAD` 且 `dirty == false`，因此 merge 后必须在干净树重新跑一次 `bash tools/verify.sh --changed|--full`，再 `git push origin master`。
- **主工作区有并行会话已暂存 / 未提交改动时，禁止直接在主工作区 `git merge`**（staged 内容会被卷进 merge commit）；在独立 worktree 完成合并、验证与推送，再用显式路径同步回主工作区。
- 推送 `origin/master` 后按 `AGENTS.md` 硬约束核验该提交的 CI（仅 `paths` 命中时才触发：`server/**`、`demo/**`、`docs/privacy.html`、`deploy/**`、`tools/**`、`.github/workflows/deploy.yml`）与自动部署 / Release；纯文档 / 技能 / 角色卡改动如实标注「不触发 CI / 不涉及部署」。

### 4) 删除临时分支

```bash
git branch -d feat/<slug>                 # 已合并才允许删除
git push origin --delete feat/<slug>      # 若推送过远端分支
git branch -a                             # 确认本地 / 远端无残留
git worktree list                         # 确认临时 worktree 已清理
```

- 放弃 / 中止的 feature：切回 `master`，删除本地与远端临时分支（或保留前向用户说明），**不得把半成品留在 `master`**。

## 检查清单（开工 / 收尾）

- [ ] 开工分支名为 `feat/<slug>` / `fix/<slug>` / `docs/<slug>`，基点是最新 `origin/master`。
- [ ] 临时分支包含本任务全部提交，且只含显式路径（未裹挟并行会话改动）。
- [ ] 在干净树跑过 `bash tools/verify.sh --changed|--full`：verdict=PASS、`git_head == HEAD`、`dirty == false`。
- [ ] 合并后 `origin/master` 包含该提交并已推送；CI / 部署按 `paths` 规则核验并如实记录。
- [ ] 本地与远端临时分支已删除，临时 worktree 已清理。
- [ ] 回复用户注明：临时分支名、feature 提交（短 hash）、merge 方式 / merge 提交、门禁退出码、CI 结论、临时分支已删除。

## 与其它规则的关系

- 本 skill 与 `AGENTS.md` 硬约束同级，优先级高于个人习惯与历史记忆。
- 与 `.trae/skills/push-after-changes/SKILL.md` 配合：该 skill 负责「改完即提交推送」的动作，本 skill 决定「在哪个分支、何时合并、如何清理」。
- 与 `skills/ad-pipeline/SKILL.md` 配合：一个 run 对应一个 feature 临时分支；各实现岗位在同一临时分支上按显式路径提交；验收 `PASS` 后由合并负责人（`ops-agent` 或 `implementer`）合并到 `master` 并删除临时分支。
