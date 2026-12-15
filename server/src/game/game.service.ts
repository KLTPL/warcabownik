import { Injectable, BadRequestException, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AiService } from "../ai/ai.service";
import { GameValidatorService } from "./game-validator.service";
import { GameStatus } from "../../generated/prisma/enums";
import { Move } from "../../generated/prisma/client";
import { parsePosition } from "./board.utils";
import { clockAfterMove, StoredClock, toGameClock } from "./game-clock";
import { isRecordNotFound } from "../prisma/prisma-errors";
import {
  BOARD_SIZE,
  BOARD_MIN,
  BOARD_MAX,
  INITIAL_WHITE_ROWS,
  INITIAL_BLACK_ROW_START,
  WHITE_PIECE,
  BLACK_PIECE,
  EMPTY_SQUARE,
  CAPTURE_STEP,
  DEFAULT_WHITE_ID,
  DEFAULT_BLACK_ID,
} from "./game.constants";
import { GameState, MovePayload, Side } from "@warcabownik/shared";

/** A game as stored: whose turn it is, who plays and the clock are derived. */
export type StoredGame = Omit<
  GameState,
  "turn" | "whiteUsername" | "blackUsername" | "clock"
> &
  StoredClock;

export interface GameWithMoves extends StoredGame {
  moves: Move[];
}

/** Include both players' usernames, for the state sent to clients. */
const WITH_PLAYER_NAMES = {
  whitePlayer: { select: { username: true } },
  blackPlayer: { select: { username: true } },
} as const;

interface PlayerNames {
  whitePlayer: { username: string } | null;
  blackPlayer: { username: string } | null;
}

/** The state clients get: the stored game, whose turn it is, who plays. */
function toGameState(
  game: StoredGame & PlayerNames,
  isWhiteTurn: boolean,
): GameState {
  return {
    id: game.id,
    whitePlayerId: game.whitePlayerId,
    blackPlayerId: game.blackPlayerId,
    boardStateJson: game.boardStateJson,
    status: game.status,
    winnerId: game.winnerId,
    turn: isWhiteTurn ? Side.WHITE : Side.BLACK,
    whiteUsername: game.whitePlayer?.username ?? null,
    blackUsername: game.blackPlayer?.username ?? null,
    clock: toGameClock(game, isWhiteTurn, new Date()),
  };
}

@Injectable()
export class GameService {
  private readonly logger = new Logger(GameService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
    private readonly gameValidator: GameValidatorService,
  ) {}

  getInitialBoard(): string[][] {
    const board: string[][] = Array.from({ length: BOARD_SIZE }, () =>
      Array<string>(BOARD_SIZE).fill(EMPTY_SQUARE),
    );

    for (let y = BOARD_MIN; y < INITIAL_WHITE_ROWS; y++) {
      for (let x = BOARD_MIN; x <= BOARD_MAX; x++) {
        if ((x + y) % 2 === 1) board[y][x] = WHITE_PIECE;
      }
    }

    for (let y = INITIAL_BLACK_ROW_START; y <= BOARD_MAX; y++) {
      for (let x = BOARD_MIN; x <= BOARD_MAX; x++) {
        if ((x + y) % 2 === 1) board[y][x] = BLACK_PIECE;
      }
    }
    return board;
  }

  async createGame(whitePlayerId?: string, blackPlayerId?: string) {
    const initialBoard = this.getInitialBoard();

    return await this.prisma.game.create({
      data: {
        whitePlayerId,
        blackPlayerId,
        boardStateJson: JSON.stringify(initialBoard),
      },
    });
  }

  async playTurn(gameId: string, userId: string, move: MovePayload) {
    this.logger.log(`Processing player turn for game: ${gameId}`);

    const playerResult = await this.applyMove(gameId, userId, move);

    const { whitePlayerId, blackPlayerId } = playerResult.game;
    const opponentIsHuman = !!whitePlayerId && !!blackPlayerId;

    if (
      opponentIsHuman ||
      playerResult.canContinueCapture ||
      playerResult.game.status === "FINISHED"
    ) {
      return playerResult.game;
    }

    try {
      return await this.processAiTurns(gameId, playerResult.game);
    } catch {
      this.logger.error(
        `AI failed to respond. Keeping board state after player move.`,
      );
      return playerResult.game;
    }
  }

