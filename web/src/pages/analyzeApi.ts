import type { GameAnalysis } from "../razor/types/gameAnalysis";

/**
 * Client for the Razor API's "try any game" endpoints (api/app/main.py):
 *   POST /analyze {url} | {pgn}  -> {job_id, status}      (202; 4xx/429/503 carry {detail})
 *   GET  /jobs/{id}              -> {status, progress, result?, cached?, eval_check?, error?}
 * The API runs the same pipeline as the hero game (analyze_game.py), with each player's own rating.
 *
 * VITE_RAZOR_API sets the server (e.g. in web/.env.local); the default is the local dev API.
 */
export const API_URL: string = (import.meta.env.VITE_RAZOR_API as string | undefined) ?? "http://localhost:8010";

export type GameInput = { url: string } | { pgn: string };

/** The cross-check against evals Lichess stored in the PGN (api/app/eval_check.py). */
export interface EvalCheck {
  compared: number;
  threshold_win_pct: number;
  disagreements: number;
  plies: number[];
}

export interface Job {
  job_id: string;
  status: "queued" | "running" | "done" | "error";
  progress?: number;
  result?: GameAnalysis;
  cached?: boolean;
  eval_check?: EvalCheck;
  error?: string;
}

/** An error worded for the viewer (the API's own `detail`, or what went wrong reaching it). */
export class ApiError extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError("Can't reach the analysis server. Is it running?");
  }
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail;
    // FastAPI validation errors are a list of {msg}; our own errors are a sentence.
    const msg = Array.isArray(detail)
      ? detail.map((d: { msg?: string }) => d.msg?.replace(/^Value error, /, "")).filter(Boolean).join(" ")
      : typeof detail === "string"
        ? detail
        : `The server answered ${r.status}.`;
    throw new ApiError(msg);
  }
  return body as T;
}

export function submitGame(input: GameInput): Promise<Job> {
  return call<Job>("/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getJob(id: string): Promise<Job> {
  return call<Job>(`/jobs/${encodeURIComponent(id)}`);
}
