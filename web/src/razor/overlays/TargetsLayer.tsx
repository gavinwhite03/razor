import { BOARD, SQUARE, squareCenter, squareXY } from "../board/geometry";
import { targetTag } from "../board/targetNotes";
import { targetKey, type Target } from "../board/targets";
import { useColors } from "../colors";
import { theme } from "../theme";
import { anim } from "./anim";
import { PillLabel, pillWidth } from "./PillLabel";

/**
 * Targets on the board: a brief flash, not a standing layer. When a weakness first appears
 * its mark fades and scales in, holds, then fades away (razor-anim-flash, theme.anim.targets.
 * flashMs in all), and the written note below the board takes over (TargetNotes).
 *
 * How "only once" works: each mark is keyed by the weakness AND the position it was born at
 * (`births`). While the weakness lasts from move to move the key does not change, so React
 * keeps the same element, its animation has already finished (fill-mode "both" holds the
 * invisible last frame), and nothing replays. A new weakness, or the same one coming back
 * later, gets a new key and flashes again. Jumping to a far position mounts everything afresh,
 * so all of that position's weaknesses flash together, staggered.
 *
 * Colour says whose weakness it is: targetWhite for a hole or pawn in White's camp (Black's
 * target), targetBlack for one in Black's camp. The notes below use the same two colours.
 *
 * Two parts because one sits under the pieces and one over them:
 *   TargetSquares  holes (dashed outline) and outposts (solid, stronger fill: an enemy pawn
 *                  guards it). Dashed vs solid carries the difference, not just colour.
 *   TargetPawns    a crosshair, a ring with four ticks, round each target pawn.
 */
type Props = { targets: Target[]; births: Map<string, number> };

const isSquare = (t: Target) => t.kind === "outpost" || t.kind === "hole";
const markKey = (t: Target, births: Map<string, number>) => `${targetKey(t)}@${births.get(targetKey(t))}`;

export function TargetSquares({ targets, births }: Props) {
  const c = useColors();
  const o = theme.overlay;
  const a = theme.anim.targets;
  return (
    <g aria-hidden="true">
      {targets.filter(isSquare).map((t, i) => {
        const { x, y } = squareXY(t.sq);
        return (
          <rect
            key={markKey(t, births)}
            className="razor-anim-flash"
            style={anim(i * a.staggerMs, a.flashMs)}
            x={x + o.targetInset}
            y={y + o.targetInset}
            width={SQUARE - 2 * o.targetInset}
            height={SQUARE - 2 * o.targetInset}
            fill={t.owner === "w" ? c.targetWhite : c.targetBlack}
            fillOpacity={t.kind === "outpost" ? o.targetOutpostFill : o.targetHoleFill}
            stroke={t.owner === "w" ? c.targetWhite : c.targetBlack}
            strokeWidth={o.targetOutline}
            strokeDasharray={t.kind === "outpost" ? undefined : o.targetDash}
          />
        );
      })}
    </g>
  );
}

export function TargetPawns({ targets, births }: Props) {
  const c = useColors();
  const o = theme.overlay;
  const a = theme.anim.targets;
  const r = SQUARE * o.targetRing;
  const tick = SQUARE * o.targetTick;
  return (
    <g aria-hidden="true">
      {targets.filter((t) => !isSquare(t)).map((t, i) => {
        const { x: cx, y: cy } = squareCenter(t.sq);
        // Four ticks pointing in at the pawn from just outside the ring: N, E, S, W.
        const ticks = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => (
          <line
            key={`${dx},${dy}`}
            x1={cx + dx * (r + tick)}
            y1={cy + dy * (r + tick)}
            x2={cx + dx * (r - tick / 2)}
            y2={cy + dy * (r - tick / 2)}
          />
        ));
        return (
          <g
            key={markKey(t, births)}
            className="razor-anim-flash"
            style={anim(i * a.staggerMs, a.flashMs)}
            stroke={t.owner === "w" ? c.targetWhite : c.targetBlack}
            strokeWidth={o.targetOutline}
            fill="none"
          >
            <circle cx={cx} cy={cy} r={r} />
            {ticks}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The words for each flash: a pill naming the weakness ("d5 outpost", "f7 weak") in its camp's
 * colour, flashing in step with its mark. Drawn over the pieces and the other marks.
 *
 * Layout: weaknesses often sit side by side (c6 hole, d6 backward, d5 outpost), so pills are
 * placed greedily. Each tries just above its square, then just below, then further out; the
 * first spot that clears every pill already placed, and any other pill on the board (`avoid`),
 * while staying on the board, wins.
 */
export function TargetLabels({
  targets,
  births,
  avoid = [],
}: Props & {
  /** Other pills on the board right now (the "Threat" pill), which target words must not cover. */
  avoid?: { x: number; y: number; text: string }[];
}) {
  const c = useColors();
  const a = theme.anim.targets;
  const H = 26; // PillLabel height
  const gap = 4;
  // Only pills born at the same position are on screen together (older ones have faded), so
  // each pill dodges only those.
  const placed: { l: number; r: number; t: number; b: number; born?: number }[] = [];
  const fixed = avoid.map((p) => {
    const w = pillWidth(p.text);
    return { l: p.x - w / 2, r: p.x + w / 2, t: p.y - H / 2, b: p.y + H / 2 };
  });
  const hit = (a: { l: number; r: number; t: number; b: number }, p: { l: number; r: number; t: number; b: number }) =>
    a.l < p.r + gap && a.r > p.l - gap && a.t < p.b + gap && a.b > p.t - gap;
  const overlaps = (box: (typeof placed)[number]) =>
    fixed.some((p) => hit(box, p)) || placed.some((p) => p.born === box.born && hit(box, p));

  const pills = targets.map((t, i) => {
    const text = targetTag(t);
    const w = pillWidth(text);
    const { x: cx } = squareCenter(t.sq);
    const { y: top } = squareXY(t.sq);
    const x = Math.min(BOARD - w / 2 - 2, Math.max(w / 2 + 2, cx)); // keep the pill on the board
    // Candidate centre lines: above the square, below it, then one and two rows further out.
    const ys = [top - H / 2 + 6, top + SQUARE + H / 2 - 6, top - SQUARE / 2, top + SQUARE * 1.5, top - SQUARE, top + SQUARE * 2]
      .filter((y) => y - H / 2 >= 0 && y + H / 2 <= BOARD);
    const born = births.get(targetKey(t));
    const fits = (y: number) => ({ l: x - w / 2, r: x + w / 2, t: y - H / 2, b: y + H / 2, born });
    const y = ys.find((y) => !overlaps(fits(y))) ?? ys[0];
    placed.push(fits(y));
    const color = t.owner === "w" ? c.targetWhite : c.targetBlack;
    return (
      <g key={markKey(t, births)} className="razor-anim-flash" style={anim(i * a.staggerMs, a.flashMs)}>
        <PillLabel x={x} y={y} text={text} anchor="middle" fill={color} textColor={c.planText} />
      </g>
    );
  });
  return <g aria-hidden="true">{pills}</g>;
}
