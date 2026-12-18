# 西游 · 八十一难 — 工作文档

> 这是唯一主文档（单文件）。详细设计在 HTML 方案里，本文只留四样东西：
> **你的原始设想 / 你已经拍板的结论 / 方案骨架 / 还需要你回答的问题**。

相关文件：

- 详细方案：`xiyou-journey/xiyou-journey.html`（8 章，含 81 关表、克制表、4 张图表）
- UI 提案：`xiyou-journey/ui-proposal.html`（宣纸墨戏五屏画板 + 组件状态规范）
- 部署方案：`xiyou-journey/deploy-plan.md`（腾讯云 tencent 服务器，前后端并部署，D 轮待拍板）
- 可玩性扩展方案：`xiyou-journey/playability-plan.md`（抽箱 / 副本 / 会员 / 时装 / 图鉴，Q1–Q4 已拍板全按建议，A 批已落地）
- 可玩原型：`demo/index.html`（H5，App 化的基础）
- 图表脚本：`xiyou-journey/assets/charts.js`
- 本地预览：仓库根跑 `python3 -m http.server 8788` → `/xiyou-journey/xiyou-journey.html`、`/demo/index.html`
- 旧的塔防方案（历史参考，不再更新）：`xiyou-tower-defense/`

---

## 一、原始设想（你的原话）

**整体方案**
想做一个西游题材的游戏，类似塔防，但不是布局等着怪物过来，而是有一个地图，师徒 4 人一起走这个地图，打怪升级。开始只有唐僧一个人，按着西游的剧本，慢慢地收服其他角色。设计成一个养成系统，节奏比较慢，但是很耐玩。也可以多人联网玩，比如对战，合作打 boss 等等。

**人物设计**
孙悟空武力输出；猪八戒法力输出；唐僧辅助，给队友加血加 buff；沙僧群体输出。

**关卡设计**
共设计 81 个关卡，每个关卡会爆一个装备。

**装备设计**
装备分为头、衣、鞋、武器、项链、戒指、法宝、坐骑、宠物。法宝是打败怪物有概率获得他的法宝；坐骑可以收服各种坐骑；宠物是挑战神仙，成功可以收服神仙作为宠物。法宝、坐骑、宠物都可以有自己的技能。

**怪物设计**
各个首领怪物需要有相生相克的关系。打败某个怪物可以拿到一件装备，每件装备都有自己的属性以及套装属性。还要有团队增益，比如打败铁扇公主后拿到芭蕉扇，芭蕉扇打红孩儿可以克制红孩儿的三昧真火。

**游戏画面**
游戏下面有 4 个头像，每个头像代表一个角色，头像周围有技能圈，每人只有一个原生技能，装备了坐骑、宠物后就有多个技能，最多 3 个技能。

---

## 二、已定口径（你说过的，直接生效，不再问）

| # | 主题 | 你的决定 | 对方案的影响 |
|---|---|---|---|
| 1 | 平台 | **先做成手机 APP 小游戏**：Android 优先、iOS 后补；网页只作开发预览，不再是交付形态（原“微信小游戏”由第 40 条推翻） | 竖屏单机 App；包体、支付、账号按应用商店规格设计，小游戏 4MB 限制解除 |
| 2 | 手感 | 战斗**尽量自动**，手动操作少，但要保留**策略性操作** | 自动走位/普攻；自动放技能圈、手动阵型、集火 |
| 3 | 时长 | **小关 5–8 分钟，大关 8–12 分钟** | 不追求碎片化，按"一段路"设计，可断点续战 |
| 4 | 商业化 | **纯内购，不做广告**；部分 BOSS 付费可打 | 删掉广告复活；付费点后置到强度向 |
| 5 | 体力 | **无体力制**，靠 BOSS 强度与玩法收费 | 用推荐战力做软墙，不做次数墙 |
| 6 | 抽卡 | 稀有宠物/装备/坐骑 **<10%**，增益 **<5%**，**人民币直购**，**重复转碎片** | 抽卡池不含克制法宝（见 32） |
| 7 | 美术 | **水墨国风** | 现有文档视觉体系即按此做 |
| 8 | 叙事 | **轻松吐槽向**（八戒当搞笑担当） | 文案口吻统一，不做严肃正剧 |
| 9 | 玩家身份 | 玩家就是**唐僧本人** | 开局一人上路，随剧情收徒 |
| 10 | 改编 | **允许改编**，可玩性优先 | 用「章节内自选场景顺序」化解（见 24、30） |
| 11 | 关卡对应 | 81 关**全部对应原著回目** | 不原创妖怪；与 10 的冲突用 24/30 化解 |
| 12 | 尺度 | 定位 **18+**，玩法向成人、**表现保守** | 内容不越应用商店审核线 |
| 13 | 强化 | **强化等级跟着角色与槽位走（每人独立一套装备，不再全队共享）**，上限 **120 级**；成功率 **99% → 1% 线性递减**；**失败不掉级**；**强化符乘法提高成功率** | 按「要每个人都有一套自己的装备」升级：十槽（左右双戒）/预设/强化/异宝技能按角色独立（旧共享档迁移复制 + 新入队继承），见 25、34、35 |
| 14 | 词条 | **保留随机词条** | 长线刷子来源，与"耐玩"目标一致 |
| 15 | 掉落 | **BOSS 只掉一件，随机掉**；可重复、**纯概率、无保底** | "一难一宝"从保证变成抽奖（见 21–23） |
| 16 | 八戒 | 八戒做**法攻**，且是**法术单体爆发** | 与沙僧的群攻分工重新定义（见 20） |
| 17 | 社交 | **需要公会**；**PVP 先不做** | PVP 降级，公会保留（见 33） |
| 18 | 技能格 | **扩到 4 格**：原生 / 法宝 / 坐骑 / 宠物 | HUD 按 4 格重画，右侧法宝按钮取消 |
| 19 | 技能格来源 | 原生 1 + 法宝 +1 + 宠物 +1（Q1 选 c） | 四个养成槽对应四个技能来源 |
| 20 | 八戒/沙僧 | 八戒 **法术单体爆发**；沙僧 **物理群攻收残血** | 两人不再重叠，2.1 / 2.3 已改 |
| 21 | 装备模型 | **没有装备等级**；改为一槽多套：前段掉**防装套**、后段掉**爆装套**，旧套保留可回穿 | 套装是横向流派，不是线性升级（见 S2/S3） |
| 22 | 掉落概率 | 可重复掉、**纯概率、不设保底、无目标场次** | 刷装变长线，靠"变钱"兜底 |
| 23 | 无用掉落 | 已拥有或低于当前档位的装备 **直接变成钱** | 分解规则改为自动折银（原返材料 70% 作废） |
| 24 | 章节结构 | 一章含**多个场景，玩家自选场景顺序** | 81 关从线性改为"章节 + 场景集合"（见 30） |
| 25 | 强化继承 | **不再需要继承**：等级跟角色槽位走，换装 / 换套不清零、不收手续费；旧档共享槽位迁移时复制为每人一份 | T2 选 a：多套的差异靠品阶 / 词条 / 套装效果支撑 |
| 26 | 命名 | 统一叫 **宠物**，"元神"全部替换 | HTML 已全局改 |
| 27 | 付费 BOSS | **门票式**，不挡主线，**1 元起** | 门票只卖增值内容（见 31） |
| 28 | PVP | **先不做** | 第 6 章降为"后续再说" |
| 29 | 尺度 | 玩法向成人、表现保守（采纳建议） | 内容不越审核线 |
| 30 | 章节自由度 | **只有"钥匙章"自由换序**，其余线性，卷末试炼固定最后 | 81 关表按"章 + 场景集合"重构 |
| 31 | 付费门票 | 门票**只卖增值 BOSS**（外观 / 稀有材料），**主线刷装永远免费** | 5.5 与第 6 章按此改 |
| 32 | 抽卡池 | **不含克制法宝**，只出坐骑 / 宠物 / 饰品 | 克制体系不被钱绕过 |
| 33 | 公会 | **公会保留**（组队、助战、公会妖王），PVP 仍不做 | 第 6 章恢复公会线 |
| 34 | 成功率曲线 | **+1 时 99%，+120 时 1%，中间线性递减**；**不累积保底进度** | T1 选 a：+120 照此执行，3–6 个月长线养成，强化符是主付费点 |
| 35 | 强化符 | **5%–50% 五档，乘法叠乘**（成功率 60% + 5% 符 = 63%）；**最低掉落来自妖王，也可抽卡**；**没有必成** | 符是第五条养成资源，见 5.1 与 T2 |
| 36 | 套装流派 | **不锁池，按概率权重**：6 类——防装 / 物攻 / 法攻 / 爆装 / 减伤 / 功能；前期防装高、后期爆装高 | 九卷九套降为"主题套"（本卷 30%），其余按流派掉，见下表 |
| 37 | 法宝掉落 | 法宝本体属于**机制掉落**（首通必得），**不占每关那件装备的名额** | 解决"只掉一件随机"与"首通 100%"的冲突 |
| 38 | 流派权重 | 1–3 卷 防装 40 / 物攻 20 / 减伤 20 / 法攻 10 / 爆装 5 / 功能 5；4–6 卷 20/20/20/20/10/10；7–9 卷 爆装 40 / 物攻 20 / 法攻 20 / 减伤 10 / 防装 5 / 功能 5 | 4.3 已按此表落地 |
| 39 | 技能圈自动 | **技能圈改由 AI 自动释放**（原生 / 法宝 / 坐骑 / 宠物），手动只留 **阵型** 与 **集火**；设置里可切回全手动 | 推翻此前“手动点 4 格”的交互；AI 优先级与阵型/集火细则见 U1–U3，demo 已改完（5bd2a65） |
| 40 | 形态 | **先做成手机 APP 小游戏**：单机、离线可玩、竖屏，装完即玩；组队 / 公会 / 周常妖王等联网内容后置到 v1.x | 用现有 H5 原型继续验证玩法，再打包成 App；不再规划微信小游戏包 |
| 41 | UI 基调 | **阵型按钮用圆形、只换色**（四阵型同一个形状）；**头像用圆形 + 人物头像**；UI 的 P0 改造**等 L1 HUD 线框定完一起动** | 印章只留给结果与编号，阵型钮与头像不走印章；ui-proposal.html 已按此定稿，P0 并入 L1 之后 |
| 42 | 部署 | **与 stock 同一台腾讯云**：前端 `/xiyou/` 子路径（复用现有证书）、后端 127.0.0.1:8010 + **MySQL 新建 xiyou 库**、**GitHub Actions 自动发布**；后端接口一次性做全（健康/公告/配置版本/账号/云存档/排行榜），不分批 | 独立 service / 库 / 配置，不碰 stock 运行单元；换机不丢档是 v1.x 首个联网能力 |

---

## 三、方案骨架（浓缩版，细节以 HTML 为准）

**一句话定位**：一条从长安到灵山的长路，师徒四人边走边打。不做布阵等怪，而是你去找怪。策略重心从"塔位"换成"编队 + 克制预判 + 阵型与集火时机"。

