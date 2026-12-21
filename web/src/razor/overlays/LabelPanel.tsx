import { SPOTLIGHT_LABELS, theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { CountUp, HumanIcon, SharpIcon } from "./Tiles";

type Rating = (typeof theme.findability.ratings)[number];

/**
 * The terse numeric labels for the current position (HANDOFF 5.3), as stat tiles: the move-count
 * label ("1 move holds", "3 of 34 hold") on a big tile, its number counting up, beside smaller
 * Sharpness (same value as the track) and Human odds (Maia-2 findability) tiles, then the
 * findability rating toggle. Blue marks what is notable: the big tile turns accent on an
 * only-move spotlight, the Sharpness tile on a razor-sharp position. A polite live region
 * announces the headline, since the tiles themselves are visual.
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
  const spot = !!ply?.label && SPOTLIGHT_LABELS.includes(ply.label) && showSpotlight;
  const headline = !ply
    ? "Final position"
    : ply.legal_moves === 1
      ? "1 legal move"
      : (ply.label ?? `${ply.holds_count} of ${ply.legal_moves} hold`);
  // Split the headline into the big number and the words under it: "3 of 34 hold" -> 3, "of 34 hold".
  const m = /^(\d+) (.*)$/.exec(headline);
  const big = m ? Number(m[1]) : null;
  const words = m ? m[2] : headline;
  const find = ply?.findability?.[String(rating) as keyof NonNullable<Ply["findability"]>];
  const sharp = sharpness != null ? Math.round(sharpness) : null;

  return (
    <div className="razor-labels">
      <span className="razor-sr" aria-live="polite">{headline}</span>
      <div className="razor-pos-grid">
        <div className={`razor-tile razor-tile-big${spot ? " is-accent" : ""}`} aria-hidden="true">
          <b className="razor-bignum">{big != null ? <CountUp value={big} /> : "–"}</b>
          <span className="razor-tile-label">{words}</span>
        </div>
        {ply && (
          <div className="razor-pos-stats">
            <div className={`razor-tile razor-tile-stat${sharp != null && sharp >= theme.sharpness.high ? " is-accent" : ""}`}>
              <SharpIcon />
              <div className="razor-tile-text">
                <span className="razor-tile-label">Sharpness</span>
                <b className="razor-midnum">{sharp != null ? <CountUp value={sharp} /> : "–"}</b>
                {/* The forced line behind a high value. */}
                {ply.forced_line.length > 1 && <small>{ply.forced_line.length}-move line</small>}
              </div>
            </div>
            {showFindability && (
              <div className="razor-tile razor-tile-stat">
                <HumanIcon />
                <div className="razor-tile-text">
                  <span className="razor-tile-label">Human odds</span>
                  <b className="razor-midnum">{formatPct(find)}</b>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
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

/** Whole percent, counting up; "<1%" for tiny non-zero odds (a count would only show 0). */
function formatPct(p: number | null | undefined) {
  if (p == null) return "–";
  const pct = p * 100;
  if (pct > 0 && pct < 1) return "<1%";
  return <CountUp value={Math.round(pct)} suffix="%" />;
}
