import type { ReactNode } from "react";

/**
 * The dropdown card shared by the panels below the board (Opening, Middlegame, Targets): a
 * sticker header row that toggles a body. The open state belongs to the caller (RazorPlayer),
 * so a panel can open or fold itself as the game moves on and still respect the viewer's click.
 */

const Chevron = () => (
  // Points down when closed, flips up when open (CSS rotate on .is-open).
  <svg className="razor-chevron" viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
    <path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** One dropdown: a sticker header row (badge, title, extras, chevron) and a body when open. */
export function Drop({
  id,
  label,
  badge,
  title,
  extra,
  open,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  badge: string;
  title: string;
  extra?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className={`razor-tiles razor-guide razor-anim-rise${open ? " is-open" : ""}`} aria-label={label}>
      <button type="button" className="razor-guide-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="razor-badge">{badge}</span>
        <span className="razor-guide-name">{title}</span>
        {extra}
        <Chevron />
      </button>
      {open && (
        <div id={id} className="razor-guide-body">
          {children}
        </div>
      )}
    </section>
  );
}
