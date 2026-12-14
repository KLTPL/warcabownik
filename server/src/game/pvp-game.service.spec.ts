import { GameStatus, InviteSide } from "generated/prisma/enums";
import type { PrismaService } from "src/prisma/prisma.service";
import { AiService } from "src/ai/ai.service";
import { GameService } from "./game.service";
import { GameValidatorService } from "./game-validator.service";
import { PvpGameService } from "./pvp-game.service";

let prisma: {
  move: { count: jest.Mock };
  game: { updateMany: jest.Mock; create: jest.Mock };
};
let games: GameService;
let pvp: PvpGameService;

beforeEach(() => {
  prisma = {
    move: { count: jest.fn() },
    game: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({ id: "game-1" }),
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
    expect(pvp.pvpGameData("inviter", "accepter", side)).toMatchObject({
      whitePlayerId: white,
      blackPlayerId: black,
    });
  });

  it("seats both players on opposite sides when the side is random", () => {
    const data = pvp.pvpGameData("inviter", "accepter", InviteSide.RANDOM);

    expect([data.whitePlayerId, data.blackPlayerId].sort()).toEqual([
      "accepter",
      "inviter",
    ]);
  });

  it("starts from the initial board", () => {
    const data = pvp.pvpGameData("inviter", "accepter", InviteSide.WHITE);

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
});
