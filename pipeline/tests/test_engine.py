import shutil
from pathlib import Path

import chess
import pytest

from razor_pipeline import config
from razor_pipeline.engine import Engine, Limit

HAS_STOCKFISH = Path(config.STOCKFISH_PATH).is_file() or shutil.which(config.STOCKFISH_PATH) is not None
needs_engine = pytest.mark.skipif(not HAS_STOCKFISH, reason="Stockfish binary not available")


class ExplodingEngine(Engine):
    """Any search call fails: proves a code path never touches the engine."""

    @property
    def eng(self):
        raise AssertionError("engine should not be called")


def test_null_move_threat_skipped_when_in_check():
    board = chess.Board("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1")  # white king in check from e2 rook
    assert board.is_check()
    assert ExplodingEngine().null_move_threat(board, 10.0, Limit(depth=1)) is None


@pytest.fixture(scope="module")
def eng():
    with Engine(threads=1, hash_mb=16) as e:
        yield e


@needs_engine
def test_sweep_scores_every_legal_move(eng):
    board = chess.Board()
    sweep = eng.analyse_all_moves(board, Limit(depth=6))
    assert set(sweep) == {m.uci() for m in board.legal_moves}
    assert all(0 <= v <= 100 for v in sweep.values())


@needs_engine
def test_mate_in_one_is_found(eng):
    board = chess.Board("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1")  # Ra8#
    move, win_white = eng.best_line(board, Limit(depth=8))
    assert move == chess.Move.from_uci("a1a8") and win_white == 100.0
    sweep = eng.analyse_all_moves(board, Limit(depth=6))
    assert sweep["a1a8"] == 100.0


@needs_engine
def test_null_move_finds_mate_threat(eng):
    # Black to move, material equal. If Black passed, White would play Ra8#.
    board = chess.Board("6k1/5ppp/8/8/8/8/1r6/R5K1 b - - 0 1")  # equal material, back rank weak
    _, now = eng.best_line(board, Limit(depth=10))
    threat = eng.null_move_threat(board, now, Limit(depth=8))
    assert threat is not None and threat.move.uci() == "a1a8"


@needs_engine
def test_prescreen_sweep_still_scores_every_move(eng):
    board = chess.Board("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4")
    sweep = eng.analyse_all_moves(board, Limit(depth=8), prescreen=Limit(depth=4), keep=("a2a3",))
    assert set(sweep) == {m.uci() for m in board.legal_moves}
    assert max(sweep, key=sweep.get) == "h5f7"
