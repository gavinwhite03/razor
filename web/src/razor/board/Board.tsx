import type { ReactNode } from "react";
import { theme } from "../theme";
import { parsePlacement, squareName } from "./fen";
import { Piece, pieceName } from "./pieces";

/**
 * SVG chessboard. Overlays are passed in as layers and drawn in the fixed order from
 * HANDOFF 9.2: squares -> danger -> pressure -> last move -> pieces -> threat -> spotlight -> labels.
 * The board uses an 8x8 unit viewBox scaled by `squareSize`, so it resizes cleanly on mobile.
 */
export interface BoardLayers {
  danger?: ReactNode;
  pressure?: ReactNode;
  lastMove?: ReactNode;
  threat?: ReactNode;
  spotlight?: ReactNode;
  labels?: ReactNode;
}

interface BoardProps {
  fen: string;
  orientation?: "w" | "b";
  layers?: BoardLayers;
}

export const SQUARE = 64; // internal units per square; the viewBox is 8 * SQUARE

export function Board({ fen, orientation = "w", layers = {} }: BoardProps) {
  const pieces = parsePlacement(fen);
  const bySquare = new Map(pieces.map((p) => [p.square, p]));

  // Convert board file/rank to SVG x/y given the orientation.
  const toXY = (file: number, rank: number) =>
    orientation === "w"
      ? { x: file * SQUARE, y: (7 - rank) * SQUARE }
      : { x: (7 - file) * SQUARE, y: rank * SQUARE };

  const squares = [];
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const { x, y } = toXY(file, rank);
      const name = squareName(file, rank);
      const occupant = bySquare.get(name);
      squares.push(
        <rect
          key={name}
          x={x}
          y={y}
          width={SQUARE}
          height={SQUARE}
          fill={(file + rank) % 2 === 1 ? theme.color.squareLight : theme.color.squareDark}
          role="img"
          aria-label={occupant ? `${name}, ${pieceName(occupant.piece)}` : `${name}, empty`}
        />,
      );
    }
  }

  return (
    <svg
      viewBox={`0 0 ${8 * SQUARE} ${8 * SQUARE}`}
      width="100%"
      style={{ maxWidth: theme.board.size, display: "block" }}
      role="group"
      aria-label="Chessboard"
    >
      <g className="layer-squares">{squares}</g>
      <g className="layer-danger">{layers.danger}</g>
      <g className="layer-pressure">{layers.pressure}</g>
      <g className="layer-last-move">{layers.lastMove}</g>
      <g className="layer-pieces">
        {pieces.map((p) => {
          const { x, y } = toXY(p.file, p.rank);
          return <Piece key={p.square} piece={p.piece} x={x} y={y} size={SQUARE} />;
        })}
      </g>
      <g className="layer-threat">{layers.threat}</g>
      <g className="layer-spotlight">{layers.spotlight}</g>
      <g className="layer-labels">{layers.labels}</g>
    </svg>
  );
}
