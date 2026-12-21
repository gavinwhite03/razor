import type { EndgameRead } from "../board/endgame";
import { theme } from "../theme";

/**
 * Endgame panel below the board (board/endgame.ts does the reading). It appears once the game
 * has something to say about the ending: a passed pawn, a material lead that makes trades
 * attractive, or the endgame itself. Like the opening guide it is a dropdown: closed while the
 * endgame is still on the horizon, opened by RazorPlayer once it arrives.
 *
 * Inside, in order of how close the endgame is:
 *   passed pawns  each side's passers, how far they have to go, protected or not
 *   trades        before the endgame: why the side ahead wants pieces off
 *   why / how     in the endgame: why it is won (or drawn), then the technique as numbered steps;
 *                 for the mating patterns the step the position is at is highlighted
 */
const SIDE = { w: "White", b: "Black" } as const;
// Stage tag: where the game is (theme.endgame material thresholds decide the stage).
const stageTag = (stage: EndgameRead["stage"]) =>
  stage === "endgame" ? "Endgame" : stage === "transition" ? "Approaching" : "Middlegame";

export function Endgame({ read, open, onToggle }: { read: EndgameRead; open: boolean; onToggle: () => void }) {
  const { stage, kind, verdict, passers, trades, why, how, step } = read;
  const tag = verdict === "draw" ? "Drawn" : verdict ? `${SIDE[verdict]} wins` : stageTag(stage);
  const title = kind ?? (stage === "transition" ? "Endgame ahead" : "Endgame outlook");
  const near = passers.filter((p) => p.toGo <= theme.endgame.advancedToGo).length;

  return (
    <section className={`razor-tiles razor-guide razor-endgame razor-anim-rise${open ? " is-open" : ""}`} aria-label={`Endgame: ${title}`}>
      <button type="button" className="razor-guide-toggle" aria-expanded={open} aria-controls="razor-endgame-body" onClick={onToggle}>
        <span className="razor-badge">END</span>
        <span className="razor-guide-name">{title}</span>
        <span className={`razor-style-tag${verdict ? " is-verdict" : ""}`}>{tag}</span>
        {!open && passers.length > 0 && (
          <span className="razor-guide-count">
            {passers.length} passed{near ? `, ${near} close` : ""}
          </span>
        )}
        <svg className="razor-chevron" viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id="razor-endgame-body" className="razor-guide-body">
          {passers.length > 0 && (
            <ul className="razor-passers">
              {passers
                .slice()
                .sort((a, b) => a.toGo - b.toGo)
                .map((p) => (
                  <li key={p.sq} className={p.toGo <= theme.endgame.advancedToGo ? "is-near" : undefined}>
                    <span className={`razor-dot razor-dot-${p.side}`} aria-hidden="true" />
                    <b>{p.sq}</b>
                    <span>
                      {SIDE[p.side]} passed pawn, {p.toGo} to queen
                      {p.protected ? ", protected" : ""}
                      {p.clear ? "" : ", blockaded"}
                    </span>
                  </li>
                ))}
            </ul>
          )}
          {trades && <p className="razor-guide-rep">{trades}</p>}
          {why.length > 0 && (
            <div className="razor-tile razor-guide-side">
              <span className="razor-tile-label razor-guide-title">{verdict === "draw" ? "Why it's a draw" : verdict ? "Why it's winning" : "Where it stands"}</span>
              {why.map((w) => (
                <p key={w} className="razor-endgame-why">{w}</p>
              ))}
            </div>
          )}
          {how.length > 0 && (
            <div className="razor-tile razor-guide-side">
              <span className="razor-tile-label razor-guide-title">{verdict === "draw" ? "What happens" : verdict ? "How to win it" : "What to aim for"}</span>
              <ol className="razor-endgame-how">
                {how.map((h, i) => (
                  <li key={h} className={i === step ? "is-now" : undefined} aria-current={i === step ? "step" : undefined}>
                    {h}
                    {i === step && <span className="razor-played"> you are here</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
