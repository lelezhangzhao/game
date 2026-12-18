# 技能十式书（skill-book）· 3D 图标 / 技能效果 / 施法特效 设计

> 需求：「我要求每个技能图标也要有 3D 效果，你给我每个人先设计 10 个技能，图标跟技能效果跟施法特效。」
> 选型（已定）：图标走 **C+A 组合**（ImageGen 厚涂 3D 母版位图 + CSS 透视立体磁贴与扫光）；
> 施法特效 **先 A 后 B**（本期 2D 拼贴 `special`，0 新图集帧；WebGL 粒子版留下一层）；
> 数值 **默认等价**（`BALANCE.skills.mode='gear'`，未显式装配时与 v0.4.24 逐字节等价）。

## 1. 结构契约

### 1.1 十式构成

每人 10 式 = **2 固定 + 8 装配**：

| 索引 | 槽位 | 说明 |
|---|---|---|
| 0 | 本命 | 固定，不可卸；`XY.HEROES[id].skill === XY.SKILL_BOOK[id][0]`（同一对象引用） |
| 1–3 | 法宝 | 3 个候选，装配其中 ≤1 |
| 4–6 | 坐骑 | 3 个候选，装配其中 ≤1 |
| 7–8 | 灵宠 | 2 个候选，装配其中 ≤1 |
| 9 | 绝技 | 固定，不可卸；`XY.HEROES[id].ult === XY.SKILL_BOOK[id][9]`（`battle.js:510/516` 读 `h.cfg.ult.coef`，指针复用可免改） |

战斗端仍是 **5 槽**（本命 + 法宝 + 坐骑 + 灵宠 + 绝技），`battle.js:503` 的自动顺序
`h.id === 'tang' ? [3,0,1,2,4] : [0,1,2,3,4]` 不变 —— 十式书只扩充「可选池」，不改技能圈格数。

### 1.2 数据与解析

```js
XY.SKILL_BOOK = { tang: [/*10*/], wukong: [...], bajie: [...], sha: [...] };
XY.SkillBook = {
  of(heroId) -> Array(10),                 // 缺失返回 []
  slotOf(heroId, idx) -> '本命'|'法宝'|'坐骑'|'灵宠'|'绝技',
  candidates(heroId, kind) -> Array,       // 该装配类的候选（法宝3/坐骑3/灵宠2）
  unlocked(entry, s) -> boolean,           // 见 §7 解锁钩子
};
```

新增 `demo/js/skills.js`，**加载顺序必须 `data.js < skills.js < balance.js`**
（`balance.js` 末尾立即执行 `loadCache()`，插在它之后会读不到 `XY.SKILL_BOOK`）。

装配解析（`XY.State.heroSkills(heroId)`，按槽位逐格解析，默认基线 `cfg.support || heroGearSkills(heroId)`）：

1. `S.skillKit.pick[heroId][i]` 显式装配（须在十式书内且 `unlocked` 通过）→ 覆盖该槽
2. `mode === 'hero'` 且该槽无显式装配 → 取该组装中首个已解锁候选
3. 其余保持基线：唐僧 `XY.HEROES.tang.support`（固定三件）/ 异宝 `XY.State.heroGearSkills(heroId)`

写入接口 `XY.State.setSkillPick(heroId, idx, id|null)`：`idx` 限 0..2；`id` 非空时须在书内且已解锁，否则返回 `false` 不改动存档。

`XY.BALANCE.skills = { mode:'gear', ... }`：

- `mode==='gear'`（默认，随包下发）→ 第 1 优先级为空时完全走 2/3，即 **v0.4.24 行为**，
  `battle-test` / `auto-chain-test` / 按钮 e2e 零 diff；
- `mode==='hero'` → 第 4 优先级生效（十式成为主成长线），属后续平衡版本，本期只留开关不通电。

存档：新增 `S.skillKit = { v:1, pick:{ tang:[id|null,id|null,id|null], ... } }`（长度恒 3，对应法宝/坐骑/灵宠）。
`load()` 中 `normalizeKit()` 三段防御：非对象→重置、长度≠3→补齐、未知 id 或未解锁→置 null。
**旧档无 `skillKit` 时全为 null** → 行为与升级前一致。

### 1.3 `battle.js` 唯一改点

```js
// 现：const gear = XY.State.heroGearSkills ? XY.State.heroGearSkills(id) : [undefined,undefined,undefined];
// 改：const middle = XY.State.heroSkills ? XY.State.heroSkills(id) : (cfg.support || XY.State.heroGearSkills(id));
const skills = [cfg.skill, ...(middle || gear), cfg.ult];
```

