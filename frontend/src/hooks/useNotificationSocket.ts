import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import {
  type NotificationServerToClientEvents,
  SocketEvents,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";

export type NotificationSocket = Socket<NotificationServerToClientEvents>;

/**
 * Keeps one `/notifications` socket open while signed in, for the hooks
 * that listen on it. Null while signed out and until first connected. Must
 * sit inside the router.
 */
export function useNotificationSocket(): NotificationSocket | null {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [socket, setSocket] = useState<NotificationSocket | null>(null);

  // The socket lives as long as the token, not as long as these helpers.
  const latest = useRef({ logout, navigate });
  useEffect(() => {
    latest.current = { logout, navigate };
  });

  useEffect(() => {
    if (!token) return;

    const next: NotificationSocket = io(
      `${import.meta.env.VITE_SERVER_URL}/notifications`,
      { auth: { token } }
    );

    // The server rejects an expired or invalid token on connect.
    next.on(SocketEvents.EXCEPTION, (error) => {
      if (error.statusCode === 401) {
        latest.current.logout();
        latest.current.navigate("/auth");
      }
    });

    // Handed to the listening hooks once connected: the server sends nothing
    // before that. Reconnects hand over the same socket, a no-op.
    next.on("connect", () => setSocket(next));
    return () => {
      next.disconnect();
      setSocket(null);
    };
  }, [token]);

  return socket;
}
