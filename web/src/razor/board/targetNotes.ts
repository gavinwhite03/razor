import { squareName } from "./fen";
import type { Route, Side, Target, TargetKind } from "./targets";
import type { Opening } from "../types/gameAnalysis";

/**
 * Words for the Targets overlay. Two layers:
 *
 *   describeTarget  one or two sentences per weakness, built only from what targets.ts found in
 *                   the position (which pawns hold it back, which pieces can get there and how),
 *                   so every claim can be checked on the board.
 *   openingNote     a paragraph of opening knowledge for well-known structures (the Sicilian's
 *                   d6/d5, the IQP, f7 in the open games...). A note only shows when both the
 *                   opening's ECO range AND the weakness match, so it never describes a plan that
 *                   the position on the board does not have.
 */

const NAME: Record<Side, string> = { w: "White", b: "Black" };
const other = (s: Side): Side => (s === "w" ? "b" : "w");

/** "Bc4" stays as is; a pawn square ("e6") reads as "the e6 pawn". */
const piece = (n: string) => (/^[a-h]/.test(n) ? `the ${n} pawn` : n);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The square one step in front of a pawn from its owner's point of view (null past the edge). */
function inFront(sq: string, owner: Side): string | null {
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]) - 1 + (owner === "w" ? 1 : -1);
  return rank >= 0 && rank < 8 ? squareName(file, rank) : null;
}

/** "c- or e-file" for a d-pawn, "b-file" for an a-pawn. */
function neighbourFiles(sq: string): string {
  const f = sq.charCodeAt(0) - 97;
  const names = [f - 1, f + 1].filter((x) => x >= 0 && x < 8).map((x) => String.fromCharCode(97 + x));
  return names.length === 1 ? `${names[0]}-file` : `${names[0]}- or ${names[1]}-file`;
}

/** How the enemy's pieces get to a weak square: a direct knight jump first, then a two-move
 *  knight route in notation ("Nf6-g4-e3"), then a bishop. At most two, to stay readable. */
function routeText(routes: Route[], sq: string): string {
  if (routes.length === 0) return " A knight would be ideal there.";
  const ranked = [...routes].sort((a, b) => Number(!!a.via) - Number(!!b.via));
  return ranked
    .slice(0, 2)
    .map((r) =>
      r.via ? ` ${r.piece} can get there in two moves (${r.piece}–${r.via}–${sq}).` : ` ${r.piece} can ${r.piece[0] === "N" ? "jump" : "go"} there now.`,
    )
    .join("");
}

export function describeTarget(t: Target): string {
  const own = NAME[t.owner];
  const opp = NAME[other(t.owner)];
  const file = t.sq[0];
  switch (t.kind) {
    case "kingPawn":
      return (
        `The ${t.sq} pawn is weak: only the king defends it, and ${list(t.attackers.map(piece))} ` +
        `${t.attackers.length > 1 ? "are" : "is"} already aiming at it. ${opp} could be looking to pile more pieces onto ${t.sq} before ${own} castles.`
      );
    case "backward": {
      const stop = inFront(t.sq, t.owner)!;
      return (
        `The ${t.sq} pawn is backward: ${own}'s neighbouring pawns have advanced past it, so no pawn can defend it, ` +
        `and ${list(t.pawnGuards.map(piece))} stops it moving to ${stop}. ` +
        (t.halfOpen
          ? `${opp} can line up rooks and queen on it along the half-open ${file}-file, with ${stop} as a natural square for a ${opp} piece.`
          : `It ties ${own}'s pieces to its defence, and ${stop} in front of it is a natural square for a ${opp} piece.`)
      );
    }
    case "isolated": {
      const front = inFront(t.sq, t.owner);
      return (
        `The ${t.sq} pawn is isolated: ${own} has no pawns on the ${neighbourFiles(t.sq)} to defend it, so pieces must. ` +
        (front ? `${opp} wants to blockade it on ${front}, ideally with a knight, and press it along the half-open ${file}-file.` : `${opp} can press it along the half-open ${file}-file.`)
      );
    }
    case "outpost":
      return `${t.sq} is an outpost for ${opp}: no ${own} pawn can ever challenge it, and ${list(t.pawnGuards.map(piece))} supports a piece there.` + routeText(t.routes, t.sq);
    case "hole":
      return `${t.sq} is a hole in ${own}'s camp: no ${own} pawn can cover it any more, so a ${opp} piece landing there can only be removed by a piece.` + routeText(t.routes, t.sq);
  }
}

/** Short tag for a weakness, in notation: "d6 backward", "d5 outpost", "f7 weak". */
export function targetTag(t: Target): string {
  const word: Record<TargetKind, string> = { kingPawn: "weak", backward: "backward", isolated: "isolated", outpost: "outpost", hole: "hole" };
  return `${t.sq} ${word[t.kind]}`;
}

interface OpeningRule {
  eco: [string, string][]; // inclusive ECO ranges; [] = any opening
  owner: Side;
  kinds: TargetKind[];
  squares: string[];
  text: string;
}

