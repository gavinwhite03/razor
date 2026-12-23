# Razor

**Chess broadcasts that casual fans can follow.**

Top-level chess is thrilling to watch, if you already know chess. Razor is a broadcast overlay that makes elite games easy to follow without knowing the game. It shows who's winning, what just happened and why it matters, and calls each moment out on the board as it happens: sacrifices, only-moves, threats, exposed kings and weak squares.

At its heart is a new metric, **sharpness**. An engine's evaluation tells you who's better. It doesn't tell you how hard it is for a human to *stay* better. Sharpness measures that: how much a strong player is expected to lose in a position.

![Razor on Kasparov vs Topalov, 1999: 24.Rxd4, a rook sacrifice with the game level and sharpness at 76](docs/kasparov-topalov-rxd4.webp)

*Kasparov vs Topalov, Wijk aan Zee 1999. With 24.Rxd4, Kasparov gives up a rook with the game dead level. The sharpness graph turns red and stays red almost to the end: every move after it is a trap for a human.*

## What you see

- **Win probability.** Stockfish's evaluation, shown as each side's winning chances.
- **Sharpness graph.** One bar per turn across the whole game: the harder the decision, the taller the graph, and red means razor-sharp. Click it to jump.
- **Human odds.** How often a player at a given rating would find a move that keeps the position. For your own games, it's measured at each player's own rating.
- **Board callouts.** One story at a time, so the board never gets cluttered: sacrifices, plans played, only-moves, threats, king danger, weak squares and outposts.
- **Game guides.** The opening with master-level stats, middlegame plans and an endgame outlook.
- **Try any game.** Paste a Lichess link or a PGN, and it's analysed the same way as the hero game.

## How sharpness is calculated

1. **Score every move.** Stockfish 19 screens every legal move at a shallow depth, then re-searches the ones within 30 points of the best more deeply. Each score becomes a win % for the player to move:
   `win = 50 + 50 × (2 / (1 + e^(−0.00368208 × cp)) − 1)`
2. **Model the human.** Maia-2, a neural network trained on millions of human games, gives the probability `p(m)` that a player at a given rating picks each move `m`.
3. **Expected loss.** Weight each move's cost by how likely a human is to play it:
   `loss = Σ p(m) × max(0, best − win(m) − 2)`
   The 2 points of slack keep tiny engine differences between near-equal moves from counting.
4. **Put it on a 0–100 scale.**
   `sharpness = 100 × (1 − e^(−loss / 15))`
   The graph turns red at 70, where a strong player is expected to give away about 18% of their winning chances.
5. **Obvious moves stay easy.** If a lower-rated player would find a good move more reliably, their odds are used instead, as long as that never makes the position look sharper. So a must-play recapture isn't scored as hard just because the model spreads its guesses.
6. **Per turn, not per half-move.** A turn's sharpness is the hardest real decision in it. Forced moves and positions where every move holds don't count.

Alongside sharpness, a LightGBM model trained on Lichess games estimates **blunder risk**: the chance the player to move blunders in this position.

## How it's built

| Folder | What |
|---|---|
| `schema/` | `game_analysis.schema.json`: the per-move data contract, and the source of truth for every layer |
| `pipeline/` | Python: Stockfish and Maia-2 wrappers, win %, sharpness, board features, the blunder model and the hero-game export |
| `api/` | FastAPI service behind "Try any game": queues jobs, caches results and cross-checks against Lichess's own evaluations |
| `web/` | React + Vite + TypeScript page. The overlay itself lives in `web/src/razor/` and is self-contained |

## Running it locally

Requires Python 3.12 (Maia-2 supports 3.10–3.12) and Node 20+.

```bash
# Python: one venv for the pipeline and the API
py -3.12 -m venv .venv
.venv/Scripts/activate            # Windows; use `source .venv/bin/activate` elsewhere
pip install -e "pipeline[dev,engine,ml]" -e "api[dev]"
pytest pipeline/tests api/tests

# Web
cd web
npm install
npm run gen:types                 # schema -> src/razor/types/gameAnalysis.ts
npm run dev
```

The analysis needs a Stockfish binary: set `RAZOR_STOCKFISH`, unzip one into `pipeline/bin/`, or put `stockfish` on your PATH.

To analyse your own games from the page, start the API (the page looks for it on port 8010; set `VITE_RAZOR_API` to point it elsewhere):

```bash
python -m uvicorn app.main:app --app-dir api --port 8010
```

Or analyse a PGN from the command line:

```bash
python -m razor_pipeline.analyze_game --pgn game.pgn --out game.json
```

## Licences and credits

- **Stockfish** (GPL-3): run on the server only, never bundled in the frontend.
- **python-chess** (GPL-3): used by the pipeline and the API. This repo is public.
- **Maia-2** (MIT): human move probabilities.
- **chess.js** (BSD-2) in the frontend. The board is a custom SVG.
- Piece set: see `web/src/razor/board/pieces.tsx` for attribution.
- Data: the [Lichess open database](https://database.lichess.org) (CC0). Master-level opening stats come from the Lichess opening explorer.
