/**
 * Razor design tokens (HANDOFF 9.3). Every colour, size, threshold and duration used by the
 * razor/ components lives here, never inline.
 */
export const theme = {
  font: {
    serif: '"Newsreader", "Source Serif 4", Georgia, serif',
    sans: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
    display: '"Bricolage Grotesque", "Inter", system-ui, sans-serif', // stat tiles: heavy, friendly
  },
  // Stat tiles (win probability, this position): chunky bordered cards with hard offset shadows,
  // like printed stickers. Colours come from the palette (tile*), with the calm blue as the only
  // accent; these are the shapes and timings.
  tiles: {
    border: 3, // px, every tile and card edge
    radius: 16, // px, outer card; inner panels and tiles step down from it
    shadow: 6, // px, hard shadow offset down and right (tiles use half)
    numberStroke: 3, // px, ink outline round the big white numbers
    countMs: 650, // numbers count from their old value (zero on first show) to the new one
  },
  board: {
    size: 560, // desktop board width in px (scales down on mobile via viewBox)
  },
  overlay: {
    dangerMaxOpacity: 0.75, // danger wash opacity at v = 1
    lastMoveOpacity: 0.4,
    threatWidth: 7,
    bookOutline: 2.5, // outline round the out-of-book move's squares (board units)
    bookRing: 2, // ripple ring stroke (board units)
    spotlightOutline: 5, // outline round the spotlight's squares (board units)
    spotlightTint: 0.35, // fill opacity on the spotlight's two squares (the board is not dimmed)
    targetInset: 5, // weak-square outline sits this far inside the square (board units)
    targetOutline: 2.5, // weak-square outline and pawn crosshair stroke (board units)
    targetDash: "6 5", // a plain hole is dashed; an outpost (enemy pawn guards it) is solid
    targetHoleFill: 0.12, // fill opacity of a plain hole
    targetOutpostFill: 0.28, // fill opacity of an outpost
    targetRing: 0.43, // pawn crosshair ring radius (fraction of a square)
    targetTick: 0.12, // crosshair tick length outside the ring (fraction of a square)
  },
  // Eval bar beside the board (overlays/EvalBar.tsx). k and cpClamp mirror the pipeline's
  // config.WINPROB_K and CP_CLAMP so the win% stored per position converts back to the same score.
  evalBar: { k: 0.00368208, cpClamp: 1000, width: 26 },
  // Major sacrifices (board/sacrifice.ts).
  sacrifice: {
    minLoss: 2, // material given, net, in points: 2 = the exchange (rook for a minor piece) or more
    minWin: 35, // the sacrificing side's win% after the move must be at least this (not just losing)
    settleCaptures: 4, // captures in a row that answer the move, counted before material is read
  },
  // Endgame read (board/endgame.ts). Material counts non-pawn pieces on the board, both sides
  // (N/B 3, R 5, Q 9; a full set is 62).
  endgame: {
    endgameMaterial: 26, // at or below: an endgame (e.g. rook + minor piece each = 16)
    transitionMaterial: 40, // between: heading for one, trades decide which
    winningPct: 85, // win% at or above (or 100 minus it, for Black) counts as winning
    tradeEdge: 2, // material lead (pawn units) before "trades help X" is worth saying
    advancedToGo: 3, // a passed pawn this close to queening is flagged as dangerous
    compensationPct: 45, // side up material but below this win%: the other side has compensation
    settleCaptures: 4, // material is read after at most this many captures in a row (mid-exchange)
  },
  // Master-level opening stats (meta.opening_stats, Lichess masters explorer). The baseline is
  // the explorer's start position, all master games: 2,997,412 games, White 32.0% / draws 44.9%
  // / Black 23.1%, so White scores 54.4% (fetched December 2026).
  openingStats: {
    baselineWhiteScore: 54.4,
    baselineDraws: 44.9,
    scoreBand: 2, // within this many points of the baseline reads as "about average"
    drawBand: 6, // draw rate this far above/below the baseline reads as drawish / decisive
    rareShare: 10, // under this share of master games from the position before: a rare choice
    mainShare: 40, // over this: the main choice
  },
  // Opening guide (openings/): when it folds into a dropdown, and how long plans are tracked.
  openingGuide: {
    // Open while the opening is still the story: up to this position index (ply), or until the
    // game leaves book, whichever is later. After that it collapses so the weaknesses lead.
    collapseAfterPly: 20,
    detectUntilPly: 60, // an opening plan carried out after move 30 is no longer "the plan"
  },
  // Targets overlay (board/targets.ts): positional weaknesses read from the pawn structure.
  targets: {
    // Ranks counted from the owner's back rank (0 = 1st). Holes count on the owner's 3rd-5th:
    // deeper in the camp they rarely matter, further up they are the opponent's territory.
    holeRelRanks: [2, 4] as const,
    holeFiles: [1, 6] as const, // b-g: holes on the rim are rarely worth a piece
    knightReach: 2, // a hole counts if an enemy knight can land on it within this many moves
    maxNotes: 3, // written notes below the board; any further weaknesses are listed by name only
  },
  sharpness: {
    high: 70, // track value >= this is drawn in the alarm colour (razor-sharp stretches)
    // Expected loss (win% points) -> 0-100 (charts/sharpness.ts): 100 x (1 - e^(-loss / lossScale)).
    // 15 puts the red line (high, 70) at ~18 win% given away on average.
    lossScale: 15,
    trackHeight: 64,
  },
  playback: {
    baseMs: 1400, // time on each position at 1x
    turningPointExtraMs: 1400, // extra dwell at turning points ("slowed at turning points")
    speeds: [0.5, 1, 2] as const,
    pageJump: 10, // PageUp / PageDown on the track
    // Board animations play one at a time (RazorPlayer `phases`). With several on one move,
    // each gets phaseMs before the next takes over, and the last gets animationHoldMs; autoplay
    // waits for the whole sequence, at any speed.
    animationHoldMs: 5000,
    phaseMs: 3000,
  },
  // Broadcast director (director.ts): one board story per position.
  broadcast: {
    threatMinGain: 25, // opponent win% gain that makes a threat worth the screen (data keeps >= 15)
    dangerMin: 0.75, // summed king-zone danger (0-1 per square) that makes a king "exposed"
    dangerLabelMin: 0.4, // below this summed danger the wash gets no words (a light brush only)
    fatigue: 2, // after this many positions in a row of one story, cut to another if one qualifies
  },
  // Entrance animations for board overlays (keyframes in razor.css, "Entrance animations").
  // Milliseconds; scales are multiples of a square's size. One vocabulary (rings, traced
  // outlines, pills), a different choreography per overlay so each moment reads differently.
  anim: {
    book: { rippleMs: 900, rippleStaggerMs: 180, rippleScale: 2.6, traceDelayMs: 120, traceMs: 420, traceStaggerMs: 160, pillDelayMs: 520, pillMs: 320 },
    spotlight: { convergeMs: 520, convergeStaggerMs: 120, convergeScale: 2.8, traceDelayMs: 380, traceMs: 360, traceStaggerMs: 120, pillDelayMs: 420, pillMs: 300 },
    threat: { drawMs: 380, headDelayMs: 330, headMs: 220, pulseDelayMs: 380, pulseMs: 600, pulseScale: 1.9, pillDelayMs: 300, pillMs: 300 },
    danger: { pulseMs: 700, pulseScale: 3.2, ringStepMs: 90, washMs: 360 },
    // Targets: the mark flashes in, holds and fades (flashMs in all), and its written note rises
    // in below the board at noteDelayMs, as the mark starts to fade: the board hands over to text.
    // flashMs: mark + its word pill on the board; the note below rises in as they fade.
    targets: { flashMs: 3000, staggerMs: 150, noteDelayMs: 2000, noteMs: 420 },
    // "Plan played" banner over the board (fits inside the autoplay hold at that position) and
    // rings rippling out from the move's square.
    // bannerMs is just under the hold there (playback.animationHoldMs).
    sacrifice: { bannerMs: 4800, burstMs: 1100, ringStaggerMs: 260, rays: 10 },
    plan: { bannerMs: 4800, ringMs: 900, ringStaggerMs: 220, ringScale: 2.4, keyNudge: 24 },
  },
  motion: {
    durationMs: 300, // 250-400ms ease-out, nothing bouncy
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  },
  clock: {
    lowFraction: 0.1, // ring turns red under 10% of base time...
    lowSeconds: 30, // ...or under 30 seconds
  },
  // "Try any game" (pages/TryGame): how often to ask the API how a job is doing, and how many
  // failed polls in a row (a dropped connection, a restarting server) before giving up.
  tryIt: {
    pollMs: 1000,
    maxPollErrors: 5,
  },
  findability: {
    ratings: [1200, 1600, 2000] as const,
    defaultRating: 2000,
    // The only-move spotlight shows only when the human odds at the selected rating are BELOW
    // this: an only move most players would find anyway (a recapture, an obvious trade) is no story.
    spotlightMaxOdds: 0.5,
    // Maia-2's rating range (pipeline config MAIA_ELO_MIN/MAX): a player outside it is read at the
    // nearest end, and the Human odds note says so.
    maiaMin: 1100,
    maiaMax: 2000,
  },
  mobileBreakpoint: 820, // px; below this the player stacks vertically
} as const;

