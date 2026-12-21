# -*- coding: utf-8 -*-
"""G3：第 5–9 卷 40 + 人参果树精/铁扇炉灵 2 = 42 个角色。"""
from gen_a import S

# 群像成员（不单独出图）
S1 = S('shuizu_1', '水族妖兵·鲤', kind='beast', animal='fish', fur='#7fc9dd', hair='#3a7a8a',
       outfit='armor', c1='#3a7a8a', c2='#c9d6e2', prop='trident', expr='angry')
S2 = S('shuizu_2', '水族妖兵·虾', kind='beast', animal='fish', fur='#e08a6a', hair='#a85a3a',
       outfit='armor', c1='#c05a3a', c2='#d9a24a', prop='spear', expr='fierce')
S3 = S('shuizu_3', '水族妖兵·蟹', kind='beast', animal='fish', fur='#8a9a5a', hair='#5a6a3a',
       outfit='armor', c1='#6a7a3a', c2='#c9d6e2', prop='shield', expr='angry')
A1 = S('anuojaye_1', '阿傩', skin='#ffd2ae', hair_style='bald', outfit='kasaya',
       c1='#e8b84a', c2='#c0392b', expr='calm', extras=('beads',))
A2 = S('anuojaye_2', '伽叶', skin='#ffd2ae', hair_style='bald', outfit='kasaya',
       c1='#d9a24a', c2='#8a3a2a', expr='calm', extras=('beads',))

