import { JwtService } from "@nestjs/jwt";
import { SocketEvents } from "@warcabownik/shared";
import {
  ACCESS_TOKEN_AUDIENCE,
  MFA_TOKEN_AUDIENCE,
} from "src/auth/token.service";
import { FriendsGateway } from "./friends.gateway";

const SECRET = "test-secret";

const socketWith = (token: unknown) => ({
  id: "socket-1",
  handshake: { auth: { token } },
  join: jest.fn(),
  emit: jest.fn(),
  disconnect: jest.fn(),
});

let jwt: JwtService;
let gateway: FriendsGateway;
let to: jest.Mock;
let emitToRoom: jest.Mock;

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  jwt = new JwtService();
  gateway = new FriendsGateway(jwt);
  emitToRoom = jest.fn();
  to = jest.fn(() => ({ emit: emitToRoom }));
  gateway.server = { to } as unknown as FriendsGateway["server"];
});

const tokenFor = (audience: string) =>
  jwt.sign(
    { sub: "alice", email: "a@example.com" },
    { secret: SECRET, audience },
  );

describe("FriendsGateway.handleConnection", () => {
  it("subscribes a client with a valid token to its user's room", async () => {
    const socket = socketWith(tokenFor(ACCESS_TOKEN_AUDIENCE));

    await gateway.handleConnection(socket as never);

    expect(socket.join).toHaveBeenCalledWith("user:alice");
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it.each([
    ["no token", undefined],
    ["a malformed token", "not.a.jwt"],
    ["an MFA-step token", "mfa"],
  ])("rejects a client with %s", async (_, token) => {
    const socket = socketWith(
      token === "mfa" ? tokenFor(MFA_TOKEN_AUDIENCE) : token,
    );

    await gateway.handleConnection(socket as never);

    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith(SocketEvents.EXCEPTION, {
      message: "Unauthorized",
      statusCode: 401,
    });
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });
});

describe("FriendsGateway emitters", () => {
  it("emits only to the target user's room", () => {
    const from = { id: "alice", username: "Alice" };

    gateway.requestReceived("bob", { requestId: "r1", from });

    expect(to).toHaveBeenCalledWith("user:bob");
    expect(emitToRoom).toHaveBeenCalledWith(
      SocketEvents.FRIEND_REQUEST_RECEIVED,
      { requestId: "r1", from },
    );
  });

  it("pushes game invites and their updates to the target user's room", () => {
    const from = { id: "alice", username: "Alice" };
    const received = {
      inviteId: "i1",
      from,
      expiresAt: "2026-12-12T12:00:00Z",
    };
    const updated = {
      inviteId: "i1",
      status: "ACCEPTED" as const,
      gameId: "g1",
      by: from,
    };

    gateway.gameInviteReceived("bob", received);
    gateway.gameInviteUpdated("carol", updated);

    expect(to).toHaveBeenNthCalledWith(1, "user:bob");
    expect(emitToRoom).toHaveBeenNthCalledWith(
      1,
      SocketEvents.GAME_INVITE_RECEIVED,
      received,
    );
    expect(to).toHaveBeenNthCalledWith(2, "user:carol");
    expect(emitToRoom).toHaveBeenNthCalledWith(
      2,
      SocketEvents.GAME_INVITE_UPDATED,
      updated,
    );
  });
});
