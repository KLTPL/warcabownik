/** Path of an invite's page: its landing page as a link, and the sender's lobby. */
export function gameInvitePath(inviteId: string): string {
  return `/play/${encodeURIComponent(inviteId)}`;
}

/** Shareable link that opens the invite's page. */
export function gameInviteLink(inviteId: string): string {
  return `${window.location.origin}${gameInvitePath(inviteId)}`;
}
