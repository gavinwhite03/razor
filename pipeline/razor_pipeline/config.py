"""All Razor thresholds, depths and paths. Never inline these elsewhere (HANDOFF section 11)."""

from __future__ import annotations

import os
from pathlib import Path

RAZOR_VERSION = "0.1.0"

# --- Paths -------------------------------------------------------------------
PIPELINE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = PIPELINE_DIR.parent
DATA_DIR = PIPELINE_DIR / "data"          # gitignored
MODELS_DIR = PIPELINE_DIR / "models"
# Overridable so a non-editable install (e.g. the API Docker image) can still find the schema.
SCHEMA_PATH = Path(os.environ.get("RAZOR_SCHEMA", REPO_DIR / "schema" / "game_analysis.schema.json"))
WEB_DATA_DIR = REPO_DIR / "web" / "public" / "data"
HERO_PGN_PATH = Path(__file__).resolve().parent / "data_files" / "kasparov_topalov_1999.pgn"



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
# Two-stage sweep (deviation from the brief, for speed): score every move at a shallow depth,
# then re-search at full sweep depth only moves within PRESCREEN_MARGIN win% of the best.
# A full depth-14 MultiPV over ~40 moves took ~4.5 min per position on the dev laptop.
HERO_DEPTH_PRESCREEN = 8
API_DEPTH_PRESCREEN = 6
PRESCREEN_MARGIN = 30.0         # win%; must stay well above HOLD_MARGIN
HERO_DEPTH_THREAT = 14          # null-move threat search (brief leaves depth open)
API_TIME_THREAT_S = 0.3

# --- 5.3 Holds / labels ------------------------------------------------------
HOLD_MARGIN = 10.0              # win% points below best that still "holds"
WIN_THRESHOLD = 70.0            # mover win% counted as "winning"
SPOTLIGHT_MAX = 3               # show "{k} of {N} hold" up to this many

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
FINDABILITY_GAP = 10.0          # show if best beats 2nd-best by this many win%

# --- 5.8 Danger / pieces -----------------------------------------------------
# Attacker weights for danger zones and pressure edge thickness.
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

# --- 6. Training data --------------------------------------------------------
RATING_BANDS = (0, 1200, 1600, 2000, 2400, 10_000)
TRAIN_GAMES = 50_000
TRAIN_POSITIONS = 150_000
SKIP_OPENING_PLIES = 8
TRAIN_DEPTH_SWEEP = 12
HERO_RATING_CLAMP = 2400        # hero ratings clamped into the top training band
