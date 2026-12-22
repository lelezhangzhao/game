# 全按钮真实点击 e2e 测试方案

每次构建（Web 发版 / APK 打包）后，必须对 App 里每一个可点击按钮做真实点击验证：按钮能点、页面跳转正确、状态写入正确、文案与边界（禁用 / 二次确认 / 扣费 / 扣次数）正确，并且全量运行无遗漏按钮。

本方案由 3 个 plan-agent 并行给方案后综合落地：以**方案 C**（发版级门禁 + 自动防漏 + 构建后验证）为骨架，吸收**方案 A**（Playwright 数据驱动 + 全量矩阵）的业务断言清单。

## 一、3 个方案与选型

| 方案 | 思路 | 评估 |
|---|---|---|
| A · Playwright 数据驱动 + 全量矩阵 | Python Playwright 驱动真实 Chrome，用 fixture 注入确定性存档，按「页面 × 状态 × 按钮 × 断言」数据表遍历全部按钮，逐条校验业务结果 | 业务逻辑断言最完整、可读可维护；但若只做按钮遍历，容易漏掉只在特定状态出现的按钮 |
| B · Node 零依赖 CDP | Node 直连 Chrome DevTools Protocol，不引入浏览器自动化依赖，脚本单文件分发 | 依赖最少，但长流程等待 / 元素定位 / 调试与失败截图成本高，断言代码冗长 |
| C · 发版级门禁 + 防漏清单 + APK 构建后验证 | 扫描 `#screen` 下所有可见 `button` 并归一化按钮 key，记录「发现 / 点击」集合；未点击按钮直接让门禁失败；接入构建与 CI，构建后必跑 | 防漏机制最可靠，天然适配「每次构建后逐按钮点击」；需要补业务断言深度 |

**最终采用**：C 的覆盖门禁与构建 / CI 接入 + A 的 Python Playwright 确定性 fixture 与业务断言。实现位于 `tools/button-e2e.py` 与 `tools/e2e/`。

## 二、目录与职责

| 文件 | 职责 |
|---|---|
| `tools/button-e2e.py` | CLI 入口：启动同源测试服务器、启动 Chrome（多级回退）、逐用例执行、写 JSON 报告、输出汇总与退出码 |
| `tools/e2e/server.py` | 单端口同源服务器：静态站点挂载在 `/xiyou/`，`/xiyou/api/v1/**` 走内存 Mock API，`/xiyou/__blank` 提供空白页用于清空 / 写入 localStorage |
| `tools/e2e/mock_api.py` | 与 `server/` 路由契约一致的内存 Mock：注册 / 登录 / refresh、云存档 CAS 与 409 冲突、排行榜、公告、配置；记录请求日志 |
| `tools/e2e/fixtures.py` | 确定性存档 fixture：固定时间 `2026-01-15 12:00 +08:00`、固定日 / 周键、新号 / 富余 / 装备 / 强化 / 预设 / 满级 / 续行 / 失败 / 副本 / 云端冲突等存档，以及纯 Python 等级经验复算 |
| `tools/e2e/harness.py` | 页面底座：注入假时钟与确定性随机、`navigator.vibrate` / `clipboard` / `wakeLock` 桩；每用例独立 context（390×844、`zh-CN`、`reduced_motion=reduce`）；按钮扫描与唯一 key 归一化、每步可见 CJK 扫描（`__xyE2EScanCJK`，与按钮扫描合并为同一次 `evaluate`）、`.gx` 原文语义读取（`__xyE2EText`）、覆盖登记、真实点击、禁用态点击、断言、console / page error 收集、失败截图；`h.warnings` 收集非阻断告警并写入结果 `warnings` 字段 |
| `tools/e2e/visual.py` | 显示审计与视觉基线：`audit_elements()`（横向溢出 / 可访问名 / 按钮重叠 / 文本截断 / 图片与画布 / 同源资源 2xx / WCAG 对比度）、`check_baseline()`（390×844 截图基线比较）、`pixel_stats()` / `frame_diff()`（像素统计与帧差，3D 用例复用，需 Pillow） |
| `tools/verify/baselines/visual/` | 10 屏视觉基线：`home/atlas/bag/profile/inn/world/gacha/wardrobe/codex/dungeon.png` + `manifest.json`（`version/viewport/shots{file,sha256}/env.ua`，不含时间 / commit 等易变字段） |
| `tools/e2e/audio_stub.js` | 确定性 WebAudio 桩（与 `tools/music-test.js` 共用）：Mock `AudioContext` / 参数 / 振荡器 / 噪声源 / 增益 / 滤波器，记录 `window.__audio`（contexts / oscs / sources / gains / starts / stops / resumes / suspends），不产生真实声音 |
| `tools/e2e/cases.py` | `@case` 注册表、公共断言与 DOM 读取工具（`inner_text`、`row_text`、`label_of`、`wait_title`、`btn_disabled` 等） |
| `tools/e2e/cases_*.py` | 业务用例（本需求新增 4 个：可玩性闭环 / 3D 品质 / 10 屏视觉）：核心 / 云端 / 装备 / 续行结算 / 客栈与玩法 / 取经图与战斗 / 音乐系统 / 西行队伍三槽技能 / 可玩性闭环与脏档 / 3D 品质 / 10 屏视觉审计 |
| `tools/e2e/cases_brand.py` | 首页 mast 品牌 LOGO 与「关于 · 一路向西」页内面板用例（run 20261221-1540-logo-click）：`brand_about`(fresh) mast 结构 / 尺寸 / 焦点 / 非首页无 LOGO / 面板内容 / `window.open` 三态桩（ok / throw / null）/ `do:close` / Escape / `onBack` / `onerror` 降级 / 360×640 小屏 / `?gx=0` 明文；`brand_recovery_no_logo`(run_continue) 续行页无 mast LOGO 与 `do:about` |
| `tools/e2e/report.py` | 汇总报告：按钮流分组、未覆盖清单、JSON 落盘、退出码判定 |

## 三、运行方式

```bash
# 全量运行（默认根目录 demo/，含覆盖门禁）
python3 tools/button-e2e.py

# 列出全部用例
python3 tools/button-e2e.py --list

# 仅跑名称包含子串的用例（可重复；子集运行跳过覆盖门禁）
python3 tools/button-e2e.py --case battle --case cloud

# 有界面模式排错 / 指定静态根 / 指定 Chrome
python3 tools/button-e2e.py --headed
python3 tools/button-e2e.py --root app/www
XY_E2E_CHROME=/path/to/chrome python3 tools/button-e2e.py
```

| 参数 / 环境变量 | 说明 |
|---|---|
| `--root` | 静态站点根目录（需包含 `index.html`），默认 `demo/`；APK 构建后校验传 `app/www` |
| `--report` | JSON 报告路径，默认 `.artifacts/button-e2e/report.json` |
| `--shots` | 失败截图目录，默认 `.artifacts/button-e2e/shots` |
| `--case` / `--list` / `--headed` | 子集过滤 / 列出用例 / 有界面运行 |
| `XY_E2E_CHROME` 或 `CHROME_PATH` | 指定 Chrome / Chromium 可执行文件 |
| `XY_UPDATE_BASELINES=1` | 仅 `verify_visual_elements`：写 10 屏基线 PNG 到 `tools/verify/baselines/visual/` 并更新 `manifest.json`（不比较）；推荐改用 `bash tools/verify.sh --update-baselines --area visual --reason "原因"`（同时追加 `LEDGER.md`） |

统一入口 `bash tools/verify.sh` 把本套件作为 matrix 的 `browser:buttons` 项调度（含 `--root`、超时/预算、日志收集与报告汇总，详见 `docs/verification.md`）；子集调试与 `--list` 仍直接用 `python3 tools/button-e2e.py`。

Chrome 启动回退顺序：`XY_E2E_CHROME` / `CHROME_PATH` → Playwright `channel=chrome` → `/usr/bin/google-chrome`、`/usr/bin/chromium`、`/usr/bin/chromium-browser` → Playwright 自带 Chromium。启动参数含 `--no-sandbox --disable-dev-shm-usage --disable-gpu`。

### 退出码

| 码 | 含义 |
|---|---|
| 0 | 全部用例通过且全量运行无未覆盖按钮 |
| 1 | 存在失败用例（断言失败、超时、出现未允许的 console / page error、出现未预期的 `alert/confirm/prompt`） |
| 2 | 环境错误（缺少 Playwright、无法启动浏览器、找不到 `index.html`、无匹配用例） |
| 3 | 覆盖门禁失败：全量运行下存在已发现但从未点击过的按钮（`--case` 子集运行跳过） |

