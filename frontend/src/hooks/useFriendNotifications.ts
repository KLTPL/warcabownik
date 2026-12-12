import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Toast } from "@base-ui/react/toast";
import {
  type FriendRequestAcceptedPayload,
  type FriendRequestReceivedPayload,
  SocketEvents,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";
import type { NotificationSocket } from "@/hooks/useNotificationSocket";
import { invalidateFriendQueries } from "@/lib/friendQueries";
import { useFriendsControllerListRequests } from "@/api/endpoints/friends/friends";

const REQUEST_TOAST_TIMEOUT_MS = 10_000;
const FRIENDS_PATH = "/friends";

// Toast ids are derived, not random, so a toast can be closed once what it
// announces is handled, and a repeated event updates its toast in place.
const TOAST_PREFIX = "friends:";
const requestToastId = (requestId: string) =>
  `${TOAST_PREFIX}request:${requestId}`;
const acceptedToastId = (userId: string) => `${TOAST_PREFIX}accepted:${userId}`;

/**
 * Listens on the `/notifications` socket: friends changes made by other
 * users refresh the friends data at once, and new or accepted requests also
 * show a toast. Must sit inside the router and Toast.Provider.
 *
 * Toast timers pause while the window is unfocused, so the toasts are also
 * closed in code: on opening the friends page, and when the request a toast
 * announces is no longer pending.
 */
export function useFriendNotifications(socket: NotificationSocket | null) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const toastManager = Toast.useToastManager();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { data: requests } = useFriendsControllerListRequests({
    query: { enabled: token !== null },
  });

  // The handlers read the latest render's helpers through this ref instead
  // of resubscribing when they change.
  const latest = useRef({ queryClient, toastManager, navigate, pathname, t });
  useEffect(() => {
    latest.current = { queryClient, toastManager, navigate, pathname, t };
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
    if (!socket) return;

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

    const onRequestReceived = ({
      requestId,
      from,
    }: FriendRequestReceivedPayload) => {
      refresh();
      const { t } = latest.current;
      show(
        requestToastId(requestId),
        t("friends.toastRequestTitle"),
        t("friends.toastRequestBody", { username: from.username }),
        REQUEST_TOAST_TIMEOUT_MS
      );
    };

    const onRequestAccepted = ({ friend }: FriendRequestAcceptedPayload) => {
      refresh();
      const { t } = latest.current;
      show(
        acceptedToastId(friend.id),
        t("friends.toastAcceptedTitle"),
        t("friends.toastAcceptedBody", { username: friend.username })
      );
    };

    socket.on(SocketEvents.FRIEND_REQUEST_RECEIVED, onRequestReceived);
    socket.on(SocketEvents.FRIEND_REQUEST_ACCEPTED, onRequestAccepted);
    socket.on(SocketEvents.FRIENDS_CHANGED, refresh);
    // Events missed while disconnected never replay, so catch up on reconnect.
    socket.io.on("reconnect", refresh);

    return () => {
      socket.off(SocketEvents.FRIEND_REQUEST_RECEIVED, onRequestReceived);
      socket.off(SocketEvents.FRIEND_REQUEST_ACCEPTED, onRequestAccepted);
      socket.off(SocketEvents.FRIENDS_CHANGED, refresh);
      socket.io.off("reconnect", refresh);
    };
  }, [socket]);
}
