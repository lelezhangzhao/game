/* 兵典 100 式（编号 101–200，K–T 组）：护法刀轮 / 敌方兵械环 / 妖王专属 / 奇门法宝皮肤的纯数据与纯函数模块。
   挂 XY.ARMORY；顶层不访问 document/window/canvas，不依赖 XY.*（绘制只用传入的 2D 上下文），
   不使用随机数/时间/渐变/阴影，不绘制文字。字段与 .tmp-check/armory-100/build.py GROUPS 逐条一致。 */
XY.ARMORY = (function () {
  'use strict';
  const TAU = Math.PI * 2;
  const TILE = 128, COLS = 10, ROWS = 10;
  const LEN = [0, 0, .30, .24, .18, .18, .18];
  const TIP_K = .94;

  // 16 个在用色板（base.py PAL 十进制 RGB）：[fill, spine, edge, ridge, glow]
  const PAL = {
    iron: [[186,196,190],[100,104,100],[240,244,238],[140,148,144],[220,230,225]],
    steel: [[226,234,226],[140,140,132],[255,255,255],[160,170,166],[255,240,200]],
    bronze: [[212,168,102],[140,96,48],[255,236,190],[170,126,64],[255,196,110]],
    gold: [[248,234,198],[176,128,44],[255,250,224],[204,160,72],[255,224,140]],
    jade: [[188,232,206],[64,140,110],[240,255,246],[110,176,148],[120,240,190]],
    azure: [[190,230,246],[48,116,158],[242,252,255],[96,164,200],[90,200,255]],
    crimson: [[238,168,150],[140,44,36],[255,232,214],[186,86,70],[255,110,80]],
    violet: [[216,196,246],[94,62,150],[248,240,255],[150,118,200],[176,140,255]],
    obsidian: [[126,126,150],[44,40,62],[210,214,240],[88,86,112],[150,130,255]],
    ember: [[250,204,150],[160,66,28],[255,248,224],[200,110,50],[255,140,50]],
    frost: [[212,244,252],[80,150,180],[255,255,255],[130,196,220],[170,240,255]],
    bone: [[232,226,210],[128,118,98],[252,250,240],[176,164,140],[220,214,190]],
    wood: [[196,150,92],[96,64,34],[232,196,140],[150,106,58],[255,200,130]],
    blood: [[220,120,120],[110,20,30],[255,200,190],[160,50,56],[255,60,70]],
    venom: [[190,236,140],[70,120,40],[240,255,210],[120,170,70],[150,255,80]],
    sand: [[238,216,164],[150,110,56],[255,244,210],[190,150,90],[255,214,120]]
  };
  // 5 个在用柄色：[主色, 缠带色]
  const HILT = {
    wood: [[122, 86, 52], [214, 164, 65]],
    dark: [[64, 54, 60], [214, 164, 65]],
    red: [[150, 48, 40], [233, 191, 119]],
    gold: [[196, 150, 62], [255, 240, 196]],
    jade: [[80, 150, 122], [233, 191, 119]]
  };
  const INK = [43, 27, 40], GOLDC = [233, 191, 119], RED = [192, 66, 46], WHITE_CLOTH = [238, 228, 208];
  // fx[0] → 唯一主附魔强调色（8 组）
  const FXCOL = {
    light: [255, 240, 200], halo: [255, 240, 200],
    flame: [255, 120, 60],
    frost: [120, 220, 255], water: [120, 220, 255],
    thunder: [200, 230, 255], wind: [200, 230, 255],
    blood: [255, 90, 90], venom: [150, 240, 120],
    sand: [240, 210, 140],
    moon: [200, 170, 255], stars: [200, 170, 255], rune: [200, 170, 255], runes: [200, 170, 255], rings: [200, 170, 255],
    aura: [255, 225, 150], spikes: [255, 225, 150], vines: [255, 225, 150], lotus: [255, 225, 150]
  };

  // 100 条兵典规格（由 build.py GROUPS 精确生成，字段逐条一致）
  const items = [
{no:101,name:'榆木哨棒',group:'K',title:'K · 起手凡兵（101–110）',note:'起手哨棒｜我方·金',shape:'rod',pal:'wood',fx:[],hilt:'wood',pommel:'none',scale:1,twin:false,centered:false,arg:null},
{no:102,name:'枣木齐眉棍',group:'K',title:'K · 起手凡兵（101–110）',note:'齐眉长棍｜我方·金',shape:'staff',pal:'wood',fx:[],hilt:'wood',pommel:'none',scale:1,twin:false,centered:false,arg:null},
{no:103,name:'白蜡杆花枪',group:'K',title:'K · 起手凡兵（101–110）',note:'白蜡花枪｜我方·风',shape:'spear',pal:'wood',fx:['wind'],hilt:'red',pommel:'tassel',scale:1,twin:false,centered:false,arg:null},
{no:104,name:'铁脊蛇矛',group:'K',title:'K · 起手凡兵（101–110）',note:'蛇形铁矛｜我方·金',shape:'wavy_spear',pal:'iron',fx:['aura'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:105,name:'樵夫短斧',group:'K',title:'K · 起手凡兵（101–110）',note:'樵夫短斧｜我方·金',shape:'axe_small',pal:'iron',fx:[],hilt:'wood',pommel:'none',scale:.96,twin:false,centered:false,arg:null},
{no:106,name:'猎户钢叉',group:'K',title:'K · 起手凡兵（101–110）',note:'猎户钢叉｜我方·金',shape:'fork3',pal:'steel',fx:[],hilt:'wood',pommel:'none',scale:1,twin:false,centered:false,arg:null},
{no:107,name:'熟铜锏',group:'K',title:'K · 起手凡兵（101–110）',note:'双锏破甲｜我方·金',shape:'jian',pal:'bronze',fx:[],hilt:'dark',pommel:'ring',scale:.88,twin:true,centered:false,arg:null},
{no:108,name:'牛筋短鞭',group:'K',title:'K · 起手凡兵（101–110）',note:'牛筋短鞭｜我方·风',shape:'whip',pal:'wood',fx:['wind'],hilt:'wood',pommel:'none',scale:.96,twin:false,centered:false,arg:null},
{no:109,name:'牛角猎弓',group:'K',title:'K · 起手凡兵（101–110）',note:'牛角猎弓｜我方·风',shape:'bow',pal:'wood',fx:['wind'],hilt:'wood',pommel:'none',scale:.96,twin:false,centered:false,arg:null},
{no:110,name:'玄铁钩镰',group:'K',title:'K · 起手凡兵（101–110）',note:'玄铁钩镰｜我方·金',shape:'scythe',pal:'iron',fx:[],hilt:'wood',pommel:'none',scale:.94,twin:false,centered:false,arg:null},
{no:111,name:'镔铁盘龙棍',group:'L',title:'L · 成长护法神兵（111–120）',note:'盘龙铁棍｜我方·金',shape:'dragon_staff',pal:'steel',fx:['aura'],hilt:'gold',pommel:'none',scale:1.04,twin:false,centered:false,arg:null},
{no:112,name:'紫金降魔杵',group:'L',title:'L · 成长护法神兵（111–120）',note:'降魔金杵｜我方·佛光',shape:'vajra',pal:'gold',fx:['light'],hilt:'dark',pommel:'none',scale:.98,twin:false,centered:false,arg:null},
{no:113,name:'鎏金宣花斧',group:'L',title:'L · 成长护法神兵（111–120）',note:'宣花大斧｜我方·金',shape:'axe_big',pal:'gold',fx:['aura'],hilt:'gold',pommel:'tassel',scale:1.06,twin:false,centered:false,arg:null},
{no:114,name:'龙鳞三股叉',group:'L',title:'L · 成长护法神兵（111–120）',note:'龙鳞三叉｜我方·金',shape:'fork3',pal:'gold',fx:['aura'],hilt:'gold',pommel:'none',scale:1.05,twin:false,centered:false,arg:null},
{no:115,name:'金丝盘蛇矛',group:'L',title:'L · 成长护法神兵（111–120）',note:'金丝蛇矛｜我方·金',shape:'wavy_spear',pal:'gold',fx:['aura','rune'],hilt:'gold',pommel:'tassel',scale:1.05,twin:false,centered:false,arg:null},
{no:116,name:'玉柄银枪',group:'L',title:'L · 成长护法神兵（111–120）',note:'玉柄银枪｜我方·金',shape:'spear',pal:'steel',fx:['frost'],hilt:'jade',pommel:'gem',scale:1.04,twin:false,centered:false,arg:null},
{no:117,name:'金纹降魔杖',group:'L',title:'L · 成长护法神兵（111–120）',note:'金纹法杖｜我方·佛光',shape:'ring_staff',pal:'gold',fx:['light','rings'],hilt:'dark',pommel:'none',scale:1.03,twin:false,centered:false,arg:null},
{no:118,name:'灵玉如意钩',group:'L',title:'L · 成长护法神兵（111–120）',note:'灵玉如意｜我方·佛光',shape:'hook',pal:'jade',fx:['light'],hilt:'jade',pommel:'gem',scale:1,twin:false,centered:false,arg:null},
{no:119,name:'紫金乾坤圈',group:'L',title:'L · 成长护法神兵（111–120）',note:'紫金法圈｜我方·佛光',shape:'ring',pal:'gold',fx:['light','halo'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:120,name:'鎏金佛光宝轮',group:'L',title:'L · 成长护法神兵（111–120）',note:'佛光宝轮｜我方·佛光',shape:'wheel',pal:'gold',fx:['light'],hilt:'wood',pommel:'none',scale:.98,twin:false,centered:true,arg:null},
{no:121,name:'火眼燎原棍',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'火眼燎原｜我方·火',shape:'staff',pal:'ember',fx:['flame'],hilt:'dark',pommel:'none',scale:1.05,twin:false,centered:false,arg:null},
{no:122,name:'筋斗追风枪',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'筋斗追风｜我方·风',shape:'spear',pal:'jade',fx:['wind'],hilt:'jade',pommel:'tassel',scale:1.04,twin:false,centered:false,arg:null},
{no:123,name:'分身双股叉',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'分身双叉｜我方·风',shape:'fork3',pal:'jade',fx:['wind'],hilt:'dark',pommel:'none',scale:.86,twin:true,centered:false,arg:null},
{no:124,name:'冲霄破军戟',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'冲霄破军｜我方·雷',shape:'halberd',pal:'violet',fx:['thunder'],hilt:'dark',pommel:'none',scale:1.04,twin:false,centered:false,arg:[-1,1]},
{no:125,name:'七十二相幻影钩',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'七十二相｜我方·暗',shape:'hook',pal:'violet',fx:['stars','rune'],hilt:'dark',pommel:'gem',scale:1,twin:false,centered:false,arg:null},
{no:126,name:'定海镇潮锏',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'定海镇潮｜我方·水',shape:'jian',pal:'azure',fx:['water'],hilt:'dark',pommel:'ring',scale:.86,twin:true,centered:false,arg:null},
{no:127,name:'齐天凤翅镗',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'凤翅金镗｜我方·金',shape:'tang',pal:'gold',fx:['aura'],hilt:'gold',pommel:'tassel',scale:1.05,twin:false,centered:false,arg:null},
{no:128,name:'天河翻浪耙',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'天河翻浪｜我方·水',shape:'rake',pal:'azure',fx:['water'],hilt:'dark',pommel:'none',scale:1.03,twin:false,centered:false,arg:null},
{no:129,name:'天蓬分水刺',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'天蓬分水｜我方·水',shape:'piercer3',pal:'azure',fx:['water'],hilt:'dark',pommel:'none',scale:.96,twin:false,centered:false,arg:null},
{no:130,name:'雷罚震天锤',group:'M',title:'M · 悟空 / 八戒技能兵（121–130）',note:'雷罚震天｜我方·雷',shape:'hammer_round',pal:'violet',fx:['thunder'],hilt:'dark',pommel:'none',scale:1.04,twin:false,centered:false,arg:null},
{no:131,name:'甘露净水杖',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'甘露净水｜我方·水',shape:'orb_staff',pal:'jade',fx:['water','lotus'],hilt:'jade',pommel:'none',scale:1.03,twin:false,centered:false,arg:null},
{no:132,name:'普度金莲轮',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'普度金莲｜我方·佛光',shape:'wheel',pal:'gold',fx:['lotus','light'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:133,name:'护身降魔铃',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'护身金铃｜我方·佛光',shape:'bell',pal:'gold',fx:['light'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:134,name:'九环静心杖',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'九环静心｜我方·佛光',shape:'ring_staff',pal:'gold',fx:['rings','light'],hilt:'gold',pommel:'none',scale:1.03,twin:false,centered:false,arg:null},
{no:135,name:'紧箍镇心圈',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'紧箍镇心｜我方·佛光',shape:'ring',pal:'gold',fx:['rings'],hilt:'wood',pommel:'none',scale:.9,twin:false,centered:true,arg:null},
{no:136,name:'莲花伏魔杵',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'莲花伏魔｜我方·佛光',shape:'vajra',pal:'jade',fx:['lotus','light'],hilt:'gold',pommel:'none',scale:.98,twin:false,centered:false,arg:null},
{no:137,name:'往生接引幡',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'往生接引｜我方·佛光',shape:'banner',pal:'bone',fx:['light'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:138,name:'流沙降妖铲',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'流沙降妖｜我方·沙',shape:'spade',pal:'sand',fx:['sand'],hilt:'dark',pommel:'none',scale:1.03,twin:false,centered:false,arg:null},
{no:139,name:'卷帘分水叉',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'卷帘分水｜我方·水',shape:'fork3',pal:'azure',fx:['water'],hilt:'dark',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:140,name:'血战破甲锏',group:'N',title:'N · 唐僧 / 沙僧技能兵（131–140）',note:'血战破甲｜我方·血',shape:'jian',pal:'crimson',fx:['blood'],hilt:'dark',pommel:'skull',scale:.98,twin:false,centered:false,arg:null},
{no:141,name:'竹节哨棍',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'normal｜敌方·金',shape:'bamboo',pal:'venom',fx:['aura'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:false,arg:null},
{no:142,name:'擂鼓瓮金锤',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'armor｜敌方·金',shape:'hammer_round',pal:'gold',fx:['aura'],hilt:'wood',pommel:'none',scale:1.04,twin:false,centered:false,arg:null},
{no:143,name:'月牙铁叉',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'resist｜敌方·金',shape:'crescent_fork',pal:'steel',fx:['aura'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:144,name:'柳叶双刺',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'assassin｜敌方·暗',shape:'piercer',pal:'steel',fx:['moon'],hilt:'dark',pommel:'none',scale:.9,twin:true,centered:false,arg:null},
{no:145,name:'铁胎长弓',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'ranged｜敌方·风',shape:'bow',pal:'iron',fx:['wind'],hilt:'wood',pommel:'none',scale:.98,twin:false,centered:false,arg:null},
{no:146,name:'翎羽飞镖',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'flying｜敌方·风',shape:'feather_dart',pal:'steel',fx:['wind'],hilt:'dark',pommel:'none',scale:.98,twin:false,centered:false,arg:null},
{no:147,name:'青囊药锄',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'healer｜敌方·水',shape:'hoe',pal:'jade',fx:['water'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:false,arg:null},
{no:148,name:'引魂铜铃',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'summoner｜敌方·暗',shape:'bell',pal:'bronze',fx:['runes'],hilt:'wood',pommel:'none',scale:.98,twin:false,centered:true,arg:null},
{no:149,name:'蛇骨长鞭',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'hexer｜敌方·毒',shape:'bone_whip',pal:'bone',fx:['venom'],hilt:'dark',pommel:'skull',scale:1,twin:false,centered:false,arg:null},
{no:150,name:'破阵铁斧',group:'O',title:'O · 常规妖兵一阶（141–150）',note:'breaker｜敌方·金',shape:'axe_big',pal:'iron',fx:['blood'],hilt:'dark',pommel:'none',scale:1.04,twin:false,centered:false,arg:null},
{no:151,name:'荆棘藤棍',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'normal｜敌方·毒',shape:'thorn_staff',pal:'wood',fx:['venom','vines'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:152,name:'铁叶塔盾',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'armor｜敌方·金',shape:'shield',pal:'steel',fx:['aura','runes'],hilt:'wood',pommel:'none',scale:.98,twin:false,centered:true,arg:null},
{no:153,name:'镇法铜钺',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'resist｜敌方·雷',shape:'yue',pal:'bronze',fx:['thunder'],hilt:'dark',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:154,name:'鬼影双钩',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'assassin｜敌方·暗',shape:'hook',pal:'obsidian',fx:['moon'],hilt:'dark',pommel:'none',scale:.88,twin:true,centered:false,arg:null},
{no:155,name:'连珠弩',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'ranged｜敌方·雷',shape:'crossbow',pal:'wood',fx:['thunder'],hilt:'dark',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:156,name:'铁羽回旋镖',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'flying｜敌方·风',shape:'boomerang',pal:'steel',fx:['wind'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:157,name:'回春葫芦',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'healer｜敌方·水',shape:'gourd',pal:'jade',fx:['water'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:158,name:'招魂哭丧棒',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'summoner｜敌方·暗',shape:'mourning_staff',pal:'bone',fx:['runes'],hilt:'dark',pommel:'skull',scale:1.02,twin:false,centered:false,arg:null},
{no:159,name:'咒骨钉',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'hexer｜敌方·毒',shape:'bone_nail',pal:'bone',fx:['venom','rune'],hilt:'dark',pommel:'none',scale:.98,twin:false,centered:false,arg:null},
{no:160,name:'震地破盾槊',group:'P',title:'P · 常规妖兵二阶异形（151–160）',note:'breaker｜敌方·金',shape:'shuo',pal:'steel',fx:['aura','spikes'],hilt:'dark',pommel:'none',scale:1.05,twin:false,centered:false,arg:null},
{no:161,name:'鬼头劈风斧',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'elite｜敌方·血',shape:'axe_big',pal:'iron',fx:['blood','flame'],hilt:'dark',pommel:'skull',scale:1.06,twin:false,centered:false,arg:null},
{no:162,name:'混铁镗',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'elite｜敌方·金',shape:'tang',pal:'iron',fx:['aura'],hilt:'dark',pommel:'none',scale:1.05,twin:false,centered:false,arg:null},
{no:163,name:'虎头破阵枪',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'elite｜敌方·金',shape:'tiger_spear',pal:'gold',fx:['aura'],hilt:'red',pommel:'tassel',scale:1.05,twin:false,centered:false,arg:null},
{no:164,name:'镇山盘龙戟',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'elite｜敌方·雷',shape:'halberd',pal:'gold',fx:['thunder'],hilt:'dark',pommel:'none',scale:1.05,twin:false,centered:false,arg:[-1,1]},
{no:165,name:'紫金断魂钺',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·暗',shape:'yue',pal:'violet',fx:['moon','runes'],hilt:'dark',pommel:'skull',scale:1.06,twin:false,centered:false,arg:null},
{no:166,name:'灭世血魔叉',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·血',shape:'fork3',pal:'crimson',fx:['blood','aura'],hilt:'dark',pommel:'skull',scale:1.07,twin:false,centered:false,arg:null},
{no:167,name:'焚天火尖枪',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·火',shape:'fire_spear',pal:'ember',fx:['flame'],hilt:'red',pommel:'tassel',scale:1.07,twin:false,centered:false,arg:null},
{no:168,name:'玄冰锁魂钩',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·冰',shape:'hook',pal:'frost',fx:['frost','moon'],hilt:'dark',pommel:'gem',scale:1.04,twin:false,centered:false,arg:null},
{no:169,name:'镇魂黑骨鞭',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·暗',shape:'bone_whip',pal:'obsidian',fx:['moon','blood'],hilt:'dark',pommel:'skull',scale:1.04,twin:false,centered:false,arg:null},
{no:170,name:'混元雷神锤',group:'Q',title:'Q · 精英与妖王基础兵械（161–170）',note:'boss｜敌方·雷',shape:'hammer_round',pal:'violet',fx:['thunder','aura'],hilt:'gold',pommel:'none',scale:1.07,twin:false,centered:false,arg:null},
{no:171,name:'玄水覆海叉',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·水',shape:'fork3',pal:'azure',fx:['water','aura'],hilt:'gold',pommel:'none',scale:1.1,twin:false,centered:false,arg:null},
{no:172,name:'惊雷镇狱锤',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·雷',shape:'hammer_round',pal:'violet',fx:['thunder','rune'],hilt:'gold',pommel:'skull',scale:1.08,twin:false,centered:false,arg:null},
{no:173,name:'赤焰燎原枪',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·火',shape:'fire_spear',pal:'crimson',fx:['flame','aura'],hilt:'dark',pommel:'tassel',scale:1.08,twin:false,centered:false,arg:null},
{no:174,name:'寒霜封魂镰',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·冰',shape:'scythe',pal:'frost',fx:['frost','moon'],hilt:'dark',pommel:'none',scale:1.08,twin:false,centered:false,arg:null},
{no:175,name:'蚀毒万蛊瓶',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·毒',shape:'bottle',pal:'venom',fx:['venom'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:176,name:'黄沙蔽日铲',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·沙',shape:'spade',pal:'sand',fx:['sand','spikes'],hilt:'dark',pommel:'none',scale:1.06,twin:false,centered:false,arg:null},
{no:177,name:'罡风裂空镖',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·风',shape:'chakram',pal:'jade',fx:['wind'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:178,name:'金刚镇魔塔',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·金',shape:'pagoda',pal:'gold',fx:['light'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:179,name:'佛光舍利珠',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·佛光',shape:'pearl',pal:'gold',fx:['light','halo'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:180,name:'血海噬魂爪',group:'R',title:'R · 妖王专属（171–180）',note:'妖王专属·血',shape:'claw',pal:'blood',fx:['blood','spikes'],hilt:'dark',pommel:'none',scale:1.02,twin:false,centered:false,arg:null},
{no:181,name:'芭蕉扇',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·风',shape:'fan',pal:'jade',fx:['wind'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:182,name:'紫金红葫芦',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·火',shape:'gourd',pal:'ember',fx:['flame'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:183,name:'金刚琢',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·金',shape:'ring',pal:'gold',fx:['aura'],hilt:'wood',pommel:'none',scale:.96,twin:false,centered:true,arg:null},
{no:184,name:'黄风袋',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·风',shape:'sack',pal:'sand',fx:['wind'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:185,name:'锁妖宝塔',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·金',shape:'pagoda',pal:'gold',fx:['runes'],hilt:'wood',pommel:'none',scale:.98,twin:false,centered:true,arg:null},
{no:186,name:'缚妖索',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·金',shape:'rope',pal:'gold',fx:['aura'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:187,name:'幌金绳',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·金',shape:'rope',pal:'bone',fx:['runes'],hilt:'wood',pommel:'none',scale:.92,twin:false,centered:true,arg:null},
{no:188,name:'照妖镜',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·佛光',shape:'mirror',pal:'gold',fx:['light'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:189,name:'避火罩',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·火',shape:'cover',pal:'ember',fx:['flame'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:190,name:'碧水珠',group:'S',title:'S · 奇门法宝皮肤（181–190）',note:'奇门法宝·水',shape:'pearl',pal:'azure',fx:['water'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:191,name:'哪吒混天绫',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·火',shape:'ribbon',pal:'crimson',fx:['flame'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:192,name:'九龙神火罩',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·火',shape:'cover',pal:'gold',fx:['flame','light'],hilt:'wood',pommel:'none',scale:1.04,twin:false,centered:true,arg:null},
{no:193,name:'二郎开山神斧',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·金',shape:'axe_big',pal:'gold',fx:['light','aura'],hilt:'gold',pommel:'tassel',scale:1.08,twin:false,centered:false,arg:null},
{no:194,name:'齐天蟠龙棍',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·佛光',shape:'dragon_staff',pal:'gold',fx:['halo','light'],hilt:'red',pommel:'ring',scale:1.07,twin:false,centered:false,arg:null},
{no:195,name:'上宝沁金耙',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·金',shape:'rake',pal:'gold',fx:['aura','light'],hilt:'gold',pommel:'ring',scale:1.06,twin:false,centered:false,arg:null},
{no:196,name:'流沙定海珠',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·沙',shape:'pearl',pal:'sand',fx:['sand','stars'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
{no:197,name:'观音甘露瓶',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·佛光',shape:'bottle',pal:'jade',fx:['light','water'],hilt:'wood',pommel:'none',scale:1.02,twin:false,centered:true,arg:null},
{no:198,name:'龙王分水戟',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·水',shape:'halberd',pal:'azure',fx:['water','wind'],hilt:'jade',pommel:'none',scale:1.07,twin:false,centered:false,arg:[-1,1]},
{no:199,name:'镇元拂尘',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·风',shape:'whisk',pal:'bone',fx:['wind'],hilt:'wood',pommel:'none',scale:1.05,twin:false,centered:false,arg:null},
{no:200,name:'斗战佛光钵',group:'T',title:'T · 觉醒传奇皮肤（191–200）',note:'觉醒传奇·佛光',shape:'bowl',pal:'gold',fx:['light','lotus'],hilt:'wood',pommel:'none',scale:1,twin:false,centered:true,arg:null},
  ];

  // note 派生 owner/elem/kind（不改写原始字段）
  const OMAP = { '我方': '我方', '敌方': '敌方', '妖王专属': '妖王', '奇门法宝': '奇门', '觉醒传奇': '觉醒' };
  for (const it of items) {
    const note = it.note || '';
    const bar = note.indexOf('｜');
    const head = bar >= 0 ? note.slice(0, bar) : '';
    const tail = bar >= 0 ? note.slice(bar + 1) : note;
    const dot = tail.indexOf('·');
    const oraw = dot >= 0 ? tail.slice(0, dot) : tail;
    it.owner = OMAP[oraw] || oraw;
    it.elem = dot >= 0 ? tail.slice(dot + 1) : '';
    it.kind = (bar >= 0 && it.owner === '敌方') ? head : '';
  }
  const byNo = {}, byGroup = {};
  for (const k of 'KLMNOPQRST') byGroup[k] = [];
  for (const it of items) {
    byNo[it.no] = it;
    if (byGroup[it.group]) byGroup[it.group].push(it);
  }
  const itemsOf = g => byGroup[g] || [];
  const mod = (a, n) => { const v = (a | 0) % n; return v < 0 ? v + n : v; };
  const lvOf = v => { let n = Math.floor(Number(v) || 1); if (!(n >= 1)) n = 1; return n > 120 ? 120 : n; };

  // 我方护法刀轮选取：等级 → 刀数/刀池/形态覆盖/圈心/挂件（确定性纯函数）
  function pickBlades(level, s) {
    const lv = lvOf(level);
    const r = (s && s.ring) || {};
    const t = (s && typeof s.t === 'number') ? s.t : 0;
    const tier = lv <= 39 ? 'K' : 'L';
    let count = lv <= 19 ? 2 : lv <= 39 ? 3 : lv <= 59 ? 4 : lv <= 79 ? 5 : 6;
    const form = r.formUntil > t ? r.form : null;
    if (form === 'light') count = Math.min(6, count + 1);
    let pool = (byGroup[tier] || []).filter(it => !it.centered);
    if (form === 'spike') pool = pool.filter(it => it.elem === '金');
    const blades = [];
    if (pool.length) {
      const start = Math.floor((lv - 1) / 20) % pool.length;
      for (let i = 0; i < count; i++) blades.push(pool[(start + i) % pool.length].no);
    }
    const ov = form === 'water' ? ((s && s.team && s.team.length === 1) ? 131 : 128)
      : form === 'thunder' ? ((s && s.team && s.team.some && s.team.some(h => h && h.id === 'bajie')) ? 130 : 124)
      : form === 'light' ? 134
      : form === 'fire' ? 121
      : form === 'sand' ? 138
      : null;
    if (ov != null) for (let i = 0; i < blades.length; i++) blades[i] = ov;
    const center = form === 'light' ? 132 : (lv >= 120 ? 120 : null);
    const guard = (r.guard && r.guardUntil > t) ? (r.guard === 'bell' ? 133 : r.guard === 'sand' ? 138 : null) : null;
    const ed = r.edges || {};
    const edges = {
      slow: (ed.slow && ed.slow.until > t) ? 116 : null,
      root: (ed.root && ed.root.until > t) ? 135 : null,
      bleed: (ed.bleed && ed.bleed.until > t) ? 140 : null
    };
    return { level: lv, tier, form, count, blades, center, guard, edges };
  }

  // 敌方兵械环：常规 10 kind + elite + boss（boss 优先 R 妖王专属，回落 Q 基础）
  const FOE_O = { normal: 141, armor: 142, resist: 143, assassin: 144, ranged: 145, flying: 146, healer: 147, summoner: 148, hexer: 149, breaker: 150 };
  function pickKing(stage) {
    const st = stage || {};
    const id = st.id | 0;
    if (id === 81) return 179;
    if (st.trial) return 172;
    if (st.trait) return 180;
    if (id % 10 === 4) return 174;
    if (id % 10 === 6) return 177;
    if (id >= 37) return ({ '金': 178, '木': 175, '水': 171, '火': 173, '土': 176 })[st.elem] || 178;
    return null;
  }
  function pickFoe(kind, stage, seq) {
    if (!kind || kind === 'scroll' || kind === 'bone') return null;
    const st = stage || {};
    const id = st.id | 0;
    if (kind === 'elite') return { no: 161 + mod(id + (seq | 0), 4), count: 2 };
    if (kind === 'boss') {
      const k = pickKing(st);
      return { no: k || (165 + mod(id, 6)), count: 2 };
    }
    const base = FOE_O[kind];
    if (base == null) return null;
    const p2 = id >= 37 || !!st.trial || !!st.trait;
    const no = base + (p2 ? 10 : 0);
    const it = byNo[no];
    return { no, count: it && it.twin ? 2 : 1 };
  }

  // ---------- 绘制原语（128 格本地坐标 → 画布） ----------
  const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + Math.max(0, Math.min(1, a == null ? 1 : a)).toFixed(3) + ')';
  const sw = w => Math.max(1.3, w == null ? 1.5 : w);
  const I = (x, y) => [x, y];
  function poly(g, T, pts, col, outline, ow, al) {
    g.beginPath();
    let p = T(pts[0][0], pts[0][1]); g.moveTo(p[0], p[1]);
    for (let i = 1; i < pts.length; i++) { p = T(pts[i][0], pts[i][1]); g.lineTo(p[0], p[1]); }
    g.closePath();
    if (col) { g.fillStyle = rgba(col, al); g.fill(); }
    if (outline) { g.strokeStyle = rgba(outline, al); g.lineWidth = sw(ow); g.stroke(); }
  }
  function line(g, T, a, b, col, w, al) {
    const p = T(a[0], a[1]), q = T(b[0], b[1]);
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
    g.strokeStyle = rgba(col, al); g.lineWidth = sw(w); g.stroke();
  }
  function lineW(g, p, q, col, w, al) {
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
    g.strokeStyle = rgba(col, al); g.lineWidth = sw(w); g.stroke();
  }
  function pline(g, T, pts, col, w, al) {
    if (!pts.length) return;
    g.beginPath();
    let p = T(pts[0][0], pts[0][1]); g.moveTo(p[0], p[1]);
    for (let i = 1; i < pts.length; i++) { p = T(pts[i][0], pts[i][1]); g.lineTo(p[0], p[1]); }
    g.strokeStyle = rgba(col, al); g.lineWidth = sw(w); g.stroke();
  }
  function disc(g, c, rad, col, al) {
    g.beginPath(); g.arc(c[0], c[1], Math.max(.2, rad), 0, TAU);
    g.fillStyle = rgba(col, al); g.fill();
  }
  function circle(g, c, rad, col, al, w) {
    g.beginPath(); g.arc(c[0], c[1], Math.max(.2, rad), 0, TAU);
    g.strokeStyle = rgba(col, al); g.lineWidth = sw(w); g.stroke();
  }
  function arcA(g, c, rad, w, col, al, a0, a1) {
    g.beginPath();
    g.arc(c[0], c[1], Math.max(.2, rad), (a0 || 0) * Math.PI / 180, (a1 == null ? 360 : a1) * Math.PI / 180, false);
    g.strokeStyle = rgba(col, al); g.lineWidth = sw(w); g.stroke();
  }
  function C(g, T, S, x, y, r, col, al, w, filled) {
    const c = T(x, y), rad = r * S;
    if (filled) disc(g, c, rad, col, al);
    else circle(g, c, rad, col, al, w);
  }
  function E(g, T, S, x, y, rx, ry, col, outline, ow, al, n) {
    n = n || 28;
    const pts = [];
    for (let k = 0; k < n; k++) { const a = TAU * k / n; pts.push([x + rx * Math.cos(a), y + ry * Math.sin(a)]); }
    poly(g, T, pts, col, outline, ow, al);
  }
  function spark(g, c, ang, len, wid, col, al) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const pt = (u, v) => [c[0] + u * ca - v * sa, c[1] + u * sa + v * ca];
    poly(g, I, [pt(len * .5, 0), pt(0, wid * .5), pt(-len * .5, 0), pt(0, -wid * .5)], col, null, 0, al);
    poly(g, I, [pt(len * .28, 0), pt(0, wid * .24), pt(-len * .28, 0), pt(0, -wid * .24)], [255, 255, 255], null, 0, Math.min(1, (al == null ? 1 : al) * 1.15));
  }
  function grip(g, T, S, hcol, hband, pm, x0, x1, r) {
    if (x0 == null) x0 = -.55; if (x1 == null) x1 = -.28; if (r == null) r = .045;
    poly(g, T, [[x0, -r], [x1, -r], [x1, r], [x0, r]], hcol, INK, 1.4);
    for (let k = 0; k < 3; k++) {
      const sx = x0 + .04 + k * (x1 - x0 - .08) / 2;
      line(g, T, [sx, -r], [sx, r], hband, 1.5, .9);
    }
    if (pm === 'ring') {
      C(g, T, S, x0 - .04, 0, .055, GOLDC, 1, 2.4, false);
    } else if (pm === 'gem') {
      poly(g, T, [[x0 - .07, 0], [x0 - .03, -.04], [x0 + .01, 0], [x0 - .03, .04]], [120, 240, 220], INK, 1.2);
    } else if (pm === 'tassel') {
      const a = T(x0 - .02, 0), b = T(x0 - .14, .05);
      lineW(g, a, b, [198, 52, 40], 2.2, 1);
      for (const k of [-.03, 0, .03]) {
        const c = T(x0 - .20, .05 + k);
        lineW(g, b, c, [214, 70, 52], 1.4, .9);
      }
    } else if (pm === 'bell') {
      const c = T(x0 - .04, 0);
      disc(g, c, S * .05, GOLDC, 1);
      circle(g, c, S * .05, [120, 84, 30], .9, 1.2);
      disc(g, T(x0 - .04, .055), S * .018, [255, 236, 170], 1);
    } else if (pm === 'skull') {
      const c = T(x0 - .04, 0);
      disc(g, c, S * .05, [232, 226, 210], 1);
      circle(g, c, S * .05, INK, .8, 1.2);
      disc(g, T(x0 - .055, -.02), S * .012, INK, .9);
      disc(g, T(x0 - .055, .02), S * .012, INK, .9);
    }
  }
  function shaft(g, T, hcol, hband, x0, x1, r, bands) {
    if (x0 == null) x0 = -.55; if (x1 == null) x1 = .28; if (r == null) r = .038;
    if (!bands) bands = [-.48, .22];
    poly(g, T, [[x0, -r], [x1, -r], [x1, r], [x0, r]], hcol, INK, 1.5);
    for (const sx of bands) line(g, T, [sx, -r], [sx, r], hband, 2.0, .95);
  }
  function chain(g, T, S, pts, r0, r1, col, spin, gap, beads) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1];
      const rr0 = r0 + (r1 - r0) * i / n, rr1 = r0 + (r1 - r0) * (i + 1) / n;
      const ax = [a[0] + (b[0] - a[0]) * gap, a[1] + (b[1] - a[1]) * gap];
      const bx = [b[0] - (b[0] - a[0]) * gap, b[1] - (b[1] - a[1]) * gap];
      const pa = T(ax[0], ax[1]), pb = T(bx[0], bx[1]);
      lineW(g, pa, pb, spin, (rr0 + rr1) * S * .92 + 3.2, 1);
      lineW(g, pa, pb, col, (rr0 + rr1) * S * .62, 1);
      circle(g, pa, rr0 * S * .7, spin, .9, 1.4);
      circle(g, pb, rr1 * S * .7, spin, .9, 1.4);
    }
    if (beads) for (const p of pts) {
      const c = T(p[0], p[1]);
      disc(g, c, S * .032, col, 1);
      circle(g, c, S * .032, spin, .9, 1.4);
    }
  }
  // 主附魔亮点：1 组强调色 = 2 个同心弧（外淡内亮）+ 1 段 90° 高光弧
  function drawFx(g, it, T, S) {
    const fx = it.fx;
    if (!fx || !fx.length) return;
    const col = FXCOL[fx[0]] || [255, 225, 150];
    const c = T(.04, 0);
    circle(g, c, S * .40, col, .28, 2.4);
    circle(g, c, S * .33, col, .85, 1.8);
    arcA(g, c, S * .365, 2.0, [255, 255, 255], .55, 200, 290);
  }

  // 56 种形制剪影（128 格本地坐标，中心 0,0，轴 +x，y=+ 为刃侧）
  function shape(g, it, S, phi) {
    const pal = PAL[it.pal] || PAL.iron;
    const fill = pal[0], spine = pal[1], edge = pal[2], ridge = pal[3], glow = pal[4];
    const hl = HILT[it.hilt] || HILT.wood;
    const hcol = hl[0], hband = hl[1];
    const tl = it.shape, pm = it.pommel || 'none', arg = it.arg, twin = !!it.twin;
    const cs = Math.cos(phi), sn = Math.sin(phi);
    const T = (x, y) => { const lx = x * S, ly = y * S; return [lx * cs - ly * sn, lx * sn + ly * cs]; };
    if (tl === 'rod') {
      poly(g, T, [[-.55, -.045], [.55, -.045], [.55, .045], [-.55, .045]], hcol, INK, 1.6);
      for (const sx of [-.48, -.40, .40, .48]) line(g, T, [sx, -.045], [sx, .045], hband, 1.8, .95);
      line(g, T, [-.44, -.02], [.44, -.02], edge, 1.2, .45);
    } else if (tl === 'staff') {
      poly(g, T, [[-.55, -.04], [.55, -.04], [.55, .04], [-.55, .04]], hcol, INK, 1.5);
      for (const sx of [-.52, -.45, .45, .52]) line(g, T, [sx, -.04], [sx, .04], it.hilt !== 'gold' ? GOLDC : hband, 2.0, .95);
      poly(g, T, [[.49, -.055], [.55, -.055], [.55, .055], [.49, .055]], GOLDC, INK, 1.2);
      line(g, T, [-.42, -.02], [.42, -.02], edge, 1.2, .5);
    } else if (tl === 'bamboo') {
      const col = [170, 196, 104], dcol = [104, 132, 62], leaf = [126, 172, 80];
      poly(g, T, [[-.55, -.042], [.55, -.042], [.55, .042], [-.55, .042]], col, INK, 1.5);
      for (let k = 0; k < 8; k++) { const sx = -.46 + k * .13; line(g, T, [sx, -.045], [sx, .045], dcol, 2.2, 1); }
      for (let k = 0; k < 4; k++) { const sx = -.40 + k * .26; poly(g, T, [[sx, -.03], [sx + .07, -.11], [sx + .10, -.10], [sx + .05, -.02]], leaf, INK, 1.1); }
      line(g, T, [-.44, -.022], [.44, -.022], edge, 1.2, .45);
    } else if (tl === 'dragon_staff') {
      poly(g, T, [[-.55, -.04], [.55, -.04], [.55, .04], [-.55, .04]], fill, INK, 1.5);
      for (let k = 0; k < 9; k++) {
        const x = -.46 + k * .105;
        line(g, T, [x, -.038], [x + .06, .038], GOLDC, 2.0, .9);
        line(g, T, [x + .06, .038], [x + .06, -.038], GOLDC, 1.2, .7);
      }
      for (const sx of [-.52, .48]) poly(g, T, [[sx, -.06], [sx + .06, -.06], [sx + .06, .06], [sx, .06]], GOLDC, INK, 1.2);
      poly(g, T, [[.47, -.10], [.55, -.06], [.58, 0], [.55, .06], [.47, .10], [.50, 0]], GOLDC, INK, 1.3);
    } else if (tl === 'thorn_staff') {
      const thorn = [104, 150, 70];
      poly(g, T, [[-.55, -.04], [.55, -.04], [.55, .04], [-.55, .04]], hcol, INK, 1.5);
      for (let k = 0; k < 7; k++) {
        const sx = -.42 + k * .13;
        poly(g, T, [[sx, -.04], [sx + .05, -.04], [sx + .025, -.14]], thorn, INK, 1.2);
        poly(g, T, [[sx + .04, .04], [sx + .09, .04], [sx + .07, .13]], thorn, INK, 1.2);
      }
    } else if (tl === 'mourning_staff') {
      poly(g, T, [[-.55, -.038], [.55, -.038], [.55, .038], [-.55, .038]], fill, INK, 1.5);
      for (const sx of [-.46, .30]) line(g, T, [sx, -.038], [sx, .038], GOLDC, 2.0, .9);
      for (const dxx of [0, .10, .20]) poly(g, T, [[.10 + dxx, .04], [.19 + dxx, .04], [.17 + dxx, .30], [.10 + dxx, .24]], WHITE_CLOTH, INK, 1.2, .92);
      C(g, T, S, .44, -.02, .10, [232, 226, 210], 1, 2.0, false);
      C(g, T, S, .42, -.05, .022, INK, 1, 1.5, true);
      C(g, T, S, .46, -.01, .022, INK, 1, 1.5, true);
      line(g, T, [.44, .08], [.44, .16], [232, 226, 210], 2.4, .9);
    } else if (tl === 'orb_staff' || tl === 'ring_staff') {
      shaft(g, T, hcol, hband, -.55, .30, .038, [-.46, .26]);
      if (tl === 'orb_staff') {
        for (const k of [-1, 1]) pline(g, T, [[.28, k * .04], [.36, k * .14], [.44, k * .11]], GOLDC, 3.2, .95);
        const o = T(.42, 0);
        disc(g, o, S * .14, glow, .55);
        disc(g, o, S * .105, fill, 1);
        circle(g, o, S * .105, spine, .9, 1.8);
        disc(g, T(.39, -.03), S * .035, edge, .9);
        circle(g, o, S * .15, edge, .45, 1.4);
      } else {
        poly(g, T, [[.27, -.12], [.33, -.12], [.33, .12], [.27, .12]], GOLDC, INK, 1.2);
        pline(g, T, [[.30, -.02], [.38, -.15], [.48, -.10]], GOLDC, 3.0, .95);
        pline(g, T, [[.30, .02], [.38, .15], [.48, .10]], GOLDC, 3.0, .95);
        for (const p of [[.40, -.16], [.48, -.12], [.46, 0], [.48, .12]]) C(g, T, S, p[0], p[1], .052, GOLDC, 1, 1.8, false);
        C(g, T, S, .40, 0, .04, edge, 1, 1.4, false);
      }
    } else if (tl === 'spear' || tl === 'wavy_spear' || tl === 'fire_spear' || tl === 'tiger_spear' || tl === 'shuo') {
      grip(g, T, S, hcol, hband, pm);
      const tipEnd = tl === 'spear' ? .26 : tl === 'wavy_spear' ? .25 : tl === 'fire_spear' ? .22 : tl === 'tiger_spear' ? .26 : .16;
      shaft(g, T, hcol, hband, -.34, tipEnd, .038, [-.20, tipEnd - .04]);
      const cut = Math.min(tipEnd - .02, .24);
      poly(g, T, [[cut, -.11], [.27, -.10], [.28, .10], [cut, .11]], RED, INK, 1.2);
      if (tl === 'spear') {
        poly(g, T, [[.25, -.085], [.54, 0], [.25, .085]], fill, spine, 2.0);
        line(g, T, [.27, 0], [.51, 0], ridge, 1.4, 1);
        line(g, T, [.27, -.06], [.49, -.008], edge, 2.0, .95);
        line(g, T, [.27, .06], [.49, .008], edge, 2.0, .95);
      } else if (tl === 'wavy_spear') {
        const top = [], bot = [];
        for (let i = 0; i < 7; i++) {
          const x = .25 + i * (.29 / 6);
          const y0 = .06 * Math.sin(i * 1.5);
          top.push([x, y0 - .055]); bot.push([x, y0 + .055]);
        }
        poly(g, T, top.concat([[.56, 0]], bot.slice().reverse()), fill, spine, 2.0);
        pline(g, T, top, edge, 1.8, .9);
      } else if (tl === 'fire_spear') {
        poly(g, T, [[.23, -.07], [.33, -.18], [.38, -.07], [.56, 0], [.38, .07], [.33, .18], [.23, .07]], [255, 140, 50], spine, 1.8);
        poly(g, T, [[.26, -.04], [.33, -.12], [.36, -.04], [.50, 0], [.36, .04], [.33, .12], [.26, .04]], [255, 226, 140], spine, 1.2);
        line(g, T, [.27, 0], [.50, 0], [255, 250, 220], 1.6, 1);
      } else if (tl === 'tiger_spear') {
        poly(g, T, [[.25, -.08], [.54, 0], [.25, .08]], fill, spine, 2.0);
        line(g, T, [.28, 0], [.51, 0], ridge, 1.4, 1);
        C(g, T, S, .23, 0, .105, GOLDC, 1, 2.0, false);
        poly(g, T, [[.15, -.09], [.20, -.16], [.24, -.09]], GOLDC, INK, 1.2);
        poly(g, T, [[.15, .09], [.20, .16], [.24, .09]], GOLDC, INK, 1.2);
        C(g, T, S, .21, -.03, .018, INK, 1, 1.5, true);
        C(g, T, S, .21, .03, .018, INK, 1, 1.5, true);
        line(g, T, [.25, -.03], [.34, -.03], spine, 1.4, .8);
        line(g, T, [.25, .03], [.34, .03], spine, 1.4, .8);
      } else {
        poly(g, T, [[.14, -.12], [.30, -.13], [.54, 0], [.30, .13], [.14, .12]], fill, spine, 2.2);
        line(g, T, [.17, 0], [.50, 0], ridge, 1.6, 1);
        line(g, T, [.18, -.09], [.48, -.01], edge, 2.2, .95);
        line(g, T, [.18, .09], [.48, .01], edge, 2.2, .95);
        C(g, T, S, .13, 0, .07, GOLDC, 1, 2.2, false);
      }
    } else if (tl === 'halberd' || tl === 'tang') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .24, .038, [-.20, .20]);
      poly(g, T, [[.22, -.05], [.55, 0], [.22, .05]], fill, spine, 2.0);
      line(g, T, [.24, 0], [.52, 0], ridge, 1.4, 1);
      const wings = arg ? arg : (tl === 'tang' ? [-1, 1] : [1]);
      for (const k of wings) {
        if (tl === 'tang') {
          poly(g, T, [[.22, k * .03], [.30, k * .21], [.48, k * .19], [.38, k * .08], [.46, k * .03], [.28, k * .01]], GOLDC, INK, 1.5);
          line(g, T, [.30, k * .19], [.44, k * .17], edge, 1.8, .9);
        } else {
          poly(g, T, [[.20, k * .03], [.30, k * .22], [.44, k * .20], [.38, k * .09], [.46, k * .04], [.26, k * .01]], fill, spine, 1.8);
          line(g, T, [.29, k * .20], [.42, k * .18], edge, 1.8, .9);
          line(g, T, [.34, k * .06], [.40, k * .09], ridge, 1.2, .8);
        }
      }
      line(g, T, [.20, -.08], [.20, .08], GOLDC, 2.4, .95);
    } else if (tl === 'scythe') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .16, .038, [-.22, .10]);
      poly(g, T, [[.13, -.05], [.33, -.08], [.52, .06], [.49, .26], [.36, .30], [.42, .14], [.30, .03], [.13, .04]], fill, spine, 2.0);
      pline(g, T, [[.38, -.01], [.48, .08], [.47, .21]], edge, 2.2, .95);
      C(g, T, S, .14, 0, .06, GOLDC, 1, 2.0, false);
    } else if (tl === 'spade') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .34, .038, [-.20, .28]);
      poly(g, T, [[.28, -.02], [.38, -.19], [.52, -.15], [.56, 0], [.52, .15], [.38, .19], [.28, .02], [.38, 0]], fill, spine, 2.0);
      pline(g, T, [[.40, -.16], [.51, -.13], [.54, 0]], edge, 2.0, .95);
      pline(g, T, [[.40, .16], [.51, .13], [.54, 0]], edge, 2.0, .95);
      C(g, T, S, .24, 0, .055, GOLDC, 1, 2.0, false);
      line(g, T, [.02, -.10], [.02, .10], GOLDC, 2.4, .95);
    } else if (tl === 'fork3') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .26, .038, [-.20, .22]);
      line(g, T, [.25, -.17], [.25, .17], GOLDC, 4.0, 1);
      poly(g, T, [[.25, -.045], [.55, 0], [.25, .045]], fill, spine, 2.0);
      for (const k of [-1, 1]) {
        poly(g, T, [[.25, k * .17 - .03], [.25, k * .17 + .03], [.44, k * .17], [.34, k * .15]], fill, spine, 1.7);
        line(g, T, [.27, k * .17], [.42, k * .17], edge, 1.5, .85);
      }
      line(g, T, [.27, 0], [.52, 0], ridge, 1.3, 1);
    } else if (tl === 'crescent_fork') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .27, .038, [-.20, .23]);
      for (const k of [-1, 1]) {
        poly(g, T, [[.25, k * .03], [.34, k * .18], [.46, k * .16], [.50, k * .06], [.44, k * .10], [.35, k * .10], [.28, k * .02]], fill, spine, 1.8);
        line(g, T, [.36, k * .17], [.47, k * .15], edge, 1.6, .9);
      }
      poly(g, T, [[.27, -.04], [.48, 0], [.27, .04]], fill, spine, 1.7);
    } else if (tl === 'axe_small') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .54, .038, [-.20, .24]);
      poly(g, T, [[.28, -.05], [.50, -.05], [.50, .04], [.42, .25], [.30, .22], [.35, .08]], fill, spine, 2.0);
      pline(g, T, [[.49, .04], [.42, .23], [.32, .21]], edge, 2.0, .95);
    } else if (tl === 'axe_big' || tl === 'yue') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .54, .038, [-.20, .24]);
      if (tl === 'axe_big') {
        poly(g, T, [[.26, -.08], [.50, -.08], [.52, .04], [.44, .32], [.28, .28], [.34, .10]], fill, spine, 2.1);
        pline(g, T, [[.50, .05], [.44, .30], [.30, .27]], edge, 2.2, .95);
        poly(g, T, [[.26, -.08], [.22, -.21], [.34, -.12], [.40, -.10]], fill, spine, 1.6);
        line(g, T, [.26, -.12], [.30, .12], ridge, 1.2, .7);
      } else {
        poly(g, T, [[.24, -.06], [.40, -.22], [.56, -.16], [.54, .02], [.44, -.02], [.34, -.06], [.26, .04]], fill, spine, 2.0);
        poly(g, T, [[.24, .06], [.40, .22], [.56, .16], [.54, -.02], [.44, .02], [.34, .06], [.26, -.04]], fill, spine, 2.0);
        pline(g, T, [[.42, -.20], [.54, -.15], [.52, -.03]], edge, 2.0, .95);
        pline(g, T, [[.42, .20], [.54, .15], [.52, .03]], edge, 2.0, .95);
        C(g, T, S, .22, 0, .06, GOLDC, 1, 2.0, false);
      }
    } else if (tl === 'hoe') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .30, .038, [-.20, .25]);
      poly(g, T, [[.25, -.06], [.42, -.06], [.46, .04], [.44, .24], [.28, .24], [.24, .06]], fill, spine, 2.0);
      pline(g, T, [[.43, .05], [.42, .22], [.30, .22]], edge, 2.0, .95);
      C(g, T, S, .24, 0, .06, GOLDC, 1, 2.0, false);
    } else if (tl === 'hammer_round' || tl === 'melon_hammer') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .26, .038, [-.20, .22]);
      E(g, T, S, .36, 0, .15, .18, fill, spine, 2.2);
      for (const dx of [.29, .36, .43]) pline(g, T, [[dx, -.17], [dx, .17]], GOLDC, 2.4, .9);
      line(g, T, [.26, 0], [.48, 0], edge, 1.4, .7);
      C(g, T, S, .51, 0, .035, GOLDC, 1, 1.5, false);
      C(g, T, S, .24, 0, .065, GOLDC, 1, 2.2, false);
    } else if (tl === 'vajra') {
      poly(g, T, [[-.18, -.04], [.18, -.04], [.18, .04], [-.18, .04]], hcol, INK, 1.4);
      for (const sx of [-.18, .18]) poly(g, T, [[sx - .03, -.075], [sx + .03, -.075], [sx + .03, .075], [sx - .03, .075]], GOLDC, INK, 1.3);
      for (const sg of [-1, 1]) {
        poly(g, T, [[sg * .21, -.04], [sg * .54, 0], [sg * .21, .04]], fill, spine, 1.9);
        for (const k of [-1, 1]) {
          poly(g, T, [[sg * .21, k * .05], [sg * .36, k * .17], [sg * .49, k * .12], [sg * .35, k * .07], [sg * .22, k * .02]], fill, spine, 1.6);
          line(g, T, [sg * .36, k * .15], [sg * .47, k * .11], edge, 1.4, .9);
        }
        line(g, T, [sg * .24, 0], [sg * .50, 0], ridge, 1.3, 1);
      }
    } else if (tl === 'rake') {
      grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .22, .038, [-.20, .18]);
      line(g, T, [.21, -.25], [.21, .25], fill, 8.0, 1);
      line(g, T, [.21, -.25], [.21, .25], GOLDC, 3.0, .95);
      for (let i = 0; i < 9; i++) {
        const y = -.20 + i * .05, xr = .37 + ((i === 0 || i === 8) ? .03 : 0);
        line(g, T, [.21, y], [xr, y], fill, 5.0, 1);
        line(g, T, [.21, y], [xr, y], GOLDC, 2.0, .95);
      }
      line(g, T, [.21, -.25], [.21, .25], spine, 1.6, .9);
    } else if (tl === 'hook') {
      if (!twin) grip(g, T, S, hcol, hband, pm);
      shaft(g, T, hcol, hband, -.34, .20, .038, [-.20, .16]);
      poly(g, T, [[.18, -.05], [.36, -.07], [.49, -.02], [.52, .08], [.45, .17], [.38, .12], [.43, .05], [.35, .02], [.18, .03]], fill, spine, 2.0);
      pline(g, T, [[.37, -.05], [.48, -.01], [.50, .07]], edge, 2.0, .95);
      C(g, T, S, .18, 0, .065, GOLDC, 1, 2.2, false);
    } else if (tl === 'jian') {
      if (!twin) grip(g, T, S, hcol, hband, pm);
      else poly(g, T, [[-.55, -.04], [-.28, -.04], [-.28, .04], [-.55, .04]], hcol, INK, 1.4);
      poly(g, T, [[-.30, -.08], [-.25, -.08], [-.25, .08], [-.30, .08]], GOLDC, INK, 1.3);
      poly(g, T, [[-.25, -.052], [.48, -.046], [.53, 0], [.48, .046], [-.25, .052]], fill, spine, 2.0);
      for (const sx of [-.12, .04, .20, .36]) line(g, T, [sx, -.048], [sx, .048], ridge, 1.5, .85);
      line(g, T, [-.22, -.025], [.46, -.022], edge, 1.5, .85);
      line(g, T, [-.22, .025], [.46, .022], edge, 1.5, .85);
    } else if (tl === 'whip') {
      grip(g, T, S, hcol, hband, pm, -.55, -.38, .05);
      const pts = [[-.36, 0], [-.24, .075], [-.10, -.01], [.05, .09], [.20, -.005], [.34, .065], [.50, 0]];
      chain(g, T, S, pts, .052, .016, fill, spine, .10, false);
      const c = T(.50, 0);
      disc(g, c, S * .03, edge, .95);
      circle(g, c, S * .03, spine, .9, 1.2);
    } else if (tl === 'bone_whip') {
      grip(g, T, S, hcol, hband, pm, -.55, -.38, .05);
      const pts = [[-.36, 0], [-.24, .07], [-.10, -.02], [.05, .09], [.20, 0], [.34, .07], [.48, .01]];
      chain(g, T, S, pts, .05, .02, fill, spine, .10, true);
      const c = T(.49, .01);
      disc(g, c, S * .06, [232, 226, 210], 1);
      circle(g, c, S * .06, INK, .9, 1.3);
      disc(g, T(.475, -.005), S * .015, INK, .9);
      disc(g, T(.475, .028), S * .015, INK, .9);
    } else if (tl === 'claw') {
      grip(g, T, S, hcol, hband, pm, -.55, -.36, .05);
      poly(g, T, [[-.36, -.11], [-.27, -.13], [-.25, .13], [-.36, .11]], GOLDC, INK, 1.5);
      for (const pr of [[-.13, .36], [-.045, .46], [.04, .46], [.125, .36]]) {
        const y0 = pr[0], ln = pr[1];
        poly(g, T, [[-.27, y0 - .025], [-.27, y0 + .025], [-.27 + ln, y0 * .7], [.34, y0 * .5 + .03], [.30, y0 * .4]], fill, spine, 1.9);
        line(g, T, [-.20, y0], [.26, y0 * .6], edge, 1.6, .9);
      }
    } else if (tl === 'bow') {
      const pts = [];
      for (let i = 0; i < 13; i++) {
        const t = -.46 + i * (.92 / 12);
        pts.push([t, .26 * Math.cos(t * 3.3) - .02]);
      }
      pline(g, T, pts, spine, 7.0, 1);
      pline(g, T, pts, fill, 4.2, 1);
      pline(g, T, pts, edge, 1.2, .7);
      line(g, T, [-.46, -.02], [.46, -.02], [226, 234, 230], 1.3, .9);
      line(g, T, [-.46, -.02], [-.10, -.02], [226, 234, 230], 1.3, .9);
      poly(g, T, [[-.07, .21], [.07, .21], [.07, .30], [-.07, .30]], hcol, INK, 1.3);
      for (const sx of [-.045, 0, .045]) line(g, T, [sx, .21], [sx, .30], hband, 1.4, .9);
      line(g, T, [-.38, -.02], [.48, -.02], [214, 222, 214], 2.4, 1);
      poly(g, T, [[.44, -.06], [.56, -.02], [.44, .02]], fill, spine, 1.7);
      for (const k of [-.055, .015]) poly(g, T, [[-.38, -.02], [-.28, -.02], [-.32, k], [-.40, k]], RED, INK, 1.1);
    } else if (tl === 'crossbow') {
      poly(g, T, [[-.50, -.055], [.32, -.055], [.36, 0], [.32, .055], [-.50, .055]], hcol, INK, 1.6);
      line(g, T, [-.46, -.02], [.30, -.02], hband, 1.4, .8);
      poly(g, T, [[-.02, -.05], [-.02, .05], [-.16, .12], [-.18, .10], [-.08, .045]], hcol, INK, 1.3);
      poly(g, T, [[.14, -.05], [.26, -.05], [.26, .05], [.14, .05]], GOLDC, INK, 1.3);
      for (const k of [-1, 1]) {
        const pts = [[.16, 0], [.10, k * .14], [.16, k * .25], [.28, k * .27]];
        pline(g, T, pts, spine, 6.2, 1);
        pline(g, T, pts, fill, 3.8, 1);
        pline(g, T, pts, edge, 1.2, .8);
        line(g, T, [.28, k * .27], [-.10, 0], [226, 234, 230], 1.3, .9);
      }
      line(g, T, [-.10, 0], [.50, 0], [214, 222, 214], 2.6, 1);
      poly(g, T, [[.46, -.055], [.56, 0], [.46, .055]], fill, spine, 1.8);
      C(g, T, S, .02, -.06, .035, GOLDC, 1, 1.6, false);
    } else if (tl === 'boomerang') {
      poly(g, T, [[-.38, 0], [-.28, -.12], [.46, -.30], [.54, -.20], [-.18, 0], [.54, .20], [.46, .30], [-.28, .12]], fill, spine, 2.0);
      line(g, T, [-.28, -.12], [.46, -.30], edge, 2.0, .9);
      line(g, T, [-.28, .12], [.46, .30], edge, 2.0, .9);
      line(g, T, [-.30, 0], [.10, 0], ridge, 1.4, .8);
      for (const p of [[.30, -.19], [.30, .19]]) line(g, T, [p[0], p[1]], [p[0] + .08, p[1]], GOLDC, 1.8, .9);
    } else if (tl === 'feather_dart') {
      poly(g, T, [[-.06, -.055], [.28, -.05], [.54, 0], [.28, .05], [-.06, .055]], fill, spine, 1.9);
      line(g, T, [-.02, 0], [.50, 0], ridge, 1.3, .9);
      let k = 0;
      for (const y of [-.13, -.07, .07, .13]) {
        poly(g, T, [[-.50, y * .35], [-.20, y * .35], [-.06, y], [-.26, y * 1.15], [-.48, y * 1.15]], k % 2 === 0 ? [200, 226, 236] : [150, 200, 220], INK, 1.2);
        line(g, T, [-.46, y * .8], [-.12, y * .4], spine, 1.0, .7);
        k++;
      }
      C(g, T, S, -.52, 0, .045, GOLDC, 1, 1.8, false);
    } else if (tl === 'piercer' || tl === 'piercer3') {
      if (tl === 'piercer') {
        C(g, T, S, -.48, 0, .055, GOLDC, 1, 2.2, false);
        poly(g, T, [[-.44, -.035], [-.28, -.035], [-.28, .035], [-.44, .035]], hcol, INK, 1.3);
        poly(g, T, [[-.28, -.045], [.52, 0], [-.28, .045]], fill, spine, 1.8);
        line(g, T, [-.24, 0], [.48, 0], edge, 1.4, .9);
      } else {
        grip(g, T, S, hcol, hband, pm, -.52, -.30, .045);
        for (const k of [-1, 0, 1]) {
          const ln = k === 0 ? .50 : .35;
          poly(g, T, [[-.28, k * .075 - .035], [-.28 + ln, k * .12], [-.28, k * .075 + .035]], fill, spine, 1.7);
          line(g, T, [-.24, k * .075], [-.28 + ln - .04, k * .12], edge, 1.3, .9);
        }
        poly(g, T, [[-.30, -.11], [-.24, -.11], [-.24, .11], [-.30, .11]], GOLDC, INK, 1.3);
      }
    } else if (tl === 'shield') {
      poly(g, T, [[-.23, -.38], [.23, -.38], [.27, -.28], [.24, .16], [0, .42], [-.24, .16], [-.27, -.28]], fill, spine, 2.4);
      poly(g, T, [[-.17, -.32], [.17, -.32], [.20, -.26], [.18, .13], [0, .33], [-.18, .13], [-.20, -.26]], null, ridge, 1.6);
      line(g, T, [0, -.38], [0, .42], ridge, 1.8, .9);
      line(g, T, [-.23, -.20], [.23, -.20], ridge, 1.4, .8);
      C(g, T, S, 0, -.02, .105, GOLDC, 1, 2.2, true);
      C(g, T, S, 0, -.02, .045, edge, 1, 1.4, false);
      for (const p of [[-.19, -.33], [.19, -.33], [-.20, .10], [.20, .10]]) C(g, T, S, p[0], p[1], .022, GOLDC, 1, 1.5, true);
    } else if (tl === 'ring') {
      C(g, T, S, 0, 0, .36, fill, 1, 10.0, false);
      C(g, T, S, 0, 0, .36, spine, 1, 2.0, false);
      C(g, T, S, 0, 0, .28, edge, .55, 1.6, false);
      arcA(g, T(0, 0), S * .31, 3.0, edge, .9, 200, 310);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + .4;
        C(g, T, S, Math.cos(a) * .36, Math.sin(a) * .36, .04, GOLDC, 1, 1.4, false);
      }
      if ((it.fx || []).indexOf('rune') >= 0) C(g, T, S, 0, 0, .17, GOLDC, 1, 1.8, false);
    } else if (tl === 'wheel') {
      C(g, T, S, 0, 0, .37, fill, 1, 7.0, false);
      C(g, T, S, 0, 0, .37, spine, 1, 1.9, false);
      C(g, T, S, 0, 0, .27, edge, .55, 1.8, false);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        line(g, T, [Math.cos(a) * .10, Math.sin(a) * .10], [Math.cos(a) * .36, Math.sin(a) * .36], GOLDC, 2.4, .95);
        C(g, T, S, Math.cos(a) * .39, Math.sin(a) * .39, .045, GOLDC, 1, 1.5, true);
      }
      C(g, T, S, 0, 0, .12, GOLDC, 1, 2.0, true);
      C(g, T, S, 0, 0, .05, glow, 1, 1.6, true);
      arcA(g, T(0, 0), S * .33, 2.4, edge, .9, 205, 300);
    } else if (tl === 'bell') {
      poly(g, T, [[-.06, -.20], [-.10, -.06], [-.16, .06], [-.25, .24], [.25, .24], [.16, .06], [.10, -.06], [.06, -.20]], fill, spine, 2.3);
      poly(g, T, [[-.25, .24], [.25, .24], [.22, .30], [-.22, .30]], GOLDC, INK, 1.8);
      C(g, T, S, 0, -.28, .075, GOLDC, 1, 3.0, false);
      C(g, T, S, 0, .34, .05, GOLDC, 1, 2.0, true);
      line(g, T, [-.11, -.03], [-.16, .17], edge, 1.8, .75);
      for (const sx of [-.10, 0, .10]) line(g, T, [sx, -.17], [sx, -.08], ridge, 1.3, .8);
      C(g, T, S, 0, -.04, .035, glow, 1, 1.3, false);
    } else if (tl === 'gourd') {
      E(g, T, S, 0, .15, .22, .18, fill, spine, 2.2);
      E(g, T, S, 0, -.13, .145, .13, fill, spine, 2.2);
      line(g, T, [-.16, .01], [.16, .01], GOLDC, 2.8, .95);
      poly(g, T, [[-.02, -.26], [-.04, -.36], [.05, -.35], [.04, -.26]], [110, 170, 90], INK, 1.4);
      poly(g, T, [[.02, -.32], [.14, -.39], [.10, -.30], [.02, -.29]], [110, 170, 80], INK, 1.2);
      arcA(g, T(-.05, .13), S * .13, 1.8, edge, .8, 205, 300);
      arcA(g, T(-.04, -.15), S * .09, 1.5, edge, .8, 205, 300);
    } else if (tl === 'bottle') {
      poly(g, T, [[-.10, -.36], [.10, -.36], [.10, -.32], [-.10, -.32]], GOLDC, INK, 1.5);
      poly(g, T, [[-.065, -.32], [.065, -.32], [.065, -.18], [-.065, -.18]], fill, spine, 2.0);
      E(g, T, S, 0, .10, .24, .25, fill, spine, 2.3);
      poly(g, T, [[-.17, .33], [.17, .33], [.13, .39], [-.13, .39]], GOLDC, INK, 1.6);
      line(g, T, [-.08, -.30], [-.08, -.18], edge, 1.6, .8);
      arcA(g, T(-.06, .06), S * .13, 1.8, edge, .85, 205, 300);
      C(g, T, S, .10, .12, .05, glow, 1, 1.4, false);
      pline(g, T, [[.02, -.35], [.02, -.47], [-.10, -.56]], [120, 190, 110], 1.8, .95);
      for (const p of [[-.02, -.45], [-.09, -.53], [-.10, -.42]]) poly(g, T, [[p[0], p[1]], [p[0] - .07, p[1] - .04], [p[0] - .02, p[1] - .08]], [150, 220, 130], INK, 1.1);
    } else if (tl === 'bowl') {
      poly(g, T, [[-.34, -.06], [.34, -.06], [.29, .14], [.18, .30], [0, .35], [-.18, .30], [-.29, .14]], fill, spine, 2.3);
      poly(g, T, [[-.34, -.06], [.34, -.06], [.33, .01], [-.33, .01]], GOLDC, INK, 1.7);
      poly(g, T, [[-.16, .34], [.16, .34], [.12, .40], [-.12, .40]], GOLDC, INK, 1.5);
      arcA(g, T(-.02, .02), S * .18, 1.8, edge, .85, 205, 300);
      for (let k = 0; k < 4; k++) line(g, T, [-.24 + k * .16, -.04], [-.22 + k * .15, .10], ridge, 1.3, .65);
      C(g, T, S, 0, -.17, .05, glow, 1, 1.4, false);
    } else if (tl === 'pagoda') {
      poly(g, T, [[-.26, .34], [.26, .34], [.26, .40], [-.26, .40]], fill, spine, 2.0);
      const tiers = [[.24, .27, .22], [.05, .23, .18], [-.14, .19, .14]];
      for (let i = 0; i < 3; i++) {
        const wy = tiers[i][0], rz = tiers[i][1], wd = tiers[i][2];
        poly(g, T, [[-wd * .55, wy - .10], [wd * .55, wy - .10], [wd * .55, wy + .04], [-wd * .55, wy + .04]], fill, spine, 1.8);
        poly(g, T, [[-rz, wy + .04], [rz, wy + .04], [rz * .72, wy + .12], [-rz * .72, wy + .12]], GOLDC, INK, 1.6);
        poly(g, T, [[-rz * .75, wy - .10], [rz * .75, wy - .10], [rz * .45, wy - .16], [-rz * .45, wy - .16]], GOLDC, INK, 1.5);
        line(g, T, [-wd * .2, wy - .06], [-wd * .2, wy + .02], ridge, 1.2, .8);
        C(g, T, S, 0, i === 0 ? wy - .25 : wy - .20, .028, edge, 1, 1.2, false);
      }
      line(g, T, [0, -.28], [0, -.46], GOLDC, 3.0, 1);
      C(g, T, S, 0, -.47, .05, GOLDC, 1, 2.0, true);
    } else if (tl === 'pearl') {
      const o = T(0, 0);
      disc(g, o, S * .34, glow, .5);
      disc(g, o, S * .27, fill, 1);
      circle(g, o, S * .27, spine, .95, 2.3);
      disc(g, T(-.08, -.09), S * .075, edge, .9);
      disc(g, T(-.12, -.12), S * .03, [255, 255, 255], .95);
      C(g, T, S, 0, 0, .36, glow, .75, 1.8, false);
      arcA(g, T(0, 0), S * .35, 2.2, GOLDC, .7, 200, 300);
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + .3;
        const p = T(Math.cos(a) * .43, Math.sin(a) * .43);
        spark(g, p, a, S * .10, S * .05, [255, 246, 214], .85);
      }
    } else if (tl === 'fan') {
      const ox = 0, oy = .34, a0 = -152 * Math.PI / 180, a1 = -28 * Math.PI / 180, R = .64;
      const pts = [[ox, oy]];
      for (let i = 0; i < 15; i++) { const a = a0 + (a1 - a0) * i / 14; pts.push([ox + Math.cos(a) * R, oy + Math.sin(a) * R]); }
      poly(g, T, pts, fill, spine, 2.2, .96);
      for (let i = 0; i < 9; i++) { const a = a0 + (a1 - a0) * i / 8; line(g, T, [ox, oy], [ox + Math.cos(a) * R * .96, oy + Math.sin(a) * R * .96], GOLDC, 1.7, .9); }
      const arcPts = [];
      for (let i = 0; i < 15; i++) { const a = a0 + (a1 - a0) * i / 14; arcPts.push([ox + Math.cos(a) * R, oy + Math.sin(a) * R]); }
      pline(g, T, arcPts, edge, 2.2, .95);
      poly(g, T, [[-.045, oy], [.045, oy], [.035, oy + .15], [-.035, oy + .15]], hcol, INK, 1.4);
      C(g, T, S, ox, oy + .17, .04, GOLDC, 1, 1.8, false);
      line(g, T, [ox, oy], [ox - .30, oy - .40], ridge, 1.4, .7);
    } else if (tl === 'mirror') {
      poly(g, T, [[-.045, .16], [.045, .16], [.035, .42], [-.035, .42]], hcol, INK, 1.5);
      C(g, T, S, 0, .43, .055, GOLDC, 1, 2.0, false);
      C(g, T, S, 0, -.12, .31, GOLDC, 1, 8.0, false);
      C(g, T, S, 0, -.12, .31, spine, 1, 2.0, false);
      C(g, T, S, 0, -.12, .23, fill, 1, 1.8, true);
      arcA(g, T(0, -.12), S * .18, 2.0, edge, .9, 205, 300);
      pline(g, T, [[-.13, -.05], [-.04, -.15], [.05, -.18]], [255, 255, 255], 1.6, .6);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; C(g, T, S, Math.cos(a) * .31, -.12 + Math.sin(a) * .31, .025, hband, 1, 1.5, true); }
    } else if (tl === 'cover') {
      poly(g, T, [[-.07, -.28], [.07, -.28], [.12, -.16], [.20, .04], [.28, .24], [-.28, .24], [-.20, .04], [-.12, -.16]], fill, spine, 2.3);
      poly(g, T, [[-.28, .24], [.28, .24], [.25, .31], [-.25, .31]], GOLDC, INK, 1.8);
      C(g, T, S, 0, -.34, .07, GOLDC, 1, 2.6, true);
      for (const sx of [-.14, 0, .14]) line(g, T, [sx, -.14], [sx * 1.5, .20], ridge, 1.4, .7);
      arcA(g, T(-.05, -.02), S * .16, 1.8, edge, .85, 205, 300);
      for (const k of [-1, 1]) C(g, T, S, k * .19, .36, .04, GOLDC, 1, 1.6, false);
    } else if (tl === 'sack') {
      poly(g, T, [[-.12, -.26], [.12, -.26], [.18, -.14], [.25, .04], [.22, .24], [.10, .36], [-.10, .36], [-.22, .24], [-.25, .04], [-.18, -.14]], fill, spine, 2.3);
      poly(g, T, [[-.14, -.30], [.14, -.30], [.10, -.22], [-.10, -.22]], GOLDC, INK, 1.6);
      line(g, T, [-.17, -.16], [.17, -.16], GOLDC, 2.6, .95);
      for (const k of [-1, 1]) pline(g, T, [[k * .04, -.14], [k * .10, -.04], [k * .06, .12]], ridge, 1.5, .75);
      arcA(g, T(-.04, .10), S * .15, 1.8, edge, .8, 205, 300);
      pline(g, T, [[.20, .02], [.34, 0], [.42, .06]], glow, 2.0, .75);
      pline(g, T, [[.18, .10], [.30, .12], [.38, .18]], glow, 1.6, .65);
    } else if (tl === 'rope') {
      const loops = [[.32, .18, 0, .12], [.27, .15, .06, -.02], [.22, .13, -.04, -.14]];
      for (const lp of loops) {
        const pts = [];
        for (let k = 0; k <= 30; k++) { const a = TAU * k / 30; pts.push([lp[2] + lp[0] * Math.cos(a), lp[3] + lp[1] * Math.sin(a)]); }
        pline(g, T, pts, spine, 7.5, 1);
        pline(g, T, pts, fill, 4.2, 1);
      }
      poly(g, T, [[.18, -.16], [.32, -.20], [.36, -.06], [.24, -.02]], GOLDC, INK, 1.5);
      pline(g, T, [[.30, -.12], [.42, -.02], [.46, .10]], fill, 5.0, 1);
      for (const k of [-1, 0, 1]) pline(g, T, [[.44, .12], [.46 + k * .04, .24]], GOLDC, 2.0, .9);
    } else if (tl === 'ribbon') {
      const top = [], bot = [];
      for (let i = 0; i < 22; i++) {
        const t = -0.50 + i * (1.0 / 21);
        const y = .18 * Math.sin(t * 5.2 + .4);
        top.push([t, y - .09 * Math.cos(t * 2.0)]);
        bot.push([t, y + .09 * Math.cos(t * 2.0)]);
      }
      poly(g, T, top.concat(bot.slice().reverse()), fill, spine, 2.1, .95);
      const top2 = [], bot2 = [];
      for (let i = 0; i < 18; i++) {
        const t = -0.44 + i * (.88 / 17);
        const y = .20 * Math.sin(t * 4.4 + 2.2) + .10;
        top2.push([t, y - .05]); bot2.push([t, y + .05]);
      }
      poly(g, T, top2.concat(bot2.slice().reverse()), [220, 96, 80], spine, 1.6, .85);
      pline(g, T, top, edge, 2.0, .9);
      for (const p of [[.28, -.24, .07], [-.30, -.18, .05], [.34, .20, .05]]) {
        const q = T(p[0], p[1]);
        spark(g, q, .5, S * p[2], S * p[2] * .5, [255, 230, 170], .9);
      }
    } else if (tl === 'whisk') {
      grip(g, T, S, hcol, hband, pm, -.55, -.24, .042);
      C(g, T, S, -.24, 0, .065, GOLDC, 1, 2.4, false);
      for (let k = 0; k < 9; k++) {
        const yy = (k - 4) * .022;
        const pts = [[-.21, yy * .4], [-.02, yy * .8], [.18, yy * 1.6], [.36, yy * 2.8], [.48 - Math.abs(k - 4) * .025, yy * 3.8]];
        pline(g, T, pts, k % 2 ? spine : fill, 3.4, .95);
        pline(g, T, pts.slice(1), edge, 1.1, .65);
      }
      const arch = [T(-.02, 0)];
      for (let k = 0; k < 5; k++) { const a = -.6 + k * .3; arch.push(T(.06 + Math.cos(a) * .10, Math.sin(a) * .12)); }
      for (let i = 0; i + 1 < arch.length; i++) lineW(g, arch[i], arch[i + 1], GOLDC, 1.6, .8);
    } else if (tl === 'banner') {
      grip(g, T, S, hcol, hband, pm, -.55, -.30, .04);
      shaft(g, T, hcol, hband, -.32, .46, .035, [-.26, .42]);
      poly(g, T, [[0, .04], [.34, .02], [.40, .12], [.34, .22], [.40, .32], [0, .34]], fill, spine, 2.0, .94);
      pline(g, T, [[.03, .07], [.32, .06], [.35, .12], [.32, .18], [.35, .24], [.32, .29], [.03, .30]], edge, 1.5, .85);
      C(g, T, S, .17, .18, .075, GOLDC, 1, 1.8, false);
      line(g, T, [.17, .13], [.17, .23], GOLDC, 1.8, .9);
      line(g, T, [.12, .18], [.22, .18], GOLDC, 1.8, .9);
      for (const k of [-.05, 0, .05]) pline(g, T, [[.34, .32], [.34 + k, .42]], GOLDC, 1.6, .9);
    } else if (tl === 'chakram') {
      C(g, T, S, 0, 0, .32, fill, 1, 6.0, false);
      C(g, T, S, 0, 0, .32, spine, 1, 1.8, false);
      C(g, T, S, 0, 0, .22, edge, .55, 1.4, false);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + .45;
        poly(g, T, [[Math.cos(a) * .33, Math.sin(a) * .33], [Math.cos(a + .18) * .50, Math.sin(a + .18) * .50], [Math.cos(a - .16) * .42, Math.sin(a - .16) * .42]], fill, spine, 1.8);
        const q = T(Math.cos(a) * .32, Math.sin(a) * .32);
        spark(g, q, a, S * .14, S * .06, edge, .75);
      }
      C(g, T, S, 0, 0, .07, GOLDC, 1, 2.0, true);
    } else if (tl === 'bone_nail') {
      grip(g, T, S, hcol, hband, pm, -.55, -.30, .045);
      poly(g, T, [[-.30, -.05], [.40, -.028], [.56, 0], [.40, .028], [-.30, .05]], fill, spine, 1.9);
      for (const sx of [-.18, -.04, .10, .24]) {
        C(g, T, S, sx, 0, .045, GOLDC, 1, 1.5, false);
        line(g, T, [sx - .02, -.026], [sx + .02, .026], GOLDC, 1.3, .8);
      }
      C(g, T, S, -.31, 0, .065, GOLDC, 1, 2.0, false);
    } else {
      poly(g, T, [[-.40, 0], [0, -.14], [.50, 0], [0, .14]], fill, spine, 2.0);
      line(g, T, [-.30, 0], [.42, 0], ridge, 1.6, .9);
    }
    drawFx(g, it, T, S);
  }

  // 在 ctx 上按 128 格整格绘制（size=128 为 1:1）；centered 居中、twin 双持、其余沿 -0.62 rad 轴
  function drawWeapon(g, item, cx, cy, size, angle) {
    if (!g) return;
    const it = (typeof item === 'number') ? byNo[item] : item;
    if (!it) return;
    const sc = it.scale || 1;
    const sz = size == null ? TILE : size;
    g.save();
    g.translate(cx || 0, cy || 0);
    g.rotate(angle || 0);
    g.scale(sz / TILE, sz / TILE);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (it.centered) {
      shape(g, it, 96 * sc, 0);
    } else if (it.twin) {
      const S = 90 * sc * .8;
      shape(g, it, S, -.62 + .42);
      shape(g, it, S, -.62 - .42);
    } else {
      shape(g, it, 90 * sc, -.62);
    }
    g.restore();
  }
  function stampWeapon(g, no, cx, cy, size, angle) { drawWeapon(g, byNo[no], cx, cy, size, angle); }

  return {
    items, byNo, byGroup, TILE, COLS, ROWS, LEN, TIP_K,
    itemsOf, pickBlades, pickFoe, pickKing, drawWeapon, stampWeapon
  };
})();