`cast()` 的 40 个 `kind` 分支全部复用，仅新增 2 个 kind（§4）。

## 2. 数值口径

沿用 v0.4.24 战斗公式（`armorBase 400 / armorLv 30 / defBase 30 / defLv 11 / critDmgCap 110 / spdCap 100 / magicMix 0.32`），
技能强度用四维当量约束（`Q` 在 `tools/skill-test.js` 硬校验，其余为设计口径）：

| 维度 | 定义 | 带宽 |
|---|---|---|
| `Q` | 单槽 30 秒标准战斗战力当量 = `min(30/cd, uses) / uses × 单次当量 × (30/cd 归一)`，量纲为「占该角色 30 秒基础输出的百分比 ×100」 | **6 – 24** |
| `R` | 覆盖率 = `cd / 30`（受 `uses` 上限截断后） | ≤ 0.50 |
| `S` | 单次作用强度（群体技按 `1.6×` 折算，单体按 `1.0×`） | ≤ 0.45 |
| `G` | 全局成本（占用的公共冷却秒数） | ≤ 18s |

参数化：技能对象新增可选 `p`（量化到 2 位小数），`cast()` 里把硬编码常量改为
`skill.p && skill.p.heal || 0.25` 形式。`p` 缺失时**必须**回落到现有常量，保证 27 件异宝技零 diff。
实际硬门禁（`tools/skill-test.js`）：`Q ∈ [6,24]`、每人 `Q` 总和 ∈ `[150,200]`、`XY.SKILL_Q` 覆盖 40 个 id、
`cd ∈ [8,45]`、`uses ∈ [1,6]`；`R/S/G` 为设计期指导口径，未写进测试。

现有可复用 kind：`battle.js` 共 **42** 个 `case` 分支 = **40 旧 + 2 新**（`aegis` / `suppress`，见 §4）。
`skill-test.js` 从 `battle.js` 正则动态提取 `case 'xxx'` 并断言恰好 42 个且包含两个新 kind。

## 3. 四十式总表

> 槽位列：本=本命 / 宝=法宝 / 骑=坐骑 / 宠=灵宠 / 技=绝技。
> 「施法特效」列格式：`FX名 · 画面`。标 ★ 的是本期新增 `special`（共 4 个，见 §5）。

### 3.1 唐僧 · 佛门支援（10 式）

| 槽 | id / 名称 | kind | cd · 用 · Q | 技能效果 | 施法特效 |
|---|---|---|---|---|---|
| 本 | `ganlu` 甘露 | heal | 14 · 6 · 18 | 全队回复 18% 生命（现状不动） | `foHeal · 莲台水月，甘露自天而降成串落每人体头` |
| 宝 | `hushen` 护身 | barrier | 20 · 3 · 16 | 全队 12% 生命 + 8% 防御护盾，4 秒（现状不动） | `foGuard · 锦襕袈裟展开成金线法界罩` |
| 宝 | `jinzhong` 金钟罩 | **aegis** ★新 kind | 26 · 2 · 20 | 全队 16% 护盾 6 秒 + 全队减伤 `buff('guard',6)`（`p={duration:6,shield:.16}`） | `foAegis★ · 金色钟影自顶罩下全队，佛头与梵印随钟荡开` |
| 宝 | `jinggu` 紧箍咒 | **suppress** ★新 kind | 24 · 2 · 22 | 单体定身（`mark.slow` 2.5 秒）+ 全队破甲 `buff('pierce',6)`（`p={stun:2.5,pierce:6}`） | `foChant★ · 双法轮在目标头上反向收束，梵纹与「沙」印旋转` |
| 骑 | `longma` 白龙马 | charge | 18 · 2 · 15 | 全队攻速 +40% 6 秒（异宝原版 cd50 → 十式版收紧） | `foBoost · 白龙虚影横穿队伍脚下` |
| 骑 | `yunyu` 云舆鹤驭 | elixir | 22 · 2 · 14 | 全队回复 12% 并攻速 +25% 8 秒 | `foBoost · 云舆浮空，鹤羽飘落` |
| 骑 | `wufang` 五方揭谛 | ward | 30 · 2 · 21 | 全队减伤 40% 6 秒 | `foGuard · 五尊护法虚影分立五角，金刚杵拄地` |
| 宠 | `huanhun` 还魂 | revive | 45 · 1 · 24 | 复活 1 名倒下队友并回复 25%，10 秒内受疗减半（现状不动） | `foRevive · 莲花自尸身升起，魂魄归壳` |
| 宠 | `yinglong` 应龙翼护 | shelter | 20 · 3 · 17 | 群体恢复 15% 并减伤 4 秒 | `foHeal · 青龙双翼合拢罩住人群` |
| 技 | `pudu` 普度 | pudu | 22 · — · 24 | 全队 18% 回复 + 护盾 4 秒；单人出战化佛光普照（现状不动） | `foPudu · 千手佛轮展开，全屏金光` |

