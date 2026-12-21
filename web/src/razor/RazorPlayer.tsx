import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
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
import { OpeningGuide } from "./overlays/OpeningGuide";
import { EvalBar } from "./overlays/EvalBar";
import { Legend } from "./overlays/Legend";
import { PlanBanner, PlanRings } from "./overlays/PlanPlayed";
import { planSeries } from "./openings/plans";
import { guideFor } from "./openings/guide";
import { TargetLabels, TargetPawns, TargetSquares } from "./overlays/TargetsLayer";
import { ThreatArrow, threatPill } from "./overlays/ThreatArrow";
import { THREAT_LABEL, threatKind } from "./board/threatKind";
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
/** One board animation in a position's sequence (see phasesAt). */
type Phase = "spotlight" | "book" | "danger" | "plan" | "targets" | "threat";
/** Animations that hold autoplay even when alone (danger and threat show on many moves). */
const HELD: Phase[] = ["spotlight", "book", "plan", "targets"];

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
  // Opening plans the game carries out (openings/plans.ts); each one gets a banner over the board.
  const plans = useMemo(() => (on.opening ? planSeries(analysis) : null), [on.opening, analysis]);
  const hasPlan = useCallback((i: number) => !!plans && plans.events[i].length > 0, [plans]);
  // A weakness on a square that had none at the previous position (its mark flashes, its note
  // rises in). A square only switching kind (hole <-> outpost as a pawn comes and goes) still
  // flashes but does not hold the replay.
  const newTarget = useCallback(
    (i: number) => {
      if (!targetSeries || i === 0) return false;
      const before = new Set(targetSeries.all[i - 1].map((t) => `${t.owner}-${t.sq}`));
      return targetSeries.all[i].some((t) => !before.has(`${t.owner}-${t.sq}`));
    },
    [targetSeries],
  );
  // The board's animations at position i, in the order they play. Only one is on the board at
  // a time: the director's story (or, in manual mode, the only-move / out-of-book moment), then
  // a plan played, then new targets, and the threat last so it stays up as the move is played.
  // Each position's threat, if it is one worth drawing, and what kind (board/threatKind.ts).
  const threatKinds = useMemo(
    () => plies.map((p, i) => (p.threat ? threatKind(p.fen, p.threat.uci, plies[i - 1]?.uci ?? null, p.threat.san) : null)),
    [plies],
  );
  const threatAt = useCallback(
    (i: number) =>
      i < plies.length && (on.broadcast ? picks[i]?.kind === "threat" : on.threat && !isSpot(i) && !!threatKinds[i]),
    [on.broadcast, on.threat, picks, plies.length, isSpot, threatKinds],
  );
  const phasesAt = useCallback(
    (i: number): Phase[] => {
      const out: Phase[] = [];
      if (i < plies.length && isSpot(i)) out.push("spotlight");
      else if (isBook(i)) out.push("book");
      if (on.broadcast && (picks[i]?.kind === "danger" || picks[i]?.kind === "hanging")) out.push("danger");
      if (hasPlan(i)) out.push("plan");
      if (newTarget(i)) out.push("targets");
      if (threatAt(i)) out.push("threat");
      return out;
    },
    [plies.length, isSpot, isBook, on.broadcast, picks, hasPlan, newTarget, threatAt],
  );
  // Autoplay waits for the whole sequence: phaseMs per animation, animationHoldMs for the last.
  // A lone danger or threat (they show on many moves) does not hold the replay.
  const holdFor = useCallback(
    (i: number) => {
      const ps = phasesAt(i);
      if (!ps.some((p) => HELD.includes(p)) && ps.length < 2) return 0;
      return (ps.length - 1) * theme.playback.phaseMs + theme.playback.animationHoldMs;
    },
    [phasesAt],
  );

  const pb = usePlayback(analysis, { initial: initialPly, autoplay: autoplay && !reducedMotion, holdFor });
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
  // Which animation is on the board now: phases cycle every phaseMs, stopping on the last.
  // The step is stored with its position so a new position starts at phase 0 on its first render.
  const phases = phasesAt(index);
  const [step, setStep] = useState({ index, n: 0 });
  const phaseKey = phases.join(",");
  useEffect(() => {
    setStep({ index, n: 0 });
    const count = phaseKey ? phaseKey.split(",").length : 0;
    if (count < 2) return;
    let n = 0;
    const t = window.setInterval(() => {
      n += 1;
      setStep({ index, n });
      if (n >= count - 1) window.clearInterval(t);
    }, theme.playback.phaseMs);
    return () => window.clearInterval(t);
  }, [index, phaseKey, pb.playing]); // resuming replays the sequence from the start
  const phaseN = step.index === index ? Math.min(step.n, Math.max(0, phases.length - 1)) : 0;
  const active: Phase | null = phases[phaseN] ?? null;
  const lastPhase = phaseN === phases.length - 1;
  // Paused, the move's animations all stay on the board together, for analysis; playing, they
  // take turns. (razor-frozen holds the ones that would otherwise fade, see razor.css.)
  const paused = !pb.playing;
  const shows = (p: Phase) => (paused ? phases.includes(p) : active === p);
  const showThreat = shows("threat");
  // Where the viewer has dragged the plan card to (paused only), kept from move to move.
  const [planOffset, setPlanOffset] = useState({ x: 0, y: 0 });
  // Broadcast graphics are keyed by position so each one plays its entrance animation afresh,
  // even when the same kind of graphic was already up on the previous position. In manual mode
  // overlays stay mounted between positions, so the board does not re-animate on every step.
  const k = on.broadcast ? index : undefined;
  const dangerLayer = !ply
    ? null
    : on.broadcast
      ? !shows("danger")
        ? null
        : story?.kind === "danger"
        ? <DangerWash key={k} ply={ply} sides={[story.side!]} hanging={[]} />
        : story?.kind === "hanging"
          ? <DangerWash key={k} ply={ply} sides={[]} hanging={story.squares} />
          : null
      : on.danger
        ? <DangerWash ply={ply} />
        : null;
  const targets = targetSeries ? { list: targetSeries.all[index], births: targetSeries.births[index] } : null;

  // Opening so far (it narrows as theory deepens), and whether the game has left book yet.
  const opening = ply ? ply.opening : meta.opening;
  const exitPly = meta.book_exit.ply;
  // The opening guide is open while the opening is the story (until collapseAfterPly or the
  // book exit, whichever is later), then folds away. A click overrides that until the game
  // crosses the boundary again.
  const guideAutoOpen = index <= Math.max(theme.openingGuide.collapseAfterPly, bookIndex);
  const [guideChoice, setGuideChoice] = useState<boolean | null>(null);
  useEffect(() => setGuideChoice(null), [guideAutoOpen]);
  const guideOpen = guideChoice ?? guideAutoOpen;
  const planEvents = plans && shows("plan") ? plans.events[index] : [];
  // Target flashes: only weaknesses new at this position, and only during the targets phase.
  const freshTargets = targets && shows("targets") ? targets.list.filter((t) => targets.births.get(targetKey(t)) === index) : [];
  const outOfBook = exitPly != null && index > exitPly;

  const moveText = prev ? `${Math.floor((index - 1) / 2) + 1}${prev.side === "w" ? "." : "..."} ${prev.san}` : "Start";

  // Theme values exposed to razor.css as CSS custom properties.
  const cssVars = {
    "--r-bg": c.bg,
    "--r-ink": c.ink,
    "--r-muted": c.muted,
    "--r-hairline": c.hairline,
    "--r-alarm": c.alarm,
    "--r-target-w": c.targetWhite,
    "--r-target-b": c.targetBlack,
    "--r-plan": c.plan,
    "--r-plan-text": c.planText,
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
    "--r-evalbar": `${theme.evalBar.width}px`,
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
          <div className="razor-board-row">
          {on.evalBar && <EvalBar winWhite={winWhite} />}
          <div className={`razor-board-stage${paused ? " razor-frozen" : ""}`}>
          {planEvents.length > 0 && (
            <PlanBanner
              key={`${index}-${paused}`}
              events={planEvents}
              ms={lastPhase ? theme.anim.plan.bannerMs : theme.playback.phaseMs - 150}
              card={paused ? { offset: planOffset, onMove: setPlanOffset } : undefined}
            />
          )}
          <Board
            fen={fen}
            lastMoveUci={prev?.uci}
            animate={!reducedMotion}
            positionKey={index}
            layers={{
              danger: dangerLayer,
              lastMove: prev ? <LastMove uci={prev.uci} /> : null,
              targetSquares: freshTargets.length ? <TargetSquares targets={freshTargets} births={targets!.births} /> : null,
              targetPawns: freshTargets.length ? <TargetPawns targets={freshTargets} births={targets!.births} /> : null,
              targetLabels: freshTargets.length ? (
                <TargetLabels targets={freshTargets} births={targets!.births} avoid={showThreat && threatKinds[index] ? [threatPill(ply, THREAT_LABEL[threatKinds[index]!])].filter((p) => p !== null) : []} />
              ) : null,
              threat: showThreat && ply && threatKinds[index] ? <ThreatArrow key={k} ply={ply} label={THREAT_LABEL[threatKinds[index]!]} /> : null,
              // The spotlight slot holds the one-off "moment" graphics: only-move or out-of-book.
              spotlight: shows("spotlight") && ply ? <Spotlight key={k} ply={ply} /> : shows("book") && prev ? <BookExit key={k} uci={prev.uci} /> : null,
              labels: shows("spotlight") && ply?.label ? <SpotlightLabel key={k} label={ply.label} /> : null,
              plan: planEvents.length > 0 ? <PlanRings key={index} events={planEvents} /> : null,
            }}
          />
          </div>
          </div>
          <Legend on={on} />
          {/* Guide first, targets under it: once the guide folds away, the weaknesses lead. */}
          {on.opening && opening && (
            <OpeningGuide
              key={guideFor(opening.name)?.key}
              opening={opening}
              open={guideOpen}
              onToggle={() => setGuideChoice(!guideOpen)}
              plans={plans}
              index={index}
            />
          )}
          {targets && <TargetNotes holdNew={!paused && phases.includes("targets") && phases.indexOf("targets") > phaseN} targets={targets.list} births={targets.births} index={index} opening={opening} />}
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
