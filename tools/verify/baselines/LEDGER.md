# 验证基线更新台账

| date | area | reason | owner | short_sha |
|---|---|---|---|---|
| 2026-12-21 | difficulty | initial baseline | zhaozhang | a431ac6 |
| 2026-12-21 | visual | initial baseline | zhaozhang | a431ac6 |
| 2026-12-21 | visual | 29fa35a HUD 图字路由（猪/沙→戒/净）等 UI 改动后同步视觉基线 | zhaozhang | a82c2c1 |
| 2026-12-21 | visual | c2319ca 首页/取经/侦察/队伍/我的/恢复/结算与 meta 七页静态文案图字化后同步视觉基线 | zhaozhang | c2319ca |
| 2026-12-22 | difficulty | 护法圈圈碰圈重标定（r=3.6/5.04/6.0，分离 r_p+r_q，扩圈 0.25s）；21 项整体重写（工具行为），超限项 weak:27:15 0.382→0.230、触底项 weak:51:15 0.130→0.097，其余 19 项为带内小幅重采样；weak:27:15 20/30-seed 分布 .288→.296（notes：short_sha=d61ebc4 为运行 --update-baselines 时 HEAD，实际入库提交为其后代 commit） | designer | d61ebc4 |
| 2026-12-22 | visual | 减字 P1：客栈去导语、签到7格、离线大数字/公式折叠、历练说明折叠与奖励图标、装备品阶色边形状、五行色与技能卡精简 | zhaozhang | 74c14f4 |
| 2026-12-22 | visual | 减字 P2：图鉴 9×9 点阵、寻宝规则收进概率公示、动效与阶段文案精简 | zhaozhang | c124d88 |
| 2026-12-22 | visual | 首页 mast 替换为品牌 LOGO（run 20261221-1540-logo-click） | qa-agent | 6c3f17c |
| 2026-12-22 | visual | 客栈/万象 NPC 改名：千里眼→说书人、顺风耳→货郎（文字对齐实际功能） | zhaozhang | 0b10d50 |
| 2026-12-22 | visual | 我的页移除自动续关开关（run 20261222-1448-auto-stage-chain） | qa-agent | 41da8bf |
| 2026-12-22 | visual | 副本合并为单副本 12 档：历练页 3 段分段/12 档行/装备掉率 chip 与客栈 NPC sub 变更（run 20261222-1457-dungeon-every-10-levels） | qa-agent | 6d2514b |
| 2026-12-22 | difficulty | 护法圈 r0 32→24/rmax 45→36/pad 8→4 缩圈 + ringRadius 不变量(far+pad 下限) + 雁行翼位内收(46,34/46,68) + 影袭绕后一次性锁存，触圈/DPS 与 minHp 预期变化 | zhaozhang | 7a5572b |
| 2026-12-22 | visual | 修复 .gx 图字被通配 span 选择器污染：取经图已渡节点标签重叠（.pin>span 单框两行）、底部页签文字居中（.tabbar button>span）、装备页标题/返回/银两与确认条（.xy-bag ... >span）、云存档页补 mast 页眉与边距及输入框 aria-label、360 小屏装备底栏不溢出 | zhaozhang | 7a5572b |
| 2026-12-23 | visual | 我的页新增技能风格三选一行 | zhaozhang | b13674f |
| 2026-12-23 | visual | 技能栏三主题名图字登记 + 我的页技能风格行 | zhaozhang | 7cf4300 |
| 2026-12-24 | difficulty | v0.4.37 突围缩圈：质心内收0.5 + Y轴ringAspect + 缩圈 r0 18/rmax 27 改变触圈集合；21档全 win=Y 无回退；同24种子集均值 0.461→0.415、normal 0败0亡、weak 旧几何本有11/24阵亡，判定采样换边非难度回退；TAU=1 无法闭环 | zhaozhang | 80b9808 |
| 2026-12-24 | difficulty | 突围站位加离圆心几何下限 MINR=6.5 后重采 | zhaozhang | 80b9808 |
| 2026-12-24 | difficulty | 护法圈技能仅对接触目标生效，攻击间隔1.6秒，前三难0.30、普通0.10、特殊0.07，保留0.4.39阵形和原硬断言 | zhaozhang | c5a59e0 |
| 2026-12-25 | difficulty | 普通小怪增血六倍并按五秒接战结算，减少妖潮数量并调整接敌速度和单击伤害 | zhaozhang | 2b1b38d |
| 2026-12-25 | difficulty | 固定英雄刀圈，甘露和普度转为短时增伤，更新接战结果 | zhaozhang | 8d2dd35 |
| 2026-12-25 | difficulty | 按固定推荐队伍输出和有效生命及续航重算主线敌方血量与伤害，保留原有硬断言和容差 | zhaozhang | 5007936 |
| 2026-12-25 | difficulty | 按七档达标率校准各卷固定伤害和卷内难度节奏，保留三档装备回归断言 | zhaozhang | d624518 |
| 2026-12-25 | visual | 客栈新增独立三界仙市按钮，保留原六张 NPC 卡片 | zhaozhang | 9c41a86 |
| 2026-12-28 | difficulty | 主线三路轮番冲锋，提升小怪实际承伤并保留低血保护 | zhaozhang | 99d3205 |
| 2026-12-28 | difficulty | 英雄技能取消次数限制后长战可持续治疗和护盾，记录新的最低血量，不改变技能冷却、伤害或通关率目标 | zhaozhang | 6888a16 |
| 2026-12-29 | visual | 主页地图右上角新增独立商城入口，未通关即可进入 | zhaozhang | 94ecae3 |
| 2026-12-29 | difficulty | 主线改为分卷2至10只死亡补位，缩减波次总数并校准接敌伤害；三种子81关和七档战力曲线通过 | zhaozhang | 4cf3eb8 |
| 2026-12-29 | visual | 我的页新增独立分轨音量滑条及动态音乐开关 | zhaozhang | 88d9ae9 |
| 2026-12-29 | visual | 底部五页签改为图标行+铭牌行纵向分区，标签字号/居中不再溢出压到方框上方 | zhaozhang | ea1735d |
| 2026-12-29 | visual | 底部页签图标内缩，图标不再超出方框 | zhaozhang | 9684642 |
