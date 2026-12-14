# Razor: Handoff for First Drafts

> **Razor** shows how sharp a chess position is.
> It is a broadcast-style overlay layer that helps non-chess players follow a game. It turns engine analysis and a trained blunder-risk model into simple visuals: win probability, tension, "only move" moments, danger zones, threats and piece pressure.

This file is the full brief for an AI coding agent building the first working drafts. Read it all before starting. Build in the milestone order in section 10, and stop at the end of each milestone to summarise what was built and what is uncertain.

---

## 1. Context and goals

- **Owner:** a data scientist building a portfolio. Razor gets a **dedicated project page** (not the portfolio homepage).
- **Owner's skills:** comfortable with Python data/ML (pandas, scikit-learn), python-chess / engines, and React/TypeScript. Less experienced with D3 and animation libraries, so keep that code clean, commented and modular.
- **Inspiration:** live data overlays in soccer broadcasts (La Liga style): insight graphics drawn on the pitch during play. Razor does the same thing for a chessboard.
- **The page has to show three things:**
  1. Real data science: a trained, validated, explained blunder-risk model.
  2. Clear product thinking: an engine evaluation like "+1.3" means nothing to a casual viewer, and Razor fixes that.
  3. Polished interactive visualisation.

### Audience
- **Page visitors:** recruiters and hiring managers, technical and not. Most are **not chess players**.
- Overlays must make sense to someone who only knows how the pieces move.

### Non-goals for v1
- No ghost replay (showing the best line as translucent pieces). The owner decided against it.
- No LLM-written commentary and no sentence captions (see section 5.3).
- No live/streaming games. Only finished games.
- No user accounts or saved games.

---

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Name | **Razor** |
| Hero game | **Kasparov vs Topalov, Wijk aan Zee 1999** ("Kasparov's Immortal") |
| Clock data | Hero game has no clock data, so **clock overlays are hidden for the hero**. They appear only for pasted Lichess games that have clocks. |
| v1 overlays | Win-probability bar, tension meter, "only move" spotlight, human findability, danger zones, threat arrows, pressure network, clock rings (only when clocks exist) |
| Captions | **Short numeric labels only**, e.g. "1 move holds", "1 winning move", "3 of 34 hold". No sentences. |
| "Try any game" | **In v1.** The viewer pastes a Lichess game URL and gets the full overlay treatment. |
| Backend for try-it | **Small Python API** running Stockfish + Maia-2 + the blunder model |
| Frontend | **React + Vite + TypeScript** (matches the owner's main portfolio). Next.js is not needed because the API is a separate service. |
| Visual style | **Light editorial** (clean, like a Pudding / NYT data story), not dark TV graphics |
| Device priority | **Desktop-first, usable on mobile** |
| Training compute | Use Lichess data and evaluations where possible. Own Stockfish runs and model training happen on the **owner's desktop**. |

---

## 3. Repository layout

```
razor/
├── README.md
├── HANDOFF.md                  # this file
├── schema/
│   └── game_analysis.schema.json   # single source of truth for per-move data
├── pipeline/                   # Python: data, features, training, hero export
│   ├── pyproject.toml
│   ├── razor_pipeline/
│   │   ├── config.py           # all thresholds and paths (see section 5.4)
│   │   ├── winprob.py          # centipawn -> win% conversion
│   │   ├── engine.py           # Stockfish wrapper (MultiPV, null-move threats)
│   │   ├── maia.py             # Maia-2 wrapper (human move probabilities)
│   │   ├── board_features.py   # danger zones, hanging pieces, pressure network
│   │   ├── metrics.py          # sharpness, holds/winning counts, labels
│   │   ├── lichess_ingest.py   # stream + filter monthly Lichess PGN dumps
│   │   ├── dataset.py          # build training table
│   │   ├── train.py            # LightGBM blunder model + calibration
│   │   ├── evaluate.py         # metrics, calibration, SHAP -> JSON for the page
│   │   └── analyze_game.py     # PGN -> GameAnalysis JSON (shared with API)
│   ├── data/                   # gitignored
│   ├── models/                 # trained model artifacts (small; commit final)
│   └── tests/
├── api/                        # FastAPI service for "try any game"
│   ├── pyproject.toml
│   ├── app/main.py
│   ├── Dockerfile              # includes Stockfish binary + Maia-2 weights
│   └── tests/
└── web/                        # React + Vite + TS project page
    ├── package.json
    ├── public/data/
    │   ├── hero_kasparov_topalov_1999.json
    │   └── model_report.json   # metrics, calibration, SHAP for the page charts
    └── src/
        ├── razor/              # self-contained so it can drop into the portfolio
        │   ├── RazorPlayer.tsx
        │   ├── board/          # SVG board + pieces
        │   ├── overlays/       # one file per overlay
        │   ├── charts/         # model report charts
        │   ├── hooks/
        │   └── theme.ts
        └── pages/RazorPage.tsx
```

`analyze_game.py` is imported by **both** the pipeline (hero export) and the API, so the hero game and pasted games produce identical JSON.

---

## 4. Data sources and libraries

### Data
- **Lichess open database** (database.lichess.org): monthly PGN dumps (`.pgn.zst`). Some games include `[%eval ...]` engine annotations and `[%clk ...]` clock annotations. Stream with `zstandard`; do not decompress whole files to disk.
- **Lichess game export API**, for try-it: `GET https://lichess.org/game/export/{gameId}` with clocks and evals requested. Accept full URLs (`https://lichess.org/abcd1234`, with or without `/white` or `/black` or a move anchor) and pull out the 8-character game id.
- **Hero game PGN:** see Appendix A. **Verify it** by replaying it with python-chess (every move must be legal and the final position should be White winning after 44.Qa7) and cross-check it against a public game database before relying on it.

### Libraries and licences (important for a public portfolio repo)
| Use | Library | Licence / note |
|---|---|---|
| Engine | Stockfish (latest release) | GPL-3. Fine to run server-side. Include the licence in the Docker image. |
| Human move model | **Maia-2** (`pip install maia2`) | MIT. Supports Python 3.10–3.12 and runs on CPU. **Use this, not Maia-3**, because Maia-3's code is AGPL. |
| Chess logic (Python) | python-chess | GPL-3. Fine for this public repo; mention it in the README. |
| Chess logic (JS) | chess.js | BSD-2 |
| Board rendering | **Custom SVG board** | Do **not** use Chessground (GPL-3). The overlays need full control of the SVG layers anyway. |
| Model | LightGBM, scikit-learn, SHAP | MIT / BSD |
| API | FastAPI, uvicorn | MIT / BSD |
| Frontend | React, Vite, TypeScript, D3 (scales/shapes only), Framer Motion | MIT / ISC |

---

## 5. The metrics: precise definitions

All thresholds go in `config.py` so they can be tuned later. Everything is computed **per ply**, for the position **before** the side to move plays.

### 5.1 Win probability
Use Lichess's published conversion from centipawns (from White's perspective):

