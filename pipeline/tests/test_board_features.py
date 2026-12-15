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


def test_pressure_network_edges():
    # White rook a1 attacks black knight a8; white king b1 defends... a1 rook (adjacent).
    board = chess.Board("n3k3/8/8/8/8/8/8/RK6 w - - 0 1")
    net = bf.pressure_network(board)
    assert ["a1", "a8", 3] in net["attack"]
    assert ["b1", "a1", 1] in net["defend"]


def test_material_balance():
    board = chess.Board("4k3/8/8/8/8/8/8/R3K3 w - - 0 1")
    assert bf.material_balance(board, chess.WHITE) == 5
    assert bf.material_balance(board, chess.BLACK) == -5
