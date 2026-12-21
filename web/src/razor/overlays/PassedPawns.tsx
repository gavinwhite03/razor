import { SQUARE, squareCenter } from "../board/geometry";
import { passerKey, passerTag, type Passer } from "../board/endgame";
import { useColors } from "../colors";
import { theme } from "../theme";
import { anim } from "./anim";
import { PillLabel } from "./PillLabel";

/**
 * Passed pawns on the board: a dashed arrow from the pawn to its queening square, and a pill
 * ("d5 passed") at the queening end, in the passer colour (a strength, so not the weakness
 * orange/violet). It flashes like the target marks (razor-anim-flash; held on screen while
 * paused) and only for pawns that have just become passed (RazorPlayer filters to those).
 */
export function PassedPawns({ passers }: { passers: Passer[] }) {
  const c = useColors();
  const a = theme.anim.targets;
  const o = theme.overlay;
  return (
    <g aria-hidden="true">
      {passers.map((p, i) => {
        const from = squareCenter(p.sq);
        const queen = `${p.sq[0]}${p.side === "w" ? 8 : 1}`;
        const to = squareCenter(queen);
        const dir = p.side === "w" ? -1 : 1; // board y grows downwards; White runs up
        const tipY = to.y - dir * SQUARE * 0.22;
        const head = SQUARE * 0.16;
        return (
          <g key={`${passerKey(p)}`} className="razor-anim-flash" style={anim(i * a.staggerMs, a.flashMs)}>
            {/* Shaft from just past the pawn to just short of the queening square's centre. */}
            <line
              x1={from.x}
              y1={from.y + dir * SQUARE * 0.38}
              x2={to.x}
              y2={tipY - dir * head}
              stroke={c.passer}
              strokeWidth={o.targetOutline * 1.6}
              strokeDasharray="8 6"
              strokeLinecap="round"
            />
            {/* Arrowhead pointing at the queening square. */}
            <polygon
              points={`${to.x},${tipY} ${to.x - head},${tipY - dir * head * 1.4} ${to.x + head},${tipY - dir * head * 1.4}`}
              fill={c.passer}
            />
            {/* Ring round the pawn itself. */}
            <circle cx={from.x} cy={from.y} r={SQUARE * o.targetRing} fill="none" stroke={c.passer} strokeWidth={o.targetOutline} />
            <PillLabel x={to.x} y={to.y + dir * SQUARE * 0.12} text={passerTag(p)} anchor="middle" fill={c.passer} textColor={c.planText} />
          </g>
        );
      })}
    </g>
  );
}