失败时终端打印错误与截图路径；报告 JSON 包含 `summary`（用例 / 步骤 / 断言 / 发现与点击按钮数 / `uncovered`）、`flows`（按按钮流统计）、`labels`、逐用例结果与 `clicked_set`。

## 四、测试环境与确定性

- **同源单服务**：页面与 Mock API 同端口同源，不依赖公网 / 后端数据库；云存档、登录、冲突、排行榜均在内存 Mock 中复现真实契约（含 revision CAS、409 冲突带当前档、401）。
- **固定时间与随机**：`Date` 固定到 `2026-01-15T12:00:00+08:00`（日键 / 周键确定）；`Math.random` 为固定种子 LCG，用例可用 `__setRandom(value)` / `__setRandomSeq([...])` 覆盖（如强化成功 0.01 / 失败 0.99、抽卡保底）。
- **隔离**：每用例新建浏览器 context，先打开 `/xiyou/__blank` 清空再写入 fixture 的 `localStorage` 后进入游戏；`MockAPI.reset()` 清空内存数据。
- **无副作用桩**：`navigator.vibrate` 记录调用，`clipboard.writeText` 记录文本，`wakeLock` 记录申请 / 释放；`AudioContext` 由 `audio_stub.js` Mock 并记录节点 / 调度，声音在无头环境不阻塞、不产生真实音频。
- **3D 与回退**：headless Chrome 参数含 `--disable-gpu`，仍可创建 WebGL2（SwiftShader），且 `navigator.webdriver=true`；`XY.Field3D.enabled()` 在软件渲染器或 webdriver 下默认回退 2D，保持全部既有 2D 用例行为不变；`battle_3d_smoke` 用 `window.__xyForce3d=true` 强制启用 3D 做真实挂载与拾取验证，并兼验 `Field3D.views()` 投影外廓与 2D/3D 视觉中心拾取（AC-2/AC-5）。
- **零噪声门禁**：除用例显式 `allow_console(pattern)` 的预期错误（如错误密码 401 资源报错）外，任何 `console.error`、未捕获异常、非预期对话框都会使该用例失败。

## 五、按钮发现、归一化与覆盖门禁

每步操作前后扫描 `#screen` 内所有可见（宽高 > 0 且不在 `[hidden]` 中）的 `<button>`，按规则归一化为稳定 key：

| 规则 | key 形式 | 示例 |
|---|---|---|
| 云存档页签 | `cloud:tab:<tab>` | `cloud:tab:me` |
| 云存档面板按钮 | `cloud:<id 去掉 cloud- 前缀>` | `cloud:login`、`cloud:pull` |
| 装备页按钮 | `bag:<data-bag>`，返回按位置细分 | `bag:compare`、`bag:pool`、`bag:wear:906`、`bag:back:top`、`bag:back:foot` |
| 带 `data-id` 的 `data-do` | `do:<act>@<id>` | `do:select@64`、`do:form@锋矢`、`do:skill@0` |
| 普通 `data-do` | `do:<act>` | `do:start`、`do:fight-0`、`do:sweep-0`、`do:tier-seg-0`、`do:tab:inn` |
| 无 `data-do` 的 NPC / 万象卡片 / 其它按钮 | `raw:npc#N` / `raw:world#N` / `raw:btn#N` | 按 DOM 顺序编号 |

- 每一个被发现的 key 都会被登记到全局 `discovered`，只有真实执行过点击（含禁用态点击 `click_disabled`）才计入 `clicked`；全量运行结束时 `discovered - clicked` 必须为空，否则退出码 3。
- 按钮文案优先取 `aria-label`，否则 `innerText`；含 3D 图标按钮的可见文字在 `.btn-tx`，隐藏的汉字兜底 `.ico3d-fb` 不参与可见文案（`innerText` 自动忽略 `display:none`）。
- 禁用按钮不允许只做 `disabled` 检查：用例必须真实点击（`click_disabled` 会先确认 `disabled` / 状态未变化，再尝试点击并断言 `state` 未被改变）。
- 覆盖按「按钮 key」而非「点击次数」计：同一 key 在多个状态下的点击合并计数，状态分支通过多个 fixture / 用例覆盖。

### 图字（`.gx`）原文读取与可见 CJK 扫描

- **`.gx` 语义**：图字化后的文本节点结构为 `<span class="gx" role="img" aria-label="原文" data-text="原文"><svg class="gx-svg" aria-hidden="true" focusable="false">…</svg><span class="sr-only">原文</span></span>`；`[data-gx-keep]` 容器保持纯文本；`?gx=0` / `localStorage.xy_glyph_off='1'` / 字形表缺失时 `XY.Glyph.enabled() === false` 全局降级为文本。用例断言读取 `innerText` 统一经 `window.__xyE2EText(el)`：读取瞬间注入 `.gx .sr-only{position:static!important}` 后取 `innerText` 再移除样式，避免 Chrome 对 `position:absolute` 的 `.sr-only` 在每个 `.gx` 边界插入换行，因此读到的是图字化后的原文语义。
- **可见 CJK 扫描**：`window.__xyE2EScanCJK(caseName)` 在 `scan(strict_labels=True)` 内、aria 名称检查之后调用，并与按钮扫描合并为同一次 `page.evaluate`（每步 1 次，保持轻量）。规则：`root = document.querySelector('#screen')`；TreeWalker 遍历 `SHOW_TEXT`；文本节点自身 / 祖先匹配 `.sr-only`、`[data-gx-keep]`、`[hidden]`、`script` / `style` / `option` / `textarea` / `input`（`el.closest(...)`）→ 跳过；computed `display:none` / `visibility:hidden` 或文本 `Range.getClientRects().length === 0` → 跳过；剩余文本命中 `/[一-鿿㐀-䶿]/`（`[\u4e00-\u9fff\u3400-\u4dbf]`）即记违规（含 case 名、tag、class、`#screen > …` 最多 6 层路径、文本片段 ≤48 字）。有违例抛 `AssertionError`：消息给出违例总数并列出前 10 条（JS 侧最多收集 20 条，超出截断并明示总数）。`window.XY` / `XY.Glyph` 不存在或 `XY.Glyph.enabled() === false` 时返回 `{skipped: true}` 不扫描，因此 `?gx=0` 降级路径不会被误报。不改 `@case`、不改 `__xyE2ESnapshot`、不放宽 `strict_labels`。
- **`?gx=0` 降级断言**：`cases_core.py` 的 `fresh_nav` 开头先打开 `/?gx=0` 并等待 `window.XY && XY.Glyph` 就绪，断言 `XY.Glyph.enabled() === false`、`#screen .gx` 数量为 0、首屏原文仍为文本（`#screen h1` = `第一难　双叉岭`、`[data-do="prepare"]` = `整备出发`）；随后 `goto("/")` 回到正常路径，断言 `XY.Glyph.enabled() === true` 且首页渲染出 `.gx`，再继续既有步骤（fixture 的 `localStorage` 在同一 context 中保留）。新增 6 条断言（`fresh_nav` 59→65）。

## 六、用例清单（当前 `--list` 共 72 个 = 上一基线 67 + 本次副本单副本 12 档新增 5（`dungeon_segments_back`、`dungeon_migrate`、`dungeon_unlock_alt`、`dungeon_max_zero_all_disabled`、`dungeon_high_segments`）；run 20261222-1457-dungeon-every-10-levels 实跑 `--list` 共 72 个）

