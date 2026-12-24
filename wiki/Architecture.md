# 架构总览

## 目录职责

| 路径 | 职责 |
|---|---|
| `strategy.md` | 唯一主文档：定位、玩法、数值与工程口径 |
| `xiyou-journey/` | 前期设计与 UI 提案（静态 HTML 原型、截图、部署计划） |
| `demo/` | H5 游戏源码（前端唯一真源，零构建原生 JS） |
| `app/` | Capacitor 6 Android 壳；`www/` 为生成物（gitignore），`android/` 大部分为生成物（见"已知问题"） |
| `server/` | FastAPI 后端：账号、云存档、排行榜、公告、数值热更 |
| `deploy/` | 服务器初始化、发布、APK 安装页、数据库备份、nginx/systemd 配置 |
| `dist/` | 本地构建产物：APK、发布包（gitignore） |
| `tools/` | 本地与 CI 回归：22 套 node 测试（含 `ring-test.js`、`glyph-test.js`、`brand-test.js` 等，统一入口 `tools/verify.sh` / `tools/verify/matrix.json`）、静态检查、headless 冒烟 |
| `docs/` | 合规与运营：隐私政策、上架清单、路线图、性能基线 |
| `wiki/` | 本 Wiki |

## 技术栈与运行形态

| 层 | 技术 |
|---|---|
| 前端 | 原生 JS（`window.XY` 命名空间）+ Canvas 2D / PIXI WebGL（可回退 2D）+ WebAudio 程序化音效 + 内联 SVG 头像 |
| Android | Capacitor 6 + Gradle（minSdk 22），通过 `XY.Native` 桥接返回键 / 前后台 / 常亮 |
| 后端 | FastAPI 0.115 + SQLAlchemy 2.0 + PyMySQL + Alembic 1.14 + PyJWT(HS256) + bcrypt |
| 数据库 | MySQL 8（`utf8mb4_unicode_ci`），4 张表 `users / saves / notices / scores` |
| 部署 | GitHub Actions 构建 → GitHub Release → 服务器 systemd timer 每分钟拉取 → `release.sh` + 健康检查回滚；Nginx 反代 + 静态直出 |

## 运行时拓扑

```
浏览器 / Capacitor WebView
   │  demo/index.html → XY.* 模块
   │  ├─ localStorage（xy_demo_v2:guest / :user:<name>，含 :bak、:conflict）
   │  └─ fetch https://makefuturable.xyz/xiyou/api/v1/*
   ▼
Nginx（makefuturable.xyz）
   ├─ /xiyou/       → /var/www/xiyou（静态）
   └─ /xiyou/api/   → 127.0.0.1:8010（Uvicorn 单 worker，systemd --user）
                         └─ MySQL 8（xiyou_app 账号，仅 DML）
```

## 关键设计决策

1. **前端零构建**：单 HTML 顺序加载 23 个业务脚本 + 2 个 vendor 脚本（共 25 个 `<script>`），统一挂 `window.XY`，便于 Web 与 WebView 同源复用；代价是全局状态耦合，依赖靠加载顺序保证。
2. **本地存档为权威，云端做同步与冲突备份**：`revision` 乐观锁 CAS（PUT 带 revision，409 返回当前档由前端让玩家选择），本地保留 `:bak` 滚动备份与 `:conflict` 双份备份。
3. **数值热更新**：后端 `static/manifest.json` + 白名单字段，前端 `balance.js` 缓存后下次启动生效。
4. **战斗检查点**：每段开局把 `{stageId, wave, team:{id:{hp, cd[3], uses}}, earned, formation, stats}` 写入 `s.run.point` 并落盘，重进从该段续战且不重复发奖；护法圈状态 `s.ring` 不入档，每段重建。
5. **发布采用 Pull 模式**：CI 只发 Release 产物，服务器主动拉取并自检，无需仓库 Secrets 与 SSH 入站。
6. **全界面文字图字化（方案 B）**：静态文字（B 类）以逐字 SVG 轮廓内联渲染——`demo/js/glyphs.js` 提供 `XY.Glyphs` 数据块 + `XY.Glyph` 运行时，字体 Noto Serif CJK SC Bold / SIL OFL 1.1，生成脚本 `tools/glyphs-build.py`，字符清单 `tools/glyphs-chars.txt` 991 字；DOM 为 `<span class="gx" role="img" aria-label="原文" data-text="原文"><svg class="gx-svg" aria-hidden="true" focusable="false"><path d="…"/></svg><span class="sr-only">原文</span></span>`；`?gx=0` / `localStorage.xy_glyph_off='1'` 时全局降级为纯文本。C 类动态数值、长文、公告、日志保留文本（容器 `[data-gx-keep]`）。取舍：离线零依赖、不依赖系统字体，体积 raw 569,742B / gzip 201,487B（zlib level 9）符合 80MB 级 APK 口径；代价是每字一个 SVG path 节点、原文仅存 `.sr-only`（e2e 统一用 `window.__xyE2EText` 读取原文，并以每步可见 CJK 扫描防回归）。

