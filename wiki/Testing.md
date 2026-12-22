# 测试与质量门禁

## CI 门禁（统一验证入口）

统一入口：`bash tools/verify.sh`（= `python3 tools/verify.py`），单一事实源 `tools/verify/matrix.json`：
**25 项** = `syntax` + **21 套 node** + `pytest` + `smoke` + `browser:buttons`。每次修改后都跑这一套验证；
CLI 契约、影响面选择、基线治理与排错见 `docs/verification.md`，按钮 e2e 口径见 `docs/button-e2e.md`。

**模式与 profile**

- `--fast`：5 项（`syntax` + `node:difficulty` / `node:time` / `node:playability` / `node:field3d`），≤60s，`pre-commit` 用。
- `--changed`（默认）：按改动路径影响面选择；涉及 `demo/**` 必含全量按钮 e2e 与四套领域 node；受保护/未知路径强制 full。
- `--full`：全部 25 项（CI / 发版前）。
- `--profile apk|ci|release`：`apk` 只跑 `browser:buttons`，默认 `--root app/www`。

**其它参数**：`--list`、`--explain`、`--self-test`（76 项检查）、`--item`、
`--update-baselines --area difficulty|visual|all --reason TEXT`、`--pre-push-check`。

**退出码**：`0` 通过 / `1` 项失败 / `2` 环境错误 / `3` 门禁问题（覆盖门禁 / selfcheck / pre-push 等）。

**报告**：`.artifacts/verify/<run-id>/report.json`、`report.html`、
`logs/<safe-item-id>.log`（item id 中 `:` 替换为 `-`，如 `browser-buttons.log`）；
`.artifacts/verify/latest.json` 供 `--pre-push-check` 使用；`.artifacts/` 不入库。

**钩子**：`.githooks/pre-commit` 执行 `bash tools/verify.sh --fast`；`.githooks/pre-push` 执行
`python3 tools/verify.py --pre-push-check`（要求 `latest.json` 指向报告 `verdict=PASS`、`git_head == HEAD`、
`dirty == false`、`mode ∈ {changed, full}`）；安装：`git config core.hooksPath .githooks`。分支规则见 `skills/feature-branch-workflow/SKILL.md`：feature 临时分支 push 与 merge 后的 push 都必须在干净树、当前 HEAD 上跑过 `--changed`/`--full`；`--no-ff` 合并会生成新 merge commit，须在 merge 提交上重跑门禁后再 push `master`。

**CI（`.github/workflows/deploy.yml` → `test` job）**：安装 `server/requirements.txt` +
`server/requirements-dev.txt`（含 `playwright==1.55.0`、`pillow==11.0.0`）并安装 CJK 字体
（`fonts-noto-cjk`、`fonts-noto-cjk-extra`、`fonts-noto-color-emoji`、`fonts-arphic-ukai`、`fonts-arphic-uming`、
`fonts-droid-fallback`）后，**单步**执行 `bash tools/verify.sh --full --profile ci`（取代原逐条
check-js / node / pytest / smoke / button-e2e 步骤）；artifact 上传 `.artifacts/verify` 与
`.artifacts/button-e2e`（`if: always`）。

**领域（areas）**：`difficulty`（难度）、`playability`（可玩性）、`time`（时间）、`3d`（3D 效果）、
`display`（逐元素显示）、`foundation`（基础门禁）。五领域映射摘要（详见 `docs/verification.md` 第四节）：

| 领域 | 主要载体 |
|---|---|
| difficulty（难度） | `node:difficulty`（fast）+ `node:battle` / `level` / `dungeon` / `skill` + 战斗浏览器用例 |
| playability（可玩性） | `node:playability`（fast）+ `node:time` / `meta` / `gacha` / `fashion` / `meta-ui` / `bag-ui` / `support` / `auto-chain` + `verify_play_core_loop` / `verify_play_corrupt_save` + 按钮覆盖门禁 |
| time（时间） | `node:time`（fast）+ `node:meta` / `battle` + 时间相关浏览器用例 |
| 3d（3D 效果） | `node:field3d`（fast）+ `node:effect` + `verify_3d_quality` / `battle_3d_smoke` |
| display（逐元素显示） | `node:icon` / `meta-ui` / `fashion` / `ring` / `bag-ui` / `glyph` / `brand` + `smoke` + `verify_visual_elements`（逐元素审计 + 视觉基线）+ 全按钮 e2e 每步可见 CJK 扫描 |
| foundation（基础门禁） | `syntax` + 21 套 node + `pytest` + `smoke` |

## 25 项矩阵（`tools/verify/matrix.json`）

