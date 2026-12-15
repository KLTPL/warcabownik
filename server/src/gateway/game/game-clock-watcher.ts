import { Injectable } from "@nestjs/common";
import type { GameState } from "@warcabownik/shared";
import { Side } from "@warcabownik/shared";
import { GameService } from "src/game/game.service";
import { PvpGameService } from "src/game/pvp-game.service";

/** Called with a game that ended because a clock ran out. */
export type OnFlagged = (ended: GameState) => void;

/**
 * Ends timed games whose side to move runs out of time, even if nobody
 * moves: one timer per game, armed for the side to move. In memory only,
 * so callers watch every timed game in progress again on boot.
 */
@Injectable()
export class GameClockWatcher {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly games: GameService,
    private readonly pvpGames: PvpGameService,
  ) {}

  /**
   * Arms the game's timer for the time its side to move has left,
   * replacing any earlier one; a game over or untimed has none. Rejections
   * of the timer's own work go to `onError`: it has no caller.
   */
  watch(
    game: GameState,
    onFlagged: OnFlagged,
    onError: (error: unknown) => void,
  ): void {
    this.clear(game.id);
    if (game.status !== "IN_PROGRESS" || !game.clock) return;

    const left =
      game.turn === Side.WHITE ? game.clock.whiteMs : game.clock.blackMs;
    const timer = setTimeout(() => {
      this.timers.delete(game.id);
      this.flag(game.id, onFlagged, onError).catch(onError);
    }, left);
    this.timers.set(game.id, timer);
  }

  clear(gameId: string): void {
    clearTimeout(this.timers.get(gameId));
    this.timers.delete(gameId);
  }

  private async flag(
    gameId: string,
    onFlagged: OnFlagged,
    onError: (error: unknown) => void,
  ): Promise<void> {
    const ended = await this.pvpGames.flagGame(gameId);
    if (ended) {
      onFlagged(ended);
      return;
    }
    // A move landed first, or the game ended otherwise: check again.
    const game = await this.games.getGameById(gameId);
    this.watch(game, onFlagged, onError);
  }
}
