import { ABSENCE_GRACE_MS } from "src/game/game.constants";
import { GamePresence } from "./game-presence";

let presence: GamePresence;
let expired: jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  presence = new GamePresence();
  expired = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("GamePresence", () => {
  it("counts a player present until their last tab leaves", () => {
    presence.join("g1", "alice", "tab-1");
    presence.join("g1", "alice", "tab-2");

    expect(presence.leave("tab-1")).toEqual([]);
    expect(presence.isPresent("g1", "alice")).toBe(true);
    expect(presence.leave("tab-2")).toEqual([
      { gameId: "g1", userId: "alice" },
    ]);
    expect(presence.isPresent("g1", "alice")).toBe(false);
  });

  it("runs the countdown out after the grace period", () => {
    const forfeitAt = presence.startAbsence("g1", "alice", expired);

    expect(forfeitAt.getTime()).toBe(Date.now() + ABSENCE_GRACE_MS);
    jest.advanceTimersByTime(ABSENCE_GRACE_MS - 1);
    expect(expired).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("stops the countdown when the player comes back", () => {
    presence.startAbsence("g1", "alice", expired);

    expect(presence.join("g1", "alice", "tab-1")).toBe(true);
    jest.advanceTimersByTime(ABSENCE_GRACE_MS);
    expect(expired).not.toHaveBeenCalled();
  });

  it("keeps the first deadline when asked to start again", () => {
    const first = presence.startAbsence("g1", "alice", expired);
    jest.advanceTimersByTime(10_000);

    expect(presence.startAbsence("g1", "alice", expired)).toEqual(first);
    jest.advanceTimersByTime(ABSENCE_GRACE_MS - 10_000);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("forgets an ended game's countdowns and seats", () => {
    presence.join("g1", "alice", "tab-1");
    presence.join("g2", "alice", "tab-1");
    presence.startAbsence("g1", "bob", expired);

    presence.clearGame("g1");

    jest.advanceTimersByTime(ABSENCE_GRACE_MS);
    expect(expired).not.toHaveBeenCalled();
    expect(presence.isPresent("g1", "alice")).toBe(false);
    expect(presence.leave("tab-1")).toEqual([
      { gameId: "g2", userId: "alice" },
    ]);
  });
});
