import { GameStatus, InviteSide } from "generated/prisma/enums";
import {
  type GameState,
  MATCHMAKING_TIME_CONTROL,
  Side,
} from "@warcabownik/shared";
import type { PrismaService } from "src/prisma/prisma.service";
import { AiService } from "src/ai/ai.service";
import { GameService } from "./game.service";
import { GameValidatorService } from "./game-validator.service";
import { PvpGameService } from "./pvp-game.service";

let prisma: {
  move: { count: jest.Mock };
  game: {
    updateMany: jest.Mock;
    create: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
};
let games: GameService;
const T0 = new Date("2026-12-15T12:00:00Z");
let pvp: PvpGameService;

beforeEach(() => {
  prisma = {
    move: { count: jest.fn() },
    game: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({ id: "game-1" }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ turnStartedAt: T0 }),
    },
  };
  games = new GameService(
    prisma as unknown as PrismaService,
    new AiService(),
    new GameValidatorService(),
  );
  jest.spyOn(games, "getGameById").mockResolvedValue({} as never);
  pvp = new PvpGameService(prisma as unknown as PrismaService, games);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("PvpGameService.pvpGameData", () => {
  it.each([
    [InviteSide.WHITE, "inviter", "accepter"],
    [InviteSide.BLACK, "accepter", "inviter"],
  ])("gives the inviter the side they picked (%s)", (side, white, black) => {
    expect(pvp.pvpGameData("inviter", "accepter", side, null)).toMatchObject({
      whitePlayerId: white,
      blackPlayerId: black,
    });
  });

  it("seats both players on opposite sides when the side is random", () => {
    const data = pvp.pvpGameData(
      "inviter",
      "accepter",
      InviteSide.RANDOM,
      null,
    );

    expect([data.whitePlayerId, data.blackPlayerId].sort()).toEqual([
      "accepter",
      "inviter",
    ]);
  });

  it("starts both clocks now in a timed game", () => {
    jest.useFakeTimers({ now: T0 });
    const data = pvp.pvpGameData("inviter", "accepter", InviteSide.WHITE, {
      initialMs: 180_000,
      incrementMs: 2_000,
    });
    jest.useRealTimers();

    expect(data).toMatchObject({
      clockInitialMs: 180_000,
      clockIncrementMs: 2_000,
      whiteClockMs: 180_000,
      blackClockMs: 180_000,
      turnStartedAt: T0,
    });
  });

  it("leaves an untimed game without a clock", () => {
    const data = pvp.pvpGameData("inviter", "accepter", InviteSide.WHITE, null);

    expect(data).not.toHaveProperty("clockInitialMs");
  });

  it("starts from the initial board", () => {
    const data = pvp.pvpGameData("inviter", "accepter", InviteSide.WHITE, null);

    expect(JSON.parse(data.boardStateJson)).toEqual(games.getInitialBoard());
  });
});

describe("PvpGameService.abandonGame", () => {
  const abandonedWith = () =>
    (prisma.game.updateMany.mock.calls[0] as [{ data: unknown }])[0].data;

  it("awards the game to the player still there once moves were made", async () => {
    prisma.move.count.mockResolvedValue(3);

    await pvp.abandonGame("game-1", "alice");

    expect(abandonedWith()).toEqual({
      status: GameStatus.ABANDONED,
      winnerId: "alice",
    });
  });

  it("names no winner when nobody stayed", async () => {
    prisma.move.count.mockResolvedValue(3);

    await pvp.abandonGame("game-1", null);

    expect(abandonedWith()).toEqual({
      status: GameStatus.ABANDONED,
      winnerId: null,
    });
  });

  it("names no winner when no move was made", async () => {
    prisma.move.count.mockResolvedValue(0);

    await pvp.abandonGame("game-1", "alice");

    expect(abandonedWith()).toEqual({
      status: GameStatus.ABANDONED,
      winnerId: null,
    });
  });

  it("only touches a game still in progress, and reports one already over", async () => {
    prisma.move.count.mockResolvedValue(3);
    prisma.game.updateMany.mockResolvedValue({ count: 0 });

    await expect(pvp.abandonGame("game-1", "alice")).resolves.toBeNull();
    expect(prisma.game.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "game-1", status: GameStatus.IN_PROGRESS },
      }),
    );
  });
});

describe("PvpGameService.createMatchGame", () => {
  it("seats both players on the initial board and returns the game", async () => {
    const getGameById = jest
      .spyOn(games, "getGameById")
      .mockResolvedValue({} as never);

    await pvp.createMatchGame("alice", "bob");

    const { data } = (
      prisma.game.create.mock.calls[0] as [
        {
          data: {
            whitePlayerId: string;
            blackPlayerId: string;
            boardStateJson: string;
          };
        },
      ]
    )[0];
    expect([data.whitePlayerId, data.blackPlayerId].sort()).toEqual([
      "alice",
      "bob",
    ]);
    expect(JSON.parse(data.boardStateJson)).toEqual(games.getInitialBoard());
    expect(getGameById).toHaveBeenCalledWith("game-1");
  });

  it("plays on the matchmaking clock", async () => {
    await pvp.createMatchGame("alice", "bob");

    expect(prisma.game.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clockInitialMs: MATCHMAKING_TIME_CONTROL.initialMs,
        clockIncrementMs: MATCHMAKING_TIME_CONTROL.incrementMs,
      }) as unknown,
    });
  });
});

describe("PvpGameService.flagGame", () => {
  const clockedGame = (whiteMs: number, blackMs: number, turn = Side.WHITE) =>
    ({
      id: "game-1",
      whitePlayerId: "alice",
      blackPlayerId: "bob",
      status: GameStatus.IN_PROGRESS,
      turn,
      clock: { initialMs: 60_000, incrementMs: 0, whiteMs, blackMs },
    }) as GameState;

  it("gives the game to the other side once the side to move runs out", async () => {
    jest
      .spyOn(games, "getGameById")
      .mockResolvedValue(clockedGame(5_000, 0, Side.BLACK));

    await expect(pvp.flagGame("game-1")).resolves.not.toBeNull();
    expect(prisma.game.updateMany).toHaveBeenCalledWith({
      where: {
        id: "game-1",
        status: GameStatus.IN_PROGRESS,
        turnStartedAt: T0,
      },
      data: {
        status: GameStatus.FINISHED,
        winnerId: "alice",
        blackClockMs: 0,
      },
    });
  });

  it("leaves a game whose side to move still has time", async () => {
    jest.spyOn(games, "getGameById").mockResolvedValue(clockedGame(1, 0));

    await expect(pvp.flagGame("game-1")).resolves.toBeNull();
    expect(prisma.game.updateMany).not.toHaveBeenCalled();
  });

  it("leaves a game that is over or untimed", async () => {
    jest
      .spyOn(games, "getGameById")
      .mockResolvedValueOnce({
        ...clockedGame(0, 0),
        status: GameStatus.FINISHED,
      })
      .mockResolvedValueOnce({ ...clockedGame(0, 0), clock: null });

    await expect(pvp.flagGame("game-1")).resolves.toBeNull();
    await expect(pvp.flagGame("game-1")).resolves.toBeNull();
    expect(prisma.game.updateMany).not.toHaveBeenCalled();
  });

  it("reports nothing when a move landed meanwhile", async () => {
    jest.spyOn(games, "getGameById").mockResolvedValue(clockedGame(0, 9_000));
    prisma.game.updateMany.mockResolvedValue({ count: 0 });

    await expect(pvp.flagGame("game-1")).resolves.toBeNull();
  });
});