```
win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
```

- Clamp `cp` to ±1000 before converting.
- Mate scores: mate for White → 100, mate for Black → 0.
- `mover_win%` = win% from the side-to-move's point of view.

### 5.2 Move-level analysis (MultiPV)
For each position, run Stockfish with **MultiPV set to the number of legal moves** (all of them), so every move gets a score.
- **Hero / precomputed:** depth 20 for the best line, depth 14 for the full MultiPV sweep.
- **API:** time-budgeted (see section 7). Default depth 12 for the full sweep.

For each legal move `m`: `after(m)` = the mover's win% after playing `m`. Let `best = max(after)` and `N` = number of legal moves.

### 5.3 Holds, winning moves and labels
- `holds(m)` is true when `after(m) >= best - HOLD_MARGIN` (default **10** points).
- `winning(m)` is true when `after(m) >= WIN_THRESHOLD` (default **70**).
- `holds_count`, `winning_count`, `N`

**Label rules (numbers only, no sentences), checked in order:**
1. `winning_count == 1` and `best >= WIN_THRESHOLD` → **"1 winning move"**
2. `holds_count == 1` → **"1 move holds"**
3. `holds_count <= SPOTLIGHT_MAX` (default 3) → **"{holds_count} of {N} hold"**
4. Otherwise, no spotlight label.

The **"only move" spotlight** fires on rules 1 and 2. Other labels use the same terse style: "Win 72%", "Risk 41%", "9% find it", "Threat", "2:14".

### 5.4 Sharpness (0–100)
```
sharpness = 100 * (1 - ln(holds_count) / ln(N))     # N > 1; if N == 1, sharpness = 100
```
One move holds → 100. Every move holds → 0. Store it per ply. It is both a displayed signal and a model feature.

### 5.5 Blunder and blunder risk (the trained model)
- **Blunder label:** the move played drops the mover's win% by **≥ 30 points** (`BLUNDER_DROP`, configurable). Also store mistake (≥ 20) and inaccuracy (≥ 10) for the report.
- **Blunder risk:** a LightGBM classifier's calibrated probability that the mover blunders **in this position**. Full training spec in section 6.

