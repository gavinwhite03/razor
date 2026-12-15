import { OVERLAYS, type OverlayKey } from "../theme";

/** Overlay on/off chips (HANDOFF 9.2). `hidden` removes chips that don't apply (e.g. pressure on mobile). */
export function OverlayToggles({
  on,
  onToggle,
  hidden = [],
}: {
  on: Record<OverlayKey, boolean>;
  onToggle: (k: OverlayKey) => void;
  hidden?: OverlayKey[];
}) {
  return (
    <div className="razor-chips" role="group" aria-label="Overlays">
      {OVERLAYS.filter((o) => !hidden.includes(o.key)).map((o) => (
        <button key={o.key} type="button" className="razor-chip" aria-pressed={on[o.key]} onClick={() => onToggle(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
