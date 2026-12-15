// Türk Daması motoru — turkish_draughts.py içindeki TurkishDraughtsGame ve minimax'ın JS portu.
// Kurallar ve değerlendirme Python sürümüyle aynıdır; tests/dama_parity.mjs iki sürümü karşılaştırır.

export const EMPTY = 0, WHITE = 1, BLACK = -1, WHITE_KING = 2, BLACK_KING = -2;

const key = (r, c) => `${r},${c}`;
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

export function newGame() {
  const board = [];
  for (let r = 0; r < 8; r++) {
    board.push(new Array(8).fill(r === 1 || r === 2 ? BLACK : r === 5 || r === 6 ? WHITE : EMPTY));
  }
  return { board, turn: WHITE, chainPiece: null, winner: null, moveHistory: [] };
}

export function cloneGame(g) {
  return {
    board: g.board.map(row => row.slice()),
    turn: g.turn,
    chainPiece: g.chainPiece ? g.chainPiece.slice() : null,
    winner: g.winner,
    moveHistory: g.moveHistory.slice(),
  };
}

function checkWinner(g) {
  let whites = 0, blacks = 0;
  for (const row of g.board) for (const p of row) { if (p > 0) whites++; if (p < 0) blacks++; }
  g.winner = whites === 0 ? BLACK : blacks === 0 ? WHITE : null;
}

export function getMovesForPiece(board, r, c, piece) {
  const moves = [];
  let isCapture = false;
  const isKing = Math.abs(piece) === 2;
  const dirs = isKing
    ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
    : [[0, -1], [0, 1], piece === WHITE ? [-1, 0] : [1, 0]];
  const enemy = t => (piece > 0 && t < 0) || (piece < 0 && t > 0);

  for (const [dr, dc] of dirs) {
    if (isKing) {
      for (let dist = 1; dist < 8; dist++) {
        const nr = r + dr * dist, nc = c + dc * dist;
        if (!inside(nr, nc)) break;
        const target = board[nr][nc];
        if (target === EMPTY) {
          moves.push({ to: [nr, nc], captured: [] });
        } else if (enemy(target)) {
          // Dama, yediği taşın arkasındaki herhangi bir boş kareye konabilir.
          for (let ld = 1; ; ld++) {
            const lr = nr + dr * ld, lc = nc + dc * ld;
            if (!inside(lr, lc) || board[lr][lc] !== EMPTY) break;
            isCapture = true;
            moves.push({ to: [lr, lc], captured: [[nr, nc]] });
          }
          break;
        } else break;
      }
    } else {
      const nr = r + dr, nc = c + dc;
      if (!inside(nr, nc)) continue;
      const target = board[nr][nc];
      if (target === EMPTY) {
        moves.push({ to: [nr, nc], captured: [] });
      } else if (enemy(target)) {
        const lr = nr + dr, lc = nc + dc;
        if (inside(lr, lc) && board[lr][lc] === EMPTY) {
          isCapture = true;
          moves.push({ to: [lr, lc], captured: [[nr, nc]] });
        }
      }
    }
  }
  return { moves, isCapture };
}

// Bir alma hamlesiyle başlayan zincirde toplam kaç taş alınabileceği (DFS).
function maxCaptureChain(board, r, c, move) {
  const b = board.map(row => row.slice());
  const piece = b[r][c];
  const [tr, tc] = move.to;
  b[tr][tc] = piece;
  b[r][c] = EMPTY;
  for (const [cr, cc] of move.captured) b[cr][cc] = EMPTY;
  const count = move.captured.length;
  if ((piece === WHITE && tr === 0) || (piece === BLACK && tr === 7)) return count;
  const { moves, isCapture } = getMovesForPiece(b, tr, tc, piece);
  let best = 0;
  if (isCapture) {
    for (const m of moves) {
      if (!m.captured.length) continue;
      best = Math.max(best, maxCaptureChain(b, tr, tc, m));
    }
  }
  return count + best;
}

