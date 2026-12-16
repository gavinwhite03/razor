# Razor blunder-risk model: report

Generated 2026-12-15 by `python -m razor_pipeline.evaluate`. Label: mover's win% drops by >= 30 (Lichess %eval).

Data: Lichess 2026-11, 27,975 positions from 4,670 games (blitz/rapid/classical, stratified by rating band). Blunder rate 3.2%.
Splits are grouped by game (70/15/15); calibration is isotonic on the validation split.

## `with_clock` (4,200 test positions)

| | ROC-AUC | PR-AUC | Log loss | Brier |
|---|---|---|---|---|
| Razor model | 0.861 | 0.155 | 0.1142 | 0.0294 |
| Sharpness only | 0.796 | 0.092 | 0.1271 | 0.0308 |
| Rating + clock | 0.644 | 0.049 | 0.1417 | 0.0319 |

- Beats sharpness-only on log loss: **yes**; beats rating + clock: **yes**.
- Calibration error (weighted |predicted - observed| over deciles): 0.0059 (ok, limit 0.02).
- Top SHAP features: `sharpness`, `mover_win_before`, `mover_rating`, `holds_count`, `best_minus_second`.

| Tension band | Positions | Observed blunder rate |
|---|---|---|
| 0-10 | 3,713 | 1.7% |
| 10-20 | 465 | 15.0% |

## `no_clock` (4,200 test positions)

| | ROC-AUC | PR-AUC | Log loss | Brier |
|---|---|---|---|---|
| Razor model | 0.859 | 0.159 | 0.1141 | 0.0292 |
| Sharpness only | 0.796 | 0.092 | 0.1271 | 0.0308 |
| Rating + clock | 0.644 | 0.049 | 0.1417 | 0.0319 |

- Beats sharpness-only on log loss: **yes**; beats rating + clock: **yes**.
- Calibration error (weighted |predicted - observed| over deciles): 0.0027 (ok, limit 0.02).
- Top SHAP features: `sharpness`, `mover_win_before`, `mover_rating`, `ply`, `holds_count`.

| Tension band | Positions | Observed blunder rate |
|---|---|---|
| 0-10 | 3,793 | 1.8% |
| 10-20 | 344 | 16.0% |
| 20-30 | 54 | 18.5% |

## Data anomalies

- Lichess %eval vs our Stockfish (depth 12) disagree on the played move's drop by >= 30 win% in 6 positions (0.0%). Blunder labels agree 99.2% of the time. These rows are kept, not dropped.
- Mating moves: Lichess writes `#0` after mate; it is read as a win for the side that mated (an earlier version mislabelled these as blunders).
- Every search is capped at 20 s. In the pilot one position (`2Qr1qk1/RP1P1pp1/7p/7P/2p5/1nBbp1P1/1P3P2/4K1R1 b`) made a restricted MultiPV search run for hours without the cap.
- Ingest read 9,869,122 games (3.0 GB compressed); cells below the 333-game quota: 2400-9999|classical (9).
- Hero game: Kasparov and Topalov (1999, classical, over the board) are outside this distribution. Ratings are clamped to 2400, so the hero's risk numbers are illustrative.
