#!/usr/bin/env python3
"""西行组曲。python3 -B tools/music/score.py [--only camp] [--jobs 8]

谱行：场景、地点、曲名、速度、主音（小写羽调）、主奏与应答、力度型、两句五声动机。
0 为主音，5 为高八度；力度型 0 散、1 行、2 舞、3 战。原有短版脚本仅用于历史版本。
"""
import argparse
import json
import random
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent))
import music_synth as synth

SR = synth.SR = 24000
VOICES = dict(d='竹笛', x='箫', e='二胡', p='琵琶', z='古筝', q='古琴', b='编钟')
PAGES = '''
camp 营地首页 一路向西·启程 76 D zd 1 03215432
atlas 取经图 山河舆图 84 D xz 1 03452563
prep 战前整备 临阵整装 92 a pq 2 00312431
team 西行队伍 师徒同行 80 G dz 1 23014532
bag 装备 行囊器物 88 E zb 1 13203542
profile 我的 行者手记 72 D qx 0 32013120
cloud 云存档 云端远游 70 a bx 0 53042310
recovery 续关 劫后重振 78 e qe 1 02103453
settleWin 胜利结算 已渡 96 D bd 2 03545675
settleFail 失败结算 回营 76 a xq 0 42310231
inn 客栈 歇脚处 96 G dp 2 24031543
sign 签到 晨起小步 90 C zd 1 01353421
activity 活跃 勤勉收获 100 F pd 2 31324564
offline 离线收益 午睡闲时 68 G qx 0 30123201
dungeon 历练 试炼场 102 a pe 2 30310432
dungeonWin 历练告捷 小捷 96 D dz 2 13532453
dungeonFail 副本中断 再战 82 e eq 1 32431021
world 万象 奇宝阁 88 E pb 1 12305463
gacha 寻宝 乾坤袋 92 D bz 2 02536543
wardrobe 时装 织女云裳 76 G zx 0 21435243
codex 西游图鉴 旧卷新读 68 C qb 0 03102531
market 市集 巷口吆喝 108 D pd 2 30431235
setCodex 套装图鉴 九色纹 82 F bz 1 20435462
forge 锻造 炉火正红 106 e pb 2 03023143
title 标题 万里一念 78 D xd 1 03523465
start 启程 白马踏春 98 G dp 2 02314563
login 登录 檐下候雨 72 C zx 0 14235321
battle 战斗 妖风起 116 a ep 3 01032435
boss 妖王 卷末试炼 132 e pe 3 30354132
dungeonBoss 副本首领 石门震 128 d bp 3 50103463
hero1 唐僧 慈航一叶 72 C xb 0 03213521
hero2 孙悟空 纵云霄 114 D pd 2 05343576
hero3 猪八戒 耙下好梦 94 F pq 2 21203143
hero4 沙悟净 流沙静 76 g eq 1 31023420
rescue 救援 援手破阵 114 D de 3 03562345
dry 枯竭 风过旱川 68 e xq 0 31021320
repair 修复 补天一线 88 G zp 1 02132543
finale 终章 八十一程归来 76 D ed 1 03524310
'''

