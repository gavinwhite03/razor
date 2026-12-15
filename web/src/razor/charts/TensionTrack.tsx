import { scaleLinear } from "d3-scale";
import { useColors } from "../colors";
import { area, curveMonotoneX } from "d3-shape";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { theme } from "../theme";
import type { GameAnalysis } from "../types/gameAnalysis";

/**
 * Tension track (HANDOFF 5.6): an area chart of tension across the whole game that doubles as
 * the move scrubber. Click or drag anywhere to jump; ←/→ (handled by useKeyboard) step.
 *
 * How the D3 part works, for readers new to D3:
 *  - `scaleLinear` makes functions that map data values to pixels. `x(i)` turns a position
 *    index (0 .. number of plies) into a horizontal pixel; `y(t)` turns tension 0-100 into a
 *    vertical pixel (inverted, because SVG y grows downwards).
 *  - `area()` is a path generator: given points it returns an SVG path string `d` for a
 *    filled shape between a baseline (y0) and a line (y1). We only use D3 to compute numbers
 *    and strings; React renders the SVG elements. D3 never touches the DOM here.
 *  - `x.invert(px)` maps a pixel back to an index, which is how clicks become positions.
 */
export function TensionTrack({
  analysis,
  index,
  onSeek,
  showTension,
}: {
  analysis: GameAnalysis;
  index: number;
  onSeek: (i: number) => void;
  showTension: boolean;
}) {
  const c = useColors();
  const { plies, turning_points: turningPoints } = analysis;
  const last = plies.length;
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const height = theme.tension.trackHeight;
  const pad = { top: 8, bottom: 14, x: 6 };

  // Scales are recomputed only when the size or game changes (useMemo).
  const x = useMemo(() => scaleLinear().domain([0, last]).range([pad.x, Math.max(pad.x + 1, width - pad.x)]), [last, width, pad.x]);
  const y = useMemo(() => scaleLinear().domain([0, 100]).range([height - pad.bottom, pad.top]), [height, pad.bottom, pad.top]);

  // Points: one per position with ply data (the final position has none, so it repeats the last
  // tension to keep the shape flush with the right edge).
  const points = useMemo(() => [...plies.map((p, i) => [i, p.tension] as const), [last, plies[last - 1]?.tension ?? 0] as const], [plies, last]);

  // The area generator: x from the index, baseline at tension 0, top at the tension value.
  // curveMonotoneX smooths the line without overshooting peaks (no fake tension).
  const pathFor = useMemo(
    () =>
      area<readonly [number, number]>()
        .x((d) => x(d[0]))
        .y0(y(0))
        .y1((d) => y(d[1]))
        .curve(curveMonotoneX),
    [x, y],
  );
  const d = pathFor(points) ?? "";
  // Peaks: same shape but only where tension is high, drawn on top in the alarm colour.
  const peakD = pathFor.defined((p) => p[1] >= theme.tension.high)(points) ?? "";

  // Pointer scrubbing: capture the pointer so dragging outside the track keeps working.
  const dragging = useRef(false);
  const seekFromEvent = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onSeek(Math.round(x.invert(e.clientX - rect.left)));
  };

  const current = index < last ? plies[index] : null;
  const valueText = current
    ? `Before ${moveLabel(index, current.san, current.side)}, tension ${Math.round(current.tension)}`
    : "Final position";

  return (
    <div
      ref={ref}
      className="razor-track"
      role="slider"
      tabIndex={0}
      aria-label="Game timeline"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={valueText}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e);
      }}
      onPointerMove={(e) => dragging.current && seekFromEvent(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        {/* Hairline baseline */}
        <line x1={pad.x} x2={width - pad.x} y1={y(0)} y2={y(0)} stroke={c.hairline} />
        {showTension && (
          <>
            <path d={d} fill={c.ink} fillOpacity={0.12} stroke={c.ink} strokeOpacity={0.45} strokeWidth={1} />
            <path d={peakD} fill={c.alarm} fillOpacity={0.55} />
          </>
        )}
        {/* Turning points: short ticks under the baseline */}
        {turningPoints.map((tp) => (
          <line key={tp} x1={x(tp)} x2={x(tp)} y1={y(0) + 3} y2={y(0) + 10} stroke={c.ink} strokeWidth={2} />
        ))}
        {/* Current-position marker; the CSS transition on transform tweens it between plies */}
        <g className="razor-tween" style={{ transform: `translateX(${x(index)}px)` }}>
          <line x1={0} x2={0} y1={pad.top - 4} y2={y(0)} stroke={c.ink} strokeWidth={1.5} />
          <circle cx={0} cy={showTension && current ? y(current.tension) : y(0)} r={4.5} fill={c.ink} stroke={c.bg} strokeWidth={2} />
        </g>
      </svg>
    </div>
  );
}

function moveLabel(index: number, san: string, side: string) {
  const n = Math.floor(index / 2) + 1;
  return side === "w" ? `${n}. ${san}` : `${n}... ${san}`;
}

/** Element width via ResizeObserver, so the chart redraws when the layout changes. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(320); // replaced by the measured width on mount
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(120, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}
