import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Toast } from "@base-ui/react/toast";
import {
  type GameInviteReceivedPayload,
  type GameInviteUpdatedPayload,
  SocketEvents,
} from "@warcabownik/shared";
import { useAuth } from "@/context/auth-context";
import type { NotificationSocket } from "@/hooks/useNotificationSocket";
import { gameInvitePath } from "@/lib/gameInviteLink";
import { invalidateGameInviteQueries } from "@/lib/gameInviteQueries";
import { decodeJwtPayload } from "@/lib/jwt";
import { useGameInvitesControllerListIncoming } from "@/api/endpoints/game-invites/game-invites";

// Long enough to come and play: the game ends if the sender doesn't show.
const ACCEPTED_TOAST_TIMEOUT_MS = 60_000;

// Derived ids, so a toast can be closed once its invite is handled.
const INVITE_TOAST_PREFIX = "invites:invite:";
const inviteToastId = (inviteId: string) => `${INVITE_TOAST_PREFIX}${inviteId}`;
const acceptedToastId = (inviteId: string) => `invites:accepted:${inviteId}`;

/**
 * Listens on the `/notifications` socket for game invites: a new invite
 * shows a toast until it expires, and an invite the other side accepted
 * offers to join the game. Every change refreshes the invite queries. Must
 * sit inside the router and Toast.Provider.
 */
export function useGameInviteNotifications(socket: NotificationSocket | null) {
  const { token } = useAuth();
  const myId = token ? (decodeJwtPayload(token)?.sub ?? null) : null;
  const queryClient = useQueryClient();
  const toastManager = Toast.useToastManager();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { data: incoming } = useGameInvitesControllerListIncoming({
    query: { enabled: token !== null },
  });

  // The handlers read the latest render's helpers through this ref instead
  // of resubscribing when they change.
  const latest = useRef({
    queryClient,
    toastManager,
    navigate,
    pathname,
    t,
    myId,
  });
  useEffect(() => {
    latest.current = { queryClient, toastManager, navigate, pathname, t, myId };
  });

  // Toast timers pause while the window is unfocused, so an invite handled
  // elsewhere (another tab, the dashboard) closes its toast here.
  useEffect(() => {
    if (!incoming) return;
    const open = new Set(incoming.invites.map((i) => inviteToastId(i.id)));
    const { toastManager } = latest.current;
    for (const toast of toastManager.toasts) {
      if (toast.id.startsWith(INVITE_TOAST_PREFIX) && !open.has(toast.id)) {
        toastManager.close(toast.id);
      }
    }
  }, [incoming]);

  useEffect(() => {
    if (!socket) return;

    const refresh = () =>
      void invalidateGameInviteQueries(latest.current.queryClient);

    const onReceived = ({
      inviteId,
      from,
      expiresAt,
    }: GameInviteReceivedPayload) => {
      refresh();
      const { toastManager, navigate, pathname, t } = latest.current;
      const path = gameInvitePath(inviteId);
      const remaining = new Date(expiresAt).getTime() - Date.now();
      if (pathname === path || remaining <= 0) return;
      const id = inviteToastId(inviteId);
      toastManager.add({
        id,
        title: t("invites.toastTitle"),
        description: t("invites.toastBody", { username: from.username }),
        timeout: remaining,
        actionProps: {
          children: t("invites.view"),
          onClick: () => {
            toastManager.close(id);
            navigate(path);
          },
        },
      });
    };

    const onUpdated = ({
      inviteId,
      status,
      gameId,
      by,
    }: GameInviteUpdatedPayload) => {
      refresh();
      const { toastManager, navigate, pathname, t, myId } = latest.current;
      toastManager.close(inviteToastId(inviteId));
      // The invite's own page follows the change by itself.
      const onItsPage = pathname === gameInvitePath(inviteId);
      if (status !== "ACCEPTED" || !gameId || by.id === myId || onItsPage) {
        return;
      }
      const id = acceptedToastId(inviteId);
      toastManager.add({
        id,
        title: t("invites.toastAcceptedTitle"),
        description: t("invites.toastAcceptedBody", { username: by.username }),
        timeout: ACCEPTED_TOAST_TIMEOUT_MS,
        actionProps: {
          children: t("invites.play"),
          onClick: () => {
            toastManager.close(id);
            navigate(`/game/${gameId}`);
          },
        },
      });
    };

    socket.on(SocketEvents.GAME_INVITE_RECEIVED, onReceived);
    socket.on(SocketEvents.GAME_INVITE_UPDATED, onUpdated);
    // Events missed while disconnected never replay, so catch up on reconnect.
    socket.io.on("reconnect", refresh);

    return () => {
      socket.off(SocketEvents.GAME_INVITE_RECEIVED, onReceived);
      socket.off(SocketEvents.GAME_INVITE_UPDATED, onUpdated);
      socket.io.off("reconnect", refresh);
    };
  }, [socket]);
}
