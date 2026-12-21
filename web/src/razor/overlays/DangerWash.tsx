import { SQUARE, squareXY } from "../board/geometry";
import { parsePlacement } from "../board/fen";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { anim } from "./anim";

/**
 * Danger zones (HANDOFF 5.8): a soft red wash on king-zone squares, opacity proportional to
 * danger. (Hanging pieces used to get a deep-red square too; that was dropped as noise.)
 *
 * Entrances (timings in theme.anim, keyframes in razor.css):
 *   king danger - a red ring pulses out from the king, and the wash squares light up ring by
 *                 ring outward from it: delay = distance from the king (in king steps) x ringStepMs.
 */
export function DangerWash({
  ply,
  sides = ["w", "b"],
}: {
  ply: Ply;
  /** Whose king zones to wash (the broadcast director picks one; manual mode shows both). */
  sides?: ("w" | "b")[];
}) {
  const c = useColors();
  const td = theme.anim.danger;
  const pieces = parsePlacement(ply.fen);
  const kingAt = (side: "w" | "b") => pieces.find((p) => p.piece === (side === "w" ? "K" : "k"));
  // King steps between two squares (Chebyshev distance): 0 on the king, 1 next to it, ...
  const steps = (a: { file: number; rank: number }, sq: string) =>
    Math.max(Math.abs(a.file - (sq.charCodeAt(0) - 97)), Math.abs(a.rank - (Number(sq[1]) - 1)));

  const washed = sides.filter((side) => ply.danger[side].length > 0);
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
    </g>
  );
}
