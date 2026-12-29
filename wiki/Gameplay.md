# 玩法与数值

> 数值唯一依据见 `strategy.md` 第二章；本页为代码实现口径速览（基于 **v0.4.35** 工作区：护法圈沿 4/5/6 刀等级档刀轮 + 三槽技能栏 + 视觉居中）。

## 战斗

金刀战斗中，普通妖兵、精英和妖王出生即分别携带 3 把同款佩刀、5 把玄铁刀和 8 把赤岩刀。普通妖兵按兵种选用十个系列，每系列按出生序号轮换十款完整兵器。普通妖兵、精英和妖王的刀尖分别沿旋转方向前倾 30°、35°、40°，以护手为支点，刀柄和刀穗不参与交击。刀阵随体型缩放，与主角八把金刀反向旋转，不画外围圆线。双方刃段接触时触发火花和金属声，持续重叠不重复响。刀阵反馈不改变原有伤害数值和结算节奏。

- **帧循环**：`requestAnimationFrame`，`dt = min(0.3s, 实际间隔) × 速度(2/4/6)`，按 0.05s 固定步长切片推进。
- **三段遭遇**：每难 3 段（山道伏兵 / 巡山精英 / 妖王），末段 `summonBoss()`；段间延迟 1.6s；`earned = total × [0, .2, .5, 1][wave]`。
- **重击**：Boss/环境关存在 `heavy` 倒计时（10s 起）；每 2 次清空护盾、每 3 次施加 6s 禁疗。
- **机关**：破法蓄力、星盾、黑风/浓雾、61 难三犀天气、7 难白骨幻影、81 难护经卷（进度条反向）。
- **集火/手动**：点地面 `Field.pick()` 选敌（幻影/克隆免伤），集火目标圈伤 ×1.3，再点同一敌人取消；点头像只切换「手动接管该英雄」并出现三槽技能按钮，不再关闭自动施法或写入设置；被接管英雄暂停自动施法（顶部提示「自动跟随 · 手动接管X」），手动施放技能或再次点选/取消即恢复自动；托管按钮 `mode` 仍可整体切换自动/手动。自动托管：所有英雄三槽（本命 / 战技 / 绝技，`order=[0,1,2]`）冷却完毕且可释放即自动施放（异宝仅属性、不提供技能；`cast()` 仍校验次数/禁疗/锁定/目标）；阵形开局即按 `recommend()` 持续自动切换（3s 冷却）：妖王段重击≤6 龟甲 / 浓雾或第 51 难雁行避雾 / 取经卷锋矢 / 默认锥形，小怪段影袭绕后（`recommend()` 阈值不变：`e.x<33 && 32<e.y<70`；实际「绕后」走位由其锁定字段 `flankDone` 一次性锁存，见「走位与抖动」）或队友血量<35% 龟甲、妖群数 ≥`max(8,人数×6)`（雁行时阈值 −2 滞回）雁行、含精英/回春/招魂/禁疗/破盾 锥形、默认锋矢。
- **伤害公式**：`atk_eff × coef × armor/(armor+def) × 五行克制(1.3/0.8) × 暴击`，`armor = 400 + 30×lv`，敌防 `30 + 11×lv`；`atk_eff = atk + (magic-60)×(法系 0.8 / 物理 0.32)`。暴击 `crit = min(60, 8 + 暴击)`，溢出每 1% 转 0.4% 暴伤（`critDmg ≤ 110`，乘区 `1.65 + critDmg/100`）；攻速 `spd = min(100, round(spd))`，攻击间隔 `interval/(1+spd/100)`；唐僧共享其余已入队 3 人 `35%` 治疗，甘露治疗缩放 `1 + heal/200`。
- **敌方成长（方案 B）**：`XY.enemyAnchor(id)` / `XY.enemyDamage(id)`——首卷独立 `D1=[17,20,25,131,193,239,271,323,306]`，卷 2–9 `Dv=[516,723,1000,1350,2100,3200,3900,6600]` × `(1+0.05×卷内序)`，卷末试炼 ×1.08 HP / ×1.06 伤害；小怪 `mobHp = D×[46,58,50]×scale.hp/人数缩放`，Boss `D×(92 普通 / 120 试炼词缀)`，第 81 难经卷 `mobHp×190`。
- **战力**：`XY.power = round(hp/10 + atk×2 + magic×1.2 + def×1.8 + mdef×1.2 + crit×22 + critDmg×6 + heal×6 + spd×10)`。
- **3D 低模战场（v0.4.23，方案 B）**：战斗人物默认由实时 WebGL2 低模 3D 渲染——Three.js r187 离线 IIFE + 15 骨 humanoid rig 与 18 种程序化低模 SkinnedMesh（师徒四人、小妖/精英/妖王/各类特殊妖与经卷），顶点色 toon 阶梯光照 + 反壳描边；程序化待机/攻击/受击/振翅/悟空连击/经卷摆动动画。三画布叠层：2D 地面阵形与光环（under）→ 3D 角色（Three canvas）→ 2D 特效/伤害字/血条/焦点框（over），拾取与集火沿用原 2D 屏幕坐标；无 WebGL2 / 软件渲染（SwiftShader 等）/ 自动化环境自动回退 2D 图集，`?field3d=1` 强制启用、`?field3d=0` 关闭；存档与数值不变。v0.4.30 模型根节点回到脚底基准（`p.ax/p.ay`）；v0.4.31 移除径向外推（无 `RING_VIS`/`SAFE3D`）：`plan()` 每怪单次 `measure()`、锚点 `A=(gx, foot)`、`p.ax=p.gx`（友军/scroll 走 `p.gx ?? p.cx`），模型中心与血圈/接触弧严格同点位。

