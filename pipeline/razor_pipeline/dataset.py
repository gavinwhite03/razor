"""Build the training table: one row per sampled position (HANDOFF 6.1-6.2).

Step 1 (cheap, single process): read the ingested PGN, pick positions, and attach labels from
Lichess's own %eval annotations plus clock and rating context -> data/positions.parquet.
Step 2 (expensive, parallel, resumable): run the Stockfish sweep for each position and compute
the features -> data/features/chunk_00000.parquet, ... A chunk that already exists is skipped,
so an interrupted run picks up where it stopped.

    python -m razor_pipeline.dataset --positions 15000          # pilot
    python -m razor_pipeline.dataset                            # full (TRAIN_POSITIONS)
    python -m razor_pipeline.dataset --masters                  # masters classical (MASTERS_POSITIONS)

Masters games (razor_pipeline.masters) go through the same two steps into their own files,
data/masters_positions.parquet and data/features_masters/, so either set can be rebuilt alone.
load_features() returns both, with a "source" column ("lichess" or "masters").
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import chess
import chess.pgn

from . import config, metrics
from .engine import Engine, Limit
from .features import ClockState, position_features
from .lichess_ingest import band_of, speed_of
from .winprob import mover_win, score_to_win

POSITIONS_PATH = config.DATA_DIR / "positions.parquet"
FEATURES_DIR = config.DATA_DIR / "features"
MASTERS_POSITIONS_PATH = config.DATA_DIR / "masters_positions.parquet"
MASTERS_FEATURES_DIR = config.DATA_DIR / "features_masters"


# --- step 1: sample positions and labels ---------------------------------------------------------
def _eval_win_white(node: chess.pgn.ChildNode) -> float | None:
    """White win% from a Lichess %eval comment, or None when the move has no eval."""
    ev = node.eval()
    if ev is None:
        return None
    if node.board().is_checkmate():
        # Lichess writes "#0" (or "#-0") after a mating move; the side that just moved has won.
        return 0.0 if node.board().turn == chess.WHITE else 100.0
    w = ev.white()
    return score_to_win(mate=w.mate()) if w.is_mate() else score_to_win(cp=w.score())


def game_positions(game: chess.pgn.Game, game_idx: int) -> list[dict[str, Any]]:
    """Every labelled candidate position of one game (before move ``ply``, 1-based)."""
    h = game.headers
    base, inc = (float(x) for x in h["TimeControl"].split("+", 1))
    elo = {chess.WHITE: int(h["WhiteElo"]), chess.BLACK: int(h["BlackElo"])}
    nodes = list(game.mainline())
    wins = [_eval_win_white(n) for n in nodes]          # eval AFTER move i (index i-1)
    clocks = [n.clock() for n in nodes]                 # mover's clock AFTER move i
    out: list[dict[str, Any]] = []
    board = game.board()
    for i, node in enumerate(nodes):
        ply = i + 1
        if ply > config.SKIP_OPENING_PLIES and i >= 1 and wins[i - 1] is not None and wins[i] is not None:
            side = "w" if board.turn == chess.WHITE else "b"
            before = mover_win(wins[i - 1], side)
            after = mover_win(wins[i], side)
            mover_clock = clocks[i - 2] if i >= 2 else base
            opp_clock = clocks[i - 1]
            if mover_clock is not None and opp_clock is not None:
                drop = before - after
                out.append(
                    {
                        "game_idx": game_idx,
                        "game_id": h.get("Site", "").rsplit("/", 1)[-1],
                        "ply": ply,
                        "fen": board.fen(),
                        "played": node.move.uci(),
                        "speed": speed_of(h["TimeControl"]),
                        "band": band_of(int((elo[chess.WHITE] + elo[chess.BLACK]) / 2)),
                        "mover_rating": elo[board.turn],
                        "opponent_rating": elo[not board.turn],
                        "time_control_base": base,
                        "increment": inc,
                        "clock_seconds": float(mover_clock),
                        "opponent_clock": float(opp_clock),
                        "lichess_win_before": before,
                        "lichess_drop": drop,
                        "blunder": int(drop >= config.BLUNDER_DROP),
                        "mistake": int(drop >= config.MISTAKE_DROP),
                        "inaccuracy": int(drop >= config.INACCURACY_DROP),
                    }
                )
        board.push(node.move)
    return out


def sample_positions(
    pgn_path: Path, n_positions: int, seed: int = config.SPLIT_SEED, idx_offset: int = 0
) -> tuple[list[dict], dict]:
    """Spread ``n_positions`` evenly over games, picking plies at random within each game.

    ``idx_offset`` is added to every game_idx, so two sources never share a game id (the
    train/validation/test split groups rows by game_idx).
    """
    rng = random.Random(seed)
    per_game: list[list[dict]] = []
    skipped = {"unparsable": 0, "no_candidates": 0}
    with pgn_path.open(encoding="utf-8") as f:
        while True:
            game = chess.pgn.read_game(f)
            if game is None:
                break
            if game.errors:
                skipped["unparsable"] += 1
                continue
            cands = game_positions(game, idx_offset + len(per_game) + sum(skipped.values()))
            if cands:
                per_game.append(cands)
            else:
                skipped["no_candidates"] += 1
    total_cands = sum(len(c) for c in per_game)
    quota = max(1, round(n_positions / max(1, len(per_game))))
    rows: list[dict] = []
    for cands in per_game:
        rows.extend(rng.sample(cands, min(quota, len(cands))))
    rng.shuffle(rows)
    rows = rows[:n_positions]
    info = {"games": len(per_game), "candidate_positions": total_cands, "per_game": quota,
            "sampled": len(rows), "skipped_games": skipped}
    return rows, info


# --- step 2: engine sweep + features --------------------------------------------------------------
def _features_for(eng: Engine, row: dict, sweep_limit: Limit, prescreen: Limit) -> dict[str, Any]:
    board = chess.Board(row["fen"])
    sweep = eng.analyse_all_moves(board, sweep_limit, prescreen, keep=(row["played"],))
    spread = metrics.move_spread(list(sweep.values()))
    clock = ClockState(
        base=row["time_control_base"], inc=row["increment"], mover=row["clock_seconds"], opponent=row["opponent_clock"]
    )
    feats = position_features(
        board, spread, spread.best, row["mover_rating"], row["opponent_rating"], row["ply"], clock
    )
    return {
        **row,
        **feats,
        # Our own view of the move, kept to cross-check Lichess's labels (HANDOFF 11: report anomalies).
        "engine_drop": spread.best - sweep.get(row["played"], spread.best),
    }


def process_chunk(chunk_idx: int, rows: list[dict], out_dir: str) -> tuple[int, int, float]:
    """Worker: one Stockfish process (1 thread), one chunk of rows -> one Parquet file."""
    import pandas as pd

    # Depth sets the search; the time cap only stops pathological positions from running for hours.
    sweep_limit = Limit(depth=config.TRAIN_DEPTH_SWEEP, time=config.TRAIN_SEARCH_CAP_S)
    prescreen = Limit(depth=config.TRAIN_DEPTH_PRESCREEN, time=config.TRAIN_SEARCH_CAP_S)
    started = time.time()
    out = []
    with Engine(threads=1, hash_mb=64) as eng:
        for row in rows:
            out.append(_features_for(eng, row, sweep_limit, prescreen))
    path = Path(out_dir) / f"chunk_{chunk_idx:05d}.parquet"
    tmp = path.with_suffix(".tmp")
    pd.DataFrame(out).to_parquet(tmp, index=False)
    tmp.replace(path)  # atomic: a half-written chunk never looks finished
    return chunk_idx, len(out), time.time() - started


def build_features(rows: list[dict], workers: int, chunk: int, out_dir: Path = FEATURES_DIR) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    chunks = [rows[i : i + chunk] for i in range(0, len(rows), chunk)]
    todo = [i for i in range(len(chunks)) if not (out_dir / f"chunk_{i:05d}.parquet").exists()]
    print(f"{len(chunks)} chunks, {len(chunks) - len(todo)} already done, {len(todo)} to run on {workers} workers",
          file=sys.stderr)
    started = time.time()
    done = 0
    with ProcessPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(process_chunk, i, chunks[i], str(out_dir)) for i in todo]
        for fut in as_completed(futs):
            idx, n, secs = fut.result()
            done += 1
            rate = (time.time() - started) / done
            eta = rate * (len(todo) - done) / 60
            print(f"chunk {idx:5d}: {n} rows in {secs:5.0f}s | {done}/{len(todo)} | ETA {eta:5.0f} min",
                  file=sys.stderr, flush=True)


def load_features() -> Any:
    """Every finished feature chunk, Lichess sample and masters, with a "source" column."""
    import pandas as pd

    frames = []
    for source, folder in (("lichess", FEATURES_DIR), ("masters", MASTERS_FEATURES_DIR)):
        for f in sorted(folder.glob("chunk_*.parquet")):
            frames.append(pd.read_parquet(f).assign(source=source))
    if not frames:
        raise FileNotFoundError(f"no feature chunks in {FEATURES_DIR}; run razor_pipeline.dataset first")
    return pd.concat(frames, ignore_index=True)


def main() -> None:
    import pandas as pd

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--month", default=config.LICHESS_MONTH)
    ap.add_argument("--positions", type=int, default=config.TRAIN_POSITIONS)
    ap.add_argument("--workers", type=int, default=config.DATASET_WORKERS)
    ap.add_argument("--chunk", type=int, default=config.DATASET_CHUNK)
    ap.add_argument("--masters", action="store_true", help="masters classical games (razor_pipeline.masters)")
    args = ap.parse_args()

    if args.masters:
        from .masters import GAMES_PATH

        pgn, positions_path, out_dir, offset = (
            GAMES_PATH, MASTERS_POSITIONS_PATH, MASTERS_FEATURES_DIR, config.MASTERS_GAME_IDX_OFFSET
        )
        n = args.positions if args.positions != config.TRAIN_POSITIONS else config.MASTERS_POSITIONS
    else:
        pgn, positions_path, out_dir, offset = (
            config.DATA_DIR / f"games_{args.month}.pgn", POSITIONS_PATH, FEATURES_DIR, 0
        )
        n = args.positions

    if positions_path.exists():
        rows = pd.read_parquet(positions_path).to_dict("records")
        print(f"reusing {positions_path.name}: {len(rows)} positions (delete it to resample)", file=sys.stderr)
    else:
        rows, info = sample_positions(pgn, n, idx_offset=offset)
        if args.masters:
            from .masters import drop_bad_clocks

            rows, info["dropped_bad_clock"] = drop_bad_clocks(rows)
        pd.DataFrame(rows).to_parquet(positions_path, index=False)
        positions_path.with_suffix(".json").write_text(json.dumps(info, indent=2), encoding="utf-8")
        print(json.dumps(info, indent=2), file=sys.stderr)
    build_features(rows, args.workers, args.chunk, out_dir)


if __name__ == "__main__":
    main()
