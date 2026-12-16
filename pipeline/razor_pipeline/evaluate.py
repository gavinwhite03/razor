"""Evaluate the trained models on the test split and export the page's model data (HANDOFF 6.4).

Writes:
  * web/public/data/model_report.json - plain numbers for the page's charts (no images):
    metrics vs baselines, calibration curve, tension validation, SHAP importance and beeswarm.
  * pipeline/REPORT.md - the same headline numbers as a short table.

    python -m razor_pipeline.evaluate
"""

from __future__ import annotations

import json
from datetime import date
from typing import Any

import numpy as np

from . import config
from .dataset import POSITIONS_PATH, load_features
from .features import FEATURES
from .risk_model import MODELS_DIR, load
from .train import LABEL, prepare

PRED_COLUMNS = {
    "model": "Razor model",
    "baseline_sharpness": "Sharpness only",
    "baseline_rating_clock": "Rating + clock",
}


def scores(y: np.ndarray, p: np.ndarray) -> dict[str, float]:
    from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, roc_auc_score

    p = np.clip(p, 1e-6, 1 - 1e-6)
    return {
        "roc_auc": round(float(roc_auc_score(y, p)), 4),
        "pr_auc": round(float(average_precision_score(y, p)), 4),
        "log_loss": round(float(log_loss(y, p)), 4),
        "brier": round(float(brier_score_loss(y, p)), 4),
    }


def calibration_curve(y: np.ndarray, p: np.ndarray, bins: int = config.CALIBRATION_BINS) -> list[dict]:
    """Equal-count bins of predicted risk: mean prediction vs observed blunder rate."""
    order = np.argsort(p)
    out = []
    for idx in np.array_split(order, bins):
        if len(idx):
            out.append({"predicted": round(float(p[idx].mean()), 4), "observed": round(float(y[idx].mean()), 4),
                        "n": int(len(idx))})
    return out


def tension_validation(y: np.ndarray, p: np.ndarray) -> list[dict]:
    """Observed blunder rate per tension band (tension = risk x 100), fixed edges from config."""
    edges = config.TENSION_BANDS
    out = []
    for lo, hi in zip(edges[:-1], edges[1:], strict=True):
        mask = (p * 100 >= lo) & (p * 100 < hi if hi < 100 else p * 100 <= hi)
        if mask.sum() >= config.TENSION_MIN_BIN:
            out.append({"tension_lo": lo, "tension_hi": hi, "n": int(mask.sum()),
                        "observed": round(float(y[mask].mean()), 4)})
    return out


def shap_summary(df_test, variant: str) -> dict[str, Any]:
    """Mean |SHAP| per feature (log-odds units) plus a thinned beeswarm.

    Beeswarm points are (shap value, feature value as a 0-1 percentile within the sample), so the
    page can colour by "low/high feature value" without knowing each feature's units.
    """
    import shap

    model = load(variant)
    rng = np.random.default_rng(config.SPLIT_SEED)
    sample = df_test.iloc[rng.permutation(len(df_test))[: config.SHAP_SAMPLE]]
    X = sample[model.features]
    values = shap.TreeExplainer(model.booster).shap_values(X)
    if isinstance(values, list):  # older shap returns one array per class
        values = values[1]
    importance = np.abs(values).mean(axis=0)
    order = np.argsort(-importance)
    beeswarm = []
    for j in order:
        col = X.iloc[:, j].to_numpy()
        pct = (col.argsort().argsort() / max(1, len(col) - 1)) if len(col) > 1 else np.zeros_like(col)
        pick = rng.permutation(len(col))[: config.BEESWARM_POINTS]
        beeswarm.append({
            "feature": model.features[j],
            "points": [[round(float(values[i, j]), 4), round(float(pct[i]), 3)] for i in pick],
        })
    return {
        "units": "log-odds",
        "sample": int(len(sample)),
        "importance": [{"feature": model.features[j], "mean_abs_shap": round(float(importance[j]), 4)} for j in order],
        "beeswarm": beeswarm,
    }


def anomalies(df) -> dict[str, Any]:
    """Where Lichess's %eval and our Stockfish disagree badly about the same move (HANDOFF 11)."""
    gap = (df["lichess_drop"] - df["engine_drop"]).abs()
    flagged = df[gap >= config.EVAL_DISAGREE_FLAG]
    return {
        "threshold_win_pct": config.EVAL_DISAGREE_FLAG,
        "flagged": int(len(flagged)),
        "share": round(float(len(flagged) / len(df)), 4),
        "label_agreement": round(float(((df["lichess_drop"] >= config.BLUNDER_DROP) ==
                                        (df["engine_drop"] >= config.BLUNDER_DROP)).mean()), 4),
        "examples": flagged.sort_values("ply").head(5)[["game_id", "ply", "played", "lichess_drop", "engine_drop"]]
        .round(1).to_dict("records"),
    }