## 护法圈战斗子系统（v0.4.25 起；v0.4.29 圈碰圈碰撞圆统一；v0.4.31 视觉居中/随圈缩放/触圈叮噹声）

取消单体普攻与单体技能，护法圈圈伤为唯一伤害入口；硬墙、无耐久、不可打破。配置位于 `data.js` 的 `XY.BALANCE.ring`，**不热更**（不入 `balance.js` 白名单）；旧 `skills.js` 已删除，`XY.BALANCE.skills === undefined`。

### 配置与状态

- `XY.BALANCE.ring = { r0:18, rmax:27, aspect:1.78, pad:4, tick:.5, k:.77, solo:1.5, expandRate:.25, focus:1.3, burst:3, scroll:.8, prio:{spike:1,venom:2,sand:3,water:4,fire:5,thunder:6,light:7} }`（v0.4.31 缩圈：`r0 32→24 / rmax 45→36 / pad 8→4`；v0.4.37 突围缩圈：`r0 24→18 / rmax 36→27`，口径同 `wiki/Frontend.md`「基础半径为屏宽的 18%、扩圈上限 27%」，其余字段逐字未变）；怪物碰撞圆半径改由 `BATTLE_FOES[kind].r`（`XY.foeR(kind)`，normal 等 3.6 / elite 5.04 / boss 6.0）唯一提供，旧 `eR/bossER` 移除（v0.4.29）。
- `s.ring = { rAdd, rFrom, rT0, rDur, rUntil, form, formMult, formUntil, tickMul, tickUntil, edges:{slow,root,bleed}, guard, guardUntil, next, bursts }`：`begin()` 每段重建（`next = ring.tick`），不落盘；`s.ringC / s.ringR` 由 `ringGeom()` 每帧派生（圆心与半径，屏宽%）；`ringAddNow()` 按 `expandRate` smoothstep 返回当前有效扩圈量。
- `makeFoe` 增 `root:0, target:null, flankDone:false, hitAt:-9, touchSfx:false, touchSfxAt:-9, seq:++s.seq`（`flankDone` = 影袭绕后一次性锁存；`touchSfx/touchSfxAt` = 触圈叮噹声上升沿与单怪冷却，均不入存档，手搓怪缺字段也安全）；英雄 `begin()` 增 `seq:-4+i, target:null, hitAt:-9`。
- 恢复兼容：checkpoint 字段不变、旧档无需迁移；`normalizeCd`（`saved.length>=5` 取 `[saved[0], 0, saved[4]]`，否则取前 3 项，非法值归 0）与 `normalizeUses`（按三槽 id 白名单过滤，兼容旧数值）原样保留。

### battle.js 函数契约