**核心循环**：推进一段路 → 三段遭遇（杂兵 / 精英 / 妖王）→ 掉落一件装备 → 换装强化 → 破战力门槛 → 下一难。团灭可复活或回营地，失败返还 60% 收益。

**队伍**：第 1 难只有唐僧；第 3 难收悟空（金，物理单体）；第 4 难收八戒（木，法术单体）；第 5 难收沙僧（土，物理群攻）；第 8 难收白龙马（坐骑槽）；第 9 难天庭试炼开宠物槽。与 81 关总表一致。

**战斗**：自动寻路、普攻、2 倍速、挂机、断点续战。**技能圈由 AI 自动放**（原生 / 法宝 / 坐骑 / 宠物，按优先级）；手动只剩两件事：**切阵型** + **选集火目标**。
伤害公式：`攻击 × 技能系数 × (1 - 防御/(防御 + 400 + 30×关卡等级)) × 克制 × 暴击 × (1 - 抗性)`。

**关卡**：81 难 = 9 卷 × 9 关（收徒 / 火云 / 黑水 / 女儿 / 盘丝 / 灭法 / 金平 / 灵山 / 归真）。每卷节奏：难 1–6 六部位、难 7 法宝、难 8 坐骑、难 9 卷末试炼。每关三段式，营地可换装存档。**只有需要"先拿钥匙"的章开放自由序**（如把翠云山排在火云洞前），其余线性，卷末试炼固定最后。

**十槽**：头 / 衣 / 鞋 / 武器 / 项链 / 左戒 / 右戒 + 法宝 / 坐骑 / 宠物（7 常装 + 3 异宝，装备页左 5 格：头/链/衣/左戒/鞋，右 5 格：武器/法宝/宠物/右戒/坐骑）。六品阶（凡良灵仙神 圣），词条 1–4 条，**强化等级绑在槽位上**（同槽共享，最高 120 级），每卷一套六件套（从 7 常装中计 2/4/6 件效果）。

**套装是横向流派**：一套等于一种打法，前段偏**防装**、后段偏**爆装**，中间还有**物攻 / 法攻 / 减伤**；掉率按"卷"加权（前期防装权重高、后期爆装权重高），**不锁池**。旧套保留可回穿，不是"新装备一定更强"的线性升级。

**两层克制**：
- 通用层：五行相克（金克木/木克土/土克水/水克火/火克金），克制 +30%、被克 −20%；相生给队友加成；上阵组合解锁"阵令"。
- 钥匙层：妖王带特性标签，必须用对应异宝破机制。例：铁扇公主掉芭蕉扇 → 红孩儿"三昧真火"必须用扇灭。共 15 组。

**养成**：四资源（银两强化 / 灵石洗词条 / 仙魄法宝进阶 / 香火宠物神格与复活），外加第五条**强化符**（5%–50% 五档，乘法叠乘，妖王掉 + 抽卡出）。耐玩来源：随机词条、图鉴、周常妖王、重走取经路（NG+ 十层）。

**多人**：合作 3–4 人打周常妖王，每人出一名角色 + 一件法宝 + 一个宠物，设"机制位"；**公会保留**（组队、助战、公会妖王）；**PVP 先不做**。技术路线 v1.0 先单机离线（不依赖服务器即可上架），组队与公会随服务器版本进 v1.x，v2.0 再谈实时。

**技术**：交付形态是**手机 App**。竖屏 750×1334（适配 19.5:9 安全区），Canvas 战斗层 + DOM UI 层，JSON 配置表驱动。现有 `demo/` 继续当玩法验证；App 化优先用 **H5 + Capacitor/Cordova 壳**打 Android 包（资源内置、离线可玩），H5 性能不够的部分再迁 Cocos Creator。

**几个反直觉决定（有异议直接说编号）**
1. 掉落纯概率、无保底，靠"无用装备直接变钱"兜底。风险是脸黑玩家卡进度，所以折银比例必须给得浓。
2. 强化跟槽位走，多套回穿才成立；代价是"每件独立强化"被推翻，换装不再有养成成本。
3. 首卷当收徒教学卷，每收一人解锁一条养成线，不写说明书。
4. 第 81 难做成"通天河老鼋湿经"的环境关，而不是又一个大 Boss。
5. 普攻与走位全自动，否则手机上四个人点不过来。

---

## 四、U 轮（已答 · 自动技能后的手动面）

你选了全 a：技能圈交给 AI，手动只留阵型与集火。

| # | 问题 | 你的决定 | demo 落地 |
|---|---|---|---|
| U1 | **技能 AI 的优先级** | **a 保命优先**：治疗在任一队友血量 <70% 时放；输出技见怪就放；法宝 / 坐骑 / 宠物压到妖王波再开；大招怒气满就放（唐僧免伤留到有人半血以下） | `battle.js` 的 `aiCast()`，战斗日志可逐条核对 |
| U2 | **阵型留几套** | **a 保留 4 套**：锋矢（默认）/ 雁行 / 龟甲 / 锥形；战中可切，**3 秒冷却** | 右下角阵型按钮，换位平滑过渡，带承伤/攻击修正 |
| U3 | **集火怎么点** | **a 点敌人锁定**，全队集火；再点同一敌人取消；目标死亡自动取消 | 画布点敌人，红圈 + 左上角“集火 · 名字”标签 |
| U4 | **demo 要不要现在一起改** | **a 这轮一起改** | 已改成“自动技能 + 阵型按钮 + 点敌集火”，headless 验收通过 |

说明：本轮 demo 只做了全自动模式，**“一键切全手动”开关**留到 L1 HUD 线框一起定。

<details><summary>已答记录（你原话，S/T/U/W 轮）</summary>

> S1：按比例递减，1 级 99%，120 级 1%；失败不会累积保底进度；强化符最低要 boss 掉落，也可以抽卡；强化符有 5~50% 强化率，5% 符就是在原本成功基础上再提高 5%（原本 60% → 60×1.05）；没有必成。
> S2：c，等级跟着槽位走。
> S3：按概率，前期防装概率高、后期爆装概率高，还有攻装、物攻，法攻，减伤套装等。
> T1：选 a（+120 照此执行，3–6 个月长线，符是主付费点）。
> T2：a，先跑一版再看。
> T3：按这两张表落地，主题套命名沿用原著。
> U1–U4：全选 a。技能圈 AI 自动放（保命优先），手动只留四阵型切换（3 秒冷却）与点敌集火锁定/取消；demo 这轮一起改。
> W1–W3：阵型按钮用圆形只换色；头像用圆形 + 人物头像；P0 现等 L1 HUD 线框定完一起改。

</details>

### W 轮（已答 · UI 基调）

你定了三件事，`ui-proposal.html` 已按此改完；demo 的 P0 改造排在 L1 之后。

| # | 问题 | 你的决定 | 落地 |
|---|---|---|---|
| W1 | 阵型按钮形态 | **圆形、只换色**（不换形状，不做四套图形） | 可切=朱砂实心圆；冷却=纸底朱边 + 环形读秒 |
| W2 | 头像 | **圆形 + 人物头像** | 美术到位前用人物剪影占位，不用单字；未收徒=虚线圆 + 灰度 |
| W3 | P0 时点 | **等 L1 HUD 线框定完一起改**，不单独立项 | P0 并入 L1 交付，HUD 线框定稿后再动 demo |

### V 轮（已答 · 转手机 App）

你说“先做成一个手机 APP 小游戏”（口径 40），4 问已按建议定稿并一次落地：Android 首发（a）、H5 + Capacitor 壳（a）、全免费先跑留存（a）、纯代码绘制 <5MB（c）。`app/` Capacitor 6 骨架（appId `xyz.makefuturable.xiyou`，`npm run sync:android` 同步 demo → www），Gradle 已产出 debug APK（3.9MB，`dist/xiyou-debug.apk`，不入库）；App 壳内 `apiBase()` 自动指向公网 `/xiyou/api/v1`，离线退化为单机。

| # | 问题 | 选项 | 我的建议 |
|---|---|---|---|
| V1 | **首发平台** | a 只做 Android（APK 侧载 / 安卓商店）；b Android + iOS 同步；c 先出 PC 网页版验证 | **a**：安卓打包最快、无 30% 商店抽成；iOS 等玩法验证过再上 |
| V2 | **技术路线** | a 现有 H5 + Capacitor 壳打包（复用 demo）；b Cocos Creator 重写；c Unity 重写 | **a**：2D 竖屏自动战斗 H5 足够；真卡顿了再迁 Cocos |
| V3 | **付费通道** | a 先全免费，内购后置；b 首发就接商店内购（Google Play / App Store，抽成 30%）；c 安卓走第三方支付 / 激活码 | **a**：先把留存与时长跑出来，内购等 L4 经济层定完再接 |
| V4 | **包体与美术** | a 保持纯代码绘制（<5MB）；b 加立绘、音效、过场（30–80MB）；c 只加音效（<10MB） | **c**：先有声音；立绘等美术资源到位再加 |

**下一层**：L1 战斗层（四人完整技能表 + 4 格技能圈 HUD 线框 + 一场妖王战逐秒时序）的正式交付；HUD 线框按“技能自动 + 阵型/集火”画，W 轮定稿的圆形阵型钮与圆形头像的 P0 部分已提前落地。V 轮已答，L6 的 App 打包骨架已就绪（上架清单待补）。

### X 轮（已答 · 前后端部署）

| # | 问题 | 你的决定 | 落地 |
|---|---|---|---|
| D1 | 公网入口 | **a `/xiyou/` 子路径** | nginx 独立 location 文件挂进 makefuturable.xyz 443，证书零新增 |
| D2 | 后端范围 | **全部内容，不分批次** | 一次交付 health / 公告 / 配置版本 / 账号 / 云存档 / 排行榜 |
| D3 | 数据库 | **MySQL 新建 xiyou 库** | 复用现有实例，xiyou_app（DML）/ xiyou_migrator（迁移）账号分离 |
| D4 | 发布方式 | **b GitHub Actions 自动发** | master push 自动打包 → scp → 服务器 release.sh；失败自动回滚 |

---

## 五、执行方式：写一层，对一层（OPP）

**四条规矩**
1. 一次只交付一层，每层都是能独立判断对错的完整小块，不交半成品。
2. 你确认通过前不进下一层，不并行铺开。
3. 每层只问你 3–5 个问题，其余细节我自己定。
4. 判断不对只回炉那一层，旧版另起 v2 便于对比。

