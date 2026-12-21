import { theme } from "../theme";
import { parsePlacement, type PieceChar } from "./fen";

/**
 * The endgame, read from the board (no engine): what stage the game is in, who is ahead in
 * material, which pawns are passed, and, once the pieces are off, why the position is won (or
 * drawn) and how it is won by the standard technique.
 *
 * Inputs are a FEN and White's win% (from the analysis). Win% decides WHO is winning; the board
 * decides WHAT KIND of endgame it is and so which explanation applies:
 *
 *   recognised endings  K+Q v K, K+R v K, K+2B v K, K+B+N v K, K+P v K, rook + pawn v rook
 *                       (Lucena / Philidor), and the dead draws (lone minor piece, two knights,
 *                       wrong-coloured bishop with a rook pawn). Technique steps are fixed text;
 *                       for the mating patterns the step the position has reached is marked.
 *   general endings     pawn, rook, minor-piece, queen and mixed endgames get the accepted rules
 *                       for converting an advantage of that type.
 *
 * Stage comes from non-pawn material on the board (both sides, kings excluded; theme.endgame):
 * a full set is 62, an endgame is at or below endgameMaterial, and "transition" sits between
 * that and transitionMaterial, where trades decide what endgame arrives.
 */

export type Side = "w" | "b";
export type Stage = "middlegame" | "transition" | "endgame";

export interface Passer {
  sq: string;
  side: Side;
  /** Squares left to the queening square. */
  toGo: number;
  /** Defended by a pawn of its own. */
  protected: boolean;
  /** No piece stands on its path to promotion. */
  clear: boolean;
}

export interface EndgameRead {
  stage: Stage;
  /** Non-pawn material left on the board, both sides, in points (N/B 3, R 5, Q 9; full set 62). */
  material: number;
  /** "Queen vs bare king", "Rook endgame"... null in the middlegame. */
  kind: string | null;
  /** Who is winning, or "draw" for a recognised draw; null when it is still open. */
  verdict: Side | "draw" | null;
  /** The side ahead in material, and how ("an extra rook and a pawn"). */
  edge: { side: Side; text: string } | null;
  passers: Passer[];
  /** What trades do for the side ahead, before the endgame arrives. */
  trades: string | null;
  why: string[];
  how: string[];
  /** For the recognised mating patterns: which step of `how` the position has reached. */
  step: number | null;
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const NAME: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };
const SIDE_NAME = { w: "White", b: "Black" } as const;
const other = (s: Side): Side => (s === "w" ? "b" : "w");
const sideOf = (p: PieceChar): Side => (p === p.toUpperCase() ? "w" : "b");
const dist = (a: Sq, b: Sq) => Math.max(Math.abs(a.f - b.f), Math.abs(a.r - b.r)); // king steps

interface Sq {
  f: number;
  r: number;
}
interface Piece extends Sq {
  t: string; // p n b r q k
  side: Side;
  sq: string;
}

/** Pawns with no enemy pawn ahead on their own or a neighbouring file. */
export function findPassers(fen: string): Passer[] {
  const pieces = parsePlacement(fen).map((p) => ({ t: p.piece.toLowerCase(), side: sideOf(p.piece), f: p.file, r: p.rank, sq: p.square }));
  return passersOf(pieces);
}

function passersOf(pieces: Piece[]): Passer[] {
  const pawns = pieces.filter((p) => p.t === "p");
  const occupied = new Set(pieces.map((p) => `${p.f},${p.r}`));
  return pawns
    .filter((p) => {
      const ahead = (r: number) => (p.side === "w" ? r > p.r : r < p.r);
      return !pawns.some((q) => q.side !== p.side && Math.abs(q.f - p.f) <= 1 && ahead(q.r));
    })
    .map((p) => {
      const dir = p.side === "w" ? 1 : -1;
      const toGo = p.side === "w" ? 7 - p.r : p.r;
      const path = Array.from({ length: toGo }, (_, i) => `${p.f},${p.r + dir * (i + 1)}`);
      const prot = pawns.some((q) => q.side === p.side && Math.abs(q.f - p.f) === 1 && q.r === p.r - dir);
      return { sq: p.sq, side: p.side, toGo, protected: prot, clear: !path.some((s) => occupied.has(s)) };
    });
}

