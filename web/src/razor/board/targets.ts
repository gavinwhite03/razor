import { parsePlacement, squareName, type PieceChar } from "./fen";
import { theme } from "../theme";

/**
 * Positional targets read straight from a FEN: the weaknesses each side carries, the squares
 * and pawns the other side's pieces will aim at. No engine and no chess library; it is
 * pawn-structure geometry plus where the opponent's pieces can get to.
 *
 *   hole      a square in the owner's camp that none of the owner's pawns can ever guard again
 *             (every pawn on the neighbouring files has already moved past it). A hole only
 *             counts when the opponent can use it: a knight or bishop of theirs can land on it
 *             soon, or one of their pawns guards it.
 *   outpost   a hole that an enemy pawn guards: a piece planted there cannot be chased away.
 *   backward  a pawn whose neighbours have all advanced past it, so no pawn can ever guard it,
 *             and whose square in front is guarded by an enemy pawn, so it cannot catch up.
 *   isolated  a pawn with no friendly pawns on either neighbouring file, on a file the opponent
 *             has no pawn on (half-open for their rooks).
 *   kingPawn  the f2 / f7 pawn on its home square, defended by nothing but the king and already
 *             attacked: the classic weak point of the opening, before castling.
 *
 * Simplifications (deliberate, keep it cheap and explainable): pawns are assumed free to advance
 * (a blocked pawn still "can" guard a square later), and pawn captures that change file are not
 * foreseen. Both make the overlay cautious: it misses a few weaknesses rather than inventing them.
 */

export type Side = "w" | "b";
export type TargetKind = "kingPawn" | "backward" | "isolated" | "outpost" | "hole";

/** One way an enemy piece gets to a weak square: "Nc3" via "b5", or "Be2" directly. */
export interface Route {
  piece: string; // piece letter + square in algebraic notation, e.g. "Nc3"
  via?: string; // the knight's intermediate square on a two-move route
}

export interface Target {
  sq: string;
  /** The side that carries the weakness. The other side is the one aiming at it. */
  owner: Side;
  kind: TargetKind;
  /** Squares: the enemy knights and bishops that can get there. */
  routes: Route[];
  /** Outposts: the enemy pawns that guard the square. Backward pawns: the enemy pawns that
   *  guard the square in front of it, stopping it. */
  pawnGuards: string[];
  /** Pawns: no enemy pawn on the file, so enemy rooks and queens can line up on it. */
  halfOpen: boolean;
  /** kingPawn: the enemy pieces already attacking it, e.g. ["Bc4", "Ng5"]. */
  attackers: string[];
}

type Grid = (PieceChar | null)[][]; // grid[file][rank], both 0-based

const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING_STEPS = [[1, 1], [1, 0], [1, -1], [0, 1], [0, -1], [-1, 1], [-1, 0], [-1, -1]];
const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const LINES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const sideOf = (p: PieceChar): Side => (p === p.toUpperCase() ? "w" : "b");
const other = (s: Side): Side => (s === "w" ? "b" : "w");
const onBoard = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;
/** Rank counted from the side's own back rank: 0 = its first rank, 7 = the promotion rank. */
const relRank = (side: Side, rank: number) => (side === "w" ? rank : 7 - rank);
/** The direction the side's pawns move along the rank axis. */
const forward = (side: Side) => (side === "w" ? 1 : -1);
const pieceOf = (side: Side, letter: string) => (side === "w" ? letter : letter.toLowerCase()) as PieceChar;
/** "Nc3" style name; pawns are named by their square alone, as in notation. */
const named = (p: PieceChar, f: number, r: number) => (p.toUpperCase() === "P" ? "" : p.toUpperCase()) + squareName(f, r);

function pawnsOf(grid: Grid, side: Side, file: number): number[] {
  if (file < 0 || file > 7) return [];
  const ranks: number[] = [];
  for (let r = 0; r < 8; r++) if (grid[file][r] === pieceOf(side, "P")) ranks.push(r);
  return ranks;
}

/** The squares of `side`'s pawns that guard (file, rank) right now. */
function pawnGuardsOf(grid: Grid, side: Side, file: number, rank: number): string[] {
  const from = rank - forward(side); // a pawn guards the squares diagonally in front of it
  return [file - 1, file + 1].filter((f) => pawnsOf(grid, side, f).includes(from)).map((f) => squareName(f, from));
}

/**
 * Could one of `side`'s pawns ever guard (file, rank)? Only a pawn on a neighbouring file that
 * is still behind the square: pawns never move backwards, so once both neighbours have passed
 * it, the square is permanently out of the side's pawn reach.
 */
function pawnCanEverGuard(grid: Grid, side: Side, file: number, rank: number): boolean {
  const target = relRank(side, rank);
  return [file - 1, file + 1].some((f) => pawnsOf(grid, side, f).some((r) => relRank(side, r) < target));
}

/** Every piece of `side` that attacks (file, rank) now, by notation name ("Bc4", "Kf8", "e6"). */
function attackersOf(grid: Grid, side: Side, file: number, rank: number): string[] {
  const out: string[] = [];
  const at = (f: number, r: number) => (onBoard(f, r) ? grid[f][r] : null);
  for (const sq of pawnGuardsOf(grid, side, file, rank)) out.push(sq);
  for (const [steps, letter] of [[KNIGHT_STEPS, "N"], [KING_STEPS, "K"]] as const) {
    for (const [df, dr] of steps) if (at(file + df, rank + dr) === pieceOf(side, letter)) out.push(named(pieceOf(side, letter), file + df, rank + dr));
  }
  // Sliders: walk each ray outward until the first piece; it attacks if it slides that way.
  for (const [rays, letters] of [[DIAGONALS, ["B", "Q"]], [LINES, ["R", "Q"]]] as const) {
    for (const [df, dr] of rays) {
      for (let f = file + df, r = rank + dr; onBoard(f, r); f += df, r += dr) {
        const p = grid[f][r];
        if (p === null) continue;
        if (letters.some((l) => p === pieceOf(side, l))) out.push(named(p, f, r));
        break;
      }
    }
  }
  return out;
}

