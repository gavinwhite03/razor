"""Maia-2 wrapper: how likely is a human of a given rating to play a move? (HANDOFF 5.7)

Maia-2 (MIT) buckets ratings into 100-point bins from "<1100" to ">=2000", so ratings are
clamped into [MAIA_ELO_MIN, MAIA_ELO_MAX]: the 2000 toggle means "2000 and above".
Both players are assumed to have the reference rating (elo_self == elo_oppo).
Weights (~280 MB per model) download from Google Drive on first use into pipeline/data/maia2_models.
"""

from __future__ import annotations

from . import config


def clamp_elo(elo: int) -> int:
    return max(config.MAIA_ELO_MIN, min(config.MAIA_ELO_MAX, elo))


class Maia:
    def __init__(self, model_type: str = config.MAIA_MODEL_TYPE, device: str = "cpu"):
        # Imported lazily: torch is heavy and only needed when findability is computed.
        from maia2 import inference, model

        save_root = config.DATA_DIR / "maia2_models"
        save_root.mkdir(parents=True, exist_ok=True)
        self._inference = inference
        self._model = model.from_pretrained(type=model_type, device=device, save_root=str(save_root))
        self._prepared = inference.prepare()

    def move_probs(self, fen: str, elo_self: int, elo_oppo: int) -> dict[str, float]:
        """{uci: probability} over legal moves, for the side to move in ``fen``."""
        probs, _win = self._inference.inference_each(
            self._model, self._prepared, fen, clamp_elo(elo_self), clamp_elo(elo_oppo)
        )
        return probs

    def findability(self, fen: str, good: list[str]) -> dict[str, float]:
        """Probability a human plays any of the ``good`` moves, per reference rating (schema shape).

        ``good`` is metrics.good_moves: the moves that work here. With a single good move this is
        the odds of finding that move; with several it is the odds of not going wrong.
        """
        out = {}
        for r in config.FINDABILITY_RATINGS:
            probs = self.move_probs(fen, r, r)
            out[str(r)] = round(min(1.0, float(sum(probs.get(u, 0.0) for u in good))), 4)
        return out