const plural = (n: number, word: string) => (n === 1 ? `a ${word}` : `${["", "", "two", "three", "four", "five"][n] ?? n} ${word}s`);

/** The material edge in words: "the exchange and a pawn", "an extra knight". */
function describeEdge(strong: Piece[], weak: Piece[]): string {
  const count = (ps: Piece[]) => {
    const c: Record<string, number> = {};
    ps.forEach((p) => p.t !== "k" && (c[p.t] = (c[p.t] ?? 0) + 1));
    return c;
  };
  const s = count(strong);
  const w = count(weak);
  const extra: Record<string, number> = {};
  const missing: Record<string, number> = {};
  for (const t of ["q", "r", "b", "n", "p"]) {
    const d = (s[t] ?? 0) - (w[t] ?? 0);
    if (d > 0) extra[t] = d;
    if (d < 0) missing[t] = -d;
  }
  // Bishops and knights are both "minor pieces": cancel one against the other.
  const minor = (x: Record<string, number>) => (x.b ?? 0) + (x.n ?? 0);
  const parts: string[] = [];
  if (extra.r && !extra.q && minor(missing) && !missing.r) parts.push("the exchange (a rook for a minor piece)");
  else {
    for (const t of ["q", "r", "b", "n"]) if (extra[t]) parts.push(extra[t] === 1 ? `an extra ${NAME[t]}` : `${plural(extra[t], NAME[t])} extra`);
  }
  if (extra.p) parts.push(plural(extra.p, "pawn"));
  return parts.length ? parts.join(" and ") : "more material";
}

/** Material key for one side, strongest first: "QR", "BN", "" for a bare king. Pawns apart. */
const key = (ps: Piece[]) =>
  ps
    .filter((p) => p.t !== "k" && p.t !== "p")
    .map((p) => p.t.toUpperCase())
    .sort((a, b) => VALUE[b.toLowerCase()] - VALUE[a.toLowerCase()])
    .join("");

const onEdge = (s: Sq) => s.f === 0 || s.f === 7 || s.r === 0 || s.r === 7;
const inCorner = (s: Sq) => (s.f === 0 || s.f === 7) && (s.r === 0 || s.r === 7);
const knightApart = (a: Sq, b: Sq) => {
  const df = Math.abs(a.f - b.f);
  const dr = Math.abs(a.r - b.r);
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
};
const lightSquare = (s: Sq) => (s.f + s.r) % 2 === 1; // a1 is dark
const FILES = "abcdefgh";
const sqName = (s: Sq) => `${FILES[s.f]}${s.r + 1}`;

/**
 * @param settle  where the material settles: the position after the run of captures in progress
 *                finishes, and those captures in notation. Mid-exchange the board can show either
 *                side "ahead" for a move (a piece taken, its recapture not yet played), so the
 *                material edge is read from the settled position. Omitted or no moves: this one.
 */