> 2026-12-22 实跑 `bash tools/verify.sh --full --profile ci`（run `20261222-132533-2322066`）：**25/25 PASS、总耗时 219.85s、退出码 0**（其中 `node:brand` 0.25s、`browser:buttons` 201.89s；`syntax` + 21 套 node + `pytest` + `smoke` 全绿，23 条非阻断 warning = playability 12 条已知 GAP + 视觉对比度 11 条）。
> 2026-12-22 单副本 12 档本 run 实跑 `bash tools/verify.sh --full`（工作区脏树，run `20261222-170032-3085767`，`git_head=6d2514b`、`dirty=true`）：**25/25 PASS、总耗时 236.82s、退出码 0**（`browser:buttons` 218.36s，e2e 内部 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / 3055 断言 / 220.5s；warnings 23 条 = playability 12 条已知 GAP + 视觉对比度 11 条）；五领域聚合 difficulty 5/5、playability 13/13、time 4/4、3d 3/3、display 11/11、foundation 12/12；提交后需干净树重跑。
> 2026-12-22 护法圈缩圈/视觉居中/叮噹声本 run（worktree `feat/ring-foe-center-ding`，`git_head=7a5572b`、`dirty=true`，生产 5 文件 + 测试/基线改动未提交）：`python3 tools/button-e2e.py` 全量实测 **72 用例全过 / 283/283 按钮 / 0 未覆盖 / 833 步 / 3059 断言（3055→3059，+4）/ 全量 314.97s（314970ms，与另一 e2e 进程并发；`battle_3d_smoke` 48370ms）/ 退出码 0**（`battle_ring` 6 步 / 28 断言 / 3762ms、`battle_3d_smoke` 4 步 / 24 断言 / 48370ms、`music_flow` 17 步 / 64 断言、`verify_3d_quality` 2 步 / 44 断言 / 4216ms、`verify_visual_elements` 15 步 / 101 断言 10 屏差异 0）；node 回归 **21/21 通过**（`ring`/`effect`/`field3d`/`music`/`battle`（无 SEED 多 seed 81 关）/`support`/`time`/`playability`/`difficulty`/`auto-chain`/`bag-ui`/`brand`/`dungeon`/`fashion`/`gacha`/`glyph`/`icon`/`level`/`meta`/`meta-ui`/`skill` 全部 exit 0 ）、`bash tools/check-js.sh` OK、`PATH=/opt/miniconda3/bin:$PATH bash tools/verify.sh --fast` **5/5 PASS（exit 0，3.29s，warnings 12）**、`server` pytest 19 passed、`bash tools/smoke.sh` PASS；`ring-test.js` 新增第 14 段 `testFormationGeometry`（四阵 aspect=1.78 下 `R≥far+pad`、每名存活英雄 `ringDist(h,c)+pad≤R+1e-9`、雁行 `far+pad=34.269≤rmax 36` 且甘露后 R 仍 34.27（几何下限之上扩圈不可见）、锋矢甘露 24→31.2（`rAdd=7.2`）、普度单独 24→28.8（`rAdd=4.8`）、影袭 `flankDone` 第 61 帧锁存后 400 帧不复位/第 75 帧触圈/触圈后 60 帧不入圈 = 不活锁）；难度基线经官方命令刷新（`LEDGER.md` 仅追加 1 行 difficulty，owner zhaozhang，短 sha 7a5572b；与 HEAD 基线对比 36 字段变化：elapsed 最大 +8.0%（`normal:27:202` 108.9→117.6）均在 ±20% 带内、`teamPower` 全不变、minHp 最大变化 `normal:51:15` 0.330→0.494（+0.164，改善方向，唯一超旧 ±0.15 带）、`weak:51:15` 0.097→0.006（deaths 0，贴边需评审）、`strong:51:15` 0.708→0.635；阈值不改）；未跑 `--full`（留给主代理在干净树执行）。**影袭走位已统一为一次性 `flankDone` 锁存版（`e.x<=unit.x` 锁存、`e.x>unit.x` 侧袭，与 index/§14 测试/文档一致），工作树无回退残留；21 套 node（含 `battle-test` 无 SEED 多 seed 81 关）与 `difficulty-test` 均通过。**

### 21 套 node 回归

既有 15 个脚本 + 新增 6 个（`difficulty-test.js`、`time-test.js`、`playability-test.js`、`field3d-test.js`、`glyph-test.js`、`brand-test.js`）；其中 `glyph-test.js` 第 2 条内嵌 `python3 tools/glyphs-build.py --check` 子进程门禁（源码字符提取漂移即失败，无字体、零第三方依赖），`brand-test.js` A1 内嵌 `python3 tools/brand-build.py --check` 子进程门禁（品牌资产漂移即失败）：

