// Board helpers for the game screen. The server sends the board as JSON of
// "w"/"b" (men), "W"/"B" (kings) and "" (empty); the screen uses the AI
// service's numbers instead: 1/2 men, 3/4 kings, 0 empty.

export interface BoardPosition {
  x: number;
  y: number;
}

export type BoardCell = 0 | 1 | 2 | 3 | 4;
export type Board = BoardCell[][];

const CELL: Record<string, BoardCell> = { w: 1, b: 2, W: 3, B: 4 };

export function getInitialBoard(): Board {
  return Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x): BoardCell => {
      if ((x + y) % 2 === 1) {
        if (y < 3) return 1;
        if (y > 4) return 2;
      }
      return 0;
    })
  );
}

export function parseBoard(boardStateJson: string): Board {
  const raw = JSON.parse(boardStateJson) as string[][];
  return raw.map((row) => row.map((cell) => CELL[cell] ?? 0));
}

/** Square name as the server expects it, e.g. { x: 1, y: 2 } → "b3". */
export function squareName({ x, y }: BoardPosition): string {
  return `${String.fromCharCode(97 + x)}${y + 1}`;
}

/** The board after a move, shown before the server confirms it. */
export function applyMove(
  board: Board,
  from: BoardPosition,
  to: BoardPosition
): Board {
  const next = board.map((row) => [...row]);
  const piece = next[from.y][from.x];
  next[from.y][from.x] = 0;

  let landed = piece;
  if (piece === 1 && to.y === 7) landed = 3;
  else if (piece === 2 && to.y === 0) landed = 4;
  next[to.y][to.x] = landed;

  if (Math.abs(to.x - from.x) === 2 && Math.abs(to.y - from.y) === 2) {
    next[(from.y + to.y) / 2][(from.x + to.x) / 2] = 0;
  }
  return next;
}