- **几何**：`ringCfg()` 取 `XY.BALANCE.ring`；`ringAspect()` 优先 `s.aspect`，回退 `ring.aspect`；`ringCenter()` 返回存活英雄质心；`ringDist(u,c) = hypot(u.x-c.x, (u.y-c.y)*aspect)`；`ringRadius(c) = Math.max(far + B.pad, Math.min(B.rmax, B.r0 + ringAddNow()))`（`far = max ringDist(h, c)`；**rmax 只压 r0+扩圈**，几何下限 `far+pad` 恒生效 → `R ≥ far+pad`，不挤出英雄；v0.4.37 `home()` 按出战质心内收 0.5（battle.js:239，纵向再除 aspect）后四阵基准 R 均为 18（r0 胜出，far+pad 锋矢 9.00 / 雁行 12.51 / 龟甲 11.63 / 锥形 11.61））；`ringGeom()` 先清过期 `form/tickMul/rAdd(含 rFrom/rT0/rDur)/guard/edges` 再写 `s.ringC/s.ringR`；`foeR(kind)` 读 `XY.foeR`（回退常量）；`foeLim(e) = ringR + foeR(e.kind)`；`ringTouch(e)` 判定 `ringDist(e, ringC) <= foeLim(e) + 1e-6`。
- **形态/增益**：`ringSetForm(name,mult,dur)` 按 `prio`：高优先覆盖低并重置倍率/到期；同优先 `formMult=max`、`formUntil=max`；低忽略。`ringAddR(pct,dur)` 取 `from=ringAddNow()`、`target=max(有效 rAdd, r0*pct)`，写 `rFrom/rAdd/rT0/rDur(expandRate)/rUntil`；`ringAddTick(mul,dur)` 取 max 并延后；`ringEdge(kind,dur)`（slow/root/bleed）每项 `dur/until` 取 max；`ringGuard(kind,dur)`（仅 bell/sand，kind 覆盖、`guardUntil` 取 max）。
- **伤害**：`ringTick(mul, burst=false)` 为唯一入口——`ringGeom()` → 仅 `fake` 跳过 → `m = (mul ?? formMult) * (burst ? burst : 1) * (s.t<tickUntil ? tickMul : 1)` → 对触圈怪先挂 `edges`（`slow/root/bleed` 取 max），再对每名存活英雄 `spd = 1 + (haste>0?.4:0) + (pierce>0 && wukong?.5:0)`、`scale = tick * spd / h.stats.interval * k * (team.length===1?solo:1) * m * (e===focus?focus:1) * (e.kind==='scroll'?scroll:1)`，调 `strike(h,e,h.cfg.coef,h.cfg.magic,false,scale)`；`ringBurst(mul) = ringTick(mul,true)`（不吃 `formMult`）。
- **受击节流**：`markHit(u)` 仅当 `s.t - (u.hitAt ?? -9) >= .18` 时写 `hitAt = s.t`、`hitUntil = s.t + .18`；调用点 `hurt()`、`damageFoe()`、`advance()` 英雄 DoT。
- **`strike(h,e,coef,magic,area=false,scale=1)`**：原乘区不变（armor/克制/暴击/阵型/锥形悟空集火 ×1.5/`magicTaken|physical`/boost 1.3/shield .12|.24/copies .25/scroll 集火 ×1.5），末尾 `damageFoe(e, damage*scale)`，仇恨按 `(damage*scale)/e.max*18`。
- **`turn(h,dt)`**：仅递减 `h.cd`（3 槽）与 `h.lock`；自动托管（`s.auto && s.t>=1.2 && 未手动接管`）按 `order=[0,1,2]` 调 `cast(h,i)`；无普攻/连击/锥形瞬移/solo halo。
- **`cast(h,i)`**：校验冷却/次数/锁定/存活/有敌/`s.delay`；12 个在用 kind（heal/barrier/pudu/dash/rush/combo/water/thunder/bombard/taunt/circle/reflect）全部映射护法圈（表见 `wiki/Gameplay.md`）；`cast()` 共 40 个 `case`（`skill-test` 采集 `KINDS.size===40`），其余 28 kind（含 `revive`）保留休眠；无 `aegis/suppress/CAST_FX`，`splash()/halo()` 保留定义但不再调用。
- **`attack(dt)`**：先 `approach()`（boss 也走，被墙挡在圈边吃 tick）；boss / 环境仍保留重击链路，boss 保留既有普攻。
- **`approach(dt,party,foes)`**：`ringGeom()` → 逐怪选目标（评分含 `+(e.target===h?3:0)` 滞回并写回 `e.target`）、技能（healer 治疗/summoner 召唤）、`touch=ringTouch(e)`；**影袭绕后一次性锁存**：`if(e.kind==='assassin' && e.x<=unit.x) e.flankDone=true;`，`flank = e.kind==='assassin' && !e.flankDone && unit!==sand && e.x>unit.x`（goal `{x:26, y:e.y<50?22:80}`；置位后不复位，缩圈后不再活锁）；非触圈且 `root<=0` 且非 `scroll` 才移动；触圈非 boss/scroll 每 2.0s 隔圈攻 `hurt(unit, s.damage*cfg.atk*.06)`（hexer healCut 3s、breaker 清盾）→ 记录 `wasTouch`（与 `ringTouch` 同容差，R-3）→ 2 轮成对对称分离（环度量圆碰圆 `lim=foeR(p)+foeR(q)`、`k=(lim-d)*.5/d`，flying/scroll 跳过，重合按 `seq` 取角度最小步）→ `settle(e)`：clamp 候选 → 触圈/圈内按 `lim=R+foeR(kind)` 径向贴回 → 边界折回（墙优先、不二次 clamp），`scroll` 跳过；**触圈叮噹声（settle 之后）**：逐怪 `on = !fake && ringTouch(e)`，`!on → e.touchSfx=false`（离圈复位可再触），`on && !e.touchSfx` 为上升沿（置 `touchSfx=true`），且 `s.t - (e.touchSfxAt ?? -9) >= 0.4`（单怪 0.4 战斗秒冷却）才候选，同帧只取一只最优先（`boss(2) > elite(1) > 其他(0)`，`pri>sfxPri` 严格大于→与遍历顺序无关），取中后写 `touchSfxAt=s.t` 并 `sound('ringDing', v, {pitch})`（`boss {v:1.1,p:.74} / elite {v:1.0,p:.88} / 其他 {v:.85,p:1}`，`pitch = p×(1+((seq%5)-2)×0.012)`）；`scroll`/`fake`/未触圈不参与，`XY.Sound` 缺失或静音安全；`scroll` 全程跳过走位/分离/墙，仍吃圈伤。
- **`advance(dt)` 新帧序**：状态/effects 衰减 → `spawn()/mechanism()` → 阵形自动跟随 → 英雄归位 lerp（`formCd<=2.4` 清 `shift`）→ `ringGeom()` → 到期 `bursts`（`ringBurst(b.mul)` + 圆心 `jiuchi` 特效）→ `while(s.t>=s.ring.next){ ringTick(); s.ring.next += tick }` → `tally()`/阵形匹配 → 敌 `bleed/root/slow` → `turn()` → 英雄 DoT（`markHit`）→ 焦点清理 → `attack(dt)`。
- **`begin()`**：重建 `s.ring` 与英雄 `seq/target/hitAt`、末尾 `ringGeom()`；产出 checkpoint `{stageId, wave, team:{id:{hp, cd[3], uses}}, earned, formation, stats}`（`s.ring` 不入档）。