| 脚本 | 覆盖 |
|---|---|
| `auto-chain-test.js` | 双模式自动续关与选关重玩回归：新档主线自动续行（无 `autoNext`）/ 失败停恢复页 / 前五难免费护持与香火复活续行 / 主线 81 全通与重游停结算（无「下一难」行与「前往下一难」）/ 17→18 试炼缺 14 与 15→16 缺钥匙停结算并展示锁因 / 旧档无 `mode` 28→29 / farm 同关重打（含 81）/ farm 首通未渡章节 / farm 失败 / 复活 / 再次挑战保 `mode` |
| `battle-test.js` | 战斗规则、冷却、阵型、击杀小怪即时经验与失败回滚；卷均耗时下界 73（3-C1：`avg>=73 && avg<=135`），单关 minHp 多 seed 判定（4-C1：默认无 SEED 时 seeds 15/23/42 中 ≥2 个 ≥0.10 且三 seed 均值 ≥0.10；`SEED=15|23|42` 单 seed 为观测模式，minHp 门禁在默认无 SEED 运行汇总）；本轮护法圈缩圈（r0 32→24/rmax 45→36/pad 8→4）后第 4 难 wave1 曾暴露影袭侧袭 `e.x>32` 活锁，已改为一次性 `flankDone` 锁存（`e.x<=unit.x` 锁存、`e.x>unit.x` 侧袭，§14 断言第 61 帧锁存/第 75 帧触圈），默认 3-seed 81 难全过（exit 0） |
| `ring-test.js` | 护法圈回归（本轮新口径 `BALANCE.ring={r0:24,rmax:36,pad:4}`）：AC-1 抖动/排序与贴圈（`foeLim=foeR(kind)·W/100`，稳定帧逐怪 `ringDist≥lim−1e-6`、触圈 `|ringDist−lim|≤0.05`、`info().foeRings` 与 `r/dPx` 一致）、逼近与硬墙（`ring.next` 恰 +0.5s、隔圈攻 2.0s 节拍、wasTouch 吸附）、hitAt 节流、圈参数与 AC-4 甘露坡道（初始 r=24、甘露 rAdd=7.2=30%→31.2、0.25s smoothstep：step1 r≈24.350、step7≈31.110、step8 起 `|r−31.2|≤1e-6`、到期 r=24 不回吸、`expandRate=0` 首帧 31.2；普度 24×20%=4.8 不覆盖甘露、护身/普度 bell、流沙壁垒 sand）、形态优先级（focus ×1.3 比值判据）、AC-3 分离（重合 2 轮→`r_p+r_q`、14 怪 300 帧、flying/scroll 豁免）、AC-5 短画布（360×247 甘露 lim=34.8 / 390×372 boss lim=30 + normal lim=27.6 / 合成角固定点 y=10−lim/a）、AC-6/7 隔圈攻与 scroll（坐标恒 (68,51)、×0.8 圈伤）、AC-8 容量（`r0=24/rmax=36/pad=4`、`cap=24/30/34`、normal 最小配对 ≥7.15、100 怪×60 帧全 `ringDist≥lim−1e-6` 且有限）、第 12 段 `testVisualViews` 视觉居中于自身碰撞圆（①schema/覆盖：normal/elite/boss/flying + fake、bone `s.copies`、clone/未知 portrait、scroll 置圈心不入 `foeViews`、`foeRings` 仍含 scroll 不含 fake ②`v.x===foeRings.x` 容差 ≤1px、非飞行 `|v.y−gy|≤0.03d`、飞行 `(gy−v.y)/d∈[0.11,0.21]` ③`v.r=(K2D(rawKind)+0.15)d` 起且 ≤0.9d，未知 ≥0.86d，全局 `v.r≤1.62*rpx` ④`d=min(size*factor, FOE_D_K*rpx)`（`FOE_D_K=1.8`，非友军非 scroll；本场景三种均恰为 1.8*rpx 且 normal<elite<boss）⑤scroll 豁免不 push 且 `pick` 热区仍 ≥26×30px ⑥短画布 390×372 有限/无 NaN/≤1.62*rpx（不断言在画布内）⑦jitter 14 normal 300 帧按 seq 配对逐帧视觉位移 ≤2.5px、len 14 ⑧两次 draw `foeViews/foeRings/order` `JSON.stringify` 一致）；新增第 13 段 `testRingDing` 触圈叮噹声（①100 怪同帧最多 1 次 `ringDing` 且次帧 0 次、normal vol=0.85、pitch∈[0.5,2] ②同怪 0.4 战斗秒内不重复（离圈复位 `touchSfx`、冷却内回圈仍无声）③冷却结束后再触圈触发第二声且 pitch 同 seq 一致 ④同帧优先级 boss(1.1)>elite(1.0)>normal(0.85) 与遍历顺序无关 ⑤scroll/fake 触圈不触发且不置 `touchSfx`、混入 normal 仅 normal 响 ⑥`XY.Sound` 缺失触圈不抛错且状态机仍运行；audio.js 分支/throttle 80ms/pitch clamp [0.5,2]/静音 OFF/旧调用 `play('hit')` 与未知 name 安全）；前 11 段阈值按新口径重算；第 14 段 `testFormationGeometry` 四阵 far/far+pad/R 手算值表（锋矢 16.02/20.02/24、雁行 30.269/34.269/34.269、龟甲 26.841/30.841/30.841、锥形 20.287/24.287/24.287）、每阵 `R≥far+pad` 且每名存活英雄 `ringDist(h,c)+pad≤R+1e-9`、`R=max(far+pad,min(rmax,r0+ringAddNow()))`、雁行 `far+pad=34.269≤rmax 36` 与甘露后 R 不变（扩圈不可见）、锋矢甘露 24→31.2、普度 24→28.8、影袭 `flankDone` 一次性锁存/不复位/触圈后不再入圈（无活锁） |
| `support-test.js` | 三技与技能栏图标回归：四英雄固定本命/战技/绝技三槽、唐僧甘露/护身/普度、冷却制、每场限次与旧档兼容 |
| `level-test.js` | 120 级经验与成长、击杀小怪经验规则 |
| `meta-test.js` | 签到/活跃/离线/时间键 |
| `gacha-test.js` | 概率、保底、灵蕴与商店 |
| `dungeon-test.js` | 单副本「说书人 · 历练」共享 12 档：档位/分段（`segOfTier`/`defaultSeg`）与旧 `garden`/`forge` 别名同引用、§4.3 12 档数值表与战斗锚点、逐档等级门槛（`s.level >= Lv.10N`）与总入口 `unlock:9`/`unlockAlt:27`、`canEnter`/`canSweep` 顺序与文案、`migrateRun` 幂等、分档掉装品质支持集（档 1 {凡,良} vs 档 12 {灵,仙,神,圣} 不交、随机占优）与闸门（首通必掉 / 重复与扫荡 50% / 第 12 档 100%）、`lv≥82` 品质越界 clamp、资源行/装备行分离与 `lootLines`、扣次与首通解锁扫荡 |
| `fashion-test.js` | 时装归属/试穿 |
| `meta-ui-test.js` | 客栈系 UI 渲染 |
| `icon-test.js` | 图标注册表与兜底 |
| `effect-test.js` | 战斗特效与 3D 角色层静态约束（three 离线包与加载顺序、field3d 无随机数 / SkinnedMesh+toon+描边、无 THREE 时安全降级）；field 静态断言含 `foeRings`/`gx`/`foeR`，保持 86 帧 / Path2D 2 / field 0 random / battle 6 random、两次运行一致，scene 无 ringC/无 data.js 安全；本轮视觉居中静态 keys 为 `foeViews`/`FOE_D_K`/`K2D`/`K_UNKNOWN`/`planVisuals` 存在性，断言无 `RING_VIS`/`SAFE3D`/`SEQ_DIR`/`seqAngle`/`Rvis` 残留、`FOE_D_K=1.8`、`place()` 以 `FOE_D_K*rpx` 封顶（非友军非 scroll）、`planVisuals` 块无 `Rvis/ringC/ringR/RING_VIS/seqAngle`；scene 增 `info.ring===null`、`info.foeRings[0].x===300`、`|y−320.16|≤1e-9`、`foeViews.length===1`、`kind==='normal'`、`fake===false`、`x===300`、`d=min(size*scale 58.995, FOE_D_K*rpx 24.3)=24.3`、`|y−320.16|≤0.03*d`、`r∈[0.59d,0.9d]` 且 `r≤1.62*rpx`、两次 draw `JSON.stringify(foeViews)` 相等；scene 无 ringC 时 `foeRings` 仍 1 项且 `foeViews` 不外推（`x=300` 为自身碰撞圆心） |
| `bag-ui-test.js` | 装备页 UI 与状态层（十槽左 5 右 5 布局 / 专属七槽与公共三槽归属、公共首饰库佩戴/卸下/调配/一键最优、旧档迁移与入队继承、强化随首饰走、预设调配、掉落判重折银与奖励文案 / 槽位套装 30 套、品阶三阶、双戒共鸣、旧档回填、图录与热更） |
| `music-test.js` | 音乐系统：23 页独立曲台账与 MP3 资源（存在/大小/总量 ≤4.6MB）、资产路径异步解码与双 deck 交叉淡化/loopEnd=loopSec/预取/失败回退、共享 AudioContext、未手势不建上下文、全场景幂等/切换、duck、挂起恢复、结算曲、URL 静音与 `?music=synth` 强制合成；第 9.5 段 ringDing 叮噹声：`audio.js` `name === 'ringDing'` 分支、`throttle('ringDing', 80)`、`play(name, v, o)`、pitch `min(2,max(0.5,o.pitch))` 且非有限/非正回默认 1；沙箱实测默认 pitch=1 为 1 hiss（source+bandpass 3600Hz）+ 5 层 tone（主 2100Hz sine、底层 150Hz 不随 pitch 缩放、全带 stop 时间），pitch=5→clamp 2（4200/7200Hz）、pitch=0.1→clamp 0.5（1050/1800Hz）、pitch=0/−1/NaN/null 缺 o → 默认 1（2100Hz）；throttle 同 ms 与 79ms 内拦截、80ms 后放行；未知 name 与旧调用 `play('hit')`/`play('crit',.9)`/`play('ult',.8)` 安全且产生 tone |
| `skill-test.js` | 三技回归：四英雄固定 3 技（本命/战技/绝技）、12 枚 3D 技能图标、异宝仅属性、十式书/装配退场 |
| `difficulty-test.js` | 多养成档（normal/weak/strong）× 多 seed × 代表关难度模拟（胜负/耗时/最低血量/阵亡/战力曲线），与基线 `tools/verify/baselines/difficulty.json`（21 metrics）比较漂移带（win 不回退、elapsed ±20%、minHp ±0.15、teamPower ±8%）；189 条硬断言 + 84 条基线比较；本轮护法圈缩圈 + 几何/走位修正经官方命令 `bash tools/verify.sh --update-baselines --area difficulty --reason "护法圈 r0 32→24/rmax 45→36/pad 8→4 缩圈 + ringRadius 不变量(far+pad 下限) + 雁行翼位内收(46,34/46,68) + 影袭绕后一次性锁存，触圈/DPS 与 minHp 预期变化"` 重标定（`LEDGER.md` +1 行：owner `zhaozhang`、短 sha `7a5572b`；与 HEAD 基线对比 36 字段变化：elapsed 最大 +8.0%（`normal:27:202` 108.9→117.6）均在 ±20% 带内、teamPower 全不变、`normal:27:15` minHp 0.627→0.517、`normal:27:202` 0.594→0.520、`normal:51:15` 0.330→0.494、`normal:51:202` 0.552→0.567、`strong:51:15` 0.708→0.635、`weak:27:15` 0.230→0.179、`weak:51:15` 0.097→0.006（deaths 0，贴边需评审），全部 win=true；阈值/容差未放宽）；此前 S4 护法圈圈碰圈按 designer 路线 B 重标定 21 项（weak:27:15 0.382→0.230、weak:51:15 0.130→0.097，teamPower 21/21 不变；LEDGER owner=designer） |
| `time-test.js` | 05:00 日/周刷新边界、重复 tick 幂等、离线 8h/月卡 12h/月卡+终身 16h 封顶与领取幂等、倍速/步长上限、双模式自动续关（无 autoNext 开关：我的页仅 4 开关、farm 同关重打 / 主线自动续关 / 旧档兼容）与 checkpoint 恢复不重置、失败回营（202 断言） |
| `playability-test.js` | 坏档 fuzz 46 例归一、81 难可达、解锁/奖励幂等、无 NaN/Infinity、存档 roundtrip（16261 断言；12 条 GAP WARN 非阻断） |
| `field3d-test.js` | three 离线包与加载顺序、`info()` 诊断字段（ratio/pixelWidth/pixelHeight/calls/triangles/geometries/textures/frameMs/glError）、v0.4.30 脚点锚点回退（`p.ax ?? p.gx ?? p.cx`、`p.ay ?? p.gy ?? p.foot`，假 unit 无 gx/gy 仍安全）、标识/常量存在性（`BOB/PAD_T/PAD_B/PAD_H`、`UNKNOWN3D`、`rayToWorld/frameAt/hoverOf/boundsOf/measure/plan/views`）且断言无 `RING_VIS`/`SAFE3D`/`SEQ_DIR`/`seqAngle` 外推残留；`plan()` 仅单次 `measure(`（无多轮 `for/while` 迭代外推）、首循环写 `p.ax=p.gx??p.cx; p.ay=p.foot??p.gy??p.ay`、锚点 `A.x=p.gx; A.y=p.foot`（居中于自身碰撞圆）并回写 `p.ax/p.ay`、跳过友军与 scroll、`rec.x/y/r=m.mx/my/r`、`views()` 直接 `return lastPlan || []` 且 `planRec` 含 `seq/kind/fake/x/y/r`、`field.js` 将 `Field3D.views()` 投影为 2D `foeViews` 同字段契约、return 含 `plan, views` 且在 `info:` 之前、无 THREE stub（`F.plan([], {})===false`、`F.views()` 为 `[]`、`draw({},[],10)` 与无 gx/gy 假 unit 不抛）、`Field3D` 不引用 `XY.Field`、0 random、`info:` 1200 字符窗不破且窗内无 `plan:`/`views:`、`field.js` 数据流顺序 `planVisuals( < XY.Field3D.plan(units,s) < XY.Field3D.views() < XY.Field3D.draw(s,units,size)` |
| `glyph-test.js` | 图字注册表与 `XY.Glyph` 回归（14/14 用例；已纳入 matrix node 套件第 16/21 套）；第 2 条同时子进程执行 `python3 tools/glyphs-build.py --check`（嵌套模板感知字符提取，980 字；raw 562,641B / Node gzip(level 9) 199,398B；`--check` 输出 `gzip=200291` 为 Python `gzip.compress(mtime=0)` 口径，两口径均 ≤260KB 预算） |
| `brand-test.js` | 首页 mast 品牌 LOGO 与「关于 · 一路向西」页内面板回归（42 项 / 161 断言，A1–A7 / B1–B11 / C1–C21 / D1–D3；已纳入 matrix node 套件第 17/21 套）；A1 子进程 `python3 tools/brand-build.py --check`（`[brand-check] OK size=384x384 bytes=28806`）；覆盖 mast LOGO DOM/面板内容/`window.open` ok·throw·null 三态/`do:close`·Escape·`XY.Native.onBack()`/`?gx=0`/`s.run` 无 LOGO；`BRAND_LOG[0].v === XY.VERSION` 守卫 |