LANDS = '''
双叉岭 晓竹 88 D dz 1 02354312
两界山 松际闻猿 92 G dp 1 30235465
五行山 石上新芽 82 e dq 1 01324531
高老庄 篱外炊烟 98 F dp 2 21302432
流沙河 飞沙逐浪 84 a dx 1 43215320
黄风岭 逆风行 100 d dp 2 03231543
白虎岭 林深月白 78 g de 1 53124320
蛇盘山 涧水回环 86 E dz 1 12435310
波月洞 月入山门 80 a db 1 34201352
宝象国 绛旗招 104 F pd 2 03132456
平顶山 双峰对 112 d pe 2 31034132
乌鸡国 井底余烬 98 g px 2 12034310
莲花洞 葫中火 110 a pb 2 02435231
翠云山 借风 100 D pz 2 32541354
号山 烽烟急 118 e pe 3 03041235
火云洞 三昧燎原 124 d pd 3 33012453
黑水河 寒潭 72 e xq 0 43103210
车迟国 法坛雨 86 a xb 1 03245410
通天河 回望长流 76 d xe 1 03524321
金兜山 岚起 80 g xp 1 21032541
毒敌山 夜渡 74 a xq 0 41320310
琵琶洞 弦外潮声 84 e xp 1 32104231
西梁女国 桃花未寄 74 F ez 0 23543124
子母河 水中双影 78 D ex 1 12453213
落胎泉 滴露成珠 70 a ez 0 54231532
解阳山 疏雨初晴 80 G ed 1 23453135
花果山 故园春 92 D ep 2 13546352
落伽山 一枝净柳 72 C eb 0 35421302
小雷音前 暮色微凉 76 g ex 1 21432103
小雷音寺 梦里梵声 82 d eb 1 35143201
盘丝洞 暗结 80 e qp 1 04120321
黄花观 影壁 84 a px 1 10324210
狮驼岭 鸦阵 98 d qe 2 03321432
狮驼国 城下骨 96 g ep 2 42031321
比丘国 城南薄雾 70 d xz 0 30423101
无底洞 无灯 66 e qx 0 20104321
灭法国 弥望 72 g xe 0 31204130
隐雾山 失径 68 a xq 0 40321032
凤仙郡 雨意 76 C zx 0 13025431
玉华县 满街春 102 G dp 2 23135432
金平府 灯市踏歌 110 D pd 2 02435653
青龙山 闹元宵 114 F db 2 31350243
天竺国 抛彩 106 C zd 2 14323564
铜台府 铜声初动 78 F bq 1 03250312
凌云渡 浮舟 72 D bx 0 02543123
灵山脚下 山门 68 C bq 0 03052130
雷音寺 金声 74 G be 1 35120354
藏经阁 尘光 66 D bz 0 25031420
大雷音 万壑鸣 80 F bd 1 05324135
灵山 见性 70 C bx 0 03215032
燃灯佛塔 长明 72 G bz 0 15340231
通天河畔 旧渡口 78 D ex 1 03524132
河心 月照来时 72 a xz 0 05321430
河底 沉沙拾遗 70 e qe 0 30214521
晒经石 书痕 76 D zd 1 03521342
'''

DUELS = '''
收徒 杖击山鸣 118 d dp 3 03014352
火云 丹焰阵 130 e pe 3 30203154
黑水 玄涛 116 a xp 3 04312430
女儿 断红绫 112 d ep 3 25431243
盘丝 伏网 126 g pq 3 10303541
灭法 破翳 120 e xe 3 41023413
金平 夺灯 132 D dp 3 30532456
灵山 震坛 124 a bp 3 50313245
归真 末劫 136 d ed 3 03524231
破尘 一线开 100 a qp 2 01303243
穿林 追影 104 e dp 2 23104352
踏浪 潮头 108 d xe 2 31235421
裂石 崩岩 110 g pq 2 03104325
破军 雁翅阵 114 a ep 3 30134523
惊雷 霹雳弦 118 e pb 3 00352314
摧城 关山急 120 d pd 3 31035412
凌霄 云中斗 124 G de 3 05234653
伏魔 镇妖印 126 g bp 3 50324312
逆鳞 龙吟 130 a ed 3 43032541
劈天 分海 134 e pe 3 03413562
无相 极境 138 d be 3 05341325
'''


def catalog():
    stages = json.loads(subprocess.check_output(['node', '-e',
        'global.window=global;global.XY={};require("./demo/js/data.js");console.log(JSON.stringify(XY.STAGES))'], cwd=ROOT))
    tracks = {line.split()[0]: line.split()[1:] for line in PAGES.strip().splitlines()}
    maps = {}
    for i, line in enumerate(LANDS.strip().splitlines(), 1):
        key = f'map{i:02}'
        tracks[key] = line.split()
        maps[tracks[key][0]] = key
    assert set(maps) == {s['name'] for s in stages}
    for i, line in enumerate(DUELS.strip().splitlines(), 1):
        tracks[f'boss{i}' if i <= 9 else f'tier{i-9}'] = line.split()
    assert len(set(row[-1] for row in tracks.values())) == len(tracks) == 114
    return tracks, {s['id']: maps[s['name']] for s in stages}