| 文件 | 用例（fixture） |
|---|---|
| `cases_core.py` | `fresh_nav`(fresh) `?gx=0` 页面级图字降级（`XY.Glyph.enabled()===false`、`#screen .gx` 为 0、首屏原文文本，回正常路径恢复图字）/ 首页 / 页签 / 锁定页 / 队伍 / 空装备槽；`scout_forms`(fresh) 战前阵形短注解与持久化；`profile_prefs`(fresh) 我的页设置（4 开关 auto/music/sound/vibrate，无自动续关开关与 `do:toggle:autoNext`）、诊断复制、反馈与云端入口；`legacy_settings_migrate`(legacy_auto_off) 旧设置档自动施法恢复并提示、v2 持久化后手动关闭 reload 不重置（st/stored 均无 `autoNext`、无 toggle）；`legacy_auto_next_ignored`(run_stage28_auto_next_off) 显式旧 v2 含 `autoNext:false` 时设置不含 `autoNext`，第二十八难通关仍自动前往第二十九难（残留字段静默忽略） |
| `cases_cloud.py` | `cloud_login_existing`(cloud_login_existing) 登录校验 / 已有账号登录 / 排行上报 / 退出注册；`cloud_import`(cloud_import) 注册并复制游客进度；`cloud_synced_pull_rank`(cloud_synced) 自动同步 / 恢复云端 / 排行刷新；`cloud_conflict_remote`(cloud_conflict) 冲突恢复云端；`cloud_conflict_local`(cloud_conflict) 冲突保留本机覆盖云端 |
| `cases_bag.py` | `bag_gear_compare`(geared) 两列十槽布局（左 5 右 5 夹全身立绘、双戒）、专属/公共归属徽标与 data-lib、几何与换装比较、每人独立十槽提示；`bag_enhance`(enhance_test) 强化符档位成功 / 失败与消耗；`bag_auto_run`(geared) 一键十槽直接执行（无确认框）/ 本槽连强确认与取消；`bag_low_silver`(low_silver) 银两不足停止与禁用；`bag_hero_gear`(geared) 切角色独立强化 / 换装 / 预设互不影响且落到各自 `heroGear`；`bag_presets`(preset_saved) 预设覆盖 / 保存 / 换套（含 ring2）；`bag_slot_sets`(slot_sets) 槽位套装详情 / 比较 / 双戒共鸣 / 图录页 30 套分组已得与三阶加成 / 预设摘要；`bag_maxed_disabled`(maxed) 满级禁用；`bag_pool_ownership`(pool_ready) 专属/公共归属徽标、切角色独立专属与公共佩戴、公共首饰库分组/行/佩戴/卸下/调配与未入队禁用；`bag_pool_compare_enhance`(pool_ready) 公共项链/戒指比较与另一手已戴禁用、强化随首饰走、预设调配与空池边界；`bag_pool_best`(pool_ready) 一键最优组合佩戴提升战力、不抢他人首饰、重复点击幂等 |
| `cases_flow.py` | `recovery_failed_free`(run_failed_free) 首败免费护持与香火复活；`recovery_failed_incense`(run_failed_rich)；`recovery_failed_nocus`(run_failed_nocus)；`recovery_continue`(run_continue) 继续取经与放弃确认；`recovery_continue_play`(run_continue) 续行战斗 / 暂停 / 撤退 / 结算；`settle_win`(almost_cleared) 第八十一难通关（停结算「九九归真」，无「下一难」行与「前往下一难」按钮）；`settle_choose_map`(stage28_replay) 首页取经图选第 28 难 → 重温此难 → 战前 → `do:enter` → `run.id==28, run.mode=='farm'`；`settle_auto_continue`(run_stage28) 主线（run 无 `mode`）第 28 难通关自动续行第二十九难；`settle_fresh_auto`(fresh_run1) 新档主线首通第 1 难自动前往第 2 难；`settle_replay_repeat`(stage28_replay) farm 第 28 难通关自动重打同关（`run.mode=='farm'`、标题「西梁女国 · 第1段」、toast「升至 Lv.16」/ exp 225）；`settle_next_locked`(run_next_locked) 主线第 17 难通关、下一难 18 卷末试炼缺第 14 难不可挑战停结算（无下一难行/前往下一难，自选关卡落到 18 并展示「须渡本卷前八难」按钮禁用） |
| `cases_meta.py` | `inn_rich_sign_offline`(rich；客栈去导语、7 列签到条、离线大数字「8.0 / 8h」/「上限 8h」/公式 `?` 折叠；客栈 NPC sub 改「十二档 · 每十级一档」)；`activity_week`(rich_week；无奖励时 `claimAll` 禁用并 `click_disabled` 覆盖且点击不弹 toast)；`activity_claimall_disabled`(rich_week；一键领取：可领时启用 → 点击提示「已领取 9 项：」→ 领取后禁用 → `click_disabled` 无 toast 无状态变化)；`meta_keep_scroll_fold`(rich；活跃/寻宝/图鉴/时装同视图重绘保 `.panel.scrollTop` 与 fold 展开态，离开再回恢复默认)；`world_rich`(rich)；`gacha_rich`(rich；规则收进概率公示折叠)；`gacha_poor`(gacha_poor)；`wardrobe_rich`(rich)；`codex_rich`(rich；9×9 点阵 `.codex-entry` 27 见 / 54 未解锁、aria-label 保留读屏文字)；`codex81`(codex81)；副本单副本 `daily` 12 档 3 段同页分段（`tier-seg-0/1/2` 切换 4 档行 `.diff-row[data-tier]` 与 `fight-i`/`sweep-i`，i=0..11，每段 4 档）：`dungeon_sweep`(rich；单卡 `.dw-card[data-dungeon="daily"]`、三段文案 `第1至4档/第5至8档/第9至12档`、副本说明折叠、奖励图标×数量、原地 `.dw-result` 结果条（唯一/紧邻第 N 档行/role=status/aria-live/data-gx-keep）与同名奖励聚合、次数扣减/用尽段内 8 键全禁用、首通解锁扫荡)；`dungeon_sweep_keep`(sweep_all；扫荡原地更新：`.panel`/按钮/行节点引用不变、不弹 toast、保滚动、结果条不遮挡、重载后结果条消失且存档保留)；`dungeon_sweep_chain`(sweep_all；连点两次不吞、`left` 归零、段内 8 键（第 9-12 档 fight/sweep）全禁用、禁用点击无副作用)；`dungeon_fight_loop`(dungeon_high；Lv.120 默认第 3 段，第 1/5/9/12 档逐个挑战→战斗→暂停撤退→失败页→重试→返回保留段，失败不扣次)；`dungeon_win_first_again`(dungeon_win；续行页「说书人 · 历练 · 第1档 · Lv.10」、首通结算（首通说明/奖励含装备掉落与折银/扣次）、再次挑战不扣次、返回默认第 1 段与等级锁)；`dungeon_win_last_back`(dungeon_last；次数用尽结算「今日次数已尽」禁用、返回段内 8 键全禁用)；`recovery_dungeon_continue_leave`(dungeon_continue；续行页放弃副本返回历练)；`recovery_dungeon_failed_retry`(dungeon_failed；失败页重新挑战、撤退与返回历练)；`recovery_dungeon_failed_leave`(dungeon_failed；失败页直接返回历练)；`dungeon_segments_back`(dungeon_high；三段文案与 `aria-pressed`、切段渲染对应 4 档行、返回顺序 非默认段→默认段→首页（`XY.Native.onBack`）)；`dungeon_migrate`(dungeon_legacy；旧档 `left` 对象取 max、旧 garden/forge 六键映射 `daily:0..4`、非法键 `x:9` 丢弃、`tierV=2`、reload 幂等)；`dungeon_unlock_alt`(dungeon_legacy_forge27；已渡第 27 难解锁（`unlockAlt`）、`forge:0→daily:2`、第 3 档解锁可扫、未首通不可扫与等级锁 `click_disabled`)；`dungeon_max_zero_all_disabled`(dungeon_max_zero；满级 12 档全首通但 `left=0`：三段逐段 24 键全禁用且 `click_disabled` 无状态变化无 toast)；`dungeon_high_segments`(dungeon_high；满级全首通三段切换 24 键可用、扫荡结果条切段隐藏/切回恢复、切页签回默认第 3 段与结果条保留) |
| `cases_battle.py` | `atlas_nav`(fresh) 取经图章节切换 / 全部八十一难图钉 / 锁定 / 战前入口；`battle_controls`(battle_full) 四阵形、三槽技能栏（四角色 12 技能逐一施放：甘露/护身/普度、筋斗云/冲霄/分身连击、天河水阵/畜生道雷罚/天蓬轰击、流沙壁垒/卷帘横扫/不动明王）、头像手动接管不关自动与持久化、倍速、托管、暂停撤退与结算（减字短文案：`.bt-focus` 短式「荐·阵形」、`.bt-legend` 技能名、失败页「败 · 香火续行」）；`battle_kill_exp`(battle_full) 击杀小怪即时经验（日志「伤 X · 杀 Y」出现击杀、头像等级/经验条刷新、升级刷新 HUD 等级全队一致且 ≥Lv.16）与可访问文案、失败撤退回滚本段击杀经验；`battle_auto_form`(battle_full) 自动托管按推荐自动切阵并进入冷却 / 三槽技能自动进入冷却 / 提示文案（legend「自动托管」） / 手动托管不自动切阵；`battle_3d_smoke`(battle_full) 自动化环境默认回退 2D、强制启用 3D 三画布叠层 / Three.js r187 与模型缓存 / 3D 层尺寸 / 倍速与托管按钮可用 / 战场点按集火选中敌人 / 强制 3D 后护法圈 AC-1 外切（`foeRings` 全部 `dPx ≥ Rpx+f.r−0.5` 且 ≥1 只 `|dPx−(Rpx+f.r)|≤2.5`）与 `XY.Field3D.info().units≥1` / 视觉外廓：`foeViews` 由 `Field3D.views()` 同帧回传（`seq/kind/fake/x/y/r` 逐项一致 |Δ|≤1e-6、`corners.length===16` 有限）、全部 `gap=hypot(V−C)−(1.04*Rpx+r) ≥ −0.5` 且 ≥1 只贴圈（`|gap|≤3.5`）、投影外接盒四至/16 角点到圈心最小距离 `≥ 1.04*Rpx−1.0`、`.bt-ground` 截图 `ring_3d_tangent.png`（`.artifacts/button-e2e/visual/current/`）、外廓帧 `XY.Field3D.info().glError===0`、视觉中心点击 → `.bt-legend` 出现 `集火·` / 关闭开关回退 2D；`battle_ring`(battle_full) 护法圈 `XY.Field.info()` 圈参数（r≥32、圆心可见）与画布叠层一致、AC-1 外切（view.w/h>0、`foeRings.length≥1`、`Rpx=i.ring.r*view.w/100`、`Cx=i.ring.x*view.w/100`、`Cy=i.ring.y*view.h/100`、`dPx=hypot(f.x−Cx, f.y−Cy)` 全部 `≥Rpx+f.r−0.5` 且 ≥1 只 `|dPx−(Rpx+f.r)|≤2.5`；`foeRings` 的 x/y 已是像素，`dPx` 等于 `ringDist*W/100`）、视觉外廓：`foeViews` 存在且字段有限、覆盖 `foeRings` 全部 seq、`gap=hypot(V−C)−(1.04*Rpx+r) ≥ −0.5` 且 ≥1 只贴圈（`|gap|≤2.5`）、`.bt-ground` 截图 `ring_2d_tangent.png`（`.artifacts/button-e2e/visual/current/`）、视觉中心点击 → `.bt-legend` 出现 `集火·`（旧 `foeRings` 外切断言保留）、×3 日志出现「伤」、唐僧甘露后圈扩大（`r≥41.59`，0.25s 坡道走满）且 legend 提示「甘露」 |
| `cases_audio.py` | `music_flow`(fresh) 首屏未手势不建 AudioContext / 客栈·营地·战斗场景切换 / 我的页音乐开关与持久化 / 暂停压低 / 撤退结算乐句回落 / 生命周期挂起恢复 / `?music=0&sound=0` 静音种子；`music_legacy_muted`(legacy_muted) 旧档 `sound=false` 无 `music` 字段迁移为音乐关闭并可手动开启 |
| `cases_skills.py` | `team_skills`(fresh) 西行队伍三槽技能卡（主显 `brief` + 倍率角标 + 「细则」折叠）：唐僧 甘露/护身/普度、悟空 筋斗云/冲霄/分身连击；`[data-do="kit"]` 与 `[data-do^="kitpick"]` 数量均为 0（旧技能十式装配入口已移除） |
| `cases_play.py` | `verify_play_core_loop`(fresh, 30s) 新号核心闭环：整备出发→进战斗、倍速 1→2→3 label 与设置持久化、托管切换、真实点击战场地面、暂停→撤退→失败结算→回营、主 tab 客栈/历练/万象/我的均可到达、reload 后存档保持一致；`verify_play_corrupt_save`(fresh, 20s) 校验存储结构后写入非 JSON 垃圾（回退新号）与极端字段（level=9999/silver=-5/heroes='x'/stage=999/keys=[]，归一为 Lv.120/exp 0/['tang']/stage 1），重载后正常渲染、状态合法且可整备出发进战斗 |
| `cases_3d.py` | `verify_3d_quality`(battle_full, 45s) 强制 3D 后等待 `info()` 新字段齐全：revision 187、units>0、models≥4、width/height>0、ratio∈[1,2]、pixelWidth/pixelHeight 与 `.bt-3d` canvas.width/height 一致且≈width×ratio、calls/triangles/geometries>0、glError=0、frameMs 有限≥0；`.bt-ground` 两帧截图像素统计（颜色数≥20、非背景 1%–99%、350ms 帧差>0）；`set_viewport_size(360,640)` 后 info 尺寸更新且 canvas 后备尺寸/ratio 一致；`__xyForce3d=false` 后回退 2D |
| `cases_visual.py` | `verify_visual_elements`(rich, 45s) 依次访问 10 屏（home/atlas/bag/profile/inn/world/gacha/wardrobe/codex/dungeon）并逐屏 `audit_elements`（无致命 issue；对比度 3.0–4.5 记 warning）+ `check_baseline`（UA 一致严格比较差异像素 ≤1.0%，UA 不一致降级 32×32 块均值 ≤12 且强差异块（>48）占比 ≤3% 并写 `WARN `）；断言 10 屏齐全且致命问题总数为 0 |
| `cases_brand.py` | `brand_about`(fresh, 20s) 首页 mast 品牌 LOGO（结构 / aria-label / 40×40 与触区 ≥44 / mast 高度 / Tab 聚焦描边 / 非首页无 LOGO / 返回恢复）、「关于 · 一路向西」页内面板（更新记录 / 版本行 / 题记 / 外链按钮 / 落款 / role=region / 底栏保留）、`window.open` 三态桩（ok 时 `w.opener=null` 不弹 toast；throw / null 时 toast 显示 URL）、`do:close` / Escape / `XY.Native.onBack()==='handled'`、`onerror` 降级文本并可恢复、360×640 小屏（LOGO 36 / mast 48±1 / 按钮 ≥44）、`?gx=0` 明文与回正常路径恢复图字；`brand_recovery_no_logo`(run_continue, 9s) 续行页标题「继续取经」、无 mast LOGO、无 `do:about`（`scan` 不含） |

