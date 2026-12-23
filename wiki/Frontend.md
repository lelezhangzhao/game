# 前端代码地图（`demo/`）

## 脚本加载顺序（`demo/index.html`）

```
data.js → skill-icons.js → balance.js → cloud.js → state.js → audio.js → music-manifest.js → music.js
→ portraits.js → icons.js → glyphs.js → fashion.js → meta.js → gacha.js → dungeon.js
→ armory.js → (vendor/pixi) → (vendor/three) → field3d.js → field.js → battle.js
→ equip-icons.js → bag.js → ui.js → ui-meta.js → main.js
```
（`demo/index.html` 共 26 个 `<script>` = 24 个 `js/` 业务脚本 + 2 个 `vendor/`（`vendor/pixi/pixi.min.js`、`vendor/three/three.min.js`）；本轮新增 `js/armory.js`（兵典 100 式纯数据 / 纯函数注册表，位于 `dungeon.js` 之后）；旧 `js/skills.js` 与 28 枚十式书旧 webp 已删，保留 12 枚在用技能图标 `assets/skills/*.webp`。）

顺序约束：

- `skill-icons.js`（`XY.SkillIcon`，12 枚在用技能图标注册表）在 `data.js` 之后、`balance.js` / `state.js` 之前；`balance.js` 在求值阶段就执行 `apply(loadCache())`，必须在 `data.js` 之后。
- `cloud.js`（定义 `XY.Storage`）必须在 `state.js` 之前；`music-manifest.js` 在 `audio.js` 之后、`music.js` 之前；`equip-icons.js` 在 `bag.js` 之前；`ui.js` 必须在 `ui-meta.js` 之前；`main.js` 最后启动。
- `vendor/three/three.min.js`（Three.js r187 离线 IIFE，挂 `window.THREE`）必须在 `field3d.js` 之前，`field3d.js` 必须在 `field.js` 之前；无 THREE 时 `XY.Field3D` 降级为空实现。
- `armory.js`（`XY.ARMORY` 兵典 100 式注册表）在 `dungeon.js` 之后、`field3d.js` / `field.js` 之前；缺载时 `field.js` 的 `paintWeapons()` 早退且 `wOn=false`，护法圈与武器绘制静默回退 legacy，不抛错。
- 图字加载顺序：`icons.js` < `glyphs.js` < 首个调用方（`field.js` / `battle.js` / `bag.js` / `ui.js` / `ui-meta.js` / `cloud.js` / `icons.js` 兜底）< `main.js`；`glyphs.js` 提供 `XY.Glyphs` 数据块与 `XY.Glyph` 运行时（`icons.js` 的局部 `gx()` 在加载期只定义、渲染期才调用 `XY.Glyph.render`）。缺载时 `field.js` 的 `glyph()` 直接跳过不崩，`icons.js` 的 `gx()` 兜底为纯文本；`?gx=0` / `xy_glyph_off=1` / 数据缺失时 `XY.Glyph.enabled() === false`，全局降级为纯文本。

## 模块职责表

