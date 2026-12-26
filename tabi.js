// 2つのパズル（ひとふでナイト・てわけナイト）共通：「てつたびナイト」と同じ世界につなぐ、旅の部品。
// 同じ中身を2つのフォルダに置く（直す時は aoringo-hitofude の物を直して写す。tools/all-check.sh で確かめられる）。
// 遊びの決まりや記録には関わらない（見せ方だけ）。文は全部、このゲームのために書いた物。
//   世界の決まり：夜の遊園地は、てつたびナイトの終点「夢の国」の中にある。園内を2本の線が走り、エリアは「駅」。
//                 ひとふで＝ほしあかり線、てわけ＝オルゴール線。どちらも「影の大王の城」が終点。
//   AOTABI.setup({ game, areas, pic })   はじめに1回。pic(a, n)＝乗り物の絵（電球 n こ点灯・横120×縦80）のキャンバスを返す
//   AOTABI.strip({ list, cur, pick })    路線図（地図の上に置く）。list()＝[{ open, st:[組ごとにそろったか] }]
//   AOTABI.stamp(a, b, got, px)          駅スタンプ1つ（キャンバスを返す）
//   AOTABI.rank(n) / next(n)             スタンプの数 → 称号 / 次の称号まで
//   AOTABI.book({ name })                旅の手帳（部品の並びを返す）
//   AOTABI.news({ … })                   結果の窓に入れる「あおりんごニュース」の速報（部品を返す）
//   AOTABI.intro()                       旅のしおり（はじめて地図を開いた時。部品の並びを返す）
// 新しい漢字を使ったら tools/font/font.sh を動かす。
window.AOTABI = (() => {
'use strict';
const TAU = Math.PI * 2, FONT = '"Kaisei Decol","Hiragino Mincho ProN","Noto Serif JP",serif';
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
const NA = 8, SETS = 3, SET = 12, ALLST = NA * SETS;
const WORLD = {
  hitofude: { name: 'ひとふでナイト', line: 'ほしあかり線', save: 'hitofude_save_v1', dir: 'aoringo-hitofude',
    near: ['夢の国ゲート', '冒険の入り江', '未来の港', 'おとぎの森', 'おもちゃの街', 'お城の広場', '永遠の子どもの島', '火山の島'],
    about: ['この夜の遊園地は、「てつたびナイト」の鉄道の終点、海のむこうの「夢の国」の中にあります。', '園内を走る「ほしあかり線」の駅は8つ。一筆でなぞって、駅ごとに明かりをともしていきます。'] },
  tewake: { name: 'てわけナイト', line: 'オルゴール線', save: 'tewake_save_v1', dir: 'aoringo-tewake',
    near: ['夢の国ゲート', '西部の鉱山町', 'おもちゃの街', '未来の港', 'お城の広場', 'ランタンの塔', '人魚のラグーン', '火山の島'],
    about: ['この夜の遊園地は、「てつたびナイト」の鉄道の終点、海のむこうの「夢の国」の中にあります。', '園内を走る「オルゴール線」の駅は8つ。3人で手分けして、駅ごとに明かりをともしていきます。'] },
};
const INK = ['#d8456a', '#2f9a55', '#2f7fd0', '#c9762a', '#7a5ad8', '#b8901a', '#1f9aa8', '#7a3fb0'];   // 駅ごとのスタンプの色
const RANKS = [[0, 'おきゃくさん'], [1, '見習い車掌'], [3, '車掌'], [6, '運転士'], [10, '助役'], [15, '駅長'], [20, '名誉駅長'], [24, '社長']];
let cfg = null, here = null;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const rank = n => { let r = RANKS[0][1]; for (const [k, v] of RANKS) if (n >= k) r = v; return r; };
const next = n => { const r = RANKS.find(([k]) => k > n); return r ? { name: r[1], more: r[0] - n } : null; };

// ---------- 見た目 ----------
let styled = false;
function css() {
  if (styled) return; styled = true; const s = document.createElement('style');
  s.textContent = `
.screen.on{animation:tbIn .26s ease-out}@keyframes tbIn{from{opacity:0;transform:translateY(8px)}}
#modal.on #box{animation:tbPop .28s cubic-bezier(.2,1.25,.4,1)}@keyframes tbPop{from{opacity:0;transform:scale(.92)}}
.tb-strip{flex:none;width:100%;max-width:544px;margin:0 auto;padding:0 12px 6px}
.tb-strip canvas{display:block;width:100%;height:78px;touch-action:manipulation}
.tb-sign{position:relative;display:grid;grid-template-columns:auto 1fr auto;align-items:center;column-gap:9px;background:#fffdf4;color:#1c2054;border-radius:12px;padding:6px 11px 25px;overflow:hidden;box-shadow:0 3px 0 rgba(0,0,0,.3);text-align:left}
.tb-sign em{font-style:normal;width:30px;height:30px;border-radius:50%;background:var(--ink);color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center}
.tb-sign b{display:block;font-size:19px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tb-sign b small{font-size:12px;margin-left:3px;opacity:.7}
.tb-sign .ln{display:block;font-size:11px;line-height:1.3;color:#565a8c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-sign .st{display:flex;gap:2px}.tb-sign .st canvas{width:27px;height:27px}
.tb-sign .band{position:absolute;left:0;right:0;bottom:0;height:20px;background:var(--ink);color:#fff;font-size:11.5px;font-weight:700;line-height:20px;display:flex;justify-content:space-between;padding:0 10px;white-space:nowrap}
.tb-sign .band i{font-style:normal;overflow:hidden;text-overflow:ellipsis;max-width:48%}.tb-sign .band i.off{opacity:.55}
.tb-near{display:flex;align-items:center;gap:5px;margin-top:4px!important;font-size:12px!important;color:#aeb2e6!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-near::before{content:"";flex:none;width:13px;height:9px;border-radius:3px 3px 2px 2px;background:#9be15d;box-shadow:inset 0 -3px 0 #4c9a3c}
.tb-slots{display:flex;gap:4px;margin-top:5px}.tb-slots canvas{width:34px;height:34px}
.tb-who{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px;min-width:0;font-weight:800;text-align:left;line-height:1.1}.tb-who span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px}
.tb-who i{font-style:normal;font-size:11px;line-height:1;color:#12301a;background:#b8f27a;border-radius:999px;padding:3px 7px 3px 8px;white-space:nowrap}
.tb-who i::after{content:" ›"}
.tb-world{display:block;width:100%;max-width:340px;margin:8px auto 2px;border-radius:14px;background:linear-gradient(#131a5c,#0b1038)}
.tb-rows{display:grid;gap:7px;margin:10px 0 2px;text-align:left}
.tb-row{display:grid;grid-template-columns:1fr auto;gap:1px 8px;align-items:baseline;background:rgba(255,255,255,.07);border-radius:12px;padding:7px 11px 9px;border-left:5px solid var(--c)}
.tb-row b{font-size:15px;white-space:nowrap}.tb-row u small{font-size:10.5px;font-weight:700;color:#12301a;background:#b8f27a;border-radius:999px;padding:1px 7px;margin-right:6px;white-space:nowrap}.tb-row span{font-size:13px;color:#ffe27a;font-weight:700;white-space:nowrap}
.tb-row u{grid-column:1/3;text-decoration:none;font-size:12px;color:#cfd0ee;line-height:1.45}
.tb-row .mt{grid-column:1/3;height:6px;border-radius:3px;background:rgba(255,255,255,.13);overflow:hidden;margin-top:3px}.tb-row .mt s{display:block;height:100%;background:var(--c);border-radius:3px}
.tb-row a{grid-column:1/3;justify-self:end;color:#ffe27a;font-size:12.5px;font-weight:700;text-decoration:none;border:2px solid #55589a;border-radius:999px;padding:4px 12px;margin-top:4px}
#box h3.tb-h{margin:14px 0 4px;font-size:15px;color:#ffe27a}
.tb-book{display:grid;gap:5px;text-align:left}
.tb-book div{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px;background:rgba(255,255,255,.06);border-radius:12px;padding:4px 8px 4px 11px}
.tb-book b{font-size:14px;line-height:1.25;min-width:0;container-type:inline-size}.tb-book b em{display:block;font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-size:clamp(9.5px,calc(100cqw / var(--n)),14px)}.tb-book b small{display:block;font-size:10.5px;font-weight:400;color:#aeb2e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-book span{display:flex;gap:4px}.tb-book canvas{width:48px;height:48px}
@media (max-width:380px){.tb-book div{gap:6px;padding-left:9px}.tb-book span{gap:3px}.tb-book canvas{width:40px;height:40px}}
.tb-news{border:2px solid #b8f27a;border-radius:14px;overflow:hidden;background:linear-gradient(#1d2670,#0f1440 75%);text-align:left}
.tb-bar{display:flex;align-items:center;gap:8px;padding:5px 11px;background:linear-gradient(90deg,#c9f58d,#7ddc6c);color:#0f3a1c}
.tb-bar b{font-size:14.5px;white-space:nowrap}.tb-bar span{flex:1;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-bar i{font-style:normal;font-size:11.5px;font-weight:700;color:#fff;background:#e0364f;border-radius:999px;padding:1px 9px;animation:tbBlink 1.1s steps(2) infinite}@keyframes tbBlink{50%{opacity:.45}}
.tb-anchor{display:flex;align-items:flex-end;gap:8px;padding:7px 10px 0;position:relative}
.tb-anchor canvas{flex:none;width:68px;height:74px;position:relative;z-index:1}
.tb-anchor::after{content:"";position:absolute;left:5px;bottom:-4px;width:78px;height:14px;border-radius:8px 8px 3px 3px;background:linear-gradient(#7a6ad8,#4a3da0);box-shadow:0 3px 0 #2a2168;z-index:2}
.tb-talk{flex:1;min-width:0;background:#fffefa;border-radius:15px 15px 15px 4px;padding:4px 10px 6px;margin-bottom:8px;box-shadow:0 3px 0 rgba(0,0,0,.25)}
.tb-talk small{display:block;color:#2f8a3c;font-size:11px;font-weight:700}
#box .tb-talk p{margin:0;color:#2a1f4a;font-size:13.5px;line-height:1.5}
.tb-head{display:flex;align-items:stretch;margin:12px 10px 0;border-radius:9px;overflow:hidden;background:#ffe27a;color:#2a1a04;box-shadow:0 3px 0 rgba(0,0,0,.25)}
.tb-head em{font-style:normal;background:#e0364f;color:#fff;font-size:12.5px;font-weight:700;padding:5px 9px;display:flex;align-items:center;white-space:nowrap}
.tb-head span{flex:1;padding:5px 9px;font-size:15.5px;line-height:1.3;font-weight:800}
.tb-got{display:flex;align-items:center;gap:12px;padding:9px 12px 3px}
.tb-got canvas{flex:none;width:92px;height:92px;animation:tbThunk .5s .55s cubic-bezier(.2,1.6,.4,1) backwards}@keyframes tbThunk{from{transform:scale(2.6) rotate(-18deg);opacity:0}60%{opacity:1}}
.tb-got ul{flex:1;min-width:0;margin:0;padding:0;list-style:none;font-size:13px;line-height:1.55;color:#e6e7ff}.tb-got li b{color:#ffe27a}
.tb-tick{overflow:hidden;white-space:nowrap;margin-top:8px;background:rgba(0,0,0,.4);color:#cfe9ff;font-size:11.5px;line-height:21px}
.tb-tick span{display:inline-block;padding-left:100%;animation:tbTick 24s linear infinite}@keyframes tbTick{to{transform:translateX(-100%)}}
#box .tb-news+.stars{margin-top:8px;font-size:38px}
.tb-way{display:flex;align-items:center;justify-content:center;gap:7px;margin:6px 0 0!important;font-size:12.5px!important;color:#cfd0ee}
.tb-way .mt{flex:none;width:96px;height:7px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}.tb-way .mt s{display:block;height:100%;background:linear-gradient(90deg,#9be15d,#ffe27a);border-radius:4px}
@media (orientation:landscape) and (max-height:520px){.tb-strip{max-width:none;display:grid;grid-template-columns:1fr minmax(230px,38%);gap:10px;align-items:center;padding-bottom:4px}.tb-strip canvas{height:58px}.tb-sign{padding:3px 10px 21px}.tb-sign b{font-size:16px}.tb-sign .band{height:18px;line-height:18px}
  .tb-tick{display:none}.tb-anchor canvas{width:52px;height:57px}.tb-anchor::after{width:62px}.tb-got canvas{width:66px;height:66px}.tb-world{max-width:300px}
  .tb-news{display:grid;grid-template-columns:1.2fr 1fr;grid-template-areas:"bar bar" "anc got" "head got"}.tb-bar{grid-area:bar;padding:3px 11px}.tb-anchor{grid-area:anc;padding-top:5px}.tb-head{grid-area:head;margin:9px 0 8px 10px}.tb-head span{font-size:14px}.tb-got{grid-area:got;padding:4px 10px;align-self:center;gap:9px}.tb-got ul{font-size:12px}#box .tb-talk p{font-size:12.5px}
  #box .tb-news+.stars{margin-top:3px;font-size:28px}}
@media (min-width:700px) and (min-height:600px){.tb-strip canvas{height:96px}.tb-sign b{font-size:23px}.tb-sign .ln{font-size:13px}.tb-book canvas{width:60px;height:60px}}
@media (prefers-reduced-motion:reduce){.screen.on,#modal.on #box,.tb-got canvas,.tb-bar i{animation:none}.tb-tick span{animation:none;padding-left:8px}}`;
  document.head.append(s);
}

// ---------- 7人のキャラ（3人は talk.js、あとの4人はここ。てつたびナイトと同じ姿・どれも自前のりんごの絵） ----------
const oval = (g, x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };
const CAST = [0, 1, 2].map(i => Object.assign({ look: i }, AOTALK.CAST[i])).concat([
  { name: 'ひろぱ', skin: ['#d6fff2', '#62d6bd', '#2a9384'], scarf: '#ff9a3d', scarf2: '#d8701c', col: '#8ff0da', deep: '#0f5a4e', shoe: '#2b2358', voice: 294, wave: 'triangle', seed: 0.6,
    deco(g) { g.save(); g.translate(1, -23); g.rotate(-0.5); g.fillStyle = '#7a3f1c'; g.fillRect(8, -2, 27, 4); g.fillRect(33, -4, 7, 8); g.fillStyle = '#e8742c'; oval(g, -9, 0, 9.5, 8.5); oval(g, 3, 0, 7, 6.4); g.fillStyle = '#3a1c10'; oval(g, 1, 0, 2.7, 2.7); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.7; for (const y of [-1, 1]) { g.beginPath(); g.moveTo(-12, y); g.lineTo(34, y); g.stroke(); } g.restore(); } },
  { name: 'みっきぃ', skin: ['#ff9d8a', '#e2383a', '#a01c2a'], body: ['#3a3468', '#1c1840'], sleeve: ['#1c1840', '#4a4380'], shoe: '#f6c531', col: '#ffb0a0', deep: '#7a1020', voice: 494, wave: 'triangle', seed: 1.9,
    deco(g) { g.fillStyle = '#ffe27a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -39); g.lineTo(s * 12, -45); g.lineTo(s * 12, -33); g.fill(); } oval(g, 0, -26, 2, 2); oval(g, 0, -18, 2, 2); },
    hat(g) { g.save(); g.translate(-13, -25); g.rotate(-0.32); g.fillStyle = '#6a5ac8'; oval(g, 0, 0, 16, 4.6); g.fillRect(-9.5, -18, 19, 18); oval(g, 0, -18, 9.5, 2.8); g.fillStyle = '#ffe27a'; g.fillRect(-9.7, -6.5, 19.4, 4); g.restore(); } },
  { name: 'どなるどぅ', skin: ['#fffbd8', '#ffe173', '#e0a92c'], body: ['#8cc8ff', '#3f7fd0'], sleeve: ['#3f7fd0', '#a8d6ff'], scarf: '#ff6b6b', scarf2: '#cc3f48', shoe: '#ff9a3d', col: '#ffe9a0', deep: '#6b4300', voice: 233, wave: 'square', seed: 2.7, deco() {},
    hat(g) { g.strokeStyle = '#7a4a10'; g.lineWidth = 3.2; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 17, -14); g.lineTo(s * 6, -10.5); g.stroke(); } g.save(); g.translate(0, -25); g.rotate(0.12); g.fillStyle = '#f1cf86'; oval(g, 0, 0, 27, 6.4); g.fillStyle = '#e3b95f'; g.beginPath(); g.ellipse(0, -1, 14, 14, 0, Math.PI, TAU); g.fill(); g.fillStyle = '#3f7fd0'; g.fillRect(-14, -5, 28, 4); g.restore(); } },
  { name: 'べいまっくすー', skin: ['#ffffff', '#f3f5fb', '#c3cbe0'], body: ['#ffffff', '#d7dceb'], sleeve: ['#c3cbe0', '#ffffff'], shoe: '#aab4cf', col: '#ffffff', deep: '#3d4a72', voice: 196, wave: 'sine', seed: 3.4, wide: 1.13, cheek: 'rgba(255,150,170,.5)',
    deco(g) { g.fillStyle = '#ff7a96'; g.beginPath(); g.moveTo(8, -20); g.bezierCurveTo(-1, -26, 4, -33, 8, -28.5); g.bezierCurveTo(12, -33, 17, -26, 8, -20); g.fill(); } },
]);
// 足もとが (x, y)。z＝大きさ（1で背の高さ約110）
function who(g, i, x, y, z, mv, u, t, eye, open = 0) {
  const m = CAST[i], q = AOTALK.pose(mv || 'idle', u, t, i); if (q.prop === 'keys' || q.prop === 'mic') q.prop = null; g.save(); g.translate(x + q.x * z, y + q.y * z); g.rotate(q.rot); g.scale(z * q.sx * (m.wide || 1), z * q.sy);
  AOTALK.draw(g, m.look != null ? m.look : m, { t, open, eye: eye || 'n', look: 0, L: q.L, R: q.R, leg: q.leg, tilt: q.tilt, leaf: q.leaf, prop: q.prop }); g.restore();
}
// 動くキャラの絵（画面から外れたら止まる）
function actor(i, w, h, z, mv, eye, talk) {
  const c = el('canvas'), d = 3, g = c.getContext('2d'), t0 = performance.now(); c.width = w * d; c.height = h * d; c.setAttribute('aria-hidden', 'true'); let seen = false;
  (function draw() {
    if (!c.isConnected) { if (seen || performance.now() - t0 > 4000) return; requestAnimationFrame(draw); return; } seen = true;
    if (!c.clientWidth) { setTimeout(() => requestAnimationFrame(draw), 400); return; }   // 窓が閉じている間は休む
    const t = (performance.now() - t0) / 1000; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    who(g, i, w / 2, h - 3, z, mv, t, calm ? 0 : t + i, eye, talk && t > 0.3 && t < talk && !calm ? 0.3 + 0.7 * Math.abs(Math.sin(t * 15)) : 0);
    if (!calm) requestAnimationFrame(draw);
  })();
  return c;
}

// ---------- 進み具合を読む（同じ端末の中の控え。3つのゲームは同じ置き場なので、たがいに読める） ----------
function prog(game, name) {
  try {
    const s = JSON.parse(localStorage.getItem(WORLD[game].save)), p = s && s.players && s.players['n:' + name]; if (!p || !p.st) return null;
    const st = Array.from({ length: NA }, (_, a) => Array.from({ length: SETS }, (_, b) => { for (let i = 0; i < SET; i++) if (!p.st[(a + 1) + '-' + (b * SET + i + 1)]) return false; return true; }));
    let clears = 0, stars = 0; for (const k in p.st) { clears++; stars += Number(p.st[k].s) || 0; }
    return { clears, stars, st, stamps: st.flat().filter(Boolean).length };
  } catch (e) { return null; }
}
function tetsu(name) {   // てつたびナイト：その名前の最高総資産（万円）と、その時の旅の年数
  try {
    const a = JSON.parse(localStorage.getItem('aosu_rank_v1')), r = Array.isArray(a) ? a.find(x => x && x.name === name && x.by) : null; if (!r) return null;
    let best = 0, years = 0; for (const y in r.by) if (Number(r.by[y]) > best) { best = Number(r.by[y]); years = Number(y); }
    return best > 0 ? { best, years } : null;
  } catch (e) { return null; }
}
const money = v => { const o = Math.floor(v / 10000), m = Math.round(v % 10000); return (o ? o + '億' : '') + (m || !o ? m + '万' : '') + '円'; };

// ---------- 駅スタンプ ----------
const rnd = seed => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
function arcText(g, s, cx, cy, r, mid, size, bottom) {   // 円にそって文字を並べる。mid＝まん中の角度
  const step = size * 1.08 / r, n = [...s], a0 = bottom ? mid + step * (n.length - 1) / 2 : mid - step * (n.length - 1) / 2;
  g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  n.forEach((ch, i) => { const a = bottom ? a0 - step * i : a0 + step * i; g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2)); g.fillText(ch, 0, 0); g.restore(); });
}
const rides = new Map();
function rideShape(a) {   // 乗り物の形だけ（スタンプのまん中に使う）
  if (!rides.has(a)) rides.set(a, cfg.pic(a, 12));
  return rides.get(a);
}
function stamp(a, b, got, px, ink0) {   // ink0＝まだの時の色（白い札の上に置く時）
  const d = 3, S = px * d, c = el('canvas'), g = c.getContext('2d'); c.width = c.height = S; c.style.width = c.style.height = px + 'px';
  const name = cfg.areas[a], range = (b * SET + 1) + '〜' + (b * SET + SET);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', name + ' ' + range + '番の駅スタンプ' + (got ? '' : '（まだ）'));
  if (!got) {
    g.strokeStyle = ink0 || 'rgba(255,255,255,.28)'; g.lineWidth = S * 0.03; g.setLineDash([S * 0.07, S * 0.055]); g.beginPath(); g.arc(S / 2, S / 2, S * 0.43, 0, TAU); g.stroke();
    g.fillStyle = ink0 || 'rgba(255,255,255,.34)'; g.font = `800 ${S * 0.2}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(range, S / 2, S / 2 + S * 0.01);
    return c;
  }
  const r = rnd(a * 7 + b * 3 + (here === 'tewake' ? 40 : 1)), L = el('canvas'), q = L.getContext('2d'); L.width = L.height = S;
  q.translate(S / 2, S / 2); q.rotate((r() - 0.5) * 0.36); q.translate(-S / 2, -S / 2);
  q.strokeStyle = q.fillStyle = INK[a]; q.lineWidth = S * 0.045; q.beginPath(); q.arc(S / 2, S / 2, S * 0.445, 0, TAU); q.stroke();
  q.lineWidth = S * 0.016; q.beginPath(); q.arc(S / 2, S / 2, S * 0.3, 0, TAU); q.stroke();
  const fs = Math.min(S * 0.115, S * 1.75 / (name.length + 4));
  arcText(q, name, S / 2, S / 2, S * 0.368, -Math.PI / 2, fs, false);
  arcText(q, WORLD[here].line, S / 2, S / 2, S * 0.372, Math.PI / 2, S * 0.082, true);
  for (const s of [-1, 1]) { q.beginPath(); q.arc(S / 2 + s * S * 0.37, S / 2, S * 0.02, 0, TAU); q.fill(); }
  // まん中：乗り物の形を、スタンプの色でぬく
  const M = el('canvas'), m = M.getContext('2d'), src = rideShape(a), w = S * 0.5, h = w * 80 / 120; M.width = Math.ceil(w); M.height = Math.ceil(h);
  m.drawImage(src, 0, 0, M.width, M.height); m.globalCompositeOperation = 'source-in'; m.fillStyle = INK[a]; m.fillRect(0, 0, M.width, M.height);
  q.drawImage(M, S / 2 - w / 2, S / 2 - h * 0.62);
  q.font = `800 ${S * 0.085}px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(range, S / 2, S / 2 + S * 0.2);
  q.globalCompositeOperation = 'destination-out';   // インクのかすれ
  for (let i = 0; i < 46; i++) { q.globalAlpha = 0.35 + r() * 0.5; q.beginPath(); q.arc(r() * S, r() * S, S * (0.004 + r() * 0.012), 0, TAU); q.fill(); }
  g.fillStyle = '#fff8e2'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.49, 0, TAU); g.fill();
  g.drawImage(L, 0, 0);
  return c;
}