def _by_source(preds) -> list[dict[str, Any]]:
    """Test metrics per data source. Masters rows rarely blunder, so pooled scores flatter the model."""
    is_masters = preds["game_idx"] >= config.MASTERS_GAME_IDX_OFFSET
    out = []
    for source, g in preds.groupby(is_masters.map({False: "lichess", True: "masters"})):
        y = g["y"].to_numpy()
        if y.min() == y.max():
            continue  # one class only: ROC-AUC is undefined
        out.append({"source": source, "n": int(len(g)), "blunders": int(y.sum()),
                    "metrics": {name: scores(y, g[col].to_numpy()) for col, name in PRED_COLUMNS.items()}})
    return out


def evaluate() -> dict[str, Any]:
    import pandas as pd

    df = prepare(load_features())
    report: dict[str, Any] = {
        "generated": date.today().isoformat(),
        "label": f"mover's win% drops by >= {config.BLUNDER_DROP:g} (Lichess %eval)",
        "data": {
            "month": config.LICHESS_MONTH,
            "positions": int(len(df)),
            "games": int(df.game_idx.nunique()),
            "blunder_rate": round(float(df[LABEL].mean()), 4),
            "max_rating": int(df["mover_rating"].max()),
            "max_rating_masters": int(df.loc[df.source == "masters", "mover_rating"].max())
            if (df.source == "masters").any() else None,
            "by_source": df.groupby("source")[LABEL].agg(["size", "mean"]).round(4)
            .rename(columns={"size": "n", "mean": "blunder_rate"}).reset_index().to_dict("records"),
            "by_speed": df.groupby("speed")[LABEL].agg(["size", "mean"]).round(4)
            .rename(columns={"size": "n", "mean": "blunder_rate"}).reset_index().to_dict("records"),
            "by_band": df.groupby("band")[LABEL].agg(["size", "mean"]).round(4)
            .rename(columns={"size": "n", "mean": "blunder_rate"}).reset_index()
            .assign(band=lambda d: [f"{config.RATING_BANDS[b]}-{config.RATING_BANDS[b + 1] - 1}" for b in d.band])
            .to_dict("records"),
            "sampling": json.loads(POSITIONS_PATH.with_suffix(".json").read_text(encoding="utf-8"))
            if POSITIONS_PATH.with_suffix(".json").exists() else None,
        },
        "anomalies": anomalies(df),
        "variants": {},
    }
    test = df[df.split == "test"]
    for variant in FEATURES:
        preds = pd.read_parquet(config.DATA_DIR / f"test_preds_{variant}.parquet")
        y = preds["y"].to_numpy()
        report["variants"][variant] = {
            "test_positions": int(len(preds)),
            "metrics": {name: scores(y, preds[col].to_numpy()) for col, name in PRED_COLUMNS.items()},
            "uncalibrated": scores(y, preds["model_raw"].to_numpy()),
            "calibration": calibration_curve(y, preds["model"].to_numpy()),
            "tension_validation": tension_validation(y, preds["model"].to_numpy()),
            "shap": shap_summary(test, variant),
            "by_source": _by_source(preds),
        }
    return report


def acceptance(report: dict[str, Any]) -> dict[str, Any]:
    """M3 checks: beat both baselines on log loss; calibration close to the diagonal."""
    out = {}
    for v, r in report["variants"].items():
        m = r["metrics"]
        ece = sum(abs(b["predicted"] - b["observed"]) * b["n"] for b in r["calibration"]) / r["test_positions"]
        out[v] = {
            "beats_sharpness": m["Razor model"]["log_loss"] < m["Sharpness only"]["log_loss"],
            "beats_rating_clock": m["Razor model"]["log_loss"] < m["Rating + clock"]["log_loss"],
            "calibration_error": round(ece, 4),
            "calibration_ok": ece <= config.CALIBRATION_MAX_ECE,
        }
    return out


_SOURCE_NAMES = {
    "lichess": "Lichess {month} (blitz/rapid/classical, stratified by rating band)",
    "masters": "Masters: Lichess broadcasts, OTB classical, both players 2200+ (CC BY-SA 4.0)",
}


