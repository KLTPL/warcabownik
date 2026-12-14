import { Logger, UseFilters } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import {
  type GameState,
  type MatchmakingClientToServerEvents,
  type MatchmakingServerToClientEvents,
  Side,
  SocketEvents,
} from "@warcabownik/shared";
import { CORS_ORIGIN } from "src/game/game.constants";
import { verifySocketToken } from "src/auth/guards/ws-jwt-auth.guard";
import { WsAuthExceptionFilter } from "src/gateway/game/game.gateway";
import { MatchmakingService } from "./matchmaking.service";

/** Set on connect; sockets without a valid token are disconnected. */
interface SocketData {
  userId: string;
}

type MatchmakingSocket = Socket<
  MatchmakingClientToServerEvents,
  MatchmakingServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const userRoom = (userId: string) => `user:${userId}`;

/**
 * Find-a-match queue. A client connects while it searches: JOIN_QUEUE puts
 * it in the queue, LEAVE_QUEUE or disconnecting takes it out, and both
 * players get MATCH_FOUND, on every tab searching, once paired.
 */
@WebSocketGateway({
  cors: { origin: CORS_ORIGIN },
  namespace: "/matchmaking",
})
export class MatchmakingGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server<
    MatchmakingClientToServerEvents,
    MatchmakingServerToClientEvents
  >;

  private readonly logger = new Logger(MatchmakingGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly matchmaking: MatchmakingService,
  ) {}

  // Guards only run on messages, so the handshake token is checked here.
  handleConnection(client: MatchmakingSocket): void {
    try {
      client.data.userId = verifySocketToken(this.jwtService, client).sub;
    } catch {
      client.emit(SocketEvents.EXCEPTION, {
        message: "Unauthorized",
        statusCode: 401,
      });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: MatchmakingSocket): Promise<void> {
    await this.matchmaking.leave(client.id);
  }

  @UseFilters(new WsAuthExceptionFilter())
  @SubscribeMessage(SocketEvents.JOIN_QUEUE)
  async handleJoin(@ConnectedSocket() client: MatchmakingSocket) {
    const { userId } = client.data;
    await client.join(userRoom(userId));
    const game = await this.matchmaking.join(userId, client.id);
    if (!game) return;
    this.logger.log(`Matched game ${game.id}`);
    this.notifyMatch(game, Side.WHITE);
    this.notifyMatch(game, Side.BLACK);
  }

  /** Returns once out of the queue; Nest sends that as the ack. */
  @UseFilters(new WsAuthExceptionFilter())
  @SubscribeMessage(SocketEvents.LEAVE_QUEUE)
  async handleLeave(@ConnectedSocket() client: MatchmakingSocket) {
    await this.matchmaking.leave(client.id);
    await client.leave(userRoom(client.data.userId));
    return true;
  }

  private notifyMatch(game: GameState, side: Side): void {
    const white = side === Side.WHITE;
    const playerId = white ? game.whitePlayerId : game.blackPlayerId;
    const opponentId = white ? game.blackPlayerId : game.whitePlayerId;
    const opponentName = white ? game.blackUsername : game.whiteUsername;
    if (!playerId || !opponentId) return;
    this.server.to(userRoom(playerId)).emit(SocketEvents.MATCH_FOUND, {
      gameId: game.id,
      opponent: { id: opponentId, username: opponentName ?? "" },
      side,
    });
  }
}