## 护法圈（v0.4.25 工作区 · 硬墙 / 无耐久 / 不可打破）

- **核心循环**：取消单体普攻与单体技能，所有攻击体现在护法圈——怪触圈每 `0.5s` 吃圈伤（`ringTick()`）。技能特效按当前圆心和半径裁剪；溅射、反伤、破盾和每段轰击都要求目标触圈，离圈即清除流血、减速和定身；怪自己的圆圈=血量（`drawFoeArc` 血弧），耗尽即死并走既有击杀 / 经验 / 集火清除链路；圆圈是**硬墙**（怪不能进圈）且**不可打破**（无耐久、无破圈、无 `ring.hp`）。治疗=扩圈、护盾=圈上防护装置。
- **几何（v0.4.31 缩圈 + 几何下限 · v0.4.37 突围内收）**：圆心=存活英雄质心 `ringCenter()`；半径 `R = max(far + pad, min(rmax, r0 + ringAddNow()))`（`far = max ringDist(h, c)`，每名存活英雄到圆心按 `aspect` 纵向拉伸的距离）；`r0=18`、`rmax=27`、`pad=4`、`aspect=1.78`（`s.aspect = height/width` 每帧刷新，回退 `ring.aspect`）。挂机站位 `home()` 把阵型坐标按**出战质心内收 0.5**（纵向上再除 `aspect`，battle.js:239），故四阵 `far` 较内收前减半。三句口径：① `rmax` 只压 `r0 + 扩圈`，几何下限恒生效（`R ≥ far + pad`，不挤出英雄：每名存活英雄 `ringDist(h,c) + pad ≤ R`）；② 几何下限之上的扩圈不可见（`min(rmax, r0 + ringAddNow()) ≤ far + pad` 时 `R` 不变）——内收后四阵 `far+pad ≤ 12.51 < r0 18`，常态不再命中该分支（仅英雄阵亡/外推使下限抬升时出现；`ring-test` §14 用 `r0=6` 合成场景逐字覆盖该分支与 `rmax` 截断分支）；③ 四阵基准 `R`（4 人队、aspect=1.78）：锋矢 / 雁行 / 龟甲 / 锥形均为 **18**（`r0` 胜出，far+pad 依次 9.00 / 12.51 / 11.63 / 11.61）。扩圈 `rAdd` 按 `expandRate=.25s` smoothstep 缓入缓出（`rAdd/rFrom/rT0/rDur/rUntil`）。怪物碰撞圆半径 `XY.foeR(kind)` 为唯一真源（`normal/armor/resist/assassin/ranged/flying/healer/summoner/hexer/breaker/scroll=3.6`、`elite=5.04`、`boss=6.0`，见 `BATTLE_FOES[kind].r`）；触圈判定 `ringDist(e, s.ringC) ≤ R + foeR(e.kind) + 1e-6`（`ringDist` 按 `aspect` 纵向拉伸）；`settle(e)` 把触圈/圈内怪（分离前记录 `wasTouch`）按圆 `lim = R + foeR(e.kind)` 径向贴回，墙优先不再二次 clamp（`scroll` 跳过）；v0.4.37 随行战场后边界取世界带 `worldMin+3=-47 / worldMax-3=147`（非画布 `[3,97]`），短画布下触圈怪可合法出画但必严格贴环。
- **圈伤公式（`XY.BALANCE.ring`，不热更；最终 `k=.77 / solo=1.5 / scroll=.8 / burst=3`）**：
  - 配置：`{ r0:18, rmax:27, aspect:1.78, pad:4, tick:.5, k:.77, solo:1.5, expandRate:.25, focus:1.3, burst:3, scroll:0.8, prio:{spike:1,venom:2,sand:3,water:4,fire:5,thunder:6,light:7} }`（旧全局 `eR/bossER` 已移除，改由 `BATTLE_FOES[kind].r` / `XY.foeR` 按怪种给碰撞半径；v0.4.37 突围缩圈 `r0 24→18 / rmax 36→27`，其余字段逐字未变）。
  - 每 0.5s 对每只触圈非 `fake` 怪、每名存活英雄结算 `strike(h,e,cfg.coef,cfg.magic,false,scale)`（走既有 `strike` 乘区与击杀 / 经验链路）：`scale = tick × spd / h.stats.interval × k × (s.team.length===1 ? solo : 1) × m × (e===s.focus ? focus : 1) × (e.kind==='scroll' ? scroll : 1)`。
  - `spd = 1 + (s.haste>0 ? .4 : 0) + (s.pierce>0 && h.id==='wukong' ? .5 : 0)`；`m = (mul ?? formMult) × (burst ? burst : 1) × (s.t < tickUntil ? tickMul : 1)`（`ringBurst(mul)` 走 `mul×burst×tickMul`，不吃 `formMult`）；`tickMul` 为每跳伤害倍率（`combo` ×2），不改变 0.5s 节拍。
  - 形态优先级 `prio`：高优先覆盖低优先并重置倍率与到期；同优先取 `formMult=max`、`formUntil=max`；低优先忽略。`ringAddR(pct,dur)` 取 `target=max(有效 rAdd, r0×pct)`（甘露 +30% = +5.4，锋矢 18→23.4；普度 +20% = +3.6，单独施放 18→21.6；两者都 < `rmax` 27），并记录 `rFrom=当前 ringAddNow()`、`rT0`、`rDur=expandRate`，由 `ringAddNow()` 按 smoothstep 在 0.25s 内缓入到目标；`ringAddTick` / `ringEdge` / `ringGuard` 取最大值并延后到期。
  - 受击表现 `markHit(u)`：`s.t - (u.hitAt ?? -9) >= .18` 才刷新 `hitUntil = s.t + .18`（`hurt` / `damageFoe` / 英雄 DoT 三处调用；`hitUntil` 驱动闪白）。