// ---------- 路線図（地図の上）：駅が8つ。列車が、いま見ている駅まで走る ----------
function strip(o) {
  css(); const W0 = WORLD[here], root = el('div', 'tb-strip'), cv = el('canvas'), sign = el('div', 'tb-sign'), g = cv.getContext('2d'); root.append(cv, sign);
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', W0.line + 'の路線図');
  let cur = Math.max(0, Math.min(NA - 1, o.cur || 0)), pos = cur, dir = 1, W = 0, H = 0, lastT = performance.now(), seen = false, list = o.list();
  const t0 = performance.now(), smoke = [];
  const at = u => { const k = Math.max(-0.45, Math.min(NA - 0.55, u)) / (NA - 1); return [24 + k * (W - 48), H * 0.6 + Math.sin(k * TAU * 1.1 + 0.5) * H * 0.15]; };
  function label() {
    const s = list[cur], n = el('em', '', String(cur + 1)), mid = el('div'), b = el('b', '', cfg.areas[cur]), st = el('div', 'st'), band = el('div', 'band');
    sign.style.setProperty('--ink', INK[cur]); b.append(el('small', '', '駅')); mid.append(b, el('span', 'ln', W0.line + '　てつたびの「' + W0.near[cur] + '」すぐ'));
    for (let k = 0; k < SETS; k++) st.append(stamp(cur, k, !!(s && s.st[k]), 27, 'rgba(28,32,84,.32)'));
    const pv = el('i', cur ? '' : 'off', cur ? '◀ ' + cfg.areas[cur - 1] : '◀ 夢の国ゲート駅'), nx = el('i', cur < NA - 1 ? '' : 'off', cur < NA - 1 ? cfg.areas[cur + 1] + ' ▶' : '終点');
    band.append(pv, nx); sign.replaceChildren(n, mid, st, band);
  }
  function size() { const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 3); W = Math.max(120, r.width); H = Math.max(40, r.height); const w = Math.round(W * d), h = Math.round(H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } g.setTransform(d, 0, 0, d, 0, 0); }
  function car(x, y, a, col, front) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 2, 12, 3, 0, 0, TAU); g.fill();
    g.fillStyle = '#2a2f7a'; for (const k of [-6, 6]) { g.beginPath(); g.arc(k, 0, 2.6, 0, TAU); g.fill(); }
    g.fillStyle = col; g.beginPath(); g.moveTo(-11, -2); g.lineTo(-11, -9); g.quadraticCurveTo(-11, -13, -7, -13); g.lineTo(front ? 5 : 7, -13); g.quadraticCurveTo(11, -13, 11, front ? -6 : -9); g.lineTo(11, -2); g.closePath(); g.fill();
    g.fillStyle = '#fff6c2'; for (const k of front ? [-7, -1] : [-7, -1, 5]) g.fillRect(k, -10.5, 4, 4.5);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(-11, -4.2, 22, 1.3);
    if (front) { g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(10.5, -5, 1.7, 0, TAU); g.fill(); g.globalAlpha = 0.22; g.beginPath(); g.moveTo(11, -5); g.lineTo(34, -12); g.lineTo(34, 3); g.fill(); g.globalAlpha = 1; }
    g.restore();
  }
  function draw() {
    if (!root.isConnected) { if (seen || performance.now() - t0 > 4000) return; requestAnimationFrame(draw); return; } seen = true;
    if (!cv.clientWidth) { lastT = performance.now(); setTimeout(() => requestAnimationFrame(draw), 400); return; }   // 地図が見えていない間は休む
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000), t = (now - t0) / 1000; lastT = now; size();
    const before = pos; pos += (cur - pos) * Math.min(1, dt * (calm ? 60 : 4.2)); if (Math.abs(cur - pos) < 0.002) pos = cur; if (pos !== before) dir = pos > before ? 1 : -1;
    g.clearRect(0, 0, W, H);
    const far = list.reduce((m, s, i) => s.open ? i : m, 0), pts = []; for (let i = 0; i <= (NA - 1) * 10; i++) pts.push(at(i / 10));
    const line = (a, b) => { g.beginPath(); for (let i = Math.round(a * 10); i <= Math.round(b * 10); i++) g[i === Math.round(a * 10) ? 'moveTo' : 'lineTo'](pts[i][0], pts[i][1]); g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8,10,44,.75)'; g.lineWidth = 11; line(0, NA - 1);
    g.strokeStyle = '#4a50a0'; g.lineWidth = 3; g.setLineDash([2, 7]); if (far < NA - 1) line(far, NA - 1); g.setLineDash([]);
    g.strokeStyle = '#c9a85a'; g.lineWidth = 5; line(0, far); g.strokeStyle = '#ffe9a8'; g.lineWidth = 1.6; line(0, far);
    if (!calm) for (let i = 0; i < far * 3; i++) { const u = (i / 3 + t * 0.35) % Math.max(0.001, far), p = at(u); g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + i * 2.1); g.fillStyle = '#fff'; g.beginPath(); g.arc(p[0], p[1], 1.1, 0, TAU); g.fill(); } g.globalAlpha = 1;
    list.forEach((s, i) => {
      const [x, y] = at(i), n = s.st.filter(Boolean).length, full = n === SETS, me = i === cur;
      if (me && !calm) { g.globalAlpha = 0.3 + 0.2 * Math.sin(t * 4); g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x, y, 17 + Math.sin(t * 4) * 1.5, 0, TAU); g.fill(); g.globalAlpha = 1; }
      g.fillStyle = s.open ? (full ? '#ffe27a' : '#fffdf4') : '#262b72'; g.beginPath(); g.arc(x, y, me ? 12 : 10.5, 0, TAU); g.fill();
      g.strokeStyle = s.open ? INK[i] : '#4a50a0'; g.lineWidth = me ? 3.4 : 2.6; g.stroke();
      g.fillStyle = s.open ? '#1c2054' : '#7d82c4'; g.font = `800 ${me ? 13 : 12}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y + 0.5);
      for (let k = 0; k < SETS; k++) { g.fillStyle = s.st[k] ? '#ffe27a' : 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(x - 6 + k * 6, y + 19, 2, 0, TAU); g.fill(); }
    });
    // 列車（2両）。線路の少し上を走る
    const put = u => { const p = at(u), p2 = at(u + 0.05), a = Math.atan2(p2[1] - at(u - 0.05)[1], p2[0] - at(u - 0.05)[0]); return [p[0] + Math.sin(a) * 13, p[1] - Math.cos(a) * 13 - 3, a]; };
    const bob = calm ? 0 : Math.sin(t * 9) * 0.5, gap = 24 / Math.max(1, (W - 48) / (NA - 1)), hd = put(pos + dir * gap / 2), tl = put(pos - dir * gap / 2);
    g.save(); if (dir < 0) { g.translate(W, 0); g.scale(-1, 1); }
    const fx = p => dir < 0 ? [W - p[0], p[1], -p[2]] : p, H1 = fx(hd), T1 = fx(tl);
    car(T1[0], T1[1] + bob, T1[2], '#ff8fb1', false); car(H1[0], H1[1] - bob, H1[2], '#9be15d', true); g.restore();
    if (!calm) {
      if (Math.abs(cur - pos) > 0.01 && Math.random() < 0.5) smoke.push({ x: tl[0], y: tl[1] - 12, t: 0, vx: -dir * 14, c: ['#ffe27a', '#fff', '#b8f27a'][smoke.length % 3] });
      for (const s of smoke) { s.t += dt; s.x += s.vx * dt; s.y -= 16 * dt; g.globalAlpha = Math.max(0, 1 - s.t / 0.8); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, 1.6, 0, TAU); g.fill(); } g.globalAlpha = 1;
      while (smoke.length && smoke[0].t > 0.8) smoke.shift();
      requestAnimationFrame(draw);
    } else if (pos !== cur) requestAnimationFrame(draw);
  }
  cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left; let best = 0, m = 1e9; for (let i = 0; i < NA; i++) { const k = Math.abs(at(i)[0] - x); if (k < m) { m = k; best = i; } } o.pick(best); });
  label(); requestAnimationFrame(draw);
  return { el: root, set(a) { a = Math.max(0, Math.min(NA - 1, a)); if (a !== cur) { cur = a; label(); if (calm) requestAnimationFrame(draw); } }, get cur() { return cur; }, fresh() { list = o.list(); label(); } };
}

// ---------- あおりんごワールドの路線図（てつたびの日本 → クルーズ船 → 夢の国 → 2本の線 → 影の大王の城） ----------
function worldPic() {
  const c = el('canvas', 'tb-world'), d = 3, w = 340, h = 172, g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'あおりんごワールドの路線図。てつたびナイトの鉄道から、クルーズ船で夢の国へ。夢の国ゲートから、ほしあかり線とオルゴール線が出て、どちらも影の大王の城が終点');
  const tx = (s, x, y, z, col, al) => { g.font = `800 ${z}px ${FONT}`; g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y); };
  const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (let i = 0; i < 34; i++) { const r = rnd(i + 3); dot(r() * w, r() * h, 0.5 + r() * 0.7, 'rgba(255,255,255,' + (0.25 + r() * 0.5) + ')'); }
  // 海
  g.fillStyle = 'rgba(60,120,220,.16)'; g.fillRect(110, 0, 56, h);
  g.strokeStyle = 'rgba(143,211,255,.35)'; g.lineWidth = 1; for (let y = 16; y < h; y += 22) { g.beginPath(); for (let x = 114; x <= 162; x += 2) g[x === 114 ? 'moveTo' : 'lineTo'](x, y + Math.sin(x * 0.35 + y) * 1.6); g.stroke(); }
  // 日本をめぐる線（てつたびナイト）
  g.strokeStyle = '#c9a85a'; g.lineWidth = 3.2; g.lineJoin = 'round'; g.beginPath(); g.moveTo(84, 26); g.bezierCurveTo(58, 34, 70, 62, 48, 74); g.bezierCurveTo(30, 86, 44, 112, 22, 128); g.stroke();
  g.strokeStyle = '#ffe9a8'; g.lineWidth = 1; g.stroke();
  for (const [x, y] of [[84, 26], [64, 50], [48, 74], [36, 100], [22, 128]]) { dot(x, y, 4.2, '#fffdf4'); g.strokeStyle = '#2f9a55'; g.lineWidth = 1.6; g.stroke(); }
  tx('てつたびナイト', 54, 150, 11, '#b8f27a'); tx('日本じゅうの駅', 54, 163, 9.5, '#cfd0ee'); tx('北海道', 92, 14, 8.5, '#aeb2e6'); tx('沖縄', 31, 129, 8.5, '#aeb2e6', 'left');
  // クルーズ船の道
  g.strokeStyle = '#8fd3ff'; g.lineWidth = 1.8; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(48, 74); g.quadraticCurveTo(110, 96, 178, 86); g.stroke(); g.setLineDash([]);
  g.save(); g.translate(124, 86); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-11, 0); g.lineTo(11, 0); g.lineTo(8, 5); g.lineTo(-8, 5); g.fill(); g.fillRect(-6, -4, 11, 4); g.fillStyle = '#ff6b8b'; g.fillRect(-2, -8, 3, 4); g.fillStyle = '#ffe27a'; g.fillRect(2.5, -7, 2.5, 3); g.restore();
  tx('クルーズ船', 128, 104, 8.5, '#8fd3ff');
  // 夢の国：ゲートから2本の線、終点は影の大王の城
  const G = [182, 86], K = [318, 86], arc = s => { g.beginPath(); g.moveTo(G[0], G[1]); g.bezierCurveTo(206, 86 + s * 62, 294, 86 + s * 62, K[0], K[1]); };
  const on = (s, k) => { const u = k, a = [G[0], G[1]], b = [206, 86 + s * 62], c2 = [294, 86 + s * 62], e = K, q = 1 - u; return [q * q * q * a[0] + 3 * q * q * u * b[0] + 3 * q * u * u * c2[0] + u * u * u * e[0], q * q * q * a[1] + 3 * q * q * u * b[1] + 3 * q * u * u * c2[1] + u * u * u * e[1]]; };
  for (const [s, col, gm] of [[-1, '#ffe27a', 'hitofude'], [1, '#ffb3d1', 'tewake']]) {
    g.strokeStyle = 'rgba(8,10,44,.8)'; g.lineWidth = 6.5; arc(s); g.stroke(); g.strokeStyle = col; g.lineWidth = gm === here ? 3.4 : 2.2; g.globalAlpha = gm === here ? 1 : 0.6; arc(s); g.stroke();
    for (let i = 1; i < NA - 1; i++) { const p = on(s, i / (NA - 1)); dot(p[0], p[1], 2.7, '#fffdf4'); }
    g.globalAlpha = 1;
    const y = 86 + s * 46.5, cur = gm === here; tx(WORLD[gm].line, 250, y + s * 15, 11.5, col); tx(WORLD[gm].name, 250, y - s * 15, 9.5, cur ? '#b8f27a' : '#cfd0ee');
    if (cur) { const p = on(s, 0.5), bw = 44, bx = 250 - bw / 2, by = y - s * 29 - 7; dot(p[0], p[1], 7, 'rgba(184,242,122,.4)'); dot(p[0], p[1], 3.8, '#b8f27a'); g.fillStyle = '#b8f27a'; g.beginPath(); g.moveTo(bx + 6, by); g.arcTo(bx + bw, by, bx + bw, by + 14, 6); g.arcTo(bx + bw, by + 14, bx, by + 14, 6); g.arcTo(bx, by + 14, bx, by, 6); g.arcTo(bx, by, bx + bw, by, 6); g.fill(); tx('いまここ', 250, by + 7.5, 9.5, '#12301a'); }
  }
  dot(G[0], G[1], 7, '#fffdf4'); g.strokeStyle = '#d8456a'; g.lineWidth = 2.2; g.stroke(); g.fillStyle = '#d8456a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 1.9 : 4.4; g.lineTo(G[0] + Math.cos(a) * q, G[1] + Math.sin(a) * q); } g.fill();
  g.font = `800 9px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,44,.9)'; g.lineWidth = 3; g.strokeText('夢の国ゲート', 187, 104); tx('夢の国ゲート', 187, 104, 9, '#fff');   // 線の上でも読めるよう、文字にふちを付ける
  g.save(); g.translate(K[0], K[1]); g.fillStyle = '#3a2470'; g.fillRect(-9, -6, 18, 13); g.fillRect(-12, -1, 5, 8); g.fillRect(7, -1, 5, 8); g.beginPath(); g.moveTo(-10, -6); g.lineTo(0, -19); g.lineTo(10, -6); g.fill(); g.fillStyle = '#ffe27a'; g.fillRect(-1.5, -1, 3, 5); g.strokeStyle = '#c9a0ff'; g.lineWidth = 1.2; g.strokeRect(-9, -6, 18, 13); g.restore();
  tx('影の大王の城', 337, 106, 8.5, '#c9a0ff', 'right');
  return c;
}

