import { SQUARE, squareXY } from "../board/geometry";
import { parsePlacement } from "../board/fen";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { anim } from "./anim";
import { PillLabel, pillWidth } from "./PillLabel";

/**
 * Danger zones (HANDOFF 5.8): a soft red wash on king-zone squares, opacity proportional to
 * danger, with a pill in words: "Black king exposed" (summed danger >= broadcast.dangerMin) or
 * "Pressure on Black's king" (>= dangerLabelMin; lighter washes get no words). The pill sits on
 * the board-centre side of the king, so it does not cover the king or its zone's edge squares.
 * (Hanging pieces used to get a deep-red square too; that was dropped as noise.)
 *
 * Entrances (timings in theme.anim, keyframes in razor.css):
 *   king danger - a red ring pulses out from the king, and the wash squares light up ring by
 *                 ring outward from it: delay = distance from the king (in king steps) x ringStepMs;
 *                 the pill drops in once the wash has spread (pulseMs).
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

/**
 * The danger wash in words, drawn above the pieces (Board's dangerLabels layer) so no piece
 * covers it: "Black king exposed" or "Pressure on Black's king" (see DangerWash).
 */
export function DangerLabels({ ply, sides = ["w", "b"] }: { ply: Ply; sides?: ("w" | "b")[] }) {
  const td = theme.anim.danger;
  const pieces = parsePlacement(ply.fen);
  return (
    <g aria-hidden="true">
      {sides.map((side) => {
        // Words only when the pressure is worth naming.
        const total = ply.danger[side].reduce((t, d) => t + d.v, 0);
        if (total < theme.broadcast.dangerLabelMin) return null;
        const king = pieces.find((p) => p.piece === (side === "w" ? "K" : "k"));
        if (!king) return null;
        const k = squareXY(king.square);
        const who = side === "w" ? "White" : "Black";
        const text = total >= theme.broadcast.dangerMin ? `${who} king exposed` : `Pressure on ${who}'s king`;
        // 1.5 squares from the king towards the board's middle, clamped inside the board.
        const board = SQUARE * 8;
        const cy = k.y + SQUARE / 2;
        const y = Math.min(board - 18, Math.max(18, cy + (cy < board / 2 ? 1 : -1) * SQUARE * 1.5));
        const half = pillWidth(text) / 2;
        const x = Math.min(board - half - 4, Math.max(half + 4, k.x + SQUARE / 2));
        return (
          <g key={side} className="razor-anim-drop" style={anim(td.pulseMs, td.washMs)}>
            <PillLabel x={x} y={y} text={text} anchor="middle" tone="alarm" />
          </g>
        );
      })}
    </g>
  );
}
