"""All Razor thresholds, depths and paths. Never inline these elsewhere (HANDOFF section 11)."""

from __future__ import annotations

import os
from pathlib import Path

RAZOR_VERSION = "0.2.0"  # bump when the analysis changes: the API cache drops older results

# --- Paths -------------------------------------------------------------------
PIPELINE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = PIPELINE_DIR.parent
# The paths below are overridable so a non-editable install (the API Docker image) can find them.
DATA_DIR = Path(os.environ.get("RAZOR_DATA_DIR", PIPELINE_DIR / "data"))        # gitignored
MODELS_DIR = Path(os.environ.get("RAZOR_MODELS_DIR", PIPELINE_DIR / "models"))
SCHEMA_PATH = Path(os.environ.get("RAZOR_SCHEMA", REPO_DIR / "schema" / "game_analysis.schema.json"))
WEB_DATA_DIR = REPO_DIR / "web" / "public" / "data"
HERO_PGN_PATH = Path(__file__).resolve().parent / "data_files" / "kasparov_topalov_1999.pgn"
OPENINGS_DIR = Path(__file__).resolve().parent / "data_files" / "openings"  # Lichess list, CC0



def _find_stockfish() -> str:
    """RAZOR_STOCKFISH env var, else a binary unzipped into pipeline/bin/, else `stockfish` on PATH."""
    if os.environ.get("RAZOR_STOCKFISH"):
        return os.environ["RAZOR_STOCKFISH"]
    local = sorted((PIPELINE_DIR / "bin").glob("**/stockfish*.exe")) + sorted(
        p for p in (PIPELINE_DIR / "bin").glob("**/stockfish*") if p.is_file() and not p.suffix
    )
    return str(local[0]) if local else "stockfish"


STOCKFISH_PATH = _find_stockfish()
ENGINE_THREADS = int(os.environ.get("RAZOR_ENGINE_THREADS", max(1, (os.cpu_count() or 2) - 1)))
ENGINE_HASH_MB = int(os.environ.get("RAZOR_ENGINE_HASH_MB", 256))
CACHE_DIR = DATA_DIR / "cache"  # per-position engine results, so reruns are cheap

# --- 5.1 Win probability -----------------------------------------------------
WINPROB_K = 0.00368208          # Lichess published coefficient
CP_CLAMP = 1000                 # clamp centipawns to +/- this before converting

# --- 5.2 Engine depths -------------------------------------------------------
HERO_DEPTH_BEST = 20
HERO_DEPTH_SWEEP = 14
API_DEPTH_SWEEP = 12
API_TIME_SWEEP_S = 0.5
API_TIME_BEST_S = 1.0
# The API's time budgets are maximums: a depth cap lets easy positions finish early. On a 79-ply
# blitz game, depth 16 moved win% by 0.8 on average (max 5.3) against the full 1 s search and cut
# that stage from 79 s to ~50 s; depth 12 kept the same threat in 77/79 positions at a quarter the time.
API_DEPTH_BEST = 16
API_DEPTH_THREAT = 12
# Two-stage sweep (deviation from the brief, for speed): score every move at a shallow depth,
# then re-search at full sweep depth only moves within PRESCREEN_MARGIN win% of the best.
# A full depth-14 MultiPV over ~40 moves took ~4.5 min per position on the dev laptop.
HERO_DEPTH_PRESCREEN = 8
API_DEPTH_PRESCREEN = 6
PRESCREEN_MARGIN = 30.0         # win%; must stay well above HOLD_MARGIN
HERO_DEPTH_THREAT = 14          # null-move threat search (brief leaves depth open)
API_TIME_THREAT_S = 0.3

