import { useEffect, useState } from "react";
import { RazorPlayer } from "../razor/RazorPlayer";
import type { GameAnalysis } from "../razor/types/gameAnalysis";

// The hero game; `?game=sample_clock_game` loads the small clocked fixture (for clock rings).
const gameId = new URLSearchParams(window.location.search).get("game") ?? "hero_kasparov_topalov_1999";
const DATA_URL = `${import.meta.env.BASE_URL}data/${gameId.replace(/[^a-z0-9_]/gi, "")}.json`;

export default function RazorPage() {
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<GameAnalysis>;
      })
      .then(setAnalysis)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  const meta = analysis?.meta;
  const year = meta?.date?.slice(0, 4);

  return (
    <>
      <header className="hero">
        <div className="hero-bar">
          <span className="eyebrow">Chess, made readable</span>
          <span className="hero-mark">Razor</span>
        </div>
        <h1 className="hero-title">
          How <em>sharp</em>
          <br />
          is this position?
        </h1>
        <hr className="hero-rule" />
        <div className="hero-meta">
          <small>
            Broadcast-style overlays
            <br />
            for people who don&rsquo;t play chess
          </small>
          <div>
            <p className="hero-lede">An engine says &ldquo;+1.3&rdquo;. Razor shows who&rsquo;s winning, and when one slip loses it all.</p>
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
              <span className="eyebrow">Hero game</span>
              {meta && (
                <h2 className="stage-title" id="stage-title">
                  {meta.white.name} <em>vs</em> {meta.black.name}
                </h2>
              )}
            </div>
            {meta && (
              <span className="eyebrow" style={{ color: "var(--muted)" }}>
                {meta.event}
                {year ? ` · ${year}` : ""}
              </span>
            )}
          </div>
          {error && <p role="alert">Could not load game data: {error}</p>}
          {analysis && <RazorPlayer analysis={analysis} autoplay colorScheme="dark" />}
        </section>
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
