"""Masters classical games from the Lichess broadcast database (official over-the-board events).

Source: https://database.lichess.org/#broadcasts, CC BY-SA 4.0. The monthly files are downloaded
by hand into data/broadcast/ (never committed). Like the main Lichess database, broadcast games
carry Lichess's own %eval and %clk annotations, so they are labelled exactly like the rest of the
training data (dataset.game_positions).

Filters, in order (every drop is counted in the summary, HANDOFF 11):
  - standard chess with %eval and %clk on the moves;
  - both players rated >= MASTERS_MIN_ELO (FIDE), and neither above MASTERS_MAX_ELO: broadcasts
    also relay engine events, whose "ratings" run to 3,700+;
  - classical, decided from the clocks, not the TimeControl header: broadcast headers mix minutes
    ("90+30"), seconds ("1800+3"), prose ("90 minutes + 30 seconds per move") and nothing at all.
    A game is classical when the first clock reading is at least MASTERS_MIN_BASE_S;
  - duplicates (the same game relayed by two broadcasts) are dropped.

Kept games are written with a normalised TimeControl "<base>+<inc>" in seconds, so the main
sampler reads them unchanged. Base is the first clock rounded to 5 minutes. The increment is
parsed from the header when it can be; most headers are empty or free text, so otherwise it is
estimated from the clocks (_increment_from_clocks), and only as a last resort set to
MASTERS_DEFAULT_INC (FIDE's usual 30 s). Each route is counted in the summary.

    python -m razor_pipeline.masters        # data/broadcast/*.pgn.zst -> data/masters_games.pgn
"""

from __future__ import annotations

import io
import json
import re
import statistics
import sys
from collections import Counter
from pathlib import Path

import chess.pgn

from . import config
from .lichess_ingest import raw_games

BROADCAST_DIR = config.DATA_DIR / "broadcast"
GAMES_PATH = config.DATA_DIR / "masters_games.pgn"

_HEADER = re.compile(r'^\[(\w+) "(.*)"\]$', re.M)
_CLK = re.compile(r"\[%clk (\d+):(\d+):(\d+)\]")


def _increment(tc: str) -> float | None:
    """Increment in seconds from a broadcast TimeControl header, or None when it cannot be read."""
    tc = tc.strip()
    m = re.search(r"(\d+)\s*sec", tc)  # "90 minutes + 30 seconds per move"
    if m:
        return float(m.group(1))
    m = re.fullmatch(r"(?:\d+/)?(\d+)\+(\d+)(?::.*)?", tc)  # "90+30", "5400+30", "40/5400+30:1800+30"
    if m:
        return float(m.group(2))
    return None


_COMMON_INCREMENTS = (0, 5, 10, 15, 20, 30, 60)


def _increment_from_clocks(seconds: list[int]) -> float | None:
    """Estimate the increment from one game's clock readings (alternating White, Black).

    Between a player's two consecutive readings the clock changes by (increment - thinking time).
    An almost instant move therefore shows a GAIN of nearly the full increment. The median of the
    three largest gains (plus 2 s for the instant move's own cost) is snapped to the nearest common
    increment: the single largest gain picks up relay clock glitches. Checked against games whose
    header gives the increment, this agrees 94.7% of the time (mostly 30 s read as 20 or 60).
    Gains above 2 minutes are time added at a move-40 control, not an increment, and are ignored.
    None when nobody ever gained time (no increment, or too few readings to tell).
    """
    gains = sorted(
        b - a
        for side in (seconds[0::2], seconds[1::2])
        for a, b in zip(side, side[1:], strict=False)
        if 0 < b - a <= 120
    )
    if not gains:
        return None
    estimate = statistics.median(gains[-3:]) + 2  # even an "instant" move costs a second or two
    return float(min(_COMMON_INCREMENTS, key=lambda c: abs(c - estimate)))


