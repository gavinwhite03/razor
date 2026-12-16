"""Train the blunder-risk models (HANDOFF 6.3-6.4).

For each variant (with_clock, no_clock):
  * split games 70/15/15 into train / validation / test (grouped by game, so no game leaks),
  * fit LightGBM on train, early-stopping on a held-out 10% of the TRAIN games,
  * fit isotonic calibration on validation,
  * fit the two baselines on train (sharpness-only logistic regression; rating + clock heuristic),
  * save the model to pipeline/models/ and test-set predictions to data/ for evaluate.py.

Models are stored as LightGBM text + calibration JSON (no pickles), so they load anywhere.

    python -m razor_pipeline.train
"""

from __future__ import annotations

import json
import sys

import numpy as np

from . import config
from .dataset import load_features
from .features import FEATURES
from .risk_model import MODELS_DIR, calibration_path, model_path

LABEL = "blunder"
SHARPNESS_BASELINE = ["sharpness"]
HEURISTIC_BASELINE = ["mover_rating", "clock_fraction", "log_clock_seconds"]


def split_games(game_ids: np.ndarray, seed: int = config.SPLIT_SEED) -> np.ndarray:
    """'train' / 'val' / 'test' per row, assigned per game."""
    rng = np.random.default_rng(seed)
    unique = np.unique(game_ids)
    rng.shuffle(unique)
    a = int(len(unique) * config.SPLIT_FRACTIONS[0])
    b = a + int(len(unique) * config.SPLIT_FRACTIONS[1])
    which = {g: "train" for g in unique[:a]} | {g: "val" for g in unique[a:b]} | {g: "test" for g in unique[b:]}
    return np.array([which[g] for g in game_ids])


def _logreg(train, cols):
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(train[cols], train[LABEL])


def train_variant(df, variant: str) -> dict:
    import lightgbm as lgb
    from sklearn.isotonic import IsotonicRegression

    cols = FEATURES[variant]
    train, val, test = (df[df.split == s] for s in ("train", "val", "test"))

    # Early-stopping set: 10% of the training GAMES (never the calibration or test games).
    rng = np.random.default_rng(config.SPLIT_SEED + 1)
    train_games = train.game_idx.unique()
    stop_games = set(rng.choice(train_games, size=max(1, len(train_games) // 10), replace=False))
    fit, stop = train[~train.game_idx.isin(stop_games)], train[train.game_idx.isin(stop_games)]

    booster = lgb.train(
        config.LGBM_PARAMS,
        lgb.Dataset(fit[cols], fit[LABEL]),
        num_boost_round=config.LGBM_ROUNDS,
        valid_sets=[lgb.Dataset(stop[cols], stop[LABEL])],
        callbacks=[lgb.early_stopping(config.LGBM_EARLY_STOP, verbose=False)],
    )
    iso = IsotonicRegression(out_of_bounds="clip", y_min=0.0, y_max=1.0)
    iso.fit(booster.predict(val[cols]), val[LABEL])

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    booster.save_model(str(model_path(variant)))
    calibration_path(variant).write_text(
        json.dumps({"x": iso.X_thresholds_.tolist(), "y": iso.y_thresholds_.tolist(), "features": cols}),
        encoding="utf-8",
    )

    raw = booster.predict(test[cols])
    preds = {
        "y": test[LABEL].to_numpy(),
        "model": iso.predict(raw),
        "model_raw": raw,
        "baseline_sharpness": _logreg(train, SHARPNESS_BASELINE).predict_proba(test[SHARPNESS_BASELINE])[:, 1],
        "baseline_rating_clock": _logreg(train, HEURISTIC_BASELINE).predict_proba(test[HEURISTIC_BASELINE])[:, 1],
    }
    out = test[["game_idx", "ply"]].copy()
    for k, v in preds.items():
        out[k] = v
    out.to_parquet(config.DATA_DIR / f"test_preds_{variant}.parquet", index=False)
    return {"variant": variant, "best_iteration": booster.best_iteration, "features": cols,
            "rows": {"train": len(fit), "early_stop": len(stop), "val": len(val), "test": len(test)}}


def prepare(df):
    df = df.copy()
    df["log_clock_seconds"] = np.log1p(df["clock_seconds"])
    df["split"] = split_games(df["game_idx"].to_numpy())
    return df


def main() -> None:
    df = prepare(load_features())
    print(f"{len(df)} positions from {df.game_idx.nunique()} games; blunder rate {df[LABEL].mean():.3f}",
          file=sys.stderr)
    summary = [train_variant(df, v) for v in FEATURES]
    (MODELS_DIR / "training_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
