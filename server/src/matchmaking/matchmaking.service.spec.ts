import type { PrismaService } from "src/prisma/prisma.service";
import type { PvpGameService } from "src/game/pvp-game.service";
import { pairKey } from "src/friends/friendship.utils";
import { MatchmakingQueue } from "./matchmaking-queue";
import { MatchmakingService } from "./matchmaking.service";

let findMany: jest.Mock;
let createMatchGame: jest.Mock;
let queue: MatchmakingQueue;
let service: MatchmakingService;

beforeEach(() => {
  findMany = jest.fn().mockResolvedValue([]);
  createMatchGame = jest.fn((a: string, b: string) =>
    Promise.resolve({ id: `game:${a}:${b}` }),
  );
  queue = new MatchmakingQueue();
  service = new MatchmakingService(
    { friendship: { findMany } } as unknown as PrismaService,
    { createMatchGame } as unknown as PvpGameService,
    queue,
  );
});

describe("MatchmakingService.join", () => {
  it("waits alone, then pairs the next player with the first", async () => {
    await expect(service.join("alice", "s1")).resolves.toBeNull();

    await expect(service.join("bob", "s2")).resolves.toEqual({
      id: "game:alice:bob",
    });
    expect(queue.waiting()).toEqual([]);
  });

  it("pairs with the longest-waiting player", async () => {
    await service.join("alice", "s1");
    await service.join("alice", "s1b");
    expect(createMatchGame).not.toHaveBeenCalled();

    findMany.mockResolvedValueOnce([{ pairKey: pairKey("alice", "bob") }]);
    await expect(service.join("bob", "s2")).resolves.toBeNull();

    await expect(service.join("carol", "s3")).resolves.toEqual({
      id: "game:alice:carol",
    });
    expect(queue.waiting()).toEqual(["bob"]);
  });

  it("skips a player there is a block with", async () => {
    await service.join("alice", "s1");
    findMany.mockResolvedValueOnce([{ pairKey: pairKey("alice", "bob") }]);
    await service.join("bob", "s2");
    findMany.mockResolvedValueOnce([{ pairKey: pairKey("alice", "carol") }]);

    await expect(service.join("carol", "s3")).resolves.toEqual({
      id: "game:bob:carol",
    });
    expect(queue.waiting()).toEqual(["alice"]);
  });

  it("never pairs a player's second tab with their first", async () => {
    await service.join("alice", "s1");

    await expect(service.join("alice", "s2")).resolves.toBeNull();
    expect(createMatchGame).not.toHaveBeenCalled();
  });

  it("makes one game when three players join at once", async () => {
    const results = await Promise.all([
      service.join("alice", "s1"),
      service.join("bob", "s2"),
      service.join("carol", "s3"),
    ]);

    expect(createMatchGame).toHaveBeenCalledTimes(1);
    expect(results).toEqual([null, { id: "game:alice:bob" }, null]);
    expect(queue.waiting()).toEqual(["carol"]);
  });

  it("keeps the waiting player queued when the game can't be created", async () => {
    await service.join("alice", "s1");
    createMatchGame.mockRejectedValueOnce(new Error("db down"));

    await expect(service.join("bob", "s2")).rejects.toThrow("db down");
    expect(queue.has("alice")).toBe(true);
    // The chain survives a failed task.
    await expect(service.join("carol", "s3")).resolves.toEqual({
      id: "game:alice:carol",
    });
  });
});

describe("MatchmakingService.leave", () => {
  it("takes a player out before anyone pairs with them", async () => {
    await service.join("alice", "s1");
    await service.leave("s1");

    await expect(service.join("bob", "s2")).resolves.toBeNull();
    expect(createMatchGame).not.toHaveBeenCalled();
  });

  it("lands after a pairing already under way", async () => {
    await service.join("alice", "s1");

    const [game] = await Promise.all([
      service.join("bob", "s2"),
      service.leave("s1"),
    ]);

    expect(game).toEqual({ id: "game:alice:bob" });
  });
});
