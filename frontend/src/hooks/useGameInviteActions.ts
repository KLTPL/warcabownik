import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApiErrorCode } from "@/lib/apiError";
import { invalidateGameInviteQueries } from "@/lib/gameInviteQueries";
import {
  gameInvitesControllerAccept,
  gameInvitesControllerCancel,
  gameInvitesControllerCreate,
  gameInvitesControllerDecline,
} from "../api/endpoints/game-invites/game-invites";
import type { TimeControl } from "@warcabownik/shared";
import type { GameInviteDto, InviteSide } from "../api/models";

/**
 * Game-invite mutations for one card or page, mirroring `useFriendActions`:
 * an error to show inline, which call is in flight, and a refetch of every
 * invite query afterwards.
 */
export function useGameInviteActions() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  // "<action>:<id>" of the call in flight, so only its row shows a spinner.
  const [busy, setBusy] = useState<string | null>(null);

  const run = async <T>(
    key: string,
    call: () => Promise<T>
  ): Promise<T | null> => {
    setError(null);
    setBusy(key);
    try {
      return await call();
    } catch (err) {
      // Shown inline; a stale list is corrected by the refetch below.
      setError(getApiErrorCode(err));
      return null;
    } finally {
      setBusy(null);
      await invalidateGameInviteQueries(queryClient);
    }
  };

  return {
    error,
    isBusy: (action: string, id: string) => busy === `${action}:${id}`,
    /**
     * No friend: a link invite; no clock: an untimed game. Resolves to null
     * when the server refused.
     */
    create: (
      side: InviteSide,
      friendId?: string,
      timeControl: TimeControl | null = null
    ): Promise<GameInviteDto | null> =>
      run(`create:${friendId ?? "link"}`, () =>
        gameInvitesControllerCreate({
          side,
          friendId,
          clockInitialMs: timeControl?.initialMs,
          clockIncrementMs: timeControl?.incrementMs,
        })
      ),
    /** Resolves to the accepted invite, carrying the new game's id. */
    accept: (inviteId: string): Promise<GameInviteDto | null> =>
      run(`accept:${inviteId}`, () => gameInvitesControllerAccept(inviteId)),
    decline: (inviteId: string) =>
      run(`decline:${inviteId}`, () => gameInvitesControllerDecline(inviteId)),
    cancel: (inviteId: string) =>
      run(`cancel:${inviteId}`, () => gameInvitesControllerCancel(inviteId)),
  };
}