| 文件 | 层次 | 职责 | 主要接口 |
|---|---|---|---|
| `data.js` | 数据 | 静态数值与内容表：五行、`BALANCE`（含护法圈 `BALANCE.ring`，不热更）、`LEVEL`(120 级)、`HEROES`、`STAGES`(81 难)、`SLOTS/QUALITY/SCHOOLS/SETS`、`SLOT_SETS`(衣/链/戒各 10 套)、`RELICS/MOUNTS/PETS`、`HERO_WEAPON`(本命武器)、`DROP_SLOTS/DROP_WEIGHTS`(掉落槽位权重)、`ITEM_NAMES`、`ENHANCE`、`buildWaves/buildRoute/battleCounts/power`、`apiBase`、`VERSION` | 表与纯函数 |
| `balance.js` | 数据 | 数值热更新：启动读缓存覆盖白名单字段，异步拉 `/config/manifest` 写缓存（下次启动生效） | `apply/check/loadCache` |
| `cloud.js` | 基础 | `localStorage` 封装（账号隔离 key、`:bak`、`:conflict`、v1 迁移）、登录/注册、Bearer+refresh、15s 超时、409 冲突、乐观锁同步状态机、存档 UI | `XY.Storage`、`XY.Cloud.*` |
| `state.js` | 状态 | 唯一权威存档 `S`：`fresh/load/save/reset`；装备掉落/穿脱/ 套装/强化/预设；专属七槽（`heroGear[hid].slots`）与全队共享公共首饰库（`sharedGear` + 每人 `worn`，`setWear/autoWearShared/autoBestAccessories`）；旧档迁移与入 队继承 `inheritGear`；等级经验；`reward()`；关卡解锁与进度（`available/canChallenge`，已渡关卡可重游） | `XY.State.*` |
| `meta.js` | 状态 | 留存子系统（`s.meta` v2）：东八区 05:00 日/周键、签到、日常活跃、周常、离线收益、会员模型、图鉴里程碑、副本次数累计 `tick()` | `XY.Meta.*` |
| `fashion.js` | 状态 | 时装/坐骑/宠物皮肤表与归属、`startTrial` 1h 试穿、`glamour` 风华值 | `XY.Fashion.*` |
| `gacha.js` | 状态 | 寻宝抽卡：概率、保底（60 抽神/十连必灵/新手 10 抽）、重复转灵蕴、记录、灵蕴兑换、功德商店 | `XY.Gacha.*` |
| `dungeon.js` | 状态 | 日常副本「说书人 · 历练」单副本共享 12 档（`id:'daily'`，`garden`/`forge` 仅作同一引用别名）：档位/分段（`tierIndex`/`segOfTier`/`defaultSeg`）、总入口 `unlock:9`/`unlockAlt:27` 与逐档等级门槛 `tierLocked`（`s.level >= Lv.10N`）、共享次数 `leftOf`、首通/扫荡、资源与装备掉落（`grantReward`/`grantGear`，首通必掉 + 重复/扫荡 50% + 第 12 档 100%）、旧档 `migrateRun`、构造战斗 `stage()/battleOpts()` | `XY.Dungeon.*` |
| `audio.js` | 表现 | WebAudio 程序化音效（压缩器、噪声、节流、`?sound=0`、手势解锁） | `XY.Sound.*` |
| `music-manifest.js` | 数据 | 23 个页面/场景独立配乐台账：`page/title/bpm/mode/loopSec/instruments/synth`，`base='assets/music/'`、`ext='.mp3'`；`synth` 为无资源/无解码/`?music=synth` 时的程序化兜底曲名（camp/inn/battle/boss） | `XY.MusicManifest` |
| `music.js` | 表现 | 背景音乐主路径：按台账加载 `assets/music/<scene>.mp3`（fetch→decodeAudioData、LRU 缓存 6、解锁 1.2s 后预取热门页、双 deck 0.45s 交叉淡化、`loopEnd=loopSec` 消 MP3 帧填充）；兜底回退程序化五声 4 曲（camp/inn/battle/boss，逻辑 `current` 仍为页面 id）；支持 `?music=0`、`?music=synth`、首次手势解锁、duck、挂起恢复 | `XY.Music.scene/cue/unlock/setOn/suspend/resume/duck/battleStart/battleVariant/battleEnd/status/log` |
| `portraits.js` | 表现 | 头像/技能图标/全身立绘内联 SVG dataURL 缓存与皮肤配色 | `XY.portrait/skillIcon/fullBody` |
| `skill-icons.js` | 表现 | 12 枚在用技能图标注册表，三主题切换（ink/dunhuang/glaze）：`THEME_DIR` 映射目录、`setTheme(t)` 唯一写入 `document.body.dataset.skillTheme`、`html()` 按当前主题拼接 src；`BASE='assets/skills/'` 不变；缺图 `onerror` 回退单字水墨；休眠 kind 返回空串交 `portraits.js` 兜底；同时供队伍卡 `.bt-dots` 三槽徽记与战斗 HUD 技能栏 `.bt-skills` 令符槽消费 | `XY.SkillIcon.BASE/IDS/BY_KIND/iconId/html/setTheme/getTheme` |
| `equip-icons.js` | 表现 | 十槽装备水墨金箔 3D 浮雕 SVG 图标 + 共享 defs 与缓存 | `XY.EquipIcon.*` |
| `icons.js` | 表现 | 50 枚 3D 图标注册表（`assets/icons/*.webp` 50 枚）+ 单字兜底经 `XY.Glyph.render` | `XY.Icon.*` |
| `glyphs.js` | 数据 + 表现 | 全界面图字注册表 + 运行时：`XY.Glyphs` 数据块（`v/font/license/units/asc/desc/chars/digits/sym/field`，由 `tools/glyphs-build.py` 生成，勿手改 `@glyph-data` 标记区）、字符清单 `tools/glyphs-chars.txt`（1061 字 + 10 数字 + 5 符号）、字体 Noto Serif CJK SC Bold（SIL OFL 1.1，`tools/fonts/`）、raw 618,632B / gzip 219,442B（Python `gzip.compress` 口径，Node gzip(level 9) 218,507B）、`.gx` DOM 结构、`field` 4 字预变换（`佛:88:4` / `斗:56:4` / `沙:88:4` / `定:88:4`）、缺字 `_warn` 告警、`?gx=0` / `xy_glyph_off=1` 降级开关 | `XY.Glyphs`、`XY.Glyph.render/mix/mark/setText/fieldPath/enabled/has/esc/SYM/_warn/_reset` |
| `vendor/three/three.min.js` | 依赖 | Three.js r187 离线 IIFE 包（约 732KB，无 wasm，随附 `LICENSE`） | `window.THREE` |
| `armory.js` | 数据 + 表现 | 兵典 100 式注册表与纯函数（`XY.ARMORY`）：101–200 号 K–T 10 组各 10（K 尖刺 / L 雷水金光 / M 四象 / N 法宝 / O 妖兵 / P 精英 / Q 妖王 / R 西游神兵 / S 音律 / T 奇门），`items/byNo/byGroup/itemsOf` 与按等级 / 阵容选刀 `pickBlades/pickFoe/pickKing`、图集瓦片绘制 `drawWeapon/stampWeapon`（`TILE=128/COLS=10/ROWS=10/LEN/TIP_K=.94`）；纯数据 + 纯函数，无 DOM / 无随机 / 无文字 | `XY.ARMORY.items/byNo/byGroup/itemsOf/pickBlades/pickFoe/pickKing/drawWeapon/stampWeapon/TILE/COLS/ROWS/LEN/TIP_K` |
| `field3d.js` | 表现 | 实时 WebGL2 低模 3D 角色层（方案 B）：15 骨 humanoid rig + 18 种程序化低模 SkinnedMesh（顶点色 toon 阶梯光照 + 反壳描边）、按单位对象池、待机/攻击/受击/飞行振翅/悟空连击/经卷摆动动画、屏幕坐标反投影对齐 2D 阴影与光环；v0.4.30 脚点锚点 `p.ax/p.ay` + v0.4.31 同帧投影测量（去外推：无 `RING_VIS`/`SAFE3D`，`boundsOf/measure/plan/views`） | `XY.Field3D.enabled/mount/resize/draw/stop/info/plan/views` |
| `field.js` | 表现 | 战场渲染：程序化 Canvas 图集（86 帧含 `spike`；`佛/斗/沙/定` 4 字经 `XY.Glyph.fieldPath` 绘制）、PIXI Sprite 池 + 2D 回退、画布叠层（3D：under 2D + Three + over 2D；2D PIXI：`renderer.view` + over 2D；2D 回退单画布）、阵型、护法圈 `ringLayer`（`wOn` 时由 `armoryRing` 画兵典刀轮，否则 legacy）、敌方兵械环 `foeBladePlan`/`drawFoeBlade`、武器图集 `paintWeapons`（10×10×128 离屏懒建）+ `blitW`（同帧硬上限 `WMAX=26`）、敌方弧形血圈 `drawFoeArc`、特效/命中拾取、2D 视觉居中 `planVisuals`（无外推；`FOE_D_K=1.8`/`K2D`/`K_UNKNOWN=0.71`）与 `info().foeViews`、3D 同帧回填、`seq` + 量化 `foot` 稳定排序 | `XY.Field.mount/draw/pick/stop/mode/info` |
| `battle.js` | 业务 | 战斗状态机：rAF 固定步长、三槽 `[本命/战技/绝技]` 冷却、战斗 HUD 技能栏水墨令符四态渲染（`dataset.sk/st/f` 三键守卫 + `--skfill` 剩余遮罩角）、头像施放脉冲 `bt-atk-pulse`、护法圈（`ring*` 几何/硬墙/圈伤/12 kind 技能）、四阵型、自动托管（三槽自动施放与阵形自动跟随）、集火、AI（`approach`）、重击、机关、暂停/撤退/速度 | `XY.Battle.*` |
| `bag.js` | 界面 | 装备页：十槽（左 5 右 5 双戒）环绕全身立绘、专属/公共归属徽标、公共首饰库页（佩戴/卸下/调配/一键最优）、对比/强化/预设/套装图录、异宝仅属性文案（「仅提供属性（不提供技能）」）、一键强化、特效 | `XY.Bag.open` |
| `ui.js` | 界面 | 页面框架（`page/enter/back/toast/row/card`）、营地首页、取经图（已渡关卡「已渡 · 可重游」/「重温此难」）、侦察、队伍（三槽三卡：本命/战技/绝技，主显 `brief` ≤12 字 + 倍率角标 + 「细则」折叠完整 `desc` + 唐僧单人佛光圈说明；阵形短注解；五行色条）、我的（技能与阵形、技能风格三选一、音乐/音效/振动）、战斗入口、检查点/结算（双模式：主线逐关自动续关、选关重玩自动重打同关；停结算页再次挑战/自选关卡）/续行、失败恢复、战术评级；首页 mast LOGO 与「关于 · 一路向西」页内面板（brand）；各页面函数显式调用 `XY.Music?.scene()`（camp/atlas/prep/team/bag/profile/recovery/dungeonFail/settleWin/settleFail） | `XY.UI.*` |
| `ui-meta.js` | 界面 | 客栈（无导语卡）/签到（7 列奖励条）/活跃/离线（大数字 + 上限 `上限 8h` + 产出公式 `?` 折叠）/历练（单副本「说书人 · 历练」12 档 3 段同页分段 `tier-seg-0/1/2`（第1至4档/第5至8档/第9至12档，`aria-pressed` 标记当前段）+ 单卡 `.dw-card[data-dungeon="daily"]` + 当前段 4 行 `.diff-row[data-tier="i"]`（`第N档 · Lv.10N`）+ 挑战 `fight-i` / 扫荡 `sweep-i` + 副本说明折叠 + 奖励图标×数量 + 装备掉率 chip（未首通「装备 100%」/ 已首通「装备 50%」/ 第 12 档「装备 100%」，与 `grantGear` 同口径）+ 未解锁总入口同页锁卡（`通关第9难解锁 · 十二档挑战：Lv.10 - Lv.120`），胜利页无扫荡教学卡）/万象/寻宝（规则收进「概率公示」折叠）/时装（无零战力承诺卡）/图鉴（9×9 点阵 + `aria-label`/`title` 保留读屏文字）；可领红点脉冲、结算奖励飞入、稀有度呼吸辉光、重击倒计时条；`.codex-vol` 等小字对比度 ≥4.5；阶段 flavor 压为 `boss · 土·怕木`；`metaPage` 支持 `opts.scene` 透传 11 个子页专属配乐场景（inn/sign/activity/offline/dungeon/dungeonWin/dungeonFail/world/gacha/wardrobe/codex）；历练扫荡原地结果条（`lastSweep {index,rewards}`、`sweepText(index,rewards,left)` 同名奖励聚合、`patchSweepCard(idx,r)` 单卡内 `.dw-result` 唯一结果条与徽章图字化）+ 返回顺序 `tierBack()`（非默认段 → 默认段 → 首页）+ `tab('dungeon')` 重置段 / `recoveryDungeon` 保留段 + `metaPage` 同视图保滚动/折叠记忆 + `claimAll` 空态禁用 | `XY.MetaUI.*` |
| `main.js` | 入口 | 设置 `xy_settings_v1`（v2，含旧档自动施法一次性恢复、skillTheme 字段迁移）、`XY.Native`（keepAwake/onBack/前后台）、生命周期、全局错误兜底、启动串流程（State.load → SkillIcon.setTheme → UI.home） | `XY.Settings`、`XY.Native` |

## 页面层级（最多跳一次）

**规则（硬约束）**：主页面 = 底部五页签（西行 / 客栈 / 历练 / 万象 / 我的）；浏览路径最多允许「主页面 → 子页面」1 次整页跳转（页签互切属主页面层，不计跳数）；禁止「子页面 → 子页面」（第 2 次整页跳转）及更深层级；多级内容一律改为同一主页面内显示（同页分段 / 页内面板 / 抽屉浮层），不更换页面壳、不丢失底栏；子页面只能返回主页面或打开页内面板；对局（战斗）为全屏场景，仅允许从主页面或其分段 1 次进入，局内不得再打开其他页面；返回键 `XY.Native.onBack` 顺序为「抽屉/浮层 → 子页面 → 分段 → 主页面根（再次返回退出）」。

**0 级主页面（底部五页签）**：西行 `ui.js:home()` · 客栈 `ui-meta.js:inn()` · 历练 `ui-meta.js:dungeonTab()`（同页 3 段分段 `tier-seg-0/1/2`，属主页面内显示、不构成整页跳转） · 万象 `ui-meta.js:world()` · 我的 `ui.js:profile()`。西行首页 mast LOGO → 同页页内面板 `ui.js:about()`（0 次整页跳转，`#screen.camp` 壳内 `#brand-sheet`，返回键 → `home()`）；`XY.UI.navInfo()` 待 `single-hop-nav` 落地接入（页内面板 depth=1，锚点 `#brand-sheet[role="region"]` 与 `XY.UI.back()` 返回 `true`）。