- **12 个在用技能映射**（三槽 `h.cfg.skill/third/ult`；28 个休眠 kind 原样保留）：

| 英雄 | 槽位 | 技能（kind） | 护法圈效果 |
|---|---|---|---|
| 唐僧 | 本命 | 甘露 `heal`（cd14 · 6 次） | 回血 18%（`heal/200` + 禁疗）；扩圈 `+30%` 6s |
| 唐僧 | 战技 | 护身 `barrier`（cd20 · 3 次） | 全队护盾 12% 生命 + 8% 防御 4s；圈上装置 `bell` 4s |
| 唐僧 | 绝技 | 普度 `pudu`（cd22） | 回血 18% + 护盾 4s；扩圈 `+20%` 4s；装置 `bell` 4s；单人（1–3 难）额外 `light ×2.5` 5s + 佛光 |
| 悟空 | 本命 | 筋斗云 `dash`（cd10） | 形态 `spike ×1.8` 6s（圆心 jindou 特效） |
| 悟空 | 战技 | 冲霄 `rush`（cd16 · 3 次） | 形态 `spike ×1.8` 6s + 圈边 `slow` 5s |
| 悟空 | 绝技 | 分身连击 `combo`（cd16） | 形态 `spike ×1.5` 5s + `tickMul ×2` 5s（合成每跳 ×3.0） |
| 八戒 | 本命 | 天河水阵 `water`（cd9） | 形态 `water ×1.6` 5s + 圈边 `slow` 5s（特效半径 17×雁行 1.4） |
| 八戒 | 战技 | 畜生道雷罚 `thunder`（cd24 · 2 次） | 形态 `thunder ×1.8` 5s + 圈边 `slow` 3s |
| 八戒 | 绝技 | 天蓬轰击 `bombard`（cd18） | 形态 `water ×1.2` 3.2s；4 连爆 `bursts=[0,.8,1.6,2.4]` 各 `mul=1.2` → `ringBurst(1.2)=1.2×burst(3)×tickMul` |
| 沙僧 | 本命 | 流沙壁垒 `taunt`（cd9） | 格挡 45% 4s（`tauntUntil`，承伤 ×.55）；圈上装置 `sand` 4s |
| 沙僧 | 战技 | 卷帘横扫 `circle`（cd22 · 2 次） | 破星盾（`s.shield=0`）；形态 `spike ×1.5` 6s |
| 沙僧 | 绝技 | 不动明王 `reflect`（cd24） | 6s 分摊队友伤害（40%）并反伤（75%）；隐藏形态 `spike ×1.2` 6s（desc 不写） |

