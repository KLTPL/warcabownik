import { useRef, useState, type KeyboardEvent } from "react";
import { Crown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Side } from "@warcabownik/shared";
import type { Board as BoardState, BoardCell, BoardPosition } from "@/hooks/useGame";

interface BoardProps {
  board: BoardState;
  /** Black sees the board turned round, as it would sit across the table. */
  myColor: Side | null;
  selectedPiece?: BoardPosition | null;
  errorPosition?: BoardPosition | null;
  /** Without it the board is a still picture (no buttons, no focus stops). */
  onSquareClick?: (x: number, y: number) => void;
  className?: string;
}

const ASCENDING = [0, 1, 2, 3, 4, 5, 6, 7];
const DESCENDING = [7, 6, 5, 4, 3, 2, 1, 0];

const PIECE_KEYS = {
  1: "board.whiteMan",
  2: "board.blackMan",
  3: "board.whiteKing",
  4: "board.blackKing",
} as const;

// Same notation the move payload uses: file a-h from x, rank 1-8 from y.
const squareName = (x: number, y: number) => `${String.fromCharCode(97 + x)}${y + 1}`;

function Piece({ cell, selected, error }: { cell: Exclude<BoardCell, 0>; selected: boolean; error: boolean }) {
  const isWhite = cell === 1 || cell === 3;
  const isKing = cell === 3 || cell === 4;
  return (
    <span
      aria-hidden
      className={`piece ${isWhite ? "piece--ivory" : "piece--ebony"}`}
      data-selected={selected || undefined}
      data-error={error || undefined}
    >
      {isKing && <Crown className="piece-crown" strokeWidth={2.25} />}
    </span>
  );
}

export function Board({
  board,
  myColor,
  selectedPiece,
  errorPosition,
  onSquareClick,
  className = "",
}: BoardProps) {
  const { t } = useTranslation();
  const flipped = myColor === Side.BLACK;
  const rows = flipped ? ASCENDING : DESCENDING;
  const cols = flipped ? DESCENDING : ASCENDING;
  const interactive = Boolean(onSquareClick);

  // Roving tabindex: the board is one Tab stop, arrows move between dark squares.
  const gridRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<BoardPosition | null>(null);
  const topLeftDark = (cols[0] + rows[0]) % 2 === 1 ? 0 : 1;
  const firstDark = { x: cols[topLeftDark], y: rows[0] };
  const tabStop = focused ?? selectedPiece ?? firstDark;

  const handleArrow = (event: KeyboardEvent, x: number, y: number) => {
    let r = rows.indexOf(y);
    let c = cols.indexOf(x);
    if (event.key === "ArrowLeft") c -= 2;
    else if (event.key === "ArrowRight") c += 2;
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      // One row up or down lands diagonally: right if there is room, else left.
      r += event.key === "ArrowUp" ? -1 : 1;
      c = c < 7 ? c + 1 : c - 1;
    } else return;

    event.preventDefault();
    if (r < 0 || r > 7 || c < 0 || c > 7) return;
    const next = { x: cols[c], y: rows[r] };
    setFocused(next);
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-square="${next.x}-${next.y}"]`)
      ?.focus();
  };

  return (
    <div className={`board ${className}`}>
      <div
        className="board-frame"
        role={interactive ? "group" : "img"}
        aria-label={t("board.label")}
      >
        {/* Rank numbers down the left rail, file letters along the bottom rail. */}
        <div
          aria-hidden
          className="board-coords board-ranks"
        >
          {rows.map((y) => (
            <span key={y}>{y + 1}</span>
          ))}
        </div>
        <div
          aria-hidden
          className="board-coords board-files"
        >
          {cols.map((x) => (
            <span key={x}>{String.fromCharCode(97 + x)}</span>
          ))}
        </div>

        <div className="board-grid" ref={gridRef}>
          {rows.map((y) =>
            cols.map((x) => {
              const cell = board[y]?.[x] ?? 0;
              const isDark = (x + y) % 2 === 1;
              const piece =
                cell !== 0 ? (
                  <Piece
                    cell={cell}
                    selected={selectedPiece?.x === x && selectedPiece?.y === y}
                    error={errorPosition?.x === x && errorPosition?.y === y}
                  />
                ) : null;

              // Light squares are never played on, so only dark ones take clicks and focus.
              if (isDark && interactive) {
                const name = squareName(x, y);
                return (
                  <button
                    key={`${x}-${y}`}
                    type="button"
                    className="square square--dark"
                    data-square={`${x}-${y}`}
                    tabIndex={tabStop.x === x && tabStop.y === y ? 0 : -1}
                    onClick={() => onSquareClick?.(x, y)}
                    onFocus={() => setFocused({ x, y })}
                    onKeyDown={(event) => handleArrow(event, x, y)}
                    aria-label={cell !== 0 ? `${name}, ${t(PIECE_KEYS[cell])}` : name}
                    aria-pressed={selectedPiece?.x === x && selectedPiece?.y === y}
                  >
                    {piece}
                  </button>
                );
              }

              return (
                <div
                  key={`${x}-${y}`}
                  className={`square ${isDark ? "square--dark" : "square--light"}`}
                >
                  {piece}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