**1 级子页面（仅这些）**：装备（`bag.js` `XY.Bag.open`，从西行体系 1 跳进入、返回来源分段）· 云端与存档（`cloud.js` `XY.Cloud.open`，从「我的」1 跳进入）· 对局（战斗全屏 `ui.js:play()`，从西行战前分段或历练 1 跳进入；从历练 `fight-i` 发起是历练页唯一 1 次整页跳转，失败页/续行页返回 `dungeonTab()` 保留当前段）。装备内部 6 面板、云端内部 3 页签与历练 3 段分段均属同页分段/面板，不是额外跳转；对局 HUD 内的技能栏 `.bt-skills` 随 `s.selected` 与 `.bt-legend` 互斥 `hidden` 显隐，属同一全屏场景内的显隐控件，不构成跳转。

**多级跳转收敛清单（待实现，run `20261221-1430-single-hop-nav`）**：

| 原多级链路 | 同页方案 |
|---|---|
| 客栈 → 签到 → 活跃 | 客栈页签内同页分段：根 / 签到 / 活跃 / 离线 |
| 万象 → 寻宝 / 时装 / 图鉴（含从客栈进入的返回错位） | 万象页签内同页分段：根 / 寻宝 / 时装 / 图鉴；客栈 NPC 切到万象对应分段 |
| 西行 → 取经图 → 战前 → 装备 | 西行页签内同页分段：营地 / 取经图 / 战前 / 队伍 / 结算 / 续行；装备保留 1 跳并返回来源分段 |
| 历练 → 续行 / 告捷 / 中断 | 历练页签内同页分段：根 / 续行 / 告捷 / 中断 |
| 续行 → 「放弃本场？」整页确认 | 同页抽屉浮层，`onBack` 优先关闭 |

收敛完成前不得新增任何第 2 次整页跳转入口；完成后由 `tools/nav-test.js` 守卫并在本节更新为已落盘实现。

## 依赖关系

```
data.js ──► balance.js / portraits.js / audio.js / icons.js
cloud.js(Storage) ──► state.js ──► meta.js ──► dungeon.js
                          │          └──────► gacha.js ──► fashion.js
                          ▼
                       battle.js ◄── field.js(PIXI/Canvas)
                          │
                          ▼
                       ui.js ◄── bag.js
                          │
                          ▼
                      ui-meta.js ──► main.js（启动 / Native 桥）
```

## 数据流

1. **启动**：读设置（v2 / 旧档迁移恢复自动施法）→ `State.load()`（主档 → `:bak` → 旧档迁移 → 字段清洗）→ `Meta.boot()` → 写回一次 → `UI.home()` → `Cloud.init()` → `Balance.check()`。
2. **战斗**：`ui.scout/start` 写 `s.run{id, formation, point, failed}` → `Battle.start()` → 每段 `UI.checkpoint()` 深拷贝写 `run.point` 并 `State.save()` → `frame()` 固定 0.05s 步长推进 `advance()` → 每帧 `render()` 增量更新（`Field.draw()` + `text()` 分流写入）→ `finish(win)` → `UI.end()` → 主线 `settle()` 或副本 `dungeonWin/Fail()`。
3. **养成**：写操作就地修改 `S` → `State.save()` → `Storage.write()`（`payload` 校验 → `commit()` 备份旧档 → 写当前账号 key）→ 5s 节流推送云端。
4. **云同步**：`sync()` 先 `GET /save?slot=1`：一致清 dirty/conflict；本地新则 `PUT`（revision 乐观锁）；远端新且本地干净则 `restore()`（先写 `:conflict` 备份）；双向都有改动则置 `conflict` 交 UI 选择。

## 护法圈渲染契约与字段（v0.4.25 起；v0.4.31 视觉居中 / 随圈缩放 / 触圈叮噹声；兵典 100 式刀轮 / 敌方兵械环）