export type Theme = typeof theme;

/**
 * Colour palettes. Every colour the player uses comes from here through useColors(), so the
 * whole player switches with the `colorScheme` prop. Board squares and pieces are physical
 * objects, so they keep real light/dark tones in both schemes.
 */
export interface Palette {
  bg: string;
  surface: string;
  ink: string; // main foreground (text, lines)
  muted: string;
  hairline: string;
  squareLight: string;
  squareDark: string;
  pieceWhite: string;
  pieceBlack: string;
  boardInk: string; // coordinates, spotlight outline and defence lines drawn ON the board
  lastMove: string; // tint on the last move's squares
  boardPill: string; // in-board label pills ("1 move holds", "Threat" uses alarm)
  // Stat tiles. The accent tile is always `calm`; everything else is neutral.
  tileCard: string; // outer card
  tilePaper: string; // inner panel
  tileFill: string; // neutral (non-accent) tile
  tileText: string; // numbers and words on the tiles
  tileBorder: string; // every outline, and the stroke round the big numbers
  tileShadow: string; // hard shadow under tiles inside a card
  tileCardShadow: string; // hard shadow under the cards themselves
  // Targets overlay, one colour per camp (not an alarm, a plan): weak squares and target pawns
  // in White's camp (Black aims at them) and in Black's camp (White aims at them).
  targetWhite: string;
  targetBlack: string;
  passer: string; // passed pawns: arrow to the queening square (a strength, not a weakness)
  plan: string; // "Plan played" banner over the board, and its rings
  sacrifice: string; // major sacrifice: banner, burst on the square
  spotlight: string; // only-move spotlight: tint on its two squares
  spotlightEdge: string; // and their outline
  planText: string;
  alarm: string; // the ONE alarm colour: danger, threats, razor-sharp stretches on the track
  calm: string; // White's side of the win bar, defence edges, last move
  winBlack: string; // Black's side of the win bar
}

