"""API tests. Lichess is replaced by a recorded export (fixtures/) and the engine by the dummy builder,
so these run in CI without network access, Stockfish or Maia-2."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.jobs import RateLimiter
from app.lichess import GameError, check_game, parse_lichess_id
from app.main import create_app
from razor_pipeline.analyze_game import build_dummy, validate

FIXTURES = Path(__file__).parent / "fixtures"
GAME_ID = "K9ztRmIa"
RECORDED = (FIXTURES / f"lichess_{GAME_ID}.pgn").read_text(encoding="utf-8")


class FakeLichess:
    """httpx transport that serves recorded exports and counts requests."""

    def __init__(self, games: dict[str, str] | None = None, status: int | None = None, fail: bool = False):
        self.games = {GAME_ID: RECORDED} if games is None else games
        self.status, self.fail, self.calls = status, fail, 0

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        if self.fail:
            raise httpx.ConnectError("offline", request=request)
        if self.status is not None:
            return httpx.Response(self.status, text="")
        gid = request.url.path.rsplit("/", 1)[-1]
        assert request.url.params["clocks"] == "true" and request.url.params["evals"] == "true"
        if gid not in self.games:
            return httpx.Response(404, text="<html>not found</html>", headers={"content-type": "text/html"})
        return httpx.Response(200, text=self.games[gid], headers={"content-type": "application/x-chess-pgn"})


def dummy_analyzer(pgn: str, game_id: str, progress) -> dict:
    progress(0.5)
    return build_dummy(pgn, game_id)


def make_client(tmp_path, *, lichess=None, analyzer=dummy_analyzer, **kw) -> tuple[TestClient, FakeLichess]:
    lichess = lichess or FakeLichess()
    app = create_app(analyzer=analyzer, http_transport=httpx.MockTransport(lichess), results_dir=tmp_path, **kw)
    return TestClient(app), lichess


def wait(client: TestClient, job_id: str, timeout: float = 10.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        body = client.get(f"/jobs/{job_id}").json()
        if body["status"] in ("done", "error"):
            return body
        time.sleep(0.02)
    raise AssertionError(f"job {job_id} did not finish")


def pgn_with_plies(n: int, result: str = "1/2-1/2", extra_headers: str = "") -> str:
    """A legal game of n plies: both knights shuffle out and back."""
    cycle = ["Nf3", "Nf6", "Ng1", "Ng8"]
    moves = [cycle[i % 4] for i in range(n)]
    body = " ".join(f"{i // 2 + 1}. {m}" if i % 2 == 0 else m for i, m in enumerate(moves))
    return f'[Event "t"]\n[Result "{result}"]\n{extra_headers}\n{body} {result}\n'


# --- links --------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "url",
    [
        "https://lichess.org/abcd1234",
        "https://lichess.org/game/abcd1234",   # the form in Lichess's own Site header
        "lichess.org/abcd1234/white",
        "https://lichess.org/abcd1234/black#32",
        "https://lichess.org/abcd1234wxyz",    # player-specific 12-character link
        "https://www.lichess.org/abcd1234?foo=1",
    ],
)
def test_parse_lichess_id(url):
    assert parse_lichess_id(url) == "abcd1234"


@pytest.mark.parametrize("url", ["https://chess.com/game/123", "lichess.org/abc", "", "lichess.org/@/someone"])
def test_parse_lichess_id_rejects(url):
    with pytest.raises(GameError):
        parse_lichess_id(url)


# --- game checks --------------------------------------------------------------------------------
def test_recorded_game_passes_checks():
    assert check_game(RECORDED).plies == 65


@pytest.mark.parametrize(
    ("pgn", "message"),
    [
        (pgn_with_plies(10, result="*"), "isn't finished"),
        (pgn_with_plies(10, extra_headers='[Variant "Atomic"]'), "Only standard chess"),
        (pgn_with_plies(10, extra_headers='[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]'), "custom starting"),
        (pgn_with_plies(162), r"too long \(162 half-moves\)"),
        ('[Event "t"]\n\n1. e4 e5 2. Ke3 *', "illegal"),
    ],
)
def test_check_game_rejects(pgn, message):
    with pytest.raises(GameError, match=message):
        check_game(pgn)


def test_160_plies_is_allowed():
    assert check_game(pgn_with_plies(160)).plies == 160


# --- endpoints ----------------------------------------------------------------------------------
def test_health(tmp_path):
    client, _ = make_client(tmp_path)
    with client:
        r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_analyze_lichess_url_end_to_end(tmp_path):
    client, lichess = make_client(tmp_path)
    with client:
        r = client.post("/analyze", json={"url": f"https://lichess.org/{GAME_ID}/black#12"})
        assert r.status_code == 202
        body = wait(client, r.json()["job_id"])
    assert body["status"] == "done" and body["progress"] == 1.0 and body["cached"] is False
    validate(body["result"])
    assert body["result"]["meta"]["id"] == GAME_ID and len(body["result"]["plies"]) == 65
    # The recorded export has a Lichess eval after every move (it ended by resignation, not mate).
    assert body["eval_check"]["compared"] == 65
    assert lichess.calls == 1


def test_repeat_request_is_served_from_cache(tmp_path):
    client, lichess = make_client(tmp_path)
    with client:
        wait(client, client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"])
        r = client.post("/analyze", json={"url": f"https://lichess.org/game/{GAME_ID}"})
        assert r.json()["status"] == "done"
        body = client.get(f"/jobs/{r.json()['job_id']}").json()
    assert body["cached"] is True and body["result"]["meta"]["id"] == GAME_ID
    assert lichess.calls == 1  # no second fetch, no second analysis
    assert (tmp_path / f"{GAME_ID}.json").exists()


def test_cache_survives_restart(tmp_path):
    client, _ = make_client(tmp_path)
    with client:
        wait(client, client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"])
    client2, lichess2 = make_client(tmp_path)
    with client2:
        r = client2.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"})
    assert r.json()["status"] == "done" and lichess2.calls == 0


def test_results_from_an_older_analysis_are_redone(tmp_path):
    client, _ = make_client(tmp_path)
    with client:
        wait(client, client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"])
    # Age the cached result: it now looks like it came from an earlier Razor version.
    path = tmp_path / f"{GAME_ID}.json"
    entry = json.loads(path.read_text(encoding="utf-8"))
    entry["result"]["meta"]["razor_version"] = "0.0.1"
    path.write_text(json.dumps(entry), encoding="utf-8")
    client2, lichess2 = make_client(tmp_path)
    with client2:
        body = wait(client2, client2.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"])
    assert body["cached"] is False and lichess2.calls == 1


def test_pasted_pgn(tmp_path):
    client, lichess = make_client(tmp_path)
    with client:
        r = client.post("/analyze", json={"pgn": RECORDED})
        body = wait(client, r.json()["job_id"])
    assert body["status"] == "done" and body["result"]["meta"]["id"].startswith("pgn_")
    assert lichess.calls == 0


@pytest.mark.parametrize(
    ("lichess", "status", "message"),
    [
        (FakeLichess(games={}), 404, "couldn't find that game"),
        (FakeLichess(status=429), 503, "slow down"),
        (FakeLichess(status=500), 502, "unexpected response"),
        (FakeLichess(fail=True), 502, "Couldn't reach Lichess"),
        (FakeLichess(games={GAME_ID: pgn_with_plies(10, result="*")}), 422, "isn't finished"),
        (FakeLichess(games={GAME_ID: pgn_with_plies(170)}), 422, "too long"),
    ],
)
def test_friendly_errors(tmp_path, lichess, status, message):
    client, _ = make_client(tmp_path, lichess=lichess)
    with client:
        r = client.post("/analyze", json={"url": f"https://lichess.org/{GAME_ID}"})
    assert r.status_code == status and message in r.json()["detail"]


def test_request_validation(tmp_path):
    client, _ = make_client(tmp_path)
    with client:
        assert client.post("/analyze", json={}).status_code == 422
        assert client.post("/analyze", json={"url": "x", "pgn": "y"}).status_code == 422
        r = client.post("/analyze", json={"url": "https://chess.com/game/1"})
        assert r.status_code == 422 and "Lichess game link" in r.json()["detail"]
        assert client.get("/jobs/nope").status_code == 404


def test_rate_limit_counts_new_analyses_only(tmp_path):
    games = {GAME_ID: RECORDED, "aaaaaaaa": RECORDED, "bbbbbbbb": RECORDED}
    client, _ = make_client(tmp_path, lichess=FakeLichess(games=games), rate_limiter=RateLimiter(2, 3600))
    with client:
        for gid in (GAME_ID, "aaaaaaaa"):
            wait(client, client.post("/analyze", json={"url": f"lichess.org/{gid}"}).json()["job_id"])
        # A cached game doesn't count...
        assert client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).status_code == 202
        # ...but a third new one does.
        r = client.post("/analyze", json={"url": "lichess.org/bbbbbbbb"})
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0


def _blocking_analyzer():
    release = threading.Event()

    def analyze(pgn, game_id, progress):
        progress(0.3)
        release.wait(10)
        return build_dummy(pgn, game_id)

    return analyze, release


def test_same_game_shares_one_job(tmp_path):
    analyze, release = _blocking_analyzer()
    client, lichess = make_client(tmp_path, analyzer=analyze)
    with client:
        a = client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"]
        b = client.post("/analyze", json={"url": f"lichess.org/game/{GAME_ID}"}).json()["job_id"]
        running = client.get(f"/jobs/{a}").json()
        release.set()
        wait(client, a)
    assert a == b and lichess.calls == 1
    assert running["status"] in ("queued", "running") and "result" not in running


def test_busy_when_queue_full(tmp_path):
    analyze, release = _blocking_analyzer()
    games = {GAME_ID: RECORDED, "aaaaaaaa": RECORDED}
    client, _ = make_client(tmp_path, analyzer=analyze, lichess=FakeLichess(games=games), max_running=1, max_queued=0)
    with client:
        client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"})
        r = client.post("/analyze", json={"url": "lichess.org/aaaaaaaa"})
        release.set()
    assert r.status_code == 503 and "busy" in r.json()["detail"]


def test_analysis_failures_become_job_errors(tmp_path):
    def boom(pgn, game_id, progress):
        raise RuntimeError("engine crashed: /secret/path")

    client, _ = make_client(tmp_path, analyzer=boom)
    with client:
        body = wait(client, client.post("/analyze", json={"url": f"lichess.org/{GAME_ID}"}).json()["job_id"])
    assert body["status"] == "error" and "/secret" not in body["error"]
    assert not (tmp_path / f"{GAME_ID}.json").exists()  # failures are not cached


def test_locked_maia_forwards_everything_the_pipeline_calls():
    # analyze_game calls maia.human_stats; the API's thread-safe wrapper must expose it too.
    from app.analyzer import _LockedMaia

    class FakeMaia:
        def findability(self, fen, good):
            return {"2000": 0.5}

        def human_stats(self, fen, good, sweep, player=None):
            return {"findability": {"2000": 0.5}, "player": player}

    locked = _LockedMaia(FakeMaia())
    assert locked.findability("fen", []) == {"2000": 0.5}
    assert locked.human_stats("fen", [], {}, (1500, 1600)) == {"findability": {"2000": 0.5}, "player": (1500, 1600)}