- **画布计数（`Field.info().canvas`）**：3D = 3（under 2D canvas + Three canvas + over/view 2D canvas）；2D PIXI = 2（`renderer.view` + `over` 2D canvas）；2D 回退（无 PIXI）= 1（单 `view` 2D canvas）。`over` canvas 仅在 2D PIXI 分支创建；`overCtx = () => octx || ctx`；`blit` 在 `mode3d && layer==='under'` 时路由到 `uctx`，其余走 `ctx`（2D PIXI 走 PIXI Sprite 池）。
- **`Field.info()`**（图集未就绪返回 `null`）：`{ count, cols:10, rows:ceil(count/10), width, height, keys, mode:'3d'|'2d', renderer:!!renderer, over:!!(octx||ctx), canvas:1+(mode3d?2:0)+(octx?1:0), ring:{x,y,r,form}|null, view:{w,h}|null, foeRings:[{seq,x,y,r}], foeViews:[{seq,kind,fake,x,y,r}], order:lastOrder||[] }`。`ring` 取 `state.ringC/state.ringR`（护法圈圆心与半径，屏宽% 坐标；`form` 为活动形态名或 `null`）；`view` 为画布逻辑宽高；`foeRings` 为每个非 `fake` 怪的碰撞圆（`gx/gy` 逻辑坐标与 `rpx` 像素半径，供血圈/接触判定同源校验）；`foeViews` 为全部被绘制非友军可见单位（含 fake / bone / 镜像 / `s.copies`；`scroll` 整条豁免）的视觉外廓：`seq=p.seq`、`kind=p.kind`（渲染归一 kind，未知 raw kind 报 `normal`）、`fake=!!p.u.fake`、`x/y` 为视觉中心像素（2D=`(gx, gy−d*lift)`，不含 swing；3D=`Field3D.views()` 投影外接盒中心）、`r` 为视觉外廓半径（2D=`r2d`；3D=`max(cornerR,shadowR3)`）；`draw` 开头重建、`stop()`/`mount()` 置 `[]`、未 draw 时 `[]`，与 `foeRings`（逻辑碰撞圆）并存；`order` 为上一帧绘制排序的 `[seq, Math.round(foot*100)/100]` 列表。
- **视觉居中与随圈缩放（v0.4.31）**：彻底移除 v0.4.30 的径向外推（`RING_VIS`/`SAFE3D`/`SEQ_DIR`/`seqAngle`/`Rvis` 全部删除）：视觉中心严格落在自身逻辑点 `vx=p.gx`、`vy=p.gy−d*lift`（非飞行 `lift=±0.018` → `|vy−gy|≤0.03d`；飞行 `lift∈[.11,.21]`），无随机、不 clamp 画布边界（只要求有限/无 NaN/不崩），`swing` 只进 `cx` 不进 `V`。`place()` 先算 `gx/gy/rpx/lw`，`d0=size*factor`（`size=min(width*.207,height*.154,127)`；`factor` 友军 `1`、镜像/boss `1.32`、elite `scale*1.4`、scroll `1`、其余 `scale=min(.76,3.8/√foes.length)`），**`d=(!ally && u.kind!=='scroll') ? min(d0, FOE_D_K*rpx) : d0`**（`FOE_D_K=1.8`，`rpx=foeR(kind)*width/100`；scroll/友军豁免）——怪物身高上限随自身碰撞圆缩放。`rawKind=ally?u.id:copy?'bone':(u.portrait||u.kind)`；`K2D` 表 `normal/armor/resist/hexer/breaker 0.44`、`assassin/bone 0.47`、`ranged 0.42`、`flying/elite/boss 0.52`、`healer/summoner/tang 0.54`、`wukong 0.51`、`bajie 0.57`、`sha 0.59`、`scroll 0.40`（备用，豁免），表外 `K_UNKNOWN=0.71`（`hasOwnProperty` 查表）；`ws=min(d*.87, rpx*1.9)`、`hs=min(d*.29, rpx*.55)`、`shadowR=u.fake?0:hypot(ws/2, d*(.34+lift)+hs/2)`、`r2d=max((K2D(rawKind)+.15)*d, shadowR)`；输出 `p.vx/vy/vr`、`p.cx=vx+swing`、`p.cy=vy`、`p.sx=ally?p.x:vx`、`p.sy=ally?p.foot:vy+d*(.34+lift)`；`foeViews` 仅 `!ally && u.kind!=='scroll'`（含 fake/bone/镜像）。
- **跟随表**：2D 精灵（`blit('foe')`）、`strike`（`cx+dir*d*.42, cy`）、`hit spark`、`focus` 随 `p.cx,p.cy`；落影随 `p.sx,p.sy`（尺寸不变，fake 跳过不变）；`drawFoeArc`/`contactFx`/`foeRings` 完全保持逻辑 `p.gx/p.gy/p.rpx`；`targets` 与排序 `foot`/`order` 不变。口径（v0.4.31）：**视觉身体严格居中于自身碰撞圆（已移除 v0.4.30 径向外推），血圈/接触弧/`foeRings` 在逻辑点 `gx/gy/rpx`**；逻辑碰撞圆、圈伤、隔圈攻、走位判定不变。
- **`Field.pick` 命中并集（v0.4.30）**：`rx=max(13, d*.34)`、`ry=max(15, d*.46)`、`scoreAt(px,py)=((x−px)/rx)²+((y−py)/ry)²`、`score=min(scoreAt(cx,cy), scoreAt(px,py), scoreAt(gx,gy))`（视觉中心 / 旧命中区 v0.4.29 cx,cy / 逻辑血圈中心）；`best=1`、`<=` 后胜、遍历序不变、`u.hp>0 && s.foes.includes(u)`；旧命中区为严格超集（旧能点中的必能点中）。
- **3D 锚点与同帧回传（v0.4.30 起；v0.4.31 去外推）**：模型根节点为脚点 `p.ax=p.gx, p.ay=p.foot`（`plan()` 首循环写 `p.ax=p.gx ?? p.cx`、`p.ay=p.foot ?? p.ay`；`draw` 取 `p.ax ?? p.gx ?? p.cx`、`p.ay ?? p.gy ?? p.foot`）；`field3d.js` 常量 `BOB=0.018`、`PAD_T=0.30`、`PAD_B=0.12`、`PAD_H=0.20`、`UNKNOWN3D={top:2.80,bot:−0.45,half:1.30}`（`RING_VIS`/`SAFE3D`/`SEQ_DIR`/`seqAngle` 已删）；内部 `rayToWorld`、`frameAt`（`planeZ=(ay/height−.5)*2.2`）、`hoverOf`（flying .14 / scroll .32 / bone .05 / else 0）、`boundsOf`（Map 缓存，`top=maxY+PAD_T+(hover+BOB)*MODEL_H`、`bot=minY−PAD_B+(hover−BOB)*MODEL_H`、`half=max(−minX,maxX,−minZ,maxZ)+PAD_H`）、`measure`（8 角点固定顺序投影到 `corners[16]`、`mx/my` 中心、`cornerR=max hypot`、`shadowR3=fake?0:hypot(|A.x−mx|+ws/2, |A.y−my|+hs/2)`、`r=max(cornerR,shadowR3)`）；导出 `plan(units,s)`（返回 boolean，未 active/无 renderer 时 `lastPlan=[]` 返回 false；每个非友军非 scroll 单位以锚点 `A=(gx,foot)` **单次** `measure()`，无径向 push / 无多轮迭代，写回 `p.ax=A.x/p.ay=A.y` 与 `rec={seq,kind,fake,x:m.mx,y:m.my,r:m.r,minX,maxX,minY,maxY,corners}`）与 `views()`（直接返回 `lastPlan` plain 数据，未 plan / 未 active / stop 后 `[]`）；`Field.draw` 同帧单向数据流：`planVisuals(units,s)` → `XY.Field3D.plan(units,s)` → `XY.Field3D.views()` 回填 `vx/vy/vr/cx/cy/sx/sy` 与 `lastViews`（`foeViews`）→ 之后才 `XY.Field3D.draw(s,units,size)`；`plan` 失败保持 2D 值；`Field3D` 不引用 `XY.Field`；无 THREE stub 含 `plan:()=>false, views:()=>[]`；`mount()`/`stop()` 清 `lastPlan` 与 `bounds` 缓存。
- **`ringLayer(s,t,W,H)`**（护法圈地面层，2D/3D 共用，只调 `blit`）：`state.ring` 存在时按 `ringC/ringR` 画 `seal` 双环（内 `Rpx*2.323` / 外 `Rpx*3.1`，形态色 `RING_FCOLOR`，默认 `0xffd27a`）；`form` 活跃且 `RING_FSTAMP` 有映射时沿圈 12 枚形态印记（spike / water / fire / thunder→spark / light→falun / sand→sandSwirl / venom→lotus）；`guard` 活跃画 8 枚装置（`bell` 或 `sandSwirl`）；`edges.slow/bleed` 画 16 枚 `spark`，`edges.root` 画 4 枚 `glyphDing`；tick 相位前 0.22s 叠加内环闪（复用 `seal`，不新增帧）；`ghostRpx` 跟随 `Rpx` 缓动（`×.12`，上限 `Rpx+24`），半径差 >1 时画残影（扩圈拖影 / 到期缩圈保留旧大圈）；全部常量色 + `s.t` 驱动旋转，无随机。seal 像素实测（390×372，t=0.3）：外沿 1.016026（目标 1.01752±0.0078）、α 加权质心 0.999491（0.99998±0.005）、带宽 0.032597（0.0351±0.01）三项入容差，`2.323=主环中心线 1.0×Rpx` 成立；菱尖 α≥0.25 实测 1.034646（目标 1.05261±0.01，Δ≈−0.018）为尖角抗锯齿/双线性效应，隔离 stamp 几何 60 tile 正确（α≥0.25 最大 58.97 tile），维持 2.323 与尖 60 不变。
- **`drawFoeArc(c,u,p,t)`**（敌方弧形血圈=碰撞圆，走 `overCtx()`）：圆心取逻辑点 `p.gx/p.gy`、描边外沿 `p.rpx`（`foeR(kind)*width/100`）、线宽 `p.lw = max(2, rpx*.12)`，内半径 `rg = max(2, rpx - lw/2)`；仅调用 `save/restore/beginPath/arc/stroke/strokeStyle/lineWidth/globalAlpha`；底圈 `rgba(41,21,42,.78)` alpha `.78`，血弧按 `hp/max` 从 `-π/2` 起画圆比例，kind 色 boss `#ff4d6d` / elite `#ff8a3d` / healer `#5ad8a2` / armor `#8fb3c4` / resist `#a99bff` / flying `#49ccde` / 默认 `#ffb36b`；`hitUntil>t` 时白闪 `#ffffff` alpha `.55`（否则 `.92`）；`fake` 不画；英雄仍走 `blit('bar')`、集火目标 `blit('focus')` 不变。
- **`contactFx(c,p,u,s,t)`**（接触反馈，over 层）：判定与 `battle.ringTick` 同源 `dist ≤ ringR + foeR(kind) + 1e-6`；触圈时在护法圈上按怪方向画接触弧（`span = clamp(p.rpx/Rpx*2.2, .12, .42)`）+ `spark` 火花 + 上升沿 0.32s `seal` 涟漪；离圈即清 `touchFx`。
- **触圈叮噹声（v0.4.31）**：`battle.js approach()` 在 `settle()` 之后按单怪 `ringTouch` 上升沿触发 `sound('ringDing', v, {pitch})`（`touchSfx/touchSfxAt` 字段：离圈复位、单怪 0.4 战斗秒冷却、同帧仅取优先级最高一只 `boss(1.1)>elite(1.0)>normal(0.85)`、`scroll`/`fake`/死亡跳过、`XY.Sound?.play` 缺失安全）；`audio.js` `play(name,v,o)` 兼容旧调用，`ringDing` 6 层程序化钟铃（1 hiss + 5 tone：2100/3150/1180/590/150Hz，throttle 80ms、pitch clamp `[0.5,2]`、静音 OFF 早退）。
- **兵典 100 式刀轮与敌方兵械环（`demo/js/armory.js` + `field.js` `paintWeapons/blitW/armoryRing/foeBladePlan/drawFoeBlade`）**：纯表现，不写 `XY.State` / 存档 / 战斗数值。`ringLayer` 在 `wOn && XY.ARMORY && XY.ARMORY.pickBlades` 时改由 `armoryRing(s,r,t,W,H)` 绘制（否则整段 legacy 路径不变）：我方刀轮 = `pickBlades(curLevel(s), s)` 按 `XY.State.expInfo().level`（兜底 `s.expBase.level`，clamp 1–120）定刀数 2/3/4/5/6 与刀池（Lv1–39 K 池 101–110 / Lv40–120 L 池 111–118，起点 `floor((Lv-1)/20)%pool.length`；`spike` 走金系专项池含 107）；`form` 覆盖时全部刀位改用覆盖刀（`water`→128、单人 131；`thunder`→130、无八戒 124；`light`→134，另画圈心 132、`falun` 与刀数 +1 封顶 6；`fire`→121；`sand`→138），Lv120 追加圈心刀 120；`guard`（`guardUntil>t`）在既有 8 枚装置外补 1 枚 `blitW`（bell→133 / sand→138），`edges`（`slow`/`root`/`bleed` 活跃）补 116 / 135 / 140；`twin`（107/123/126/144/154）同刀位再画 1 次（`ang−.16`、`*.88`、`.92`）不增刀数，`centered`（27 式）不入池不占刀位；扩圈/缩圈 `ghostRpx` 缓动差 >1 时画 ≤2 枚旧影刀与旧环。敌方兵械环：`foeBladePlan` 选件（elite/boss 无条件、常规需贴圈，`scroll`/`bone` 豁免；elite/boss 在前、常规在后、各按 `seq` 升序，至多 10 只；`pickFoe` 常规 10 kind→141–150、`id≥37 || trial || trait`→151–160、`elite` 161–164、`boss` 取 `pickKing`（81→179 / 试炼→172 / 词缀→180 / `id%10=4`→174 / `id%10=6`→177 / `id≥37` 五行 178/175/171/173/176，回退 178）或 165–170；`twin` 件数 2），`drawFoeBlade` 按 `−t*TAU/2.6 + (seq%7)*(TAU/7)` 逆时针公转。武器图集：`paintWeapons()` 建独立离屏 10×10×128（1280×1280）canvas（`mount` 后首绘一次，不 `appendChild`、不并入 86 帧、不计 `Field.info()` 的 count/cols/rows/width/height），仅调 `XY.ARMORY.drawWeapon/stampWeapon`（不 `fillText`）；PIXI 分支预建 100 格 `Texture` 并 `stage.addChildAt(ws,0)`。`blitW` 与 `blit` 同构（`save/drawImage/restore`，`light>0` 时 `lighter` 叠加再绘一次；PIXI 用 `tint`），同帧硬上限 `wLeft = WMAX = 26`（`draw` 开头重置，超限静默丢弃）。回退判定 `wOn = !!(watlas && (!renderer || (wbase && wstage)))`（`XY.ARMORY` 缺载 / 图集创建失败 / PIXI 预建异常 → 全路径回退 legacy）；`stop()`/`mount()` 清 `wpool/wbase/wstage/wOn`。
- **`spike` 图集帧**：`stamp('spike', () => path('M0 -30 L11 6 L0 -2 L-11 6Z','white',null))`；图集共 **86 帧 / cols 10 / rows 9 / 1920×1728**（武器图集为独立 10×10×128 离屏 canvas，不并入此计数）。
- **`s.aspect`**：`Field.draw(s)` 在 `width/height` 非零后写 `s.aspect = height / width`；`battle.js` 的 `ringAspect()` 优先取 `s.aspect`，回退 `XY.BALANCE.ring.aspect`，供 `ringDist` 纵向拉伸。
- **绘制顺序与稳定排序**：`place()` 取 `seq = Number.isFinite(u.seq) ? u.seq : (ally ? -4+i : 1000+i)`、`foot = y + d*.34`、`wave = Math.sin(t*4 + seq*2.43)`；排序键 `Math.round(a.foot*100) - Math.round(b.foot*100) || a.seq - b.seq`（R-2 语义：先按 `foot*100` 量化分桶，同桶按 `seq` 升序）；排序后写 `lastOrder = units.map(p => [p.seq, Math.round(p.foot*100)/100])`。
- **清理**：`stop()` 移除 `view`/under/over canvas、释放 PIXI/Three，并置 `lastOrder = null`、`lastViews = []`（`info().order`/`info().foeViews` 随之回到 `[]`；`Field3D.stop()` 清 `lastPlan`/bounds 缓存）。
- **约束**：`field3d.js` v0.4.31 去外推：脚点锚点 `p.ax/p.ay` + `plan()` 单次 `measure()`（不引用 `XY.Field`、0 处 `Math.random`）；`field.js` 无 `Math.random`、`new Path2D` 仅 2 处（`path()` 与 `ellipse` 辅助）、图集 86 帧不变、`FOE_D_K=1.8` 怪物身高封顶；`armory.js` 无 `Math.random` / `Date` / `shadowBlur` / `Path2D` / `fillText`，武器图集 10×10×128 独立于 86 帧、`blitW` 同帧硬上限 `WMAX=26`。

