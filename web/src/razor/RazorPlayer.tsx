import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Board } from "./board/Board";
import { TensionTrack } from "./charts/TensionTrack";
import { Controls } from "./Controls";
import { useKeyboard } from "./hooks/useKeyboard";
import { useMediaQuery, useReducedMotion } from "./hooks/useMediaQuery";
import { usePlayback } from "./hooks/usePlayback";
import { DangerWash } from "./overlays/DangerWash";
import { LabelPanel } from "./overlays/LabelPanel";
import { LastMove } from "./overlays/LastMove";
import { OverlayToggles } from "./overlays/OverlayToggles";
import { PlayerCard } from "./overlays/PlayerCard";
import { PressureNetwork } from "./overlays/PressureNetwork";
import { Spotlight, SpotlightLabel } from "./overlays/Spotlight";
import { ThreatArrow } from "./overlays/ThreatArrow";
import { WinBar } from "./overlays/WinBar";
import { ColorContext } from "./colors";
import { OVERLAYS, palettes, SPOTLIGHT_LABELS, theme, type OverlayKey } from "./theme";
import type { GameAnalysis } from "./types/gameAnalysis";
import "./razor.css";

export interface RazorPlayerProps {
  analysis: GameAnalysis;
  autoplay?: boolean;
  initialPly?: number;
  defaultOverlays?: Partial<Record<OverlayKey, boolean>>;
  /** Colour scheme for the whole player. */
  colorScheme?: "light" | "dark";
}

type Rating = (typeof theme.findability.ratings)[number];

/**
 * The Razor player (HANDOFF 9.2): board with overlays, side panel with player cards, win bar
 * and labels, and a tension track that doubles as the scrubber. Self-contained: imports only
 * React and files inside razor/.
 */
export function RazorPlayer({ analysis, autoplay = false, initialPly = 0, defaultOverlays, colorScheme = "dark" }: RazorPlayerProps) {
  const c = palettes[colorScheme];
  const { meta, plies } = analysis;
  const reducedMotion = useReducedMotion();
  const isMobile = useMediaQuery(`(max-width: ${theme.mobileBreakpoint}px)`);
  const rootRef = useRef<HTMLElement>(null);

  const [overlays, setOverlays] = useState<Record<OverlayKey, boolean>>(() => ({
    ...(Object.fromEntries(OVERLAYS.map((o) => [o.key, o.defaultOn])) as Record<OverlayKey, boolean>),
    ...defaultOverlays,
  }));
  const on = useMemo(() => ({ ...overlays, pressure: overlays.pressure && !isMobile }), [overlays, isMobile]);
  const [rating, setRating] = useState<Rating>(theme.findability.defaultRating);

  const pb = usePlayback(analysis, { initial: initialPly, autoplay: autoplay && !reducedMotion, spotlightOn: on.spotlight });
  useKeyboard(rootRef, pb);

  const { index, last } = pb;
  const ply = index < last ? plies[index] : null; // null = final position
  const prev = index > 0 ? plies[index - 1] : null; // the move that led here
  const fen = ply ? ply.fen : meta.final_fen;
  const winWhite = ply ? ply.win_white : meta.final_win_white;
  const toMove = ply?.side ?? (prev?.side === "w" ? "b" : "w");
  const clock = meta.has_clocks ? (ply ?? prev)?.clock ?? null : null;
  const spotlight = on.spotlight && !!ply?.label && SPOTLIGHT_LABELS.includes(ply.label);

  const moveText = prev ? `${Math.floor((index - 1) / 2) + 1}${prev.side === "w" ? "." : "..."} ${prev.san}` : "Start";

  // Theme values exposed to razor.css as CSS custom properties.
  const cssVars = {
    "--r-bg": c.bg,
    "--r-ink": c.ink,
    "--r-muted": c.muted,
    "--r-hairline": c.hairline,
    "--r-alarm": c.alarm,
    "--r-calm": c.calm,
    "--r-surface": c.surface,
    "--r-win-black": c.winBlack,
    "--r-piece-white": c.pieceWhite,
    "--r-piece-black": c.pieceBlack,
    "--r-board-ink": c.boardInk,
    "--r-serif": theme.font.serif,
    "--r-sans": theme.font.sans,
    "--r-dur": `${theme.motion.durationMs}ms`,
    "--r-ease": theme.motion.easing,
    "--r-board": `${theme.board.size}px`,
  } as CSSProperties;

  return (
    <ColorContext.Provider value={c}>
    <section
      ref={rootRef}
      className={`razor razor-${colorScheme}${reducedMotion ? " razor-reduced" : ""}`}
      style={cssVars}
      aria-label={`Razor player: ${meta.white.name} vs ${meta.black.name}`}
    >
      <div className="razor-layout">
        <div className="razor-board-wrap">
          <Board
            fen={fen}
            lastMoveUci={prev?.uci}
            animate={!reducedMotion}
            positionKey={index}
            layers={{
              danger: on.danger && ply ? <DangerWash ply={ply} /> : null,
              pressure: on.pressure && ply ? <PressureNetwork ply={ply} /> : null,
              lastMove: prev ? <LastMove uci={prev.uci} /> : null,
              threat: on.threat && ply && !spotlight ? <ThreatArrow ply={ply} /> : null,
              spotlight: spotlight && ply ? <Spotlight ply={ply} /> : null,
              labels: spotlight && ply?.label ? <SpotlightLabel label={ply.label} /> : null,
            }}
          />
        </div>

        <div className="razor-side">
          <div className="razor-cell razor-players">
            <PlayerCard player={meta.black} side="b" toMove={toMove === "b" && !!ply} clock={clock} />
            <PlayerCard player={meta.white} side="w" toMove={toMove === "w" && !!ply} clock={clock} />
          </div>
          {on.winBar && (
            <div className="razor-cell razor-cell-win">
              <span className="razor-eyebrow">Win probability</span>
              <WinBar winWhite={winWhite} />
            </div>
          )}
          <div className="razor-cell razor-cell-labels">
            <span className="razor-eyebrow">This position</span>
            <LabelPanel ply={ply} showSpotlight={on.spotlight} showFindability={on.findability} rating={rating} onRating={setRating} />
          </div>
          <div className="razor-cell razor-cell-chips">
            <span className="razor-eyebrow">Overlays</span>
            <OverlayToggles
              on={on}
              onToggle={(k) => setOverlays((o) => ({ ...o, [k]: !o[k] }))}
              hidden={isMobile ? ["pressure"] : []}
            />
            {meta.model_is_placeholder && <p className="razor-note">Risk from a placeholder model.</p>}
          </div>
        </div>

        <div className="razor-timeline">
          <div className="razor-move-readout" aria-live="off">
            <span className="razor-move">{moveText}</span>
            <span className="razor-eyebrow razor-move-count">
              Ply {index} / {last}
            </span>
          </div>
          <TensionTrack analysis={analysis} index={index} onSeek={(i) => { pb.pause(); pb.setIndex(i); }} showTension={on.tension} />
          <Controls pb={pb} hasTurningPoints={analysis.turning_points.length > 0} />
        </div>
      </div>
    </section>
    </ColorContext.Provider>
  );
}
