import type { CSSProperties } from "react";
import type { PieceChar } from "./fen";
import bishopB from "./pieces/bishop-b.svg";
import bishopW from "./pieces/bishop-w.svg";
import kingB from "./pieces/king-b.svg";
import kingW from "./pieces/king-w.svg";
import knightB from "./pieces/knight-b.svg";
import knightW from "./pieces/knight-w.svg";
import pawnB from "./pieces/pawn-b.svg";
import pawnW from "./pieces/pawn-w.svg";
import queenB from "./pieces/queen-b.svg";
import queenW from "./pieces/queen-w.svg";
import rookB from "./pieces/rook-b.svg";
import rookW from "./pieces/rook-w.svg";

/**
 * SVG piece set: Colin M. L. Burnett's Wikimedia pieces as adapted by Uray M. János,
 * CC BY-SA (see pieces/CREDITS.md; credited on the page). Vite turns each import into a URL,
 * drawn with an SVG <image> so the pieces stay crisp at any board size.
 */
const SRC: Record<PieceChar, string> = {
  K: kingW, Q: queenW, R: rookW, B: bishopW, N: knightW, P: pawnW,
  k: kingB, q: queenB, r: rookB, b: bishopB, n: knightB, p: pawnB,
};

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
  className?: string;
  style?: CSSProperties;
}

export function Piece({ piece, x, y, size, className, style }: PieceProps) {
  return (
    <image
      className={className}
      style={style}
      href={SRC[piece]}
      x={x}
      y={y}
      width={size}
      height={size}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    />
  );
}