/** Enemy knights and bishops that can land on (file, rank) soon, with the knight's route. */
function routesTo(grid: Grid, side: Side, file: number, rank: number): Route[] {
  const knight = pieceOf(side, "N");
  const bishop = pieceOf(side, "B");
  const own = (f: number, r: number) => {
    const p = grid[f][r];
    return p !== null && sideOf(p) === side;
  };
  const found: Route[] = [];

  // Knights: breadth-first search outward from the target, up to knightReach jumps. Knight
  // moves are symmetric, so searching from the target finds the knights that reach it, and the
  // square we came from is the knight's next stop on its way in (its "via" square). A knight
  // cannot stop on a square its own side occupies, so those squares are not expanded.
  const seen = new Set([`${file},${rank}`]);
  let frontier: { f: number; r: number; via?: string }[] = [{ f: file, r: rank }];
  for (let depth = 1; depth <= theme.targets.knightReach && frontier.length; depth++) {
    const next: typeof frontier = [];
    for (const cur of frontier) {
      for (const [df, dr] of KNIGHT_STEPS) {
        const f = cur.f + df, r = cur.r + dr;
        if (!onBoard(f, r) || seen.has(`${f},${r}`)) continue;
        seen.add(`${f},${r}`);
        if (grid[f][r] === knight) found.push({ piece: named(knight, f, r), via: depth > 1 ? squareName(cur.f, cur.r) : undefined });
        else if (!own(f, r)) next.push({ f, r });
      }
    }
    frontier = next;
  }

  // Bishops: walk each diagonal from the target until something blocks it (one move away).
  for (const [df, dr] of DIAGONALS) {
    for (let f = file + df, r = rank + dr; onBoard(f, r); f += df, r += dr) {
      if (grid[f][r] === bishop) found.push({ piece: named(bishop, f, r) });
      if (grid[f][r] !== null) break;
    }
  }
  return found;
}

export function findTargets(fen: string): Target[] {
  const grid: Grid = Array.from({ length: 8 }, () => Array<PieceChar | null>(8).fill(null));
  for (const p of parsePlacement(fen)) grid[p.file][p.rank] = p.piece;
  const t = theme.targets;
  const found: Target[] = [];
  const base = { routes: [] as Route[], pawnGuards: [] as string[], halfOpen: false, attackers: [] as string[] };

  for (const owner of ["w", "b"] as Side[]) {
    const enemy = other(owner);

    // f2 / f7 on its home square, guarded only by the king, and already under attack.
    const fRank = owner === "w" ? 1 : 6;
    if (grid[5][fRank] === pieceOf(owner, "P")) {
      const defenders = attackersOf(grid, owner, 5, fRank);
      const attackers = attackersOf(grid, enemy, 5, fRank);
      if (defenders.length === 1 && defenders[0].startsWith("K") && attackers.length > 0) {
        found.push({ ...base, sq: squareName(5, fRank), owner, kind: "kingPawn", attackers });
      }
    }

    // Pawn weaknesses.
    for (let file = 0; file < 8; file++) {
      const halfOpen = pawnsOf(grid, enemy, file).length === 0;
      for (const rank of pawnsOf(grid, owner, file)) {
        const rel = relRank(owner, rank);
        const neighbours = [...pawnsOf(grid, owner, file - 1), ...pawnsOf(grid, owner, file + 1)];
        if (neighbours.length === 0) {
          // Isolated: a target only once the opponent has no pawn left on the file.
          if (halfOpen) found.push({ ...base, sq: squareName(file, rank), owner, kind: "isolated", halfOpen });
          continue;
        }
        const allAhead = neighbours.every((r) => relRank(owner, r) > rel);
        const stop = rank + forward(owner);
        const stoppers = onBoard(file, stop) ? pawnGuardsOf(grid, enemy, file, stop) : [];
        if (allAhead && stoppers.length > 0) {
          found.push({ ...base, sq: squareName(file, rank), owner, kind: "backward", pawnGuards: stoppers, halfOpen });
        }
      }
    }

    // Holes: only in the owner's half and centre (holeRelRanks), and off the rim (holeFiles).
    for (let file = t.holeFiles[0]; file <= t.holeFiles[1]; file++) {
      for (let rank = 0; rank < 8; rank++) {
        const rel = relRank(owner, rank);
        if (rel < t.holeRelRanks[0] || rel > t.holeRelRanks[1]) continue;
        if (grid[file][rank] === pieceOf(owner, "P")) continue;
        if (pawnCanEverGuard(grid, owner, file, rank)) continue;
        const guards = pawnGuardsOf(grid, enemy, file, rank);
        const routes = routesTo(grid, enemy, file, rank);
        if (guards.length > 0 || routes.length > 0) {
          found.push({ ...base, sq: squareName(file, rank), owner, kind: guards.length ? "outpost" : "hole", routes, pawnGuards: guards });
        }
      }
    }
  }
  return found;
}

/** Stable identity of a weakness across positions (used to tell new ones from lasting ones). */
export const targetKey = (t: Target) => `${t.owner}-${t.kind}-${t.sq}`;

/** Most pressing first: an attacked f-pawn, then pawn weaknesses, then squares. */
export const TARGET_ORDER: TargetKind[] = ["kingPawn", "backward", "isolated", "outpost", "hole"];
