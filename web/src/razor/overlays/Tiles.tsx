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