### 5.6 Tension (0–100), the tension meter
v1: `tension = 100 * blunder_risk`, which already includes sharpness as a feature.
Display it as a **track across the whole game** (sparkline-style area chart) with a marker at the current ply. Clicking or dragging the track jumps to that ply. Peaks are visually emphasised.

### 5.7 Human findability
Use **Maia-2** to get the probability that a human of a given rating plays the engine's best move.
- Inputs: FEN, `elo_self`, `elo_oppo`.
- The viewer chooses the reference rating with a small toggle: **1200 / 1600 / 2000 (default)**.
- Label: **"9% find it"**, with the rating shown in small text next to it.
- Show it only when the spotlight fires, or when the best move is ≥ 10 win% better than the second-best move.
- Clamp ratings to Maia-2's supported range.

### 5.8 Danger zones
For each king, the **king zone** is the king's square plus the adjacent squares. For each square in the zone:

```
danger(sq) = max(0, attackers_by_enemy(sq) - defenders(sq))
```

Weight attackers by piece type (pawn 1, minor 2, rook 3, queen 4). Also flag **hanging pieces**: pieces attacked more times than defended, or attacked by a lower-value piece. Render a soft red wash on the squares, with opacity proportional to danger. Hanging pieces get a thin red ring.

### 5.9 Threat arrows
Give the opponent a **null move** (skip this when the side to move is in check). Run Stockfish from that position. If the opponent's best reply would improve their win% by ≥ `THREAT_MIN` (default 15 points) over the current eval, that move is **the threat**. Draw one arrow labelled **"Threat"**. At most one threat arrow per position in v1.

### 5.10 Pressure network
Like a soccer passing network, but for attacks and defence:
- **Attack edges:** piece → enemy piece it attacks (red-tinted).
- **Defence edges:** piece → friendly piece it defends (neutral grey).
- Line thickness is the attacker's piece weight.
- Optional small badge: **"Edges 23"** (total edge count) as a crowdedness number.
- Off by default. It's a "power user" toggle, because it gets busy.

### 5.11 Clock rings (pasted games with clocks only)
A ring around each player's name card showing the fraction of initial time left. It turns red under 10% or under 30 seconds. Label: remaining time "2:14". **Hidden for the hero game.**

---

## 6. Blunder-risk model: training spec

### 6.1 Data
1. Stream **one or two recent months** of the Lichess standard rated database.
2. Keep games that have **both `%eval` and `%clk`**, are rated, and are blitz, rapid or classical (skip bullet and correspondence).
3. Sample about **50,000 games**, stratified by rating band (<1200, 1200–1599, 1600–1999, 2000–2399, 2400+) and time control.
4. **Labels** come from Lichess's own `%eval` annotations, so no engine time is needed for them.
5. **Sharpness features** need our own MultiPV sweep. That is expensive, so sample about **150,000 positions** across those games, skipping plies 1–8 (opening book moves). Run Stockfish depth 12, full MultiPV, in parallel processes on the owner's desktop. Make it **resumable**: write results in chunks to Parquet and skip positions already done.

### 6.2 Features (per position, mover's perspective)
- `mover_rating`, `rating_diff`
- `time_control_base`, `increment`, `clock_seconds`, `clock_fraction` (clock / base), `opponent_clock_fraction`
- `ply`, `game_phase` (material-based: opening, middlegame, endgame)
- `mover_win_before`
- `sharpness`, `holds_count`, `legal_moves`, `best_minus_second` (win% gap)
- `in_check`, `material_balance`, `king_danger_self`, `king_danger_opp` (from 5.8)
- `hanging_pieces_self`

### 6.3 Two model variants
- **`with_clock`:** all features. Used for pasted games that have clocks.
- **`no_clock`:** clock features removed. Used for the **hero game** and for any game without clocks.

### 6.4 Training and evaluation
- LightGBM binary classifier. **Group train/validation/test splits by game id**, so positions from one game never leak across splits.
- Calibrate with isotonic regression on the validation split.
- Report on the test split: ROC-AUC, PR-AUC, log loss, Brier score, a **calibration curve**, and a comparison against two baselines (sharpness-only logistic regression, and a rating + clock heuristic).
- **SHAP:** global importance plus a beeswarm summary. Export the data to `web/public/data/model_report.json` as plain numbers, so the page draws the charts itself (no images).
- **Tension validation:** bin positions by predicted risk and plot the observed blunder rate per bin. This is the page's key credibility chart ("when Razor says it's tense, people really do blunder more").

### 6.5 Known limitation to state on the page
Kasparov (2812) and Topalov (~2700) in 1999 are **outside the Lichess training distribution**: classical over-the-board play at elite level. Clamp their ratings to the top rating band and state clearly that the hero's risk numbers are illustrative. Visitors who notice this will see it as careful thinking, not a weakness.

