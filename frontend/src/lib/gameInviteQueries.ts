import type { Query, QueryClient } from "@tanstack/react-query";

const isGameInvitesQuery = (query: Query) =>
  String(query.queryKey[0]).startsWith("/game-invites");

/** Refetches every `/game-invites*` query: the incoming list and any invite page. */
export function invalidateGameInviteQueries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: isGameInvitesQuery });
}
