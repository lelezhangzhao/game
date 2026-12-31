---
name: push-after-changes
description: 在本项目每次完成代码、配置、资源、文档或技能修改后，验证改动、提交并推送当前功能临时分支；并按 skills/feature-branch-workflow/SKILL.md 在验证通过后 merge 到 master、删除临时分支。影响 Android 客户端的改动必须完成 APK 构建、真机覆盖安装和核验；手机未连到 Windows 电脑时，必须把生成的 APK 上传到腾讯服务器 `/var/www/xiyou-dl/` 并核验公网下载，无需用户另行要求。只读操作或用户明确要求不推送时不适用。
---

# 修改完成后推送（功能分支流程）

**强制执行 [`skills/feature-branch-workflow/SKILL.md`](../../skills/feature-branch-workflow/SKILL.md)**：`master` 是主分支，禁止直接在 `master` 开发或提交；每个 feature 从最新 `master` 切独立临时分支（`feat/<slug>`，修复 `fix/<slug>`、文档/技能 `docs/<slug>`），开发验证完成后 merge 回 `master`，再删除本地与远端临时分支。

每次改完都要执行 Git 提交和推送，不等用户再次提醒。

1. 确认当前分支是本次任务的临时分支（不是 `master`）且从最新 `origin/master` 切出；检查工作区与暂存区，只纳入本次任务的显式路径，排除无关修改、凭据和临时产物（禁止 `git add -A`，不裹挟并行会话改动）。
2. 运行与本次修改相关的验证：在**干净树**上执行 `bash tools/verify.sh --changed`（涉 `demo/**`、受保护 / 未知路径或发版前 `--full`），要求 `verdict=PASS`、`git_head==HEAD`、`dirty==false`；失败先修复再提交 / 重跑。
3. 用简明的 Conventional Commits 信息提交；执行 `git push -u origin <临时分支>`，核对远端与本地 HEAD 一致。
4. 验证通过后按 `skills/feature-branch-workflow/SKILL.md` 第 3–4 步 merge 到 `master`（`--ff-only` 优先；若产生 merge commit 则在干净树重跑门禁）并 `git push origin master`，然后删除本地与远端临时分支（`git branch -d <临时分支>`、`git push origin --delete <临时分支>`）并确认无残留。
5. 不要强推或绕过钩子（pre-commit `--fast`、pre-push `--pre-push-check`）；验证失败、上游不明确或推送受阻时，保留改动并说明原因，不要将本地提交当作已推送，也不得把未验证改动 merge 到 `master`。
6. **真机部署（强制收尾，不等用户提醒）**：凡改动会进入 Android 客户端（包括 `demo/**` 的玩法、界面、资源及 `app/**` 的原生代码、构建配置），或本次生成了 APK，都必须执行以下步骤。仅当用户明确要求不部署，或改动不影响客户端且未生成 APK（如纯文档、技能、测试）时跳过，并说明原因。
   - 基于最终交付代码在 `app/` 执行 `CI=true npm run build:android`，确认 APK 全量门禁和按钮测试通过。已有同一版本代码的合格产物可复用；合并后客户端内容变化须重新构建、安装和核验。
   - 手机通过 USB 接在 Windows 时，通过已配置的 SSH 连接 Windows，使用 `%LOCALAPPDATA%\StockAndroidTools\platform-tools\adb.exe` 执行 `devices -l`。不能因 Linux 本机无设备就跳过。确认目标设备、包名、已装版本和本次 APK，保留手机现有功能及存档。
   - **手机未连到 Windows 电脑时（所有 agent 强制执行）**：`adb devices -l` 为空或无在线设备时，必须把本次生成的 APK 上传到腾讯服务器：`scp <APK> tencent:/tmp/xiyou-<XY.VERSION>.apk`，再 `ssh tencent 'sudo install -m 644 -o root -g root /tmp/xiyou-<XY.VERSION>.apk /var/www/xiyou-dl/xiyou-<XY.VERSION>.apk && rm -f /tmp/xiyou-<XY.VERSION>.apk'`；上传后必须核验服务器文件 SHA-256 与本地 APK 一致，且公网 `https://makefuturable.xyz/xiyou-dl/xiyou-<XY.VERSION>.apk` 返回 HTTP 200；真机安装仍如实标注「未验证（设备未连接）」。不得因手机未连接而跳过交付。
   - 将 APK 传至设备连接机，执行 `adb -s <序列号> install -r <APK>`，检查 `Success`。禁止卸载、清数据或强制降级；版本或签名冲突时先解决兼容问题。
   - 用同一设备的 `dumpsys package` 核对 `versionName/versionCode`，用 `pm path` 定位 `base.apk` 并比对本地产物 SHA-256，再执行 `am start -W -n xyz.makefuturable.xiyou/.MainActivity` 确认 `Status: ok`。启动成功不等于已验收具体玩法或画面。
   - 设备离线、未授权、目标不明确、安装或核验失败时，明确报告阻塞点和未验证项，不得把打包、推送或 Web 发布当作真机部署完成。
7. 回复中注明分支（临时分支名 + 合并到 `master` 的提交）、短提交号、推送结果及**真机部署状态**（设备、版本、安装结果、摘要比对、启动结果，或阻塞／跳过原因）；若手机未连到 Windows 而改走腾讯服务器上传，必须汇报：上传文件名、服务器路径、SHA-256 比对结果与公网 200 核验结果。
