import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApiErrorCode } from "@/lib/apiError";
import {
  friendsControllerAcceptRequest,
  friendsControllerBlock,
  friendsControllerDeleteRequest,
  friendsControllerRemove,
  friendsControllerSendRequest,
  friendsControllerUnblock,
} from "../api/endpoints/friends/friends";
import type { UserRelationDto } from "../api/models";

/**
 * Friend-list mutations for one card. Every change can move a user between
 * the friends, requests and blocked lists, so each one refetches all
 * `/friends*` queries rather than just the caller's.
 */
export function useFriendActions() {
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
      // Shown inline; a stale list (e.g. a request cancelled meanwhile) is
      // corrected by the refetch below.
      setError(getApiErrorCode(err));
      return null;
    } finally {
      setBusy(null);
      await queryClient.invalidateQueries({
        predicate: (query) => String(query.queryKey[0]).startsWith("/friends"),
      });
    }
  };

  return {
    error,
    isBusy: (action: string, id: string) => busy === `${action}:${id}`,
    /** Resolves to the new relation, or null when the server refused. */
    sendRequest: (username: string): Promise<UserRelationDto | null> =>
      run(`send:${username}`, () => friendsControllerSendRequest({ username })),
    accept: (requestId: string) =>
      run(`accept:${requestId}`, () =>
        friendsControllerAcceptRequest(requestId)
      ),
    decline: (requestId: string) =>
      run(`decline:${requestId}`, () =>
        friendsControllerDeleteRequest(requestId)
      ),
    remove: (userId: string) =>
      run(`remove:${userId}`, () => friendsControllerRemove(userId)),
    block: (userId: string) =>
      run(`block:${userId}`, () => friendsControllerBlock(userId)),
    unblock: (userId: string) =>
      run(`unblock:${userId}`, () => friendsControllerUnblock(userId)),
  };
}
