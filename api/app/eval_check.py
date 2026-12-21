"""Cross-check our engine against the evals Lichess already stored in the PGN (HANDOFF section 7).

Our own MultiPV sweep is always run (sharpness needs it). Where Lichess has evals, we compare the
two win% curves and report how many positions disagree by a lot, rather than hiding it.
"""

from __future__ import annotations

import io
from typing import Any

import chess.pgn

from razor_pipeline import config
from razor_pipeline.winprob import score_to_win


def lichess_win_white(pgn: str) -> list[float | None]:
    """White win% from each [%eval] in the PGN, for the position after each move (None if missing)."""
    game = chess.pgn.read_game(io.StringIO(pgn))
    out: list[float | None] = []
    for node in game.mainline() if game else []:
        ev = node.eval()
        if ev is None or node.board().is_game_over():
            out.append(None)
            continue
        w = ev.white()
        out.append(score_to_win(cp=w.score(), mate=w.mate()))
    return out


def eval_check(pgn: str, analysis: dict[str, Any]) -> dict[str, Any] | None:
    """Positions compared and those where Lichess and Razor differ by >= the threshold. None without evals."""
    theirs = lichess_win_white(pgn)
    # Ply i's win_white is the position BEFORE move i; Lichess's eval i is the position AFTER it.
    ours = [p["win_white"] for p in analysis["plies"][1:]] + [analysis["meta"]["final_win_white"]]
    pairs = [(i, t, o) for i, (t, o) in enumerate(zip(theirs, ours, strict=False)) if t is not None]
    if not pairs:
        return None
    flagged = [i + 1 for i, t, o in pairs if abs(t - o) >= config.API_EVAL_CHECK_WIN_PCT]
    return {
        "compared": len(pairs),
        "threshold_win_pct": config.API_EVAL_CHECK_WIN_PCT,
        "disagreements": len(flagged),
        "plies": flagged,  # 1-based index of the position after the move, i.e. ply index in `plies`
    }
