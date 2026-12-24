/* 兵典 100 式回归（第 22 套，纯 Node 无浏览器）—— 02-architecture §4.1 T1–T9。
 * T1 数据完整性（100 条 × 13 字段规范摘要 + owner/elem/kind 派生 + 分组/编号/统计）
 * T2 确定性（armory/field 源码无 Math.random；双次 draw 全等；纯函数同参深等）
 * T3 等级→刀数/刀形（K/L 池、light+1 封顶、twin 不翻倍、centered 不占位、center 规则）
 * T4 form/guard/edges 全表（spike 金池、water/thunder/light/fire/sand/venom、guard、edges）
 * T5 敌方映射（10 kind→141..150 与 +10 三触发、scroll/bone→null、elite 161..164、boss 六分支、twin 件数）
 * T6 旧基线不破（双沙盒 A 含 armory / B 不含：info() 90 帧与 order/foeRings/foeViews/blades 全等；A 100 式重放）
 * T7 上限/懒图集/热路径（满编 blitW 恰 20（我方刀轮已移出武器图集）；任意帧 ≤20；1280×1280 仅 1 块；**A9 硬验收：mount 之后 draw 期 createElement 增量严格 0（无 warmNew 例外，依赖 field.js BLADE_TINTS+BLADE_WARM_OLD 闭合枚举）**；shadowBlur 0；圈沿刀轮三层结构刀心严格=Rpx；over-budget blitB 恰截 58；PERF_CEIL=135 保持不变（基线 77+预算 58；实测峰值 134，新增特效须自行抵消））
 * T8 纯表现红线（无 git 依赖静态断言：逻辑模块 battle/data/state/field3d 零 ARMORY 引用；armory.js 纯表现禁令全 0；field.js new Path2D=2 且不赋值 XY.VERSION；data.js XY.VERSION 合法且为唯一赋值点）
 * T9 index 通道（js/armory.js 恰 1 次且在 field3d/field 之前）
 * 桩：vm.createContext 双沙盒（A=glyphs→armory→field3d→field；B=glyphs→field3d→field，不含 armory）。
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let checks = 0;
for (const k of ['ok', 'equal', 'notEqual', 'deepEqual', 'match']) {
  const orig = assert[k];
  assert[k] = function (...a) { checks++; return orig.apply(assert, a); };
}

const ROOT = path.join(__dirname, '..');
const readJs = f => fs.readFileSync(path.join(ROOT, 'demo/js', f), 'utf8');
const armorySrc = readJs('armory.js');
const fieldSrc = readJs('field.js');
const field3dSrc = readJs('field3d.js');
const glyphsSrc = readJs('glyphs.js');
const dataSrc = readJs('data.js');
const indexSrc = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');

/* 100 行规范摘要（由 .tmp-check/armory-100/build.py GROUPS 一次性生成）：
 * no|name|group|shape|pal|fx|hilt|pommel|scale|twin|centered|arg|note（空 fx/arg 记 -；scale 去前导 0） */
const CANON = `101|榆木哨棒|K|rod|wood|-|wood|none|1|0|0|-|起手哨棒｜我方·金
102|枣木齐眉棍|K|staff|wood|-|wood|none|1|0|0|-|齐眉长棍｜我方·金
103|白蜡杆花枪|K|spear|wood|wind|red|tassel|1|0|0|-|白蜡花枪｜我方·风
104|铁脊蛇矛|K|wavy_spear|iron|aura|wood|none|1.02|0|0|-|蛇形铁矛｜我方·金
105|樵夫短斧|K|axe_small|iron|-|wood|none|.96|0|0|-|樵夫短斧｜我方·金
106|猎户钢叉|K|fork3|steel|-|wood|none|1|0|0|-|猎户钢叉｜我方·金
107|熟铜锏|K|jian|bronze|-|dark|ring|.88|1|0|-|双锏破甲｜我方·金
108|牛筋短鞭|K|whip|wood|wind|wood|none|.96|0|0|-|牛筋短鞭｜我方·风
109|牛角猎弓|K|bow|wood|wind|wood|none|.96|0|0|-|牛角猎弓｜我方·风
110|玄铁钩镰|K|scythe|iron|-|wood|none|.94|0|0|-|玄铁钩镰｜我方·金
111|镔铁盘龙棍|L|dragon_staff|steel|aura|gold|none|1.04|0|0|-|盘龙铁棍｜我方·金
112|紫金降魔杵|L|vajra|gold|light|dark|none|.98|0|0|-|降魔金杵｜我方·佛光
113|鎏金宣花斧|L|axe_big|gold|aura|gold|tassel|1.06|0|0|-|宣花大斧｜我方·金
114|龙鳞三股叉|L|fork3|gold|aura|gold|none|1.05|0|0|-|龙鳞三叉｜我方·金
115|金丝盘蛇矛|L|wavy_spear|gold|aura,rune|gold|tassel|1.05|0|0|-|金丝蛇矛｜我方·金
116|玉柄银枪|L|spear|steel|frost|jade|gem|1.04|0|0|-|玉柄银枪｜我方·金
117|金纹降魔杖|L|ring_staff|gold|light,rings|dark|none|1.03|0|0|-|金纹法杖｜我方·佛光
118|灵玉如意钩|L|hook|jade|light|jade|gem|1|0|0|-|灵玉如意｜我方·佛光
119|紫金乾坤圈|L|ring|gold|light,halo|wood|none|1|0|1|-|紫金法圈｜我方·佛光
120|鎏金佛光宝轮|L|wheel|gold|light|wood|none|.98|0|1|-|佛光宝轮｜我方·佛光
121|火眼燎原棍|M|staff|ember|flame|dark|none|1.05|0|0|-|火眼燎原｜我方·火
122|筋斗追风枪|M|spear|jade|wind|jade|tassel|1.04|0|0|-|筋斗追风｜我方·风
123|分身双股叉|M|fork3|jade|wind|dark|none|.86|1|0|-|分身双叉｜我方·风
124|冲霄破军戟|M|halberd|violet|thunder|dark|none|1.04|0|0|-1,1|冲霄破军｜我方·雷
125|七十二相幻影钩|M|hook|violet|stars,rune|dark|gem|1|0|0|-|七十二相｜我方·暗
126|定海镇潮锏|M|jian|azure|water|dark|ring|.86|1|0|-|定海镇潮｜我方·水
127|齐天凤翅镗|M|tang|gold|aura|gold|tassel|1.05|0|0|-|凤翅金镗｜我方·金
128|天河翻浪耙|M|rake|azure|water|dark|none|1.03|0|0|-|天河翻浪｜我方·水
129|天蓬分水刺|M|piercer3|azure|water|dark|none|.96|0|0|-|天蓬分水｜我方·水
130|雷罚震天锤|M|hammer_round|violet|thunder|dark|none|1.04|0|0|-|雷罚震天｜我方·雷
131|甘露净水杖|N|orb_staff|jade|water,lotus|jade|none|1.03|0|0|-|甘露净水｜我方·水
132|普度金莲轮|N|wheel|gold|lotus,light|wood|none|1|0|1|-|普度金莲｜我方·佛光
133|护身降魔铃|N|bell|gold|light|wood|none|1|0|1|-|护身金铃｜我方·佛光
134|九环静心杖|N|ring_staff|gold|rings,light|gold|none|1.03|0|0|-|九环静心｜我方·佛光
135|紧箍镇心圈|N|ring|gold|rings|wood|none|.9|0|1|-|紧箍镇心｜我方·佛光
136|莲花伏魔杵|N|vajra|jade|lotus,light|gold|none|.98|0|0|-|莲花伏魔｜我方·佛光
137|往生接引幡|N|banner|bone|light|wood|none|1.02|0|0|-|往生接引｜我方·佛光
138|流沙降妖铲|N|spade|sand|sand|dark|none|1.03|0|0|-|流沙降妖｜我方·沙
139|卷帘分水叉|N|fork3|azure|water|dark|none|1.02|0|0|-|卷帘分水｜我方·水
140|血战破甲锏|N|jian|crimson|blood|dark|skull|.98|0|0|-|血战破甲｜我方·血
141|竹节哨棍|O|bamboo|venom|aura|wood|none|1|0|0|-|normal｜敌方·金
142|擂鼓瓮金锤|O|hammer_round|gold|aura|wood|none|1.04|0|0|-|armor｜敌方·金
143|月牙铁叉|O|crescent_fork|steel|aura|wood|none|1.02|0|0|-|resist｜敌方·金
144|柳叶双刺|O|piercer|steel|moon|dark|none|.9|1|0|-|assassin｜敌方·暗
145|铁胎长弓|O|bow|iron|wind|wood|none|.98|0|0|-|ranged｜敌方·风
146|翎羽飞镖|O|feather_dart|steel|wind|dark|none|.98|0|0|-|flying｜敌方·风
147|青囊药锄|O|hoe|jade|water|wood|none|1|0|0|-|healer｜敌方·水
148|引魂铜铃|O|bell|bronze|runes|wood|none|.98|0|1|-|summoner｜敌方·暗
149|蛇骨长鞭|O|bone_whip|bone|venom|dark|skull|1|0|0|-|hexer｜敌方·毒
150|破阵铁斧|O|axe_big|iron|blood|dark|none|1.04|0|0|-|breaker｜敌方·金
151|荆棘藤棍|P|thorn_staff|wood|venom,vines|wood|none|1.02|0|0|-|normal｜敌方·毒
152|铁叶塔盾|P|shield|steel|aura,runes|wood|none|.98|0|1|-|armor｜敌方·金
153|镇法铜钺|P|yue|bronze|thunder|dark|none|1.02|0|0|-|resist｜敌方·雷
154|鬼影双钩|P|hook|obsidian|moon|dark|none|.88|1|0|-|assassin｜敌方·暗
155|连珠弩|P|crossbow|wood|thunder|dark|none|1.02|0|0|-|ranged｜敌方·雷
156|铁羽回旋镖|P|boomerang|steel|wind|wood|none|1.02|0|0|-|flying｜敌方·风
157|回春葫芦|P|gourd|jade|water|wood|none|1|0|1|-|healer｜敌方·水
158|招魂哭丧棒|P|mourning_staff|bone|runes|dark|skull|1.02|0|0|-|summoner｜敌方·暗
159|咒骨钉|P|bone_nail|bone|venom,rune|dark|none|.98|0|0|-|hexer｜敌方·毒
160|震地破盾槊|P|shuo|steel|aura,spikes|dark|none|1.05|0|0|-|breaker｜敌方·金
161|鬼头劈风斧|Q|axe_big|iron|blood,flame|dark|skull|1.06|0|0|-|elite｜敌方·血
162|混铁镗|Q|tang|iron|aura|dark|none|1.05|0|0|-|elite｜敌方·金
163|虎头破阵枪|Q|tiger_spear|gold|aura|red|tassel|1.05|0|0|-|elite｜敌方·金
164|镇山盘龙戟|Q|halberd|gold|thunder|dark|none|1.05|0|0|-1,1|elite｜敌方·雷
165|紫金断魂钺|Q|yue|violet|moon,runes|dark|skull|1.06|0|0|-|boss｜敌方·暗
166|灭世血魔叉|Q|fork3|crimson|blood,aura|dark|skull|1.07|0|0|-|boss｜敌方·血
167|焚天火尖枪|Q|fire_spear|ember|flame|red|tassel|1.07|0|0|-|boss｜敌方·火
168|玄冰锁魂钩|Q|hook|frost|frost,moon|dark|gem|1.04|0|0|-|boss｜敌方·冰
169|镇魂黑骨鞭|Q|bone_whip|obsidian|moon,blood|dark|skull|1.04|0|0|-|boss｜敌方·暗
170|混元雷神锤|Q|hammer_round|violet|thunder,aura|gold|none|1.07|0|0|-|boss｜敌方·雷
171|玄水覆海叉|R|fork3|azure|water,aura|gold|none|1.1|0|0|-|妖王专属·水
172|惊雷镇狱锤|R|hammer_round|violet|thunder,rune|gold|skull|1.08|0|0|-|妖王专属·雷
173|赤焰燎原枪|R|fire_spear|crimson|flame,aura|dark|tassel|1.08|0|0|-|妖王专属·火
174|寒霜封魂镰|R|scythe|frost|frost,moon|dark|none|1.08|0|0|-|妖王专属·冰
175|蚀毒万蛊瓶|R|bottle|venom|venom|wood|none|1|0|1|-|妖王专属·毒
176|黄沙蔽日铲|R|spade|sand|sand,spikes|dark|none|1.06|0|0|-|妖王专属·沙
177|罡风裂空镖|R|chakram|jade|wind|wood|none|1|0|1|-|妖王专属·风
178|金刚镇魔塔|R|pagoda|gold|light|wood|none|1|0|1|-|妖王专属·金
179|佛光舍利珠|R|pearl|gold|light,halo|wood|none|1|0|1|-|妖王专属·佛光
180|血海噬魂爪|R|claw|blood|blood,spikes|dark|none|1.02|0|0|-|妖王专属·血
181|芭蕉扇|S|fan|jade|wind|wood|none|1|0|1|-|奇门法宝·风
182|紫金红葫芦|S|gourd|ember|flame|wood|none|1|0|1|-|奇门法宝·火
183|金刚琢|S|ring|gold|aura|wood|none|.96|0|1|-|奇门法宝·金
184|黄风袋|S|sack|sand|wind|wood|none|1|0|1|-|奇门法宝·风
185|锁妖宝塔|S|pagoda|gold|runes|wood|none|.98|0|1|-|奇门法宝·金
186|缚妖索|S|rope|gold|aura|wood|none|1|0|1|-|奇门法宝·金
187|幌金绳|S|rope|bone|runes|wood|none|.92|0|1|-|奇门法宝·金
188|照妖镜|S|mirror|gold|light|wood|none|1|0|1|-|奇门法宝·佛光
189|避火罩|S|cover|ember|flame|wood|none|1|0|1|-|奇门法宝·火
190|碧水珠|S|pearl|azure|water|wood|none|1|0|1|-|奇门法宝·水
191|哪吒混天绫|T|ribbon|crimson|flame|wood|none|1|0|1|-|觉醒传奇·火
192|九龙神火罩|T|cover|gold|flame,light|wood|none|1.04|0|1|-|觉醒传奇·火
193|二郎开山神斧|T|axe_big|gold|light,aura|gold|tassel|1.08|0|0|-|觉醒传奇·金
194|齐天蟠龙棍|T|dragon_staff|gold|halo,light|red|ring|1.07|0|0|-|觉醒传奇·佛光
195|上宝沁金耙|T|rake|gold|aura,light|gold|ring|1.06|0|0|-|觉醒传奇·金
196|流沙定海珠|T|pearl|sand|sand,stars|wood|none|1|0|1|-|觉醒传奇·沙
197|观音甘露瓶|T|bottle|jade|light,water|wood|none|1.02|0|1|-|觉醒传奇·佛光
198|龙王分水戟|T|halberd|azure|water,wind|jade|none|1.07|0|0|-1,1|觉醒传奇·水
199|镇元拂尘|T|whisk|bone|wind|wood|none|1.05|0|0|-|觉醒传奇·风
200|斗战佛光钵|T|bowl|gold|light,lotus|wood|none|1|0|1|-|觉醒传奇·佛光`.trim().split('\n');

