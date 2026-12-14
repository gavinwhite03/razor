"""Centipawn -> win% conversion (HANDOFF 5.1). Implemented in M0 because it is tiny and pure."""

from __future__ import annotations

import math

from . import config


def cp_to_win(cp: float) -> float:
    """White's win% (0-100) for a centipawn score from White's perspective."""
    cp = max(-config.CP_CLAMP, min(config.CP_CLAMP, cp))
    return 50 + 50 * (2 / (1 + math.exp(-config.WINPROB_K * cp)) - 1)


def score_to_win(cp: float | None = None, mate: int | None = None) -> float:
    """White's win% from either a cp score or a mate score (positive = White mates)."""
    if mate is not None:
        return 100.0 if mate > 0 else 0.0
    if cp is None:
        raise ValueError("need cp or mate")
    return cp_to_win(cp)


def mover_win(win_white: float, side: str) -> float:
    """Convert White-POV win% to the side-to-move's POV ('w' or 'b')."""
    return win_white if side == "w" else 100.0 - win_white
