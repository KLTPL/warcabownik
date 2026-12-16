import { GameService } from "./game.service";
import { AiService } from "../ai/ai.service";
import { GameValidatorService } from "./game-validator.service";
import { PrismaService } from "../prisma/prisma.service";
import { GameStatus } from "../../generated/prisma/enums";
import { Prisma } from "../../generated/prisma/client";
import { BOARD_SIZE, EMPTY_SQUARE } from "./game.constants";
import { Side } from "@warcabownik/shared";

describe("GameService.checkAndTriggerAi", () => {
  let service: GameService;
  let prisma: { game: { findUnique: jest.Mock } };
  let processAiTurnsSpy: jest.SpyInstance;

  const emptyBoard = (): string[][] =>
    Array.from({ length: BOARD_SIZE }, () =>
      Array<string>(BOARD_SIZE).fill(EMPTY_SQUARE),
    );

  // A single completed move used to simulate an in-progress game where it's
  // no longer the opening turn. Placing "w"/"b" at c4 after a non-capturing
  // b3->c4 step means `determineIsWhiteTurn` flips to the other color.
  const boardAfterOneMove = (piece: "w" | "b"): string[][] => {
    const board = emptyBoard();
    board[3][2] = piece;
    return board;
  };

  const buildGame = (overrides: {
    whitePlayerId: string | null;
    blackPlayerId: string | null;
    boardStateJson: string;
    moves: unknown[];
  }) => ({
    id: "game-1",
    boardStateJson: overrides.boardStateJson,
    status: GameStatus.IN_PROGRESS,
    winnerId: null,
    whitePlayerId: overrides.whitePlayerId,
    blackPlayerId: overrides.blackPlayerId,
    moves: overrides.moves,
  });

  beforeEach(() => {
    prisma = { game: { findUnique: jest.fn() } };
    service = new GameService(
      prisma as unknown as PrismaService,
      new AiService(),
      new GameValidatorService(),
    );
    processAiTurnsSpy = jest
      .spyOn(
        service as unknown as { processAiTurns: () => Promise<unknown> },
        "processAiTurns",
      )
      .mockResolvedValue({});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("triggers the AI to open as White when the human plays Black on a fresh game", async () => {
    prisma.game.findUnique.mockResolvedValue(
      buildGame({
        whitePlayerId: null,
        blackPlayerId: "human-1",
        boardStateJson: JSON.stringify(emptyBoard()),
        moves: [],
      }),
    );

    await service.checkAndTriggerAi("game-1");

    expect(processAiTurnsSpy).toHaveBeenCalled();
  });

  it("does not trigger the AI on a fresh game when the human plays White", async () => {
    prisma.game.findUnique.mockResolvedValue(
      buildGame({
        whitePlayerId: "human-1",
        blackPlayerId: null,
        boardStateJson: JSON.stringify(emptyBoard()),
        moves: [],
      }),
    );

    await service.checkAndTriggerAi("game-1");

    expect(processAiTurnsSpy).not.toHaveBeenCalled();
  });

  it("triggers the AI to play Black after the human's White move (existing behavior)", async () => {
    prisma.game.findUnique.mockResolvedValue(
      buildGame({
        whitePlayerId: "human-1",
        blackPlayerId: null,
        boardStateJson: JSON.stringify(boardAfterOneMove("w")),
        moves: [
          {
            turnNumber: 1,
            fromPosition: "b3",
            toPosition: "c4",
            playerId: "human-1",
          },
        ],
      }),
    );

    await service.checkAndTriggerAi("game-1");

    expect(processAiTurnsSpy).toHaveBeenCalled();
  });

  it("triggers the AI to play White after the human's Black move", async () => {
    prisma.game.findUnique.mockResolvedValue(
      buildGame({
        whitePlayerId: null,
        blackPlayerId: "human-1",
        boardStateJson: JSON.stringify(boardAfterOneMove("b")),
        moves: [
          {
            turnNumber: 1,
            fromPosition: "b3",
            toPosition: "c4",
            playerId: "human-1",
          },
        ],
      }),
    );

    await service.checkAndTriggerAi("game-1");

    expect(processAiTurnsSpy).toHaveBeenCalled();
  });

  it("never triggers the AI in a human-vs-human game on tab open", async () => {
    prisma.game.findUnique.mockResolvedValue(
      buildGame({
        whitePlayerId: "human-1",
        blackPlayerId: "human-2",
        boardStateJson: JSON.stringify(emptyBoard()),
        moves: [],
      }),
    );

    await service.checkAndTriggerAi("game-1");

    expect(processAiTurnsSpy).not.toHaveBeenCalled();
  });
});

describe("GameService.playTurn", () => {
  let service: GameService;
  let processAiTurnsSpy: jest.SpyInstance;

  const gameAfterMove = (blackPlayerId: string | null) => ({
    id: "game-1",
    boardStateJson: "[]",
    status: GameStatus.IN_PROGRESS,
    winnerId: null,
    whitePlayerId: "human-1",
    blackPlayerId,
    turn: Side.BLACK,
    whiteUsername: "Human",
    blackUsername: blackPlayerId ? "Rival" : null,
    clock: null,
  });

  beforeEach(() => {
    service = new GameService(
      {} as PrismaService,
      new AiService(),
      new GameValidatorService(),
    );
    processAiTurnsSpy = jest
      .spyOn(
        service as unknown as { processAiTurns: () => Promise<unknown> },
        "processAiTurns",
      )
      .mockResolvedValue({});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const playWith = async (blackPlayerId: string | null) => {
    const game = gameAfterMove(blackPlayerId);
    jest
      .spyOn(service, "applyMove")
      .mockResolvedValue({ game, canContinueCapture: false });
    return service.playTurn("game-1", "human-1", {
      fromPosition: "b3",
      toPosition: "c4",
    });
  };

  it("lets the AI answer a move in a game against the AI", async () => {
    await playWith(null);

    expect(processAiTurnsSpy).toHaveBeenCalled();
  });

  it("never moves for the opponent in a human-vs-human game", async () => {
    const result = await playWith("human-2");

    expect(processAiTurnsSpy).not.toHaveBeenCalled();
    expect(result).toMatchObject({ blackPlayerId: "human-2" });
  });
});

describe("GameService turn reporting", () => {
  let service: GameService;
  let prisma: { game: { findUnique: jest.Mock; update: jest.Mock } };

  // Squares by name, so boards read like the moves made on them.
  const boardWith = (pieces: Record<string, string>): string[][] => {
    const board = Array.from({ length: BOARD_SIZE }, () =>
      Array<string>(BOARD_SIZE).fill(EMPTY_SQUARE),
    );
    for (const [square, piece] of Object.entries(pieces)) {
      board[Number(square.slice(1)) - 1][square.charCodeAt(0) - 97] = piece;
    }
    return board;
  };

  const storedGame = (board: string[][], moves: unknown[] = []) => ({
    id: "game-1",
    boardStateJson: JSON.stringify(board),
    status: GameStatus.IN_PROGRESS,
    winnerId: null,
    whitePlayerId: "human-1",
    blackPlayerId: "human-2",
    moves,
  });

  beforeEach(() => {
    prisma = {
      game: {
        findUnique: jest.fn(),
        update: jest.fn(({ data }: { data: Record<string, unknown> }) => ({
          ...storedGame([]),
          ...data,
          whitePlayer: { username: "Alice" },
          blackPlayer: { username: "Bob" },
        })),
      },
    };
    service = new GameService(
      prisma as unknown as PrismaService,
      new AiService(),
      new GameValidatorService(),
    );
  });

  it("reports White to move on a fresh game", async () => {
    prisma.game.findUnique.mockResolvedValue(
      storedGame(boardWith({ b3: "w", a8: "b" })),
    );

    await expect(service.getGameById("game-1")).resolves.toMatchObject({
      turn: Side.WHITE,
    });
  });

  it("reports Black to move after White's move, without the move list", async () => {
    prisma.game.findUnique.mockResolvedValue(
      storedGame(boardWith({ c4: "w", a8: "b" }), [
        { turnNumber: 1, fromPosition: "b3", toPosition: "c4" },
      ]),
    );

    const state = await service.getGameById("game-1");

    expect(state.turn).toBe(Side.BLACK);
    expect(state).not.toHaveProperty("moves");
  });

  it("passes the turn after a plain move", async () => {
    prisma.game.findUnique.mockResolvedValue(
      storedGame(boardWith({ b3: "w", a8: "b" })),
    );

    const { game } = await service.applyMove("game-1", "human-1", {
      fromPosition: "b3",
      toPosition: "c4",
    });

    expect(game.turn).toBe(Side.BLACK);
    expect(game).toMatchObject({
      whiteUsername: "Alice",
      blackUsername: "Bob",
    });
  });

  it("names the players, and nobody for the AI's side", async () => {
    prisma.game.findUnique.mockResolvedValue({
      ...storedGame(boardWith({ b3: "w", a8: "b" })),
      blackPlayerId: null,
      whitePlayer: { username: "Alice" },
      blackPlayer: null,
    });

    await expect(service.getGameById("game-1")).resolves.toMatchObject({
      whiteUsername: "Alice",
      blackUsername: null,
    });
  });

  it("keeps the turn while a capture can continue", async () => {
    prisma.game.findUnique.mockResolvedValue(
      storedGame(boardWith({ b3: "w", c4: "b", e6: "b", a8: "b" })),
    );

    const { game, canContinueCapture } = await service.applyMove(
      "game-1",
      "human-1",
      { fromPosition: "b3", toPosition: "d5" },
    );

    expect(canContinueCapture).toBe(true);
    expect(game.turn).toBe(Side.WHITE);
  });

  describe("clocks", () => {
    const T0 = new Date("2026-12-15T12:00:00Z");
    const timedGame = (board: string[][], whiteMs: number, moves = []) => ({
      ...storedGame(board, moves),
      clockInitialMs: 60_000,
      clockIncrementMs: 2_000,
      whiteClockMs: whiteMs,
      blackClockMs: 60_000,
      turnStartedAt: T0,
    });
    const at = (ms: number) => jest.useFakeTimers({ now: T0.getTime() + ms });
    const written = () =>
      (
        prisma.game.update.mock.calls[0] as [{ data: object; where: object }]
      )[0];

    afterEach(() => jest.useRealTimers());

    it("takes the thinking time off the mover and adds the increment", async () => {
      const stored = timedGame(boardWith({ b3: "w", a8: "b" }), 60_000);
      prisma.game.findUnique.mockResolvedValue(stored);
      prisma.game.update.mockImplementation(
        ({ data }: { data: Record<string, unknown> }) => ({
          ...stored,
          ...data,
          whitePlayer: null,
          blackPlayer: null,
        }),
      );
      at(10_000);

      const { game } = await service.applyMove("game-1", "human-1", {
        fromPosition: "b3",
        toPosition: "c4",
      });

      expect(written().where).toEqual({
        id: "game-1",
        status: GameStatus.IN_PROGRESS,
      });
      expect(written().data).toMatchObject({
        whiteClockMs: 52_000,
        blackClockMs: 60_000,
        turnStartedAt: new Date(T0.getTime() + 10_000),
      });
      expect(game.clock).toEqual({
        initialMs: 60_000,
        incrementMs: 2_000,
        whiteMs: 52_000,
        blackMs: 60_000,
      });
    });

    it("refuses a move made after the mover's time ran out", async () => {
      prisma.game.findUnique.mockResolvedValue(
        timedGame(boardWith({ b3: "w", a8: "b" }), 5_000),
      );
      at(5_000);

      await expect(
        service.applyMove("game-1", "human-1", {
          fromPosition: "b3",
          toPosition: "c4",
        }),
      ).rejects.toThrow("TimeExpired");
      expect(prisma.game.update).not.toHaveBeenCalled();
    });

    it("refuses a move to a game that ended since it was read", async () => {
      prisma.game.findUnique.mockResolvedValue(
        storedGame(boardWith({ b3: "w", a8: "b" })),
      );
      prisma.game.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("not found", {
          code: "P2025",
          clientVersion: "test",
        }),
      );

      await expect(
        service.applyMove("game-1", "human-1", {
          fromPosition: "b3",
          toPosition: "c4",
        }),
      ).rejects.toThrow("GameAlreadyFinished");
    });

    it("runs only the side to move's clock in the state", async () => {
      prisma.game.findUnique.mockResolvedValue(
        timedGame(boardWith({ b3: "w", a8: "b" }), 30_000),
      );
      at(40_000);

      await expect(service.getGameById("game-1")).resolves.toMatchObject({
        clock: { whiteMs: 0, blackMs: 60_000 },
      });
    });

    it("reports no clock for an untimed game", async () => {
      prisma.game.findUnique.mockResolvedValue(
        storedGame(boardWith({ b3: "w", a8: "b" })),
      );

      await expect(service.getGameById("game-1")).resolves.toMatchObject({
        clock: null,
      });
    });
  });
});
