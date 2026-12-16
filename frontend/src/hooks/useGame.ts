import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import {
  type ServerToClientEvents,
  type ClientToServerEvents,
  SocketEvents,
  SocketStatus,
  type GameClock,
  type GameState,
  type PlayerPresencePayload,
  Side,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";
import { decodeJwtPayload } from "@/lib/jwt";
import {
  applyMove,
  type Board,
  type BoardCell,
  type BoardPosition,
  getInitialBoard,
  parseBoard,
  squareName,
} from "@/lib/board";

// Board types live with the board helpers; re-exported for the screen.
export type { Board, BoardCell, BoardPosition } from "@/lib/board";

// Lets the player see their own move land before the AI answers it.
const AI_REPLY_DELAY_MS = 800;

// Kept as a discriminated union rather than a display string: the UI picks the
// badge variant from `kind`, so translating the label can never change styling.
export type ConnectionStatus =
  | { kind: "connecting" }
  | { kind: "connected" }
  | { kind: "error"; detail: string };

const getMyUserId = (): string | null => {
  const token = localStorage.getItem("token");
  if (!token) return null;
  return decodeJwtPayload(token)?.sub ?? null;
};

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function useGame(gameId: string | undefined) {
  const navigate = useNavigate();
  const { logout } = useAuth();

  // The socket is a mutable connection, not rendered state: keeping it in a ref
  // avoids a render pass that nothing on screen depends on.
  const socketRef = useRef<TypedSocket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>({
    kind: "connecting",
  });
  const [gameStatus, setGameStatus] = useState<string>("IN_PROGRESS");
  const [winner, setWinner] = useState<string | null>(null);
  // A move was sent and its result (and in AI games, the reply) not shown yet.
  const [awaitingServer, setAwaitingServer] = useState(false);
  const [myColor, setMyColor] = useState<Side | null>(null);
  const [isPvp, setIsPvp] = useState(false);
  // The other player's username; null in AI games and for spectators.
  const [opponentName, setOpponentName] = useState<string | null>(null);
  // Null until the first state arrives, so nothing can be moved before it.
  const [turn, setTurn] = useState<Side | null>(null);
  // When an away PvP opponent forfeits, in ms; null while they're here.
  const [opponentAwayUntil, setOpponentAwayUntil] = useState<number | null>(
    null
  );
  // Null for an untimed game. Counted down from `clockReceivedAt`, when the
  // state arrived, not from server timestamps a skewed client clock would misread.
  const [clock, setClock] = useState<GameClock | null>(null);
  const [clockReceivedAt, setClockReceivedAt] = useState(0);
  const [board, setBoard] = useState<Board>(getInitialBoard);
  const [selectedPiece, setSelectedPiece] = useState<BoardPosition | null>(
    null
  );
  const [errorPosition, setErrorPosition] = useState<BoardPosition | null>(
    null
  );
  // Raw server code for the last rejected move; translated at render time.
  const [moveError, setMoveError] = useState<string | null>(null);

  const aiDelayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const myId = getMyUserId();
  const isWinner = winner === myId;
  const isLoser = winner !== null && winner !== myId;
  const isMyTurn = myColor !== null && turn === myColor;

  useEffect(() => {
    if (!gameId) return;

    const token = localStorage.getItem("token");
    const newSocket: TypedSocket = io(
      `${import.meta.env.VITE_SERVER_URL}/game`,
      {
        auth: { token },
      }
    );

    newSocket.on("connect", () => {
      setStatus({ kind: "connected" });
      newSocket.emit(SocketEvents.JOIN_GAME, { gameId });
    });

    newSocket.on(SocketEvents.GAME_STATE_UPDATE, (updatedGame: GameState) => {
      setMyColor((prev) => {
        if (prev !== null) return prev;
        if (updatedGame.whitePlayerId === myId) return Side.WHITE;
        if (updatedGame.blackPlayerId === myId) return Side.BLACK;
        return prev;
      });

      const numericBoard = parseBoard(updatedGame.boardStateJson);
      const pvp = !!updatedGame.whitePlayerId && !!updatedGame.blackPlayerId;
      setIsPvp(pvp);
      setOpponentName(
        updatedGame.whitePlayerId === myId
          ? updatedGame.blackUsername
          : updatedGame.blackPlayerId === myId
            ? updatedGame.whiteUsername
            : null
      );

      const show = () => {
        setBoard(numericBoard);
        setTurn(updatedGame.turn);
        setClock(updatedGame.clock);
        setClockReceivedAt(Date.now());
        setAwaitingServer(false);
        if (updatedGame.status) setGameStatus(updatedGame.status);
        if (updatedGame.winnerId !== undefined) setWinner(updatedGame.winnerId);
      };

      if (aiDelayTimeoutRef.current) {
        clearTimeout(aiDelayTimeoutRef.current);
      }
      // A human opponent's move needs no staging.
      if (pvp) show();
      else aiDelayTimeoutRef.current = setTimeout(show, AI_REPLY_DELAY_MS);
    });

    newSocket.on(
      SocketEvents.PLAYER_PRESENCE,
      ({ userId, online, forfeitAt }: PlayerPresencePayload) => {
        if (userId === myId) return;
        setOpponentAwayUntil(
          !online && forfeitAt ? new Date(forfeitAt).getTime() : null
        );
      }
    );

    newSocket.on("connect_error", (err) => {
      setStatus({ kind: "error", detail: err.message });
    });

    newSocket.on(SocketEvents.EXCEPTION, (error) => {
      if (error.message === "Unauthorized" || error.statusCode === 401) {
        logout();
        navigate("/auth");
      }
    });

    socketRef.current = newSocket;

    return () => {
      if (aiDelayTimeoutRef.current) {
        clearTimeout(aiDelayTimeoutRef.current);
      }
      newSocket.off(SocketEvents.EXCEPTION);
      newSocket.off(SocketEvents.GAME_STATE_UPDATE);
      newSocket.off(SocketEvents.PLAYER_PRESENCE);
      newSocket.disconnect();
      socketRef.current = null;
    };
  }, [gameId, logout, navigate, myId]);

  const handleSquareClick = (x: number, y: number): void => {
    if (awaitingServer || gameStatus !== "IN_PROGRESS" || !isMyTurn) return;
    if ((x + y) % 2 === 0) return;

    const piece = board[y][x];
    const myPieceCodes: BoardCell[] = myColor === Side.BLACK ? [2, 4] : [1, 3];

    if (myPieceCodes.includes(piece)) {
      setMoveError(null);
      setSelectedPiece(
        selectedPiece?.x === x && selectedPiece?.y === y ? null : { x, y }
      );
      return;
    }

    const socket = socketRef.current;
    if (piece === 0 && selectedPiece && socket) {
      const from = selectedPiece;
      const to = { x, y };
      const rollbackBoard = board;

      setBoard(applyMove(board, from, to));
      setSelectedPiece(null);
      setAwaitingServer(true);

      socket.emit(
        SocketEvents.SEND_PLAYER_MOVE,
        {
          gameId: gameId!,
          move: { fromPosition: squareName(from), toPosition: squareName(to) },
        },
        (response) => {
          if (response.status === SocketStatus.ERROR) {
            if (aiDelayTimeoutRef.current) {
              clearTimeout(aiDelayTimeoutRef.current);
            }
            setBoard(rollbackBoard);
            setAwaitingServer(false);
            setErrorPosition(from);
            setMoveError(response.message);
            setTimeout(() => setErrorPosition(null), 500);
          }
        }
      );
    }
  };

  return {
    board,
    selectedPiece,
    errorPosition,
    moveError,
    status,
    gameStatus,
    winner,
    isAiThinking: awaitingServer && !isPvp,
    isWinner,
    isLoser,
    myColor,
    isPvp,
    opponentName,
    isMyTurn,
    turn,
    clock,
    clockReceivedAt,
    opponentAwayUntil,
    handleSquareClick,
  };
}
