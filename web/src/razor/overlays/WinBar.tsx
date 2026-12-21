import { CountUp } from "./Tiles";

/**
 * Win probability as two stat tiles (HANDOFF 5.1, sticker style): White's share on the accent
 * tile, Black's on a neutral one, both counting to their new value, over a chunky split bar
 * whose White part tweens via CSS. The meter role carries the value for screen readers.
 */
export function WinBar({ winWhite }: { winWhite: number }) {
  const w = Math.round(winWhite);
  return (
    <div className="razor-winbar" role="meter" aria-label="Win probability for White" aria-valuemin={0} aria-valuemax={100} aria-valuenow={w}>
      <div className="razor-win-tiles" aria-hidden="true">
        <div className="razor-tile razor-win-tile is-accent">
          <span className="razor-tile-label">White</span>
          <b className="razor-bignum">
            <CountUp value={w} suffix="%" />
          </b>
        </div>
        <div className="razor-tile razor-win-tile">
          <span className="razor-tile-label">Black</span>
          <b className="razor-bignum">
            <CountUp value={100 - w} suffix="%" />
          </b>
        </div>
      </div>
      <div className="razor-winbar-track">
        <div className="razor-winbar-white razor-tween" style={{ width: `${winWhite}%` }} />
      </div>
    </div>
  );
}