### field.js 契约

- `XY.Field.info()` 新字段（图集未就绪返回 `null`）：`mode / renderer / over / canvas / ring / view / foeRings / foeViews / order`（定义见 `wiki/Frontend.md`）；`ringLayer` 绘制护法圈地面层（含 tick 闪与扩圈残影封顶 `Rpx+max(6,.25Rpx)`）、`drawFoeArc` 绘制敌方碰撞圆血圈、`contactFx` 绘制接触反馈；`s.aspect = height/width` 每帧写入；`place/seq` 与 `Math.round(foot*100)` 量化分桶 + `seq` 升序（R-2）；`place()` 先算 `gx/gy/rpx/lw` 再算 `d0=size*factor`、`d=(!ally && u.kind!=='scroll') ? Math.min(d0, FOE_D_K*rpx) : d0`（`FOE_D_K=1.8`，随圈缩放）；`planVisuals(units,s)`（v0.4.31）**无径向外推**：`vx=p.gx`、`vy=p.gy-d*lift`，`r2d=max((K2D(rawKind)+0.15)*d, shadowR)`（`K2D` 表与 `K_UNKNOWN=0.71`），写 `p.vx/vy/vr/cx/cy/sx/sy` 并生成 `foeViews`（仅 `!p.ally && u.kind!=='scroll'`）；`pick` 为视觉中心 ∪ 旧命中区 ∪ 逻辑血圈中心三点并集；`lastViews` 暴露 `foeViews`；`stop()`/`mount()` 清理/初始化 `view/under/over` canvas、`lastOrder` 与 `lastViews`。
- 画布数：3D = 3（under + Three + over/view）、2D PIXI = 2（`renderer.view` + over 2D）、2D 回退 = 1。
- 约束：`field3d.js` v0.4.31 无外推：`RING_VIS/SAFE3D/SEQ_DIR/seqAngle` 已删除，`plan()` 首循环写 `p.ax=p.gx??p.cx、p.ay=p.foot??p.ay`，对非友军非 scroll 单位以 `A=(gx,foot)` 单次 `measure()` 写 `rec = {seq,kind,fake,x,y,r,minX,maxX,minY,maxY,corners}`（`x=m.mx / y=m.my / r=m.r`），无多轮迭代；`views()` 直接返回 `lastPlan`；`field.js` 无 `Math.random`、`new Path2D` 仅 2 处；图集 90 帧 / cols 10 / rows 9 / 1920×1728（含 `spike` 与刀族 4 帧 `bladeMoon`/`bladeFang`/`bladeCleaver`/`bladeArc`）；刀族走 `blitB` 同帧预算 `maxBlits=58`，武器图集 `blitW` 预算 `WMAX=26` 独立计。

### 热更与不改清单

