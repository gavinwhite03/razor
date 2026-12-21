import { parsePlacement } from "../board/fen";
import { theme } from "../theme";
import type { GameAnalysis } from "../types/gameAnalysis";
import { asIdea, guideFor, type Trigger } from "./guide";

/**
 * Which opening-guide ideas the game actually played, and when.
 *
 * For each move, the guide in force at the position it creates (the opening as named so far)
 * supplies the mover's ideas; an idea is "played" by the first move matching one of its
 * triggers. Only the first time counts, and only up to theme.openingGuide.detectUntilPly:
 * an opening plan executed in the endgame is no longer the plan.
 */

export interface PlanEvent {
  side: "w" | "b";
  text: string;
  /** The move in notation, "12.f4" or "12...b5". */
  move: string;
  /** Destination square of the move, where the board animation plays. */
  square: string | null;
}

export interface PlanSeries {
  /** events[i]: ideas first played by the move that leads to position i. */
  events: PlanEvent[][];
  /** Idea text -> the position index where it was first played. */
  playedAt: Map<string, { index: number; move: string }>;
}

const DARK = (file: number, rank: number) => (file + rank) % 2 === 0; // a1 is dark

function darkBishops(fen: string, side: "w" | "b"): number {
  const b = side === "w" ? "B" : "b";
  return parsePlacement(fen).filter((p) => p.piece === b && DARK(p.file, p.rank)).length;
}

/** Does `san` (played by `side`, from fenBefore to fenAfter) carry out the trigger? */
export function matches(t: Trigger, san: string, side: "w" | "b", fenBefore: string, fenAfter: string): boolean {
  const clean = san.replace(/[+#!?]/g, "");
  const castle = clean === "O-O-O" ? "long" : clean === "O-O" ? "short" : null;
  const squares = clean.match(/[a-h][1-8]/g);
  const dest = castle ? null : (squares?.[squares.length - 1] ?? null);
  const piece = castle ? "K" : /^[KQRBN]/.test(clean) ? clean[0] : "P";
  switch (t.kind) {
    case "pawn":
      return piece === "P" && dest !== null && t.squares.includes(dest);
    case "piece":
      return !castle && piece === t.piece && dest !== null && t.squares.includes(dest);
    case "san":
      return t.moves.includes(clean);
    case "castle":
      return castle === t.side;
    case "takes":
      return clean.includes("x") && dest !== null && t.squares.includes(dest);
    case "tradesDarkBishop": {
      const opp = side === "w" ? "b" : "w";
      return darkBishops(fenAfter, opp) < darkBishops(fenBefore, opp);
    }
  }
}

export function planSeries(analysis: GameAnalysis): PlanSeries {
  const { plies, meta } = analysis;
  const last = plies.length;
  const events: PlanEvent[][] = Array.from({ length: last + 1 }, () => []);
  const playedAt = new Map<string, { index: number; move: string }>();
  const until = Math.min(last, theme.openingGuide.detectUntilPly);

  for (let i = 1; i <= until; i++) {
    const move = plies[i - 1]; // the move that leads to position i
    const opening = i < last ? plies[i].opening : meta.opening;
    const match = guideFor(opening?.name);
    if (!match) continue;
    const fenAfter = i < last ? plies[i].fen : meta.final_fen;
    const ideas = (move.side === "w" ? match.guide.white : match.guide.black).map(asIdea);
    for (const idea of ideas) {
      if (playedAt.has(idea.text)) continue;
      if (!idea.when.some((t) => matches(t, move.san, move.side, move.fen, fenAfter))) continue;
      const n = Math.floor((i - 1) / 2) + 1;
      const label = `${n}${move.side === "w" ? "." : "..."}${move.san}`;
      playedAt.set(idea.text, { index: i, move: label });
      events[i].push({ side: move.side, text: idea.text, move: label, square: move.uci.slice(2, 4) });
    }
  }
  return { events, playedAt };
}
