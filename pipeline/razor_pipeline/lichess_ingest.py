"""Stream a monthly Lichess dump and keep a stratified sample of games (HANDOFF 6.1).

The .pgn.zst file is read over HTTP and decompressed on the fly: nothing big touches the disk.
Games are filtered cheaply on raw text first (headers, presence of %eval and %clk) and only
then counted. Sampling is first-come per (rating band x speed) cell until each cell holds its
quota, or until INGEST_MAX_BYTES of compressed data have been read.

    python -m razor_pipeline.lichess_ingest --games 5000          # pilot
    python -m razor_pipeline.lichess_ingest                       # full (TRAIN_GAMES)

Output: pipeline/data/games_<month>.pgn (kept games, raw PGN) and a JSON summary next to it.
"""

from __future__ import annotations

import argparse
import io
import json
import re
import sys
import time
import urllib.request
from collections import Counter
from collections.abc import Iterator
from pathlib import Path

from . import config

_HEADER = re.compile(r'^\[(\w+) "(.*)"\]$', re.M)


class _CountingReader(io.RawIOBase):
    """Wraps the HTTP response so we know how many compressed bytes were read."""

    def __init__(self, raw):
        self.raw = raw
        self.count = 0

    def readable(self) -> bool:
        return True

    def readinto(self, b) -> int:
        data = self.raw.read(len(b))
        n = len(data)
        b[:n] = data
        self.count += n
        return n


def raw_games(text_stream: io.TextIOBase) -> Iterator[str]:
    """Split a PGN text stream into raw game strings (headers + movetext)."""
    buf: list[str] = []
    in_moves = False
    for line in text_stream:
        if line.startswith("[") and in_moves:
            yield "".join(buf)
            buf, in_moves = [], False
        if not line.startswith("[") and line.strip():
            in_moves = True
        buf.append(line)
    if buf:
        yield "".join(buf)


def speed_of(time_control: str) -> str | None:
    """Lichess speed class from a TimeControl header like '300+3'."""
    if "+" not in time_control:
        return None  # '-' = correspondence
    base, inc = (float(x) for x in time_control.split("+", 1))
    est = base + 40 * inc
    for name, limit in config.SPEED_LIMITS.items():
        if est < limit:
            return name
    return "classical"


def band_of(rating: int) -> int:
    for i in range(len(config.RATING_BANDS) - 1):
        if config.RATING_BANDS[i] <= rating < config.RATING_BANDS[i + 1]:
            return i
    return len(config.RATING_BANDS) - 2


def classify(game: str) -> tuple[int, str] | None:
    """(rating band of the mean rating, speed) if the game qualifies, else None."""
    if "%eval" not in game or "%clk" not in game:
        return None
    h = dict(_HEADER.findall(game))
    if not h.get("Event", "").startswith("Rated") or h.get("Variant", "Standard") != "Standard":
        return None
    if h.get("Termination") in ("Abandoned", "Rules infraction"):
        return None
    speed = speed_of(h.get("TimeControl", "-"))
    if speed not in config.SPEEDS:
        return None
    try:
        mean = (int(h["WhiteElo"]) + int(h["BlackElo"])) / 2
    except (KeyError, ValueError):
        return None
    return band_of(int(mean)), speed


def ingest(month: str, n_games: int, out: Path, max_bytes: int) -> dict:
    import zstandard

    cells = [(b, s) for b in range(len(config.RATING_BANDS) - 1) for s in config.SPEEDS]
    quota = max(1, n_games // len(cells))
    kept: Counter = Counter()
    seen = 0
    url = config.LICHESS_URL.format(month=month)
    req = urllib.request.Request(url, headers={"User-Agent": "razor-pipeline/0.1"})
    started = time.time()
    out.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(req) as resp, out.open("w", encoding="utf-8", newline="\n") as f:
        counter = _CountingReader(resp)
        reader = zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(io.BufferedReader(counter, 1 << 20))
        text = io.TextIOWrapper(reader, encoding="utf-8", errors="replace")
        for game in raw_games(text):
            seen += 1
            cell = classify(game)
            if cell is not None and kept[cell] < quota:
                kept[cell] += 1
                f.write(game.rstrip() + "\n\n")
            if seen % 20000 == 0:
                mb = counter.count / 2**20
                secs = time.time() - started
                print(f"\r{seen:>9,} games read  {sum(kept.values()):>6,} kept  {mb:7.0f} MB  {secs:5.0f}s",
                      end="", file=sys.stderr, flush=True)
            if all(kept[c] >= quota for c in cells) or counter.count >= max_bytes:
                break
        compressed = counter.count
    print(file=sys.stderr)
    summary = {
        "month": month,
        "url": url,
        "games_read": seen,
        "games_kept": sum(kept.values()),
        "quota_per_cell": quota,
        "compressed_bytes_read": compressed,
        "stopped_by_byte_limit": compressed >= max_bytes,
        "cells": {f"{config.RATING_BANDS[b]}-{config.RATING_BANDS[b + 1] - 1}|{s}": kept[(b, s)] for b, s in cells},
        "seconds": round(time.time() - started),
    }
    out.with_suffix(".json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--month", default=config.LICHESS_MONTH)
    ap.add_argument("--games", type=int, default=config.TRAIN_GAMES)
    ap.add_argument("--max-gb", type=float, default=config.INGEST_MAX_BYTES / 1024**3)
    args = ap.parse_args()
    out = config.DATA_DIR / f"games_{args.month}.pgn"
    summary = ingest(args.month, args.games, out, int(args.max_gb * 1024**3))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
