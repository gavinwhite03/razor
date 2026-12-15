import { useCallback, useEffect, useState } from "react";
import { SPOTLIGHT_LABELS, theme } from "../theme";
import type { GameAnalysis } from "../types/gameAnalysis";

/**
 * Playback state for the player.
 *
 * `index` is a POSITION index from 0 to plies.length:
 *   index < plies.length  -> the position before plies[index] is played (its overlays apply)
 *   index === plies.length -> the final position
 *
 * Autoplay is a chain of timeouts: dwell on the current position, then advance one ply.
 * The dwell is longer at turning points and when the spotlight fires (so viewers can read
 * the "1 move holds" pill before the move is played).
 */
export interface Playback {
  index: number;
  last: number;
  playing: boolean;
  speed: number;
  setIndex: (i: number) => void;
  step: (delta: number) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  setSpeed: (s: number) => void;
  nextTurningPoint: () => void;
}

export function usePlayback(
  analysis: GameAnalysis,
  opts: { initial?: number; autoplay?: boolean; spotlightOn: boolean },
): Playback {
  const last = analysis.plies.length;
  const clamp = useCallback((i: number) => Math.max(0, Math.min(last, i)), [last]);
  const [index, setIndexRaw] = useState(() => clamp(opts.initial ?? 0));
  const [playing, setPlaying] = useState(Boolean(opts.autoplay));
  const [speed, setSpeed] = useState(1);

  // A new game resets to the start.
  useEffect(() => {
    setIndexRaw(clamp(opts.initial ?? 0));
  }, [analysis, clamp, opts.initial]);

  const setIndex = useCallback((i: number) => setIndexRaw(clamp(i)), [clamp]);
  const step = useCallback((d: number) => setIndexRaw((i) => clamp(i + d)), [clamp]);
  const pause = useCallback(() => setPlaying(false), []);
  const play = useCallback(() => {
    // Pressing play at the end restarts from the beginning.
    setIndexRaw((i) => (i >= last ? 0 : i));
    setPlaying(true);
  }, [last]);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);

  const nextTurningPoint = useCallback(() => {
    // Jump to the position BEFORE the next turning-point move, so the viewer sees it happen.
    const next = analysis.turning_points.find((tp) => tp > index);
    setIndexRaw(next ?? last);
  }, [analysis.turning_points, index, last]);

  // Autoplay timer.
  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const ply = analysis.plies[index];
    let dwell = theme.playback.baseMs / speed;
    if (analysis.turning_points.includes(index)) dwell += theme.playback.turningPointExtraMs / speed;
    if (opts.spotlightOn && ply.label && SPOTLIGHT_LABELS.includes(ply.label)) {
      dwell += theme.motion.spotlightHoldMs; // fixed hold, not scaled: it is reading time
    }
    const t = window.setTimeout(() => setIndexRaw((i) => clamp(i + 1)), dwell);
    return () => window.clearTimeout(t);
  }, [playing, index, speed, last, analysis, opts.spotlightOn, clamp]);

  return { index, last, playing, speed, setIndex, step, play, pause, toggle, setSpeed, nextTurningPoint };
}
