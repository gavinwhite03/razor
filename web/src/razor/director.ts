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
 *
 * Fatigue: once one story has run for `broadcast.fatigue` positions in a row, any OTHER story
 * that qualifies takes over (a broadcast cuts away instead of repeating the same graphic).
 * The picks are computed once for the whole game, so scrubbing back and forth is consistent.
 */
export type StoryKind = "book" | "spotlight" | "threat" | "danger";

export interface Story {
  kind: StoryKind;
  /** danger: whose king zone to wash. */
  side?: "w" | "b";
}

export type Rating = (typeof theme.findability.ratings)[number];

/**
 * Whose eyes the human numbers (Human odds, sharpness) are seen through: a Maia reference rating,
 * or "player" — each mover at their own rating against the opponent's, which only a user's game
 * carries (ply.player_view; master games use the 2000 reference instead).
 */
export type View = Rating | "player";

type ByRating<T> = { "1200": T; "1600": T; "2000": T } | null | undefined;
const at = <T,>(m: ByRating<T>, r: Rating) => m?.[String(r) as "1200" | "1600" | "2000"];

/** True when the game has per-player numbers, so the "player" view is available. */
export const hasPlayerView = (plies: Ply[]) => plies.some((p) => p.player_view != null);

/** Human odds for this position in `view` (null/undefined when unknown). */
export function oddsAt(ply: Ply, view: View): number | null | undefined {
  return view === "player" ? ply.player_view?.odds : at(ply.findability, view);
}

/** Expected loss (win% points) for this position in `view`. */
export function lossAt(ply: Ply, view: View): number | null | undefined {
  return view === "player" ? ply.player_view?.loss : at(ply.expected_loss, view);
}

/**
 * The lower rating whose numbers stand in for `view` here because the move is obvious to it
 * (pipeline metrics.obvious_rating), else null.
 */
export function obviousAt(ply: Ply, view: View): number | null {
  return (view === "player" ? ply.player_view?.obvious_from : at(ply.obvious_from, view)) ?? null;
}

/**
 * Worth spotlighting: only one move holds (or wins), and Maia-2 gives a player in `view` less
 * than findability.spotlightMaxOdds of playing it. Without findability data the label alone decides.
 */
export function isSpotlight(ply: Ply, view: View): boolean {
  if (!ply.label || !SPOTLIGHT_LABELS.includes(ply.label)) return false;
  const odds = oddsAt(ply, view);
  return odds == null || odds < theme.findability.spotlightMaxOdds;
}

/** Every story this position qualifies for, in priority order. */
export function candidates(ply: Ply, rating: View, lastUci: string | null = null): Story[] {
  const b = theme.broadcast;
  const out: Story[] = [];
  if (isSpotlight(ply, rating)) out.push({ kind: "spotlight" });
  // Only threats a casual viewer would miss (board/threatKind.ts): obvious attacks are skipped.
  if (ply.threat && ply.threat.gain >= b.threatMinGain && threatKind(ply.fen, ply.threat.uci, lastUci, ply.threat.san)) out.push({ kind: "threat" });

  const sum = (side: "w" | "b") => ply.danger[side].reduce((t, d) => t + d.v, 0);
  const worst: "w" | "b" = sum("w") >= sum("b") ? "w" : "b";
  if (sum(worst) >= b.dangerMin) out.push({ kind: "danger", side: worst });
  return out;
}

/** The story to show at each position index (null = nothing on the board). */
export function directGame(analysis: GameAnalysis, rating: View): (Story | null)[] {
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
