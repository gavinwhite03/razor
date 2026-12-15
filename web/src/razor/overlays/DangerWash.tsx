import { SQUARE, squareCenter, squareXY } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

/**
 * Danger zones (HANDOFF 5.8): a soft red wash on king-zone squares, opacity proportional to
 * danger, plus a thin red ring around hanging pieces. Colour is never the only signal:
 * opacity carries the amount and the ring shape marks hanging pieces.
 */
export function DangerWash({ ply }: { ply: Ply }) {
  const c = useColors();
  const squares = [...ply.danger.w, ...ply.danger.b];
  return (
    <g aria-hidden="true">
      {squares.map(({ sq, v }) => {
        const { x, y } = squareXY(sq);
        return (
          <rect
            key={sq}
            className="razor-fade"
            x={x}
            y={y}
            width={SQUARE}
            height={SQUARE}
            fill={c.alarm}
            opacity={v * theme.overlay.dangerMaxOpacity}
          />
        );
      })}
      {ply.hanging.map((sq) => {
        const { x, y } = squareCenter(sq);
        return (
          <circle
            key={`h-${sq}`}
            cx={x}
            cy={y}
            r={SQUARE * 0.44}
            fill="none"
            stroke={c.alarm}
            strokeWidth={theme.overlay.hangingRingWidth}
          />
        );
      })}
    </g>
  );
}
