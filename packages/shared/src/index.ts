export type GameStatus = "IN_PROGRESS" | "FINISHED" | "DRAW" | "ABANDONED";

export enum SocketEvents {
  JOIN_GAME = "JOIN_GAME",
  SEND_PLAYER_MOVE = "SEND_PLAYER_MOVE",
  GAME_STATE_UPDATE = "GAME_STATE_UPDATE",
  MOVE_ERROR = "MOVE_ERROR",
  /** `/game` namespace: a PvP player connected or left the game. */
  PLAYER_PRESENCE = "PLAYER_PRESENCE",
  // `/notifications` namespace: pushed to the user a friends change affects.
  FRIEND_REQUEST_RECEIVED = "FRIEND_REQUEST_RECEIVED",
  FRIEND_REQUEST_ACCEPTED = "FRIEND_REQUEST_ACCEPTED",
  /** Anything else that changed the user's friends, requests or blocks. */
  FRIENDS_CHANGED = "FRIENDS_CHANGED",
  GAME_INVITE_RECEIVED = "GAME_INVITE_RECEIVED",
  /** A game invite was accepted, declined or cancelled. */
  GAME_INVITE_UPDATED = "GAME_INVITE_UPDATED",
  // `/matchmaking` namespace: searching for a random opponent.
  JOIN_QUEUE = "JOIN_QUEUE",
  LEAVE_QUEUE = "LEAVE_QUEUE",
  MATCH_FOUND = "MATCH_FOUND",
  // Emitted by the gateway's exception filter; the name is fixed by NestJS.
  EXCEPTION = "exception",
}

export enum SocketStatus {
  SUCCESS = "SUCCESS",
  ERROR = "ERROR",
}

export enum Side {
  WHITE = "WHITE",
  BLACK = "BLACK",
}

// Core Game Types
export interface MovePayload {
  fromPosition: string;
  toPosition: string;
}

/** A Fischer clock: time per player, plus `incrementMs` once their turn passes. */
export interface TimeControl {
  initialMs: number;
  incrementMs: number;
}

/** The clock every matchmaking game is played with. */
export const MATCHMAKING_TIME_CONTROL: TimeControl = {
  initialMs: 5 * 60_000,
  incrementMs: 3_000,
};

/**
 * Time left per side as of when the server built the state. The side in
 * `turn` keeps running while the game is in progress, so clients count down
 * from when the state arrived. 0 means that side lost on time.
 */
export interface GameClock extends TimeControl {
  whiteMs: number;
  blackMs: number;
}

export interface GameState {
  id: string;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  boardStateJson: string;
  status: GameStatus;
  winnerId: string | null;
  /** Whose move it is; meaningless once the game is over. */
  turn: Side;
  /** Null for the AI's side. */
  whiteUsername: string | null;
  blackUsername: string | null;
  /** Null for an untimed game. */
  clock: GameClock | null;
}

/**
 * A PvP player's connection to their game. `forfeitAt` is set while they
 * are away: the game ends then unless they come back.
 */
export interface PlayerPresencePayload {
  userId: string;
  online: boolean;
  forfeitAt: string | null;
}

// Socket.io Acknowledgement Responses
export type PlayerMoveResponse =
  | { status: SocketStatus.SUCCESS; game: GameState }
  | { status: SocketStatus.ERROR; message: string };

// Shape the gateway's exception filter puts on the wire.
export interface WsExceptionPayload {
  message: string;
  statusCode: number;
}

// Events emitted by the NestJS Server, listened to by the React Client
export interface ServerToClientEvents {
  [SocketEvents.GAME_STATE_UPDATE]: (game: GameState) => void;
  [SocketEvents.MOVE_ERROR]: (error: { message: string }) => void;
  [SocketEvents.PLAYER_PRESENCE]: (presence: PlayerPresencePayload) => void;
  [SocketEvents.EXCEPTION]: (error: WsExceptionPayload) => void;
}

// Friends notifications (`/notifications` namespace, server → client only)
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

/** EXPIRED is never stored: a PENDING invite past its `expiresAt` is it. */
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
  /** Set once the invite is accepted. */
  gameId: string | null;
  /** Who made the change, so a client can skip news of its own action. */
  by: FriendUser;
}

export interface NotificationServerToClientEvents {
  [SocketEvents.FRIEND_REQUEST_RECEIVED]: (
    payload: FriendRequestReceivedPayload,
  ) => void;
  [SocketEvents.FRIEND_REQUEST_ACCEPTED]: (
    payload: FriendRequestAcceptedPayload,
  ) => void;
  [SocketEvents.FRIENDS_CHANGED]: () => void;
  [SocketEvents.GAME_INVITE_RECEIVED]: (
    payload: GameInviteReceivedPayload,
  ) => void;
  [SocketEvents.GAME_INVITE_UPDATED]: (
    payload: GameInviteUpdatedPayload,
  ) => void;
  [SocketEvents.EXCEPTION]: (error: WsExceptionPayload) => void;
}

// Events emitted by the React Client, listened to by the NestJS Server
export interface ClientToServerEvents {
  [SocketEvents.JOIN_GAME]: (payload: { gameId: string }) => void;
  [SocketEvents.SEND_PLAYER_MOVE]: (
    payload: { gameId: string; move: MovePayload },
    callback: (response: PlayerMoveResponse) => void,
  ) => void;
}

// Matchmaking (`/matchmaking` namespace)
export interface MatchFoundPayload {
  gameId: string;
  opponent: FriendUser;
  /** The side the receiving player plays. */
  side: Side;
}

export interface MatchmakingClientToServerEvents {
  [SocketEvents.JOIN_QUEUE]: () => void;
  /** Acked once out of the queue; a MATCH_FOUND sent before the ack wins. */
  [SocketEvents.LEAVE_QUEUE]: (ack: () => void) => void;
}

export interface MatchmakingServerToClientEvents {
  [SocketEvents.MATCH_FOUND]: (payload: MatchFoundPayload) => void;
  [SocketEvents.EXCEPTION]: (error: WsExceptionPayload) => void;
}
