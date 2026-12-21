"""Lichess game links, the game export API and the checks a game must pass before analysis.

Every error raised here carries a message written for the visitor: the API returns it as-is.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass

import chess.pgn
import httpx

from razor_pipeline import config

# lichess.org/<id> or lichess.org/game/<id> (the form Lichess's own Site header uses).
# The 8-character game id may be followed by 4 more characters (a player-specific link),
# /white, /black, a query string or a #move anchor.
_LICHESS_RE = re.compile(
    r"^(?:https?://)?(?:www\.)?lichess\.org/(?:game/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/#?].*)?$"
)


class GameError(ValueError):
    """A game we can't analyse, with a visitor-facing message. ``status`` is the HTTP status to return."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def parse_lichess_id(url: str) -> str:
    """Return the 8-character Lichess game id from a game URL, or raise GameError."""
    m = _LICHESS_RE.match(url.strip())
    if not m:
        raise GameError("That doesn't look like a Lichess game link (lichess.org/xxxxxxxx).")
    return m.group(1)


async def fetch_pgn(game_id: str, client: httpx.AsyncClient) -> str:
    """PGN of a finished public game, with clocks and evals where Lichess has them."""
    try:
        r = await client.get(
            config.LICHESS_EXPORT_URL.format(game_id=game_id),
            params={"clocks": "true", "evals": "true", "opening": "true", "literate": "false"},
            headers={"Accept": "application/x-chess-pgn"},
            timeout=config.LICHESS_EXPORT_TIMEOUT_S,
        )
    except httpx.HTTPError as e:
        raise GameError("Couldn't reach Lichess just now. Try again in a minute.", status=502) from e
    if r.status_code == 404:
        raise GameError("Lichess couldn't find that game. It may be private, deleted or mistyped.", status=404)
    if r.status_code == 429:
        raise GameError("Lichess is asking us to slow down. Try again in a minute.", status=503)
    if r.status_code != 200 or not r.text.strip():
        raise GameError(f"Lichess returned an unexpected response ({r.status_code}).", status=502)
    return r.text


@dataclass(frozen=True)
class CheckedGame:
    pgn: str
    plies: int


def check_game(pgn: str) -> CheckedGame:
    """Reject games the pipeline can't or shouldn't analyse, with a clear reason."""
    if len(pgn.encode("utf-8")) > config.API_MAX_PGN_BYTES:
        raise GameError("That PGN is too large. Paste a single game.")
    game = chess.pgn.read_game(io.StringIO(pgn))
    if game is None:
        raise GameError("No game found in that PGN.")
    # Variant and start position first: their moves often look illegal to a standard board.
    h = game.headers
    variant = h.get("Variant", "Standard")
    if variant.lower() not in ("standard", "chess"):
        raise GameError(f"Only standard chess is supported, not {variant}.")
    if "FEN" in h or h.get("SetUp") == "1":
        raise GameError("Games from a custom starting position aren't supported.")
    if game.errors:
        raise GameError("That PGN has an illegal or unreadable move.")
    if h.get("Result", "*") == "*":
        raise GameError("That game isn't finished yet. Razor analyses finished games only.")
    plies = sum(1 for _ in game.mainline_moves())
    if plies == 0:
        raise GameError("That game has no moves.")
    if plies > config.API_MAX_PLIES:
        raise GameError(
            f"That game is too long ({plies} half-moves). The limit is {config.API_MAX_PLIES} "
            f"({config.API_MAX_PLIES // 2} moves each)."
        )
    return CheckedGame(pgn=pgn, plies=plies)