### 3.2 悟空 · 突进爆发（10 式）

| 槽 | id / 名称 | kind | cd · 用 · Q | 技能效果 | 施法特效 |
|---|---|---|---|---|---|
| 本 | `jindou` 筋斗云 | dash | 10 · — · 19 | 突进至目标身前，320% 物伤（现状不动） | `jindou · 云痕拉长成金线，落地尘环` |
| 宝 | `jingang` 金刚镯 | circle | 22 · 2 · 20 | 破敌方护盾，群体 220% 物伤 | `jinBao★ · 巨镯自空套落碾过妖群，盾片崩碎` |
| 宝 | `zijin` 紫金铃 | fire | 26 · 2 · 22 | 全体 300% 法伤并挂火 3 秒（三昧真火异化） | `fire · 三朵火云自铃口喷出卷过全场` |
| 宝 | `yinyang` 阴阳二气瓶 | void | 40 · 1 · 24 | 单体 800% 法伤，清除其增益并解除我方禁锢 | `foHit · 瓶口漩涡吸入身形，瓶身裂纹金光外泄` |
| 骑 | `chongxiao` 冲霄 | rush | 16 · 3 · 16 | 单体 380% 物伤并减速 5 秒 | `wukong_hit · 棒影三连，妖被顶退撞出残影` |
| 骑 | `fanyun` 翻云 | dive | 20 · 2 · 18 | 全体 230% 物伤（自空俯冲） | `jindou · 云端俯冲，翼状云浪压场` |
| 骑 | `zhantian` 战天斗地 | roar | 24 · 2 · 14 | 全队攻速 +35% 9 秒 | `foBoost · 金箍棒拄天，气浪环状炸开` |
| 宠 | `keshui` 瞌睡虫 | venom | 18 · 3 · 15 | 群体 180% 法伤并流血 10 秒 | `foHit · 绿雾缠体，目标眼阖` |
| 宠 | `huoyan` 火眼金睛 | smite | 28 · 2 · 23 | 天眼：单体 550% 法伤并破隐 | `wukong_combo · 双目金束成柱贯顶` |
| 技 | `dasheng` 分身连击 | combo | 16 · — · 24 | 连续三击，每击 200% 物伤（现状不动） | `wukong_combo · 三具分身错位齐棒，命中处白闪` |

### 3.3 八戒 · 水法范围（10 式）

| 槽 | id / 名称 | kind | cd · 用 · Q | 技能效果 | 施法特效 |
|---|---|---|---|---|---|
| 本 | `tianpeng` 天河水阵 | water | 9 · — · 18 | 半径 17 范围 260% 法伤并减速 40%（现状不动） | `tianhe · 天河倒灌成漩涡水幕` |
| 宝 | `renshen` 人参果 | mercy | 24 · 2 · 19 | 全队回复 25% 生命 | `foHeal · 果影落地化清气漫过全队` |
| 宝 | `bishui` 避水珠 | mirror | 26 · 2 · 17 | 清除浓雾，全队破甲 12 秒 | `foGuard · 珠光成水镜，雾被推开成环` |
| 宝 | `bingcan` 冰蚕宝袍 | sack | 22 · 2 · 18 | 群体减速 8 秒并解除我方禁锢 | `tianhe · 冰丝自袖口蔓延缠足` |
| 骑 | `zhuangtian` 撞天列宿 | rush | 15 · 3 · 16 | 单体 380% 物伤并减速 5 秒 | `staffHit · 钉耙横扫，星点迸散` |
| 骑 | `bailong` 白麟踏浪 | charge | 20 · 2 · 15 | 全队攻速 +40% 6 秒 | `foBoost · 麟兽踏水疾驰，浪花拖尾` |
| 骑 | `posha` 破沙先锋 | gold | 22 · 2 · 16 | 全队破甲并攻速 +20% 5 秒 | `sandBurst · 沙锥前冲炸开` |
| 宠 | `xingyu` 畜生道雷罚 | thunder | 24 · 2 · 21 | 全体 250% 法伤并减速 3 秒 | `foHit · 三道水雷自天砸落` |
| 宠 | `tunxiang` 吞象 | mend | 20 · 3 · 17 | 群体回复 20% 并破甲 6 秒 | `foHeal · 巨口虚影一吞，腹光转亮` |
| 技 | `jiuchi` 天蓬轰击 | bombard | 18 · — · 24 | 连续四次范围法伤，星盾目标翻倍（现状不动） | `jiuchi · 天蓬水符四连爆` |

