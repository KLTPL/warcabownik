import type { Friendship } from "generated/prisma/client";
import { FriendshipStatus } from "generated/prisma/enums";
import { PublicUserDto, RelationStatus } from "./dto/friends-responses.dto";

/** Fields of User that other users may see. */
export const PUBLIC_USER_SELECT = { id: true, username: true } as const;

/** Include both ends of a friendship as public users. */
export const WITH_USERS = {
  requester: { select: PUBLIC_USER_SELECT },
  addressee: { select: PUBLIC_USER_SELECT },
} as const;

export type FriendshipWithUsers = Friendship & {
  requester: PublicUserDto;
  addressee: PublicUserDto;
};

/** Order-independent key, so a pair of users maps to exactly one row. */
export function pairKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}

/** The end of the friendship that isn't `me`. */
export function otherUser(row: FriendshipWithUsers, me: string): PublicUserDto {
  return row.requesterId === me ? row.addressee : row.requester;
}

/**
 * The current user's view of a pair's row, or "BLOCKED_BY_THEM", which
 * callers must hide as if the other user didn't exist.
 */
export function relationOf(
  row: Friendship | null,
  me: string,
): RelationStatus | "BLOCKED_BY_THEM" {
  if (!row) return RelationStatus.NONE;
  const mine = row.requesterId === me;
  switch (row.status) {
    case FriendshipStatus.ACCEPTED:
      return RelationStatus.FRIENDS;
    case FriendshipStatus.PENDING:
      return mine ? RelationStatus.OUTGOING : RelationStatus.INCOMING;
    case FriendshipStatus.BLOCKED:
      return mine ? RelationStatus.BLOCKED : "BLOCKED_BY_THEM";
  }
}
