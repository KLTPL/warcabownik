import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  ConnectedSocket,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
  UseFilters,
  UseGuards,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { GameService } from "../../game/game.service";
import { PvpGameService } from "../../game/pvp-game.service";
import { CORS_ORIGIN } from "../../game/game.constants";
import {
  verifySocketToken,
  WsJwtGuard,
} from "src/auth/guards/ws-jwt-auth.guard";
import {
  ClientToServerEvents,
  GameState,
  MovePayload,
  PlayerMoveResponse,
  ServerToClientEvents,
  SocketEvents,
  SocketStatus,
} from "@warcabownik/shared";
import { AiService } from "src/ai/ai.service";
import { WithSocketUser } from "src/auth/auth.types";
import { GamePresence } from "./game-presence";
import { GameClockWatcher } from "./game-clock-watcher";

/** Set on connect when the handshake carried a valid access token. */
interface SocketData {
  userId?: string;
}

type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

/** The other player of a game, or null if `userId` isn't one of them. */
function opponentOf(game: GameState, userId: string): string | null {
  if (game.whitePlayerId === userId) return game.blackPlayerId;
  if (game.blackPlayerId === userId) return game.whitePlayerId;
  return null;
}

interface AuthenticatedSocket extends TypedSocket, WithSocketUser {}

@Catch()
export class WsAuthExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const client = host.switchToWs().getClient<TypedSocket>();

    let errorMessage = "Unauthorized";
    let statusCode = 401;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      errorMessage = exception.message;
    } else if (exception instanceof Error) {
      errorMessage = exception.message;
    }

    client.emit(SocketEvents.EXCEPTION, {
      message: errorMessage,
      statusCode: statusCode,
    });
  }
}

