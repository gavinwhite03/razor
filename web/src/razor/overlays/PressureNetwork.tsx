import { BOARD, squareCenter } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import type { Ply } from "../types/gameAnalysis";

/**
 * Pressure network (HANDOFF 5.10), like a football passing network: lines from each piece to
 * the enemy pieces it attacks (red) and the friendly pieces it defends (blue, fainter).
 * Line thickness is the source piece's weight. Off by default because it gets busy.
 */
export function PressureNetwork({ ply }: { ply: Ply }) {
  const c = useColors();
  const { attack, defend } = ply.pressure;
  const edge = (e: (typeof attack)[number], kind: "a" | "d") => {
    const [from, to, weight = 1] = e;
    const a = squareCenter(from);
    const b = squareCenter(to);
    return (
      <line
        key={`${kind}${from}${to}`}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={kind === "a" ? c.alarm : c.boardInk}
        strokeOpacity={kind === "a" ? theme.overlay.pressureAttackOpacity : theme.overlay.pressureDefendOpacity}
        strokeWidth={weight * theme.overlay.pressureWidthPerWeight}
        strokeLinecap="round"
        strokeDasharray={kind === "d" ? "6 5" : undefined} // dashed = defence, so it isn't colour-only
      />
    );
  };
  return (
    <g aria-hidden="true">
      {defend.map((e) => edge(e, "d"))}
      {attack.map((e) => edge(e, "a"))}
      <PillLabel x={BOARD - 8} y={BOARD - 22} text={`Edges ${attack.length + defend.length}`} anchor="end" />
    </g>
  );
}

/** Small rounded label drawn inside the board SVG. */
export function PillLabel({
  x,
  y,
  text,
  anchor = "start",
  tone = "ink",
}: {
  x: number;
  y: number;
  text: string;
  anchor?: "start" | "end" | "middle";
  tone?: "ink" | "alarm";
}) {
  const c = useColors();
  const width = text.length * 8.4 + 18; // rough text width for the label font size
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return (
    <g className="razor-pill-svg">
      <rect x={left} y={y - 14} width={width} height={26} rx={13} fill={tone === "alarm" ? c.alarm : c.boardPill} />
      <text x={left + width / 2} y={y} dy="0.35em" textAnchor="middle" fill="#fff" className="razor-pill-text">
        {text}
      </text>
    </g>
  );
}