## 战斗 HUD 技能栏（水墨令符 · 四态契约，run 20261223-1335-skill-bar-design）

- **图标资产（不再用通用图标）**：`mount()` 技能栏三枚槽位不再输出 `uiIco(SKILL_ICO[i])`（`fate/fight/ult`），改为空占位 `<span class="bt-sk-ico" aria-hidden="true"></span>` + `<span class="btn-tx">`，令牌节点由 `render()` 注入 `XY.SkillIcon.html(skill)` 产出的 `.sk3d`（`assets/skills/{id}.webp` 192×192 WebP，由 `python3 tools/icons-build.py --skills` 从入库母版 `app/assets/skills-src/ink/{id}.png` 满幅构建，`SKILL_INK_SIZE=192 / SKILL_INK_Q=78 / SKILL_INK_CROP=1.0 / method=6`；`SKILL` 名单 40 → 12，28 枚休眠名移入 `SKILL_DORMANT` 注释待回补）。令牌与队伍卡 `.bt-dots` 同源同批（同一个 `XY.SkillIcon`），选中英雄不新增图标请求，反而省掉 3 枚通用图标请求。`const SKILL_ICO = ['fate','fight','ult']` 声明保留（`icon-test` 契约与休眠技回退）但已不被 `mount()` 输出；按钮仍带 `bt-skill has-ico` 类（CSS 字符串契约不变），`.bt-skills .btn-ico` 实测 0 个；`.bt-skills button.has-sk .btn-ico{display:none}` 仍为休眠旧规则，本轮不依赖也不新增（隐藏不等于不发请求）。降级阶梯：缺图时 `.sk3d-face` 的 `onerror` 挂 `.sk3d-fb-on` 回退单字水墨（经 `XY.Glyph.render`），`iconId()` 未命中时 `dataset.sk` 记 `'-'`（表示「已渲染但无图标」，不重复注入）。
- **四态口径（类名挂 button 自身、互斥）**：单一状态串 `const st = !skill ? '' : used ? 'used' : h.lock>0 ? 'locked' : cdLeft>0 ? 'cool' : ready ? 'ready' : ''`，即优先级 **未得 > 用尽 > 受制 > 冷却 > 就绪**（`used = skill.uses && h.uses[skill.id] >= skill.uses`；`ready` 额外要求 `cdLeft<=0 && h.lock<=0 && s.foes.length && !s.delay`）；类名 `bt-sk-ready / bt-sk-cool / bt-sk-used / bt-sk-locked` 由 `classList.toggle(cls, st==='xxx')` 四写一真，每槽最多 1 个；「未得」（`!skill`）**无状态类**，只靠 `disabled` 与空态底色表达。可判定 computed-style 指纹：ready → `box-shadow` 含 `rgb(185, 138, 60)`（金环 `#b98a3c` + `skReadyRing` 2.4s 呼吸）；cool → `background-image` 以 `conic-gradient(` 开头且 `--skfill > 0deg`；used → `filter` 含 `grayscale`；locked → `border-color == rgb(178, 58, 42)`（朱印 `#b23a2a` 实描边）；未得 → `filter:none` + `background-image:none` + `disabled`。`disabled` 恒等于 `!ready`。
- **令牌与牌面质感**：水墨 token 在 `.battle .bt-skills` 作用域内另起（`--sk-paper/--sk-ink/--sk-seal/--sk-gold/--sk-cyan/--sk-ochre` + `--sk-tile`），不改 `.battle` 根 token；`.sk3d::before`（`inset:-4.5%`，`linear-gradient(150deg,#8a5a33,#2b1d16)`）作深色底托绲边、只露边缘，`.sk3d-gloss` 叠朱金内描边；受制/用尽态另按 `--sk:calc(var(--sk-tile) - 4px / - 8px)` 收缩令牌拉开层级差。
- **冷却遮罩 `--skfill`（与 dots `--fill` 口径不同、不得混用）**：`@property --skfill{syntax:"<angle>";inherits:true;initial-value:0deg}` —— **必须 `inherits:true`**，因遮罩落在前景层 `.bt-sk-ico::after`（伪元素），`inherits:false` 时伪元素只能拿到 initial-value（实测 0deg）导致遮罩失效。`button` 自身那份 `conic-gradient` 是不透明令牌图之下的 e2e 指纹（必须保留），故同一遮罩在前景层再落一份，并覆写 `style.css` 的 `button:disabled{opacity:.53}` 与浅米底（`opacity:1` + `#1b3d35` 底 + `#ffdfa8` 字）。取值口径：**剩余**遮罩角 `deg = 360 × clamp(cdLeft/(Number(skill.cd)||1), 0, 1)`（施放后 360°→0 递减，非 cooling 态恒 0）；而队伍卡 `.bt-dots .bt-wait` 的 `--fill = 360*(1-cdLeft/cd)` 是**已恢复**比例（方向相反）、分属不同元素、且未注册 `@property`（inline 值不归一化），二者不得同名复用、不得互断（互补关系在 50% 冷却处会同值）。
- **rAF 渲染守卫（静止零 DOM 写入）**：`render()` 每帧跑，技能槽以 `dataset.sk`（图标 id）/ `dataset.st`（状态串）/ `dataset.f`（`String(Math.round(deg))`，**整度粒度**；实际写入值为 `deg.toFixed(1)+'deg'`）三键守卫：静止态（暂停、或 cd 未跨整度）下 `innerHTML` / `classList` / `style` 全不重写；切角色恰好 3 次图标注入、同角色重选 0 次。图标注入前先判 `if (!b) return` 与 `querySelector('.bt-sk-ico')` 非空（node 桩/缺节点安全），`XY.SkillIcon` 本体也走存在性判断（缺载降级不抛错）。
- **版式契约**：槽高 `.battle .bt-skills button{height:clamp(56px,8.4vh,64px)}`（390×844 命中上限 64px、390×640 命中下限 56px；不改共享行 `.bt-controls button,.bt-skills button,.bt-pause button{height:clamp(36px,5.5vh,50px)}`，靠后置覆写）；令牌 `--sk-tile:clamp(30px,5.4vh,42px)` 为**高度驱动**（`.sk3d{--sk:var(--sk-tile);width:auto;height:min(var(--sk),100%);aspect-ratio:1}`，令牌永不超出 `.bt-sk-ico` 实际高度）；`.bt-skills .btn-tx` 补 `flex:0 0 auto;line-height:1.35`（≈13.2px；槽高 = 令牌 + 2px gap + 槽位名 + 4px 内边距 + 4px 描边）；390×844 与 390×640 均 `scrollWidth <= clientWidth`、恒三槽、槽位名不被裁切与重叠，`.bt-dots .sk3d` 仍为 `--sk:15px` 未被连带放大。
- **施放反馈 `.bt-atk-pulse`**：挂在头像 `h.card`（`.bt-party button`），`render()` 里 `classList.toggle('bt-atk-pulse', !!h.attackUntil && h.attackUntil > s.t)`（紧随 `bt-picked` 之后，不新增 DOM 节点、不改 `cast()` 数值分支）；CSS 为 `skCastPop` `0.28s ease-out 1`（单发低幅脉冲）。类名与并行特性的 `bt-casting`（`h.castUntil` 驱动的头像金光）刻意区分，本类为 `h.attackUntil` 驱动的按钮脉冲。因 `attackUntil` 既由施放写（`s.t+.26`）也由 `strike()` 续期，**普攻出手同样触发**，属「出手即水墨脉冲」的预期表现（×3 速下真实时长随倍速缩短）；施放后 `s.selected=null` 使栏同帧收起，故反馈主要落在头像上。如需调密度只改 CSS（时长 ≤0.3s / 单发 / 低幅度），不改 JS。
- **文案与无障碍（口径不变）**：可见文案仍为 `未得 / 用尽 / 受制 / Ns / 技能名` 五口径（`label` 三元链与 `XY.Glyph.setText(tx, label)` 未动），未新增可见中文、未用 `content:` 造文字、未新增 `<button>`，状态全由几何（金环 / conic 遮罩 / 灰度 / 朱印 / 令牌收缩）表达；`aria-label = 槽位名 · 状态`（`skillSlotNames[i] + ' · ' + label`，仅变化时 `setAttribute`），槽位区分由图内印色 + `aria-label` 承担；页面层级不变（见「页面层级」的 `.bt-skills` 条，技能栏为对局内同页显隐控件）。
- **减弱动效**：`skReadyRing`（就绪金环呼吸）与 `skCastPop`（头像脉冲）的 `animation:none` 写在 `battle.css` **文件末尾独立**的 `@media(prefers-reduced-motion:reduce)` 块（同时关 `.bt-sk-ico` 动画），不并入原有 `.sk3d` reduce 块——旧块内 `.sk3d-gloss::after` 之前不得出现 `}`（选择器字符串契约），新覆写必须另起一块且位置在 `@keyframes skCastPop` 之后；冷却进度由 CSS 变量 + `conic-gradient` 驱动（非 keyframes），reduce 下遮罩与读秒仍可读。
- **回归入口**：`node tools/skill-test.js`（资产预算 + 三槽/12 枚映射 + 本轮新增 3 组静态契约：battle.css 四态类名与 `conic-gradient(` / `--skfill` / `@property --skfill{` / 槽高 / `--sk-tile`，battle.js `dataset.sk/st/f` + 守卫式 `innerHTML` + 四态优先级三元链，以及末尾独立 reduce 块）；`python3 tools/button-e2e.py --case battle`（`battle_controls` / `battle_auto_form` 的 Q1–Q14：图标枚举与 `.btn-ico==0`、四态互斥与指纹、冷却推进采样、`@property` 注册与 `--fill` 结构分离、used/locked/未得契约法、静止零 churn 与 churn 对照、注入恰好性、两档视口版式与 dots 守门、`bt-atk-pulse` 观察器）；断言明细与基线计数见 `wiki/Testing.md` 与 `docs/button-e2e.md`。

