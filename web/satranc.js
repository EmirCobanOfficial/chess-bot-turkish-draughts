import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';

const STOCKFISH_URL = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';
const IMG = { // assets/ içindeki taş görselleri (gui_analysis.py ile aynı)
  wp: 'plt', wr: 'rlt', wn: 'nlt', wb: 'blt', wq: 'qlt', wk: 'klt',
  bp: 'pdt', br: 'rdt', bn: 'ndt', bb: 'bdt', bq: 'qdt', bk: 'kdt',
};
const img = (color, type) => `assets/Chess_${IMG[color + type]}60.png`;
const NAMES = { p: 'piyon', r: 'kale', n: 'at', b: 'fil', q: 'vezir', k: 'şah' };
const START = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const sounds = { move: 'move', capture: 'capture', check: 'notify' };
for (const k in sounds) sounds[k] = new Audio(`assets/${sounds[k]}.wav`);
const $ = id => document.getElementById(id);

// Stockfish çapraz kaynaktan Worker olarak yüklenemez; blob worker içinde importScripts ile yüklenir.
const engine = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(STOCKFISH_URL)});`], { type: 'text/javascript' })));
let engineReady = false, staleResults = 0, searching = false;
engine.onerror = () => { $('note').textContent = 'Stockfish yüklenemedi. Sayfayı yenileyin.'; };
engine.onmessage = e => {
  const line = String(e.data);
  if (line === 'readyok') { engineReady = true; if (!$('play').hidden) { render(); maybeEngineMove(); } }
  if (!line.startsWith('bestmove')) return;
  if (staleResults) { staleResults--; return; } // yeni oyundan önce başlamış aramanın sonucu
  searching = false;
  const uci = line.split(' ')[1];
  if (!uci || uci === '(none)' || over) return;
  doMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
};
engine.postMessage('uci');
engine.postMessage('isready');

let chess, player, thinkMs, clocks, lastTick, timer, selected, over;

$('setup').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  player = f.get('side');
  thinkMs = Number(f.get('think'));
  clocks = { base: Number(f.get('time')) * 1000 };
  $('setup').hidden = true;
  $('play').hidden = false;
  start();
});
$('menu').onclick = () => { stopSearch(); clearInterval(timer); $('play').hidden = true; $('setup').hidden = false; };
$('restart').onclick = $('again').onclick = () => { $('over').close(); start(); };

function stopSearch() {
  if (searching) { engine.postMessage('stop'); staleResults++; searching = false; }
}

function start() {
  stopSearch();
  chess = new Chess();
  selected = null;
  over = false;
  clocks.w = clocks.b = clocks.base;
  lastTick = performance.now();
  clearInterval(timer);
  timer = setInterval(tick, 200);
  engine.postMessage('ucinewgame');
  render();
  maybeEngineMove();
}

function tick() {
  if (over) return;
  const now = performance.now();
  clocks[chess.turn()] -= now - lastTick;
  lastTick = now;
  if (clocks[chess.turn()] <= 0) {
    clocks[chess.turn()] = 0;
    finish(chess.turn() === 'w' ? 'Siyah kazandı!' : 'Beyaz kazandı!', 'Süre doldu.');
  }
  renderClocks();
}

function maybeEngineMove() {
  if (over || !engineReady || searching || chess.turn() === player) return;
  searching = true;
  engine.postMessage('position fen ' + chess.fen());
  engine.postMessage('go movetime ' + thinkMs);
  render();
}

function doMove(m) {
  const mv = chess.move(m);
  selected = null;
  const s = sounds[chess.inCheck() ? 'check' : mv.captured ? 'capture' : 'move'];
  s.currentTime = 0;
  s.play().catch(() => {});
  if (chess.isGameOver()) {
    if (chess.isCheckmate()) finish(chess.turn() === 'w' ? 'Siyah kazandı!' : 'Beyaz kazandı!', 'Şah mat.');
    else finish('Berabere!', chess.isStalemate() ? 'Pat.' : chess.isThreefoldRepetition() ? 'Üç kez tekrar.'
      : chess.isInsufficientMaterial() ? 'Yetersiz materyal.' : '50 hamle kuralı.');
  }
  render();
  maybeEngineMove();
}

function finish(text, why) {
  over = true;
  stopSearch();
  $('overText').textContent = text;
  $('overWhy').textContent = why;
  $('over').showModal();
}

function onSquare(sq) {
  if (over || chess.turn() !== player) return;
  const piece = chess.get(sq);
  if (piece && piece.color === player) { selected = sq; render(); return; }
  if (!selected) return;
  // Orijinaldeki gibi terfi her zaman vezire.
  const ok = chess.moves({ square: selected, verbose: true }).some(m => m.to === sq);
  if (ok) doMove({ from: selected, to: sq, promotion: 'q' });
  else { selected = null; render(); }
}

const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function renderClocks() {
  const top = player === 'w' ? 'b' : 'w';
  for (const [id, c] of [['clockTop', top], ['clockBottom', player]]) {
    const el = $(id);
    el.innerHTML = `<small>${c === 'w' ? 'Beyaz' : 'Siyah'}${c === player ? ' (sen)' : ' (Stockfish)'}</small><span>${fmt(clocks[c])}</span>`;
    el.classList.toggle('active', !over && chess.turn() === c);
  }
}

function render() {
  const files = 'abcdefgh';
  const flip = player === 'b';
  const last = chess.history({ verbose: true }).at(-1);
  const targets = new Set(selected ? chess.moves({ square: selected, verbose: true }).map(m => m.to) : []);
  const checkSq = chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null;
  const board = $('board');
  board.textContent = '';
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const f = flip ? 7 - col : col, rank = flip ? row + 1 : 8 - row;
    const sq = files[f] + rank, p = chess.get(sq);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'sq' + ((row + col) % 2 ? ' dark' : '') +
      (last && (last.from === sq || last.to === sq) ? ' last' : '') + (selected === sq ? ' sel' : '') +
      (targets.has(sq) ? ' target' : '') + (checkSq === sq ? ' check' : '');
    el.setAttribute('aria-label', `${sq} ${p ? (p.color === 'w' ? 'beyaz ' : 'siyah ') + NAMES[p.type] : 'boş'}`);
    if (p) el.innerHTML = `<img src="${img(p.color, p.type)}" alt="">`;
    if (row === 7) el.insertAdjacentHTML('beforeend', `<span class="coord f">${files[f]}</span>`);
    if (col === 0) el.insertAdjacentHTML('beforeend', `<span class="coord r">${rank}</span>`);
    el.onclick = () => onSquare(sq);
    board.append(el);
  }

  // Alınan taşlar: bir tarafın eksik taşları, karşı tarafın aldıklarıdır.
  const missing = color => Object.entries(START).flatMap(([t, n]) =>
    Array(Math.max(0, n - chess.findPiece({ type: t, color }).length)).fill(`<img src="${img(color, t)}" alt="${NAMES[t]}">`)).join('');
  const opp = player === 'w' ? 'b' : 'w';
  $('capTop').innerHTML = missing(player);   // rakibin aldıkları
  $('capBottom').innerHTML = missing(opp);   // senin aldıkların

  $('status').textContent = over ? 'Oyun bitti' : chess.turn() === player ? 'Sıra sende' : 'Stockfish düşünüyor...';
  const note = $('note');
  if (!engineReady) note.textContent = 'Stockfish yükleniyor...';
  else note.textContent = chess.inCheck() && !over ? 'Şah!' : '';

  const san = chess.history();
  const ol = $('history');
  ol.innerHTML = '';
  for (let i = 0; i < san.length; i += 2) {
    const li = document.createElement('li');
    li.textContent = `${i / 2 + 1}. ${san[i]} ${san[i + 1] ?? ''}`;
    ol.append(li);
  }
  ol.scrollTop = ol.scrollHeight;
  renderClocks();
}
