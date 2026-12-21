import { SQUARE, squareCenter } from "../board/geometry";
import type { PlanEvent } from "../openings/plans";
import { useColors } from "../colors";
import { theme } from "../theme";
import { useRef } from "react";
import { anim } from "./anim";

/**
 * "Plan played": when a move carries out one of the opening guide's ideas, a yellow sticker
 * banner pops in at the centre of the board, holds, and fades (razor-anim-plan, theme.anim.plan.bannerMs), while
 * rings ripple out from the move's square. RazorPlayer keys both by position, so they play once
 * per arrival at that position; autoplay holds there long enough for the banner to finish.
 * Paused, the banner becomes a card that stays up and can be dragged off the board.
 */
type Offset = { x: number; y: number };

export function PlanBanner({
  events,
  ms = theme.anim.plan.bannerMs,
  card,
}: {
  events: PlanEvent[];
  /** How long it is up (its turn in the sequence). */
  ms?: number;
  /** Paused: a card that stays up and can be dragged off the board (offset from the board centre). */
  card?: { offset: Offset; onMove: (o: Offset) => void };
}) {
  // Drag: pointer capture keeps the card following the pointer even outside the board. The
  // offset lives in the parent so the card stays where it was put from move to move.
  const drag = useRef<{ x: number; y: number; start: Offset } | null>(null);
  const lines = events.map((e) => (
    <p key={e.text} className="razor-plan-line">
      <span className={`razor-dot razor-dot-${e.side}`} aria-hidden="true" />
      <span>
        <b>{e.move}</b> {e.text}
      </span>
    </p>
  ));

  if (!card) {
    return (
      <div className="razor-plan razor-anim-plan" style={anim(0, ms)} role="status">
        <span className="razor-plan-tag">Plan played</span>
        {lines}
      </div>
    );
  }

  const { offset, onMove } = card;
  const nudge = theme.anim.plan.keyNudge;
  return (
    <div
      className="razor-plan is-card"
      style={{ transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` }}
      role="dialog"
      aria-label="Plan played (drag to move, arrow keys to nudge, double-click to re-centre)"
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, start: offset };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) onMove({ x: d.start.x + e.clientX - d.x, y: d.start.y + e.clientY - d.y });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => onMove({ x: 0, y: 0 })}
      onKeyDown={(e) => {
        // Arrows move the card instead of stepping through the game while it has focus.
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!dir) return;
        e.preventDefault();
        e.stopPropagation();
        onMove({ x: offset.x + dir[0] * nudge, y: offset.y + dir[1] * nudge });
      }}
    >
      <span className="razor-plan-tag">
        Plan played
        {/* Grip: six dots, the usual "drag me" sign. */}
        <svg className="razor-plan-grip" width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
          {[0, 1, 2].flatMap((r) => [0, 1].map((c) => <circle key={`${r}${c}`} cx={2 + c * 6} cy={2 + r * 5} r={1.4} fill="currentColor" />))}
        </svg>
      </span>
      {lines}
    </div>
  );
}

/** Board layer: two rings rippling out from the square the plan's move landed on. */
export function PlanRings({ events }: { events: PlanEvent[] }) {
  const c = useColors();
  const a = theme.anim.plan;
  const sq = events.find((e) => e.square)?.square;
  if (!sq) return null;
  const { x, y } = squareCenter(sq);
  return (
    <g aria-hidden="true" className="razor-plan">
      {[0, 1].map((i) => (
        <circle
          key={i}
          className="razor-anim-ring-out"
          style={anim(i * a.ringStaggerMs, a.ringMs, a.ringScale)}
          cx={x}
          cy={y}
          r={SQUARE / 2}
          fill="none"
          stroke={c.plan}
          strokeWidth={theme.overlay.bookRing * 1.5}
        />
      ))}
    </g>
  );
}
