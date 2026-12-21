/**
 * Opening guide: what kind of game an opening leads to, how it is regarded at master level, and
 * the classic middlegame plans for each side. Hand-written general knowledge, deliberately
 * conservative: plans every textbook agrees on, not engine lines.
 *
 * Matching (guideFor): each entry lists keys that are Lichess opening names or parts of them
 * ("Sicilian Defense", "Sicilian Defense: Najdorf Variation", "London System"). A key matches if
 * the game's opening name contains it; the longest matching key wins, so the Najdorf entry beats
 * the general Sicilian one, and "Semi-Slav Defense" beats "Slav Defense".
 */

/**
 * A move pattern that shows an idea being played. Checked against each move of the side whose
 * idea it is (openings/plans.ts):
 *   pawn    a pawn arrives on one of the squares (push or capture)
 *   piece   that piece (N, B, R, Q, K) arrives on one of the squares
 *   san     the move is exactly one of these (check marks ignored)
 *   castle  castling on that side
 *   takes   any capture on one of the squares
 *   tradesDarkBishop  the opponent's dark-squared bishop leaves the board
 */
export type Trigger =
  | { kind: "pawn"; squares: string[] }
  | { kind: "piece"; piece: "N" | "B" | "R" | "Q" | "K"; squares: string[] }
  | { kind: "san"; moves: string[] }
  | { kind: "castle"; side: "long" | "short" }
  | { kind: "takes"; squares: string[] }
  | { kind: "tradesDarkBishop" };

/** One plan for one side. Ideas without triggers are shown but never detected (too general). */
export interface Idea {
  text: string;
  when: Trigger[];
}

const pawn = (...squares: string[]): Trigger => ({ kind: "pawn", squares });
const piece = (p: "N" | "B" | "R" | "Q" | "K", ...squares: string[]): Trigger => ({ kind: "piece", piece: p, squares });
const san = (...moves: string[]): Trigger => ({ kind: "san", moves });
const takesOn = (...squares: string[]): Trigger => ({ kind: "takes", squares });
const long: Trigger = { kind: "castle", side: "long" };
const tradesDarkBishop: Trigger = { kind: "tradesDarkBishop" };
const idea = (text: string, ...when: Trigger[]): Idea => ({ text, when });

/** How the opening is regarded at master level. */
export type OpeningStyle = "Main line" | "Solid" | "Drawish" | "Sharp" | "Gambit" | "Offbeat" | "Dubious";

export interface OpeningGuide {
  keys: string[];
  style: OpeningStyle;
  /** Reputation and character at master level, one or two sentences. */
  reputation: string;
  /** What each side is aiming for in the middlegame, two or three short ideas each. A plain
   *  string is an idea with no move pattern (see Idea). */
  white: (string | Idea)[];
  black: (string | Idea)[];
}

