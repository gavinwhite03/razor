import { SQUARE, squareCenter } from "../board/geometry";
import type { Sacrifice } from "../board/sacrifice";
import { useColors } from "../colors";
import { theme } from "../theme";
import { anim } from "./anim";
import { DragCard, type Offset } from "./PlanPlayed";

/**
 * A major sacrifice (board/sacrifice.ts), in two parts:
 *
 * SacrificeBanner  a red sticker that slams in at the centre of the board: "Exchange sacrifice!",
 *                  the move, and what was given for what. It drops in from slightly too big with a
 *                  small shake (razor-sac keyframes), holds, and fades. Paused, it becomes a card
 *                  that stays up and can be dragged off the board (DragCard, as the plan card).
 * SacrificeBurst   on the square the piece went to: a starburst of rays flaring out and three
 *                  shock rings rippling away, staggered, so the eye lands on the piece given up.
 *
 * RazorPlayer keys both by position so they play once per arrival.
 */
export function SacrificeBanner({
  sac,
  ms,
  card,
}: {
  sac: Sacrifice;
  ms: number;
  /** Paused: a card that stays up and can be dragged off the board, like the plan card. */
  card?: { offset: Offset; onMove: (o: Offset) => void };
}) {
  const who = sac.side === "w" ? "White" : "Black";
  // Keep the square in view: the banner goes in the half of the board away from it (White at
  // the bottom, so ranks 1-4 are the lower half).
  const top = Number(sac.square[1]) <= 4 ? "27%" : "73%";
  const line = (
    <p className="razor-sac-line">
      <span className={`razor-dot razor-dot-${sac.side}`} aria-hidden="true" />
      <span>
        <b>{sac.move}</b> {who} {sac.gave}
      </span>
    </p>
  );
  if (card) {
    return (
      <DragCard className="razor-sac" label={`${sac.title}!`} card={card} style={{ top }}>
        {line}
      </DragCard>
    );
  }
  return (
    <div className="razor-sac razor-anim-sac" style={{ ...anim(0, ms), top }} role="status">
      <span className="razor-sac-tag">{sac.title}!</span>
      {line}
    </div>
  );
}

export function SacrificeBurst({ square }: { square: string }) {
  const c = useColors();
  const a = theme.anim.sacrifice;
  const { x, y } = squareCenter(square);
  const rays = Array.from({ length: a.rays }, (_, i) => (i * 360) / a.rays);
  return (
    <g aria-hidden="true" pointerEvents="none">
      {/* The square itself, outlined in the sacrifice colour for the whole hold. */}
      <rect
        className="razor-anim-flash"
        style={anim(0, a.burstMs * 3)}
        x={x - SQUARE / 2 + 2}
        y={y - SQUARE / 2 + 2}
        width={SQUARE - 4}
        height={SQUARE - 4}
        rx={6}
        fill="none"
        stroke={c.sacrifice}
        strokeWidth={4}
      />
      {/* Rays: short strokes pointing out from the square, each grows outwards and fades
          (razor-sac-ray scales from the centre, set via transform-origin). */}
      <g className="razor-sac-rays" style={{ ...anim(0, a.burstMs), transformOrigin: `${x}px ${y}px` }}>
        {rays.map((deg) => {
          const r = (deg * Math.PI) / 180;
          const r1 = SQUARE * 0.62;
          const r2 = SQUARE * 0.95;
          return (
            <line
              key={deg}
              x1={x + Math.cos(r) * r1}
              y1={y + Math.sin(r) * r1}
              x2={x + Math.cos(r) * r2}
              y2={y + Math.sin(r) * r2}
              stroke={c.sacrifice}
              strokeWidth={5}
              strokeLinecap="round"
            />
          );
        })}
      </g>
      {/* Shock rings: three, staggered, each expanding to ringScale and fading (razor-ring). */}
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          className="razor-sac-ring"
          style={{ ...anim(i * a.ringStaggerMs, a.burstMs), transformOrigin: `${x}px ${y}px` }}
          cx={x}
          cy={y}
          r={SQUARE * 0.45}
          fill="none"
          stroke={c.sacrifice}
          strokeWidth={4}
        />
      ))}
    </g>
  );
}
