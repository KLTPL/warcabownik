import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { GameStatus, InviteSide } from "generated/prisma/enums";
import { PrismaService } from "src/prisma/prisma.service";
import { GameState } from "@warcabownik/shared";
import { GameService } from "./game.service";

/** Fields that create a `Game` between two people. */
export interface PvpGameData {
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
   * RANDOM picks the inviter's side by coin flip.
   */
  pvpGameData(
    inviterId: string,
    accepterId: string,
    inviterSide: InviteSide,
  ): PvpGameData {
    const inviterIsWhite =
      inviterSide === InviteSide.RANDOM
        ? randomInt(2) === 0
        : inviterSide === InviteSide.WHITE;
    return {
      whitePlayerId: inviterIsWhite ? inviterId : accepterId,
      blackPlayerId: inviterIsWhite ? accepterId : inviterId,
      boardStateJson: JSON.stringify(this.games.getInitialBoard()),
    };
  }

  /** Starts a game between two matched players, sides by coin flip. */
  async createMatchGame(aId: string, bId: string): Promise<GameState> {
    const { id } = await this.prisma.game.create({
      data: this.pvpGameData(aId, bId, InviteSide.RANDOM),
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

  /** In-progress games between two humans, with their players. */
  findActivePvpGames() {
    return this.prisma.game.findMany({
      where: {
        status: GameStatus.IN_PROGRESS,
        whitePlayerId: { not: null },
        blackPlayerId: { not: null },
      },
      select: { id: true, whitePlayerId: true, blackPlayerId: true },
    });
  }
}
