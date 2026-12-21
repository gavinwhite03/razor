import { parsePlacement, squareName, type PieceChar } from "./fen";
import { parseSquare } from "./geometry";

/**
 * Is a threat worth pointing out? The engine's threat is what the opponent would play if the
 * side to move passed. Most are obvious: the piece that just moved attacks something, and anyone
 * can see it. Razor only draws the ones a casual viewer would miss, and names the trick:
 *
 *   discovered  the move just played opened a line: a bishop, rook or queen BEHIND the moved
 *               piece now attacks (the move's from-square lies between attacker and target)
 *   pin         the target can't step away: an enemy bishop, rook or queen lines up through it
 *               onto something worth more (or the king) behind it
 *   sacrifice   the capture gives up more than it takes, onto a defended square: it only works
 *               for a deeper reason, which the engine sees
 *   fork        the piece that just moved attacks two or more targets at once (each worth more
 *               than the attacker, or undefended)
 *   mate        the threat is checkmate
 *   quiet       not a capture at all: a check, a trap or a fork set up by a quiet move
 *
 * Pure FEN geometry, no move generation: pins and checks are ignored when counting attackers,
 * which is close enough for deciding what to label. Returns null for an obvious threat.
 */
export type ThreatKind = "mate" | "discovered" | "pin" | "sacrifice" | "fork" | "quiet";

export const THREAT_LABEL: Record<ThreatKind, string> = {
  mate: "Mate threat",
  discovered: "Discovered attack",
  pin: "Pin",
  sacrifice: "Sacrifice",
  fork: "Fork",
  quiet: "Hidden threat",
};

type Board = Map<string, PieceChar>;
type Side = "w" | "b";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const sideOf = (p: PieceChar): Side => (p === p.toUpperCase() ? "w" : "b");
const value = (p: PieceChar) => VALUE[p.toLowerCase()];
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? squareName(f, r) : null);

const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

/** Directions a slider moves in (empty for non-sliders). */
function slides(p: PieceChar): number[][] {
  const t = p.toLowerCase();
  return t === "r" ? ROOK_DIRS : t === "b" ? BISHOP_DIRS : t === "q" ? [...ROOK_DIRS, ...BISHOP_DIRS] : [];
}

/** Squares the piece on `sq` attacks (a slider's ray stops at, and includes, the first piece). */
function attacks(board: Board, sq: string): string[] {
  const p = board.get(sq);
  if (!p) return [];
  const { file, rank } = parseSquare(sq);
  const t = p.toLowerCase();
  const out: string[] = [];
  const add = (f: number, r: number) => {
    const s = at(f, r);
    if (s) out.push(s);
  };
  if (t === "p") {
    const dir = sideOf(p) === "w" ? 1 : -1;
    add(file - 1, rank + dir);
    add(file + 1, rank + dir);
  } else if (t === "n") {
    KNIGHT.forEach(([df, dr]) => add(file + df, rank + dr));
  } else if (t === "k") {
    [...ROOK_DIRS, ...BISHOP_DIRS].forEach(([df, dr]) => add(file + df, rank + dr));
  } else {
    for (const [df, dr] of slides(p)) {
      for (let f = file + df, r = rank + dr; at(f, r); f += df, r += dr) {
        out.push(at(f, r)!);
        if (board.has(at(f, r)!)) break;
      }
    }
  }
  return out;
}

const defended = (board: Board, sq: string, by: Side) =>
  [...board.entries()].some(([s, p]) => s !== sq && sideOf(p) === by && attacks(board, s).includes(sq));

/** Squares strictly between a and b when they share a rank, file or diagonal, else null. */
function between(a: string, b: string): string[] | null {
  const A = parseSquare(a);
  const B = parseSquare(b);
  const df = Math.sign(B.file - A.file);
  const dr = Math.sign(B.rank - A.rank);
  const straight = A.file === B.file || A.rank === B.rank;
  const diagonal = Math.abs(B.file - A.file) === Math.abs(B.rank - A.rank);
  if (!straight && !diagonal) return null;
  const out: string[] = [];
  for (let f = A.file + df, r = A.rank + dr; f !== B.file || r !== B.rank; f += df, r += dr) out.push(squareName(f, r));
  return out;
}

/**
 * @param fen       the position the threat belongs to (side to move is the one being threatened)
 * @param threatUci the opponent's threat move
 * @param lastUci   the move that led to this position (played by the threatening side), if any
 * @param san       the threat in notation, when known (a "#" makes it a mate threat)
 */
export function threatKind(fen: string, threatUci: string, lastUci: string | null, san?: string): ThreatKind | null {
  if (san?.includes("#")) return "mate";
  const board: Board = new Map(parsePlacement(fen).map((p) => [p.square, p.piece]));
  const from = threatUci.slice(0, 2);
  const to = threatUci.slice(2, 4);
  const attacker = board.get(from);
  if (!attacker) return null;
  const us = sideOf(attacker); // the threatening side
  const them: Side = us === "w" ? "b" : "w";
  const target = board.get(to);
  const lastFrom = lastUci?.slice(0, 2) ?? null;
  const lastTo = lastUci?.slice(2, 4) ?? null;

  if (!target) return "quiet"; // (an en-passant capture lands on an empty square too: rare enough)

  // Discovered: the attacker did not move, but the move just played cleared its line.
  if (from !== lastTo && lastFrom && slides(attacker).length && between(from, to)?.includes(lastFrom)) return "discovered";

  // Sacrifice: gives up more than it takes, onto a square the defender covers.
  if (value(attacker) > value(target) && defended(board, to, them)) return "sacrifice";

  // Pin: an enemy slider lines up through the target onto something worth more behind it.
  for (const [s, p] of board) {
    if (sideOf(p) !== us || !slides(p).length) continue;
    const gap = between(s, to);
    if (!gap || gap.some((q) => board.has(q))) continue;
    const S = parseSquare(s);
    const T = parseSquare(to);
    const df = Math.sign(T.file - S.file);
    const dr = Math.sign(T.rank - S.rank);
    if (!slides(p).some(([a, b]) => a === df && b === dr)) continue; // e.g. a rook can't pin on a diagonal
    for (let f = T.file + df, r = T.rank + dr; at(f, r); f += df, r += dr) {
      const behind = board.get(at(f, r)!);
      if (!behind) continue;
      if (sideOf(behind) === them && value(behind) > value(target)) return "pin";
      break;
    }
  }

  // Fork: the piece that just moved hits two or more targets at once.
  if (from === lastTo) {
    const hits = attacks(board, from).filter((s) => {
      const q = board.get(s);
      return q && sideOf(q) === them && q.toLowerCase() !== "p" && (value(q) > value(attacker) || !defended(board, s, them));
    });
    if (hits.length >= 2) return "fork";
  }

  return null; // a plain attack: the moved piece hits something, or a threat that was already there
}
