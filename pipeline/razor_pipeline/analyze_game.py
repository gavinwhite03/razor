"""PGN -> GameAnalysis JSON. Imported by both the pipeline (hero export) and the API,
so the hero game and pasted games produce identical JSON.

    python -m razor_pipeline.analyze_game --hero              # writes web/public/data/hero_...json
    python -m razor_pipeline.analyze_game --pgn game.pgn --id my_game --out out.json
    python -m razor_pipeline.analyze_game --dummy             # engine-free placeholder (M0)
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Any

import chess
import chess.pgn
import jsonschema

from . import board_features as bf
from . import config, metrics, openings, risk_model
from .engine import Engine, Limit
from .features import ClockState, position_features

if TYPE_CHECKING:
    from .maia import Maia

HERO_ID = "hero_kasparov_topalov_1999"


# --- schema ------------------------------------------------------------------------------------
@lru_cache(maxsize=1)
def load_schema() -> dict[str, Any]:
    return json.loads(config.SCHEMA_PATH.read_text(encoding="utf-8"))


def validate(analysis: dict[str, Any]) -> None:
    """Raise ``jsonschema.ValidationError`` if ``analysis`` breaks the contract."""
    jsonschema.validate(analysis, load_schema())


# --- PGN helpers -------------------------------------------------------------------------------
def read_pgn(pgn_text: str) -> chess.pgn.Game:
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if game is None:
        raise ValueError("no game found in PGN")
    if game.errors:
        raise ValueError(f"illegal or unparsable moves: {game.errors[0]}")
    return game


def _rating(headers: chess.pgn.Headers, key: str) -> int | None:
    try:
        return int(headers.get(key, ""))
    except ValueError:
        return None


def _display_name(raw: str) -> str:
    """'Kasparov, Garry' -> 'Garry Kasparov'. Lichess usernames pass through unchanged."""
    if raw.count(",") == 1:
        last, first = (p.strip() for p in raw.split(","))
        return f"{first} {last}".strip()
    return raw


def _time_control(headers: chess.pgn.Headers) -> tuple[float, float] | None:
    """'300+3' -> (300, 3). None for '-', correspondence or missing."""
    tc = headers.get("TimeControl", "")
    if "+" not in tc:
        return None
    base, inc = tc.split("+", 1)
    try:
        return float(base), float(inc)
    except ValueError:
        return None


# --- settings ----------------------------------------------------------------------------------
@dataclass(frozen=True)
class Settings:
    best: Limit
    sweep: Limit
    threat: Limit
    prescreen: Limit | None = None  # shallow first pass for the sweep (see config.PRESCREEN_MARGIN)

    def key(self) -> str:
        return json.dumps(asdict(self), sort_keys=True)


HERO_SETTINGS = Settings(
    best=Limit(depth=config.HERO_DEPTH_BEST),
    sweep=Limit(depth=config.HERO_DEPTH_SWEEP),
    threat=Limit(depth=config.HERO_DEPTH_THREAT),
    prescreen=Limit(depth=config.HERO_DEPTH_PRESCREEN),
)
API_SETTINGS = Settings(
    best=Limit(depth=config.API_DEPTH_BEST, time=config.API_TIME_BEST_S),
    sweep=Limit(depth=config.API_DEPTH_SWEEP, time=config.API_TIME_SWEEP_S),
    threat=Limit(depth=config.API_DEPTH_THREAT, time=config.API_TIME_THREAT_S),
    prescreen=Limit(depth=config.API_DEPTH_PRESCREEN),
)


# --- engine results (cacheable) ----------------------------------------------------------------
def engine_position(
    eng: Engine, board: chess.Board, settings: Settings, cache_dir: Path | None, played: str | None = None
) -> dict[str, Any]:
    """Best line, full sweep and threat for one position, optionally cached on disk.

    Returns {"best": uci|None, "win_white": float, "sweep": {uci: mover win%}, "threat": {...}|None}.
    """
    path = None
    if cache_dir is not None:
        key = f"{board.fen()}|{played}|{settings.key()}|{eng.version}|{config.PRESCREEN_MARGIN}"
        digest = hashlib.sha1(key.encode()).hexdigest()
        path = cache_dir / f"{digest}.json"
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))

    best, win_white = eng.best_line(board, settings.best)
    keep = tuple(u for u in (played, best.uci() if best else None) if u)
    sweep = eng.analyse_all_moves(board, settings.sweep, settings.prescreen, keep)
    threat = eng.null_move_threat(board, win_white, settings.threat)
    result = {
        "best": best.uci() if best else None,
        "win_white": win_white,
        "sweep": sweep,
        "threat": None if threat is None else {"uci": threat.move.uci(), "san": threat.san, "gain": threat.gain},
    }
    if path is not None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result), encoding="utf-8")
    return result


# --- forced line (sharpness look-ahead) --------------------------------------------------------
def _line_node(
    eng: Engine, board: chess.Board, settings: Settings, cache_dir: Path | None, memo: dict[str, Any]
) -> dict[str, Any]:
    """One position on a forced line: {"n": legal moves, "only": is it an only-move, "best": uci|None}.

    Memoised for the game (lines from neighbouring positions overlap) and cached on disk.
    """
    fen = board.fen()
    if fen in memo:
        return memo[fen]
    path = None
    if cache_dir is not None:
        key = (
            f"line3|{fen}|{settings.key()}|{eng.version}|{config.PRESCREEN_MARGIN}"
            f"|{config.HOLD_MARGIN}|{config.WIN_THRESHOLD}"
        )
        path = cache_dir / f"{hashlib.sha1(key.encode()).hexdigest()}.json"
        if path.exists():
            memo[fen] = json.loads(path.read_text(encoding="utf-8"))
            return memo[fen]
    sweep = eng.analyse_all_moves(board, settings.sweep, settings.prescreen)
    spread = metrics.move_spread(list(sweep.values()))
    node = {
        "n": spread.n,
        "only": bool(sweep) and metrics.is_only_move(spread),
        "best": max(sweep, key=sweep.get) if sweep else None,
    }
    if path is not None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(node), encoding="utf-8")
    memo[fen] = node
    return node


def forced_line(
    eng: Engine,
    board: chess.Board,
    first_best: str,
    settings: Settings,
    cache_dir: Path | None,
    memo: dict[str, Any],
) -> dict[str, Any]:
    """How long a line of only-moves the side to move must find from here.

    Call only when ``board`` is an only-move position (metrics.is_only_move; its best move is
    ``first_best``). Walks the engine's line: the mover plays the only move, the opponent plays its
    best reply, and at the mover's next turn we check again. For a side that is winning, an
    only-move is the single move that keeps it winning, so routine conversion does not count.
    ``length`` counts the mover's only-moves in a row; a
    move with no alternative (one legal move) is played through without counting or stopping,
    since nothing has to be found there. The walk stops when the mover has a choice of moves, the
    game ends, or FORCED_LINE_MAX is reached. ``san`` is the line up to and including
    the last only-move (opponent replies included), for display.
    """
    b = board.copy(stack=False)
    sans: list[str] = []
    length = 0
    keep = 0  # len(sans) at the last counted only-move
    move_uci: str | None = first_best
    while move_uci is not None:
        move = chess.Move.from_uci(move_uci)
        forced_by_rules = b.legal_moves.count() == 1
        sans.append(b.san(move))
        b.push(move)
        if not forced_by_rules:
            length += 1
            keep = len(sans)
        if b.is_game_over() or length >= config.FORCED_LINE_MAX:
            break
        reply = _line_node(eng, b, settings, cache_dir, memo)["best"]  # opponent: engine's best
        if reply is None:
            break
        sans.append(b.san(chess.Move.from_uci(reply)))
        b.push(chess.Move.from_uci(reply))
        if b.is_game_over():
            break
        node = _line_node(eng, b, settings, cache_dir, memo)
        move_uci = node["best"] if node["n"] == 1 or node["only"] else None
    return {"length": length, "san": sans[:keep]}


# --- main analysis -----------------------------------------------------------------------------
def analyze_game(
    pgn_text: str,
    game_id: str,
    eng: Engine,
    *,
    maia: Maia | None = None,
    settings: Settings = HERO_SETTINGS,
    cache_dir: Path | None = None,
    source_url: str | None = None,
    max_plies: int | None = None,
    progress: Callable[[float], None] | None = None,
    use_explorer: bool = True,
    player_ratings: bool = False,
) -> dict[str, Any]:
    """Per-ply Razor analysis of one game (schema GameAnalysis).

    ``player_ratings``: a user's game. Besides the reference ratings, human odds and expected loss
    are computed at each mover's own rating against the opponent's (ply.player_view). Master games
    (the hero) leave it off: the 2000 reference, with the obvious-move rule, stands in for them.
    """
    game = read_pgn(pgn_text)
    h = game.headers
    nodes = list(game.mainline())  # node i holds move i and the comment/clock after it
    if not nodes:
        raise ValueError("game has no moves")
    if max_plies is not None and len(nodes) > max_plies:
        raise ValueError(f"game is too long ({len(nodes)} plies; the limit is {max_plies})")

    tc = _time_control(h)
    has_clocks = tc is not None and all(n.clock() is not None for n in nodes)
    clocks = {"w": tc[0], "b": tc[0]} if has_clocks and tc else None

    opening_info = opening_meta([n.move for n in nodes], use_explorer)
    variant = "with_clock" if has_clocks else "no_clock"
    model = risk_model.load(variant) if risk_model.available(variant) else None
    white_rating, black_rating = _rating(h, "WhiteElo"), _rating(h, "BlackElo")
    # Ratings above the training data's top band are clamped into it (HANDOFF 6.5).
    model_elo = {
        "w": min(white_rating or config.DEFAULT_RATING, config.HERO_RATING_CLAMP),
        "b": min(black_rating or config.DEFAULT_RATING, config.HERO_RATING_CLAMP),
    }
    feature_rows: list[dict[str, float]] = []
    line_memo: dict[str, Any] = {}

    board = game.board()
    total = len(nodes) + 1  # +1 for the final position's eval
    plies: list[dict[str, Any]] = []
    win_white_by_position: list[float] = []

    for i, node in enumerate(nodes):
        move = node.move
        side = "w" if board.turn == chess.WHITE else "b"
        ep = engine_position(eng, board, settings, cache_dir, move.uci())
        sweep: dict[str, float] = ep["sweep"]
        spread = metrics.move_spread(list(sweep.values()))
        label = metrics.spotlight_label(spread)
        sharp = metrics.sharpness(spread.holds_count, spread.n)
        best_uci = ep["best"] or max(sweep, key=sweep.get)
        best_move = chess.Move.from_uci(best_uci)
        played_drop = max(0.0, spread.best - sweep[move.uci()])
        classification = "best" if move.uci() == best_uci else metrics.classify(played_drop)
        risk = metrics.placeholder_blunder_risk(sharp)  # replaced below when a trained model exists
        other = "b" if side == "w" else "w"
        clock_state = (
            ClockState(base=tc[0], inc=tc[1], mover=clocks[side], opponent=clocks[other])
            if clocks is not None and tc is not None
            else None
        )
        feature_rows.append(
            position_features(board, spread, spread.best, model_elo[side], model_elo[other], i + 1, clock_state)
        )

        line = (
            forced_line(eng, board, best_uci, settings, cache_dir, line_memo)
            if metrics.is_only_move(spread)
            else {"length": 0, "san": []}
        )

        # Human odds for every position: the chance a player at each reference rating picks a
        # move that works (metrics.good_moves). A position with one legal move has nothing to find.
        # Expected loss (metrics.expected_loss), from the same Maia pass: what the web draws as
        # Sharpness. A single legal move costs nothing.
        # Each rating's numbers may come from a lower rating when the move is obvious to it
        # (metrics.obvious_rating; named in obvious_from).
        findability = expected_loss = obvious_from = player_view = None
        own, opp = (white_rating, black_rating) if side == "w" else (black_rating, white_rating)
        player = (own, opp if opp is not None else own) if player_ratings and own is not None else None
        if maia is not None and spread.n > 1:
            hs = maia.human_stats(board.fen(), metrics.good_moves(sweep), sweep, player)
            findability, expected_loss = hs["findability"], hs["expected_loss"]
            obvious_from, player_view = hs["obvious_from"], hs["player"]
        elif maia is not None:
            expected_loss = {str(r): 0.0 for r in config.FINDABILITY_RATINGS}
            if player is not None:
                player_view = {"rating": player[0], "odds": None, "loss": 0.0, "obvious_from": None}

        plies.append(
            {
                "ply": i,
                "fen": board.fen(),
                "san": board.san(move),
                "uci": move.uci(),
                "side": side,
                "win_white": round(ep["win_white"], 1),
                "best_move": {"uci": best_uci, "san": board.san(best_move)},
                "legal_moves": spread.n,
                "holds_count": spread.holds_count,
                "winning_count": spread.winning_count,
                "label": label,
                "sharpness": round(sharp, 1),
                "blunder_risk": round(risk, 3),
                "tension": round(100 * risk, 1),
                "played_drop": round(played_drop, 1),
                "classification": classification,
                "findability": findability,
                "expected_loss": expected_loss,
                "obvious_from": obvious_from,
                "player_view": player_view,
                "forced_line": line,
                "danger": bf.danger_zones(board),
                "hanging": bf.hanging_pieces(board),
                "threat": ep["threat"],
                "clock": None if clocks is None or tc is None else {**clocks, "base": tc[0], "inc": tc[1]},
                "opening": opening_info["by_position"][i],
            }
        )
        win_white_by_position.append(ep["win_white"])
        if clocks is not None:
            clocks[side] = float(node.clock())  # mover's time left after this move
        board.push(move)
        if progress:
            progress((i + 1) / total)

    if model is not None:
        for row, risk in zip(plies, model.predict_many(feature_rows), strict=True):
            row["blunder_risk"] = round(risk, 3)
            row["tension"] = round(100 * risk, 1)

    final = engine_position(eng, board, settings, cache_dir)
    win_white_by_position.append(final["win_white"])
    if progress:
        progress(1.0)

    return {
        "meta": {
            "id": game_id,
            "white": {"name": _display_name(h.get("White", "?")), "rating": white_rating},
            "black": {"name": _display_name(h.get("Black", "?")), "rating": black_rating},
            "event": h.get("Event", "?"),
            "date": h.get("Date"),
            "result": h.get("Result", "*") if h.get("Result") in ("1-0", "0-1", "1/2-1/2") else "*",
            "source_url": source_url,
            "has_clocks": has_clocks,
            "model_variant": variant,
            "model_is_placeholder": model is None,
            "ratings_clamped": any(
                r is not None and r > config.HERO_RATING_CLAMP for r in (white_rating, black_rating)
            ),
            "engine": {
                "name": "Stockfish",
                "version": eng.version,
                "depth_best": settings.best.depth,
                "depth_sweep": settings.sweep.depth,
                "time_best_s": settings.best.time,
                "time_sweep_s": settings.sweep.time,
            },
            "razor_version": config.RAZOR_VERSION,
            "final_fen": board.fen(),
            "final_win_white": round(final["win_white"], 1),
            "opening": opening_info["final"],
            "book_exit": opening_info["book_exit"],
            "opening_stats": opening_info["opening_stats"],
        },
        "plies": plies,
        "turning_points": metrics.turning_points(win_white_by_position),
    }


# --- openings ----------------------------------------------------------------------------------
def opening_meta(moves: list[chess.Move], use_explorer: bool) -> dict[str, Any]:
    """Opening name per position (named-lines list) and the out-of-book move (masters explorer)."""
    track = openings.track(moves)
    exit_ = openings.book_exit(moves, track.exit_ply, use_explorer)

    def js(o: openings.Opening | None) -> dict[str, str] | None:
        return None if o is None else {"eco": o.eco, "name": o.name}

    return {
        "by_position": [js(o) for o in track.by_position],
        "final": js(track.by_position[-1]),
        "book_exit": {"ply": exit_.ply, "source": exit_.source, "master_games": exit_.games},
        "opening_stats": openings.opening_stats(moves, track.by_position) if use_explorer else None,
    }


# --- engine-free dummy (M0) --------------------------------------------------------------------
def build_dummy(pgn_text: str, game_id: str) -> dict[str, Any]:
    """Schema-valid GameAnalysis with real positions/moves and neutral metric values."""
    game = read_pgn(pgn_text)
    h = game.headers
    board = game.board()
    plies: list[dict[str, Any]] = []
    opening_info = opening_meta(list(game.mainline_moves()), use_explorer=False)
    for i, move in enumerate(game.mainline_moves()):
        san = board.san(move)
        plies.append(
            {
                "ply": i, "fen": board.fen(), "san": san, "uci": move.uci(),
                "side": "w" if board.turn == chess.WHITE else "b", "win_white": 50.0,
                "best_move": {"uci": move.uci(), "san": san}, "legal_moves": board.legal_moves.count(),
                "holds_count": 1, "winning_count": 0, "label": None, "sharpness": 0.0,
                "blunder_risk": 0.0, "tension": 0.0, "played_drop": 0.0, "classification": "best",
                "findability": None, "expected_loss": None, "obvious_from": None, "player_view": None,
                "forced_line": {"length": 0, "san": []},
                "danger": {"w": [], "b": []}, "hanging": [], "threat": None,
                "clock": None, "opening": opening_info["by_position"][i],
            }
        )
        board.push(move)
    return {
        "meta": {
            "id": game_id,
            "white": {"name": _display_name(h.get("White", "?")), "rating": _rating(h, "WhiteElo")},
            "black": {"name": _display_name(h.get("Black", "?")), "rating": _rating(h, "BlackElo")},
            "event": h.get("Event", "?"), "date": h.get("Date"), "result": h.get("Result", "*"),
            "source_url": None, "has_clocks": False, "model_variant": "no_clock",
            "model_is_placeholder": True, "ratings_clamped": False,
            "engine": {"name": "none", "version": "dummy", "depth_best": None, "depth_sweep": None},
            "razor_version": config.RAZOR_VERSION, "final_fen": board.fen(), "final_win_white": 50.0,
            "opening": opening_info["final"], "book_exit": opening_info["book_exit"],
        },
        "plies": plies,
        "turning_points": [],
    }


# --- CLI ---------------------------------------------------------------------------------------
def write_analysis(analysis: dict[str, Any], path: Path) -> None:
    validate(analysis)
    path.parent.mkdir(parents=True, exist_ok=True)
    # Compact separators keep the hero file small; it is fetched by the page.
    path.write_text(json.dumps(analysis, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {path} ({len(analysis['plies'])} plies, {path.stat().st_size // 1024} KB)")


def _load_maia(enabled: bool) -> Maia | None:
    if not enabled:
        return None
    from .maia import Maia

    return Maia()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--hero", action="store_true", help="analyse the hero game at hero depths")
    mode.add_argument("--dummy", action="store_true", help="write the engine-free dummy file")
    mode.add_argument("--pgn", type=Path, help="analyse a PGN file at API settings")
    ap.add_argument("--id", help="game id for --pgn")
    ap.add_argument("--out", type=Path, help="output path for --pgn")
    ap.add_argument("--no-maia", action="store_true", help="skip findability")
    ap.add_argument("--no-cache", action="store_true", help="ignore the on-disk engine cache")
    args = ap.parse_args()

    if args.dummy:
        pgn = config.HERO_PGN_PATH.read_text(encoding="utf-8")
        dummy = build_dummy(pgn, "dummy_kasparov_topalov_1999")
        write_analysis(dummy, config.WEB_DATA_DIR / "dummy_game_analysis.json")
        return

    if args.hero:
        pgn, game_id, settings = config.HERO_PGN_PATH.read_text(encoding="utf-8"), HERO_ID, HERO_SETTINGS
        out = config.WEB_DATA_DIR / f"{HERO_ID}.json"
    else:
        if not (args.id and args.out):
            ap.error("--pgn needs --id and --out")
        pgn, game_id, settings, out = args.pgn.read_text(encoding="utf-8"), args.id, API_SETTINGS, args.out

    started = time.time()

    def report(p: float) -> None:
        print(f"\r{p:6.1%}  {time.time() - started:6.0f}s", end="", file=sys.stderr, flush=True)

    maia = _load_maia(not args.no_maia)
    with Engine() as eng:
        analysis = analyze_game(
            pgn, game_id, eng, maia=maia, settings=settings,
            cache_dir=None if args.no_cache else config.CACHE_DIR, progress=report,
            player_ratings=not args.hero,  # a --pgn game is a user's game: use their ratings
        )
    print(file=sys.stderr)
    write_analysis(analysis, out)


if __name__ == "__main__":
    main()
