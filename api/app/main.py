"""Razor 'try any game' API (HANDOFF section 7).

POST /analyze      {"url": "<lichess game link>"} or {"pgn": "<pgn text>"} -> {"job_id", "status"}
GET  /jobs/{id}    {"status": queued|running|done|error, "progress": 0-1, "result"?, "error"?}
GET  /health       liveness, plus what is loaded

Configured through environment variables (see README and razor_pipeline/config.py):
RAZOR_ALLOWED_ORIGINS, RAZOR_MAX_RUNNING_JOBS, RAZOR_MAX_QUEUED_JOBS, RAZOR_RATE_LIMIT_JOBS,
RAZOR_RESULTS_DIR, RAZOR_LOAD_MAIA, RAZOR_TRUST_PROXY, RAZOR_STOCKFISH, RAZOR_MODELS_DIR.
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, model_validator

from razor_pipeline import RAZOR_VERSION, config, risk_model

from .eval_check import eval_check
from .jobs import Analyzer, Busy, JobManager, RateLimited, RateLimiter, ResultCache, pgn_key
from .lichess import GameError, check_game, fetch_pgn, parse_lichess_id

__all__ = ["app", "create_app", "parse_lichess_id"]

log = logging.getLogger("razor.api")


def _env_flag(name: str, default: bool) -> bool:
    return os.environ.get(name, "1" if default else "0").strip().lower() in ("1", "true", "yes")


# Comma-separated origins, e.g. "https://myportfolio.dev,http://localhost:5173"
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("RAZOR_ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5180").split(",")
    if o.strip()
]


class AnalyzeRequest(BaseModel):
    url: str | None = None
    pgn: str | None = None

    @model_validator(mode="after")
    def exactly_one(self) -> AnalyzeRequest:
        if bool(self.url) == bool(self.pgn):
            raise ValueError("Send either 'url' or 'pgn', not both or neither.")
        return self


def _client_ip(request: Request, trust_proxy: bool) -> str:
    """The caller's address. Behind a reverse proxy, set RAZOR_TRUST_PROXY=1 to use X-Forwarded-For."""
    if trust_proxy:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def create_app(
    *,
    analyzer: Analyzer | None = None,
    http_transport: httpx.AsyncBaseTransport | None = None,
    results_dir: Path | None = None,
    rate_limiter: RateLimiter | None = None,
    max_running: int = config.API_MAX_RUNNING_JOBS,
    max_queued: int = config.API_MAX_QUEUED_JOBS,
) -> FastAPI:
    """Build the app. Tests pass a fake analyzer and a recorded Lichess transport; production passes
    nothing, and Stockfish, Maia-2 and both risk models are loaded once at startup."""
    trust_proxy = _env_flag("RAZOR_TRUST_PROXY", False)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine_analyzer = None
        run = analyzer
        if run is None:
            from .analyzer import EngineAnalyzer

            engine_analyzer = EngineAnalyzer(load_maia=_env_flag("RAZOR_LOAD_MAIA", True), max_running=max_running)
            run = engine_analyzer
        app.state.jobs = JobManager(
            run, ResultCache(results_dir or config.API_RESULTS_DIR),
            max_running=max_running, max_queued=max_queued, eval_check=eval_check,
        )
        app.state.limiter = rate_limiter or RateLimiter(config.API_RATE_LIMIT_JOBS, config.API_RATE_LIMIT_WINDOW_S)
        app.state.http = httpx.AsyncClient(transport=http_transport)
        app.state.loaded = {
            "maia": engine_analyzer.maia is not None if engine_analyzer else None,
            "risk_models": [v for v in ("with_clock", "no_clock") if risk_model.available(v)],
        }
        try:
            yield
        finally:
            await app.state.http.aclose()
            app.state.jobs.shutdown()
            if engine_analyzer is not None:
                engine_analyzer.close()

    app = FastAPI(title="Razor API", version=RAZOR_VERSION, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(GameError)
    async def _game_error(_: Request, e: GameError) -> JSONResponse:
        return JSONResponse(status_code=e.status, content={"detail": str(e)})

    @app.get("/health")
    def health(request: Request) -> dict[str, Any]:
        return {"status": "ok", "version": RAZOR_VERSION, "loaded": request.app.state.loaded}

    @app.post("/analyze", status_code=202)
    async def analyze(req: AnalyzeRequest, request: Request) -> dict[str, Any]:
        jobs: JobManager = request.app.state.jobs
        if req.url:
            key = game_id = parse_lichess_id(req.url)
        else:
            check_game(req.pgn or "")  # fail fast, before the rate limit counts it
            key = game_id = pgn_key(req.pgn or "")

        # Cached or already running: answer without touching Lichess, the engine or the rate limit.
        job = jobs.from_cache(key) or jobs.active(key)
        if job is not None:
            return {"job_id": job.id, "status": job.status}

        try:
            request.app.state.limiter.hit(_client_ip(request, trust_proxy))
        except RateLimited as e:
            raise HTTPException(status_code=429, detail=str(e), headers={"Retry-After": str(e.retry_after_s)}) from e

        pgn = await fetch_pgn(game_id, request.app.state.http) if req.url else (req.pgn or "")
        check_game(pgn)
        try:
            job = jobs.submit(key, game_id, pgn)
        except Busy as e:
            raise HTTPException(status_code=503, detail=str(e), headers={"Retry-After": "120"}) from e
        return {"job_id": job.id, "status": job.status}

    @app.get("/jobs/{job_id}")
    def job(job_id: str, request: Request) -> dict[str, Any]:
        j = request.app.state.jobs.get(job_id)
        if j is None:
            raise HTTPException(status_code=404, detail="Unknown or expired job. Start the analysis again.")
        return j.public()

    return app


app = create_app()
