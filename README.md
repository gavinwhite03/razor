# Razor

> **How sharp is this position?**

Razor is a broadcast-style overlay layer that helps non-chess players follow a game. It turns engine analysis and a trained blunder-risk model into simple visuals: win probability, tension, "only move" moments, danger zones, threats and piece pressure.

See [HANDOFF.md](HANDOFF.md) for the full brief and milestone plan.

## Layout

| Folder | What |
|---|---|
| `schema/` | `game_analysis.schema.json`: the per-move data contract (source of truth) |
| `pipeline/` | Python: win%, engine/Maia wrappers, board features, model training, hero export |
| `api/` | FastAPI service for "try any game" |
| `web/` | React + Vite + TypeScript project page. `web/src/razor/` is self-contained |

## Setup

Requires Python 3.12 (Maia-2 supports 3.10–3.12) and Node 20+.

```bash
# Python (one venv for pipeline + api)
py -3.12 -m venv .venv
.venv/Scripts/activate            # Windows; use `source .venv/bin/activate` elsewhere
pip install -e "pipeline[dev]" -e "api[dev]"
pytest pipeline/tests api/tests

# Web
cd web
npm install
npm run gen:types                 # schema -> src/razor/types/gameAnalysis.ts
npm run dev
npm run build
```

Heavy extras (Stockfish binary, Maia-2, LightGBM, SHAP) are optional installs, needed from M1/M3 on:

```bash
pip install -e "pipeline[engine,ml]"
```

## Licences and credits

- **Stockfish** (GPL-3): run server-side only, not bundled in the frontend.
- **python-chess** (GPL-3): used by the Python pipeline and API. This repo is public.
- **Maia-2** (MIT): human move probabilities.
- **chess.js** (BSD-2) in the frontend. The board is a custom SVG (no Chessground).
- Piece set: see `web/src/razor/board/pieces.tsx` for attribution.
- Data: the [Lichess open database](https://database.lichess.org) (CC0).