### 3.4 沙僧 · 壁垒分摊（10 式）

| 槽 | id / 名称 | kind | cd · 用 · Q | 技能效果 | 施法特效 |
|---|---|---|---|---|---|
| 本 | `liusha` 流沙壁垒 | taunt | 9 · — · 17 | 嘲讽周围敌人，格挡 45% 伤害 4 秒（现状不动） | `sandBlock · 流沙旋起成壁` |
| 宝 | `niuzhu` 骷髅念珠 | ward | 28 · 2 · 20 | 全队减伤 40% 6 秒 | `foGuard · 九颗骷髅串成光环绕队` |
| 宝 | `liushax` 流沙旋涡 | sack | 20 · 3 · 18 | 群体减速 8 秒并解除我方禁锢 | `shaPillar★ · 地裂沙柱成群拔起，旋涡拖足` |
| 宝 | `heyue` 流沙河月 | moon | 26 · 2 · 19 | 全队回复 18% 并解除禁锢 | `foHeal · 月轮沉入水面，倒影升腾` |
| 骑 | `hengsao` 卷帘横扫 | circle | 22 · 2 · 20 | 破敌方护盾，群体 220% 物伤 | `staffHit · 宝杖横卷一层，帘影撕开` |
| 骑 | `haozhu` 卷帘号令 | roar | 24 · 2 · 14 | 全队攻速 +35% 9 秒 | `foBoost · 杖顿地，环状沙浪与号令纹` |
| 骑 | `jinxiu` 金甲绣衣 | earth | 26 · 2 · 21 | 全队减伤 10 秒并对单体追加 300% 法伤 | `mingBurst · 金甲片附体后炸出明王纹` |
| 宠 | `changming` 长明灯 | light | 30 · 2 · 22 | 群体 300% 法伤并回复全队 12% | `foHit · 灯焰拉成一线扫过妖群` |
| 宠 | `duantuo` 断流驮负 | shelter | 18 · 3 · 16 | 群体回复 15% 并减伤 4 秒 | `foGuard · 龟甲水纹罩地` |
| 技 | `juanlian` 不动明王 | reflect | 24 · — · 24 | 6 秒内分摊队友伤害并反伤（现状不动） | `reflectHit · 明王六臂展开成轮` |

### 3.5 校验小结（`tools/skill-test.js` 实际断言）

- 每人恒 10 式、`id` 全局唯一（共 40）、`kind` ∈ `battle.js` 实际 42 个 `case`（40 旧 + `aegis`/`suppress`）；
- `short` 出现时必须为单字；装配式（idx 1–8）必填 `short`、`uses`、`unlock`（唐僧 `hushen/longma/huanhun` 复用 `HEROES.tang.support` 无 `unlock`，恒解锁）；
- `Q ∈ [6,24]` 且每人 `Q` 总和落在 `[150, 200]`（唐僧 191 / 悟空 195 / 八戒 181 / 沙僧 191）；
- `cd ∈ [8,45]`、`uses ∈ [1,6]`（整数）；
- 本命式（idx 0）与绝技式（idx 9）必须与 `XY.HEROES[id].skill/.ult` **同一对象引用**；
- 装配候选（idx 1–8）必须恰好 `法宝3 / 坐骑3 / 灵宠2`。

## 4. 新增 kind 实现要点（仅 2 个）

```js
case 'aegis': {      // 金钟罩
  const dur = (skill.p && skill.p.duration) || 6;
  const share = (skill.p && skill.p.shield) || .16;
  allies().forEach(u => {
    const shield = Math.round(u.max*share);
    u.barrier = Math.max(u.barrier || 0, shield);
    u.barrierUntil = Math.max(u.barrierUntil || 0, s.t+dur);
    effect('guard', u, 9);
  });
  buff('guard', dur);   // 全队减伤，与 ward 同 buff
  break;
}
case 'suppress': {   // 紧箍咒
  const mark = target();
  if (mark) mark.slow = Math.max(mark.slow || 0, (skill.p && skill.p.stun) || 2.5);
  buff('pierce', (skill.p && skill.p.pierce) || 6);   // 全队破甲
  break;
}
```