当前基线（全量实测，2026-12-22，run 20261222-1457-dungeon-every-10-levels，副本合并为单副本「说书人 · 历练」12 档 3 段）：**72 用例全过、283/283 按钮已点击、未覆盖 0、`dungeon` 流 27（12→27）、步骤 833、断言 3055、全量耗时 220.5s（220542ms）、退出码 0**。用例构成 = 上一基线 67 + 本次副本单副本 12 档新增 5（`dungeon_segments_back`、`dungeon_migrate`、`dungeon_unlock_alt`、`dungeon_max_zero_all_disabled`、`dungeon_high_segments`）；按钮 268→283（净 +15：新增 `do:tier-seg-0/1/2` 3 键 + 单副本卡内 `do:fight-0..11`/`do:sweep-0..11` 24 键；旧双副本 `garden/forge` 键全部移除；`inn` 流 15、`profile` 流 7 不变），`dungeon` 流 12→27。本轮改动用例实测：`dungeon_sweep` 6 步 / 68 断言（1625ms）、`dungeon_sweep_keep` 6 步 / 71 断言（1841ms）、`dungeon_sweep_chain` 6 步 / 36 断言（1450ms）、`dungeon_fight_loop` 24 步 / 106 断言（6402ms）、`dungeon_win_first_again` 6 步 / 58 断言（2357ms）、`dungeon_win_last_back` 4 步 / 32 断言（1553ms）、`recovery_dungeon_continue_leave` 2 步 / 15 断言（900ms）、`recovery_dungeon_failed_retry` 5 步 / 30 断言（1686ms）、`recovery_dungeon_failed_leave` 2 步 / 14 断言（864ms）、新增 `dungeon_segments_back` 3 步 / 34 断言（1153ms）、`dungeon_migrate` 4 步 / 50 断言（1695ms）、`dungeon_unlock_alt` 4 步 / 26 断言（1080ms）、`dungeon_max_zero_all_disabled` 28 步 / 53 断言（3941ms）、`dungeon_high_segments` 10 步 / 99 断言（2636ms）；`fresh_nav` 25 步 / 66 断言（4697ms）；`inn_rich_sign_offline` 20 步 / 51 断言（4026ms）；`verify_visual_elements` 15 步 / 101 断言（5584ms；10 屏差异 home/atlas/bag/profile/inn/world/gacha/wardrobe/codex 0/329160（0.000%）、dungeon 1/329160（0.000%），UA 一致均 ≤1.0%，致命问题 0 / 对比度 warning 11）。按钮流覆盖：activity 10、atlas 84、bag 51、battle 16、cloud 14、codex 5、dungeon 27、gacha 15、home 9、inn 15、misc 4、nav 5、profile 7、recovery 6、scout 4、wardrobe 8、world 3。全量报告 `.artifacts/button-e2e/report.json`。

