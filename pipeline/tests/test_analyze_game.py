from razor_pipeline import analyze_game as ag
from razor_pipeline.engine import Engine, Limit

from .test_engine import needs_engine

# Lichess-style PGN with clocks: scholar's mate in a 3+2 game.
CLOCK_PGN = """[Event "Rated Blitz game"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1480"]
[TimeControl "180+2"]

1. e4 { [%clk 0:03:00] } 1... e5 { [%clk 0:03:00] } 2. Bc4 { [%clk 0:02:58] }
2... Nc6 { [%clk 0:02:55] } 3. Qh5 { [%clk 0:02:50] } 3... Nf6 { [%clk 0:02:30] }
4. Qxf7# { [%clk 0:02:49] } 1-0
"""

FAST = ag.Settings(best=Limit(depth=6), sweep=Limit(depth=4), threat=Limit(depth=4))


def test_display_name_and_time_control():
    assert ag._display_name("Kasparov, Garry") == "Garry Kasparov"
    assert ag._display_name("DrNykterstein") == "DrNykterstein"


@needs_engine
def test_short_game_with_clocks_is_schema_valid(tmp_path):
    with Engine(threads=1, hash_mb=16) as eng:
        out = ag.analyze_game(CLOCK_PGN, "t", eng, settings=FAST, cache_dir=tmp_path, use_explorer=False)
    ag.validate(out)
    meta, plies = out["meta"], out["plies"]
    assert meta["has_clocks"] and meta["model_variant"] == "with_clock"
    assert plies[0]["clock"] == {"w": 180, "b": 180, "base": 180, "inc": 2}
    assert plies[6]["clock"]["b"] == 150          # black's clock after 3...Nf6
    assert plies[5]["classification"] == "blunder"  # 3...Nf6?? allows mate
    assert plies[6]["label"] == "1 winning move"    # Qxf7#
    assert 6 in out["turning_points"] or 5 in out["turning_points"]
    # Cache hit on rerun gives identical output.
    with Engine(threads=1, hash_mb=16) as eng:
        assert ag.analyze_game(CLOCK_PGN, "t", eng, settings=FAST, cache_dir=tmp_path, use_explorer=False) == out


def test_too_long_game_is_rejected():
    import pytest

    with pytest.raises(ValueError, match="too long"):
        ag.analyze_game(CLOCK_PGN, "t", None, max_plies=3)  # type: ignore[arg-type]


def _fake_nodes(monkeypatch, nodes):
    """Replace the engine look-up on the forced line with a table keyed by the moves played so far."""
    import chess

    def node(eng, board, settings, cache_dir, memo):
        played = " ".join(m.uci() for m in board.move_stack)
        return nodes[played]

    monkeypatch.setattr(ag, "_line_node", node)
    return chess.Board()


def test_forced_line_counts_consecutive_only_moves(monkeypatch):
    board = _fake_nodes(
        monkeypatch,
        {
            "e2e4": {"n": 20, "only": False, "best": "e7e5"},  # opponent reply
            "e2e4 e7e5": {"n": 29, "only": True, "best": "g1f3"},  # only move again
            "e2e4 e7e5 g1f3": {"n": 27, "only": False, "best": "b8c6"},
            "e2e4 e7e5 g1f3 b8c6": {"n": 27, "only": False, "best": "f1b5"},  # a choice: line ends
        },
    )
    line = ag.forced_line(None, board, "e2e4", None, None, {})
    assert line == {"length": 2, "san": ["e4", "e5", "Nf3"]}


def test_forced_line_is_capped(monkeypatch):
    from razor_pipeline import config

    monkeypatch.setattr(config, "FORCED_LINE_MAX", 1)
    board = _fake_nodes(monkeypatch, {"e2e4": {"n": 20, "only": False, "best": "e7e5"}})
    assert ag.forced_line(None, board, "e2e4", None, None, {}) == {"length": 1, "san": ["e4"]}



def test_only_move_rule_for_a_winning_side():
    from razor_pipeline import metrics

    # Losing or level: exactly one move within the hold margin.
    assert metrics.is_only_move(metrics.move_spread([55, 30, 20]))
    assert not metrics.is_only_move(metrics.move_spread([55, 50, 20]))
    # Winning: 85 -> 74 fails the hold margin but still wins, so this is no only-move...
    assert not metrics.is_only_move(metrics.move_spread([85, 74, 20]))
    # ...while one move keeping the win, the rest throwing it away, is.
    assert metrics.is_only_move(metrics.move_spread([85, 60, 20]))
    # A single legal move has nothing to find.
    assert not metrics.is_only_move(metrics.move_spread([40]))