// { "r,c": [move, ...] } — alma zorunlu, en çok taş alan hamle(ler) oynanmalı.
export function getAllLegalMoves(g) {
  const keepLongest = (entries) => {
    let best = 0;
    const scored = entries.map(([pos, m]) => {
      const ln = maxCaptureChain(g.board, pos[0], pos[1], m);
      best = Math.max(best, ln);
      return [pos, m, ln];
    });
    const out = {};
    for (const [pos, m, ln] of scored) if (ln === best) (out[key(...pos)] ||= []).push(m);
    return out;
  };

  if (g.chainPiece) {
    const [r, c] = g.chainPiece;
    const { moves, isCapture } = getMovesForPiece(g.board, r, c, g.board[r][c]);
    if (!isCapture) return {};
    return keepLongest(moves.filter(m => m.captured.length).map(m => [[r, c], m]));
  }

  const captures = [], quiets = {};
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = g.board[r][c];
    if (!((g.turn === WHITE && p > 0) || (g.turn === BLACK && p < 0))) continue;
    for (const m of getMovesForPiece(g.board, r, c, p).moves) {
      if (m.captured.length) captures.push([[r, c], m]);
      else (quiets[key(r, c)] ||= []).push(m);
    }
  }
  return captures.length ? keepLongest(captures) : quiets;
}

export function isForcedCapture(legal) {
  return Object.values(legal).some(ms => ms.some(m => m.captured.length));
}

export function makeMove(g, start, move) {
  const [r, c] = start, [tr, tc] = move.to;
  const piece = g.board[r][c];
  g.board[tr][tc] = piece;
  g.board[r][c] = EMPTY;
  for (const [cr, cc] of move.captured) g.board[cr][cc] = EMPTY;

  let promoted = false;
  if (piece === WHITE && tr === 0) { g.board[tr][tc] = WHITE_KING; promoted = true; }
  else if (piece === BLACK && tr === 7) { g.board[tr][tc] = BLACK_KING; promoted = true; }
  g.moveHistory.push([[r, c], [tr, tc]]);

  // Zincirleme alma: dama olan taşın zinciri biter.
  if (move.captured.length && !promoted && getMovesForPiece(g.board, tr, tc, g.board[tr][tc]).isCapture) {
    g.chainPiece = [tr, tc];
    return;
  }
  g.chainPiece = null;
  g.turn = g.turn === WHITE ? BLACK : WHITE;
  checkWinner(g);
}

// Siyah için pozitif, beyaz için negatif. Taş 10, dama 50.
export function evaluate(g) {
  let s = 0;
  for (const row of g.board) for (const p of row) {
    if (!p) continue;
    const v = Math.abs(p) === 1 ? 10 : 50;
    s += p < 0 ? v : -v;
  }
  return s;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function minimax(g, depth, alpha, beta, maximizing) {
  if (depth === 0 || g.winner) return [evaluate(g), null];
  const legal = getAllLegalMoves(g);
  const all = [];
  for (const [k, ms] of Object.entries(legal)) for (const m of ms) all.push([k.split(',').map(Number), m]);
  if (!all.length) return [evaluate(g), null];
  shuffle(all);
  all.sort((a, b) => (b[1].captured.length ? 1 : 0) - (a[1].captured.length ? 1 : 0));

  let best = null;
  let bestScore = maximizing ? -Infinity : Infinity;
  for (const [start, m] of all) {
    const ng = cloneGame(g);
    makeMove(ng, start, m);
    const [score] = minimax(ng, depth - 1, alpha, beta, ng.turn === BLACK);
    if (maximizing ? score > bestScore : score < bestScore) { bestScore = score; best = [start, m]; }
    if (maximizing) alpha = Math.max(alpha, score); else beta = Math.min(beta, score);
    if (beta <= alpha) break;
  }
  return [bestScore, best];
}

export function bestMove(g, depth) {
  return minimax(g, depth, -Infinity, Infinity, g.turn === BLACK)[1];
}

export const toNotation = (r, c) => String.fromCharCode(97 + c) + (8 - r);
