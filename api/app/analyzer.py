"""The real analyser: Stockfish per worker thread, Maia-2 and both risk models loaded once at startup."""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from typing import Any

from razor_pipeline import config, risk_model
from razor_pipeline.analyze_game import API_SETTINGS, analyze_game, validate
from razor_pipeline.engine import Engine

log = logging.getLogger("razor.api")


class _LockedMaia:
    """Maia-2 shared by the worker threads; one inference at a time keeps torch predictable."""

    def __init__(self, maia: Any):
        self._maia = maia
        self._lock = threading.Lock()

    def findability(self, fen: str, good: list[str]) -> dict[str, float]:
        with self._lock:
            return self._maia.findability(fen, good)

    def human_stats(
        self, fen: str, good: list[str], sweep: dict[str, float], player: tuple[int, int] | None = None
    ) -> dict[str, Any]:
        """Human odds and expected loss (razor_pipeline.maia.Maia.human_stats), under the lock."""
        with self._lock:
            return self._maia.human_stats(fen, good, sweep, player)


class EngineAnalyzer:
    def __init__(self, *, load_maia: bool = True, max_running: int = config.API_MAX_RUNNING_JOBS):
        # Split the CPU between concurrent jobs rather than oversubscribing it.
        self._threads = max(1, config.ENGINE_THREADS // max(1, max_running))
        self._local = threading.local()
        self._engines: list[Engine] = []
        self._engines_lock = threading.Lock()

        for variant in ("with_clock", "no_clock"):
            if risk_model.available(variant):
                risk_model.load(variant)  # lru-cached: analyze_game reuses this instance
            else:
                log.warning("risk model %s not found in %s: blunder_risk falls back to the placeholder",
                            variant, config.MODELS_DIR)
        self.maia = None
        if load_maia:
            from razor_pipeline.maia import Maia

            self.maia = _LockedMaia(Maia())
        else:
            log.warning("Maia-2 disabled: findability will be null")

    def _engine(self) -> Engine:
        eng = getattr(self._local, "engine", None)
        if eng is None:
            eng = Engine(threads=self._threads)
            eng.open()
            self._local.engine = eng
            with self._engines_lock:
                self._engines.append(eng)
        return eng

    def __call__(self, pgn: str, game_id: str, progress: Callable[[float], None]) -> dict[str, Any]:
        analysis = analyze_game(
            pgn, game_id, self._engine(), maia=self.maia, settings=API_SETTINGS,
            source_url=f"https://lichess.org/{game_id}" if not game_id.startswith("pgn_") else None,
            max_plies=config.API_MAX_PLIES, progress=progress,
            player_ratings=True,  # users' games: odds and sharpness at each player's own rating
        )
        validate(analysis)
        return analysis

    def close(self) -> None:
        with self._engines_lock:
            for eng in self._engines:
                eng.close()
            self._engines.clear()
