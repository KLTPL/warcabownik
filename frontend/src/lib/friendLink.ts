/** Shareable link that opens the add-friend page for `username`. */
export function friendLink(username: string): string {
  return `${window.location.origin}/friends/add/${encodeURIComponent(username)}`;
}