export const GUIDES: OpeningGuide[] = [
  // ---- 1.e4 c5: Sicilian ------------------------------------------------------------------
  {
    keys: ["Sicilian Defense"],
    style: "Main line",
    reputation: "The most popular and most combative answer to 1.e4 at every level. Black gives up central symmetry to fight for a win, and the positions are unbalanced from move two.",
    white: ["Use the lead in development and the open d-file", idea("Attack on the kingside, often castling the other way", long), idea("Hit Black's d6 pawn and d5 square", piece("N", "d5"))],
    black: ["Counterattack down the half-open c-file", idea("Push ...b5 for queenside play", pawn("b5")), idea("Free the game with a well-timed ...d5", pawn("d5"))],
  },
  {
    keys: ["Sicilian Defense: Najdorf Variation"],
    style: "Sharp",
    reputation: "The most deeply analysed opening in chess and the choice of Fischer and Kasparov. Elite players still use it as Black's main try for a win against 1.e4.",
    white: [idea("English Attack (Be3, f3, Qd2, g4) with long castling and a pawn storm", pawn("g4")), idea("Plant a piece on d5 after ...e5", piece("N", "d5"), piece("B", "d5")), idea("Sacrifice on e6 or b5 to open Black's king", san("Nxe6", "Bxe6", "Nxb5", "Bxb5"))],
    black: [idea("...b5-b4 queenside expansion to hit the e4 knight", pawn("b4")), idea("Pressure on c3 and e4, often with ...Rxc3 exchange sacrifices", san("Rxc3")), idea("...e5 for space, then ...d5 when possible", pawn("d5"))],
  },
  {
    keys: ["Sicilian Defense: Dragon Variation"],
    style: "Sharp",
    reputation: "One of the sharpest lines in chess. Against the Yugoslav Attack it becomes a race of opposite-side attacks; at the top it is considered theoretically risky for Black, but a dangerous practical weapon.",
    white: [idea("Yugoslav Attack: Be3, f3, Qd2, O-O-O", long), idea("h4-h5 and Bh6 to trade the g7 bishop and open the h-file", pawn("h5"), piece("B", "h6")), "Mate down the h-file before Black breaks through"],
    black: ["The long diagonal for the g7 bishop", idea("Pressure on c3 down the c-file, with ...Rxc3 sacrifices", san("Rxc3")), idea("...b5 and ...Qa5 to attack White's castled king", pawn("b5"), piece("Q", "a5"))],
  },
  {
    keys: ["Sicilian Defense: Accelerated Dragon"],
    style: "Solid",
    reputation: "A sound Dragon cousin that avoids the Yugoslav Attack. If White sets up the Maróczy bind (c4 and e4) the game becomes slow and positional.",
    white: [idea("Maróczy bind with c4 and e4 to squeeze Black", pawn("c4")), "Restrict the ...b5 and ...d5 breaks", "Slowly use the extra space"],
    black: ["Trade pieces to ease the cramp", idea("Fight for d4 with ...Nxd4 and the g7 bishop", san("Nxd4")), idea("Break with ...b5 or ...f5 at the right moment", pawn("b5", "f5"))],
  },
  {
    keys: ["Sicilian Defense: Lasker-Pelikan Variation", "Sveshnikov"],
    style: "Sharp",
    reputation: "Carlsen and Kramnik's weapon. Black accepts a backward d6 pawn and a hole on d5 for fast, active piece play, and it has a strong theoretical reputation.",
    white: [idea("Plant a knight on d5 and trade off its defenders", piece("N", "d5")), idea("Use the c4 square and the a4 break against ...b5", pawn("a4")), "Exploit the d6 pawn in the endgame"],
    black: [idea("...f5 to hit e4 and open the f-file", pawn("f5")), "The bishop pair and kingside activity", "Make the d5 knight irrelevant through dynamic play"],
  },
  {
    keys: ["Sicilian Defense: Scheveningen Variation"],
    style: "Main line",
    reputation: "Black's 'small centre' (pawns on d6 and e6) is solid but cramped. Kasparov used it for years; the Keres Attack (g4) is White's most aggressive reply.",
    white: [idea("Keres Attack: g4-g5 to drive the f6 knight away", pawn("g4", "g5")), idea("f4 and e5 break, or a kingside pawn storm", pawn("e5")), "Restrict ...d5 and ...b5"],
    black: [idea("...d5 or ...e5 central breaks", pawn("d5", "e5")), idea("Queenside play with ...b5 and ...Rc8", pawn("b5")), "Keep the position compact and counterpunch"],
  },
  {
    keys: ["Sicilian Defense: Taimanov Variation", "Sicilian Defense: Kan Variation"],
    style: "Main line",
    reputation: "Flexible Sicilians in which Black delays ...d6 and keeps options open. They are respected at the top for being hard to prepare against.",
    white: [idea("Use the space advantage with c4 (Maróczy) or a quick Bd3 and O-O", pawn("c4")), "Clamp the ...b5 and ...d5 breaks", idea("Kingside attack with f4", pawn("f4"))],
    black: [idea("...b5, ...Bb7 and pressure on e4", pawn("b5")), idea("...d5 in one go when possible", pawn("d5")), "A hedgehog set-up (...a6, ...b6, ...d6, ...e6)"],
  },
  {
    keys: ["Sicilian Defense: Alapin Variation"],
    style: "Solid",
    reputation: "The main anti-Sicilian for players who want a central pawn duo (c3 and d4) without the theory of the Open Sicilian. It is safe, and often leads to isolated-queen's-pawn positions.",
    white: ["Build the d4/e4 centre, or play an isolated queen's pawn after cxd4", "Kingside attack behind the IQP", "Simple, active development"],
    black: ["Blockade d4 and pressure the isolated pawn", idea("...d5 or ...Nf6 to hit e4 straight away", pawn("d5")), "Head for a good endgame"],
  },
  {
    keys: ["Sicilian Defense: Nyezhmetdinov-Rossolimo Attack", "Sicilian Defense: Moscow Variation"],
    style: "Main line",
    reputation: "The anti-Sicilian of choice at elite level: Bb5 develops fast and often gives Black doubled c-pawns, leading to a positional game rather than a race.",
    white: [idea("Bxc6 to inflict doubled c-pawns", san("Bxc6")), "A slow d3, h3, Nc3 set-up and outplay", "Use the e5 square and play on the light squares"],
    black: ["The bishop pair if White takes on c6", idea("Expand on the queenside with ...b5", pawn("b5")), "Keep the c5 and e5 pawns solid"],
  },
  {
    keys: ["Sicilian Defense: Closed"],
    style: "Main line",
    reputation: "Spassky's favourite. White avoids d4, keeps the centre closed and plays for a slow kingside attack; positional and less theoretical.",
    white: [idea("Kingside space with f4-f5", pawn("f5")), "The fianchettoed g2 bishop and a kingside pawn storm", "A slow build-up behind a closed centre"],
    black: [idea("Queenside expansion with ...b5-b4", pawn("b4")), "...Rb8 and a pawn storm against the queenside", "...d5 or ...e5 to fix the centre"],
  },
  {
    keys: ["Sicilian Defense: Smith-Morra Gambit"],
    style: "Gambit",
    reputation: "A club favourite that is rare at master level. White gives a pawn for fast development and open lines; with accurate defence Black is thought to keep an edge.",
    white: ["Rooks to c1 and d1 on the open files", idea("Nd5 and e5 tactics against the e7 and f7 squares", piece("N", "d5"), pawn("e5")), "Attack before Black finishes development"],
    black: ["Return the pawn at the right moment to neutralise the attack", "Finish development (...a6, ...Nge7, ...b5)", "Trade queens and win the endgame pawn up"],
  },
  {
    keys: ["Sicilian Defense: McDonnell Attack", "Sicilian Defense: Grand Prix Attack"],
    style: "Offbeat",
    reputation: "An aggressive anti-Sicilian built on f4. It is popular at club level and occasional at master level, where Black is considered to equalise comfortably.",
    white: [idea("f4-f5 and a direct kingside attack", pawn("f5")), "Qe1-h4 lifts, mating ideas", "Avoid the Open Sicilian's theory"],
    black: [idea("...d5 or ...e6/...d5 to strike in the centre", pawn("d5")), "Counterplay on the queenside", "Exploit the weakened e3 and g1-a7 diagonal"],
  },
  {
    keys: ["Sicilian Defense: Bowdler Attack"],
    style: "Offbeat",
    reputation: "2.Bc4 aims at f7 but walks into ...e6 and ...d5. It is not considered a serious try at master level.",
    white: ["Quick development and a Fried Liver-style attack on f7"],
    black: [idea("...e6 and ...d5 to gain time on the c4 bishop", pawn("d5")), "A comfortable Sicilian with an extra tempo"],
  },

  // ---- 1.e4 e6 / c6 / others ----------------------------------------------------------------
  {
    keys: ["French Defense"],
    style: "Main line",
    reputation: "Solid and counterattacking. Black accepts a cramped position and a 'bad' light-squared bishop for a resilient pawn chain and pressure on White's centre.",
    white: [idea("Space with e5 and a kingside attack", pawn("e5")), "Keep the d4 base of the pawn chain", "Use the f-file and the b1-h7 diagonal against Black's king"],
    black: [idea("Undermine d4 with ...c5, ...Nc6 and ...Qb6", pawn("c5"), piece("Q", "b6")), idea("Undermine e5 with ...f6", pawn("f6")), idea("Activate the c8 bishop via ...b6 and ...Ba6, or ...Bd7-b5", piece("B", "a6", "b5"))],
  },
  {
    keys: ["French Defense: Winawer Variation"],
    style: "Sharp",
    reputation: "The French's most uncompromising line. Black pins with ...Bb4 and gives up the dark-squared bishop to wreck White's queenside pawns, leaving White with the bishop pair and dark-square attack.",
    white: [idea("Qg4 hitting g7, and a dark-square attack", piece("Q", "g4")), "Use the bishop pair once the position opens", "a4 and Ba3 against Black's king if it goes queenside"],
    black: ["Attack White's doubled c-pawns", idea("...c5, ...Qc7 and ...Qa5 pressure", piece("Q", "c7", "a5")), "Close the position for the knights"],
  },
  {
    keys: ["French Defense: Advance Variation"],
    style: "Main line",
    reputation: "White grabs space with e5 at once. It is a battle over d4: Black lines up ...c5, ...Nc6, ...Qb6 and ...Nge7-f5 against it.",
    white: ["Hold d4 at all costs (c3, Nf3, Be2 or Bd3)", idea("Kingside space and a later f4-f5 attack", pawn("f5")), "Trade off Black's good bishop"],
    black: ["Maximum pressure on d4", idea("...f6 to break the chain", pawn("f6")), "Queenside play with ...Bd7 and ...Rc8"],
  },
  {
    keys: ["French Defense: Tarrasch Variation"],
    style: "Solid",
    reputation: "3.Nd2 avoids the Winawer pin and often leads to isolated-queen's-pawn positions after ...c5. It is solid for both sides and well respected at master level.",
    white: ["Press against Black's isolated pawn (after ...exd5)", "Use the e5 square and a solid kingside", "Small structural edges in a long game"],
    black: ["Active pieces around the isolated pawn", idea("Rapid ...c5 and ...Nc6", pawn("c5")), idea("Break with ...f6 in closed lines", pawn("f6"))],
  },
  {
    keys: ["French Defense: Exchange Variation"],
    style: "Drawish",
    reputation: "Symmetrical pawns and open lines. A reputation as one of the drawish ways to meet the French; whoever plays better in a quiet position wins.",
    white: ["Develop quickly and take the e-file", "Look for an edge from the extra tempo"],
    black: ["Mirror White's development and equalise", idea("Castle long and play for a win in sharper sub-lines", long)],
  },
  {
    keys: ["French Defense: Rubinstein Variation"],
    style: "Solid",
    reputation: "Black gives up the centre with ...dxe4 for a very solid but slightly passive position. A reliable drawing weapon at master level.",
    white: ["Space and a slight lead in development", idea("Kingside attack with long castling", long), "Restrict Black's ...c5 break"],
    black: [idea("Trade pieces and free the game with ...c5", pawn("c5")), idea("Develop the c8 bishop via ...b6 and ...Bb7", piece("B", "b7")), "Solid structure for a long game"],
  },
  {
    keys: ["Caro-Kann Defense"],
    style: "Solid",
    reputation: "One of Black's soundest replies to 1.e4. Unlike in the French, the light-squared bishop gets out before ...e6, and Black aims for a healthy structure and a long game.",
    white: ["Use extra space and a lead in development", idea("Kingside attack, often with long castling", long), "Restrict Black's ...c5 freeing break"],
    black: ["Develop the c8 bishop outside the pawn chain", idea("Break with ...c5 or ...e5", pawn("c5", "e5")), "Accept slightly less space for a sound structure"],
  },
  {
    keys: ["Caro-Kann Defense: Advance Variation"],
    style: "Main line",
    reputation: "White clamps with e5 and space. It is a sharp, popular test of the Caro-Kann at master level.",
    white: [idea("g4 and h4 to harass the f5 bishop", pawn("g4", "h4")), "Kingside space and a later f4-f5", "Hold d4 against ...c5"],
    black: [idea("...Bf5 then ...e6 and ...c5 against d4", pawn("c5")), idea("Pressure with ...Qb6 and ...Nc6", piece("Q", "b6")), "Use the f5 square for a knight"],
  },
  {
    keys: ["Caro-Kann Defense: Panov Attack"],
    style: "Main line",
    reputation: "White plays c4 and takes on an isolated queen's pawn. The game is open and active, close to Queen's Gambit isolated-pawn positions.",
    white: ["Active pieces and kingside attack behind the isolated pawn", idea("d5 break to open the position", pawn("d5")), "Use the e5 and c5 outposts"],
    black: [idea("Blockade d5 with a knight", piece("N", "d5")), "Trade pieces and target the isolated pawn", "Aim for an endgame with the better structure"],
  },
  {
    keys: ["Caro-Kann Defense: Exchange Variation"],
    style: "Solid",
    reputation: "The Carlsbad pawn structure with colours reversed. White's Bd3 often points at the kingside; quiet and positional.",
    white: [idea("Kingside play with Bd3, Qc2 and Nf3-e5", piece("N", "e5")), "The e5 outpost"],
    black: [idea("Minority attack: ...b5-b4 against White's queenside", pawn("b4")), idea("Trade the light-squared bishops with ...Bg4 or ...Bf5", piece("B", "g4", "f5"))],
  },
  {
    keys: ["Caro-Kann Defense: Classical Variation"],
    style: "Solid",
    reputation: "Long considered one of the most solid lines in chess. White chases the f5 bishop with h4-h5, often castles long, and tries to make the extra space count.",
    white: [idea("h4-h5 to gain space and fix Black's kingside", pawn("h5")), idea("Long castling and a central d5 or kingside break", long), "Use the e5 square"],
    black: ["Trade the light-squared bishops", idea("...c5 and ...Qc7 with a solid queenside castle", pawn("c5")), "Head for an equal endgame"],
  },
  {
    keys: ["Pirc Defense"],
    style: "Offbeat",
    reputation: "A respectable but second-tier defence at elite level. Black lets White build a big centre so as to counterattack it later, choosing an unbalanced fight over safety.",
    white: [idea("Austrian Attack (f4) or 150 Attack (Be3, Qd2, Bh6)", pawn("f4"), piece("B", "h6")), idea("Trade the g7 bishop and attack the king", tradesDarkBishop), idea("Use the extra space and the e5 push", pawn("e5"))],
    black: [idea("Strike at the centre with ...e5 or ...c5", pawn("e5", "c5")), idea("Queenside counterplay with ...c6 and ...b5", pawn("b5")), "Use the g7 bishop's long diagonal"],
  },
  {
    keys: ["Modern Defense"],
    style: "Offbeat",
    reputation: "Hypermodern and flexible: Black delays ...Nf6 and keeps every option. It is an occasional surprise weapon at master level that gives White a free hand in the centre.",
    white: [idea("Big centre with c4 and e4, or the 150 Attack", pawn("c4")), idea("Trade the g7 bishop and attack", tradesDarkBishop), "Restrict ...c5 and ...e5"],
    black: [idea("Hit the centre late with ...c5, ...e5 or ...d5", pawn("c5", "e5", "d5")), idea("Queenside expansion with ...a6 and ...b5", pawn("b5")), "Keep the position flexible and avoid theory"],
  },
  {
    keys: ["Alekhine Defense"],
    style: "Offbeat",
    reputation: "Provocative: Black lures White's pawns forward to attack them later. It is rare at the top but sound; the Four Pawns Attack is White's most ambitious reply.",
    white: [idea("Grab space with e5, d4 and c4", pawn("c4")), "Keep the overextended centre defended", "Kingside play using the space"],
    black: [idea("Undermine e5 with ...d6 and ...dxe5 or ...f6", pawn("f6"), san("dxe5")), "Pressure d4 with ...Nc6 and ...Bg4", "Show that White's centre is a target"],
  },
  {
    keys: ["Scandinavian Defense"],
    style: "Offbeat",
    reputation: "Offbeat but sound: Black trades the centre pawn at once and accepts losing time with the queen. Carlsen and Anand have used it as a practical surprise.",
    white: ["Gain time on the queen with Nc3 and develop fast", "Central space and a slight lead in development"],
    black: [idea("Solid Caro-Kann-like structure (...c6, ...Bf5, ...e6)", piece("B", "f5")), "Develop smoothly and equalise"],
  },
  {
    keys: ["Nimzowitsch Defense"],
    style: "Offbeat",
    reputation: "1...Nc6 is rare at master level. It invites White to take the centre; playable, but White is thought to keep a comfortable edge.",
    white: ["Big centre with d4 and gain time on the c6 knight"],
    black: [idea("Pressure d4 with ...e5 or ...d5", pawn("e5", "d5")), "Surprise value and unfamiliar positions"],
  },
  {
    keys: ["Owen Defense", "St. George Defense"],
    style: "Dubious",
    reputation: "Rare at master level and considered slightly dubious. Black plays ...b6 or ...a6 and lets White build the ideal centre; famous for Miles beating Karpov with 1...a6 in 1980.",
    white: ["Take the ideal centre with d4 and e4", "Develop fast and use the lead"],
    black: ["Pressure e4 from b7", "Get the opponent out of book early"],
  },

  // ---- 1.e4 e5 --------------------------------------------------------------------------------
  {
    keys: ["Ruy Lopez"],
    style: "Main line",
    reputation: "The classical main line of 1.e4 e5. Known as 'Spanish torture': White keeps a small, lasting initiative and pressure on e5.",
    white: [idea("d4 break and lasting pressure on e5", pawn("d4")), idea("Knight manoeuvre Nbd2-f1-g3 towards f5", piece("N", "g3")), idea("Queenside play with a4 against ...b5", pawn("a4"))],
    black: [idea("Queenside space with ...a6 and ...b5", pawn("b5")), idea("Hold e5 with ...d6, then ...c5 or ...d5 breaks", pawn("c5", "d5")), idea("Kingside counterplay with ...f5 in closed lines", pawn("f5"))],
  },
  {
    keys: ["Ruy Lopez: Berlin Defense"],
    style: "Drawish",
    reputation: "The 'Berlin Wall', Kramnik's weapon against Kasparov in 2000. Black heads for a queenless endgame with the bishop pair; at elite level it is a byword for solidity, and White often sidesteps it with 4.d3.",
    white: ["Use the kingside pawn majority in the endgame", "Exploit Black's uncastled king and doubled c-pawns", idea("Slow d3 set-ups to keep pieces on", pawn("d3"))],
    black: ["The bishop pair and a fortress-like position", "Slowly activate the king and rooks", "Make a draw, or outplay an overpressing opponent"],
  },
  {
    keys: ["Ruy Lopez: Marshall Attack"],
    style: "Gambit",
    reputation: "Black sacrifices a pawn for a lasting attack on White's king. It is so well analysed at elite level that many White players avoid it with 8.a4 or 8.h3.",
    white: ["Survive the attack and keep the extra pawn", "Trade pieces to blunt the initiative"],
    black: [idea("Pile up on the kingside: ...Bd6, ...Qh4, ...Bg4 and ...Rae8", piece("Q", "h4")), "Use the lead in development rather than recover the pawn"],
  },
  {
    keys: ["Ruy Lopez: Exchange Variation"],
    style: "Solid",
    reputation: "White gives up the bishop for a healthier structure. Fischer used it to steer into endgames where White's kingside majority counts and Black's doubled pawns cannot make a passed pawn.",
    white: ["Trade pieces and reach an endgame", "Create a passed pawn with the kingside majority"],
    black: ["Use the bishop pair in an open position", "Avoid simplification and keep the pieces active"],
  },
  {
    keys: ["Ruy Lopez: Closed"],
    style: "Main line",
    reputation: "The heart of the Spanish (Chigorin, Breyer, Zaitsev): long manoeuvring games played at world-championship level for a century.",
    white: [idea("d4 with c3 support, and the Nbd2-f1-g3 route", pawn("d4"), piece("N", "g3")), idea("Kingside attack after a later Nf5", piece("N", "f5")), idea("a4 to open the queenside", pawn("a4"))],
    black: [idea("Queenside expansion with ...c5 and ...c4 or ...b4", pawn("c4", "b4")), idea("Hold e5 and prepare ...d5 or ...f5", pawn("d5", "f5")), idea("Re-route pieces like ...Nb8-d7 (Breyer) for flexibility", piece("N", "b8"))],
  },
  {
    keys: ["Italian Game"],
    style: "Main line",
    reputation: "Revived as one of the most popular elite openings. The modern slow version (c3, d3, often called the Giuoco Pianissimo) is a long manoeuvring battle with few forced lines.",
    white: [idea("Prepare d4 with c3, or play slowly with d3", pawn("d4")), idea("Knight manoeuvre Nbd2-f1-g3", piece("N", "g3")), idea("Queenside space with a4 and b4", pawn("a4", "b4"))],
    black: [idea("...d5 or ...d6 to stake a claim in the centre", pawn("d5")), idea("Keep the c5 bishop active (...a6, ...Ba7)", piece("B", "a7")), idea("Kingside play with ...Ng4, ...Nh5 or ...f5", piece("N", "g4", "h5"), pawn("f5"))],
  },
  {
    keys: ["Italian Game: Two Knights Defense"],
    style: "Sharp",
    reputation: "Black counterattacks e4 instead of defending. After 4.Ng5, 4...d5 5.exd5 Na5 gives a pawn for activity; well respected, and full of traps at club level (the Fried Liver).",
    white: [idea("Win the f7 pawn or keep the extra pawn after Ng5", takesOn("f7")), "Quiet d3 lines with a solid structure"],
    black: ["Pawn sacrifice for development and the bishop pair", idea("Hit the c4 bishop with ...Na5", piece("N", "a5")), "Counter-attack with ...Ng4 or ...Bc5 ideas"],
  },
  {
    keys: ["Italian Game: Evans Gambit"],
    style: "Gambit",
    reputation: "A 19th-century favourite that Kasparov revived in 1995. White gives the b-pawn for a big centre and fast development; rare but respected at master level.",
    white: [idea("c3 and d4 with a big centre and open lines", pawn("d4")), idea("Attack f7 and the uncastled king", takesOn("f7"))],
    black: ["Return material to defuse the attack", "Trade off White's active pieces"],
  },
  {
    keys: ["Scotch Game"],
    style: "Main line",
    reputation: "Kasparov's revival made it a serious weapon. White opens the centre at once; the game is open and dynamic, often with structural imbalances after ...Nxd4 or Nxc6.",
    white: ["Open centre and a quick lead in development", idea("Exploit doubled c-pawns after Nxc6", san("Nxc6")), idea("Kingside space with e5", pawn("e5"))],
    black: ["Fast development and pressure on e4", "The bishop pair and active pieces"],
  },
  {
    keys: ["Petrov's Defense"],
    style: "Solid",
    reputation: "The Petrov is one of the most solid replies to 1.e4. Elite players use it when a draw with Black is a good result; symmetry and early simplification are common.",
    white: ["Keep a small lead in development", idea("Opposite-side castling (Nc3, Be3, Qd2, O-O-O) for a fight", long)],
    black: ["Symmetrical, sound development", "Trade pieces and equalise"],
  },
  {
    keys: ["Four Knights Game"],
    style: "Solid",
    reputation: "Classical, sound and a little symmetrical. A safe choice for both sides at master level, often heading for quiet positions.",
    white: ["Small edges from the extra tempo", idea("Bb5 pressure in the Spanish Four Knights", piece("B", "b5"))],
    black: ["Mirror development and equalise", idea("...Nd4 counterplay in the Rubinstein line", piece("N", "d4"))],
  },
  {
    keys: ["King's Gambit"],
    style: "Gambit",
    reputation: "The romantic opening of the 19th century. White gives the f-pawn to open the f-file; rare at master level and considered slightly dubious, but it guarantees a wild game.",
    white: [idea("Big centre with d4 and the open f-file", pawn("d4")), "Recover f4 and attack f7", "Rapid development and kingside attack"],
    black: [idea("Hold the extra pawn with ...g5", pawn("g5")), idea("Hit back in the centre with ...d5", pawn("d5")), "Exploit White's exposed king"],
  },
  {
    keys: ["Vienna Game"],
    style: "Offbeat",
    reputation: "Sound and flexible: White develops Nc3 first and may play f4 later. Less theory than the Ruy Lopez, and an occasional surprise at master level.",
    white: [idea("f4 with a delayed King's Gambit", pawn("f4")), "Kingside play on the f-file"],
    black: [idea("...d5 to strike in the centre", pawn("d5")), "Quick development and ...Bb4 or ...Bc5"],
  },
  {
    keys: ["Philidor Defense"],
    style: "Solid",
    reputation: "Solid but passive: Black supports e5 with ...d6 and accepts less space. Seen occasionally at master level as a low-theory system.",
    white: ["Use the extra space", "Pressure e5 and the f7 square", idea("Kingside attack with long castling", long)],
    black: ["Hold e5 (the Hanham set-up: ...Nd7, ...c6)", idea("...exd4 and piece play", san("exd4")), idea("Break with ...d5 or ...f5 when ready", pawn("d5", "f5"))],
  },
  {
    keys: ["Bishop's Opening"],
    style: "Offbeat",
    reputation: "Flexible and sound; it often transposes to the Italian or Vienna. A respectable way to avoid the Petrov.",
    white: ["Slow d3 set-ups with pressure on f7", "Transpose to favourable lines"],
    black: [idea("...d5 or ...c6 and ...d5 to claim the centre", pawn("d5")), "Hit the c4 bishop"],
  },
  {
    keys: ["Center Game", "Danish Gambit"],
    style: "Offbeat",
    reputation: "Early central action that brings the queen out early (Centre Game) or gives up pawns for development (Danish). Both are rare at master level and Black is considered fine.",
    white: ["Fast development and attacking chances", idea("Long castling and a kingside pawn storm", long)],
    black: ["Gain time on White's queen or keep the extra material", "Develop quickly and counter in the centre"],
  },
  {
    keys: ["Ponziani Opening"],
    style: "Offbeat",
    reputation: "An old line with 3.c3, rarely seen at master level. Black can hit back with ...d5 or ...Nf6 and equalise.",
    white: [idea("d4 with a pawn centre", pawn("d4"))],
    black: [idea("Counter at once with ...d5 or ...Nf6", pawn("d5")), "Exploit White's slow development"],
  },
  {
    keys: ["Elephant Gambit", "Latvian Gambit"],
    style: "Dubious",
    reputation: "Early counter-gambits that are considered unsound and are almost never seen at master level. Black's hope is surprise and tactics.",
    white: ["Take material and consolidate", "Develop quickly and punish the loosened position"],
    black: ["Complications and traps", "Open lines for rapid development"],
  },

  // ---- 1.d4 ---------------------------------------------------------------------------------
  {
    keys: ["Queen's Gambit Declined"],
    style: "Main line",
    reputation: "One of Black's most reliable defences for over a century. Solid and positional, and a regular at world-championship level.",
    white: [idea("Minority attack (b4-b5) in Carlsbad structures", pawn("b5")), idea("Central e4 break with Qc2 and Bd3", pawn("e4")), "Kingside attack after a Bd3 and Qc2 set-up"],
    black: [idea("Free the game with ...c5 or ...e5", pawn("c5", "e5")), idea("Trades with ...Ne4 (Lasker) or ...b6 and ...Bb7 (Tartakower)", piece("N", "e4"), piece("B", "b7")), idea("Kingside counterplay with ...Ne4 and ...f5", pawn("f5"))],
  },
  {
    keys: ["Queen's Gambit Declined: Exchange Variation"],
    style: "Solid",
    reputation: "The Carlsbad pawn structure, a textbook of positional chess. White usually plays the minority attack; Black looks for kingside play.",
    white: [idea("Minority attack: b4-b5 to leave Black a weak c6 pawn", pawn("b5")), "Pressure down the c-file"],
    black: [idea("Kingside play with ...Ne4 and ...f5", piece("N", "e4"), pawn("f5")), "Re-route pieces towards White's king"],
  },
  {
    keys: ["Queen's Gambit Accepted"],
    style: "Solid",
    reputation: "Black gives up the centre for a while to develop freely and later regains the pawn. Solid and respected; it often leads to isolated-queen's-pawn positions for White.",
    white: [idea("Big centre with e4, or an isolated queen's pawn with active pieces", pawn("e4")), idea("Kingside attack and the d5 break", pawn("d5"))],
    black: [idea("...c5 to hit d4", pawn("c5")), "Blockade and pressure an isolated d-pawn", idea("Free development with ...a6 and ...b5", pawn("b5"))],
  },
  {
    keys: ["Slav Defense"],
    style: "Solid",
    reputation: "A rock-solid defence that keeps the light-squared bishop free. Popular at elite level, especially with ...dxc4 and ...Bf5.",
    white: [idea("e4 to take the centre", pawn("e4")), "Win back c4 and keep a space edge", "Squeeze with a solid e3 set-up"],
    black: [idea("...dxc4 and ...b5 or ...Bf5", piece("B", "f5"), pawn("b5")), idea("...e5 or ...c5 breaks", pawn("e5", "c5")), "Solid development and equality"],
  },
  {
    keys: ["Semi-Slav Defense"],
    style: "Sharp",
    reputation: "Combines the Slav and the QGD. It can turn razor-sharp (Botvinnik, Moscow and Meran variations) and is a key battleground in elite preparation.",
    white: [idea("e4 and e5 in the centre", pawn("e5")), "Kingside attack in the Botvinnik lines"],
    black: [idea("...dxc4 and ...b5 for queenside play", pawn("b5")), idea("...c5 or ...e5 to free the game", pawn("c5", "e5"))],
  },
  {
    keys: ["Catalan Opening"],
    style: "Main line",
    reputation: "Kramnik's and Carlsen's positional weapon. The g2 bishop presses the long diagonal for the whole game; White often gives a pawn on c4 for long-term pressure.",
    white: ["Pressure on the long diagonal from g2", "Regain c4 and squeeze the queenside", "Small, lasting positional edges"],
    black: [idea("Hold c4 with ...b5, or free the game with ...c5", pawn("b5", "c5")), "Neutralise the g2 bishop", "Solid development and simplification"],
  },
  {
    keys: ["Nimzo-Indian Defense"],
    style: "Main line",
    reputation: "One of the most respected defences in chess. Black gives up the bishop pair to double White's c-pawns and control e4, leading to rich positional battles.",
    white: [idea("The bishop pair and a big centre with f3 and e4", pawn("e4")), "Open the position for the bishops"],
    black: [idea("Blockade on e4, hit the doubled c-pawns", piece("N", "e4")), "Keep the position closed for the knights", idea("...c5, ...d6 and ...e5 dark-square set-ups", pawn("e5"))],
  },
  {
    keys: ["Queen's Indian Defense"],
    style: "Solid",
    reputation: "Solid and positional: Black controls e4 from b7. A reliable choice at master level that is hard to break down.",
    white: [idea("e4 to take the centre", pawn("e4")), "Fianchetto and pressure on the long diagonal", "Space and a slow squeeze"],
    black: [idea("Control e4 with ...Bb7 and ...Ne4", piece("N", "e4")), idea("...c5 or ...d5 breaks", pawn("c5", "d5")), "Simplify towards equality"],
  },
  {
    keys: ["Bogo-Indian Defense"],
    style: "Solid",
    reputation: "Solid sideline: Black checks with ...Bb4+ and often trades the dark-squared bishop. Low-risk and popular as an alternative to the Nimzo.",
    white: ["The bishop pair and a space edge", idea("Central expansion with e4", pawn("e4"))],
    black: ["Trade the dark bishop and play on the dark squares", idea("Solid ...d6 and ...e5 or ...d5 set-ups", pawn("e5", "d5"))],
  },
  {
    keys: ["King's Indian Defense"],
    style: "Sharp",
    reputation: "A fighting choice played by Fischer, Kasparov and Radjabov. White gets the centre and queenside play; Black gets a direct kingside attack, and the race decides the game.",
    white: [idea("Queenside breakthrough with c5", pawn("c5")), idea("Space and a blocked centre with d5", pawn("d5")), "Defend the kingside long enough to win the race"],
    black: [idea("Kingside pawn storm: ...f5-f4, ...g5-g4", pawn("f5", "f4", "g5")), "Pressure on e4 and the long diagonal", "Sacrifices to break White's king open"],
  },
  {
    keys: ["King's Indian Defense: Sämisch Variation"],
    style: "Sharp",
    reputation: "White plays f3 to fortify e4, often castles long and launches a kingside pawn storm. One of the most aggressive answers to the King's Indian.",
    white: [idea("Be3, Qd2 and h4-h5 with long castling", long, pawn("h5")), idea("Trade the g7 bishop with Bh6", piece("B", "h6"))],
    black: [idea("...c5 or ...e5 to hit the centre", pawn("c5", "e5")), idea("Queenside counterplay with ...b5 or ...c5 gambits", pawn("b5"))],
  },
  {
    keys: ["Grünfeld Defense"],
    style: "Sharp",
    reputation: "Hypermodern and dynamic: Black lets White build a big centre, then attacks it with pieces. A top-level favourite (Kasparov, Svidler).",
    white: [idea("Big centre with d4 and e4, then the d5 push", pawn("d5")), "Kingside attack", "Use the centre to cramp Black"],
    black: [idea("Pressure d4 with ...c5, ...Bg7 and ...Nc6", pawn("c5")), "Queenside pawn majority for the endgame", "Trade pieces to blunt White's centre"],
  },
  {
    keys: ["Benoni Defense"],
    style: "Sharp",
    reputation: "Unbalanced and dynamic. At the top it is considered somewhat dubious for Black because of White's e4-e5 and f4 plans, but it offers rich counterplay.",
    white: [idea("e4-e5 break to open the centre", pawn("e5")), idea("Hit the weak d6 pawn with Nc4 and Nb5", piece("N", "c4", "b5")), idea("f4 for kingside space", pawn("f4"))],
    black: [idea("Queenside majority with ...a6, ...b5", pawn("b5")), "Pressure on the long diagonal from g7", "Activity on the e-file"],
  },
  {
    keys: ["Benko Gambit"],
    style: "Gambit",
    reputation: "A positional gambit: Black gives a queenside pawn for long-term pressure on the a- and b-files. Respected at master level and comfortable for Black even in the endgame.",
    white: ["Consolidate and keep the extra pawn", idea("Central e4-e5 break", pawn("e5")), "Trade pieces to reach a favourable endgame"],
    black: ["Rooks on the a- and b-files", "The g7 bishop on the long diagonal", "Pressure on a2 and b2"],
  },
  {
    keys: ["Dutch Defense"],
    style: "Offbeat",
    reputation: "A fighting choice: ...f5 grabs e4 at the cost of slight weakness. Less popular at the very top but played by those who want unbalanced positions (Leningrad, Stonewall).",
    white: [idea("e4 break to open the position", pawn("e4")), "Use the weakened e5, e6 and g6 squares", "Fianchetto and press the long diagonal"],
    black: [idea("Control e4, often with a knight", piece("N", "e4")), idea("Kingside attack with ...Qe8-h5 or ...g5", piece("Q", "h5"), pawn("g5")), "Stonewall set-up with a knight on e4"],
  },
  {
    keys: ["London System"],
    style: "Solid",
    reputation: "A low-theory, low-risk system popular at every level. At the top it is seen as harmless if Black is precise, but it gives White a comfortable, repeatable game.",
    white: [idea("Ne5 outpost and kingside attack (h4, Qf3)", piece("N", "e5"), pawn("h4")), "Solid pyramid (c3, d4, e3)", "Slow manoeuvring, with few risks"],
    black: [idea("...c5 and ...Qb6 against b2", piece("Q", "b6")), idea("Trade the f4 bishop with ...Bd6 or ...Nh5", piece("B", "d6"), piece("N", "h5")), "Fianchetto set-ups with ...g6 and ...d6"],
  },
  {
    keys: ["Trompowsky Attack"],
    style: "Offbeat",
    reputation: "2.Bg5 is offbeat but respectable at master level. White often gives the bishop for the knight to damage Black's pawns.",
    white: [idea("Bxf6 doubled pawns and a quick e4", san("Bxf6")), "Unusual positions early"],
    black: ["The bishop pair if White takes", idea("...c5 or ...d5 to hit the centre", pawn("c5", "d5"))],
  },
  {
    keys: ["Colle System", "Torre Attack"],
    style: "Solid",
    reputation: "Quiet set-up systems (e3/Bd3 or Bg5 with Nf3). Solid and easy to learn, but considered unambitious at master level.",
    white: [idea("Central e4 break after Nbd2", pawn("e4")), "Kingside attack on the b1-h7 diagonal"],
    black: [idea("Easy equality with ...c5 and ...Nc6", pawn("c5")), "Hold e4 and trade bishops"],
  },
  {
    keys: ["Budapest Gambit"],
    style: "Gambit",
    reputation: "An offbeat counter-gambit (...e5 against 1.d4 2.c4). Rare at master level; White should keep an edge with careful play.",
    white: ["Keep the e5 pawn or return it for a structural edge", "Rapid development"],
    black: [idea("Recover e5 with ...Ng4 and ...Nc6", piece("N", "g4")), "Quick piece play and traps"],
  },
  {
    keys: ["Englund Gambit"],
    style: "Dubious",
    reputation: "Rarely seen at master level: Black gives a pawn for traps and quick development. With accurate play White is clearly better.",
    white: ["Take the pawn and develop calmly", "Avoid the early ...Qe7 tricks"],
    black: ["Traps on b2 and early queen activity", "Unfamiliar positions"],
  },

  // ---- Flank and irregular ----------------------------------------------------------------
  {
    keys: ["English Opening"],
    style: "Main line",
    reputation: "A flexible flank opening, often a reversed Sicilian. Positional and respected; it can transpose to many 1.d4 systems.",
    white: ["Pressure on the light squares and d5", idea("Queenside expansion (b4) and the long diagonal", pawn("b4")), "Delay committing the centre"],
    black: [idea("Take the centre with ...e5 or ...d5", pawn("e5", "d5")), "Kingside play in reversed-Sicilian lines", "Solid set-ups (...c6, ...d5)"],
  },
  {
    keys: ["Réti Opening", "Zukertort Opening"],
    style: "Main line",
    reputation: "Hypermodern and flexible: White controls the centre from a distance. A common elite way to dodge preparation.",
    white: [idea("Fianchetto and c4 pressure on d5", pawn("c4")), "Hold back central pawns and outmanoeuvre"],
    black: [idea("Take the centre with ...d5 and ...e5", pawn("e5")), "Solid Slav- or QGD-like set-ups"],
  },
  {
    keys: ["King's Indian Attack"],
    style: "Solid",
    reputation: "A system rather than a line: Nf3, g3, Bg2, O-O, d3 and e4. Fischer used it against the French and Caro-Kann; a flexible, low-theory set-up.",
    white: [idea("e5 for space and a kingside attack (Nf1-h2-g4, h4-h5)", pawn("e5", "h5")), "Slow build-up behind a solid king"],
    black: [idea("Queenside expansion with ...b5-b4", pawn("b4")), idea("Central ...d4 or ...e5 to cramp White", pawn("d4", "e5"))],
  },
  {
    keys: ["Bird Opening"],
    style: "Offbeat",
    reputation: "1.f4 controls e5 like a reversed Dutch. Offbeat at master level, and From's Gambit (1...e5) is Black's sharpest reply.",
    white: ["Control e5 and kingside attack", "Fianchetto or Stonewall set-ups"],
    black: [idea("From's Gambit or ...d5 with ...g6", pawn("e5")), "Exploit the loosened e1-h4 diagonal"],
  },
  {
    keys: ["Polish Opening", "Nimzo-Larsen Attack", "Van't Kruijs Opening"],
    style: "Offbeat",
    reputation: "Unusual first moves (1.b4, 1.b3, 1.e3): sound but unambitious, used at master level mainly to reach unfamiliar positions.",
    white: ["Long-diagonal pressure and flexible development", "Take the opponent out of preparation"],
    black: [idea("Take the centre with ...e5 and ...d5", pawn("e5", "d5")), "Easy development and equality"],
  },
  {
    keys: ["Grob Opening"],
    style: "Dubious",
    reputation: "1.g4 is considered dubious and is almost never seen at master level. It weakens White's kingside for long-diagonal pressure and surprise value.",
    white: ["Pressure on b7 and d5 from g2", "Tricks and unfamiliar positions"],
    black: ["Take the centre and punish the loose kingside", idea("...h5 or ...Bxg4 to exploit the weakened pawns", pawn("h5"), san("Bxg4"))],
  },
];

/** The most specific guide for a Lichess opening name (longest matching key), or null. */
export function guideFor(name: string | null | undefined): { guide: OpeningGuide; key: string } | null {
  if (!name) return null;
  let best: { guide: OpeningGuide; key: string } | null = null;
  for (const guide of GUIDES) {
    for (const key of guide.keys) {
      if (name.includes(key) && (!best || key.length > best.key.length)) best = { guide, key };
    }
  }
  return best;
}

/** An idea as { text, when }, whether it was written with a move pattern or not. */
export const asIdea = (i: string | Idea): Idea => (typeof i === "string" ? { text: i, when: [] } : i);