上一基线（历史，2026-12-22，run 20261222-1448-auto-stage-chain，双模式自动续关 / 选关重玩）：**67 用例全过、268/268 按钮已点击、未覆盖 0、profile 流 7、步骤 790、断言 2701、全量耗时 220.3s（220312ms）、退出码 0**。用例构成 = 原基线 64 − 删除 `settle_choose_next` 1 + 双模式新增 4（`settle_fresh_auto`、`settle_replay_repeat`、`settle_next_locked`、`legacy_auto_next_ignored`）；按钮 269→268（我的页移除 `do:toggle:autoNext` 1），`profile` 流 8→7。本轮改动用例实测：`settle_win` 2 步 / 38 断言（942ms）、`settle_choose_map` 4 步 / 13 断言（1508ms）、`settle_auto_continue` 5 步 / 33 断言（1810ms）、`settle_fresh_auto` 0 步 / 20 断言（925ms）、`settle_replay_repeat` 4 步 / 17 断言（1929ms）、`settle_next_locked` 1 步 / 22 断言（742ms）、`profile_prefs` 17 步 / 57 断言（3145ms）、`legacy_settings_migrate` 2 步 / 20 断言（878ms）、`legacy_auto_next_ignored` 0 步 / 19 断言（875ms）；`fresh_nav` 25 步 / 65 断言（4626ms）；`verify_play_core_loop` 14 步 / 60 断言（3973ms）；`verify_visual_elements` 15 步 / 101 断言（5796ms；10 屏差异 home/atlas/bag/profile/world/gacha/wardrobe/dungeon 0/329160、inn/codex 1/329160，UA 一致均 ≤1.0%，致命问题 0 / 对比度 warning 11）。按钮流覆盖：activity 10、atlas 84、bag 51、battle 16、cloud 14、codex 5、dungeon 12、gacha 15、home 9、inn 15、misc 4、nav 5、profile 7、recovery 6、scout 4、wardrobe 8、world 3。全量报告 `.artifacts/button-e2e/report.json`（副本 `.artifacts/button-e2e/report-clean-root-20261222-1448.json`）。

**测量口径（并行会话污染说明）**：本 run 期间工作区有并行流水线（run 20261222-1457-dungeon-every-10-levels，历练「说书人 · 十二档」改版）未提交改动，直接在工作区跑全量 e2e 实测 55/67 通过、12 失败、按钮 252/265、未覆盖 13（`fresh_nav`、`inn_rich_sign_offline`、6 个 `dungeon_*`、3 个 `recovery_dungeon_*` 等失败均来自并行历练改版的新按钮/新文案），与本 run 无关；为得到本 run 干净基线，用 `git archive HEAD demo` 导出 HEAD 的 demo 并仅叠加本 run 的 `demo/js/ui.js`、`demo/js/main.js` 到 `.artifacts/clean-root/demo`（`.artifacts/` 已 gitignore），再执行 `python3 tools/button-e2e.py --root .artifacts/clean-root/demo`，得到上述 67/67、268/268、0 未覆盖、profile 流 7、790 步 / 2701 断言 / 220.3s / 退出码 0。

**2026-12-22 双模式自动续关视觉基线刷新（run 20261222-1448-auto-stage-chain）**：我的页移除「自动续关」开关（少一行），`profile.png` 变化（80849B → 82370B）；经官方命令 `bash tools/verify.sh --update-baselines --area visual --reason "我的页移除自动续关开关（run 20261222-1448-auto-stage-chain）" --owner qa-agent` 刷新，`tools/verify/baselines/LEDGER.md` 追加 `| 2026-12-22 | visual | 我的页移除自动续关开关（run 20261222-1448-auto-stage-chain） | qa-agent | 41da8bf |`；核对仅 `profile.png`、`manifest.json`（`profile` sha256 `04965e0d…`→`d0ef2622…`）与 `LEDGER.md`（+1 行）三文件变化。**偏差记录**：该官方命令的 update 分支会无条件重写全部 10 屏 PNG 与 manifest（`visual.py` update 模式对每屏都 `copyfile`），首次执行时 5 个非目标屏（bag / codex / dungeon / gacha / inn）PNG 也被覆盖为工作区当前渲染；已将这 5 个 PNG 恢复为 HEAD 内容并把 manifest 对应 5 项 sha256 恢复为 HEAD 值（仅保留 profile 变更），随后复跑确认 clean-root 下 10 屏严格比较均 ≤1.0% 通过（profile 0/329160）。

**2026-12-22 单副本 12 档视觉基线刷新（run 20261222-1457-dungeon-every-10-levels）**：历练页改为单副本「说书人 · 历练」12 档 3 段同页分段，客栈 NPC sub 改「十二档 · 每十级一档」；经官方命令 `bash tools/verify.sh --update-baselines --area visual --reason "副本合并为单副本 12 档：历练页 3 段分段/12 档行/装备掉率 chip 与客栈 NPC sub 变更（run 20261222-1457-dungeon-every-10-levels）" --owner qa-agent` 刷新（退出码 0），`tools/verify/baselines/LEDGER.md` 追加 `| 2026-12-22 | visual | 副本合并为单副本 12 档：历练页 3 段分段/12 档行/装备掉率 chip 与客栈 NPC sub 变更（run 20261222-1457-dungeon-every-10-levels） | qa-agent | 6d2514b |`。`git status --short tools/verify/baselines/` 显示 8 个文件变化：`LEDGER.md`、`manifest.json`（sha256 变更 6 项：atlas `8b160e9d…`→`13cdce58…`、dungeon `68a62446…`→`8a604cf1…`、gacha `0944e3fd…`→`feb830ce…`、inn `068c51d0…`→`bede4312…`、profile `d0ef2622…`→`0f918493…`、wardrobe `fe4a7798…`→`2f0546c1…`；bag/codex/home/world 不变）与 6 张 PNG（`atlas.png`、`dungeon.png`、`gacha.png`、`inn.png`、`profile.png`、`wardrobe.png`）。**预期与噪声判定**：与 HEAD 逐像素比较，`dungeon.png` 差异像素 56624/329160（17.203%，12 档行 + 3 段分段 + 装备掉率 chip）与 `inn.png` 553/329160（0.168%，bbox (57,426)-(149,436) 为 NPC sub 行）属本需求预期；`atlas`/`gacha`/`wardrobe` 差异>24 像素为 0（最大单通道差 20/9/8）、`profile` 2/329160（maxd 28）属官方 update 分支无条件重渲染全部 10 屏的亚阈值噪声（与上次偏差记录同一机制）。按纪律**不手改/不恢复 PNG 与 manifest**，保留官方命令输出并如实记录。刷新后复跑 `python3 tools/button-e2e.py --case verify_visual_elements`：退出码 0、1 用例 / 15 步 / 101 断言、10 屏差异 home/atlas/bag/profile/inn/world/gacha/wardrobe/codex 0/329160、dungeon 1/329160，均 ≤1.0%。

历史基线（2026-12-22，v0.4.30 APK 重建后内嵌 `verify:apk` run `20261222-145524-2566676` 内 `browser:buttons`，`--full --profile apk`）：**64 用例全过（原基线 58 + 本轮交互反馈新增 4 + 并行品牌 `brand_about`/`brand_recovery_no_logo` 2）、269/269 按钮已点击、未覆盖 0、步骤 789、断言 2630、全量耗时 219.1s（219077ms，verify 侧 220.22s）、退出码 0**（v0.4.30 新增 `BRAND_LOG[0]` 0.4.30 条目使 `brand_about` 108→109）。本轮新增 4 用例实测：`dungeon_sweep_keep` 6 步 / 64 断言（1880ms）、`dungeon_sweep_chain` 5 步 / 34 断言（1397ms）、`activity_claimall_disabled` 8 步 / 15 断言（1874ms）、`meta_keep_scroll_fold` 24 步 / 61 断言（5561ms）；既有 `dungeon_sweep` 8 步 / 40 断言（1895ms）、`activity_week` 19 步 / 53 断言（3556ms）；`verify_visual_elements` 15 步 / 101 断言（5505ms；10 屏合计可见按钮 119 / 交互元素 126 / 图片 181 / 致命问题 0 / 对比度 warning 11；10 屏差异 home/atlas/bag/world/gacha/wardrobe/codex/dungeon 0/329160（0.000%）、profile/inn 1/329160（0.000%），UA 一致均 ≤1.0%）；本 run 新增 `brand_about` 11 步 / 109 断言（3742ms）、`brand_recovery_no_logo` 0 步 / 6 断言（416ms）。按钮流覆盖：activity 10、atlas 84、bag 51、battle 16、cloud 14、codex 5、dungeon 12、gacha 15、home 9、inn 15、misc 4（并行品牌 `do:about`/`do:site`/`do:privacy`/`do:close`，`flow_of` 无匹配归 `misc`）、nav 5、profile 8、recovery 6、scout 4、wardrobe 8、world 3。