# --- 5.3 Holds / labels ------------------------------------------------------
# Forced line (sharpness look-ahead): from a position where exactly one move holds, follow the
# engine's best line and count how many of the mover's moves in a row are again the only move that
# holds. The opponent's replies are the engine's best. Capped so one position cannot run away.
FORCED_LINE_MAX = 12            # mover moves
HOLD_MARGIN = 10.0              # win% points below best that still "holds"
WIN_THRESHOLD = 70.0            # mover win% counted as "winning"
SPOTLIGHT_MAX = 3               # show "{k} of {N} hold" up to this many
# Expected loss (metrics.expected_loss): the win% a human at a reference rating gives away here on
# average, weighting each move's drop from the best by Maia-2's probability of playing it. Drops
# up to LOSS_FLOOR are engine noise between near-equal moves and count as nothing. This is what
# the web app draws as Sharpness; the holds-based metrics.sharpness stays as a model feature.
LOSS_FLOOR = 2.0                # win% points

# --- 5.5 Move classification (mover win% drop) -------------------------------
BLUNDER_DROP = 30.0
MISTAKE_DROP = 20.0
INACCURACY_DROP = 10.0
GOOD_DROP = 2.0                 # drop below this counts as "best"

# --- 5.7 Findability ---------------------------------------------------------
FINDABILITY_RATINGS = (1200, 1600, 2000)
MAIA_ELO_MIN = 1100             # Maia-2 supported range (clamp into it)
MAIA_ELO_MAX = 2000
MAIA_MODEL_TYPE = "rapid"      # Maia-2 offers "blitz" and "rapid"; rapid is closer to slow play

# --- 5.8 Danger / pieces -----------------------------------------------------
# Attacker weights for danger zones.
PIECE_WEIGHT = {"p": 1, "n": 2, "b": 2, "r": 3, "q": 4, "k": 1}
# Material values for "attacked by a lower-value piece" (hanging) and balance.
PIECE_VALUE = {"p": 1, "n": 3, "b": 3, "r": 5, "q": 9, "k": 0}
DANGER_NORMALISER = 8.0         # raw weighted danger mapped to 0-1 by dividing by this

# --- 5.9 Threats -------------------------------------------------------------
THREAT_MIN = 15.0               # opponent win% gain to count as a threat

# --- Turning points ----------------------------------------------------------
TURNING_POINTS_MAX = 6
TURNING_POINT_MIN_SWING = 15.0  # win% swing (white POV) across one ply

# --- Placeholder risk model (until M3) ---------------------------------------
# blunder_risk = sigmoid(PLACEHOLDER_A * (sharpness - PLACEHOLDER_MID))
PLACEHOLDER_A = 0.06
PLACEHOLDER_MID = 70.0

# --- Openings -----------------------------------------------------------------
# Names come from the bundled Lichess opening list (OPENINGS_DIR). "Out of book" comes from the
# Lichess masters explorer: the first move after which fewer than BOOK_MIN_GAMES master games
# reached the position. Without network access the last position on a named line is used.
EXPLORER_URL = "https://explorer.lichess.ovh/masters"
BOOK_MIN_GAMES = 5
EXPLORER_DELAY_S = 0.25         # pause between explorer requests (be polite to Lichess)
EXPLORER_TIMEOUT_S = 10.0
EXPLORER_MOVES = 30             # moves listed per position when counting how often masters chose one

# --- 6. Training data --------------------------------------------------------
# --- Try-it API (HANDOFF section 7) -------------------------------------------
LICHESS_EXPORT_URL = "https://lichess.org/game/export/{game_id}"
LICHESS_EXPORT_TIMEOUT_S = 15.0
API_MAX_PLIES = 160
API_MAX_PGN_BYTES = 64_000
# Concurrent analyses. Each gets its own Stockfish with the CPU threads split between them.
API_MAX_RUNNING_JOBS = int(os.environ.get("RAZOR_MAX_RUNNING_JOBS", 1))
API_MAX_QUEUED_JOBS = int(os.environ.get("RAZOR_MAX_QUEUED_JOBS", 20))
API_RATE_LIMIT_JOBS = int(os.environ.get("RAZOR_RATE_LIMIT_JOBS", 10))   # new analyses per IP...
API_RATE_LIMIT_WINDOW_S = 3600                                              # ...per this window
API_JOB_TTL_S = 3600            # finished jobs are forgotten after this (results stay in the cache)
API_RESULTS_DIR = Path(os.environ.get("RAZOR_RESULTS_DIR", DATA_DIR / "api_results"))
API_EVAL_CHECK_WIN_PCT = 30.0   # cross-check: flag positions where Lichess %eval and ours differ by this

