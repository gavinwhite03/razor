# Razor blunder-risk model: report

Generated 2026-12-16 by `python -m razor_pipeline.evaluate`. Label: mover's win% drops by >= 30 (Lichess %eval).

Data: 42,951 positions from 19,646 games. Blunder rate 2.2%.

| Source | Positions | Blunder rate |
|---|---|---|
| Lichess 2026-11 (blitz/rapid/classical, stratified by rating band) | 27,975 | 3.2% |
| Masters: Lichess broadcasts, OTB classical, both players 2200+ (CC BY-SA 4.0) | 14,976 | 0.4% |

Splits are grouped by game (70/15/15); calibration is isotonic on the validation split.

## `with_clock` (6,605 test positions)

| | ROC-AUC | PR-AUC | Log loss | Brier |
|---|---|---|---|---|
| Razor model | 0.872 | 0.154 | 0.0961 | 0.0237 |
| Sharpness only | 0.778 | 0.069 | 0.1093 | 0.0249 |
| Rating + clock | 0.751 | 0.065 | 0.1117 | 0.0250 |

By source (pooled scores are flattered by the near-blunder-free masters rows):

| Source | Positions | Blunders | Model ROC-AUC | Model log loss | Rating + clock log loss |
|---|---|---|---|---|---|
| lichess | 4,390 | 160 | 0.860 | 0.1257 | 0.1501 |
| masters | 2,215 | 13 | 0.698 | 0.0375 | 0.0355 |

- Beats sharpness-only on log loss: **yes**; beats rating + clock: **yes**.
- Calibration error (weighted |predicted - observed| over deciles): 0.0045 (ok, limit 0.02).
- Top SHAP features: `sharpness`, `mover_rating`, `mover_win_before`, `holds_count`, `clock_seconds`.

| Tension band | Positions | Observed blunder rate |
|---|---|---|
| 0-10 | 6,302 | 1.8% |
| 10-20 | 106 | 17.0% |
| 20-30 | 170 | 21.8% |

## `no_clock` (6,605 test positions)

| | ROC-AUC | PR-AUC | Log loss | Brier |
|---|---|---|---|---|
| Razor model | 0.871 | 0.161 | 0.0956 | 0.0233 |
| Sharpness only | 0.778 | 0.069 | 0.1093 | 0.0249 |
| Rating + clock | 0.751 | 0.065 | 0.1117 | 0.0250 |

By source (pooled scores are flattered by the near-blunder-free masters rows):

| Source | Positions | Blunders | Model ROC-AUC | Model log loss | Rating + clock log loss |
|---|---|---|---|---|---|
| lichess | 4,390 | 160 | 0.860 | 0.1248 | 0.1501 |
| masters | 2,215 | 13 | 0.706 | 0.0377 | 0.0355 |

- Beats sharpness-only on log loss: **yes**; beats rating + clock: **yes**.
- Calibration error (weighted |predicted - observed| over deciles): 0.0039 (ok, limit 0.02).
- Top SHAP features: `sharpness`, `mover_rating`, `mover_win_before`, `ply`, `holds_count`.

| Tension band | Positions | Observed blunder rate |
|---|---|---|
| 0-10 | 6,169 | 1.5% |
| 10-20 | 306 | 16.3% |
| 20-30 | 107 | 20.6% |

## Data anomalies

- Lichess %eval vs our Stockfish (depth 12) disagree on the played move's drop by >= 30 win% in 14 positions (0.0%). Blunder labels agree 99.4% of the time. These rows are kept, not dropped.
- Mating moves: Lichess writes `#0` after mate; it is read as a win for the side that mated (an earlier version mislabelled these as blunders).
- Every search is capped at 20 s. In the pilot one position (`2Qr1qk1/RP1P1pp1/7p/7P/2p5/1nBbp1P1/1P3P2/4K1R1 b`) made a restricted MultiPV search run for hours without the cap.
- Ingest read 9,869,122 games (3.0 GB compressed); cells below the 333-game quota: 2400-9999|classical (9).
- Masters ingest read 226,579 broadcast games and kept 26,551; classical was decided from the first clock reading because broadcast TimeControl headers are inconsistent. Increments came from the header for 11,170 games, were estimated from the clocks for 15,093 (94.7% agreement where both exist) and defaulted to 30 s for 288.
- Hero game: Kasparov and Topalov (1999, classical, over the board). Training now includes masters classical games (players up to 2823) and ratings are clamped to 2900, so their real ratings are used. The 1999 game still predates the training data by decades.
