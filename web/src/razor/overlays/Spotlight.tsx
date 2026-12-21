import { BOARD, SQUARE, squareXY, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { anim } from "./anim";
import { PillLabel } from "./PillLabel";

/**
 * "Only move" spotlight (HANDOFF 9.2): picks out the one move that holds, the moving piece's
 * square and its destination, with a white tint and a black outline (neutral, so it reads on
 * both square colours and does not compete with the coloured marks). The rest of the board is left
 * as it is (it used to be dimmed, which darkened the whole board).
 * The label pill ("1 move holds") is drawn by SpotlightLabel in the top labels layer.
 *
 * Entrance ("focus in", timings in theme.anim.spotlight, keyframes in razor.css):
 *   1. the tint fades in while two rings CLOSE IN on the destination square, like a camera
 *      focusing (the mirror image of the out-of-book ripple, which spreads outward);
 *   2. once the rings land, the outlines trace round the origin, then the destination;
 *   3. the label pill drops in from above (SpotlightLabel).
 */
export function Spotlight({ ply }: { ply: Ply }) {
  const c = useColors();
  const t = theme.anim.spotlight;
  const holes = uciSquares(ply.best_move.uci);
  const o = theme.overlay.spotlightOutline;
  const dest = squareXY(holes[1]);
  return (
    <g aria-hidden="true">
      {/* Tint on the two squares only. */}
      {holes.map((sq) => {
        const { x, y } = squareXY(sq);
        return <rect key={`t${sq}`} className="razor-fade" x={x} y={y} width={SQUARE} height={SQUARE} fill={c.spotlight} opacity={theme.overlay.spotlightTint} />;
      })}
      {/* 1. Converging rings: start convergeScale x the square's size and shrink onto it. */}
      {[0, 1].map((i) => (
        <circle
          key={`ring${i}`}
          className="razor-anim-ring-in"
          style={anim(i * t.convergeStaggerMs, t.convergeMs, t.convergeScale)}
          cx={dest.x + SQUARE / 2}
          cy={dest.y + SQUARE / 2}
          r={SQUARE / 2}
          fill="none"
          stroke={c.ink}
          strokeWidth={theme.overlay.bookRing}
        />
      ))}
      {/* 2. Outlines trace themselves (pathLength=1, see razor-anim-trace). */}
      {holes.map((sq, i) => {
        const { x, y } = squareXY(sq);
        return (
          <rect
            key={`o${sq}`}
            className="razor-anim-trace"
            style={anim(t.traceDelayMs + i * t.traceStaggerMs, t.traceMs)}
            x={x + o / 2}
            y={y + o / 2}
            width={SQUARE - o}
            height={SQUARE - o}
            pathLength={1}
            fill="none"
            stroke={c.spotlightEdge}
            strokeWidth={o}
          />
        );
      })}
    </g>
  );
}

/** 3. The label pill drops in from above once the outlines start drawing. */
export function SpotlightLabel({ label }: { label: string }) {
  const t = theme.anim.spotlight;
  return (
    <g className="razor-anim-drop" style={anim(t.pillDelayMs, t.pillMs)}>
      <PillLabel x={BOARD / 2} y={24} text={label} anchor="middle" />
    </g>
  );
}