- **单人 / 81 难特殊规则**：`solo` 仅单人出战（`s.team.length===1`，即 1–3 难无悟空前）生效 `solo=1.5`；`scroll` 仅 81 难经卷（`e.kind==='scroll'`）生效 `scroll=0.8`，经卷跳过走位 / 硬墙但仍吃圈伤，且击杀不计 `row.kills` / 击杀经验（沿用 `damageFoe` 既有逻辑，`ring-test` 断言 `kills===0, expGained===0`）；`light` 佛光圈仅单人 1–3 难（`s.team.length===1 && s.id<=3`）。
- **走位与抖动**：怪只围圈逼近（非触圈才移动，`root>0` 不动），触圈非 boss / scroll 每 1.6s 隔圈攻（`s.damage×cfg.atk×系数`，前三难 0.30，之后巡山小妖 0.10、其余小怪 0.07）；影袭妖侧袭：`flank = kind==='assassin' && !e.flankDone && unit!==sand && e.x > unit.x`（绕后目标 `{x:26, y:e.y<50?22:80}`），一旦 `e.x <= unit.x` 即置 `e.flankDone=true`（`makeFoe` 默认 `false`）并**一次性锁存不复位**，避免缩圈后阈值翻转造成走位活锁；选目标带 `+3` 滞回（`score` 含 `(e.target===h?3:0)` 并写回 `e.target`）；2 轮成对对称分离（按环度量圆碰圆：`lim=foeR(p)+foeR(q)`，`k=(lim-d)×.5/d`，跳过 flying / scroll；重合时按 `seq` 取角度最小步推开），分离前记录触圈/圈内怪 `wasTouch`，`settle()` 统一 clamp 候选 → 贴回 `lim=R+foeR(kind)` → 边界折回（墙优先、不二次 clamp，保切向滑开，R-3）；boss 也走 approach（被墙挡在圈边吃 tick）；`scroll` 跳过走位 / 墙但仍吃圈伤。
- **渲染摘要**：2D / 3D 共用 `ringLayer`（`seal` 双环 + 12 枚形态印记 + 8 枚装置 `bell`/`sandSwirl` + 16 枚 slow/bleed `spark` + 4 枚 root `glyphDing` + tick 圈闪相位前 0.22s + 扩圈/缩圈残影 `ghostRpx` 封顶 `Rpx+max(6, .25Rpx)`）与 `drawFoeArc(c,u,p,t)`（血圈=怪物碰撞圆：圆心 `p.gx/p.gy`、外沿 `p.rpx`，底圈 + 按 HP 比例的血弧，`hitUntil>t` 白闪）；触圈怪额外走 `contactPlan`/`contactFx`（A 进入 0.15s 刃光 + `spark` / B 持续呼吸弧 / C tick 命中 0.24s（elite 火花 ×1.3、boss 扩散环 ≤1 枚）/ D 退出残光 0.12s，同帧限流 `spikes ≤3`、`exits ≤2`、`blits ≤58`；reduced-motion 下装饰动效全部归零，保留白闪与静态接触弧）并触发**圈碰撞叮噹声**；**视觉居中于自身碰撞圆（v0.4.31 无外推）**：2D `place()` 先算 `gx/gy/rpx` 再算身高 `d = min(size×factor, FOE_D_K×rpx)`（`FOE_D_K=1.8`，`scroll`/友军豁免），`planVisuals()` 视觉中心 `vx=p.gx`、`vy=p.gy−d*lift`（非飞行 `|vy−gy|≤0.03d`、飞行 `(gy−vy)/d∈[.11,.21]`），3D `Field3D.plan()` 锚点 `A=(gx, foot)` 单次 `measure()`；视觉半径 `r ≤ 1.62×rpx`；**圈碰撞音**：`approach()` 在 `settle` 后按单怪触圈上升沿（`touchSfx/touchSfxAt`，不入存档）选一只最优先怪（boss>elite>normal，音量 1.1/1.0/0.85，pitch 按 kind 与 `seq` 微调）调 `XY.Sound.play('ringDing', v, {pitch})`，同怪 0.4 战斗秒 + 全局 80ms 节流，离圈复位可再触，`scroll`/`fake`/静音/无 `XY.Sound` 安全；`Field.info().foeViews` 提供 `{seq,kind,fake,x,y,r}` 契约；`Field.pick` 视觉中心 ∪ 旧命中区 ∪ 逻辑血圈中心。字段与画布契约见 `wiki/Frontend.md`。
- **护法圈沿刀轮与兵典 100 式视觉（纯表现，不改数值 / 存档 / 难度；`demo/js/field.js` `bladeWheel`/`heroBlades` + `demo/js/armory.js` `foeBladePlan`/`drawFoeBlade`）**：**我方圈沿刀轮 = 4/5/6 刀等级档**（designer 原案，自 v0.4.35 起）——按主角等级分档 Lv1–25 → 4 刀弯月 / Lv26–50 → 5 刀尖齿 / Lv51–120 → 6 刀开山，单刀尺寸随圈半径缩放（`Rpx×ks`，三档 `ks` 依次为 `.58/.61/.64`，限制在 32–68 px），刀心贴圈无插值。个人本命飞刀每 5 次等效攻击转一圈，外圈按存活队员平均攻速每 5 次等效攻击转一圈；角度按战斗时间积分，变速不跳角。圈伤仍由 `ringTick` 每 0.5s 结算，伤害不变，tick 前 0.22s 出现刃光预兆；另叠加四人本命飞刀共 8 把（唐僧 1 / 悟空 3 / 八戒 2 / 沙僧 2，绕人椭圆轨道、y 压扁 0.55、阵亡不绘）与 12 技能附魔表现（`barrier` 轨道 ×1.15、`water` ×1.08、`taunt` 主色变化，纯特效零数值）。**兵典 100 式仍是武器数据真源与敌方兵械环来源，我方圈沿不再按兵典刀数取刀**（`XY.ARMORY.pickBlades` 保留为兵典数据接口，渲染层已不调用）。**敌方兵械环（O–Q + R）**——常规 10 kind→141–150、`id≥37` / 试炼 / 词缀→151–160；`elite` 161–164；`boss` 165–170 或妖王专属 R 组 171–180（`pickKing`：81→179 / 试炼→172 / 词缀→180 / `id%10=4`→174 / `id%10=6`→177 / `id≥37` 五行映射 / 回退 178）；`scroll`/`bone` 豁免，elite/boss 无条件、常规贴圈，至多 10 只。**S–T 组（181–200 奇门法宝皮肤 / 觉醒传奇皮肤）仅数据与图鉴展示用途**，不落战斗与界面入口（战斗仅消费 K–R 的 `pickFoe/pickKing`；`pickBlades` 保留为兵典数据接口）。武器图集为独立 10×10×128 离屏图集，同帧最多 26 次武器绘制（`WMAX=26`，满编实测恒 20），缺载或图集异常时仅敌方兵械环不绘，我方圈沿刀轮与本命飞刀走主图集、不受影响。

