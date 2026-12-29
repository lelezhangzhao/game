# 统一验证系统（verify）

本仓库的质量门禁统一收敛到一个入口：`bash tools/verify.sh`（等价于 `python3 tools/verify.py`）。
它用单一事实源 `tools/verify/matrix.json` 编排 **JS 语法检查、24 套 node 回归（含 4 套新领域测试、glyph 图字回归、brand 首页 LOGO 回归、armory 兵典 100 式回归、equip3d 套装图鉴引擎/降级/派生回归、nav 页面层级静态门禁）、
服务端 pytest、前端 smoke、全按钮真实点击 e2e**，并按改动路径做影响面选择、输出统一报告、
管理难度/视觉基线台账。每次修改后都应跑这一套验证。

相关文档：

- 全按钮真实点击 e2e（当前基线 72 用例 = 上一基线 67 + 副本单副本 12 档新增 5；按钮覆盖门禁、扩展指南）：`docs/button-e2e.md`
- 测试全景与 CI 门禁：`wiki/Testing.md`

## 一、快速开始

```bash
# 默认（= --changed）：按当前改动路径选受影响项；涉及 demo/** 必含全量按钮 e2e 与四套领域 node
bash tools/verify.sh

# 快速门禁（≤60s，pre-commit 用）：语法 + 4 套领域 node（difficulty/time/playability/field3d）+ selfcheck
bash tools/verify.sh --fast

# 全量（CI / 发版前）：全部 28 项（含全部旧 node + glyph + brand + armory + equip3d + nav + pytest + smoke + 全量 button-e2e）
bash tools/verify.sh --full

# 按 profile / 指定项 / 调试
bash tools/verify.sh --full --profile ci
bash tools/verify.sh --explain
bash tools/verify.sh --item node:difficulty --item browser:buttons
python3 tools/verify.py --list
python3 tools/verify.py --self-test
```

退出码：`0` 通过；`1` 有项失败；`2` 环境错误（缺依赖 / 命令无法启动等）；`3` 门禁问题（selfcheck 失败 / 未知路径或受保护路径 / 覆盖门禁 / pre-push 校验不通过等）。

**python 解释器前置（仓库级，跑 `browser:buttons` / `node:brand` 前必读）**：`browser:buttons` 的 cmd 是 `python3 tools/button-e2e.py`（`tools/verify/matrix.json`），`node:brand` 内部也会用 `process.env.PYTHON || 'python3'` 调 `tools/brand-build.py --check`（`tools/brand-test.js:97`），所以选中解释器必须**同时具备 playwright 与 Pillow**。本机实测：`/opt/miniconda3/bin/python3` 两者齐全（PIL 12.3.0 + playwright）；`server/.venv/bin/python3`（3.12.9）两者都缺（`ModuleNotFoundError: No module named 'PIL'` / `'playwright'`）；`/usr/bin/python3` 缺 playwright。用缺依赖解释器跑时的真实表现：`tools/button-e2e.py` 打印「环境错误：缺少 playwright：No module named 'playwright'」并以 **exit 2** 退出（被引擎归为 `error_class=env`，`tools/verify/runner.py`），`node tools/brand-test.js` 则打印 `FAIL A1 brand-build.py --check … brand-build: 缺少 Pillow` 并以 exit 1 结束（**表现为断言失败、实为环境问题**）。处理办法：用带依赖的解释器重跑——`PATH=/opt/miniconda3/bin:$PATH bash tools/verify.sh …`（或 `PYTHON=/opt/miniconda3/bin/python3`）；**不得**为此放宽阈值、跳过/删除用例、或把 env 失败记成 PASS。

## 二、CLI 参数契约

| 参数 | 说明 |
|---|---|
| `--fast` | 只跑 matrix 中 `fast: true` 的项（syntax + node:difficulty/time/playability/field3d） |
| `--changed` | 默认模式：按改动文件路径选择受影响项（见第三节） |
| `--full` | 按 matrix 顺序执行全部项（28 项：syntax + 24 node + pytest + smoke + browser:buttons） |
| `--profile {default,ci,release,apk}` | 执行 profile；`apk` 只跑 `profiles` 含 `apk` 的浏览器项（`browser:buttons`），默认 `root=app/www`，所有模式都强制走 apk profile 选择 |
| `--base REF` | `--changed` 对比基准；默认 `origin/master` → `master` → `HEAD`，解析不到时退回 `git status` 列表 |
| `--fail-fast` | 首个失败项即停止（剩余项记为未执行） |
| `--root DIR` | 覆盖 browser item 的静态站点根目录（相对调用 cwd 解析为绝对路径）；`--profile apk` 默认 `app/www` |
| `--item ID` | 只跑指定矩阵项（可重复，跳过影响面选择；未知 ID 退出 3） |
| `--json` | stdout 只输出摘要 JSON（过程输出转到 stderr） |
| `--list` | 打印每个矩阵项的 id / 领域 / 预算 / timeout / profile / 命令，以及「共 N 项（node M 项）」 |
| `--explain` | 只打印选中项、选择原因与强制 full 原因，不执行 |
| `--self-test` | 校验 matrix schema（version、areas 覆盖、id 唯一、timeout>budget、≥19 个 node 项、browser 项含 apk 等）与影响面 fixture（共 76 项检查）；失败退出 3 |
| `--update-baselines --area difficulty\|visual\|all --reason TEXT [--owner NAME]` | 更新难度 / 视觉基线并追加 `tools/verify/baselines/LEDGER.md`；`--reason` 必填 |
| `--pre-push-check` | 校验 `.artifacts/verify/latest.json` 指向的报告：verdict=PASS、`git_head == 当前 HEAD`、`dirty == false`、mode ∈ {changed, full}；不满足退出 3 并给出修复命令 |

`tools/verify.sh` 是薄封装：定位仓库根后 `exec python3 tools/verify.py "$@"`，参数与退出码完全透传。

## 三、模式、profile 与影响面选择

启动时先做 selfcheck（`--self-test` 除外），失败立即退出 3。随后收集改动文件：
`git diff --name-only --diff-filter=ACMRD <base>`（含工作区）+ `git ls-files --others --exclude-standard`，
并过滤 `matrix.json` 的 `ignore` glob（`.qoder/**`、`.artifacts/**`、`results/**`、`xiyou-journey/**`、
`app/android/**`、`app/node_modules/**`、`server/.venv/**`、`**/__pycache__/**` 等）。
`dirty` 只统计未被 ignore 覆盖的已跟踪/未跟踪改动。

- **`--full`**：全部 items，按 matrix 顺序。
- **`--fast`**：`fast: true` 的 items（5 项：`syntax` + `node:difficulty`/`node:time`/`node:playability`/`node:field3d`）。
  - **m10 决策（run `20261223-1004-equip-3d-land` S5 QA）**：`node:equip3d` 与 `node:nav` **有意不纳入 `--fast`**，归 `--changed`/`--full`。理由：① `tools/equip3d-test.js` 需在 vm 沙箱装载真实 three r187 + StubRenderer 并遍历 9 套 × {wear,gear} × {focus,tier} 建双视图，`--fast` 预算 `fast_s=60s` 不宜被单套加重（pre-commit 每提必跑，需保持轻量）；② `node:nav` 属静态解析门禁，仅在 `ui.js`/`ui-meta.js`/`nav-test.js` 变动时才需重跑，命中面已由 matrix `paths` 保证 `--changed` 必选；③ 两者的 matrix `paths` 分别含 `demo/js/equip3d.js`/`tools/equip3d-test.js`/`tools/glyphs-chars.txt` 与 `demo/js/ui.js`/`demo/js/ui-meta.js`/`tools/nav-test.js`，任一经 `--changed`  diff 命中即被选中（本 run S5 返工改 `tools/equip3d-test.js`/`tools/nav-test.js` → `--changed` run `20261224-135056-3243894` 实测同时选中 `node:equip3d`/`node:nav`/`browser:buttons` 三项并全 PASS），无需强行进 `--fast`。若未来需进 `--fast`，代价：pre-commit 增加 ≈1s（equip3d）+ 轻微 nav 解析开销，收益有限，维持现状。
