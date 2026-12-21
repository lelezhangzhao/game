// 用对称的笔画、分色与金饰组成离线矢量半身像。
XY.portrait = (() => {
  const cache = new Map();
  const pair = shape => shape + `<g transform="translate(200 0) scale(-1 1)">${shape}</g>`;
  const path = (d,fill='#1e2927',stroke='none',width=2) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const gem = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const gold = 'url(#gold)', black = '#18272a', red = '#ac3520';
  return (id, skin) => {
    const sk = skin && typeof skin === 'object' ? skin : null;
    const key = id + '|' + (sk ? JSON.stringify(sk) : '');
    if (cache.has(key)) return cache.get(key);
    const stage = XY.STAGES[Number(id)-1];
    const name = stage?.boss || '';
    const tang = id === 'tang', monkey = id === 'wukong', pig = id === 'bajie' || id === 4;
    const sha = id === 'sha' || id === 5, bone = id === 'bone' || id === 7 || /夫人|公主|女|精灵|仙子|菩萨|娘娘/.test(name);
    const beast = !tang && !monkey && !pig && !sha && !bone;
    const tone = ({木:'#346553',水:'#32597b',金:'#a3622b',土:'#653523',火:'#a52b25'})[stage?.elem] || '#783128';
    const cloth = sk?.cloth || (tang ? red : monkey ? '#c8791c' : pig ? '#304553' : sha ? '#237368' : bone ? '#462945' : tone);
    const skinColor = sk?.skin || (pig ? '#ffbc9f' : sha ? '#c78452' : bone ? '#fff9e8' : beast ? '#ddb06a' : '#ffe0ac');
    const accent = sk?.accent || '#f3ba56';
    const acc = Array.isArray(sk?.accessory) ? sk.accessory : [];
    const has = name => acc.includes(name);
    let art = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 200 200"><defs>
      <linearGradient id="gold" x2=".3" y2="1"><stop stop-color="#fff6a0"/><stop offset=".45" stop-color="${sk?.accent || '#f3ba56'}"/><stop offset=".7" stop-color="#a85818"/><stop offset="1" stop-color="#fbd479"/></linearGradient>
      <radialGradient id="face" cx=".42" cy=".37" r=".66"><stop stop-color="${skinColor}"/><stop offset=".66" stop-color="${skinColor}"/><stop offset="1" stop-color="${pig?'#bb5352':bone?'#ad7870':'#ac552c'}"/></radialGradient>
      <radialGradient id="sky"><stop stop-color="#f9cc78"/><stop offset="1" stop-color="${bone?'#563345':'#153e3b'}"/></radialGradient>
    </defs><circle cx="100" cy="100" r="100" fill="url(#sky)"/><circle cx="100" cy="97" r="84" stroke="#ffd97a" stroke-width="1" fill="none"/>`;
    if (has('halo')) art += `<circle cx="100" cy="82" r="62" fill="none" stroke="${accent}" stroke-width="7" opacity=".78"/><circle cx="100" cy="82" r="72" fill="none" stroke="#fff6d0" stroke-width="2" opacity=".55"/>`;
    if (has('cloud')) art += pair(path('M18 168Q34 148 58 158Q70 140 92 154Q110 142 124 162Q146 156 154 172Q120 186 72 182Q38 184 18 168Z','#f6f4ea',accent,2));
    if (has('cape')) art += pair(path('M74 128Q34 138 18 196H92L100 152Z',accent,'#6d2a1c',3));
    art += pair(path('M0 205Q20 159 76 154L80 121H100V205Z',cloth,black,3) + path('M40 162L66 151L111 204H92Z',gold) + path('M45 164L63 156L103 204H96Z',black));
    if (bone || sha) art += pair(path('M100 24Q39 13 34 89T7 160Q33 175 51 146L40 164Q90 157 100 101Z'));
    if (monkey || beast) art += pair(path('M100 37L75 11L76 30L33 21L41 45L15 43L39 79L12 75L37 114L19 129L55 138L39 149L100 170Z',monkey?'#913622':tone,black,3));
    art += pair(pig ? path('M62 63Q-3 27 9 108Q12 139 46 148L58 113Z','url(#face)',black,4)+path('M40 111Q4 76 22 70L55 86Z','#ad4c44') : path('M56 89Q20 66 32 111Q35 130 59 129Z','url(#face)',black,3));
    art += path(pig ? 'M36 91Q43 34 100 39Q157 34 164 91C204 185 -4 185 36 91Z':'M44 88Q44 25 100 24Q156 25 156 88L150 123Q141 152 100 164Q59 152 50 123Z','url(#face)',black,3);
    if (monkey) art += pair(path('M100 93Q50 47 57 105L71 128L53 121L38 53H100Z','#a0441d')+path('M52 79Q76 65 100 95Q80 74 64 94L61 110Z','#d97740'));
    if (bone) art += pair(path('M102 40Q97 81 48 100L54 134Q21 102 37 55Q53 15 100 30Z',black)+path('M48 81Q86 59 93 40Q83 71 48 81','#50605a')+path('M60 54L14 14L30 64L8 52L36 90Z',gold)+gem(39,73,10,red)+path('M38 93L30 132L38 147L43 127Z',gold));
    if (beast) art += pair(path('M43 83Q8 50 26 6Q32 45 69 49L86 88Z',gold,black,3)+path('M99 39L78 28L95 79L69 52L88 94L100 101Z',tone)+path('M62 133L53 111L75 133Z','#fff2d7'));
    if (sha || pig) art += path('M37 85Q28 42 60 33Q103 -2 148 36L174 28L157 43L168 47L153 87Q108 57 37 85Z',black)+path('M35 74Q88 49 160 71L159 83Q95 64 39 86Z',gold)+gem(99,66,13,gold)+gem(99,66,8,cloth);
    if (tang) art += pair(path('M100 4L73 30L36 14L47 79L100 70Z',cloth,gold,5)+path('M50 39L71 60L55 63ZM100 18L83 49L100 62Z',gold)+path('M40 70L31 162L42 153L50 73Z',cloth,gold,2))+gem(100,46,9,red)+gem(100,85,3,red);
    if (monkey) art += path('M34 76Q96 48 166 76L164 65Q100 36 36 62Z',gold)+pair(path('M50 68C86 34 113 51 92 68Q82 73 80 61','none',gold,6));
    if (bone) art += path('M100 67L93 82L100 90L107 82Z',red);
    if (has('crown')) art += path('M68 34L74 12L88 26L100 6L112 26L126 12L132 34Q100 22 68 34Z',accent,black,2)+gem(100,22,5,red);
    if (has('official')) art += path('M64 34Q100 12 136 34L132 46Q100 30 68 46Z',black)+path('M52 40Q100 20 148 40L144 48Q100 30 56 48Z',accent,black,2);
    if (has('flowers')) art += pair(gem(152,56,10,'#d9403a')+gem(160,70,6,'#f0a44a')+path('M146 66L162 54', '#3f7a4d', '#3f7a4d', 3));
    if (has('scarf')) art += path('M58 148Q100 166 142 148L138 164Q100 182 62 164Z',accent,black,2);
    if (has('beads')) art += path('M72 146Q100 170 128 146','none',accent,5)+gem(100,162,7,accent);
    if (has('lotus')) art += pair(path('M40 176Q64 154 84 176Q64 190 40 176Z','#f7c5d0',accent,2)+path('M60 190Q82 170 100 190Q82 202 60 190Z','#fbe3ea',accent,2));
    art += pair(path(tang || pig ? 'M55 97Q68 82 89 93Q76 86 55 97':'M48 82Q63 82 92 95L89 100Q66 96 48 82',black) + path('M54 100L89 106Q74 121 54 100','#fff7df') + gem(76,107,6,black)+gem(74,104,2,'white')+path('M50 96Q68 104 90 105L82 108Q60 108 50 96',black));
    art += path('M100 107L94 123L104 124','#c77952') + path('M85 135Q100 139 116 133Q102 146 85 135',bone?red:'#883622');
    if (pig) art += path('M77 122C77 98 123 98 123 122C123 139 77 139 77 122','#ed9378','#ab493b',3)+pair(gem(90,119,5,'#79352d'));
    if (sha || beast) art += pair(path('M99 127C88 110 77 145 49 117Q58 144 86 133L100 131M45 104Q74 160 100 142V196L79 168L73 176L52 142Z',black)+path('M55 133L76 154L87 175Z','#3b4844'));
    if (sha || tang) for(let i=0;i<12;i++) art += gem(33+i*12,155+29*Math.sin(i*Math.PI/11),sha?9:6,'#482c22')+gem(31+i*12,153+29*Math.sin(i*Math.PI/11),2,'#e8b470');
    art += '</svg>';
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art);
    cache.set(key,url);
    return url;
  };
})();

// 全身立绘：装备页人形居中（四角色 + 时装皮肤），返回 viewBox 0 0 140 260 的 data URI SVG。
XY.fullBody = (() => {
  const cache = new Map();
  const BASE = {
    tang: { cloth: '#ac3520', skin: '#ffe0ac' },
    wukong: { cloth: '#c8791c', skin: '#ffe0ac' },
    bajie: { cloth: '#304553', skin: '#ffbc9f' },
    sha: { cloth: '#237368', skin: '#c78452' }
  };
  return (id, skin) => {
    const hero = BASE[id] ? id : 'tang';
    const sk = skin && typeof skin === 'object' ? skin : null;
    const key = hero + '|' + (sk ? JSON.stringify(sk) : '');
    if (cache.has(key)) return cache.get(key);
    const base = BASE[hero];
    const cloth = sk?.cloth || base.cloth;
    const skinColor = sk?.skin || base.skin;
    const accent = sk?.accent || '#f3ba56';
    const acc = Array.isArray(sk?.accessory) ? sk.accessory : [];
    const has = n => acc.includes(n);
    const ink = '#18272a', gold = 'url(#fbGold)', red = '#b8321c';
    const shade = hero === 'bajie' ? '#bb5352' : hero === 'sha' ? '#8a4f2d' : '#d08f55';
    const pair = shape => shape + `<g transform="translate(140 0) scale(-1 1)">${shape}</g>`;
    let art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 260"><defs>
      <linearGradient id="fbGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".5" stop-color="${accent}"/><stop offset="1" stop-color="#a9793a"/></linearGradient>
      <radialGradient id="fbFace" cx=".42" cy=".35" r=".7"><stop offset="0" stop-color="${skinColor}"/><stop offset=".7" stop-color="${skinColor}"/><stop offset="1" stop-color="${shade}"/></radialGradient>
    </defs>`;
    art += `<ellipse cx="70" cy="249" rx="34" ry="6" fill="#1c1006" opacity=".22"/>`;
    art += `<circle cx="70" cy="46" r="34" fill="none" stroke="${accent}" stroke-width="2" opacity=".5"/>`;
    if (has('halo')) art += `<circle cx="70" cy="44" r="40" fill="none" stroke="${accent}" stroke-width="4" opacity=".82"/><circle cx="70" cy="44" r="46" fill="none" stroke="#fff6d0" stroke-width="1.5" opacity=".6"/>`;
    if (has('cape')) art += `<path d="M44 84 C24 108 16 166 12 214 L128 214 C124 166 116 108 96 84 Z" fill="${accent}" stroke="${ink}" stroke-width="2.4"/>`;
    if (hero === 'wukong') art += `<path d="M42 178 Q12 166 16 138 Q20 126 28 136" fill="none" stroke="${cloth}" stroke-width="5" stroke-linecap="round"/>`;
    if (hero === 'tang') {
      art += `<rect x="113" y="46" width="4" height="196" rx="2" fill="#c99a45" stroke="${ink}" stroke-width="1.6"/><circle cx="115" cy="42" r="11" fill="none" stroke="${gold}" stroke-width="2.4"/><circle cx="115" cy="42" r="4" fill="${cloth}" stroke="${ink}" stroke-width="1"/><circle cx="103" cy="36" r="3" fill="none" stroke="${accent}" stroke-width="1.6"/><circle cx="127" cy="36" r="3" fill="none" stroke="${accent}" stroke-width="1.6"/>`;
    } else if (hero === 'wukong') {
      art += `<rect x="110" y="38" width="6" height="204" rx="3" fill="${gold}" stroke="${ink}" stroke-width="1.8"/><rect x="107.5" y="38" width="11" height="16" rx="3" fill="${red}" stroke="${ink}" stroke-width="1.5"/><rect x="107.5" y="226" width="11" height="16" rx="3" fill="${red}" stroke="${ink}" stroke-width="1.5"/><path d="M111 64 V220" stroke="#fff6d0" stroke-width="1.6" opacity=".45"/>`;
    } else if (hero === 'bajie') {
      art += `<rect x="110" y="66" width="4" height="176" rx="2" fill="#7a4a22" stroke="${ink}" stroke-width="1.6"/><rect x="99" y="40" width="30" height="9" rx="3" fill="${gold}" stroke="${ink}" stroke-width="1.6"/><path d="M102 49 V62 M110 49 V64 M118 49 V64 M126 49 V62" fill="none" stroke="${gold}" stroke-width="4" stroke-linecap="round"/><path d="M99 45 H129" stroke="#fff3c8" stroke-width="1" opacity=".6"/>`;
    } else {
      art += `<rect x="112" y="48" width="4" height="196" rx="2" fill="#c99a45" stroke="${ink}" stroke-width="1.6"/><path d="M100 40 Q114 24 128 40 Q114 34 103 48 Z" fill="${gold}" stroke="${ink}" stroke-width="1.6"/><path d="M104 52 Q114 46 124 52" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="114" cy="42" r="4" fill="${red}" stroke="${ink}" stroke-width="1"/><path d="M106 240 L114 228 L122 240 L114 246 Z" fill="${gold}" stroke="${ink}" stroke-width="1.5"/>`;
    }
    if (has('cloud')) art += `<path d="M20 246 Q26 230 46 236 Q54 224 70 234 Q86 222 98 234 Q120 230 124 246 Q102 254 74 252 Q40 254 20 246 Z" fill="#f6f4ea" stroke="${accent}" stroke-width="2"/>`;
    if (has('lotus')) art += pair(`<path d="M30 236 Q52 216 70 238 Q52 248 30 236 Z" fill="#f7c5d0" stroke="${accent}" stroke-width="2"/>`);
    art += `<path d="M50 228 L64 228 L64 242 C64 246 56 246 52 244 L46 242 Z" fill="#1b2a2c" stroke="${ink}" stroke-width="2"/>
      <path d="M76 228 L90 228 L94 242 L88 244 C84 246 76 246 76 242 Z" fill="#1b2a2c" stroke="${ink}" stroke-width="2"/>
      <path d="M50 84 L90 84 L100 230 L40 230 Z" fill="#f7e6c2" stroke="${ink}" stroke-width="2.5"/>
      <path d="M70 76 C52 78 44 92 40 120 L24 178 C22 186 30 190 38 186 L46 162 L40 230 C54 237 86 237 100 230 L94 162 L102 186 C110 190 118 186 116 178 L100 120 C96 92 88 78 70 76 Z" fill="${cloth}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M40 230 C54 237 86 237 100 230" fill="none" stroke="${gold}" stroke-width="4"/>
      <path d="M24 178 C26 184 30 186 38 186 M116 178 C114 184 110 186 102 186" fill="none" stroke="${accent}" stroke-width="2.4"/>
      <path d="M50 86 L88 150 L97 136 L61 80 Z" fill="${gold}" stroke="${ink}" stroke-width="2"/>
      <path d="M60 80 L70 110 L80 80 L74 78 L70 92 L66 78 Z" fill="#fff3d6" stroke="${ink}" stroke-width="1.8"/>
      <rect x="48" y="150" width="44" height="11" rx="4" fill="${gold}" stroke="${ink}" stroke-width="2"/>
      <circle cx="70" cy="156" r="6" fill="${cloth}" stroke="${ink}" stroke-width="1.6"/>
      <path d="M70 162 L64 182 L68 180 L70 168 L73 181 L77 180 Z" fill="${accent}" stroke="${ink}" stroke-width="1.4"/>
      <path d="M48 92 C32 104 28 128 38 146 C48 152 60 144 64 132 L58 114 Z" fill="${cloth}" stroke="${ink}" stroke-width="2.5"/>
      <path d="M92 92 C108 104 112 128 102 146 C92 152 80 144 76 132 L82 114 Z" fill="${cloth}" stroke="${ink}" stroke-width="2.5"/>
      <path d="M38 146 C48 152 60 144 64 132 M102 146 C92 152 80 144 76 132" fill="none" stroke="${accent}" stroke-width="2.4"/>`;
    if (has('scarf')) art += `<path d="M48 86 Q70 100 92 86 L97 100 Q70 114 43 100 Z" fill="${accent}" stroke="${ink}" stroke-width="2"/>`;
    if (has('beads')) art += `<path d="M56 92 Q70 116 84 92" fill="none" stroke="${accent}" stroke-width="4"/><circle cx="70" cy="113" r="4" fill="${ink}" stroke="${accent}" stroke-width="1.2"/>`;
    art += `<path d="M62 122 Q70 112 78 122 L76 138 Q70 143 64 138 Z" fill="${skinColor}" stroke="${ink}" stroke-width="2"/>
      <path d="M70 116 V140" stroke="#c98a5a" stroke-width="1.4"/>
      <rect x="62" y="70" width="16" height="14" rx="4" fill="#f3c88a" stroke="${ink}" stroke-width="2"/>`;
    art += hero === 'bajie'
      ? pair(`<ellipse cx="40" cy="50" rx="10" ry="13" fill="url(#fbFace)" stroke="${ink}" stroke-width="2"/>`)
      : pair(`<ellipse cx="45" cy="54" rx="6" ry="8" fill="url(#fbFace)" stroke="${ink}" stroke-width="2"/>`);
    art += `<path d="M70 24 C51 24 44 38 44 54 C44 72 55 83 70 83 C85 83 96 72 96 54 C96 38 89 24 70 24 Z" fill="url(#fbFace)" stroke="${ink}" stroke-width="2.8"/>`;
    if (hero === 'wukong') {
      art += `<path d="M45 52 Q40 30 56 26 Q70 18 84 26 Q100 30 95 52 Q90 38 80 34 Q70 30 60 34 Q50 38 45 52 Z" fill="#a0441d" stroke="${ink}" stroke-width="2"/>`;
      art += pair(`<path d="M46 56 Q36 62 46 72 L54 68 Z" fill="#a0441d" stroke="${ink}" stroke-width="2"/>`);
    }
    if (hero === 'sha') art += `<path d="M54 68 Q56 90 70 95 Q84 90 86 68 Q80 79 70 79 Q60 79 54 68 Z" fill="${ink}"/>`;
    if (hero === 'bajie') {
      art += `<path d="M52 47 Q60 42 66 46 M88 47 Q80 42 74 46" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M53 55 Q60 60 66 55 M87 55 Q80 60 74 55" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="60" cy="56" r="2.2" fill="${ink}"/><circle cx="80" cy="56" r="2.2" fill="${ink}"/>
        <ellipse cx="70" cy="66" rx="11" ry="8" fill="#ed9378" stroke="#ab493b" stroke-width="2.2"/>
        <circle cx="65" cy="66" r="2" fill="#79352d"/><circle cx="75" cy="66" r="2" fill="#79352d"/>
        <path d="M62 76 Q70 81 78 76" fill="none" stroke="#883622" stroke-width="2.2" stroke-linecap="round"/>`;
    } else {
      art += `<path d="M52 47 Q60 42 66 46 M88 47 Q80 42 74 46" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M53 55 Q60 60 66 55 M87 55 Q80 60 74 55" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="60" cy="56" r="2.2" fill="${ink}"/><circle cx="80" cy="56" r="2.2" fill="${ink}"/>
        <path d="M70 57 L68 65 L72 65" fill="none" stroke="#c77952" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M64 72 Q70 76 76 72" fill="none" stroke="#883622" stroke-width="2.2" stroke-linecap="round"/>`;
    }
    if (hero === 'tang') art += `<circle cx="70" cy="38" r="2.6" fill="${red}"/>`;
    if (hero === 'tang') {
      art += `<path d="M45 32 L41 12 L54 23 L70 5 L86 23 L99 12 L95 32 C82 25 58 25 45 32 Z" fill="${cloth}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="45" y="29" width="50" height="7" rx="3" fill="${gold}" stroke="${ink}" stroke-width="1.8"/>
        <circle cx="70" cy="32.5" r="3.4" fill="${red}" stroke="${ink}" stroke-width="1"/>
        <path d="M45 34 C38 56 36 70 30 92 L39 90 C43 70 46 54 49 37 Z" fill="${cloth}" stroke="${accent}" stroke-width="1.6"/>
        <path d="M95 34 C102 56 104 70 110 92 L101 90 C97 70 94 54 91 37 Z" fill="${cloth}" stroke="${accent}" stroke-width="1.6"/>`;
    } else if (hero === 'wukong') {
      art += `<path d="M45 40 Q70 31 95 40" fill="none" stroke="${gold}" stroke-width="6" stroke-linecap="round"/><path d="M70 38 Q77 33 82 38" fill="none" stroke="${gold}" stroke-width="3" stroke-linecap="round"/><circle cx="70" cy="36" r="2.4" fill="${red}"/>`;
    } else if (hero === 'bajie') {
      art += `<path d="M46 34 Q44 14 70 11 Q96 14 94 34 Q70 25 46 34 Z" fill="${ink}" stroke="${ink}" stroke-width="2"/><path d="M46 33 Q70 24 94 33" fill="none" stroke="${gold}" stroke-width="4"/><circle cx="70" cy="29" r="3" fill="${red}" stroke="${accent}" stroke-width="1"/>`;
    } else {
      art += `<path d="M46 35 Q70 22 94 35 L93 43 Q70 31 47 43 Z" fill="${ink}"/><path d="M47 38 Q70 27 93 38" fill="none" stroke="${gold}" stroke-width="1.8" opacity=".9"/><circle cx="70" cy="37" r="3.2" fill="${red}" stroke="${accent}" stroke-width="1"/>`;
    }
    if (has('official')) art += `<path d="M48 34 Q50 13 70 12 Q90 13 92 34 Z" fill="${ink}"/><path d="M44 30 Q16 20 8 28 Q24 30 42 36 Z" fill="${ink}"/><path d="M96 30 Q124 20 132 28 Q116 30 98 36 Z" fill="${ink}"/><rect x="48" y="30" width="44" height="6" rx="2" fill="${gold}"/>`;
    else if (has('crown') && hero !== 'tang') art += `<path d="M48 30 L45 12 L57 21 L70 6 L83 21 L95 12 L92 30 Q70 23 48 30 Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><rect x="48" y="28" width="44" height="6" rx="2" fill="${gold}" stroke="${ink}" stroke-width="1.4"/><circle cx="70" cy="31" r="2.6" fill="${red}"/>`;
    if (has('flowers')) art += pair(`<circle cx="102" cy="46" r="5" fill="#d9403a"/><circle cx="108" cy="52" r="4" fill="#f0a44a"/><path d="M100 54 L110 44" stroke="#3f7a4d" stroke-width="3"/>`);
    art += '</svg>';
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art);
    cache.set(key, url);
    return url;
  };
})();

