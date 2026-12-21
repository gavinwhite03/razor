/* Generated from schema/game_analysis.schema.json by npm run gen:types. Do not edit. */

export type Square = string;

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
  /**
   * Last named opening of the game.
   */
  opening: Opening | null;
  /**
   * The move that leaves opening theory.
   */
  book_exit: {
    /**
     * Index of the move that leaves book; null = never left it.
     */
    ply: number | null;
    /**
     * masters = Lichess masters explorer (< BOOK_MIN_GAMES games); named_lines = offline fallback.
     */
    source: "masters" | "named_lines";
    master_games: number | null;
  };
  /**
   * How the game's named opening fares at master level (Lichess masters explorer), at the position where the opening got its final name. Optional: null or absent when the explorer was not used.
   */
  opening_stats?: {
    /**
     * Position index (plies played) where the opening got its final name.
     */
    ply: number;
    /**
     * Master games that reached that position.
     */
    games: number;
    /**
     * Percent of those games White won.
     */
    white: number;
    /**
     * Percent drawn.
     */
    draws: number;
    /**
     * Percent Black won.
     */
    black: number;
    /**
     * Percent of master games from the position before that chose this move (how popular the choice is); null at the start position.
     */
    share: number | null;
  } | null;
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
export interface Opening {
  eco: string;
  name: string;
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
  /**
   * Expected loss: the mover win% a player at each reference rating gives away here on average (each move's drop from the best, less LOSS_FLOOR, weighted by Maia-2's chance of playing it). Drawn by the web app as Sharpness. Null without Maia; absent in older files.
   */
  expected_loss?: null | {
    "1200": number;
    "1600": number;
    "2000": number;
  };
  /**
   * Per reference rating: the lower rating whose numbers were used because the position is obvious to it (its first-choice move is a good move and it finds good moves more often; metrics.obvious_rating), else null. Absent in older files.
   */
  obvious_from?: null | {
    "1200": 1200 | 1600 | 2000 | null;
    "1600": 1200 | 1600 | 2000 | null;
    "2000": 1200 | 1600 | 2000 | null;
  };
  /**
   * A user's game: human odds and expected loss at the mover's own rating against the opponent's. Null for master games or when the rating is unknown. Absent in older files.
   */
  player_view?: null | {
    /**
     * The mover's own rating (unclamped; Maia clamps to 1100-2000).
     */
    rating: number;
    /**
     * Human odds at that rating against the opponent's rating; null with one legal move.
     */
    odds: number | null;
    /**
     * Expected loss at that rating (win% points).
     */
    loss: number;
    obvious_from: 1200 | 1600 | 2000 | null;
  };
  findability: Findability | null;
  /**
   * Sharpness look-ahead. From an only-move position, the engine's line is followed and the mover's consecutive only-moves are counted (moves with a single legal option are played through without counting). An only-move is the one move that holds; for a side that is winning (>= 70 win%), the one move that keeps it winning. length 0 means this is not an only-move position. san is the line up to the last only-move, opponent replies included.
   */
  forced_line: {
    length: number;
    san: string[];
  };
  danger: {
    w: DangerSquare[];
    b: DangerSquare[];
  };
  hanging: Square[];
  threat: Threat | null;
  clock: Clock | null;
  /**
   * Named opening reached so far at this position (Lichess opening list).
   */
  opening: Opening | null;
}
export interface Move {
  uci: string;
  san: string;
}
/**
 * Maia-2 probability that a human of this rating plays a move that works: one within the hold margin of the best, or for a side that is winning (>= 70 win%), one that keeps it winning. With a single such move, the odds of finding it. Null only when there is one legal move.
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
