"""Maia-2 wrapper: how likely is a human of a given rating to play a move? (HANDOFF 5.7)

Maia-2 (MIT) buckets ratings into 100-point bins from "<1100" to ">=2000", so ratings are
clamped into [MAIA_ELO_MIN, MAIA_ELO_MAX]: the 2000 toggle means "2000 and above".
For the reference ratings both players are assumed equal (elo_self == elo_oppo); a user's game
(``player`` in human_stats) uses each mover's own rating against the opponent's.
Weights (~280 MB per model) download from Google Drive on first use into pipeline/data/maia2_models.
"""

from __future__ import annotations

from typing import Any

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

    def human_stats(
        self, fen: str, good: list[str], sweep: dict[str, float], player: tuple[int, int] | None = None
    ) -> dict[str, Any]:
        """Human odds and expected loss, from one Maia pass per reference rating (+1 for ``player``).

        Returns (schema shapes):
          findability / expected_loss / obvious_from: keyed "1200"/"1600"/"2000". When the
            position is obvious to a lower rating (metrics.obvious_rating), that rating's move
            distribution is used for both numbers and named in obvious_from (else null).
          player: for a user's game, the same at the mover's own rating against the opponent's
            ({rating, odds, loss, obvious_from}); None when ``player`` is None.
        ``player`` is (mover rating, opponent rating), unclamped.
        """
        from . import metrics

        probs = {r: self.move_probs(fen, r, r) for r in config.FINDABILITY_RATINGS}

        def summarise(target: int, target_probs: dict[str, float]) -> tuple[float, float, int | None]:
            src = metrics.obvious_rating(target, target_probs, probs, good, sweep)
            use = probs[src] if src is not None else target_probs
            odds = round(min(1.0, float(sum(use.get(u, 0.0) for u in good))), 4)
            return odds, round(metrics.expected_loss(sweep, use), 2), src

        out: dict[str, Any] = {"findability": {}, "expected_loss": {}, "obvious_from": {}, "player": None}
        for r in config.FINDABILITY_RATINGS:
            odds, loss, src = summarise(r, probs[r])
            out["findability"][str(r)] = odds
            out["expected_loss"][str(r)] = loss
            out["obvious_from"][str(r)] = src
        if player is not None:
            own, opp = player
            odds, loss, src = summarise(clamp_elo(own), self.move_probs(fen, own, opp))
            out["player"] = {"rating": own, "odds": odds, "loss": loss, "obvious_from": src}
        return out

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
