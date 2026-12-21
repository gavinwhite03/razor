import { parsePlacement } from "./fen";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

/**
 * Major sacrifices: moves that give material away on purpose.
 *
 * A move by side S is a sacrifice when, once the captures it sets off have finished (at most
 * theme.sacrifice.settleCaptures in a row), S has lost at least minLoss points of material
 * (N/B 3, R 5, Q 9, P 1), and yet:
 *   - the engine does not call the move a mistake or blunder (so the material is given, not lost), and
 *   - S is not already losing after it (win% >= minWin): a lost side shedding material under
 *     pressure is not sacrificing anything.
 * Moves made in the middle of an exchange (the move before was a capture) are skipped, so a
 * recapture is never read as a sacrifice; the move that started the exchange is the one marked.
 */
export interface Sacrifice {
  side: "w" | "b";
  /** The move in notation, "24.Rxd4". */
  move: string;
  /** Destination square of the sacrificing move. */
  square: string;
  /** "Exchange sacrifice", "Rook sacrifice"... */
  title: string;
  /** "gives up a rook for a knight". */
  gave: string;
  /** Net material given, in points. */
  loss: number;
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };
const ORDER = ["q", "r", "b", "n", "p"];

/** Piece counts per side, by type. */
function counts(fen: string) {
  const c = { w: {} as Record<string, number>, b: {} as Record<string, number> };
  for (const p of parsePlacement(fen)) {
    const side = p.piece === p.piece.toUpperCase() ? "w" : "b";
    const t = p.piece.toLowerCase();
    c[side][t] = (c[side][t] ?? 0) + 1;
  }
  return c;
}

/** Pieces in `a` that are gone in `b`, biggest first: ["r", "p"]. */
function lost(a: Record<string, number>, b: Record<string, number>): string[] {
  const out: string[] = [];
  for (const t of ORDER) for (let n = (a[t] ?? 0) - (b[t] ?? 0); n > 0; n--) out.push(t);
  return out;
}

/** "a rook", "two pawns", "a rook and a pawn". Pawns are left out when pieces are named. */
function words(ts: string[]): string {
  const pieces = ts.filter((t) => t !== "p");
  const list = pieces.length ? pieces : ts;
  const by = ORDER.filter((t) => list.includes(t)).map((t) => {
    const n = list.filter((x) => x === t).length;
    return n === 1 ? `a ${NAME[t]}` : `${n === 2 ? "two" : n} ${NAME[t]}s`;
  });
  return by.length > 1 ? `${by.slice(0, -1).join(", ")} and ${by[by.length - 1]}` : by[0] ?? "";
}

/** Sacrifices by position index: entry j is the sacrifice that led to position j (the move plies[j-1]). */
export function findSacrifices(plies: Ply[], finalFen: string, finalWinWhite: number): (Sacrifice | null)[] {
  const t = theme.sacrifice;
  const fens = [...plies.map((p) => p.fen), finalFen];
  const wins = [...plies.map((p) => p.win_white), finalWinWhite];
  const out: (Sacrifice | null)[] = fens.map(() => null);
  for (let i = 0; i < plies.length; i++) {
    const p = plies[i];
    if (i > 0 && plies[i - 1].san.includes("x")) continue; // mid-exchange
    if (p.classification === "mistake" || p.classification === "blunder") continue;
    const s = p.side;
    const o = s === "w" ? "b" : "w";
    // Where the material settles: after the run of captures that answers this move.
    let j = i + 1;
    while (j < plies.length && plies[j].san.includes("x") && j - i <= t.settleCaptures) j++;
    const before = counts(fens[i]);
    const after = counts(fens[j]);
    const gaveUp = lost(before[s], after[s]);
    const took = lost(before[o], after[o]);
    const pts = (ts: string[]) => ts.reduce((n, x) => n + VALUE[x], 0);
    const loss = pts(gaveUp) - pts(took);
    const winAfter = s === "w" ? wins[i + 1] : 100 - wins[i + 1];
    if (loss < t.minLoss || winAfter < t.minWin) continue;

    const big = gaveUp.find((x) => x !== "p") ?? "p";
    const tookPiece = took.some((x) => x === "n" || x === "b");
    const title = big === "r" && tookPiece && loss <= 3 ? "Exchange sacrifice" : `${NAME[big][0].toUpperCase()}${NAME[big].slice(1)} sacrifice`;
    out[i + 1] = {
      side: s,
      move: `${Math.floor(i / 2) + 1}${s === "w" ? "." : "..."}${p.san}`,
      square: p.uci.slice(2, 4),
      title,
      gave: `gives up ${words(gaveUp)}${took.length ? ` for ${words(took)}` : ""}`,
      loss,
    };
  }
  return out;
}
