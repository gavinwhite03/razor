import type { CSSProperties, ReactNode } from "react";
import { useColors } from "../colors";
import { parsePlacement, squareName } from "./fen";
import { BOARD, SQUARE, squareXY, uciSquares, type Orientation } from "./geometry";
import { Piece, pieceName } from "./pieces";

/**
 * SVG chessboard. Overlays are passed in as layers and drawn in the fixed order from
 * HANDOFF 9.2: squares -> danger -> last move -> pieces -> threat -> spotlight -> labels.
 * The Targets overlay adds two slots: weak squares under the pieces (after the last move, so
 * the move tint never hides them) and target-pawn crosshairs just over the pieces.
 * The SVG uses an 8x8-square viewBox, so it scales to any width (mobile included).
 */
export interface BoardLayers {
  danger?: ReactNode;
  lastMove?: ReactNode;
  targetSquares?: ReactNode;
  targetPawns?: ReactNode;
  threat?: ReactNode;
  spotlight?: ReactNode;
  labels?: ReactNode;
  /** Opening plan played: rings from the move's square, drawn on top of everything. */
  plan?: ReactNode;
  dangerLabels?: ReactNode;
  sacrifice?: ReactNode;
  /** Passed pawns: arrows to the queening square, over the pieces. */
  passed?: ReactNode;
  /** Words for the target flashes, over the pieces but under the threat and spotlight. */
  targetLabels?: ReactNode;
}

interface BoardProps {
  fen: string;
  orientation?: Orientation;
  layers?: BoardLayers;
  /** The move that led to this position; its piece slides in from the origin square. */
  lastMoveUci?: string | null;
  animate?: boolean;
  /** Changes whenever the position changes, so the slide animation restarts. */
  positionKey?: string | number;
}

export function Board({ fen, orientation = "w", layers = {}, lastMoveUci, animate = true, positionKey }: BoardProps) {
  const c = useColors();
  const pieces = parsePlacement(fen);
  const bySquare = new Map(pieces.map((p) => [p.square, p]));
  const [moveFrom, moveTo] = lastMoveUci ? uciSquares(lastMoveUci) : [null, null];

  const squares = [];
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const name = squareName(file, rank);
      const { x, y } = squareXY(name, orientation);
      const occupant = bySquare.get(name);
      const isLight = (file + rank) % 2 === 1;
      squares.push(
        <rect
          key={name}
          x={x}
          y={y}
          width={SQUARE}
          height={SQUARE}
          fill={isLight ? c.squareLight : c.squareDark}
          role="img"
          aria-label={occupant ? `${name}, ${pieceName(occupant.piece)}` : `${name}, empty`}
        />,
      );
    }
  }

  // File letters along the bottom edge, rank numbers along the left edge.
  const coords = [];
  for (let i = 0; i < 8; i++) {
    const file = orientation === "w" ? i : 7 - i;
    const rank = orientation === "w" ? 7 - i : i;
    coords.push(
      <text key={`f${i}`} x={i * SQUARE + SQUARE - 4} y={BOARD - 4} className="razor-coord" textAnchor="end">
        {String.fromCharCode(97 + file)}
      </text>,
      <text key={`r${i}`} x={3} y={i * SQUARE + 12} className="razor-coord">
        {rank + 1}
      </text>,
    );
  }

  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="razor-board" role="group" aria-label="Chessboard">
      <g className="layer-squares">{squares}</g>
      <g className="layer-coords" aria-hidden="true">{coords}</g>
      <g className="layer-danger">{layers.danger}</g>
      <g className="layer-last-move">{layers.lastMove}</g>
      <g className="layer-target-squares">{layers.targetSquares}</g>
      <g className="layer-pieces">
        {pieces.map((p) => {
          const { x, y } = squareXY(p.square, orientation);
          // The piece that just moved slides from its origin square (CSS keyframes read
          // --dx/--dy). Keyed by positionKey so React remounts it and the animation replays.
          let style: CSSProperties | undefined;
          let className: string | undefined;
          let key: string = p.square;
          if (animate && moveFrom && p.square === moveTo) {
            const from = squareXY(moveFrom, orientation);
            style = { "--dx": `${from.x - x}px`, "--dy": `${from.y - y}px` } as CSSProperties;
            className = "razor-slide";
            key = `${p.square}-${positionKey}`;
          }
          return <Piece key={key} piece={p.piece} x={x} y={y} size={SQUARE} className={className} style={style} />;
        })}
      </g>
      <g className="layer-target-pawns">{layers.targetPawns}</g>
      <g className="layer-passed">{layers.passed}</g>
      {/* Target words under the threat: the threat pill is the more urgent read. */}
      <g className="layer-target-labels">{layers.targetLabels}</g>
      <g className="layer-danger-labels">{layers.dangerLabels}</g>
      <g className="layer-threat">{layers.threat}</g>
      <g className="layer-spotlight">{layers.spotlight}</g>
      <g className="layer-labels">{layers.labels}</g>
      <g className="layer-plan">{layers.plan}</g>
      <g className="layer-sacrifice">{layers.sacrifice}</g>
    </svg>
  );
}

export { SQUARE };
