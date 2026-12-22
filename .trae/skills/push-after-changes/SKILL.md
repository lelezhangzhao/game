---
name: push-after-changes
description: 在本项目每次完成代码、配置、资源、文档或技能修改后，验证改动、提交并推送当前功能临时分支；并按 skills/feature-branch-workflow/SKILL.md 在验证通过后 merge 到 master、删除临时分支。只读操作或用户明确要求不推送时不适用。
---

# 修改完成后推送（功能分支流程）

**强制执行 [`skills/feature-branch-workflow/SKILL.md`](../../skills/feature-branch-workflow/SKILL.md)**：`master` 是主分支，禁止直接在 `master` 开发或提交；每个 feature 从最新 `master` 切独立临时分支（`feat/<slug>`，修复 `fix/<slug>`、文档/技能 `docs/<slug>`），开发验证完成后 merge 回 `master`，再删除本地与远端临时分支。

每次改完都要执行 Git 提交和推送，不等用户再次提醒。

1. 确认当前分支是本次任务的临时分支（不是 `master`）且从最新 `origin/master` 切出；检查工作区与暂存区，只纳入本次任务的显式路径，排除无关修改、凭据和临时产物（禁止 `git add -A`，不裹挟并行会话改动）。
2. 运行与本次修改相关的验证：在**干净树**上执行 `bash tools/verify.sh --changed`（涉 `demo/**`、受保护 / 未知路径或发版前 `--full`），要求 `verdict=PASS`、`git_head==HEAD`、`dirty==false`；失败先修复再提交 / 重跑。
3. 用简明的 Conventional Commits 信息提交；执行 `git push -u origin <临时分支>`，核对远端与本地 HEAD 一致。
4. 验证通过后按 `skills/feature-branch-workflow/SKILL.md` 第 3–4 步 merge 到 `master`（`--ff-only` 优先；若产生 merge commit 则在干净树重跑门禁）并 `git push origin master`，然后删除本地与远端临时分支（`git branch -d <临时分支>`、`git push origin --delete <临时分支>`）并确认无残留。
5. 不要强推或绕过钩子（pre-commit `--fast`、pre-push `--pre-push-check`）；验证失败、上游不明确或推送受阻时，保留改动并说明原因，不要将本地提交当作已推送，也不得把未验证改动 merge 到 `master`。
6. 回复中注明分支（临时分支名 + 合并到 `master` 的提交）、短提交号和推送结果。
