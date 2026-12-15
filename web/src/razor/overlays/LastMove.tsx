import { SQUARE, squareXY, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";

/** Tints the origin and destination squares of the move that led to this position. */
export function LastMove({ uci }: { uci: string }) {
  const c = useColors();
  return (
    <g aria-hidden="true">
      {uciSquares(uci).map((sq) => {
        const { x, y } = squareXY(sq);
        return (
          <rect key={sq} x={x} y={y} width={SQUARE} height={SQUARE} fill={c.lastMove} opacity={theme.overlay.lastMoveOpacity} />
        );
      })}
    </g>
  );
}
