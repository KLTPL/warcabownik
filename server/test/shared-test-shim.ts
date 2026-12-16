// Jest-only stand-in for `@warcabownik/shared`, mapped via moduleNameMapper.
//
// `packages/shared` is published as an ESM package ("type": "module" in its
// package.json). Under this project's "nodenext" module resolution, any file
// that value-imports from it (not just types) compiles to a native ESM
// `require()`/`import` that ts-jest's CommonJS test runtime can't load. Since
// the only runtime (non type-only) exports backend code needs from the
// shared package are the `Side`, `SocketStatus` and `SocketEvents` enums and
// `MATCHMAKING_TIME_CONTROL`, this shim re-declares just those here, under a
// package boundary jest can execute as CommonJS. Keep their values identical to packages/shared/src/index.ts.
export enum Side {
  WHITE = "WHITE",
  BLACK = "BLACK",
}

export enum SocketStatus {
  SUCCESS = "SUCCESS",
  ERROR = "ERROR",
}

export enum SocketEvents {
  JOIN_GAME = "JOIN_GAME",
  SEND_PLAYER_MOVE = "SEND_PLAYER_MOVE",
  GAME_STATE_UPDATE = "GAME_STATE_UPDATE",
  MOVE_ERROR = "MOVE_ERROR",
  PLAYER_PRESENCE = "PLAYER_PRESENCE",
  FRIEND_REQUEST_RECEIVED = "FRIEND_REQUEST_RECEIVED",
  FRIEND_REQUEST_ACCEPTED = "FRIEND_REQUEST_ACCEPTED",
  FRIENDS_CHANGED = "FRIENDS_CHANGED",
  GAME_INVITE_RECEIVED = "GAME_INVITE_RECEIVED",
  GAME_INVITE_UPDATED = "GAME_INVITE_UPDATED",
  JOIN_QUEUE = "JOIN_QUEUE",
  LEAVE_QUEUE = "LEAVE_QUEUE",
  MATCH_FOUND = "MATCH_FOUND",
  EXCEPTION = "exception",
}

export interface FriendUser {
  id: string;
  username: string;
}

export interface FriendRequestReceivedPayload {
  requestId: string;
  from: FriendUser;
}

export interface FriendRequestAcceptedPayload {
  friend: FriendUser;
}

export type GameInviteStatus =
  "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";

export interface GameInviteReceivedPayload {
  inviteId: string;
  from: FriendUser;
  expiresAt: string;
}

export interface GameInviteUpdatedPayload {
  inviteId: string;
  status: GameInviteStatus;
  gameId: string | null;
  by: FriendUser;
}

export interface PlayerPresencePayload {
  userId: string;
  online: boolean;
  forfeitAt: string | null;
}

export type NotificationServerToClientEvents = Record<
  string,
  (...args: never[]) => void
>;

export interface TimeControl {
  initialMs: number;
  incrementMs: number;
}

export const MATCHMAKING_TIME_CONTROL: TimeControl = {
  initialMs: 5 * 60_000,
  incrementMs: 3_000,
};

export interface GameClock extends TimeControl {
  whiteMs: number;
  blackMs: number;
}

export type GameStatus = "IN_PROGRESS" | "FINISHED" | "DRAW" | "ABANDONED";

export interface GameState {
  id: string;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  boardStateJson: string;
  status: GameStatus;
  winnerId: string | null;
  turn: Side;
  whiteUsername: string | null;
  blackUsername: string | null;
  clock: GameClock | null;
}

export interface MovePayload {
  fromPosition: string;
  toPosition: string;
}

export interface MatchFoundPayload {
  gameId: string;
  opponent: FriendUser;
  side: Side;
}

export type MatchmakingClientToServerEvents = Record<
  string,
  (...args: never[]) => void
>;

export type MatchmakingServerToClientEvents = Record<
  string,
  (...args: never[]) => void
>;