---

## 7. API (`api/`)

FastAPI service that wraps `analyze_game.py`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/analyze` | Body: `{ "url": "<lichess url>" }` or `{ "pgn": "<pgn text>" }`. Returns `{ "job_id" }`. |
| `GET` | `/jobs/{job_id}` | `{ status: queued \| running \| done \| error, progress: 0–1, result?: GameAnalysis, error?: string }` |
| `GET` | `/health` | Liveness check |

Requirements:
- **Cache** results by Lichess game id (on disk is fine for v1).
- **Limits:** max 160 plies; per-position time budget (default 0.5 s for the full MultiPV sweep and 1 s for the best line); 1–2 concurrent jobs; simple per-IP rate limit; clear error messages for private, invalid or too-long games.
- If Lichess already provides evals, still run our own MultiPV sweep (it is needed for sharpness), but the provided evals can be used to cross-check.
- Load Maia-2 and both LightGBM models **once at startup**.
- CORS: allow the portfolio domain and `localhost` during development.
- **Dockerfile** that installs Stockfish and pre-downloads the Maia-2 weights. Hosting is not decided yet (see section 12); keep it host-agnostic and configure through environment variables.

---

## 8. Data contract: `GameAnalysis` JSON

Defined in `schema/game_analysis.schema.json`; TypeScript types are generated from it (`npm run gen:types` in `web/`).

---

## 9. Frontend (`web/`)

### 9.1 Page structure (`RazorPage.tsx`)
1. **Hero:** title **Razor**, subtitle *"How sharp is this position?"*, with `RazorPlayer` auto-playing Kasparov–Topalov (slowed at turning points) and overlay toggles visible.
2. **The problem:** a two-sentence setup. An engine says "+1.3", and a casual viewer has no idea what that means. Show a small side-by-side: a raw eval number next to Razor's version of the same moment.
3. **The signals:** one compact explainer per overlay (win%, tension, only move, findability, danger, threats, pressure). Each has a mini looping example from the hero game and a one-line definition. These explainer lines are short prose for the page text; the overlays themselves stay numeric.
4. **The model:** data, features, metrics table versus baselines, calibration curve, tension-validation chart, SHAP beeswarm. All rendered from `model_report.json`.
5. **Try any game:** URL input → progress bar (polls `/jobs/{id}`) → the same `RazorPlayer` with the result. Include 3 preset example links so visitors don't need a game of their own.
6. **Limitations and next steps:** the out-of-distribution hero ratings, engine-depth limits, Lichess-only data, the win% formula being calibrated on online play, and that "findability" is a model estimate.
7. **Links:** GitHub repo, data sources, credits (Stockfish, Maia-2, Lichess).

### 9.2 `RazorPlayer` component
- **Props:** `analysis: GameAnalysis`, `autoplay?`, `initialPly?`, `defaultOverlays?`
- **Layout (desktop):** board on the left (about 560 px). On the right: player cards (with clock rings when clocks exist), win-probability bar, current labels (spotlight label, "Risk 41%", "9% find it"). Underneath, full width: the tension track and the move scrubber.
- **Layout (mobile):** stack vertically: player cards, board (full width), labels, tension track, controls. Pressure network off.
- **Controls:** play/pause, step back/forward, jump to start/end, jump to next turning point, and speed (0.5×, 1×, 2×). Keyboard: ←/→ step, space play/pause, `T` next turning point.
- **Overlay toggles:** chips. Defaults on: win bar, tension, spotlight, findability, danger, threat. Default off: pressure network. Clocks are automatic when present.
- **Board:** SVG, 8 layered groups in this order: squares → danger wash → pressure network → last-move highlight → pieces → threat arrow → spotlight dim/highlight → labels. Use a clean, open-licence piece set (e.g. cburnett, CC BY-SA, credited) or simple custom SVG pieces.
- **Spotlight behaviour:** when it fires, dim the board to about 35% except the moving piece and its destination, show the label as a pill near the board edge, hold for about 1.2 s during autoplay, then play the move.

### 9.3 Visual style: light editorial
- Background `#FAF8F4` (warm off-white). Ink `#1B1B1B`. Muted text `#6B6B6B`. Hairlines `#E4E0D8`.
- Board: light squares `#EDE7DB`, dark squares `#B9AE9C` (muted, so the overlays stand out).
- **One alarm colour:** `#C8102E` for danger, threats and high tension. Calm accent: `#2E5E8C` for White's side of the win bar and for defence edges. Black's side of the win bar is ink.
- **Type:** serif for headings and big numbers (e.g. Newsreader or Source Serif 4), sans for UI and labels (e.g. Inter). Labels use tabular numerals.
- **Motion:** 250–400 ms ease-out, nothing bouncy. Win bar and tension marker tween between plies. Respect `prefers-reduced-motion` by turning off autoplay and tweens.
- **Accessibility:** colour is never the only signal (danger also uses opacity and rings, threats use arrows and labels). Contrast passes WCAG AA. Board squares get `aria-label`s, and controls work by keyboard.

