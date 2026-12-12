import { JwtService } from "@nestjs/jwt";
import { Side, SocketEvents } from "@warcabownik/shared";
import type { AiService } from "src/ai/ai.service";
import { ACCESS_TOKEN_AUDIENCE } from "src/auth/token.service";
import { ABSENCE_GRACE_MS } from "src/game/game.constants";
import type { GameService } from "src/game/game.service";
import type { PvpGameService } from "src/game/pvp-game.service";
import { GameGateway } from "./game.gateway";
import { GamePresence } from "./game-presence";

const SECRET = "test-secret";

const pvpGame = {
  id: "g1",
  whitePlayerId: "alice",
  blackPlayerId: "bob",
  boardStateJson: "[]",
  status: "IN_PROGRESS" as const,
  winnerId: null,
  turn: Side.WHITE,
};

let gateway: GameGateway;
let jwt: JwtService;
let games: { getGameById: jest.Mock };
let pvp: { abandonGame: jest.Mock; findActivePvpGames: jest.Mock };
let roomEmit: jest.Mock;

const socketOf = (userId: string | null, id = `${userId}-tab`) => ({
  id,
  handshake: {
    auth: {
      token: userId
        ? jwt.sign(
            { sub: userId },
            { secret: SECRET, audience: ACCESS_TOKEN_AUDIENCE },
          )
        : undefined,
    },
  },
  data: {} as { userId?: string },
  join: jest.fn(),
  emit: jest.fn(),
});

const open = async (socket: ReturnType<typeof socketOf>) => {
  gateway.handleConnection(socket as never);
  await gateway.handleJoinGame(socket as never, { gameId: "g1" });
};

const presenceEvents = () =>
  roomEmit.mock.calls
    .filter(([event]) => event === SocketEvents.PLAYER_PRESENCE)
    .map(([, payload]) => payload as { userId: string; online: boolean });

beforeEach(() => {
  jest.useFakeTimers();
  process.env.JWT_SECRET = SECRET;
  jwt = new JwtService();
  games = { getGameById: jest.fn().mockResolvedValue(pvpGame) };
  pvp = {
    abandonGame: jest.fn().mockResolvedValue({ ...pvpGame }),
    findActivePvpGames: jest.fn().mockResolvedValue([]),
  };
  gateway = new GameGateway(
    games as unknown as GameService,
    { wakeUpAi: jest.fn() } as unknown as AiService,
    pvp as unknown as PvpGameService,
    new GamePresence(),
    jwt,
  );
  roomEmit = jest.fn();
  gateway.server = {
    to: jest.fn(() => ({ emit: roomEmit })),
  } as unknown as GameGateway["server"];
});

afterEach(() => {
  jest.useRealTimers();
});

describe("GameGateway presence", () => {
  it("starts the countdown for an opponent who isn't there yet", async () => {
    await open(socketOf("alice"));

    expect(presenceEvents()).toEqual([
      expect.objectContaining({ userId: "alice", online: true }),
      expect.objectContaining({ userId: "bob", online: false }),
    ]);
    await jest.advanceTimersByTimeAsync(ABSENCE_GRACE_MS);
    expect(pvp.abandonGame).toHaveBeenCalledWith("g1", "alice");
  });

  it("lets a player who comes back in time keep playing", async () => {
    const bobTab = socketOf("bob");
    await open(socketOf("alice"));
    await open(bobTab);

    gateway.handleDisconnect(bobTab as never);
    await jest.advanceTimersByTimeAsync(ABSENCE_GRACE_MS / 2);
    await open(socketOf("bob", "bob-tab-2"));
    await jest.advanceTimersByTimeAsync(ABSENCE_GRACE_MS);

    expect(pvp.abandonGame).not.toHaveBeenCalled();
  });

  it("names no winner when both players left", async () => {
    const aliceTab = socketOf("alice");
    const bobTab = socketOf("bob");
    await open(aliceTab);
    await open(bobTab);

    gateway.handleDisconnect(bobTab as never);
    gateway.handleDisconnect(aliceTab as never);
    await jest.advanceTimersByTimeAsync(ABSENCE_GRACE_MS);

    expect(pvp.abandonGame).toHaveBeenCalledTimes(1);
    expect(pvp.abandonGame).toHaveBeenCalledWith("g1", null);
  });

  it("ignores spectators", async () => {
    await open(socketOf(null, "anon"));
    await open(socketOf("carol"));

    expect(presenceEvents()).toEqual([]);
  });

  it("re-arms countdowns for games in progress after a restart", async () => {
    pvp.findActivePvpGames.mockResolvedValue([pvpGame]);

    await gateway.afterInit();
    await open(socketOf("alice"));
    await jest.advanceTimersByTimeAsync(ABSENCE_GRACE_MS);

    expect(pvp.abandonGame).toHaveBeenCalledTimes(1);
    expect(pvp.abandonGame).toHaveBeenCalledWith("g1", "alice");
  });
});
