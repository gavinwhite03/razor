from razor_pipeline import masters


def _game(tc: str | None, elos=(2500, 2450), clocks=("1:29:40", "1:29:50", "1:30:05", "1:30:15")) -> str:
    tc_line = f'[TimeControl "{tc}"]\n' if tc is not None else ""
    moves = ["e4", "e5", "Nf3", "Nc6"]
    body = " ".join(
        f"{i // 2 + 1}{'.' if i % 2 == 0 else '...'} {m} {{ [%eval 0.2] [%clk {c}] }}"
        for i, (m, c) in enumerate(zip(moves, clocks, strict=True))
    )
    return (
        f'[Event "Open"]\n[Site "Somewhere"]\n[Date "2026.11.01"]\n[White "A"]\n[Black "B"]\n'
        f'[Result "1/2-1/2"]\n[WhiteElo "{elos[0]}"]\n[BlackElo "{elos[1]}"]\n{tc_line}'
        f'[GameURL "https://lichess.org/broadcast/x/y/abc"]\n\n{body} 1/2-1/2'
    )


def test_increment_from_header_forms():
    assert masters._increment("90 minutes + 30 seconds per move") == 30
    assert masters._increment("90+30") == 30
    assert masters._increment("40/5400+30:1800+30") == 30
    assert masters._increment("") is None


def test_increment_from_clocks_snaps_to_common_value():
    # White gains 28 s on an instant move, Black 27 s: a 30 s increment.
    assert masters._increment_from_clocks([5400, 5400, 5428, 5427]) == 30
    # Nobody ever gains time: no increment can be read.
    assert masters._increment_from_clocks([5400, 5400, 5300, 5350]) is None


def test_classify_keeps_masters_classical_and_normalises_time_control():
    reason, headers = masters.classify(_game("90 minutes + 30 seconds per move"))
    assert reason == "keep"
    assert headers["TimeControl"] == "5400+30" and headers["IncrementSource"] == "header"
    assert headers["Site"].endswith("/abc")
    # Missing header: increment read from the clocks (+25 s and +25 s -> 30).
    reason, headers = masters.classify(_game(None))
    assert headers["TimeControl"] == "5400+30" and headers["IncrementSource"] == "clocks"


def test_classify_drops_with_reasons():
    assert masters.classify(_game("90+30", elos=(2500, 2100)))[0] == "rating"
    assert masters.classify(_game("15+10", clocks=("0:14:50", "0:14:55", "0:14:40", "0:14:45")))[0] == "not_classical"
    assert masters.classify(_game("90+30").replace("[%eval 0.2] ", ""))[0] == "no_eval_or_clock"


def test_engine_events_and_bad_clocks_are_dropped():
    assert masters.classify(_game("90+30", elos=(3779, 3718)))[0] == "engine_rating"
    rows = [
        {"clock_seconds": 3000.0, "opponent_clock": 2900.0, "time_control_base": 5400.0},
        {"clock_seconds": 82435.0, "opponent_clock": 2996.0, "time_control_base": 5400.0},
    ]
    kept, dropped = masters.drop_bad_clocks(rows)
    assert len(kept) == 1 and dropped == 1
