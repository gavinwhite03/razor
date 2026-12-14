import { theme } from "../theme";
import type { PieceChar } from "./fen";

/**
 * M0 placeholder pieces: Unicode chess glyphs drawn as SVG text (no licence needed).
 * M2 replaces these with an open-licence SVG set (e.g. cburnett, CC BY-SA, credited here).
 */
const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

const NAME: Record<string, string> = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };

export function pieceName(piece: PieceChar): string {
  const isWhite = piece === piece.toUpperCase();
  return `${isWhite ? "White" : "Black"} ${NAME[piece.toLowerCase()]}`;
}

interface PieceProps {
  piece: PieceChar;
  x: number; // top-left of the square
  y: number;
  size: number; // square size
}

export function Piece({ piece, x, y, size }: PieceProps) {
  const isWhite = piece === piece.toUpperCase();
  return (
    <text
      x={x + size / 2}
      y={y + size / 2}
      dy="0.35em"
      textAnchor="middle"
      fontSize={size * 0.82}
      // Same filled glyph for both sides; a stroke gives White pieces their outline.
      fill={isWhite ? theme.color.pieceWhite : theme.color.pieceBlack}
      stroke={theme.color.ink}
      strokeWidth={isWhite ? size * 0.025 : 0}
      style={{ userSelect: "none" }}
      aria-hidden="true"
    >
      {GLYPH[piece.toLowerCase()]}
    </text>
  );
}
