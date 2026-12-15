// node tests/dama_parity.test.mjs — JS motorunun Python motoruyla aynı yasal hamleleri ürettiğini doğrular.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { getAllLegalMoves, makeMove, newGame, bestMove } from '../web/dama-engine.js';

const here = new URL('.', import.meta.url).pathname;
let total = 0;
for (const seed of [1, 2, 3]) {
  const positions = JSON.parse(execFileSync('python3', [here + 'dama_parity.py', String(seed), '40'], { maxBuffer: 1 << 28 }));
  for (const p of positions) {
    const g = { board: p.board, turn: p.turn, chainPiece: p.chain, winner: null, moveHistory: [] };
    const js = Object.entries(getAllLegalMoves(g))
      .flatMap(([k, ms]) => ms.map(m => `${k}>${m.to.join(',')}x${m.captured.map(x => x.join(',')).join(';')}`))
      .sort();
    assert.deepEqual(js, p.legal);
    total++;
  }
}

// AI her zaman yasal bir hamle seçer.
const g = newGame();
for (let i = 0; i < 30 && !g.winner; i++) {
  const mv = bestMove(g, 3);
  if (!mv) break;
  const legal = getAllLegalMoves(g)[mv[0].join(',')];
  assert.ok(legal && legal.some(m => JSON.stringify(m) === JSON.stringify(mv[1])));
  makeMove(g, mv[0], mv[1]);
}
console.log(`OK: ${total} pozisyon Python ile aynı`);
