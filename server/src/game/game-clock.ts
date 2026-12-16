import { BadRequestException } from "@nestjs/common";
import type { GameClock, TimeControl } from "@warcabownik/shared";
import type { Game } from "generated/prisma/client";
import { GameStatus } from "generated/prisma/enums";

/** The clock fields of a stored game. */
export type StoredClock = Pick<
  Game,
  | "clockInitialMs"
  | "clockIncrementMs"
  | "whiteClockMs"
  | "blackClockMs"
  | "turnStartedAt"
>;

/** The clock fields a move writes. */
export type ClockPatch = Pick<
  Game,
  "whiteClockMs" | "blackClockMs" | "turnStartedAt"
>;

interface RunningClock {
  initialMs: number;
  incrementMs: number;
  whiteMs: number;
  blackMs: number;
  turnStartedAt: Date;
}

/** The clock of a timed game; null for an untimed one. */
function running(game: StoredClock): RunningClock | null {
  const {
    clockInitialMs,
    clockIncrementMs,
    whiteClockMs,
    blackClockMs,
    turnStartedAt,
  } = game;
  // Loose checks: a row read without these fields counts as untimed too.
  if (
    clockInitialMs == null ||
    clockIncrementMs == null ||
    whiteClockMs == null ||
    blackClockMs == null ||
    turnStartedAt == null
  ) {
    return null;
  }
  return {
    initialMs: clockInitialMs,
    incrementMs: clockIncrementMs,
    whiteMs: whiteClockMs,
    blackMs: blackClockMs,
    turnStartedAt,
  };
}

/** Fields that start a new game's clock now; none for an untimed game. */
export function initialClock(
  timeControl: TimeControl | null,
  now: Date,
): Partial<StoredClock> {
  if (!timeControl) return {};
  return {
    clockInitialMs: timeControl.initialMs,
    clockIncrementMs: timeControl.incrementMs,
    whiteClockMs: timeControl.initialMs,
    blackClockMs: timeControl.initialMs,
    turnStartedAt: now,
  };
}

/**
 * The clock after the side to move made a move: their thinking time is
 * taken off, and the increment added only once their turn passes, not
 * between the jumps of one capture. Null for an untimed game. Throws
 * TimeExpired if their time had already run out.
 */
export function clockAfterMove(
  game: StoredClock,
  moverIsWhite: boolean,
  turnPasses: boolean,
  now: Date,
): ClockPatch | null {
  const clock = running(game);
  if (!clock) return null;

  const before = moverIsWhite ? clock.whiteMs : clock.blackMs;
  const left = before - (now.getTime() - clock.turnStartedAt.getTime());
  if (left <= 0) throw new BadRequestException("TimeExpired");

  const after = left + (turnPasses ? clock.incrementMs : 0);
  return {
    whiteClockMs: moverIsWhite ? after : clock.whiteMs,
    blackClockMs: moverIsWhite ? clock.blackMs : after,
    turnStartedAt: now,
  };
}

/**
 * The clock as clients get it: time left as of `now`. Only the side to
 * move's runs, and only while the game is in progress.
 */
export function toGameClock(
  game: StoredClock & { status: GameStatus },
  isWhiteTurn: boolean,
  now: Date,
): GameClock | null {
  const clock = running(game);
  if (!clock) return null;

  const elapsed =
    game.status === GameStatus.IN_PROGRESS
      ? now.getTime() - clock.turnStartedAt.getTime()
      : 0;
  const tick = (ms: number, moving: boolean) =>
    moving ? Math.max(0, ms - elapsed) : ms;
  return {
    initialMs: clock.initialMs,
    incrementMs: clock.incrementMs,
    whiteMs: tick(clock.whiteMs, isWhiteTurn),
    blackMs: tick(clock.blackMs, !isWhiteTurn),
  };
}