  private determineIsWhiteTurn(
    game: GameWithMoves,
    boardState: string[][],
  ): boolean {
    if (game.moves.length === 0) {
      return true;
    }
    const lastMove = game.moves[game.moves.length - 1];
    const lastFrom = parsePosition(lastMove.fromPosition);
    const lastTo = parsePosition(lastMove.toPosition);

    const piece = boardState[lastTo.y][lastTo.x];
    if (!piece) {
      return (game.moves.length + 1) % 2 !== 0;
    }
    const isLastPieceWhite = piece.toLowerCase() === WHITE_PIECE;
    const wasCapture = Math.abs(lastTo.x - lastFrom.x) === CAPTURE_STEP;

    const isWhite = isLastPieceWhite;
    const isPromotionRow = isWhite
      ? lastTo.y === BOARD_MAX
      : lastTo.y === BOARD_MIN;

    const canContinue =
      wasCapture &&
      !isPromotionRow &&
      this.gameValidator.hasAdditionalCaptures(boardState, lastTo.x, lastTo.y);

    if (canContinue) {
      return isLastPieceWhite;
    }
    return !isLastPieceWhite;
  }

  async applyMove(gameId: string, playerId: string | null, move: MovePayload) {
    const game = await this.getValidGame(gameId);

    const parsedJson: unknown = JSON.parse(game.boardStateJson);
    const boardState = parsedJson as string[][];

    const currentTurnNumber = game.moves.length + 1;
    const isWhiteTurn = this.determineIsWhiteTurn(game, boardState);

    this.verifyPlayerTurn(game, playerId, isWhiteTurn);
    const now = new Date();

    this.logger.debug(
      `Validating move: ${move.fromPosition} -> ${move.toPosition} | isWhiteTurn: ${isWhiteTurn}`,
    );
    if (!this.gameValidator.validateMove(boardState, move, isWhiteTurn)) {
      throw new BadRequestException("InvalidMove");
    }

    const { newBoard, captured, promoted, toX, toY } = this.updateBoardState(
      boardState,
      move,
    );

    const canContinueCapture =
      captured &&
      !promoted &&
      this.gameValidator.hasAdditionalCaptures(newBoard, toX, toY);

    const nextTurnIsWhite = canContinueCapture ? isWhiteTurn : !isWhiteTurn;

    const { status, winnerId } = this.determineGameStatus(
      newBoard,
      nextTurnIsWhite,
      isWhiteTurn,
      game,
    );
    const clock = clockAfterMove(game, isWhiteTurn, !canContinueCapture, now);

    let updatedGame;
    try {
      // Conditional, so a move can't reopen a game that ran out of time or
      // was abandoned since it was read.
      updatedGame = await this.prisma.game.update({
        where: { id: gameId, status: GameStatus.IN_PROGRESS },
        data: {
          boardStateJson: JSON.stringify(newBoard),
          status,
          winnerId,
          ...clock,
          moves: {
            create: {
              turnNumber: currentTurnNumber,
              fromPosition: move.fromPosition,
              toPosition: move.toPosition,
              playerId: playerId ?? undefined,
            },
          },
        },
        include: WITH_PLAYER_NAMES,
      });
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new BadRequestException("GameAlreadyFinished");
      }
      throw error;
    }

