// あおりんご てわけナイト — 3人で手分けして、夜の遊園地に明かりをともすパズル
(() => {
'use strict';

const VER = 3;          // 版の番号（index.html の ?v= と ver.txt も同じ数にそろえる）
const GAS_URL = 'https://script.google.com/macros/s/AKfycbyGWZPgVbXgS99FsLrFBNIUAAEjuXwLhySjSo-O9SQw9QW5WXpjiG5piVDauiBjV0zwqw/exec';     // 家族の順位表の保存係（Google側）のアドレス
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const $ = id => document.getElementById(id);
const cv = $('cv'), gctx = cv.getContext('2d');
let ctx = gctx;
const TAU = Math.PI * 2;

// path=道の色 dark=道の上の印の色。並びは面のデータの 0・1・2 と同じ
const CHARS = [
  { id: 'oomori', name: 'もとーきぃ', apple: '#9be15d', hi: '#e2fbbd', scarf: '#ff6b8b', path: '#8fdc52', dark: '#1f5f1c' },
  { id: 'ryo', name: 'りょーちゃん', apple: '#ff7a6b', hi: '#ffd0c8', scarf: '#8fd3ff', path: '#ff6a4d', dark: '#7a1508' },
  { id: 'miniko', name: 'みにぃ', apple: '#ffb3d1', hi: '#ffe9f2', scarf: '#ffe27a', path: '#ffbfe6', dark: '#a02a78', bow: true },
];
const AREAS = [
  { name: 'メリーゴーランド', tip: '3人を同じ色のちょうちんまでなぞって連れて行き、全部のマスを塗ります。' },
  { name: 'ゴーカート', tip: 'オレンジ色の柵は通りぬけられません。' },
  { name: 'りんご飴の屋台', tip: '色つきのりんごは、同じ色の子だけが通れます。' },
  { name: 'ジェットコースター', tip: '矢印のマスからは、矢印の向きにしか出られません。' },
  { name: 'パレード通り', tip: 'ちょうちんの数字は、その子がちょうど塗るマスの数です（両はしも数えます）。' },
  { name: '花火の丘', tip: '柵・りんご・矢印・数字が全部出ます。' },
];
const OPEN_AT = 6;      // 前のエリアをこの数だけ解くと次が開く
const COLORS = ['#ff8fb1', '#ffe27a', '#9be15d', '#8fd3ff'];

// ---------- 控え（スマホの中） ----------
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できなくても遊べる */ } };
const SAVE = 'tewake_save_v1', UNSENT = 'tewake_unsent_v1', RANK = 'tewake_rank_v1';
// {cur:名前, mute, players:{ "n:名前": {char, st:{"1-1":{s:星,t:ミリ秒}}, ses:{"1-1":{ms,hint}}, last:[エリア,面]} }}
let save = load(SAVE, null);
if (!save || typeof save !== 'object' || !save.players) save = { cur: '', mute: false, players: {} };
const persist = () => store(SAVE, save);
const P = name => save.players['n:' + name];
function ensurePlayer(name, char) {
  const k = 'n:' + name;
  if (!save.players[k]) save.players[k] = { char, st: {}, ses: {}, last: [0, 0] };
  save.players[k].char = char; save.cur = name; persist();
}
let me = null;          // 今遊んでいる人
let name = save.cur, charId = P(name) ? P(name).char : 'oomori';
if (!name) {            // 姉妹作で使っている名前があれば、入れておく
  try {
    const sis = load('hitofude_save_v1', null);
    name = ((sis && sis.cur) || localStorage.getItem('aoringo_name_v1') || '').trim().slice(0, 8);
    const c = localStorage.getItem('aoringo_char_v1'); if (CHARS.some(x => x.id === c)) charId = c;
  } catch (e) { /* なければ空のまま */ }
}
const charOf = id => CHARS.find(c => c.id === id) || CHARS[0];
const key = (a, i) => (a + 1) + '-' + (i + 1);
const cleared = a => STAGES[a].filter((_, i) => me.st[key(a, i)]).length;
const starsIn = a => STAGES[a].reduce((s, _, i) => s + ((me.st[key(a, i)] || {}).s || 0), 0);
const isOpen = a => a === 0 || cleared(a) > 0 || cleared(a - 1) >= OPEN_AT;
const totalStages = STAGES.reduce((s, l) => s + l.length, 0);
function totals() {
  let stars = 0, clears = 0, time = 0;
  for (const r of Object.values(me.st)) { stars += r.s; clears++; time += r.t; }
  return { stars, clears, time: Math.round(time / 100) };   // time は 0.1 秒きざみの数
}
const mmss = ms => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const longTime = d => { const t = Math.floor(d / 10), h = Math.floor(t / 3600); return (h ? h + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') : Math.floor(t / 60)) + ':' + String(t % 60).padStart(2, '0'); };

// ---------- 音（効果音だけ） ----------
let ac = null;
function initAudio() {
  try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { ac = null; }
}
let hitBuf = null;   // 当たる瞬間の「カッ」のもと（ざらっとした音）
function hit(r, v = 1, delay = 0) {   // 木を置いたような乾いた音「コトッ」。r=高さの倍率 v=強さ
  if (!ac || save.mute) return;
  try {
    const t = ac.currentTime + delay;
    if (!hitBuf) { hitBuf = ac.createBuffer(1, Math.ceil(ac.sampleRate * 0.05), ac.sampleRate); const d = hitBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const out = (src, vol, dur) => { const g = ac.createGain(); g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); src.connect(g); g.connect(ac.destination); };
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = hitBuf; f.type = 'bandpass'; f.frequency.value = 1300 * r; f.Q.value = 1; n.connect(f); out(f, 0.19, 0.012); n.start(t); n.stop(t + 0.03);
    for (const [f0, f1, dur, vol] of [[720, 610, 0.06, 0.13], [1730, 1600, 0.025, 0.03]]) { const o = ac.createOscillator(); o.frequency.setValueAtTime(f0 * r, t); o.frequency.exponentialRampToValueAtTime(f1 * r, t + dur); out(o, vol, dur); o.start(t); o.stop(t + dur + 0.02); }
  } catch (e) { /* 音が出せなくても遊べる */ }
}
const sfx = {
  step: n => hit([1, 1.04, 0.97, 1.06, 0.95][n % 5]),
  back: () => hit(0.78, 0.6),
  bump: () => { hit(0.5, 0.9); hit(0.47, 0.6, 0.06); },
  warp: () => [1, 1.2, 1.45, 1.7].forEach((r, i) => hit(r, 0.8, i * 0.045)),
  num: () => { hit(1.25); hit(1.6, 1.1, 0.09); },
  hint: () => { hit(1.5, 0.8); hit(1.5, 0.8, 0.12); },
  win: () => [[1, 0], [1, 0.12], [1.25, 0.24], [1.5, 0.36], [1.5, 0.42], [2, 0.54]].forEach(([r, d]) => hit(r, 1.1, d)),
};
function muteLabels() { document.querySelectorAll('.mute').forEach(b => { b.textContent = '♪'; b.classList.toggle('off', !!save.mute); b.setAttribute('aria-label', save.mute ? '音を出す' : '音を消す'); }); }
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.mute'); if (!b) return;
  save.mute = !save.mute; persist(); initAudio(); muteLabels();
});

