import type { ReactNode } from "react";
import type { Playback } from "./hooks/usePlayback";
import { theme } from "./theme";

/**
 * Transport controls (HANDOFF 9.2): sticker-style buttons like the stat tiles (razor-tiles),
 * each with an accessible name. Play/pause is the blue accent button.
 */
export function Controls({ pb, hasTurningPoints }: { pb: Playback; hasTurningPoints: boolean }) {
  const go = (fn: () => void) => () => {
    pb.pause();
    fn();
  };
  return (
    <div className="razor-controls razor-tiles">
      <div className="razor-transport" role="group" aria-label="Playback">
        <IconButton label="Jump to start" hint="Home" disabled={pb.index === 0} onClick={go(() => pb.setIndex(0))}>
          <path d="M6 5v14M19 5l-9 7 9 7z" />
        </IconButton>
        <IconButton label="Step back" hint="←" disabled={pb.index === 0} onClick={go(() => pb.step(-1))}>
          <path d="M16 5l-9 7 9 7z" />
        </IconButton>
        <IconButton label={pb.playing ? "Pause" : "Play"} hint="Space" primary onClick={pb.toggle}>
          {pb.playing ? <path d="M8 5v14M16 5v14" /> : <path d="M8 5l11 7-11 7z" />}
        </IconButton>
        <IconButton label="Step forward" hint="→" disabled={pb.index === pb.last} onClick={go(() => pb.step(1))}>
          <path d="M8 5l9 7-9 7z" />
        </IconButton>
        <IconButton label="Jump to end" hint="End" disabled={pb.index === pb.last} onClick={go(() => pb.setIndex(pb.last))}>
          <path d="M18 5v14M5 5l9 7-9 7z" />
        </IconButton>
        <button type="button" className="razor-pill" onClick={go(pb.nextTurningPoint)} disabled={!hasTurningPoints} title="Next key moment (T)">
          Next key moment
        </button>
      </div>
      <div className="razor-segmented" role="group" aria-label="Playback speed">
        {theme.playback.speeds.map((s) => (
          <button key={s} type="button" aria-pressed={pb.speed === s} onClick={() => pb.setSpeed(s)}>
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}

function IconButton({
  label,
  hint,
  primary,
  disabled,
  onClick,
  children,
}: {
  label: string;
  hint: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`razor-icon-btn${primary ? " is-primary" : ""}`}
      aria-label={label}
      title={`${label} (${hint})`}
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
        <g fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
          {children}
        </g>
      </svg>
    </button>
  );
}
