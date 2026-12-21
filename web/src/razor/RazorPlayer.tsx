import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Board } from "./board/Board";
import { SharpnessTrack } from "./charts/SharpnessTrack";
import { Controls } from "./Controls";
import { useKeyboard } from "./hooks/useKeyboard";
import { useReducedMotion } from "./hooks/useMediaQuery";
import { usePlayback } from "./hooks/usePlayback";
import { BookExit } from "./overlays/BookExit";
import { DangerLabels, DangerWash } from "./overlays/DangerWash";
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
import { SacrificeBanner, SacrificeBurst } from "./overlays/Sacrifice";
import { findSacrifices } from "./board/sacrifice";
import { planSeries } from "./openings/plans";
import { guideFor } from "./openings/guide";
import { TargetLabels, TargetPawns, TargetSquares } from "./overlays/TargetsLayer";
import { ThreatArrow, threatPill } from "./overlays/ThreatArrow";
import { THREAT_LABEL, threatKind } from "./board/threatKind";
import { findPassers, passerKey, readEndgame } from "./board/endgame";
import { Endgame } from "./overlays/Endgame";
import { PassedPawns } from "./overlays/PassedPawns";
import { TileCard } from "./overlays/Tiles";
import { WinBar } from "./overlays/WinBar";
import { ColorContext } from "./colors";
import { directGame, hasPlayerView, isSpotlight, type View } from "./director";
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


/**
 * The Razor player (HANDOFF 9.2): board with overlays, side panel with player cards, win bar
 * and labels, and a sharpness track that doubles as the scrubber. Self-contained: imports only
 * React and files inside razor/.
 */
