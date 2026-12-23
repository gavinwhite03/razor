import { useEffect, useState } from "react";
import { RazorPlayer } from "../razor/RazorPlayer";
import { RazorLogo } from "./RazorLogo";
import { TryGame, type TryResult } from "./TryGame";
import type { GameAnalysis } from "../razor/types/gameAnalysis";

// The hero game; `?game=sample_clock_game` loads the small clocked fixture (for clock rings).
const gameId = new URLSearchParams(window.location.search).get("game") ?? "hero_kasparov_topalov_1999";
const DATA_URL = `${import.meta.env.BASE_URL}data/${gameId.replace(/[^a-z0-9_]/gi, "")}.json`;
// "Try any game" needs the analysis API; static builds without one turn it off (web/.env.demo).
const CAN_TRY = import.meta.env.VITE_RAZOR_TRY !== "off";

export default function RazorPage() {
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A game the visitor analysed ("Try any game"); while set it replaces the hero game in the player.
  const [mine, setMine] = useState<TryResult | null>(null);

  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<GameAnalysis>;
      })
      .then(setAnalysis)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  const shown = mine?.analysis ?? analysis;
  const meta = shown?.meta;
  const check = mine?.evalCheck;

  function showMine(r: TryResult) {
    setMine(r);
    document.getElementById("player")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const year = meta?.date?.slice(0, 4);

  return (
    <>
      <header className="hero">
        <div className="hero-bar">
          <span className="eyebrow">A concept for chess broadcasts</span>
          <span className="hero-mark">
            <RazorLogo size={30} title="" />
            Razor
          </span>
        </div>
        <h1 className="hero-title">
          Elite chess,
          <br />
          for <em>everyone</em> else.
        </h1>
        <hr className="hero-rule" />
        <div className="hero-meta">
          <small>
            A hypothetical broadcast layer
            <br />
            for viewers who don&rsquo;t play chess
          </small>
          <div>
            <p className="hero-lede">
              Top-level games are hard to follow unless you already know the theory. Razor imagines a friendlier way to
              watch them: who&rsquo;s winning, what each side is planning, where the weak spots are, and the moments
              when one slip decides everything.
            </p>
            <a className="pill" href="#player">
              Watch the game ↓
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="stage" id="player" aria-labelledby="stage-title">
          <div className="stage-head">
            <div>
              <span className="eyebrow">{mine ? "Your game" : "Hero game"}</span>
              {meta && (
                <h2 className="stage-title" id="stage-title">
                  {meta.white.name} <em>vs</em> {meta.black.name}
                </h2>
              )}
            </div>
            <div className="stage-side">
              {meta && (
                <span className="eyebrow" style={{ color: "var(--muted)" }}>
                  {meta.event}
                  {year && /^\d{4}$/.test(year) ? ` · ${year}` : ""}
                </span>
              )}
              {mine && (
                <button type="button" className="stage-back" onClick={() => setMine(null)}>
                  ← Back to the hero game
                </button>
              )}
            </div>
          </div>
          {/* Lichess stored its own evals in this game: say so where they disagree badly with ours. */}
          {check && check.disagreements > 0 && (
            <p className="stage-note" role="note">
              Lichess&rsquo;s own evaluation differs from ours by {check.threshold_win_pct}+ win-% points at{" "}
              {check.disagreements} of {check.compared} positions (moves{" "}
              {check.plies.slice(0, 6).map((i) => `${Math.floor((i - 1) / 2) + 1}${i % 2 ? "." : "…"}`).join(", ")}
              {check.plies.length > 6 ? ", …" : ""}).
            </p>
          )}
          {error && <p role="alert">Could not load game data: {error}</p>}
          {shown && <RazorPlayer key={shown.meta.id} analysis={shown} autoplay colorScheme="dark" />}
        </section>
        {CAN_TRY && <TryGame onResult={showMine} />}
        <p className="keys">
          <span><kbd>←</kbd><kbd>→</kbd>step</span>
          <span><kbd>Space</kbd>play / pause</span>
          <span><kbd>T</kbd>next key moment</span>
          <span><kbd>Home</kbd><kbd>End</kbd>start / end</span>
          <span className="credit">
            Pieces: Colin M. L. Burnett (Wikimedia Commons), adapted by Uray M. János,{" "}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>
          </span>
        </p>
      </main>
    </>
  );
}
