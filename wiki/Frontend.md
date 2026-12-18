# 前端代码地图（`demo/`）

## 脚本加载顺序（`demo/index.html`）

```
data.js → balance.js → cloud.js → state.js → audio.js → portraits.js → icons.js
→ fashion.js → meta.js → gacha.js → dungeon.js → (vendor/pixi) → (vendor/three)
→ field3d.js → field.js → battle.js → bag.js → ui.js → ui-meta.js → main.js
```

顺序约束：

- `balance.js` 在求值阶段就执行 `apply(loadCache())`，必须在 `data.js` 之后。
- `cloud.js`（定义 `XY.Storage`）必须在 `state.js` 之前；`ui.js` 必须在 `ui-meta.js` 之前；`main.js` 最后启动。
- `vendor/three/three.min.js`（Three.js r187 离线 IIFE，挂 `window.THREE`）必须在 `field3d.js` 之前，`field3d.js` 必须在 `field.js` 之前；无 THREE 时 `XY.Field3D` 降级为空实现。

## 模块职责表

| 文件 | 层次 | 职责 | 主要接口 |
|---|---|---|---|
| `data.js` | 数据 | 静态数值与内容表：五行、`BALANCE`、`LEVEL`(120 级)、`HEROES`、`STAGES`(81 难)、`SLOTS/QUALITY/SCHOOLS/SETS`、`SLOT_SETS`(衣/链/戒各 10 套)、`RELICS/MOUNTS/PETS`、`HERO_WEAPON`(本命武器)、`DROP_SLOTS/DROP_WEIGHTS`(掉落槽位权重)、`ITEM_NAMES`、`ENHANCE`、`buildWaves/buildRoute/battleCounts/power`、`apiBase`、`VERSION` | 表与纯函数 |
| `balance.js` | 数据 | 数值热更新：启动读缓存覆盖白名单字段，异步拉 `/config/manifest` 写缓存（下次启动生效） | `apply/check/loadCache` |
| `cloud.js` | 基础 | `localStorage` 封装（账号隔离 key、`:bak`、`:conflict`、v1 迁移）、登录/注册、Bearer+refresh、15s 超时、409 冲突、乐观锁同步状态机、存档 UI | `XY.Storage`、`XY.Cloud.*` |
| `state.js` | 状态 | 唯一权威存档 `S`：`fresh/load/save/reset`；装备掉落/穿脱/ 套装/强化/预设；专属七槽（`heroGear[hid].slots`）与全队共享公共首饰库（`sharedGear` + 每人 `worn`，`setWear/autoWearShared/autoBestAccessories`）；旧档迁移与入 队继承 `inheritGear`；等级经验；`reward()`；关卡解锁与进度（`available/canChallenge`，已渡关卡可重游） | `XY.State.*` |
| `meta.js` | 状态 | 留存子系统（`s.meta` v2）：东八区 05:00 日/周键、签到、日常活跃、周常、离线收益、会员模型、图鉴里程碑、副本次数累计 `tick()` | `XY.Meta.*` |
| `fashion.js` | 状态 | 时装/坐骑/宠物皮肤表与归属、`startTrial` 1h 试穿、`glamour` 风华值 | `XY.Fashion.*` |
| `gacha.js` | 状态 | 寻宝抽卡：概率、保底（60 抽神/十连必灵/新手 10 抽）、重复转灵蕴、记录、灵蕴兑换、功德商店 | `XY.Gacha.*` |
| `dungeon.js` | 状态 | 日常副本（五庄观/火焰山，三档难度）：解锁、次数、首通/扫荡、构造战斗 `stage()/battleOpts()` | `XY.Dungeon.*` |
| `audio.js` | 表现 | WebAudio 程序化音效（压缩器、噪声、节流、`?sound=0`、手势解锁） | `XY.Sound.*` |
| `portraits.js` | 表现 | 头像/技能图标/全身立绘内联 SVG dataURL 缓存与皮肤配色 | `XY.portrait/skillIcon/fullBody` |
| `equip-icons.js` | 表现 | 十槽装备水墨金箔 3D 浮雕 SVG 图标 + 共享 defs 与缓存 | `XY.EquipIcon.*` |
| `icons.js` | 表现 | 41 枚 3D 图标注册表 + 汉字兜底 | `XY.Icon.*` |
| `vendor/three/three.min.js` | 依赖 | Three.js r187 离线 IIFE 包（约 732KB，无 wasm，随附 `LICENSE`） | `window.THREE` |
| `field3d.js` | 表现 | 实时 WebGL2 低模 3D 角色层（方案 B）：15 骨 humanoid rig + 18 种程序化低模 SkinnedMesh（顶点色 toon 阶梯光照 + 反壳描边）、按单位对象池、待机/攻击/受击/飞行振翅/悟空连击/经卷摆动动画、屏幕坐标反投影对齐 2D 阴影与光环 | `XY.Field3D.enabled/mount/resize/draw/stop/info` |
| `field.js` | 表现 | 战场渲染：程序化 Canvas 图集、PIXI Sprite 池 + 2D 回退、三画布叠层（2D 地面 under / Three 3D 角色 / 2D 特效血条 over）、阵型/特效/命中拾取 | `XY.Field.mount/draw/pick/stop/mode/info` |
| `battle.js` | 业务 | 战斗状态机：rAF 固定步长、5 槽冷却、四阵型、自动托管（五槽技能自动施放与阵形自动跟随）、集火、AI、重击、机关、暂停/撤退/速度 | `XY.Battle.*` |
| `bag.js` | 界面 | 装备页：十槽（左 5 右 5 双戒）环绕全身立绘、专属/公共归属徽标、公共首饰库页（佩戴/卸下/调配/一键最优）、对比/强化/预设/套装图录、一键强化、特效 | `XY.Bag.open` |
| `ui.js` | 界面 | 页面框架（`page/enter/back/toast/row/card`）、营地首页、取经 图（已渡关卡「已渡 · 可重游」/「重温此难」）、侦察、队伍、我的（技能与阵形、自动续关开关）、战斗入口、检查点/结算（默认停留、自选关卡、下一难预告、按自动续关设置续行）/续行、失败恢复、战术评级 | `XY.UI.*` |
| `ui-meta.js` | 界面 | 客栈/签到/活跃/离线/历练/万象/寻宝/时装/图鉴页面与点击分发 | `XY.MetaUI.*` |
| `main.js` | 入口 | 设置 `xy_settings_v1`（v2，含自动续关与旧档自动施法一次性恢复）、`XY.Native`（keepAwake/onBack/前后台）、生命周期、全局错误兜底、启动串流程 | `XY.Settings`、`XY.Native` |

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
2. **战斗**：`ui.scout/start` 写 `s.run{id, formation, point, failed}` → `Battle.start()` → 每段 `UI.checkpoint()` 深拷贝写 `run.point` 并 `State.save()` → `frame()` 固定 0.05s 步长推进 `advance()` → 每帧 `UI.render()` 增量更新（`text()` 比较后写入）→ `Field.draw()` → `finish(win)` → `UI.end()` → 主线 `settle()` 或副本 `dungeonWin/Fail()`。
3. **养成**：写操作就地修改 `S` → `State.save()` → `Storage.write()`（`payload` 校验 → `commit()` 备份旧档 → 写当前账号 key）→ 5s 节流推送云端。
4. **云同步**：`sync()` 先 `GET /save?slot=1`：一致清 dirty/conflict；本地新则 `PUT`（revision 乐观锁）；远端新且本地干净则 `restore()`（先写 `:conflict` 备份）；双向都有改动则置 `conflict` 交 UI 选择。

