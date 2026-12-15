/* Generated from schema/game_analysis.schema.json by npm run gen:types. Do not edit. */

export type Square = string;
/**
 * [from, to] squares. Optional third element is the source piece weight.
 *
 * @minItems 2
 * @maxItems 3
 */
export type Edge = [Square, Square] | [Square, Square, number];

/**
 * Per-ply Razor analysis of one finished chess game. Single source of truth shared by the pipeline, the API and the web app.
 */
export interface GameAnalysis {
  meta: Meta;
  plies: Ply[];
  /**
   * Plies with the largest win% swings.
   */
  turning_points: number[];
}
export interface Meta {
  id: string;
  white: Player;
  black: Player;
  event: string;
  date?: string | null;
  result: "1-0" | "0-1" | "1/2-1/2" | "*";
  source_url?: string | null;
  has_clocks: boolean;
  model_variant: "with_clock" | "no_clock";
  /**
   * True while blunder_risk comes from the sharpness-only placeholder (before M3).
   */
  model_is_placeholder?: boolean;
  /**
   * True when player ratings were clamped into the model's training range (e.g. the hero game).
   */
  ratings_clamped?: boolean;
  engine: Engine;
  razor_version: string;
  /**
   * Position after the last move (the scrubber's end state).
   */
  final_fen: string;
  /**
   * White win% of the final position (the scrubber's end state).
   */
  final_win_white: number;
}
export interface Player {
  name: string;
  rating: number | null;
}
export interface Engine {
  name: string;
  version: string;
  depth_best: number | null;
  depth_sweep: number | null;
  time_best_s?: number | null;
  time_sweep_s?: number | null;
}
export interface Ply {
  /**
   * 0-based count of half-moves already played.
   */
  ply: number;
  /**
   * Position BEFORE the move.
   */
  fen: string;
  san: string;
  uci: string;
  side: "w" | "b";
  win_white: number;
  best_move: Move;
  legal_moves: number;
  holds_count: number;
  winning_count: number;
  label: string | null;
  sharpness: number;
  blunder_risk: number;
  tension: number;
  /**
   * Mover win% lost by the move played (>= 0).
   */
  played_drop: number;
  classification: "best" | "good" | "inaccuracy" | "mistake" | "blunder";
  findability: Findability | null;
  danger: {
    w: DangerSquare[];
    b: DangerSquare[];
  };
  hanging: Square[];
  threat: Threat | null;
  pressure: {
    attack: Edge[];
    defend: Edge[];
  };
  clock: Clock | null;
}
export interface Move {
  uci: string;
  san: string;
}
/**
 * Maia-2 probability that a human of this rating plays the best move.
 */
export interface Findability {
  "1200": number;
  "1600": number;
  "2000": number;
}
export interface DangerSquare {
  sq: Square;
  /**
   * Normalised danger 0-1.
   */
  v: number;
}
export interface Threat {
  uci: string;
  san?: string;
  /**
   * Opponent win% gained if the threat were allowed.
   */
  gain: number;
}
export interface Clock {
  w: number;
  b: number;
  base: number;
  inc: number;
}
