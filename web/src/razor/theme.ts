/**
 * Razor design tokens (HANDOFF 9.3). Every colour, size, threshold and duration used by the
 * razor/ components lives here, never inline.
 */
export const theme = {
  font: {
    serif: '"Newsreader", "Source Serif 4", Georgia, serif',
    sans: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  board: {
    size: 560, // desktop board width in px (scales down on mobile via viewBox)
  },
  overlay: {
    dangerMaxOpacity: 0.55, // danger wash opacity at v = 1
    lastMoveOpacity: 0.4,
    pressureAttackOpacity: 0.55,
    pressureDefendOpacity: 0.35,
    pressureWidthPerWeight: 1.6, // stroke px (board units) per piece weight
    threatWidth: 7,
    hangingRingWidth: 3,
  },
  tension: {
    high: 70, // tension >= this is drawn in the alarm colour (peaks)
    trackHeight: 64,
  },
  playback: {
    baseMs: 1400, // time on each position at 1x
    turningPointExtraMs: 1400, // extra dwell at turning points ("slowed at turning points")
    speeds: [0.5, 1, 2] as const,
    pageJump: 10, // PageUp / PageDown on the track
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
  alarm: string; // the ONE alarm colour: danger, threats, high tension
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
    alarm: "#F0384F", // brighter than the light-mode red so it reads on near-black
    calm: "#6EA2D6", // lighter blue for the same reason
    winBlack: "#3A3A40",
  },
};

/** Overlay toggles (HANDOFF 9.2). Clocks are automatic when present, so not a toggle. */
export type OverlayKey = "winBar" | "tension" | "spotlight" | "findability" | "danger" | "threat" | "pressure";

export const OVERLAYS: { key: OverlayKey; label: string; defaultOn: boolean }[] = [
  { key: "winBar", label: "Win %", defaultOn: true },
  { key: "tension", label: "Tension", defaultOn: true },
  { key: "spotlight", label: "Only move", defaultOn: true },
  { key: "findability", label: "Find it", defaultOn: true },
  { key: "danger", label: "Danger", defaultOn: true },
  { key: "threat", label: "Threat", defaultOn: true },
  { key: "pressure", label: "Pressure", defaultOn: false },
];

export const SPOTLIGHT_LABELS = ["1 winning move", "1 move holds"];
