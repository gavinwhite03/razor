import pytest

from razor_pipeline import config
from razor_pipeline.maia import clamp_elo

WEIGHTS = config.DATA_DIR / "maia2_models" / f"{config.MAIA_MODEL_TYPE}_model.pt"


def test_clamp_elo():
    assert clamp_elo(2812) == config.MAIA_ELO_MAX
    assert clamp_elo(600) == config.MAIA_ELO_MIN
    assert clamp_elo(1600) == 1600


@pytest.mark.skipif(not WEIGHTS.exists(), reason="Maia-2 weights not downloaded")
def test_findability_shape_and_range():
    from razor_pipeline.maia import Maia

    m = Maia()
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"  # Qxf7# available
    f = m.findability(fen, ["h5f7"])
    assert set(f) == {str(r) for r in config.FINDABILITY_RATINGS}
    assert all(0.3 < v <= 1 for v in f.values())
    # More good moves can only raise the odds.
    wider = m.findability(fen, ["h5f7", "c4f7"])
    assert all(wider[r] >= f[r] for r in f)
    # Black to move: Maia mirrors the board internally; probabilities must still sum to ~1.
    probs = m.move_probs("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", 1600, 1600)
    assert abs(sum(probs.values()) - 1) < 0.01 and "b8c6" in probs