## 技能图标主题切换（run 20261223-1925-skill-theme-assets）

### 三套主题与目录映射

| 主题 key | 显示名 | 资产目录 | CSS 选择器 |
|---|---|---|---|
| `ink` | 水墨令符 | `assets/skills/` | 默认（无属性 / `body[data-skill-theme="ink"]`） |
| `dunhuang` | 敦煌金身 | `assets/skills-dunhuang/` | `body[data-skill-theme="dunhuang"]` |
| `glaze` | 琉璃珐琅 | `assets/skills-glaze/` | `body[data-skill-theme="glaze"]` |

目录名约定：ink 无后缀（`skills`，非 `skills-ink`）；另两套以 `-dunhuang` / `-glaze` 后缀区分。每套 12 枚 192×192 WebP，文件名与 `XY.SkillIcon.IDS` 一致。

### `XY.SkillIcon.setTheme(t)` / `getTheme()` 契约

- `setTheme(t)` 是 `document.body.dataset.skillTheme` 的**唯一写入点**；值域 `['ink','dunhuang','glaze']`，非法值安全回落 `ink`。
- `getTheme()` 返回当前生效主题字符串。
- `THEME_DIR` 内部映射：`{ink:'assets/skills/', dunhuang:'assets/skills-dunhuang/', glaze:'assets/skills-glaze/'}`；`html(skill)` 的 src 前缀为 `THEME_DIR[theme]||SKILL_ICON`，默认 ink 输出 `assets/skills/{id}.webp` 不变。
- `BASE` 常量始终为 `'assets/skills/'`（`skill-test.js:17` 硬断）。

### CSS 开关与生效链

- `body[data-skill-theme]` 是 CSS 侧唯一开关：`battle.css` 末尾追加 `body[data-skill-theme="dunhuang"] .battle .bt-skills …` / `="glaze" …` 覆写 `--sk-*` 令牌与四态色值；B/C 就绪态脉冲走新增的 `@keyframes skReadyRingTheme`（环色 `var(--sk-gold)` 按主题解析）；同步追加第 4 个独立 `prefers-reduced-motion` 块，以 `body[data-skill-theme="dunhuang"|"glaze"] … button.bt-sk-ready{animation:none}` 保证 reduce 下主题级动画亦被禁用（特异度 (0,4,2) 压过原 (0,3,1) 块）。
- 战斗 DOM 与「我的」页互斥（`battle.js start()→mount()` 重建 `#screen`，退出 `stop()` 去 `.battle`）；切主题后下次进战斗 = 全新 DOM，`render()` 首帧以 `getTheme()` 现值注入 img src，天然刷新、零 churn、无需并键。
- 应用点：`main.js` 在 `XY.State.load()` 之后、`XY.UI.home()` 之前调用 `XY.SkillIcon.setTheme(settings.skillTheme)`。

### `settings.skillTheme` 持久化与迁移

- 存储位置：`localStorage['xy_settings_v1']` 内 `skillTheme` 字段，默认 `'ink'`。
- 旧档迁移（硬约束 5 幂等）：无该键或值不在值域内 → 落 `'ink'`；其余字段行为零变化。
- **不进云档快照**（架构 G2：`XY.Cloud` payload 源为 `XY.State`，不引用 `XY.Settings`）。

### 「我的」页同页三选一入口

- 位置：`ui.js profile()` 内「技能与阵形」行之后新增 `row('技能风格', themeRow(prefs))`。
- DOM 结构：三枚 `<button class="sk-theme[ is-on]" data-do="theme:<k>" aria-pressed="<true|false>"><img class="sk-theme-thumb" src="..." alt="" draggable="false">+ XY.Glyph.render(名称)</button>`（**不带 `data-gx-keep`**：主题名已登记进图字表，该行必须被可见 CJK 扫描覆盖，不得用 keep 绕过）。新增可见 CJK 文案必须先用 `python3 tools/glyphs-build.py --font /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc --index 2` 重建图字表登记，不得用 `data-gx-keep` 绕过扫描。
- 前缀 `theme:` 与现有 `toggle:` 完全分离，`cases_core.py:189-193` 的 toggle==4 硬断不受影响。
- Handler：先探测 `XY.SkillIcon && XY.SkillIcon.setTheme`；不可用时 `toast('技能风格暂不可用')` 并 `return`（不写 prefs、不落存档，保持当前选中态，与 `main.js:82` 启动守卫对称，防止存档与生效主题失同步）；可用时按序：值域校验（非法→`ink`）→ `prefs.skillTheme=t` → `XY.Settings.save()` → `XY.SkillIcon.setTheme(t)` → `profile()`。
- 页面层级：同页行内控件，不开新页、不做第 2 跳、不加抽屉。

### 本轮不含内容

