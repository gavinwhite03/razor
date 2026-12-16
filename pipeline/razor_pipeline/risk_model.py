"""Load a trained blunder-risk model and score positions (used by analyze_game and the API).

A model is a LightGBM text file plus an isotonic calibration stored as (x, y) knots, applied
with linear interpolation (the same thing sklearn's IsotonicRegression.predict does).
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from . import config

MODELS_DIR = config.PIPELINE_DIR / "models"


def model_path(variant: str) -> Path:
    return MODELS_DIR / f"risk_{variant}.txt"


def calibration_path(variant: str) -> Path:
    return MODELS_DIR / f"risk_{variant}.calibration.json"


def available(variant: str) -> bool:
    return model_path(variant).exists() and calibration_path(variant).exists()


class RiskModel:
    def __init__(self, variant: str):
        import lightgbm as lgb

        self.variant = variant
        self.booster = lgb.Booster(model_file=str(model_path(variant)))
        cal = json.loads(calibration_path(variant).read_text(encoding="utf-8"))
        self.features: list[str] = cal["features"]
        self._x = np.asarray(cal["x"])
        self._y = np.asarray(cal["y"])

    def predict_many(self, rows: list[dict[str, float]]) -> list[float]:
        if not rows:
            return []
        X = np.array([[r[f] for f in self.features] for r in rows], dtype=float)
        raw = self.booster.predict(X)
        return np.interp(raw, self._x, self._y).tolist()

    def predict(self, row: dict[str, float]) -> float:
        return self.predict_many([row])[0]


@lru_cache(maxsize=2)
def load(variant: str) -> RiskModel:
    return RiskModel(variant)
