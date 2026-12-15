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
        out = ag.analyze_game(CLOCK_PGN, "t", eng, settings=FAST, cache_dir=tmp_path)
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
        assert ag.analyze_game(CLOCK_PGN, "t", eng, settings=FAST, cache_dir=tmp_path) == out


def test_too_long_game_is_rejected():
    import pytest

    with pytest.raises(ValueError, match="too long"):
        ag.analyze_game(CLOCK_PGN, "t", None, max_plies=3)  # type: ignore[arg-type]
