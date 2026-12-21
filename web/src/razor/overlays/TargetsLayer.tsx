import { SQUARE, squareCenter, squareXY } from "../board/geometry";
import { targetKey, type Target } from "../board/targets";
import { useColors } from "../colors";
import { theme } from "../theme";
import { anim } from "./anim";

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
            fill={c.target}
            fillOpacity={t.kind === "outpost" ? o.targetOutpostFill : o.targetHoleFill}
            stroke={c.target}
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
            stroke={c.target}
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
