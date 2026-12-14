"""PGN -> GameAnalysis JSON. Imported by both the pipeline (hero export) and the API.

M0 only provides:
- ``load_schema`` / ``validate``: check any GameAnalysis dict against the shared schema.
- ``build_dummy``: replay a PGN with python-chess and fill neutral placeholder values, so the
  frontend has a schema-valid file to render before the engine work exists (M1).

Run ``python -m razor_pipeline.analyze_game --dummy`` to (re)write the web dummy file.
"""

from __future__ import annotations

import argparse
import io
import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import chess
import chess.pgn
import jsonschema

from . import config


@lru_cache(maxsize=1)
def load_schema() -> dict[str, Any]:
    return json.loads(config.SCHEMA_PATH.read_text(encoding="utf-8"))


def validate(analysis: dict[str, Any]) -> None:
    """Raise ``jsonschema.ValidationError`` if ``analysis`` breaks the contract."""
    jsonschema.validate(analysis, load_schema())


def read_pgn(pgn_text: str) -> chess.pgn.Game:
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if game is None:
        raise ValueError("no game found in PGN")
    if game.errors:
        raise ValueError(f"illegal or unparsable moves: {game.errors[0]}")
    return game


def _rating(headers: chess.pgn.Headers, key: str) -> int | None:
    try:
        return int(headers.get(key, ""))
    except ValueError:
        return None


def build_dummy(pgn_text: str, game_id: str) -> dict[str, Any]:
    """Schema-valid GameAnalysis with real positions/moves and neutral metric values."""
    game = read_pgn(pgn_text)
    h = game.headers
    board = game.board()
    plies: list[dict[str, Any]] = []
    for i, move in enumerate(game.mainline_moves()):
        san = board.san(move)
        plies.append(
            {
                "ply": i,
                "fen": board.fen(),
                "san": san,
                "uci": move.uci(),
                "side": "w" if board.turn == chess.WHITE else "b",
                "win_white": 50.0,
                "best_move": {"uci": move.uci(), "san": san},
                "legal_moves": board.legal_moves.count(),
                "holds_count": 1,
                "winning_count": 0,
                "label": None,
                "sharpness": 0.0,
                "blunder_risk": 0.0,
                "tension": 0.0,
                "played_drop": 0.0,
                "classification": "best",
                "findability": None,
                "danger": {"w": [], "b": []},
                "hanging": [],
                "threat": None,
                "pressure": {"attack": [], "defend": []},
                "clock": None,
            }
        )
        board.push(move)

    return {
        "meta": {
            "id": game_id,
            "white": {"name": h.get("White", "?"), "rating": _rating(h, "WhiteElo")},
            "black": {"name": h.get("Black", "?"), "rating": _rating(h, "BlackElo")},
            "event": h.get("Event", "?"),
            "date": h.get("Date"),
            "result": h.get("Result", "*"),
            "source_url": None,
            "has_clocks": False,
            "model_variant": "no_clock",
            "model_is_placeholder": True,
            "ratings_clamped": False,
            "engine": {"name": "none", "version": "dummy", "depth_best": None, "depth_sweep": None},
            "razor_version": config.RAZOR_VERSION,
            "final_fen": board.fen(),
        },
        "plies": plies,
        "turning_points": [],
    }


def _write(analysis: dict[str, Any], path: Path) -> None:
    validate(analysis)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(analysis, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {path} ({len(analysis['plies'])} plies)")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dummy", action="store_true", help="write web/public/data/dummy_game_analysis.json")
    args = ap.parse_args()
    if args.dummy:
        pgn = config.HERO_PGN_PATH.read_text(encoding="utf-8")
        _write(build_dummy(pgn, "dummy_kasparov_topalov_1999"),
               config.WEB_DATA_DIR / "dummy_game_analysis.json")
    else:
        ap.error("full analysis arrives in M1; use --dummy for now")


if __name__ == "__main__":
    main()
