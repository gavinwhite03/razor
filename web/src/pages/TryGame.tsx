import { useEffect, useRef, useState, type FormEvent } from "react";
import { theme } from "../razor/theme";
import type { GameAnalysis } from "../razor/types/gameAnalysis";
import { ApiError, getJob, submitGame, type EvalCheck, type GameInput } from "./analyzeApi";

/** Three public Lichess blitz games, so visitors without a game of their own can try it. */
const PRESETS = [
  { id: "FdVI4HR4", label: "WowFlow vs DrNykterstein", note: "Caro-Kann · 3+0 · 3065 vs 3115" },
  { id: "HqjDTU4A", label: "DrNykterstein vs Night-King96", note: "Queen's Indian · 3+0 · resigned" },
  { id: "j1avuLFe", label: "DrNykterstein vs Chessisnotfair", note: "3+0 · lost on time" },
] as const;

type Mode = "url" | "pgn";
type State =
  | { kind: "idle" }
  | { kind: "working"; status: "sending" | "queued" | "running"; progress: number }
  | { kind: "error"; message: string };

export interface TryResult {
  analysis: GameAnalysis;
  evalCheck: EvalCheck | null;
  cached: boolean;
}

/**
 * "Try any game" (HANDOFF section 9.5): a Lichess link or a pasted PGN goes to the Razor API, which
 * analyses it with the same pipeline as the hero game; a progress bar follows the job, then the
 * result is handed to the page's player through `onResult`.
 */
export function TryGame({ onResult }: { onResult: (r: TryResult) => void }) {
  const [mode, setMode] = useState<Mode>("url");
  const [url, setUrl] = useState("");
  const [pgn, setPgn] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  // Bumped on every new request and on unmount, so a stale poll loop stops instead of
  // overwriting a newer game's progress.
  const run = useRef(0);
  useEffect(() => () => void run.current++, []);

  const busy = state.kind === "working";

  async function analyse(input: GameInput) {
    const mine = ++run.current;
    const live = () => run.current === mine;
    setState({ kind: "working", status: "sending", progress: 0 });
    try {
      let job = await submitGame(input);
      let errors = 0;
      // Poll until the job finishes. A cached game comes back "done" straight away.
      while (live() && job.status !== "done" && job.status !== "error") {
        setState({ kind: "working", status: job.status, progress: job.progress ?? 0 });
        await new Promise((r) => setTimeout(r, theme.tryIt.pollMs));
        try {
          job = await getJob(job.job_id);
          errors = 0;
        } catch (e) {
          // A blip is retried; a run of failures (server gone, job expired) is reported.
          if (++errors >= theme.tryIt.maxPollErrors || !(e instanceof ApiError) || /Unknown or expired/.test(e.message))
            throw e;
        }
      }
      if (!live()) return;
      if (job.status === "error" || !job.result) throw new ApiError(job.error ?? "The analysis failed.");
      setState({ kind: "idle" });
      onResult({ analysis: job.result, evalCheck: job.eval_check ?? null, cached: !!job.cached });
    } catch (e) {
      if (live()) setState({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const input: GameInput = mode === "url" ? { url: url.trim() } : { pgn: pgn.trim() };
    if (mode === "url" ? !url.trim() : !pgn.trim()) {
      setState({ kind: "error", message: mode === "url" ? "Paste a Lichess game link first." : "Paste a PGN first." });
      return;
    }
    void analyse(input);
  }

  const pct = state.kind === "working" ? Math.round(state.progress * 100) : 0;
  const statusText =
    state.kind !== "working"
      ? ""
      : state.status === "sending"
        ? "Sending the game…"
        : state.status === "queued"
          ? "Waiting for a free engine…"
          : `Analysing every move… ${pct}%`;

  return (
    <section className="try" id="try" aria-labelledby="try-title">
      <span className="eyebrow">Try any game</span>
      <h2 className="stage-title" id="try-title">
        Your game, <em>the same way</em>
      </h2>
      <p className="try-lede">
        Paste a public Lichess game or a PGN. Every move is checked by Stockfish and Maia-2, the same as the game
        above, with human odds and sharpness read at each player&rsquo;s own rating. A blitz game takes a minute or
        two.
      </p>

      <form className="try-form" onSubmit={submit}>
        <div className="try-modes" role="group" aria-label="What to paste">
          <button type="button" aria-pressed={mode === "url"} onClick={() => setMode("url")} disabled={busy}>
            Lichess link
          </button>
          <button type="button" aria-pressed={mode === "pgn"} onClick={() => setMode("pgn")} disabled={busy}>
            PGN
          </button>
        </div>
        {mode === "url" ? (
          <input
            className="try-input"
            type="text"
            inputMode="url"
            placeholder="https://lichess.org/abcd1234"
            aria-label="Lichess game link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={busy}
          />
        ) : (
          <textarea
            className="try-input try-pgn"
            placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'}
            aria-label="PGN of one game"
            rows={6}
            value={pgn}
            onChange={(e) => setPgn(e.target.value)}
            disabled={busy}
          />
        )}
        <button className="pill" type="submit" disabled={busy}>
          {busy ? "Analysing…" : "Analyse"}
        </button>
      </form>

      <div className="try-presets">
        <span className="try-presets-label">Or try one of these</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="try-preset"
            disabled={busy}
            onClick={() => {
              setMode("url");
              setUrl(`https://lichess.org/${p.id}`);
              void analyse({ url: `https://lichess.org/${p.id}` });
            }}
          >
            <b>{p.label}</b>
            <small>{p.note}</small>
          </button>
        ))}
      </div>

      <div className="try-status" aria-live="polite">
        {state.kind === "working" && (
          <>
            <div
              className="try-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label="Analysis progress"
            >
              <span style={{ width: `${Math.max(pct, state.status === "running" ? 2 : 0)}%` }} />
            </div>
            <p>{statusText}</p>
          </>
        )}
        {state.kind === "error" && (
          <p className="try-error" role="alert">
            {state.message}
          </p>
        )}
      </div>
    </section>
  );
}
