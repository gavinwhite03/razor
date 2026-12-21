import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { Board } from "./board/Board";
import { SharpnessTrack } from "./charts/SharpnessTrack";
import { Controls } from "./Controls";
import { useKeyboard } from "./hooks/useKeyboard";
import { useReducedMotion } from "./hooks/useMediaQuery";
import { usePlayback } from "./hooks/usePlayback";
import { BookExit } from "./overlays/BookExit";
import { DangerWash } from "./overlays/DangerWash";
import { LabelPanel } from "./overlays/LabelPanel";
import { LastMove } from "./overlays/LastMove";
import { OverlayToggles } from "./overlays/OverlayToggles";
import { PlayerCard } from "./overlays/PlayerCard";
import { Spotlight, SpotlightLabel } from "./overlays/Spotlight";
import { TargetNotes } from "./overlays/TargetNotes";
import { TargetPawns, TargetSquares } from "./overlays/TargetsLayer";
import { ThreatArrow } from "./overlays/ThreatArrow";
import { TileCard } from "./overlays/Tiles";
import { WinBar } from "./overlays/WinBar";
import { ColorContext } from "./colors";
import { directGame, isSpotlight } from "./director";
import { sharpnessSeries } from "./charts/sharpness";
import { findTargets, targetKey } from "./board/targets";
import { BOARD_OVERLAYS, OVERLAYS, palettes, theme, type OverlayKey } from "./theme";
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
 * and labels, and a sharpness track that doubles as the scrubber. Self-contained: imports only
 * React and files inside razor/.
 */
