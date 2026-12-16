import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { GameStatus, InviteSide } from "generated/prisma/enums";
import { PrismaService } from "src/prisma/prisma.service";
import {
  GameState,
  MATCHMAKING_TIME_CONTROL,
  Side,
  TimeControl,
} from "@warcabownik/shared";
import { GameService } from "./game.service";
import { initialClock, StoredClock } from "./game-clock";

/** Fields that create a `Game` between two people. */
export interface PvpGameData extends Partial<StoredClock> {
  whitePlayerId: string;
  blackPlayerId: string;
  boardStateJson: string;
}

/** Lifecycle of games between two humans: creating and abandoning them. */
@Injectable()
export class PvpGameService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GameService,
  ) {}

  /**
   * Data for a new game between the inviter and whoever accepted.
   * RANDOM picks the inviter's side by coin flip. A timed game's clock
   * starts now.
   */
  pvpGameData(
    inviterId: string,
    accepterId: string,
    inviterSide: InviteSide,
    timeControl: TimeControl | null,
  ): PvpGameData {
    const inviterIsWhite =
      inviterSide === InviteSide.RANDOM
        ? randomInt(2) === 0
        : inviterSide === InviteSide.WHITE;
    return {
      whitePlayerId: inviterIsWhite ? inviterId : accepterId,
      blackPlayerId: inviterIsWhite ? accepterId : inviterId,
      boardStateJson: JSON.stringify(this.games.getInitialBoard()),
      ...initialClock(timeControl, new Date()),
    };
  }

  /**
   * Starts a game between two matched players, sides by coin flip, on the
   * matchmaking clock.
   */
  async createMatchGame(aId: string, bId: string): Promise<GameState> {
    const { id } = await this.prisma.game.create({
      data: this.pvpGameData(
        aId,
        bId,
        InviteSide.RANDOM,
        MATCHMAKING_TIME_CONTROL,
      ),
    });
    return this.games.getGameById(id);
  }

  /**
   * Ends a game a player left. The one still there wins, unless no move
   * was made: then nothing was played and nobody wins. Returns null if the
   * game had already ended, e.g. by a last move made meanwhile.
   */
  async abandonGame(
    gameId: string,
    presentPlayerId: string | null,
  ): Promise<GameState | null> {
    const moveCount = await this.prisma.move.count({ where: { gameId } });
    const { count } = await this.prisma.game.updateMany({
      where: { id: gameId, status: GameStatus.IN_PROGRESS },
      data: {
        status: GameStatus.ABANDONED,
        winnerId: moveCount > 0 ? presentPlayerId : null,
      },
    });
    if (count === 0) return null;
    return this.games.getGameById(gameId);
  }

  /**
   * Ends a game whose side to move ran out of time: the other side wins.
   * Returns null if they still have time or the game is over, and also if
   * a move landed meanwhile; the caller then checks the clock again.
   */
  async flagGame(gameId: string): Promise<GameState | null> {
    // Read before the state: a move after this changes it, so the write
    // below then matches nothing.
    const { turnStartedAt } = await this.prisma.game.findUniqueOrThrow({
      where: { id: gameId },
      select: { turnStartedAt: true },
    });
    const game = await this.games.getGameById(gameId);
    if (game.status !== GameStatus.IN_PROGRESS || !game.clock) return null;

    const whiteFlagged = game.turn === Side.WHITE;
    const left = whiteFlagged ? game.clock.whiteMs : game.clock.blackMs;
    if (left > 0) return null;

    const { count } = await this.prisma.game.updateMany({
      where: { id: gameId, status: GameStatus.IN_PROGRESS, turnStartedAt },
      data: {
        status: GameStatus.FINISHED,
        winnerId: whiteFlagged ? game.blackPlayerId : game.whitePlayerId,
        ...(whiteFlagged ? { whiteClockMs: 0 } : { blackClockMs: 0 }),
      },
    });
    if (count === 0) return null;
    return this.games.getGameById(gameId);
  }

  /** In-progress games between two humans, with their players. */
  findActivePvpGames() {
    return this.prisma.game.findMany({
      where: {
        status: GameStatus.IN_PROGRESS,
        whitePlayerId: { not: null },
        blackPlayerId: { not: null },
      },
      select: {
        id: true,
        whitePlayerId: true,
        blackPlayerId: true,
        clockInitialMs: true,
      },
    });
  }
}
