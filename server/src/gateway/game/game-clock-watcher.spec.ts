import { Side } from "@warcabownik/shared";
import type { GameService } from "src/game/game.service";
import type { PvpGameService } from "src/game/pvp-game.service";
import { GameClockWatcher } from "./game-clock-watcher";

const game = (whiteMs: number, blackMs: number, turn = Side.WHITE) => ({
  id: "g1",
  whitePlayerId: "alice",
  blackPlayerId: "bob",
  boardStateJson: "[]",
  status: "IN_PROGRESS" as const,
  winnerId: null,
  turn,
  whiteUsername: "Alice",
  blackUsername: "Bob",
  clock: { initialMs: 60_000, incrementMs: 0, whiteMs, blackMs },
});

let games: { getGameById: jest.Mock };
let pvp: { flagGame: jest.Mock };
let watcher: GameClockWatcher;
let onFlagged: jest.Mock;
let onError: jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  games = { getGameById: jest.fn() };
  pvp = { flagGame: jest.fn() };
  watcher = new GameClockWatcher(
    games as unknown as GameService,
    pvp as unknown as PvpGameService,
  );
  onFlagged = jest.fn();
  onError = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

it("flags the side to move once their time is up", async () => {
  const ended = { ...game(60_000, 0, Side.BLACK), status: "FINISHED" };
  pvp.flagGame.mockResolvedValue(ended);

  watcher.watch(game(1_000, 30_000, Side.BLACK), onFlagged, onError);
  await jest.advanceTimersByTimeAsync(29_999);
  expect(pvp.flagGame).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);

  expect(onFlagged).toHaveBeenCalledWith(ended);
});

it("watches again when a move landed before the flag", async () => {
  pvp.flagGame.mockResolvedValueOnce(null);
  games.getGameById.mockResolvedValue(game(5_000, 60_000));

  watcher.watch(game(1_000, 60_000), onFlagged, onError);
  await jest.advanceTimersByTimeAsync(1_000);
  await jest.advanceTimersByTimeAsync(5_000);

  expect(pvp.flagGame).toHaveBeenCalledTimes(2);
});

it("replaces the timer each time a game is watched", async () => {
  watcher.watch(game(1_000, 60_000), onFlagged, onError);
  watcher.watch(game(1_000, 60_000, Side.BLACK), onFlagged, onError);
  await jest.advanceTimersByTimeAsync(1_000);

  expect(pvp.flagGame).not.toHaveBeenCalled();
});

it("arms nothing for a game over or untimed", async () => {
  watcher.watch({ ...game(0, 0), status: "FINISHED" }, onFlagged, onError);
  watcher.watch({ ...game(0, 0), clock: null }, onFlagged, onError);
  await jest.advanceTimersByTimeAsync(1);

  expect(pvp.flagGame).not.toHaveBeenCalled();
});

it("stops on clear", async () => {
  watcher.watch(game(1_000, 60_000), onFlagged, onError);
  watcher.clear("g1");
  await jest.advanceTimersByTimeAsync(1_000);

  expect(pvp.flagGame).not.toHaveBeenCalled();
});

it("reports a failed flag instead of throwing", async () => {
  const failure = new Error("db down");
  pvp.flagGame.mockRejectedValue(failure);

  watcher.watch(game(1_000, 60_000), onFlagged, onError);
  await jest.advanceTimersByTimeAsync(1_000);

  expect(onError).toHaveBeenCalledWith(failure);
});