    return {
      game: toGameState(updatedGame, nextTurnIsWhite),
      canContinueCapture,
    };
  }

  private async getValidGame(
    gameId: string,
  ): Promise<GameWithMoves & PlayerNames> {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: { moves: true, ...WITH_PLAYER_NAMES },
    });

    if (!game) {
      throw new BadRequestException("GameNotFound");
    }

    if (game.status !== GameStatus.IN_PROGRESS) {
      throw new BadRequestException("GameAlreadyFinished");
    }

    return game;
  }

  private verifyPlayerTurn(
    game: StoredGame,
    playerId: string | null,
    isWhiteTurn: boolean,
  ): void {
    if (playerId === null) return;

    const expectedPlayerId = isWhiteTurn
      ? game.whitePlayerId
      : game.blackPlayerId;
    if (expectedPlayerId && playerId !== expectedPlayerId) {
      throw new BadRequestException("NotYourTurn");
    }
  }

  private determineGameStatus(
    newBoard: string[][],
    nextTurnIsWhite: boolean,
    isWhiteTurn: boolean,
    game: StoredGame,
  ): { status: GameStatus; winnerId: string | null } {
    let status: GameStatus = game.status;
    let winnerId: string | null = game.winnerId;

    const opponentHasMoves = this.gameValidator.hasAnyLegalMoves(
      newBoard,
      nextTurnIsWhite,
    );

    if (!opponentHasMoves) {
      status = GameStatus.FINISHED;
      winnerId = isWhiteTurn
        ? game.whitePlayerId || DEFAULT_WHITE_ID
        : game.blackPlayerId || DEFAULT_BLACK_ID;
    }

    return { status, winnerId };
  }

  private async processAiTurns(
    gameId: string,
    initialGame: GameState,
  ): Promise<GameState> {
    let currentBoardJson = initialGame.boardStateJson;
    let finalGame = initialGame;
    let aiCanContinue = true;

    const aiSide: Side = initialGame.whitePlayerId ? Side.BLACK : Side.WHITE;
    const aiMovesData = await this.aiService.getAiMove(
      currentBoardJson,
      aiSide,
    );

    this.logger.log(`Processing AI move sequence for game: ${gameId}`);

    for (const step of aiMovesData) {
      const aiMove: MovePayload = {
        fromPosition: step.fromPosition,
        toPosition: step.toPosition,
      };

      const aiResult = await this.applyMove(gameId, null, aiMove);

      finalGame = aiResult.game;
      currentBoardJson = finalGame.boardStateJson;
      aiCanContinue = aiResult.canContinueCapture;

      if (!aiCanContinue || finalGame.status !== GameStatus.IN_PROGRESS) {
        break;
      }
    }

    return finalGame;
  }

  private updateBoardState(board: string[][], move: MovePayload) {
    const newBoard = board.map((row) => [...row]);
    const from = parsePosition(move.fromPosition);
    const to = parsePosition(move.toPosition);

    let piece = newBoard[from.y][from.x];
    newBoard[from.y][from.x] = EMPTY_SQUARE;

    const promoted = this.checkPromotion(piece, to.y);
    if (promoted) {
      piece = piece.toUpperCase();
    }

    newBoard[to.y][to.x] = piece;
    const captured = this.processPotentialCapture(newBoard, from, to);

    return { newBoard, captured, promoted, toX: to.x, toY: to.y };
  }

  private checkPromotion(piece: string, toY: number): boolean {
    const isWhite = piece.toLowerCase() === WHITE_PIECE;
    const isPawn = piece === WHITE_PIECE || piece === BLACK_PIECE;

    if (!isPawn) return false;
    return (isWhite && toY === BOARD_MAX) || (!isWhite && toY === BOARD_MIN);
  }

  private processPotentialCapture(
    board: string[][],
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): boolean {
    if (Math.abs(to.x - from.x) !== CAPTURE_STEP) {
      return false;
    }

    const midX = from.x + (to.x - from.x) / 2;
    const midY = from.y + (to.y - from.y) / 2;
    board[midY][midX] = EMPTY_SQUARE;

    return true;
  }

  public async checkAndTriggerAi(gameId: string): Promise<GameState | null> {
    try {
      const game = await this.getValidGame(gameId);
      const boardState = JSON.parse(game.boardStateJson) as string[][];

      const isWhiteTurn = this.determineIsWhiteTurn(game, boardState);

      const aiPlaysWhite = !game.whitePlayerId && !!game.blackPlayerId;
      const aiPlaysBlack = !game.blackPlayerId && !!game.whitePlayerId;

      if ((aiPlaysWhite && isWhiteTurn) || (aiPlaysBlack && !isWhiteTurn)) {
        this.logger.log(`Resuming AI turn for game ${gameId} on tab open.`);

        const updatedGame = await this.processAiTurns(
          gameId,
          toGameState(game, isWhiteTurn),
        );
        return updatedGame;
      }

      return null;
    } catch {
      this.logger.error(`Failed to auto-resume AI for game ${gameId}`);
      return null;
    }
  }
  async getUserGameHistory(
    userId: string,
    page: number = 1,
    limit: number = 5,
  ) {
    const skip = (page - 1) * limit;

    const [games, total] = await Promise.all([
      this.prisma.game.findMany({
        where: { OR: [{ whitePlayerId: userId }, { blackPlayerId: userId }] },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.game.count({
        where: { OR: [{ whitePlayerId: userId }, { blackPlayerId: userId }] },
      }),
    ]);

    return { games, total, page, totalPages: Math.ceil(total / limit) };
  }

  public async getGameById(gameId: string): Promise<GameState> {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: { moves: true, ...WITH_PLAYER_NAMES },
    });

    if (!game) {
      throw new BadRequestException("GameNotFound");
    }

    const board = JSON.parse(game.boardStateJson) as string[][];
    return toGameState(game, this.determineIsWhiteTurn(game, board));
  }
}