@lru_cache(maxsize=512)
def sample(voice, midi, ticks):
    rng = np.random.default_rng(ord(voice)*1000000 + midi*1000 + ticks)
    dur = ticks / 100
    if voice in 'dx':
        return synth.flute(midi, dur, rng, vib=5.7 if voice == 'd' else 4.2,
                           breath=.05 if voice == 'd' else .13)
    if voice == 'e':
        return synth.erhu(midi, dur, rng, 1.35, slide_from=midi-1 if dur > .55 else None)
    if voice == 'b':
        return synth.bell(midi, 4, rng, .67)
    if voice == 't':
        return synth.drum(144, 55, .52, rng)
    if voice == 'm':
        return synth.muyu(680, rng)
    # 拨弦：精确基频叠加拨片瞬态；高次泛音比基频更快消退。
    decay, brightness = {'p': (5.1, .85), 'q': (1.55, .42), 'z': (2.65, .68)}[voice]
    t = np.arange(int(5.8*SR/decay)) / SR
    phase = 2*np.pi*synth.hz(midi)*t
    y = np.zeros_like(t)
    for k in range(1, 10):
        y += brightness**(k-1)*np.sin(phase*k*(1+.00003*k*k))*np.exp(-t*decay*(1+.25*k))
    y += rng.normal(0, .095, len(t))*np.exp(-t*260)
    return synth.norm(y*np.minimum(1, t*480), .75)


RHYTHMS = [((0, 3, 6), (0, 4), (1, 4, 5), (0, 2, 5)),
           ((0, 2, 3, 5), (0, 3, 4, 6), (0, 2, 4), (1, 2, 4, 7)),
           ((0, 1, 3, 4, 6), (0, 2, 3, 5, 6), (0, 3, 4, 5, 7), (0, 1, 2, 4)),
           ((0, 1, 2, 3, 5, 6), (0, 2, 3, 4, 6), (0, 1, 3, 5, 7), (0, 1, 2, 4, 5, 6, 7))]


