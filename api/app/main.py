"""Razor 'try any game' API (HANDOFF section 7).

M0: app skeleton, CORS, /health, Lichess URL parsing and request validation.
The job queue, cache, limits and real analysis arrive in M4.
"""

from __future__ import annotations

import os
import re

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, model_validator

from razor_pipeline import RAZOR_VERSION

# Comma-separated origins, e.g. "https://myportfolio.dev,http://localhost:5173"
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("RAZOR_ALLOWED_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]

app = FastAPI(title="Razor API", version=RAZOR_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# lichess.org/<8-char id>, optionally followed by more id chars (12-char player URLs),
# /white, /black, or a #move anchor.
_LICHESS_RE = re.compile(r"^(?:https?://)?(?:www\.)?lichess\.org/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/#?].*)?$")


def parse_lichess_id(url: str) -> str:
    """Return the 8-character Lichess game id from a game URL, or raise ValueError."""
    m = _LICHESS_RE.match(url.strip())
    if not m:
        raise ValueError("That doesn't look like a Lichess game link (lichess.org/xxxxxxxx).")
    return m.group(1)


class AnalyzeRequest(BaseModel):
    url: str | None = None
    pgn: str | None = None

    @model_validator(mode="after")
    def exactly_one(self) -> AnalyzeRequest:
        if bool(self.url) == bool(self.pgn):
            raise ValueError("Send either 'url' or 'pgn', not both or neither.")
        return self


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": RAZOR_VERSION}


@app.post("/analyze", status_code=202)
def analyze(req: AnalyzeRequest) -> dict[str, str]:
    if req.url:
        try:
            parse_lichess_id(req.url)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e)) from e
    raise HTTPException(status_code=501, detail="Analysis jobs arrive in milestone M4.")


@app.get("/jobs/{job_id}")
def job(job_id: str) -> dict[str, str]:
    raise HTTPException(status_code=404, detail="Unknown job.")