- **`--profile apk`**：只跑带 `apk` profile 的项（`browser:buttons`），root 默认 `app/www`，可被 `--root` 覆盖。
- **`--changed`（默认）**：
  - 改动命中受保护路径 `tools/verify.py`、`tools/verify/**`、`tools/verify.sh`、`.github/workflows/**`、`.githooks/**`、`app/**` → 强制 full（`forced_full_reason=protected:<path>`）；
  - 否则某 item 的 `paths` glob 命中任一改动文件即选中该 item（`path:<file>`）；
  - 改动仅命中 `docs` glob（`docs/**`、`wiki/**`、`README.md`、`strategy.md`、`AGENTS.md`、`skills/**`）→ 只做 selfcheck，不跑 items；
  - 无改动 → 跑 fast 项（`no-changes`）；
  - 存在既不在任何 item `paths`、也不在 docs/ignore 的文件 → 强制 full（`unknown:<path>`）。
- 任何模式（`apk` 除外）传 `--item` 时精确过滤，不再做影响面选择。

典型路径映射（由 `matrix.json` 的 `paths` 决定）：

| 改动 | 选中的项 |
|---|---|
| `demo/js/field3d.js` | `node:field3d`、`node:effect`、`browser:buttons` |
| `demo/js/armory.js` | `node:armory`、`node:glyph`、`browser:buttons` |
| `demo/js/field.js` | `node:armory`、`node:ring`、`node:effect`、`node:field3d`、`browser:buttons` |
| `demo/js/meta.js` | `node:time`、`node:meta`、`browser:buttons` |
| `demo/js/battle.js` | `node:auto-chain`、`node:battle`、`node:ring`、`node:level`、`node:dungeon`、`node:skill`、`node:difficulty`、`node:time`、`node:playability`、`browser:buttons` |
| `demo/js/equip3d.js` / `tools/equip3d-test.js` | `node:equip3d`、`browser:buttons` |
| `demo/js/ui-meta.js` / `tools/nav-test.js` | `node:nav`、`node:support`、`node:gacha`、`node:dungeon`、`node:meta-ui`、`browser:buttons` |
| `docs/verification.md` | 仅 selfcheck（0 items） |
| `tools/verify.py` 等受保护路径 | 强制 `--full` |
| 未知路径（如 `unknown/file.xyz`） | 强制 `--full` |

## 四、五领域验证映射

`matrix.json` 的 `areas` 定义六个领域：`difficulty`（难度）、`playability`（可玩性）、`time`（时间）、
`3d`（3D 效果）、`display`（逐元素显示）、`foundation`（基础门禁）。每个矩阵项可归属多个领域，
报告按领域聚合 items / passed / failed / duration / budget。

| 领域 | 自动验证载体 | 关键断言 / 证据 |
|---|---|---|
| 难度 | `node:difficulty`（`tools/difficulty-test.js`，fast）；`node:battle`、`node:level`、`node:dungeon`、`node:skill`；`browser:buttons` 战斗用例 | normal/weak/strong 三档养成 × 多 seed（normal 3 seed）× 代表关 `[1,7,27,51,81]`（weak/strong `[7,27,51]`）模拟：normal 全胜、耗时 1-3 难 ≤160s 其余 60–180s、minHp≥0.10、deaths≤1、weak 不优于 normal、strong 全胜且关键指标不劣于 normal、teamPower 有限且随关递增；基线漂移带：win 不回退、elapsed ±20%、minHp ±0.15、teamPower ±8%（`tools/verify/baselines/difficulty.json`） |
| 可玩性 | `node:playability`（`tools/playability-test.js`，fast）；`node:time`、`node:meta`、`node:gacha`、`node:fashion`、`node:meta-ui`、`node:bag-ui`、`node:support`、`node:auto-chain`、`node:nav`（`tools/nav-test.js`页面层级静态门禁）；`node:equip3d`；`browser:buttons` 中 `verify_play_core_loop` / `verify_play_corrupt_save` 与 `equip_codex_nav` / `equip_codex_rich` / `equip_codex_fallback` 与全量按钮覆盖门禁 | 坏存档 fuzz（null/非对象/数组、level=9999/-5/'x'、silver 负数/NaN、heroes 非数组、cleared 异常、meta 缺失/垃圾、gear/slots 越界等）不抛异常且归一合法；81 难连续可达、解锁阈值、HERO_ORDER 顺序、首通奖励/`clearStage` 幂等、重复 `reward` 不重复首通解锁、经验等级不越界、无 NaN、Storage roundtrip；**页面层级「最多跳一次」**：`node:nav` 静态解析 `ui.js`/`ui-meta.js` 的 `metaPage()`/`page()` 调用点，opts 必含主页面 tab 或 back 回退到主页面/白名单，断言 `equipCodex` back:world 且 world back:XY.UI.home、无段函数正向调用其它段渲染函数；浏览器新号核心循环 + 坏档恢复正常可玩 + 全按钮发现=点击覆盖（退出码 3 门禁） |
| 时间 | `node:time`（`tools/time-test.js`，fast）；`node:meta`、`node:battle`；`browser:buttons` 时间相关用例（签到/离线/续行/双模式自动续关） | 05:00 日界/周界前后 1ms；tick 重复幂等、日常/周常重置；离线 8h 前后 incense 0/1；cap 8/12/16 及过期回落；领取后重置 + 重复领取 false；战斗步长 clamp `min(.3, Δ)*speed` 与倍速 2→4→6 循环（旧档 1/2/3→2/4/6 迁移）；checkpoint 恢复不重置进度/计时；双模式自动续关（无 autoNext 开关：我的页仅 4 开关、farm 同关重打 / 主线自动续关 / 旧档兼容） |
| 3D 效果 | `node:field3d`（`tools/field3d-test.js`，fast）；`node:effect`；`node:equip3d`（`tools/equip3d-test.js`）；`browser:buttons` 的 `verify_3d_quality`、`battle_3d_smoke`、`equip3d_gallery` | 静态/回退契约：three r187 文件与加载顺序、无 `Math.random`、SkinnedMesh/MeshToonMaterial/BackSide/vertexColors、`info()` 字段、无 THREE 时 `enabled()===false`/`mount()===false`/`info()===null`/`draw/stop/resize` 安全；浏览器强制 3D 后断言 `info()` 诊断字段（revision/units/models/width/height/ratio/pixelWidth/pixelHeight/calls/triangles/geometries/textures/frameMs/glError）、`.bt-ground` 像素统计（颜色数≥20、非背景 1%–99%；CI 软件渲染全屏 WebGL 实测可达 98.06%，上限留 1% 余量）与 350ms 帧差>0、360×640 resize 后 info/canvas 后备尺寸/ratio 一致、关闭强制开关回退 2D。**套装图鉴 3D（equip3d）**：`node:equip3d` 用 vm 沙箱分别验证无 THREE 降级（`enabled()===false`、`fallbackHTML` 含 `<svg` 无 canvas、九套 `setInfo` 逐条数值、`buildSet` 幂等与派生七例色板、BUDGET 求和≤30000、无外链/无 `Field3D`、index 脚本序 bag→equip3d→ui）与最小 THREE 桩下全链 mount/setSet/render/focus/tier/orbit/unmount/stop 无抛且 `stats().tris` 预算；`browser:buttons` 的 `equip3d_gallery` 在 `__xyEquip3d=true` 下对 9 套逐一 `render(2.4)` 截图取 `pixel_stats` 非白屏 + `stats().tris≤30000`（WebGL2 不可用时如实标未验证） |
| 逐元素显示 | `node:icon`、`node:meta-ui`、`node:fashion`、`node:ring`、`node:bag-ui`、`node:glyph`、`node:brand`、`node:armory`；`smoke`；`browser:buttons` 的 `verify_visual_elements` | `tools/e2e/visual.py` 的 `audit_elements()`：无横向溢出、可见交互元素 bbox≥16 且可访问名非空、同屏按钮重叠≤较小者 25%、文本截断、图片 `complete && naturalWidth>0`、canvas 尺寸>0、同源静态资源全部 2xx、WCAG AA 对比度（<3.0 致命，3.0–4.5 warning 写入 `h.warnings`）；`check_baseline()`：10 屏 390×844 截图与 `tools/verify/baselines/visual/` 基线比较（UA 一致时逐通道差>24 的差异像素 ≤1.0%；UA 不同时降级 32×32 块统计：块平均通道差均值 ≤12 且强差异块（>48）占比 ≤3%） |
| 基础门禁 | `syntax`、全部 24 套 node、`pytest`、`smoke` | JS 语法；旧 15 套业务回归 + 新 4 套领域测试 + glyph 图字回归 + brand 首页 LOGO 回归 + armory 兵典 100 式回归 + equip3d 套装图鉴引擎/降级/派生回归 + nav 页面层级静态门禁；服务端 19 个 pytest 用例；headless Chrome DOM 冒烟 |

