/**
 * Win-probability bar (HANDOFF 5.1): big serif numbers for each side over a thin split bar,
 * White's share in the calm blue from the left, Black's in ink. The split tweens via CSS.
 */
export function WinBar({ winWhite }: { winWhite: number }) {
  const w = Math.round(winWhite);
  return (
    <div className="razor-winbar" role="meter" aria-label="Win probability for White" aria-valuemin={0} aria-valuemax={100} aria-valuenow={w}>
      <div className="razor-winbar-nums" aria-hidden="true">
        <span className="razor-stat razor-stat-white">
          <b>{w}%</b>
          <small>White</small>
        </span>
        <span className="razor-stat razor-stat-black">
          <b>{100 - w}%</b>
          <small>Black</small>
        </span>
      </div>
      <div className="razor-winbar-track">
        <div className="razor-winbar-white razor-tween" style={{ width: `${winWhite}%` }} />
      </div>
    </div>
  );
}