def classify(game: str) -> tuple[str, dict[str, str] | None]:
    """("keep", headers to write) or (reason it was dropped, None)."""
    if "%eval" not in game or "%clk" not in game:
        return "no_eval_or_clock", None
    h = dict(_HEADER.findall(game))
    if h.get("Variant", "Standard") != "Standard":
        return "variant", None
    try:
        elos = int(h["WhiteElo"]), int(h["BlackElo"])
    except (KeyError, ValueError):
        return "no_rating", None
    if min(elos) < config.MASTERS_MIN_ELO:
        return "rating", None
    if max(elos) > config.MASTERS_MAX_ELO:
        return "engine_rating", None
    if h.get("Result") not in ("1-0", "0-1", "1/2-1/2"):
        return "unfinished", None
    all_clocks = [int(a) * 3600 + int(b) * 60 + int(c) for a, b, c in _CLK.findall(game)]
    clocks = all_clocks[:2]
    if len(clocks) < 2 or max(clocks) < config.MASTERS_MIN_BASE_S:
        return "not_classical", None
    base = round(max(clocks) / 300) * 300  # the first reading is base minus a little thinking time
    inc = _increment(h.get("TimeControl", ""))
    source = "header"
    if inc is None:
        inc, source = _increment_from_clocks(all_clocks), "clocks"
    if inc is None:
        source = "default"
    out = {
        "TimeControl": f"{base}+{int(inc if inc is not None else config.MASTERS_DEFAULT_INC)}",
        "OriginalTimeControl": h.get("TimeControl", ""),
        "Site": h.get("GameURL", h.get("Site", "")),
        "IncrementSource": source,
    }
    return "keep", out


def _rewrite(game: str, new: dict[str, str]) -> str:
    """Replace or add header lines."""
    lines = game.rstrip().split("\n")
    seen = set()
    for i, line in enumerate(lines):
        m = _HEADER.match(line)
        if m and m.group(1) in new:
            lines[i] = f'[{m.group(1)} "{new[m.group(1)]}"]'
            seen.add(m.group(1))
    missing = [f'[{k} "{v}"]' for k, v in new.items() if k not in seen]
    first_blank = lines.index("") if "" in lines else len(lines)
    return "\n".join(lines[:first_blank] + missing + lines[first_blank:])


def _dedupe_key(game: str) -> str:
    h = dict(_HEADER.findall(game))
    g = chess.pgn.read_game(io.StringIO(game))
    moves = " ".join(m.uci() for m in g.mainline_moves()) if g else ""
    return f"{h.get('White')}|{h.get('Black')}|{h.get('Date')}|{moves}"


def ingest(files: list[Path], out: Path) -> dict:
    import zstandard

    reasons: Counter = Counter()
    seen_keys: set[str] = set()
    inc_sources: Counter = Counter()
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="\n") as f:
        for path in files:
            with path.open("rb") as raw:
                reader = zstandard.ZstdDecompressor().stream_reader(raw)
                for game in raw_games(io.TextIOWrapper(reader, encoding="utf-8", errors="replace")):
                    reason, headers = classify(game)
                    if headers is not None:
                        key = _dedupe_key(game)
                        if key in seen_keys:
                            reason = "duplicate"
                        else:
                            seen_keys.add(key)
                            inc_sources[headers["IncrementSource"]] += 1
                            f.write(_rewrite(game, headers) + "\n\n")
                    reasons[reason] += 1
            print(f"{path.name}: {reasons['keep']:,} kept so far", file=sys.stderr, flush=True)
    summary = {
        "source": "Lichess broadcast database, CC BY-SA 4.0",
        "files": [p.name for p in files],
        "games_read": sum(reasons.values()),
        "games_kept": reasons["keep"],
        "dropped": {k: v for k, v in reasons.most_common() if k != "keep"},
        "increment_source": dict(inc_sources),
        "min_elo": config.MASTERS_MIN_ELO,
        "min_base_s": config.MASTERS_MIN_BASE_S,
    }
    out.with_suffix(".json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def drop_bad_clocks(rows: list[dict]) -> tuple[list[dict], int]:
    """Remove sampled positions whose clocks are relay glitches (above base + an hour)."""
    limit = config.MASTERS_MAX_CLOCK_OVER_BASE_S
    keep = [r for r in rows if max(r["clock_seconds"], r["opponent_clock"]) <= r["time_control_base"] + limit]
    return keep, len(rows) - len(keep)


def main() -> None:
    files = sorted(BROADCAST_DIR.glob("lichess_db_broadcast_*.pgn.zst"))
    if not files:
        raise SystemExit(f"no broadcast files in {BROADCAST_DIR}")
    print(json.dumps(ingest(files, GAMES_PATH), indent=2))


if __name__ == "__main__":
    main()
