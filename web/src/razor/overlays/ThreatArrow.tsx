import { SQUARE, squareCenter, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";
import { anim } from "./anim";
import { PillLabel } from "./PillLabel";

/**
 * Threat arrow (HANDOFF 5.9): what the opponent would play if the side to move "passed".
 * One arrow, labelled "Threat". The arrow shape and label carry the meaning, not just colour.
 *
 * Entrance ("strike", timings in theme.anim.threat, keyframes in razor.css):
 *   1. the shaft draws itself from the attacking piece towards the target;
 *   2. the arrowhead pops in at the tip just as the shaft arrives;
 *   3. a red ring pulses outward from the target square ("impact");
 *   4. the "Threat" pill fades in at the midpoint.
 * The head is its own triangle rather than an SVG <marker>: a marker is tied to the line and
 * would sit at the tip from the first frame, before the shaft has been drawn.
 */
export function ThreatArrow({ ply }: { ply: Ply }) {
  const c = useColors();
  if (!ply.threat) return null;
  const t = theme.anim.threat;
  const [from, to] = uciSquares(ply.threat.uci);
  const a = squareCenter(from);
  const b = squareCenter(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len; // unit vector along the arrow
  const uy = dy / len;
  // The tip sits inside the target square, not at its centre; the shaft stops where the head begins.
  const tip = { x: b.x - ux * SQUARE * 0.18, y: b.y - uy * SQUARE * 0.18 };
  const headLen = theme.overlay.threatWidth * 3.2;
  const headHalf = theme.overlay.threatWidth * 1.6;
  const base = { x: tip.x - ux * headLen, y: tip.y - uy * headLen };
  // Triangle points: tip, and two corners either side of the base (perpendicular = (-uy, ux)).
  const head = `${tip.x},${tip.y} ${base.x - uy * headHalf},${base.y + ux * headHalf} ${base.x + uy * headHalf},${base.y - ux * headHalf}`;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return (
    <g aria-hidden="true">
      {/* 3. Impact ring on the target square. */}
      <circle
        className="razor-anim-ring-out"
        style={anim(t.pulseDelayMs, t.pulseMs, t.pulseScale)}
        cx={b.x}
        cy={b.y}
        r={SQUARE / 2}
        fill="none"
        stroke={c.alarm}
        strokeWidth={theme.overlay.bookRing}
      />
      {/* 1. Shaft draws itself (pathLength=1, see razor-anim-trace). It overlaps the head by 1
          unit so no hairline gap shows where they meet. */}
      <line
        className="razor-anim-trace"
        style={anim(0, t.drawMs)}
        x1={a.x}
        y1={a.y}
        x2={base.x + ux}
        y2={base.y + uy}
        pathLength={1}
        stroke={c.alarm}
        strokeWidth={theme.overlay.threatWidth}
        strokeLinecap="round"
        strokeOpacity={0.85}
      />
      {/* 2. Arrowhead pops in at the tip. */}
      <polygon className="razor-anim-pop" style={anim(t.headDelayMs, t.headMs)} points={head} fill={c.alarm} fillOpacity={0.85} />
      {/* 4. Label. */}
      <g className="razor-anim-fade" style={anim(t.pillDelayMs, t.pillMs)}>
        <PillLabel x={mid.x} y={mid.y} text="Threat" anchor="middle" tone="alarm" />
      </g>
    </g>
  );
}