`node:*` 的领域归属（`matrix.json`）：

| 项 | 领域 | 项 | 领域 |
|---|---|---|---|
| `syntax` | foundation | `node:meta-ui` | display, playability |
| `node:auto-chain` | foundation, playability | `node:icon` | display |
| `node:battle` | difficulty, time, foundation | `node:effect` | 3d, display |
| `node:ring` | display, foundation | `node:bag-ui` | display, playability |
| `node:support` | playability, foundation | `node:music` | foundation |
| `node:level` | difficulty, playability, foundation | `node:skill` | difficulty, playability |
| `node:meta` | time, playability, foundation | `node:difficulty` | difficulty |
| `node:gacha` | playability | `node:time` | time, playability |
| `node:dungeon` | difficulty, playability | `node:playability` | playability |
| `node:fashion` | display, playability | `node:field3d` | 3d, display |
| `node:glyph` | display, foundation | `node:brand` | display, foundation |
| `node:armory` | display, foundation | `pytest` | foundation |
| `smoke` | foundation, display | `browser:buttons` | playability, display, 3d, time |
| `node:equip3d` | 3d, display, playability | `node:nav` | playability |

## 五、报告与产物

每次运行生成：

- `.artifacts/verify/<run-id>/report.json`：机器可读完整报告。字段：
  `version, run_id, mode, profile, base, root, started_at, duration_s, git_head, dirty, changed_files[{path,selected_by}], forced_full_reason, areas{area:{items,passed,failed,duration_s,budget_s}}, items[{id,area,areas,cmd,status(PASS/FAIL),exit_code,duration_s,budget_s,budget_over,log,error_class}], warnings[], verdict(PASS/FAIL), exit_code, error_class`
  - `error_class`：`fail` / `env` / `gate` / `timeout`（item 超时，exit_code=124）/ `null`；
  - `warnings` 收集：item 超预算（`WARN item_budget_over`）、整次运行超模式预算（`WARN mode_budget_over`）、以及 item 日志中所有含 `WARN ` 的行（最多 50 条）——例如视觉降级比较 warnings、对比度 3.0–4.5 warnings、playability 的 GAP warnings；
- `.artifacts/verify/<run-id>/report.html`：自包含 HTML 表格（verdict / commit / mode / 领域 / items / 失败日志摘要 / warnings，无外链）；
- `.artifacts/verify/<run-id>/logs/<safe-item-id>.log`：每个 item 的 stdout+stderr 全量日志（item id 中 `:` 等非法文件名字符替换为 `-`，如 `browser-buttons.log`、`node-auto-chain.log`，避免 `upload-artifact` 因冒号拒绝）；
- `.artifacts/verify/latest.json`：最近一次运行摘要（`run_id, report, report_html, verdict, exit_code, error_class, git_head, dirty, mode, profile, areas, failed_items, duration_s, started_at, finished_at`），供 `--pre-push-check` 使用；
- 浏览器套件自身报告仍在 `.artifacts/button-e2e/report.json`（失败截图 `.artifacts/button-e2e/shots/`，视觉当前截图 `.artifacts/button-e2e/visual/current/`），`browser:buttons` 的 item 日志包含其标准输出汇总。

`run-id` 形如 `YYYYMMDD-HHMMSS-<pid>`。每次运行追加目录，不覆盖历史（`.artifacts/` 已在 `.gitignore`，不入库）。

预算：matrix `budgets = {fast_s:60, changed_s:300, full_s:480, apk_s:420}`；item `budget_s` 为预计值。
超预算仅置 `budget_over: true` 并记 warning，不判失败；`timeout_s` 才真正失败（`error_class=timeout`）。
预算概览：syntax 15s、旧 15 套 node 10s/套（battle 20s）、glyph 10s、brand 10s、armory 10s、新 4  套 node 15s/套、pytest 60s、smoke 30s、browser:buttons 300s。

## 六、退出码与错误分类

引擎按 item 结果聚合：

| 退出码 | error_class | 触发条件 |
|---|---|---|
| 0 | `null` | 所有选中项 PASS（warnings 不阻断） |
| 3 | `gate` | 任一项退出 3（如 button-e2e 按钮覆盖门禁、selfcheck、未知 item/路径选择失败）或 `--self-test`/`--pre-push-check` 失败 |
| 2 | `env` | 任一项退出 2（缺 Playwright/Pillow、浏览器无法启动、命令无法启动等环境错误） |
| 1 | `fail` | 其他项失败（断言失败、timeout、非 0 退出） |

优先级：gate > env > fail。单项退出码即对应子命令自己的退出码（如 `button-e2e.py` 的 0/1/2/3）。

## 七、基线治理与 LEDGER

### 7.1 难度基线 `tools/verify/baselines/difficulty.json`

- 结构（`version: 1`，键序确定性）：`profiles`（`["normal","weak","strong"]`）、`stages`（各档代表关列表）、`seeds`（各档 seed 列表）、`tolerances`（`{elapsed:0.2, minHp:0.15, teamPower:0.08}`）、`metrics`（键 `<profile>:<stage>:<seed>` → `{win, elapsed, minHp, deaths, teamPower}`）。
- 普通运行（`node tools/difficulty-test.js`）：模拟结果与基线比较，断言 win 不回退（基线胜则必须仍胜）、elapsed ±20%、minHp ±0.15、teamPower ±8%；基线缺失直接退出 1 并打印
  `bash tools/verify.sh --update-baselines --area difficulty --reason "调整原因"`。
- 更新：`bash tools/verify.sh --update-baselines --area difficulty --reason "..."`（内部调用 `node tools/difficulty-test.js --write-baseline`）；单独更新也可直接 `node tools/difficulty-test.js --write-baseline`（不写台账，不推荐）。

### 7.2 视觉基线 `tools/verify/baselines/visual/`

