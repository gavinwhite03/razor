"""Analysis jobs: a small worker pool, an on-disk result cache and a per-IP rate limit.

One analysis takes a minute or two, so POST /analyze only queues a job and returns its id; the page
polls GET /jobs/{id} for progress. Finished results are cached on disk by key (the Lichess game id,
or a hash of a pasted PGN), so a repeat request is answered instantly and costs no engine time.
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from razor_pipeline import config

log = logging.getLogger("razor.api")

# analyze(pgn, game_id, progress) -> GameAnalysis dict. Runs in a worker thread.
Analyzer = Callable[[str, str, Callable[[float], None]], dict[str, Any]]


def pgn_key(pgn: str) -> str:
    return "pgn_" + hashlib.sha256(pgn.strip().encode("utf-8")).hexdigest()[:16]


@dataclass
class Job:
    id: str
    key: str
    status: str = "queued"          # queued | running | done | error
    progress: float = 0.0
    result: dict[str, Any] | None = None
    error: str | None = None
    eval_check: dict[str, Any] | None = None
    cached: bool = False
    finished_at: float | None = None

    def public(self) -> dict[str, Any]:
        out: dict[str, Any] = {"job_id": self.id, "status": self.status, "progress": round(self.progress, 3)}
        if self.status == "done":
            out["result"] = self.result
            out["cached"] = self.cached
            if self.eval_check is not None:
                out["eval_check"] = self.eval_check
        if self.status == "error":
            out["error"] = self.error
        return out


class RateLimited(Exception):
    def __init__(self, retry_after_s: int):
        super().__init__(f"Too many new analyses from your address. Try again in {retry_after_s // 60 + 1} min.")
        self.retry_after_s = retry_after_s


class Busy(Exception):
    pass


@dataclass
class RateLimiter:
    """Sliding window: at most ``limit`` events per ``window_s`` seconds per client."""

    limit: int
    window_s: float
    clock: Callable[[], float] = time.monotonic
    _events: dict[str, deque[float]] = field(default_factory=dict)
    _lock: threading.Lock = field(default_factory=threading.Lock)

    def hit(self, client: str) -> None:
        now = self.clock()
        with self._lock:
            q = self._events.setdefault(client, deque())
            while q and q[0] <= now - self.window_s:
                q.popleft()
            if len(q) >= self.limit:
                raise RateLimited(int(q[0] + self.window_s - now) + 1)
            q.append(now)


class ResultCache:
    """GameAnalysis JSON (plus the eval cross-check) on disk, one file per key."""

    def __init__(self, root: Path):
        self.root = root

    def _path(self, key: str) -> Path:
        return self.root / f"{key}.json"

    def get(self, key: str) -> dict[str, Any] | None:
        p = self._path(key)
        if not p.exists():
            return None
        try:
            entry = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            log.warning("unreadable cache entry %s; ignoring it", p)
            return None
        # A result from an older analysis lacks newer numbers (or computes them differently):
        # treat it as a miss so the game is analysed again the current way.
        version = (entry.get("result") or {}).get("meta", {}).get("razor_version")
        if version != config.RAZOR_VERSION:
            log.info("cache entry %s is from razor %s, not %s; re-analysing", p.name, version, config.RAZOR_VERSION)
            return None
        return entry

    def put(self, key: str, entry: dict[str, Any]) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        tmp = self._path(key).with_suffix(".tmp")
        tmp.write_text(json.dumps(entry, separators=(",", ":")), encoding="utf-8")
        tmp.replace(self._path(key))  # atomic, so a crash never leaves half a file


class JobManager:
    def __init__(
        self,
        analyze: Analyzer,
        cache: ResultCache,
        *,
        max_running: int = config.API_MAX_RUNNING_JOBS,
        max_queued: int = config.API_MAX_QUEUED_JOBS,
        job_ttl_s: float = config.API_JOB_TTL_S,
        eval_check: Callable[[str, dict[str, Any]], dict[str, Any] | None] | None = None,
    ):
        self._analyze = analyze
        self._eval_check = eval_check
        self.cache = cache
        self._pool = ThreadPoolExecutor(max_workers=max_running, thread_name_prefix="razor-job")
        self._max_active = max_running + max_queued
        self._ttl = job_ttl_s
        self._jobs: dict[str, Job] = {}
        self._active_by_key: dict[str, Job] = {}
        self._lock = threading.Lock()

    # --- lookups, called before any expensive work ---------------------------------------------
    def from_cache(self, key: str) -> Job | None:
        entry = self.cache.get(key)
        if entry is None:
            return None
        job = Job(id=uuid.uuid4().hex, key=key, status="done", progress=1.0, result=entry["result"],
                  eval_check=entry.get("eval_check"), cached=True, finished_at=time.time())
        with self._lock:
            self._jobs[job.id] = job
        return job

    def active(self, key: str) -> Job | None:
        """A queued or running job for the same game: share it instead of analysing twice."""
        with self._lock:
            return self._active_by_key.get(key)

    def get(self, job_id: str) -> Job | None:
        self._prune()
        with self._lock:
            return self._jobs.get(job_id)

    # --- submission -----------------------------------------------------------------------------
    def submit(self, key: str, game_id: str, pgn: str) -> Job:
        with self._lock:
            if key in self._active_by_key:
                return self._active_by_key[key]
            if len(self._active_by_key) >= self._max_active:
                raise Busy("Razor is busy with other games right now. Try again in a few minutes.")
            job = Job(id=uuid.uuid4().hex, key=key)
            self._jobs[job.id] = job
            self._active_by_key[key] = job
        self._pool.submit(self._run, job, game_id, pgn)
        return job

    def _run(self, job: Job, game_id: str, pgn: str) -> None:
        job.status = "running"

        def progress(p: float) -> None:
            job.progress = max(job.progress, min(p, 0.99))  # 1.0 only once the result is stored

        try:
            started = time.time()
            result = self._analyze(pgn, game_id, progress)
            check = self._eval_check(pgn, result) if self._eval_check else None
            if check and check["disagreements"]:
                log.info("eval cross-check %s: %d of %d positions disagree", game_id,
                         check["disagreements"], check["compared"])
            self.cache.put(job.key, {"result": result, "eval_check": check})
            job.result, job.eval_check = result, check
            job.status, job.progress = "done", 1.0
            log.info("analysed %s (%d plies) in %.0fs", game_id, len(result["plies"]), time.time() - started)
        except ValueError as e:  # the pipeline's own messages for bad games are visitor-safe
            job.status, job.error = "error", str(e)
        except Exception:
            log.exception("analysis of %s failed", game_id)
            job.status, job.error = "error", "Something went wrong analysing that game. It has been logged."
        finally:
            job.finished_at = time.time()
            with self._lock:
                self._active_by_key.pop(job.key, None)

    def _prune(self) -> None:
        cutoff = time.time() - self._ttl
        with self._lock:
            for jid in [j.id for j in self._jobs.values() if j.finished_at and j.finished_at < cutoff]:
                del self._jobs[jid]

    def shutdown(self) -> None:
        self._pool.shutdown(wait=False, cancel_futures=True)
