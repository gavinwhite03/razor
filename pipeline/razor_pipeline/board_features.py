"""Static board features: danger zones, hanging pieces, material (HANDOFF 5.8, 5.10).

Pure python-chess, no engine. Danger zones use "effective" attackers (see effective_attackers):
pinned pieces only count along their pin line, and pieces lined up behind a friendly attacker
(x-ray batteries, e.g. a queen behind a rook) count too. Hanging pieces use direct attacks.
"""

from __future__ import annotations

import chess

from . import config

COLOR_KEY = {chess.WHITE: "w", chess.BLACK: "b"}


def _weight(piece: chess.Piece) -> int:
    return config.PIECE_WEIGHT[piece.symbol().lower()]


def _value(piece: chess.Piece) -> int:
    return config.PIECE_VALUE[piece.symbol().lower()]


def effective_attackers(board: chess.Board, color: chess.Color, square: chess.Square) -> list[chess.Square]:
    """Pieces of ``color`` that can really bring force to ``square``.

    * X-rays: attackers are found in waves. After each wave, those pieces are lifted off a copy
      of the occupancy, which reveals sliders standing behind them on the same line (a rook
      behind a rook, a queen behind a bishop, a bishop behind a pawn). Only ``color``'s own pieces
      are lifted, so an enemy piece in the way still blocks.
    * Pins: a piece pinned to its own king counts only if ``square`` lies on its pin line
      (it can still move along the pin, never off it).
    """
    occupied = board.occupied
    found: list[chess.Square] = []
    seen = 0
    while True:
        wave = board.attackers_mask(color, square, occupied) & board.occupied_co[color] & ~seen
        if not wave:
            break
        seen |= wave
        occupied &= ~wave
        found.extend(chess.scan_forward(wave))
    return [sq for sq in found if not board.is_pinned(color, sq) or square in board.pin(color, sq)]


def _weighted(board: chess.Board, color: chess.Color, square: chess.Square, *, skip_king: bool) -> int:
    total = 0
    for sq in effective_attackers(board, color, square):
        piece = board.piece_at(sq)
        if piece is None or (skip_king and piece.piece_type == chess.KING):
            continue
        total += _weight(piece)
    return total


def king_zone(board: chess.Board, color: chess.Color) -> list[chess.Square]:
    king = board.king(color)
    if king is None:
        return []
    return [king, *chess.SquareSet(chess.BB_KING_ATTACKS[king])]


def danger_raw(board: chess.Board, color: chess.Color) -> dict[chess.Square, int]:
    """Weighted enemy attackers minus weighted defenders on each square of ``color``'s king zone.

    Both sides are weighted by PIECE_WEIGHT so the subtraction is in one unit (the brief weights
    attackers only). The king itself is not counted as a defender: it cannot hold a square
    that the enemy attacks.
    """
    out = {}
    for sq in king_zone(board, color):
        att = _weighted(board, not color, sq, skip_king=False)
        dfn = _weighted(board, color, sq, skip_king=True)
        if att - dfn > 0:
            out[sq] = att - dfn
    return out


def danger_zones(board: chess.Board) -> dict[str, list[dict]]:
    """Schema shape: {"w": [{"sq", "v"}], "b": [...]}, v normalised to 0-1."""
    result: dict[str, list[dict]] = {}
    for color in (chess.WHITE, chess.BLACK):
        raw = danger_raw(board, color)
        result[COLOR_KEY[color]] = [
            {"sq": chess.square_name(sq), "v": round(min(1.0, d / config.DANGER_NORMALISER), 3)}
            for sq, d in sorted(raw.items())
        ]
    return result


def king_danger(board: chess.Board, color: chess.Color) -> float:
    """Total raw danger around ``color``'s king (model feature)."""
    return float(sum(danger_raw(board, color).values()))


def is_hanging(board: chess.Board, square: chess.Square) -> bool:
    """Attacked more times than defended, or attacked by a lower-value piece. Kings excluded."""
    piece = board.piece_at(square)
    if piece is None or piece.piece_type == chess.KING:
        return False
    attackers = [board.piece_at(s) for s in board.attackers(not piece.color, square)]
    if not attackers:
        return False
    defenders = board.attackers(piece.color, square)
    if len(attackers) > len(defenders):
        return True
    return min(_value(a) for a in attackers if a) < _value(piece)


def hanging_pieces(board: chess.Board, color: chess.Color | None = None) -> list[str]:
    colors = (chess.WHITE, chess.BLACK) if color is None else (color,)
    return [
        chess.square_name(sq)
        for sq, piece in sorted(board.piece_map().items())
        if piece.color in colors and is_hanging(board, sq)
    ]


def material_balance(board: chess.Board, color: chess.Color) -> int:
    """Material of ``color`` minus the opponent's, in PIECE_VALUE units."""
    total = 0
    for piece in board.piece_map().values():
        v = _value(piece)
        total += v if piece.color == color else -v
    return total