- `manifest.json` 结构：`{version: 1, viewport: {width: 390, height: 844}, shots: {<screen>: {file: "<screen>.png", sha256: "..."}}, env: {ua: "<浏览器 UA>"}}`；只包含确定字段，不写入时间 / commit 等易变信息。10 屏：`home, atlas, bag, profile, inn, world, gacha, wardrobe, codex, dungeon`。
- 截图与比较（`tools/e2e/visual.py` `check_baseline()`）：当前截图写 `.artifacts/button-e2e/visual/current/<screen>.png`；
  - 普通运行：校验 manifest 存在、PNG sha256 与 manifest 一致、尺寸 390×844；**基线缺失直接失败**（断言消息含
    `bash tools/verify.sh --update-baselines --area visual --reason "更新原因"`）；
  - UA 与 manifest 一致：严格比较，逐通道差 >24 记为差异像素，差异率 ≤1.0%；
  - UA 不同：降级为 32×32 块统计组合阈值——块平均通道差均值 ≤12 且强差异块（单块最大通道差 >48）占比 ≤3%（错误页面最近似 `profile vs codex` 为 mean 15.14 / 4.98%，可稳定拦截；仅浏览器版本差异实测 mean ≤0.42 / 0%）；print `WARN ` 行（含 mean/max/强差异块占比与 UA）并写入 `h.warnings`，不静默跳过。视觉基线依赖 CJK 字体：CI 已安装 fonts-noto-cjk/-extra、fonts-noto-color-emoji、fonts-arphic-ukai/uming、fonts-droid-fallback；缺字体环境可能触发失败，需补装字体包；
  - `XY_UPDATE_BASELINES=1`：写基线 PNG 到 `tools/verify/baselines/visual/<screen>.png` 并更新 manifest（不比较）。
- 更新：`bash tools/verify.sh --update-baselines --area visual --reason "..."`（内部 `XY_UPDATE_BASELINES=1 python3 tools/button-e2e.py --case verify_visual_elements`）；`--area all` 同时更新难度与视觉。

### 7.3 台账 `tools/verify/baselines/LEDGER.md`

`--update-baselines` 成功后自动追加一行（文件不存在时自动建表头）：

```markdown
# 验证基线更新台账

| date | area | reason | owner | short_sha |
|---|---|---|---|---|
| 2026-12-21 | difficulty | initial baseline | zhaozhang | a431ac6 |
| 2026-12-21 | visual | initial baseline | zhaozhang | a431ac6 |
```

- `date` 为更新当天（`YYYY-MM-DD`），`area` 为 `difficulty`/`visual`/`all`，`reason` 为必填原因（单元格内空白折叠、`|` 转义），
  `owner` 默认当前 `$USER`（可用 `--owner`），`short_sha` 为当时 `git rev-parse --short HEAD`（无提交时 `unknown`）。
- 基线文件与台账必须一起提交评审；更新基线务必写清原因（如「难度数值调整」「新增屏幕」）。

## 八、每次修改必跑：钩子安装

架构约定的本地钩子（由 ops 落地在 `.githooks/`，脚本均 `chmod +x`）：

| 钩子 | 内容 | 触发 |
|---|---|---|
| `.githooks/pre-commit` | `bash tools/verify.sh --fast`（≤60s：语法 + 4 套领域 node + selfcheck） | 每次提交 |
| `.githooks/pre-push` | `python3 tools/verify.py --pre-push-check` | 每次推送 |

安装（每个克隆一次）：

```bash
git config core.hooksPath .githooks
```

`--pre-push-check` 读取 `.artifacts/verify/latest.json` 指向的报告，要求：

1. 存在 `latest.json` 且指向的报告可读；
2. `verdict == "PASS"`；
3. `git_head == 当前 HEAD`（报告必须针对当前提交）；
4. `dirty == false`（工作区干净——先提交再跑验证）；
5. `mode ∈ {changed, full}`（`--fast` 或 `--profile apk` 的报告不能顶替）。

不满足时退出 3 并打印原因与修复命令（如 `bash tools/verify.sh --changed` 或 `--full`，提交后再跑）。
因此推荐流程：改完 → `bash tools/verify.sh --fast` → 提交 → `bash tools/verify.sh --changed`（或 `--full`，涉及 `demo/**` 必须全量）→ 推送。

## 九、CI 与 APK

- **CI**（`.github/workflows/deploy.yml` 的 `test` job）：安装 `server/requirements.txt` 与 `server/requirements-dev.txt`（含 `playwright==1.55.0`、`pillow==11.0.0`），并安装视觉基线所需中文字体（`fonts-noto-cjk`、`fonts-noto-cjk-extra`、`fonts-noto-color-emoji`、`fonts-arphic-ukai`、`fonts-arphic-uming`、`fonts-droid-fallback`）后，单步执行
  `bash tools/verify.sh --full --profile ci`（取代原先逐条 JS/node/pytest/smoke/button-e2e 步骤）；失败则 `publish` job 不执行。
  产物上传 `actions/upload-artifact@v4`（`if: always`）：`.artifacts/verify` 与 `.artifacts/button-e2e`（报告、失败截图）。
- **APK**：`app/package.json` 的 `verify:apk` = `python3 ../tools/verify.py --full --profile apk --root www`；
  `build:android` 在 `gradlew assembleDebug` 后执行 `npm run verify:apk`（替换原 `npm run verify:buttons`），对同步进 APK 的 `app/www` 做全量浏览器套件（含 72 用例、按钮覆盖门禁、3D/显示审计；基线缺失或覆盖门禁失败即构建失败）。原 `verify:buttons` 保留可单独复跑。
- 与 `app/package.json` 的 `verify:buttons`（`python3 ../tools/button-e2e.py --root www`）的关系：`verify:apk` 是统一入口包装，最终仍执行同一个 `tools/button-e2e.py --root <root>`（matrix 的 `browser:buttons` 项追加 `--root`）。

## 十、排错

| 现象 | 原因 / 处理 |
|---|---|
| `selfcheck FAIL` / 退出 3 | matrix schema 不合法或影响面 fixture 失败；跑 `python3 tools/verify.py --self-test` 看具体项；不要绕过，修 `matrix.json` 或引擎 |
| `--changed` 强制 full（`forced_full_reason=protected:...` 或 `unknown:...`） | 改动命中受保护路径（`tools/verify.py`、`tools/verify/**`、`tools/verify.sh`、`.github/**`、`.githooks/**`、`app/**`）或未知路径；属预期设计。若是新模块路径，应在 `matrix.json` 给相关 item 的 `paths` 补 glob |
| `node:difficulty` 退出 1 且提示 `--update-baselines` | `tools/verify/baselines/difficulty.json` 缺失（首跑）或数值超出漂移带；若为预期调整，运行 `bash tools/verify.sh --update-baselines --area difficulty --reason "原因"` 并在评审中说明；否则排查真实回归 |
| `verify_visual_elements` 失败提示基线缺失 | 运行 `bash tools/verify.sh --update-baselines --area visual --reason "原因"` 生成 `tools/verify/baselines/visual/*.png` 与 `manifest.json` |
| 视觉基线比较失败（差异率 >1.0%） | 看 `.artifacts/button-e2e/visual/current/<screen>.png` 与基线对比；真实 UI 改动需评审后更新基线；动画抖动应改截图时机（等视图稳定 / reduced_motion），不得放宽阈值 |
| 日志/报告出现 `WARN 视觉基线降级比较（UA 不一致）` | 本机 Chrome 版本与 manifest 记录 UA 不同，降级为 32×32 块均值 ≤12 且强差异块（>48）占比 ≤3%；CI 已安装中文字体消除缺字差异。更新基线会在新 UA 下重写 manifest；建议 Docker/CI 同版本浏览器 |
| 对比度 3.0–4.5 的 `WARN visual[...]` | 非阻断 warning，会进 `h.warnings` 与报告 `warnings`；建议后续提高配色对比度。低于 3.0 为致命 issue，会直接失败 |
| `browser:buttons` 退出 3（覆盖门禁） | 全量运行发现新按钮未点击；在 `tools/e2e/cases_*.py` 中用真实 `h.click(key)` / `click_disabled(key)` 覆盖（见 `docs/button-e2e.md` 扩展指南），不得改旧用例跳过 |
| `browser:buttons` 退出 2 | 缺 Playwright / 无法启动 Chrome / 找不到 `index.html`；参考 `docs/button-e2e.md`（`XY_E2E_CHROME`、`--root`） |
| 视觉工具报缺 Pillow | 安装 `pip install pillow`（`server/requirements-dev.txt` 已固定 `pillow==11.0.0`）；缺 PIL 时 `pixel_stats`/`check_baseline` 抛出明确错误，`verify_3d_quality` 失败、`verify_visual_elements` 环境错误 |
| `node:brand` / `browser:buttons` 报 `error_class=env`（日志含「缺少 playwright」或「缺少 Pillow」） | **环境**失败而非断言失败：默认 shell 激活了不含 playwright/Pillow 的解释器（如 `server/.venv`）。用 `PATH=/opt/miniconda3/bin:$PATH bash tools/verify.sh …` 重跑并在报告中保留两次结果；禁止放宽阈值 / 跳过用例（见第一节「python 解释器前置」） |
| `pre-push-check FAIL（exit 3）` | 按打印原因处理：未跑验证 → 跑 `--changed`/`--full`；`dirty=true` → 提交后重跑；`git_head` 不一致 → 对新 HEAD 重跑；`mode=fast` → 换 `--changed` 或 `--full` |
| `WARN item_budget_over` / `mode_budget_over` | 只提示不失败；若持续超预算（如浏览器套件 >300s），排查用例超时/等待，保持全量 `browser:buttons` ≤300s |
| 报告里 `error_class=timeout` | 该项超过 `timeout_s` 被终止；看 `logs/<safe-id>.log`（如 `browser-buttons.log`）最后输出定位（如浏览器用例卡在 wait_js） |

