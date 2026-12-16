"""Per-position model features (HANDOFF 6.2), shared by training (dataset.py) and inference
(risk_model.py via analyze_game.py), so a feature is computed the same way everywhere.

All features are from the MOVER's point of view, for the position BEFORE the move.
"""

from __future__ import annotations

from dataclasses import dataclass

import chess

from . import board_features as bf
from . import metrics

CLOCK_FEATURES = ["time_control_base", "increment", "clock_seconds", "clock_fraction", "opponent_clock_fraction"]
BASE_FEATURES = [
    "mover_rating",
    "rating_diff",
    "ply",
    "game_phase",
    "mover_win_before",
    "sharpness",
    "holds_count",
    "legal_moves",
    "best_minus_second",
    "in_check",
    "material_balance",
    "king_danger_self",
    "king_danger_opp",
    "hanging_pieces_self",
]
FEATURES = {
    "with_clock": BASE_FEATURES + CLOCK_FEATURES,
    "no_clock": BASE_FEATURES,
}


@dataclass(frozen=True)
class ClockState:
    base: float
    inc: float
    mover: float      # mover's remaining seconds before the move
    opponent: float


def game_phase(board: chess.Board) -> int:
    """0 opening, 1 middlegame, 2 endgame, from non-pawn material (queens/rooks/minors)."""
    weights = {chess.QUEEN: 4, chess.ROOK: 2, chess.BISHOP: 1, chess.KNIGHT: 1}
    phase = sum(w * len(board.pieces(pt, c)) for pt, w in weights.items() for c in chess.COLORS)
    # Start position = 24. Many pieces + early ply -> opening.
    if phase >= 20 and board.fullmove_number <= 12:
        return 0
    return 1 if phase > 8 else 2


def position_features(
    board: chess.Board,
    spread: metrics.MoveSpread,
    mover_win_before: float,
    mover_rating: float,
    opponent_rating: float,
    ply: int,
    clock: ClockState | None,
) -> dict[str, float]:
    mover = board.turn
    out: dict[str, float] = {
        "mover_rating": float(mover_rating),
        "rating_diff": float(mover_rating - opponent_rating),
        "ply": float(ply),
        "game_phase": float(game_phase(board)),
        "mover_win_before": float(mover_win_before),
        "sharpness": metrics.sharpness(spread.holds_count, spread.n),
        "holds_count": float(spread.holds_count),
        "legal_moves": float(spread.n),
        "best_minus_second": float(spread.best_minus_second),
        "in_check": float(board.is_check()),
        "material_balance": float(bf.material_balance(board, mover)),
        "king_danger_self": bf.king_danger(board, mover),
        "king_danger_opp": bf.king_danger(board, not mover),
        "hanging_pieces_self": float(len(bf.hanging_pieces(board, mover))),
    }
    if clock is not None:
        out.update(
            {
                "time_control_base": clock.base,
                "increment": clock.inc,
                "clock_seconds": clock.mover,
                "clock_fraction": clock.mover / clock.base if clock.base else 0.0,
                "opponent_clock_fraction": clock.opponent / clock.base if clock.base else 0.0,
            }
        )
    return out