// ---------- 部品 ----------
function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (tag === 'button') e.type = 'button';
  return e;
}
const btn = (text, cls, fn) => { const b = el('button', text, cls); b.addEventListener('click', () => { initAudio(); fn(); }); return b; };
const row = (...n) => { const r = el('div', null, 'btnrow'); r.append(...n); return r; };
let modalKind = '';
function openModal(kind, ...nodes) { modalKind = kind; $('box').replaceChildren(...nodes); $('box').scrollTop = 0; $('modal').classList.add('on'); }
function closeModal() { modalKind = ''; $('modal').classList.remove('on'); }
let screen = '';
function show(id) { screen = id; for (const s of ['title', 'map', 'play']) $(s).classList.toggle('on', s === id); closeModal(); resize(); muteLabels(); }

// ---------- 絵 ----------
const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
function rrPath(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const rr = (x, y, w, h, r) => { rrPath(x, y, w, h, r); ctx.fill(); };
function text(s, x, y, size, col) {
  ctx.font = `800 ${size}px "Hiragino Sans","Noto Sans JP",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.textBaseline = 'alphabetic';
}
function drawApple(x, y, r, body, hi) {
  ctx.fillStyle = body; circ(x - r * 0.25, y, r * 0.85); circ(x + r * 0.25, y, r * 0.85);
  ctx.fillStyle = hi; circ(x - r * 0.4, y - r * 0.3, r * 0.28);
  ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = r * 0.18; ctx.beginPath(); ctx.moveTo(x, y - r * 0.7); ctx.lineTo(x + r * 0.1, y - r * 1.25); ctx.stroke();
  ctx.fillStyle = '#4fbf4f'; ctx.beginPath(); ctx.ellipse(x + r * 0.55, y - r * 1.05, r * 0.45, r * 0.22, -0.5, 0, TAU); ctx.fill();
}
// 足もとを原点にして主人公を描く（姉妹作と同じ姿）
function drawChar(ch, s) {
  ctx.fillStyle = ch.bow ? '#f6c531' : '#3a2f6b'; ctx.fillRect(-4 + s, -3, 3, 3); ctx.fillRect(1 - s, -3, 3, 3);
  ctx.fillStyle = '#fff3d6'; rr(-4.5, -9, 9, 7, 2);
  ctx.fillStyle = ch.scarf; ctx.fillRect(-4.5, -9, 9, 1.8); ctx.fillRect(-6.5, -9, 3, 1.6);
  if (ch.bow) {
    ctx.fillStyle = '#e8343f'; ctx.beginPath(); ctx.moveTo(-4.5, -6.2); ctx.lineTo(4.5, -6.2); ctx.lineTo(6, -2.2); ctx.lineTo(-6, -2.2); ctx.fill();
    ctx.fillStyle = '#fff'; circ(-3.2, -3.6, 0.6); circ(0, -4.6, 0.6); circ(3.2, -3.6, 0.6);
  }
  drawApple(0, -13.5, 5.8, ch.apple, ch.hi);
  if (ch.bow) {
    ctx.fillStyle = '#e8343f';
    ctx.beginPath(); ctx.moveTo(0, -19.4); ctx.lineTo(-6, -22.6); ctx.lineTo(-6, -16.6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -19.4); ctx.lineTo(6, -22.6); ctx.lineTo(6, -16.6); ctx.fill();
    circ(0, -19.4, 1.5);
    ctx.fillStyle = '#fff'; circ(-4, -19.6, 0.65); circ(4, -19.6, 0.65); circ(-2.3, -18.6, 0.45); circ(2.3, -20.4, 0.45);
  }
  ctx.fillStyle = '#1d2a1d'; ctx.fillRect(0.6, -15, 1.4, 2.6); ctx.fillRect(3.4, -15, 1.4, 2.6);
}
// 別の小さなキャンバスに描く
function picture(w, h, cls, draw) {
  const c = document.createElement('canvas'), k = 3; c.width = w * k; c.height = h * k; if (cls) c.className = cls;
  const keep = ctx; ctx = c.getContext('2d'); ctx.scale(k, k); draw(); ctx = keep;
  return c;
}
const charPic = ch => picture(60, 60, '', () => { ctx.translate(30, 57); ctx.scale(2.4, 2.4); drawChar(ch, 0); });

// 乗り物の絵。横120×縦80の枠に描く。電球は12個＝面の数。lit は点いている電球の番号の集まり
function bulbSpots(a, t) {
  const o = [];
  if (a === 0) for (let i = 0; i < 12; i++) o.push([15 + i * 90 / 11, 31 + Math.sin(i / 11 * Math.PI) * 6]);
  else if (a === 1) for (let i = 0; i < 12; i++) { const u = i / 12 * TAU; o.push([60 + Math.cos(u) * 50, 53 + Math.sin(u) * 17]); }
  else if (a === 2) for (let i = 0; i < 12; i++) o.push([16 + i * 8, 36 + (i % 2) * 3]);
  else if (a === 3) for (let i = 0; i < 12; i++) { const x = 6 + i * 9.8; o.push([x, railY(x) - 3]); }
  else if (a === 4) for (let i = 0; i < 12; i++) { const u = (i % 6 + 0.5) / 6; o.push([(i < 6 ? 6 : 60) + u * 54, 22 + Math.sin(u * Math.PI) * 11]); }
  else o.push([20, 22], [34, 11], [47, 25], [60, 12], [74, 24], [87, 11], [101, 21], [27, 36], [41, 39], [79, 39], [93, 36], [60, 32]);
  return o;
}
const railY = x => 42 - 20 * Math.cos(x / 120 * TAU * 1.5) * (1 - x / 240);
function drawRide(a, lit, t, ground = true) {
  const full = lit.size >= 12, dark = full ? '#4a46b0' : '#2f3080', mid = full ? '#6a62d8' : '#3d3f98';
  if (ground) { ctx.fillStyle = full ? '#2a2670' : '#1d2058'; ctx.fillRect(0, 72, 120, 8); }
  ctx.fillStyle = dark; ctx.strokeStyle = dark; ctx.lineWidth = 3;
  const kidCol = k => full ? CHARS[k].path : ['#4d6b52', '#7a4a55', '#75607a'][k];
  if (a === 0) {                                  // メリーゴーランド
    ctx.fillStyle = mid; ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(60, 6); ctx.lineTo(110, 30); ctx.quadraticCurveTo(60, 44, 10, 30); ctx.fill();
    ctx.fillStyle = dark; rr(12, 66, 96, 7, 3); ctx.fillRect(55, 34, 10, 34);
    [28, 60, 92].forEach((x, k) => {
      const y = 53 + Math.sin(t * 1.5 + k * 2) * 3; ctx.strokeStyle = mid; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x, 67); ctx.stroke();
      ctx.fillStyle = full ? '#fff3d6' : '#8a8bb8'; ctx.beginPath(); ctx.ellipse(x, y, 9, 4.5, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + 9, y - 5, 3, 5, 0.6, 0, TAU); ctx.fill();
      ctx.fillRect(x - 7, y + 2, 2, 7); ctx.fillRect(x + 5, y + 2, 2, 7); drawApple(x, y - 7, 4.5, kidCol(k), full ? '#fff' : '#9a9ab8');
    });
  } else if (a === 1) {                           // ゴーカート
    ctx.beginPath(); ctx.ellipse(60, 53, 56, 21, 0, 0, TAU); ctx.fill(); ctx.fillStyle = full ? '#3c8a4c' : '#27563f'; ctx.beginPath(); ctx.ellipse(60, 53, 32, 9, 0, 0, TAU); ctx.fill();
    [0, 2.1, 4.2].forEach((u, k) => { const x = 60 + Math.cos(u + t * 0.3) * 44, y = 52 + Math.sin(u + t * 0.3) * 14; ctx.fillStyle = kidCol(k); rr(x - 7, y - 3, 14, 6, 2); ctx.fillStyle = '#12183f'; circ(x - 4, y + 3, 2.2); circ(x + 4, y + 3, 2.2); });
    ctx.fillStyle = mid; ctx.fillRect(56, 14, 2.5, 34); ctx.beginPath(); ctx.moveTo(58, 14); ctx.lineTo(76, 20); ctx.lineTo(58, 26); ctx.fill();
  } else if (a === 2) {                           // りんご飴の屋台
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? mid : (full ? '#e8566a' : '#6b3a5c'); ctx.beginPath(); ctx.moveTo(24 + i * 9, 14); ctx.lineTo(33 + i * 9, 14); ctx.lineTo(12 + (i + 1) * 12, 34); ctx.lineTo(12 + i * 12, 34); ctx.fill(); }
    ctx.fillStyle = dark; ctx.fillRect(16, 34, 4, 38); ctx.fillRect(100, 34, 4, 38); ctx.fillRect(14, 58, 92, 14);
    [32, 60, 88].forEach((x, k) => { ctx.fillStyle = '#c9a36a'; ctx.fillRect(x - 0.8, 50, 1.6, 9); drawApple(x, 49, 5.5, kidCol(k), full ? '#fff' : '#9a9ab8'); });
  } else if (a === 3) {                           // ジェットコースター
    ctx.lineWidth = 1.2; for (let x = 4; x <= 116; x += 8) { ctx.beginPath(); ctx.moveTo(x, railY(x)); ctx.lineTo(x, 72); ctx.stroke(); }
    ctx.strokeStyle = mid; ctx.lineWidth = 3.5; ctx.beginPath(); for (let x = 0; x <= 120; x += 3) ctx.lineTo(x, railY(x)); ctx.stroke();
    [0, 1, 2].forEach(k => { const x = 46 + k * 11; ctx.fillStyle = kidCol(2 - k); rr(x - 5, railY(x) - 13, 10, 7, 2); });
  } else if (a === 4) {                           // パレード通り
    ctx.fillStyle = mid; [5, 60, 115].forEach(x => ctx.fillRect(x - 1.5, 20, 3, 52));
    ctx.strokeStyle = mid; ctx.lineWidth = 1.2; [6, 60].forEach(x => { ctx.beginPath(); for (let u = 0; u <= 1.01; u += 0.1) ctx.lineTo(x + u * 54, 21 + Math.sin(u * Math.PI) * 11); ctx.stroke(); });
    [26, 60, 94].forEach((x, k) => { ctx.fillStyle = dark; rr(x - 13, 60, 26, 9, 3); ctx.fillStyle = '#12183f'; circ(x - 7, 70, 3); circ(x + 7, 70, 3); ctx.globalAlpha = full ? 1 : 0.5; ctx.save(); ctx.translate(x, 60); ctx.scale(0.95, 0.95); drawChar(CHARS[k], 0); ctx.restore(); ctx.globalAlpha = 1; });
  } else {                                        // 花火の丘
    ctx.beginPath(); ctx.ellipse(60, 82, 74, 26, 0, 0, TAU); ctx.fill();
    [44, 60, 76].forEach((x, k) => { ctx.globalAlpha = full ? 1 : 0.5; ctx.save(); ctx.translate(x, 60); ctx.scale(0.8, 0.8); drawChar(CHARS[k], 0); ctx.restore(); ctx.globalAlpha = 1; });
    bulbSpots(5, t).forEach(([x, y], i) => { if (!lit.has(i)) return; ctx.strokeStyle = COLORS[i % 4]; ctx.lineWidth = 0.9; for (let k = 0; k < 8; k++) { const u = k / 8 * TAU; ctx.beginPath(); ctx.moveTo(x + Math.cos(u) * 3.5, y + Math.sin(u) * 3.5); ctx.lineTo(x + Math.cos(u) * 7.5, y + Math.sin(u) * 7.5); ctx.stroke(); } });
  }
  bulbSpots(a, t).forEach(([x, y], i) => {
    if (lit.has(i)) {
      const c = COLORS[i % 4];
      ctx.globalAlpha = 0.28 + 0.1 * Math.sin(t * 3 + i); ctx.fillStyle = c; circ(x, y, 5); ctx.globalAlpha = 1; circ(x, y, 2.5);
      ctx.fillStyle = '#fff'; circ(x - 0.7, y - 0.7, 1);
    } else { ctx.fillStyle = '#6a6fa8'; circ(x, y, 1.6); }
  });
}
const litSet = a => new Set(STAGES[a].map((_, i) => i).filter(i => me && me.st[key(a, i)]));

// ---------- 背景 ----------
let W = 0, H = 0, clock = 0, headTop = 0;   // headTop=題名の上の端
const calm = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
const stars = Array.from({ length: 70 }, (_, i) => ({ x: Math.abs(Math.sin(i * 127.1 + 3) * 43758.5) % 1, y: Math.abs(Math.sin(i * 311.7 + 1) * 24634.6) % 1 * 0.8, r: 0.7 + (i % 3) * 0.5, p: i * 1.7, s: 0.8 + (i % 5) * 0.4 }));
function drawBG() {
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#0b1026'); gr.addColorStop(0.65, '#1f1b57'); gr.addColorStop(1, '#4a2a72');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  for (const s of stars) { ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin((calm ? 0 : clock) * s.s + s.p)); circ(s.x * W, s.y * H, s.r); }
  ctx.globalAlpha = 1;
  if (screen !== 'title') return;
  ctx.fillStyle = '#fff6c9'; circ(W * 0.84, H * 0.1, 17);
  const y = Math.max(H * 0.04, 14), s = Math.min(W / 132, (headTop - y - 6) / 72), all = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  if (s < 0.6) return;   // 横向きなどで場所がない時は描かない
  ctx.fillStyle = '#1c1a55'; ctx.beginPath(); ctx.ellipse(W / 2, y + 72 * s + H, W * 1.3, H, 0, 0, TAU); ctx.fill();   // 丘
  ctx.save(); ctx.translate(W / 2 - 60 * s, y); ctx.scale(s, s); drawRide(0, all, calm ? 0 : clock, false); ctx.restore();
}

// ---------- 遊ぶところ ----------
let A = 0, I = 0, st = null, g = null;   // エリア・面・面のデータ・遊んでいる状態
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
function openStage(a, i) {
  A = a; I = i; st = STAGES[a][i];
  const k = key(a, i), ses = me.ses[k] || { ms: 0, hint: false };
  const arrow = {}, apple = {}, goal = {}, fence = new Set();
  st.a.forEach(([c, d]) => { arrow[c] = d; });
  st.o.forEach(([c, w]) => { apple[c] = w; });
  st.g.forEach((c, w) => { goal[c] = w; });
  st.f.forEach(([p, q]) => { fence.add(p + '-' + q); fence.add(q + '-' + p); });
  g = { paths: st.s.map(c => [c]), own: new Map(st.s.map((c, w) => [c, w])), k: 0, hist: [], arrow, apple, goal, fence, total: st.cells.split('.').length - 1, ms: ses.ms, hint: ses.hint, tip: null,
    done: false, armed: false, pid: null, px: 0, py: 0, glow: new Map(), shake: 0, lastTick: performance.now(), parts: [], nextOK: 0, shown: '' };
  me.last = [a, i]; persist();
  $('pname').textContent = AREAS[a].name + ' ' + (i + 1);
  $('info').replaceChildren(AREAS[a].tip, el('br'), el('b', '★★★'), ' ヒントなしで ' + mmss(st.t * 1000) + ' 以内');
  $('kids').replaceChildren(...CHARS.map((c, w) => { const d = el('div', null, 'kid'); d.style.borderColor = c.path; d.append(picture(30, 30, '', () => { ctx.translate(15, 28.5); ctx.scale(1.2, 1.2); drawChar(c, 0); }), el('span', '')); return d; }));
  show('play'); toast('');
}
function saveSession() {
  if (!g || g.done || !me) return;
  me.ses[key(A, I)] = { ms: Math.round(g.ms), hint: g.hint }; persist();
}
const head = k => g.paths[k][g.paths[k].length - 1];
const home = k => head(k) === st.g[k];               // 自分のちょうちんに着いた
const isCell = c => c >= 0 && st.cells[c] === '.';
function dirTo(a, b) {
  const w = st.w, dx = b % w - a % w, dy = Math.floor(b / w) - Math.floor(a / w);
  for (let d = 0; d < 4; d++) if (DX[d] === dx && DY[d] === dy) return d;
  return -1;
}
// k の子が、今いるマスから隣の b へ進めるか。進めない時は理由を返す（'' なら進める）
function why(k, b, from = head(k), len = g.paths[k].length) {
  const d = dirTo(from, b), n = st.n[k];
  if (d < 0 || !isCell(b) || from === st.g[k]) return 'far';
  if (g.own.has(b)) return g.own.get(b) === k ? 'mine' : 'used';
  if (g.fence.has(from + '-' + b)) return 'fence';
  if (g.arrow[from] !== undefined && g.arrow[from] !== d) return 'arrow';
  if (g.goal[b] !== undefined && g.goal[b] !== k) return 'goal';
  if (g.apple[b] !== undefined && g.apple[b] !== k) return 'apple';
  if (n && b === st.g[k] && len + 1 < n) return 'short';
  if (n && b !== st.g[k] && len + 1 >= n) return 'long';
  return '';
}
const SAY = {
  used: () => 'ほかの子の道は通れません', fence: () => '柵は通れません', arrow: () => '矢印の向きにしか出られません',
  goal: (k, b) => CHARS[g.goal[b]].name + 'のちょうちんです', apple: (k, b) => CHARS[g.apple[b]].name + 'だけが通れるりんごです',
  short: k => CHARS[k].name + 'は、あと ' + (st.n[k] - g.paths[k].length - 1) + ' マス塗ってから', long: k => CHARS[k].name + 'は、ちょうど ' + st.n[k] + ' マスです',
};
function refuse(r, k, b) {
  if (!SAY[r]) return;
  const now = performance.now(); if (now < g.nextOK) return; g.nextOK = now + 700;
  g.shake = 1; sfx.bump(); toast(SAY[r](k, b));
}
// 1手ごとの控え（「もどす」で1つずつさかのぼる）
const snap = () => JSON.stringify(g.paths);
function remember() { g.hist.push(snap()); if (g.hist.length > 500) g.hist.shift(); }
function restore(s) { g.paths = JSON.parse(s); g.own = new Map(); g.paths.forEach((p, k) => p.forEach(c => g.own.set(c, k))); }
function advance(k, b) {
  remember(); g.paths[k].push(b); g.own.set(b, k); g.glow.set(b, clock);
  if (home(k)) {
    if ([0, 1, 2].every(home)) {
      if (g.own.size === g.total) { win(); return; }
      toast('まだ暗いマスが ' + (g.total - g.own.size) + ' つあります');
    }
    sfx.num();
  } else sfx.step(g.own.size);
}
function cut(k, n) { g.paths[k].splice(n).forEach(c => g.own.delete(c)); }
function stepBack(k) {
  const before = snap(); cut(k, g.paths[k].length - 1);
  if (g.hist[g.hist.length - 1] === snap()) g.hist.pop(); else g.hist.push(before);
  sfx.back(); toast('');
}
function jumpBack(k, n) {   // 途中まで一気に戻す（「もどす」で取り消せる）
  if (g.paths[k].length <= n) return;
  remember(); cut(k, n); sfx.back(); toast('');
}
function undo() { if (g && !g.done && g.hist.length) { restore(g.hist.pop()); sfx.back(); toast(''); } }
// k の子を c へ進める。まっすぐ先なら、間のマスもまとめて進む。進めたら true
function goTo(k, c, reach, quiet) {
  const h = head(k), w = st.w, dx = c % w - h % w, dy = Math.floor(c / w) - Math.floor(h / w);
  if ((dx && dy) || (!dx && !dy)) return false;
  const n = Math.abs(dx + dy); if (n > reach) return false;
  const u = Math.sign(dx) + Math.sign(dy) * w, len = g.paths[k].length;
  for (let i = 1; i <= n; i++) { const r = why(k, h + u * i, h + u * (i - 1), len + i - 1); if (r) { if (n === 1 && !quiet) refuse(r, k, c); return false; } }
  for (let i = 1; i <= n && !g.done; i++) advance(k, h + u * i);
  return true;
}

const board = $('board');
let bx = 0, by = 0, cs = 40;   // 盤面の左上とマスの大きさ
function resize() {
  W = innerWidth; H = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 3), w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (screen === 'title') { const t = $('title').querySelector('h1 small'); if (t) headTop = t.getBoundingClientRect().top; }
  if (screen === 'play' && st) {
    const r = board.getBoundingClientRect();
    cs = Math.max(20, Math.min((r.width - 20) / st.w, (r.height - 20) / st.h, 78));
    bx = r.left + (r.width - cs * st.w) / 2; by = r.top + (r.height - cs * st.h) / 2;
  }
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));

function cellAt(x, y, margin) {
  const fx = (x - bx) / cs, fy = (y - by) / cs, cx = Math.floor(fx), cy = Math.floor(fy);
  if (cx < 0 || cy < 0 || cx >= st.w || cy >= st.h) return -1;
  if (Math.abs(fx - cx - 0.5) > 0.5 - margin || Math.abs(fy - cy - 0.5) > 0.5 - margin) return -1;   // かどをかすめただけでは入らない
  const c = cy * st.w + cx; return isCell(c) ? c : -1;
}
function dragCell(c) {
  if (c < 0 || g.done || !g.armed) return;
  const p = g.paths[g.k];
  if (c === head(g.k)) return;
  if (p.length > 1 && c === p[p.length - 2]) { stepBack(g.k); return; }
  if (g.own.get(c) === g.k) return;
  goTo(g.k, c, 2);
}
board.addEventListener('pointerdown', e => {
  if (!g || g.done || g.pid !== null || modalKind) return;
  e.preventDefault(); initAudio();
  g.pid = e.pointerId; g.px = e.clientX; g.py = e.clientY; g.armed = false;
  try { board.setPointerCapture(e.pointerId); } catch (err) { /* 取れなくても動く */ }
  const c = cellAt(e.clientX, e.clientY, 0); if (c < 0) return;
  if (g.own.has(c)) { g.k = g.own.get(c); g.armed = true; jumpBack(g.k, g.paths[g.k].indexOf(c) + 1); return; }   // だれかの道の上＝その子を動かす
  const order = g.goal[c] !== undefined ? [g.goal[c]] : [g.k, ...[0, 1, 2].filter(k => k !== g.k)];
  for (const k of order) if (goTo(k, c, k === g.k ? 99 : 1, true)) { g.k = k; g.armed = true; return; }
  const near = order.find(k => dirTo(head(k), c) >= 0);
  if (near !== undefined) refuse(why(near, c), near, c); else toast('りんごの子からなぞってください');
});
board.addEventListener('pointermove', e => {
  if (!g || g.pid !== e.pointerId || g.done) return;
  const dx = e.clientX - g.px, dy = e.clientY - g.py, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (cs * 0.15)));
  for (let k = 1; k <= n && !g.done; k++) dragCell(cellAt(g.px + dx * k / n, g.py + dy * k / n, 0.12));   // 速くなぞっても飛ばさない
  g.px = e.clientX; g.py = e.clientY;
});
const lift = e => { if (g && g.pid === e.pointerId) { g.pid = null; g.armed = false; } };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) board.addEventListener(t, lift);
// iPhone で長押しの虫めがねや拡大が出ないようにする
board.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

let toastT = 0;
function toast(s) { const t = $('toast'); clearTimeout(toastT); if (!s) { t.classList.remove('on'); return; } t.textContent = s; t.classList.add('on'); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

$('undo').addEventListener('click', () => { initAudio(); undo(); });
$('reset').addEventListener('click', () => {
  initAudio(); if (!g || g.done || g.own.size === 3) return;
  remember(); [0, 1, 2].forEach(k => cut(k, 1)); sfx.back(); toast('最初に戻しました。「もどす」で取り消せます');
});
$('pback').addEventListener('click', () => { initAudio(); saveSession(); showMap(); });
$('hint').addEventListener('click', () => {
  initAudio(); if (!g || g.done) return;
  if (g.hint) { giveHint(); return; }
  openModal('hint', el('h2', 'ヒントを見ますか？'), el('p', '続きの道が少し光ります。使うと、この面の星は1つになります。'),
    row(btn('やめる', 'sub', closeModal), btn('見る', 'main', () => { closeModal(); g.hint = true; saveSession(); giveHint(); })));
});
function giveHint() {
  const good = [0, 1, 2].map(k => { let i = 0; while (i < g.paths[k].length && g.paths[k][i] === st.sol[k][i]) i++; return i; });
  const wrong = [0, 1, 2].filter(k => good[k] < g.paths[k].length);
  if (wrong.length) { remember(); wrong.forEach(k => cut(k, good[k])); }
  const left = k => st.sol[k].length - g.paths[k].length;
  if (g.tip && !left(g.tip.k)) g.tip = null;
  const k = g.tip ? g.tip.k : left(g.k) ? g.k : [0, 1, 2].find(left);
  const from = Math.max(g.paths[k].length, g.tip && g.tip.to > g.paths[k].length + 1 ? g.tip.to : 0);
  g.tip = { k, to: Math.min(st.sol[k].length, from + Math.max(3, Math.round(g.total / 12))) };
  sfx.hint(); toast(wrong.length ? '間違えた所まで戻して、続きを光らせました' : CHARS[k].name + 'の道が光りました');
}

function win() {
  g.done = true; g.pid = null; saveTick(); sfx.win();
  const ms = Math.round(g.ms), k = key(A, I), s = g.hint ? 1 : Math.floor(ms / 1000) <= st.t ? 3 : 2, old = me.st[k], before = cleared(A);
  const better = !old || s > old.s || (s === old.s && ms < old.t);
  if (better) me.st[k] = { s, t: ms };   // 星が多い方、同じなら速い方を残す
  delete me.ses[k]; persist();
  submit();
  for (let i = 0; i < 5; i++) firework(W * (0.15 + 0.7 * Math.random()), H * (0.15 + 0.35 * Math.random()), i * 0.16);
  const mine = g;
  setTimeout(() => { if (g === mine && screen === 'play') showClear(s, ms, old, better, before); }, 1150);
}
function firework(x, y, delay) {
  const col = COLORS[Math.floor(Math.random() * 4)];
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, v = 70 + (i % 2) * 45; g.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: -delay, col }); }
}
function nextStage() {
  for (let i = I + 1; i < STAGES[A].length; i++) if (!me.st[key(A, i)]) return [A, i];
  if (I + 1 < STAGES[A].length) return [A, I + 1];
  return A + 1 < STAGES.length && isOpen(A + 1) ? [A + 1, 0] : null;
}
function showClear(s, ms, old, better, before) {
  const box = [el('h2', '点灯！')], sr = el('div', null, 'stars');
  sr.setAttribute('aria-label', '星' + s + 'つ');
  for (let i = 0; i < 3; i++) sr.append(el(i < s ? 'b' : 'span', '★'));
  box.push(sr, el('p', mmss(ms) + '（★★★の目標 ' + mmss(st.t * 1000) + '）' + (old && better ? '　自己ベスト！' : '')));
  if (s === 1) box.push(el('p', 'もう一度、ヒントなしで解くと星が増えます。'));
  box.push(picture(120, 80, 'pic', () => drawRide(A, litSet(A), 0)));
  const now = cleared(A);
  if (now === 12 && before < 12) box.push(el('p', '全部の明かりがともりました！', 'gold'));
  else if (now === OPEN_AT && before < OPEN_AT && A + 1 < AREAS.length) box.push(el('p', '次のエリア「' + AREAS[A + 1].name + '」が開きました！', 'gold'));
  const nx = nextStage(), b = [btn('地図', 'sub', showMap), btn('もう一度', 'sub', () => openStage(A, I))];
  if (nx) b.push(btn('つぎの面', 'main', () => openStage(...nx)));
  box.push(row(...b));
  openModal('clear', ...box);
}

function saveTick() { const n = performance.now(); if (g) { if (!g.done && !document.hidden) g.ms += Math.min(1000, n - g.lastTick); g.lastTick = n; } }

// 3人の見分けの印（色だけに頼らない）：もとーきぃ●　りょーちゃん◆　みにぃ♥
function mark(k, x, y, r, col) {
  ctx.fillStyle = col;
  if (k === 0) circ(x, y, r);
  else if (k === 1) { ctx.beginPath(); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.15, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r * 1.15, y); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(x, y + r * 1.15); ctx.bezierCurveTo(x - r * 2, y - r * 0.2, x - r * 0.9, y - r * 1.6, x, y - r * 0.5); ctx.bezierCurveTo(x + r * 0.9, y - r * 1.6, x + r * 2, y - r * 0.2, x, y + r * 1.15); ctx.fill(); }
}
function drawLantern(k, r, on, n) {   // まん中を原点にしたちょうちん
  if (on) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff6c9'; circ(0, 0, r * 1.35); ctx.globalAlpha = 1; }
  ctx.fillStyle = '#3a2412'; rr(-r * 0.45, -r * 1.02, r * 0.9, r * 0.24, r * 0.06); rr(-r * 0.45, r * 0.78, r * 0.9, r * 0.24, r * 0.06);
  ctx.fillStyle = CHARS[k].path; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92, r * 0.84, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = CHARS[k].dark; ctx.lineWidth = r * 0.07; for (const y of [-0.45, 0.45]) { ctx.beginPath(); ctx.ellipse(0, r * y, r * 0.76, r * 0.12, 0, 0, TAU); ctx.stroke(); }
  if (n) text(String(n), 0, r * 0.04, r * 0.95, '#1a1030'); else mark(k, 0, 0, r * 0.34, CHARS[k].dark);
}
function drawBoard() {
  const s = cs, pad = s * 0.05, X = c => bx + (c % st.w + 0.5) * s, Y = c => by + (Math.floor(c / st.w) + 0.5) * s;
  const info = g.paths.map((p, k) => (home(k) ? '✓' : '') + p.length + (st.n[k] ? '/' + st.n[k] : ''));
  if (info.join() !== g.shown) { g.shown = info.join(); $('kids').childNodes.forEach((d, k) => { d.lastChild.textContent = info[k]; }); }
  ctx.save();
  if (g.shake > 0) ctx.translate(Math.sin(g.shake * 25) * 4 * g.shake, 0);
  // マス
  for (let c = 0; c < st.cells.length; c++) {
    if (st.cells[c] !== '.') continue;
    const x = X(c) - s / 2 + pad, y = Y(c) - s / 2 + pad, z = s - pad * 2, k = g.own.get(c);
    ctx.fillStyle = '#2c3380'; rr(x, y, z, z, s * 0.18);
    if (k !== undefined) {
      const t = Math.min(1, (clock - (g.glow.has(c) ? g.glow.get(c) : -9)) / 0.22), q = z * (0.6 + 0.4 * t);
      ctx.globalAlpha = 0.25 + 0.6 * t; ctx.fillStyle = CHARS[k].path; rr(X(c) - q / 2, Y(c) - q / 2, q, q, s * 0.18 * q / z); ctx.globalAlpha = 1;
    } else if (g.arrow[c] === undefined && g.goal[c] === undefined && g.apple[c] === undefined) { ctx.fillStyle = '#5560b8'; circ(X(c), Y(c), s * 0.075); }
  }
  // ヒント
  if (g.tip) {
    const { k, to } = g.tip, p = st.sol[k];
    if (!g.paths[k].some((c, i) => c !== p[i])) for (let i = g.paths[k].length; i < to; i++) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 5 - (i - g.paths[k].length) * 0.7); ctx.strokeStyle = CHARS[k].path;
      ctx.lineWidth = s * 0.07; rrPath(X(p[i]) - s * 0.4, Y(p[i]) - s * 0.4, s * 0.8, s * 0.8, s * 0.15); ctx.stroke();
      ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(X(p[i - 1]), Y(p[i - 1])); ctx.lineTo(X(p[i]), Y(p[i])); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // なぞった線（電飾のコード）
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  g.paths.forEach((p, k) => {
    for (const [col, w] of [['rgba(10,14,50,.55)', 0.2], ['#fff6c9', 0.11]]) {
      ctx.strokeStyle = col; ctx.lineWidth = s * w; ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[0])); for (let i = 1; i < p.length; i++) ctx.lineTo(X(p[i]), Y(p[i])); ctx.stroke();
    }
    p.forEach((c, i) => {
      if (g.goal[c] !== undefined || g.apple[c] !== undefined || g.arrow[c] !== undefined) return;
      if (g.done) { ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(clock * 9 - i * 0.6)); ctx.fillStyle = '#fff6c9'; circ(X(c), Y(c), s * 0.28); ctx.globalAlpha = 1; }
      mark(k, X(c), Y(c), s * 0.11, CHARS[k].dark);
    });
  });
  // 仕掛け
  for (const [c, d] of st.a) {
    ctx.save(); ctx.translate(X(c), Y(c)); ctx.rotate((d - 1) * Math.PI / 2);
    ctx.fillStyle = '#0d5c86'; rr(-s * 0.32, -s * 0.24, s * 0.64, s * 0.48, s * 0.12);
    ctx.fillStyle = '#8fe9ff'; ctx.beginPath(); ctx.moveTo(-s * 0.24, -s * 0.07); ctx.lineTo(s * 0.02, -s * 0.07); ctx.lineTo(s * 0.02, -s * 0.18); ctx.lineTo(s * 0.26, 0); ctx.lineTo(s * 0.02, s * 0.18); ctx.lineTo(s * 0.02, s * 0.07); ctx.lineTo(-s * 0.24, s * 0.07); ctx.fill();
    ctx.restore();
  }
  for (const [c, k] of st.o) { ctx.fillStyle = '#12183f'; circ(X(c), Y(c), s * 0.38); drawApple(X(c), Y(c) + s * 0.06, s * 0.26, CHARS[k].path, '#fff'); mark(k, X(c), Y(c) + s * 0.08, s * 0.1, CHARS[k].dark); }
  st.g.forEach((c, k) => { ctx.save(); ctx.translate(X(c), Y(c)); drawLantern(k, s * 0.38, home(k), st.n[k]); ctx.restore(); });
  // 柵
  for (const [p, q] of st.f) {
    ctx.save(); ctx.translate((X(p) + X(q)) / 2, (Y(p) + Y(q)) / 2); if (q !== p + 1) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#12183f'; rr(-s * 0.1, -s * 0.5, s * 0.2, s, s * 0.08);
    ctx.fillStyle = '#ff9d3c'; rr(-s * 0.06, -s * 0.47, s * 0.12, s * 0.94, s * 0.05);
    ctx.fillStyle = '#fff0d0'; for (const k of [-0.36, 0, 0.36]) circ(0, s * k, s * 0.045);
    ctx.restore();
  }
  // スタートの印と、線の先にいる3人
  st.s.forEach((c, k) => { ctx.strokeStyle = CHARS[k].path; ctx.lineWidth = s * 0.06; rrPath(X(c) - s * 0.44, Y(c) - s * 0.44, s * 0.88, s * 0.88, s * 0.16); ctx.stroke(); });
  g.paths.forEach((p, k) => {
    const h = head(k), hop = g.done && !calm ? Math.abs(Math.sin(clock * 7 + k)) * s * 0.2 : 0, at = home(k), z = s * (at ? 0.024 : 0.036);
    if (!g.done && !at && k === g.k) { ctx.strokeStyle = '#fff'; ctx.globalAlpha = 0.45 + 0.35 * Math.sin(clock * 5); ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.arc(X(h), Y(h), s * 0.47, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.save(); ctx.translate(X(h) + (at ? s * 0.28 : 0), Y(h) + s * (at ? 0.46 : 0.4) - hop); ctx.scale(z, z); drawChar(CHARS[k], g.pid !== null && k === g.k ? Math.sin(clock * 14) * 1.6 : 0); ctx.restore();
  });
  ctx.restore();
  for (const p of g.parts) { if (p.t < 0 || p.t > 1.1) continue; ctx.globalAlpha = 1 - p.t / 1.1; ctx.fillStyle = p.col; circ(p.x + p.vx * p.t, p.y + p.vy * p.t + 40 * p.t * p.t, 3); }
  ctx.globalAlpha = 1;
}

let lastT = 0, lastDraw = 0, lastSave = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts; clock += dt;
  if (screen !== 'play' && ts - lastDraw < 48) return;   // 遊んでいない時は軽く
  lastDraw = ts;
  if (screen === 'play' && g) {
    if (!g.done) { if (modalKind) g.lastTick = performance.now(); else saveTick(); if (ts - lastSave > 3000) { lastSave = ts; saveSession(); } }
    const c = mmss(g.ms); if ($('pclock').textContent !== c) $('pclock').textContent = c;
    g.shake = Math.max(0, g.shake - dt * 4); for (const p of g.parts) p.t += dt;
  }
  drawBG(); if (screen === 'play' && g) drawBoard();
}

// ---------- 画面 ----------
function showTitle() {
  const t = $('title'), h = el('h1', 'てわけナイト'); h.prepend(el('small', 'あおりんご'));
  const chars = el('div', null, 'chars');
  CHARS.forEach(c => { const b = btn(null, 'ch' + (c.id === charId ? ' on' : ''), () => { charId = c.id; chars.childNodes.forEach((x, i) => x.classList.toggle('on', CHARS[i].id === charId)); }); b.append(charPic(c), el('span', c.name)); chars.append(b); });
  const lab = el('label', 'なまえ', 'namebox'), inp = el('input'); inp.type = 'text'; inp.maxLength = 8; inp.autocomplete = 'off'; inp.placeholder = 'いれてね'; inp.value = name; lab.append(inp);
  const again = el('p'); const note = () => { const n = inp.value.trim().slice(0, 8), p = P(n); again.textContent = p ? n + ' のつづき：' + Object.keys(p.st).length + '面' : '名前ごとに進み具合を分けて残します。'; }; inp.addEventListener('input', () => { inp.classList.remove('need'); note(); }); note();
  const go = () => {
    const n = inp.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 8);
    if (!n) { inp.classList.remove('need'); void inp.offsetWidth; inp.classList.add('need'); inp.focus(); return; }
    name = n; inp.blur(); ensurePlayer(n, charId); me = P(n); if (Object.keys(me.st).length) submit(); showMap();
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) go(); });
  const sister = el('a', null, 'sister'); sister.href = 'https://novtank-pixel.github.io/aoringo-hitofude/';   // 姉妹作への入口
  sister.append(el('b', 'ひとふでナイト'), ' でも遊ぶ ›');
  t.replaceChildren(h, el('p', '3人で手分けして、夜の遊園地に明かりをともそう'), chars, lab, again, row(btn('ランキング', 'sub', showRank), btn('あそぶ', 'main', go), el('span', 'ver.' + VER, 'ver')), sister);
  show('title');
}
function showMap() {
  const tt = totals(), bar = $('mapbar');
  bar.replaceChildren(btn('はじめ', 'sub', showTitle), el('div', name, 'grow'), el('span', '★' + tt.stars, 'gold'), btn(null, 'sub mute', () => {}), btn('順位', 'sub', showRank));
  const box = $('areas'); let target = null;
  box.replaceChildren(...AREAS.map((ar, a) => {
    const open = isOpen(a), d = el('div', null, 'area' + (open ? '' : ' lock')), hd = el('div', null, 'head'), tx = el('div');
    tx.append(el('h2', (a + 1) + '　' + ar.name), el('p', open ? ar.tip : '「' + AREAS[a - 1].name + '」を' + OPEN_AT + '面解くと開きます'));
    if (open) tx.append(el('p', '点灯 ' + cleared(a) + '/12　★' + starsIn(a) + '/36', 'gold'));
    hd.append(picture(120, 80, '', () => drawRide(a, litSet(a), 0)), tx); d.append(hd);
    if (open) {
      const chips = el('div', null, 'chips'), nx = STAGES[a].findIndex((_, i) => !me.st[key(a, i)]);
      STAGES[a].forEach((_, i) => {
        const r = me.st[key(a, i)], b = btn(String(i + 1), 'chip' + (r ? ' done' : '') + (i === nx ? ' next' : ''), () => openStage(a, i)), s = el('i');
        if (r) { s.append(el('b', '★'.repeat(r.s)), '★'.repeat(3 - r.s)); }
        b.setAttribute('aria-label', ar.name + ' ' + (i + 1) + '面' + (r ? ' 星' + r.s : '')); b.append(s); chips.append(b);
      });
      d.append(chips);
    }
    if (a === me.last[0]) target = d;
    return d;
  }));
  show('map');
  if (target) box.scrollTop = Math.max(0, target.offsetTop - box.offsetTop - 8);
}

// ---------- 家族の順位表 ----------
// 点は先にスマホの中に控えてから送る。送れなければ、送れるまで自動で送り直す。
const API = /\.github\.io$/.test(location.hostname) ? GAS_URL : LOCAL ? 'api/scores' : '';
const DEV = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'other';
const above = (a, b) => b.stars - a.stars || b.clears - a.clears || a.time - b.time;   // 星 → 解いた数 → 時間の短さ
let net = API ? 'wait' : 'off', family = null, busy = false, again = false;
const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const listOf = (k, d = []) => { const a = load(k, d); return Array.isArray(a) ? a : d; };
function put(k, rec) { const a = listOf(k).filter(r => r.name !== rec.name || above(r, rec) < 0); if (!a.some(r => r.name === rec.name)) a.push(rec); a.sort(above); store(k, a.slice(0, 30)); }
function submit() {
  const t = totals(); if (!t.clears) return;
  const rec = { name, char: me.char, ...t, dev: DEV, v: VER };
  put(RANK, rec); if (API) { put(UNSENT, rec); sync(); }
}
async function ask(opt) {
  const r = await within(fetch(API + '?t=' + Date.now(), opt), 20000), j = await r.json();
  if (j && Array.isArray(j.scores)) return j.scores.filter(x => x && typeof x.name === 'string');
  if (j && j.why === 'score') return null;   // 受け付けられない点は送り直しても同じなので、控えから外す
  throw new Error('bad answer');
}
async function sync() {
  if (!API) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    for (const rec of listOf(UNSENT)) {
      await ask({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(rec) });
      store(UNSENT, listOf(UNSENT).filter(r => !(r.name === rec.name && above(rec, r) <= 0)));
    }
    family = (await ask()) || []; net = 'on';
  } catch (e) { if (net !== 'on') net = 'retry'; }
  busy = false; if (modalKind === 'rank') showRank(true);
  if (again) { again = false; sync(); }
}
function showRank(keep) {
  if (!keep) sync();
  const list = (net === 'on' && family ? family : listOf(RANK)).slice().sort(above).slice(0, 10);
  const label = net === 'on' ? (listOf(UNSENT).length ? '家族みんなの順位（まだ送れていない記録は、自動で送り直します）' : '家族みんなの順位')
    : net === 'wait' ? 'このスマホの順位（家族の順位を読み込み中）' : net === 'retry' ? 'このスマホの順位（家族の順位につながりません。自動でつなぎ直します）' : 'このスマホだけの順位';
  const rows = list.map((r, i) => {
    const d = el('div', null, 'rrow' + (r.name === name ? ' me' : '')), dot = el('i'); dot.style.background = charOf(r.char).apple;
    d.append(el('b', String(i + 1)), dot, el('span', String(r.name).slice(0, 8)), el('em', '★' + r.stars, 'gold'), el('small', r.clears + '面 ' + longTime(r.time))); return d;
  });
  openModal('rank', el('h2', 'ランキング'), el('p', label), ...(rows.length ? rows : [el('p', 'まだ記録がありません')]),
    el('p', '星の合計で決まります（満点 ' + totalStages * 3 + '）。同じなら解いた面の数、次に合計時間の短さ。'), row(btn('とじる', 'main', closeModal)));
}
async function checkUpdate() {   // 新しい版が置かれていたら、遊んでいない時に自動で読み込み直す（同じ版には1回だけ）
  try {
    const idle = () => !document.hidden && screen !== 'play' && !modalKind && !(document.activeElement && document.activeElement.tagName === 'INPUT');
    if (!idle()) return;
    const r = await within(fetch('ver.txt?t=' + Date.now()), 10000); if (!r.ok) return;
    const v = parseInt(await r.text(), 10);
    if (!(v > VER) || sessionStorage.getItem('tewake_upd') === String(v) || !idle()) return;
    sessionStorage.setItem('tewake_upd', String(v)); location.replace(location.pathname + '?v=' + v);
  } catch (e) { /* 確かめられない時は何もしない */ }
}

document.addEventListener('visibilitychange', () => { saveTick(); if (document.hidden) saveSession(); else { if (g) g.lastTick = performance.now(); sync(); checkUpdate(); } });
addEventListener('pagehide', saveSession);
addEventListener('online', () => sync());
setInterval(() => { if (!document.hidden && (screen !== 'play' || listOf(UNSENT).length)) sync(); }, 20000);
if (!LOCAL) setInterval(checkUpdate, 60000);

showTitle(); sync(); checkUpdate(); requestAnimationFrame(frame);
if (LOCAL) window.__game = { get g() { return g; }, get st() { return st; }, get me() { return me; }, openStage, why, center: c => [bx + (c % st.w + 0.5) * cs, by + (Math.floor(c / st.w) + 0.5) * cs], sync };
})();