## 三槽冷却与四阵型

- 每英雄三槽固定 `[skill, third, ult]` = `[本命, 战技, 绝技]`，冷却在 `h.cd[3]` 倒计时，手动与自动施法均不限次数，仍受冷却、受制与目标条件约束；异宝仅提供属性、不提供技能；旧档 5 槽冷却经 `normalizeCd` 兼容，忽略已用次数。
- 四阵型：锋矢 / 雁行 / 龟甲 / 锥形，切阵冷却 3s（`s.formCd`）；自动托管下阵形持续按 `recommend()` 自动跟随切换（自动切换与手动切阵共用冷却）；结算页按推荐阵型占比给 S/A/B/C 评级。
- 四阵坐标（`formations.<阵>.pos = [tang, wukong, bajie, sha]`，屏宽 %）与几何下限（4 人队、`aspect=1.78`、`pad=4`；`far`/`基准 R` 已计入 v0.4.37 `home()` 质心内收 0.5）：

| 阵 | 座标（唐/悟/戒/净） | `far` | `far+pad` | 基准 `R` | 攻/受 |
|---|---|---|---|---|---|
| 锋矢 | (36,52) (46,43) (46,61) (56,52) | 5.00 | 9.00 | **18**（r0 胜出） | 攻+20% / 减伤20% |
| 雁行 | (35,51) (46,34) (46,68) (54,51) | 8.51 | 12.51 | **18**（r0 胜出） | — |
| 龟甲 | (43,51) (42,36) (42,66) (52,51) | 7.63 | 11.63 | **18**（r0 胜出） | 攻-20% / 减伤40% |
| 锥形 | (32,51) (60,51) (42,66) (47,51) | 7.61 | 11.61 | **18**（r0 胜出） | — |

  （v0.4.37 突围：`home()` 按出战质心内收 0.5（纵向再除 `aspect`）使四阵 `far+pad` 最大仅 12.51，均 `< r0 18` ⇒ 基准 `R` 恒由 `r0` 主导、扩圈恒可见（甘露 18→23.4）；四阵均满足 `far+pad ≤ rmax 27`，`ring-test` 第 14 段逐阵断言 `ringDist(h,c)+pad ≤ R` 且 `R === r0`，并以 `r0=6 / r0=25` 合成场景保住「几何下限胜出→扩圈不可见」与「rmax 截断扩圈」两分支覆盖。）

## 战斗道具与限时加成

- 仅指定账号取得元宝钱包后显示同屏道具栏。无库存、无适用目标或已生效时不可使用；交易期间暂停战斗并锁定输入，服务端成功扣除后才生效。
- 回血（`peach`）为每位受伤的存活队员恢复最大生命的 50%，不超上限。复活（`revive`）按队伍顺序满血复活一名阵亡者，每关一次。强攻（`attack`）全队攻击 ×1.3，减伤（`guard`）全队受伤 ×0.7，含持续伤害。两者可同时使用，同类不叠加，不改变永久属性和战力。
- 本关三段共享效果和复活次数。使用成功即更新段首断点中的生命和 `run.point.items`，不提前保存本段击杀经验。旧档无标记按未使用处理；仅指定账号恢复标记，重新开关（含自动重刷）时重置。
- 双倍经验按击杀和结算时分别判断，双倍银两按通关时判断。包括主线首通、重复刷关及副本通关和扫荡的基础奖励；不影响装备折银、失败返还、商城、签到等其他来源。

## 等级与经验

- 全队共享等级，上限 120：`need(L) = round(50 + 15k + 0.35k²)`（`k = L-1`），每级 `+0.4%` 属性，每 25 级突破（Lv26/51/76/101）再 `+8%`，满级 `×1.796`。
- 主线首通经验 `140 + 28×关等`（重复 `×0.6`），通关银两 `200 + 100×关等`（`XY.BALANCE.econ.clearBase/clearLv`）。
- `heroStats()` 将等级乘到 hp/atk/def/mdef，装备属性累加后参与换算；`addExp()`  支持跨级连升，满级丢溢出。
- **击杀小怪经验**：战斗中每次击杀即时入账（`XY.LEVEL.killExp`）——普通及特殊小怪（甲/抗/刺/远/飞/疗/召/咒/破）+1，精英 +3，妖王 +5；妖王幻影、镜像幻身与八十一难经卷不掉经验。HUD 日志只显示本场「伤 X · 杀 Y」（经验不在日志重复），头像等级 `.bt-lv` 与经验条实时刷新、结算页「等级」行汇总，升级后新等级在下一场按 `heroStats()` 生效。
- **失败回滚**：每段开头与段末打 `expBase` 快照；失败/撤退（含香火复活、免费/付费重试、副本重试）回滚本段未结算的击杀经验，已通过段的击杀经验保留，避免重复刷取；通关/副本通关不清零，继续叠加首通/重复通关与副本经验结算。

