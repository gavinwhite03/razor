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
    hangingOpacity: 0.9, // deep red square under a hanging piece
    hangingBorder: 3, // inset border in the alarm colour (board units)
    bookOutline: 2.5, // outline round the out-of-book move's squares (board units)
    bookRing: 2, // ripple ring stroke (board units)
    spotlightOutline: 2.5, // outline round the spotlight's squares (board units)
    targetInset: 5, // weak-square outline sits this far inside the square (board units)
    targetOutline: 2.5, // weak-square outline and pawn crosshair stroke (board units)
    targetDash: "6 5", // a plain hole is dashed; an outpost (enemy pawn guards it) is solid
    targetHoleFill: 0.12, // fill opacity of a plain hole
    targetOutpostFill: 0.28, // fill opacity of an outpost
    targetRing: 0.43, // pawn crosshair ring radius (fraction of a square)
    targetTick: 0.12, // crosshair tick length outside the ring (fraction of a square)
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
    // Forced-line weighting (charts/sharpness.ts): the longer the line of only-moves the mover
    // must find from here, the sharper the position.
    baseWeight: 0.6, // share of the value from the position's own sharpness
    lineWeight: 40, // most the forced line can add
    lineDecay: 0.7, // each further only-move on the line adds 70% of the previous step
    trackHeight: 64,
  },
  playback: {
    baseMs: 1400, // time on each position at 1x
    turningPointExtraMs: 1400, // extra dwell at turning points ("slowed at turning points")
    speeds: [0.5, 1, 2] as const,
    pageJump: 10, // PageUp / PageDown on the track
  },
  // Broadcast director (director.ts): one board story per position.
  broadcast: {
    threatMinGain: 25, // opponent win% gain that makes a threat worth the screen (data keeps >= 15)
    dangerMin: 0.75, // summed king-zone danger (0-1 per square) that makes a king "exposed"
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
    hanging: { popMs: 300, traceDelayMs: 160, traceMs: 360, staggerMs: 140 },
    // Targets: the mark flashes in, holds and fades (flashMs in all), and its written note rises
    // in below the board at noteDelayMs, as the mark starts to fade: the board hands over to text.
    targets: { flashMs: 1800, staggerMs: 120, noteDelayMs: 1150, noteMs: 420 },
  },
  motion: {
    durationMs: 300, // 250-400ms ease-out, nothing bouncy
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    spotlightHoldMs: 1200,
    spotlightDimOpacity: 0.35, // board brightness outside the spotlight
  },
  clock: {
    lowFraction: 0.1, // ring turns red under 10% of base time...
    lowSeconds: 30, // ...or under 30 seconds
  },
  findability: {
    ratings: [1200, 1600, 2000] as const,
    defaultRating: 2000,
    // The only-move spotlight shows only when the human odds at the selected rating are BELOW
    // this: an only move most players would find anyway (a recapture, an obvious trade) is no story.
    spotlightMaxOdds: 0.5,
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
  hanging: string; // deep red fill under hanging pieces
  // Stat tiles. The accent tile is always `calm`; everything else is neutral.
  tileCard: string; // outer card
  tilePaper: string; // inner panel
  tileFill: string; // neutral (non-accent) tile
  tileText: string; // numbers and words on the tiles
  tileBorder: string; // every outline, and the stroke round the big numbers
  tileShadow: string; // hard shadow under tiles inside a card
  tileCardShadow: string; // hard shadow under the cards themselves
  target: string; // Targets overlay: weak squares and target pawns (not an alarm, a plan)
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
    hanging: "#8E0B20",
    tileCard: "#F3EBDC",
    tilePaper: "#FDF9F0",
    tileFill: "#1B1B1B",
    tileText: "#FFFFFF",
    tileBorder: "#141414",
    tileShadow: "#141414",
    tileCardShadow: "#141414",
    target: "#B45309",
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
    hanging: "#A3122B",
    // Dark stickers: black outlines read against the raised card colours, and the cards' own
    // hard shadow is the calm blue, since a black shadow would vanish on the near-black page.
    tileCard: "#1A1A1F",
    tilePaper: "#222228",
    tileFill: "#2C2C33",
    tileText: "#FFFFFF",
    tileBorder: "#000000",
    tileShadow: "#000000",
    tileCardShadow: "#6EA2D6",
    target: "#FF9E3D", // orange: the complement of the blue board, and clear of the alarm red
    alarm: "#F0384F", // brighter than the light-mode red so it reads on near-black
    calm: "#6EA2D6", // lighter blue for the same reason
    winBlack: "#3A3A40",
  },
};

/**
 * Overlay toggles (HANDOFF 9.2). Clocks are automatic when present, so not a toggle. Targets is
 * a standing layer rather than a director story, so its chip stays visible in Broadcast mode.
 */
export type OverlayKey = "broadcast" | "winBar" | "sharpness" | "spotlight" | "book" | "findability" | "danger" | "threat" | "targets";

/** Board overlays the broadcast director controls; their chips hide while Broadcast is on. */
export const BOARD_OVERLAYS: OverlayKey[] = ["spotlight", "book", "danger", "threat"];

export const OVERLAYS: { key: OverlayKey; label: string; defaultOn: boolean }[] = [
  { key: "broadcast", label: "Broadcast", defaultOn: true },
  { key: "winBar", label: "Win %", defaultOn: true },
  { key: "sharpness", label: "Sharpness", defaultOn: true },
  { key: "spotlight", label: "Only move", defaultOn: true },
  { key: "book", label: "Out of book", defaultOn: true },
  { key: "findability", label: "Human odds", defaultOn: true },
  { key: "danger", label: "Danger", defaultOn: true },
  { key: "threat", label: "Threat", defaultOn: true },
  { key: "targets", label: "Targets", defaultOn: false },
];

export const SPOTLIGHT_LABELS = ["1 winning move", "1 move holds"];