| 层 | 交付物 | 你要回答 | 通过标志 |
|---|---|---|---|
| L0 定位 | 一句话定位、核心循环、身份、四条主线 | 已答（42 条） | 能一句话向别人描述"这是个什么游戏" |
| L1 战斗 | 四人完整技能表、**4 格技能圈 HUD 线框**（含 UI P0：圆形阵型钮 / 圆形人物头像）、伤害公式、五行规则、一场妖王战逐秒时序 | 无（已解锁） | 纸上能演一遍且觉得有意思 |
| L2 关卡 | 章 + 场景集合结构、钥匙章自由序、妖王三阶段、难度曲线 | 无（已解锁） | 随便抽 3 关都想打 |
| L3 装备 | 十槽规则（左右双戒）、**每人独立十槽与强化 + 99%→1% 成功率 + 强化符**、套装流派、9 法宝 / 9 坐骑 / 9 宠物 | 已答（T1 a / T2 a / T3） | 你能说"下一件想要什么、为什么" |
| L4 经济 | 四资源产出消耗、战力曲线、NG+、日常周常、**付费门票（增值向）** | 无（已解锁） | 能算出"玩 30 天到什么程度" |
| L5 多人 | 组队规则、分工、公会、同步方案（PVP 暂不做） | 无 | 能想象跟 3 个朋友开一局 |
| L6 工程 | 配置表、模块图、原型范围、**App 打包与上架清单**、里程碑 | 无 | 能打出一个可安装的 APK |

