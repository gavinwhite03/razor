"""Opening names (bundled Lichess list) and the book exit. No network: the explorer is mocked."""

from __future__ import annotations

import chess

from razor_pipeline import config, openings


def _moves(san: str) -> list[chess.Move]:
    board = chess.Board()
    out = []
    for token in san.split():
        out.append(board.push_san(token))
    return out


def test_names_narrow_as_theory_goes_deeper():
    t = openings.track(_moves("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"))
    assert t.by_position[0] is None
    assert t.by_position[1].name == "King's Pawn Game"
    assert t.by_position[2].name.startswith("Sicilian Defense")
    assert t.by_position[-1].name == "Sicilian Defense: Najdorf Variation"
    assert t.by_position[-1].eco == "B90"


def test_transposition_finds_the_name():
    # Queen's Gambit Declined reached via 1.d4 Nf6 2.c4 e6 3.Nc3 d5 (not the 1.d4 d5 move order).
    t = openings.track(_moves("d4 Nf6 c4 e6 Nc3 d5"))
    assert "Queen's Gambit Declined" in t.by_position[-1].name


def test_named_lines_exit_and_name_freezes_after_it():
    t = openings.track(_moves("e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 h3 h6 a3 a5"))
    assert t.exit_ply is not None
    assert t.by_position[-1] == t.by_position[t.exit_ply]  # no renaming once out of book


def test_book_exit_uses_masters_counts(monkeypatch):
    counts = iter([1000, 500, 40, 3, 1])
    monkeypatch.setattr(openings, "_masters_count", lambda board: next(counts))
    ex = openings.book_exit(_moves("e4 e5 Nf3 Nc6 Bb5"), named_exit=1)
    assert (ex.ply, ex.source, ex.games) == (3, "masters", 3)
    assert ex.games < config.BOOK_MIN_GAMES


def test_book_exit_falls_back_when_offline(monkeypatch):
    def boom(board):
        raise OSError("no network")

    monkeypatch.setattr(openings, "_masters_count", boom)
    ex = openings.book_exit(_moves("e4 e5"), named_exit=1)
    assert (ex.ply, ex.source) == (1, "named_lines")
    assert openings.book_exit(_moves("e4 e5"), named_exit=1, use_explorer=False).source == "named_lines"


def test_opening_stats_from_masters_counts(monkeypatch):
    # Before the naming move 1000 games, after it 400: White wins 160, draws 140, Black 100.
    counts = iter([{"white": 500, "draws": 300, "black": 200}, {"white": 160, "draws": 140, "black": 100}])
    monkeypatch.setattr(openings, "_masters_stats", lambda board: next(counts))
    moves = _moves("e4 d6 d4 Nf6 Nc3 g6")
    track = openings.track(moves).by_position
    naming = moves[next(i for i, o in enumerate(track) if o == track[-1]) - 1]
    monkeypatch.setattr(openings, "_masters_moves", lambda board: {naming.uci(): 400, "a2a3": 600})
    stats = openings.opening_stats(moves, track)
    assert stats is not None and stats["games"] == 400
    assert (stats["white"], stats["draws"], stats["black"], stats["share"]) == (40.0, 35.0, 25.0, 40.0)


def test_opening_share_counts_the_move_not_transpositions(monkeypatch):
    # 1000 games before; the position after is reached 1428 times (other move orders transpose
    # into it) but only 300 masters chose this move here: the share is 30%, not 142.8%.
    counts = iter([{"white": 500, "draws": 300, "black": 200}, {"white": 600, "draws": 528, "black": 300}])
    monkeypatch.setattr(openings, "_masters_stats", lambda board: next(counts))
    moves = _moves("e4 d6 d4 Nf6 Nc3 g6")
    track = openings.track(moves).by_position
    naming = moves[next(i for i, o in enumerate(track) if o == track[-1]) - 1]
    monkeypatch.setattr(openings, "_masters_moves", lambda board: {naming.uci(): 300})
    stats = openings.opening_stats(moves, track)
    assert stats is not None and stats["games"] == 1428 and stats["share"] == 30.0


def test_opening_stats_none_when_explorer_down(monkeypatch):
    def boom(board):
        raise OSError("offline")

    monkeypatch.setattr(openings, "_masters_stats", boom)
    moves = _moves("e4 e5")
    assert openings.opening_stats(moves, openings.track(moves).by_position) is None