// 技能图标：按技能类型映射的内联 SVG，未知类型回退为技能首字。
XY.skillIcon = (() => {
  const gx = t => (XY.Glyph ? XY.Glyph.render(t) : t);
  const paths = {
    heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    shield: '<path d="M12 2l8 3v6c0 4.8-3.4 8.2-8 10-4.6-1.8-8-5.2-8-10V5z"/>',
    boost: '<path d="M12 3l7 8h-4v10H9V11H5z"/>',
    revive: '<path d="M12 4V1L8 5l4 4V6c3.3 0 6 2.7 6 6 0 1-.2 1.9-.7 2.7l1.5 1.5C19.6 14.9 20 13.5 20 12c0-4.4-3.6-8-8-8zm0 14c-3.3 0-6-2.7-6-6 0-1 .2-1.9.7-2.7L5.2 7.8C4.4 9 4 10.4 4 12c0 4.4 3.6 8 8 8v3l4-4-4-4v3z"/>',
    sword: '<path d="M20.8 3.2l-5.6 1-9.7 9.7 4.6 4.6 9.7-9.7zM5 15.5l-2 4.2 1.3 1.3 4.2-2z"/>',
    water: '<path d="M12 2C8.5 7.5 5 11 5 15a7 7 0 0 0 14 0c0-4-3.5-7.5-7-13z"/>',
    fire: '<path fill-rule="evenodd" d="M12 22.5c4.2 0 7.5-3.3 7.5-7.5 0-3.4-2.2-6.4-4.6-9-.5 1.4-1.4 2.4-2.6 3 .3-2.8-.7-6.3-3.5-9-.4 3.2-1.7 5.5-4 7.8C3.6 9.5 3.5 11.7 3.5 14.5c0 4.4 3.8 8 8.5 8zm0-3c-1.7 0-3-1.3-3-3 0-1.6 1-2.7 2-3.8 1 1.1 4 2.2 4 3.8 0 1.7-1.3 3-3 3z"/>',
    thunder: '<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',
    mirror: '<path d="M12 2l7 10-7 10-7-10z"/>',
    slow: '<path d="M7 3h10v3l-4 6 4 6v3H7v-3l4-6-4-6z"/>'
  };
  const kinds = {
    heal:'heal', mercy:'heal', moon:'heal', light:'heal', mend:'heal', elixir:'heal', pudu:'heal',
    barrier:'shield', ward:'shield', taunt:'shield', shelter:'shield', earth:'shield', decoy:'shield', lotus:'shield', reflect:'shield',
    boost:'boost', fan:'boost', charge:'boost', gold:'boost', roar:'boost',
    revive:'revive',
    strike:'sword', dash:'sword', rush:'sword', dive:'sword', smite:'sword', palm:'sword', circle:'sword', void:'sword', flask:'sword', aoe:'sword', combo:'sword',
    water:'water', venom:'water',
    fire:'fire', bombard:'fire', thunder:'thunder',
    dispel:'mirror', mirror:'mirror', sack:'slow'
  };
  const cache = new Map();
  return skill => {
    if (!skill) return '';
    const glyph = kinds[skill.kind] || skill.kind;
    if (paths[glyph]) {
      if (!cache.has(glyph)) cache.set(glyph, `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${paths[glyph]}</svg>`);
      return cache.get(glyph);
    }
    const ch = String(skill.short || skill.name || '').trim().slice(0,1);
    return ch ? `<b>${gx(ch)}</b>` : '';
  };
})();