- 复用了既有 `barrier/barrierUntil/guard/pierce/slow` 机制，**未引入 `stun` / `noHealUntil` 字段**，
  也不改 `advance()` / `approach()` / `mechanism()`，`effect-test` / `battle-test` 既有断言不受影响；
- 两个新 kind 仅经十式装配（`skills.js` 的 `jinzhong` / `jinggu`）可达，`gear` 档未显式装配时不可达 → 现网零风险。

## 5. 施法特效

本期 **新增 4 个 `special`**（`field.js` 的 `const special={}` 内，签名严格
`    name(e,t,size,x,y,r,left,q,a,color) {`），**0 新增图集帧**（不触 85 帧 / 10 列 / 1920×1728 断言）：

| 新增 FX | 用于 | 绘制要点 | 命中色 `colors={}` |
|---|---|---|---|
| `foAegis` | 金钟罩（aegis） | `bell` + `foHead` + `seal`（反向旋转）+ 6 枚环形 `spark` | `foAegis:0xd4a017` |
| `foChant` | 紧箍咒（suppress） | 双 `falun` 反向旋转收束（半径随 `q` 收紧）+ 6 枚 `spark` + `glyphSha` | `foChant:0xc0392b` |
| `jinBao` | 金刚镯（circle） | `seal` 尘环 + 双层 `jingu` 自空砸落 + 8 枚 `spark` 盾碎 | `jinBao:0xf2c14e` |
| `shaPillar` | 流沙旋涡（sack） | `seal` + 4 组 `sandDune` 沙柱自地拔起 + 柱顶 `sandSwirl` 旋涡 | `shaPillar:0xb08d57` |

硬约束：`field.js` 内禁 `Math.random`（确定性伪随机一律用已有的角度/索引推导）；
特效层禁 `new Path2D`（现仅 2 处，全在 `paint()`）；每 FX blit ≤20 次。

`battle.js` 侧新增单引号字面量表（仅登记 4 式；其余 36 式复用各自 `kind` 自带的既有 FX，不再额外注入），
保证 `effect-test` 的 `battleSrc.includes("'" + type + "'")` 断言通过：

```js
const CAST_FX = { jinzhong: 'foAegis', jinggu: 'foChant', jingang: 'jinBao', liushax: 'shaPillar' };
```

`cast()` 入口 2 行 hook（每式各只发一次特效，不影响伤害计算路径）：

```js
const castFx = CAST_FX[skill.id];
if (castFx) effect(castFx, target() || h, 12, .55, { kind: skill.kind });
```

不动 `effect(type,u,r,time=.45,extra)` 签名、不加顿帧/震屏（会污染 `Field.pick` 与 e2e 真时钟）。
`effect-test.js` 的 `SPECIAL` 数组 17 → **21**。

## 6. 3D 技能图标

### 6.1 资产路线（C）

ImageGen 出母版 → `tools/icons-build.py --skills` 抠图压缩 → 独立目录，**不复用**
`demo/assets/icons/`（该目录 50 枚 = 392,780 B，`icon-test.js:26` 断言 `< 384*1024`，只剩 436 B 余量）。

| 项 | 规格 |
|---|---|
| 母版 | 1024×1024 厚涂 3D（ImageGen 输出带环境光底），存 `app/assets/skills-src/`（不随包） |
| 产物 | `demo/assets/skills/<id>.webp`，40 枚，共 **107.1 KB**（单枚约 2.7 KB，128px WebP） |
| 参数 | `SKILL_SIZE=128, SKILL_Q=78`（`SKILL_PAD=6` 保留未用于裁切；`tile()` 居中裁 84% 去边缘水印） |
| 预算 | **≤200KB**，`skill-test.js` 硬门禁（单枚 500B..20KB 且 RIFF/WEBP 头校验） |

