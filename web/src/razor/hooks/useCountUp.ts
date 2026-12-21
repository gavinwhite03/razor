import { useEffect, useRef, useState } from "react";
import { theme } from "../theme";
import { useReducedMotion } from "./useMediaQuery";

/**
 * A number that counts to its target instead of jumping: from zero the first time it shows,
 * then from whatever it currently displays to each new value (so a change mid-count carries on
 * smoothly from where it is). Eased out, so it rushes and then settles on the exact value.
 *
 * One requestAnimationFrame loop per number; each frame sets progress t = elapsed / duration,
 * eases it (1 - (1 - t)^3) and interpolates. With reduced motion the value is shown directly.
 */
export function useCountUp(target: number, durationMs: number = theme.tiles.countMs): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? target : 0);
  const shownRef = useRef(shown); // the latest displayed value, read when a new count starts

  useEffect(() => {
    if (reduced) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const from = shownRef.current;
    if (from === target) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = from + (target - from) * eased;
      shownRef.current = v;
      setShown(v);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, reduced]);

  return shown;
}