// Checked in order; the first rule matching a shown weakness wins. Specific openings first,
// structure-wide notes (any ECO) last.
const RULES: OpeningRule[] = [
  {
    eco: [["B20", "B99"]],
    owner: "b",
    kinds: ["backward", "outpost", "hole"],
    squares: ["d6", "d5"],
    text:
      "This is the price of ...e5 in the Sicilian (Najdorf, Sveshnikov, Boleslavsky): Black gains space and time against the d4 knight, " +
      "but d6 is left backward and d5 becomes a permanent hole. White's plan is to plant a knight on d5 and trade off the pieces that guard it, " +
      "often with Bg5xf6, while Black needs active play such as ...b5 or the freeing ...d5 break.",
  },
  {
    eco: [["A60", "A79"]],
    owner: "b",
    kinds: ["backward"],
    squares: ["d6"],
    text:
      "d6 is the Modern Benoni's long-term weakness: Black accepts it in return for a queenside majority and active pieces. " +
      "White's knights head for c4 and b5 to hit it, and the e4–e5 break aims to open the centre through it.",
  },
  {
    eco: [["B06", "B09"], ["E60", "E99"], ["A42", "A42"]],
    owner: "b",
    kinds: ["hole", "outpost"],
    squares: ["f6"],
    text:
      "With ...g6 and ...d6 (the Pirc, Modern and King's Indian), Black leaves the dark squares in front of the king to the g7 bishop. " +
      "White's Be3, Qd2 and Bh6 plan (the Pirc's 150 Attack, the King's Indian Sämisch) aims to trade that bishop off, " +
      "after which f6 and h6 become real holes for White's pieces.",
  },
  {
    eco: [["C00", "C19"]],
    owner: "b",
    kinds: ["backward"],
    squares: ["e6"],
    text:
      "...f6 to undermine e5 is a standard French plan, but once the f-pawn has gone, e6 can be left backward on the half-open e-file, " +
      "with e5 in front of it as a home for White's pieces.",
  },
  {
    eco: [["A80", "A99"]],
    owner: "b",
    kinds: ["hole", "outpost"],
    squares: ["e5"],
    text:
      "...f5 gives up control of e5 for good, most of all in the Stonewall (...d5, ...e6, ...f5). " +
      "White's classic plan is a knight on e5, backed up by f4 or d4.",
  },
  {
    eco: [["C20", "C99"]],
    owner: "b",
    kinds: ["kingPawn"],
    squares: ["f7"],
    text:
      "In 1.e4 e5 openings f7 is Black's soft spot until castling: a bishop on c4 and a knight on g5 can gang up on it, " +
      "as in the Two Knights' Fried Liver attack. Black usually castles quickly or blunts the bishop with ...d5.",
  },
  {
    eco: [["C20", "C99"]],
    owner: "w",
    kinds: ["kingPawn"],
    squares: ["f2"],
    text:
      "f2 is White's matching weak point in the open games: a bishop on c5 and a knight on g4 aim at it, " +
      "as in the Traxler counter-attack (4.Ng5 Bc5), so White also wants to castle early.",
  },
  {
    eco: [],
    owner: "w",
    kinds: ["isolated"],
    squares: ["d4"],
    text:
      "An isolated queen's pawn (IQP), typical of the Tarrasch, Panov–Botvinnik, Queen's Gambit Accepted and many Nimzo-Indian lines. " +
      "White gets open lines, outposts on e5 and c5 and kingside attacking chances; Black wants to blockade d5, ideally with a knight, " +
      "trade pieces, and win the pawn in the endgame.",
  },
  {
    eco: [],
    owner: "b",
    kinds: ["isolated"],
    squares: ["d5"],
    text:
      "An isolated queen's pawn (IQP) for Black, as in the Tarrasch Defence. Black gets open lines and outposts on e4 and c4; " +
      "White wants to blockade d4, ideally with a knight, trade pieces, and win the pawn in the endgame.",
  },
  {
    eco: [],
    owner: "b",
    kinds: ["kingPawn"],
    squares: ["f7"],
    text: "Until Black castles, f7 is defended only by the king: the most common target in the opening, and the idea behind early Bc4, Ng5 and Qh5 or Qf3.",
  },
  {
    eco: [],
    owner: "w",
    kinds: ["kingPawn"],
    squares: ["f2"],
    text: "Until White castles, f2 is defended only by the king: Black's early ...Bc5, ...Ng4 and ...Qh4 or ...Qf6 all aim at it.",
  },
];

const ecoIn = (eco: string, ranges: [string, string][]) => ranges.length === 0 || ranges.some(([a, b]) => eco >= a && eco <= b);

/** The opening paragraph for the first shown weakness a rule fits, or null. */
export function openingNote(targets: Target[], opening: Opening | null): string | null {
  for (const rule of RULES) {
    if (rule.eco.length > 0 && (!opening || !ecoIn(opening.eco, rule.eco))) continue;
    if (targets.some((t) => t.owner === rule.owner && rule.kinds.includes(t.kind) && rule.squares.includes(t.sq))) return rule.text;
  }
  return null;
}
