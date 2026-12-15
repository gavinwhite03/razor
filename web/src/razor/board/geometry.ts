/** Board coordinate helpers shared by the board and every overlay. */

export const SQUARE = 64; // internal SVG units per square; the board viewBox is 8 * SQUARE
export const BOARD = 8 * SQUARE;

export type Orientation = "w" | "b";

/** "e4" -> {file: 4, rank: 3} (0-based). */
export function parseSquare(sq: string): { file: number; rank: number } {
  return { file: sq.charCodeAt(0) - 97, rank: Number(sq[1]) - 1 };
}

/** Top-left corner of a square in SVG units. */
export function squareXY(sq: string, orientation: Orientation = "w"): { x: number; y: number } {
  const { file, rank } = parseSquare(sq);
  return orientation === "w"
    ? { x: file * SQUARE, y: (7 - rank) * SQUARE }
    : { x: (7 - file) * SQUARE, y: rank * SQUARE };
}

/** Centre of a square in SVG units. */
export function squareCenter(sq: string, orientation: Orientation = "w"): { x: number; y: number } {
  const { x, y } = squareXY(sq, orientation);
  return { x: x + SQUARE / 2, y: y + SQUARE / 2 };
}

/** "e2e4" / "e7e8q" -> ["e2", "e4"]. */
export function uciSquares(uci: string): [string, string] {
  return [uci.slice(0, 2), uci.slice(2, 4)];
}
