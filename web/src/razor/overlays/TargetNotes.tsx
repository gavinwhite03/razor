import { describeTarget, openingNote, targetTag } from "../board/targetNotes";
import { TARGET_ORDER, targetKey, type Target } from "../board/targets";
import { theme } from "../theme";
import type { Opening } from "../types/gameAnalysis";
import { anim } from "./anim";
import { Drop } from "./Drop";

/**
 * The Targets overlay in words, below the board, in a "Weak points & outposts" dropdown: where a flashed board mark "goes" once it fades.
 * Each row is a tag in notation ("d6 backward") and an explanation built from the position; an
 * opening paragraph follows when a known structure matches (board/targetNotes.ts).
 *
 * Weaknesses born at this position come first and rise in at noteDelayMs, as their board mark
 * fades (see TargetsLayer). Rows are keyed by weakness + birth like the marks, so a lasting one
 * stays put from move to move instead of re-animating. Beyond maxNotes, the rest are listed by tag.
 */
export function TargetNotes({
  targets,
  births,
  index,
  opening,
  holdNew = false,
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
  /** True while the board has not yet reached its targets animation: new rows wait for it. */
  holdNew?: boolean;
  targets: Target[];
  births: Map<string, number>;
  /** The current position, to tell weaknesses born here from older ones. */
  index: number;
  opening: Opening | null;
}) {
  const a = theme.anim.targets;
  const isNew = (t: Target) => births.get(targetKey(t)) === index;
  if (holdNew) targets = targets.filter((t) => !isNew(t));
  const sorted = [...targets].sort(
    (x, y) =>
      Number(isNew(y)) - Number(isNew(x)) ||
      TARGET_ORDER.indexOf(x.kind) - TARGET_ORDER.indexOf(y.kind),
  );
  const shown = sorted.slice(0, theme.targets.maxNotes);
  const rest = sorted.slice(theme.targets.maxNotes);
  const note = openingNote(sorted, opening); // any weakness on the board, listed in full or not
  let fresh = 0; // stagger only the rows that animate

  const count = targets.length;
  return (
    <Drop
      id="razor-targets-body"
      label="Weak points and outposts"
      badge="TGT"
      title="Weak points & outposts"
      extra={
        <span className="razor-guide-count">
          {count === 0 ? "none yet" : `${count} on the board`}
        </span>
      }
      open={open}
      onToggle={onToggle}
    >
      <div className="razor-notes" aria-live="polite">
        {targets.length === 0 && (
          <div className="razor-tile razor-note">
            <span className="razor-note-tag is-muted">Targets</span>
            <p>No weak pawns or holes yet.</p>
          </div>
        )}
        {shown.map((t) => {
          const animate = isNew(t);
          return (
            <div
              key={`${targetKey(t)}@${births.get(targetKey(t))}`}
              className={`razor-tile razor-note${animate ? " razor-anim-rise" : ""}`}
              style={
                animate
                  ? anim(a.noteDelayMs + fresh++ * a.staggerMs, a.noteMs)
                  : undefined
              }
            >
              {/* Coloured by camp like the board mark, with the owner's dot for colour-blind viewers. */}
              <span className={`razor-note-tag is-${t.owner}`}>
                <span
                  className={`razor-dot razor-dot-${t.owner}`}
                  aria-hidden="true"
                />
                {targetTag(t)}
              </span>
              <p>{describeTarget(t)}</p>
            </div>
          );
        })}
        {rest.length > 0 && (
          <div className="razor-tile razor-note">
            <span className="razor-note-tag is-muted">Also</span>
            <p>
              {rest.map((t, i) => (
                <span
                  key={targetKey(t)}
                  className={`razor-note-inline is-${t.owner}`}
                >
                  {i > 0 && " · "}
                  {targetTag(t)}
                </span>
              ))}
            </p>
          </div>
        )}
        {note && opening && (
          <div className="razor-tile razor-note razor-note-opening">
            <span className="razor-note-tag is-muted" title={`ECO ${opening.eco}`}>OPN</span>
            <p>{note}</p>
          </div>
        )}
      </div>
    </Drop>
  );
}
