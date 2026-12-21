import { Drop } from "./Drop";
import { asIdea, guideFor } from "../openings/guide";
import type { PlanSeries } from "../openings/plans";
import { theme } from "../theme";
import type { Opening, Meta } from "../types/gameAnalysis";

/**
 * The opening guide below the board, once the game's opening has a name, as two dropdowns from
 * the same entry in openings/guide.ts:
 *
 *   Opening     ECO, name and variation, and the opening's reputation at master level (a
 *               one-word style tag such as "Solid" or "Gambit")
 *   Middlegame  the classic plans for each side ("White wants" / "Black wants"); plans the game
 *               has carried out are marked with the move that did it ("12.f4"), from openings/plans.ts
 *
 * Each header row is a button with its own open state, held by RazorPlayer: both open during the
 * opening and fold away once the game moves on (theme.openingGuide), so the targets lead later in
 * the game, and the viewer can open or close either at any time. The parent keys them by the
 * matched guide entry, so they rise in afresh only when the guide itself changes (Sicilian ->
 * Najdorf), not on every move.
 */

type Toggle = { open: boolean; onToggle: () => void };

export function OpeningGuide({
  opening,
  openingDrop,
  middlegameDrop,
  plans,
  index,
  stats,
}: {
  /** Master-level stats for the game's final opening, with the move that named it ("3...g6");
   *  only passed while the guide shows that opening. */
  stats?: { data: NonNullable<Meta["opening_stats"]>; move: string; before: string | null } | null;
  opening: Opening;
  openingDrop: Toggle;
  middlegameDrop: Toggle;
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
  const id = `razor-guide-${match.key.replace(/\W+/g, "-")}`;

  return (
    <>
      <Drop
        id={`${id}-opening`}
        label={`Opening: ${opening.name}`}
        badge={opening.eco}
        title={family}
        extra={<span className="razor-style-tag" title="Reputation at master level">{guide.style}</span>}
        {...openingDrop}
      >
        {variation && <p className="razor-guide-variation">{variation}</p>}
        <p className="razor-guide-rep">{guide.reputation}</p>
        {stats && <MasterStats {...stats} />}
      </Drop>
      <Drop
        id={`${id}-middlegame`}
        label="Middlegame ideas"
        badge="MID"
        title="Middlegame ideas"
        extra={playedCount > 0 && <span className="razor-guide-count">{playedCount} played</span>}
        {...middlegameDrop}
      >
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
      </Drop>
    </>
  );
}

/**
 * The opening at master level (Lichess masters explorer, meta.opening_stats): how often masters
 * play it, a stacked results bar (White wins / draws / Black wins, widths are the percentages),
 * and a plain reading of both against all master games (theme.openingStats baseline).
 */
function MasterStats({ data, move, before }: { data: NonNullable<Meta["opening_stats"]>; move: string; before: string | null }) {
  const t = theme.openingStats;
  const score = data.white + data.draws / 2; // White's points per game, as a percentage
  const diff = score - t.baselineWhiteScore;
  const fmt = (n: number) => `${n.toFixed(1)}%`;
  const reading: string[] = [];
  if (diff >= t.scoreBand) reading.push(`White does better than usual here: it scores ${fmt(score)}, against ${fmt(t.baselineWhiteScore)} across all master games.`);
  else if (diff <= -t.scoreBand) reading.push(`Black does better than usual here: White scores only ${fmt(score)}, against ${fmt(t.baselineWhiteScore)} across all master games.`);
  else reading.push(`Results are close to the master average: White scores ${fmt(score)}, against ${fmt(t.baselineWhiteScore)} overall.`);
  if (data.draws >= t.baselineDraws + t.drawBand) reading.push(`It is drawish: ${fmt(data.draws)} of games end level, more than usual.`);
  else if (data.draws <= t.baselineDraws - t.drawBand) reading.push(`It is decisive: only ${fmt(data.draws)} of games are drawn, fewer than usual.`);

  const share = data.share;
  const pick =
    share == null ? null : share >= t.mainShare ? "the main choice" : share < t.rareShare ? "a rare choice" : "a regular choice";
  return (
    <div className="razor-tile razor-guide-side razor-master">
      <span className="razor-tile-label razor-guide-title">At master level</span>
      <p className="razor-master-pop">
        <b>{data.games.toLocaleString("en-US")}</b> master games reached this position.
        {share != null && before && (
          <>
            {" "}After {before}, masters play {move} in <b>{fmt(share)}</b> of games: {pick}.
          </>
        )}
      </p>
      {/* Results bar: three segments in board order, White's share first. */}
      <div className="razor-results" role="img" aria-label={`White wins ${fmt(data.white)}, draws ${fmt(data.draws)}, Black wins ${fmt(data.black)}`}>
        <span className="is-w" style={{ width: `${data.white}%` }} />
        <span className="is-d" style={{ width: `${data.draws}%` }} />
        <span className="is-b" style={{ width: `${data.black}%` }} />
      </div>
      <div className="razor-results-key" aria-hidden="true">
        <span><i className="is-w" />White {fmt(data.white)}</span>
        <span><i className="is-d" />Draw {fmt(data.draws)}</span>
        <span><i className="is-b" />Black {fmt(data.black)}</span>
      </div>
      {reading.map((r) => (
        <p key={r} className="razor-endgame-why">{r}</p>
      ))}
    </div>
  );
}