export function readEndgame(fen: string, winWhite: number, settle?: { fen: string; moves: string[] } | null): EndgameRead {
  const cfg = theme.endgame;
  const toMove: Side = fen.split(" ")[1] === "b" ? "b" : "w";
  const pieces: Piece[] = parsePlacement(fen).map((p) => ({ t: p.piece.toLowerCase(), side: sideOf(p.piece), f: p.file, r: p.rank, sq: p.square }));
  const of = (s: Side) => pieces.filter((p) => p.side === s);
  const points = (s: Side, pawns = true) => of(s).reduce((n, p) => n + (p.t === "k" || (!pawns && p.t === "p") ? 0 : VALUE[p.t]), 0);
  const nonPawn = points("w", false) + points("b", false);
  const stage: Stage = nonPawn <= cfg.endgameMaterial ? "endgame" : nonPawn <= cfg.transitionMaterial ? "transition" : "middlegame";
  const passers = passersOf(pieces);

  // Material edge, once the captures in progress finish (see `settle`).
  const settledPieces: Piece[] = settle?.moves.length
    ? parsePlacement(settle.fen).map((p) => ({ t: p.piece.toLowerCase(), side: sideOf(p.piece), f: p.file, r: p.rank, sq: p.square }))
    : pieces;
  const settledOf = (s: Side) => settledPieces.filter((p) => p.side === s);
  const settledPoints = (s: Side) => settledOf(s).reduce((n, p) => n + (p.t === "k" ? 0 : VALUE[p.t]), 0);
  const balance = settledPoints("w") - settledPoints("b");
  const pending = settle?.moves.length ? `Once the trades in progress finish (${settle.moves.join(", ")}), ` : "";
  const edgeSide: Side | null = balance >= 1 ? "w" : balance <= -1 ? "b" : null;
  const edge = edgeSide ? { side: edgeSide, text: describeEdge(settledOf(edgeSide), settledOf(other(edgeSide))) } : null;
  // "White is up a rook", or mid-exchange "Once the trades in progress finish (Qxh8), White is up a rook".
  const edgeSentence = (e: NonNullable<typeof edge>) => `${pending}${SIDE_NAME[e.side]} is up ${e.text}`;
  const winning: Side | null = winWhite >= cfg.winningPct ? "w" : winWhite <= 100 - cfg.winningPct ? "b" : null;

  // Trades: before the endgame, the side ahead in material wants pieces off (not pawns).
  let trades: string | null = null;
  // Material only tells the story when the engine agrees: after a sacrifice the side that is
  // up material can be the one losing, and then the point is the other side's compensation.
  const edgeWin = edge ? (edge.side === "w" ? winWhite : 100 - winWhite) : 50;
  if (stage !== "endgame" && edge && Math.abs(balance) >= cfg.tradeEdge && edgeWin < cfg.compensationPct) {
    const o = SIDE_NAME[other(edge.side)];
    trades =
      `${edgeSentence(edge)}, but ${o} has compensation: the engine still prefers ${o} (${Math.round(100 - edgeWin)}%). ` +
      `${o} needs to keep pieces on and the attack going; every trade makes the missing material count for more.`;
  } else if (stage !== "endgame" && edge && Math.abs(balance) >= cfg.tradeEdge) {
    const s = SIDE_NAME[edge.side];
    const lead = passers.filter((p) => p.side === edge.side).sort((a, b) => a.toGo - b.toGo)[0];
    trades =
      `${edgeSentence(edge)}. Every trade of pieces (not pawns) helps ${s}: the fewer pieces left, the bigger that edge counts, ` +
      `and the endgame it leads to is a win.` +
      (lead ? ` It also clears the way for the passed ${lead.sq} pawn.` : "");
  }

  const base = { stage, material: nonPawn, passers, edge, trades };
  if (stage !== "endgame") return { ...base, kind: null, verdict: null, why: [], how: [], step: null };

  // Recognised endings: strong side = the one with material (or the winner by win%).
  const strong: Side = winning ?? edgeSide ?? "w";
  const weak = other(strong);
  const S = SIDE_NAME[strong];
  const W = SIDE_NAME[weak];
  const sK = of(strong).find((p) => p.t === "k")!;
  const wK = of(weak).find((p) => p.t === "k")!;
  const sKey = key(of(strong));
  const wKey = key(of(weak));
  const sPawns = of(strong).filter((p) => p.t === "p");
  const wPawns = of(weak).filter((p) => p.t === "p");
  const noPawns = sPawns.length === 0 && wPawns.length === 0;
  const read = (kind: string, verdict: EndgameRead["verdict"], why: string[], how: string[], step: number | null = null): EndgameRead => ({
    ...base,
    kind,
    verdict,
    why,
    how,
    step,
  });

  // --- Dead draws: not enough to mate.
  if (noPawns && wKey === "" && ["", "B", "N", "NN"].includes(sKey)) {
    return read(
      sKey === "NN" ? "Two knights vs bare king" : sKey ? `Lone ${NAME[sKey.toLowerCase()]} vs bare king` : "Bare kings",
      "draw",
      [
        sKey === "NN"
          ? "Two knights cannot force mate: the defending king always has a way out unless it walks into the corner by mistake."
          : "There is not enough material left to checkmate, even with the defender's help.",
      ],
      ["Nothing to do: the game is a draw."],
    );
  }

  // --- K+Q v K.
  if (noPawns && sKey === "Q" && wKey === "") {
    const q = of(strong).find((p) => p.t === "q")!;
    const step = !onEdge(wK) ? (knightApart(q, wK) ? 1 : 0) : dist(sK, wK) > 2 ? 2 : 3;
    return read(
      "Queen vs bare king",
      strong,
      [`A queen alone covers up to 27 squares. With ${S}'s king helping, mate is forced in at most 10 moves from any position.`],
      [
        `Put the queen a knight's move away from ${W}'s king. It takes away squares without giving check, and the king has to step back.`,
        `Keep shadowing the king from that knight's-move distance, shrinking its box until it is stuck on the edge${inCorner(wK) ? " (it is in the corner now)" : ""}.`,
        `Once the king is pinned to the edge, stop moving the queen and walk ${S}'s king over. Leave the bare king a move each time: no stalemate.`,
        `Mate on the edge: the queen gives check right next to the king, protected by ${S}'s king.`,
      ],
      step,
    );
  }

  // --- K+R v K.
  if (noPawns && sKey === "R" && wKey === "") {
    const opposed = (sK.f === wK.f && Math.abs(sK.r - wK.r) === 2) || (sK.r === wK.r && Math.abs(sK.f - wK.f) === 2);
    const step = !onEdge(wK) ? 0 : opposed ? 3 : dist(sK, wK) > 2 ? 1 : 2;
    return read(
      "Rook vs bare king",
      strong,
      [`A rook cuts the board in two along a rank or file, so with ${S}'s king helping it can push ${W}'s king to the edge and mate it. Mate takes at most 16 moves.`],
      [
        `Use the rook to fence ${W}'s king into a box (a block of ranks and files it cannot cross), then shrink the box one line at a time.`,
        `Bring ${S}'s king up. It protects the rook and takes squares away, until ${W}'s king is pressed against the edge.`,
        `Aim for opposition: the two kings face each other with one square between them. Then a rook check along the edge drives the king one step further.`,
        `Mate: with the kings in opposition and ${W}'s king on the edge, a rook check along that edge is mate.`,
      ],
      step,
    );
  }

  // --- K+2B v K.
  if (noPawns && sKey === "BB" && wKey === "") {
    const [b1, b2] = of(strong).filter((p) => p.t === "b");
    if (lightSquare(b1) !== lightSquare(b2)) {
      return read(
        "Two bishops vs bare king",
        strong,
        [`Two bishops side by side cover a wall of adjacent diagonals the king cannot cross. With ${S}'s king helping, mate is forced in any corner.`],
        [
          `Place the bishops next to each other in the centre to form a barrier.`,
          `Bring ${S}'s king up, and step the bishops forward together so the barrier shrinks towards a corner.`,
          `With ${W}'s king in the corner, mate with one bishop while the other covers the escape square. Mind stalemate.`,
        ],
        inCorner(wK) ? 2 : onEdge(wK) ? 1 : 0,
      );
    }
  }

  // --- K+B+N v K.
  if (noPawns && sKey === "BN" && wKey === "") {
    const b = of(strong).find((p) => p.t === "b")!;
    const corners = lightSquare(b) ? "a8 or h1 (light)" : "a1 or h8 (dark)";
    return read(
      "Bishop and knight vs bare king",
      strong,
      [`Mate is forced, but only in a corner of the bishop's colour: ${corners}. It can take up to 33 moves, so the 50-move rule is a real danger.`],
      [
        `Drive ${W}'s king to the edge with ${S}'s king and the pieces working together.`,
        `If it runs to the wrong-coloured corner, walk it along the edge to a corner the bishop covers with the "W manoeuvre": the knight hops in a W shape while the bishop seals the edge.`,
        `In the right corner, mate with the bishop (or knight) while ${S}'s king and the other piece cover the escape squares.`,
      ],
      inCorner(wK) ? 2 : onEdge(wK) ? 1 : 0,
    );
  }

  // --- K+P v K: key squares, opposition and the rule of the square.
  if (sKey === "" && wKey === "" && sPawns.length === 1 && wPawns.length === 0) {
    const p = sPawns[0];
    const dir = strong === "w" ? 1 : -1;
    const queen = { f: p.f, r: strong === "w" ? 7 : 0 };
    const steps = Math.min(5, strong === "w" ? 7 - p.r : p.r); // from the 2nd rank a double step saves one
    const kingSteps = dist(wK, queen) - (toMove === weak ? 1 : 0);
    const caught = kingSteps <= steps;
    const rookPawn = p.f === 0 || p.f === 7;
    const ahead = { f: p.f, r: p.r + 2 * dir };
    const keySquares = [-1, 0, 1].map((d) => ({ f: p.f + d, r: ahead.r })).filter((s) => s.f >= 0 && s.f < 8 && s.r >= 0 && s.r < 8);
    return read(
      "King and pawn vs king",
      winning === strong ? strong : winning === null && !caught ? strong : winning ? winning : "draw",
      [
        caught
          ? `Rule of the square: ${W}'s king is inside the pawn's square (it reaches ${sqName(queen)} in time), so the pawn cannot just run. It comes down to the kings.`
          : `Rule of the square: ${W}'s king is outside the pawn's square and cannot catch it. The pawn simply runs and queens.`,
        rookPawn
          ? `It is a rook pawn: if ${W}'s king reaches the corner in front of it, the game is a draw whatever ${S} does.`
          : `With ${S}'s king on a key square (${keySquares.map(sqName).join(", ")}: two squares in front of the pawn), the pawn queens by force.`,
      ],
      rookPawn
        ? [`Keep ${W}'s king out of the corner; if it gets there, it is a draw.`, `Escort the pawn with the king beside it, not behind it.`]
        : [
            `King first, pawn second: walk ${S}'s king in front of the pawn, onto a key square.`,
            `Use the opposition: put the kings face to face with one square between them, with ${W} to move, so ${W}'s king must give way.`,
            `Push the pawn only once the king clears its path. A pawn pushed too early can be blockaded for a draw.`,
          ],
    );
  }

  // --- Rook and pawn v rook: Lucena (win) or Philidor (defence).
  if (sKey === "R" && wKey === "R" && sPawns.length === 1 && wPawns.length === 0) {
    const p = sPawns[0];
    const rel = strong === "w" ? p.r : 7 - p.r; // 6 = on the 7th
    const kingInFront = Math.abs(sK.f - p.f) <= 1 && (strong === "w" ? sK.r > p.r : sK.r < p.r);
    if (rel >= 6 && kingInFront && winning === strong) {
      return read(
        "Rook and pawn vs rook (Lucena)",
        strong,
        [`The pawn is on the 7th with ${S}'s king in front of it: the Lucena position, the classic win in rook endings.`],
        [
          `Cut ${W}'s king off by at least one file with the rook.`,
          `Bring the rook to the 4th rank (counting from ${S}'s side, it is the 5th from ${W}'s) to prepare a shield.`,
          `Step the king out from in front of the pawn. When the checks come, block them with the rook: "building a bridge".`,
          `Once the checks run out, the pawn queens.`,
        ],
      );
    }
    return read(
      "Rook and pawn vs rook",
      winning ?? "draw",
      winning
        ? [`${S}'s king and rook are active enough to escort the pawn.`]
        : [`With ${W}'s king in front of the pawn this is a book draw: the Philidor defence.`],
      winning
        ? [`Cut ${W}'s king off from the pawn with the rook.`, `Walk the king up next to the pawn and aim for the Lucena position: pawn on the 7th, king in front, rook ready to build a bridge.`]
        : [
            `${W}'s rook holds the 6th rank (3rd from ${W}'s side) so ${S}'s king cannot come forward.`,
            `As soon as the pawn steps onto that rank, the rook drops to the back rank and checks the king from behind, which has no shelter.`,
          ],
    );
  }

  // --- Wrong-coloured bishop with a rook pawn.
  if (sKey === "B" && wKey === "" && sPawns.length >= 1 && sPawns.every((p) => p.f === sPawns[0].f) && (sPawns[0].f === 0 || sPawns[0].f === 7)) {
    const b = of(strong).find((p) => p.t === "b")!;
    const corner = { f: sPawns[0].f, r: strong === "w" ? 7 : 0 };
    if (lightSquare(b) !== lightSquare(corner) && dist(wK, corner) <= 1) {
      return read(
        "Wrong-coloured bishop",
        "draw",
        [`The bishop cannot cover ${sqName(corner)}, the queening square, and ${W}'s king sits in that corner. No amount of extra material breaks it: a famous draw.`],
        [`${W} shuffles the king in the corner; ${S} can never force it out without giving stalemate.`],
      );
    }
  }

  // --- General endings: the accepted rules for converting.
  const types = new Set(pieces.filter((p) => p.t !== "k" && p.t !== "p").map((p) => p.t));
  const kind = types.size === 0
    ? "Pawn endgame"
    : [...types].every((t) => t === "r") ? "Rook endgame"
      : [...types].every((t) => t === "q") ? "Queen endgame"
        : [...types].every((t) => t === "b" || t === "n") ? "Minor-piece endgame"
          : "Endgame";
  const lead = passers.filter((p) => p.side === (winning ?? edgeSide)).sort((a, b) => a.toGo - b.toGo)[0];
  if (!winning) {
    return read(
      kind,
      null,
      [edge ? `${edgeSentence(edge)}, but not yet enough to call it won.` : "Material is level."],
      generalRules(kind).slice(0, 2),
    );
  }
  const why: string[] = [];
  if (edge && edge.side === winning) why.push(`${edgeSentence(edge)}.`);
  if (lead) why.push(`${S} has a passed pawn on ${lead.sq}, ${lead.toGo} square${lead.toGo === 1 ? "" : "s"} from queening${lead.protected ? ", protected by another pawn" : ""}.`);
  const kc = (k: Sq) => Math.max(Math.abs(k.f * 2 - 7), Math.abs(k.r * 2 - 7)); // 1 = centre, 7 = edge
  if (kc(sK) + 2 <= kc(wK)) why.push(`${S}'s king is more active: closer to the centre and the action.`);
  if (!why.length) why.push(`The engine rates it a win for ${S}: the pieces are better placed.`);
  return read(`${kind}: winning for ${S}`, winning, why, generalRules(kind, S, W, lead?.sq));
}

