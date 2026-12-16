import chess

from razor_pipeline import board_features as bf


def test_hanging_undefended_piece():
    # White knight on e5 attacked by black pawn d6, undefended -> hanging (also lower-value attacker).
    board = chess.Board("4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1")
    assert bf.hanging_pieces(board) == ["e5"]


def test_defended_piece_attacked_by_equal_value_not_hanging():
    # Knight e5 defended by pawn d4, attacked only by knight f7 (equal value): not hanging.
    board = chess.Board("4k3/5n2/8/4N3/3P4/8/8/4K3 w - - 0 1")
    assert "e5" not in bf.hanging_pieces(board)


def test_attacked_by_lower_value_is_hanging_even_if_defended():
    # Rook d5 defended by pawn e4 but attacked by pawn c6.
    board = chess.Board("4k3/8/2p5/3R4/4P3/8/8/4K3 w - - 0 1")
    assert "d5" in bf.hanging_pieces(board, chess.WHITE)


def test_danger_zone_around_exposed_king():
    # Black king h8; white queen g6 attacks g7/g8/h7; nothing defends.
    board = chess.Board("7k/8/6Q1/8/8/8/8/K7 b - - 0 1")
    danger = {d["sq"]: d["v"] for d in bf.danger_zones(board)["b"]}
    assert {"g7", "h7", "g8"} <= danger.keys()
    assert all(0 < v <= 1 for v in danger.values())
    assert bf.danger_zones(board)["w"] == []


def test_xray_battery_counts_piece_behind():
    # Rook f2 with the queen behind it on f1, both aimed at f8 next to the black king.
    board = chess.Board("6k1/6pp/8/8/8/8/5R2/5QK1 w - - 0 1")
    assert set(bf.effective_attackers(board, chess.WHITE, chess.F8)) == {chess.F2, chess.F1}
    assert len(board.attackers(chess.WHITE, chess.F8)) == 1  # plain attacks see only the rook


def test_enemy_piece_blocks_xray():
    board = chess.Board("6k1/6pp/8/8/5n2/8/5R2/5QK1 w - - 0 1")
    assert bf.effective_attackers(board, chess.WHITE, chess.F8) == []


def test_pinned_defender_off_its_line_does_not_count():
    # Black rook g7 is pinned by the bishop on a1 (diagonal to h8): it cannot cover g8.
    board = chess.Board("7k/6r1/8/8/8/8/8/B5K1 b - - 0 1")
    assert chess.G7 in board.attackers(chess.BLACK, chess.G8)
    assert chess.G7 not in bf.effective_attackers(board, chess.BLACK, chess.G8)


def test_pinned_piece_still_counts_along_its_pin_line():
    # Black rook g8 is pinned along the 8th rank by the rook on a8: it still covers f8.
    board = chess.Board("R5rk/8/8/8/8/8/8/6K1 b - - 0 1")
    assert chess.G8 in bf.effective_attackers(board, chess.BLACK, chess.F8)


def test_material_balance():
    board = chess.Board("4k3/8/8/8/8/8/8/R3K3 w - - 0 1")
    assert bf.material_balance(board, chess.WHITE) == 5
    assert bf.material_balance(board, chess.BLACK) == -5
