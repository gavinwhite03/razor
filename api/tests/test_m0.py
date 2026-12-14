import pytest
from fastapi.testclient import TestClient

from app.main import app, parse_lichess_id

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


@pytest.mark.parametrize(
    "url",
    [
        "https://lichess.org/abcd1234",
        "lichess.org/abcd1234/white",
        "https://lichess.org/abcd1234/black#32",
        "https://lichess.org/abcd1234wxyz",   # player-specific 12-char link
        "https://www.lichess.org/abcd1234?foo=1",
    ],
)
def test_parse_lichess_id(url):
    assert parse_lichess_id(url) == "abcd1234"


@pytest.mark.parametrize("url", ["https://chess.com/game/123", "lichess.org/abc", ""])
def test_parse_lichess_id_rejects(url):
    with pytest.raises(ValueError):
        parse_lichess_id(url)


def test_analyze_validation():
    assert client.post("/analyze", json={}).status_code == 422
    assert client.post("/analyze", json={"url": "nope"}).status_code == 422
    assert client.post("/analyze", json={"url": "https://lichess.org/abcd1234"}).status_code == 501
