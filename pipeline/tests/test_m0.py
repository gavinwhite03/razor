import chess
import jsonschema
import pytest

from razor_pipeline import analyze_game, config
from razor_pipeline.winprob import cp_to_win, mover_win, score_to_win


def test_winprob_symmetry_and_known_values():
    assert cp_to_win(0) == pytest.approx(50.0)
    assert cp_to_win(100) + cp_to_win(-100) == pytest.approx(100.0)
    assert cp_to_win(100) == pytest.approx(59.1, abs=0.1)      # Lichess: +1.00 ~ 59%
    assert cp_to_win(5000) == cp_to_win(config.CP_CLAMP)          # clamped


def test_mate_scores_and_mover_pov():
    assert score_to_win(mate=3) == 100.0
    assert score_to_win(mate=-1) == 0.0
    assert mover_win(63.0, "b") == pytest.approx(37.0)


def test_hero_pgn_replays_legally_and_ends_white_winning():
    game = analyze_game.read_pgn(config.HERO_PGN_PATH.read_text(encoding="utf-8"))
    moves = list(game.mainline_moves())
    assert len(moves) == 87                                       # 44.Qa7 is White's 44th move
    board = game.end().board()
    assert game.headers["Result"] == "1-0"
    assert board.turn == chess.BLACK and not board.is_game_over()
    # 24.Rxd4 (ply 46) is the rook sacrifice at the heart of the demo
    assert game.board().variation_san(moves).find("24. Rxd4") != -1


def test_dummy_analysis_matches_schema():
    pgn = config.HERO_PGN_PATH.read_text(encoding="utf-8")
    analysis = analyze_game.build_dummy(pgn, "t")
    analyze_game.validate(analysis)
    assert analysis["plies"][46]["san"] == "Rxd4"
    assert analysis["plies"][46]["side"] == "w"


def test_schema_rejects_bad_ply():
    pgn = config.HERO_PGN_PATH.read_text(encoding="utf-8")
    analysis = analyze_game.build_dummy(pgn, "t")
    analysis["plies"][0]["side"] = "x"
    with pytest.raises(jsonschema.ValidationError):
        analyze_game.validate(analysis)
