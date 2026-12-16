import { BOARD, SQUARE, squareXY, uciSquares } from "../board/geometry";
import { useColors } from "../colors";
import { theme } from "../theme";
import { anim } from "./anim";
import { PillLabel } from "./PillLabel";

/**
 * "Out of book" moment: the first move that leaves opening theory (fewer than BOOK_MIN_GAMES
 * master games ever reached the position after it).
 *
 * The graphic plays once as a short sequence (shared keyframes in razor.css, "Entrance animations"):
 *   1. ripple  - two rings spread out from the destination square and fade, staggered;
 *   2. trace   - the outline round the from- and to-squares draws itself;
 *   3. pill    - "Out of book" rises a few pixels into place and fades in.
 * Timings come from theme.anim.book and reach the CSS as custom properties (see anim.ts).
 *
 * The outline "draws itself" with the razor-anim-trace keyframes (explained in razor.css).
 *
 * The component remounts every time the moment is shown (it is only rendered on that one
 * position), so the animation replays when you step away and back. With reduced motion turned on
 * the .razor-reduced class switches the keyframes off and everything appears in its final state.
 *
 * The pill sits just below the destination square (above it on the bottom rank): the board is
 * not dimmed here, unlike the spotlight, so a pill at the board edge would cover pieces.
 */
export function BookExit({ uci }: { uci: string }) {
  const c = useColors();
  const t = theme.anim.book;
  const w = theme.overlay.bookOutline;
  const squares = uciSquares(uci);
  const dest = squareXY(squares[1]);
  const cx = dest.x + SQUARE / 2;
  const cy = dest.y + SQUARE / 2;
  const pillX = Math.min(Math.max(cx, 70), BOARD - 70); // keep the pill on the board
  const pillY = dest.y + SQUARE + 16 > BOARD ? dest.y - 16 : dest.y + SQUARE + 16;


  return (
    <g aria-hidden="true">
      {/* 1. Ripple: rings start at the square's size and grow to rippleScale x, fading out. */}
      {[0, 1].map((i) => (
        <circle
          key={`ring${i}`}
          className="razor-anim-ring-out"
          style={anim(i * t.rippleStaggerMs, t.rippleMs, t.rippleScale)}
          cx={cx}
          cy={cy}
          r={SQUARE / 2}
          fill="none"
          stroke={c.boardInk}
          strokeWidth={theme.overlay.bookRing}
        />
      ))}

      {/* 2. Outline trace: from-square first, then the destination. */}
      {squares.map((sq, i) => {
        const { x, y } = squareXY(sq);
        return (
          <rect
            key={sq}
            className="razor-anim-trace"
            style={anim(t.traceDelayMs + i * t.traceStaggerMs, t.traceMs)}
            x={x + w / 2}
            y={y + w / 2}
            width={SQUARE - w}
            height={SQUARE - w}
            pathLength={1}
            fill="none"
            stroke={c.boardInk}
            strokeWidth={w}
          />
        );
      })}

      {/* 3. Pill: rises into place once the outline is mostly drawn. */}
      <g className="razor-anim-rise" style={anim(t.pillDelayMs, t.pillMs)}>
        <PillLabel x={pillX} y={pillY} text="Out of book" anchor="middle" />
      </g>
    </g>
  );
}