### 其余 4 项

- `syntax`：`bash tools/check-js.sh`（`demo/js/*.js` 语法检查）。
- `pytest`：`cd server && python -m pytest -q`（当前 19 passed）。
- `smoke`：`bash tools/smoke.sh`（python http.server + headless Chrome DOM 断言，`set -uo pipefail` 并显式检查退出码）；已纳入 matrix `smoke` 项，仍可单跑。
- `browser:buttons`：全按钮真实点击 e2e（**护法圈缩圈/视觉居中/叮噹声全量实测，2026-12-22，worktree `feat/ring-foe-center-ding`（`git_head=7a5572b`、`dirty=true`）：72 用例全过 / 283 按钮 / 0 未覆盖 / 833 步 / 3059 断言（3055→3059，+4）/ 全量 314.97s（314970ms，并发）/ 退出码 0（`battle_ring` 6 步 / 28 断言 / 3762ms、2D 视觉居中快照 n=14/foRings=14/maxDx=0/maxDyRatio≈0.0323/flyingN=1/flyMax≈0.297/maxRRatio≈1.408、`__ding` 5 条；`battle_3d_smoke` 4 步 / 24 断言 / 48370ms、3D 快照 viewsN=14/viewsMatch=true/cornersN=224/maxR3Ratio≈1.77；`verify_visual_elements` 15 步 / 101 断言 10 屏差异 0）；`battle_ring` 断言 23→28（r≥24、甘露后 r≥31.19、`_visual_outside_js` 视觉居中口径、包装 `XY.Sound.play` 记录 ringDing）、`battle_3d_smoke` 25→24（3D 改验同帧 `Field3D.views()` 一致 + 投影四至/16 角点有限，不断言 x 对齐与 r/rpx 上限——3D `rec.x=m.mx` 为投影 AABB 中心且 maxR3Ratio≈1.77）**；以下为历史记录**：单副本 12 档「说书人 · 历练」全量实测，2026-12-22，run 20261222-1457-dungeon-every-10-levels：72 用例全过 / 283 按钮 / 0 未覆盖 / dungeon 流 27 / profile 流 7 / 833 步 / 3055 断言 / 全量 220.5s（220542ms）/ 退出码 0**；用例 = 上一基线 67 + 新增 5（`dungeon_segments_back`、`dungeon_migrate`、`dungeon_unlock_alt`、`dungeon_max_zero_all_disabled`、`dungeon_high_segments`）；按钮 268→283（旧双副本 `garden`/`forge` 键替换为单副本 `do:tier-seg-0/1/2` + `do:fight-0..11` + `do:sweep-0..11`），`dungeon` 流 12→27；新增 fixture `dungeon_high`/`dungeon_max_zero`/`dungeon_legacy`/`dungeon_legacy_forge27`；`verify_visual_elements` 15 步 / 101 断言（5584ms；10 屏差异 home/atlas/bag/profile/inn/world/gacha/wardrobe/codex 0/329160、dungeon 1/329160，UA 一致 ≤1.0%）；视觉基线经官方命令刷新（`LEDGER.md` +1 行；`dungeon.png` 17.203%、`inn.png` 0.168% 为预期变化，`atlas/gacha/wardrobe/profile` 为官方命令重渲染的亚阈值像素噪声（差异>24 像素 0/0/0/2），未手改 PNG/manifest，详见 `docs/button-e2e.md`）；以下为历史记录**：双模式自动续关/选关重玩全量实测，2026-12-22，run 20261222-1448-auto-stage-chain（clean-root：HEAD demo 叠加本 run `demo/js/ui.js`、`demo/js/main.js`）：67 用例全过 / 268 按钮 / 0 未覆盖 / profile 流 7 / 790 步 / 2701 断言 / 全量 220.3s（220312ms）/ 退出码 0；用例 = 原 64 − 删除 `settle_choose_next` 1 + 双模式新增 4（`settle_fresh_auto`、`settle_replay_repeat`、`settle_next_locked`、`legacy_auto_next_ignored`）；按钮 269→268（我的页移除 `do:toggle:autoNext`），`profile` 流 8→7；改动用例实测：`settle_win` 2 步/38 断言、`settle_choose_map` 4/13、`settle_auto_continue` 5/33、`settle_fresh_auto` 0/20、`settle_replay_repeat` 4/17、`settle_next_locked` 1/22、`profile_prefs` 17/57、`legacy_settings_migrate` 2/20、`legacy_auto_next_ignored` 0/19；`verify_visual_elements` 15 步/101 断言（5796ms；10 屏差异 home/atlas/bag/profile/world/gacha/wardrobe/dungeon 0/329160、inn/codex 1/329160，UA 一致 ≤1.0%）；`profile.png` 视觉基线随官方命令刷新（`LEDGER.md` +1 行，仅 `profile.png`/`manifest.json` profile sha/`LEDGER.md` 三文件变化）；测量期间工作区含并行流水线（run 20261222-1457-dungeon-every-10-levels，历练十二档改版）未提交改动，污染树全量实跑 55/67 失败 12、252/265 按钮、未覆盖 13 均归并行，干净基线以 `.artifacts/clean-root/demo` 实测为准**）。交互反馈与状态保持全量实测，2026-12-22，run `20261222-145524-2566676`（v0.4.30 APK 重建后内嵌 `verify:apk`，基于 `5ab2f81`；首包 run `20261222-143455-2515499` 基于 `f4521a8`）：**64 用例全过 / 269 按钮 / 0 未覆盖 / 789 步 / 2630 断言 / 全量 219.1s（219077ms）/ 退出码 0**；本轮新增 4 用例：`dungeon_sweep_keep` 6 步 / 64 断言（1880ms）、`dungeon_sweep_chain` 5 步 / 34 断言（1397ms）、`activity_claimall_disabled` 8 步 / 15 断言（1874ms）、`meta_keep_scroll_fold` 24 步 / 61 断言（5561ms）；既有 `dungeon_sweep` 8 步 / 40 断言（1895ms）、`activity_week` 19 步 / 53 断言（3556ms）；`verify_visual_elements` 15 步 / 101 断言（5505ms，10 屏差异 home/atlas/bag/world/gacha/wardrobe/codex/dungeon 0/329160、profile/inn 1/329160（均 0.000%，UA 一致 ≤1.0%），致命问题 0、对比度 warning 11）；S4 新增 6 条断言：`battle_ring` 步骤 6 断言 14→17、`battle_3d_smoke` 步骤 4 断言 14→17（强制 3D 后 AC-1 外切 + `Field3D.info().units>=1`），用例 / 按钮 / 步数不变；S9 接入每步可见 CJK 扫描并为 `fresh_nav` 增 6 条 `?gx=0` 降级断言（59→65；`verify_play_core_loop` K4 起 60 断言），断言数 S8 2313 → 2319；S9 首轮被 `battle.js:908` `.bt-percent`（普通关卡 `击杀 N/M`）未图字化拦截（当时 44/58、按钮 243/261、未覆盖 18、596 步、1903 断言、exit 1），ui-agent 加 `data-gx-keep`（battle keep 4→5，属设计 C1 保留边界；主战场 `N%` 仍走图字/文本分流）后复跑通过；269 按钮覆盖门禁，当前 64 用例 = 原 53 + 原新增 4 + 并行音乐 `music_routes` 1 + 交互反馈 4 + 品牌 2（本 run 新增 `brand_about` 11 步 / 109 断言 / 3742ms（v0.4.30 新增 `BRAND_LOG[0]` 0.4.30 条目使 108→109）、`brand_recovery_no_logo` 0 步 / 6 断言 / 416ms，+4 按钮 `do:about`/`do:site`/`do:privacy`/`do:close`，`flow_of` 归 `misc`）），经 `bash tools/verify.sh --full --profile ci`（CI）调度，见下节与 `docs/button-e2e.md`；2026-12-22 视觉外廓同步（run 20261222-1338-ring-visual-outside）全量实测：**64 用例全过 / 269 按钮 / 0 未覆盖 / 789 步 / 2644 断言（2630→2644，+14）/ 全量 215.0s（215026ms）/ 退出码 0**，`battle_ring` 6 步 17→23 断言（全量内 3718ms；2D 外廓快照 n=14/foRings=14/minGap≈−2.8e−14/tangent=0）、`battle_3d_smoke` 4 步 17→25 断言（全量内 16711ms；3D 快照 n=14/viewsN=14/viewsMatch=true/minGap=tangent=0.99991/minBox=minCorner=2.32655）、`verify_3d_quality` 2 步 44 断言（2944ms）；用例/按钮/步骤不变；贴圈截图 `ring_2d_tangent.png`、`ring_3d_tangent.png` 存 `.artifacts/button-e2e/visual/current/`。

