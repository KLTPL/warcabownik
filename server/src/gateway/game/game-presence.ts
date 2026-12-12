import { Injectable } from "@nestjs/common";
import { ABSENCE_GRACE_MS } from "src/game/game.constants";

/** One player's place in one game. */
export interface Seat {
  gameId: string;
  userId: string;
}

interface Absence {
  timer: ReturnType<typeof setTimeout>;
  forfeitAt: Date;
}

// Game ids are UUIDs, so the first ":" always ends the game id.
const seatKey = (gameId: string, userId: string) => `${gameId}:${userId}`;

/**
 * Which PvP players have their game open, and countdowns for those who
 * don't. A player counts as present while any of their tabs is connected.
 * In memory only: a restart forgets it all, so callers re-arm countdowns
 * for every game in progress on boot.
 */
@Injectable()
export class GamePresence {
  private readonly socketsBySeat = new Map<string, Set<string>>();
  private readonly seatsBySocket = new Map<string, Seat[]>();
  private readonly absences = new Map<string, Absence>();

  /** Records a player's socket. Returns whether this ended their absence. */
  join(gameId: string, userId: string, socketId: string): boolean {
    const key = seatKey(gameId, userId);
    const sockets = this.socketsBySeat.get(key) ?? new Set<string>();
    sockets.add(socketId);
    this.socketsBySeat.set(key, sockets);

    const seats = this.seatsBySocket.get(socketId) ?? [];
    if (!seats.some((s) => s.gameId === gameId && s.userId === userId)) {
      seats.push({ gameId, userId });
    }
    this.seatsBySocket.set(socketId, seats);

    return this.cancelAbsence(gameId, userId);
  }

  /** Forgets a socket. Returns the seats it was the last connection of. */
  leave(socketId: string): Seat[] {
    const seats = this.seatsBySocket.get(socketId) ?? [];
    this.seatsBySocket.delete(socketId);
    return seats.filter(({ gameId, userId }) => {
      const key = seatKey(gameId, userId);
      const sockets = this.socketsBySeat.get(key);
      sockets?.delete(socketId);
      if (sockets?.size) return false;
      this.socketsBySeat.delete(key);
      return true;
    });
  }

  isPresent(gameId: string, userId: string): boolean {
    return (this.socketsBySeat.get(seatKey(gameId, userId))?.size ?? 0) > 0;
  }

  /**
   * Starts the player's countdown, unless one is already running, and
   * returns when it runs out. `onExpire` runs then unless they come back.
   */
  startAbsence(gameId: string, userId: string, onExpire: () => void): Date {
    const key = seatKey(gameId, userId);
    const running = this.absences.get(key);
    if (running) return running.forfeitAt;

    const forfeitAt = new Date(Date.now() + ABSENCE_GRACE_MS);
    const timer = setTimeout(() => {
      this.absences.delete(key);
      onExpire();
    }, ABSENCE_GRACE_MS);
    this.absences.set(key, { timer, forfeitAt });
    return forfeitAt;
  }

  /** Stops the player's countdown. Returns whether one was running. */
  cancelAbsence(gameId: string, userId: string): boolean {
    const key = seatKey(gameId, userId);
    const running = this.absences.get(key);
    if (!running) return false;
    clearTimeout(running.timer);
    this.absences.delete(key);
    return true;
  }

  /** Forgets a game that ended: its countdowns stop; its sockets stay open. */
  clearGame(gameId: string): void {
    const prefix = `${gameId}:`;
    for (const [key, { timer }] of this.absences) {
      if (!key.startsWith(prefix)) continue;
      clearTimeout(timer);
      this.absences.delete(key);
    }
    for (const key of this.socketsBySeat.keys()) {
      if (key.startsWith(prefix)) this.socketsBySeat.delete(key);
    }
    for (const [socketId, seats] of this.seatsBySocket) {
      const rest = seats.filter((s) => s.gameId !== gameId);
      if (rest.length) this.seatsBySocket.set(socketId, rest);
      else this.seatsBySocket.delete(socketId);
    }
  }
}