@WebSocketGateway({
  cors: {
    origin: CORS_ORIGIN,
  },
  namespace: "/game",
})
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server<ClientToServerEvents, ServerToClientEvents>;

  private readonly logger = new Logger(GameGateway.name);

  constructor(
    private readonly gameService: GameService,
    private readonly aiService: AiService,
    private readonly pvpGames: PvpGameService,
    private readonly presence: GamePresence,
    private readonly jwtService: JwtService,
    private readonly clocks: GameClockWatcher,
  ) {}

  /**
   * Countdowns and clock timers live in memory, so after a restart (or the
   * host waking from sleep) every PvP game in progress starts an absence
   * countdown for both players, and timed ones their clock again.
   * Reconnecting clients rejoin and stop their countdown.
   */
  async afterInit(): Promise<void> {
    const games = await this.pvpGames.findActivePvpGames();
    for (const game of games) {
      for (const userId of [game.whitePlayerId, game.blackPlayerId]) {
        if (userId) this.markAway(game.id, userId);
      }
      if (game.clockInitialMs !== null) {
        this.watchClock(await this.gameService.getGameById(game.id));
      }
    }
  }

  handleConnection(client: TypedSocket) {
    this.logger.log(`Client connected: ${client.id}`);
    try {
      client.data.userId = verifySocketToken(this.jwtService, client).sub;
    } catch {
      // No valid token: the client may still watch, as before. Moves are
      // refused by WsJwtGuard, and presence ignores it.
      client.data.userId = undefined;
    }
  }

  handleDisconnect(client: TypedSocket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    for (const { gameId, userId } of this.presence.leave(client.id)) {
      this.markAway(gameId, userId);
    }
  }

  @SubscribeMessage(SocketEvents.JOIN_GAME)
  async handleJoinGame(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() payload: { gameId: string },
  ) {
    await client.join(payload.gameId);
    this.logger.log(`Client ${client.id} joined room: ${payload.gameId}`);

    try {
      const game = await this.gameService.getGameById(payload.gameId);
      const isPvp = !!game.whitePlayerId && !!game.blackPlayerId;
      if (!isPvp) this.aiService.wakeUpAi();
      client.emit(SocketEvents.GAME_STATE_UPDATE, game);

      if (isPvp) {
        this.trackPresence(client, game);
        this.watchClock(game);
        return;
      }

      const autoUpdatedGame = await this.gameService.checkAndTriggerAi(
        payload.gameId,
      );

      if (autoUpdatedGame) {
        this.server
          .to(payload.gameId)
          .emit(SocketEvents.GAME_STATE_UPDATE, autoUpdatedGame);
      }
    } catch {
      this.logger.error(
        `Failed to fetch game state for room: ${payload.gameId}`,
      );
    }
  }

  @UseGuards(WsJwtGuard)
  @UseFilters(new WsAuthExceptionFilter())
  @SubscribeMessage(SocketEvents.SEND_PLAYER_MOVE)
  async handlePlayerMove(
    @MessageBody() data: { gameId: string; move: MovePayload },
    @ConnectedSocket() client: AuthenticatedSocket,
  ): Promise<PlayerMoveResponse> {
    this.logger.log(`Received move from ${client.id} for game ${data.gameId}`);

    const userId = client.user?.sub ?? "";

    try {
      const updatedGame = await this.gameService.playTurn(
        data.gameId,
        userId,
        data.move,
      );

      this.server
        .to(data.gameId)
        .emit(SocketEvents.GAME_STATE_UPDATE, updatedGame);
      this.watchClock(updatedGame);
      if (updatedGame.status !== "IN_PROGRESS") {
        this.presence.clearGame(data.gameId);
      }

      return { status: SocketStatus.SUCCESS, game: updatedGame };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to process move: ${errorMessage}`);

      client.emit(SocketEvents.MOVE_ERROR, { message: errorMessage });

      return {
        status: SocketStatus.ERROR,
        message: errorMessage,
      };
    }
  }

  /** A player opened their PvP game: mark them back, and check on the other. */
  private trackPresence(client: TypedSocket, game: GameState): void {
    const userId = client.data.userId;
    const opponentId = userId ? opponentOf(game, userId) : null;
    if (game.status !== "IN_PROGRESS" || !userId || !opponentId) return;

    this.presence.join(game.id, userId, client.id);
    this.server.to(game.id).emit(SocketEvents.PLAYER_PRESENCE, {
      userId,
      online: true,
      forfeitAt: null,
    });

    if (this.presence.isPresent(game.id, opponentId)) {
      client.emit(SocketEvents.PLAYER_PRESENCE, {
        userId: opponentId,
        online: true,
        forfeitAt: null,
      });
    } else {
      // Also covers an opponent who never arrived after accepting.
      this.markAway(game.id, opponentId);
    }
  }

  /** Starts (or repeats) the player's countdown and tells the room. */
  private markAway(gameId: string, userId: string): void {
    const forfeitAt = this.presence.startAbsence(gameId, userId, () => {
      this.endForAbsence(gameId, userId).catch((error: unknown) => {
        // A timer has no caller to rethrow to; the game stays in progress
        // and the next join or restart starts a new countdown.
        this.logger.error(
          `Failed to end game ${gameId} after ${userId} left`,
          error instanceof Error ? error.stack : String(error),
        );
      });
    });
    this.server.to(gameId).emit(SocketEvents.PLAYER_PRESENCE, {
      userId,
      online: false,
      forfeitAt: forfeitAt.toISOString(),
    });
  }

  /** Ends the game for whoever runs out of time; tells the room. */
  private watchClock(game: GameState): void {
    this.clocks.watch(
      game,
      (ended) => {
        this.presence.clearGame(ended.id);
        this.logger.log(`Game ${ended.id} ended on time`);
        this.server.to(ended.id).emit(SocketEvents.GAME_STATE_UPDATE, ended);
      },
      (error) => {
        // The game stays in progress; the next move, join or restart arms
        // its clock again.
        this.logger.error(
          `Failed to end game ${game.id} on time`,
          error instanceof Error ? error.stack : String(error),
        );
      },
    );
  }

  private async endForAbsence(gameId: string, absentId: string) {
    const game = await this.gameService.getGameById(gameId);
    const opponentId = opponentOf(game, absentId);
    const stayed =
      opponentId && this.presence.isPresent(gameId, opponentId)
        ? opponentId
        : null;
    const ended = await this.pvpGames.abandonGame(gameId, stayed);
    this.presence.clearGame(gameId);
    this.clocks.clear(gameId);
    if (ended) {
      this.logger.log(`Game ${gameId} abandoned by ${absentId}`);
      this.server.to(gameId).emit(SocketEvents.GAME_STATE_UPDATE, ended);
    }
  }
}
