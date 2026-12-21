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


def test_expected_loss_weighs_cost_by_likelihood():
    # Best e4 (60%); d4 near-equal (59: within the floor); h4 loses 40 points.
    sweep = {"e2e4": 60.0, "d2d4": 59.0, "h2h4": 20.0}
    # An obvious position: almost everyone plays e4 -> nearly nothing lost.
    assert metrics.expected_loss(sweep, {"e2e4": 0.98, "h2h4": 0.02}) == pytest.approx(0.02 * 38)
    # A trap: the natural move loses -> big expected loss.
    assert metrics.expected_loss(sweep, {"e2e4": 0.2, "h2h4": 0.8}) == pytest.approx(0.8 * 38)
    # Near-equal moves cost nothing; probabilities are renormalised over the swept moves.
    assert metrics.expected_loss(sweep, {"e2e4": 1.0, "d2d4": 1.0, "g1f3": 5.0}) == 0.0
    assert metrics.expected_loss({}, {}) == 0.0


def test_obvious_rating_trusts_a_weaker_player_only_when_it_is_their_first_choice():
    good = ["h5f7"]
    # Scholar's mate: 1200 plays the mate 93% of the time and it is its first choice; 2000 only 58%.
    probs = {
        1200: {"h5f7": 0.93, "h5f3": 0.07},
        1600: {"h5f7": 0.81, "h5f3": 0.19},
        2000: {"h5f7": 0.58, "h5f3": 0.42},
    }
    assert metrics.obvious_rating(2000, probs[2000], probs, good) == 1200
    assert metrics.obvious_rating(1600, probs[1600], probs, good) == 1200
    assert metrics.obvious_rating(1200, probs[1200], probs, good) is None  # nothing below it


def test_obvious_rating_ignores_a_weaker_player_who_finds_it_by_chance():
    # An unnatural sacrifice: 1200 plays it more often (it plays more randomly) but its first
    # choice is the natural, losing move, so the 2000 model stands.
    good = ["d1d4"]
    probs = {
        1200: {"e1e5": 0.40, "d1d4": 0.21, "g5g4": 0.39},
        2000: {"e1e5": 0.60, "d1d4": 0.12, "g5g4": 0.28},
    }
    assert metrics.obvious_rating(2000, probs[2000], probs, good) is None
    # Not used either when the weaker player is no better at it.
    probs[1200] = {"d1d4": 0.5, "e1e5": 0.5}
    assert metrics.obvious_rating(2000, {"d1d4": 0.9, "e1e5": 0.1}, probs, good) is None


def test_obvious_rating_never_makes_the_position_sharper():
    # 1600 finds the good move slightly more often, but its rare wrong move is a blunder where
    # 2000's is a small slip: borrowing 1600 would RAISE expected loss, so it is not used.
    good = ["a"]
    sweep = {"a": 60.0, "slip": 52.0, "blunder": 10.0}
    probs = {
        1600: {"a": 0.97, "blunder": 0.03},
        2000: {"a": 0.96, "slip": 0.04},
    }
    assert metrics.obvious_rating(2000, probs[2000], probs, good) == 1600  # odds alone would borrow
    assert metrics.obvious_rating(2000, probs[2000], probs, good, sweep) is None