def render(item):
    key, (place, name, tempo, tonic, voices, energy, motif) = item
    bpm, drive = int(tempo), int(energy)
    seed = int(motif)
    rng = random.Random(seed)
    minor = tonic.islower()
    root = dict(C=60, D=62, E=64, F=65, G=55, A=57)[tonic.upper()]
    scale = (0, 3, 5, 7, 10) if minor else (0, 2, 4, 7, 9)
    backing = 'p' if drive >= 2 else 'z'
    fallback = ('boss' if key.startswith('boss') or key == 'dungeonBoss' else
                'battle' if key.startswith(('tier', 'map')) or key == 'battle' else
                'inn' if key in 'inn sign activity offline dungeon dungeonWin dungeonFail world gacha wardrobe codex market setCodex forge'.split() else 'camp')
    length = 205 if key == 'finale' else 108 if fallback in ('boss', 'battle') else 80
    bars = 4 * round(length*bpm/960)
    step = 30/bpm
    n = round(bars*8*step*SR)
    mix = np.zeros(n+5*SR, np.float32)

    def play(v, at, degree, vel, span=2):
        midi = root + 12*(degree//5) + scale[degree%5]
        if v == 'd' and midi < 62:
            midi += 12
        if v == 'x':
            midi -= 12 if root >= 62 else 0
        tone = sample(v, midi, round((span*step+.055)*100) if v in 'dex' else 0)
        pos = round((at*step+rng.uniform(.002, .017))*SR)
        mix[pos:pos+len(tone)] += tone * (vel*rng.uniform(.91, 1.06))

    a, b = list(map(int, motif[:4])), list(map(int, motif[4:]))
    rhythms = rng.sample(RHYTHMS[drive], 4)
    harmony = rng.choice([(0, -1, -2, -2), (0, -2, 1, -1), (0, 2, -1, -2), (0, -1, 1, -2)])
    for bar in range(bars):
        phrase, j = divmod(bar, 4)
        base = bar*8
        # 四小节问答；中段反行、移位，疏奏后双声再现，末句留属音引回。
        section = min(5, phrase*6//(bars//4))
        response = section in (2, 3) or (section == 1 and j > 1)
        lead, echo = voices[::-1] if response else voices
        line = [a, b, a[1:]+b[:1], b[::-1]][j]
        if section == 2:
            line = [5-i for i in line]
        elif section == 3:
            line = line[::-1]
        shift = (0, 1, 0, -1, 1, 0)[section] + (phrase%2 if j in (1, 2) else 0)
        bass = harmony[j] if not response else (0, 2, 1, -1)[j]
        if bar == bars-1:
            bass = 0
        play('q', base, bass-10, .47)
        rhythm = rhythms[(j + phrase//2)%4]
        if j == 3:
            rhythm = (0, 2, 4) if section != 3 else (0, 3)
        elif section == 3:
            rhythm = (0, 4)
        for i, t in enumerate(rhythm):
            d = line[i%4]+shift
            span = (rhythm[i+1] if i+1 < len(rhythm) else 8)-t
            if j == 3 and t == rhythm[-1]:
                d = 0 if bar == bars-1 or phrase%2 else 3
            play(lead, base+t, d, .61 if i else .73, span)
            if lead == 'p' and span >= 3:
                for r in range(1, 5):
                    play('p', base+t+r*.44, d, .36-.035*r)
            if section == 4 and i == 0:
                play(echo, base+t, d-2, .32, 3)
        if j%2 or section == 3:
            play(echo, base+5, b[j]-3, .32, 2)
            play(echo, base+7, 3 if bar == bars-1 else a[j], .23, 1)
        figure = (0, 3, 5, 7, 5, 3, 7, 5) if phrase%2 else (0, 5, 3, 5, 7, 5, 3, 2)
        for t in range(0, 8, 1 if drive >= 2 and section != 3 else 2):
            play(backing, base+t, bass-5+figure[t], .18 if t%2 else .24)
        if not j:
            play('b', base, -5 if minor else 5, .31)
        if drive and section != 3:
            for t in ((2, 6) if drive > 1 else (6,)):
                play('m', base+t, 0, .13)
            if drive >= 2:
                for t in ((0, 3, 4, 7) if drive == 3 else (0, 4)):
                    play('t', base+t, 0, .48 if not t else .26)
                if j == 3:
                    for t in (6, 6.5, 7.5):
                        play('t', base+t, 0, .21)

    mix[:len(mix)-n] += mix[n:]
    mix = mix[:n]
    # 环形早期反射和弥散尾响，末拍余音保留到下轮。
    ir = np.random.default_rng(seed).standard_normal(SR*2)
    ir *= np.exp(-np.arange(len(ir))*(3.1+drive)/SR)
    ir[:900] = 0
    wet = signal.oaconvolve(mix, synth.norm(ir, 1).astype(np.float32))
    wet[:len(wet)-n] += wet[n:]
    mix += wet[:n] * ((.26-.04*drive)*np.std(mix)/np.std(wet))
    mix = .79*np.tanh(mix*(.16/np.std(mix)))
    path = ROOT/'demo/assets/music'/f'{key}.mp3'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '32k', str(path)], input=mix.astype('<f4').tobytes(), check=True)
    inst = [VOICES[v] for v in dict.fromkeys(voices+backing+'qb')]
    if drive:
        inst.append('木鱼')
    if drive >= 2:
        inst.append('堂鼓')
    return dict(page=place, title=place+' · '+name, bpm=bpm, root=root,
                mode=tonic.upper()+(' 羽五声' if minor else ' 宫五声'), loopSec=round(n/SR, 3),
                instruments=','.join(inst), synth=fallback)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--only')
    parser.add_argument('--jobs', type=int, default=8)
    args = parser.parse_args()
    tracks, maps = catalog()
    if args.only:
        print(render((args.only, tracks[args.only])))
    else:
        with ProcessPoolExecutor(args.jobs) as pool:
            scenes = dict(zip(tracks, pool.map(render, tracks.items())))
        manifest = dict(version=2, base='assets/music/', ext='.mp3', maps=maps, scenes=scenes)
        data = json.dumps(manifest, indent=2, ensure_ascii=False)
        (ROOT/'demo/js/music-manifest.js').write_text('// 由 tools/music/score.py 生成\nXY.MusicManifest = '+data+';\n')
