import type { ReactNode } from "react";
import { useColors } from "../colors";
import { theme, type OverlayKey } from "../theme";

/**
 * Colour key under the board: one swatch per colour the board can show, listing only overlays
 * that are switched on. Each swatch is drawn the way the mark appears on the board (a tinted
 * square, a dashed hole outline, a crosshair ring), so the key matches shape as well as colour.
 */
export function Legend({ on }: { on: Record<OverlayKey, boolean> }) {
  const c = useColors();
  const S = 14; // swatch size, px

  // Swatch shapes, each a tiny SVG in the mark's own style.
  const fill = (color: string, opacity = 1) => (
    <svg width={S} height={S} aria-hidden="true">
      <rect x={1} y={1} width={S - 2} height={S - 2} rx={2} fill={color} fillOpacity={opacity} />
    </svg>
  );
  const square = (color: string, dashed: boolean) => (
    <svg width={S} height={S} aria-hidden="true">
      <rect x={1.5} y={1.5} width={S - 3} height={S - 3} rx={1} fill={color} fillOpacity={dashed ? 0.15 : 0.35}
        stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "3 2" : undefined} />
    </svg>
  );
  // Only-move swatch: a light square on the board's blue with the black frame, as on the board.
  const framed = (
    <svg width={S} height={S} aria-hidden="true">
      <rect x={0.5} y={0.5} width={S - 1} height={S - 1} rx={2} fill={c.squareDark} />
      <rect x={2} y={2} width={S - 4} height={S - 4} fill={c.spotlight} fillOpacity={theme.overlay.spotlightTint} stroke={c.spotlightEdge} strokeWidth={2} />
    </svg>
  );
  const ring = (color: string) => (
    <svg width={S} height={S} aria-hidden="true">
      <circle cx={S / 2} cy={S / 2} r={S / 2 - 2} fill="none" stroke={color} strokeWidth={1.75} />
    </svg>
  );

  const items: { key: string; swatch: ReactNode; label: string; show: boolean }[] = [
    { key: "last", swatch: fill(c.lastMove, 0.8), label: "Last move", show: true },
    { key: "only", swatch: framed, label: "Only move", show: on.spotlight || on.broadcast },
    { key: "danger", swatch: fill(c.alarm), label: "Danger / threat", show: on.danger || on.threat },
    { key: "tw", swatch: ring(c.targetWhite), label: "White weakness", show: on.targets },
    { key: "tb", swatch: ring(c.targetBlack), label: "Black weakness", show: on.targets },
    // Shape key for squares: neutral ink so it reads for either colour.
    { key: "hole", swatch: square(c.muted, true), label: "Hole", show: on.targets },
    { key: "outpost", swatch: square(c.muted, false), label: "Outpost", show: on.targets },
    { key: "passed", swatch: ring(c.passer), label: "Passed pawn", show: on.endgame },
    { key: "sacrifice", swatch: ring(c.sacrifice), label: "Sacrifice", show: on.sacrifice },
    { key: "plan", swatch: fill(c.plan), label: "Plan played", show: on.opening },
  ];

  return (
    <ul className={`razor-legend${on.evalBar ? " has-evalbar" : ""}`} aria-label="Board colour key">
      {items
        .filter((i) => i.show)
        .map((i) => (
          <li key={i.key}>
            {i.swatch}
            {i.label}
          </li>
        ))}
    </ul>
  );
}