- 热更：`XY.BALANCE.ring` 不入 `balance.js` 白名单（manifest 无法覆盖）；`XY.BALANCE.skills === undefined`。
- 不改：`state.js`（旧档无需迁移）、`server/`、热更白名单；`foeR` / `foeRings` / `ringTouch` / `ringTick` / `settle` / 走位与难度判定口径不变；`field3d.js` 保持脚点锚点 `p.ax/p.ay` + 同帧 `plan/views`（`Field.draw` 内 `plan` 早于 `draw`）。

### v0.4.31 护法圈视觉居中 / 随圈缩放 / 触圈叮噹声

- 公共口径：**彻底移除径向外推**（无 `RING_VIS/SAFE3D/SEQ_DIR/seqAngle/Rvis`）；视觉中心回到逻辑点，`foeR` 与碰撞圆、容量、走位均未改。
- 随圈缩放：`d = min(size×factor, FOE_D_K×rpx)`（`FOE_D_K=1.8`，`scroll`/友军豁免）；`rpx = XY.foeR(kind)*W/100` → normal/elite/boss 身高比自动约 1:1.4:1.67，圈小怪小；`r2d = max((K2D(rawKind)+0.15)*d, shadowR)` 因此 `r ≤ 1.62×rpx`。
- 2D：`planVisuals(units,s)` 视觉中心 `vx=p.gx`、`vy=p.gy−d*lift`（非飞行 `lift=±0.018` → `|vy−gy| ≤ 0.03d`；飞行 `lift∈[.11,.21]`），无 `seqAngle`/无随机；`foeViews` 仍为 `{seq,kind,fake,x,y,r}`，`!ally && kind!=='scroll'`（含 fake/bone/镜像）。
- 3D：`p.ax=p.gx, p.ay=p.foot` 脚点锚点；`boundsOf(kind)`（Map 缓存）+ `measure(kind,ax,ay,d)` 投影 8 角点得 AABB（`minX/maxX/minY/maxY/corners[16]`）、中心 `(mx,my)` 与 `r=max(cornerR,shadowR3)`；`plan(units,s)` 每怪单次 measure（不再 4 轮 push），`rec.x=m.mx / rec.y=m.my / rec.r=m.r`；`views()` 返回 `lastPlan`；`Field.draw` 同帧 `place → planVisuals → Field3D.plan → views → foeViews → Field3D.draw` 单向；`Field3D` 不引用 `XY.Field`；无 THREE stub 含 `plan:()=>false, views:()=>[]`。
- 留逻辑点口径：**血圈（`drawFoeArc`）/接触弧（`contactFx`）/`foeRings` 仍在逻辑点 `p.gx/p.gy/p.rpx`，视觉中心与之同位**（3D 因投影 AABB 中心 `m.mx/m.my` 与锚点有小量差，e2e 3D 侧只断同帧一致与四至/角点有限）；逻辑碰撞圆、圈伤、隔圈攻、走位判定、排序 `foot`/`order` 全部不变；`Field.pick` 命中并集（视觉中心 ∪ 旧命中区 ∪ 逻辑血圈中心）。
- 圈碰撞音：`audio.js` `play(name,v,o)` 向前兼容，新增 `ringDing`（6 层合成：1 hiss + 5 tone，主 tone 2100Hz/θ底 150Hz；`throttle('ringDing',80)`；pitch clamp `[0.5,2]` 非法/缺失回 1）；`battle.js` `sound(name,v,o)` 透传，`approach()` 见上。

### PM 裁决摘要（详见 `02-architecture.md` §10）

- **R-1**：`battle.css` 三处 5 列改 `repeat(3,…)` + `style.css` 删除 `.sk-book/.sk-fix/.sk-cell` 十式书死样式。
- **R-2**：`info().order` 按 `Math.round(foot*100)` 量化分桶，同桶 `seq` 升序；AC-1「相邻 |Δfoot|≤0.01 seq 升序」解释为同量化桶内 seq 升序。
- **R-3**：`approach()` 分离前记录 `wasTouch`（与 `ringTouch` 同容差、排除 scroll），分离后 `settle()` 统一 clamp 候选 → 径向投影贴回 `lim=R+foeR(kind)` → 边界折回（墙优先、不二次 clamp）；不新增持久字段、不改 `ringTick` 与测试阈值（v0.4.29 取代旧 `pinned`/`wall`）。

## 已知架构级问题（详见评审纪要）

- `app/android/` 半追踪：2 个定制文件入库而其余生成物忽略，干净克隆无法按文档重建 APK。
- 存档无顶层 schema 版本号，且 `Object.assign` 直接摄入外部 JSON，脏字段可致启动崩溃。
- 每个智能体只读评审，无任何 CI 覆盖真实 MySQL 方言与前端渲染层转义检查。
