XY.Cast3D = (() => {
  const T = window.THREE,
    V = T?.Vector3,
    { PI: pi, sin, cos } = Math;
  const specs = new Map([
    [
      '唐僧',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd9b8',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bald',
        headgear: 'monkcrown',
        outfit: 'kasaya',
        c1: '#b23a3a',
        c2: '#e8b84a',
        prop: 'staff',
        prop_color: '#e8b84a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: ['beads'],
      },
    ],
    [
      '孙悟空',
      {
        animal: 'monkey',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a5a34',
        fur: '#8a5a34',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#c8442f',
        c2: '#e0a832',
        prop: 'cudgel',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['tail'],
      },
    ],
    [
      '猪八戒',
      {
        animal: 'pig',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#e8a8a0',
        fur: '#e8a8a0',
        hair_style: 'short',
        headgear: 'hat',
        outfit: 'armor',
        c1: '#4a6a8a',
        c2: '#26323f',
        prop: 'rake',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['beads'],
      },
    ],
    [
      '沙悟净',
      {
        animal: null,
        gender: 'm',
        skin: '#c98a63',
        hair: '#2a2028',
        fur: '#2a2028',
        hair_style: 'mane',
        headgear: 'none',
        outfit: 'armor',
        c1: '#2f4a5a',
        c2: '#1f2a33',
        prop: 'spade',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'short',
        beard_color: '#3d3540',
        halo: false,
        extras: ['beads'],
      },
    ],
    [
      '哪吒',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#c8442f',
        c2: '#e0a832',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['flame'],
      },
    ],
    [
      '二郎神',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'topknot',
        headgear: 'crown',
        outfit: 'armor',
        c1: '#c9d6e2',
        c2: '#6a7f96',
        prop: 'blade',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['third_eye', 'cape'],
      },
    ],
    [
      '持国天王',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'short',
        headgear: 'helmet',
        outfit: 'armor',
        c1: '#3a6a8a',
        c2: '#d9a24a',
        prop: 'pipa',
        prop_color: '#8a5a3b',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '观音',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe6cd',
        hair: '#241d28',
        fur: '#241d28',
        hair_style: 'long',
        headgear: 'lotuscrown',
        outfit: 'dress',
        c1: '#f4f6f2',
        c2: '#9fd8cf',
        prop: 'bottle',
        prop_color: '#cfece6',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: [],
      },
    ],
    [
      '太上老君',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#e8e4da',
        fur: '#e8e4da',
        hair_style: 'topknot',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#e8e4da',
        c2: '#8a6a4a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: '#f4f1ea',
        halo: false,
        extras: [],
      },
    ],
    [
      '如来',
      {
        animal: null,
        gender: 'm',
        skin: '#f4c98a',
        hair: '#5a4030',
        fur: '#5a4030',
        hair_style: 'curls',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#e8b84a',
        c2: '#c0392b',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: ['beads'],
      },
    ],
    [
      '地藏王',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bald',
        headgear: 'monkcrown',
        outfit: 'kasaya',
        c1: '#8a6a3a',
        c2: '#d9a24a',
        prop: 'staff',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: ['beads'],
      },
    ],
    [
      '燃灯古佛',
      {
        animal: null,
        gender: 'm',
        skin: '#f4c98a',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'curls',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#c0392b',
        c2: '#e8b84a',
        prop: 'staff',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: null,
        halo: true,
        extras: [],
      },
    ],
    [
      '无相佛',
      {
        animal: null,
        gender: 'm',
        skin: '#f2efe6',
        hair: '#d8d2c6',
        fur: '#d8d2c6',
        hair_style: 'bald',
        headgear: 'none',
        outfit: 'robe',
        c1: '#f4f6f2',
        c2: '#c9d6e2',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'none',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: [],
      },
    ],
    [
      '白龙马',
      {
        animal: 'horse',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#d8e6ee',
        fur: '#f2f0ea',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#8fb6c9',
        c2: '#f2f0ea',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '避火金睛兽',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#ffb347',
        fur: '#d9542f',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#c8442f',
        c2: '#e0a832',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['flame', 'mane'],
      },
    ],
    [
      '独角青牛',
      {
        animal: 'bull',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2a3a44',
        fur: '#3a5a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#2f4a5a',
        c2: '#8a6a3a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '金毛犼',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#c9942f',
        fur: '#e0b84a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#d9a24a',
        c2: '#8a5a22',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '金翅雕',
      {
        animal: 'eagle',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a5a22',
        fur: '#d9a24a',
        hair_style: 'short',
        headgear: 'crown',
        outfit: 'armor',
        c1: '#d9a24a',
        c2: '#8a3a2a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['wings'],
      },
    ],
    [
      '亢金龙',
      {
        animal: 'dragon',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#3a8a7a',
        fur: '#7fd7c8',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#2f8a7a',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['scales'],
      },
    ],
    [
      '玉兔',
      {
        animal: 'rabbit',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#ffffff',
        fur: '#f2f0ea',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'robe',
        c1: '#f4c3cf',
        c2: '#d9a24a',
        prop: 'pestle',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '金毛狮',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#c9942f',
        fur: '#e0b84a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#d9a24a',
        c2: '#8a5a22',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '寅将军',
      {
        animal: 'tiger',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a5a22',
        fur: '#e0963a',
        hair_style: 'short',
        headgear: 'helmet',
        outfit: 'armor',
        c1: '#c8442f',
        c2: '#3a4a5a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '五行山神',
      {
        animal: null,
        gender: 'm',
        skin: '#b9b2a6',
        hair: '#6a6258',
        fur: '#6a6258',
        hair_style: 'mane',
        headgear: 'crown',
        outfit: 'armor',
        c1: '#8a8276',
        c2: '#5a5248',
        prop: 'spade',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: '#d8d2c6',
        halo: false,
        extras: [],
      },
    ],
    [
      '破山猿',
      {
        animal: 'ape',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#5a3a22',
        fur: '#8a6a4a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'fur',
        c1: '#8a6a4a',
        c2: '#3a2a1a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '黄风怪',
      {
        animal: 'mouse',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#c9a22f',
        fur: '#e0c04a',
        hair_style: 'short',
        headgear: 'crown',
        outfit: 'robe',
        c1: '#d9b84a',
        c2: '#8a6a2a',
        prop: 'orb',
        prop_color: '#e0d06a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['aura'],
      },
    ],
    [
      '白骨夫人',
      {
        animal: null,
        gender: 'f',
        skin: '#f2e3d9',
        hair: '#d8d2c6',
        fur: '#d8d2c6',
        hair_style: 'long',
        headgear: 'skullpin',
        outfit: 'dress',
        c1: '#d9dde2',
        c2: '#8a94a4',
        prop: 'sword',
        prop_color: '#d9a24a',
        expr: 'sad',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['aura'],
      },
    ],
    [
      '小白龙',
      {
        animal: 'dragon',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#cfece6',
        fur: '#f2f0ea',
        hair_style: 'short',
        headgear: 'crown',
        outfit: 'armor',
        c1: '#f4f6f2',
        c2: '#8fb6c9',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['scales'],
      },
    ],
    [
      '黄袍怪',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#5a4a3a',
        fur: '#8a7a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#d9b84a',
        c2: '#8a3a2a',
        prop: 'sword',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '百花羞',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#f4c3cf',
        c2: '#9fd8cf',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '金角大王',
      {
        animal: 'bull',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#5a3a1a',
        fur: '#8a6a3a',
        hair_style: 'short',
        headgear: 'horns_gold',
        outfit: 'armor',
        c1: '#d9a24a',
        c2: '#8a3a2a',
        prop: 'gourd',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '银角大王',
      {
        animal: 'bull',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a94a4',
        fur: '#c9d6e2',
        hair_style: 'short',
        headgear: 'horns_silver',
        outfit: 'armor',
        c1: '#c9d6e2',
        c2: '#3a4a5a',
        prop: 'bottle',
        prop_color: '#cfece6',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '青毛狮子',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2f6a4a',
        fur: '#4a8a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#3a7a5a',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '井底冤魂',
      {
        animal: null,
        gender: 'm',
        skin: '#b9d8d2',
        hair: '#3a4a4a',
        fur: '#3a4a4a',
        hair_style: 'long',
        headgear: 'none',
        outfit: 'ghost',
        c1: '#5a8a8a',
        c2: '#2f4a4a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'sad',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['aura', 'water'],
      },
    ],
    [
      '铁扇公主',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'long',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#a83a4a',
        c2: '#d9a24a',
        prop: 'fan',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '红孩儿',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#c0392b',
        fur: '#c0392b',
        hair_style: 'mane',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#c0392b',
        c2: '#e0a832',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['flame'],
      },
    ],
    [
      '鼍龙',
      {
        animal: 'croc',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2a4a3a',
        fur: '#3a6a4a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#3a6a4a',
        c2: '#d9a24a',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '虎力大仙',
      {
        animal: 'tiger',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a5a22',
        fur: '#e0963a',
        hair_style: 'short',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#d9a24a',
        c2: '#8a3a2a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'long',
        beard_color: '#5a3a1a',
        halo: false,
        extras: [],
      },
    ],
    [
      '鹿力大仙',
      {
        animal: 'deer',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#6a4a2a',
        fur: '#9a6a3a',
        hair_style: 'short',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#c9d6e2',
        c2: '#8a6a4a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: '#5a3a1a',
        halo: false,
        extras: [],
      },
    ],
    [
      '羊力大仙',
      {
        animal: 'goat',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#b9b2a6',
        fur: '#e8e4da',
        hair_style: 'short',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#e8e4da',
        c2: '#8a6a4a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'long',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '灵感大王',
      {
        animal: 'fish',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#c96a22',
        fur: '#e88a3a',
        hair_style: 'short',
        headgear: 'feathers',
        outfit: 'armor',
        c1: '#2f6a8a',
        c2: '#e0c04a',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['water', 'scales'],
      },
    ],
    [
      '独角兕大王',
      {
        animal: 'bull',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#1f2a33',
        fur: '#2f3a4a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#3a3430',
        c2: '#8a6a3a',
        prop: 'ring',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '琵琶洞前哨',
      {
        animal: 'scorpion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#4a2140',
        fur: '#7a3a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#5a2a4a',
        c2: '#c9a24a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['scorpiontail'],
      },
    ],
    [
      '蝎子精',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'long',
        headgear: 'crown',
        outfit: 'dress',
        c1: '#8a3a6a',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['scorpiontail'],
      },
    ],
    [
      '迎阳驿',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#e8b84a',
        c2: '#c0392b',
        prop: 'tray',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '河神',
      {
        animal: null,
        gender: 'm',
        skin: '#9fd8cf',
        hair: '#2f6a7a',
        fur: '#2f6a7a',
        hair_style: 'long',
        headgear: 'crown',
        outfit: 'robe',
        c1: '#2f6a8a',
        c2: '#7fc9dd',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['water'],
      },
    ],
    [
      '如意真仙',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'topknot',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#c0392b',
        c2: '#d9a24a',
        prop: 'gourd',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'short',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '聚仙庵',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#c9b89a',
        c2: '#8a6a4a',
        prop: 'lantern',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '假行者',
      {
        animal: 'monkey',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#3a3430',
        fur: '#6a6258',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#5a5248',
        c2: '#3a3430',
        prop: 'cudgel',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['tail'],
      },
    ],
    [
      '六耳猕猴',
      {
        animal: 'monkey',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2a2028',
        fur: '#4a3a3a',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#6a5a4a',
        c2: '#3a2a2a',
        prop: 'cudgel',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['six_ears', 'tail'],
      },
    ],
    [
      '黄眉童子',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'goldband',
        outfit: 'robe',
        c1: '#e0c04a',
        c2: '#8a6a2a',
        prop: 'orb',
        prop_color: '#e0c04a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '黄眉老佛',
      {
        animal: null,
        gender: 'm',
        skin: '#f4c98a',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'curls',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#e0c04a',
        c2: '#c0392b',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: true,
        extras: ['beads'],
      },
    ],
    [
      '巡山小妖',
      {
        animal: null,
        gender: 'm',
        skin: '#8fbf7a',
        hair: '#3a5a2a',
        fur: '#3a5a2a',
        hair_style: 'mane',
        headgear: 'none',
        outfit: 'robe',
        c1: '#5a8a4a',
        c2: '#3a4a2a',
        prop: 'flag',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '铁甲妖',
      {
        animal: null,
        gender: 'm',
        skin: '#b9a88a',
        hair: '#3a3430',
        fur: '#3a3430',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#6a6258',
        c2: '#3a3430',
        prop: 'shield',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '御法妖',
      {
        animal: null,
        gender: 'm',
        skin: '#9fb3c8',
        hair: '#2a3a4a',
        fur: '#2a3a4a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#4a6a8a',
        c2: '#2a3a4a',
        prop: 'mirror',
        prop_color: '#7fc9dd',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '影袭妖',
      {
        animal: null,
        gender: 'm',
        skin: '#6a5a7a',
        hair: '#2a1a2a',
        fur: '#2a1a2a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'ghost',
        c1: '#3a2a44',
        c2: '#1f1524',
        prop: 'sword',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['aura'],
      },
    ],
    [
      '弓妖',
      {
        animal: null,
        gender: 'm',
        skin: '#c9a88a',
        hair: '#3a2a20',
        fur: '#3a2a20',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#6a5a3a',
        c2: '#3a2a1a',
        prop: 'bow',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '飞妖',
      {
        animal: null,
        gender: 'm',
        skin: '#b9d8d2',
        hair: '#3a4a4a',
        fur: '#3a4a4a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#4a7a8a',
        c2: '#2a3a4a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['wings'],
      },
    ],
    [
      '回春妖',
      {
        animal: null,
        gender: 'm',
        skin: '#a8cf9a',
        hair: '#3a5a2a',
        fur: '#3a5a2a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#6aa85a',
        c2: '#2f5a2a',
        prop: 'orb',
        prop_color: '#a8e08a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '招魂妖',
      {
        animal: null,
        gender: 'm',
        skin: '#c9b8d8',
        hair: '#4a3a5a',
        fur: '#4a3a5a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'ghost',
        c1: '#5a4a7a',
        c2: '#2a1f3a',
        prop: 'lantern',
        prop_color: '#d9a24a',
        expr: 'sad',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['aura'],
      },
    ],
    [
      '禁疗妖',
      {
        animal: null,
        gender: 'm',
        skin: '#9a8aa8',
        hair: '#2a1a2a',
        fur: '#2a1a2a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#4a3a5a',
        c2: '#2a1f3a',
        prop: 'talisman',
        prop_color: '#8a5aa8',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '破盾妖',
      {
        animal: null,
        gender: 'm',
        skin: '#b98a6a',
        hair: '#3a2a20',
        fur: '#3a2a20',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#8a5a3a',
        c2: '#3a2a1a',
        prop: 'hammer',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '巡山精英',
      {
        animal: null,
        gender: 'm',
        skin: '#8fbf7a',
        hair: '#3a5a2a',
        fur: '#3a5a2a',
        hair_style: 'mane',
        headgear: 'helmet',
        outfit: 'armor',
        c1: '#c0392b',
        c2: '#2f4a5a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['cape'],
      },
    ],
    [
      '六健将·赤',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#7a2a22',
        fur: '#c0392b',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#c0392b',
        c2: '#e0a832',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '六健将·青',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2a4a3a',
        fur: '#3a7a5a',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#3a7a5a',
        c2: '#d9a24a',
        prop: 'blade',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '六健将·玄',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#1f1a18',
        fur: '#3a3430',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#3a3430',
        c2: '#8a6a3a',
        prop: 'cudgel',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '蜘蛛精',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'long',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#7a3a6a',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['spiderlegs'],
      },
    ],
    [
      '百眼魔君',
      {
        animal: null,
        gender: 'm',
        skin: '#e0c04a',
        hair: '#8a6a2a',
        fur: '#8a6a2a',
        hair_style: 'topknot',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#d9b84a',
        c2: '#8a6a2a',
        prop: 'sword',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['many_eyes'],
      },
    ],
    [
      '蜈蚣精',
      {
        animal: null,
        gender: 'm',
        skin: '#c9a24a',
        hair: '#6a4a2a',
        fur: '#6a4a2a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#8a6a3a',
        c2: '#3a2a1a',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['spiderlegs'],
      },
    ],
    [
      '小钻风',
      {
        animal: null,
        gender: 'm',
        skin: '#b9d8a2',
        hair: '#3a5a2a',
        fur: '#3a5a2a',
        hair_style: 'bun',
        headgear: 'none',
        outfit: 'robe',
        c1: '#5a8a4a',
        c2: '#3a4a2a',
        prop: 'flag',
        prop_color: '#d9a24a',
        expr: 'grin',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '青狮',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2f6a4a',
        fur: '#4a8a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#3a7a5a',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '白象',
      {
        animal: 'elephant',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#b9b2a6',
        fur: '#e8e4da',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#c9d6e2',
        c2: '#8a6a4a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '大鹏',
      {
        animal: 'eagle',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a5a22',
        fur: '#d9a24a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#d9a24a',
        c2: '#3a2a1a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['wings'],
      },
    ],
    [
      '白鹿精',
      {
        animal: 'deer',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#b9b2a6',
        fur: '#e8e4da',
        hair_style: 'short',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#e8e4da',
        c2: '#8a6a4a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '国丈',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#e8e4da',
        fur: '#e8e4da',
        hair_style: 'topknot',
        headgear: 'hat',
        outfit: 'robe',
        c1: '#8a3a2a',
        c2: '#d9a24a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '金鼻白毛老鼠精',
      {
        animal: 'mouse',
        gender: 'f',
        skin: '#ffd2ae',
        hair: '#ffffff',
        fur: '#f2f0ea',
        hair_style: 'short',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#f4c3cf',
        c2: '#d9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '妖道国师',
      {
        animal: null,
        gender: 'm',
        skin: '#c9a88a',
        hair: '#2a2028',
        fur: '#2a2028',
        hair_style: 'topknot',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#2f3a4a',
        c2: '#8a6a2a',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'short',
        beard_color: '#2a2028',
        halo: false,
        extras: [],
      },
    ],
    [
      '换衣僧',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bald',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#8a6a3a',
        c2: '#d9a24a',
        prop: 'scroll',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '豹子精',
      {
        animal: 'leopard',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a6a2a',
        fur: '#d9b84a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#c9a24a',
        c2: '#3a2a1a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '三事归天',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'topknot',
        headgear: 'taoist',
        outfit: 'taoist',
        c1: '#c9d6e2',
        c2: '#8a6a4a',
        prop: 'talisman',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '黄狮精',
      {
        animal: 'lion',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#a8823a',
        fur: '#d9b84a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#d9a24a',
        c2: '#3a2a1a',
        prop: 'blade',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['mane'],
      },
    ],
    [
      '辟寒大王',
      {
        animal: 'rhino',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2f5a7a',
        fur: '#4a7a9a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#2f5a7a',
        c2: '#c9d6e2',
        prop: 'blade',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '辟暑大王',
      {
        animal: 'rhino',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a2a22',
        fur: '#c0392b',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#a8322a',
        c2: '#e0a832',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '辟尘大王',
      {
        animal: 'rhino',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#8a6a2a',
        fur: '#c9a24a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#a8823a',
        c2: '#5a4a2a',
        prop: 'sword',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '玉兔精',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#f4c3cf',
        c2: '#d9a24a',
        prop: 'pestle',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '寇员外冤',
      {
        animal: null,
        gender: 'm',
        skin: '#d8d2c6',
        hair: '#8a8276',
        fur: '#8a8276',
        hair_style: 'short',
        headgear: 'hat',
        outfit: 'ghost',
        c1: '#8a8276',
        c2: '#4a443a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'sad',
        beard: 'long',
        beard_color: null,
        halo: false,
        extras: ['aura'],
      },
    ],
    [
      '地涌夫人',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'long',
        headgear: 'flower',
        outfit: 'dress',
        c1: '#c9a24a',
        c2: '#3a6a5a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '金顶大仙',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#e8e4da',
        fur: '#e8e4da',
        hair_style: 'topknot',
        headgear: 'crown',
        outfit: 'taoist',
        c1: '#d9a24a',
        c2: '#c0392b',
        prop: 'whisk',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: null,
        halo: true,
        extras: [],
      },
    ],
    [
      '护法金刚',
      {
        animal: null,
        gender: 'm',
        skin: '#c9a24a',
        hair: '#2a2028',
        fur: '#2a2028',
        hair_style: 'short',
        headgear: 'helmet',
        outfit: 'armor',
        c1: '#8a6a3a',
        c2: '#c0392b',
        prop: 'hammer',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '老鼋',
      {
        animal: 'turtle',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#6a8050',
        fur: '#8aa06a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#7a905a',
        c2: '#c9a24a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['shell', 'water'],
      },
    ],
    [
      '巡河夜叉',
      {
        animal: null,
        gender: 'm',
        skin: '#5a9a8a',
        hair: '#2a4a4a',
        fur: '#2a4a4a',
        hair_style: 'mane',
        headgear: 'none',
        outfit: 'armor',
        c1: '#2f6a6a',
        c2: '#c9a24a',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['water'],
      },
    ],
    [
      '老鼋真身',
      {
        animal: 'turtle',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2a4a2a',
        fur: '#3a5a3a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#2f4a2f',
        c2: '#7a5a2a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['shell', 'water', 'scales'],
      },
    ],
    [
      '无相心魔',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#b34a3f',
        c2: '#2f3f55',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '老鼋湿经',
      {
        animal: 'turtle',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#4a6a3a',
        fur: '#6a8a5a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#5a7a4a',
        c2: '#a07a3a',
        prop: 'scroll',
        prop_color: '#d9a24a',
        expr: 'sad',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['shell', 'water'],
      },
    ],
    [
      '人参果树精',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#8a5a3a',
        c2: '#5da35c',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '铁扇炉灵',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'robe',
        c1: '#8a3a2a',
        c2: '#3a2a2a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'smile',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '水族妖兵·鲤',
      {
        animal: 'fish',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#3a7a8a',
        fur: '#7fc9dd',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#3a7a8a',
        c2: '#c9d6e2',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '水族妖兵·虾',
      {
        animal: 'fish',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#a85a3a',
        fur: '#e08a6a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#c05a3a',
        c2: '#d9a24a',
        prop: 'spear',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '水族妖兵·蟹',
      {
        animal: 'fish',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#5a6a3a',
        fur: '#8a9a5a',
        hair_style: 'short',
        headgear: 'none',
        outfit: 'armor',
        c1: '#6a7a3a',
        c2: '#c9d6e2',
        prop: 'shield',
        prop_color: '#d9a24a',
        expr: 'angry',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '阿傩',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bald',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#e8b84a',
        c2: '#c0392b',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['beads'],
      },
    ],
    [
      '伽叶',
      {
        animal: null,
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bald',
        headgear: 'none',
        outfit: 'kasaya',
        c1: '#d9a24a',
        c2: '#8a3a2a',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['beads'],
      },
    ],
    [
      '翠兰掌柜',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'flower',
        outfit: 'robe',
        c1: '#177c79',
        c2: '#6a7f96',
        prop: 'abacus',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '土地公',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#e8e4da',
        fur: '#e8e4da',
        hair_style: 'short',
        headgear: 'hat',
        outfit: 'robe',
        c1: '#c87927',
        c2: '#8a6a4a',
        prop: 'staff',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: '#fff6dd',
        halo: false,
        extras: [],
      },
    ],
    [
      '千里眼',
      {
        animal: null,
        gender: 'm',
        skin: '#14a29a',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'helmet',
        outfit: 'armor',
        c1: '#095578',
        c2: '#6a7f96',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: ['third_eye'],
      },
    ],
    [
      '顺风耳',
      {
        animal: null,
        gender: 'm',
        skin: '#ef8b4a',
        hair: '#2a2028',
        fur: '#2a2028',
        hair_style: 'short',
        headgear: 'hat',
        outfit: 'robe',
        c1: '#b52d23',
        c2: '#1f2a33',
        prop: 'none',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'short',
        beard_color: '#481721',
        halo: false,
        extras: [],
      },
    ],
    [
      '织女',
      {
        animal: null,
        gender: 'f',
        skin: '#ffe0c4',
        hair: '#2b2230',
        fur: '#2b2230',
        hair_style: 'bun',
        headgear: 'flower',
        outfit: 'robe',
        c1: '#7454af',
        c2: '#6a7f96',
        prop: 'ring',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '书中仙',
      {
        animal: null,
        gender: 'm',
        skin: '#ffe0c4',
        hair: '#e8e4da',
        fur: '#e8e4da',
        hair_style: 'short',
        headgear: 'hat',
        outfit: 'robe',
        c1: '#075e67',
        c2: '#8a6a4a',
        prop: 'scroll',
        prop_color: '#d9a24a',
        expr: 'calm',
        beard: 'long',
        beard_color: '#fff6dd',
        halo: false,
        extras: [],
      },
    ],
    [
      '六健将·紫',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#1f1a18',
        fur: '#3a3430',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#663694',
        c2: '#8a6a3a',
        prop: 'hammer',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '六健将·白',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#1f1a18',
        fur: '#3a3430',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#ece6db',
        c2: '#8a6a3a',
        prop: 'bow',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
    [
      '六健将·黄',
      {
        animal: 'wolf',
        gender: 'm',
        skin: '#ffd2ae',
        hair: '#1f1a18',
        fur: '#3a3430',
        hair_style: 'short',
        headgear: 'goldband',
        outfit: 'armor',
        c1: '#cc7612',
        c2: '#8a6a3a',
        prop: 'trident',
        prop_color: '#d9a24a',
        expr: 'fierce',
        beard: 'none',
        beard_color: null,
        halo: false,
        extras: [],
      },
    ],
  ]);
  const names = [...specs.keys()];
  function resolve(p) {
    const name = XY.HEROES[p.rawKind]?.name || p.u.name;
    if (p.rawKind === 'bone') return '白骨夫人';
    if (specs.has(name)) return name;
    return (
      {
        猪刚鬣: '猪八戒',
        六健将: '六健将·赤',
        三魔合击: '青狮',
        三犀合力: '辟寒大王',
        阿傩伽叶: '阿傩',
        水族妖兵: '水族妖兵·鲤',
      }[name] || p.kind
    );
  }
  function build(name, detail = false) {
    const p = { name, ...specs.get(name) },
      root = new T.Group(),
      segments = detail ? 20 : 7,
      sidesTube = detail ? 8 : 4;
    const gold = 0xffb637,
      iv = 0xfff0c9,
      red = 0xc32221,
      jade = 0x009989,
      ink = 0x23172a,
      white = 0xfffafa;
    function put(g, m, x, y, z) {
      g.add(m);
      m.position.set(x, y, z);
      return m;
    }
    function group(g, x = 0, y = 0, z = 0) {
      return put(g, new T.Group(), x, y, z);
    }
    function mesh(g, c, geo, x = 0, y = 0, z = 0) {
      return put(g, Object.assign(new T.Object3D(), { geo, color: new T.Color(c) }), x, y, z);
    }
    function egg(g, c, x, y, z, a, b = a, d = a, angle = 0) {
      let m = mesh(g, c, new T.SphereGeometry(1, detail ? 20 : 8, detail ? 14 : 6), x, y, z);
      m.scale.set(a, b, d);
      m.rotation.z = angle;
      return m;
    }
    function ring(g, c, x, y, z, a, b = 0.03) {
      return mesh(g, c, new T.TorusGeometry(a, b, detail ? 8 : 4, detail ? 36 : 12), x, y, z);
    }
    function lat(g, c, y, prof, d = 1) {
      let m = mesh(
        g,
        c,
        new T.LatheGeometry(
          prof.map(([x, h]) => new T.Vector2(x, h)),
          detail ? 32 : 12,
        ),
        0,
        y,
      );
      m.scale.z = d;
      return m;
    }
    function band(g, c, y, a, b, d = 1) {
      return lat(
        g,
        c,
        y,
        [
          [0, -b / 2],
          [a - 0.015, -b / 2],
          [a, -b * 0.32],
          [a, b * 0.32],
          [a - 0.015, b / 2],
          [0, b / 2],
        ],
        d,
      );
    }
    function arc(g, c, w, ...pts) {
      let geo = new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => new V(...p))),
        segments,
        w,
        sidesTube,
        false,
      );
      return mesh(g, c, geo);
    }
    function plume(g, c, w, ...pts) {
      let m = arc(g, c, w, ...pts),
        geo = m.geo,
        v = geo.attributes.position;
      for (let i = 0; i <= segments; i++) {
        let f = i / segments,
          o = geo.parameters.path.getPointAt(f);
        for (let j = i * (sidesTube + 1); j < (i + 1) * (sidesTube + 1); j++) {
          let a = new V().fromBufferAttribute(v, j).lerp(o, Math.pow(f, 1.8));
          v.setXYZ(j, a.x, a.y, a.z);
        }
      }
      geo.computeVertexNormals();
      return m;
    }
    function jewel(g, x, y, z, c = jade, r = 0.1) {
      egg(g, gold, x, y, z, r * 1.18, r * 1.35, r * 0.66);
      egg(g, c, x, y, z + r * 0.4, r * 0.83, r, r * 0.63);
      egg(g, white, x - r * 0.26, y + r * 0.4, z + r * 0.95, r * 0.14);
    }
    function bloom(g, x, y, z, c) {
      for (let i = 0; i < 6; i++) {
        let f = (i * pi) / 3;
        egg(g, c, x + 0.1 * sin(f), y + 0.1 * cos(f), z, 0.065, 0.118, 0.045, -f);
      }
      egg(g, gold, x, y, z + 0.05, 0.074);
    }
    function weapon(g, k, c, n) {
      let metal = 0xb8d3e1;
      let rod = (y, h, w = 0.05, a = gold) => band(g, a, y, w, h);
      if (k === 'none') return;
      if (['spear', 'trident', 'rake', 'staff', 'spade', 'cudgel', 'flag', 'pestle', 'hammer'].includes(k)) {
        rod(0.22, 2.7, 0.061, k === 'cudgel' ? red : 0x773b27);
        for (let y of [-1.02, -0.83, 1.26, 1.45]) rod(y, 0.16, 0.078);
        jewel(g, 0, 1.41, 0.06, jade, 0.07);
        if (k === 'rake') {
          egg(g, metal, 0, 1.55, 0, 0.56, 0.085, 0.085);
          for (let i = -4; i <= 4; i++)
            plume(g, metal, 0.048, [i * 0.12, 1.56, 0], [i * 0.12, 1.82, 0], [i * 0.12, 1.86, 0.18]);
        }
        if (k === 'spade')
          for (let s of [-1, 1]) plume(g, gold, 0.105, [0, 1.53, 0], [s * 0.32, 1.68, 0], [s * 0.48, 2.07, 0]);
        if (k === 'staff') {
          ring(g, gold, 0, 1.8, 0, 0.258, 0.049);
          jewel(g, 0, 1.8, 0, red, 0.12);
          for (let i of [-1, 1]) ring(g, gold, i * 0.23, 1.64, 0, 0.095, 0.021).rotation.y = 0.8;
        }
        if (k === 'hammer') egg(g, gold, 0, 1.58, 0, 0.43, 0.31, 0.31);
        if (k === 'flag')
          for (let j = 0; j < 5; j++)
            plume(
              g,
              red,
              0.09,
              [0, 1.5 - 0.14 * j, 0],
              [0.36, 1.45 - 0.14 * j, 0.14],
              [1 - 0.1 * j, 1.56 - 0.15 * j, 0],
            );
        if (k === 'spear' || k === 'trident') {
          lat(
            g,
            metal,
            1.53,
            [
              [0, 0],
              [0.136, 0.16],
              [0, 0.63],
            ],
            0.5,
          );
          for (let s of [-1, 1])
            plume(
              g,
              k === 'spear' ? red : gold,
              0.065,
              [0, 1.52, 0],
              [s * 0.18, 1.54, 0],
              [s * 0.26, k === 'spear' ? 1.05 : 2, 0.1],
            );
        }
        return;
      }
      if (k === 'sword' || k === 'blade') {
        rod(0.08, 0.66, 0.06, red);
        egg(g, gold, 0, 0.34, 0, 0.32, 0.078, 0.09);
        lat(
          g,
          metal,
          0.36,
          [
            [0, 0],
            [0.11, 0],
            [k === 'blade' ? 0.21 : 0.12, 1.15],
            [0, 1.54],
          ],
          0.35,
        );
        jewel(g, 0, 0.35, 0.09);
        return;
      }
      if (k === 'ring' || k === 'mirror' || k === 'bow') {
        ring(g, gold, 0, 0.47, 0, 0.45, 0.047).scale.x = k === 'bow' ? 0.5 : 1;
        if (k === 'mirror') egg(g, jade, 0, 0.47, 0, 0.41, 0.41, 0.08);
        if (k === 'bow') arc(g, iv, 0.014, [0, 0, 0], [-0.39, 0.47, 0], [0, 0.93, 0]);
        return;
      }
      if (k === 'fan' || k === 'whisk') {
        rod(0.25, 0.7);
        for (let i = -7; i <= 7; i++)
          plume(
            g,
            k === 'fan' ? (i % 2 ? jade : 0x42c583) : iv,
            0.087,
            [0, 0.4, 0],
            [i * 0.056, 0.85, 0],
            [i * 0.086, k === 'fan' ? 1.45 - i * i * 0.006 : 0.55, 0.23],
          );
        return;
      }
      if (k === 'scroll' || k === 'talisman' || k === 'abacus') {
        let a = k === 'abacus';
        mesh(g, a ? 0x672127 : iv, new T.BoxGeometry(0.78, 0.58, 0.07), 0, 0.46);
        for (let s of [-1, 1]) egg(g, gold, 0.4 * s, 0.46, 0, 0.048, 0.41, 0.05);
        for (let j = -3; j <= 3; j++)
          if (a) for (let i = 0; i < 4; i++) egg(g, i === 2 ? red : gold, 0.1 * j, 0.26 + 0.12 * i, 0.065, 0.045);
          else arc(g, red, 0.01, [j * 0.09, 0.26, 0.04], [j * 0.09, 0.63, 0.04]);
        return;
      }
      if (k === 'pipa') {
        rod(0.9, 1.7);
        egg(g, 0xaa4a23, 0, 0.58, 0, 0.34, 0.48, 0.15);
        egg(g, gold, 0, 0.59, 0.06, 0.3, 0.42, 0.12);
        for (let j = -1; j < 2; j++) arc(g, iv, 0.012, [j * 0.055, 0.38, 0.186], [j * 0.035, 1.7, 0.05]);
        return;
      }
      if (k === 'tray') {
        rod(0.2, 0.055, 0.45);
        return;
      }
      egg(g, c, 0, 0.43, 0, 0.29, 0.34, 0.29);
      if (k === 'bottle' || k === 'gourd') {
        egg(g, c, 0, 0.78, 0, k === 'gourd' ? 0.21 : 0.13, 0.22, 0.18);
        rod(0.97, 0.08, 0.145);
      } else {
        rod(0.74, 0.08, 0.14);
        if (k === 'lantern') rod(0.15, 0.08, 0.2);
      }
      jewel(g, 0, 0.42, 0.28);
    }
    let {
        name: n,
        animal: a,
        headgear: hat,
        hair_style: hs,
        hair,
        fur,
        prop: k,
        extras: ex,
        c1: c,
        c2: b,
        skin,
        beard_color: bc,
      } = p,
      F = p.gender === 'f',
      pig = a === 'pig',
      mon = a === 'monkey',
      fighter = p.outfit === 'armor' || mon,
      angry = !F && (p.expr === 'fierce' || fighter),
      dark = new T.Color(c).multiplyScalar(0.38),
      sides = [-1, 1],
      body = group(root, 0, 1),
      head = group(body, 0, 1.59),
      arms = [],
      legs = [],
      eyes = [],
      tails = [],
      wings = [];
    if (a && !mon) skin = fur;
    if (pig) {
      c = 0x1e2e58;
      skin = 0xffa18d;
    }
    if (mon) {
      hair = fur;
      b = red;
    }
    if (n === '沙悟净') {
      hat = 'goldband';
      bc = 0x622023;
    }
    if (n === '铁扇炉灵') {
      hat = 'helmet';
      c = red;
      ex = ['flame'];
    }
    if (n === '无相心魔') {
      skin = 0x68467e;
      hat = 'horns_gold';
      c = ink;
      angry = true;
    }
    if (n === '人参果树精') {
      hair = 0x1b8e49;
      hs = 'curls';
      c = 0x855531;
    }
    let wide = pig ? 1.16 : F ? 0.87 : 1,
      robe = group(body);
    robe.scale.x = wide;
    lat(
      robe,
      c,
      0,
      [
        [0, -0.63],
        [0.93, -0.63],
        [0.96, -0.59],
        [0.81, -0.34],
        [0.66, 0.02],
        [0.72, 0.44],
        [0.65, 0.79],
        [0.43, 1],
        [0, 1],
      ],
      0.78,
    );
    for (let [y, w, h, col] of [
      [-0.59, 0.965, 0.055, gold],
      [-0.49, 0.91, 0.025, gold],
      [0.01, 0.716, 0.19, dark],
      [-0.09, 0.726, 0.032, gold],
      [0.116, 0.718, 0.036, gold],
    ])
      band(robe, col, y, w, h, 0.79);
    for (let s of sides) {
      arc(robe, b, 0.095, [s * 0.48, 0.93, 0.28], [s * 0.33, 0.68, 0.48], [-s * 0.29, 0.17, 0.52]);
      arc(robe, gold, 0.022, [s * 0.58, 0.91, 0.27], [s * 0.43, 0.66, 0.49], [-s * 0.19, 0.17, 0.593]);
      for (let j = 0; j < 3; j++) egg(robe, gold, s * (0.35 + j * 0.105), 0.01, 0.51 - j * 0.053, 0.041);
      let panel = group(robe, s * 0.39, -0.29, 0.54);
      panel.rotation.set(-0.3, 0.41 * s, 0.23 * s);
      egg(panel, gold, 0, 0, 0, 0.244, 0.29, 0.058);
      egg(panel, dark, 0, 0, 0.019, 0.219, 0.266, 0.052);
      arc(panel, gold, 0.018, [-0.14, 0.015, 0.065], [0, -0.084, 0.077], [0.14, 0.015, 0.065]);
    }
    if (pig) egg(robe, skin, 0, 0.4, 0.42, 0.53, 0.57, 0.38);
    else {
      egg(robe, gold, 0, -0.32, 0.69, 0.22, 0.34, 0.068);
      egg(robe, b, 0, -0.32, 0.72, 0.18, 0.285, 0.067);
      jewel(robe, 0, 0, 0.611, jade, 0.163);
      jewel(robe, 0, -0.4, 0.79, c, 0.065);
    }
    if (ex.includes('beads') || n === '沙悟净')
      for (let j = -5; j <= 5; j++)
        egg(robe, j % 3 ? ink : gold, 0.11 * j, 0.47 + 0.013 * j * j, 0.63 - 0.01 * j * j, 0.079);
    if (p.halo) for (let w of [0.99, 1.07]) ring(body, gold, 0, 1.54, -0.55, w, 0.024);
    if (!fighter && !pig) {
      for (let j = -2; j <= 2; j++) {
        let fold = group(robe);
        fold.rotation.y = pi + 0.35 * j;
        arc(fold, gold, 0.015, [0, 0.11, 0.69], [0, -0.29, 0.787], [0, -0.566, 0.94]);
        fold.scale.z = 0.79;
      }
    }
    if (F || p.outfit === 'taoist' || p.outfit === 'kasaya') {
      let skirt = group(robe);
      lat(
        skirt,
        dark,
        -0.78,
        [
          [0, 0],
          [1.04, 0],
          [0.876, 0.31],
          [0, 0.34],
        ],
        0.76,
      );
      band(skirt, gold, -0.75, 1.04, 0.035, 0.76);
      band(skirt, b, -0.675, 1.002, 0.045, 0.76);
    }
    if (ex.includes('shell')) {
      egg(body, 0x286256, 0, 0.42, -0.49, 1.08, 1.13, 0.59);
      ring(body, gold, 0, 0.42, -0.59, 1.08, 0.064);
    }
    for (let s of sides) {
      let leg = group(root, s * 0.44, 0.65);
      legs.push(leg);
      egg(leg, b, 0, -0.23, 0, 0.284, 0.4, 0.27);
      band(leg, gold, -0.34, 0.29, 0.07);
      egg(leg, ink, s * 0.046, -0.477, 0.072, 0.337, 0.18, 0.431);
      egg(leg, gold, s * 0.046, -0.578, 0.082, 0.338, 0.052, 0.422);
      egg(leg, dark, s * 0.046, -0.616, 0.082, 0.336, 0.04, 0.414);
      plume(leg, gold, 0.038, [-0.18, -0.42, 0.39], [0, -0.49, 0.502], [0.28, -0.39, 0.38]);
      let arm = group(body, s * 0.813 * wide, 0.71),
        elbow = group(arm, s * 0.16, -0.37, 0.03),
        hand = group(elbow, -s * 0.074, 0.035, 0.58);
      arms.push({ arm, elbow, hand });
      egg(arm, c, s * 0.1, -0.18, 0, 0.302, 0.46, 0.33, s * 0.28);
      let cap = group(arm, s * 0.07, 0, 0);
      cap.rotation.z = 0.26 * s;
      lat(
        cap,
        fighter ? b : c,
        0,
        [
          [0, -0.11],
          [0.407, -0.1],
          [0.371, 0.047],
          [0.27, 0.218],
          [0.11, 0.287],
          [0, 0.29],
        ],
        0.98,
      );
      band(cap, gold, -0.084, 0.41, 0.047);
      jewel(cap, 0, 0.035, 0.38, c, 0.072);
      let cuff = group(elbow);
      cuff.rotation.x = pi / 2;
      lat(cuff, c, 0, [
        [0, -0.2],
        [0.23, -0.17],
        [0.337, 0.05],
        [0.29, 0.41],
        [0, 0.44],
      ]);
      band(cuff, gold, 0.075, 0.346, 0.043);
      band(cuff, gold, 0.4, 0.309, 0.05);
      band(cuff, dark, 0.32, 0.313, 0.095);
      jewel(elbow, 0, 0.317, 0.29, jade, 0.064);
      egg(hand, skin, 0, 0, 0, 0.194, 0.194, 0.164);
      for (let i = -1; i <= 1; i++) egg(hand, skin, 0, i * 0.081, 0.112, 0.157, 0.061, 0.08);
      egg(hand, skin, -s * 0.132, 0.08, 0.079, 0.084, 0.125, 0.077, -s * 0.48);
      if (s === 1) weapon(hand, k, p.prop_color || b, n);
      if (ex.includes('cape') || mon || n === '哪吒' || F) {
        let tail = group(body, s * 0.46, 0.88, -0.37);
        tails.push(tail);
        for (let [v, w] of [
          [gold, 0.151],
          [F ? b : red, 0.14],
        ]) {
          let m = plume(
            tail,
            v,
            w,
            [0, 0, 0],
            [s * 0.56, -0.49, -0.21],
            [s * 0.94, -1.1, -0.42],
            [s * 1.32, -0.78, -0.57],
          );
          m.scale.z = v === gold ? 1 : 0.88;
        }
      }
      if (ex.includes('wings') || a === 'eagle') {
        let wing = group(body, s * 0.49, 0.53, -0.4);
        wings.push(wing);
        for (let i = 0; i < 7; i++)
          plume(
            wing,
            i % 2 ? b : c,
            0.174,
            [0, 0, 0],
            [s * 0.72, 0.48 - 0.13 * i, -0.21],
            [s * (1.48 - 0.09 * i), 1.42 - 0.34 * i, -0.52],
          );
      }
      if (ex.includes('spiderlegs') || /蜈蚣/.test(n))
        for (let i = 0; i < 4; i++)
          plume(
            body,
            ink,
            0.086,
            [s * 0.58, 0.44, -0.3],
            [s * 1.42, 1.46 - i * 0.44, -0.55],
            [s * 1.76, 0.47 - i * 0.36, 0],
          );
    }
    if (ex.includes('tail') || ex.includes('scorpiontail') || a === 'scorpion') {
      let q = group(body, 0, -0.17, -0.45);
      tails.push(q);
      plume(q, fur, 0.144, [0, 0, 0], [-1.26, 0.12, -0.66], [-1.63, 1.27, -0.51], [-1.22, 1.1, -0.45]);
    }
    if (ex.includes('flame') || n === '人参果树精')
      for (let j = -4; j <= 4; j++)
        plume(
          head,
          n === '人参果树精' ? hair : j % 2 ? gold : red,
          0.183,
          [0.16 * j, 0.44, 0],
          [0.21 * j, 0.85 - j * j * 0.018, 0],
          [0.28 * j + 0.11, 1.37 - 0.039 * j * j, 0],
        );
    let face = egg(head, skin, 0, 0, 0, 0.877, 0.802, 0.79);
    if (hs !== 'bald' || mon) {
      egg(head, hair, 0, 0.146, -0.18, 0.925, 0.839, 0.797);
      if (hs === 'long' || F) egg(head, hair, 0, -0.25, -0.44, 0.97, 1.13, 0.56);
    }
    if (hs === 'curls' || a === 'lion' || hs === 'mane')
      for (let j = 0; j < 22; j++) {
        let u = (j * pi) / 11;
        if (hs === 'curls' && cos(u) < 0.28) continue;
        egg(
          head,
          a === 'lion' ? new T.Color(fur).multiplyScalar(0.56) : hair,
          0.826 * sin(u),
          0.8 * cos(u),
          -0.05,
          0.246,
          0.28,
          0.31,
          -u,
        );
      }
    if (hs === 'topknot' || (hs === 'bun' && n !== '哪吒')) {
      egg(head, hair, 0, 0.86, -0.18, 0.389, 0.34, 0.37);
      band(head, gold, 0.78, 0.4, 0.066);
    }
    if (hs === 'curls')
      for (let j = -3; j <= 3; j++) egg(head, hair, 0.205 * j, 0.621, 0.456 - 0.021 * j * j, 0.156);
    if (hat === 'hat' || hat === 'taoist' || hat === 'helmet') {
      lat(
        head,
        hat === 'helmet' ? c : ink,
        0.31,
        [
          [0, 0],
          [0.927, 0],
          [0.91, 0.17],
          [0.75, 0.466],
          [0.43, 0.65],
          [0, 0.687],
        ],
        0.93,
      );
      band(head, gold, 0.326, 0.937, 0.044, 0.94);
      egg(head, gold, 0, 1, 0, 0.11, 0.054, 0.11);
      jewel(head, 0, 0.43, 0.845);
    }
    if (['goldband', 'monkcrown', 'lotuscrown', 'crown'].includes(hat)) {
      band(head, gold, 0.44, 0.888, 0.13, 0.932);
      jewel(head, 0, 0.44, 0.834, jade, 0.115);
      if (hat !== 'goldband')
        for (let j = -2; j <= 2; j++) {
          let q = group(head);
          q.rotation.y = j * 0.55;
          let y = 0.721 - 0.048 * Math.abs(j);
          egg(q, gold, 0, y, 0.68, 0.227, 0.365, 0.128);
          egg(q, hat === 'lotuscrown' ? iv : red, 0, y, 0.71, 0.19, 0.323, 0.119);
          jewel(q, 0, y, 0.82, jade, 0.099);
          egg(q, gold, 0, y + 0.355, 0.68, 0.058);
        }
    }
    if (n === '观音') egg(head, iv, 0, 0.06, -0.44, 1, 1.14, 0.64);
    if (p.beard !== 'none') {
      let l = p.beard === 'long' ? 0.85 : 0.42;
      bc = bc || hair;
      egg(head, bc, 0, -0.5, 0.3, 0.682, 0.43, 0.452);
      for (let j = -2; j <= 2; j++)
        plume(
          head,
          bc,
          0.167,
          [j * 0.19, -0.43, 0.58],
          [j * 0.154, -0.61, 0.692],
          [j * 0.08 + 0.08, -0.57 - l + j * j * 0.076, 0.49],
        );
    }
    for (let s of sides) {
      let big = pig || n === '顺风耳' || a === 'elephant',
        ear = group(head, s * 0.842, 0, 0.01);
      ear.rotation.z = -s * (big ? 0.59 : 0.26);
      egg(ear, skin, 0, 0, 0, big ? 0.38 : 0.196, big ? 0.58 : 0.287, 0.175);
      egg(ear, 0xd76958, 0, 0, 0.081, big ? 0.29 : 0.131, big ? 0.48 : 0.19, 0.126);
      if (F || n === '顺风耳') ring(ear, gold, 0, -0.31, 0.11, 0.096, 0.031);
      if (ex.includes('six_ears'))
        for (let j of [-1, 1]) egg(ear, fur, 0.056 * s, 0.32 * j, -0.03, 0.192, 0.19, 0.11);
      if (n === '哪吒') {
        egg(head, ink, s * 0.72, 0.706, -0.105, 0.361);
        bloom(head, s * 0.75, 0.7, 0.243, red);
      }
      if (F || n === '哪吒' || mon) {
        let lock = egg(head, hair, s * 0.464, 0.545, 0.514, 0.52, 0.211, 0.154, -s * 0.51);
        lock.rotation.y = s * 0.57;
        if (F) plume(head, hair, 0.132, [s * 0.67, 0.52, 0.34], [s * 0.815, 0.14, 0.343], [s * 0.75, -0.55, 0.39]);
      }
      if (hat === 'flower' && s === 1) {
        bloom(head, 0.727, 0.591, 0.52, 0xe34167);
        plume(head, gold, 0.043, [0.487, 0.54, 0.42], [0.868, 0.73, 0.35], [1.24, 0.84, 0.21]);
      }
      if (hat === 'feathers' || a === 'eagle' || a === 'fish' || mon)
        for (let j = 0; j < 3; j++)
          plume(
            head,
            mon ? fur : j % 2 ? gold : b,
            0.128,
            [s * 0.18, 0.66, 0],
            [s * 0.49, 0.875 - j * 0.112, 0],
            [s * (0.83 + 0.108 * j), 1.18 - 0.166 * j, -0.28],
          );
      if (['rabbit', 'horse', 'wolf', 'mouse', 'tiger', 'leopard'].includes(a)) {
        let h = a === 'rabbit' ? 0.74 : 0.3;
        egg(head, fur, s * 0.577, 0.78, -0.025, 0.25, h, 0.177, -s * 0.29);
        egg(head, 0xe78571, s * 0.577, 0.78, 0.045, 0.167, h * 0.81, 0.129, -s * 0.29);
      }
      if (['goat', 'dragon', 'bull', 'deer'].includes(a) || hat.startsWith('horns')) {
        let col = hat === 'horns_silver' ? 0xbbd1eb : gold;
        plume(head, col, 0.201, [s * 0.591, 0.564, 0], [s * 0.968, 0.803, -0.028], [s * 0.918, 1.35, -0.228]);
        if (a === 'deer' || a === 'dragon')
          plume(head, col, 0.09, [s * 0.92, 0.84, 0], [s * 1.14, 0.96, 0], [s * 1.24, 1.22, 0]);
      }
      if (a === 'tiger' || a === 'leopard')
        for (let i = 0; i < 3; i++)
          plume(
            head,
            ink,
            0.057,
            [s * 0.728, 0.26 - i * 0.161, 0.403],
            [s * 0.65, 0.21 - i * 0.161, 0.52],
            [s * 0.526, 0.17 - i * 0.161, 0.61],
          );
      let eye = group(head, s * 0.324, 0.009, 0.729);
      eye.rotation.y = 0.361 * s;
      eye.rotation.z = s * (angry ? 0.31 : 0.045);
      eyes.push(eye);
      if (p.expr === 'calm' || pig || n === '顺风耳') {
        arc(eye, ink, 0.031, [-0.162, 0, -0.006], [0, pig ? 0.068 : -0.054, 0.03], [0.162, 0, -0.006]);
      } else {
        egg(eye, white, 0, 0, 0, 0.181, 0.107, 0.038);
        egg(eye, ink, -s * 0.012, 0, 0.033, 0.107, 0.122, 0.046);
        egg(eye, angry ? gold : 0x984727, -s * 0.012, -0.036, 0.06, 0.075, 0.073, 0.027);
        egg(eye, ink, -s * 0.012, 0, 0.074, 0.051, 0.079, 0.013);
        egg(eye, white, -0.041, 0.042, 0.086, 0.032);
        plume(eye, ink, 0.032, [-s * 0.142, 0.038, 0.019], [s * 0.06, 0.108, 0.033], [s * 0.244, 0.121, -0.021]);
      }
      plume(
        head,
        ink,
        angry ? 0.067 : 0.033,
        [s * 0.135, 0.174, 0.752],
        [s * 0.351, angry ? 0.268 : 0.24, 0.685],
        [s * 0.619, angry ? 0.352 : 0.182, 0.526],
      );
      if (!angry && !a) egg(head, 0xfa9173, s * 0.444, -0.164, 0.651, 0.118, 0.047, 0.018).rotation.y = s * 0.54;
      if (p.beard !== 'none')
        plume(head, bc, 0.085, [s * 0.035, -0.232, 0.798], [s * 0.25, -0.32, 0.74], [s * 0.54, -0.247, 0.648]);
    }
    if (ex.includes('many_eyes'))
      for (let j = -2; j <= 2; j++) {
        jewel(robe, j * 0.21, 0.35, 0.615 - 0.024 * j * j, gold, 0.08);
        egg(robe, ink, j * 0.21, 0.35, 0.699 - 0.024 * j * j, 0.037);
      }
    if (mon) {
      for (let s of sides) {
        plume(head, fur, 0.123, [s * 0.8, 0.27, 0.24], [s * 0.762, -0.144, 0.386], [s * 0.348, -0.603, 0.408]);
        plume(head, fur, 0.065, [s * 0.425, 0.41, 0.57], [s * 0.197, 0.354, 0.725], [0, 0.235, 0.79]);
      }
    }
    if (ex.includes('third_eye') || ex.includes('many_eyes')) {
      jewel(head, 0, 0.277, 0.741, gold, 0.118);
      egg(head, ink, 0, 0.281, 0.855, 0.036, 0.088, 0.021);
    } else if (F) egg(head, red, 0, 0.284, 0.747, 0.033, 0.062, 0.03);
    let muzzle = a && !['eagle', 'elephant', 'rabbit', 'fish'].includes(a);
    if (muzzle) {
      egg(
        head,
        mon ? skin : pig ? 0xff8d84 : iv,
        0,
        -0.219,
        0.713,
        pig ? 0.314 : 0.428,
        pig ? 0.212 : 0.25,
        a === 'horse' ? 0.44 : 0.226,
      );
      for (let s of sides)
        egg(
          head,
          pig ? 0x8c3535 : ink,
          s * (pig ? 0.114 : 0.048),
          -0.18,
          a === 'horse' ? 1.143 : 0.931,
          pig ? 0.042 : 0.045,
          pig ? 0.081 : 0.024,
          0.024,
        );
    } else if (a === 'elephant')
      plume(head, skin, 0.226, [0, -0.161, 0.713], [0, -0.68, 1.18], [-0.25, -0.92, 1.21], [-0.43, -0.69, 1.26]);
    else
      egg(
        head,
        a === 'eagle' ? gold : skin,
        0,
        -0.142,
        0.766,
        a === 'eagle' ? 0.193 : 0.079,
        a === 'eagle' ? 0.276 : 0.055,
        a === 'eagle' ? 0.22 : 0.076,
      );
    if (a === 'horse') {
      egg(head, fur, 0, -0.234, 0.766, 0.348, 0.41, 0.478);
      for (let s of sides) {
        egg(head, ink, s * 0.139, -0.33, 1.198, 0.049, 0.062, 0.025);
        arc(
          head,
          red,
          0.036,
          [s * 0.78, 0.183, 0.335],
          [s * 0.554, -0.19, 0.646],
          [s * 0.324, -0.259, 0.902],
          [0, -0.245, 1.25],
        );
      }
      for (let j = 0; j < 5; j++)
        plume(head, iv, 0.167, [0, 0.648, 0.31], [0.175, 0.866, -j * 0.21], [0.335, 0.526, -0.45 - j * 0.18]);
    }
    if (a === 'rhino') plume(head, iv, 0.124, [0, -0.145, 0.849], [0, 0.069, 1.012], [0, 0.39, 1.074]);
    if (!['elephant', 'eagle', 'horse'].includes(a)) {
      let z = muzzle ? 0.92 : 0.752,
        y = pig ? -0.43 : -0.311;
      arc(head, 0x801e27, 0.019, [-0.141, y, z - 0.027], [0, y - 0.044, z], [0.141, y, z - 0.027]);
    }
    return bake(root, { k, body, head, eyes, legs, arms, tails, wings });
  }
  function animate({ k, body, head, eyes, legs, arms, tails, wings }, t, step, hit, hurt = 0) {
    let wave = sin(t * 2.45);
    body.position.y = 1 + 0.033 * wave + 0.092 * Math.abs(step) - hit * 0.125;
    body.rotation.set(0.058 * wave + 0.186 * hit - 0.32 * hurt, 0.12 * step - 0.63 * hit, 0.032 * wave);
    head.rotation.set(0.058 * sin(t * 3), 0.19 * sin(t * 1.5) + 0.36 * hit, 0.037 * wave);
    eyes.forEach((e) => (e.scale.y = 1 - 0.944 * Math.pow(Math.max(0, cos(t * 2.13 + 2)), 140)));
    legs.forEach((l, i) => {
      let v = step * (2 * i - 1);
      l.rotation.x = 0.711 * v;
      l.position.y = 0.65 + 0.12 * Math.max(0, v) - 0.09 * hit;
      l.rotation.z = (2 * i - 1) * (0.075 + 0.284 * hit);
    });
    arms.forEach(({ arm, elbow, hand }, i) => {
      let s = i * 2 - 1;
      arm.rotation.set(
        s * 0.469 * step - 0.16 - 0.19 * wave - (i ? 0.87 : -0.34) * hit,
        s * 0.095,
        s * (0.13 + 0.136 * wave + hit * 0.48),
      );
      elbow.rotation.x = -0.17 - 0.19 * wave + 0.35 * hit;
      elbow.rotation.y = -s * (i && k !== 'none' ? -0.38 : 0.62) + hit * 0.24;
      hand.rotation.set(
        -arm.rotation.x - elbow.rotation.x + hit * 1.28,
        0,
        -arm.rotation.z - 0.095 * s + hit * 0.38,
      );
    });
    tails.forEach((q, i) => (q.rotation.x = 0.27 * sin(t * 3 + i) + hit * 0.57));
    wings.forEach((q, i) => (q.rotation.y = (2 * i - 1) * (0.43 * sin(t * 4) + 0.22)));
  }

  // 将静态细节烘焙到最近的活动关节，整个人物只提交一次绘制。
  function bake(root, rig) {
    const { body, head, eyes, legs, arms, tails, wings } = rig;
    const joints = [
      root,
      body,
      head,
      ...eyes,
      ...legs,
      ...arms.flatMap((a) => [a.arm, a.elbow, a.hand]),
      ...tails,
      ...wings,
    ];
    const pos = [],
      normal = [],
      color = [],
      index = [],
      ids = [],
      weights = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.geo) return;
      let parent = o.parent;
      while (!joints.includes(parent)) parent = parent.parent;
      const id = joints.indexOf(parent),
        offset = pos.length / 3,
        g = o.geo.applyMatrix4(o.matrixWorld);
      const attr = g.attributes;
      for (let i = 0; i < attr.position.count; i++) {
        pos.push(attr.position.getX(i), attr.position.getY(i), attr.position.getZ(i));
        normal.push(attr.normal.getX(i), attr.normal.getY(i), attr.normal.getZ(i));
        color.push(o.color.r, o.color.g, o.color.b);
        ids.push(id, 0, 0, 0);
        weights.push(1, 0, 0, 0);
      }
      for (let i of g.index.array) index.push(i + offset);
    });
    const geo = new T.BufferGeometry();
    geo.setIndex(index);
    for (const [key, arr] of Object.entries({ position: pos, normal, color }))
      geo.setAttribute(key, new T.Float32BufferAttribute(arr, 3));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    geo.computeBoundingBox();
    const defs = joints.map((o) => ({
      parent: joints.indexOf(o.parent),
      position: o.position,
      rotation: o.rotation,
    }));
    return {
      geo,
      create() {
        const bones = defs.map((d) => {
          const b = new T.Bone();
          b.position.copy(d.position);
          b.rotation.copy(d.rotation);
          return b;
        });
        defs.forEach((d, i) => {
          if (i) bones[d.parent].add(bones[i]);
        });
        let i = 3;
        const take = () => bones[i++];
        const poseRig = {
          k: rig.k,
          body: bones[1],
          head: bones[2],
          eyes: eyes.map(take),
          legs: legs.map(take),
          arms: arms.map(() => ({ arm: take(), elbow: take(), hand: take() })),
          tails: tails.map(take),
          wings: wings.map(take),
        };
        const fillMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, side: T.DoubleSide });
        const mesh = new T.SkinnedMesh(geo, fillMat);
        mesh.add(bones[0]);
        mesh.bind(new T.Skeleton(bones));
        mesh.frustumCulled = false;
        return { root: mesh, fillMat, play: (...args) => animate(poseRig, ...args) };
      },
    };
  }
  function show() {
    const dialog = document.createElement('dialog');
    dialog.className = 'cast-view';
    dialog.innerHTML = `<header><strong>${XY.Glyph.render('西行群像')}</strong><output></output>
      <button aria-label="关闭">${XY.Glyph.render('关闭')}</button></header>
      <canvas aria-label="拖动调整手办倾角"></canvas>
      <footer><button aria-label="上一个">‹</button>
      <select data-gx-keep aria-label="角色">${names.map((n) => `<option>${n}</option>`).join('')}</select>
      <button aria-label="下一个">›</button></footer>
      <footer>${['待机', '行走', '出招'].map((n) => `<button aria-label="${n}">${XY.Glyph.render(n)}</button>`).join('')}</footer>`;
    const canvas = dialog.querySelector('canvas'),
      select = dialog.querySelector('select');
    document.body.append(dialog);
    dialog.showModal();
    const ctx = canvas.getContext('2d');
    let frame, mode = 0, angle = 0;
    function choose(i) {
      select.selectedIndex = (i + names.length) % names.length;
      dialog.querySelector('output').textContent = `${select.selectedIndex + 1} / ${names.length}`;
      angle = 0;
    }
    function resize() {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
    }
    const [close, prev, next, ...actions] = dialog.querySelectorAll('button');
    close.onclick = () => dialog.close();
    prev.onclick = () => choose(select.selectedIndex - 1);
    next.onclick = () => choose(select.selectedIndex + 1);
    select.onchange = () => choose(select.selectedIndex);
    actions.forEach(
      (b, i) =>
        (b.onclick = () => {
          mode = i;
          actions.forEach((x) => x.setAttribute('aria-pressed', x === b));
        }),
    );
    actions[0].click();
    let start;
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      start = e.clientX;
    };
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        angle += (e.clientX - start) * 0.015;
        start = e.clientX;
      }
    };
    choose(0);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    function draw(ms) {
      frame = requestAnimationFrame(draw);
      const img = window.Figurines.image(select.value);
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      if (!img) return;
      const t = ms / 1000, step = mode === 1 ? sin(t * 7) : 0;
      const strike = mode === 2 ? (0.5 - 0.5 * cos(t * 5)) ** 5 : 0;
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight) * .8;
      const x = img.naturalWidth * scale, y = img.naturalHeight * scale;
      ctx.save();
      ctx.translate(w * (.5 + .05 * strike), h * .52 - y * .045 * Math.abs(step));
      ctx.rotate(.06 * step + .14 * strike);
      ctx.transform(.86 + .14 * cos(angle), .1 * sin(angle), 0, 1 + .012 * sin(t * 3), 0, 0);
      ctx.drawImage(img, -x / 2, -y / 2, x, y);
      ctx.restore();
    }
    frame = requestAnimationFrame(draw);
    dialog.onclose = () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      dialog.remove();
    };
  }
  return { names, resolve, build, show };
})();