## 十一、扩展指南

1. **新增矩阵项**：在 `tools/verify/matrix.json` 的 `items` 追加对象（必填 `id, title, cmd, areas, paths, budget_s, timeout_s`；
   可选 `fast: true`、`browser: true`、`profiles`；要求 `timeout_s > budget_s > 0`）。改完跑 `python3 tools/verify.py --self-test` 与 `--list`。
   新领域需同时在 `areas` 与 `areas` 说明中登记，并保证至少一个非 apk-only 项覆盖。
2. **新增浏览器用例**：在 `tools/e2e/cases_*.py` 用 `@case("名称", "fixture", "说明", timeout=...)` 注册，并在 `tools/e2e/cases.py` 的
   `load_all()` 中 import 新模块；需要新存档状态在 `tools/e2e/fixtures.py` 增加 fixture。跑 `python3 tools/button-e2e.py --case <名称>` 调试，
   再跑全量确认 0 未覆盖；同步 `docs/button-e2e.md` 与 `wiki/Testing.md` 的用例计数。
3. **新增显示审计屏幕**：在 `tools/e2e/cases_visual.py` 的 `SCREENS` 与导航序列中加屏幕，调用 `visual.audit_elements(h, name)` 与
   `visual.check_baseline(h, name)`；运行 `bash tools/verify.sh --update-baselines --area visual --reason "新增 <screen> 基线"` 更新 10→N 屏基线与 manifest。
4. **新增 node 领域测试**：在 `tools/` 新建 `xxx-test.js`（纯 node、确定性，不依赖网络/DOM 真实实现），在 `matrix.json` 中登记
   `node:xxx`（如需进 `--fast` 标 `fast: true`）；大耗时用例不要标 fast。
5. **调整难度模型 / 阈值**：改 `tools/difficulty-test.js` 的 profile 或硬断言需同步 `matrix.json` 描述与本文档；若只是数值随版本变化，
   走 `--update-baselines --area difficulty --reason "..."` 并在 LEDGER 留痕。
6. **接入新钩子/CI 步骤**：钩子只调用统一入口（`--fast` / `--pre-push-check`），CI 只调用 `--full --profile ci`；
   不要在 workflow 里复制逐条命令，否则计数与 matrix 会漂移。

## 十二、与 button-e2e 的关系

- `browser:buttons` 矩阵项就是 `python3 tools/button-e2e.py`（全量 72 用例，按钮发现=点击覆盖门禁，退出码 0/1/2/3）。
  verify 引擎负责调度、超时/预算、日志收集与报告汇总；e2e 自身的断言、按钮 key 归一化、fixture、mock 由 `tools/button-e2e.py` 与
  `tools/e2e/` 实现（详见 `docs/button-e2e.md`）。
- 新增的四个浏览器用例也在同一套件内：`verify_play_core_loop`、`verify_play_corrupt_save`（可玩性/核心循环/坏档恢复）、
  `verify_3d_quality`（3D 诊断/像素/帧差/resize/回退）、`verify_visual_elements`（10 屏逐元素显示审计 + 视觉基线）。
- `tools/e2e/visual.py` 提供 `audit_elements`（显示审计）、`check_baseline`（截图基线）以及被 3D 用例复用的 `pixel_stats` / `frame_diff`；
  `verify_3d_quality` 的帧截图写到 `.artifacts/button-e2e/visual/current/3d_frame_{a,b}.png`（临时产物，不入库）。
- e2e 的 `WARN ` 行（对比度 warning、视觉 UA 降级等）会被 verify 引擎收集进报告 `warnings`；`h.warnings` 同时写入
  `.artifacts/button-e2e/report.json` 的逐用例结果。
- 更新视觉基线走统一入口 `--update-baselines --area visual`（等价于 `XY_UPDATE_BASELINES=1 python3 tools/button-e2e.py --case verify_visual_elements` 加台账）；
  单独更新 PNG 而不写台账不推荐。

## 十三、当前实测基线（最旧条目 2026-12-22，最新条目 2026-12-23 QA R5 docs-only 返工；最近一次全量门禁 = QA R4 run `20261223-213544-2142234` 26/26 PASS）