## 全按钮真实点击 e2e

方案（3 个 plan-agent 方案的选定结果）、架构、用例矩阵、按钮 key 规则与覆盖门禁、本轮修复缺陷及扩展指南见 `docs/button-e2e.md`。要点：

- 入口 `python3 tools/button-e2e.py`（`--root`/`--case`/`--list`/`--headed`）；退出码 0 通过 / 1 用例失败 / 2 环境错误 / 3 有未覆盖按钮。
- 同源单服务器（静态 + `/xiyou/api/v1` 内存 Mock）+ 确定性时间与随机 + 每用例独立 context；390×844、`zh-CN`、`reduced_motion=reduce`。
- 扫描 `#screen` 全部可见 `button` 并归一化 key，全量运行要求发现集合全部被真实点击；禁用按钮用 `click_disabled` 验证不可改变状态。
- 统一验证与新增四用例：`browser:buttons` 在 `bash tools/verify.sh --full`（`--changed` 命中 `demo/**` 时亦必选）内执行；本需求新增 4 个用例：`verify_play_core_loop`（新号核心闭环）、`verify_play_corrupt_save`（坏档恢复）、`verify_3d_quality`（3D 诊断/像素/帧差/resize/回退）、`verify_visual_elements`（10 屏逐元素显示审计 + 视觉基线；`audit_elements` 审计横向溢出 / 交互元素 bbox≥16 且可访问名非空 / 同屏按钮重叠≤25% / 文本截断 / 图片与画布 / 同源资源 2xx / WCAG 对比度（<3.0 致命、3.0–4.5 warning 写入 `h.warnings`））。视觉基线 `tools/verify/baselines/visual/`（10 屏 390×844 PNG + `manifest.json`，UA 一致严格 diff≤1.0%；UA 不同降级 32×32 块：mean≤12 且强差异块（>48）占比≤3%，打 `WARN ` 并写 `h.warnings`；依赖 CJK 字体，CI 已安装）；难度基线 `tools/verify/baselines/difficulty.json`；台账 `tools/verify/baselines/LEDGER.md`（`--update-baselines` 自动追加，最新一条为 2026-12-22 难度基线刷新（护法圈缩圈，owner zhaozhang，短 sha 7a5572b）；此前为单副本 12 档视觉基线刷新，owner qa-agent，短 sha 6d2514b）；更新走 `bash tools/verify.sh --update-baselines --area difficulty|visual|all --reason "..."`。e2e 报告在 `.artifacts/button-e2e/report.json`、失败截图在 `.artifacts/button-e2e/shots/`，随 verify 报告经 artifact 上传；详见 `docs/verification.md`。本轮交互反馈新增 4 用例：`dungeon_sweep_keep`（扫荡原地更新：`.panel`/按钮/行节点引用不变、不弹 toast、结果条唯一且紧邻对应 `data-diff` 行、role=status/aria-live/data-gx-keep、保滚动不遮挡、重载后结果条消失且存档保留）、`dungeon_sweep_chain`（连点两次不吞、次数耗尽后该段 8 键（4 fight + 4 sweep）全禁用、禁用点击无副作用）、`activity_claimall_disabled`（一键领取可领时启用 → 点击提示「已领取 9 项：」→ 领取后禁用 → `click_disabled` 无 toast 无状态变化）、`meta_keep_scroll_fold`（活跃/寻宝/图鉴/时装同视图重绘保 `.panel.scrollTop` 与 fold 展开态，离开再回恢复默认；图鉴因减字 P2 已无 fold 仅测滚动保持）。
- APK 构建：`app/package.json` 的 `build:android` 末尾执行 `npm run verify:apk`（= `python3 ../tools/verify.py --full --profile apk --root www`，统一入口包装全量浏览器套件，`apk` profile 只跑 `browser:buttons`、默认 `--root app/www`），未通过则构建失败、不得发布；旧 `npm run verify:buttons` 保留可单独复跑。
- 3D 用例 `battle_3d_smoke`：默认校验自动化 / SwiftShader 环境回退 2D；再以 `window.__xyForce3d=true` 强制进入 3D 战场，校验三画布叠层、模型与骨骼实例、3D 层尺寸、倍速与托管按钮可用、战场点按可集火选中敌人，以及关闭开关后回退 2D。v0.4.30 起另校验 3D 视觉居中：`foeViews` 由 `Field3D.views()` 同帧回传（视图数一致、`seq/kind/fake/x/y/r` 逐项一致 |Δ|≤1e-6）、投影四至与 16 角点有限（`corners` 16×viewsN）、贴圈帧 `glError===0`、贴圈截图 `ring_3d_tangent.png`（`.artifacts/button-e2e/visual/current/`）、视觉中心点击集火选中（`.bt-legend` 出现 `集火·`）；3D `rec.x=m.mx` 为投影 AABB 中心（非 gx）且实测 maxR3Ratio≈1.77，故 3D 侧不断言 x/y 对齐与 r/rpx 上限（2D `battle_ring` 校验这些）。
- 音乐路由用例：`music_flow` 覆盖手势解锁/场景切换/开关持久化/暂停压低/撤退进 recovery→settleFail→营地/生命周期挂起/URL 静音；`music_routes` 逐页断言 camp/atlas/prep/team/bag/profile/cloud/inn/sign/offline/dungeon/world/gacha/wardrobe/codex 等页面专属曲生效。
- 护法圈与新三槽用例：`battle_ring` 校验 `XY.Field.info()` 圈参数（r≥24、圆心可见）与画布叠层、×3 日志伤害、唐僧甘露后圈扩大（r≥31.19，实际 31.2，0.25s 坡道走满）且 legend 提示「甘露」；并校验 AC-1 外切：view.w/h>0、`foeRings.length≥1`，`Rpx=i.ring.r*view.w/100`、`Cx=i.ring.x*view.w/100`、`Cy=i.ring.y*view.h/100`、`dPx=hypot(f.x−Cx, f.y−Cy)`（`foeRings` 的 x/y 已是像素，等于 `ringDist*W/100`），全部 `dPx ≥ Rpx+f.r−0.5` 且 ≥1 只 `|dPx−(Rpx+f.r)|≤2.5`；`battle_3d_smoke` 强制 3D 后做同名外切校验并断言 `XY.Field3D.info().units≥1`；`battle_controls` / `battle_auto_form` 对齐三槽技能文案与 dots；`battle_kill_exp` 动态等级断言（全队一致且 ≥Lv.16）；`team_skills` 校验西行队伍三槽技能卡并断言旧技能十式装配入口（`do:kit` / `do:kitpick`）已移除。减字 P0 后战斗断言对齐短文案（`.bt-focus` 短式「荐·阵形」、`.bt-log`「伤 X · 杀 Y」、`.bt-legend` 技能名/「自动托管」、失败页「败 · 香火续行」）；减字 P1 同步 `scout_forms` 阵形短注解（攻+20% · 减伤20% 等）、`inn_rich_sign_offline` 离线大数字「8.0 / 8h」+「上限 8h」、`team_skills` 技能卡主显 `brief`/「细则」折叠，客栈去导语、历练去须知并折叠副本说明、7 列签到条、装备品阶色边+形状、五行色，视觉基线按 `--update-baselines --area visual` 更新；减字 P2 同步 `codex_rich` 改查 9×9 点阵 `.codex-entry.seen=27/.locked=54`，`meta-ui-test` 时装去零战力承诺断言改 `fit-grid`，图鉴「已降服」保留在 `aria-label`/`title`，寻宝规则收进「概率公示」、历练胜利去扫荡教学卡、阶段 flavor 压为 `boss · 土·怕木`，动效均受 `prefers-reduced-motion` 关闭；用例/按钮/步数/断言数不变。CI 稳定性：`verify_3d_quality` 非背景覆盖率上限由 98% 调至 99%（全屏 WebGL 在 GitHub 软件渲染实测 98.06%），下限与颜色数/帧差断言不变。扫荡原地结果条与 `claimAll` 空态禁用落地后测试同步：`meta-ui-test` 改查 `.dw-result` 原地结果条（唯一/紧邻/role=status/aria-live/data-gx-keep/银两增加与 `claimAll` 空态禁用防御），`dungeon_sweep` 断言 `.dw-result` 文案（同名奖励聚合如 `强化符 20% ×2`），`activity_week` 断言无奖励时 `do:claimAll` 禁用并用 `click_disabled` 保留按钮覆盖且点击不弹 toast；新增 `sweep_all` fixture 与 4 用例；用例 58→64（含并行品牌 2）、按钮 265→269、步骤 735→789、断言 2325→2630（2026-12-22 全量实测；v0.4.30 新增 `BRAND_LOG[0]` 0.4.30 条目使 `brand_about` 108→109）；本轮视觉居中/叮噹声同步（2026-12-22，worktree `feat/ring-foe-center-ding`）：`battle_ring` 改 `_wait_visual_outside` 为“视觉居中于自身碰撞圆且随 rpx 缩放”（`v.x===foeRings.x` 容差 ≤1px、非飞行 `|v.y−gr.y|/gr.r≤0.035`、飞行 `0<(gr.y−v.y)/gr.r≤0.40`、`v.r/gr.r≤1.62`、scroll 不入 `foeViews`、非 fake 视图 seq 全在 `foeRings`、fake 不入 `foeRings`），并包装 `XY.Sound.play` 记录 `window.__ding`（`ringDing` ≥1 次、v∈{0.85,1.0,1.1}、pitch∈[0.5,2]），断言 23→28；`battle_3d_smoke` 改验 3D 同帧 views 一致 + 四至/16 角点有限，断言 25→24；全量 72 用例 / 283 按钮 / 0 未覆盖 / 833 步 / 3059 断言（3055→3059，+4，其余用例不变）。
- 图字化（方案 B）门禁：`node:glyph`（matrix 第 16/21 套，14/14）+ `node:brand`（第 17/21 套，`tools/brand-test.js` 42 项 / 161 断言，含 `python3 tools/brand-build.py --check` 子进程门禁；`brand=true` mast 不走 `Glyph.render`，`.sr-only` 全仓唯一 1 处）+ 全按钮 e2e 每步 `window.__xyE2EScanCJK()` 可见 CJK 扫描（`#screen` 内 `SHOW_TEXT` TreeWalker；跳过 `.sr-only` / `[data-gx-keep]` / `[hidden]` / `script`/`style`/`option`/`textarea`/`input` / `display:none` / `visibility:hidden` / `getClientRects().length===0`；剩余文本命中 CJK 即 `AssertionError` 并列出节点与总数；`XY.Glyph.enabled()===false`（`?gx=0` / `xy_glyph_off=1`）时跳过）+ `fresh_nav` 的 `?gx=0` 页面级降级断言（`XY.Glyph.enabled()===false`、`#screen .gx` 为 0、首屏原文文本，回 `/` 恢复图字）+ `.gx` 原文语义读取统一经 `window.__xyE2EText`（临时 `.gx .sr-only{position:static!important}`，避免 `innerText` 在每个 `.gx` 边界插入换行）。S9 扫描曾拦截唯一生产遗漏 `demo/js/battle.js:908` 的 `.bt-percent`（普通关卡 `击杀 N/M`），已加 `data-gx-keep`（battle keep 4→5，设计 C1 保留边界；主战场百分比 `N%` 仍走图字/文本分流）。v0.4.30（`5ab2f81`）BRAND_LOG 新文案引入「徽」「牌」→ 以 Noto Serif CJK Bold 重建图字表 993 字（raw 570,955B / Node gzip(level 9) 201,910B / `--check` gzip=203271）并补 `tools/glyphs-chars.txt`，`node tools/glyph-test.js` 14/14、`node tools/brand-test.js` 42/42（159 断言）。run 20261222-1457-dungeon-every-10-levels 单副本 12 档文案调整后以 Noto Serif CJK Bold 重建图字表（980 字，raw 562,641B / Node gzip(level 9) 199,398B / `--check` gzip=200,291），`node tools/glyph-test.js` 14/14、`python3 tools/glyphs-build.py --check` OK。