- 施放特效三套化、人物动作主题化、铭牌样式——属第二轮。
- `battle.js` 零改动（G1：`dataset.sk` 不并 theme 键）。
- `cloud.js`、`server/**`、版本号五处、`deploy/**` 未改动；`tools/e2e/cases_battle.py`（+173 −0）、`tools/e2e/cases_core.py`（+69 −0）、`tools/skill-test.js`（+69 −0）**仅纯追加**（0 删除行），既有 A 套断言行逐字未动。
- 本轮实际交付：三套主题资产（各 12 枚 192×192 WebP：`skills` / `skills-dunhuang` / `skills-glaze`）、「我的」页可切换入口、四态分主题配色覆写（`battle.css` 追加段）；B/C 就绪态脉冲新增 `@keyframes skReadyRingTheme`（`var(--sk-gold)` 主题化环色）与第 4 个独立 `prefers-reduced-motion` 块；图字表由 1061 字扩至 1066 字（新增 `墨/敦/煌/珐/琅`，支持主题行去除 `data-gx-keep`）。

## 资源与渲染约定

- `Field.mount/stop` 成对释放 PIXI Renderer / Three Renderer 与纹理，`stop()` 移除 `view`/under/over canvas 并置 `lastOrder=null`；`Field3D.stop()` 释放材质、渲染器与 WebGL 上下文并移除 canvas；`releaseGL()` 不丢图集（但图集当前每场重建，见 P3-7）。
- 3D 开关：`XY.Field3D.enabled()` 优先 `window.__xyForce3d`（true/false），其次 URL `?field3d=1` 强制 / `?field3d=0` 关闭；默认要求 WebGL2 且非软件渲染器（SwiftShader/llvmpipe 等）且非 `navigator.webdriver`，任一不满足即自动回退 2D 图集。`Field.mode()` 返回 `'3d'` / `'2d'`；`Field3D.info()` 返回 revision/renderer/units/models/width/height 供诊断与 e2e 校验。
- 3D 下 `field.js` 将地面层（阵型、护法圈 `ringLayer`、持续光环、明王、落影）绘制到 under canvas，跳过 2D 角色精灵与悟空残影，特效/伤害字/英雄血条/敌方弧形血圈/焦点框走 over canvas（`overCtx()`）；`Field.pick()` 为视觉中心 ∪ 旧命中区 ∪ 逻辑血圈中心三点并集（见上），`targets` 屏幕坐标不变。怪物模型锚点 v0.4.30 起为脚点 `p.ax/p.ay`（`p.ax=p.gx, p.ay=p.foot`；`draw` 取 `p.ax ?? p.gx ?? p.cx` / `p.ay ?? p.gy ?? p.foot`），v0.4.31 起严格居中于自身碰撞圆（无径向外推），血圈/接触弧画在逻辑点 `p.gx/p.gy`；落影对怪物按 `min(d*.87, rpx*1.9)` 收缩以贴合碰撞圆。
- `tools/effect-test.js` 校验 three 离线包存在、脚本顺序、`field3d.js` 无 `Math.random` 及 Three 关键 API、无 THREE 时降级空实现，并校验 `field.js` 无 `Math.random`、`new Path2D` 仅 2 处、图集 86 帧（cols 10 / rows 9 / 1920×1728）、无 `RING_VIS`/`SAFE3D`/`SEQ_DIR`/`seqAngle`/`Rvis` 外推残留、`FOE_D_K=1.8` 与 `place()` 封顶、`planVisuals` 居中公式；`tools/ring-test.js` 校验 `Field.info().ring/order`、画布计数与排序稳定性、第 12 段 `testVisualViews`（`foeViews` 居中/rpx 约束/短画布/300 帧 jitter/两次 draw 确定性）、第 13 段 `testRingDing`（同帧 ≤1 声、0.4s 冷却、离圈再触、boss>elite、scroll/fake 静默、无 Sound 安全）、第 14 段 `testFormationGeometry`（四阵 `R≥far+pad`、雁行 `far+pad=34.27≤rmax`、影袭 `flankDone` 一次性锁存）；e2e `battle_3d_smoke` 在 SwiftShader 环境用 `window.__xyForce3d=true` 强制校验 3D 挂载与拾取，再校验关闭开关回退 2D，并校验 `Field.info().canvas` = 3（3D）/ 2（2D PIXI）/ 1（2D 回退）；`field3d-test.js` 校验 `p.ax/p.ay` 锚点、`plan/views` 单次 measure、stub 与 `planVisuals → Field3D.plan → views → Field3D.draw` 数据流顺序；e2e `battle_ring` 校验视觉居中/随圈缩放/`__ding` 叮噹声计数，`battle_3d_smoke` 校验 `Field3D.views()` 与 `foeViews` 同帧一致与四至/16 角点有限；`tools/armory-test.js` 校验兵典 100 式数据完整性（内嵌 100 行规范摘要）、确定性（无随机、双次 draw 全等）、等级→刀数/刀形、form/guard/edges 全表、敌方 10 kind/elite/boss 六分支映射、双沙盒 A/B（含/不含 `armory.js`）86 帧 `info()` 与绘制全等、满编 `blitW≤26` / 1280×1280 画布仅 1 块 / `createElement` 增量 0 / `shadowBlur` 0、纯表现红线（无 git 依赖静态断言：逻辑模块 `battle/data/state/field3d` 零 `ARMORY` 引用、`armory.js` 12 项纯表现禁令全 0、`field.js` `new Path2D` 恰 2 处且不赋值 `XY.VERSION`、`data.js` `XY.VERSION` 合法且为唯一赋值点）与 index 通道（`armory.js` 恰 1 次且在 `field3d.js`/`field.js` 之前）。
- 高频文本写入统一走 `XY.Glyph.setText(node, value)`（`node.__gxText` 缓存守卫，值未变不重排 path；`[data-gx-keep]` 内写 `textContent`），`battle.js` 的 `text()` 分流与技能槽动态 label 同理。
- `meta.css` / `bag.css` / `battle.css` 均有 `prefers-reduced-motion` 适配；`battle.css` 内为多个**独立** reduce 块（`.sk3d` 面/光泽、`.bt-notice.bt-warn` 重击倒计时条、以及文件末尾新增的技能栏 `skReadyRing` / `skCastPop` 覆写），新增动画的覆写必须继续另起独立块、不得并入既有块（见「战斗 HUD 技能栏」）。
- 存在多处"模板字符串 → innerHTML"，仅 `cloud.js` 的 `esc()` 完整转义，转义函数需收口（见评审 P1-3）。

### 全界面图字化（方案 B）

- **A/B/C 分类与保留边界**：A 类图标位均为 3D webp / 内联 SVG；B 类静态文字（标签、按钮、徽章、标题、页眉等）经 `XY.Glyph.render/mix/mark` 图字化；C 类动态数值、长文、公告、日志、toast 保留纯文本，容器加 `[data-gx-keep]`（战斗 `.bt-log/.bt-notice/.bt-focus/.bt-legend/.bt-percent`、公告卡、排行行、强化日志等）。`ui.js` 的 `seal(html)` 将页眉 `.seal` 印文转图字。历练扫荡 `.dw-result` 结果条走 `data-gx-keep`（纯文本），副本徽章「今日剩余 N 次」更新走 `XY.Glyph.render`。
- **`.gx` 结构与降级**：`<span class="gx" role="img" aria-label="原文" data-text="原文"><svg class="gx-svg" aria-hidden="true" focusable="false" viewBox="0 0 W 256"><path d="…"/></svg><span class="sr-only">原文</span></span>`；`style.css` 定义 `.gx` / `.gx-svg{vertical-align:-0.121em}` / `.sr-only`；`?gx=0` / `localStorage.xy_glyph_off='1'` / 数据缺失时 `XY.Glyph.enabled() === false`（模块变量缓存，`_reset()` 清缓存），`render()` 返回原文纯文本、`setText()` 直写 `textContent`。API：`XY.Glyph.render/mix/mark/setText/fieldPath/enabled/has/esc/_warn/_reset`、`SYM='›▸→×？'`。
- **接线**：`battle.js` 的 `text(sel,value)` 分流——选择器匹配 `/bt-(log|notice|focus|legend|percent)|bt-lv/` 写 `node.textContent`，其余走 `XY.Glyph.setText`（`__gxText` 守卫，值未变不重排 path）；技能槽动态 label 也走 `setText`；HUD 映射 `bajie:'戒 · 法攻'`、`sha:'净 · 防御'`。`icons.js` / `skill-icons.js` / `portraits.js` 单字兜底经 `XY.Glyph.render`（`icons.js` 为局部 `gx()`）。
- **战场图字**：`field.js` 用 `XY.Glyph.fieldPath(ch,size,y)` 取 `XY.Glyphs.field` 预变换字形（`佛:88:4` / `斗:56:4` / `沙:88:4` / `定:88:4`）写入 Canvas 图集，缺载/缺字时 `glyph()` 直接跳过，不走 `fillText/strokeText`。
- **测试门禁**：`tools/glyph-test.js` 14/14；e2e 每步 `window.__xyE2EScanCJK` 扫描 `#screen` 可见 CJK（跳过 `.sr-only` / `[data-gx-keep]` / 隐藏节点，降级时跳过），`fresh_nav` 含 `?gx=0` 6 条断言；用例读数统一用 `window.__xyE2EText`（详见 `docs/button-e2e.md`）。
- **图字与 CSS 通配约束（2026-12-22）**：`render()` 按字库切出多个并列 `.gx`，非字库字符（`·`、空格、数字等）保留文本节点，且每个 `.gx` 内含 `.sr-only`；凡给「图字外层容器」设背景/边框/字号/定位的规则必须用子代选择器 `>`，禁止 `X span` 后代通配（会命中 `.gx` 与 `.sr-only` 造成标签重叠、字号缩小或错位）。已修：`.pin > i,.pin > span`（取经图节点单框两行，`line-height:1.3;text-align:center`）、`.tabbar button > span` / `.tabbar button.on > span`（含 `@media(max-width:360px)`）、`.xy-bag header > span` / `.xy-bag .eq-top > span` / `.xy-bag .eq-confirm > span` 及 360 下 `.eq-actions button.has-ico`/`.btn-ico` 尺寸（底栏不溢出）；云存档页 `cloud.js` `open()` 改为 `<header class="mast">`（`#screen.sync header.mast{flex:none}`、`#cloud-tabs{margin:12px 17px 0}`）并为 `#cloud-user`/`#cloud-pass` 补 `aria-label`；显示审计 `truncSel`/`fontSel` 页签选择器同步为 `.tabbar > button > span` 并跳过 `.sr-only`。
- **首页 mast（`brand=true`）**：mast 不走 `Glyph.render`（`h2.mast-brand[data-gx-keep]` 内保留 `button.mast-logo[data-do="about"][aria-label="一路向西 · 打开"]` + `img.mast-logo-img[src="assets/brand/logo.webp"]` + `.sr-only[aria-hidden="true"]` 纯文本），`.sr-only` 仍 `style.css` 唯一 1 处不重定义。