// ---------- 旅の手帳 ----------
function book(o) {
  css(); const W0 = WORLD[here], other = here === 'hitofude' ? 'tewake' : 'hitofude', name = o.name || '', mine = prog(here, name), n = mine ? mine.stamps : 0, nx = next(n), out = [];
  const head = el('p', 'gold'); head.append((name || 'おきゃくさん') + '　'); head.append(el('span', '', '称号「' + rank(n) + '」')); out.push(el('h2', '', '旅の手帳'), head);
  out.push(worldPic());
  const rows = el('div', 'tb-rows');
  const row = (title, tag, val, note, ratio, col, link) => { const r = el('div', 'tb-row'), b = el('b', '', title), u = el('u'); r.style.setProperty('--c', col); if (tag) u.append(el('small', '', tag)); u.append(note); r.append(b, el('span', '', val), u); if (ratio != null) { const bar = el('div', 'mt'), s = el('s'); s.style.width = Math.round(ratio * 100) + '%'; bar.append(s); r.append(bar); } if (link) { const a = el('a', '', 'あそぶ ›'); a.href = '../' + link + '/'; r.append(a); } return r; };
  const puzzle = (gm, p, cur) => row(WORLD[gm].name, cur ? 'いまここ' : '', p ? '駅スタンプ ' + p.stamps + '/' + ALLST : 'これから', WORLD[gm].line + (p ? '　明かり ' + p.clears + '/' + NA * SETS * SET + '　★' + p.stars : '　夢の国の遊園地'), p ? p.clears / (NA * SETS * SET) : 0, gm === 'hitofude' ? '#ffe27a' : '#ffb3d1', cur ? '' : WORLD[gm].dir);
  const t = tetsu(name);
  rows.append(row('てつたびナイト', '', t ? money(t.best) : 'これから', t ? '日本じゅうの鉄道の旅　' + t.years + '年の旅の 最高総資産' : '日本じゅうの鉄道の旅。終点は、海のむこうの「夢の国」', null, '#9be15d', 'aoringo-sugoroku'), puzzle('hitofude', here === 'hitofude' ? mine : prog('hitofude', name), here === 'hitofude'), puzzle('tewake', here === 'tewake' ? mine : prog('tewake', name), here === 'tewake'));
  out.push(rows);
  out.push(el('h3', 'tb-h', '駅スタンプ帳（' + W0.line + '）'));
  out.push(el('p', '', nx ? '12面そろうと、駅スタンプが1つ。あと' + nx.more + 'こで「' + nx.name + '」です。' : '全部の駅スタンプが そろいました。りっぱな「社長」です！'));
  const bk = el('div', 'tb-book');
  cfg.areas.forEach((nm, a) => { const d = el('div'), b = el('b'), em = el('em', '', (a + 1) + '　' + nm), sp = el('span'); em.style.setProperty('--n', String(nm.length + 1.7)); b.append(em); b.append(el('small', '', 'てつたびの「' + W0.near[a] + '」すぐ')); for (let k = 0; k < SETS; k++) sp.append(stamp(a, k, !!(mine && mine.st[a][k]), 48)); d.append(b, sp); bk.append(d); });
  out.push(bk);
  return out;
}

