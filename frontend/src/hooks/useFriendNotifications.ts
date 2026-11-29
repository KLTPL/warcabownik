import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
import { useFriendsControllerListRequests } from "@/api/endpoints/friends/friends";

type NotificationSocket = Socket<NotificationServerToClientEvents>;

const REQUEST_TOAST_TIMEOUT_MS = 10_000;
const FRIENDS_PATH = "/friends";

// Toast ids are derived, not random, so a toast can be closed once what it
// announces is handled, and a repeated event updates its toast in place.
const TOAST_PREFIX = "friends:";
const requestToastId = (requestId: string) =>
  `${TOAST_PREFIX}request:${requestId}`;
const acceptedToastId = (userId: string) => `${TOAST_PREFIX}accepted:${userId}`;

/**
 * Keeps a `/notifications` socket open while signed in: friends changes
 * made by other users refresh the friends data at once, and new or accepted
 * requests also show a toast. Must sit inside the router and Toast.Provider.
 *
 * Toast timers pause while the window is unfocused, so the toasts are also
 * closed in code: on opening the friends page, and when the request a toast
 * announces is no longer pending.
 */
export function useFriendNotifications() {
  const { token, logout } = useAuth();
  const queryClient = useQueryClient();
  const toastManager = Toast.useToastManager();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { data: requests } = useFriendsControllerListRequests({
    query: { enabled: token !== null },
  });

  // The socket lives as long as the token; the handlers read the latest
  // render's helpers through this ref instead of reconnecting when they change.
  const latest = useRef({
    queryClient,
    toastManager,
    navigate,
    pathname,
    t,
    logout,
  });
  useEffect(() => {
    latest.current = {
      queryClient,
      toastManager,
      navigate,
      pathname,
      t,
      logout,
    };
  });

  const onFriendsPage = pathname.startsWith(FRIENDS_PATH);

  useEffect(() => {
    if (!onFriendsPage) return;
    for (const toast of latest.current.toastManager.toasts) {
      if (toast.id.startsWith(TOAST_PREFIX))
        latest.current.toastManager.close(toast.id);
    }
  }, [onFriendsPage]);

  useEffect(() => {
    if (!requests) return;
    const pending = new Set(requests.incoming.map((r) => requestToastId(r.id)));
    for (const toast of latest.current.toastManager.toasts) {
      const isRequestToast = toast.id.startsWith(`${TOAST_PREFIX}request:`);
      if (isRequestToast && !pending.has(toast.id)) {
        latest.current.toastManager.close(toast.id);
      }
    }
  }, [requests]);

  useEffect(() => {
    if (!token) return;

    const socket: NotificationSocket = io(
      `${import.meta.env.VITE_SERVER_URL}/notifications`,
      { auth: { token } }
    );
    const refresh = () =>
      void invalidateFriendQueries(latest.current.queryClient);

    const show = (
      id: string,
      title: string,
      description: string,
      timeout?: number
    ) => {
      const { toastManager, navigate, pathname, t } = latest.current;
      toastManager.add({
        id,
        title,
        description,
        timeout,
        // Already on the page "View" would open, so there is nothing to offer.
        actionProps: pathname.startsWith(FRIENDS_PATH)
          ? undefined
          : {
              children: t("friends.view"),
              onClick: () => {
                toastManager.close(id);
                navigate(FRIENDS_PATH);
              },
            },
      });
    };

    socket.on(SocketEvents.FRIEND_REQUEST_RECEIVED, ({ requestId, from }) => {
      refresh();
      const { t } = latest.current;
      show(
        requestToastId(requestId),
        t("friends.toastRequestTitle"),
        t("friends.toastRequestBody", { username: from.username }),
        REQUEST_TOAST_TIMEOUT_MS
      );
    });

    socket.on(SocketEvents.FRIEND_REQUEST_ACCEPTED, ({ friend }) => {
      refresh();
      const { t } = latest.current;
      show(
        acceptedToastId(friend.id),
        t("friends.toastAcceptedTitle"),
        t("friends.toastAcceptedBody", { username: friend.username })
      );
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