## 元页交互反馈与状态保持（2026-12-22）

- **扫荡原地反馈（单副本 12 档）**：`ui-meta.js` 模块级内存 `lastSweep`（`{ index, rewards }`，`index` 为 0..11 档位；不写存档、reload 清空、初始 `null` 不渲染结果条保 `dungeon` 视觉基线）；`sweep-*` 成功后不再 `toast`，改由 `patchSweepCard(idx, r)` 原地局部更新：在单卡 `.dw-card[data-dungeon="daily"]` 内 `.diff-row[data-tier="<idx>"]` 之后插入唯一 `<p class="dw-result" role="status" aria-live="polite" data-gx-keep>`，徽章经 `XY.Glyph.render('今日剩余 N 次')` 更新，`r.left <= 0` 时禁用该卡全部 `[data-do^="fight-"]` / `[data-do^="sweep-"]`（不重新启用），保留 `panel.scrollTop`/`root.scrollTop`；结构/桩环境不满足（如 node 桩无 `createElement`）或异常时回退 `dungeonTab()`。切段仅当前 `lastSweep.index` 所属段渲染结果条（切走隐藏、切回恢复）；失败仍 `toast(r.msg)`。
- **展示层聚合**：`aggRewards(list)` 仅用于 `.dw-result` 文案 `sweepText(index, rewards, left)`（`上次扫荡 · 第N档：<聚合奖励>　今日剩余 M 次`），同名 `名称 ×N` 按首次出现合并计数，不修改 `dungeon.js` 原始 `rewards`，`dungeonWin` 奖励行不聚合。
- **历练分段与返回**：`dungeonSeg`（模块级，`null` = 默认段）驱动 `tier-seg-0/1/2`（`第1至4档` / `第5至8档` / `第9至12档`，`aria-pressed` 标记当前段）；默认段 = `XY.Dungeon.defaultSeg(s)`（当前等级可达最高档所在 `floor(i/4)` 段，低于 Lv.10 回退第 1 段）；`tierBack()` 返回顺序「非默认段 → 默认段 → `XY.UI.home()`」并作为 `metaPage` 的 `back`；`tab('dungeon')`（底部页签入口）重置 `dungeonSeg = null`，`recoveryDungeon` 的 `leave` 调 `dungeonTab()` 不重置、保留当前段；未解锁总入口渲染同页锁卡（`通关第9难解锁 · 十二档挑战：Lv.10 - Lv.120`，无 `tier-seg` / `fight-*` / `sweep-*` 按钮）。
- **`metaPage` 保滚动/折叠记忆**：签名仍为 `metaPage(title, body, actions, opts)`；`.panel.meta-panel` 输出 `data-view="${seal}"`，`document.getElementById('screen')` 判空、无查询能力（node 桩）直接返回模板默认渲染。仅同视图重绘（`prevView != null && nextView === prevView`）时恢复 `details.fold` 的 `open[]`，且 `opts.keepScroll === true` 时恢复 `.panel.scrollTop`（兼容恢复 `root.scrollTop`，`#screen.meta` 非滚动容器为 no-op）；先恢复 fold 再恢复 scrollTop。`keepScroll: true` 传入签到/活跃/离线/历练/寻宝/时装/图鉴 7 处；客栈、万象、告捷、挫折、锁态分支不传。首次进入/跨视图/离开再回/reload 均用模板默认。
- **`claimAll` 空态禁用**：`activityPage` 按 `canClaim = info.chests.some(c => c.can) || week.tasks.some(t => t.can) || week.chest.can` 设置 footer `btn('claimAll', '一键领取', true, !canClaim)`；`claimAll` 内 `if (!r.claimed) return toast('暂无可领取奖励')` 防御保留。

## 首页品牌 LOGO（2026-12-22）

### 首页 LOGO 与「关于 · 一路向西」页内面板（2026-12-22，run 20261221-1540-logo-click）

- **资产**：`demo/assets/brand/logo.webp`（384×384 RGBA WebP q80 method 6，28,806 B，sha256 `61f2e2de61816a4fc9e8cdfa91520ccb59815ff966ca2789e0a3e6249c5861b2`，由 `tools/brand-build.py` 从 `app/assets/logo.png` 构建、`--check` 校验）；`demo/assets/brand/` 仅此 1 文件。
- **mast DOM**：`home()` 走 `page(..., brand=true)`：`h2.mast-brand[data-gx-keep]`（不 `Glyph.render`）内 `button.mast-logo[data-do="about"][aria-label="一路向西 · 打开"][type="button"]` + `img.mast-logo-img[src="assets/brand/logo.webp"][alt="一路向西"][width=40][height=40]` + `onerror="this.parentNode.classList.add('is-fallback');this.remove()"` + `.sr-only[aria-hidden="true"]`；`h2.textContent.trim()==='一路向西'` 兼容 95 处 `wait_title`；LOGO 40px / ≤360px 36px / `prefers-reduced-motion` 关过渡与缩放。
- **page/home/about**：`page(title, body, footer, actions, back, type, right, tab, brand=false)` 第 9 参 `brand`；`home()` 第 5 参 `back=null`、actions 加 `about:about`；`about()` 调 `page('一路向西', body, btn('close','收起',true), {about, close:home, site, privacy}, home, 'camp', '<span class="seal">西行</span>', 'home', true)`（同 `camp` 壳页内面板 `#brand-sheet[role="region"][aria-label="一路向西"]`，`back=home`，底栏 5 tab 高亮「西行」，不切歌）。
- **外链**：`openExternal(url)` 用 `window.open(url, '_blank')`（不带 `noopener`，成功 `w.opener=null` 并返回 true；falsy/抛错才 `toast('请用浏览器访问：' + url)`）；`SITE_URL='https://makefuturable.xyz/xiyou-dl/'`、`PRIVACY_URL='https://makefuturable.xyz/xiyou/privacy.html'`。
- **面板内容**：`#brand-sheet` 含 hero 图（176×176）、motto（`Glyph.render('八十一难 · 一路向西')`）、版本行 `v${XY.VERSION} · 单机离线可玩`（`data-gx-keep`）、`<details class="fold" open><summary>更新记录</summary>` + 7 条 `BRAND_LOG`（`0.4.33 护法百式` / `0.4.32 界面排版修复` / `0.4.31 自动续关与选关重玩` / `0.4.30 品牌徽章与元页改进` / `0.4.29 护法圈与怪圈一致` / `0.4.28 全界面图字化` / `0.4.27 全页面独立配乐`，首条 === `XY.VERSION`，未来 bump 需同步）、`do:site`/`do:privacy` 整行按钮、落款 `feedback@makefuturable.xyz`（`data-gx-keep`）、`do:close`。
- **图字归类**：mast 不走 `Glyph.render`；`.brand-ver`/`ul.brand-log>li`/`.brand-foot` 走 `data-gx-keep`；motto/summary/链接/close 走 `Glyph.render`/`btn()`。`s.run` 时 `home()` 走 `recovery()`，不渲染 `.mast-logo` 与 `do:about`。
- **约束**：不新增导出、不新增 JS/CSS 文件、不改 `demo/index.html`；`style.css` 末尾 append 品牌段（`.mast-brand/.mast-logo/.mast-logo-img/.is-fallback/.brand-*` 与 700px/360px/reduced-motion 媒体查询，不重定义 `.sr-only`）。