**2026-12-22 视觉外廓同步（run 20261222-1338-ring-visual-outside）**：`python3 tools/button-e2e.py` 全量实测 **64 用例全过 / 269/269 按钮已点击 / 未覆盖 0 / 步骤 789 / 断言 2644（2630→2644，+14）/ 全量耗时 215.0s（215026ms）/ 退出码 0**；`battle_ring` 17→23 断言（6 步，全量内 3718ms；2D 外廓快照 n=14 / foRings=14 / minGap≈−2.8e−14 / tangent=0）、`battle_3d_smoke` 17→25 断言（4 步，全量内 16711ms；3D 外廓快照 n=14 / viewsN=14 / viewsMatch=true / minGap=0.99991 / tangent=0.99991 / minBox=minCorner=2.32655）、`verify_3d_quality` 2 步 / 44 断言（2944ms）；用例 / 按钮 / 步骤不变。贴圈截图 `ring_2d_tangent.png`、`ring_3d_tangent.png` 存 `.artifacts/button-e2e/visual/current/`（与 `cases_3d.py` 的 `3d_frame_a/b.png` 同目录，不入库；失败截图仍在 `.artifacts/button-e2e/shots/`）。

S9（K7）接入每步可见 CJK 扫描与 `fresh_nav` 的 `?gx=0` 降级断言（59→65，+6；`verify_play_core_loop` 自 K4 起 59→60），断言数由 S8 的 2313 增至 **2319**。S9 首轮曾拦截唯一生产遗漏：`demo/js/battle.js:908` 的 `.bt-percent`（普通关卡显示 `击杀 N/M`，`:970`）未图字化且无 `data-gx-keep`，导致 14 个战斗用例违例（当时全量 44/58、按钮 243/261、未覆盖 18、596 步、1903 断言、exit 1）；ui-agent 已在 `battle.js:908` 加 `data-gx-keep`（battle keep 4→5，属设计 C1 保留边界；主战场百分比 `N%` 仍经 `text()` 走图字/文本分流），修复后全量复跑通过。

本轮新增 4 个用例实测：`verify_play_core_loop` 14 步 / 60 断言（3774ms；K4 起 59→60），`verify_play_corrupt_save` 4 步 / 49 断言（1832ms），`verify_3d_quality` 2 步 / 44 断言（2422ms），`verify_visual_elements` 15 步 / 101 断言（5286ms；10 屏合计可见按钮 118 / 交互元素 128 / 图片 162 / 致命问题 0 / 对比度 warning 11；10 屏差异 home/atlas/world/gacha/wardrobe/dungeon 0/329160（0.000%）、profile/inn/codex 1/329160（0.000%）、bag 2968/329160（0.902%））；`fresh_nav` 25 步 / 65 断言（4442ms，含 `?gx=0` 新增 6 条）；`battle_controls` 47 步 / 133 断言（15270ms）。全量报告：`.artifacts/button-e2e/report.json`。

## 七、构建与 CI 接入

- **统一入口**：`bash tools/verify.sh --full` / `--full --profile ci` 把本套件作为 matrix 的 `browser:buttons` 项执行（当前 matrix 25 项 = `syntax` + 21 套 node（`node:glyph` 第 16/21 套、新增 `node:brand` 第 17/21 套（首页 LOGO / 关于面板回归，内含 `brand-build.py --check` 子进程门禁），`node:glyph` 内含 `glyphs-build.py --check` 子进程门禁）+ `pytest` + `smoke` + `browser:buttons`；本项全量 72 用例、按钮覆盖门禁与可见 CJK 扫描）；报告与失败截图路径不变，verify 报告汇总在 `.artifacts/verify/<run-id>/`。2026-12-22 实跑 `bash tools/verify.sh --full --profile ci`（run `20261222-131947-2300980`，交互反馈）：**25/25 PASS、总耗时 217.97s（其中 `browser:buttons` 199.75s，e2e 内部 64 用例 / 269 按钮 / 789 步 / 2629 断言 / 198.7s（198733ms））、退出码 0**；含 run 20261221-1540-logo-click 的最新全量复核（run `20261222-132533-2322066`）：**25/25 PASS、总耗时 219.85s（其中 `node:brand` 0.25s，`browser:buttons` 201.89s，e2e 内部 64 用例 / 269 按钮 / 789 步 / 2629 断言 / 200.8s（200823ms））、退出码 0**；v0.4.30 APK 首包内嵌 `verify:apk`（`--full --profile apk`）run `20261222-143455-2515499`：1/1 PASS、`browser:buttons` 204.65s、`git_head=f4521a8`；glyph 修复（`5ab2f81`）重建后 run `20261222-145524-2566676`：**1/1 PASS、`browser:buttons` 220.22s（e2e 内部 64 用例 / 269 按钮 / 789 步 / 2630 断言 / 219.1s（219077ms））、exit 0、warnings 11、`git_head=5ab2f81`**。本 run（20261222-1457-dungeon-every-10-levels，工作区实跑 `bash tools/verify.sh --full`，run `20261222-170032-3085767`，`git_head=6d2514b`、`dirty=true`）：**25/25 PASS、总耗时 236.82s（`browser:buttons` 218.36s，e2e 内部 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / 3055 断言 / 220.5s）、退出码 0、warnings 23（playability 12 条已知 GAP + 视觉对比度 11 条）**；提交后需在干净树重跑 `--full` 再 push。
- **CI**：`.github/workflows/deploy.yml` 的 `test` job 安装依赖后单步执行 `bash tools/verify.sh --full --profile ci`（复用 GitHub runner 预装 Chrome，无需额外下载浏览器），并总是上传 `.artifacts/verify` 与 `.artifacts/button-e2e`（报告与失败截图）；失败则整个 `publish` 不会执行。
- **APK 构建**：`app/package.json` 的 `verify:apk` = `python3 ../tools/verify.py --full --profile apk --root www`；`build:android` 在 `gradlew assembleDebug` 后执行 `npm run verify:apk`，对刚同步进 APK 的 Web 资源跑全量浏览器门禁（含视觉基线/3D/按钮覆盖）；未通过则构建命令失败。原 `npm run verify:buttons`（`--root www`）保留可单独复跑。
- **依赖**：`server/requirements-dev.txt` 固定 `playwright==1.55.0` 与 `pillow==11.0.0`（CI 安装；`visual.py` 的像素统计/基线比较与 `verify_3d_quality` 需要 Pillow，缺失会给出明确错误并失败）；本地已装 Playwright 时直接复用系统 Chrome，无需额外下载浏览器。
- **产物忽略**：`.artifacts/` 已加入 `.gitignore`。

## 八、本轮发现并修复的问题