SPECS = [
    # ---------- 第 5 卷 · 盘丝 ----------
    S('zhizhujing', '蜘蛛精', gender='f', skin='#ffe0c4', hair='#2b2230', hair_style='long',
      headgear='flower', outfit='dress', c1='#7a3a6a', c2='#d9a24a', expr='smile',
      extras=('spiderlegs',)),
    S('baiyanmojun', '百眼魔君', skin='#e0c04a', hair='#8a6a2a', hair_style='topknot',
      headgear='taoist', outfit='taoist', c1='#d9b84a', c2='#8a6a2a', prop='sword',
      expr='fierce', extras=('many_eyes',)),
    S('wugongjing', '蜈蚣精', skin='#c9a24a', hair='#6a4a2a', outfit='armor',
      c1='#8a6a3a', c2='#3a2a1a', prop='trident', expr='fierce', extras=('spiderlegs',)),
    S('xiaozuanfeng', '小钻风', skin='#b9d8a2', hair='#3a5a2a', hair_style='bun',
      outfit='robe', c1='#5a8a4a', c2='#3a4a2a', prop='flag', expr='grin'),
    S('qingshi', '青狮', kind='beast', animal='lion', fur='#4a8a6a', hair='#2f6a4a',
      outfit='armor', c1='#3a7a5a', c2='#d9a24a', expr='fierce', extras=('mane',)),
    S('baixiang', '白象', kind='beast', animal='elephant', fur='#e8e4da', hair='#b9b2a6',
      outfit='armor', c1='#c9d6e2', c2='#8a6a4a', expr='calm'),
    S('dapeng', '大鹏', kind='beast', animal='eagle', fur='#d9a24a', hair='#8a5a22',
      outfit='armor', c1='#d9a24a', c2='#3a2a1a', prop='spear', expr='fierce',
      extras=('wings',)),
    S('sanmoheji', '三魔合击', kind='group', members=('qingshi', 'baixiang', 'dapeng'),
      c1='#3a7a5a', c2='#d9a24a', accent='#e8b84a'),

    # ---------- 第 6 卷 · 灭法 ----------
    S('bailujing', '白鹿精', kind='beast', animal='deer', fur='#e8e4da', hair='#b9b2a6',
      horn='antler', headgear='taoist', outfit='taoist', c1='#e8e4da', c2='#8a6a4a',
      prop='whisk', expr='calm'),
    S('guozhang', '国丈', skin='#ffd2ae', hair='#e8e4da', hair_style='topknot',
      headgear='hat', outfit='robe', c1='#8a3a2a', c2='#d9a24a', prop='whisk',
      expr='calm', beard='long'),
    S('laoshujing', '金鼻白毛老鼠精', gender='f', kind='beast', animal='mouse',
      fur='#f2f0ea', hair='#ffffff', headgear='flower', outfit='dress',
      c1='#f4c3cf', c2='#d9a24a', expr='smile'),
    S('yaodaoguoshi', '妖道国师', skin='#c9a88a', hair='#2a2028', hair_style='topknot',
      headgear='taoist', outfit='taoist', c1='#2f3a4a', c2='#8a6a2a', prop='whisk',
      expr='angry', beard='short', beard_color='#2a2028'),
    S('huanyiseng', '换衣僧', skin='#ffd2ae', hair_style='bald', outfit='kasaya',
      c1='#8a6a3a', c2='#d9a24a', prop='scroll', expr='calm'),
    S('baojijing', '豹子精', kind='beast', animal='leopard', fur='#d9b84a', hair='#8a6a2a',
      outfit='armor', c1='#c9a24a', c2='#3a2a1a', prop='spear', expr='fierce'),
    S('zheyuelianhuandong', '折岳连环洞', kind='object', object='cave',
      c1='#8a7a5a', c2='#5a4a3a', accent='#c9a24a'),
    S('sanshiguangtian', '三事归天', skin='#ffd2ae', hair='#2b2230', hair_style='topknot',
      headgear='taoist', outfit='taoist', c1='#c9d6e2', c2='#8a6a4a', prop='talisman',
      expr='calm', beard='long'),

    # ---------- 第 7 卷 · 金平 ----------
    S('huangshijing', '黄狮精', kind='beast', animal='lion', fur='#d9b84a', hair='#a8823a',
      outfit='armor', c1='#d9a24a', c2='#3a2a1a', prop='blade', expr='fierce',
      extras=('mane',)),
    S('jiuqupanhuandong', '九曲盘桓洞', kind='object', object='cave',
      c1='#3f7a6a', c2='#2f5a4a', accent='#9fd8cf'),
    S('bihandawang', '辟寒大王', kind='beast', animal='rhino', fur='#4a7a9a', hair='#2f5a7a',
      horn='one', outfit='armor', c1='#2f5a7a', c2='#c9d6e2', prop='blade', expr='fierce'),
    S('bishudawang', '辟暑大王', kind='beast', animal='rhino', fur='#c0392b', hair='#8a2a22',
      horn='one', outfit='armor', c1='#a8322a', c2='#e0a832', prop='spear', expr='fierce'),
    S('bichendawang', '辟尘大王', kind='beast', animal='rhino', fur='#c9a24a', hair='#8a6a2a',
      horn='one', outfit='armor', c1='#a8823a', c2='#5a4a2a', prop='sword', expr='fierce'),
    S('xuanyingdong', '玄英洞', kind='object', object='cave',
      c1='#4a4458', c2='#2a2434', accent='#8a7aa8'),
    S('sanxiheli', '三犀合力', kind='group',
      members=('bihandawang', 'bishudawang', 'bichendawang'),
      c1='#4a7a9a', c2='#c9a24a', accent='#e8b84a'),
    S('yutujing', '玉兔精', gender='f', skin='#ffe0c4', hair='#2b2230', hair_style='bun',
      headgear='flower', outfit='dress', c1='#f4c3cf', c2='#d9a24a', prop='pestle',
      expr='smile'),

    # ---------- 第 8 卷 · 灵山 ----------
    S('kouyuanwaiyuan', '寇员外冤', skin='#d8d2c6', hair='#8a8276', hair_style='short',
      headgear='hat', outfit='ghost', c1='#8a8276', c2='#4a443a', expr='sad',
      beard='long', extras=('aura',)),
    S('diyongfuren', '地涌夫人', gender='f', skin='#ffe0c4', hair='#2b2230', hair_style='long',
      headgear='flower', outfit='dress', c1='#c9a24a', c2='#3a6a5a', expr='smile'),
    S('wudichuan', '无底船', kind='object', object='boat', c1='#a87a4a', c2='#8a5a3a',
      accent='#e8b84a'),
    S('jindingdaxian', '金顶大仙', skin='#ffd2ae', hair='#e8e4da', hair_style='topknot',
      headgear='crown', outfit='taoist', c1='#d9a24a', c2='#c0392b', prop='whisk',
      expr='calm', beard='long', halo=True),
    S('anuojaye', '阿傩伽叶', kind='group', members=('anuojaye_1', 'anuojaye_2'),
      c1='#e8b84a', c2='#c0392b', accent='#e8b84a'),
    S('wuzizhenjing', '无字真经', kind='object', object='scroll_blank', accent='#e8b84a'),
    S('hufajingang', '护法金刚', skin='#c9a24a', hair='#2a2028', headgear='helmet',
      outfit='armor', c1='#8a6a3a', c2='#c0392b', prop='hammer', expr='fierce'),

    # ---------- 第 9 卷 · 归真 ----------
    S('laoyuan', '老鼋', kind='beast', animal='turtle', fur='#8aa06a', hair='#6a8050',
      outfit='robe', c1='#7a905a', c2='#c9a24a', expr='calm', extras=('shell', 'water')),
    S('jiuqushuizhen', '九曲水阵', kind='object', object='water_array', outfit='ghost',
      c1='#4f8fa8', c2='#c9e8ef', accent='#7fc9dd'),
    S('shuizuyaobing', '水族妖兵', kind='group',
      members=('shuizu_1', 'shuizu_2', 'shuizu_3'), c1='#3a7a8a', c2='#c9d6e2',
      accent='#7fc9dd'),
    S('xunheyeacha', '巡河夜叉', skin='#5a9a8a', hair='#2a4a4a', hair_style='mane',
      outfit='armor', c1='#2f6a6a', c2='#c9a24a', prop='trident', expr='fierce',
      extras=('water',)),
    S('laoyuanzhenshen', '老鼋真身', kind='beast', animal='turtle', fur='#3a5a3a',
      hair='#2a4a2a', outfit='robe', c1='#2f4a2f', c2='#7a5a2a', expr='fierce',
      extras=('shell', 'water', 'scales')),
    S('jingjuanluoshui', '经卷落水', kind='object', object='scroll_fall', accent='#e8b84a'),
    S('bujing', '补经', kind='object', object='scroll_mend', accent='#8a5a3a'),
    S('wuxiangxinmo', '无相心魔', kind='object', object='heart_demon', accent='#8a7aa8'),
    S('laoyuanshijing', '老鼋湿经', kind='beast', animal='turtle', fur='#6a8a5a',
      hair='#4a6a3a', outfit='robe', c1='#5a7a4a', c2='#a07a3a', prop='scroll',
      expr='sad', extras=('shell', 'water')),

    # ---------- 副本首领 ----------
    S('renshenshujing', '人参果树精', kind='object', object='tree', c1='#8a5a3a',
      c2='#5da35c', accent='#e8b84a'),
    S('tieshanluling', '铁扇炉灵', kind='object', object='furnace', c1='#8a3a2a',
      c2='#3a2a2a', accent='#ffb347'),
]

ALL = {p['id']: p for p in SPECS}
ALL.update({p['id']: p for p in (S1, S2, S3, A1, A2)})
