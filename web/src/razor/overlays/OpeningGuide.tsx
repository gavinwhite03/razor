import { asIdea, guideFor } from "../openings/guide";
import type { PlanSeries } from "../openings/plans";
import type { Opening } from "../types/gameAnalysis";

/**
 * Opening guide below the board, once the game's opening has a name: its reputation at master
 * level (a one-word style tag such as "Solid" or "Gambit") and the classic middlegame plans for
 * each side, from openings/guide.ts. Plans the game has already carried out are marked with the
 * move that did it ("12.f4"), from openings/plans.ts.
 *
 * It is a dropdown: the header row is a button. RazorPlayer opens it during the opening and folds
 * it away once the game moves on (theme.openingGuide), so the targets lead later in the game; the
 * viewer can open or close it at any time. The parent keys it by the matched guide entry, so it
 * rises in afresh only when the guide itself changes (Sicilian -> Najdorf), not on every move.
 */
export function OpeningGuide({
  opening,
  open,
  onToggle,
  plans,
  index,
}: {
  opening: Opening;
  open: boolean;
  onToggle: () => void;
  plans: PlanSeries | null;
  /** Current position: only plans played up to here are marked. */
  index: number;
}) {
  const match = guideFor(opening.name);
  if (!match) return null;
  const { guide } = match;
  const [family, ...rest] = opening.name.split(": ");
  const variation = rest.join(": ");
  const played = (text: string) => {
    const p = plans?.playedAt.get(text);
    return p && p.index <= index ? p.move : null;
  };
  const sides = [
    { side: "w", title: "White wants", ideas: guide.white.map(asIdea) },
    { side: "b", title: "Black wants", ideas: guide.black.map(asIdea) },
  ] as const;
  const playedCount = sides.reduce((n, s) => n + s.ideas.filter((i) => played(i.text)).length, 0);
  const bodyId = `razor-guide-${match.key.replace(/\W+/g, "-")}`;

  return (
    <section className={`razor-tiles razor-guide razor-anim-rise${open ? " is-open" : ""}`} aria-label={`Opening guide: ${opening.name}`}>
      <button type="button" className="razor-guide-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className="razor-badge">{opening.eco}</span>
        <span className="razor-guide-name">{family}</span>
        <span className="razor-style-tag" title="Reputation at master level">{guide.style}</span>
        {!open && playedCount > 0 && <span className="razor-guide-count">{playedCount} played</span>}
        {/* Chevron: points down when closed, flips up when open (CSS rotate). */}
        <svg className="razor-chevron" viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={bodyId} className="razor-guide-body">
          {variation && <p className="razor-guide-variation">{variation}</p>}
          <p className="razor-guide-rep">{guide.reputation}</p>
          <div className="razor-guide-plans">
            {sides.map(({ side, title, ideas }) => (
              <div key={side} className="razor-tile razor-guide-side">
                <span className="razor-tile-label razor-guide-title">
                  <span className={`razor-dot razor-dot-${side}`} aria-hidden="true" />
                  {title}
                </span>
                <ul>
                  {ideas.map(({ text }) => {
                    const move = played(text);
                    return (
                      <li key={text} className={move ? "is-played" : undefined}>
                        {text}
                        {move && <span className="razor-played"> played {move}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