| 类型 | 问题 | 修复 |
|---|---|---|
| 真实缺陷 | 「我的」页返回营地按钮抛出 `back is not a function`：`ui.js` `profile()` 传给页面的返回参数是字符串 `'home'`，点击 `data-do` 时按函数调用 | `demo/js/ui.js` 改为传入函数 `home` |
| 真实缺陷 | 装备比较页候选装备按钮被 flex 压缩为高度 0，无法点击 | `demo/css/bag.css` `.xy-bag .bag-options` 增加 `flex:none; flex-wrap:wrap` |
| fixture 偏差 | 装备 fixture 的物品缺少 `slot` 字段，`State.gearStats` 访问 `XY.SLOT_MAP[item.slot].base` 触发运行时异常 | `tools/e2e/fixtures.py` `gear_slots` 为每件装备写入所属槽位 `slot`（与真实掉落一致） |
| 测试环境 | `/xiyou/__blank` 未声明 icon，浏览器请求 `/favicon.ico` 产生 404 console 错误 | `tools/e2e/server.py` 空白页加 `<link rel="icon" href="data:,">` |
| 断言口径 | 副本失败文案存在两套页面实现：`ui-meta.js` 为「挑战失败，次数未扣除。」，`ui.js` 为「副本挑战失败，不扣次数。」 | 按各自页面实现分别对齐用例断言 |
| 断言口径 | 3D 图标按钮的 `textContent` 含隐藏兜底汉字（如「命甘露」） | 技能栏等改取 `.btn-tx` / `innerText` 等可见文本 |
| 时序竞态 | 战斗按真实时间推进：`battle_controls` 跑到悟空第 4 槽时第 28 难第一段已清场进入 `s.delay`，`cast()` 直接返回，legend 停在「此段已过 · 休整回气」 | 用例进入战斗前把本段妖潮加厚、敌方伤害归零（`BALANCE.enemyScale.hp=60` / `atk=0`、`battleCounts=[4,4,4]`），控件断言期间不再清段 |
| 时序竞态 | 新数值节奏下首杀早于 `battle_kill_exp` 的初始 HUD 等级断言（进入战斗 <1s 已因击杀升到 Lv.16） | 进入战斗后立即 `XY.Battle.pause()` 停帧，断言初始 Lv.15 后真实点击「继续西行」，再等待击杀升级 |
| 用例同步 | 旧技能十式装配入口下线（`do:kit` / `do:kitpick` 移除）、战斗技能栏由五槽改为三槽；护法圈落地后需覆盖圈参数与甘露扩圈 | 删除 `skill_book_locked` / `skill_book_pick` 用例与 `skill_book` fixture，新增 `team_skills`；`battle_controls` / `battle_auto_form` 对齐三槽文案与 dots；`battle_kill_exp` 改动态等级断言；新增 `battle_ring` |
| 用例同步（S4 护法圈圈碰圈） | 血圈改为怪物碰撞圆（`foeR` 3.6/5.04/6.0 %W）、分离 `r_p+r_q`、甘露扩圈 0.25s smoothstep 坡道（`battle_ring` 旧等待 `r>32.5` 已无法区分坡道是否走满） | `battle_ring` 甘露等待改 `r>=41.59` 并增 AC-1 外切断言（view.w/h>0、`foeRings.length≥1`、全部 `dPx≥Rpx+f.r−0.5`、≥1 只 `|dPx−(Rpx+f.r)|≤2.5`）；`battle_3d_smoke` 强制 3D 后增同名外切校验与 `Field3D.info().units≥1`；+6 断言（2319→2325），用例 58 / 按钮 265 / 步骤 735 不变 |
| 审计误报 | 显示审计初版在三处误报：①「我的」页 `.panel` 滚动容器内被裁剪到可视区外的按钮（布局盒仍在，但未绘制）被判重叠；②寻宝页闭合 `<details class="fold">` 内按钮（Chrome 以 content-visibility 隐藏但布局盒仍在）被判重叠；③装备/图鉴锁定剪影的「？」占位符（`#8b8676` on `#d9ceb6`，2.33:1，位于 `opacity:.64~.66` 的 locked 容器）被判致命对比度 | `visual.py` 的 `AUDIT_JS` 增加：可见性按与所有 `overflow≠visible` 祖先求交后的裁剪矩形判定（`clippedRect`）；`visible()` 排除闭合 `<details>` 非 `summary` 内容；对比度跳过不含字母/数字/汉字的纯标点装饰占位符（记为已知可改进项）；11 条 3.0–4.5 对比度按规范降为 warning |
| 3D 用例 | 3D info 新字段断言首次超时，排查为用例侧 JS 谓词取值笔误（非产品缺陷） | 修正 `cases_3d.py` 的谓词后通过：390×372、ratio 1、models 15、calls 36~44、triangles 2.7 万~3.4 万、帧差约 2.6 万 px |
| 图字化遗漏 | S9 可见 CJK 扫描拦截 `demo/js/battle.js:908` 的 `.bt-percent`：普通关卡显示 `击杀 N/M` 未图字化且无 `data-gx-keep`，14 个战斗用例失败 | `battle.js:908` 加 `data-gx-keep`（battle keep 4→5，属设计 C1 保留边界；主战场 `N%` 仍经图字/文本分流），修复后全量 58/58、265/265、735 步 / 2319 断言通过 |
| 用例新增（run 20261221-1540-logo-click 首页 LOGO） | 首页 mast 替换为品牌 LOGO + 「关于 · 一路向西」页内面板新增 4 个按钮 key（`do:about`/`do:site`/`do:privacy`/`do:close`），原 58 用例无覆盖（全量覆盖门禁将退出码 3） | 新增 `tools/e2e/cases_brand.py`（`brand_about` 11 步 / 109 断言 / 3742ms、`brand_recovery_no_logo` 0 步 / 6 断言 / 416ms）+ `tools/brand-test.js`（matrix `node:brand` 第 17/21 套，42 项 / 159 断言，含 `brand-build.py --check` 子进程）；`tools/smoke.sh` +2 条首页 LOGO 断言；v0.4.30 新增 `BRAND_LOG[0]` 0.4.30 条目使 `brand_about` 108→109；实跑全量 64 用例 / 269 按钮 / 0 未覆盖 / 789 步 / 2630 断言 / 219.1s（v0.4.30 APK 重建后 run `20261222-145524-2566676`）/ 退出码 0；`home.png` 视觉基线随官方命令刷新（`LEDGER.md` +1 行，`tools/verify/baselines` 仅 `home.png`/`manifest.json`/`LEDGER.md` 3 文件变化） |
| 门禁（CI #95 失败） | `BRAND_LOG[0]` 新文案「品牌徽章与元页改进」在源码字符串中引入「徽」「牌」两字，`node:glyph` 的 `glyphs-build.py --check` 报「缺 2 多 0 缺:徽牌」，使 CI run #95 `test` job 在 `Unified verify (full, ci profile)` exit 1（`--fast` 与 `verify:apk` 均不含 `node:glyph`，本地此前未拦截） | 以 Noto Serif CJK Bold（`--index 2`）重建 `demo/js/glyphs.js` 并补 `tools/glyphs-chars.txt`（993 字，raw 570,955B / Node gzip(level 9) 201,910B / `--check` gzip=203271），提交 `5ab2f81`；`node tools/glyph-test.js` 14/14、`node tools/brand-test.js` 42/42（159 断言）、`bash tools/check-js.sh` OK；重建 APK 内嵌 `verify:apk` run `20261222-145524-2566676` 1/1 PASS（220.22s） |
| 用例同步（run 20261222-1338-ring-visual-outside 视觉外廓） | 2D/3D 视觉外廓避让（`Field.info().foeViews`、`Field3D.plan/views` 投影外廓）需覆盖 gap≥−0.5、3D 同帧一致与投影外接盒/角点不越圈、贴圈截图与视觉中心点击集火 | `tools/ring-test.js` 第 12 段 `testVisualViews` + `tools/effect-test.js`/`tools/field3d-test.js` 新断言；`tools/e2e/cases_battle.py` 增 `_visual_outside_js`/`_wait_visual_outside`/`_save_ground_shot`/`_pick_visual_center`；`battle_ring` 17→23、`battle_3d_smoke` 17→25 断言（+14，2630→2644），用例 64 / 按钮 269 / 步骤 789 不变；`ring_2d_tangent.png`/`ring_3d_tangent.png` 存 `.artifacts/button-e2e/visual/current/` |
| 用例同步（run 20261222-1448-auto-stage-chain 双模式自动续关/选关重玩） | 我的页移除「自动续关」开关（`do:toggle:autoNext` 下线，269→268 按钮、`profile` 流 8→7）；通关结算改双模式（主线自动续下一难、farm 重打同关、停结算页无「下一难」行/「前往下一难」）；旧 `settle_choose_next` 依赖的「默认停留 + 前往下一难」已废弃 | 删除 `settle_choose_next` 与 `run_stage28_choose` fixture；`run_stage28` 去 settings；新增 `fresh_run1`/`stage28_replay`/`run_next_locked`/`run_stage28_auto_next_off` fixture；`settle_win` 增无「前往下一难」断言；`settle_choose_map` 重写为取经图选 28 → 重温此难 → 战前 → `do:enter` → `run.id==28, run.mode=='farm'`；`settle_auto_continue` 无 settings + `run.get("mode") is None`；新增 `settle_fresh_auto`/`settle_replay_repeat`/`settle_next_locked`/`legacy_auto_next_ignored`；`profile_prefs`/`legacy_settings_migrate` 去 autoNext 断言（toggle 数量=4）；`tools/auto-chain-test.js` 重写双模式场景、`tools/time-test.js` 6 段双模式（189→202 断言）、`tools/meta-ui-test.js:254` 去 `['toggle:autoNext','auto']`；全量 67 用例 / 268 按钮 / 0 未覆盖 / 790 步 / 2701 断言 / 220.3s / 退出码 0；`profile.png` 视觉基线经官方命令刷新（`LEDGER.md` +1 行，仅 `profile.png`/`manifest.json`/`LEDGER.md` 变化） |
| 用例同步（run 20261222-1457-dungeon-every-10-levels 副本单副本 12 档 3 段） | 双副本 `garden`/`forge` 合并为单副本 `daily`「说书人 · 历练」12 档（Lv.10…120 每 10 级一档，3 段同页分段 `tier-seg-0/1/2` 各 4 档，`unlock:9`/`unlockAlt:27`，`left` 单数字 + `tierV:2` 幂等迁移）；旧 12 个副本键被 3 分段键 + 24 个 `fight-0..11`/`sweep-0..11` 取代，旧断言文案/档位数/双卡结构全部失效 | 更新 `cases_meta.py` 既有 9 个副本用例（`dungeon_sweep`/`dungeon_sweep_keep`/`dungeon_sweep_chain`/`dungeon_fight_loop`/`dungeon_win_first_again`/`dungeon_win_last_back`/`recovery_dungeon_*`）对齐单卡三段与「说书人 · 历练 · 第N档 · Lv.10N」文案；新增 5 用例 `dungeon_segments_back`(dungeon_high)、`dungeon_migrate`(dungeon_legacy)、`dungeon_unlock_alt`(dungeon_legacy_forge27)、`dungeon_max_zero_all_disabled`(dungeon_max_zero)、`dungeon_high_segments`(dungeon_high) 与 4 个 fixture（`dungeon_high`/`dungeon_max_zero`/`dungeon_legacy`/`dungeon_legacy_forge27`；`sweep_all_state` 改为 Lv.120 全 12 档首通、`fresh_meta` 含 `tierV:2`）；全量 72 用例 / 283 按钮（`dungeon` 流 12→27）/ 0 未覆盖 / 833 步 / 3055 断言 / 220.5s / 退出码 0；`tools/verify/baselines/visual/` 经官方命令刷新（`dungeon.png`/`inn.png` 预期变更，另 4 屏为官方 update 重渲染亚阈值噪声，见第六节刷新记录） |

