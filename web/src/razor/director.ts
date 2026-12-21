import { parsePlacement } from "./board/fen";
import { SPOTLIGHT_LABELS, theme } from "./theme";
import { threatKind } from "./board/threatKind";
import type { GameAnalysis, Ply } from "./types/gameAnalysis";

/**
 * Broadcast director: like a TV graphics operator, it puts at most ONE story on the board per
 * position, so the overlays never pile up.
 *
 * Stories, in priority order (the first that qualifies wins):
 *   0. book      - the position right after the game leaves opening theory (shown once)
 *   1. spotlight - only one move holds / wins for the side to move, AND a human at the selected
 *                  rating would find it less than half the time (see isSpotlight)
 *   2. threat    - passing would hand the opponent a big gain (>= broadcast.threatMinGain)
 *   3. danger    - one king's zone is under real pressure (summed danger >= broadcast.dangerMin);
 *                  only that king's zone is washed
 *   4. hanging   - a knight, bishop, rook or queen is en prise (pawns are left out: too common)
 *
 * Fatigue: once one story has run for `broadcast.fatigue` positions in a row, any OTHER story
 * that qualifies takes over (a broadcast cuts away instead of repeating the same graphic).
 * The picks are computed once for the whole game, so scrubbing back and forth is consistent.
 */
export type StoryKind = "book" | "spotlight" | "threat" | "danger" | "hanging";

export interface Story {
  kind: StoryKind;
  /** danger: whose king zone to wash. */
  side?: "w" | "b";
  /** hanging: the non-pawn hanging squares. */
  squares?: string[];
}

export type Rating = (typeof theme.findability.ratings)[number];

/**
 * Worth spotlighting: only one move holds (or wins), and Maia-2 gives a player at `rating` less
 * than findability.spotlightMaxOdds of playing it. Without findability data the label alone decides.
 */
export function isSpotlight(ply: Ply, rating: Rating): boolean {
  if (!ply.label || !SPOTLIGHT_LABELS.includes(ply.label)) return false;
  const odds = ply.findability?.[String(rating) as keyof NonNullable<Ply["findability"]>];
  return odds == null || odds < theme.findability.spotlightMaxOdds;
}

/** Every story this position qualifies for, in priority order. */
export function candidates(ply: Ply, rating: Rating, lastUci: string | null = null): Story[] {
  const b = theme.broadcast;
  const out: Story[] = [];
  if (isSpotlight(ply, rating)) out.push({ kind: "spotlight" });
  // Only threats a casual viewer would miss (board/threatKind.ts): obvious attacks are skipped.
  if (ply.threat && ply.threat.gain >= b.threatMinGain && threatKind(ply.fen, ply.threat.uci, lastUci, ply.threat.san)) out.push({ kind: "threat" });

  const sum = (side: "w" | "b") => ply.danger[side].reduce((t, d) => t + d.v, 0);
  const worst: "w" | "b" = sum("w") >= sum("b") ? "w" : "b";
  if (sum(worst) >= b.dangerMin) out.push({ kind: "danger", side: worst });

  const pawnSquares = new Set(
    parsePlacement(ply.fen)
      .filter((p) => p.piece === "P" || p.piece === "p")
      .map((p) => p.square),
  );
  const pieces = ply.hanging.filter((sq) => !pawnSquares.has(sq));
  if (pieces.length) out.push({ kind: "hanging", squares: pieces });
  return out;
}

/** The story to show at each position index (null = nothing on the board). */
export function directGame(analysis: GameAnalysis, rating: Rating): (Story | null)[] {
  const picks: (Story | null)[] = [];
  // The out-of-book moment is shown on the position AFTER the move that left book.
  const bookIndex = analysis.meta.book_exit.ply != null ? analysis.meta.book_exit.ply + 1 : -1;
  let streakKind: StoryKind | null = null;
  let streak = 0;
  analysis.plies.forEach((ply, index) => {
    const last = analysis.plies[index - 1]?.uci ?? null; // the move that led here
    const options = index === bookIndex ? [{ kind: "book" as const }, ...candidates(ply, rating, last)] : candidates(ply, rating, last);
    let pick = options[0] ?? null;
    if (pick && pick.kind === streakKind && streak >= theme.broadcast.fatigue) {
      pick = options.find((o) => o.kind !== streakKind) ?? pick; // cut away if there is anything else
    }
    streak = pick && pick.kind === streakKind ? streak + 1 : 1;
    streakKind = pick?.kind ?? null;
    picks.push(pick);
  });
  picks.push(bookIndex === analysis.plies.length ? { kind: "book" } : null); // final position
  return picks;
}