/** The textbook rules for converting each kind of ending. */
function generalRules(kind: string, S = "the stronger side", W = "the defender", passer?: string): string[] {
  const pawn = passer ? `the ${passer} pawn` : "a passed pawn";
  switch (kind) {
    case "Pawn endgame":
      return [
        `Bring ${S}'s king to the centre first: in pawn endings the king is an attacking piece.`,
        `Turn the extra pawn into a passed pawn; an outside one (far from the kings) pulls ${W}'s king away.`,
        `While ${W}'s king chases it, ${S}'s king eats the pawns left behind.`,
        `Use the opposition to win key squares in front of the pawns.`,
      ];
    case "Rook endgame":
      return [
        `Rooks belong behind passed pawns: put the rook behind ${pawn}, where it gets stronger as the pawn advances.`,
        `Cut ${W}'s king off from ${pawn} along a rank or file.`,
        `Activate ${S}'s king: in rook endings an active king is often worth a pawn.`,
        `Trade rooks when the pawn ending that follows is won; keep them on if not.`,
      ];
    case "Queen endgame":
      return [
        `Centralise the queen and keep the king sheltered: the defender's main hope is a perpetual check.`,
        `Push ${pawn} with the queen supporting it from behind or the side.`,
        `Offer a queen trade whenever the pawn ending is won.`,
      ];
    case "Minor-piece endgame":
      return [
        `Activate ${S}'s king: with few pieces left, it is a strong piece.`,
        `Create a passed pawn and push it; ${W}'s minor piece will have to give itself up for it.`,
        `Bishops love pawns on both wings; knights love blocked positions. Play to the piece's strength.`,
        `Keep pawns off the bishop's colour so it is free to attack.`,
      ];
    default:
      return [
        `Trade pieces, not pawns: each trade makes ${S}'s material edge count for more.`,
        `Create a passed pawn and escort it with the king and pieces.`,
        `Bring ${S}'s king forward once the queens are off.`,
      ];
  }
}

/** Short tag for a passer: "d5 passed". */
export const passerTag = (p: Passer) => `${p.sq} passed`;
export const passerKey = (p: Passer) => `${p.side}-${p.sq[0]}`; // per file: it keeps its key as it advances