const fmt = v => (typeof v === 'number') ? String(Math.round(v * 1e6) / 1e6) : String(v);
const kv = o => Object.keys(o).sort().map(k => k + ':' + o[k]).join(',');
const jeq = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

function makeRes() {
  return { ops: [], drawImg: [], fill: 0, stroke: 0, text: 0, shadow: 0, trace: false };
}
// 计数 ctx：记录 drawImage{cw,ch,tx,ty,comp,alpha}、fill/stroke/fillText、shadowBlur 赋值与（trace 时）ops
function makeCtx(R) {
  const st = {
    tx: 0, ty: 0, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
    font: '', textAlign: '', textBaseline: '', globalAlpha: 1, globalCompositeOperation: 'source-over'
  };
  const stack = [];
  const log = s => { if (R.trace) R.ops.push(s); };
  const ctx = {
    save() { stack.push(Object.assign({}, st)); log('save'); },
    restore() { const s = stack.pop(); if (s) for (const k in s) st[k] = s[k]; log('restore'); },
    translate(x, y) { st.tx = x; st.ty = y; log('translate(' + fmt(x) + ',' + fmt(y) + ')'); },
    rotate(a) { log('rotate(' + fmt(a) + ')'); },
    scale(x, y) { log('scale(' + fmt(x) + ',' + fmt(y) + ')'); },
    setTransform() {},
    clearRect() {},
    beginPath() { log('beginPath'); },
    rect(x, y, w, h) { log('rect(' + [x, y, w, h].map(fmt).join(',') + ')'); },
    clip() { log('clip'); },
    moveTo(x, y) { log('moveTo(' + fmt(x) + ',' + fmt(y) + ')'); },
    lineTo(x, y) { log('lineTo(' + fmt(x) + ',' + fmt(y) + ')'); },
    closePath() { log('closePath'); },
    arc(x, y, r, a0, a1, ccw) { log('arc(' + [x, y, r, a0, a1, !!ccw].map(fmt).join(',') + ')'); },
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) { log('ellipse(' + [x, y, rx, ry, rot, a0, a1, !!ccw].map(fmt).join(',') + ')'); },
    bezierCurveTo(...a) { log('bezier(' + a.map(fmt).join(',') + ')'); },
    quadraticCurveTo(...a) { log('quad(' + a.map(fmt).join(',') + ')'); },
    fill() { R.fill++; log('fill'); },
    stroke() { R.stroke++; log('stroke'); },
    fillRect() {}, strokeRect() {},
    drawImage(img) {
      R.drawImg.push({
        cw: img && img.width, ch: img && img.height,
        tx: st.tx, ty: st.ty, comp: st.globalCompositeOperation, alpha: st.globalAlpha
      });
    },
    fillText() { R.text++; }, strokeText() { R.text++; },
    measureText() { return { width: 10 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
  for (const p of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'font', 'textAlign', 'textBaseline', 'globalAlpha', 'globalCompositeOperation']) {
    Object.defineProperty(ctx, p, {
      get() { return st[p]; },
      set(v) { st[p] = v; log(p + '=' + fmt(v)); },
      enumerable: true
    });
  }
  let sb = 0;
  Object.defineProperty(ctx, 'shadowBlur', {
    get() { return sb; },
    set(v) { sb = v; if (v) R.shadow++; log('shadowBlur=' + fmt(v)); },
    enumerable: true
  });
  return ctx;
}
function makeCanvas(R, list) {
  const cv = { width: 0, height: 0, style: {}, _ctx: null };
  cv.getContext = function () { if (!this._ctx) this._ctx = makeCtx(R); return this._ctx; };
  cv.remove = function () {};
  list.push(cv);
  return cv;
}
class FakePath2D {
  moveTo() {} lineTo() {} closePath() {} arc() {} ellipse() {} rect() {}
  bezierCurveTo() {} quadraticCurveTo() {}
}
function makeSandbox(withArmory, renderSrc = fieldSrc) {
  const R = makeRes();
  const canvases = [];
  const sandbox = {
    console: { warn() {}, log() {}, error() {}, info() {} },
    Path2D: FakePath2D,
    performance: { now: () => 0 },
    document: { createElement: () => makeCanvas(R, canvases) }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext('globalThis.window = globalThis; globalThis.XY = {};', ctx);
  vm.runInContext(glyphsSrc, ctx, { filename: 'demo/js/glyphs.js' });
  if (withArmory) vm.runInContext(armorySrc, ctx, { filename: 'demo/js/armory.js' });
  vm.runInContext(field3dSrc, ctx, { filename: 'demo/js/field3d.js' });
  vm.runInContext(renderSrc, ctx, { filename: 'demo/js/field.js' });
  return { ctx, R, canvases };
}
// 纯数据沙盒：不给 document/window/Path2D/performance，验证 armory.js 顶层零 DOM 依赖
function makePureSandbox() {
  const sandbox = { console: { warn() {}, log() {}, error() {}, info() {} } };
  const ctx = vm.createContext(sandbox);
  vm.runInContext('globalThis.XY = {};', ctx);
  vm.runInContext(armorySrc, ctx, { filename: 'demo/js/armory.js' });
  return ctx;
}

// 共享双沙盒（A 含 armory / B 不含）；Ctx 内 State/BALANCE 桩
const SA = makeSandbox(true);
const SB = makeSandbox(false);
const A = SA.ctx.XY.ARMORY;
const FA = SA.ctx.XY.Field;
const FB = SB.ctx.XY.Field;
for (const s of [SA, SB]) {
  s.ctx.XY.BALANCE = { ring: { tick: .5 } };
  s.ctx.XY.State = { expInfo: () => ({ level: 80 }) };
}
function fullScene() {
  const ally = (id, x, y) => ({ id, kind: id, hp: 100, max: 100, stats: { interval: .4 }, x, y });
  const foes = [];
  for (let i = 0; i < 10; i++) foes.push({ kind: 'elite', hp: 50, max: 50, x: 66, y: 50, seq: i });
  return {
    t: 0, form: '锋矢', formCd: 0, id: 1, stage: { id: 1 },
    ring: { form: null, formUntil: 0, guard: null, guardUntil: 0, edges: {} },
    ringC: { x: 50, y: 50 }, ringR: 20,
    team: [ally('tang', 22, 60), ally('wukong', 20, 42), ally('bajie', 30, 72), ally('sha', 22, 54)],
    foes, effects: []
  };
}
const HOST = () => ({ clientWidth: 375, clientHeight: 667, appendChild() {} });

let failed = 0;
function test(id, name, fn) {
  try {
    const detail = fn();
    console.log('PASS ' + id + '/9 ' + name + (detail ? ' — ' + detail : ''));
  } catch (e) {
    failed++;
    console.error('FAIL ' + id + '/9 ' + name + '：' + (e && e.message ? e.message : String(e)));
    if (e && e.stack) console.error(e.stack.split('\n').slice(1, 4).join('\n'));
  }
}

/* ── T1 数据完整性 ── */
test('T1', '数据完整性（100 条规范摘要 + 派生 + 统计）', () => {
  const P = makePureSandbox().XY.ARMORY;
  assert.ok(P && typeof P === 'object', 'armory.js 顶层零 DOM 加载应挂 XY.ARMORY');
  for (const k of ['items', 'byNo', 'byGroup', 'TILE', 'COLS', 'ROWS', 'LEN', 'TIP_K', 'itemsOf', 'pickBlades', 'pickFoe', 'pickKing', 'drawWeapon', 'stampWeapon']) {
    assert.ok(P[k] != null, 'XY.ARMORY 缺导出 ' + k);
  }
  assert.equal(P.TILE, 128, 'TILE 应为 128');
  assert.equal(P.COLS, 10, 'COLS 应为 10');
  assert.equal(P.ROWS, 10, 'ROWS 应为 10');
  jeq(Array.from(P.LEN), [0, 0, .30, .24, .18, .18, .18], 'LEN 应为 [0,0,.30,.24,.18,.18,.18]');
  assert.equal(P.TIP_K, .94, 'TIP_K 应为 .94');

  const items = P.items;
  assert.equal(items.length, 100, 'items 应恰 100 条');
  assert.equal(CANON.length, 100, '内嵌规范摘要应为 100 行');
  const names = new Set(), nos = new Set();
  const sc = v => String(v).replace(/^0\./, '.');
  const canonOf = it => [it.no, it.name, it.group, it.shape, it.pal,
    (it.fx && it.fx.length) ? Array.from(it.fx).join(',') : '-',
    it.hilt, it.pommel, sc(it.scale), it.twin ? 1 : 0, it.centered ? 1 : 0,
    it.arg ? Array.from(it.arg).join(',') : '-', it.note].join('|');
  for (let i = 0; i < 100; i++) {
    const it = items[i];
    assert.equal(it.no, 101 + i, '编号应 101–200 连续：第 ' + i + ' 条为 ' + it.no);
    nos.add(it.no);
    names.add(it.name);
    assert.ok(it.name && !/[刀刃]/.test(it.name), '名称不应含「刀/刃」：' + it.name);
    assert.ok(typeof it.title === 'string' && it.title.length > 0, 'title 应非空：' + it.no);
    assert.equal(canonOf(it), CANON[i], '第 ' + it.no + ' 条规范摘要与内嵌 canon 不一致（期望 ' + CANON[i] + '，实际 ' + canonOf(it) + '）');
    assert.equal(P.byNo[it.no], it, 'byNo[' + it.no + '] 应指向同一条目');
  }
  assert.equal(nos.size, 100, '编号应唯一');
  assert.equal(names.size, 100, '名称应 100 唯一');

  // 10 组各 10 + byGroup/itemsOf 一致
  assert.equal(Object.keys(P.byGroup).sort().join(''), 'KLMNOPQRST', 'byGroup 应为 K–T 十组');
  for (const g of 'KLMNOPQRST') {
    const arr = P.byGroup[g];
    assert.equal(arr.length, 10, g + ' 组应恰 10 条');
    assert.ok(Array.from(arr).every(it => it.group === g), g + ' 组内 group 应全为 ' + g);
    assert.equal(Array.from(P.itemsOf(g)).length, 10, 'itemsOf(' + g + ') 应 10 条');
    assert.equal(P.itemsOf(g), arr, 'itemsOf(' + g + ') 应与 byGroup 同源');
  }
  assert.equal(Array.from(P.itemsOf('X')).length, 0, 'itemsOf(未知组) 应为空');
  assert.equal(Object.keys(P.byNo).length, 100, 'byNo 应 100 键');

  // owner/elem/kind 派生（从 note 独立重算）
  const OM = { '我方': '我方', '敌方': '敌方', '妖王专属': '妖王', '奇门法宝': '奇门', '觉醒传奇': '觉醒' };
  const own = {}, elem = {}, kind = {};
  for (const it of items) {
    const note = it.note || '';
    const bar = note.indexOf('｜');
    const head = bar >= 0 ? note.slice(0, bar) : '';
    const tail = bar >= 0 ? note.slice(bar + 1) : note;
    const dot = tail.indexOf('·');
    const oraw = dot >= 0 ? tail.slice(0, dot) : tail;
    const o = OM[oraw] || oraw;
    const e = dot >= 0 ? tail.slice(dot + 1) : '';
    const k = (bar >= 0 && o === '敌方') ? head : '';
    assert.equal(it.owner, o, it.no + ' owner 派生应为 ' + o + '，实际 ' + it.owner);
    assert.equal(it.elem, e, it.no + ' elem 派生应为 ' + e + '，实际 ' + it.elem);
    assert.equal(it.kind, k, it.no + ' kind 派生应为 [' + k + ']，实际 [' + it.kind + ']');
    own[o] = (own[o] || 0) + 1;
    elem[e] = (elem[e] || 0) + 1;
    if (k) kind[k] = (kind[k] || 0) + 1;
  }
  assert.equal(kv(own), kv({ '我方': 40, '敌方': 30, '妖王': 10, '奇门': 10, '觉醒': 10 }), 'owner 分布应为 40/30/10/10/10');
  assert.equal(kv(elem), kv({ '金': 28, '风': 12, '佛光': 16, '火': 7, '雷': 7, '暗': 7, '水': 10, '沙': 3, '血': 4, '毒': 4, '冰': 2 }), 'elem 分布应为 金28 风12 佛光16 火7 雷7 暗7 水10 沙3 血4 毒4 冰2');
  assert.equal(kv(kind), kv({ normal: 2, armor: 2, resist: 2, assassin: 2, ranged: 2, flying: 2, healer: 2, summoner: 2, hexer: 2, breaker: 2, elite: 4, boss: 6 }), 'kind 分布应为 10 常规各 2 + elite 4 + boss 6');
  for (let no = 141; no <= 150; no++) assert.equal(typeof P.byNo[no].kind, 'string', no + ' 应有 kind');
  for (let no = 151; no <= 160; no++) assert.equal(typeof P.byNo[no].kind, 'string', no + ' 应有 kind');
  for (let no = 161; no <= 164; no++) assert.equal(P.byNo[no].kind, 'elite', no + ' kind 应 elite');
  for (let no = 165; no <= 170; no++) assert.equal(P.byNo[no].kind, 'boss', no + ' kind 应 boss');
  for (let no = 171; no <= 200; no++) assert.equal(P.byNo[no].kind, '', no + ' 非敌方 kind 应为空');
  for (let no = 171; no <= 180; no++) assert.equal(P.byNo[no].owner, '妖王', no + ' owner 应妖王');
  for (let no = 181; no <= 190; no++) assert.equal(P.byNo[no].owner, '奇门', no + ' owner 应奇门');
  for (let no = 191; no <= 200; no++) assert.equal(P.byNo[no].owner, '觉醒', no + ' owner 应觉醒');
  for (let no = 101; no <= 140; no++) assert.equal(P.byNo[no].owner, '我方', no + ' owner 应我方');

  // 统计口径：shape 56 / pal 16 / fx 19 / hilt 5 / pommel 4 / twin 5 / centered 27 / arg 3
  const uniq = fn => new Set(items.map(fn)).size;
  assert.equal(uniq(it => it.shape), 56, 'shape 应为 56 种');
  assert.equal(uniq(it => it.pal), 16, 'pal 应为 16 种');
  const fxSet = new Set();
  for (const it of items) for (const f of it.fx || []) fxSet.add(f);
  assert.equal(fxSet.size, 19, 'fx 标签应为 19 种');
  const hiltSet = new Set(items.map(it => it.hilt)), pomSet = new Set(items.map(it => it.pommel));
  assert.ok([...hiltSet].every(h => ['wood', 'dark', 'red', 'gold', 'jade'].includes(h)), 'hilt 应在 5 色内：' + [...hiltSet].join(','));
  assert.ok([...pomSet].every(p => ['none', 'gem', 'ring', 'skull', 'tassel'].includes(p)), 'pommel 应在 none+4 种内：' + [...pomSet].join(','));
  assert.equal(hiltSet.size, 5, 'hilt 应为 5 种');
  assert.equal([...pomSet].filter(p => p !== 'none').length, 4, 'pommel 非 none 应为 4 种（gem/ring/skull/tassel）');
  jeq(items.filter(it => it.twin).map(it => it.no), [107, 123, 126, 144, 154], 'twin 应为 107,123,126,144,154');
  assert.equal(items.filter(it => it.centered).length, 27, 'centered 应 27 条');
  for (const no of [119, 120, 132, 133, 135]) assert.equal(P.byNo[no].centered, true, no + ' 应 centered');
  jeq(items.filter(it => it.arg).map(it => it.no), [124, 164, 198], 'arg 应为 124,164,198');
  for (const no of [124, 164, 198]) jeq(Array.from(P.byNo[no].arg), [-1, 1], no + ' arg 应为 [-1,1]');
  return '100 条 × 13 字段 canon 全等；K–T 各 10；owner 40/30/10/10/10；elem 11 种；kind 10 常规×2 + elite 4 + boss 6；shape 56 / pal 16 / fx 标签 19 / hilt 5 / pommel 4(+none)；twin 5 / centered 27 / arg 3';
});

/* ── T2 确定性 / 纯函数 ── */
test('T2', '确定性（无随机/时间；双次 draw 全等；纯函数深等）', () => {
  const P = SA.ctx.XY.ARMORY;
  assert.ok(!/Math\.random/.test(armorySrc), 'armory.js 不应使用 Math.random');
  assert.ok(!/Math\.random/.test(fieldSrc), 'field.js 不应使用 Math.random');
  assert.ok(!/Date\.now|new Date\b/.test(armorySrc), 'armory.js 不应读取时间');
  // 纯函数同参两次深等
  const team4 = [{ id: 'tang' }, { id: 'wukong' }, { id: 'bajie' }, { id: 'sha' }];
  const s1 = { t: 1.2, ring: { form: 'water', formUntil: 2, guard: 'bell', guardUntil: 3, edges: { slow: { until: 4 } } }, team: team4 };
  jeq(P.pickBlades(80, s1), P.pickBlades(80, s1), 'pickBlades 同参两次应深等');
  jeq(P.pickFoe('boss', { id: 40, elem: '火' }, 3), P.pickFoe('boss', { id: 40, elem: '火' }, 3), 'pickFoe 同参两次应深等');
  assert.equal(P.pickKing({ id: 40, elem: '金' }), P.pickKing({ id: 40, elem: '金' }), 'pickKing 同参两次应相等');
  assert.equal(P.itemsOf('K'), P.itemsOf('K'), 'itemsOf 应返回同一引用');
  // 独立沙盒：同 scene 连续两次 draw，drawImage/blitW 计数与 order/foeRings/foeViews/blades 全等
  const S2 = makeSandbox(true);
  S2.ctx.XY.BALANCE = { ring: { tick: .5 } };
  S2.ctx.XY.State = { expInfo: () => ({ level: 80 }) };
  const F2 = S2.ctx.XY.Field;
  const sc = fullScene();
  F2.mount(HOST(), sc);
  for (let k = 0; k < 45; k++) { sc.t = k / 60; S2.R.drawImg.length = 0; F2.draw(sc); }
  sc.t = 1.0;
  const snap = () => {
    S2.R.drawImg.length = 0;
    F2.draw(sc);
    const i = F2.info();
    return {
      img: S2.R.drawImg,
      wCount: S2.R.drawImg.filter(d => d.cw === 1280).length,
      order: i.order, foeRings: i.foeRings, foeViews: i.foeViews,
      blits: i.blades.blits, wheelN: i.blades.wheel ? i.blades.wheel.n : 0, tier: i.blades.tier
    };
  };
  const d1 = snap(), d2 = snap();
  assert.ok(d1.img.length > 0, 'draw 应产出 drawImage');
  // A1：我方圈沿刀轮改走主图集（blitB）后，武器图集只剩敌方兵械环 10 elite × 2 件 = 20
  assert.equal(d1.wCount, 20, '满编帧武器图集 drawImage 应恰 20（实际 ' + d1.wCount + '）');
  assert.equal(d1.img.length, d2.img.length, '两次 draw 的 drawImage 次数应一致');
  assert.equal(d1.wCount, d2.wCount, '两次 draw 的 blitW 次数应一致');
  assert.equal(JSON.stringify(d1.img), JSON.stringify(d2.img), '两次 draw 的 drawImage 序列应全等');
  jeq(d1.order, d2.order, '两次 draw 的 order 应全等');
  jeq(d1.foeRings, d2.foeRings, '两次 draw 的 foeRings 应全等');
  jeq(d1.foeViews, d2.foeViews, '两次 draw 的 foeViews 应全等');
  // A2：刀族契约双 draw 全等 + 等级档（Lv80 → tier3 → 6 刀）
  assert.equal(d1.blits, d2.blits, '两次 draw 的 blades.blits 应一致');
  assert.equal(d1.wheelN, 6, 'Lv80 → tier3 → 圈沿刀轮应 6 把（实际 ' + d1.wheelN + '）');
  assert.equal(d1.tier, 3, 'Lv80 应落 tier3（实际 ' + d1.tier + '）');
  F2.stop();
  return 'armory/field 无 Math.random（armory 无 Date）；pickBlades/pickFoe/pickKing 同参深等；同 scene 双次 draw 的 drawImage ' + d1.img.length + ' 条（武器 ' + d1.wCount + ' / 刀族 blits ' + d1.blits + '）与 order/foeRings/foeViews 全等；wheel.n=' + d1.wheelN + ' tier=' + d1.tier;
});

/* ── T3 等级→刀数/刀形 ── */
test('T3', '等级→刀数/刀形（封顶 / twin / centered / center）', () => {
  const P = SA.ctx.XY.ARMORY;
  const team4 = [{ id: 'tang' }, { id: 'wukong' }, { id: 'bajie' }, { id: 'sha' }];
  const pick = (lv, ring, team) => P.pickBlades(lv, { t: 0, ring: ring || {}, team: team || team4 });
  for (const [lv, c] of [[1, 2], [19, 2], [20, 3], [39, 3], [40, 4], [59, 4], [60, 5], [79, 5], [80, 6], [120, 6]]) {
    const p = pick(lv);
    assert.equal(p.level, lv, 'level 应=' + lv);
    assert.equal(p.count, c, 'Lv' + lv + ' count 应=' + c);
    assert.equal(p.blades.length, c, 'Lv' + lv + ' blades.length 应=' + c);
    assert.equal(p.tier, lv <= 39 ? 'K' : 'L', 'Lv' + lv + ' tier');
    for (const no of p.blades) {
      if (lv <= 39) assert.ok(no >= 101 && no <= 110, 'Lv' + lv + ' 刀应在 K 池（101–110）：' + no);
      else assert.ok(no >= 111 && no <= 120, 'Lv' + lv + ' 刀应在 L 池（111–120）：' + no);
      assert.ok(!P.byNo[no].centered, 'centered ' + no + ' 不应入刀池');
    }
    assert.equal(p.center, lv >= 120 ? 120 : null, 'Lv' + lv + ' center');
  }
  // 等级夹取：<=0→1，>120→120，字符串/NaN→合法化
  assert.equal(P.pickBlades(0, { t: 0, ring: {}, team: team4 }).level, 1, 'Lv0 应夹到 1');
  assert.equal(P.pickBlades(-9, { t: 0, ring: {}, team: team4 }).level, 1, 'Lv-9 应夹到 1');
  assert.equal(P.pickBlades(999, { t: 0, ring: {}, team: team4 }).level, 120, 'Lv999 应夹到 120');
  assert.equal(P.pickBlades(999, { t: 0, ring: {}, team: team4 }).count, 6, 'Lv999 count 6');
  assert.equal(P.pickBlades('80', { t: 0, ring: {}, team: team4 }).level, 80, "Lv'80' 应解析为 80");
  assert.equal(P.pickBlades(undefined, { t: 0, ring: {}, team: team4 }).level, 1, 'Lv undefined→1');
  // light：count+1 且封顶 6；全刀 134；center 132
  for (const [lv, c] of [[1, 3], [19, 3], [20, 4], [39, 4], [40, 5], [59, 5], [60, 6], [79, 6], [80, 6], [120, 6]]) {
    const p = pick(lv, { form: 'light', formUntil: 5 });
    assert.equal(p.count, c, 'Lv' + lv + ' light count 应=' + c);
    assert.equal(p.blades.length, c, 'Lv' + lv + ' light blades.length 应=' + c);
    assert.ok(Array.from(p.blades).every(no => no === 134), 'light 全刀应 134');
    assert.equal(p.center, 132, 'light center 应 132');
  }
  // 全表扫：blades.length===count（twin 不翻倍、池不足循环重复）、centered 永不在 blades、K/L 池范围、center 规则
  const CENTERED = Array.from(P.items).filter(i => i.centered).map(i => i.no);
  const FORMS = [null, 'spike', 'water', 'thunder', 'light', 'fire', 'sand', 'venom', 'foo'];
  for (let lv = 1; lv <= 120; lv++) {
    for (const form of FORMS) {
      const ring = form ? { form, formUntil: 5 } : {};
      const p = P.pickBlades(lv, { t: 0, ring, team: team4 });
      const base = lv <= 19 ? 2 : lv <= 39 ? 3 : lv <= 59 ? 4 : lv <= 79 ? 5 : 6;
      assert.equal(p.count, form === 'light' ? Math.min(6, base + 1) : base, 'Lv' + lv + ' ' + (form || '-') + ' count');
      assert.equal(p.blades.length, p.count, 'Lv' + lv + ' ' + (form || '-') + ' blades.length===count（twin 不翻倍）');
      const overridden = ['water', 'thunder', 'light', 'fire', 'sand'].includes(form);
      for (const no of p.blades) {
        assert.ok(!CENTERED.includes(no), 'centered ' + no + ' 永不在 blades（Lv' + lv + ' ' + (form || '-') + '）');
        if (!overridden) assert.ok(lv <= 39 ? (no >= 101 && no <= 110) : (no >= 111 && no <= 120), '刀应在对应 tier 池：' + no);
      }
      const wantCenter = form === 'light' ? 132 : (lv >= 120 ? 120 : null);
      assert.equal(p.center, wantCenter, 'Lv' + lv + ' ' + (form || '-') + ' center 应=' + wantCenter);
    }
  }
  // twin 池项在轮池内但不翻倍：K 非 centered 池含 107（twin）；L 非 centered 池 8 条（119/120 centered 被排除）
  const kPool = Array.from(P.byGroup.K).filter(it => !it.centered);
  const lPool = Array.from(P.byGroup.L).filter(it => !it.centered);
  assert.equal(kPool.length, 10, 'K 非 centered 池应 10 条');
  assert.equal(lPool.length, 8, 'L 非 centered 池应 8 条（排除 119/120）');
  assert.ok(kPool.some(it => it.no === 107 && it.twin), 'K 池应含 twin 107');
  assert.ok(lPool.every(it => it.no >= 111 && it.no <= 118), 'L 池应仅 111–118');
  assert.ok(!lPool.includes(119) && !lPool.includes(120), '119/120 centered 不应在 L 池');
  const p6 = pick(80);
  assert.equal(p6.blades.length, 6, 'Lv80 blades.length 6');
  assert.equal(new Set(Array.from(p6.blades)).size, 6, 'Lv80 六把刀互不相同（L 池 8 条轮取）');
  return 'Lv1–120 全表 × 9 form 扫通过：count 2/2/3/3/4/4/5/5/6/6；tier K(101–110)/L(111–118)；light Lv1→3 Lv80→6（封顶）/center 132；twin 不翻倍；centered 27 条不入池；center Lv120→120';
});

/* ── T4 form / guard / edges 全表 ── */
test('T4', 'form / guard / edges 全表', () => {
  const P = SA.ctx.XY.ARMORY;
  const team4 = [{ id: 'tang' }, { id: 'wukong' }, { id: 'bajie' }, { id: 'sha' }];
  const solo = [{ id: 'tang' }];
  const pick = (lv, ring, team, t) => P.pickBlades(lv, { t: t || 0, ring: ring || {}, team: team || team4 });
  // 返回键固定
  const base = pick(50);
  assert.equal(Object.keys(base).sort().join(','), 'blades,center,count,edges,form,guard,level,tier', 'pickBlades 返回键应固定');

  // form 生效条件：formUntil > t（等于即失效）
  assert.equal(pick(50, { form: 'fire', formUntil: 5 }, team4, 4).form, 'fire', 'formUntil>t 应生效');
  assert.equal(pick(50, { form: 'fire', formUntil: 5 }, team4, 5).form, null, 'formUntil===t 应失效');
  assert.equal(pick(50, { form: 'fire', formUntil: 5 }, team4, 6).form, null, 'formUntil<t 应失效');
  assert.equal(pick(50, { form: 'fire', formUntil: 5 }, team4, 5).blades[0], pick(50).blades[0], 'form 失效应回 tier 池');

  // spike：K 池金 = 101,102,104,105,106,107,110（ta 实测含 107）；L 池金 = 111,113,114,115,116
  const K_GOLD = [101, 102, 104, 105, 106, 107, 110], L_GOLD = [111, 113, 114, 115, 116];
  for (let lv = 1; lv <= 120; lv++) {
    const p = pick(lv, { form: 'spike', formUntil: 5 });
    const gold = lv <= 39 ? K_GOLD : L_GOLD;
    for (const no of p.blades) {
      assert.equal(P.byNo[no].elem, '金', 'spike Lv' + lv + ' 刀应 elem=金：' + no);
      assert.ok(gold.includes(no), 'spike Lv' + lv + ' 刀应在 ' + (lv <= 39 ? 'K' : 'L') + ' 金池：' + no);
    }
  }
  // water：4 人→128，1 人→131，无 team→128
  assert.ok(Array.from(pick(50, { form: 'water', formUntil: 5 }, team4).blades).every(n => n === 128), 'water 4 人→128');
  assert.ok(Array.from(pick(50, { form: 'water', formUntil: 5 }, solo).blades).every(n => n === 131), 'water 1 人→131');
  assert.ok(Array.from(pick(50, { form: 'water', formUntil: 5 }, []).blades).every(n => n === 128), 'water 空 team→128');
  assert.ok(Array.from(pick(50, { form: 'water', formUntil: 5 }, [{ id: 'tang' }, { id: 'sha' }]).blades).every(n => n === 128), 'water 2 人→128');
  // thunder：含 bajie→130，不含→124
  assert.ok(Array.from(pick(50, { form: 'thunder', formUntil: 5 }, team4).blades).every(n => n === 130), 'thunder 含 bajie→130');
  assert.ok(Array.from(pick(50, { form: 'thunder', formUntil: 5 }, solo).blades).every(n => n === 124), 'thunder 不含 bajie→124');
  // light：134 全刀 + center 132 + count+1（封顶 6）
  const lp = pick(50, { form: 'light', formUntil: 5 });
  assert.ok(Array.from(lp.blades).every(n => n === 134), 'light 全刀 134');
  assert.equal(lp.center, 132, 'light center 132');
  assert.equal(lp.count, 5, 'Lv50 light count 4+1=5');
  assert.equal(pick(80, { form: 'light', formUntil: 5 }).count, 6, 'Lv80 light count 6+1 封顶 6');
  // fire→121 / sand→138
  assert.ok(Array.from(pick(50, { form: 'fire', formUntil: 5 }).blades).every(n => n === 121), 'fire→121');
  assert.ok(Array.from(pick(50, { form: 'sand', formUntil: 5 }).blades).every(n => n === 138), 'sand→138');
  // venom / 未知 form：不覆盖，与 tier 池一致
  for (const lv of [10, 50, 80, 120]) {
    const b = pick(lv);
    jeq(Array.from(pick(lv, { form: 'venom', formUntil: 5 }).blades), Array.from(b.blades), 'Lv' + lv + ' venom 应回 tier 池');
    jeq(Array.from(pick(lv, { form: 'foo', formUntil: 5 }).blades), Array.from(b.blades), 'Lv' + lv + ' 未知 form 应回 tier 池');
  }

  // guard：bell→133 / sand→138 / 未知→null；guardUntil>t 才生效
  assert.equal(pick(50, { guard: 'bell', guardUntil: 5 }).guard, 133, 'guard bell→133');
  assert.equal(pick(50, { guard: 'sand', guardUntil: 5 }).guard, 138, 'guard sand→138');
  assert.equal(pick(50, { guard: 'bell', guardUntil: 5 }, team4, 4).guard, 133, 'guardUntil>t 生效');
  assert.equal(pick(50, { guard: 'bell', guardUntil: 5 }, team4, 5).guard, null, 'guardUntil===t 失效');
  assert.equal(pick(50, { guard: 'bell', guardUntil: 5 }, team4, 6).guard, null, 'guardUntil<t 失效');
  assert.equal(pick(50, { guard: 'barrier', guardUntil: 5 }).guard, null, '未知 guard→null');
  assert.equal(pick(50, {}).guard, null, '无 guard→null');

  // edges：slow→116 / root→135 / bleed→140，各自 until>t
  const allEd = { slow: { until: 5 }, root: { until: 5 }, bleed: { until: 5 } };
  jeq(pick(50, { edges: allEd }).edges, { slow: 116, root: 135, bleed: 140 }, 'edges 全生效');
  jeq(pick(50, { edges: allEd }, team4, 5).edges, { slow: null, root: null, bleed: null }, 'edges until===t 失效');
  jeq(pick(50, { edges: { slow: { until: 5 }, root: { until: 0 }, bleed: { until: 9 } } }, team4, 6).edges,
    { slow: null, root: null, bleed: 140 }, 'edges 部分过期/未过期');
  const partial = pick(50, { edges: { slow: { until: 9 } } });
  assert.equal(partial.edges.slow, 116, '仅 slow');
  assert.equal(partial.edges.root, null, '缺 root');
  assert.equal(partial.edges.bleed, null, '缺 bleed');
  jeq(pick(50, {}).edges, { slow: null, root: null, bleed: null }, '无 edges 全 null');

  // 组合：spike + guard + edges 同时生效互不干扰
  const combo = pick(50, { form: 'spike', formUntil: 5, guard: 'bell', guardUntil: 5, edges: allEd });
  assert.ok(Array.from(combo.blades).every(n => L_GOLD.includes(n)), 'combo spike L 金池');
  assert.equal(combo.guard, 133, 'combo guard 133');
  jeq(combo.edges, { slow: 116, root: 135, bleed: 140 }, 'combo edges');
  return 'spike K 池 [' + K_GOLD.join(',') + '] / L 池 [' + L_GOLD.join(',') + ']（含 twin 107）；water 128/131；thunder 130/124；light 134+132+count+1(封顶 6)；fire 121；sand 138；venom/未知回池；guard 133/138；edges 116/135/140 均按 until>t';
});

/* ── T5 敌方映射 ── */
test('T5', '敌方映射（10 kind / elite / boss 六分支 / twin 件数）', () => {
  const P = SA.ctx.XY.ARMORY;
  const O = { normal: 141, armor: 142, resist: 143, assassin: 144, ranged: 145, flying: 146, healer: 147, summoner: 148, hexer: 149, breaker: 150 };
  for (const k of Object.keys(O)) {
    // 一阶（id<37 且非 trial/trait）
    const r = P.pickFoe(k, { id: 1 }, 0);
    assert.equal(r.no, O[k], k + '→' + O[k]);
    assert.equal(r.count, P.byNo[r.no].twin ? 2 : 1, k + ' count');
    // 二阶 +10：id=37 / trial / trait 三触发
    for (const [st, tag] of [[{ id: 37 }, 'id37'], [{ id: 1, trial: true }, 'trial'], [{ id: 1, trait: true }, 'trait']]) {
      const r2 = P.pickFoe(k, st, 0);
      assert.equal(r2.no, O[k] + 10, k + '+' + tag + '→' + (O[k] + 10));
      assert.equal(r2.count, P.byNo[r2.no].twin ? 2 : 1, k + '+' + tag + ' count');
    }
  }
  // twin 常规：144/154 双持，其余 1
  for (let no = 141; no <= 160; no++) {
    const kind = P.byNo[no].kind;
    const second = no > 150;
    const r = P.pickFoe(kind, second ? { id: 37 } : { id: 1 }, 0);
    assert.equal(r.no, no, '常规映射应回到 ' + no);
    assert.equal(r.count, [144, 154].includes(no) ? 2 : 1, no + ' count 应 ' + ([144, 154].includes(no) ? 2 : 1));
  }
  assert.equal(P.pickFoe('assassin', { id: 1 }, 0).count, 2, 'assassin(144) twin→2');
  assert.equal(P.pickFoe('assassin', { id: 37 }, 0).count, 2, 'assassin+10(154) twin→2');
  assert.equal(P.pickFoe('normal', { id: 1 }, 0).count, 1, 'normal count 1');
  assert.equal(P.pickFoe('normal', { id: 37 }, 0).count, 1, 'normal+10 count 1');

  // 跳过：scroll / bone / 空 / 未知
  assert.equal(P.pickFoe('scroll', { id: 1 }, 0), null, 'scroll→null');
  assert.equal(P.pickFoe('bone', { id: 1 }, 0), null, 'bone→null');
  assert.equal(P.pickFoe('', { id: 1 }, 0), null, '空 kind→null');
  assert.equal(P.pickFoe(null, { id: 1 }, 0), null, 'null kind→null');
  assert.equal(P.pickFoe(undefined, { id: 1 }, 0), null, 'undefined kind→null');
  assert.equal(P.pickFoe('nope', { id: 1 }, 0), null, '未知 kind→null');

  // elite：161+((id+seq)%4)，count 2
  for (let seq = 0; seq < 10; seq++) {
    const e = P.pickFoe('elite', { id: 1 }, seq);
    assert.equal(e.no, 161 + ((1 + seq) % 4), 'elite id1 seq' + seq);
    assert.equal(e.count, 2, 'elite count 2');
    assert.ok(e.no >= 161 && e.no <= 164, 'elite 应在 161–164');
  }
  assert.equal(P.pickFoe('elite', { id: 2 }, 3).no, 161 + 1, 'elite id2 seq3→162');
  assert.equal(P.pickFoe('elite', { id: 10 }, 5).no, 161 + 3, 'elite id10 seq5→164');

  // boss 六分支（优先级：81 → trial → trait → %10=4 → %10=6 → id>=37 元素 → Q 基础）
  const cases = [
    [{ id: 81 }, 179, 'id81'],
    [{ id: 81, trial: true, trait: true, elem: '水' }, 179, 'id81 最高优先'],
    [{ id: 37, trial: true }, 172, 'trial'],
    [{ id: 10, trial: true }, 172, 'id<37 trial 仍 172'],
    [{ id: 47, trait: true, elem: '水' }, 180, 'trait'],
    [{ id: 44 }, 174, 'id%10=4'],
    [{ id: 44, elem: '水' }, 174, '%10=4 优先于元素'],
    [{ id: 46 }, 177, 'id%10=6'],
    [{ id: 40, elem: '金' }, 178, '金'],
    [{ id: 40, elem: '木' }, 175, '木'],
    [{ id: 40, elem: '水' }, 171, '水'],
    [{ id: 40, elem: '火' }, 173, '火'],
    [{ id: 40, elem: '土' }, 176, '土'],
    [{ id: 40 }, 178, 'elem 缺失回退 178'],
    [{ id: 40, elem: '风' }, 178, '未知 elem 回退 178']
  ];
  for (const [st, no, tag] of cases) {
    assert.equal(P.pickKing(st), no, 'pickKing ' + tag + ' 应=' + no);
    const b = P.pickFoe('boss', st, 0);
    assert.equal(b.no, no, 'pickFoe boss ' + tag + ' 应=' + no);
    assert.equal(b.count, 2, 'boss ' + tag + ' count 2');
  }
  // id<37 且非 trial/trait/%10=4/%10=6 → null → Q 基础 165+(id%6)
  assert.equal(P.pickKing({ id: 6 }), 177, 'id%10=6 优先于 id<37 回退（id6→177）');
  assert.equal(P.pickKing({ id: 4 }), 174, 'id%10=4 优先于 id<37 回退（id4→174）');
  for (const [id, no] of [[1, 166], [10, 169], [33, 168], [11, 170]]) {
    assert.equal(P.pickKing({ id }), null, 'pickKing id' + id + '（<37）应为 null');
    const b = P.pickFoe('boss', { id }, 0);
    assert.equal(b.no, no, 'boss id' + id + '→' + no);
    assert.equal(b.count, 2, 'boss id' + id + ' count 2');
  }
  assert.equal(P.pickKing({ id: 10, elem: '金' }), null, 'id<37 有 elem 仍 null');
  // R 171–180 十式全部可达
  const reach = [P.pickKing({ id: 81 }), P.pickKing({ id: 37, trial: true }), P.pickKing({ id: 40, elem: '水' }),
    P.pickKing({ id: 40, elem: '火' }), P.pickKing({ id: 44 }), P.pickKing({ id: 40, elem: '木' }),
    P.pickKing({ id: 40, elem: '土' }), P.pickKing({ id: 46 }), P.pickKing({ id: 40, elem: '金' }), P.pickKing({ id: 47, trait: true })];
  jeq(reach.slice().sort((a, b) => a - b), [171, 172, 173, 174, 175, 176, 177, 178, 179, 180], 'R 组 171–180 应十式全部可达');
  return '10 kind→141–150 与 +10（id37/trial/trait）；144/154 twin count 2 其余 1；scroll/bone/空/未知→null；elite 161+((id+seq)%4) count 2；boss 六分支 + elem 缺失/未知回退 178；R 171–180 全可达';
});

/* ── T6 旧基线不破（双沙盒 A/B） ── */
test('T6', '旧基线不破（双沙盒 A 含 armory / B 不含）', () => {
  assert.ok(A && A.items && A.items.length === 100, 'A 沙盒应挂 XY.ARMORY 100 条');
  assert.equal(SB.ctx.XY.ARMORY, undefined, 'B 沙盒不应有 XY.ARMORY');
  const sceneA = fullScene(), sceneB = fullScene();
  FA.mount(HOST(), sceneA);
  FB.mount(HOST(), sceneB);
  const iA = FA.info(), iB = FB.info();
  assert.ok(iA && iB, 'info() 应返回');
  for (const [tag, inf] of [['A', iA], ['B', iB]]) {
    assert.equal(inf.count, 90, tag + ' info().count 应保持 90（86+4 刀帧，10×9 装满）');
    assert.equal(inf.cols, 10, tag + ' cols 应 10');
    assert.equal(inf.rows, 9, tag + ' rows 应 9');
    assert.equal(inf.width, 1920, tag + ' width 应 1920');
    assert.equal(inf.height, 1728, tag + ' height 应 1728');
    assert.equal(inf.mode, '2d', tag + ' mode 应 2d');
  }
  // 同 scene 同步推进 3 帧后比较 info 契约
  for (const t of [0.2, 0.7, 1.0]) {
    sceneA.t = t; sceneB.t = t;
    SA.R.drawImg.length = 0; SB.R.drawImg.length = 0;
    FA.draw(sceneA); FB.draw(sceneB);
  }
  assert.equal(SB.R.drawImg.filter(d => d.cw === 1280).length, 0, 'B 沙盒不应产出武器图集 drawImage');
  const iA2 = FA.info(), iB2 = FB.info();
  for (const k of ['order', 'foeRings', 'foeViews', 'keys', 'ring', 'view', 'blades']) {
    assert.equal(JSON.stringify(iA2[k]), JSON.stringify(iB2[k]), 'info().' + k + ' 双沙盒应全等');
  }
  assert.equal(iA2.canvas, iB2.canvas, 'info().canvas 双沙盒应全等');
  assert.equal(iA2.mode, iB2.mode, 'info().mode 双沙盒应全等');
  assert.ok(iA2.order.length > 0, 'order 应非空');
  assert.ok(iA2.foeRings.length >= 10, 'foeRings 应含 10 只 elite');
  // B 不建 1280×1280 画布；A 恰 1 块
  assert.equal(SB.canvases.filter(c => c.width === 1280 && c.height === 1280).length, 0, 'B 沙盒不应建 1280×1280 画布');
  assert.equal(SA.canvases.filter(c => c.width === 1280 && c.height === 1280).length, 1, 'A 沙盒应恰 1 块 1280×1280 画布');
  // A：100 式重放（每条 fill+stroke≥6、fillText=0、两次重放 ops 全等）
  const R2 = makeRes();
  const wc = makeCtx(R2);
  const replay = { minFS: 1e9, maxFS: 0, fill: 0, stroke: 0, text: 0, diff: 0, low: [] };
  for (const it of Array.from(A.items)) {
    R2.trace = true;
    R2.ops.length = 0; R2.fill = 0; R2.stroke = 0; R2.text = 0;
    A.stampWeapon(wc, it.no, 0, 0, 128, 0);
    const ops1 = R2.ops.join('|'), f1 = R2.fill, s1 = R2.stroke, t1 = R2.text;
    R2.ops.length = 0; R2.fill = 0; R2.stroke = 0; R2.text = 0;
    A.stampWeapon(wc, it.no, 0, 0, 128, 0);
    const ops2 = R2.ops.join('|');
    R2.trace = false;
    if (ops1 !== ops2) replay.diff++;
    if (f1 + s1 < 6) replay.low.push(it.no + ':' + it.shape + ':' + (f1 + s1));
    replay.minFS = Math.min(replay.minFS, f1 + s1);
    replay.maxFS = Math.max(replay.maxFS, f1 + s1);
    replay.fill += f1; replay.stroke += s1; replay.text += t1;
  }
  assert.equal(replay.low.length, 0, '每条 fill+stroke 应 ≥6，低值：' + replay.low.join(','));
  assert.equal(replay.text, 0, 'stampWeapon 不应产出文本绘制（fillText/strokeText）');
  assert.equal(replay.diff, 0, '100 式两次重放 ops 应完全一致');
  assert.ok(replay.minFS >= 6, '最小 fill+stroke 应 ≥6（实际 ' + replay.minFS + '）');
  FA.stop(); FB.stop();
  assert.equal(FA.info(), null, 'A stop 后 info 应为 null');
  assert.equal(FB.info(), null, 'B stop 后 info 应为 null');
  return '双沙盒 info 90/10/9/1920×1728 与 order/foeRings/foeViews/keys/ring/view/blades/canvas/mode 全等（blades 全等即「无 ARMORY 也能出刀且契约一致」）；B 无 1280 画布/无武器 drawImage；A 100 式重放 fill ' + replay.fill + ' + stroke ' + replay.stroke + '（每条合计 ' + replay.minFS + '–' + replay.maxFS + '）、fillText ' + replay.text + '、两次 ops 差异 ' + replay.diff;
});

/* ── T7 上限 / 懒图集 / 热路径 ── */
const TAU = Math.PI * 2;
// 对齐 demo/js/field.js:36-58 的 BLADE 表（仅供独立验证绘制结构，不反读实现常量）
const BLADE_REF = { rev: .5, alphaInk: .35, alphaBody: 1, alphaGloss: .55, gloss: .15, pre: .22 };
test('T7', '上限 / 懒图集 / 热路径', () => {
  const sc = fullScene();
  const before = SA.canvases.length;
  FA.mount(HOST(), sc);
  assert.equal(SA.canvases.slice(before).filter(c => c.width === 1280 && c.height === 1280).length, 1, 'mount 后应恰 1 块 1280×1280 武器图集');
  const afterMount = SA.canvases.length;
  const mainCount = () => SA.R.drawImg.filter(d => d.cw === 1280 && d.comp === 'source-over').length;
  const pre = [];
  for (let k = 0; k < 45; k++) { sc.t = k / 60; SA.R.drawImg.length = 0; FA.draw(sc); pre.push(mainCount()); }
  const warm = [];
  for (let k = 0; k < 20; k++) { sc.t = 0.8 + k / 60; SA.R.drawImg.length = 0; FA.draw(sc); warm.push(mainCount()); }
  // A6：WMAX=26 仍是武器图集硬上限；armoryRing 删除后我方圈沿刀轮改走主图集 blitB，
  // blitW 只剩 foeBladePlan 的 slice(0,10) × count≤2 → 上界收敛到 20（旧 ≤26 改为更紧的 ≤20 / ===20）。
  assert.ok(pre.every(c => c <= 20), '预热期间任意帧 blitW 应 ≤20：' + pre.join(','));
  assert.ok(warm.every(c => c <= 20), '稳定期任意帧 blitW 应 ≤20：' + warm.join(','));
  assert.ok(warm.every(c => c === 20), '满编预热后单帧 blitW 应恰 20（10 elite × 2 件；实测 ' + warm.join(',') + '）');
  assert.equal(SA.canvases.slice(before).filter(c => c.width === 1280 && c.height === 1280).length, 1, '多次 draw 后仍仅 1 块 1280×1280');
  assert.equal(SA.canvases.length, afterMount, 'mount 后 draw 期 createElement 增量应为 0（实测 ' + (SA.canvases.length - afterMount) + '）');
  assert.equal(SA.R.shadow, 0, '运行期 shadowBlur 赋值应为 0');
  assert.ok(!/shadowBlur/.test(armorySrc), 'armory.js 不应出现 shadowBlur');
  assert.ok(!/shadowBlur/.test(fieldSrc), 'field.js 不应出现 shadowBlur');

  // ── T7-a 敌方兵械环不变（仍走武器图集 blitW）──
  sc.t = 1.3; SA.R.drawImg.length = 0; FA.draw(sc);
  const infT = FA.info();
  const wM = SA.R.drawImg.filter(d => d.cw === 1280 && d.comp === 'source-over');
  assert.equal(wM.length, 20, '满编帧 blitW 应恰 20（实测 ' + wM.length + '）');
  const foesT = infT.foeRings;
  assert.equal(foesT.length, 10, '满编帧 foeRings 应 10 只（实测 ' + foesT.length + '）');
  assert.ok(foesT.every(f => f.kind === 'elite'), 'foeRings 应全为 elite');
  for (let k = 0; k < 10; k++) {
    const a = wM[k * 2], b = wM[k * 2 + 1];
    assert.ok(a && b, '第 ' + k + ' 组应有两件');
    assert.equal(+a.alpha.toFixed(6), 0.96, '第 ' + k + ' 组主件 α 应 .96');
    assert.equal(+b.alpha.toFixed(6), 0.9, '第 ' + k + ' 组对侧件 α 应 .9');
    const mx = (a.tx + b.tx) / 2, my = (a.ty + b.ty) / 2;
    const hit = foesT.find(f => Math.hypot(mx - f.x, my - f.y) <= 1e-6 &&
      Math.abs(Math.hypot(a.tx - f.x, a.ty - f.y) - f.r * 1.2) <= 1e-6 &&
      Math.abs(Math.hypot(b.tx - f.x, b.ty - f.y) - f.r * 1.2) <= 1e-6);
    assert.ok(hit, '第 ' + k + ' 组两件应关于某 elite 圆心对称且到怪心距离 = p.rpx×1.2');
  }

  // ── T7-b 我方圈沿刀轮改主图集（旧「兵典刀心公式 rc=Rpx−tileW×.47」退役，由以下更强断言替代）──
  const cx = 50 * 375 / 100, cy = 50 * 667 / 100, Rpx = 20 * 375 / 100;
  const winfo = infT.blades.wheel;
  assert.ok(winfo, '有 ring 时 blades.wheel 应非 null');
  assert.equal(winfo.rpx, Rpx, '刀心半径 info().blades.wheel.rpx 应严格 = Rpx=' + Rpx + '（实测 ' + winfo.rpx + '）');
  assert.equal(winfo.n, 6, 'Lv80 → tier3 → 6 把（实测 ' + winfo.n + '）');
  assert.equal(winfo.frame, 'bladeCleaver', 'tier3 帧名应为 bladeCleaver');
  // 交击 spark 同样落在距圈心 Rpx 处（contactFx 取圈上切点），故本帧先确认 spikes===0 以保证半径窗纯净，
  // 再逐把按解析刀心点位分组（不依赖半径窗反推）——避免将交击火花计入刀轮。
  assert.equal(infT.blades.spikes, 0, 't=1.3 帧应无交击火花（半径窗纯净前提；实测 ' + infT.blades.spikes + '）');
  const wm = SA.R.drawImg.filter(d => Math.abs(Math.hypot(d.tx - cx, d.ty - cy) - Rpx) <= 1e-6);
  assert.equal(wm.length, winfo.n * 3, '圈沿刀轮应 ' + winfo.n + ' 把 × 3 层 = ' + winfo.n * 3 + ' 次（实测 ' + wm.length + '）');
  const preQw = winfo.phase < BLADE_REF.pre ? 1 - winfo.phase / BLADE_REF.pre : 0;
  const expGloss = Math.min(1, BLADE_REF.alphaGloss + BLADE_REF.gloss * preQw);
  for (let i = 0; i < winfo.n; i++) {
    const thk = 1.3 * TAU * BLADE_REF.rev + i * TAU / winfo.n;
    const px = cx + Math.cos(thk) * Rpx, py = cy + Math.sin(thk) * Rpx;
    const grp = wm.filter(d => Math.hypot(d.tx - px, d.ty - py) <= 1e-6);
    assert.equal(grp.length, 3, '第 ' + i + ' 把刀应有 3 层且刀心严格同点（实测 ' + grp.length + '）');
    assert.ok(Math.abs(Math.hypot(grp[0].tx - cx, grp[0].ty - cy) - Rpx) <= 1e-6, '第 ' + i + ' 把刀心半径应=Rpx（‖rBlade−ringR‖≤1px 的直接证据）');
    assert.ok(Math.abs(grp[0].alpha - BLADE_REF.alphaInk) <= 1e-9, '第 ' + i + ' 把墨影层 α 应 .35（实测 ' + grp[0].alpha + '）');
    assert.ok(Math.abs(grp[1].alpha - BLADE_REF.alphaBody) <= 1e-9, '第 ' + i + ' 把主色层 α 应 1（实测 ' + grp[1].alpha + '）');
    assert.ok(Math.abs(grp[2].alpha - expGloss) <= 1e-9, '第 ' + i + ' 把高光层 α 应 .55+.15×preQ=' + expGloss + '（实测 ' + grp[2].alpha + '）');
    assert.deepEqual(grp.map(d => d.cw), [192, 192, 1920], '第 ' + i + ' 把三层应为 tint 缓存画布×2 + 主图集原帧（白 tint 高光）');
  }
  assert.ok(wm.every(d => d.comp === 'source-over'), '刀轮全层应 source-over（无 lighter 加法混合）');
  // 硬上限：候选超预算时 blitB 恰截到 58（原 wLeft 26 截断能力同构迁移到 bLeft）
  const heavy = fullScene();
  heavy.ring = { form: 'light', formUntil: 10, guard: 'bell', guardUntil: 10, edges: { slow: { until: 10 }, root: { until: 10 }, bleed: { until: 10 } } };
  heavy.t = 1.3;
  SA.R.drawImg.length = 0; FA.draw(heavy);
  const heavyMains = mainCount();
  assert.ok(heavyMains <= 20, '候选超限帧 blitW 应 ≤20（实测 ' + heavyMains + '）');
  assert.equal(heavyMains, 20, 'heavy 帧 blitW 仍恰 20（我方刀轮不再占武器图集，原 31 候选→26 截断路径不再可达）');
  // 两次同 t draw 一致
  SA.R.drawImg.length = 0; FA.draw(heavy);
  assert.equal(mainCount(), heavyMains, '同 scene 重画 blitW 次数应一致');

  // ── A8 over-budget 夹具（新沙盒隔离 bladeFx 态）：blits 恰 58 / 同帧重画仍 58 / PERF_CEIL ──
  // 只给刀轨压力测试提供满编挂点，角色绘制仍走单人路径。
  const S3 = makeSandbox(true, fieldSrc.replace('heroBlades(s,units,t);',
    'heroBlades(s,s.team.map(u=>({ally:true,u,d:size*.5,cx:screenX(u.x),cy:screenY(u.y)})),t);'));
  S3.ctx.XY.BALANCE = { ring: { tick: .5 } };
  S3.ctx.XY.State = { expInfo: () => ({ level: 80 }) };
  const F3 = S3.ctx.XY.Field;
  const over = fullScene();
  over.ring = { form: 'thunder', formUntil: 99, guard: 'bell', guardUntil: 99, rUntil: 99, rAdd: 24 * .30, tickUntil: 99, tickMul: 2, edges: {} };
  over.team[3].reflectUntil = 99;
  // 怪数保持 c13f5d5 基线 fullScene 口径（10 只全贴圈），其中 2 只改为 boss 以覆盖 boss 扩散环分支。
  over.foes.forEach((f, i) => { if (i >= 8) { f.kind = 'boss'; f.hp = f.max = 900; f.hitUntil = 0; } });
  F3.mount(HOST(), over);                     // 首帧 t=0：10 只贴圈怪同帧进入，a0=0
  // A9（评审 M1 收口，去掉 warmNew 例外）：warmBladeTints() 在 mount 内执行（field.js:431），
  // mount 返回时 (帧,tint) 缓存必须已闭合 ⇒ mount 之后**任何一帧** draw 期 document.createElement 增量严格 0。
  const canvMount = S3.canvases.length;
  assert.ok(canvMount > 0, 'mount 应已建出图集/tint 缓存画布（实测 ' + canvMount + ' 块）');
  // 取 t=0.05 作为 over-budget 帧：进入上升沿 BLADE.enter=.15 未走完 → 每只贴圈怪 impactQ=1-0.05/0.15≈0.667>0
  // → 候选 = 10 刃光 + 3 槽 spark（maxSpikes=3）+ 1 boss seal + 8 拖尾 + 4 附魔 + 18 刀轮 + 24 本命 = 68 > BLADE.maxBlits=58。
  over.t = 0.05;
  S3.R.drawImg.length = 0; F3.draw(over);      // 首帧（历史上此处懒建 tint 画布 = DEF-A 污染源；闭合表后应 0 块）
  assert.equal(S3.canvases.length - canvMount, 0, 'A9：mount 之后首帧 draw 期 createElement 增量必须严格 0（实测 ' + (S3.canvases.length - canvMount) + ' 块 ⇒ BLADE_WARM_OLD/BLADE_TINTS 闭合表漏项）');
  const warmCanvases = S3.canvases.length;
  S3.R.drawImg.length = 0; F3.draw(over);
  const ob = F3.info().blades;
  assert.equal(ob.spikes, 3, 'over-budget 帧交击槽应满载 3（候选远超预算的证据；实测 ' + ob.spikes + '）');
  assert.ok(ob.blits <= 58, '任意帧 blits 应 ≤58（实测 ' + ob.blits + '）');
  assert.equal(ob.blits, 58, '候选超预算时 blitB 应恰截到 58（实测 ' + ob.blits + '）');
  S3.R.drawImg.length = 0; F3.draw(over);
  assert.equal(F3.info().blades.blits, 58, '同帧重画 blits 仍应 58');
  assert.equal(S3.canvases.length, warmCanvases, '预热后同帧重画不应再新建画布');
  assert.equal(S3.canvases.length - canvMount, 0, 'A9：预热帧 + 同帧重画后 createElement 增量仍应严格 0（实测 ' + (S3.canvases.length - canvMount) + '）');
  // PERF_CEIL = 135：**保持 135 不改**（架构 C1 收敛口径 = c13f5d5 基线 fullScene 单帧 drawImage 实测 77 + BLADE.maxBlits 58 = 135）。
  // 本套实测峰值 134（余量 1）。后续任何新增特效必须自行抵消（在下限内自削），否则应回架构改预算/抬基线口径，而不是抬本阈值。
  // 口径：只计“绘制”的 drawImage。本沙盒所有画布（图集/武器图集/tint 缓存）共用一个 recorder，
  // 首次懒建 tint 缓存画布时其内部 drawImage 也会计入（+2/画布，属记录器假象非真实热路开销，见 DEF-A）；
  // A9 已把「draw 期懒建」收紧为严格 0（field.js 的 BLADE_TINTS + BLADE_WARM_OLD 闭合枚举），故两遍扫描与真实发版稳态等价。
  const PERF_CEIL = 135;
  let maxB = 0, maxTotal = 0, maxSpk = 0, maxEx = 0;
  const canvPass1 = S3.canvases.length;
  for (let k = 0; k < 120; k++) {                 // 预热扫描：仅守 blits 上限，不收集 (帧,tint) 缓存
    over.t = 0.05 + k / 60; S3.R.drawImg.length = 0; F3.draw(over);
    const i2 = F3.info();
    assert.ok(i2.blades.blits <= 58, '预热第 ' + k + ' 帧 blits 应 ≤58（实测 ' + i2.blades.blits + '）');
    assert.ok(i2.blades.spikes <= 3 && i2.blades.exits <= 2, '预热第 ' + k + ' 帧 spikes/exits 应 ≤3/≤2');
  }
  // A9 硬验收（评审 M1 闭环，**不再从等式里减掉首遍懒建数 warmNew**）：两遍扫描各自增量严格 0。
  const warmNewPass1 = S3.canvases.length - canvPass1;
  assert.equal(warmNewPass1, 0, 'A9：预热扫描 120 帧 draw 期不得懒建 tint 画布（实测 ' + warmNewPass1 + ' 块 ⇒ 该 (帧,tint) 未列入 field.js 的 BLADE_TINTS/BLADE_WARM_OLD 闭合表，请补齐预热表而非放宽本断言）');
  for (let k = 0; k < 120; k++) {                 // 稳态扫描：PERF_CEIL 硬上限
    over.t = 0.05 + k / 60; S3.R.drawImg.length = 0; F3.draw(over);
    const i2 = F3.info();
    assert.ok(i2.blades.blits <= 58, '第 ' + k + ' 帧 blits 应 ≤58（实测 ' + i2.blades.blits + '）');
    assert.ok(S3.R.drawImg.length <= PERF_CEIL, '第 ' + k + ' 帧 drawImage 总数应 ≤' + PERF_CEIL + '（实测 ' + S3.R.drawImg.length + '）');
    assert.equal(S3.canvases.length - canvPass1, 0, '第 ' + k + ' 帧 draw 期 createElement 增量应恒严格 0（实测 ' + (S3.canvases.length - canvPass1) + '）');
    maxB = Math.max(maxB, i2.blades.blits);
    maxSpk = Math.max(maxSpk, i2.blades.spikes);
    maxEx = Math.max(maxEx, i2.blades.exits);
    maxTotal = Math.max(maxTotal, S3.R.drawImg.length);
  }
  const warmNewPass2 = S3.canvases.length - canvPass1;
  assert.equal(warmNewPass2, 0, 'A9：稳态扫描 draw 期 createElement 增量应严格 0（实测 ' + warmNewPass2 + ' 块）');
  assert.equal(maxB, 58, 'over-budget 扫描峰值 blits 应恰 58（实测 ' + maxB + '）');
  assert.ok(maxSpk <= 3, '峰值同帧交击火花应 ≤3（实测 ' + maxSpk + '）');
  assert.ok(maxEx <= 2, '峰值同帧退出残光应 ≤2（实测 ' + maxEx + '）');
  F3.stop();
  assert.equal(F3.info(), null, 'over-budget 沙盒 stop 后 info 应为 null');
  return '满编 blitW 稳定 20（≤20，WMAX=26 仍为硬上限）；预热 ' + pre.length + ' 帧全部 ≤20；1280×1280 画布仅 1 块且 draw 期 createElement 增量 0；shadowBlur 0；T7-a 10 组 elite 两件关于怪心对称且距离=p.rpx×1.2；T7-b 刀轮 ' + wm.length + ' 次/' + winfo.n + ' 把三层同点（α .35/1/' + expGloss.toFixed(6) + '）且刀心半径严格 =Rpx=' + Rpx + '；over-budget blits 峰值 ' + maxB + '（恰截 58，候选 68）、绘制侧 drawImage 峰值 ' + maxTotal + ' ≤PERF_CEIL=' + PERF_CEIL + '、spikes ' + maxSpk + '≤3、exits ' + maxEx + '≤2；mount 之后两遍各 120 帧 draw 期 createElement 增量严格 0（第 1 遍 ' + warmNewPass1 + ' 块 / 第 2 遍 ' + warmNewPass2 + ' 块，余量 ' + (PERF_CEIL - maxTotal) + '）';
});

/* ── T8 纯表现红线（无 git 依赖静态断言） ── */
test('T8', '纯表现红线（逻辑模块不引用 ARMORY / armory 纯表现静态约束 / XY.VERSION 合法）', () => {
  // 1) 红线逻辑模块不依赖兵典表现数据：ARMORY 引用数应为 0
  const LOGIC = { 'battle.js': readJs('battle.js'), 'data.js': dataSrc, 'state.js': readJs('state.js'), 'field3d.js': field3dSrc };
  for (const f of Object.keys(LOGIC)) {
    const n = (LOGIC[f].match(/ARMORY/g) || []).length;
    assert.equal(n, 0, '逻辑模块 ' + f + ' 不应引用 ARMORY（实测 ' + n + ' 处）');
  }
  // 2) armory.js 纯表现静态约束：不碰数值/存档/网络/文本/阴影/随机/时间/DOM 挂载
  const BANNED = [
    ['XY.BALANCE', /XY\.BALANCE/],
    ['XY.VERSION', /XY\.VERSION/],
    ['XY.State', /XY\.State/],
    ['localStorage', /localStorage/],
    ['fetch(', /fetch\s*\(/],
    ['XMLHttpRequest', /XMLHttpRequest/],
    ['shadowBlur', /shadowBlur/],
    ['fillText/strokeText', /fillText|strokeText/],
    ['new Path2D', /new\s+Path2D/],
    ['Math.random', /Math\.random/],
    ['Date.now/new Date', /Date\.now|new\s+Date\b/],
    ['appendChild', /appendChild/]
  ];
  for (const [name, re] of BANNED) {
    const n = (armorySrc.match(new RegExp(re.source, 'g')) || []).length;
    assert.equal(n, 0, 'armory.js 不应出现 ' + name + '（实测 ' + n + ' 处）');
  }
  // 3) field.js：new Path2D 仅 2 处（path/ellipse 辅助）、无 Math.random、不赋值 XY.VERSION
  const p2d = (fieldSrc.match(/new\s+Path2D/g) || []).length;
  assert.equal(p2d, 2, 'field.js 应恰 2 处 new Path2D（实测 ' + p2d + '）');
  assert.ok(!/Math\.random/.test(fieldSrc), 'field.js 不应使用 Math.random');
  assert.ok(!/XY\.VERSION\s*=/.test(fieldSrc), 'field.js 不应赋值 XY.VERSION');
  // 4) data.js：XY.VERSION 为合法语义化版本，且为 demo/js/*.js 唯一赋值点
  const vm2 = dataSrc.match(/XY\.VERSION\s*=\s*'([^']*)'/);
  assert.ok(vm2, 'data.js 应含 XY.VERSION 字面量');
  const curV = vm2[1];
  assert.ok(/^\d+\.\d+\.\d+$/.test(curV), 'XY.VERSION 应为合法语义化版本 x.y.z（实测 ' + curV + '）');
  const jsDir = path.join(ROOT, 'demo/js');
  const assigners = fs.readdirSync(jsDir).filter(f => f.endsWith('.js'))
    .filter(f => /XY\.VERSION\s*=/.test(fs.readFileSync(path.join(jsDir, f), 'utf8'))).sort();
  jeq(assigners, ['data.js'], 'XY.VERSION 应仅由 data.js 赋值（实测赋值文件：' + assigners.join(',') + '）');
  return '红线逻辑模块（battle/data/state/field3d）ARMORY 引用 0；armory.js 纯表现禁令 ' + BANNED.length + ' 项全 0；field.js new Path2D=' + p2d + ' 且无 Math.random/不赋值 XY.VERSION；data.js XY.VERSION=' + curV + ' 合法且为 demo/js 唯一赋值点';
});

/* ── T9 index 通道 ── */
test('T9', 'index 通道（js/armory.js 恰 1 次且在 field3d/field 之前）', () => {
  const hits = (indexSrc.match(/js\/armory\.js/g) || []).length;
  assert.equal(hits, 1, 'index.html 应恰含 1 次 js/armory.js（实测 ' + hits + '）');
  assert.equal((indexSrc.match(/<script\s+src="js\/armory\.js"><\/script>/g) || []).length, 1, '应恰有 1 个 <script src="js/armory.js"></script>');
  const at = f => indexSrc.indexOf('js/' + f + '"');
  assert.ok(at('armory.js') > -1, '应能定位 js/armory.js');
  assert.ok(at('dungeon.js') > -1 && at('dungeon.js') < at('armory.js'), 'armory.js 应在 dungeon.js 之后');
  assert.ok(at('armory.js') < at('field3d.js'), 'armory.js 应在 field3d.js 之前');
  assert.ok(at('armory.js') < at('field.js'), 'armory.js 应在 field.js 之前');
  assert.ok(at('field3d.js') < at('field.js'), 'field3d.js 应仍在 field.js 之前');
  return 'js/armory.js ×1，位于 dungeon.js 之后、field3d.js/field.js 之前';
});

if (failed) {
  console.error('兵典 100 式回归失败：' + failed + '/9 用例未通过');
  process.exit(1);
}
console.log('通过兵典 100 式回归：9/9 用例 · ' + checks + ' 条断言（T1 数据完整性 / T2 确定性 / T3 等级→刀数 / T4 form·guard·edges / T5 敌方映射 / T6 旧基线双沙盒 / T7 上限·懒图集·热路径 / T8 纯表现红线 / T9 index 通道）');