### 9.4 Charts
Use D3 for scales and shapes, rendered through React (no D3 DOM manipulation). Charts: tension track, calibration curve, tension-validation bar chart, SHAP beeswarm, metrics table. Keep them in the same editorial style: hairline axes, direct labels instead of legends where possible.

---

## 10. Milestones and acceptance criteria

Stop and report after each milestone.

### M0: Scaffold
- Repo layout from section 3, the Python packages installable, the Vite app running, the schema in place with generated TS types, and CI running lint and tests.
- ✅ `pytest` and `npm run build` pass. A dummy GameAnalysis renders a static board.

### M1: Hero analysis pipeline
- `winprob`, `engine`, `maia`, `board_features`, `metrics`, `analyze_game`, with unit tests (win% formula values, holds/label rules on hand-made positions, hanging-piece detection, null-move threat skipped when in check).
- Produce `hero_kasparov_topalov_1999.json` with the **`no_clock` placeholder model** (`blunder_risk` = a simple sharpness-based logistic function until M3 is done; mark it as a placeholder in `meta`).
- ✅ The JSON validates against the schema. Around 24.Rxd4 the pipeline produces a spotlight label, and the win% swings in the final sequence show up in `turning_points`.

### M2: RazorPlayer with the hero game
- Board, all v1 overlays, controls, toggles, keyboard, autoplay with spotlight holds, light editorial theme, and the mobile layout.
- ✅ The hero game plays smoothly from start to finish. Every overlay can be toggled. No layout break at 375 px width. Lighthouse accessibility ≥ 90.

### M3: Blunder-risk model
- `lichess_ingest`, `dataset`, `train`, `evaluate`, with resumable processing and a config for sample sizes. Train `with_clock` and `no_clock`.
- Export `model_report.json`, then re-export the hero JSON with the real `no_clock` model.
- ✅ Both models beat both baselines on test log loss. The calibration curve is close to the diagonal. A short `pipeline/REPORT.md` lists the numbers.

### M4: Try-it API
- FastAPI endpoints, job queue, cache, limits, Dockerfile, and tests using a recorded Lichess response.
- ✅ Paste a public Lichess blitz URL locally and get a valid GameAnalysis with clocks in under ~2 minutes on a normal laptop CPU. Invalid or private URLs return friendly errors.

### M5: Full page
- All sections from 9.1, model charts, the try-it flow with progress bar and presets, limitations, credits, and a README with setup steps.
- ✅ The page reads well top to bottom on desktop and is usable on a phone. All numbers on the page come from generated JSON (nothing hard-coded).

---

## 11. Working agreements for the agent
- Thresholds and magic numbers live in `config.py` (Python) and `theme.ts` (frontend), never inline.
- Do not add GPL or AGPL **frontend** dependencies.
- Keep the `razor/` frontend folder self-contained (no imports from outside it except React), so the owner can move it into the main portfolio repo.
- Comment D3 and animation code more than usual, because the owner is less familiar with it.
- Never commit raw Lichess dumps or large intermediate files. Commit only final small artifacts (models under ~20 MB, JSON).
- Report anything that looks wrong in the data (for example, a Lichess `%eval` that disagrees badly with Stockfish) instead of silently dropping it.

---

## 12. Open questions for the owner (do not block on these; choose sensible defaults)
1. **Hosting** for the API (any container host works). Default: Dockerfile only, host decided later.
2. **Domain / route** of the project page inside the portfolio, e.g. `/projects/razor`.
3. **Preset games** for try-it. Default: pick 3 public Lichess games (blitz, rapid, and one with a time-scramble finish).
4. **Maia rating toggle values.** Default: 1200 / 1600 / 2000.
5. **Optional user test:** have 5–10 non-chess friends watch with and without overlays, then ask "who's winning?" and "when was the key moment?". Results could become a small section on the page.

---

## Appendix A: Hero game PGN (verify before use)

The PGN lives in `pipeline/razor_pipeline/data_files/kasparov_topalov_1999.pgn` (copied from the original brief).

The rook sacrifice **24. Rxd4!!** and the king hunt that follows are the dramatic centre of the demo. Expect very high sharpness and tension around plies 46–60.
