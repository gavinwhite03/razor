"""Opening names and the book exit, from the Lichess opening list (CC0, data_files/openings).

Positions are matched by EPD (placement, side to move, castling, en passant), so transpositions
find the right name. Two lookups are built once:

* ``named``: the position at the END of each named line -> (eco, name). Walking a game, the
  latest named position reached is the opening "so far" (it narrows as theory goes deeper).
* ``book``: every position on ANY named line. The move after the game's last position in this
  set is the move that leaves book (see ``track``).
"""

from __future__ import annotations

import csv
import hashlib
import json
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from functools import lru_cache

import chess
import chess.pgn

from . import config


@dataclass(frozen=True)
class Opening:
    eco: str
    name: str


@dataclass(frozen=True)
class Book:
    named: dict[str, Opening]
    positions: frozenset[str]


def _epd(board: chess.Board) -> str:
    return board.epd()


@lru_cache(maxsize=1)
def load_book() -> Book:
    named: dict[str, Opening] = {}
    positions: set[str] = set()
    for path in sorted(config.OPENINGS_DIR.glob("*.tsv")):
        with path.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f, delimiter="\t"):
                board = chess.Board()
                positions.add(_epd(board))
                for token in row["pgn"].split():
                    if token.endswith(".") or token[0].isdigit():
                        continue  # move numbers like "1." or "12..."
                    board.push_san(token)
                    positions.add(_epd(board))
                # Several lines can end in the same position; keep the most specific (longest) name.
                key = _epd(board)
                if key not in named or len(row["name"]) > len(named[key].name):
                    named[key] = Opening(row["eco"], row["name"])
    return Book(named=named, positions=frozenset(positions))


@dataclass(frozen=True)
class OpeningTrack:
    by_position: list[Opening | None]  # opening "so far" at each position (index 0 = start)
    exit_ply: int | None  # index of the first move that leaves book (None = never left it)


def track(moves: list[chess.Move], start: chess.Board | None = None) -> OpeningTrack:
    """Opening name at every position of a game, and the move that leaves book.

    The list holds named lines, not every book move, so a game can step off a line and come
    back into a named position a move later. The book exit is therefore the move AFTER the last
    position the game shares with the list; names update until then.
    """
    book = load_book()
    board = (start or chess.Board()).copy()
    keys = [_epd(board)]
    for move in moves:
        board.push(move)
        keys.append(_epd(board))
    in_book = [i for i, k in enumerate(keys) if k in book.positions]
    last_book = max(in_book) if in_book else 0  # position index
    exit_ply = last_book if last_book < len(moves) else None  # move index leaving book

    current: Opening | None = None
    by_position: list[Opening | None] = []
    for i, key in enumerate(keys):
        if i <= last_book and key in book.named:
            current = book.named[key]
        by_position.append(current)
    return OpeningTrack(by_position=by_position, exit_ply=exit_ply)


# --- book exit from the masters explorer --------------------------------------------------------
def _masters_count(board: chess.Board) -> int:
    """Master games that reached this position (cached on disk; one HTTP request otherwise)."""
    cache = config.CACHE_DIR / "explorer"
    path = cache / (hashlib.sha1(board.epd().encode()).hexdigest() + ".json")
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))["games"]
    query = urllib.parse.urlencode({"fen": board.fen(), "moves": 0, "topGames": 0})
    req = urllib.request.Request(f"{config.EXPLORER_URL}?{query}", headers={"User-Agent": "razor-pipeline/0.1"})
    with urllib.request.urlopen(req, timeout=config.EXPLORER_TIMEOUT_S) as resp:
        data = json.load(resp)
    games = int(data["white"] + data["draws"] + data["black"])
    cache.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"games": games}), encoding="utf-8")
    time.sleep(config.EXPLORER_DELAY_S)
    return games


@dataclass(frozen=True)
class BookExit:
    ply: int | None  # move index that leaves book (None = still in book at the end)
    source: str  # "masters" or "named_lines"
    games: int | None  # master games at the first out-of-book position (masters source only)


def book_exit(moves: list[chess.Move], named_exit: int | None, use_explorer: bool = True) -> BookExit:
    """First move after which fewer than BOOK_MIN_GAMES master games reached the position.

    Walks forward and stops at the first such position, so a game costs only a few requests.
    Falls back to the named-lines exit when the explorer is off or unreachable.
    """
    if use_explorer:
        board = chess.Board()
        try:
            for i, move in enumerate(moves):
                board.push(move)
                games = _masters_count(board)
                if games < config.BOOK_MIN_GAMES:
                    return BookExit(ply=i, source="masters", games=games)
            return BookExit(ply=None, source="masters", games=None)
        except (OSError, ValueError, KeyError):
            pass  # network or format problem: fall back below
    return BookExit(ply=named_exit, source="named_lines", games=None)