export function RazorPlayer({ analysis, autoplay = false, initialPly = 0, defaultOverlays, colorScheme = "dark" }: RazorPlayerProps) {
  const c = palettes[colorScheme];
  const { meta, plies } = analysis;
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);

  const [overlays, setOverlays] = useState<Record<OverlayKey, boolean>>(() => ({
    ...(Object.fromEntries(OVERLAYS.map((o) => [o.key, o.defaultOn])) as Record<OverlayKey, boolean>),
    ...defaultOverlays,
  }));
  const on = overlays;
  const [rating, setRating] = useState<Rating>(theme.findability.defaultRating);

  // Broadcast mode: the director picks at most one board story per position (director.ts).
  // Manual mode (Broadcast chip off): each board overlay shows whenever its data exists.
  // Picks depend on the Human odds rating: the spotlight only runs on only-moves that are hard to find.
  const picks = useMemo(() => directGame(analysis, rating), [analysis, rating]);
  const sharpness = useMemo(() => sharpnessSeries(plies), [plies]);
  const isSpot = useCallback(
    (i: number) => {
      if (on.broadcast) return picks[i]?.kind === "spotlight";
      const p = plies[i];
      return on.spotlight && !!p && isSpotlight(p, rating);
    },
    [on.broadcast, on.spotlight, picks, plies, rating],
  );
  const bookIndex = analysis.meta.book_exit.ply != null ? analysis.meta.book_exit.ply + 1 : -1;
  const isBook = useCallback(
    (i: number) => (on.broadcast ? picks[i]?.kind === "book" : on.book && i === bookIndex),
    [on.broadcast, on.book, picks, bookIndex],
  );
  // Autoplay holds on moments worth reading: the spotlight and the out-of-book moment.
  const holdAt = useCallback((i: number) => isSpot(i) || isBook(i), [isSpot, isBook]);

  const pb = usePlayback(analysis, { initial: initialPly, autoplay: autoplay && !reducedMotion, holdAt });
  useKeyboard(rootRef, pb);

  const { index, last } = pb;
  const ply = index < last ? plies[index] : null; // null = final position
  const prev = index > 0 ? plies[index - 1] : null; // the move that led here
  const fen = ply ? ply.fen : meta.final_fen;
  const winWhite = ply ? ply.win_white : meta.final_win_white;
  const toMove = ply?.side ?? (prev?.side === "w" ? "b" : "w");
  const clock = meta.has_clocks ? (ply ?? prev)?.clock ?? null : null;
  const spotlight = !!ply && isSpot(index);
  const story = on.broadcast ? picks[index] : null;
  // Broadcast graphics are keyed by position so each one plays its entrance animation afresh,
  // even when the same kind of graphic was already up on the previous position. In manual mode
  // overlays stay mounted between positions, so the board does not re-animate on every step.
  const k = on.broadcast ? index : undefined;
  const dangerLayer = !ply
    ? null
    : on.broadcast
      ? story?.kind === "danger"
        ? <DangerWash key={k} ply={ply} sides={[story.side!]} hanging={[]} />
        : story?.kind === "hanging"
          ? <DangerWash key={k} ply={ply} sides={[]} hanging={story.squares} />
          : null
      : on.danger
        ? <DangerWash ply={ply} />
        : null;
  // Targets (pure FEN geometry, independent of the broadcast director), for every position at
  // once so each weakness knows the position it first appeared at: births[i] maps a weakness to
  // where its current unbroken run began. The board flashes it only there (TargetsLayer).
  const targetSeries = useMemo(() => {
    if (!on.targets) return null;
    const fens = [...plies.map((p) => p.fen), meta.final_fen];
    const all = fens.map(findTargets);
    const births: Map<string, number>[] = [];
    all.forEach((ts, i) => {
      births.push(new Map(ts.map((t) => [targetKey(t), births[i - 1]?.get(targetKey(t)) ?? i])));
    });
    return { all, births };
  }, [on.targets, plies, meta.final_fen]);
  const targets = targetSeries ? { list: targetSeries.all[index], births: targetSeries.births[index] } : null;
  const showThreat = !!ply && (on.broadcast ? story?.kind === "threat" : on.threat && !spotlight);

  // Opening so far (it narrows as theory deepens), and whether the game has left book yet.
  const opening = ply ? ply.opening : meta.opening;
  const exitPly = meta.book_exit.ply;
  const outOfBook = exitPly != null && index > exitPly;

  const moveText = prev ? `${Math.floor((index - 1) / 2) + 1}${prev.side === "w" ? "." : "..."} ${prev.san}` : "Start";

  // Theme values exposed to razor.css as CSS custom properties.
  const cssVars = {
    "--r-bg": c.bg,
    "--r-ink": c.ink,
    "--r-muted": c.muted,
    "--r-hairline": c.hairline,
    "--r-alarm": c.alarm,
    "--r-target": c.target,
    "--r-calm": c.calm,
    "--r-surface": c.surface,
    "--r-win-black": c.winBlack,
    "--r-piece-white": c.pieceWhite,
    "--r-piece-black": c.pieceBlack,
    "--r-board-ink": c.boardInk,
    "--r-serif": theme.font.serif,
    "--r-sans": theme.font.sans,
    "--r-display": theme.font.display,
    "--t-card": c.tileCard,
    "--t-paper": c.tilePaper,
    "--t-fill": c.tileFill,
    "--t-text": c.tileText,
    "--t-ink": c.tileBorder,
    "--t-tile-shadow": c.tileShadow,
    "--t-card-shadow": c.tileCardShadow,
    "--t-border": `${theme.tiles.border}px`,
    "--t-radius": `${theme.tiles.radius}px`,
    "--t-shadow": `${theme.tiles.shadow}px`,
    "--t-stroke": `${theme.tiles.numberStroke}px`,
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
              danger: dangerLayer,
              lastMove: prev ? <LastMove uci={prev.uci} /> : null,
              targetSquares: targets ? <TargetSquares targets={targets.list} births={targets.births} /> : null,
              targetPawns: targets ? <TargetPawns targets={targets.list} births={targets.births} /> : null,
              threat: showThreat && ply ? <ThreatArrow key={k} ply={ply} /> : null,
              // The spotlight slot holds the one-off "moment" graphics: only-move or out-of-book.
              spotlight: spotlight && ply ? <Spotlight key={k} ply={ply} /> : isBook(index) && prev ? <BookExit key={k} uci={prev.uci} /> : null,
              labels: spotlight && ply?.label ? <SpotlightLabel key={k} label={ply.label} /> : null,
            }}
          />
          {targets && <TargetNotes targets={targets.list} births={targets.births} index={index} opening={opening} />}
        </div>

        <div className="razor-side">
          <div className="razor-cell razor-players razor-tiles">
            <PlayerCard player={meta.black} side="b" toMove={toMove === "b" && !!ply} clock={clock} />
            <PlayerCard player={meta.white} side="w" toMove={toMove === "w" && !!ply} clock={clock} />
          </div>
          {on.winBar && (
            <div className="razor-cell razor-cell-win">
              <TileCard badge="01" title="Win probability" frame={false}>
                <WinBar winWhite={winWhite} />
              </TileCard>
            </div>
          )}
          <div className="razor-cell razor-cell-labels">
            <TileCard badge="02" title="This position" frame={false}>
            <LabelPanel ply={ply} sharpness={ply ? sharpness[index].value : null} showSpotlight={spotlight} showFindability={on.findability} rating={rating} onRating={setRating} />
            </TileCard>
          </div>
          <div className="razor-cell razor-cell-chips">
            <TileCard badge="03" title="Overlays" frame={false}>
              <OverlayToggles
                on={on}
                onToggle={(k) => setOverlays((o) => ({ ...o, [k]: !o[k] }))}
                hidden={on.broadcast ? BOARD_OVERLAYS : []}
              />
            </TileCard>
          </div>
        </div>

        <div className="razor-timeline">
          <div className="razor-move-readout" aria-live="off">
            <span className="razor-move">{moveText}</span>
            <span className="razor-eyebrow razor-move-count">
              Ply {index} / {last}
            </span>
          </div>
          {opening && (
            <p className="razor-opening">
              <span className="razor-eco">{opening.eco}</span> {opening.name}
              {outOfBook && <span className="razor-book-tag"> · Out of book</span>}
            </p>
          )}
          <SharpnessTrack analysis={analysis} index={index} onSeek={(i) => { pb.pause(); pb.setIndex(i); }} show={on.sharpness} />
          <Controls pb={pb} hasTurningPoints={analysis.turning_points.length > 0} />
        </div>
      </div>
    </section>
    </ColorContext.Provider>
  );
}
