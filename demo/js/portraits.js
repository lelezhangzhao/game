// 用对称的笔画、分色与金饰组成离线矢量半身像。
XY.portrait = (() => {
  const cache = new Map();
  const pair = shape => shape + `<g transform="translate(200 0) scale(-1 1)">${shape}</g>`;
  const path = (d,fill='#1e2927',stroke='none',width=2) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const gem = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const gold = 'url(#gold)', black = '#18272a', red = '#ac3520';
  return id => {
    if (cache.has(id)) return cache.get(id);
    const stage = XY.STAGES[Number(id)-1];
    const name = stage?.boss || '';
    const tang = id === 'tang', monkey = id === 'wukong', pig = id === 'bajie' || id === 4;
    const sha = id === 'sha' || id === 5, bone = id === 'bone' || id === 7 || /夫人|公主|女|精灵|仙子|菩萨|娘娘/.test(name);
    const beast = !tang && !monkey && !pig && !sha && !bone;
    const tone = ({木:'#346553',水:'#32597b',金:'#a3622b',土:'#653523',火:'#a52b25'})[stage?.elem] || '#783128';
    const cloth = tang ? red : monkey ? '#c8791c' : pig ? '#304553' : sha ? '#237368' : bone ? '#462945' : tone;
    const skin = pig ? '#ffbc9f' : sha ? '#c78452' : bone ? '#fff9e8' : beast ? '#ddb06a' : '#ffe0ac';
    let art = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 200 200"><defs>
      <linearGradient id="gold" x2=".3" y2="1"><stop stop-color="#fff6a0"/><stop offset=".45" stop-color="#f3ba56"/><stop offset=".7" stop-color="#a85818"/><stop offset="1" stop-color="#fbd479"/></linearGradient>
      <radialGradient id="face" cx=".42" cy=".37" r=".66"><stop stop-color="${skin}"/><stop offset=".66" stop-color="${skin}"/><stop offset="1" stop-color="${pig?'#bb5352':bone?'#ad7870':'#ac552c'}"/></radialGradient>
      <radialGradient id="sky"><stop stop-color="#f9cc78"/><stop offset="1" stop-color="${bone?'#563345':'#153e3b'}"/></radialGradient>
    </defs><circle cx="100" cy="100" r="100" fill="url(#sky)"/><circle cx="100" cy="97" r="84" stroke="#ffd97a" stroke-width="1" fill="none"/>`;
    art += pair(path('M0 205Q20 159 76 154L80 121H100V205Z',cloth,black,3) + path('M40 162L66 151L111 204H92Z',gold) + path('M45 164L63 156L103 204H96Z',black));
    if (bone || sha) art += pair(path('M100 24Q39 13 34 89T7 160Q33 175 51 146L40 164Q90 157 100 101Z'));
    if (monkey || beast) art += pair(path('M100 37L75 11L76 30L33 21L41 45L15 43L39 79L12 75L37 114L19 129L55 138L39 149L100 170Z',monkey?'#913622':tone,black,3));
    art += pair(pig ? path('M62 63Q-3 27 9 108Q12 139 46 148L58 113Z','url(#face)',black,4)+path('M40 111Q4 76 22 70L55 86Z','#ad4c44') : path('M56 89Q20 66 32 111Q35 130 59 129Z','url(#face)',black,3));
    art += path(pig ? 'M36 91Q43 34 100 39Q157 34 164 91C204 185 -4 185 36 91Z':'M44 88Q44 25 100 24Q156 25 156 88L150 123Q141 152 100 164Q59 152 50 123Z','url(#face)',black,3);
    if (monkey) art += pair(path('M100 93Q50 47 57 105L71 128L53 121L38 53H100Z','#a0441d')+path('M52 79Q76 65 100 95Q80 74 64 94L61 110Z','#d97740'));
    if (bone) art += pair(path('M102 40Q97 81 48 100L54 134Q21 102 37 55Q53 15 100 30Z',black)+path('M48 81Q86 59 93 40Q83 71 48 81','#50605a')+path('M60 54L14 14L30 64L8 52L36 90Z',gold)+gem(39,73,10,red)+path('M38 93L30 132L38 147L43 127Z',gold));
    if (beast) art += pair(path('M43 83Q8 50 26 6Q32 45 69 49L86 88Z',gold,black,3)+path('M99 39L78 28L95 79L69 52L88 94L100 101Z',tone)+path('M62 133L53 111L75 133Z','#fff2d7'));
    if (sha || pig) art += path('M37 85Q28 42 60 33Q103 -2 148 36L174 28L157 43L168 47L153 87Q108 57 37 85Z',black)+path('M35 74Q88 49 160 71L159 83Q95 64 39 86Z',gold)+gem(99,66,13,gold)+gem(99,66,8,cloth);
    if (tang) art += pair(path('M100 4L73 30L36 14L47 79L100 70Z',red,gold,5)+path('M50 39L71 60L55 63ZM100 18L83 49L100 62Z',gold)+path('M40 70L31 162L42 153L50 73Z',red,gold,2))+gem(100,46,9,red)+gem(100,85,3,red);
    if (monkey) art += path('M34 76Q96 48 166 76L164 65Q100 36 36 62Z',gold)+pair(path('M50 68C86 34 113 51 92 68Q82 73 80 61','none',gold,6));
    if (bone) art += path('M100 67L93 82L100 90L107 82Z',red);
    art += pair(path(tang || pig ? 'M55 97Q68 82 89 93Q76 86 55 97':'M48 82Q63 82 92 95L89 100Q66 96 48 82',black) + path('M54 100L89 106Q74 121 54 100','#fff7df') + gem(76,107,6,black)+gem(74,104,2,'white')+path('M50 96Q68 104 90 105L82 108Q60 108 50 96',black));
    art += path('M100 107L94 123L104 124','#c77952') + path('M85 135Q100 139 116 133Q102 146 85 135',bone?red:'#883622');
    if (pig) art += path('M77 122C77 98 123 98 123 122C123 139 77 139 77 122','#ed9378','#ab493b',3)+pair(gem(90,119,5,'#79352d'));
    if (sha || beast) art += pair(path('M99 127C88 110 77 145 49 117Q58 144 86 133L100 131M45 104Q74 160 100 142V196L79 168L73 176L52 142Z',black)+path('M55 133L76 154L87 175Z','#3b4844'));
    if (sha || tang) for(let i=0;i<12;i++) art += gem(33+i*12,155+29*Math.sin(i*Math.PI/11),sha?9:6,'#482c22')+gem(31+i*12,153+29*Math.sin(i*Math.PI/11),2,'#e8b470');
    art += '</svg>';
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art);
    cache.set(id,url);
    return url;
  };
})();
