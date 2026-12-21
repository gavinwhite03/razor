import type { ReactNode } from "react";
import { useCountUp } from "../hooks/useCountUp";

/**
 * Sticker-style stat tiles: a card (outer frame + inner panel, numbered badge and title) holding
 * chunky bordered tiles with hard offset shadows. Colours and sizes come from theme.ts via the
 * --t-* CSS variables set in RazorPlayer; layout lives in razor.css ("Stat tiles").
 */
export function TileCard({
  badge,
  title,
  frame = true,
  children,
}: {
  badge: string;
  title: string;
  /** false: no outer card or inner panel, just the header and tiles on the page. */
  frame?: boolean;
  children: ReactNode;
}) {
  const head = (
    <header className="razor-tilecard-head">
      <span className="razor-badge" aria-hidden="true">{badge}</span>
      <h3>{title}</h3>
    </header>
  );
  if (!frame) {
    return (
      <section className="razor-tiles razor-tilegroup" aria-label={title}>
        {head}
        {children}
      </section>
    );
  }
  return (
    <section className="razor-tiles razor-tilecard" aria-label={title}>
      <div className="razor-tilecard-inner">
        {head}
        {children}
      </div>
    </section>
  );
}

/** A whole number that counts up to its value (see useCountUp). */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const shown = useCountUp(value);
  return (
    <>
      {Math.round(shown)}
      {suffix}
    </>
  );
}

/**
 * Small icons for the stat tiles, drawn with the tile outline colour (currentColor) and an
 * accent fill, in the same chunky outlined style as the tiles.
 */
export function SharpIcon() {
  // A razor blade: rounded blade with the centre slot, cut by a diagonal edge highlight.
  return (
    <svg viewBox="0 0 32 32" className="razor-tile-icon" aria-hidden="true">
      <rect x="4" y="9" width="24" height="14" rx="3" className="razor-icon-fill" stroke="currentColor" strokeWidth="2.5" />
      <rect x="10" y="14" width="12" height="4" rx="2" fill="currentColor" />
      <path d="M4 13 h3 M25 13 h3 M4 19 h3 M25 19 h3" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function HumanIcon() {
  // Head and shoulders.
  return (
    <svg viewBox="0 0 32 32" className="razor-tile-icon" aria-hidden="true">
      <circle cx="16" cy="11" r="6" className="razor-icon-fill" stroke="currentColor" strokeWidth="2.5" />
      <path d="M5 28 c0-6.5 5-10 11-10 s11 3.5 11 10 z" className="razor-icon-fill" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
