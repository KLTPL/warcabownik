import type { Query, QueryClient } from "@tanstack/react-query";

const isFriendsQuery = (query: Query) =>
  String(query.queryKey[0]).startsWith("/friends");

/**
 * Refetches every `/friends*` query: one change can move a user between the
 * friends, requests and blocked lists, and the add-friend page's lookup.
 */
export function invalidateFriendQueries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: isFriendsQuery });
}