**当前状态**：L0 完成（42 条口径，含“先做手机 App 小游戏”、UI 基调与部署形态）+ U / W / V / D 轮已答；L1 / L2 / L3 已解锁。demo 已按“自动技能 + 阵型/集火”重做并通过 headless 验收；已接云端面板（账号 / 云存档 / 战力榜 / 公告，`demo/js/cloud.js`）；**UI P0 已全量落地**（双线框 + 四角回纹、卷轴血条 + 金怒气、技能环三态、阵型朱砂钮 + 环形读秒、集火双圈 + 「集」字签、出发/结算双线卡、未收徒虚线卡；原生 confirm 已换自绘确认层）；**数值热更已上线**（`server/app/static/config/balance.json` + `GET /api/v1/config/file/{name}` 白名单 + `demo/js/balance.js`：启动读缓存立即生效、manifest 升版后拉新、下次进入生效）；**前后端已上线**（`xiyou-journey/deploy-plan.md`）：Web `https://makefuturable.xyz/xiyou/`、API `/xiyou/api/v1/*`（FastAPI 全部接口 + MySQL `xiyou` 库，8010 只绑本机）；GitHub Actions 自动发布就绪（push 即发，待仓库配 secrets）；**App 壳已就绪**（`app/` Capacitor 6，debug APK 3.9MB）。**战斗表现已升级**（`demo/js/battle.js` 程序化立绘 + VFX：师徒四人各有武器/冠帽/五行徽记，小妖/妖王有角/獠牙/王冠/金环，普攻刀光与击打粒子，技能施法汉字（露/斗/咒/沙）+ 光环，光束（筋斗突袭）、疾风尾线（白龙马）、乾坤圈、大招全屏朱闪与巨字，受击红闪/震屏/死亡墨散）。**战场场景已美术化**（每难一张水墨场景：天空渐变 + 双层山峦 + 地标剪影（双叉岭松林/两界山裂峰/五行山佛手/高老庄屋塔/流沙河沙丘/黄风岭风涡/白虎岭白骨丘/蛇盘山蛇绕孤峰/波月洞冷月洞窟）+ 土道踏脚石 + 草丛碎石 + 动态氛围（流云飞鸟、落叶/飞沙/波光/灯笼/霜尘/雾带）+ 静态层离屏缓存，按 `stage.id` 自动切换）。验收：本地 P0 回归 + 战斗特效 8 项 + 九难场景截图，0 console 错误。**2.5D 战场已改造**（98c0790 拆分 `demo/js/{battle,scene,sprites,depth}.js` 并立深度契约 `depth.js`；0e82573 落地：三车道纵深（签袋洗牌 3 远/3 中/2 近，妖王恒中路）、单位按脚点 y 统一深度排序、立绘按纵深缩放 0.76+0.30n 且名条/血条/环出栈保可读、透视场景（消失点 195,186 + 中央漏斗纸光带 + 9 条收敛射线 + 地标剪影压地平 186 + 飞沙按透视落地）、全特效链（刀光/光束/浮字/粒子/落影）按实体深度缩放；验收：fx 8 项 + P0 回归 + 九关截图 PASS，0 console 错误；Web 已发布，APK v0.1.3（versionCode 4）已上真机。**App 基础能力已补齐**（v0.1.4：屏幕常亮（原生 KEEP_SCREEN_ON + 浏览器 Wake Lock 双通道）、返回键分层处理（关弹层→退出战斗确认→双击退出）、面板即暂停（开行囊/关卡/云端自动停帧，关面板恢复）、切后台自动暂停+落盘、回前台暂停遮罩（继续/撤退）、存档备份与写入失败可见、全局错误兜底（onerror+帧循环 try/catch 不再静默锁死）、竖屏锁定 portrait、触摸治理（禁选中/高亮/回弹）+ 安全区。验收：14 项真机桥测试 + P0 回归全 PASS，0 console 错误；真机窗口 flags 确认 KEEP_SCREEN_ON。已知遗留：震动逻辑需原生插件；音频系统已实现（demo/js/audio.js 程序化 WebAudio，支持 ?sound=0 与设置面板开关）、设置面板已完成（音效/震动开关、诊断复制、反馈入口）。**3D 行军大改已上线**（v0.1.5，b59a582）：战场从"原地刷怪"改为**世界滚动卷轴**——世界宽 1480px，师徒四人沿路**自动行军**（步态相位由实际位移推进、倾向摆动、行军尘土），相机一阶平滑跟随，背景四层视差滚动（天空 0.22 / 地标 1:1 / 地面散布+射线 / 前景墨团树石 1.15）；沿途三处**遭遇战**（buildRoute：山道伏兵→巡山小队→妖王殿前）——怪分 aggro 主动冲锋 / stand 站桩被动（打响 3 秒后起身）/ ambush 埋伏（延迟从队伍身后杀出）；遭遇战提前 220px 激活、敌人从屏幕右外迎面冲入，战斗态相机冻结保持逐像素不变式（悟空恒屏幕 x=168，BATTLE_OFF=旧坐标-168）；屏幕外敌人不挨打（onScreen 判定）；清场按组 id 统计防软锁；每关沿途墨团树/立石/芦苇/枯枝随关卡切换 + 官道砂土带 + 散布密度/对比增强。验收：v3 行军 8 项 + 全流程通关 4 项 + fx 8 项 + P0/pub/场景回归全 PASS，0 console 错误；Web 已发布（version.json=b59a582）、APK v0.1.5（versionCode 6）已上传下载页（真机待接）。**打击感与音效已落地**（071823c + c33c7b6）：P0 命中反馈六件套——顿帧 hit-stop（普攻 0.045s / 暴击 0.09s / 大招 0.12s / 妖王击杀 0.2s，世界降到 18% 速）、受击纸白闪 + 朱描边（hurtT 前 0.065s）、击退 kx 弹簧回位（普 4.5px / 暴 9 / 上限 24，纯视觉位移不影响逻辑 x）、定向刀光（按敌我方位切换切入角 + 三道墨溅）、分级双轴震屏（普 1 / 暴 2 / 大招 3 / 妖王 4px，按剩余时长衰减）、飘字弹性 pop + 纸色描边 + 同目标 0.14s 合并 + 同位置错行 + 暴击「会心」朱印；演出层——死亡方向性墨爆 18 粒 + 地面墨渍 2.5s、连击字（右上 ×N + 1.1s 窗口进度线，≥5/≥10 放大）、大招屏幕暗角、战斗聚焦压暗 7%（clearing 4%）、重击/倒地朱红边；音效——`demo/js/audio.js` WebAudio 程序化合成（hit/crit/hurt/cast/ult/kill/roar/death，噪声 + 振荡器 + 压缩器，零资源文件，首次手势解锁，节流防叠音）。**自动存档已全量落地**：本地 save() 即落盘（`_bak` 双份备份 + 写入失败提示），`XY.onSaved` 回调驱动顶栏存档印章（未登录闪「已存」）；登录后——启动自动对齐云端（云端较新且本地空档静默恢复、本地有进度则确认后恢复、本地进度新则自动带回云端），进度变更 5 秒节流自动上传（战斗中延后、通关立即上传、败局掉落同样入档），409 冲突转「待处理」引导云端面板处理；`doPush` 增加 skipReload 避免自动同步时多余 GET，`XY.State.isEmpty()` 区分空档。开关：`?juice=0` 全量回退旧表现、`?sound=0` 静音、`?hsdebug=1` 顿帧放大 8 倍供调试。验收：autosave 17 项（本地提示/首登上传/节流推送/刷新对齐/冲突取消保护/新设备恢复/0 错误）+ juice 10 项 + v3 行军 8 项 + 全流程通关 4 项 + fx 8 项 + P0 回归全 PASS，0 console 错误。**场景与选关已美术升级**：关卡选择改为「取经图」世界地图面板（`demo/assets/map/world.webp` 2560×1045 三段横卷 + 九难落点节点：已渡/可战/未至/当前关，底部关情与出发）；九难战场换上 AI 厚涂等距底图（`demo/assets/bg/s1..s9.webp`，1792×968，底部统一裁掉 56px 平台水印，单张 120–290KB），`scene.js` 新增 `XY.Scene.preload()`（开机预载九张）与 `drawPlate()`（世界地平线对齐源图 hzR=0.42、横向 1:1 跟随相机），图未就绪或加载失败自动回退旧程序化水墨场景；验收：九难战场 3×3 截图 + 世界地图三卷截图全达标，p0 / fx 8 项 / juice 10 项 / v3 8 项 / full_run 4 项 / autosave 17 项 / scene 回归全 PASS，0 console 错误。下一步：真机流畅度与性能基线验证 + 设置面板真机回归 + 下一卷内容。**APK v0.1.7（versionCode 8）已发布并装机**（`dist/xiyou-0.1.7.apk` 6.3MB，包内含 `assets/bg/s1..s9.webp` / `assets/map/world.webp` / 新 `scene.js`；下载页 `/xiyou-dl/` 已换 v0.1.7 并写明取经图与厚涂战场更新；Windows adb `install -r` 到 Redmi 9435294a，dumpsys 确认 versionName=0.1.7；验证时真机息屏锁定，无法远程唤醒截图，交互效果由用户解锁后验收）。**v0.3.0 已编译部署**（含 01427bf 战斗/成长/存档重写、四阵切换与动态师徒；Web `version.json=8ad1191`，`/xiyou/js/portraits.js`、`field.js` 200，界面版本 0.3.0）：APK v0.3.0（versionCode 10，6.4MB）重新打包上架 `/xiyou-dl/`（下载页已换 v0.3.0 文案与更新说明），并经 Windows adb `install -r` 升级真机 Redmi 9435294a（dumpsys versionName=0.3.0，已 `am start` 启动）；drawio 新增 06 头像 / 07 战场造型两页师徒重塑提案（8ad1191，待确认后实施）。**辅助四技能与技能栏图标已落地**：唐僧技能圈四格固定（不随装备替换）为本命「甘露」加血（全队 22%，CD 12s）、法宝位「护身」加盾（全队 20% 生命护盾 6s，CD 16s）、坐骑位「龙马」加攻（全队增伤 30% 8s，CD 18s）、灵宠位「还魂」复活（救起一名倒下队友并回复 40% 生命，CD 20s；无人倒下不耗 CD）；自动 AI 按 倒下 → 残血 → 临重击/半血 → 增伤失效/妖群密集 优先级释放，其余三人仍为本命 + 装备技能。头像底部四格技能栏由圆点改为技能图标（`portraits.js` `XY.skillIcon` 按 kind 映射内联 SVG：十字/盾/上箭头/循环箭头/剑/水滴/火/雷/镜/沙漏，未知回退技能首字），保留可用/冷却/未解锁三态；队伍页补三张辅助技能卡。验收：`tools/battle-test.js` 81 难回归通过，新增 `tools/support-test.js`（四技能/图标/手动不耗 CD/自动复活护盾增伤）通过，真实界面 16 格图标、0 console 错误。**更名「一路向西」与师徒四人图标已落地**：App 名（capacitor appName / strings.xml / 首页标题 / 下载页 / 隐私政策 / 反馈与诊断文案）统一改为「一路向西」；新图标采用师徒四人西行厚涂插画（E 版），母版 `app/assets/logo.png`，`app/scripts/gen-icons.py` 由母版生成五密度 legacy / round / adaptive 前景（深朱砂 #6B1C12 背景），下载页改用 `deploy/apk/icon.png`；已本地编译验证 application-label=一路向西，待发布。**全自动续关已落地**：通关后结算收益并入档，随即自动开启下一难（顶栏提示「第X难 已渡 · 自动前往 第Y难」），无需再点结算页；失败时停下并显示「全队倒下 · 自动西行中断」，由玩家选择香火复活续行（通关后继续自动续关）或结算回营；第 81 难全通走九九归真结算页。验收：新增 `tools/auto-chain-test.js` 四场景回归通过，真实浏览器验证通关自动切下一难/失败停住提示/香火复活续行 0 console 错误。**CI/CD 自动发布与上线已落地**（2026-12-16）：GitHub Actions `ci-cd` 先跑 JS 语法、三套 node 回归（auto-chain / battle 81 难 / support）、pytest、无头冒烟，全部通过才打包发布 `deploy-*` Release；腾讯云 `xiyou-autodeploy.timer` 每分钟拉取并调用 `release.sh` 部署（备份、健康检查、失败自动回滚；固定可达 GitHub IP + 断点续传）。Web 已上线「一路向西」更名换标、辅助四技能、全自动续关；APK v0.3.1（versionCode 11，7.0MB，应用名一路向西 + 师徒四人图标 + 全自动续关）已上架 `/xiyou-dl/` 并装机（2026-12-16 14:42 经 Windows adb `install -r` 升级真机 Redmi 9435294a，dumpsys 确认 versionCode 11 / versionName 0.3.1）。**可玩性 A 批已落地（v0.4.0）**：存档 schema v2 自动迁移；底栏 5 页签（西行 / 客栈 / 历练 / 万象 / 我的）；客栈 Hub 含签到 7 日循环、日常/周常活跃宝箱、离线收益（基础 8h 上限，月卡/终身叠加 12h/16h）；日常副本①②（五庄观·人参果园 通 9 难解锁 / 火焰山·炼器坊 通 27 难解锁，三档难度、每日 2 次可累积至 4、首通后可扫荡、失败不扣次）；普通寻宝（概率公示、十连 9 折保底灵、60 抽保底神品、新手 10 抽保底灵、重复仙/神转灵蕴 60/150、记录 50 条、灵蕴兑换与功德商店）；西游图鉴 81 妖王 + 里程碑；首批 8 套人物时装 + 2 套坐骑/宠物皮肤（程序化零战力、支持试穿与风华值）；新增 5 套 node 回归（meta / gacha / dungeon / fashion / meta-ui）并入 CI；APK v0.4.0（versionCode 12，6.8MB）已上架 `/xiyou-dl/`。**3D 木雕青铜按钮图标已落地（v0.4.1）**：按用户选定「木雕青铜」风格，P0 共 11 枚透明 WebP 图标（256×256 RGBA，合计 128.6KB；1024 白底母版 `app/assets/icons-src/wood/`，`tools/icons-build.py` 抠白底/去投影/防白边）；`demo/js/icons.js`（`XY.Icon` 注册表 + 带汉字兜底的 `<img>` 渲染，加载失败自动回退汉字）；底栏 5 页签（`ui.js`）、客栈 6 引路人与万象 3 卡片（`ui-meta.js`）全部接入；`meta.css` 木质底托 + 描金边、选中朱砂底托上浮、按压下沉、未解锁灰化、小屏/矮屏尺寸适配与 reduced-motion；新增 `tools/icon-test.js` 并并入 `meta-ui-test.js` / `smoke.sh` / CI；验收：check-js + 9 套 node 回归 + pytest 19 + smoke + 375/360px headless 截图全通过、0 console 错误；APK v0.4.1（versionCode 13，6.9MB）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.1。**鎏金竖牌按钮已落地（v0.4.2）**：按用户选定方案二「鎏金竖牌」，`demo/css/meta.css` 重写底栏 5 页签 + 客栈 6 NPC + 万象 3 卡片为统一竖牌网格（宣纸牌面 + 双线金框、3D 图标作底、墨绿描金铭牌承载标题/副标题；选中暖金底 + 朱砂铭牌；未解锁灰牌虚线与灰铭牌保持不透明；按压图标下沉）；`.world-grid` 改 2 列并与 `.npc-grid` 同网格（第 3 张居中）；`tools/icon-test.js` 与 `tools/meta-ui-test.js` 增网格/铭牌/锁定断言；验收 check-js + 9 套 node + pytest 19 + smoke + 375/360 解锁态/兜底 headless 截图全通过、0 溢出 0 错误；APK v0.4.2（versionCode 14，6.9MB）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.2。**战斗提速已落地（v0.4.3）**：按用户选定方案 A，`demo/js/data.js` `XY.battleCounts(stage, teamSize)` 按出战人数缩怪（单人前 3 难每段 26~38 只、双人约 50 只/波，三人及以上与显式 `counts` 副本不变）；`demo/js/battle.js` 小怪血量改按全队基准 `counts(stage,4)` 反推避免怪少变肉，唐僧单人（`team.length===1`）普攻带「佛光」对目标 12 半径内最多 2 只小妖溅射 50% 法伤，满怒大招化为「佛光普照」全体 250% 法伤 + 回血护盾（收徒后仍为「普度」）；`demo/js/field.js` 新增 `buddha` 金色法轮特效贴图/色值；战斗速度改 ×1→×2→×3 循环；`demo/js/ui.js` 准备页「三段妖潮」按当前出战人数显示、队伍页唐僧补单人佛光说明；`tools/battle-test.js` 更新人数缩怪断言并新增 ×3 速度循环、佛光特效/佛光普照触发、单人时长上限（≤220s）回归；实测 ×1 自动：第 1~3 难 65/74/71s（原 498/554/601s）、第 4 难 147s、5 难以后不变，奖励/银两/掉落与妖王机制不变；验收 check-js + 9 套 node + pytest 19 + smoke + 本地 headless 375px（三段妖潮 26→26→30、×2/×3 切换、佛光与佛光普照特效、准备页与队伍说明）0 console 错误；APK v0.4.3（versionCode 15，7,197,351 B）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.3。**战斗特效修复（v0.4.4）**：修复唐僧「佛光 / 佛光普照」清完残怪后满屏光圈残留——转段 `s.delay` 等待期间照常推进 `s.t` 并过滤 `s.effects`（不再冻结到转段结束），满怒绝技需有敌人才施放，「佛光普照」改为唐僧身周单道巨型金色法轮（`buddha` 半径 28、0.6s）替代逐怪叠加光圈；`tools/battle-test.js` 增转段无佛光残留与等待后特效应全淡出断言；验收 check-js + 9 套 node + pytest 19 + smoke + 本地 headless 捕捉转段 delay 期间 effects 清空、0 console 错误；APK v0.4.4（versionCode 16，7,197,400 B）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.4。**倍速记忆（v0.4.5）**：战斗倍速（×1/×2/×3）切换后写入 `XY.Settings`（`xy_settings_v1` 持久化）并在 `battle.js` 新战斗/续关时沿用，不再每关重置；`tools/battle-test.js` 增倍速写回设置与新战斗沿用断言；验收 check-js + 9 套 node + pytest 19 + smoke + 本地 headless（切至 ×3 存盘、刷新重进新战斗仍为 ×3）0 console 错误；APK v0.4.5（versionCode 17，7,197,495 B）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.5。**战斗重做 + 去怒气 + 120 级等级系统（v0.4.6）**：三方案同步上线（3 个 plan-agent 产出规格后合入）——数值公式重调（`XY.power` / 强化 / 护甲 `400+6*lv` / failBack 0.5）；机制强化（重击每 2 次清盾、每 3 次全队禁疗 6s、每次重击全队 DoT 4s、转段回复 5%、新敌种 hexer 禁疗妖 / breaker 破盾妖、前 5 难首败免香火 `run.freeUsed`、香火复活 50% 血保留检查点）；去怒气改 5 槽冷却制（`[本命,法宝,坐骑,灵宠,绝技]`，每槽独立 `h.cd[5]` 与每场限次 `h.uses[id]`，冷却完毕即可手动释放、AI 自动放绝技；唐僧五槽甘露/护身/龙马/还魂/普度，悟空分身连击 / 八戒天蓬轰击 / 沙僧不动明王）；等级系统（全队共享 `XY.LEVEL` 最高 120 级，`need(L)=round(50+15k+0.35k²)`，每级 hp/atk/def/mdef +0.3%，满级 +35.7%，主线首通 `80+14lv` / 重复 `40+7lv`、副本/签到/活跃/周常/图鉴发经验，旧档清洗与满级溢出丢弃）；战斗 HUD 原怒气条位置改为 4 名英雄经验条 + Lv 标签，首页/队伍/结算/西行手记展示等级与经验（升级 toast、自动续行 toast 合并等级）；新增 `tools/level-test.js` 并入 CI，更新 battle/support/dungeon/auto-chain 回归；验收 check-js + 10 套 node（battle 81 关）+ pytest 19 + smoke + 本地 Playwright 375px 全过（0 业务 console 错误）；APK v0.4.6（versionCode 18，7,201,304 B）已上架 `/xiyou-dl/` 并装机真机确认 versionName=0.4.6。**技能特效重做与营地牌匾（v0.4.7）**：按用户要求调用 3 个 plan-agent 产出悟空/八戒/沙僧特效方案、3 个 plan-agent 产出首页按钮 3 套方案，主实现选定并合入——唐僧 6 种佛系特效（foHeal/foGuard/foBoost/foRevive/foPudu/foHit：法轮 + 佛头 + 「佛」字 + 莲瓣/金火花，保留单人佛光普照 `buddha`）；悟空（金箍棒 jingu 普攻/雁行横扫、筋斗云 jindou 起落云弧、分身连击 wukong_combo 三击 + 残影 + 火眼金睛 huoyan + 朱印「斗」）；八戒（九齿钉耙 rake 四连砸落 + 天蓬星盾 jiuchi、天河水阵 tianhe、普攻水花 watersplash）；沙僧（降妖宝杖 staff、流沙壁垒 sandBurst「沙」字沙环 + 持续沙漩涡/沙丘、不动明王 mingBurst 法相 + 金钟 + 「定」字 + 分摊连线 + 反伤 reflectHit/受击 sandBlock）；`field.js` 图集改两段式按 10 列动态分行（85 帧 → 10×9=90 格 1920×1728，顺带修复旧 8×8 裁掉 dash/buddha 的隐患），新增 19 帧与 17 个专属特效及持续状态层；`battle.js` `effect()` 支持 extra 字段与 life 时长并在各技能/普攻/受击/持续期挂接新特效（随机序列与伤害逻辑不变）；首页「取经图/行囊/队伍」按选定方案一「木雕青铜横向牌匾」改造：新绘 map/bag/team 三枚 3D 图标（母版 `app/assets/icons-src/wood/`，`icons-build.py` 扩至 14 枚共 171.0KB）、`icons.js` 注册、`ui.js` 牌匾渲染（圆徽 3D 图标 + 鎏金汉字 + 汉字兜底 + aria-label）、`meta.css` 胡桃木牌面/青铜描金/按压反馈/360px 紧凑适配；新增 `tools/effect-test.js` 并入 CI，更新 icon/meta-ui/smoke 断言；验收 check-js + 11 套 node 回归 + pytest 19 + smoke + 本地 Playwright 375/360px 截图（首页牌匾、真实战斗触发特效、逐角色特效展示、0 业务 console 错误）；APK v0.4.7（versionCode 19，7,255,259 B）已上架 `/xiyou-dl/` 并公网校验 200（真机 adb 当前无设备连接，待接机安装）。**装备页改造（v0.4.8）**：首页「行囊」改名「装备」，按选定方案 A「立绘环绕 · 法阵星盘」重写 `demo/js/bag.js` 与 `demo/css/bag.css`——装备页顶部四角色切换 + 九槽全队共享，中央角色立绘环绕六部位槽（左头/衣/鞋，右武器/项链/戒指）与底部三异宝（法宝/坐骑/宠物）均采用纯 CSS 3D 立体卡牌（透视 rotateX/rotateY 倾角、多层硬阴影厚度、品质描边、选中 translateZ 上浮、扫光、悬停/按压），点选槽位时立绘对应部位光斑脉动高亮，法阵 SVG 慢转 60s；一键强化迁入装备页（本槽连强 + 全部九槽轮转连强 `state.autoEnhanceAll`，预算内单次落盘，银两 ≥500 先确认），成功/连升/失败触发扩散光环 + 飘字（+N / 连升 +N / 未成）+ 槽位弹跳/抖动 + 扫光 + `upgrade`/`upgradeBig`/`hurt` 音效与震动，950ms 清理；保留比较/强化符/套装预设子页，适配 360px 与 reduced-motion（关闭 3D/动画与光环飘字）；修复 `dungeon.js` `consume` 未透传 `now` 的跨 UTC 日界副本次数累加隐患；新增 `tools/bag-ui-test.js` 并入 CI，更新 icon/meta-ui/smoke 断言；验收 check-js + 12 套 node 回归 + pytest 19 + smoke + 本地 Playwright 375/360px 全通过（0 业务 console 错误）；APK v0.4.8（versionCode 20，7,262,736 B）已上架 `/xiyou-dl/` 并公网校验 200，真机 Redmi 9435294a `install -r` 安装并启动确认 versionName=0.4.8。**一键强化与头衣鞋 3D 再升级（v0.4.9，方案二「对齐后齐强」）**：`state.autoEnhanceAll` 重写为两阶段——先按最低等级优先逐槽补齐到当前最高等级 T（并列按 `XY.SLOTS` 顺序，失败留在最低槽重试），对齐后九槽各强 1 次，均受银两/预算/200 次上限约束并一次落盘，返回 `target/phases{align,round}/before/after/equal/stopped`；装备主页主 CTA 改为「一键强化 九槽」（等同级「各强 1 次」，不等时「补齐 +lo→+hi 后齐强」，禁用态按最低未满级槽费用），原单槽连强保留为「本槽连强」次按钮，确认条区分 `all/slot`；逐槽反馈 `fx-burst` 焦点槽 + 其余成功槽 `fx-bump` + 飘字「齐升 +N」/「+1」/「未成」+ 950ms 清理；`bag.css` 头衣鞋与右列三槽改为真 3D：`preserve-3d` + `overflow:visible` + `::before` 底座厚度板 + 左/右列 `::after` 侧壁 + `.eq-face` 扫光层，图标/等级/名字 `translateZ(18/12/8px)` 分层，左右镜像 `--ry` 14/15/14°，选中/悬停保留偏航，360px 降至 ±9/10° 并隐藏侧壁，reduced-motion 扁平降级；`tools/bag-ui-test.js` 改写并新增状态单测（对齐齐强、预算、失败重试、满级槽不阻塞、200 上限、静态 3D 断言）；验收 check-js + 12 套 node 回归 + pytest 19 + smoke + 本地 Playwright 390/375/360px（3D computed matrix、主 CTA 补齐+齐强银两校验、本槽连强、确认条、特效 950ms 清理、无横向溢出、reduced-motion 扁平、0 业务 console 错误）；APK v0.4.9（versionCode 21，7,265,187 B）上架 `/xiyou-dl/` 并公网校验 200，真机 Redmi 9435294a `install -r` 安装并启动确认 versionName=0.4.9。**全界面按钮 3D 图标化（v0.4.10）**：用 3 个 review agent 全界面盘点，将余下 27 个纯文字按钮统一为「木雕青铜 3D 图标 + 文字」，全站图标扩至 41 枚（旧 14 + 新 27：back 返 / march 征 / fight 战 / retry 再 / revive 活 / sweep 扫 / claim 领 / enhance 强 / preset 套 / compare 比 / activity 勤 / exchange 兑 / check 确 / cancel 消 / pause 停 / speed 速 / auto 控 / arrow 锋 / wing 雁 / shell 龟 / cone 锥 / cloud 云 / mail 邮 / sound 音 / vibrate 振 / diag 诊 / rank 榜）；1024×1024 白底母版入 `app/assets/icons-src/wood/`，`tools/icons-build.py` 按新图标 160px / q80 / pad6 / mark_x 0.70 与旧 14 枚双规格构建并同步 `demo/js/icons.js`（`XY.Icon` 41 枚 LIST + GLYPHS 单字兜底 + onerror 自动切 `ico3d-fb-on` 汉字）；`ui.js`/`ui-meta.js`/`bag.js`/`battle.js`/`cloud.js` 全部按钮接入 `has-ico` + `.btn-ico` + `.btn-tx`（首页 / 取经图 / 战前四阵形 / 结算查看装备·再次挑战·前往下一难 / 复苏 / 弃场确认 / 历练副本挑战扫荡 / 寻宝抽卡兑换 / 时装 / 图鉴 / 客栈签到活跃离线 / 我的 / 云存档三页签与各按钮 / 装备四子页、确认条与返回）；`battle.css` 四阵形圆钮 + 暂停/倍速/自动控钮与暂停层撤退·继续西行，`meta.css` 统一圆徽金底 `.ico3d.btn-ico` / 禁用灰化 / 按压 / 焦点环 / 380·360 适配 / reduced-motion，`bag.css` 与 `style.css` 顺带适配；`tools/icon-test.js` 重写并更新 `bag-ui-test.js`、`meta-ui-test.js`、`smoke.sh`（图标 ≥41）；验收 check-js + 12 套 node 回归 + pytest 19 + smoke + 本地 Playwright 双视口（390×844 / 360×640）132 个界面状态全巡检：1058/1058 可见按钮均 3D 图标加载成功 + 文字完整，41 枚图标全 200、0 console 错误、0 横向溢出、0 裁切/越界，断图兜底（拦截 march.webp 显示「征」+「整备出发」）通过，7 张接触表目视 review PASS；APK v0.4.10（versionCode 22，7,436,635 B）上架 `/xiyou-dl/` 并公网校验 200，真机 Redmi 9435294a `install -r` 安装并启动确认 versionName=0.4.10。**用符强化/换装/技能栏按钮图标补齐（v0.4.11）**：新增 9 枚木雕青铜 3D 图标（charm 符 / nocharm 省符 / equip 装 / fate 命 / artifact 宝 / mount 骑 / pet 宠 / ult 绝 / next 进），全站图标达 50 枚（资源合计 383.6KB）；`bag.js` 强化档位与换装候选、`battle.js` 战斗技能 5 槽与 `.btn-tx` 动态文案、`ui.js` 取经图章节翻页接入图标与汉字兜底；`support-test.js` 桩补齐，`icon-test.js`/`smoke.sh` 同步。**全按钮真实点击 e2e 与构建门禁（v0.4.11）**：按用户要求每次构建完成后实际点击 App 里每个按钮并校验逻辑，3 个 plan-agent 给方案后采用方案 C 骨架（发版级门禁 + 自动防漏 + 构建后验证）并吸收方案 A 数据驱动业务断言；落地 `tools/button-e2e.py` 与 `tools/e2e/`（同源静态 + `/xiyou/api/v1` 内存 Mock 单服务器、固定时间 / 确定性随机 / 每用例独立 context、可见按钮扫描与 key 归一化、真实点击与禁用点击、零 console 错误门禁、JSON 报告与退出码 0/1/2/3），38 用例覆盖 207/207 按钮（16 按钮流）、466 步骤、1408 断言；接入 CI test job（复用预装 Chrome 运行 + 上传报告 artifact）与 `app/package.json` `build:android` 构建后 `verify:buttons`；方案文档 `docs/button-e2e.md`；e2e 发现并修复「我的」页返回传字符串 `'home'` 报 `back is not a function`（改传 `home` 函数）、装备比较页 `.bag-options` 被 flex 压至 0 高（`flex:none;flex-wrap:wrap`）、装备 fixture 缺 `slot`、两处副本失败页文案口径、3D 图标按钮隐藏兜底字读取口径与空白页 favicon 404；验收 check-js + 12 套 node 回归 + pytest 19 + smoke + `python3 tools/button-e2e.py` 全绿；APK v0.4.11（versionCode 23，7,495,707 B）构建后自动跑 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并真机安装确认 versionName=0.4.11。CI run 45（`95740f6`，复用 runner 预装 Chrome）全绿并发布 `deploy-45-1-95740f6`，腾讯云 autodeploy 已部署完成，公网 `version.json=95740f6`、`data.js=0.4.11` 已校验。**装备页一键强化直接执行（v0.4.12）**：`bag.js` 主 CTA「一键强化 九槽」移除确认条，点击立即对齐+齐强（一次落盘、toast 结果、逐槽特效，银两不足禁用/自动停止不变）；「本槽连强」保留单槽确认条；`bag-ui-test.js`、e2e `bag_auto_run`、`docs/button-e2e.md` 与 `wiki/Testing.md` 基线同步更新；验收 check-js + 12 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 38/38（207/207 按钮、463 步骤、1407 断言、退出码 0）；APK v0.4.12（versionCode 24，7,495,626 B）构建后 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并真机 Redmi 9435294a 安装启动确认 versionName=0.4.12。CI run 46 全绿并发布 `deploy-46-1-1fd5b86`，17:31:52 自动部署完成，公网 `version.json=1fd5b86`、`data.js=0.4.12` 已校验。**装备页方案 D 两列九槽改版（v0.4.13）**：按设计评审选定方案 D 重写装备页——新增 `demo/js/equip-icons.js`（`XY.EquipIcon` 九槽水墨金箔 3D 浮雕 SVG + 共享 defs + 缓存）与 `portraits.js` `XY.fullBody`（四角色专属全身立绘 140×260 + 时装 skin 同步变色配饰）；`bag.js` 改为居中全身立绘 + 九槽左右两列（左 5 右 4）环绕，`bag.css` 方案 D 版式（390 槽 60×60 / 图标 42，360 槽 54×54 / 图标 38，`max-height:700px` 矮屏一屏不滚动）、品阶描边 / 选中朱砂 / 空槽虚线、reduced-motion 关动画且保留布局；`index.html` 在 `bag.js` 前引入 `equip-icons.js`；`bag-ui-test.js` 新增图标 / 全身立绘单测并改方案 D 断言，e2e `cases_bag.py` `bag_gear_compare` 增九槽几何 / 两列夹立绘 / 图标 64 断言，基线 38 用例 / 207 按钮 / 463 步骤 / 1442 断言；验收 check-js + 12 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 38/38 全过 + 5 视口×2 动效几何验收 10/10；APK v0.4.13（versionCode 25，7,500,836 B）构建后 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验 200（真机 Windows adb 当前无设备连接，待接机安装）；CI run 47 全绿并发布 `deploy-47-1-f14457d`，18:12:38 自动部署完成，公网 `version.json=f14457d`、`data.js=0.4.13`、`equip-icons.js` 与下载页 / APK（7,500,836 B）均 200 已校验。**背景音乐系统（v0.4.14）**：按用户「用 3 个 agent 给方案」并行产出 3 套音乐方案并选定混合架构（方案 C 的状态机 / 优先级 / `status()` 可观测 / 测试接口 + 方案 A 的零资源事件表 WebAudio 实时合成，不做 OfflineAudioContext 预渲染 PCM）；新增 `demo/js/music.js`（`XY.Music` 独立 IIFE，与 `XY.Sound` 共享唯一 AudioContext / master 压缩器 / 白噪声，`audio.js` 拆出 `ensureCtx()` 并导出 `ensureCtx/context/master/noise`）——营地 72 BPM D 宫、客栈 84 BPM G 宫、战斗 112 BPM A 羽、首领 126 BPM E 羽四套 32 步五声调式循环（lead/pluck/pulse/bass + 噪声 tick/kick，节点全部定时 stop 释放、无 `Math.random`/`Date.now`），结算 cue `settleWin`/`settleFail` 1.55s 后回落 `desired`，25ms 调度 + 0.16s lookahead 绝对时间，状态机 `ON/unlocked/desired/current/playing/cue/paused/ducked/transitions`，`scene()` 幂等与优先级（cue 30 > battle/boss 40 > camp/inn 10），`duck()` 增益 ×0.35，`suspend/resume('lifecycle')` 停调度但不 suspend 共享 ctx，未手势 / 关闭 / 静音种子不建 AudioContext；`index.html` 在 `audio.js` 后引入 `music.js`；`main.js` settings 增 `music:true`、旧档无 music 字段按 `sound===false` 迁移、`?sound=0`/`?music=0` 启动种子优先旧档（顺带修复启动 `setOn` 覆盖 `?sound=0` 旧缺陷）、save/boot 同步 `XY.Music?.setOn`、pause/resume 生命周期挂起恢复、首次 pointerdown 双解锁；`ui.js` 页面→场景映射（客栈 inn / 其余非战斗页面 camp，bag/cloud 不改音乐）、我的页新增「音乐」独立开关行、`toggle:music` 复用 `sound` 图标不增资源；`battle.js` 挂钩 `battleStart`/`battleVariant('boss')`/暂停 `duck(true)`/恢复 `duck(false)`/`battleEnd(win)`；新增 `tools/music-test.js`（9 组单测）与 `tools/e2e/audio_stub.js` 确定性 WebAudio 桩（harness 注入、node 共用），CI 追加 `node tools/music-test.js`，e2e 新增 `cases_audio.py` `music_flow` / `music_legacy_muted` 与 `legacy_muted` fixture，`profile_prefs` 增音乐开关切换，基线 40 用例 / 208 按钮 / 482 步骤 / 1519 断言；验收 check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 40/40 全过；APK v0.4.14（versionCode 26，7,506,343 B）构建后 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200（真机 Windows adb 无设备连接，待接机安装）。CI run 48 全绿并发布 `deploy-48-1-87a1697`，18:42:09 自动部署完成，公网 `version.json=87a1697`、`data.js=0.4.14`、`music.js` 与下载页 / APK（7,506,343 B）均 200 已校验。**自动托管自动切阵（v0.4.15）**：按用户「阵形也要自动切换」——`demo/js/battle.js` 抽出 `switchForm(name)` 统一手动 / 自动切阵（校验阵形、`shift` 平滑换位、`stats.switches++`、3 秒冷却、清状态提示）；`advance()` 在 `s.auto` 且冷却结束、`s.t>=1.2`、有敌人时自动切到 `recommend()` 推荐阵形（主将阶段按重击 / 迷雾 / 取经卷 / 默认切龟甲 / 雁行 / 锋矢 / 锥形，普通阶段按影袭绕后 / 密集 / 特殊妖切龟甲 / 雁行 / 锥形 / 锋矢）；手动模式保持自主切阵与 3 秒冷却不变；`render()` 推荐阵形行在自动时追加「· 自动跟随」，`.bt-legend` 自动托管显示「自动托管 · 技能与阵形自动切换」；`tools/battle-test.js` 增自动托管自动切阵 / 手动不切阵与冷却断言，`tools/e2e/cases_battle.py` 新增 `battle_auto_form` 用例并同步 `docs/button-e2e.md`、`wiki/Testing.md` 基线 41 用例 / 208 按钮 / 488 步骤 / 1539 断言；验收 check-js + 13 套 node + smoke + `python3 tools/button-e2e.py` 41/41 全过；APK v0.4.15（versionCode 27，7,506,473 B）构建后 `--root www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=27 / versionName=0.4.15。CI run 49 全绿并发布 `deploy-49-1-68765b3`，19:01:04 自动部署完成，公网 `version.json=68765b3`、`data.js=0.4.15`、`battle.js` 含 `switchForm` 与自动跟随文案、`/xiyou/api/v1/health` 200、下载页与 APK 均 200 已校验。**击杀小怪即时获得经验（v0.4.16）**：按用户「打怪获取经验时，打死小怪也要可以获取经验」——`demo/js/data.js` 新增 `XY.LEVEL.killExp(stage, foe)`（普通/特殊小怪 +1、精英 +3、妖王 +5；幻影/镜像幻身/经卷 0）；`demo/js/battle.js` `damageFoe()` 击杀即时 `XY.State.addExp(gain)` 并累计 `s.expGained`，`snapshotExp()` 于段首与段末记录 `expBase`，`finish(false)` 在 `XY.UI.end` 前回滚本段未结算击杀经验（香火复活/重试/副本失败不刷经验，已过段保留，通关叠加结算经验）；`render()` 日志显示「击杀 N　经验 +G」并实时刷新 `.bt-lv`、`aria-label` 与经验条；`tools/level-test.js`、`tools/battle-test.js` 与 e2e 新增 `battle_kill_exp` 同步覆盖，基线 42 用例 / 208 按钮 / 495 步骤 / 1558 断言；验收 check-js + 13 套 node + smoke + `python3 tools/button-e2e.py` 42/42 全过；APK v0.4.16（versionCode 28，7,506,935 B）构建后 `--root www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=28 / versionName=0.4.16。CI run 50 全绿并发布 `deploy-50-1-b71ce4e`，19:25:52 自动部署完成，公网 `version.json=b71ce4e`、`data.js=0.4.16`、`battle.js` 含 `killExp`/`expBase`/`expGained`、`/xiyou/api/v1/health` 200、下载页与 APK 均 200 已校验。**每人独立一套装备（v0.4.17）**：按用户「要每个人都有一套自己的装备」——`demo/js/state.js` 存档改 `S.heroGear = { tang, wukong, bajie, sha }`，每人独立 `slots[slotId]={lv,items[],equipped}` 与 `presets=[null,null,null]`，旧档 `S.slots/S.presets/S.relic/S.mount/S.pet` 经 `migrateGear(raw)` 迁移（tang 保留原 uid/预设，其余三英雄 `cloneGear` 重编号并重映射预设，旧指针保留兼容解锁）；`unlockFor(stage, defer)` 新英雄入队时 `inheritGear(stage.unlock, leader)` 整份克隆重编号；`drop(stageLv, defer)` 对已入队英雄各掉一件并返回 `main.grants` 数组（空槽/更高品阶自动穿戴，重复/低档折银），`reward(stage)` 逐行 `<英雄名> · <品阶> · <装备>`；异宝按英雄添加并按 skill 去重，`heroGearSkills(heroId)` 读该英雄三异宝槽技能，`battle.js` 每人第 2/3/4 格取自己的异宝技能（唐僧固定辅助技）；`enhance/autoEnhance/autoEnhanceAll/equip/preset` 增 `heroId` 作用域参数，`setCounts/heroGearStats/heroStats/teamPower` 按角色独立、移除 `teamGearStats`；`bag.js` `Bag.open(onBack, heroId)` 优先传参→`lastHero`→`s.heroes[0]`，角色栏提示「每人独立九槽」，强化焦点 `${name} · ${slot.name}槽`、文案「强化等级跟着角色与槽位走」「激活本角色加成」、比较行「角色X/角色属性/角色强化」、预设卡片带角色名；`ui.js` `bag(back, heroId)` 透传当前角色；`tools/bag-ui-test.js`、`tools/battle-test.js` 与 e2e 新增 `bag_hero_gear` 及多人逐行掉落断言同步覆盖，基线 43 用例 / 208 按钮 / 513 步骤 / 1598 断言；验收 check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 43/43 全过；APK v0.4.17（versionCode 29，7,508,837 B）构建后 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=29 / versionName=0.4.17。CI run 51 全绿并发布 `deploy-51-1-4575816`，19:50:39 自动部署完成，公网 `version.json=4575816`、`data.js=0.4.17`、`state.js` 含 `heroGear` 与 `bag.js` 含「每人独立九槽」、`/xiyou/api/v1/health` 200、下载页与 APK（7,508,837 B）均 200 已校验。**装备扩为十槽（v0.4.18）**：按用户「我看装备格式一共有9个，再加一个戒指，要左边5个格子，右边5个格子」——`demo/js/data.js` `XY.SLOTS` 由九槽扩为十槽（7 常装：头/衣/鞋/武器/项链/左戒/右戒 + 3 异宝：法宝/坐骑/宠物），原 `ring` 更名「左戒」，新增 `ring2`「右戒」（`base:{crit:4}`、`main:'crit'`），`XY.ITEM_NAMES.ring2` 新增专属名称池（凤鸣环/护心戒/如意环/镇妖戒）；`demo/js/equip-icons.js` 新增 `ring2` 金环红宝石 SVG（`XY.EquipIcon` 十槽图标互不相同）；`demo/js/state.js` `makeGear` 改为 `XY.SLOTS.filter(!catalog)` 随机 7 常装且仅 `idx<6` 取关卡主题名（`ring2` 恒用专属名称池），`setCounts` 由 `slice(0,6)` 改 `!catalog` 过滤参与套装 2/4/6 统计（显示上限 `min(count,6)/6`），`freshSlots/migrateGear/cloneGear/autoEnhanceAll/heroGearStats/preset/gearProgress` 遍历十槽，旧档自动补齐空 `ring2` 槽；`demo/js/bag.js` 左列 `head,neck,body,ring,shoe`、右列 `weapon,relic,pet,ring2,mount` 左右各 5 格（两列第 4 行对齐），文案全部九槽→十槽（含「每人独立十槽」「一键强化 十槽」「十槽齐强」「十槽已满级」「装备 · 十槽」）；`demo/css/bag.css` 方案 D 右列 5 槽坐标对齐左列（默认 top 20/96/172/248/324，360px 宽 6/66/126/186/246，矮屏 12/72/132/192/252）。测试：`tools/bag-ui-test.js` 十槽图标/左右列顺序/强化/旧档补齐与 `makeGear` 掉 `ring2` 断言；`tools/e2e/fixtures.py` `SLOT_IDS` 加 `ring2` 与 `GEAR_ITEMS.ring2`（uid 908 凤鸣戒）；`tools/e2e/cases_bag.py`/`cases_core.py`/`cases_flow.py` 同步十槽文案与数值（齐强 10/10、补齐 +0→+2 升 17/尝试 17/花 699 两、余银 49301），基线 43 用例 / 209 按钮 / 514 步骤 / 1605 断言。验收：check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 43/43 全过；5 视口（390x844/375x844/360x740/360x640/390x640）几何校验十槽无重叠/越界/横向溢出、截图目视左 5 右 5 正常；APK v0.4.18（versionCode 30，7,509,175 B）构建后 `--root app/www` 全量按钮 e2e 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=30 / versionName=0.4.18。CI run 52 全绿并发布 `deploy-52-1-e839053`，20:14:21 自动部署完成，公网 `version.json=e839053`、`data.js=0.4.18` 且含 `ring2`、`bag.js` 含「每人独立十槽」/「装备 · 十槽」、`equip-icons.js` 含 `ring2`、`/xiyou/api/v1/health` 200、下载页与 APK（7,509,175 B）均 200 已校验。**槽位套装与套装图录（v0.4.19）**：按用户「我要衣服有10套套装，戒指 项链有10套套装」——`demo/js/data.js` 新增 `XY.SLOT_SETS`（衣装 sb01-10 / 项链 sn01-10 / 戒指 sr01-10 各 10 套，含名称与三档词条 stat 定义）、`XY.SLOT_SET_MAP`、`XY.SLOT_SET_POOL`（`ring2` 复用戒指池）、品质三阶 `XY.SLOT_SET_TIERS=[0,3,5]` 与 `XY.slotSetTier(q)`（凡/良/灵一阶、仙二阶、神三阶）；`BALANCE` 新增热更参数 `slotSetScale:0.25`、`slotSetPair:1`（`balance.js` 白名单与 `server/app/static/config/balance.json` 同步）。`demo/js/state.js` 新增 `slotSetGroup/slotSetPool/slotSetDefFor/slotSetValid/slotSetHash`，`cleanBox` 对缺/非法 `slotSet` 用不含 uid 的 FNV-1a hash 幂等回填（四英雄一致），`makeGear` 末尾独立抽样 `slotSet` 不扰动原随机序列，`drop` 判重含 `slotSet`；新增 `slotSetScale/slotSetPairStep/slotSetItemStats/slotSetCounts`，`heroGearStats` 对 body/neck/ring/ring2 结算三阶加成，双戒同套时双 方 `pair` +1 阶（封顶三阶，仅作用于双戒），与原 15 套 / 2·4·6 件规则并行。`demo/js/bag.js` 详情显示「衣装「蝉衣」二阶 + 当前加成」、比较页新增「槽位套装」行、预设页追加槽位套装摘要，新增「套装 · 图录」页（顶部已得统计 + 三组 30 行已得/未得与三阶加成），装备页底栏改为 4 按钮（套装预设 / 图录 / 换装 · 比较 / 用符强化 ▸）；`demo/css/bag.css` 追加图录样式与 4 按钮底栏适配（不改旧断 言块）。测试：`tools/bag-ui-test.js` 新增 10m/10n/10o/10p/11b 覆盖 30 套数据与掉落判重、旧档回填幂等与四英雄属性一致、三阶/双戒共鸣/封顶/热更公式与计数、图录与详情比较预设 UI；`tools/e2e/fixtures.py` 新增 `slot_sets`、`tools/e2e/cases_bag.py` 新增 `bag_slot_sets`，基线 44 用例 / 210 按钮 / 525 步骤 / 1635 断言。验收：check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 44/44 全过；Playwright 3 视口（390x844/360x640/360x520）图录页与 4 按钮底栏无重叠/越界/文本溢出、30 行可滚动到底且末行可见，截图目视正常。APK v0.4.19（versionCode 31，7,512,908 B）构建后 `--root app/www` 全量按钮 e2e 44/44 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=31 / versionName=0.4.19。CI run 53 全绿并发布 `deploy-53-1-0530520`，21:13:13 自动部署完成，公网 `version.json=0530520`、`data.js=0.4.19` 且含 `SLOT_SETS`/`slotSetScale`、`bag.js` 含「套装 · 图录」/`slotSet`、`state.js` 含 `slotSetItemStats`/`slotSetCounts`/`heroGear`、`balance.json` 含 `slotSetScale:0.25`/`slotSetPair:1`、`/xiyou/api/v1/health` 200、下载页与 APK（7,512,908 B）均 200 已校验。**装备归属区分与公共首饰库（v0.4.20）**：按用户「每件头衣鞋只能给固定人穿，戒指、项链可以不限人」——3 个 plan-agent 给方案后选定**方案 C（分库混合 + 公共首饰库）**并采纳武器也固定人：`demo/js/data.js` `XY.SLOTS` 增 `lib`（`head/body/shoe/weapon/relic/mount/pet` 为 `hero` 专属七槽，`neck/ring/ring2` 为 `shared` 公共三槽），新增 `XY.HERO_WEAPON`（九环锡杖 / 金箍棒 / 九齿钉耙 / 降妖宝杖）、`XY.DROP_SLOTS` 与 `XY.DROP_WEIGHTS`（头/衣/鞋/武器各 1、项链 0.7、戒指 0.8，首饰合计约 27%），`XY.ITEM_NAMES.ring` 合并原 ring2 名称池（8 项），奖励文案补「含公共首饰」。`demo/js/state.js` 重构装备模型：专属七槽存 `heroGear[hid].slots[id]={lv,items[],equipped}`（`item.owner=hid`、武器取 `HERO_WEAPON[hid]`），公共三槽统一入 `S.sharedGear={neck:{items:[]},ring:{items:[]}}`（`ring/ring2` 归一 `slot:'ring'`，无 owner，强化等级 `item.lv` 随首饰走 clamp 0..120），每英雄 `heroGear[hid].worn={neck,ring,ring2}` 存 uid（全局 uid 唯一、同一件全队仅一人佩戴），预设改为十槽 uid 映射；新增访问/写入口 `isShared/sharedGroup/sharedGear/poolOf/wornUid/wornItem/wornBy/setWear/slotLv/autoWearShared/autoBestAccessories`（`setWear` 校验入队与跨组、自动清除他人引用实现调配、同人双戒拒同 uid；`autoWearShared` 优先掉落英雄再按入队顺序找空槽、满槽仅更高品阶替换最弱；`autoBestAccessories` 枚举项链/双戒组合按 `XY.power` 严格提升求最优并支持一键最优）；`migrateGear` 分三支：新格式清洗（冲突 uid 重编号、预设重映射、worn 过滤跨组/重复、clamp、回填 `slotSet`），旧每人独立档将各人首饰并入公共池（沿用原槽位强化等级、空共享槽 `lv>0` 按 `enhanceCostSum` 折银退回、回填 `worn`、预设重映射），更早共享旧档先转每人再入池且二次加载幂等；`inheritGear` 改为专属四件本命生成 + 复制七槽等级，公共池未佩戴首饰按品阶自动佩戴 1 链 + 2 戒，不复制预设；`makeGear`/`drop` 按权重掉落，专属同槽按 school/set/品阶/`slotSet` 判重折银、公共同组判重折银，公共件入池并自动佩戴，`grants` 标 `shared/wearHero/wearSlot`，`reward` 行前缀专属用英雄名、公共用「公共项链 / 公共戒指」并追加「折银 +N」/「· X已戴」；`enhance` 公共槽强化佩戴中首饰（未佩戴返回「未佩戴首饰，无法强化」不扣费不写盘），`autoEnhance/autoEnhanceAll` 空共享槽不参与消耗与预算，`preset` 记十槽 uid 并调配共享首饰。`demo/js/bag.js` 十槽渲染 `data-lib=hero/shared` 与归属徽标（专属英雄姓 / 公共「共」），角色栏新增「公共首饰 N 件 ›」入口与「首饰 · 公共库」页（分组、佩戴/卸下/调配、未入队禁用提示、一键最优 `bag:poolbest`），详情显示「专属 · X本命」/「公共首饰 · 强化 +N 随首饰走」与空槽提示，比较页公共槽标注「另一手已戴」禁用并显示「首饰强化」对比行；`demo/css/bag.css` 追加归属徽标、公共槽、首饰库行样式与 360px/矮屏适配。测试：`tools/bag-ui-test.js` 新增 10q~10y（新/旧档迁移幂等、佩戴与调配、掉落判重折银、强化、预设调配、一键最优、奖励文案）；`tools/e2e/fixtures.py` 新增 `pool_ready` 等 fixture，`cases_bag.py` 新增 `bag_pool_ownership` / `bag_pool_compare_enhance` / `bag_pool_best` 并更新归属布局断言，`cases_core.py` 空槽提示更新为「专属 · 仅沙悟净可穿 · 挑战妖王掉落」，`tools/icon-test.js` 同步；基线 47 用例 / 221 按钮 / 601 步骤 / 1845 断言。验收：check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 47/47 全过。APK 7,523,463 B（aapt 确认 versionCode 32 / versionName 0.4.20），下载页与 APK 公网 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=32 / versionName=0.4.20。CI run 54 全绿并发布 `deploy-54-1-5676ba7`，10:35:20 自动部署完成，公网 `version.json=5676ba7`、`data.js=0.4.20` 且含 `HERO_WEAPON`/`DROP_SLOTS`/`DROP_WEIGHTS`、`state.js` 含 `sharedGear`/`setWear`/`autoBestAccessories`/`inheritGear`、`bag.js` 含「公共首饰库」/`eq-pool`/「另一手已戴」、`bag.css` 含 `eq-pool`、`/xiyou/api/v1/health` 200、下载页与 APK（7,523,463 B）均 200 已校验。**自动施法修复 + 自选关卡 + 自动续关开关（v0.4.21）**：按用户「为什么不自动放技能了 / 可以自选关卡 / 成长性现在是什么样」——根因为旧 `battle.js` 点头像 `select` 分支关闭 `s.auto` 并调用 `XY.UI.mode(false)` 持久化 `settings.auto=false`，导致后续所有战斗沦为手动；修复为点选仅切换 `s.selected`，`turn()` 中 `s.auto && s.t>=1.2 && !(s.selected && s.selected.id===h.id)` 仅暂停被选中英雄自动施法，手动施放清选中后恢复，`render()` 顶部补充「自动跟随 · 手动接管X」，`mode` 按钮仍可整体切自动/手动；设置升 v2（`{v:2,sound,music,vibrate,auto,autoNext,formation,speed}`，`autoNext` 默认 `false`），旧档无 `v` 且 `auto===false` 时一次性恢复 `auto=true` 并持久化（不吞 URL 静音种子），启动提示「已恢复自动施法 · 可在「我的」切换」；`state.js` 新增 `canChallenge(id)=available(id)||!!cleared[id]`，主线 `load()` 行程校验、`reward()` 守卫与 `ui.start()` 改用它；`ui.js` 取经图 pin/ready/按钮改用 `canChallenge`（已渡「已渡 · 可重游」/「重温此难」，缺钥匙已渡关也可进战前），`settle()` 捕获 `firstClear`/`front`，默认停结算并清行程，仅主线前沿首通且 `autoNext` 开启且下一难可挑战未渡时自动续行，重游旧关不续行，结算正文显示 `下一难` 行与 `.settle-links`（`回营地` + `自选关卡`），底部 `查看装备` + `前往下一难`/`再次挑战`；profile 新增「自动续关」开关（`do:toggle:autoNext`），`actionIcon` 映射 `autoNext→auto`。测试：`tools/battle-test.js` 新增受控测试（点选不关自动/不写设置、仅选中英雄暂停自动施法、手动施法恢复、mode 仍可切整体手动）；`tools/support-test.js` 删除按 `mode` 的旧步骤并新增点选不关自动断言；`tools/auto-chain-test.js` 覆盖默认停结算/开启续行/失败停/前五难免续行/全通/重游旧关不续行；`tools/meta-ui-test.js` 图标映射加 `autoNext`；e2e 新增 `legacy_settings_migrate`/`settle_choose_next`/`settle_choose_map`，扩展 `profile_prefs` 与 `battle_controls`，`atlas_nav` 覆盖全部 81 个关卡图钉，基线 50 用例 / 267 按钮 / 656 步骤 / 1955 断言。验收：check-js + 13 套 node + pytest 19 + smoke + `python3 tools/button-e2e.py` 50/50 全过；APK v0.4.21（versionCode 33，7,523,960 B）构建后 `--root app/www` 全量按钮 e2e 50/50 通过，已上架 `/xiyou-dl/` 并公网校验下载页与 APK 200，真机 Redmi 9435294a `install -r` 安装启动确认 versionCode=33 / versionName=0.4.21。CI run 55（`4adbcb7`）全绿并发布 `deploy-55-1-4adbcb7`，11:09:55 自动部署完成，公网 `version.json=4adbcb7`、`data.js=0.4.21`、`battle.js` 含「手动接管」、`main.js` 含 `v:2`/`autoNext`、`state.js` 含 `canChallenge`、`ui.js` 含「自选关卡」/「自动续关」/「已渡 · 可重游」、`style.css` 含 `settle-links`、`/xiyou/api/v1/health` 200、下载页与 APK（7,523,960 B）均 200 已校验。**技能与阵形全自动（v0.4.22）**：按用户「技能，阵形都可以自动」——`demo/js/battle.js` `turn()` 自动托管改为遍历五槽 `order`（唐僧 `[3,0,1,2,4]` 先还魂，其余 `[0,1,2,3,4]`），冷却完毕且 `cast()` 守卫通过（次数/禁疗/锁定/目标/还魂需队友倒下）即自动施放，不再区分阶段与条件触发；`advance()` 自动切阵去掉 `s.t>=1.2` 开局等待，`s.auto && !s.formCd && s.foes.length` 时按 `recommend()` 自动切阵；`recommend()` 增强：妖王段重击≤6 龟甲 / 浓雾雁行 / 取经卷锋矢 / 默认锥形，小怪段影袭绕后（`e.x<33 && 32<e.y<70`）或队友血量<35% 龟甲、妖群数 ≥ `max(8, s.team.length*6)`（雁行时阈值 −2 滞回）雁行、含精英/回春/招魂/禁疗/破盾 锥形、默认锋矢；`demo/js/ui.js` 「我的」页开关行「技能释放」更名「技能与阵形」。测试：`tools/support-test.js` 新增自动五槽（含异宝照妖镜/白龙马/哪吒）、还魂无人倒下不消耗、妖群 30 只自动转雁行断言并按场景重置 `tang.uses`；`tools/battle-test.js` 断点恢复改比较 `checkpoint.stats.switches`；`tools/e2e/cases_battle.py` `battle_auto_form` 新增自动托管第一段五槽技能自动进入冷却断言；`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 50 用例 / 267 按钮 / 656 步骤 / 1956 断言。修复：自动阵形对第 51 难妖王（雾中难以命中）补「雁行避雾」推荐（`s.fog || s.id===51`），`tools/battle-test.js`/`tools/support-test.js` 固定 `performance.now()` 帧时钟消除浮点步长抖动并新增第 51 难妖王自动选雁行断言。验收：`check-js.sh` OK；13 套 node 回归全过（battle-test 10 连跑稳定通过）；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 50/50 通过、267/267 按钮已点击、未覆盖 0、656 步骤、1956 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建成功且 `--root app/www` 全量按钮 e2e 50/50 通过（退出码 0）。**实时 WebGL 低模 3D 战场（v0.4.23，方案 B）**：按用户选定方案 B——`demo/vendor/three/three.min.js`（Three.js r187 离线 IIFE 包，749,778 B，随附 `LICENSE`）与 `demo/js/field3d.js` 新增实时 WebGL2 低模 3D 角色层：15 骨共用 humanoid rig + 18 种程序化低模 SkinnedMesh（师徒四人与各类妖/经卷），顶点色 toon 阶梯光照（`MeshToonMaterial` + 3 阶渐变）+ 反壳描边（`BackSide`），按单位对象池复用，程序化待机 / 攻击 / 受击 / 飞行振翅 / 精英妖王披风 / 悟空连击 / 经卷摆动动画，屏幕坐标按纵深平面反投影到世界对齐 2D 阴影与光环；`demo/js/field.js` 三画布叠层（2D 地面阵形与光环 under → Three 3D 角色 → 2D 特效 / 伤害字 / 血条 / 焦点框 over），`Field.mount/draw/pick/stop` 契约不变并新增 `Field.mode()`，`?field3d=1` 强制、`?field3d=0` 关闭，默认在无 WebGL2 / 软件渲染器（SwiftShader 等）/ `navigator.webdriver` 下自动回退 2D 图集（`window.__xyForce3d` 供 e2e 覆盖），存档与数值不变。测试：`tools/effect-test.js` 新增 three 离线包存在 / 加载顺序 / field3d 静态约束（无 `Math.random`、`SkinnedMesh`/`MeshToonMaterial`/`BackSide`/`vertexColors`）与无 THREE 安全降级断言；`tools/e2e/cases_battle.py` 新增 `battle_3d_smoke`（默认回退 2D、强制 3D 三画布叠层 / revision 187 / 模型与骨骼实例 / 3D 尺寸 / 倍速与托管按钮可用 / 网格点按集火选中敌人 / 关闭开关回退 2D），`docs/button-e2e.md`、`wiki/Gameplay.md`、`wiki/Frontend.md`、`wiki/Testing.md`、`docs/roadmap.md`、`strategy.md` 同步，基线 51 用例 / 267 按钮 / 660 步骤 / 1970 断言。验收：`check-js.sh` OK；13 套 node 回归全过；`cd server && .venv/bin/python -m pytest -q` 19 passed；`tools/smoke.sh` PASS；`python3 tools/button-e2e.py` 51/51 通过、267/267 按钮已点击、未覆盖 0、660 步骤、1970 断言、退出码 0；`CI=true npm run build:android </dev/null` 构建成功且 `--root app/www` 全量按钮 e2e 51/51 通过（退出码 0）。APK v0.4.23（versionCode 35，7,764,542 B，SHA-256 `2143028524c6ce24a31b6b924bca6f89b5e57c6a5d05d2a923155128389166cd`，包内含 `assets/public/vendor/three/three.min.js` 749,778 B 与 `field3d.js`）已上传 `/xiyou-dl/xiyou-0.4.23.apk`，下载页更新 v0.4.23 文案；公网下载页与 APK 200 已校验；真机 Redmi 9435294a 本轮 Windows adb 设备列表为空（离线），待接机后补 `install -r`。CI run 58（#50224191793，`c0406fd`）全绿并发布 Release `deploy-58-1-c0406fd`（built_at 2026-12-18T04:26:03Z），腾讯云 12:29:44 自动部署完成，公网 `version.json=c0406fd`、`data.js=0.4.23`、`field3d.js` 含 `SkinnedMesh`/`MeshToonMaterial`/`BackSide`、`field.js` 含 `XY.Field3D`（5 处）、`three.min.js` 200（749,778 B）、`/xiyou/api/v1/health` 200 已校验。

---

## 六、文档仓库

```
/home/zhaozhang/source/game/          # git 仓库根（origin: lelezhangzhao/game）
├── strategy.md                       # 本文件（唯一主文档）
├── xiyou-journey/                    # 方案：xiyou-journey.html / ui-proposal.html / deploy-plan.md / ui-shots/
├── demo/                             # 可玩 H5 原型（App 化的基础）
└── xiyou-tower-defense/              # 历史：旧塔防方案（不再更新）
```

- 远程仓库：`git@github.com:lelezhangzhao/game.git`（origin / master），**每次修改提交后立即 push**。
- 已用 git 管理，`git log` 可查每次修改；`.zip` 分享包与临时文件不入库。
- 文档有冲突时，**以本文件的第二章（已定口径）为准**，HTML 会跟着改。
