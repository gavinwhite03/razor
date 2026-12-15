"""Stockfish wrapper: full MultiPV sweeps, best line and null-move threats (HANDOFF 5.2, 5.9).

Use as a context manager so the engine process is always closed:

    with Engine() as eng:
        sweep = eng.analyse_all_moves(board, Limit(depth=14))
"""

from __future__ import annotations

from dataclasses import dataclass

import chess
import chess.engine

from . import config
from .winprob import score_to_win


@dataclass(frozen=True)
class Limit:
    """Depth OR time budget for one search (whichever is set; both = stop at the first)."""

    depth: int | None = None
    time: float | None = None

    def to_engine(self) -> chess.engine.Limit:
        return chess.engine.Limit(depth=self.depth, time=self.time)


@dataclass(frozen=True)
class Threat:
    move: chess.Move
    san: str
    gain: float  # opponent win% gained if the mover "passed"


def pov_win(score: chess.engine.PovScore, color: chess.Color) -> float:
    """Win% (0-100) for ``color`` from an engine score."""
    s = score.pov(color)
    if s.is_mate():
        mate = s.mate()
        # mate == 0 means the side to move is already mated (only seen for terminal positions).
        return score_to_win(mate=mate if mate else -1)
    return score_to_win(cp=s.score())


def terminal_win_white(board: chess.Board) -> float | None:
    """White win% for a finished position (mate/stalemate/draw), else None."""
    outcome = board.outcome(claim_draw=False)
    if outcome is None:
        return None
    if outcome.winner is None:
        return 50.0
    return 100.0 if outcome.winner == chess.WHITE else 0.0


class Engine:
    def __init__(self, path: str | None = None, threads: int | None = None, hash_mb: int | None = None):
        self.path = path or config.STOCKFISH_PATH
        self._threads = threads or config.ENGINE_THREADS
        self._hash = hash_mb or config.ENGINE_HASH_MB
        self._eng: chess.engine.SimpleEngine | None = None

    # --- lifecycle -----------------------------------------------------------
    def __enter__(self) -> Engine:
        self.open()
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def open(self) -> None:
        if self._eng is None:
            self._eng = chess.engine.SimpleEngine.popen_uci(self.path)
            self._eng.configure({"Threads": self._threads, "Hash": self._hash})

    def close(self) -> None:
        if self._eng is not None:
            self._eng.quit()
            self._eng = None

    @property
    def eng(self) -> chess.engine.SimpleEngine:
        if self._eng is None:
            self.open()
        assert self._eng is not None
        return self._eng

    @property
    def version(self) -> str:
        return self.eng.id.get("name", "Stockfish")

    # --- searches ------------------------------------------------------------
    def analyse_all_moves(
        self,
        board: chess.Board,
        limit: Limit,
        prescreen: Limit | None = None,
        keep: tuple[str, ...] = (),
    ) -> dict[str, float]:
        """Mover win% after every legal move: {uci: win%}.

        Without ``prescreen``: one MultiPV search over all legal moves at ``limit``.
        With ``prescreen`` (two-stage, much faster): every move is scored at the shallow
        ``prescreen`` limit, then only candidates within PRESCREEN_MARGIN win% of the shallow
        best (plus any ``keep`` moves, e.g. the move played) are re-searched at ``limit``.
        Moves left at shallow scores are far below the best, so they cannot change
        holds/winning counts; their exact values are approximate.
        """
        legal = list(board.legal_moves)
        if not legal:
            return {}
        if prescreen is None:
            return self._multipv(board, legal, limit)
        shallow = self._multipv(board, legal, prescreen)
        top = max(shallow.values())
        cands = [m for m in legal if shallow[m.uci()] >= top - config.PRESCREEN_MARGIN or m.uci() in keep]
        return {**shallow, **self._multipv(board, cands, limit)}

    def _multipv(self, board: chess.Board, moves: list[chess.Move], limit: Limit) -> dict[str, float]:
        """One MultiPV search restricted to ``moves``; every one of them gets a score."""
        infos = self.eng.analyse(board, limit.to_engine(), multipv=len(moves), root_moves=moves)
        mover = board.turn
        out: dict[str, float] = {}
        for info in infos:
            pv = info.get("pv")
            if pv and "score" in info:
                out[pv[0].uci()] = pov_win(info["score"], mover)
        # Stockfish can return fewer lines than requested (e.g. a time limit hit first).
        # Score any missing move on its own so every legal move has a value.
        missing = [m for m in moves if m.uci() not in out]
        for m in missing:
            info = self.eng.analyse(board, limit.to_engine(), root_moves=[m])
            out[m.uci()] = pov_win(info["score"], mover)
        return out

    def best_line(self, board: chess.Board, limit: Limit) -> tuple[chess.Move | None, float]:
        """(best move, White win%) for the position. Terminal positions need no search."""
        term = terminal_win_white(board)
        if term is not None:
            return None, term
        info = self.eng.analyse(board, limit.to_engine())
        pv = info.get("pv") or [None]
        return pv[0], pov_win(info["score"], chess.WHITE)

    def null_move_threat(self, board: chess.Board, win_white_now: float, limit: Limit) -> Threat | None:
        """What would the opponent do if the mover passed? (HANDOFF 5.9)

        Skipped when the mover is in check (a null move would be illegal). Returns the
        opponent's best reply if it improves their win% by >= THREAT_MIN over ``win_white_now``.
        """
        if board.is_check() or board.is_game_over():
            return None
        opp = not board.turn
        passed = board.copy(stack=False)
        passed.push(chess.Move.null())
        # Rebuild from FEN so no null move sits in the move stack sent to the engine.
        null_board = chess.Board(passed.fen())
        if not any(null_board.legal_moves):
            return None
        info = self.eng.analyse(null_board, limit.to_engine())
        pv = info.get("pv")
        if not pv:
            return None
        opp_now = win_white_now if opp == chess.WHITE else 100.0 - win_white_now
        gain = pov_win(info["score"], opp) - opp_now
        if gain < config.THREAT_MIN:
            return None
        return Threat(move=pv[0], san=null_board.san(pv[0]), gain=round(gain, 1))
