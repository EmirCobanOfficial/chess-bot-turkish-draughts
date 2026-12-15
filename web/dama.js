import {
  WHITE, BLACK, newGame, cloneGame, getAllLegalMoves, isForcedCapture, makeMove, bestMove, toNotation,
} from './dama-engine.js';

const THEMES = {
  'Klasik': { bg: '#282828', light: '#eeeed2', dark: '#769656', w: '#f0f0f0', b: '#282828' },
  'Mavi':   { bg: '#1e1e32', light: '#c8c8ff', dark: '#464696', w: '#f0f0ff', b: '#141428' },
  'Ahşap':  { bg: '#3c2814', light: '#dcbe96', dark: '#8c5a32', w: '#fff0dc', b: '#321e0a' },
  'Gri':    { bg: '#141414', light: '#b4b4b4', dark: '#505050', w: '#dcdcdc', b: '#0a0a0a' },
};
const sounds = { move: new Audio('assets/move.wav'), capture: new Audio('assets/capture.wav') };
const $ = id => document.getElementById(id);

let game, legal, selected, hint, undoStack, player, depth, aiBusy, vsBot;
// Arkadaş modunda sıradaki taraf her zaman "sen"dir.
const myTurn = () => !vsBot || game.turn === player;

$('themes').innerHTML = Object.keys(THEMES).map((n, i) =>
  `<label><input type="radio" name="theme" value="${n}"${i ? '' : ' checked'}>${n}</label>`).join('');

$('setup').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  player = Number(f.get('side'));
  vsBot = f.get('opp') === 'bot';
  depth = Number(f.get('depth'));
  const t = THEMES[f.get('theme')];
  for (const [k, v] of Object.entries({ bg: t.bg, light: t.light, dark: t.dark, 'piece-w': t.w, 'piece-b': t.b })) {
    document.documentElement.style.setProperty('--' + k, v);
  }
  // Orijinaldeki gibi ipucu ve geri alma yalnızca kolay seviyede.
  $('hint').hidden = $('undo').hidden = vsBot && depth !== 1;
  $('setup').hidden = true;
  $('play').hidden = false;
  start();
});

$('menu').onclick = () => { $('play').hidden = true; $('setup').hidden = false; };
$('restart').onclick = $('again').onclick = () => { $('over').close(); start(); };
$('undo').onclick = () => {
  if (aiBusy || !undoStack.length) return;
  game = undoStack.pop();
  refresh();
};
$('hint').onclick = () => {
  if (aiBusy || game.winner || !myTurn()) return;
  hint = bestMove(game, 3);
  render();
};

function start() {
  game = newGame();
  undoStack = [];
  aiBusy = false;
  refresh();
}

// Hamleden sonra durumu yeniden hesaplar; sıra yapay zekâdaysa onu oynatır.
function refresh() {
  selected = game.chainPiece && myTurn() ? game.chainPiece.join(',') : null; // zincir devam ediyor
  hint = null;
  legal = getAllLegalMoves(game);
  if (!game.winner && !Object.keys(legal).length) game.winner = game.turn === WHITE ? BLACK : WHITE;
  render();
  if (game.winner) return showOver();
  if (!myTurn()) {
    aiBusy = true;
    render();
    setTimeout(() => { // "Düşünüyor..." görünsün diye kısa bekleme
      const mv = bestMove(game, depth);
      aiBusy = false;
      if (mv) play(mv[0], mv[1]);
      else { game.winner = player; refresh(); }
    }, 450);
  }
}

function play(start, move) {
  makeMove(game, start, move);
  const s = sounds[move.captured.length ? 'capture' : 'move'];
  s.currentTime = 0;
  s.play().catch(() => {});
  refresh();
}

function onSquare(r, c) {
  if (aiBusy || game.winner || !myTurn()) return;
  const k = `${r},${c}`;
  if (legal[k]) { selected = k; render(); return; }
  const mv = selected && legal[selected].find(m => m.to[0] === r && m.to[1] === c);
  if (!mv) return;
  undoStack.push(cloneGame(game));
  play(selected.split(',').map(Number), mv);
}

function render() {
  const last = game.moveHistory.at(-1);
  const isLast = (r, c) => last && last.some(([a, b]) => a === r && b === c);
  const targets = new Set(selected ? legal[selected].map(m => m.to.join(',')) : []);
  const hintSq = hint ? [hint[0].join(','), hint[1].to.join(',')] : [];
  const board = $('board');
  board.textContent = '';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const k = `${r},${c}`, p = game.board[r][c];
    const sq = document.createElement('button');
    sq.type = 'button';
    sq.className = 'sq' + ((r + c) % 2 ? ' dark' : '') + (isLast(r, c) ? ' last' : '') +
      (selected === k ? ' sel' : '') + (targets.has(k) ? ' target' : '') + (hintSq.includes(k) ? ' hint' : '');
    const name = p === 0 ? 'boş' : (p > 0 ? 'beyaz' : 'siyah') + (Math.abs(p) === 2 ? ' dama' : ' taş');
    sq.setAttribute('aria-label', `${toNotation(r, c)} ${name}`);
    if (p) {
      const d = document.createElement('span');
      d.className = 'disc' + (p < 0 ? ' b' : '') + (Math.abs(p) === 2 ? ' king' : '');
      sq.append(d);
    }
    sq.onclick = () => onSquare(r, c);
    board.append(sq);
  }

  $('status').textContent = game.winner ? 'Oyun bitti'
    : 'Sıra: ' + (game.turn === WHITE ? 'Beyaz' : 'Siyah') + (vsBot && game.turn === player ? ' (sen)' : '');
  const note = $('note');
  note.className = 'note';
  if (aiBusy) note.textContent = 'Düşünüyor...';
  else if (myTurn() && isForcedCapture(legal)) { note.textContent = 'ZORUNLU ALMA!'; note.className = 'note warn'; }
  else note.textContent = '';

  let w = 0, b = 0;
  for (const row of game.board) for (const p of row) { if (p > 0) w++; if (p < 0) b++; }
  $('capW').innerHTML = '<span class="mini b"></span>'.repeat(16 - b);
  $('capB').innerHTML = '<span class="mini"></span>'.repeat(16 - w);
  $('undo').disabled = aiBusy || !undoStack.length;

  const h = game.moveHistory.map(([s, e]) => `${toNotation(...s)}-${toNotation(...e)}`);
  const ol = $('history');
  ol.innerHTML = '';
  for (let i = 0; i < h.length; i += 2) {
    const li = document.createElement('li');
    li.textContent = `${i / 2 + 1}. ${h[i]}   ${h[i + 1] ?? ''}`;
    ol.append(li);
  }
  ol.scrollTop = ol.scrollHeight;
}

function showOver() {
  $('overText').textContent = game.winner === WHITE ? 'Beyaz kazandı!' : 'Siyah kazandı!';
  $('overMoves').textContent = `Toplam hamle: ${game.moveHistory.length}`;
  $('over').showModal();
}
