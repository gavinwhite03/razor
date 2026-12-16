"""Holds/winning counts, sharpness, labels, move classification and turning points (HANDOFF 5.3-5.6).

Everything here is pure (no engine), so it is unit-tested on hand-made numbers.
All win% values are 0-100 from the MOVER's point of view unless named ``*_white``.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

from . import config


@dataclass(frozen=True)
class MoveSpread:
    """Summary of how the mover's legal moves score."""

    best: float              # highest mover win% after any legal move
    second: float | None     # second-highest (None when only one legal move)
    n: int                   # number of legal moves
    holds_count: int         # moves within HOLD_MARGIN of best
    winning_count: int       # moves leaving the mover >= WIN_THRESHOLD

    @property
    def best_minus_second(self) -> float:
        return 0.0 if self.second is None else self.best - self.second


def move_spread(afters: Sequence[float]) -> MoveSpread:
    """``afters``: mover win% after each legal move (any order)."""
    if not afters:
        raise ValueError("position has no legal moves")
    ordered = sorted(afters, reverse=True)
    best = ordered[0]
    return MoveSpread(
        best=best,
        second=ordered[1] if len(ordered) > 1 else None,
        n=len(ordered),
        holds_count=sum(a >= best - config.HOLD_MARGIN for a in ordered),
        winning_count=sum(a >= config.WIN_THRESHOLD for a in ordered),
    )


def is_only_move(s: MoveSpread) -> bool:
    """Exactly one move must be found here (used by the forced line).

    A side that is winning (best >= WIN_THRESHOLD) needs only to STAY winning, so the test is
    "exactly one move keeps the win": a move that drops 85% to 74% fails the hold margin but
    still wins, and is no blunder. Otherwise the test is "exactly one move holds".
    A single legal move is never an only-move: there is nothing to find.
    """
    if s.n <= 1:
        return False
    if s.best >= config.WIN_THRESHOLD:
        return s.winning_count == 1
    return s.holds_count == 1


def sharpness(holds_count: int, n: int) -> float:
    """100 when one move holds, 0 when every move holds (HANDOFF 5.4)."""
    if n <= 1:
        return 100.0
    return 100.0 * (1 - math.log(holds_count) / math.log(n))


def spotlight_label(s: MoveSpread) -> str | None:
    """Terse numeric label (HANDOFF 5.3), rules checked in order.

    Deviations from the brief, both to avoid meaningless labels:
    - a forced move (n == 1) gets no label: there is no choice to spotlight;
    - "k of N hold" is skipped when every move holds (k == N).
    """
    if s.n <= 1:
        return None
    if s.winning_count == 1 and s.best >= config.WIN_THRESHOLD:
        return "1 winning move"
    if s.holds_count == 1:
        return "1 move holds"
    if s.holds_count <= config.SPOTLIGHT_MAX and s.holds_count < s.n:
        return f"{s.holds_count} of {s.n} hold"
    return None


SPOTLIGHT_LABELS = ("1 winning move", "1 move holds")


def is_spotlight(label: str | None) -> bool:
    """The "only move" spotlight fires on label rules 1 and 2."""
    return label in SPOTLIGHT_LABELS


def good_moves(sweep: dict[str, float]) -> list[str]:
    """The moves that "work" here, for human odds (same test as is_only_move).

    A side that is winning (best >= WIN_THRESHOLD) needs only to stay winning: every move that
    keeps it >= WIN_THRESHOLD works. Otherwise every move within HOLD_MARGIN of the best works.
    Where one move stands alone this is just the best move.
    """
    if not sweep:
        return []
    best = max(sweep.values())
    if best >= config.WIN_THRESHOLD:
        return [u for u, w in sweep.items() if w >= config.WIN_THRESHOLD]
    return [u for u, w in sweep.items() if w >= best - config.HOLD_MARGIN]


def classify(played_drop: float) -> str:
    """Bucket the mover win% lost by the move played (HANDOFF 5.5)."""
    if played_drop >= config.BLUNDER_DROP:
        return "blunder"
    if played_drop >= config.MISTAKE_DROP:
        return "mistake"
    if played_drop >= config.INACCURACY_DROP:
        return "inaccuracy"
    if played_drop >= config.GOOD_DROP:
        return "good"
    return "best"


def placeholder_blunder_risk(sharp: float) -> float:
    """Sharpness-only logistic stand-in for the M3 model. Flagged in meta.model_is_placeholder."""
    return 1.0 / (1.0 + math.exp(-config.PLACEHOLDER_A * (sharp - config.PLACEHOLDER_MID)))


def turning_points(win_white_by_position: Sequence[float]) -> list[int]:
    """Plies whose move caused the largest win% swings.

    ``win_white_by_position[i]`` is White's win% before ply i; the list has one extra
    final entry for the position after the last move. Returns up to TURNING_POINTS_MAX ply
    indices with |swing| >= TURNING_POINT_MIN_SWING, in game order.
    """
    swings = [
        (abs(win_white_by_position[i + 1] - win_white_by_position[i]), i)
        for i in range(len(win_white_by_position) - 1)
    ]
    big = [s for s in swings if s[0] >= config.TURNING_POINT_MIN_SWING]
    big.sort(reverse=True)
    return sorted(i for _, i in big[: config.TURNING_POINTS_MAX])
