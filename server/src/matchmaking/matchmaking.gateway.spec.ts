import { JwtService } from "@nestjs/jwt";
import { SocketEvents } from "@warcabownik/shared";
import { ACCESS_TOKEN_AUDIENCE } from "src/auth/token.service";
import type { MatchmakingService } from "./matchmaking.service";
import { MatchmakingGateway } from "./matchmaking.gateway";

const SECRET = "test-secret";

const socketWith = (token: unknown, userId = "") => ({
  id: "socket-1",
  handshake: { auth: { token } },
  data: { userId },
  join: jest.fn(),
  leave: jest.fn(),
  emit: jest.fn(),
  disconnect: jest.fn(),
});

let jwt: JwtService;
let matchmaking: { join: jest.Mock; leave: jest.Mock };
let gateway: MatchmakingGateway;
let to: jest.Mock;
let emitToRoom: jest.Mock;

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  jwt = new JwtService();
  matchmaking = {
    join: jest.fn().mockResolvedValue(null),
    leave: jest.fn().mockResolvedValue(undefined),
  };
  gateway = new MatchmakingGateway(
    jwt,
    matchmaking as unknown as MatchmakingService,
  );
  emitToRoom = jest.fn();
  to = jest.fn(() => ({ emit: emitToRoom }));
  gateway.server = { to } as unknown as MatchmakingGateway["server"];
});

describe("MatchmakingGateway.handleConnection", () => {
  it("remembers the user of a valid token", () => {
    const token = jwt.sign(
      { sub: "alice" },
      { secret: SECRET, audience: ACCESS_TOKEN_AUDIENCE },
    );
    const socket = socketWith(token);

    gateway.handleConnection(socket as never);

    expect(socket.data.userId).toBe("alice");
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it("rejects a client without a valid token", () => {
    const socket = socketWith("not.a.jwt");

    gateway.handleConnection(socket as never);

    expect(socket.emit).toHaveBeenCalledWith(SocketEvents.EXCEPTION, {
      message: "Unauthorized",
      statusCode: 401,
    });
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });
});

describe("MatchmakingGateway queue events", () => {
  it("queues the socket and tells nobody while it waits", async () => {
    const socket = socketWith(undefined, "alice");

    await gateway.handleJoin(socket as never);

    expect(socket.join).toHaveBeenCalledWith("user:alice");
    expect(matchmaking.join).toHaveBeenCalledWith("alice", "socket-1");
    expect(emitToRoom).not.toHaveBeenCalled();
  });

  it("tells both players their side and opponent once matched", async () => {
    matchmaking.join.mockResolvedValue({
      id: "g1",
      whitePlayerId: "alice",
      blackPlayerId: "bob",
      whiteUsername: "Alice",
      blackUsername: "Bob",
    });

    await gateway.handleJoin(socketWith(undefined, "bob") as never);

    expect(to).toHaveBeenNthCalledWith(1, "user:alice");
    expect(emitToRoom).toHaveBeenNthCalledWith(1, SocketEvents.MATCH_FOUND, {
      gameId: "g1",
      opponent: { id: "bob", username: "Bob" },
      side: "WHITE",
    });
    expect(to).toHaveBeenNthCalledWith(2, "user:bob");
    expect(emitToRoom).toHaveBeenNthCalledWith(2, SocketEvents.MATCH_FOUND, {
      gameId: "g1",
      opponent: { id: "alice", username: "Alice" },
      side: "BLACK",
    });
  });

  it("takes the socket out on leave and on disconnect", async () => {
    const socket = socketWith(undefined, "alice");

    await gateway.handleLeave(socket as never);
    await gateway.handleDisconnect(socket as never);

    expect(socket.leave).toHaveBeenCalledWith("user:alice");
    expect(matchmaking.leave).toHaveBeenNthCalledWith(1, "socket-1");
    expect(matchmaking.leave).toHaveBeenNthCalledWith(2, "socket-1");
  });
});
