# Razor API

Analyses any finished public Lichess game (or a pasted PGN) into a `GameAnalysis` JSON for the
Razor player. It wraps `razor_pipeline.analyze_game` with a job queue, an on-disk result cache and
limits. The spec is in HANDOFF section 7.

| Method | Path | Returns |
|---|---|---|
| `POST` | `/analyze` with `{"url": "https://lichess.org/xxxxxxxx"}` or `{"pgn": "..."}` | `202 {"job_id", "status"}` |
| `GET` | `/jobs/{job_id}` | `{"status": queued\|running\|done\|error, "progress": 0-1, "result"?, "error"?, "eval_check"?, "cached"?}` |
| `GET` | `/health` | `{"status": "ok", "version", "loaded": {"maia", "risk_models"}}` |

Bad requests come back at once with a message meant for the visitor, in the `detail` field:

| Status | When |
|---|---|
| 422 | not a Lichess link, unfinished game, non-standard variant, custom start, over 160 plies, unreadable PGN |
| 404 | Lichess can't find the game (private, deleted or mistyped) |
| 429 | per-IP limit reached; the `Retry-After` header gives the wait in seconds |
| 502 / 503 | Lichess unreachable or rate-limiting, or the API queue is full |

## How a job works

- **Cache:** results are cached by Lichess game id, or by a hash of a pasted PGN. A repeat request is
  answered at once, and doesn't count against the rate limit.
- **Duplicates:** two requests for the same game while it is being analysed share one job.
- **Speed:** a ~80-ply blitz game takes about 2 minutes on a laptop CPU, using the API engine budgets
  in `config.py` (`API_*`).
- **Eval cross-check:** when the Lichess PGN has evals, `eval_check` says how many positions disagree
  with our own engine by 30 or more win%.

## Run locally

```powershell
cd api
..\.venv\Scripts\python -m uvicorn app.main:app --port 8010
```

## Docker

```powershell
docker build -f api/Dockerfile -t razor-api .
docker run -p 8000:8000 -v razor-results:/srv/data/api_results razor-api
```

The image installs Stockfish and CPU-only torch, bundles both risk models and downloads the Maia-2
weights at build time. Run a single uvicorn process: the job table lives in memory.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `RAZOR_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:5180` | CORS origins, comma-separated |
| `RAZOR_MAX_RUNNING_JOBS` | `1` | concurrent analyses; the CPU threads are split between them |
| `RAZOR_MAX_QUEUED_JOBS` | `20` | waiting jobs before the API answers 503 |
| `RAZOR_RATE_LIMIT_JOBS` | `10` | new analyses per IP per hour |
| `RAZOR_TRUST_PROXY` | `0` | set to `1` behind a reverse proxy, to rate-limit by `X-Forwarded-For` |
| `RAZOR_RESULTS_DIR` | `$RAZOR_DATA_DIR/api_results` | result cache; mount a volume here |
| `RAZOR_LOAD_MAIA` | `1` | set to `0` to skip Maia-2; `findability` is then null |
| `RAZOR_ENGINE_THREADS` / `RAZOR_ENGINE_HASH_MB` | CPUs − 1 / 256 | Stockfish resources |
| `RAZOR_STOCKFISH`, `RAZOR_MODELS_DIR`, `RAZOR_DATA_DIR`, `RAZOR_SCHEMA` | set in the image | paths |
