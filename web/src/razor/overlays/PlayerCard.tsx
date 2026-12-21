import { theme } from "../theme";
import { useColors } from "../colors";
import type { Clock, Player } from "../types/gameAnalysis";

/**
 * Player tile (sticker style, see Tiles.tsx). The side to move is the blue accent tile AND says
 * "to move", so colour is never the only signal. When the game has clocks, a ring shows the share of
 * starting time left (HANDOFF 5.11): red under 10% or under 30 s, with the time printed ("2:14").
 */
export function PlayerCard({ player, side, toMove, clock }: { player: Player; side: "w" | "b"; toMove: boolean; clock: Clock | null }) {
  const name = side === "w" ? "White" : "Black";
  return (
    <div role="group" className={`razor-player razor-tile${toMove ? " is-to-move is-accent" : ""}`} aria-label={`${name}: ${player.name}${toMove ? ", to move" : ""}`}>
      {clock ? <ClockRing seconds={clock[side]} base={clock.base} side={side} /> : <span className={`razor-dot razor-dot-${side}`} aria-hidden="true" />}
      {/* Name on its own line, rating and the "to move" sticker under it, so a narrow tile
          (clocks, mobile) never has to break the name. */}
      <span className="razor-player-id">
        <span className="razor-player-name">{player.name}</span>
        {(player.rating != null || toMove) && (
          <span className="razor-player-meta">
            {player.rating != null && <span className="razor-player-rating">{player.rating}</span>}
            {toMove && <span className="razor-to-move" aria-hidden="true">to move</span>}
          </span>
        )}
      </span>
      {clock && <span className="razor-clock-text">{formatClock(clock[side])}</span>}
    </div>
  );
}

function ClockRing({ seconds, base, side }: { seconds: number; base: number; side: "w" | "b" }) {
  const c = useColors();
  const r = 11;
  const circumference = 2 * Math.PI * r;
  const fraction = base > 0 ? Math.max(0, Math.min(1, seconds / base)) : 0;
  const low = fraction < theme.clock.lowFraction || seconds < theme.clock.lowSeconds;
  return (
    <svg width={28} height={28} viewBox="0 0 28 28" aria-hidden="true" className="razor-clock-ring">
      {/* Track and arc use the tile's text colour (currentColor), so the ring reads on both the
          dark tile and the blue to-move tile; only a low clock switches to the alarm red. */}
      <circle cx={14} cy={14} r={r} fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={3} />
      {/* The arc is a dashed stroke: dash length = fraction of the circumference.
          Rotated -90deg so it starts at 12 o'clock. */}
      <circle
        cx={14}
        cy={14}
        r={r}
        fill="none"
        stroke={low ? c.alarm : "currentColor"}
        strokeWidth={3}
        strokeDasharray={`${fraction * circumference} ${circumference}`}
        transform="rotate(-90 14 14)"
        className="razor-tween"
      />
      <circle cx={14} cy={14} r={5} fill={side === "w" ? c.pieceWhite : c.pieceBlack} stroke={c.tileBorder} strokeWidth={2} />
    </svg>
  );
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
