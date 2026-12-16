import type { CSSProperties } from "react";

/**
 * Inline CSS custom properties read by the entrance keyframes in razor.css:
 *   --delay  when the element's animation starts (ms after the overlay appears)
 *   --dur    how long it runs
 *   --scale  how far a ring grows from / shrinks to (multiple of its starting size)
 * Keeping timings in theme.ts and passing them per element lets one set of keyframes serve
 * every overlay with different choreography.
 */
export function anim(delayMs: number, durMs: number, scale?: number): CSSProperties {
  const style: Record<string, string> = { "--delay": `${delayMs}ms`, "--dur": `${durMs}ms` };
  if (scale !== undefined) style["--scale"] = String(scale);
  return style as CSSProperties;
}
