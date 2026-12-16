export const ASCII_A = 97;
export const BOARD_MIN = 0;
export const BOARD_MAX = 7;
export const EMPTY_SQUARE = "";
export const WHITE_PIECE = "w";
export const BLACK_PIECE = "b";
export const WHITE_KING = "W";
export const BLACK_KING = "B";
export const MOVE_STEP = 1;
export const CAPTURE_STEP = 2;

export interface Position {
  x: number;
  y: number;
}

export interface Direction {
  dx: number;
  dy: number;
}

export const REGULAR_DIRECTIONS: Direction[] = [
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: 1, dy: 1 },
];

export const CAPTURE_DIRECTIONS: Direction[] = [
  { dx: -2, dy: -2 },
  { dx: 2, dy: -2 },
  { dx: -2, dy: 2 },
  { dx: 2, dy: 2 },
];

export const BOARD_SIZE = 8;
export const INITIAL_WHITE_ROWS = 3;
export const INITIAL_BLACK_ROW_START = 5;
export const DEFAULT_WHITE_ID = "WHITE";
export const DEFAULT_BLACK_ID = "BLACK";
export const CORS_ORIGIN = [
  "http://localhost:5173",
  process.env.FRONTEND_URL || "",
];
/** How long a PvP player may be away before the game ends without them. */
export const ABSENCE_GRACE_MS = 60_000;
/** Bounds of an invite's clock: its time per player and its increment. */
export const CLOCK_INITIAL_MIN_MS = 60_000;
export const CLOCK_INITIAL_MAX_MS = 60 * 60_000;
export const CLOCK_INCREMENT_MAX_MS = 60_000;
/** How long a game invite can be accepted, both in-app and as a link. */
export const GAME_INVITE_TTL_MS = 15 * 60_000;
