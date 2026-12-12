import { Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import {
  type FriendRequestAcceptedPayload,
  type FriendRequestReceivedPayload,
  type GameInviteReceivedPayload,
  type GameInviteUpdatedPayload,
  type NotificationServerToClientEvents,
  SocketEvents,
} from "@warcabownik/shared";
import { CORS_ORIGIN } from "src/game/game.constants";
import { verifySocketToken } from "src/auth/guards/ws-jwt-auth.guard";

type NotificationSocket = Socket<
  Record<string, never>,
  NotificationServerToClientEvents
>;

const userRoom = (userId: string) => `user:${userId}`;

/**
 * Push-only channel: each signed-in client joins its user's room on connect,
 * and the friends and game-invite services emit there when something changes
 * for that user.
 * Every open tab of the user gets the event.
 */
@WebSocketGateway({
  cors: { origin: CORS_ORIGIN },
  namespace: "/notifications",
})
export class FriendsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server<Record<string, never>, NotificationServerToClientEvents>;

  private readonly logger = new Logger(FriendsGateway.name);

  constructor(private readonly jwtService: JwtService) {}

  // Guards only run on messages, so the handshake token is checked here.
  async handleConnection(client: NotificationSocket): Promise<void> {
    let userId: string;
    try {
      userId = verifySocketToken(this.jwtService, client).sub;
    } catch {
      client.emit(SocketEvents.EXCEPTION, {
        message: "Unauthorized",
        statusCode: 401,
      });
      client.disconnect(true);
      return;
    }
    await client.join(userRoom(userId));
    this.logger.log(`Client ${client.id} subscribed to notifications`);
  }

  requestReceived(userId: string, payload: FriendRequestReceivedPayload) {
    this.server
      .to(userRoom(userId))
      .emit(SocketEvents.FRIEND_REQUEST_RECEIVED, payload);
  }

  requestAccepted(userId: string, payload: FriendRequestAcceptedPayload) {
    this.server
      .to(userRoom(userId))
      .emit(SocketEvents.FRIEND_REQUEST_ACCEPTED, payload);
  }

  changed(userId: string) {
    this.server.to(userRoom(userId)).emit(SocketEvents.FRIENDS_CHANGED);
  }

  gameInviteReceived(userId: string, payload: GameInviteReceivedPayload) {
    this.server
      .to(userRoom(userId))
      .emit(SocketEvents.GAME_INVITE_RECEIVED, payload);
  }

  gameInviteUpdated(userId: string, payload: GameInviteUpdatedPayload) {
    this.server
      .to(userRoom(userId))
      .emit(SocketEvents.GAME_INVITE_UPDATED, payload);
  }
}
