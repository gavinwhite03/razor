/**
 * Razor design tokens (HANDOFF 9.3). Every colour, size and duration used by the
 * razor/ components lives here, never inline.
 */
export const theme = {
  color: {
    bg: "#FAF8F4",
    ink: "#1B1B1B",
    muted: "#6B6B6B",
    hairline: "#E4E0D8",
    squareLight: "#EDE7DB",
    squareDark: "#B9AE9C",
    alarm: "#C8102E", // danger, threats, high tension: the ONE alarm colour
    calm: "#2E5E8C", // White's side of the win bar, defence edges
    pieceWhite: "#FFFFFF",
    pieceBlack: "#1B1B1B",
  },
  font: {
    serif: '"Newsreader", "Source Serif 4", Georgia, serif',
    sans: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  board: {
    size: 560, // desktop board width in px (scales down on mobile via viewBox)
    coordFontSize: 10,
  },
  motion: {
    durationMs: 300, // 250-400ms ease-out, nothing bouncy
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    spotlightHoldMs: 1200,
    spotlightDimOpacity: 0.35,
  },
} as const;

export type Theme = typeof theme;
