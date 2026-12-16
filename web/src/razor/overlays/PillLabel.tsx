import { useColors } from "../colors";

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
