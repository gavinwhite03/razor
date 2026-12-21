import { useColors } from "../colors";

/** Small rounded label drawn inside the board SVG. */
/** Width PillLabel draws for a text (the same rough estimate), for callers that lay pills out. */
export const pillWidth = (text: string) => text.length * 8.4 + 18;

export function PillLabel({
  x,
  y,
  text,
  anchor = "start",
  tone = "ink",
  fill,
  textColor = "#fff",
}: {
  x: number;
  y: number;
  text: string;
  anchor?: "start" | "end" | "middle";
  tone?: "ink" | "alarm";
  /** Custom pill colour (overrides tone), and the text colour to read on it. */
  fill?: string;
  textColor?: string;
}) {
  const c = useColors();
  const width = pillWidth(text); // rough text width for the label font size
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return (
    <g className="razor-pill-svg">
      <rect x={left} y={y - 14} width={width} height={26} rx={13} fill={fill ?? (tone === "alarm" ? c.alarm : c.boardPill)} />
      <text x={left + width / 2} y={y} dy="0.35em" textAnchor="middle" fill={textColor} className="razor-pill-text">
        {text}
      </text>
    </g>
  );
}
