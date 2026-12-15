import { BOARD, SQUARE, squareXY, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { PillLabel } from "./PressureNetwork";

/**
 * "Only move" spotlight (HANDOFF 9.2): dims the whole board except the moving piece's square
 * and its destination, using an SVG mask (white = dimmed, black = cut-out hole).
 * The label pill ("1 move holds") is drawn by SpotlightLabel in the top labels layer.
 */
export function Spotlight({ ply }: { ply: Ply }) {
  const c = useColors();
  const holes = uciSquares(ply.best_move.uci);
  const dim = 1 - theme.motion.spotlightDimOpacity; // overlay alpha that leaves 35% brightness
  return (
    <g aria-hidden="true" className="razor-fade">
      <defs>
        <mask id="razor-spotlight-mask">
          <rect x={0} y={0} width={BOARD} height={BOARD} fill="white" />
          {holes.map((sq) => {
            const { x, y } = squareXY(sq);
            return <rect key={sq} x={x} y={y} width={SQUARE} height={SQUARE} fill="black" />;
          })}
        </mask>
      </defs>
      <rect x={0} y={0} width={BOARD} height={BOARD} fill={c.bg} opacity={dim} mask="url(#razor-spotlight-mask)" />
      {holes.map((sq) => {
        const { x, y } = squareXY(sq);
        return (
          <rect key={`o${sq}`} x={x + 1.5} y={y + 1.5} width={SQUARE - 3} height={SQUARE - 3} fill="none" stroke={c.boardInk} strokeWidth={3} />
        );
      })}
    </g>
  );
}

export function SpotlightLabel({ label }: { label: string }) {
  return <PillLabel x={BOARD / 2} y={24} text={label} anchor="middle" />;
}
