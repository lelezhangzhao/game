/*
 * 背景音乐台账：全部 23 个页面/战斗场景各有独立古风纯音乐（预渲染 MP3 位于 assets/music/<id>.mp3）。
 * 音频由 tools/music/*.py 离线合成（固定种子、可重渲）；tools/music/meta_*.json 为渲染记录。
 * synth 字段为无音频解码能力或 ?music=synth 时的程序化兜底曲（camp/inn/battle/boss）。
 */
XY.MusicManifest = {
  version: 1,
  base: 'assets/music/',
  ext: '.mp3',
  scenes: {
    camp:       { page: '营地首页',        title: '一路向西 · 启程', bpm: 76,  mode: 'D 宫五声', loopSec: 25.263, instruments: '古筝,笛,古琴,木鱼,磬', synth: 'camp' },
    atlas:      { page: '取经图',          title: '取经图 · 山河舆图', bpm: 84,  mode: 'D 宫五声', loopSec: 11.43,  instruments: '古筝,箫,堂鼓,磬,古琴', synth: 'camp' },
    prep:       { page: '战前整备',        title: '战前整备 · 临阵整装', bpm: 92,  mode: 'A 羽五声', loopSec: 10.44,  instruments: '琵琶,古琴,堂鼓,梆子', synth: 'camp' },
    team:       { page: '西行队伍',        title: '西行队伍 · 师徒同行', bpm: 80,  mode: 'G 宫五声', loopSec: 12.0,   instruments: '笛子,古筝,木鱼', synth: 'camp' },
    bag:        { page: '装备',            title: '装备 · 行囊器物', bpm: 88,  mode: 'E 宫五声', loopSec: 10.91,  instruments: '古筝,磬,铃,木鱼', synth: 'camp' },
    profile:    { page: '我的',            title: '我的 · 行者手记', bpm: 72,  mode: 'D 宫五声', loopSec: 13.33,  instruments: '古琴,箫,磬,木鱼', synth: 'camp' },
    cloud:      { page: '云存档',          title: '云存档 · 云端远游', bpm: 70,  mode: 'A 羽五声', loopSec: 13.71,  instruments: '编钟,磬,箫,古筝,古琴', synth: 'camp' },
    recovery:   { page: '续关 / 全队倒下', title: '续关 · 劫后重振', bpm: 78,  mode: 'E 羽五声', loopSec: 12.31,  instruments: '古琴,二胡,木鱼', synth: 'camp' },
    settleWin:  { page: '胜利结算',        title: '结算 · 已渡', bpm: 96,  mode: 'D 宫五声', loopSec: 10.0,   instruments: '编钟,磬,古筝,笛子,堂鼓', synth: 'camp' },
    settleFail: { page: '失败结算',        title: '结算 · 回营', bpm: 76,  mode: 'A 羽五声', loopSec: 12.63,  instruments: '箫,古琴,木鱼', synth: 'camp' },
    inn:        { page: '客栈',            title: '客栈 · 歇脚处', bpm: 96,  mode: 'G 宫五声', loopSec: 10.0,   instruments: '笛,琵琶,木鱼,梆子,轻堂鼓,古筝', synth: 'inn' },
    sign:       { page: '签到',            title: '签到 · 晨起小步', bpm: 90,  mode: 'C 宫五声', loopSec: 10.667, instruments: '磬,古筝,笛,铃', synth: 'inn' },
    activity:   { page: '活跃',            title: '活跃 · 勤勉收获', bpm: 100, mode: 'F 宫五声', loopSec: 9.6,    instruments: '琵琶,笛,梆子,轻堂鼓,古筝', synth: 'inn' },
    offline:    { page: '离线收益',        title: '离线收益 · 午睡闲时', bpm: 68,  mode: 'G 宫五声', loopSec: 14.118, instruments: '古琴,箫,木鱼', synth: 'inn' },
    dungeon:    { page: '历练',            title: '历练 · 试炼场', bpm: 102, mode: 'A 羽五声', loopSec: 9.412,  instruments: '堂鼓,琵琶,低音根音,梆子', synth: 'inn' },
    dungeonWin: { page: '历练告捷',        title: '历练告捷 · 小捷', bpm: 96,  mode: 'D 宫五声', loopSec: 10.0,   instruments: '笛,古筝,磬,轻堂鼓', synth: 'inn' },
    dungeonFail:{ page: '副本中断',        title: '副本中断 · 再战', bpm: 82,  mode: 'E 羽五声', loopSec: 11.707, instruments: '二胡,古琴,木鱼', synth: 'inn' },
    world:      { page: '万象',            title: '万象 · 奇宝阁', bpm: 88,  mode: 'E 宫五声', loopSec: 10.91,  instruments: '琵琶,编钟,磬,笛,木鱼', synth: 'inn' },
    gacha:      { page: '寻宝',            title: '寻宝 · 乾坤袋', bpm: 92,  mode: 'D 宫五声', loopSec: 10.43,  instruments: '编钟,古筝,堂鼓,磬,铃', synth: 'inn' },
    wardrobe:   { page: '时装',            title: '时装 · 织女云裳', bpm: 76,  mode: 'G 宫五声', loopSec: 12.63,  instruments: '古筝,箫,磬', synth: 'inn' },
    codex:      { page: '西游图鉴',        title: '西游图鉴', bpm: 68,  mode: 'C 宫五声', loopSec: 14.12,  instruments: '古琴,编钟,箫', synth: 'inn' },
    battle:     { page: '战斗',            title: '妖风起', bpm: 116, mode: 'A 羽五声', loopSec: 16.552, instruments: '二胡,琵琶,堂鼓,梆子,木鱼,锣', synth: 'battle' },
    boss:       { page: '妖王 / 试炼 / 副本战斗', title: '妖王 · 卷末试炼', bpm: 132, mode: 'E 羽五声', loopSec: 14.55, instruments: '二胡,琵琶,堂鼓,梆子,木鱼,大锣,低音锯齿', synth: 'boss' }
  }
};