LICHESS_MONTH = os.environ.get("RAZOR_LICHESS_MONTH", "2026-11")
LICHESS_URL = "https://database.lichess.org/standard/lichess_db_standard_rated_{month}.pgn.zst"
RATING_BANDS = (0, 1200, 1600, 2000, 2400, 10_000)   # <1200, 1200-1599, 1600-1999, 2000-2399, 2400+
SPEEDS = ("blitz", "rapid", "classical")             # bullet and correspondence skipped
# Lichess speed from estimated game duration: base + 40 * increment (seconds).
SPEED_LIMITS = {"bullet": 180, "blitz": 480, "rapid": 1500}  # below the limit -> that speed

# Sample sizes. Full run (owner's desktop): 50k games / 150k positions (HANDOFF 6.1).
# Pilot (dev laptop): override with --games / --positions on the CLI.
TRAIN_GAMES = 50_000
TRAIN_POSITIONS = 150_000
INGEST_MAX_BYTES = 6 * 1024**3   # stop streaming after this much compressed data even if cells are unfilled
SKIP_OPENING_PLIES = 8
TRAIN_DEPTH_SWEEP = 12
TRAIN_DEPTH_PRESCREEN = 6
TRAIN_SEARCH_CAP_S = 20.0       # safety cap per search; a depth-12 search normally takes well under 1 s
DATASET_CHUNK = 500              # positions per Parquet chunk (unit of resumability)
DATASET_WORKERS = max(1, (os.cpu_count() or 2) - 2)
EVAL_DISAGREE_FLAG = 30.0        # report positions where Lichess eval and ours differ by >= this win%

# --- 6.3/6.4 Model -------------------------------------------------------------
# Masters classical games (razor_pipeline.masters): Lichess broadcast database, OTB events.
MASTERS_MIN_ELO = 2200          # both players, FIDE
MASTERS_MAX_ELO = 2900          # above this is an engine event relayed as a broadcast, not humans
MASTERS_MAX_CLOCK_OVER_BASE_S = 3600  # a clock above base + 1 h is a relay glitch (seen: 19-23 h)
MASTERS_MIN_BASE_S = 2700       # first clock reading >= 45 min = classical
MASTERS_DEFAULT_INC = 30        # FIDE's usual increment, used when the header cannot be read
MASTERS_POSITIONS = 15000
MASTERS_GAME_IDX_OFFSET = 10_000_000  # keeps masters game_idx apart from the Lichess sample's

SPLIT_FRACTIONS = (0.70, 0.15, 0.15)   # train / validation (calibration) / test, grouped by game
SPLIT_SEED = 7
LGBM_PARAMS = {
    "objective": "binary",
    "learning_rate": 0.03,
    "num_leaves": 31,
    "min_child_samples": 40,
    "feature_fraction": 0.85,
    "bagging_fraction": 0.85,
    "bagging_freq": 1,
    "lambda_l2": 1.0,
    "verbose": -1,
    "seed": 7,
}
LGBM_ROUNDS = 2000
LGBM_EARLY_STOP = 100
CALIBRATION_BINS = 10
SHAP_SAMPLE = 2000               # test rows explained for the beeswarm
BEESWARM_POINTS = 300            # points per feature exported to the page
HERO_RATING_CLAMP = 2900         # hero ratings clamp (HANDOFF 6.5); masters games put 2700-2800s in training
DEFAULT_RATING = 1500           # used for the model when a PGN has no rating header
TENSION_BANDS = (0, 10, 20, 30, 40, 50, 60, 70, 80, 100)   # tension = risk x 100; bins for the validation chart
TENSION_MIN_BIN = 30            # bins with fewer test positions are left out of the chart
CALIBRATION_MAX_ECE = 0.02      # M3 acceptance: weighted |predicted - observed| over calibration deciles
