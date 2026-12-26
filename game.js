// あおりんご てわけナイト — 3人で手分けして、夜の遊園地に明かりをともすパズル
(() => {
'use strict';

const VER = 26;          // 版の番号（index.html の ?v= と ver.txt も同じ数にそろえる）
const GAS_URL = 'https://script.google.com/macros/s/AKfycbyGWZPgVbXgS99FsLrFBNIUAAEjuXwLhySjSo-O9SQw9QW5WXpjiG5piVDauiBjV0zwqw/exec';     // 家族の順位表の保存係（Google側）のアドレス
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const $ = id => document.getElementById(id);
const cv = $('cv'), gctx = cv.getContext('2d');
let ctx = gctx;
const TAU = Math.PI * 2, FX = window.AOFX, BGM = window.AOBGM;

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
  { name: '海の底の都', tip: 'あわに入ると、同じ文字のあわから出ます。どの子が使ってもかまいません。' },
  { name: '影の大王の城', tip: '光の橋は、たてに1回、横に1回、まっすぐ渡ります。同じ子でも、別の子どうしでも渡れます。' },
];
const OPEN_AT = 6;      // 前のエリアをこの数だけ解くと次が開く
const OPEN_ALL = { 6: 24, 7: 36 };   // 新しい2つのエリアは、全部でこの数だけ解いても開く
const SKY = ['rose', 'green', 'gold', 'blue', 'violet', 'night', 'sea', 'king'];   // エリアごとの空の色
const COLORS = ['#ff8fb1', '#ffe27a', '#9be15d', '#8fd3ff'];

// ---------- 控え（スマホの中） ----------
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できなくても遊べる */ } };
const SAVE = 'tewake_save_v1', UNSENT = 'tewake_unsent_v1', RANK = 'tewake_rank_v1';
// {cur:名前, mute, players:{ "n:名前": {char, st:{"1-1":{s:星,t:ミリ秒}}, ses:{"1-1":{ms,hint}}, last:[エリア,面]} }}
// iPhone のブラウザは全画面にできないので、ホーム画面に置いてもらう。置き場所ごとに控えが別になるので、進み具合は番地の後ろ（#t=…）に付けて渡す
const HOME = navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches), IPHONE = /iPhone|iPod/.test(navigator.userAgent), TIP = IPHONE && !HOME;
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 8);
// 1人分：エリアは「_」、面は「.」で区切り、星の数のあとに 0.1 秒きざみの時間（36進）を書く
const pack = p => STAGES.map((ar, a) => ar.map((_, i) => { const r = p.st[(a + 1) + '-' + (i + 1)]; return r ? r.s + Math.round(r.t / 100).toString(36) : ''; }).join('.').replace(/\.+$/, '')).join('_');
function unpack(s) {
  const o = {}; String(s || '').split('_').slice(0, STAGES.length).forEach((ar, a) => ar.split('.').slice(0, STAGES[a].length).forEach((v, i) => { if (/^[1-3][0-9a-z]{1,6}$/.test(v)) o[(a + 1) + '-' + (i + 1)] = { s: +v[0], t: parseInt(v.slice(1), 36) * 100 }; }));
  return o;
}
function carry() {
  const cur = 'n:' + save.cur, ks = Object.keys(save.players).sort((a, b) => (b === cur) - (a === cur)), out = []; if (!ks.length) return;
  const url = () => '#t=' + encodeURIComponent(JSON.stringify(out));
  for (const k of ks) { const p = save.players[k]; out.push([k.slice(2), p.char, pack(p), p.last]); if (out.length > 1 && url().length > 6000) { out.pop(); break; } }   // 番地が長くなりすぎない所まで
  try { history.replaceState(null, '', url()); } catch (e) { /* 引き継げなくても開ける */ }
}
let save = load(SAVE, null);
if (!save && HOME) try {
  const m = location.hash.match(/^#t=(.+)$/), list = m ? JSON.parse(decodeURIComponent(m[1])) : [], ps = {}; let cur = '';
  for (const [n, c, s, l] of list.slice(0, 20)) { const nm = clean(n); if (!nm) continue; cur = cur || nm; const at = [0, 1].map(k => Math.floor(Number((l || [])[k])) || 0); ps['n:' + nm] = { char: CHARS.some(x => x.id === c) ? c : 'oomori', st: unpack(s), ses: {}, last: STAGES[at[0]] && STAGES[at[0]][at[1]] ? at : [0, 0] }; }
  if (cur) { save = { cur, mute: false, players: ps }; store(SAVE, save); }
} catch (e) { save = null; /* 渡せなくても、最初から遊べる */ }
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
const SET = 12, setOf = i => Math.floor(i / SET), sets = a => Math.ceil(STAGES[a].length / SET);   // 12面で1組。1組そろうと乗り物が全点灯する
const clearedIn = (a, b) => STAGES[a].slice(b * SET, b * SET + SET).filter((_, i) => me.st[key(a, b * SET + i)]).length;
const cleared = a => STAGES[a].filter((_, i) => me.st[key(a, i)]).length;
const starsIn = a => STAGES[a].reduce((s, _, i) => s + ((me.st[key(a, i)] || {}).s || 0), 0);
const isOpen = a => a === 0 || cleared(a) > 0 || cleared(a - 1) >= OPEN_AT || (OPEN_ALL[a] && Object.keys(me.st).length >= OPEN_ALL[a]);
function totals() {
  let stars = 0, clears = 0, time = 0;
  for (const r of Object.values(me.st)) { stars += r.s; clears++; time += r.t; }
  return { stars, clears, time: Math.round(time / 100) };   // time は 0.1 秒きざみの数
}
const mmss = ms => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

// ---------- 音 ----------
// 音の段階：0＝BGMと効果音 / 1＝効果音だけ / 2＝音なし。はじめの画面のBGMボタンと、地図・遊ぶ画面の♪ボタンで変える
let ac = null;
const TUNES = ['garden', 'walk', 'think', 'walk', 'garden', 'think', 'deep', 'castle'], SOUND = [['♪', 'BGMと効果音'], ['🔔', '効果音だけ'], ['×', '音なし']];   // TUNES=エリアごとの曲
const soundMode = () => save.mute ? 2 : save.bgm === false ? 1 : 0;
function setSound(m) { save.mute = m === 2; save.bgm = m === 0; persist(); initAudio(); muteLabels(); BGM.on(m === 0); }
function initAudio() {
  if (save.mute) { try { if (ac && ac.state === 'running') ac.suspend(); } catch (e) { /* そのまま */ } return; }   // 音なしの時は音の機能ごと休ませる
  openAudio(); BGM.on(soundMode() === 0 && !AOFILM.playing); BGM.start(ac);
}
for (const t of ['pointerup', 'click', 'keydown']) document.addEventListener(t, () => { if (!ac || ac.state !== 'running') initAudio(); });   // スマホは、一度さわるまで音を出せない決まり
function openAudio() {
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
function tone(f, dur, vol, delay = 0, type = 'sine', to = f) {
  if (!ac || save.mute) return;
  try {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* 音が出せなくても遊べる */ }
}
const buzz = p => { if (!save.mute && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* ふるえない機種 */ } };
const UP = [1, 1.122, 1.26, 1.498, 1.682, 2];   // 続けてなぞるほど、音が上がっていく
let lastBoom = 0;
const sfx = {
  step: (n, chain = 1) => hit([1, 1.02, 0.99, 1.03, 0.98][n % 5] * UP[Math.min(5, Math.floor(chain / 4))]),
  bell: () => { [[1, 0.16, 1.5], [2.01, 0.07, 1], [2.99, 0.045, 0.7], [4.2, 0.025, 0.4]].forEach(([m, v, d]) => tone(392 * m, d, v)); hit(0.6, 0.8, 0.1); hit(0.55, 0.8, 0.16); },
  boom: () => { const n = performance.now(); if (n - lastBoom < 90) return; lastBoom = n; tone(105, 0.34, 0.2, 0, 'sine', 42); for (let i = 0; i < 4; i++) hit(2 + Math.random() * 1.2, 0.16, 0.1 + i * 0.05 + Math.random() * 0.03); },
  kira: () => [1568, 1976, 2349, 3136].forEach((f, i) => tone(f, 0.35, 0.035, i * 0.06)),
  back: () => hit(0.78, 0.6),
  bump: () => { hit(0.5, 0.9); hit(0.47, 0.6, 0.06); },
  warp: () => [1, 1.2, 1.45, 1.7].forEach((r, i) => hit(r, 0.8, i * 0.045)),
  num: () => { hit(1.25); hit(1.6, 1.1, 0.09); },
  hint: () => { hit(1.5, 0.8); hit(1.5, 0.8, 0.12); },
  win: () => [[1, 0], [1, 0.12], [1.25, 0.24], [1.5, 0.36], [1.5, 0.42], [2, 0.54]].forEach(([r, d]) => hit(r, 1.1, d)),
};
function muteLabels() { document.querySelectorAll('.mute').forEach(b => { const m = soundMode(); b.textContent = SOUND[m][0]; b.setAttribute('aria-label', '音：' + SOUND[m][1] + '（押すと切り替え）'); });
  document.querySelectorAll('.bgm').forEach(b => { const on = soundMode() === 0; b.textContent = '♪ BGM ' + (on ? 'オン' : 'オフ'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.mute'); if (!b) return;
  setSound((soundMode() + 1) % 3); if (screen === 'play') toast(SOUND[soundMode()][1]);
});

// ---------- 全画面（Galaxy など。iPhone のブラウザにはこの機能がないので、ボタンも出さない） ----------
const INAPP = matchMedia('(display-mode:standalone)').matches || matchMedia('(display-mode:fullscreen)').matches;        // アプリとして開いている時は、全画面を頼まない（頼むと Chrome が下に白い案内を出す）
const FULL = (() => {
  const root = document.documentElement, req = root.requestFullscreen || root.webkitRequestFullscreen, exit = document.exitFullscreen || document.webkitExitFullscreen, now = () => document.fullscreenElement || document.webkitFullscreenElement;
  const can = !INAPP && !!req && !IPHONE && document.fullscreenEnabled !== false && matchMedia('(pointer:coarse)').matches, KEY = 'aoringo_full_v1';
  const want = () => can && load(KEY, 1) !== 0;    // 何も選んでいない時は、全画面で遊ぶ
  const enter = () => { if (!want() || now()) return; try { const p = req.call(root, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 断られたら今のまま */ } };
  const label = () => document.querySelectorAll('.full').forEach(b => { b.textContent = '全画面 ' + (want() ? 'オン' : 'オフ'); b.classList.toggle('on', want()); b.setAttribute('aria-pressed', want()); });
  for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => setTimeout(resize, 60));
  return { can, enter, label, toggle() { const on = !want(); store(KEY, on ? 1 : 0); if (on) enter(); else if (now()) try { exit.call(document); } catch (e) { /* そのまま */ } label(); } };
})();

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
// iPhone 用の案内：ホーム画面に置くと、上下のバーが消えてアプリのように開く
function showGuide() {
  carry(); const ol = el('ol'), line = /\bLine\//i.test(navigator.userAgent);
  for (const t of [...(line ? ['LINEの中では追加できません。メニューから、Safariで開き直します。'] : []), 'Safariの共有ボタン（四角に上向きの矢印）を押します。見えない時は「…」の中にあります。', '「ホーム画面に追加」をえらび、「追加」を押します。', 'ホーム画面にできた、3人のりんごの絵から開きます。']) ol.append(el('li', t));
  const pic = el('img', null, 'ico'); pic.src = 'icon.png?v=' + VER; pic.alt = '';
  openModal('guide', el('h2', 'アプリのように遊ぶには'), pic, ol, el('p', '名前と進み具合は、そのまま引きつぎます。', 'gold'), row(btn('とじる', 'main', closeModal)));
}
let screen = '';
function show(id) { AOTALK.stop(); AOFILM.stop(); partyOff(); if (id !== 'play') FX.clear(); screen = id; if (id !== 'title') showOff(); BGM.set(id === 'play' ? TUNES[A] : 'trio'); BGM.drums(0); for (const s of ['title', 'map', 'play']) $(s).classList.toggle('on', s === id); closeModal(); resize(); muteLabels(); }

// ---------- 絵 ----------
const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
function rrPath(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const rr = (x, y, w, h, r) => { rrPath(x, y, w, h, r); ctx.fill(); };
function text(s, x, y, size, col) {
  ctx.font = `800 ${size}px "Kaisei Decol","Hiragino Mincho ProN","Noto Serif JP",serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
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
  else if (a >= 6) return FX.spots(NEWRIDE[a], t);
  else o.push([20, 22], [34, 11], [47, 25], [60, 12], [74, 24], [87, 11], [101, 21], [27, 36], [41, 39], [79, 39], [93, 36], [60, 32]);
  return o;
}
const railY = x => 42 - 20 * Math.cos(x / 120 * TAU * 1.5) * (1 - x / 240);
const NEWRIDE = { 6: 'sea', 7: 'king' };
function drawRide(a, lit, t, ground = true) {
  if (a >= 6) { FX.scene(NEWRIDE[a], ctx, lit.size, t, ground); bulbs(a, lit, t); return; }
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
  bulbs(a, lit, t);
}
function bulbs(a, lit, t) {
  bulbSpots(a, t).forEach(([x, y], i) => {
    if (lit.has(i)) {
      const c = COLORS[i % 4];
      ctx.globalAlpha = 0.28 + 0.1 * Math.sin(t * 3 + i); ctx.fillStyle = c; circ(x, y, 5); ctx.globalAlpha = 1; circ(x, y, 2.5);
      ctx.fillStyle = '#fff'; circ(x - 0.7, y - 0.7, 1);
    } else { ctx.fillStyle = '#6a6fa8'; circ(x, y, 1.6); }
  });
}
const litSet = (a, b) => new Set(Array.from({ length: SET }, (_, i) => i).filter(i => me && me.st[key(a, b * SET + i)]));   // 組 b の、点いている電球
// ---------- 旅（tabi.js）：エリアは「駅」。12面そろうと駅スタンプ。てつたびナイトと同じ世界 ----------
const stampsOf = a => Array.from({ length: sets(a) }, (_, b) => !!me && clearedIn(a, b) === SET), stampN = () => AREAS.reduce((n, _, a) => n + stampsOf(a).filter(Boolean).length, 0);
AOTABI.setup({ game: 'tewake', areas: AREAS.map(a => a.name), pic: (a, n) => picture(120, 80, '', () => drawRide(a, new Set(Array.from({ length: n }, (_, i) => i)), 0, false)) });
function showBook() { const t = document.querySelector('#title input'); openModal('tabi', ...AOTABI.book({ name: me ? name : (t && clean(t.value)) || name }), row(btn('とじる', 'main', closeModal))); }
let tabi = null;

// ---------- 背景 ----------
let W = 0, H = 0, clock = 0;
const calm = FX.calm;
const stars = Array.from({ length: 70 }, (_, i) => ({ x: Math.abs(Math.sin(i * 127.1 + 3) * 43758.5) % 1, y: Math.abs(Math.sin(i * 311.7 + 1) * 24634.6) % 1 * 0.8, r: 0.7 + (i % 3) * 0.5, p: i * 1.7, s: 0.8 + (i % 5) * 0.4 }));
function drawBG() {
  FX.sky(ctx, W, H, screen === 'play' ? SKY[A] : 'night');
  ctx.fillStyle = '#fff';
  for (const s of stars) { ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin((calm ? 0 : clock) * s.s + s.p)); circ(s.x * W, s.y * H, s.r); }
  ctx.globalAlpha = 1; FX.drawBack(ctx, W, H);
  if (screen === 'play' && g) {   // 盤の後ろの乗り物：塗るほど明かりがともっていく
    const box = $('tools').getBoundingClientRect(), wide = W > H, base = wide ? H : box.top, k = wide ? Math.min(W * 0.6 / 120, H * 0.8 / 80) : Math.min(W * 1.04 / 120, H * 0.42 / 80), n = g.done ? 12 : Math.floor(g.own.size / g.total * 12), hop = g.done && !calm ? Math.abs(Math.sin(clock * 6)) * 5 : 0;
    ctx.save(); ctx.globalAlpha = 1; ctx.translate((wide ? W * 0.42 : W / 2) - 60 * k, base - 72 * k - hop); ctx.scale(k, k); drawRide(A, new Set(Array.from({ length: n }, (_, i) => i)), calm ? 0 : clock, false); ctx.restore();
    ctx.globalAlpha = g.done ? 0.1 : 0.42; FX.sky(ctx, W, H, SKY[A]); ctx.globalAlpha = 1;   // 盤より前に出ないように、空の色をうすく重ねる
  }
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
  N = st.w * st.h; br = st.b || []; const mate = {}; (st.c || []).forEach(([p, q], j) => { mate[p] = { to: q, j }; mate[q] = { to: p, j }; });
  g = { mate, born: clock, chain: 0, lastAdv: -9, wait: false, paths: st.s.map(c => [c]), own: new Map(st.s.map((c, w) => [c, w])), k: 0, hist: [], arrow, apple, goal, fence, total: st.sol.flat().length, ms: ses.ms, hint: ses.hint, tip: null,
    done: false, armed: false, pid: null, px: 0, py: 0, glow: new Map(), shake: 0, lastTick: performance.now(), nextOK: 0, shown: '' };
  FX.clear();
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
// 光の橋は「たてに渡る場所」（番号はマスと同じ）と「横に渡る場所」（番号は N+何番目の橋か）の2つに分けて控える
let N = 0, br = [];
const cell = c => c < N ? c : br[c - N];
const placeAt = (c, d) => { const i = br.indexOf(c); return i >= 0 && d % 2 ? N + i : c; };
const placesOf = c => br.includes(c) ? [c, N + br.indexOf(c)] : [c];
const head = k => g.paths[k][g.paths[k].length - 1];
const backLen = k => { const p = g.paths[k], l = p.length; return l > 2 && g.mate[p[l - 1]] && p[l - 2] === g.mate[p[l - 1]].to ? l - 2 : l - 1; };   // 1手戻した時の長さ（あわは2マスまとめて）
const home = k => head(k) === st.g[k];               // 自分のちょうちんに着いた
const isCell = c => c >= 0 && st.cells[c] === '.';
function dirTo(a, b) {
  const w = st.w, dx = b % w - a % w, dy = Math.floor(b / w) - Math.floor(a / w);
  for (let d = 0; d < 4; d++) if (DX[d] === dx && DY[d] === dy) return d;
  return -1;
}
// k の子が、今いるマスから隣の b へ進めるか。進めない時は理由を返す（'' なら進める）
function why(k, b, from = head(k), len = g.paths[k].length) {
  const at = cell(from), d = dirTo(at, b), n = st.n[k];
  if (d < 0 || !isCell(b) || from === st.g[k]) return 'far';
  if (br.includes(at) && (d % 2 === 1) !== (from >= N)) return 'bridge';
  const to = placeAt(b, d);
  if (g.own.has(to)) return g.own.get(to) === k ? 'mine' : 'used';
  if (g.fence.has(at + '-' + b)) return 'fence';
  if (g.arrow[from] !== undefined && g.arrow[from] !== d) return 'arrow';
  if (g.goal[b] !== undefined && g.goal[b] !== k) return 'goal';
  if (g.apple[b] !== undefined && g.apple[b] !== k) return 'apple';
  if (n && b === st.g[k] && len + 1 < n) return 'short';
  if (n && b !== st.g[k] && len + (g.mate[b] ? 2 : 1) >= n) return 'long';
  return '';
}
const SAY = {
  bridge: () => '橋の上では曲がれません。まっすぐ渡ります',
  used: () => 'ほかの子の道は通れません', fence: () => '柵は通れません', arrow: () => '矢印の向きにしか出られません',
  goal: (k, b) => CHARS[g.goal[b]].name + 'のちょうちんです', apple: (k, b) => CHARS[g.apple[b]].name + 'だけが通れるりんごです',
  short: k => CHARS[k].name + 'は、あと ' + (st.n[k] - g.paths[k].length - 1) + ' マス塗ってから', long: k => CHARS[k].name + 'は、ちょうど ' + st.n[k] + ' マスです',
};
function refuse(r, k, b) {
  if (!SAY[r]) return;
  const now = performance.now(); if (now < g.nextOK) return; g.nextOK = now + 700;
  g.shake = 1; g.chain = 0; sfx.bump(); buzz(25); FX.spark(PX(head(k)), PY(head(k)), '#fff', 6, 80); toast(SAY[r](k, b));
}
// 1手ごとの控え（「もどす」で1つずつさかのぼる）
const snap = () => JSON.stringify(g.paths);
function remember() { g.hist.push(snap()); if (g.hist.length > 500) g.hist.shift(); }
function restore(s) { g.paths = JSON.parse(s); g.own = new Map(); g.paths.forEach((p, k) => p.forEach(c => g.own.set(c, k))); }
function advance(k, c) {   // あわに入って飛んだら true
  const from = head(k), b = placeAt(c, dirTo(cell(from), c));
  g.chain = clock - g.lastAdv < 0.9 ? g.chain + 1 : 1; g.lastAdv = clock;
  remember(); g.paths[k].push(b); g.own.set(b, k); g.glow.set(b, clock); trail(from, b, k);
  if (g.mate[b]) {
    const q = g.mate[b].to; g.paths[k].push(q); g.own.set(q, k); g.glow.set(q, clock); g.armed = false; g.wait = true;
    FX.ring(PX(b), PY(b), cs * 1.1, '#bff4ff', 5); FX.ring(PX(q), PY(q), cs * 1.5, '#bff4ff', 5, 0.6); FX.spark(PX(q), PY(q), '#bff4ff', 18, 160); sfx.warp(); buzz(20); cheer(q); return true;
  }
  if (home(k)) {
    if ([0, 1, 2].every(home)) {
      if (g.own.size === g.total) { win(); return; }
      toast('まだ暗いマスが ' + (g.total - g.own.size) + ' つあります');
    }
    sfx.num(); buzz(25); if (onTrack()) FX.word('とうちゃく！', PX(b), PY(b) - cs * 0.8, Math.min(cs * 0.5, 30), CHARS[k].path); FX.ring(PX(b), PY(b), cs * 1.6, CHARS[k].path, 6, 0.6); FX.spark(PX(b), PY(b), CHARS[k].path, 20, 170, 3);
  } else { sfx.step(g.own.size, g.chain); cheer(b); }
}
function cut(k, n) { g.paths[k].splice(n).forEach(c => g.own.delete(c)); }
function stepBack(k) {
  g.chain = 0; const before = snap(); cut(k, backLen(k));
  if (g.hist[g.hist.length - 1] === snap()) g.hist.pop(); else g.hist.push(before);
  sfx.back(); toast('');
}
function jumpBack(k, n) {   // 途中まで一気に戻す（「もどす」で取り消せる）
  const p = g.paths[k]; if (n > 0 && n < p.length && g.mate[p[n - 1]] && p[n] === g.mate[p[n - 1]].to) n++;   // あわの2マスは必ず組で残す
  if (p.length <= n) return;
  remember(); cut(k, n); sfx.back(); toast('');
}
function undo() { if (g && !g.done && g.hist.length) { restore(g.hist.pop()); sfx.back(); toast(''); } }
// k の子を c へ進める。まっすぐ先なら、間のマスもまとめて進む。進めたら true
function goTo(k, c, reach, quiet) {
  const h = cell(head(k)), w = st.w, dx = c % w - h % w, dy = Math.floor(c / w) - Math.floor(h / w);
  if ((dx && dy) || (!dx && !dy)) return false;
  const n = Math.abs(dx + dy); if (n > reach) return false;
  const u = Math.sign(dx) + Math.sign(dy) * w, len = g.paths[k].length;
  for (let i = 1, a = head(k); i <= n; i++) { const t = h + u * i, r = why(k, t, a, len + i - 1); if (r || (g.mate[t] && i < n)) { if (n === 1 && !quiet) refuse(r, k, c); return false; } a = placeAt(t, dx ? 1 : 0); }
  for (let i = 1; i <= n && !g.done; i++) if (advance(k, h + u * i)) break;
  return true;
}

const board = $('board');
const PAD = matchMedia('(min-width:700px) and (min-height:600px) and (any-pointer:coarse)');   // iPadなど大きい画面か（index.html の同じ条件とそろえる）
let bx = 0, by = 0, cs = 40;   // 盤面の左上とマスの大きさ
const PX = c => bx + (cell(c) % st.w + 0.5) * cs, PY = c => by + (Math.floor(cell(c) / st.w) + 0.5) * cs;
// 盤の出だし：スタートから波のようにマスが広がって現れる
function popIn(c) {
  if (calm) return 1; const s0 = st.s, d = Math.min(...s0.map(q => Math.hypot(c % st.w - q % st.w, Math.floor(c / st.w) - Math.floor(q / st.w)))), k = (clock - g.born - d * 0.045) / 0.28;
  return k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
}
// 1マス進むごとの火花と波紋
function trail(from, to, k) { const x = PX(to), y = PY(to), col = CHARS[k].path; FX.ring(x, y, cs * (0.62 + Math.min(g.chain, 24) * 0.02), col, 3, 0.36); FX.spark(x, y, col, 4 + Math.min(6, g.chain >> 2), 90 + Math.min(g.chain, 30) * 3); }
const CHEER = { 8: 'いいね！', 16: 'のってる！', 24: 'すごい！', 32: 'とまらない！', 44: 'かみわざ！' };
const onTrack = () => g.paths.every((p, k) => p.every((c, i) => c === st.sol[k][i]));   // 3人とも、正しい道の途中か（答えは1通り）
function cheer(b) {   // 止まらずになぞり続けると、文字が飛び出す。だれかがまちがった道に入っている時は、ほめない
  const w = CHEER[g.chain]; if (!w || !onTrack()) return;
  FX.word(w, PX(b), PY(b) - cs * 0.9, Math.min(W * 0.085, 44), FX.COLORS[(g.chain >> 3) % 6]); FX.spark(PX(b), PY(b), '#ffe27a', 18, 210, 3.2); FX.ring(PX(b), PY(b), cs * 2, '#fff', 5, 0.55); sfx.kira(); buzz(15);
}
// 線の上を流れる電気
function current(p, jump) {
  if (calm || p.length < 3) return; const n = 1 + Math.floor(p.length / 12);
  for (let i = 0; i < n; i++) { const u = (clock * (g.done ? 16 : 7) + i * p.length / n) % (p.length - 1), a = Math.floor(u), f = u - a; if (jump(a + 1)) continue; const x = PX(p[a]) + (PX(p[a + 1]) - PX(p[a])) * f, y = PY(p[a]) + (PY(p[a + 1]) - PY(p[a])) * f; ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.35; circ(x, y, cs * 0.17); ctx.globalAlpha = 1; circ(x, y, cs * 0.08); }
}
// 点灯した時の見せ場。返すのは、結果の窓を出すまでの秒
// 点灯した時のお祝い：盤の光が走る → 専用の舞台（show.js）。さわるといつでも飛ばせる
let partyOn = false, partyT = 0, partyDone = null;
const IWAI = ['おめでとう！', 'すばらしい！', 'キラキラだね！', 'きれいに ともったね！', 'みんなで お祝いだ！'];
function celebrate(pts, cols, before, old, s, done) {
  const set = clearedIn(A, setOf(I)) === SET && before < SET, all = !old && Object.keys(me.st).length === STAGES.flat().length, level = all ? 2 : set || g.opened.length ? 1 : 0;
  buzz(level ? [40, 60, 40, 60, 40, 60, 160] : [30, 50, 80]); sfx.kira(); BGM.on(false); partyDone = done; $('skip').classList.add('on');
  const wait = FX.route({ W, H, pts, cols });
  partyT = setTimeout(() => partyGo({ level, stars: s, title: all ? '全面クリア！' : set ? '全点灯！' : '点灯！', sub: all ? '夜の遊園地が ぜんぶ光った！' : set ? AREAS[A].name + 'に明かりがもどった！' : IWAI[Math.floor(Math.random() * IWAI.length)] }), wait * 1000);
}
function partyGo(o) {
  const a = A, use = f => (c, ...v) => { const keep = ctx; ctx = c; try { f(...v); } finally { ctx = keep; } };
  partyOn = true; FX.clear(); document.body.classList.add('party'); AOSHOW.lead(Math.max(0, CHARS.findIndex(c => c.id === me.char)));
  AOSHOW.party({ ...o, sky: FX.SKY[SKY[a]] || FX.SKY.night, hero: use((i, s) => drawChar(CHARS[i], s)), ride: use((n, t) => drawRide(a, new Set(Array.from({ length: n }, (_, i) => i)), t, false)), bang: () => sfx.boom(), end: partyFin,
    cue: (k, n, d, top) => { if (k === 'note') { const f = 440 * Math.pow(2, (n - 69) / 12); if (top) { tone(f, d + 0.12, 0.085, 0, 'triangle'); tone(f * 2, d * 0.7, 0.022); tone(f / 2, d, 0.03, 0, 'triangle'); } else { tone(f, d, 0.12, 0, 'triangle'); hit(1.9, 0.35, BEAT8); } } else if (k === 'char') hit(0.9 + n * 0.12, 1.2); else if (k === 'star') { [1, 1.5, 2].forEach((m, i) => tone(988 * m * UP[n - 1], 0.5, 0.05, i * 0.03)); hit(1.4 + n * 0.2, 1.2); buzz(25); } else hit(0.5, 1.4); } });
  resize();
}
const BEAT8 = 0.18;
function partyFin() { clearTimeout(partyT); $('skip').classList.remove('on'); BGM.on(soundMode() === 0); const f = partyDone; partyDone = null; if (f) f(); }   // 終わった・飛ばした → おしゃべりか結果へ
function partySkip() { if (!partyDone) return; clearTimeout(partyT); if (partyOn) { AOSHOW.skip(); return; } partyGo({ level: 0, stars: 0, title: '点灯！', sub: '' }); AOSHOW.skip(); }
function partyOff() { clearTimeout(partyT); if (partyDone) { partyDone = null; BGM.on(soundMode() === 0); } $('skip').classList.remove('on'); if (partyOn) { partyOn = false; AOSHOW.stop(); document.body.classList.remove('party'); } }
$('skip').onclick = partySkip;
function resize() {
  W = innerWidth; H = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 3), w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (screen === 'title') showSize();
  if (partyOn) AOSHOW.resize(W, H, devicePixelRatio, H * (W <= H ? 0.7 : 0.8), W <= H);
  if (screen === 'play' && st) {
    const r = board.getBoundingClientRect();
    cs = Math.max(20, Math.min((r.width - 20) / st.w, (r.height - 20) / st.h, PAD.matches ? 124 : 78));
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
  if (c < 0 || g.done) return;
  const p = g.paths[g.k], at = cell(head(g.k));
  if (!g.armed) { if (g.wait && c === at) { g.armed = true; g.wait = false; } return; }   // あわで飛んだ後は、飛んだ先に指が来たら続けられる
  if (c === at) return;
  if (p.length > 1 && c === cell(p[backLen(g.k) - 1])) { stepBack(g.k); return; }
  if (placesOf(c).every(x => g.own.get(x) === g.k)) return;
  goTo(g.k, c, 2);
}
board.addEventListener('pointerdown', e => {
  if (!g || g.done || g.pid !== null || modalKind) return;
  e.preventDefault(); initAudio();
  g.pid = e.pointerId; g.px = e.clientX; g.py = e.clientY; g.armed = g.wait = false;
  try { board.setPointerCapture(e.pointerId); } catch (err) { /* 取れなくても動く */ }
  const c = cellAt(e.clientX, e.clientY, 0); if (c < 0) return;
  const taken = placesOf(c).filter(x => g.own.has(x)).sort((x, y) => (g.own.get(y) === g.k) - (g.own.get(x) === g.k));
  if (taken.length && (taken.some(x => x === head(g.own.get(x))) || !(br.includes(c) && [0, 1, 2].some(k => !why(k, c))))) {   // だれかの道の上＝その子を動かす（橋の2回目は、下で渡らせる）
    const x = taken.find(y => y === head(g.own.get(y))) ?? taken[0]; g.k = g.own.get(x); g.armed = true; jumpBack(g.k, g.paths[g.k].indexOf(x) + 1); return;
  }
  const order = g.goal[c] !== undefined ? [g.goal[c]] : [g.k, ...[0, 1, 2].filter(k => k !== g.k)];
  for (const k of order) if (goTo(k, c, k === g.k ? 99 : 1, true)) { g.k = k; g.armed = !g.wait; return; }
  const near = order.find(k => dirTo(cell(head(k)), c) >= 0);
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
// iPhone で長押しの虫めがねが出ないようにする（つまんで拡大する動きを止めるのは、下の「画面が大きくなったまま戻らない時の守り」）
board.addEventListener('touchstart', e => e.preventDefault(), { passive: false });

let toastT = 0;
function toast(s) { const t = $('toast'); clearTimeout(toastT); if (!s) { t.classList.remove('on'); return; } t.textContent = s; t.classList.add('on'); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

$('undo').addEventListener('click', () => { initAudio(); undo(); });
$('reset').addEventListener('click', () => {
  initAudio(); if (!g || g.done || g.own.size === 3) return; g.chain = 0;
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
  g.done = true; g.pid = null; saveTick(); sfx.win(); const was = AREAS.map((_, i) => isOpen(i));
  const ms = Math.round(g.ms), k = key(A, I), s = g.hint ? 1 : Math.floor(ms / 1000) <= st.t ? 3 : 2, old = me.st[k], before = clearedIn(A, setOf(I));
  const better = !old || s > old.s || (s === old.s && ms < old.t);
  if (better) me.st[k] = { s, t: ms };   // 星が多い方、同じなら速い方を残す
  delete me.ses[k]; persist();
  submit();
  g.opened = AREAS.filter((_, i) => !was[i] && isOpen(i));
  const pts = []; for (let i = 0; i < Math.max(...g.paths.map(p => p.length)); i++) g.paths.forEach(p => { if (p[i] !== undefined) pts.push([PX(p[i]), PY(p[i])]); });   // 3人の道が同時に光っていく
  const mine = g; celebrate(pts, CHARS.map(c => c.path), before, old, s, () => { if (g === mine && screen === 'play') chat(scenes(old, before), SKY[A], () => { if (g === mine && screen === 'play') films(filmsDue(old, before), () => { if (g === mine && screen === 'play') showClear(s, ms, old, better, before); }); }); });
}
// ---------- 3人のおしゃべり（talk.js・serifu.js） ----------
const chat = (lines, sky, done) => AOTALK.play({ lines, sky, snd: (f, d, v, delay, type, to) => tone(f, d, v, delay || 0, type || 'sine', to || f), done });
function scenes(old, before) {   // 今の面を解いたことで来た「区切り」の場面。なければ空
  if (old) return []; const S = AOSERIFU, all = Object.keys(me.st).length, l = [];   // 前に解いた面では出さない
  if (all === STAGES.flat().length) return S.all;
  if (all === 1) l.push(...S.first('tewake'));
  if (clearedIn(A, setOf(I)) === SET && before < SET) l.push(...S.set('tewake', A, setOf(I)));
  if (all === STAGES.flat().length / 2) l.push(...S.half);
  for (const ar of g.opened || []) l.push(...S.open('tewake', AREAS.indexOf(ar)));
  return l;
}
// ---------- 小芝居ムービー（movie.js・films.js） ----------
// 0＝はじめて遊ぶ時、1＝4つめのエリアが開いた時、2＝6つめのエリアが開いた時、3＝最後のエリアの最初の12面がそろった時、curtain＝全部の面を灯した時
const FILM = 'tewa', ALL = STAGES.flat().length;
const film = (id, done) => { initAudio(); BGM.on(false); AOFILM.play({ id, ac, sound: soundMode() !== 2, music: soundMode() === 0, done: () => { BGM.on(soundMode() === 0); if (done) done(); } }); };
const films = (ids, done) => { const id = ids.shift(); if (id) film(id, () => films(ids, done)); else done(); };
function filmsDue(old, before) {
  if (old) return []; const l = [], op = (g.opened || []).map(a => AREAS.indexOf(a)), last = AREAS.length - 1;
  if (op.includes(3)) l.push(FILM + 1); if (op.includes(5)) l.push(FILM + 2);
  if (A === last && setOf(I) === 0 && clearedIn(A, 0) === SET && before < SET) l.push(FILM + 3);
  if (Object.keys(me.st).length === ALL) l.push('curtain'); return l;
}
function filmOpen(id) {   // 一覧で見られるか：この端末で遊んだ人のだれかが、そこまで進んでいればよい
  if (id === FILM + 0) return true; const keep = me;
  try { return Object.values(save.players).some(p => { me = p; return id === 'curtain' ? Object.keys(p.st).length === ALL : id === FILM + 3 ? clearedIn(AREAS.length - 1, 0) === SET : isOpen(id === FILM + 1 ? 3 : 5); }); } finally { me = keep; }
}
function nextStage() {
  for (let i = I + 1; i < STAGES[A].length; i++) if (!me.st[key(A, i)]) return [A, i];
  if (I + 1 < STAGES[A].length) return [A, I + 1];
  return A + 1 < STAGES.length && isOpen(A + 1) ? [A + 1, 0] : null;
}
function showClear(s, ms, old, better, before) {
  const now = clearedIn(A, setOf(I)), got = now === SET && before < SET, box = [], sr = el('div', null, 'stars');
  if (got) { const n = stampN(); box.push(AOTABI.news({ a: A, b: setOf(I), name, stamps: n, was: n - 1, full: stampsOf(A).every(Boolean), opened: (g.opened || []).map(x => x.name), left: ALL - Object.keys(me.st).length, snd: () => { hit(0.5, 1.5); tone(150, 0.2, 0.22, 0, 'sine', 60); buzz(30); } })); }   // 12面そろった：駅スタンプと速報
  else box.push(el('h2', '点灯！'));
  sr.setAttribute('aria-label', '星' + s + 'つ');
  for (let i = 0; i < 3; i++) sr.append(el(i < s ? 'b' : 'span', '★'));
  box.push(sr, el('p', mmss(ms) + '（★★★の目標 ' + mmss(st.t * 1000) + '）' + (old && better ? '　自己ベスト！' : '')));
  if (s === 1) box.push(el('p', 'もう一度、ヒントなしで解くと星が増えます。'));
  if (!got) {
    const duo = el('div', null, 'duo'); duo.append(AOTALK.mini(AOSERIFU.star(s, old && better)), picture(120, 80, 'pic', () => drawRide(A, litSet(A, setOf(I)), 0))); box.push(duo);
    if (now < SET) { const way = el('p', null, 'tb-way'), mt = el('span', null, 'mt'), bar = el('s'); bar.style.width = Math.round(now / SET * 100) + '%'; mt.append(bar); way.append('駅スタンプまで あと' + (SET - now) + '面', mt); box.push(way); }
    for (const ar of g.opened || []) box.push(el('p', '新しい駅「' + ar.name + '」が開きました！', 'gold'));
  }
  const nx = nextStage(), b = [btn('地図', 'sub', showMap), btn('もう一度', 'sub', () => openStage(A, I))];
  if (nx) b.push(btn('つぎの面', 'main', () => openStage(...nx)));
  box.push(row(...b));
  openModal('clear', ...box); $('box').classList.add('hold'); setTimeout(() => $('box').classList.remove('hold'), 350);   // 続けてさわった指で、ボタンまで押してしまわないように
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
const jumps = (p, i) => !!g.mate[p[i]] && p[i - 1] === g.mate[p[i]].to;   // あわで飛んだ所
function drawBoard() {
  const s = cs, pad = s * 0.05, X = PX, Y = PY, qk = FX.quakeXY(), left = g.total - g.own.size;
  const info = g.paths.map((p, k) => (home(k) ? '✓' : '') + p.length + (st.n[k] ? '/' + st.n[k] : ''));
  if (info.join() !== g.shown) { g.shown = info.join(); $('kids').childNodes.forEach((d, k) => { d.lastChild.textContent = info[k]; }); }
  ctx.save(); ctx.translate(qk[0], qk[1]);
  if (g.shake > 0) ctx.translate(Math.sin(g.shake * 25) * 4 * g.shake, 0);
  // マス
  for (let c = 0; c < st.cells.length; c++) {
    if (st.cells[c] !== '.') continue;
    const z = (s - pad * 2) * popIn(c), x = X(c) - z / 2, y = Y(c) - z / 2, k = g.own.get(c), bi = br.indexOf(c);
    if (z <= 0) continue;
    if (bi < 0) { ctx.fillStyle = 'rgba(5,7,36,.5)'; rr(x, y + s * 0.045, z, z, s * 0.18); }   // マスの影（少し浮いて見える）
    ctx.fillStyle = bi >= 0 ? '#0a0f33' : '#2c3380'; rr(x, y, z, z, s * 0.18);
    if (bi < 0 && k === undefined) { ctx.fillStyle = 'rgba(255,255,255,.055)'; rr(x + z * 0.08, y + z * 0.07, z * 0.84, z * 0.3, s * 0.11); }   // つや
    if (bi >= 0) { const o = g.own.get(N + bi); ctx.save(); ctx.translate(X(c), Y(c)); FX.bridge(ctx, s, 0, k === undefined ? '' : CHARS[k].path, clock); FX.bridge(ctx, s, 1, o === undefined ? '' : CHARS[o].path, clock); ctx.restore(); continue; }
    if (k === undefined && !g.done && left <= 5) { ctx.globalAlpha = 0.35 + 0.35 * Math.sin(clock * 7); ctx.fillStyle = '#ffe27a'; rr(x, y, z, z, s * 0.18); ctx.globalAlpha = 1; }   // のこりわずかになったら光って知らせる
    if (k !== undefined) {
      const t = Math.min(1, (clock - (g.glow.has(c) ? g.glow.get(c) : -9)) / 0.22), q = z * (0.6 + 0.4 * t + (FX.calm ? 0 : 0.2 * Math.sin(t * Math.PI)));
      ctx.globalAlpha = 0.25 + 0.6 * t; ctx.fillStyle = CHARS[k].path; rr(X(c) - q / 2, Y(c) - q / 2, q, q, s * 0.18 * q / z); ctx.globalAlpha = 0.22 * t; ctx.fillStyle = '#fff'; rr(x + z * 0.08, y + z * 0.07, z * 0.84, z * 0.3, s * 0.11); ctx.globalAlpha = 1;
    } else if (g.arrow[c] === undefined && g.goal[c] === undefined && g.apple[c] === undefined && !g.mate[c]) { ctx.fillStyle = '#5560b8'; circ(X(c), Y(c), s * 0.075); }
  }
  // ヒント
  if (g.tip) {
    const { k, to } = g.tip, p = st.sol[k];
    if (!g.paths[k].some((c, i) => c !== p[i])) for (let i = g.paths[k].length; i < to; i++) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 5 - (i - g.paths[k].length) * 0.7); ctx.strokeStyle = CHARS[k].path;
      ctx.lineWidth = s * 0.07; rrPath(X(p[i]) - s * 0.4, Y(p[i]) - s * 0.4, s * 0.8, s * 0.8, s * 0.15); ctx.stroke();
      if (!jumps(p, i)) { ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(X(p[i - 1]), Y(p[i - 1])); ctx.lineTo(X(p[i]), Y(p[i])); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
  }
  // なぞった線（電飾のコード）
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  g.paths.forEach((p, k) => {
    for (const [col, w] of [['rgba(10,14,50,.55)', 0.2], ['#fff6c9', 0.11]]) {
      ctx.strokeStyle = col; ctx.lineWidth = s * w; ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[0])); for (let i = 1; i < p.length; i++) if (jumps(p, i)) ctx.moveTo(X(p[i]), Y(p[i])); else ctx.lineTo(X(p[i]), Y(p[i])); ctx.stroke();
    }
    current(p, i => jumps(p, i));
  });
  // 光の橋：横の橋が、たての線の上をまたぐ
  br.forEach((c, i) => {
    const o = g.own.get(N + i); if (o === undefined && !g.own.has(c)) return; ctx.save(); ctx.translate(X(c), Y(c)); FX.bridge(ctx, s, 1, o === undefined ? '' : CHARS[o].path, clock);
    if (o !== undefined) { const p = g.paths[o], l = p.length - 1, tip = p[l] === N + i, from = tip ? Math.sign(X(p[l - 1]) - X(c)) : -1; for (const [col, w] of [['rgba(10,14,50,.55)', 0.2], ['#fff6c9', 0.11]]) { ctx.strokeStyle = col; ctx.lineWidth = s * w; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(from * s / 2, 0); ctx.lineTo(tip ? 0 : s / 2, 0); ctx.stroke(); } }
    ctx.restore();
  });
  ctx.lineCap = 'round';
  g.paths.forEach((p, k) => {
    p.forEach((c, i) => {
      if (br.includes(cell(c)) || g.mate[c]) return;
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
  for (const [p, q] of st.c || []) for (const c of [p, q]) {   // あわ
    const j = g.mate[c].j, wob = FX.calm ? 0 : Math.sin(clock * 2.2 + c) * 0.02, col = ['#7fe3ff', '#ffd76a', '#e0b0ff', '#ff9d5c'][j % 4];
    ctx.save(); ctx.translate(X(c), Y(c) + s * wob); ctx.fillStyle = 'rgba(10,30,60,.75)'; circ(0, 0, s * 0.4); ctx.globalAlpha = 0.3; ctx.fillStyle = col; circ(0, 0, s * (0.38 + wob)); ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.arc(0, 0, s * (0.37 + wob), 0, TAU); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-s * 0.17, -s * 0.19, s * 0.08, s * 0.045, -0.7, 0, TAU); ctx.fill(); if (!g.done && !(FX.calm)) { ctx.fillStyle = col; const u = (clock * 0.6 + c * 0.37) % 1; ctx.globalAlpha = 1 - u; circ(s * 0.24, s * (0.2 - u * 0.6), s * 0.045); ctx.globalAlpha = 1; }
    text('ABCD'[j], 0, s * 0.02, s * 0.4, '#fff'); ctx.restore();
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
  if (A === 0 && I === 0 && !g.done && g.pid === null && !Object.keys(me.st).length) { const w = g.paths.findIndex(p => p.length === 1); if (w >= 0) drawGuide(st.sol[w].slice(0, 5), CHARS[w].path); }
  ctx.restore();
  ctx.globalAlpha = 1;
}
// はじめての人へ：指でなぞる手本（最初の面で、まだ動かしていない間だけ）
function drawGuide(cells, col) {
  if (cells.length < 2) return; const s = cs, n = cells.length - 1, u = calm ? 0.6 : ((clock - g.born) % 2.6) / 2.6, k = Math.min(1, u / 0.72), e = k * k * (3 - 2 * k) * n, i = Math.min(n - 1, Math.floor(e)), f = e - i;
  const x = PX(cells[i]) + (PX(cells[i + 1]) - PX(cells[i])) * f, y = PY(cells[i]) + (PY(cells[i + 1]) - PY(cells[i])) * f, a = u < 0.08 ? u / 0.08 : u > 0.86 ? Math.max(0, (1 - u) / 0.14) : 1;
  ctx.save(); ctx.globalAlpha = 0.55 * a; ctx.strokeStyle = col; ctx.lineWidth = s * 0.14; ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([s * 0.02, s * 0.28]);
  ctx.beginPath(); ctx.moveTo(PX(cells[0]), PY(cells[0])); for (let j = 1; j <= i; j++) ctx.lineTo(PX(cells[j]), PY(cells[j])); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
  ctx.globalAlpha = a; ctx.translate(x + s * 0.1, y + s * 0.16); ctx.rotate(-0.32); const r = s * 0.12;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1c2054'; ctx.lineWidth = s * 0.035; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-r, r * 2.2); ctx.lineTo(-r, 0); ctx.arc(0, 0, r, Math.PI, 0); ctx.lineTo(r, r * 1.7); ctx.arc(r * 2, r * 2.1, r, Math.PI * 1.1, 0); ctx.lineTo(r * 3, r * 4); ctx.arc(r * 0.9, r * 4, r * 2.1, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

let lastT = 0, lastDraw = 0, lastSave = 0;
function drawAll() { drawBG(); if (screen === 'play' && g) drawBoard(); FX.draw(ctx, W, H); }
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts; clock += dt; FX.step(dt);
  if (AOFILM.on) return;   // ムービーの間は休む
  if (screen === 'title') { AOSHOW.step(AORINGO.isOpen() ? 0 : dt); return; }   // はじめの画面は show.js が描く
  if (partyOn) { if (!AOTALK.on) AOSHOW.step(dt); return; }   // お祝いの舞台も show.js が描く
  if (screen !== 'play' && ts - lastDraw < 48) return;   // 遊んでいない時は軽く
  lastDraw = ts;
  if (screen === 'play' && g) {
    if (!g.done) { if (modalKind) g.lastTick = performance.now(); else saveTick(); if (ts - lastSave > 3000) { lastSave = ts; saveSession(); } }
    const c = mmss(g.ms); if ($('pclock').textContent !== c) $('pclock').textContent = c;
    g.shake = Math.max(0, g.shake - dt * 4); BGM.drums(g.done || g.own.size > g.total * 0.7 ? 2 : g.own.size > g.total * 0.35 ? 1 : 0);
  }
  drawAll();
}

// ---------- はじめの画面の花火大会（show.js） ----------
// 題名は1文字ずつはずむ
function logo(s) { const h = el('h1'); h.setAttribute('aria-label', 'あおりんご ' + s); h.append(el('small', 'あおりんご')); [...s].forEach((ch, i) => { const a = el('span', null, 'l'); a.style.setProperty('--i', i); a.append(el('i', ch)); h.append(a); }); return h; }
function showSize() {   // 地面の高さは、縦長の画面では題名のすぐ上に合わせる
  const h1 = $('title').querySelector('h1'), port = W <= H; AOSHOW.resize(W, H, devicePixelRatio, port && h1 ? Math.max(H * 0.26, h1.offsetTop + parseFloat(getComputedStyle(h1).paddingTop) - 20) : H * 0.93, port);
}
let opened = false, openT = 0;
function opening() { opened = true; if (calm) return; $('title').classList.add('op'); AOSHOW.opening(4.2); openT = setTimeout(openDone, 4200); }   // はじめて開いた時だけ、花火と題名を見せてからメニューを出す（さわるとすぐ出る）
function openDone() {   // さわった指が、出てきたボタンまで押してしまわないように、少しだけ待つ
  clearTimeout(openT); AOSHOW.opening(0); const c = $('title').classList; if (!c.contains('op')) return; c.replace('op', 'hold'); setTimeout(() => c.remove('hold'), 380);
}
function showOn() {
  document.body.classList.add('ttl'); showSize(); AOSHOW.lead(CHARS.findIndex(c => c.id === charId));
  AOSHOW.start({ bang: size => { const v = Math.min(0.03, size / 2600); tone(150 + Math.random() * 40, 0.32, v * 1.6, 0, 'triangle', 46); tone(1500 + Math.random() * 900, 0.12, v * 0.22, 0.05, 'triangle', 500); },
    hero: (c, i, s) => { const keep = ctx; ctx = c; try { drawChar(CHARS[i], s); } finally { ctx = keep; } } });
}
function showOff() { openDone(); AOSHOW.stop(); document.body.classList.remove('ttl'); }
document.addEventListener('pointerdown', e => {
  if (screen !== 'title' || modalKind || AOTALK.on || AOFILM.on || AORINGO.isOpen()) return;
  if ($('title').classList.contains('op')) openDone(); else if (!e.target.closest('button,input,label,a')) AOSHOW.tap(e.clientX, e.clientY);   // 夜空をさわると花火
});

// ---------- 画面 ----------
function showTitle() {
  const t = $('title'), h = logo('てわけナイト');
  const chars = el('div', null, 'chars');
  CHARS.forEach(c => { const b = btn(null, 'ch' + (c.id === charId ? ' on' : ''), () => { charId = c.id; chars.childNodes.forEach((x, i) => x.classList.toggle('on', CHARS[i].id === charId)); AOSHOW.lead(CHARS.indexOf(c)); }); b.append(charPic(c), el('span', c.name)); chars.append(b); });
  const lab = el('label', 'なまえ', 'namebox'), inp = el('input'); inp.type = 'text'; inp.maxLength = 8; inp.autocomplete = 'off'; inp.placeholder = 'いれてね'; inp.value = name; lab.append(inp);
  const again = el('p'); const note = () => { const n = inp.value.trim().slice(0, 8), p = P(n); const pr = p ? AOTABI.prog('tewake', n) : null; again.textContent = p ? n + ' のつづき：' + Object.keys(p.st).length + '面' + (pr && pr.stamps ? '・' + AOTABI.rank(pr.stamps) : '') : '名前ごとに進み具合を分けて残します。'; }; inp.addEventListener('input', () => { inp.classList.remove('need'); note(); }); note();
  const go = () => {
    const n = inp.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 8);
    if (!n) { inp.classList.remove('need'); void inp.offsetWidth; inp.classList.add('need'); inp.focus(); return; }
    FULL.enter(); name = n; inp.blur(); ensurePlayer(n, charId); me = P(n); if (Object.keys(me.st).length) submit(); if (AOFILM.seen(FILM + 0)) showMap(); else film(FILM + 0, showMap);   // はじめての時は、開幕のムービーから
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) go(); });
  t.replaceChildren(h, el('p', '夢の国の遊園地に、3人で明かりをともそう'), chars, lab, again, row(btn('ランキング', 'sub', showRank), btn('ムービー', 'sub', () => AOFILM.menu({ game: 'tewake', open: filmOpen, play: film })), btn('あそぶ', 'main', go), btn('旅の手帳', 'sub', showBook), btn('', 'sub bgm', () => setSound(soundMode() === 0 ? 1 : 0)), ...(TIP ? [btn('全画面', 'sub tip', showGuide)] : FULL.can && !HOME ? [btn('', 'sub full', FULL.toggle)] : []), el('span', 'ver.' + VER, 'ver')), AORINGO.links('tewake'));
  show('title'); FULL.label(); resize(); showOn(); if (!opened) opening();
}
function showMap() {
  const tt = totals(), bar = $('mapbar');
  const who = btn(null, 'grow tb-who', showBook); who.append(el('span', name), el('i', AOTABI.rank(stampN()))); who.setAttribute('aria-label', name + '　称号 ' + AOTABI.rank(stampN()) + '　旅の手帳をひらく');
  bar.replaceChildren(btn('はじめ', 'sub', showTitle), who, el('span', '★' + tt.stars, 'gold'), btn(null, 'sub mute', () => {}), btn('順位', 'sub', showRank));
  const box = $('areas'); let target = null;
  box.replaceChildren(...AREAS.map((ar, a) => {
    const open = isOpen(a), d = el('div', null, 'area' + (open ? '' : ' lock')), hd = el('div', null, 'head'), tx = el('div');
    tx.append(el('h2', (a + 1) + '　' + ar.name), el('p', open ? ar.tip : '「' + AREAS[a - 1].name + '」駅を' + OPEN_AT + '面' + (OPEN_ALL[a] ? '解くか、全部で' + OPEN_ALL[a] + '面' : '') + '解くと開きます'));
    if (OPEN_ALL[a] && !cleared(a)) tx.firstChild.append(el('small', '新しいしかけ', 'new'));
    if (open) { tx.append(el('p', '点灯 ' + cleared(a) + '/' + STAGES[a].length + '　★' + starsIn(a) + '/' + STAGES[a].length * 3, 'gold')); const sl = el('div', null, 'tb-slots'); stampsOf(a).forEach((got, b) => sl.append(AOTABI.stamp(a, b, got, 34))); tx.append(sl); }
    const nx = STAGES[a].findIndex((_, i) => !me.st[key(a, i)]);
    let cur = a === me.last[0] ? setOf(me.last[1]) : setOf(Math.max(0, nx)); if (a === me.last[0] && clearedIn(a, cur) === SET && nx >= 0) cur = setOf(nx);   // 最初に見せる組：遊んでいた組（全部解けていたら、次の面がある組）
    const pic = () => { const p = picture(120, 80, '', () => drawRide(a, litSet(a, cur), 0)); if (hd.firstChild && hd.firstChild !== tx) hd.firstChild.replaceWith(p); else hd.prepend(p); };
    hd.append(tx); pic(); d.append(hd);
    if (open) {
      const tabs = el('div', null, 'sets'), chips = el('div', null, 'chips');
      const fill = () => { chips.replaceChildren(); tabs.childNodes.forEach((x, b) => { x.classList.toggle('on', b === cur); x.setAttribute('aria-pressed', b === cur); }); STAGES[a].slice(cur * SET, cur * SET + SET).forEach((_, k) => {
        const i = cur * SET + k, r = me.st[key(a, i)], b = btn(String(i + 1), 'chip' + (r ? ' done' : '') + (i === nx ? ' next' : ''), () => openStage(a, i)), s = el('i');
        if (r) { s.append(el('b', '★'.repeat(r.s)), '★'.repeat(3 - r.s)); }
        b.setAttribute('aria-label', ar.name + ' ' + (i + 1) + '面' + (r ? ' 星' + r.s : '')); b.append(s); chips.append(b);
      }); };
      for (let b = 0; b < sets(a); b++) { const n = clearedIn(a, b), x = btn((b * SET + 1) + '〜' + (b * SET + SET), 'set' + (n === SET ? ' full' : ''), () => { cur = b; pic(); fill(); }); x.append(el('i', n === SET ? '全点灯' : n + '/' + SET)); tabs.append(x); }
      fill(); d.append(tabs, chips);
    }
    if (a === me.last[0]) target = d;
    return d;
  }));
  show('map');
  // 路線図：列車は、いま見ている駅まで走る。駅を押すと、その駅のところまで動く
  if (tabi) tabi.el.remove(); let pin = null; const free = () => { pin = null; };
  tabi = AOTABI.strip({ list: () => AREAS.map((_, a) => ({ open: isOpen(a), st: stampsOf(a) })), cur: me.last[0], pick: a => { const d = box.children[a]; if (!d) return; initAudio(); if (a !== tabi.cur) { tone(784, 0.14, 0.1); tone(1047, 0.22, 0.09, 0.11); } pin = a; tabi.set(a); box.scrollTo({ top: Math.max(0, d.offsetTop - box.offsetTop - 8), behavior: AOTABI.calm ? 'auto' : 'smooth' }); } });
  box.before(tabi.el); box.onpointerdown = box.onwheel = box.ontouchstart = free;
  box.onscroll = () => { if (pin !== null) return; if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4 && box.scrollTop > 0) { tabi.set(AREAS.length - 1); return; } const line = box.scrollTop + box.offsetTop + box.clientHeight * 0.3; let k = 0; [...box.children].forEach((d, a) => { if (d.offsetTop <= line) k = a; }); tabi.set(k); };
  if (target) box.scrollTop = Math.max(0, target.offsetTop - box.offsetTop - 8);
  if (!save.tabi) { save.tabi = 1; persist(); openModal('tabi', ...AOTABI.intro(), row(btn('出発！', 'main', closeModal))); }   // はじめて地図を開いた時：旅のしおり
}

// ---------- 家族の順位表 ----------
// 点は先にスマホの中に控えてから送る。送れなければ、送れるまで自動で送り直す。
const API = /\.github\.io$/.test(location.hostname) ? GAS_URL : LOCAL ? 'api/scores' : '';
const DEV = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'other';
const above = (a, b) => b.stars - a.stars || b.clears - a.clears || a.time - b.time;   // 星 → 解いた数 → 時間の短さ
let busy = false, again = false;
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
  } catch (e) { /* 送れなかった記録は控えに残り、次の機会に送り直す */ }
  busy = false;
  if (again) { again = false; sync(); }
}
function showRank() { sync(); AORINGO.open('tewake', name); }   // 3つのゲーム共通の画面（ranking.js）
async function checkUpdate() {   // 新しい版が置かれていたら、遊んでいない時に自動で読み込み直す（同じ版には1回だけ）
  try {
    const idle = () => !document.hidden && screen !== 'play' && !modalKind && !AOTALK.on && !AOFILM.on && !AORINGO.isOpen() && !(document.activeElement && document.activeElement.tagName === 'INPUT');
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
setInterval(() => { if (!document.hidden && listOf(UNSENT).length) sync(); }, 20000);
if (!LOCAL) setInterval(checkUpdate, 60000);

AOSHOW.attach($('show'), 'tewake'); showTitle(); sync(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (screen === 'title') showSize(); }); checkUpdate(); requestAnimationFrame(frame);
// 画面が大きくなったまま戻らない時の守り。iPhone の Safari は「拡大しない」の指定を無視でき、いちど拡大すると読み直しても倍率が残る（別の宛先として開き直すと戻る）
// 大きさは「枠の幅 ÷ 見えている幅」で見る（Safari の「文字を大きく」は枠ごと変わるので、ここには出ない）
{
  const vv = window.visualViewport, root = document.documentElement, zoomOf = () => vv && vv.width ? root.clientWidth / vv.width : 1, isBig = () => zoomOf() > 1.04;
  const loose = LOCAL && /[?&]zoomok\b/.test(location.search);   // 手元の確認：わざと拡大できるようにして、戻り方を見る
  if (loose) document.head.insertAdjacentHTML('beforeend', '<style>*{touch-action:auto!important}</style>');
  // 1. つまんで拡大する動きを止める（大きくなってしまった後は、つまんで戻せるように通す）
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => { if (!loose && !isBig()) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (!loose && e.cancelable && e.touches.length > 1 && !isBig()) e.preventDefault(); }, { passive: false });
  // 2. 大きくなっていたら、開き直して戻す。地図や面の途中なら、戻った後で同じ所を開く（面は、かかった時間とヒントの有無を残して最初から）
  const mem = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* 覚えられない端末でも進む */ } return null; };
  const fix = () => { if (screen === 'play') { saveTick(); saveSession(); } mem('tewake_back', me && screen !== 'title' ? JSON.stringify(screen === 'play' ? [name, A, I] : [name]) : null); const q = new URLSearchParams(location.search); q.set('z', Date.now() % 100000); location.replace(location.pathname + '?' + q + location.hash); };
  // 自動で戻すのは1分に2回まで（うまく戻らない端末で、開き直しを繰り返さないため。覚えられない端末では自動にしない）
  const tried = () => { try { const a = (sessionStorage.getItem('tewake_zoom') || '').split(',').filter(t => t && Date.now() - t < 60000); if (a.length >= 2) return true; a.push(Date.now()); sessionStorage.setItem('tewake_zoom', a.join(',')); return false; } catch (e) { return true; } };
  // はじめの画面は、失う物がないので自動で戻す（なまえを打っている間・窓やランキングやムービーを開いている間は待つ）
  const canAuto = () => screen === 'title' && !modalKind && !AOTALK.on && !AOFILM.on && !AORINGO.isOpen() && !(document.activeElement && document.activeElement.tagName === 'INPUT');
  $('bigFix').addEventListener('click', fix);
  let timer = 0;
  const check = () => {
    const big = isBig(), bar = $('bigbar'); root.classList.toggle('bigview', big); bar.classList.toggle('on', big); clearTimeout(timer); if (!big) return;
    bar.style.transform = `translate(${vv.offsetLeft}px,${vv.offsetTop}px) scale(${1 / zoomOf()})`;
    timer = setTimeout(() => { if (isBig() && canAuto() && !tried()) fix(); }, 700);
  };
  if (vv) { vv.addEventListener('resize', check); vv.addEventListener('scroll', check); document.addEventListener('focusout', check); check(); }
  // 開き直した後：宛先の印を消し、地図や面の途中だったら同じ所を開く
  if (/[?&]z=\d/.test(location.search)) { const q = new URLSearchParams(location.search); q.delete('z'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  const back = mem('tewake_back'); mem('tewake_back', null);
  if (back) try { const [n, a, i] = JSON.parse(back), p = P(n); if (p) { name = n; charId = p.char; me = p; showMap(); if (a != null && STAGES[a] && STAGES[a][i] && isOpen(a)) openStage(a, i); } } catch (e) { /* 戻せなければ、はじめの画面から */ }
}
if (LOCAL) window.__game = { get g() { return g; }, get st() { return st; }, get me() { return me; }, openStage, why, cell, showMap, center: c => [PX(c), PY(c)], sync, fx: FX, draw: () => { drawAll(); } };
})();