## 九、已知限制与扩展指南

- 本套件验证浏览器中的 Web 包（同一份 `demo/` 同步为 APK 的 `app/www`），不替代真机安装、启动与人工抽查；MIUI 真机 `adb` 受 `INJECT_EVENTS` 限制无法注入点击，仍以 `install -r` + 启动 + 人工点击为准。
- **显示审计与视觉基线**（`tools/e2e/visual.py`）：`audit_elements` 检查横向溢出、可见交互元素 bbox≥16 且可访问名非空、同屏按钮重叠≤较小者 25%、文本截断、`img complete && naturalWidth>0`、`canvas` 尺寸>0、同源资源 fetch 全部 2xx、WCAG AA 对比度（<3.0 致命 issue 失败；3.0–4.5 warning 写入 `h.warnings` 与报告 `warnings`，不阻断）。对比度跳过渐变 / 背景图 / 半透明 / disabled / 纯标点装饰（如锁定剪影里的「？」占位符，实测 2.33:1，记为可改进项而非致命）；重叠/可见性按滚动容器裁剪后矩形与闭合 `<details>` 判定，避免误报。
- **视觉基线**：10 屏 390×844 截图存 `tools/verify/baselines/visual/<screen>.png`，`manifest.json` 记录 `version/viewport/shots{file,sha256}/env.ua`；普通运行基线缺失直接失败（断言提示 `bash tools/verify.sh --update-baselines --area visual --reason "更新原因"`）；UA 与 manifest 一致时严格比较（逐通道差>24 的差异像素 ≤1.0%），UA 不同时降级 32×32 块统计（块平均通道差均值 ≤12 且强差异块（单块最大通道差 >48）占比 ≤3%）并 print `WARN `（含 mean/max/强差异块占比与 UA）；视觉基线依赖 CJK 字体，CI 已安装 fonts-noto-cjk/-extra、fonts-noto-color-emoji、fonts-arphic-ukai/uming、fonts-droid-fallback，本地缺字体时请补装。基线更新经 `bash tools/verify.sh --update-baselines --area visual --reason "..."` 或 `XY_UPDATE_BASELINES=1 python3 tools/button-e2e.py --case verify_visual_elements`，更新记录追加到 `tools/verify/baselines/LEDGER.md` 并随提交评审。当前状态（全量实测，2026-12-22，run 20261222-1457-dungeon-every-10-levels，单副本 12 档 3 段）：`verify_visual_elements` 通过（1 用例 / 15 步 / 101 断言），10 屏差异 home/atlas/bag/profile/inn/world/gacha/wardrobe/codex 0/329160（0.000%）、dungeon 1/329160（0.000%），UA 一致且均 ≤1.0%，致命问题 0 / 对比度 warning 11；本次 `dungeon.png` 与 `inn.png` 基线经官方命令 `bash tools/verify.sh --update-baselines --area visual --reason "副本合并为单副本 12 档：历练页 3 段分段/12 档行/装备掉率 chip 与客栈 NPC sub 变更（run 20261222-1457-dungeon-every-10-levels）" --owner qa-agent` 刷新（`LEDGER.md` +1 行；`tools/verify/baselines` 共 8 文件变化：`LEDGER.md`/`manifest.json` + `atlas/dungeon/gacha/inn/profile/wardrobe` 6 张 PNG；其中 atlas/gacha/wardrobe/profile 为官方 update 分支无条件重渲染的亚阈值噪声，差异>24 像素 0/0/0/2、maxd 20/9/8/28，按纪律不手改、保留并记录）；若后续界面变更导致 >1.0% 失败，再用官方命令 `bash tools/verify.sh --update-baselines --area visual --reason "..."` 刷新并写入 `LEDGER.md`（不要手改 PNG / manifest）。
- **3D 品质**：`verify_3d_quality` 在 `battle_3d_smoke` 基础上补充 `info()` 诊断字段（ratio/pixelWidth/pixelHeight/calls/triangles/geometries/textures/frameMs/glError）、`.bt-ground` 像素/帧差统计与 360×640 resize 后 canvas 后备尺寸/ratio 断言；依赖 headless Chrome 的 SwiftShader WebGL2；`battle_3d_smoke` 另校验 3D 视觉外廓（`Field3D.views()` 与 `Field.info().foeViews` 同帧一致、全部 `gap≥−0.5` 且 ≥1 只贴圈 `|gap|≤3.5`、投影外接盒四至/16 角点到圈心 `≥1.04*Rpx−1.0`、外廓帧 `glError===0`）与 3D 视觉中心点击集火，贴圈截图 `ring_3d_tangent.png`（`.artifacts/button-e2e/visual/current/`）；SwiftShader 与真机 GPU 投影/帧率差异与极端姿态观感需人工目检。
- 使用 `prefers-reduced-motion: reduce` 与 390×844 视口保证稳定和速度；360px 窄屏与动效观感由既有静态测试 / 专项巡检覆盖。
- Canvas 战斗画面像素与真实听感不在此套件断言范围：战斗用例断言战斗状态、技能冷却、按钮文案与结算数据；音乐合成通过 Mock AudioContext 断言共享上下文、场景状态机、调度节点带 stop、duck / cue / 挂起与静音种子，音色与听感仍需人工抽查。
- **页面层级（最多跳一次）**：新增页面 / 入口 / 按钮必须遵守「主页面（底部五页签）→ 子页面最多 1 次整页跳转」：禁止子页面 → 子页面（第 2 次整页跳转），多级内容改用同页分段（`data-do="seg:<id>"`）/ 页内面板 / 抽屉浮层（规则见 `wiki/Frontend.md`「页面层级（最多跳一次）」与 `AGENTS.md` 硬约束 10）。分段 / 抽屉 / 浮层按钮必须纳入全量点击覆盖，并用 `XY.UI.navInfo()` 断言 `level <= 1`；涉及导航或界面改动须跑 `node tools/nav-test.js` 与 `python3 tools/button-e2e.py`。
- **新增按钮必须同时扩展用例**：界面新增按钮后，全量运行会因出现未点击 key 返回退出码 3。扩展步骤：
  1. 在对应 `cases_*.py` 中用 `@case("名称", "fixture", "说明")` 新增用例，或用例内点击新按钮；
  2. 需要新存档状态时在 `tools/e2e/fixtures.py` 增加 fixture 与存档构造；
  3. 云接口有新路由时在 `tools/e2e/mock_api.py` 补充 Mock；
  4. 本地 `python3 tools/button-e2e.py --case <名称>` 调试，再跑全量（或 `bash tools/verify.sh --full`）确认覆盖门禁通过；
  5. 在 `docs/button-e2e.md` 的本节与用例清单、`wiki/Testing.md` 同步记录。
- **新增显示屏**：在 `cases_visual.py` 的 `SCREENS` 与导航序列追加屏幕并调用 `visual.audit_elements(h, name)` / `visual.check_baseline(h, name)`，然后 `bash tools/verify.sh --update-baselines --area visual --reason "新增 <screen> 基线"` 生成基线 PNG 与 manifest 更新，并把记录写入 `LEDGER.md`（已在命令中自动追加）。统一验证入口、五领域映射、钩子与排错见 `docs/verification.md`。
