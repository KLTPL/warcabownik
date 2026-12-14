import { Injectable } from "@nestjs/common";
import { FriendshipStatus } from "generated/prisma/enums";
import type { GameState } from "@warcabownik/shared";
import { PrismaService } from "src/prisma/prisma.service";
import { PvpGameService } from "src/game/pvp-game.service";
import { pairKey } from "src/friends/friendship.utils";
import { MatchmakingQueue } from "./matchmaking-queue";

/**
 * Pairs searching players first come, first served, skipping pairs with a
 * block between them. Every queue change runs one at a time, so two joins
 * never claim the same opponent and a leave lands after a pairing already
 * under way.
 */
@Injectable()
export class MatchmakingService {
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pvpGames: PvpGameService,
    private readonly queue: MatchmakingQueue,
  ) {}

  /**
   * Queues the user's socket and pairs them with the longest-waiting player
   * they may play. Returns the new game, or null while they wait.
   */
  join(userId: string, socketId: string): Promise<GameState | null> {
    return this.serialized(async () => {
      if (!this.queue.add(userId, socketId)) return null;

      const opponentId = await this.firstPlayableOpponent(userId);
      if (!opponentId) return null;

      // Both leave only once the game exists, so a failure loses no one.
      const game = await this.pvpGames.createMatchGame(opponentId, userId);
      this.queue.remove(opponentId);
      this.queue.remove(userId);
      return game;
    });
  }

  leave(socketId: string): Promise<void> {
    return this.serialized(() => {
      this.queue.removeSocket(socketId);
      return Promise.resolve();
    });
  }

  private async firstPlayableOpponent(userId: string): Promise<string | null> {
    const candidates = this.queue.waiting().filter((id) => id !== userId);
    if (candidates.length === 0) return null;
    const blocks = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.BLOCKED,
        pairKey: { in: candidates.map((id) => pairKey(userId, id)) },
      },
      select: { pairKey: true },
    });
    const blocked = new Set(blocks.map((row) => row.pairKey));
    return candidates.find((id) => !blocked.has(pairKey(userId, id))) ?? null;
  }

  /** Runs `task` after every earlier one settles; its result is the caller's. */
  private serialized<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task);
    // The chain only orders tasks; each failure still reaches its caller.
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