## 装备与强化

- **归属分库（v0.4.20）**：十槽分「专属七槽」与「公共三槽」。专属七槽：头 / 衣 / 鞋 / 武器 / 法宝 / 坐骑 / 宠物，固定归属对应英雄（`item.owner=hid`，武器使用各英雄本命武器 `XY.HERO_WEAPON`），存 `heroGear[hid].slots.<id>={lv,items[],equipped}`，只能本人穿戴；公共三槽：项链（`neck`）与左右双戒（`ring`/`ring2` 归一到 `ring` 组），进入全队共享首饰库 `S.sharedGear={neck:{items:[]},ring:{items:[]}}`，无 `owner`，强化等级 `item.lv` 随首饰走（初始 0，clamp 0..120），换人佩戴保留；每英雄 `heroGear[hid].worn={neck,ring,ring2}` 存所戴 uid，全局 uid 唯一且同一件公共首饰全队仅一人佩戴；预设为十槽 `{slot:uid}`。
- **公共首饰调配**：`setWear(heroId, slotId, uid)` 校验入队 / 归属组 / 同人双戒不可戴同件，自动清除他人对该 uid 的引用（调配转移），`null` 卸下；`autoWearShared(preferHero, item)` 在掉落时按 优先者→入队顺序 找空槽，满槽仅当新品阶更高时替换最弱一件；`autoBestAccessories(heroId)` 枚举未佩戴 + 本人佩戴的项链/双戒组合（>20000 取品阶前 20 + 当前，双戒 uid 不同），按 `XY.power` 严格提升选最优，支持一键最优。
- **旧档迁移**：`migrateGear` 按 `hasHeroGear/hasShared/hasWorn` 分支：新格式清洗（冲突 uid 重编号、预设重映射、worn 过滤非法与跨组、clamp 强化等级、回填 `slotSet`）；旧每人独立档将各人共享首饰并入公共池（`item.lv` 沿用原槽位强化等级，空共享槽的 `lv>0` 按 `enhanceCostSum(lv)` 折银退回，原佩戴项回填 `worn`，预设按新 uid 重映射）；更早的共享旧档先转每人再入池，且二次加载幂等。
- **每人独立十槽**：每位英雄的专属七槽、3 个预设与专属强化等级彼此独立；存档为 `heroGear[hero] = {slots, worn, presets}` + `sharedGear`；新收徒入队且队长有装备进度、新人无进度时 `inheritGear` 克隆队长专属七槽（生成四件本命专属装备、复制强化等级）并从公共池未佩戴首饰按品阶取 1 项链 + 2 戒指自动佩戴，不复制预设；旧档已迁移的四人模型不覆盖；旧 `relic/mount/pet` 指针兼容解锁。
- **装备字段**：`uid/slot/q(0-5 品阶)/school(六流派)/affixes/set/name/from/slotSet`（公共首饰 `slot` 为 `neck`/`ring` 组）；`qualityFor(lv)` 决定品阶上限。
- **套装与属性**：`XY.SETS` 2/4/6 件加成，`setCounts(heroId)` / `heroGearStats(heroId)` / `heroStats(heroId)` 按角色汇总（专属槽取本人装备，公共槽取 `worn` 指向的首饰），`teamPower()` 累加每位出战英雄各自属性。
- **槽位套装**（v0.4.19，与旧 15 套并行）：`XY.SLOT_SETS` 衣装（body）/ 项链（neck）/ 戒指（ring）各 10 套，左右双戒共用戒指池；掉落 `makeGear` 末尾独立抽样 `slotSet`，不扰动原掉落随机序列，判重含 `slotSet`。品质定阶 `slotSetTier(q)`：凡/良/灵（q0-2）一阶、仙（q3-4）二阶、神（q5）三阶；对 body/neck/ring/ring2 穿戴装，按 `def.stats[i]` 满足 `min(3, tier + pair) >= i+1` 时叠加 `units[stat]·(i+1)·slotSetScale`（热更参数 `slotSetScale=0.25` 可关；`slotSetPair=1` 双戒同套共鸣 +1 阶，仅作用于双戒且封顶三阶）。旧档缺 / 非法 `slotSet` 由不含 uid 的 FNV-1a hash 幂等回填，四英雄属性一致。装备页新增「套装 · 图录」页展示 30 套分组与已得统计，与 `setCounts` 2/4/6 件加成并行结算。
- **强化**：`enhance(slotId, charmTier, defer, heroId)` 专属槽强化跟角色槽位、公共槽强化的是佩戴中的首饰（强化等级随首饰走）；未佩戴公共首饰返回「未佩戴首饰，无法强化」且不扣费不写盘；`autoEnhance` / `autoEnhanceAll` 按当前角色十槽计算（空公共槽不参与消耗与预算，`perSlot` 返回 `before/after:null`）；成功率 `enhanceRate(lv, charmTier)` 99% → 约 1%，强化符 5/10/20/30/50% **乘法叠乘**成功率，失败不掉级；银两消耗 `costBase + costLv·lv + costQuad·lv²`。
- **一键强化**：按当前角色十槽计算；单槽最多 200 次预算；十槽两阶段（先对齐低槽到最高，再各强一次）。
- **掉落与奖励**：`makeGear` 按 `DROP_SLOTS` 权重（头/衣/鞋/武器各 1、项链 0.7、戒指 0.8）抽样；专属件 `owner=hid`、武器名取本命武器、30% 概率带关卡主题，公共件名为 `XY.ITEM_NAMES` 组名；`drop(stageLv)` 为每位已入队英雄各掉一件：专属同槽按 school/set/品阶/`slotSet` 判重折银，公共按同组判重折银（`QUALITY[q].silver`），否则入池并由 `autoWearShared` 自动佩戴更适者；`grants` 标 `shared:true` 与 `wearHero/wearSlot`，`reward()` 行前缀专属用英雄名、公共用「公共项链 / 公共戒指」，折银追加「折银 +N」、已自动佩戴追加「· X已戴」。
- **异宝与战斗**：`heroGearSkills(heroId)` 读取该英雄自己穿戴的专属法宝/坐骑/宠物 `skill` 映射 `XY.RELICS/MOUNTS/PETS` 作为战斗第 2/3/4 格技能；异宝首通 `unlockFor` 为四位英雄各自添加并自动穿戴。
- **装备页交互**：十槽徽标区分专属（英雄姓）与公共（「共」），`data-lib=hero/shared`；角色栏「公共首饰 N 件 ›」进入「首饰 · 公共库」页，可按行佩戴/卸下/调配（未入队禁用并提示）及一键最优；比较页公共槽标注「另一手已戴」禁用并展示「首饰强化」对比行，不显示角色强化行。

