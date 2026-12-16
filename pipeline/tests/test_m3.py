"""M3: ingest filters, position sampling/labels, features, splits and the model round trip."""

from __future__ import annotations

import io

import chess
import chess.pgn
import numpy as np
import pytest

from razor_pipeline import config, features, metrics
from razor_pipeline.dataset import game_positions
from razor_pipeline.lichess_ingest import band_of, classify, raw_games, speed_of
from razor_pipeline.train import split_games

HEADERS = """[Event "Rated Blitz game"]
[Site "https://lichess.org/abcdEFGH"]
[White "a"]
[Black "b"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1700"]
[TimeControl "300+3"]
[Termination "Normal"]
"""
# Quiet plies, then the eval after ply 10 jumps from 0.2 to +9: a Black blunder by label.
MOVES = (
    "1. e4 { [%eval 0.3] [%clk 0:05:00] } 1... e5 { [%eval 0.3] [%clk 0:05:00] } "
    "2. Nf3 { [%eval 0.3] [%clk 0:04:58] } 2... Nc6 { [%eval 0.3] [%clk 0:04:57] } "
    "3. Bc4 { [%eval 0.2] [%clk 0:04:55] } 3... Nf6 { [%eval 0.3] [%clk 0:04:50] } "
    "4. d3 { [%eval 0.2] [%clk 0:04:50] } 4... Be7 { [%eval 0.2] [%clk 0:04:40] } "
    "5. O-O { [%eval 0.2] [%clk 0:04:45] } 5... d6 { [%eval 9.0] [%clk 0:04:30] } "
    "6. Bg5 { [%eval 9.0] [%clk 0:04:44] } 1-0"
)
PGN = HEADERS + "\n" + MOVES + "\n"


def _game() -> chess.pgn.Game:
    return chess.pgn.read_game(io.StringIO(PGN))


def test_speed_and_band():
    assert speed_of("60+0") == "bullet"
    assert speed_of("300+3") == "blitz"
    assert speed_of("600+5") == "rapid"
    assert speed_of("1800+20") == "classical"
    assert speed_of("-") is None
    assert band_of(1199) == 0 and band_of(1200) == 1 and band_of(2450) == 4


def test_classify_filters():
    assert classify(PGN) == (band_of(1600), "blitz")
    assert classify(PGN.replace("[%eval 0.3] ", "").replace("[%eval 0.2] ", "").replace("[%eval 9.0] ", "")) is None
    assert classify(PGN.replace("Rated Blitz", "Casual Blitz")) is None
    assert classify(PGN.replace("300+3", "60+0")) is None


def test_raw_games_splits_stream():
    games = list(raw_games(io.StringIO(PGN + "\n" + PGN)))
    assert len(games) == 2 and all(g.startswith("[Event") for g in games)


def test_positions_labels_and_clocks():
    rows = game_positions(_game(), 0)
    assert [r["ply"] for r in rows] == [9, 10, 11]  # plies 1-8 skipped
    blunder = next(r for r in rows if r["ply"] == 10)
    assert blunder["blunder"] == 1 and blunder["lichess_drop"] >= config.BLUNDER_DROP
    assert all(r["blunder"] == 0 for r in rows if r["ply"] != 10)
    # Black's clock before ply 10 is its clock after ply 8 (4:40); White's after ply 9 (4:45).
    assert blunder["clock_seconds"] == 280 and blunder["opponent_clock"] == 285
    assert blunder["mover_rating"] == 1700 and blunder["opponent_rating"] == 1500
    assert blunder["game_id"] == "abcdEFGH"


def test_position_features_columns():
    board = chess.Board()
    spread = metrics.move_spread([50.0] * 20)
    clock = features.ClockState(base=300, inc=3, mover=150, opponent=300)
    f = features.position_features(board, spread, 50.0, 1500, 1700, 1, clock)
    assert set(features.FEATURES["with_clock"]) <= set(f)
    assert f["clock_fraction"] == 0.5 and f["rating_diff"] == -200 and f["game_phase"] == 0
    no_clock = features.position_features(board, spread, 50.0, 1500, 1700, 1, None)
    assert set(features.FEATURES["no_clock"]) <= set(no_clock) and "clock_seconds" not in no_clock


def test_game_phase_endgame():
    assert features.game_phase(chess.Board("8/5k2/8/8/8/8/4K3/7R w - - 0 60")) == 2


def test_split_is_grouped_by_game():
    ids = np.repeat(np.arange(200), 3)
    split = split_games(ids)
    for g in range(200):
        assert len(set(split[ids == g])) == 1
    assert {"train", "val", "test"} == set(split)


def test_risk_model_roundtrip(tmp_path, monkeypatch):
    lgb = pytest.importorskip("lightgbm")
    IsotonicRegression = pytest.importorskip("sklearn.isotonic").IsotonicRegression  # training extra (ml)

    from razor_pipeline import risk_model

    monkeypatch.setattr(risk_model, "MODELS_DIR", tmp_path)
    risk_model.load.cache_clear()
    cols = features.FEATURES["no_clock"]
    rng = np.random.default_rng(0)
    X = rng.normal(size=(400, len(cols)))
    y = (X[:, cols.index("sharpness")] + rng.normal(scale=0.5, size=400) > 1).astype(int)
    booster = lgb.train({"objective": "binary", "verbose": -1}, lgb.Dataset(X, y), num_boost_round=20)
    iso = IsotonicRegression(out_of_bounds="clip").fit(booster.predict(X), y)
    booster.save_model(str(tmp_path / "risk_no_clock.txt"))
    (tmp_path / "risk_no_clock.calibration.json").write_text(
        __import__("json").dumps({"x": iso.X_thresholds_.tolist(), "y": iso.y_thresholds_.tolist(), "features": cols})
    )
    model = risk_model.load("no_clock")
    got = model.predict_many([dict(zip(cols, row, strict=True)) for row in X[:50]])
    assert np.allclose(got, iso.predict(booster.predict(X[:50])))
    assert all(0 <= p <= 1 for p in got)
    risk_model.load.cache_clear()


def test_mating_move_is_not_a_blunder():
    pgn = HEADERS + "\n" + (
        "1. e4 { [%eval 0.3] [%clk 0:05:00] } 1... e5 { [%eval 0.3] [%clk 0:05:00] } "
        "2. Bc4 { [%eval 0.3] [%clk 0:04:58] } 2... Nc6 { [%eval 0.3] [%clk 0:04:57] } "
        "3. Qh5 { [%eval 0.2] [%clk 0:04:55] } 3... Nf6 { [%eval #1] [%clk 0:04:50] } "
        "4. Nc3 { [%eval #1] [%clk 0:04:50] } 4... d6 { [%eval #1] [%clk 0:04:40] } "
        "5. Qxf7# { [%eval #0] [%clk 0:04:45] } 1-0\n"
    )
    rows = game_positions(chess.pgn.read_game(io.StringIO(pgn)), 0)
    mate = next(r for r in rows if r["ply"] == 9)
    assert mate["blunder"] == 0 and mate["lichess_drop"] <= 0