统一美术语言（写进每条 prompt）：
`game skill icon master, isolated on pure white background, no ground shadow, centered single object,
thick-paint stylized 3D render, western animation film still quality, warm rim light from upper-left,
gold-leaf highlights, subtle volumetric glow, high detail, crisp silhouette, no text, no watermark, no frame border`。
实际 ImageGen 未严格给纯白底，故构建管线不做白底抠图，改为 `tile()` 居中裁 84% 后直接缩放编码；
背景与立体基座全部由 CSS 层负责。
四人专属主色（体现在材质/辅光上）：唐僧 金褐 `#c9a227` / 悟空 朱金 `#e0651a` / 八戒 青碧 `#2f8fa8` / 沙僧 赭砂 `#a97142`。

已定稿的风格锚点母版（每角色 1 张，见 `app/assets/skills-src/`）：
唐僧 `jinzhong` 金钟罩 / 悟空 `jingang` 金刚镯 / 八戒 `renshen` 人参果 / 沙僧 `liushax` 流沙旋涡。

### 6.2 CSS 立体磁贴（A）

命名空间 `.sk3d`，**必须落 `demo/css/battle.css`**
（`bag-ui-test.js` 反向断言 `bag.css` 不得出现 `preserve-3d|translateZ|rotateX|rotateY|perspective(|--ry`）。
实际实现未用 `preserve-3d`，为单面透视倾斜 + 阴影侧壁 + 扫光：

```css
.sk3d{width:var(--sk,20px);height:var(--sk,20px);perspective:calc(var(--sk,20px)*2.6)}
.sk3d-wall{ /* radial 阴影侧壁：translateZ(-2px) scale(1.05) */ }
.sk3d-face{transform:rotateY(var(--ry,14deg)) rotateX(-4deg) translateZ(calc(var(--sk,20px)*.10));border-radius:26%}
.sk3d-gloss::after{animation:skSweep 7.5s linear infinite} /* 0%,62% 停留 → 扫过 */
.sk3d-fb{display:none} .sk3d-fb-on .sk3d-fb{display:grid} .sk3d-fb-on .sk3d-wall{display:none}
```

- 尺寸档：`.bt-dots .sk3d{--sk:15px;width:78%;height:78%}`、`.bt-skills .sk3d{--sk:20px}`；
- `@media (prefers-reduced-motion: reduce)` 关 `skSweep`（`animation:none;opacity:0`）并 `.sk3d-face{transform:none;transition:none}` 退化为纯位图；
- 图标未命中（老档 / 缺文件）回落 `XY.skillIcon(skill)` 的 24×24 扁平 SVG，
  `portraits.js` **一字不改**（`support-test.js` 断言返回 `/^<svg /`，未知 kind 返回 `<b>测</b>`）；
- 位图 `onerror` 时移除 `<img>` 并加 `.sk3d-fb-on` 显示首字兜底（`skill.short` 首字，缺 `short` 取 `name` 首字）。

### 6.3 渲染接线

```js
XY.SkillIcon.html(skill) ->
  '<span class="sk3d"><span class="sk3d-wall"></span><img class="sk3d-face" src="assets/skills/<id>.webp" onerror="..."><b class="sk3d-fb">字</b><span class="sk3d-gloss"></span></span>'
```

- `XY.SkillIcon.IDS` 为书内 40 个 id；`BY_KIND` 覆盖 `battle.js` 全部 **42** 个 kind（27 件异宝技的 `skill.id` 不在书内，按 `BY_KIND[skill.kind]` 归类到书内图标；未知 kind 返回 `''` 回落扁平 SVG）；
- `battle.js` 的 `icon()` 改为优先 `XY.SkillIcon && XY.SkillIcon.html`，回落链不变；
  同时保留 `const SKILL_ICO = [` / `const FORM_ICO = {` / `uiIco('` /
  `const label = !skill ? '未得'` / `.btn-tx` 五个 `icon-test.js` 断言选择器与字面量；
- `battle.css` 里 `.bt-skills button.has-sk .btn-ico { display:none }`（不用 `:has`）。

## 7. 解锁钩子（8 个装配候选）

`Lv101 突破正常主线不可达`（三种子终局 Lv88，`need` 累计 L88 = 135,965 / L101 = 194,165），故不用突破等级做门槛：

| 候选位 | 钩子 | 语义 |
|---|---|---|
| 宝1 | `lv26` | `s.level >= 26` 首次突破 |
| 宝2 | `trial27` | `(s.maxStage||1) > 27` 渡第 27 难卷末试炼 |
| 宝3 | `clear18` | `Object.keys(s.cleared).length >= 18` 渡 18 难 |
| 骑1 | `arts3` | 四英雄 `heroGear` 的 relic/mount/pet 槽 `items` 总数 ≥ 3 |
| 骑2 | `lv51` | `s.level >= 51` 二次突破 |
| 骑3 | `look3` | `s.meta.wardrobe.owned.length >= 3` 得 3 套风华 |
| 宠1 | `clear30` | 渡 30 难（`cleared` 数 ≥ 30） |
| 宠2 | `lv76` | `s.level >= 76` 三次突破 |