/** One board animation in a position's sequence (see phasesAt). */
type Phase = "sacrifice" | "spotlight" | "book" | "danger" | "plan" | "targets" | "passed" | "threat";
/** Animations that hold autoplay even when alone (danger and threat show on many moves). */
/** Names for the paused switcher (one chip per animation the move has). */
const PHASE_NAME: Record<Phase, string> = {
  sacrifice: "Sacrifice",
  spotlight: "Only move",
  book: "Out of book",
  danger: "King danger",
  plan: "Plan played",
  targets: "Weak points",
  passed: "Passed pawn",
  threat: "Threat",
};
const HELD: Phase[] = ["sacrifice", "spotlight", "book", "plan", "targets", "passed"];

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
  // A user's game defaults to the players' own ratings; a master game to the top reference rating.
  const playerView = useMemo(() => hasPlayerView(plies), [plies]);
  const [rating, setRating] = useState<View>(playerView ? "player" : theme.findability.defaultRating);
  useEffect(() => setRating(playerView ? "player" : theme.findability.defaultRating), [playerView]);

  // Broadcast mode: the director picks at most one board story per position (director.ts).
  // Manual mode (Broadcast chip off): each board overlay shows whenever its data exists.
  // Picks depend on the Human odds rating: the spotlight only runs on only-moves that are hard to find.
  const picks = useMemo(() => directGame(analysis, rating), [analysis, rating]);
  const sharpness = useMemo(() => sharpnessSeries(plies, rating), [plies, rating]);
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
  // Passed pawns at every position, and which are new there (a pawn keeps its key, side + file,
  // as it advances, so only a pawn BECOMING passed counts as new).
  const passerSeries = useMemo(() => {
    if (!on.endgame) return null;
    const all = [...plies.map((p) => p.fen), meta.final_fen].map(findPassers);
    const fresh = all.map((ps, i) => {
      const before = new Set((all[i - 1] ?? []).map(passerKey));
      return i === 0 ? [] : ps.filter((p) => !before.has(passerKey(p)));
    });
    return { all, fresh };
  }, [on.endgame, plies, meta.final_fen]);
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
  // Major sacrifices by position (the move that led there); they go first: the headline.
  const sacrifices = useMemo(() => findSacrifices(plies, meta.final_fen, meta.final_win_white), [plies, meta.final_fen, meta.final_win_white]);
  const phasesAt = useCallback(
    (i: number): Phase[] => {
      const out: Phase[] = [];
      if (on.sacrifice && sacrifices[i]) out.push("sacrifice");
      if (i < plies.length && isSpot(i)) out.push("spotlight");
      else if (isBook(i)) out.push("book");
      if (on.broadcast && picks[i]?.kind === "danger") out.push("danger");
      if (hasPlan(i)) out.push("plan");
      if (newTarget(i)) out.push("targets");
      if (passerSeries && passerSeries.fresh[i].length > 0) out.push("passed");
      if (threatAt(i)) out.push("threat");
      return out;
    },
    [plies.length, isSpot, isBook, on.broadcast, on.sacrifice, sacrifices, picks, hasPlan, newTarget, passerSeries, threatAt],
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
    // Paused: no cycling. Keep the animation that was up when the viewer paused (the switcher
    // under the board picks another); a new position starts at its first one.
    if (!pb.playing) {
      setStep((s) => (s.index === index ? s : { index, n: 0 }));
      return;
    }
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
  // One animation on the board at a time, playing or paused: playing they take turns; paused the
  // chosen one stays up, held fully shown (razor-frozen, see razor.css), so the board never
  // piles up. The viewer switches between them with the chips under the board.
  const paused = !pb.playing;
  const shows = (p: Phase) => active === p;
  const showThreat = shows("threat");
  // Where the viewer has dragged the plan card to (paused only), kept from move to move.
  const [planOffset, setPlanOffset] = useState({ x: 0, y: 0 });
  const [sacOffset, setSacOffset] = useState({ x: 0, y: 0 }); // the sacrifice card, likewise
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
        ? <DangerWash key={k} ply={ply} sides={[story.side!]} />
        : null
      : on.danger
        ? <DangerWash ply={ply} />
        : null;
  // The wash in words, above the pieces; same sides and keying as the wash.
  const dangerLabels = !ply || !dangerLayer
    ? null
    : on.broadcast
      ? <DangerLabels key={k} ply={ply} sides={[story!.side!]} />
      : <DangerLabels ply={ply} />;
  const targets = targetSeries ? { list: targetSeries.all[index], births: targetSeries.births[index] } : null;

  // Opening so far (it narrows as theory deepens), and whether the game has left book yet.
  const opening = ply ? ply.opening : meta.opening;
  const exitPly = meta.book_exit.ply;
  // The opening guide is open while the opening is the story (until collapseAfterPly or the
  // book exit, whichever is later), then folds away. A click overrides that until the game
  // crosses the boundary again.
  const guideAutoOpen = index <= Math.max(theme.openingGuide.collapseAfterPly, bookIndex);
  // Opening and Middlegame are separate dropdowns, each with its own click override.
  const [openingChoice, setOpeningChoice] = useState<boolean | null>(null);
  const [middleChoice, setMiddleChoice] = useState<boolean | null>(null);
  useEffect(() => {
    setOpeningChoice(null);
    setMiddleChoice(null);
  }, [guideAutoOpen]);
  const openingOpen = openingChoice ?? guideAutoOpen;
  const middleOpen = middleChoice ?? guideAutoOpen;
  const planEvents = plans && shows("plan") ? plans.events[index] : [];
  const sac = shows("sacrifice") ? sacrifices[index] : null;
  // Target flashes: only weaknesses new at this position, and only during the targets phase.
  const freshTargets = targets && shows("targets") ? targets.list.filter((t) => targets.births.get(targetKey(t)) === index) : [];
  const outOfBook = exitPly != null && index > exitPly;
  // Master stats for the game's final opening, with the move that named it and the one before.
  const openingStats = useMemo(() => {
    const st = meta.opening_stats;
    if (!st || st.ply < 1) return null;
    const label = (i: number) => {
      const p = plies[i];
      return p ? `${Math.floor(i / 2) + 1}${p.side === "w" ? "." : "..."}${p.san}` : "";
    };
    return { data: st, move: label(st.ply - 1), before: st.ply >= 2 ? label(st.ply - 2) : null };
  }, [meta.opening_stats, plies]);
  // Endgame panel: shown once there is something to say (a passed pawn, trades worth making, or
  // the endgame itself); open by itself once the endgame arrives, a click overrides that.
  // Mid-exchange the material on the board misleads for a move, so the edge is read where it
  // settles: after the run of captures the game plays from here (at most settleCaptures).
  const endgame = useMemo(() => {
    if (!on.endgame) return null;
    const moves: string[] = [];
    let j = index;
    while (j < plies.length && plies[j].san.includes("x") && moves.length < theme.endgame.settleCaptures) {
      moves.push(`${Math.floor(j / 2) + 1}${plies[j].side === "w" ? "." : "..."}${plies[j].san}`);
      j += 1;
    }
    const settledFen = j < plies.length ? plies[j].fen : meta.final_fen;
    return readEndgame(fen, winWhite, { fen: settledFen, moves });
  }, [on.endgame, fen, winWhite, index, plies, meta.final_fen]);
  const showEndgame = !!endgame && index > 0 && (endgame.stage !== "middlegame" || endgame.passers.length > 0 || !!endgame.trades);
  const endAutoOpen = endgame?.stage === "endgame";
  const [endChoice, setEndChoice] = useState<boolean | null>(null);
  useEffect(() => setEndChoice(null), [endAutoOpen]);
  const endOpen = endChoice ?? endAutoOpen;
  // Weak points & outposts dropdown: open by default, the viewer's choice sticks for the game.
  const [targetsOpen, setTargetsOpen] = useState(true);
  const freshPassers = passerSeries && shows("passed") ? passerSeries.fresh[index] : [];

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
    "--r-passer": c.passer,
    "--r-sacrifice": c.sacrifice,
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
          {/* Where we are, right above the board: move number, who moved, the move. */}
          <div className="razor-board-head" aria-live="polite">
            <span className="razor-move-badge">{prev ? `Move ${Math.floor((index - 1) / 2) + 1}` : "Start"}</span>
            {prev && (
              <span className="razor-board-head-move">
                <span className={`razor-dot razor-dot-${prev.side}`} aria-hidden="true" />
                {prev.side === "w" ? "White" : "Black"} played <b>{prev.san}</b>
              </span>
            )}
            <span className="razor-board-head-ply">Ply {index} / {last}</span>
          </div>
          <div className="razor-board-row">
          {on.evalBar && <EvalBar winWhite={winWhite} />}
          <div className={`razor-board-stage${paused ? " razor-frozen" : ""}`}>
          {sac && (
            <SacrificeBanner
              key={`sac-${index}-${paused}`}
              sac={sac}
              ms={lastPhase ? theme.anim.sacrifice.bannerMs : theme.playback.phaseMs - 150}
              card={paused ? { offset: sacOffset, onMove: setSacOffset } : undefined}
            />
          )}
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
              dangerLabels,
              lastMove: prev ? <LastMove uci={prev.uci} /> : null,
              targetSquares: freshTargets.length ? <TargetSquares targets={freshTargets} births={targets!.births} /> : null,
              targetPawns: freshTargets.length ? <TargetPawns targets={freshTargets} births={targets!.births} /> : null,
              passed: freshPassers.length ? <PassedPawns passers={freshPassers} /> : null,
              targetLabels: freshTargets.length ? (
                <TargetLabels targets={freshTargets} births={targets!.births} avoid={showThreat && threatKinds[index] ? [threatPill(ply, THREAT_LABEL[threatKinds[index]!])].filter((p) => p !== null) : []} />
              ) : null,
              threat: showThreat && ply && threatKinds[index] ? <ThreatArrow key={k} ply={ply} label={THREAT_LABEL[threatKinds[index]!]} /> : null,
              // The spotlight slot holds the one-off "moment" graphics: only-move or out-of-book.
              spotlight: shows("spotlight") && ply ? <Spotlight key={k} ply={ply} /> : shows("book") && prev ? <BookExit key={k} uci={prev.uci} /> : null,
              labels: shows("spotlight") && ply?.label ? <SpotlightLabel key={k} label={ply.label} /> : null,
              plan: planEvents.length > 0 ? <PlanRings key={index} events={planEvents} /> : null,
              sacrifice: sac ? <SacrificeBurst key={`sac-${index}`} square={sac.square} /> : null,
            }}
          />
          </div>
          </div>
          {paused && phases.length > 1 && (
            <div className="razor-tiles razor-phase-pick" role="group" aria-label="Animation on the board">
              <span className="razor-eyebrow">On the board</span>
              {phases.map((p, n) => (
                <button
                  key={p}
                  type="button"
                  className="razor-chip"
                  aria-pressed={n === phaseN}
                  onClick={() => setStep({ index, n })}
                >
                  {PHASE_NAME[p]}
                </button>
              ))}
            </div>
          )}
          <Legend on={on} />
          {/* Guide first, targets under it: once the guide folds away, the weaknesses lead. */}
          {on.opening && opening && (
            <OpeningGuide
              key={guideFor(opening.name)?.key}
              opening={opening}
              openingDrop={{ open: openingOpen, onToggle: () => setOpeningChoice(!openingOpen) }}
              middlegameDrop={{ open: middleOpen, onToggle: () => setMiddleChoice(!middleOpen) }}
              plans={plans}
              index={index}
              stats={openingStats && opening.name === meta.opening?.name ? openingStats : null}
            />
          )}
          {showEndgame && <Endgame read={endgame!} open={endOpen} onToggle={() => setEndChoice(!endOpen)} />}
          {targets && <TargetNotes holdNew={!paused && phases.includes("targets") && phases.indexOf("targets") > phaseN} targets={targets.list} births={targets.births} index={index} opening={opening} open={targetsOpen} onToggle={() => setTargetsOpen((o) => !o)} />}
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
            <LabelPanel ply={ply} sharpness={ply ? sharpness[index].value : null} showSpotlight={spotlight} showFindability={on.findability} rating={rating} onRating={setRating} playerView={playerView} />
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
              <span className="razor-eco" title={`ECO ${opening.eco}`}>OPN</span> {opening.name}
              {outOfBook && <span className="razor-book-tag"> · Out of book</span>}
            </p>
          )}
          {/* Heading and a one-line key for the graph (the track itself is a picture). */}
          <div className="razor-track-head">
            <h3 className="razor-track-title">{on.sharpness ? "Sharpness across the game" : "Game timeline"}</h3>
            <span className="razor-track-key">
              {on.sharpness
                ? "The harder the decision, the taller the graph · red = razor-sharp · click to jump"
                : "Click to jump to a move"}
            </span>
          </div>
          <SharpnessTrack analysis={analysis} rating={rating} index={index} onSeek={(i) => { pb.pause(); pb.setIndex(i); }} show={on.sharpness} />
          <Controls pb={pb} hasTurningPoints={analysis.turning_points.length > 0} />
        </div>
      </div>
    </section>
    </ColorContext.Provider>
  );
}
