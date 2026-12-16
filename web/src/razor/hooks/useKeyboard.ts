import { useEffect, type RefObject } from "react";
import { theme } from "../theme";
import type { Playback } from "./usePlayback";

/**
 * Keyboard controls (HANDOFF 9.2), active while focus is anywhere inside the player
 * (or on the page body, so they work without clicking first):
 *   ←/→  step one ply back/forward      Home/End  start/end
 *   PageUp/PageDown  jump 10 plies       Space  play/pause      T  next turning point
 *
 * Arrow keys always move through the timeline, even when a button or the sharpness track
 * has focus, and are swallowed so the page doesn't scroll. Only text fields keep their keys.
 */
export function useKeyboard(rootRef: RefObject<HTMLElement | null>, pb: Playback) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const root = rootRef.current;
      const inPlayer = !!(root && target && root.contains(target));
      const onBody = !target || target === document.body || target === document.documentElement;
      if (!inPlayer && !onBody) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;

      let handled = true;
      switch (e.key) {
        case "ArrowRight":
          pb.pause();
          pb.step(1);
          break;
        case "ArrowLeft":
          pb.pause();
          pb.step(-1);
          break;
        case "Home":
          pb.pause();
          pb.setIndex(0);
          break;
        case "End":
          pb.pause();
          pb.setIndex(pb.last);
          break;
        case "PageUp":
          pb.pause();
          pb.step(-theme.playback.pageJump);
          break;
        case "PageDown":
          pb.pause();
          pb.step(theme.playback.pageJump);
          break;
        case " ":
          // A focused button already activates on Space; don't double-handle it.
          if (target?.tagName === "BUTTON") return;
          pb.toggle();
          break;
        case "t":
        case "T":
          pb.pause();
          pb.nextTurningPoint();
          break;
        default:
          handled = false;
      }
      if (handled) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rootRef, pb]);
}