export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    bg: "#FAF8F4",
    surface: "#FFFFFF",
    ink: "#1B1B1B",
    muted: "#6B6B6B",
    hairline: "#E4E0D8",
    squareLight: "#EDE7DB",
    squareDark: "#B9AE9C",
    pieceWhite: "#FFFFFF",
    pieceBlack: "#1B1B1B",
    boardInk: "#1B1B1B",
    lastMove: "#2E5E8C",
    boardPill: "#1B1B1B",
    tileCard: "#F3EBDC",
    tilePaper: "#FDF9F0",
    tileFill: "#1B1B1B",
    tileText: "#FFFFFF",
    tileBorder: "#141414",
    tileShadow: "#141414",
    tileCardShadow: "#141414",
    targetWhite: "#B45309",
    targetBlack: "#7C3AED",
    passer: "#15803D",
    plan: "#F4D35E",
    sacrifice: "#E11D48",
    spotlight: "#FFFFFF",
    spotlightEdge: "#111111",
    planText: "#141414",
    alarm: "#C8102E",
    calm: "#2E5E8C",
    winBlack: "#1B1B1B",
  },
  dark: {
    bg: "#0B0B0D",
    surface: "#151518",
    ink: "#F2F0EA",
    muted: "#A19E96", // ~7:1 on bg
    hairline: "#2A2A2F",
    // Blue board: echoes the calm accent and the hero glow, and stays bright on near-black.
    squareLight: "#DCE6F0",
    squareDark: "#7D9EC2",
    pieceWhite: "#FFFFFF",
    pieceBlack: "#141414",
    boardInk: "#16273A",
    lastMove: "#F4D35E", // warm tint: blue would vanish on a blue board
    boardPill: "#141414",
    // Dark stickers: black outlines read against the raised card colours, and the cards' own
    // hard shadow is the calm blue, since a black shadow would vanish on the near-black page.
    tileCard: "#1A1A1F",
    tilePaper: "#222228",
    tileFill: "#2C2C33",
    tileText: "#FFFFFF",
    tileBorder: "#000000",
    tileShadow: "#000000",
    tileCardShadow: "#6EA2D6",
    // Orange and violet: both clear of the blue board, the alarm red, and each other.
    targetWhite: "#FF9E3D",
    targetBlack: "#C38BFF",
    // Warm yellow sticker: the one thing on the board that is neither blue nor a target colour.
    passer: "#5BE0A0", // mint green: apart from the blue board, both target colours and the yellow plan
    plan: "#FFD95A",
    sacrifice: "#FF4D6D", // hot pink-red: apart from the danger wash's darker red
    spotlight: "#FFFFFF", // white tint, black frame: neutral, apart from every coloured mark
    spotlightEdge: "#111111",
    planText: "#141414",
    alarm: "#F0384F", // brighter than the light-mode red so it reads on near-black
    calm: "#6EA2D6", // lighter blue for the same reason
    winBlack: "#3A3A40",
  },
};

