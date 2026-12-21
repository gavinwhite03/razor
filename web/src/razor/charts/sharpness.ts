import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

import { lossAt, type View } from "../director";

/**
 * Sharpness as drawn on the track and the Sharpness tile: how much a player at the selected
 * rating gives away here on average, from the pipeline's ply.expected_loss (metrics.expected_loss:
 * each move's win% drop from the best, weighted by Maia-2's chance of playing it).
 *
 * Expected loss is in win% points and has a long tail (a calm move ~1-5, a sacrifice to meet
 * ~20, a quiet only-move that natural moves miss 40+), so it is mapped onto 0-100 with a
 * saturating curve:
 *
 *   value = 100 x (1 - e^(-loss / lossScale))      lossScale 15: 5 -> 28, 18 -> 70, 42 -> 94
 *
 * So an obvious recapture (everyone plays it) reads calm even though every other move loses, and
 * a position where the natural moves are the losing ones reads razor-sharp.
 *
 * One value per TURN (a full move: White's decision and Black's reply share it), the sharper of
 * the two. A move is as sharp as its hardest decision: an obvious reply (a forced recapture, a
 * king step out of check) does not make the moment calm while the other side's decisions are
 * razor-sharp, so the track reads move by move instead of zigzagging every half-move.
 *
 * Neutral positions (a forced move, or every move holds: a side so lost or so won that nothing
 * changes the result) do not count towards their turn; a turn with nothing else repeats the
 * previous turn's value.
 *
 * Files without expected_loss (older analyses) fall back to the holds-based ply.sharpness.
 */
export interface SharpnessPoint {
  value: number; // 0-100, what the track draws
  line: number; // only-moves in a row the mover must find from here (0 = not an only-move)
}

export function sharpnessSeries(plies: Ply[], view: View): SharpnessPoint[] {
  const s = theme.sharpness;
  // 1. Each decision on its own (null = neutral, it does not count).
  const own = plies.map((p) => {
    if (p.legal_moves <= 1 || p.holds_count >= p.legal_moves) return null;
    const loss = lossAt(p, view);
    return loss != null ? 100 * (1 - Math.exp(-loss / s.lossScale)) : p.sharpness;
  });
  // 2. Group by turn: the full-move number in the FEN (field 6), so a game that starts with
  //    Black to move still pairs each move with its own reply.
  const turnOf = (p: Ply) => Number(p.fen.split(" ")[5] ?? 0);
  const turnMax = new Map<number, number>();
  plies.forEach((p, i) => {
    const v = own[i];
    if (v == null) return;
    const t = turnOf(p);
    turnMax.set(t, Math.max(turnMax.get(t) ?? 0, v));
  });
  // 3. Every ply takes its turn's value; a turn with only neutral positions carries the last one.
  const out: SharpnessPoint[] = [];
  let previous = 0;
  for (const p of plies) {
    const value = turnMax.get(turnOf(p)) ?? previous;
    out.push({ value, line: p.forced_line.length });
    previous = value;
  }
  return out;
}
