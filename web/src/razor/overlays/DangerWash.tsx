import { SQUARE, squareXY } from "../board/geometry";
import { parsePlacement } from "../board/fen";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { anim } from "./anim";

/**
 * Danger zones (HANDOFF 5.8): a soft red wash on king-zone squares, opacity proportional to
 * danger, and a solid deep-red square under hanging pieces. Colour is never the only signal:
 * the wash is translucent and graded, a hanging square is opaque with an inset border.
 *
 * Entrances (timings in theme.anim, keyframes in razor.css):
 *   king danger - a red ring pulses out from the king, and the wash squares light up ring by
 *                 ring outward from it: delay = distance from the king (in king steps) x ringStepMs.
 *   hanging     - each deep-red square pops from its centre, then its border traces round it;
 *                 several hanging pieces are staggered so the eye can follow them one by one.
 */
export function DangerWash({
  ply,
  sides = ["w", "b"],
  hanging = ply.hanging,
}: {
  ply: Ply;
  /** Whose king zones to wash (the broadcast director picks one; manual mode shows both). */
  sides?: ("w" | "b")[];
  /** Squares to mark as hanging (none, some or all of ply.hanging). */
  hanging?: string[];
}) {
  const c = useColors();
  const td = theme.anim.danger;
  const th = theme.anim.hanging;
  const pieces = parsePlacement(ply.fen);
  const kingAt = (side: "w" | "b") => pieces.find((p) => p.piece === (side === "w" ? "K" : "k"));
  // King steps between two squares (Chebyshev distance): 0 on the king, 1 next to it, ...
  const steps = (a: { file: number; rank: number }, sq: string) =>
    Math.max(Math.abs(a.file - (sq.charCodeAt(0) - 97)), Math.abs(a.rank - (Number(sq[1]) - 1)));

  const washed = sides.filter((side) => ply.danger[side].length > 0);
  const inset = theme.overlay.hangingBorder / 2; // keep the border inside the square
  return (
    <g aria-hidden="true">
      {washed.map((side) => {
        const king = kingAt(side);
        if (!king) return null;
        const k = squareXY(king.square);
        return (
          <g key={side}>
            {/* Pulse from the king: the warning starts at the king and spreads. */}
            <circle
              className="razor-anim-ring-out"
              style={anim(0, td.pulseMs, td.pulseScale)}
              cx={k.x + SQUARE / 2}
              cy={k.y + SQUARE / 2}
              r={SQUARE / 2}
              fill="none"
              stroke={c.alarm}
              strokeWidth={theme.overlay.bookRing}
            />
            {/* A square can sit in both kings' zones, so the key includes the side. */}
            {ply.danger[side].map(({ sq, v }) => {
              const { x, y } = squareXY(sq);
              return (
                <rect
                  key={`${side}-${sq}`}
                  className="razor-anim-fade"
                  style={anim(steps(king, sq) * td.ringStepMs, td.washMs)}
                  x={x}
                  y={y}
                  width={SQUARE}
                  height={SQUARE}
                  fill={c.alarm}
                  opacity={v * theme.overlay.dangerMaxOpacity}
                />
              );
            })}
          </g>
        );
      })}
      {hanging.map((sq, i) => {
        const { x, y } = squareXY(sq);
        const box = { x: x + inset, y: y + inset, width: SQUARE - 2 * inset, height: SQUARE - 2 * inset };
        return (
          <g key={`h-${sq}`}>
            {/* Fill pops from the square's centre... */}
            <rect
              className="razor-anim-pop"
              style={anim(i * th.staggerMs, th.popMs)}
              {...box}
              fill={c.hanging}
              fillOpacity={theme.overlay.hangingOpacity}
            />
            {/* ...then the border traces round it (pathLength=1, see razor-anim-trace). */}
            <rect
              className="razor-anim-trace"
              style={anim(i * th.staggerMs + th.traceDelayMs, th.traceMs)}
              {...box}
              pathLength={1}
              fill="none"
              stroke={c.alarm}
              strokeWidth={theme.overlay.hangingBorder}
            />
          </g>
        );
      })}
    </g>
  );
}
