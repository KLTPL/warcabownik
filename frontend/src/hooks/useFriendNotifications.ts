import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Toast } from "@base-ui/react/toast";
import { io, type Socket } from "socket.io-client";
import {
  type NotificationServerToClientEvents,
  SocketEvents,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";
import { invalidateFriendQueries } from "@/lib/friendQueries";

type NotificationSocket = Socket<NotificationServerToClientEvents>;

const REQUEST_TOAST_TIMEOUT_MS = 10_000;

/**
 * Keeps a `/notifications` socket open while signed in: friends changes
 * made by other users refresh the friends data at once, and new or accepted
 * requests also show a toast. Must sit inside the router and Toast.Provider.
 */
export function useFriendNotifications() {
  const { token, logout } = useAuth();
  const queryClient = useQueryClient();
  const toastManager = Toast.useToastManager();
  const navigate = useNavigate();
  const { t } = useTranslation();

  // The socket lives as long as the token; the handlers read the latest
  // render's helpers through this ref instead of reconnecting when they change.
  const latest = useRef({ queryClient, toastManager, navigate, t, logout });
  useEffect(() => {
    latest.current = { queryClient, toastManager, navigate, t, logout };
  });

  useEffect(() => {
    if (!token) return;

    const socket: NotificationSocket = io(
      `${import.meta.env.VITE_SERVER_URL}/notifications`,
      { auth: { token } }
    );
    const refresh = () =>
      void invalidateFriendQueries(latest.current.queryClient);
    const viewFriends = () => ({
      children: latest.current.t("friends.view"),
      onClick: () => latest.current.navigate("/friends"),
    });

    socket.on(SocketEvents.FRIEND_REQUEST_RECEIVED, ({ from }) => {
      refresh();
      latest.current.toastManager.add({
        title: latest.current.t("friends.toastRequestTitle"),
        description: latest.current.t("friends.toastRequestBody", {
          username: from.username,
        }),
        timeout: REQUEST_TOAST_TIMEOUT_MS,
        actionProps: viewFriends(),
      });
    });

    socket.on(SocketEvents.FRIEND_REQUEST_ACCEPTED, ({ friend }) => {
      refresh();
      latest.current.toastManager.add({
        title: latest.current.t("friends.toastAcceptedTitle"),
        description: latest.current.t("friends.toastAcceptedBody", {
          username: friend.username,
        }),
        actionProps: viewFriends(),
      });
    });

    socket.on(SocketEvents.FRIENDS_CHANGED, refresh);

    // The server rejects an expired or invalid token on connect.
    socket.on(SocketEvents.EXCEPTION, (error) => {
      if (error.statusCode === 401) {
        latest.current.logout();
        latest.current.navigate("/auth");
      }
    });

    // Events missed while disconnected never replay, so catch up on reconnect.
    socket.io.on("reconnect", refresh);

    return () => {
      socket.io.off("reconnect", refresh);
      socket.disconnect();
    };
  }, [token]);
}