## 寻宝（抽卡）

- 概率：凡 50% / 良 32% / 灵 14% / 仙 3.5% / 神 0.5%。
- 价格：单抽 1 寻宝令或 1500 银两；十连 9 折（9 令 / 13500 两）。
- 保底：60 抽必神并清零；十连无灵品以上则末抽强制灵品；新手前 10 抽内第 10 抽保底灵品。
- 重复仙/神转灵蕴 60 / 150；记录保留 50 条；灵蕴兑换默认 300/件；功德商店 5 项（寻宝令每周限 3）。
- 流程先扣费后发奖，末尾统一保存一次。

## 时装

4 套默认外观 + 8 套仙/神品时装 + 坐骑/宠物皮肤，纯外观零战力；`wardrobe.owned/equipped/trial`，抽到体验外观可用 1 小时。

## 日常副本（历练）

- **单副本「说书人 · 历练」**（`id:'daily'`，旧 `garden`/`forge` 仅作同一引用兼容）：12 档挑战，第 N 档（N=1..12）门槛 `s.level >= Lv.10N`（Lv.10…120，每十级一档）；总入口 `lockedBy = !(已渡第 9 难 || 已渡第 27 难)`（`unlock:9` / `unlockAlt:27`）。战斗锚点 `dps=round(baseDps(lv)×scale)`、`damage=round(baseDamage(lv)×scale×10)/10`、`bossHpFactor=60`；波次名 `卷中妖 / 书中妖 / 护卷妖`，属性 `木火土金水` 按档轮换；`counts=[12,12,8]`，背景按段 `[2,5,2]`。
- **同页 3 段分段**：`seg = floor(i/4)`——第 1 段 第1至4档 / 第 2 段 第5至8档 / 第 3 段 第9至12档；默认段 `defaultSeg(s)` = 当前等级可达最高档所在段（低于 Lv.10 回退第 1 段）。
- **次数共享**：`meta.dungeon.left` 为单一数字，12 档共享；每日 `base = dailyRuns(s,now)` = 2（月卡生效 3），东八区 05:00 日切：首次 `left = base`，否则 `left = min(base×2, left + base)`（可累积至 2×base = 4 / 6）；失败不扣次；`canEnter` / `canSweep` 均按「总入口 → 档位等级 → 次数」校验。
- **奖励**：每档资源行顺序固定「银两 → 强化符（随机 5/10/20% ×数量）→ 功德 → 经验」（`grantReward`），装备行由 `grantGear` 单独产出（`finish`/`sweep` 返回的 `rewards` 两者都含；装备行格式与主线一致：`<英雄名|公共项链|公共戒指> · <品阶> · …`，判重由 `State.drop` 折银）。
- **掉装规则**：首通必掉 1 批（`first=true`）；重复通关 / 扫荡按 `rng() < 0.5` 掉 1 批，第 12 档恒 100%（`idx===11`）；1 批 = `State.drop(tier.lv, true, { weights: tier.qWeights, rng })`（每位已入队英雄各 1 件，装备等级取档位 `tier.lv`）。
- **12 档数值与品质权重**（`qWeights` 顺序 `[凡, 良, 灵, 仙, 神, 圣]`，合计 100，档越高期望品质越高）：

