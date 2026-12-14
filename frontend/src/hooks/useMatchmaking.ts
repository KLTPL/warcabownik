import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import {
  type MatchmakingClientToServerEvents,
  type MatchmakingServerToClientEvents,
  SocketEvents,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";

type MatchmakingSocket = Socket<
  MatchmakingServerToClientEvents,
  MatchmakingClientToServerEvents
>;

export type MatchmakingPhase = "connecting" | "searching" | "error";

export interface Matchmaking {
  phase: MatchmakingPhase;
  /** When the search started, in ms; null until queued. */
  since: number | null;
  /** Raw server code, translated at render time. */
  error: string | null;
  isCancelling: boolean;
  cancel: () => void;
}

/**
 * Searches for a random opponent while mounted: queues on connect (and
 * again after a reconnect), goes to the game once matched, and leaves the
 * queue on unmount. Must sit inside the router.
 */
export function useMatchmaking(): Matchmaking {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<MatchmakingPhase>("connecting");
  const [since, setSince] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const socketRef = useRef<MatchmakingSocket | null>(null);

  // The socket lives as long as the token, not as long as these helpers.
  const latest = useRef({ logout, navigate });
  useEffect(() => {
    latest.current = { logout, navigate };
  });

  useEffect(() => {
    if (!token) return;

    const socket: MatchmakingSocket = io(
      `${import.meta.env.VITE_SERVER_URL}/matchmaking`,
      { auth: { token } }
    );
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit(SocketEvents.JOIN_QUEUE);
      setPhase("searching");
      setError(null);
      setSince((prev) => prev ?? Date.now());
    });

    socket.on(SocketEvents.MATCH_FOUND, ({ gameId }) => {
      socket.disconnect();
      latest.current.navigate(`/game/${gameId}`, { replace: true });
    });

    socket.on(SocketEvents.EXCEPTION, ({ statusCode, message }) => {
      if (statusCode === 401) {
        latest.current.logout();
        latest.current.navigate("/auth");
        return;
      }
      // The server may keep this socket queued; stop searching altogether.
      socket.disconnect();
      setPhase("error");
      setError(message);
    });

    socket.on("connect_error", () => {
      setPhase("error");
      setError("unexpected");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  const cancel = () => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      navigate("/");
      return;
    }
    setIsCancelling(true);
    // A match made before the server handled this arrives first and wins.
    socket.emit(SocketEvents.LEAVE_QUEUE, () => {
      socket.disconnect();
      latest.current.navigate("/");
    });
  };

  return { phase, since, error, isCancelling, cancel };
}
