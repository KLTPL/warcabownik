import { GameStatus } from "generated/prisma/enums";
import {
  clockAfterMove,
  initialClock,
  StoredClock,
  toGameClock,
} from "./game-clock";

const T0 = new Date("2026-12-15T12:00:00Z");
const after = (ms: number) => new Date(T0.getTime() + ms);

const clock = (whiteMs: number, blackMs: number): StoredClock => ({
  clockInitialMs: 60_000,
  clockIncrementMs: 2_000,
  whiteClockMs: whiteMs,
  blackClockMs: blackMs,
  turnStartedAt: T0,
});

const untimed: StoredClock = {
  clockInitialMs: null,
  clockIncrementMs: null,
  whiteClockMs: null,
  blackClockMs: null,
  turnStartedAt: null,
};

describe("initialClock", () => {
  it("gives both sides the full time, starting now", () => {
    expect(initialClock({ initialMs: 60_000, incrementMs: 2_000 }, T0)).toEqual(
      clock(60_000, 60_000),
    );
  });

  it("sets nothing for an untimed game", () => {
    expect(initialClock(null, T0)).toEqual({});
  });
});

describe("clockAfterMove", () => {
  it("takes the thinking time off the mover and adds the increment", () => {
    expect(
      clockAfterMove(clock(60_000, 50_000), false, true, after(7_000)),
    ).toEqual({
      whiteClockMs: 60_000,
      blackClockMs: 45_000,
      turnStartedAt: after(7_000),
    });
  });

  it("adds no increment between the jumps of one capture", () => {
    expect(
      clockAfterMove(clock(60_000, 50_000), true, false, after(1_000)),
    ).toMatchObject({ whiteClockMs: 59_000, turnStartedAt: after(1_000) });
  });

  it("refuses a move once the mover's time has run out", () => {
    expect(() =>
      clockAfterMove(clock(5_000, 60_000), true, true, after(5_000)),
    ).toThrow("TimeExpired");
  });

  it("does nothing in an untimed game", () => {
    expect(clockAfterMove(untimed, true, true, after(1))).toBeNull();
  });
});

describe("toGameClock", () => {
  const inProgress = (c: StoredClock) => ({
    ...c,
    status: GameStatus.IN_PROGRESS,
  });

  it("runs only the side to move's clock, never below zero", () => {
    expect(
      toGameClock(inProgress(clock(10_000, 30_000)), true, after(15_000)),
    ).toEqual({
      initialMs: 60_000,
      incrementMs: 2_000,
      whiteMs: 0,
      blackMs: 30_000,
    });
    expect(
      toGameClock(inProgress(clock(10_000, 30_000)), false, after(5_000)),
    ).toMatchObject({ whiteMs: 10_000, blackMs: 25_000 });
  });

  it("stops once the game is over", () => {
    expect(
      toGameClock(
        { ...clock(10_000, 30_000), status: GameStatus.FINISHED },
        true,
        after(5_000),
      ),
    ).toMatchObject({ whiteMs: 10_000, blackMs: 30_000 });
  });

  it("is null for an untimed game", () => {
    expect(toGameClock(inProgress(untimed), true, T0)).toBeNull();
  });
});
