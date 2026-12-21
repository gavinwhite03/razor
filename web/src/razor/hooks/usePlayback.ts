import { useCallback, useEffect, useState } from "react";
import { theme } from "../theme";
import type { GameAnalysis } from "../types/gameAnalysis";

/**
 * Playback state for the player.
 *
 * `index` is a POSITION index from 0 to plies.length:
 *   index < plies.length  -> the position before plies[index] is played (its overlays apply)
 *   index === plies.length -> the final position
 *
 * Autoplay is a chain of timeouts: dwell on the current position, then advance one ply.
 * The dwell is longer at turning points, and `holdFor` sets a floor at moments worth
 * reading (the spotlight's "1 move holds" pill, a new target's note, a "plan played" banner).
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
  /** holdFor(index): least time to stay on that position, in ms, whatever the speed (0 = none). */
  opts: { initial?: number; autoplay?: boolean; holdFor: (index: number) => number },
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
    let dwell = theme.playback.baseMs / speed;
    if (analysis.turning_points.includes(index)) dwell += theme.playback.turningPointExtraMs / speed;
    dwell = Math.max(dwell, opts.holdFor(index)); // not scaled by speed: it is watching time
    const t = window.setTimeout(() => setIndexRaw((i) => clamp(i + 1)), dwell);
    return () => window.clearTimeout(t);
  }, [playing, index, speed, last, analysis, opts.holdFor, clamp]);

  return { index, last, playing, speed, setIndex, step, play, pause, toggle, setSpeed, nextTurningPoint };
}
