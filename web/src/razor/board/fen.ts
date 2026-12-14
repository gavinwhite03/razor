/** Minimal FEN placement parser: enough to draw a board without a chess library. */

export type PieceChar = "K" | "Q" | "R" | "B" | "N" | "P" | "k" | "q" | "r" | "b" | "n" | "p";

export interface PlacedPiece {
  square: string; // e.g. "e4"
  piece: PieceChar;
  file: number; // 0 (a) .. 7 (h)
  rank: number; // 0 (rank 1) .. 7 (rank 8)
}

const FILES = "abcdefgh";

export function squareName(file: number, rank: number): string {
  return `${FILES[file]}${rank + 1}`;
}

export function parsePlacement(fen: string): PlacedPiece[] {
  const placement = fen.split(" ")[0];
  const rows = placement.split("/");
  if (rows.length !== 8) throw new Error(`Bad FEN placement: ${placement}`);
  const pieces: PlacedPiece[] = [];
  rows.forEach((row, i) => {
    const rank = 7 - i; // FEN lists rank 8 first
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
      } else {
        pieces.push({ square: squareName(file, rank), piece: ch as PieceChar, file, rank });
        file += 1;
      }
    }
  });
  return pieces;
}