/**
 * Overlay toggles (HANDOFF 9.2). Clocks are automatic when present, so not a toggle. Targets is
 * a standing layer rather than a director story, so its chip stays visible in Broadcast mode.
 */
export type OverlayKey = "broadcast" | "winBar" | "sharpness" | "spotlight" | "book" | "findability" | "danger" | "threat" | "targets" | "opening" | "evalBar" | "endgame" | "sacrifice";

/** Board overlays the broadcast director controls; their chips hide while Broadcast is on. */
export const BOARD_OVERLAYS: OverlayKey[] = ["spotlight", "book", "danger", "threat"];

export const OVERLAYS: { key: OverlayKey; label: string; defaultOn: boolean }[] = [
  { key: "broadcast", label: "Broadcast", defaultOn: true },
  { key: "winBar", label: "Win %", defaultOn: true },
  { key: "evalBar", label: "Eval bar", defaultOn: true },
  { key: "sharpness", label: "Sharpness", defaultOn: true },
  { key: "spotlight", label: "Only move", defaultOn: true },
  { key: "book", label: "Out of book", defaultOn: true },
  { key: "findability", label: "Human odds", defaultOn: true },
  { key: "danger", label: "Danger", defaultOn: true },
  { key: "threat", label: "Threat", defaultOn: true },
  { key: "targets", label: "Targets", defaultOn: true },
  { key: "opening", label: "Opening", defaultOn: true },
  { key: "endgame", label: "Endgame", defaultOn: true },
  { key: "sacrifice", label: "Sacrifices", defaultOn: true },
];

export const SPOTLIGHT_LABELS = ["1 winning move", "1 move holds"];