本命/绝技无门槛（`unlocked` 恒真）。唐僧 idx1/4/7（`hushen` / `longma` / `huanhun`）直接复用
`HEROES.tang.support` 对象，**无 `unlock` 字段 → 恒解锁**（新号即有 3 格已装高亮、5 格锁定）；
悟空/八戒/沙僧 8 格装配全部带 `unlock`。`gear` 档下解锁状态只影响「技能 · 十式」页展示，不改战斗。

## 8. UI 接入

- `ui.js` 营地 `team(id)` 底部新增入口 `btn('kit','十式',false,false,'ult','技能 · 十式')`（`BTN_ICON` 补 `kit:'ult'`，
  未加迷你 `sk-board`），actions 加 `kit: () => skills(id)`；
- 新页 `skills(id)`：默认 `'story'` 页型 `page('技能 · 十式', body, btn('back','返回队伍'), actions, ()=>team(id))`，
  顶部复用 `team-view` + `crew(id)` 切角色（`do:hero:<hid>` 在十式页内原地切换），主体为 `.sk-book`：
  2 个固定 `.sk-fix`（本命/绝技）+ 3 组 `.sk-group`（法宝 3 / 坐骑 3 / 灵宠 2，共 8 个 `.sk-cell`），
  每格 3D 图标 + 名称 + 状态行（已装配 / `cd 秒 · Qxx` / `解锁文案解锁`），底部一行当前装配摘要；
- 解锁文案 `UNLOCK_TX`：`lv26→Lv.26`、`trial27→抵达第28难`、`clear18→渡18难`、`arts3→携3件异宝`、
  `lv51→Lv.51`、`look3→得3套风华`、`clear30→渡30难`、`lv76→Lv.76`；
- **按钮 key 必须压成单段**：`ui.js` 的 `page()` 走 `dataset.do.split(':')` 且只取 `parts[1]`，
  故用 `do:kitpick:<hero>.<idx>`（idx 1–8，点号分隔）而非多冒号；
- 锁定格用 `aria-disabled="true"` 而**不是** `disabled`：点击弹 toast `<名称> · <解锁文案>解锁` 且不写档
  （Playwright 把 `aria-disabled` 视为 disabled，e2e 用 `click_disabled(..., check_state=False)` 真点）；
  已装格重复点击 toast `<名称> 已装配` 幂等；
- `harness.py` 的 `flow_of` 为新 act 加分支（`kit` / `kitpick*` → `"skills"` 流），否则新按钮走不到 → 退出码 3。

e2e 新增 `tools/e2e/cases_skills.py` 两个用例：
`skill_book_locked`（`fresh` fixture：唐僧 3 格高亮 / 5 格锁定、切悟空 8 格锁定、锁定点击 toast + 不写档）
与 `skill_book_pick`（`skill_book` fixture：满解锁、四英雄 32 格逐一点击、装配写入并落盘、`heroSkills` 即时生效、指针复用）。
按钮覆盖增量：`do:kit`（每英雄队伍页 1 个）+ `do:kitpick:<hero>.<idx>`（32 个）；基线以全量 `button-e2e` 实跑结果为准。

## 9. 测试计划与落地

新增第 14 套回归 **`tools/skill-test.js`**（已入 CI `.github/workflows/deploy.yml` 与 `wiki/Testing.md`）：

1. 结构：`battle.js` 动态提取 42 个 kind 含 `aegis`/`suppress`；四英雄 10 式、40 唯一 id、本命/绝技同引用、
   槽位序列、候选 3/3/2、`short` 单字、`cd∈[8,45]`、`uses∈[1,6]`、装配式 `uses`+`unlock`（`hushen/longma/huanhun` 例外）、
   `Q∈[6,24]` 与每人总和 `∈[150,200]`、`XY.SKILL_Q` 40 键、`mode==='gear'`；
2. 存档与解析：fresh 三 null、`gear` 档等价 `heroGearSkills()`、装配解锁拒绝/成功、`hero` 模式首候选与显式装配优先、
   `save()` 写 `skillKit`、旧档缺省全 null、脏档收敛、`normalizeKit(null)` 结构；
