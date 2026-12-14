import { useState } from "react";
import { Board } from "./board/Board";
import { theme } from "./theme";
import type { GameAnalysis } from "./types/gameAnalysis";

export interface RazorPlayerProps {
  analysis: GameAnalysis;
  autoplay?: boolean; // M2
  initialPly?: number;
}

/** M0: static board with a plain ply scrubber. Overlays, controls and autoplay land in M2. */
export function RazorPlayer({ analysis, initialPly = 0 }: RazorPlayerProps) {
  const { meta, plies } = analysis;
  // ply index N shows the position BEFORE plies[N]; N === plies.length is the final position.
  const [ply, setPly] = useState(Math.min(initialPly, plies.length));
  const fen = ply < plies.length ? plies[ply].fen : meta.final_fen;
  const lastMove = ply > 0 ? plies[ply - 1] : null;

  return (
    <section aria-label="Razor game player" style={{ fontFamily: theme.font.sans }}>
      <p style={{ margin: "0 0 12px", color: theme.color.muted }}>
        {meta.white.name} vs {meta.black.name} · {meta.event} · {meta.result}
      </p>
      <Board fen={fen} />
      <div style={{ maxWidth: theme.board.size, marginTop: 12 }}>
        <input
          type="range"
          min={0}
          max={plies.length}
          value={ply}
          onChange={(e) => setPly(Number(e.target.value))}
          aria-label="Move"
          style={{ width: "100%" }}
        />
        <p style={{ margin: 0, fontVariantNumeric: "tabular-nums", color: theme.color.muted }}>
          Ply {ply} of {plies.length}
          {lastMove && ` · last move ${lastMove.san}`}
        </p>
      </div>
    </section>
  );
}