// ---------- 旅のしおり（はじめて地図を開いた時） ----------
function intro() {
  css(); const W0 = WORLD[here];
  return [el('h2', '', '旅のしおり'), worldPic(), el('p', '', W0.about[0]), el('p', '', W0.about[1]), el('p', 'gold', '12面そろうと、駅スタンプが1つ。あつめると、称号が上がります。')];
}

// ---------- あおりんごニュース（速報）：12面そろって、駅スタンプをもらった時 ----------
// アナウンサーは、パズルに出ていない4人（ひろぱ・みっきぃ・どなるどぅ・べいまっくすー）。てつたびナイトの番組と同じ
const SAY = {
  set: [s => '速報です。' + s + '駅の 明かりが 12こ そろいました。数字のうえでも、りっぱな 全点灯です。', s => 'ハハッ！ 速報さ。' + s + '駅に 明かりが もどったよ。駅スタンプを どうぞ！', s => 'グワッ！ 速報だ！ ' + s + '駅が ぴかぴかだぞ。ぼくも スタンプが ほしいぞ。', s => '速報です。' + s + '駅の 明かりが ともりました。目に やさしい、いい光です。'],
  full: [s => '速報です。' + s + '駅、36この明かりが ぜんぶ そろいました。完全点灯です。', s => 'ハハッ！ ' + s + '駅は、もう まっくらじゃないね。完全点灯さ！', s => 'グワッ！ ' + s + '駅が 完全点灯だ！ まぶしくて 目が あけられないぞ。', s => s + '駅が 完全点灯です。みなさん、ゆっくり ながめてください。'],
  all: ['全線、完全点灯です。288この明かりが、夢の国の夜を てらしています。', 'ハハッ！ 全線 完全点灯さ！ 夢の国が、いちばん明るい夜だよ。', 'グワッ！ 全線 完全点灯だ！ こんな夜は はじめてだぞ！', '全線、完全点灯です。みなさん、ほんとうに おつかれさまでした。'],
};
function news(o) {   // o＝{ a, b, name, stamps（もらった後の数）, was（もらう前の数）, full（その駅の3つがそろった）, opened:[開いた駅の名前], left（のこりの明かり）, snd }
  css(); const W0 = WORLD[here], st = cfg.areas[o.a], k = (o.a + (here === 'tewake' ? 2 : 0)) % 4, an = 3 + k, all = o.stamps >= ALLST, range = (o.b * SET + 1) + '〜' + (o.b * SET + SET);
  const say = all ? SAY.all[k] : (o.full ? SAY.full : SAY.set)[k](st), root = el('div', 'tb-news'), bar = el('div', 'tb-bar'), anc = el('div', 'tb-anchor'), talk = el('div', 'tb-talk'), head = el('div', 'tb-head'), got = el('div', 'tb-got'), ul = el('ul'), tick = el('div', 'tb-tick');
  bar.append(el('b', '', 'あおりんごニュース'), el('span', '', W0.line), el('i', '', '速報'));
  talk.append(el('small', '', 'アナウンサー ' + CAST[an].name), el('p', '', say)); anc.append(actor(an, 68, 74, 0.6, o.full || all ? 'cheer' : 'talk', 'joy', 0.5 + say.length / 20), talk);
  head.append(el('em', '', '速報'), el('span', '', all ? W0.line + '　全線 完全点灯！' : o.full ? st + '駅　完全点灯！' : st + '駅　' + range + '番 全点灯'));
  const li = (...n) => { const l = el('li'); l.append(...n); ul.append(l); };
  li('駅スタンプ ', el('b', '', o.stamps + '/' + ALLST), '（' + st + '駅 ' + range + '番）');
  const r0 = rank(o.was), r1 = rank(o.stamps), nx = next(o.stamps);
  if (r0 !== r1) li((o.name || 'あなた') + 'さんは ', el('b', '', '「' + r1 + '」'), ' に なりました'); else if (nx) li('あと' + nx.more + 'こで ', el('b', '', '「' + nx.name + '」'));
  for (const s of o.opened || []) li('新しい駅 ', el('b', '', '「' + s + '」'), ' が 開業');
  if (all) li('つぎは ', el('b', '', 'てつたびナイト'), ' で、日本じゅうの旅へ');
  got.append(stamp(o.a, o.b, true, 92), ul);
  tick.append(el('span', '', ['あおりんごニュース', W0.line + '「' + st + '」駅に 明かり', '駅スタンプ ' + o.stamps + '/' + ALLST, 'のこりの明かりは ' + o.left + 'こ', 'てつたびナイトの「' + W0.near[o.a] + '」駅から すぐ', '夢の国の遊園地は、今夜も 点灯中'].join('　｜　')));
  root.append(bar, anc, head, got, tick);
  if (o.snd) setTimeout(() => { if (root.isConnected) o.snd(); }, calm ? 0 : 560);
  return root;
}

function setup(o) { cfg = o; here = o.game; css(); }
return { setup, strip, stamp, rank, next, book, news, intro, prog, who, actor, CAST, INK, world: () => WORLD[here], get calm() { return calm; } };
})();
