import { theme } from "../theme";

/**
 * Classic engine eval bar beside the board: White's share fills from the bottom (White plays up
 * the board), with the score in pawns at the end of the leading side.
 *
 * The analysis stores White's win% only, so the score is recovered by inverting the pipeline's
 * logistic (winprob.cp_to_win, same Lichess coefficient): cp = ln(w / (100 - w)) / k. The
 * pipeline clamps cp to +/- cpClamp before converting, and mate scores become exactly 0 or 100,
 * so a win% at the clamp's edge or beyond reads as a mate ("#").
 *
 * The fill is proportional to win%, not to the pawn score: a +5 and a +9 position both look
 * nearly decided, which is the honest picture. The height glides between positions with a CSS
 * transition (theme.motion), so the bar moves with the game rather than jumping.
 */
export function cpFromWin(winWhite: number): number | null {
  const { k, cpClamp } = theme.evalBar;
  const w = Math.min(100, Math.max(0, winWhite));
  if (w >= 100 || w <= 0) return null; // mate (or beyond the clamp)
  const cp = Math.log(w / (100 - w)) / k;
  return Math.abs(cp) >= cpClamp - 1 ? null : cp;
}

export function formatEval(winWhite: number): string {
  const cp = cpFromWin(winWhite);
  if (cp == null) return winWhite >= 50 ? "#" : "-#";
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return "0.0";
  return `${pawns > 0 ? "+" : "−"}${Math.abs(pawns).toFixed(1)}`;
}

export function EvalBar({ winWhite }: { winWhite: number }) {
  const white = Math.min(100, Math.max(0, winWhite));
  const label = formatEval(white);
  const whiteLeads = white >= 50;
  return (
    <div
      className="razor-evalbar"
      role="meter"
      aria-label="Engine evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(white)}
      aria-valuetext={`${label} (${whiteLeads ? "White" : "Black"} better)`}
    >
      {/* Black's share is the bar's background; White's grows up from the bottom. */}
      <div className="razor-evalbar-white" style={{ height: `${white}%` }} />
      <span className={`razor-evalbar-num ${whiteLeads ? "is-white" : "is-black"}`}>{label.replace(/^[+−-]/, "")}</span>
    </div>
  );
}
