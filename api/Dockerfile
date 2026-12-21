# Razor API image. Host-agnostic: configure with environment variables (see api/README.md).
# Build from the repo root:  docker build -f api/Dockerfile -t razor-api .
# Run:                       docker run -p 8000:8000 -v razor-results:/srv/data/api_results razor-api
FROM python:3.12-slim

# Stockfish (GPL-3). Debian's package ships its licence under /usr/share/doc/stockfish.
# Its version can trail the Stockfish 19 used for the hero data; meta.engine.version records which ran.
# libgomp1: OpenMP runtime that LightGBM loads; python:slim does not ship it.
RUN apt-get update \
 && apt-get install -y --no-install-recommends stockfish libgomp1 \
 && rm -rf /var/lib/apt/lists/*

ENV RAZOR_STOCKFISH=/usr/games/stockfish \
    RAZOR_SCHEMA=/srv/schema/game_analysis.schema.json \
    RAZOR_MODELS_DIR=/srv/pipeline/models \
    RAZOR_DATA_DIR=/srv/data \
    PIP_NO_CACHE_DIR=1

WORKDIR /srv
# CPU-only torch for Maia-2: the default wheel bundles CUDA and is several GB larger.
RUN pip install torch --index-url https://download.pytorch.org/whl/cpu

COPY schema/ schema/
COPY pipeline/ pipeline/
COPY api/ api/
RUN pip install "./pipeline[engine]" ./api

# Pre-download the Maia-2 weights so startup needs no network and the first job isn't slow.
RUN python -c "from razor_pipeline.maia import Maia; Maia()" \
 && test -n "$(ls /srv/data/maia2_models)"

ENV RAZOR_ALLOWED_ORIGINS=http://localhost:5173 \
    RAZOR_MAX_RUNNING_JOBS=1
EXPOSE 8000
WORKDIR /srv/api
# One process only: the job table lives in memory. Concurrency comes from RAZOR_MAX_RUNNING_JOBS.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