## 资源与渲染约定

- `Field.mount/stop` 成对释放 PIXI Renderer / Three Renderer 与纹理；`Field3D.stop()` 释放材质、渲染器与 WebGL 上下文并移除 canvas；`releaseGL()` 不丢图集（但图集当前每场重建，见 P3-7）。
- 3D 开关：`XY.Field3D.enabled()` 优先 `window.__xyForce3d`（true/false），其次 URL `?field3d=1` 强制 / `?field3d=0` 关闭；默认要求 WebGL2 且非软件渲染器（SwiftShader/llvmpipe 等）且非 `navigator.webdriver`，任一不满足即自动回退 2D 图集。`Field.mode()` 返回 `'3d'` / `'2d'`；`Field3D.info()` 返回 revision/renderer/units/models/width/height 供诊断与 e2e 校验。
- 3D 下 `field.js` 将地面层（阵形、持续光环、明王、落影）绘制到 under canvas，跳过 2D 角色精灵与悟空残影，特效/伤害字/血条/焦点框仍走 over canvas；`Field.pick()` 与 `targets` 屏幕坐标不变。
- `tools/effect-test.js` 校验 three 离线包存在、脚本顺序、`field3d.js` 无 `Math.random` 及 Three 关键 API、无 THREE 时降级空实现；e2e `battle_3d_smoke` 在 SwiftShader 环境用 `window.__xyForce3d=true` 强制校验 3D 挂载与拾取，再校验关闭开关回退 2D。
- `UI.text()` 增量文本写入是正确范式，应推广到状态条等高频区域。
- `meta.css` / `bag.css` 已有 `prefers-reduced-motion` 适配，`battle.css` 缺失。
- 存在多处"模板字符串 → innerHTML"，仅 `cloud.js` 的 `esc()` 完整转义，转义函数需收口（见评审 P1-3）。