## 后端测试现状（`server/tests/`）

- `conftest.py`：导入前注入 `XIYOU_DB_DSN=sqlite://` 与 `XIYOU_JWT_SECRET=test-secret`；内存 SQLite（`StaticPool`）；autouse 清限流器；`auth_headers` 夹具。
- `test_auth.py`(7)：注册/重复 409/短密码 422/错误密码 401/refresh 新 token/无 token 401 与 `revision:0`/登录第 11 次 429。
- `test_save.py`(7)：未认证 401/首存 revision=1/过期 revision 409 带当前档/非 JSON 400/slot 越界 400/超 256KB 413/两线程并发 CAS/非对象 JSON 400。
- `test_leaderboard.py`(4)：上报可见/多次取最大/limit 越界 422/非法 metric 400。

### 测试缺口

1. 未覆盖路由：`/notice`、`/config/manifest`、`/config/file/{name}`（含 404/路径穿越/损坏 JSON）、`/health`、CORS 预检。
2. 鉴权边界：refresh 过期/篡改/类型混用、禁用用户登录或 refresh 被拒、禁用/删除后 access 仍可用（现存缺陷无测试暴露）。
3. 限流：仅测同 username 第 11 次；缺 register 限流、IP 维度、大小写/尾空格变体、refresh 无限流断言。
4. 存档：缺跨用户越权隔离、slot 2/3 互不影响、GET 非法 slot、revision 边界、`device_id` 超长、深层嵌套 JSON。
5. 排行榜：缺未认证 401、value 负数/超 1e9 截断、并发首报冲突、season 脏数据。
6. **方言差异**：测试跑 SQLite，生产 MySQL（大小写不敏感、PAD SPACE、并发语义），P1-1/P2-1 类缺陷无法被发现；建议 CI 加 MySQL service 容器跑核心用例。
7. 迁移：无 `alembic upgrade head` 与 `Base.metadata` 一致性校验。
8. 配置启动：缺环境变量报错、JWT 密钥强度、`max_save_bytes` 覆盖。