- 矩阵：28 项（node 24 项 + syntax + pytest + smoke + browser:buttons）；`--fast` 5 项。
- **仓库级声明（PM 裁决，评审 m7/其他）**：`--fast` 的选择集只有 `fast: true` 的 5 项（`syntax` + `node:difficulty` / `node:time` / `node:playability` / `node:field3d`），**不含 `node:ring` / `node:armory` / `node:effect` / `node:glyph`**；因此刀轮/兵典/特效/图字相关的证据**只认 `--changed`（命中 `paths` 时）或 `--full`**，`--fast` 通过不得被引用为这些套子绿色的证据（`.githooks/pre-commit` 跑 `--fast` 仅为秒级快筛，真正的拦推门禁是 `.githooks/pre-push` → `--pre-push-check` 要求 `mode=full`）。
- `browser:buttons`：72 用例全过（上一基线 67 + 本次副本单副本 12 档新增 5：`dungeon_segments_back`/`dungeon_migrate`/`dungeon_unlock_alt`/`dungeon_max_zero_all_disabled`/`dungeon_high_segments`），283/283 按钮已点击（旧双副本 `garden`/`forge` 键替换为单副本 `do:tier-seg-0/1/2` + `do:fight-0..11` + `do:sweep-0..11`，268→283）、未覆盖 0、`dungeon` 流 27（12→27）、`profile` 流 7、833 步、3055 断言、全量耗时 220.5s（220542ms，run 20261222-1457-dungeon-every-10-levels 工作区实跑，`.artifacts/button-e2e/report.json`；**当前唯一权威基线 = QA R4 全量复跑 72 / 283 / 0 / 838 步 / 3506 断言（run `20261223-213544-2142234`、`git_head=3c04de4`、`dirty=false`、26/26 PASS、240.12s），见下「QA R4 复跑」条目；ops 的 APK 内嵌 `verify:apk` 补跑（`git_head=5fbdb95`）为历史并列值 3506**）；`verify_visual_elements` 15 步 / 101 断言（5584ms；10 屏差异 home/atlas/bag/profile/inn/world/gacha/wardrobe/codex 0/329160、dungeon 1/329160，UA 一致 ≤1.0%，致命问题 0 / 对比度 warning 11）；`dungeon.png`（17.203%）与 `inn.png`（0.168%）基线随官方命令刷新（`LEDGER.md` +1 行，`6d2514b`；另 4 屏 atlas/gacha/wardrobe/profile 为官方 update 分支重渲染亚阈值噪声，未手改，详见 `docs/button-e2e.md`）。逐项实测数字见 `docs/button-e2e.md` 第六节与 `wiki/Testing.md`。
- 本 run `verify --full`（`bash tools/verify.sh --full`，run `20261222-170032-3085767`，`git_head=6d2514b`、`dirty=true`）：**25/25 PASS、总耗时 236.82s（`browser:buttons` 218.36s，e2e 内部 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / 3055 断言 / 220.5s）、退出码 0、warnings 23（playability 12 条已知 GAP + 视觉对比度 11 条）**；五领域聚合：difficulty 5/5（7.67s）、playability 13/13（219.6s）、time 4/4（224.28s）、3d 3/3（218.48s）、display 11/11（221.81s）、foundation 12/12（16.14s）；报告 `.artifacts/verify/20261222-170032-3085767/report.json`。`--pre-push-check` 当前因 `dirty=true` 退出 3（预期；PM 提交后需在干净树重跑 `--full`）。历史记录：clean 树复核 run `20261222-135709-2412767` 25/25 PASS、211.12s（`dirty=False`）；run `20261222-161353-2849867` 曾因并行未提交历练改版 24/25（`browser:buttons` FAIL，已随本 run 合并实现消解）。
- 护法圈缩圈/视觉居中/触圈叮噹声轮（run `20261222-1705-ring-foe-center-ding`，worktree `feat/ring-foe-center-ding`，`git_head=7a5572b`、`dirty=true`）：全量 e2e **72/72 用例、283/283 按钮、0 未覆盖、833 步、3059 断言（3055→3059，+4）、314.97s（314970ms，与另一 e2e 进程并发）、退出码 0**（`battle_ring` 6 步 / 28 断言 / 3762ms、`battle_3d_smoke` 4 步 / 24 断言、`music_flow` 17 步 / 64 断言、`verify_3d_quality` 2 步 / 44 断言、`verify_visual_elements` 15 步 / 101 断言 10 屏差异 0）；node 回归 21/21 通过（`ring-test.js` 新增 §14 `testFormationGeometry`、§13 `testRingDing`；`battle-test.js` 无 SEED 多 seed 81 关）、`bash tools/check-js.sh` OK、`bash tools/verify.sh --fast` 5/5 PASS（3.29s、warnings 12）、`server` pytest 19 passed、`bash tools/smoke.sh` PASS；难度基线经官方命令刷新（`LEDGER.md` +1 行 difficulty，owner `zhaozhang`、7a5572b；与 HEAD 基线对比 36 字段变化，elapsed 最大 +8.0%、`teamPower` 不变、minHp 最大变化 `normal:51:15` 0.330→0.494）；未跑 `--full`（留待干净树）。
- 圈沿刀轮（run `20261223-1338-orbit-blades-proposal`，worktree `feat/orbit-blades-456`，基线 `c13f5d5` + 生产 `6ceefac`/`2d09dad`/`8227b43`/`aa4368d`，缺陷暴露期历史记录）：图集 **86→90 帧**（新增 `bladeMoon`/`bladeFang`/`bladeCleaver`/`bladeArc`，仍 10×9 / 1920×1728，`index.html`/CSS/JS 文件数不变）；`bash tools/verify.sh --fast` **5/5 PASS、exit 0（2.97s，run `20261223-162350-1337454`）**；`bash tools/verify.sh --full --profile ci`（三个 test/docs 提交后的干净树 run `20261223-162613-1347958`，`git_head=35ddaed`、`dirty=false`）**26 项 25 PASS / 1 FAIL（仅 `node:ring`）、总耗时 238.28s、退出码 1、warnings 23、六领域聚合 display 11/12 与 foundation 12/13（失败同为 `node:ring`）；该 FAIL 已由生产提交修复，同口径现 26/26 PASS（见下一条）**：`browser:buttons` **PASS 218.24s**（e2e 内部 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / **3122 断言**）、`pytest:server` 19 passed、`smoke` PASS、其余 22 项全 PASS；`node:ring` 当时的 FAIL 来自新增 §17/§19 拦截的两项生产缺陷（DEF-B reduced 下 `blades.spikes`/`exits` 未按架构归零、实测 spikes=2 / exits=1；DEF-C D 段残光永不绘制，`contactFx` 早退条件过宽使残光分支成死代码），按 QA 角色纪律不删断言、不弱化，如实上报 verdict=FAIL；**DEF-B 与 DEF-C 均已由生产提交 `8227b43` 修复**（`contactPlan` 火花与残光两处选槽加 `!bladeReduced` 门、`contactFx` 早退收敛为「仅 `bladeFx` 无条目」才清 `touchFx` 并先发残光），另按 PM 裁决由 `aa4368d` 给 boss tick 扩散环（`contactFx` 的 `seal`）补 `!bladeReduced` 门；**DEF-D 已明确口径：`blades.spikes`/`exits` = 本帧获槽数（≤3 / ≤2），实发还受 `blits ≤ 58` 同帧预算截断**；`bash tools/verify.py --pre-push-check` 当时实测 **exit 3**（拒绝理由逐字：`verdict='FAIL'（要求 PASS）` + `存在未通过 item`），`git push -u origin feat/orbit-blades-456` 被 `.githooks/pre-push` 拒绝（未使用 `--no-verify`、未跳过钩子）；该拦截已随 `8227b43`/`aa4368d` 修复解除（历史取证的 run id / 结论已回填本文第十三节后续条目与 `docs/button-e2e.md`；QA 阶段工作记录属流水线临时产物、不入库，不作为入仓文档引用）；`node:armory` PASS（9 用例 / 13315 断言）、`node:effect` PASS（执行断言 323，基线 301）、`node:glyph` PASS（图集 90 帧口径）。性能（AC-5）：真实战斗循环 `XY.Field.draw` 单帧 CPU 均值 HEAD **1.883ms** vs `c13f5d5` **1.796ms**（best-of-3 1.714 vs 1.771ms）、rAF 间隔均值 16.889ms vs 16.761ms（受 vsync 钳制），比值 **≈1.05×** ≤ 1.10×；同帧实测 `blades.blits` 32–39 ≤58、`count` 12 ≤14。报告 `.artifacts/verify/20261223-162613-1347958/report.json`（`latest.json` 指向同一路径）；提交前 dirty 树首轮 run `20261223-160518-1219258` 结果一致（25 PASS / 1 FAIL、239.17s、`browser:buttons` 217.59s / 3122 断言）。
- 圈沿刀轮 QA 收口轮 R2（2026-12-23，worktree `feat/orbit-blades-456`，`git_head=c23353c`，本轮测试与断言补强已提交 `5f7dc0b`（本条为该 HEAD 工作树实测，文档改动随后入库））：`bash tools/check-js.sh` OK；五套 node 全 exit 0——`node tools/ring-test.js` 21 段 / **110838** 断言（既有 14 段 109627 + 新增 7 段 1211：§15 156 / §16 364 / §17 80 / §18 26 / §19 77 / §20 8 / §21 500）、`node tools/armory-test.js` 9 用例 / **13439**（A9 已删除「首遍懒建数 `warmNew` 可从等式扣除」例外 → mount 后 draw 期 `document.createElement` 增量严格 0：首帧 0 块 + 两遍各 120 帧 0/0 块；`drawImage` 单帧峰值 **134** ≤ `PERF_CEIL=135`（= 基线 77 + 预算 58，架构 C1 不变）、余量 1）、`node tools/effect-test.js` 323、`node tools/glyph-test.js` 14 / 5601、`node tools/field3d-test.js` 108；基线对照（`c13f5d5` 独立 worktree 实跑）：`ring-test` 14 段 / 109626、`armory-test` **12749**、`effect-test` **301**、`glyph-test` **5601**（增量 **0**）、`field3d-test` 108——此前记录的 armory 12691、glyph 5599→5601（+2）实为「新测试跑旧代码」的失败态计数，已按实测重写；`python3 tools/button-e2e.py` 全量 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / **3132** 断言（3122→3132，+10：`battle_ring` 60→65、`battle_3d_smoke` 53→58）/ 237.21s / exit 0；`bash tools/verify.sh --fast` **5/5 PASS**（run `20261223-190202-1795055`、2.75s、warnings 12；选择集 = `syntax`/`node:difficulty`/`node:time`/`node:playability`/`node:field3d`，**不含 `node:ring`/`node:armory`/`node:effect`/`node:glyph`/`browser:buttons`**，再次印证上条仓库级声明）；`bash tools/verify.sh --changed` 首轮 run `20261223-190205-1795420` **25/26 PASS / 1 FAIL**——失败项 `browser:buttons` 的 `exit_code=-15`（SIGTERM，本机内存/交换分区耗尽下的环境中断，跑到 71/72 用例，228.29s），**非断言失败**（同一套件在本轮独立全量实跑中 72/72 PASS、3132 断言、exit 0），已记录不弱化；性能复测（AC-5 第 3 条，**非降级真实浏览器**口径）：headless chromium 390×844、`reduced_motion=no-preference`、`battle_full` 三倍速满编，包装 `XY.Field.draw` 采样，HEAD 与 `c13f5d5` 各 6 轮 × 110 帧同脚本：单帧 CPU 均值 **1.9552ms vs 1.8946ms = 1.032×**（轮间 best 1.043× / worst 1.049×）、rAF 间隔 16.851ms vs 16.666ms = 1.011×，同帧 `blades.blits` 46–50 ≤58、`count` 12 ≤14、`spikes` 0–3、`reduced=false` → **≤ 1.10× 阈值，不触发架构 R1 降级**；reduced-motion 浏览器侧取证：`battle_ring`/`battle_3d_smoke` 快照 `reduced=true`、`blades.spikes=0`/`exits=0`/`wheel.trail=0`、`foeRings[].preQ` 恒 0、`foeRings[].spark` 实发 0 枚，已由打印升级为硬断言。本条之后的收口门禁（文档提交后的干净树 `bash tools/verify.sh --full --profile ci`、`python3 tools/verify.py --pre-push-check`、`git push`）run id 与结论已回填本文第十三节后续条目与 `docs/button-e2e.md`「当前基线」（文档提交时无法预写包含自身那次 HEAD 的 run id，准入判定以 `.artifacts/verify/latest.json` 四字段 + `--pre-push-check` 退出码 0 为准）。
- 圈沿刀轮返工收口（2026-12-23，worktree `feat/orbit-blades-456`，干净树 `git_head=aa4368d`、`dirty=false`）：`bash tools/verify.sh --full --profile ci` **26/26 PASS、总耗时 227.28s、退出码 0、warnings 23**（run `20261223-170359-1481347`，报告 `.artifacts/verify/20261223-170359-1481347/report.json`）；六领域聚合 difficulty 5/5（8.92s）、playability 13/13（208.98s）、time 4/4（214.61s）、3d 3/3（207.78s）、display 12/12（211.63s）、foundation 13/13（17.13s）；`node:ring` PASS 0.68s（**21 段 / 110501 条断言全绿**，§19 现打印「实测 spikes=0、exits=0」，§21 `blits` 峰值仍恰 58）、`node:armory` PASS 0.39s（9 用例 / 13315 条）、`node:effect` PASS 0.07s（323 条）、`node:glyph` PASS 0.30s（14 项 / 5601 条，图集 90/10/9/1920×1728）、`node:field3d` PASS 0.04s（108 条）、`pytest` 19 passed（5.28s）、`smoke` PASS（1.90s）、`browser:buttons` PASS 207.67s（e2e 内部 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / **3122 断言**；独立计时 206656ms）；`bash tools/verify.sh --fast` 5/5 PASS（run `20261223-170323-1480066`、2.57s、warnings 12）、`bash tools/check-js.sh` OK；e2e 定向复跑 `python3 tools/button-e2e.py --case battle_3d_smoke --case battle_ring` 2/2 通过（53 / 60 断言），reduced 快照 `wheel.trail=0`、`spikes=0`、`exits=0`，`[blades][DEF-B]` 重现证据行不再打印；图集口径 **90 帧 / cols 10 / rows 9 / 1920×1728**，我方圈沿为 4/5/6 刀等级档刀轮（`bladeWheel`）+ 四人本命飞刀 8 把，敌方兵械环与武器图集（`blitW`/`WMAX=26`，实测恒 20）不变。
- v0.4.30 APK 构建内嵌 `verify:apk`（`--full --profile apk`，仅 `browser:buttons`）：首包 run `20261222-143455-2515499` 1/1 PASS、204.65s、`git_head=f4521a8`；glyph 修复（`5ab2f81`，`glyph-test` 14/14、`brand-test` 42/42/159 断言）重建后 run `20261222-145524-2566676` 1/1 PASS、220.22s、exit 0、warnings 11（视觉对比度非阻断）、`git_head=5ab2f81`、`root=app/www`（e2e 64/64 / 269/269 / 789 步 / 2630 断言 / 219.1s）。
- 难度基线：`tools/verify/baselines/difficulty.json`（normal 5 关 × 3 seed + weak/strong 3 关 × 1 seed，共 21 条 metrics）。
- 视觉基线：10 张 PNG（390×844）+ `manifest.json`；基线环境 UA 为 HeadlessChrome 133 Linux。
- 台账：`tools/verify/baselines/LEDGER.md` 含 difficulty / visual 多条更新记录，最新一条为 2026-12-22 difficulty「护法圈 r0 32→24/rmax 45→36/pad 8→4 缩圈 + ringRadius 不变量(far+pad 下限) + 雁行翼位内收(46,34/46,68) + 影袭绕后一次性锁存，触圈/DPS 与 minHp 预期变化」（owner zhaozhang，短 sha 7a5572b）；上一条为 2026-12-22 visual「副本合并为单副本 12 档：历练页 3 段分段/12 档行/装备掉率 chip 与客栈 NPC sub 变更（run 20261222-1457-dungeon-every-10-levels）」（owner qa-agent，短 sha 6d2514b）。
- v0.4.31 发布构建（run 20261222-1448-auto-stage-chain，release `9cfab99`；历史记录，当时基线 67 用例 / 268 按钮 / 2702 断言，当前基线见上）：clean worktree `CI=true npm run build:android </dev/null` 成功（日志 `.artifacts/build-android-0.4.31.log`），内嵌 `verify:apk`（`--full --profile apk --root www`）run `20261222-163738-2949954`：1/1 PASS、231.00s、exit 0、warnings 11、`git_head=9cfab99`、dirty=false；e2e **67/67 用例 / 268/268 按钮 / 0 未覆盖 / 790 步 / 2702 断言**（2701→2702，+1，`BRAND_LOG` 第 5 条使 `brand_about` 109→110）；`brand_about` 11 步 / 110 断言 / 3890ms、`brand_recovery_no_logo` 0 步 / 6 断言 / 499ms、`verify_visual_elements` 15 步 / 101 断言 / 5835ms（10 屏致命 0 / 对比度 warning 11）；APK `dist/xiyou-0.4.31.apk` 11,572,757 B / SHA-256 `b0f18d4e696203c62d31822de728ec3bcd25484d753c2ed9edbaba24acb6406e`（aapt versionCode=43 / versionName=0.4.31；包内 data.js=0.4.31、ui.js autoNext=0、BRAND_LOG 5 条）；报告归档 `.artifacts/verify/20261222-163738-2949954/`（自 clean worktree 复制）。
- v0.4.31 clean worktree `verify --full --profile ci`：run `20261222-164202-2988248`（`git_head=9cfab99`）25/25 PASS、254.33s、warnings 23、dirty=false；`origin/master` 前进至 `3f0225f` 后 clean merge 得 `ba04cb4`，run `20261222-164650-3026551`（`git_head=ba04cb4`）25/25 PASS、226.95s、warnings 23、dirty=false（areas difficulty 5/5、playability 13/13、time 4/4、3d 3/3、display 11/11、foundation 12/12；e2e 67/268/790/2702）；push `3f0225f..ba04cb4` 后 CI `ci-cd` run #99（id 51015078516）test/publish 全绿，Release `deploy-99-1-ba04cb4`，autodeploy 17:08:49 CST 部署完成（`version.json=ba04cb4`）；公网 `/xiyou/js/ui.js` 28,679 B 与 clean 同 SHA、`/xiyou/js/data.js` 0.4.31、`/xiyou/api/v1/health` 200；真机 Redmi 9435294a `adb install -r` Success、versionCode=43 / versionName=0.4.31、截屏 `.artifacts/phone-v0431.png`（3,864,352 B，1080×2400）。该轮 C3 文档回填（`edee7c4`，原分支 `docs/v0.4.31-release`）未入 master，由 run `20261222-1835-auto-chain-verify`（ops-agent S3）手工并入 `xiyou-journey/deploy-plan.md` §44 / `docs/button-e2e.md` / `docs/verification.md` / `wiki/Testing.md` 四文件，仅文档。
- **QA R4 复跑（2026-12-23，worktree `feat/orbit-blades-456`，干净树 `git_head=3c04de4`、`dirty=false`，v0.4.35 递进后口径修正轮）**：`bash tools/verify.sh --full --profile ci` **26/26 PASS、240.12s、退出码 0、warnings 23**（run `20261223-213544-2142234`，报告 `.artifacts/verify/20261223-213544-2142234/report.json`）；`browser:buttons` 220.69s（e2e 内部 **72 用例 / 283 按钮 / 0 未覆盖 / 838 步 / 3506 断言**）、`pytest` 19 passed、`smoke` PASS、22 套 node 回归全 PASS（`node:ring` 0.71s / 21 段 110838 断言、`node:armory` 0.46s / 9 用例 13439 断言、`node:effect` 0.07s / 323 断言、`node:glyph` 0.29s / 14 项 5601 断言、`node:brand` 0.26s / 42 项 169 断言、`node:field3d` 0.04s / 108 断言）；`bash tools/check-js.sh` OK、`python3 tools/glyphs-build.py --check` OK（`chars=1061 raw=618632 gzip=219442`）。红线：`git grep -c "86 帧" -- wiki/ demo/js/` = 0；`field.js` `Math.random`/`XY.Sound`/`armoryRing`/`shadowBlur` = 0、`new Path2D` = 2。包体等价：`git diff --stat 5fbdb95..HEAD -- demo app deploy` 为空 ⇒ 已上架 `dist/xiyou-0.4.35.apk`（11,655,042 B / `60018c56…b350`）等价于最终 HEAD；公网 curl 复核 /xiyou-dl/xiyou-0.4.35.apk 200/11,655,042 B、/xiyou-dl/xiyou-0.4.34.apk 200/11,139,741 B（还原到位）。本条之后的 docs-only 提交（QA R4 / R5 文档修正）自身门禁 run_id 记在本 run 的 QA 阶段记录（流水线临时产物，不入库）；仓库内准入判定以 `.artifacts/verify/latest.json` 的 `verdict` / `git_head` / `dirty` / `mode` 四字段 + `python3 tools/verify.py --pre-push-check` 退出码 0 为准。
- v0.4.35 verify:apk 补跑（2026-12-23，worktree `feat/orbit-blades-456`，`git_head=5fbdb95`、`dirty=false`，`cd app && PATH=/opt/miniconda3/bin:$PATH npm run verify:apk`）：**1/1 PASS、217.08s、exit 0、warnings 11**（run `20261223-210340-2087945`，报告 `.artifacts/verify/20261223-210340-2087945/report.json`）；e2e **72/72 用例 / 283/283 按钮 / 0 未覆盖 / 838 步 / 3506 断言 / 217s**（3122→3506，+384：合并 `origin/master` 后 BRAND_LOG 9 条使 `brand_about` 113→114，路径新增+279 来自 merge 引入的功能用例 `skill_*`/`talisman_*`/`dungeon_talisman_drop`/`about_brandlogs9`/`settings_voice_lang`/`inn_npc_teach_skill` 等贡献的断言增量；833→838 步，+5 步对应 `brand_about` 多渲染 1 条日志）；`brand_about` **11 步 / 114 断言 / 3463ms**、`verify_visual_elements` 15 步 / 101 断言（10 屏致命 0 / 对比度 warning 11）；`report.json` `summary` 字段确认。包内核验 aapt：versionCode=47 / versionName=0.4.35 / `xyz.makefuturable.xiyou` / label=一路向西；unzip data.js=0.4.35、BRAND_LOG 9 条首条护法刀轮、`battle.js` cmp 与 HEAD 逐字节相同、12 webp SHA-256 匹配、glyphs.js 618,632 B。APK `dist/xiyou-0.4.35.apk` **11,655,042 B** / SHA-256 `60018c56a801cdf172799f30a741abcade6c8da41f8ca13fdfb22f031710b350`。
- **QA R5 返工（2026-12-23，docs-only，`feat/orbit-blades-456`）**：仅改文档，不改 `demo/**`、`tools/**`、`app/**`、`deploy/**` 与版本号（`git diff --stat 8a834ac..HEAD -- demo app deploy tools` 为空 ⇒ 已上架包体与 e2e 输入不受影响）。三项内容：RW-1 复核并**撤回** `xiyou-journey/deploy-plan.md` §50 的「自动部署不是 systemd timer 而是常驻进程」错误结论（实测 `~/.config/systemd/user/xiyou-autodeploy.timer` `OnBootSec=45s`/`OnUnitActiveSec=60s`/`AccuracySec=10s` → `xiyou-autodeploy.service`（`Type=oneshot`），journal 每 60s 成对 Starting/Finished；`ps` 只在 oneshot 执行窗口内出现存活数秒的脚本实例（父进程为 `systemd --user`），无常驻守护（**窗口内的 `ps` 命中不可当作「常驻进程」证据，采样须同时记录 `systemctl --user is-active` 状态**）；假阴性根因 = `systemctl list-timers` 未加 `--user`）；RW-2 清除入仓文档中指向 gitignored 流水线产物的文件名引用（统一改为「本 run 的 QA/ops 阶段记录（不入库）+ 已回填到本文」表述）；RW-3 补上本节开头的 python 解释器前置与第十节排错行。本轮自身门禁（pre-commit `--fast` + 干净树 `--changed` + `--pre-push-check`）的 run_id 只记在本 run QA 阶段记录（不入库，自引用死锁同 `docs/button-e2e.md`），准入以上述四字段与退出码为准。