3. 图标：40 枚 `.webp` 存在且为 RIFF/WEBP、单枚 500..20KB、总 ≤ 200KB、`IDS` 40、27 件异宝归类、
   全 42 kind `BY_KIND` 归类、`iconId()` 空/未知返回 `''`、`html()` 结构（`sk3d`/`wall`/`face`/`gloss`/`fb`/`onerror`）；
4. 样式与接线：`battle.css` 含 `.sk3d*`/`skSweep`/`border-radius:26%`/`rotateY(`/`perspective:`/`.bt-dots .sk3d`/`.bt-skills .sk3d`
   + reduced-motion 降级；`bag.css` 仍无 3D 属性；`style.css` 十式页样式；`ui.js` `skills(id)`/`kitpick:`/`btn('kit','十式'`；
   `index.html` 顺序；`field.js` 4 个新 `colors` + 四空格 `special` 签名 + `effect-test` 含 4 名；
   `battle.js` `CAST_FX` 精确字面量 / `case 'aegis'` / `case 'suppress'` / `XY.State.heroSkills` /
   `XY.SkillIcon && XY.SkillIcon.html` / `if (castFx) effect(castFx,`；`skills.js` 构造函数字面量。

改动既有测试：`effect-test.js`（SPECIAL 17→21 + 4 个新 `colors` 断言）、
`button-e2e` 新增 `cases_skills.py` 两用例与 `skill_book` fixture、`docs/button-e2e.md` 基线。

## 10. OPP 分层交付

| 层 | 内容 | 验收门 |
|---|---|---|
| **L1 数据** | `demo/js/skills.js`（40 式 + `SkillBook` + 40 个 Q）、`balance.js` 白名单、`state.js` `normalizeKit`/`heroSkills`/`setSkillPick` | 已完成：`skill-test` 第 1–2 项、`check-js.sh` OK |
| **L2 存档** | `S.skillKit` + `normalizeKit` + `heroSkills()` + `battle.js` 单点改线 | 已完成：`gear` 档 `battle-test`/`auto-chain` 零 diff |
| **L3 图标** | ImageGen 40 母版 → `icons-build.py --skills` → `XY.SkillIcon.html` + `.sk3d` CSS | 已完成：40 枚 107.1 KB ≤ 200KB、`icon-test` 通过 |
| **L4 特效** | 4 个新 `special` + `CAST_FX` + `cast()` hook | 已完成：图集仍 85 帧 / `Math.random` 计数 6 / `Path2D` 计数 2 |
| **L5 UI + e2e** | `skills(id)` 页、`do:kit`/`do:kitpick`、`harness.flow_of`、`skill_book_locked`/`skill_book_pick` | 已完成（全量 button-e2e 100% 覆盖、退出码 0） |
| **L6 热更** | `server/app/static/config/balance.json` 加 `skills` 键、`manifest` version 3→4 | 未开工（待授权） |
| **L7 发布** | v0.4.25 五处版本、APK 构建（门禁 e2e）、`/xiyou-dl/`、CI/腾讯云、真机、deploy-plan § + strategy | 未开工（待授权） |

## 11. 硬约束备忘（实现期不得触碰）

- `tools/icon-test.js`：`demo/assets/icons/` 总字节 < `384*1024`（现余 436 B）；battle.css 7 选择器、
  battle.js `const SKILL_ICO = [` / `const FORM_ICO = {` / `uiIco('` / `const label = !skill ? '未得'` / `.btn-tx`。
- `tools/effect-test.js`：`field.js` 零 `Math.random`、`battle.js` `Math.random` 恒 6、`field.js` `new Path2D` 恒 2、
  图集 85 帧 / 10 列 9 行 / 1920×1728、`special` 函数签名四空格缩进、`battleSrc` 含带引号 FX 名。
- `tools/bag-ui-test.js`：`bag.css` 禁 `preserve-3d|translateZ|rotateX|rotateY|perspective(|--ry`。
- `tools/support-test.js`：只加载 data/state/battle/portraits 四文件（`skills.js` 若需可见，
  必须保证 `XY.SKILL_BOOK` 缺失时四文件仍可独立跑通）。
- 运行时事实：异宝 `RELICS/MOUNTS/PETS` 各 9 件（共 27 件 / 27 kind），第 7 难后所有英雄中间槽全满；
  唐僧 `cfg.support` 是静态数组，会屏蔽 `heroGearSkills` —— 已实现：`heroSkills()` 中显式装配优先于 `cfg.support`。
