# Rastgele oyunlar oynatıp her pozisyonda Python motorunun yasal hamlelerini JSON olarak yazar.
# tests/dama_parity.test.mjs bu çıktıyı web/dama-engine.js ile karşılaştırır.
import json
import os
import random
import sys
import types

sys.modules.setdefault("pygame", types.ModuleType("pygame"))  # motor GUI'siz test edilir
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from turkish_draughts import TurkishDraughtsGame  # noqa: E402

random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
positions = []
for _ in range(int(sys.argv[2]) if len(sys.argv) > 2 else 40):
    game = TurkishDraughtsGame()
    for _ in range(200):
        legal = game.get_all_legal_moves(game.turn)
        positions.append({
            "board": [row[:] for row in game.board],
            "turn": game.turn,
            "chain": list(game.chain_piece) if game.chain_piece else None,
            "legal": sorted(
                f"{r},{c}>{m['to'][0]},{m['to'][1]}x" + ";".join(f"{a},{b}" for a, b in m["captured"])
                for (r, c), ms in legal.items() for m in ms
            ),
        })
        if game.winner or not legal:
            break
        start = random.choice(list(legal))
        game.make_move(start, random.choice(legal[start]))
print(json.dumps(positions))
