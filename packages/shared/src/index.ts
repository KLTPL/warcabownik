export type GameStatus = "IN_PROGRESS" | "FINISHED" | "DRAW" | "ABANDONED";

export enum SocketEvents {
  JOIN_GAME = "JOIN_GAME",
  SEND_PLAYER_MOVE = "SEND_PLAYER_MOVE",
  GAME_STATE_UPDATE = "GAME_STATE_UPDATE",
  MOVE_ERROR = "MOVE_ERROR",
  // `/notifications` namespace: pushed to the user a friends change affects.
  FRIEND_REQUEST_RECEIVED = "FRIEND_REQUEST_RECEIVED",
  FRIEND_REQUEST_ACCEPTED = "FRIEND_REQUEST_ACCEPTED",
  /** Anything else that changed the user's friends, requests or blocks. */
  FRIENDS_CHANGED = "FRIENDS_CHANGED",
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

export interface GameState {
  id: string;
  whitePlayerId: string | null;
  blackPlayerId: string | null;
  boardStateJson: string;
  status: GameStatus;
  winnerId: string | null;
  /** Whose move it is; meaningless once the game is over. */
  turn: Side;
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

export interface NotificationServerToClientEvents {
  [SocketEvents.FRIEND_REQUEST_RECEIVED]: (
    payload: FriendRequestReceivedPayload,
  ) => void;
  [SocketEvents.FRIEND_REQUEST_ACCEPTED]: (
    payload: FriendRequestAcceptedPayload,
  ) => void;
  [SocketEvents.FRIENDS_CHANGED]: () => void;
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
