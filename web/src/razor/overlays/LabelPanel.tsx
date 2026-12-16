import { SPOTLIGHT_LABELS, theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

type Rating = (typeof theme.findability.ratings)[number];

/**
 * The terse numeric labels for the current position (HANDOFF 5.3): the move-count label
 * ("1 move holds", "3 of 34 hold") as a headline, then "Sharpness" (same value as the track) and "Human odds" (Maia-2 findability) as stat cells with
 * the findability rating toggle. A polite live region announces label changes.
 */
export function LabelPanel({
  ply,
  sharpness,
  showSpotlight,
  showFindability,
  rating,
  onRating,
}: {
  ply: Ply | null;
  /** The track's value for this position (streak-weighted, see charts/sharpness.ts). */
  sharpness: number | null;
  showSpotlight: boolean;
  showFindability: boolean;
  rating: Rating;
  onRating: (r: Rating) => void;
}) {
  const spot = !!ply?.label && SPOTLIGHT_LABELS.includes(ply.label);
  // Headline: the brief's label when there is one, else the plain count (still numeric, no prose).
  const headline = !ply
    ? "Final position"
    : ply.legal_moves === 1
      ? "1 legal move"
      : (ply.label ?? `${ply.holds_count} of ${ply.legal_moves} hold`);
  const find = ply?.findability?.[String(rating) as keyof NonNullable<Ply["findability"]>];
  return (
    <div className="razor-labels">
      <p className={`razor-headline${spot && showSpotlight ? " is-spot" : ""}`} aria-live="polite">
        {headline}
      </p>
      {ply && (
        <div className="razor-stats">
          <span className="razor-stat">
            <b>{sharpness != null ? Math.round(sharpness) : "–"}</b>
            <small>Sharpness</small>
            {/* The forced line behind a high value, on its own line so it never breaks mid-word. */}
            {ply.forced_line.length > 1 && <small>{ply.forced_line.length}-move line</small>}
          </span>
          {showFindability && (
            <span className="razor-stat">
              <b>{find != null ? formatPct(find) : "–"}</b>
              <small>Human odds</small>
            </span>
          )}
        </div>
      )}
      {ply && showFindability && (
        <div className="razor-segmented" role="group" aria-label="Rating for human odds">
          {theme.findability.ratings.map((r) => (
            <button key={r} type="button" aria-pressed={r === rating} onClick={() => onRating(r)}>
              {r}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatPct(p: number): string {
  const pct = p * 100;
  if (pct > 0 && pct < 1) return "<1%";
  return `${Math.round(pct)}%`;
}
