import { SQUARE, squareCenter, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { PillLabel } from "./PressureNetwork";

/**
 * Threat arrow (HANDOFF 5.9): what the opponent would play if the side to move "passed".
 * One arrow, labelled "Threat". The arrow shape and label carry the meaning, not just colour.
 */
export function ThreatArrow({ ply }: { ply: Ply }) {
  const c = useColors();
  if (!ply.threat) return null;
  const [from, to] = uciSquares(ply.threat.uci);
  const a = squareCenter(from);
  const b = squareCenter(to);
  // Shorten the line so the arrowhead tip sits inside the target square, not at its centre.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const trim = SQUARE * 0.28;
  const end = { x: b.x - (dx / len) * trim, y: b.y - (dy / len) * trim };
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return (
    <g aria-hidden="true" className="razor-fade">
      <defs>
        <marker id="razor-threat-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={c.alarm} />
        </marker>
      </defs>
      <line
        x1={a.x}
        y1={a.y}
        x2={end.x}
        y2={end.y}
        stroke={c.alarm}
        strokeWidth={theme.overlay.threatWidth}
        strokeLinecap="round"
        strokeOpacity={0.85}
        markerEnd="url(#razor-threat-head)"
      />
      <PillLabel x={mid.x} y={mid.y} text="Threat" anchor="middle" tone="alarm" />
    </g>
  );
}
