import { useEffect, useState } from "react";
import { RazorPlayer } from "../razor/RazorPlayer";
import type { GameAnalysis } from "../razor/types/gameAnalysis";

// M0: loads the schema-valid dummy produced by `python -m razor_pipeline.analyze_game --dummy`.
// From M1 this points at hero_kasparov_topalov_1999.json.
const DATA_URL = `${import.meta.env.BASE_URL}data/dummy_game_analysis.json`;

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

  return (
    <main>
      <h1>Razor</h1>
      <p className="subtitle">How sharp is this position?</p>
      {error && <p role="alert">Could not load game data: {error}</p>}
      {analysis && <RazorPlayer analysis={analysis} />}
      <p className="note">
        Milestone M0 scaffold: placeholder data, no overlays yet.
      </p>
    </main>
  );
}