def write_markdown(report: dict[str, Any], checks: dict[str, Any]) -> str:
    d = report["data"]
    lines = [
        "# Razor blunder-risk model: report",
        "",
        f"Generated {report['generated']} by `python -m razor_pipeline.evaluate`. Label: {report['label']}.",
        "",
        f"Data: {d['positions']:,} positions from {d['games']:,} games. Blunder rate {d['blunder_rate']:.1%}.",
        "",
        "| Source | Positions | Blunder rate |",
        "|---|---|---|",
        *[f"| {_SOURCE_NAMES[s['source']].format(month=d['month'])} | {s['n']:,} | {s['blunder_rate']:.1%} |"
          for s in d["by_source"]],
        "",
        "Splits are grouped by game (70/15/15); calibration is isotonic on the validation split.",
        "",
    ]
    for v, r in report["variants"].items():
        lines += [f"## `{v}` ({r['test_positions']:,} test positions)", "",
                  "| | ROC-AUC | PR-AUC | Log loss | Brier |", "|---|---|---|---|---|"]
        for name, s in r["metrics"].items():
            lines.append(
                f"| {name} | {s['roc_auc']:.3f} | {s['pr_auc']:.3f} | {s['log_loss']:.4f} | {s['brier']:.4f} |"
            )
        if len(r["by_source"]) > 1:
            lines += ["", "By source (pooled scores are flattered by the near-blunder-free masters rows):", "",
                      "| Source | Positions | Blunders | Model ROC-AUC | Model log loss "
                      "| Rating + clock log loss |", "|---|---|---|---|---|---|"]
            lines += [f"| {b['source']} | {b['n']:,} | {b['blunders']} | {b['metrics']['Razor model']['roc_auc']:.3f} "
                      f"| {b['metrics']['Razor model']['log_loss']:.4f} "
                      f"| {b['metrics']['Rating + clock']['log_loss']:.4f} |" for b in r["by_source"]]
        c = checks[v]
        top = ", ".join(f"`{i['feature']}`" for i in r["shap"]["importance"][:5])
        lines += ["", f"- Beats sharpness-only on log loss: **{'yes' if c['beats_sharpness'] else 'NO'}**; "
                      f"beats rating + clock: **{'yes' if c['beats_rating_clock'] else 'NO'}**.",
                  f"- Calibration error (weighted |predicted - observed| over deciles): {c['calibration_error']:.4f} "
                  f"({'ok' if c['calibration_ok'] else 'TOO HIGH'}, limit {config.CALIBRATION_MAX_ECE}).",
                  f"- Top SHAP features: {top}.", ""]
        lines += ["| Tension band | Positions | Observed blunder rate |", "|---|---|---|"]
        lines += [f"| {t['tension_lo']}-{t['tension_hi']} | {t['n']:,} | {t['observed']:.1%} |"
                  for t in r["tension_validation"]]
        lines.append("")
    a = report["anomalies"]
    lines += [
        "## Data anomalies",
        "",
        f"- Lichess %eval vs our Stockfish (depth {config.TRAIN_DEPTH_SWEEP}) disagree on the played move's drop by "
        f">= {a['threshold_win_pct']:g} win% in {a['flagged']:,} positions ({a['share']:.1%}). "
        f"Blunder labels agree {a['label_agreement']:.1%} of the time. These rows are kept, not dropped.",
        "- Mating moves: Lichess writes `#0` after mate; it is read as a win for the side that mated "
        "(an earlier version mislabelled these as blunders).",
        f"- Every search is capped at {config.TRAIN_SEARCH_CAP_S:g} s. In the pilot one position "
        "(`2Qr1qk1/RP1P1pp1/7p/7P/2p5/1nBbp1P1/1P3P2/4K1R1 b`) made a restricted MultiPV search run for hours "
        "without the cap.",
    ]
    ingest = config.DATA_DIR / f"games_{d['month']}.json"
    if ingest.exists():
        info = json.loads(ingest.read_text(encoding="utf-8"))
        short = {c: n for c, n in info["cells"].items() if n < info["quota_per_cell"]}
        lines.append(
            f"- Ingest read {info['games_read']:,} games ({info['compressed_bytes_read'] / 1024**3:.1f} GB compressed)"
            + (f"; cells below the {info['quota_per_cell']}-game quota: "
               + ", ".join(f"{c} ({n})" for c, n in short.items()) + "." if short else ".")
        )
    from .masters import GAMES_PATH

    masters_info = GAMES_PATH.with_suffix(".json")
    if masters_info.exists():
        info = json.loads(masters_info.read_text(encoding="utf-8"))
        inc = info.get("increment_source", {})
        lines.append(
            f"- Masters ingest read {info['games_read']:,} broadcast games and kept {info['games_kept']:,}; "
            "classical was decided from the first clock reading because broadcast TimeControl headers are "
            f"inconsistent. Increments came from the header for {inc.get('header', 0):,} games, were estimated "
            f"from the clocks for {inc.get('clocks', 0):,} (94.7% agreement where both exist) and defaulted to "
            f"{config.MASTERS_DEFAULT_INC} s for {inc.get('default', 0):,}."
        )
    lines += [
        "- Hero game: Kasparov and Topalov (1999, classical, over the board). Training now includes masters "
        f"classical games (players up to {d['max_rating_masters']}) and ratings are clamped to "
        f"{config.HERO_RATING_CLAMP}, so "
        "their real ratings are used. The 1999 game still predates the training data by decades.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    report = evaluate()
    checks = acceptance(report)
    report["acceptance"] = checks
    out = config.WEB_DATA_DIR / "model_report.json"
    out.write_text(json.dumps(report, separators=(",", ":")), encoding="utf-8")
    (config.PIPELINE_DIR / "REPORT.md").write_text(write_markdown(report, checks), encoding="utf-8")
    (MODELS_DIR / "acceptance.json").write_text(json.dumps(checks, indent=2), encoding="utf-8")
    print(json.dumps(checks, indent=2))
    print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