## 前端测试建议（按优先级）

1. **脏存档模糊测试**：畸形 JSON（缺字段、错误类型、越界 `q`、非法 `heroes`、字符串 `silver`、`__proto__` 键、超大数组）→ 断言不抛异常、可回退 `:bak`/`fresh()`、输出满足归一化不变量。→ **已落地**：`tools/playability-test.js`（坏档 fuzz 46 例归一）+ 浏览器用例 `verify_play_corrupt_save`（坏档恢复）已覆盖。
2. **帧循环回归**：可注入时钟模拟 ×3 速连推 10 关，断言仅 1 条活跃 rAF、无跨战斗时间跳跃、`stop/pause` 后无残留。→ **部分已覆盖**：`tools/auto-chain-test.js` / `tools/time-test.js` 覆盖自动续关节奏、步长与倍速上限；单 rAF / 跨战斗时间跳跃 / stop/pause 残留仍未覆盖。
3. **快照 → 归一化等价性**：配合存档版本迁移表。
4. **抽卡统计**：固定 RNG 序列验证 60 抽必神、十连必灵、新手 10 抽、重复转灵蕴、周重置。
5. **经济不变量**：随机 1000 次掉落/强化/一键强化，断言银两与强化符不为负、预算上限生效。
6. **云同步状态机**：401/409/5xx/超时/revision 异常的本地保护与冲突备份。
7. **渲染转义烟测**：注入 `<img onerror>`、`"` 的存档数据，断言输出无未转义 `<`/`"`。

## 待补的 CI 检查

统一验证系统已接入 CI 单步（`bash tools/verify.sh --full --profile ci`）与 APK `verify:apk`（见 `docs/verification.md`），原逐条 check-js / node / pytest / smoke / button-e2e 步骤已由统一入口取代。以下检查仍未接入：

- 版本一致性校验（`XY.VERSION` vs `app/package.json` vs `build.gradle` vs `deploy/apk/index.html` vs `privacy.html`）。
- `pack.sh` 产物冒烟（必需文件存在、无 `.env`）。
- `app/scripts/copy-web.js` 等脚本语法检查、`pip-audit` / 依赖锁文件校验、actions 固定 SHA。
- "业务 JS 禁止裸 `innerHTML` 拼接存档字段" 的 grep 规则（白名单 `cloud.js` 的 `esc`）。
- SwiftShader 与真机 GPU 投影/帧率差异、极端姿态（贴圈/叠怪/抖动极限）观感需人工抽查：`battle_3d_smoke`/`battle_ring` 只断言确定性几何与截图产物（`ring_2d_tangent.png`、`ring_3d_tangent.png`），不能替代真机目检（见 AC-11）。
