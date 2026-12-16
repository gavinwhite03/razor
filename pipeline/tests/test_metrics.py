import pytest

from razor_pipeline import metrics
from razor_pipeline.metrics import move_spread, sharpness, spotlight_label


def test_sharpness_bounds():
    assert sharpness(1, 34) == pytest.approx(100.0)
    assert sharpness(34, 34) == pytest.approx(0.0)
    assert sharpness(1, 1) == 100.0
    assert 0 < sharpness(3, 34) < 100


def test_one_winning_move():
    s = move_spread([85, 55, 50, 40])
    assert (s.holds_count, s.winning_count) == (1, 1)
    assert spotlight_label(s) == "1 winning move"


def test_one_winning_move_beats_holds_rule():
    # 85 vs 68: only one move holds AND only one wins -> rule 1 takes precedence.
    s = move_spread([85, 68, 20])
    assert s.holds_count == 1 and s.winning_count == 1
    assert spotlight_label(s) == "1 winning move"
    s = move_spread([85, 76, 20])  # two hold, two win -> rule 3
    assert spotlight_label(s) == "2 of 3 hold"


def test_one_move_holds_when_losing():
    s = move_spread([30, 10, 5, 2])
    assert s.winning_count == 0
    assert spotlight_label(s) == "1 move holds"


def test_k_of_n_hold_and_none():
    assert spotlight_label(move_spread([50, 45, 42, 30, 20])) == "3 of 5 hold"
    assert spotlight_label(move_spread([50, 49, 48, 47, 30])) is None   # 4 hold > SPOTLIGHT_MAX
    assert spotlight_label(move_spread([50, 48])) is None              # every move holds


def test_forced_move_has_no_label():
    assert spotlight_label(move_spread([40])) is None


def test_classify_thresholds():
    assert metrics.classify(0) == "best"
    assert metrics.classify(5) == "good"
    assert metrics.classify(10) == "inaccuracy"
    assert metrics.classify(20) == "mistake"
    assert metrics.classify(30) == "blunder"


def test_good_moves():
    # Level: every move within the hold margin works.
    assert sorted(metrics.good_moves({"a": 60, "b": 55, "c": 45})) == ["a", "b"]
    # Winning: every move that keeps the win works, even 11 points below the best.
    assert sorted(metrics.good_moves({"a": 85, "b": 74, "c": 60})) == ["a", "b"]
    assert metrics.good_moves({}) == []


def test_placeholder_risk_monotonic():
    assert metrics.placeholder_blunder_risk(0) < metrics.placeholder_blunder_risk(50) < \
        metrics.placeholder_blunder_risk(100)


def test_turning_points():
    wins = [50, 52, 80, 78, 20, 21]   # swings: 2, 28, 2, 58, 1
    assert metrics.turning_points(wins) == [1, 3]