| 档 | Lv | 银两 | 符 | 功德 | 经验 | qWeights |
|---|---|---|---|---|---|---|
| 第1档 | 10 | 4000 | 1 | 10 | 200 | 70/30/0/0/0/0 |
| 第2档 | 20 | 8000 | 1 | 20 | 400 | 55/35/10/0/0/0 |
| 第3档 | 30 | 15000 | 2 | 40 | 800 | 40/35/20/5/0/0 |
| 第4档 | 40 | 18000 | 3 | 80 | 900 | 25/35/25/15/0/0 |
| 第5档 | 50 | 22000 | 4 | 140 | 1200 | 15/30/30/20/5/0 |
| 第6档 | 60 | 27000 | 5 | 160 | 1400 | 10/25/30/25/10/0 |
| 第7档 | 70 | 33000 | 5 | 180 | 1600 | 5/20/30/30/15/0 |
| 第8档 | 80 | 40000 | 6 | 200 | 1800 | 0/15/30/30/20/5 |
| 第9档 | 90 | 48000 | 6 | 230 | 2000 | 0/10/25/35/25/5 |
| 第10档 | 100 | 57000 | 7 | 260 | 2250 | 0/5/20/35/30/10 |
| 第11档 | 110 | 68000 | 8 | 300 | 2500 | 0/0/15/35/35/15 |
| 第12档 | 120 | 80000 | 10 | 340 | 2800 | 0/0/10/30/35/25 |

- **扫荡**：需该档已首通（`canSweep` 校验总入口 + 等级门槛 + 次数 + `cleared['daily:i']`）；`finish` / `sweep` 末尾统一 `State.save()`。
- **旧档幂等迁移**（`migrateDungeon`，`tierV:2`，`ensure`/`tick` 开头调用；进行中副本由 `migrateRun(run)` 迁移）：旧 `cleared` 6 键 `garden:0/1/2 → daily:0/1/2`、`forge:0/1/2 → daily:2/3/4`（同键 OR），删旧键与非法键；旧 `left` 对象取 `max(garden, forge)` 合并为单一数字（不求和）；旧 `run` 的 `{kind:'dungeon', dungeon:'garden'|'forge', diff:0..2}` 幂等改写为 `{dungeon:'daily', diff:0..2 / 2..4}`（新档与越界原样返回）；二次调用结果深度相等。
- 客栈 NPC「说书人」入口 sub 为「十二档 · 每十级一档」。

## 客栈留存

- **时间键**：`dayKey = floor((now + 8h − 5h) / 1d)`（东八区 05:00 重置）；`weekKey = 'W' + floor((dayKey + 3) / 7)`。
- **签到**：7 日循环，`sign.last` 防重复。
- **活跃**：8 类行为各有 cap，30/60/100 分三档宝箱；周常 5 条任务（每完成 60 分）与 300 分宝箱。
- **离线收益**：基础 8h 上限（月卡/终身卡各 +4h，仅模型），每小时 `50 + 15×最高通关难` 银两，满 8h 赠香火 ×1，每日领一次。
- **图鉴**：81 妖王 + 见闻，里程碑 10/25/50/75/81 档奖励。
- **会员模型**：`monthlyUntil/lifetime/pass` 目前仅展示与上限预留。

## 检查点、续行与失败

- 每段开局写 `run.point` 并落盘；重进续战不重复发奖。
- 通关 `settle()` 双模式：主线模式（`run.mode` 缺省，主线首通/重游/营地进入）在下一难（`id+1`）可挑战且未到第 81 难时自动写档并进入下一难，直到失败（恢复页）或下一关不可挑战（缺钥匙/卷末试炼/上卷未渡）停结算页；第 81 难全通停「九九归真」结算；取经图选关/重玩（`run.mode='farm'`）通关后始终自动重打同一关（含第 81 难）刷经验，直到失败或手动撤退。停结算页清除行程，展示「回营地 / 自选关卡 / 查看装备」，主按钮「再次挑战」（farm 保留模式），无「下一难」行与「前往下一难」按钮。
- 取经图 `atlas()`：`canChallenge(id)` 允许可挑战关卡或已渡关卡；已渡关卡标「已渡 · 可重游」按钮为「重温此难」，缺钥匙也能进入战前查看；主线 run 校验与奖励发放同样改用 `canChallenge`。
- 失败进恢复页，可选香火复活本段（前五难首次免费，扣香火前先保存、失败回滚）或结算回营按 `BALANCE.econ.failBack` 返还银两。

## 存档

- 本地：账号隔离 key + `:bak` 滚动备份 + `:conflict` 双份备份；损坏回退备份；`xy_demo_v1` 单次迁移（`:owner` 防抢档）。
- 设置 `xy_settings_v1`（v3）：`{v:3,sound,music,vibrate,auto,formation,speed}`，`speed` 为战斗倍速档位 `2/4/6`（按钮循环 ×2→×4→×6→×2，默认 ×2）；旧档（无 `v`）若 `auto===false` 则一次性恢复 `auto=true` 并持久化，启动后提示「已恢复自动施法 · 可在「我的」切换」；v3 迁移时旧倍速 `1/2/3` 按 `1→2 / 2→4 / 3→6` 翻倍映射；「我的」页开关名为「技能与阵形」（整体切换自动/手动）；v0.4.31 起移除 `autoNext` 开关始终自动续关，旧档残留 `autoNext` 字段静默忽略（不迁移，下次保存自然去除）。
- 云端：15s 超时、401 自动 refresh 重试一次、`revision` 乐观锁、409 转 conflict、5s 节流推送、离线/5xx 30s 重试；战斗与有 `run` 时禁止 restore/切号。
