import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

/**
 * Sharpness as drawn on the track: the position's own sharpness, lifted by how long a line of
 * only-moves the side to move must now find.
 *
 * The forced line comes from the pipeline (ply.forced_line): from an only-move position, it
 * follows the engine's line and counts how many of the mover's moves in a row are again only-moves.
 * An only-move is the one move that holds, or, for a side that is already winning, the one move
 * that keeps it winning (so routine conversion of a won position does not count). Miss any one of them and the position is lost, so a longer line
 * means a harder task. It looks AHEAD along the engine's line, not at what was played later.
 *
 *   value = baseWeight x sharpness + lineWeight x (1 - lineDecay^(length - 1))     (length >= 1)
 *   value = baseWeight x sharpness                                                 (length 0)
 *
 * A lone only-move (length 1) scores just its own share (60); each further only-move on the line
 * adds less than the one before, up to lineWeight: 2 -> 72, 3 -> 80, 5 -> 90, 8 -> 97.
 *
 * Neutral positions (every legal move holds: a forced move, or a side so lost that nothing
 * changes the result) repeat the previous value, so the track does not flicker between a
 * hunter's only-moves and the hunted side's "nothing matters" turns.
 */
export interface SharpnessPoint {
  value: number; // 0-100, what the track draws
  line: number; // only-moves in a row the mover must find from here (0 = not an only-move)
}

export function sharpnessSeries(plies: Ply[]): SharpnessPoint[] {
  const s = theme.sharpness;
  const out: SharpnessPoint[] = [];
  let previous = 0;
  for (const p of plies) {
    const line = p.forced_line.length;
    let value: number;
    if (p.holds_count >= p.legal_moves) {
      value = previous; // neutral: carry the running value
    } else {
      value = s.baseWeight * p.sharpness;
      if (line >= 1) value += s.lineWeight * (1 - Math.pow(s.lineDecay, line - 1));
    }
    value = Math.min(100, value);
    out.push({ value, line });
    previous = value;
  }
  return out;
}
