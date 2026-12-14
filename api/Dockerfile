# Razor API image. Host-agnostic: configure with environment variables.
# Build from the repo root:  docker build -f api/Dockerfile -t razor-api .
# M0 draft: Stockfish is installed; Maia-2 weight pre-download is added in M4.
FROM python:3.12-slim

# Stockfish (GPL-3). Debian's package ships its licence under /usr/share/doc/stockfish.
RUN apt-get update \
 && apt-get install -y --no-install-recommends stockfish \
 && rm -rf /var/lib/apt/lists/*
ENV RAZOR_STOCKFISH=/usr/games/stockfish \
    RAZOR_SCHEMA=/srv/schema/game_analysis.schema.json

WORKDIR /srv
COPY schema/ schema/
COPY pipeline/ pipeline/
COPY api/ api/
RUN pip install --no-cache-dir ./pipeline ./api

ENV RAZOR_ALLOWED_ORIGINS=http://localhost:5173
EXPOSE 8000
WORKDIR /srv/api
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
