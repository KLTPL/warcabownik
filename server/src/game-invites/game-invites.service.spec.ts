import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";
import { FriendshipStatus, InviteSide } from "generated/prisma/enums";
import { AiService } from "src/ai/ai.service";
import { user } from "src/friends/fake-friends-prisma";
import { pairKey } from "src/friends/friendship.utils";
import type { FriendsGateway } from "src/friends/friends.gateway";
import { GAME_INVITE_TTL_MS } from "src/game/game.constants";
import { GameService } from "src/game/game.service";
import { GameValidatorService } from "src/game/game-validator.service";
import { PvpGameService } from "src/game/pvp-game.service";
import { createFakeGameInvitesPrisma } from "./fake-game-invites-prisma";
import { GameInvitesService } from "./game-invites.service";
import { InviteStatus } from "./dto/game-invite-responses.dto";

const ALICE = { id: "alice", username: "Alice" };
const BOB = { id: "bob", username: "Bob" };

let fake: ReturnType<typeof createFakeGameInvitesPrisma>;
let invites: GameInvitesService;
let notify: { gameInviteReceived: jest.Mock; gameInviteUpdated: jest.Mock };

const relate = (
  requesterId: string,
  addresseeId: string,
  status: FriendshipStatus,
) =>
  fake.friends.insertRow({
    pairKey: pairKey(requesterId, addresseeId),
    requesterId,
    addresseeId,
    status,
  });

beforeEach(() => {
  fake = createFakeGameInvitesPrisma([
    user("alice", "Alice"),
    user("bob", "Bob"),
    user("carol", "Carol"),
  ]);
  relate("alice", "bob", FriendshipStatus.ACCEPTED);
  notify = { gameInviteReceived: jest.fn(), gameInviteUpdated: jest.fn() };
  const prisma = fake.prisma;
  const games = new GameService(
    prisma,
    new AiService(),
    new GameValidatorService(),
  );
  invites = new GameInvitesService(
    prisma,
    new PvpGameService(prisma, games),
    notify as unknown as FriendsGateway,
  );
});

afterEach(() => {
  jest.useRealTimers();
});

const inviteBob = (side: InviteSide = InviteSide.WHITE) =>
  invites.create("alice", "bob", side, null);
const createLink = () =>
  invites.create("alice", undefined, InviteSide.RANDOM, null);

const expectUpdateTo = (userId: string, payload: object) =>
  expect(notify.gameInviteUpdated).toHaveBeenCalledWith(
    userId,
    expect.objectContaining(payload),
  );

describe("GameInvitesService.create", () => {
  it("invites a friend and tells them at once", async () => {
    const invite = await inviteBob(InviteSide.BLACK);

    expect(invite).toMatchObject({
      sender: ALICE,
      recipient: BOB,
      senderSide: InviteSide.BLACK,
      status: InviteStatus.PENDING,
      gameId: null,
    });
    expect(notify.gameInviteReceived).toHaveBeenCalledWith("bob", {
      inviteId: invite.id,
      from: ALICE,
      expiresAt: invite.expiresAt.toISOString(),
    });
  });

  it.each([
    ["a stranger", undefined],
    ["someone with a request still pending", FriendshipStatus.PENDING],
  ])("refuses to invite %s", async (_, status) => {
    if (status) relate("alice", "carol", status);

    await expect(
      invites.create("alice", "carol", InviteSide.WHITE, null),
    ).rejects.toThrow(new ForbiddenException("NotFriends"));
  });

  it("hides a user who blocked the sender", async () => {
    relate("carol", "alice", FriendshipStatus.BLOCKED);

    await expect(
      invites.create("alice", "carol", InviteSide.WHITE, null),
    ).rejects.toThrow(new NotFoundException("UserNotFound"));
  });

  it("refuses to invite a user the sender blocked", async () => {
    relate("alice", "carol", FriendshipStatus.BLOCKED);

    await expect(
      invites.create("alice", "carol", InviteSide.WHITE, null),
    ).rejects.toThrow(new ConflictException("UserBlocked"));
  });

  it("keeps the clock it was given, or none", async () => {
    const timed = await invites.create("alice", "bob", InviteSide.WHITE, {
      initialMs: 180_000,
      incrementMs: 2_000,
    });
    const untimed = await createLink();

    expect(timed.timeControl).toEqual({
      initialMs: 180_000,
      incrementMs: 2_000,
    });
    expect(untimed.timeControl).toBeNull();
  });

  it("replaces an invite to the same friend still pending", async () => {
    const first = await inviteBob();
    const second = await inviteBob();

    await expect(invites.get("alice", first.id)).resolves.toMatchObject({
      status: InviteStatus.CANCELLED,
    });
    expectUpdateTo("bob", { inviteId: first.id, status: "CANCELLED" });
    expect((await invites.listIncoming("bob")).invites).toEqual([
      expect.objectContaining({ id: second.id }),
    ]);
  });

  it("creates a link invite that tells nobody", async () => {
    const invite = await createLink();

    expect(invite).toMatchObject({ recipient: null, status: "PENDING" });
    expect(notify.gameInviteReceived).not.toHaveBeenCalled();
  });
});

describe("GameInvitesService.accept", () => {
  it("starts a game with the sender on the side they picked", async () => {
    const invite = await inviteBob(InviteSide.WHITE);

    const accepted = await invites.accept("bob", invite.id);

    expect(accepted.status).toBe(InviteStatus.ACCEPTED);
    expect(fake.games()).toEqual([
      expect.objectContaining({
        id: accepted.gameId,
        whitePlayerId: "alice",
        blackPlayerId: "bob",
      }),
    ]);
    for (const party of ["alice", "bob"]) {
      expectUpdateTo(party, {
        status: "ACCEPTED",
        gameId: accepted.gameId,
        by: BOB,
      });
    }
  });

  it("starts the game on the invite's clock", async () => {
    const invite = await invites.create("alice", "bob", InviteSide.WHITE, {
      initialMs: 60_000,
      incrementMs: 0,
    });

    await invites.accept("bob", invite.id);

    expect(fake.games()[0]).toMatchObject({
      clockInitialMs: 60_000,
      clockIncrementMs: 0,
      whiteClockMs: 60_000,
      blackClockMs: 60_000,
    });
  });

  it("starts an untimed game from an untimed invite", async () => {
    const invite = await inviteBob();

    await invites.accept("bob", invite.id);

    expect(fake.games()[0].clockInitialMs).toBeUndefined();
  });

  it("lets anyone with the link play the sender", async () => {
    const link = await createLink();

    const accepted = await invites.accept("carol", link.id);

    const [game] = fake.games();
    expect(game.id).toBe(accepted.gameId);
    expect([game.whitePlayerId, game.blackPlayerId].sort()).toEqual([
      "alice",
      "carol",
    ]);
    expectUpdateTo("alice", {
      status: "ACCEPTED",
      by: { id: "carol", username: "Carol" },
    });
    expectUpdateTo("carol", { status: "ACCEPTED" });
  });

  it("starts exactly one game when two people accept a link at once", async () => {
    const link = await createLink();

    const results = await Promise.allSettled([
      invites.accept("bob", link.id),
      invites.accept("carol", link.id),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(fake.games()).toHaveLength(1);
  });

  it("refuses the sender's own invite", async () => {
    const link = await createLink();

    await expect(invites.accept("alice", link.id)).rejects.toThrow(
      new BadRequestException("CannotAcceptOwnInvite"),
    );
  });

  it("hides an invite to someone else", async () => {
    const invite = await inviteBob();

    await expect(invites.accept("carol", invite.id)).rejects.toThrow(
      new NotFoundException("GameInviteNotFound"),
    );
  });

  it("hides a link from a user the sender blocked", async () => {
    relate("alice", "carol", FriendshipStatus.BLOCKED);
    const link = await createLink();

    await expect(invites.get("carol", link.id)).rejects.toThrow(
      new NotFoundException("GameInviteNotFound"),
    );
    await expect(invites.accept("carol", link.id)).rejects.toThrow(
      new NotFoundException("GameInviteNotFound"),
    );
  });

  it("refuses an expired invite", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    const invite = await inviteBob();
    jest.setSystemTime(Date.now() + GAME_INVITE_TTL_MS + 1);

    await expect(invites.get("alice", invite.id)).resolves.toMatchObject({
      status: InviteStatus.EXPIRED,
    });
    await expect(invites.accept("bob", invite.id)).rejects.toThrow(
      new GoneException("GameInviteExpired"),
    );
    expect(fake.games()).toHaveLength(0);
  });

  it("refuses an invite already declined", async () => {
    const invite = await inviteBob();
    await invites.decline("bob", invite.id);

    await expect(invites.accept("bob", invite.id)).rejects.toThrow(
      new ConflictException("GameInviteNotPending"),
    );
  });
});

describe("GameInvitesService.decline and cancel", () => {
  it("lets the friend decline, telling both sides", async () => {
    const invite = await inviteBob();

    await invites.decline("bob", invite.id);

    await expect(invites.get("alice", invite.id)).resolves.toMatchObject({
      status: InviteStatus.DECLINED,
    });
    expectUpdateTo("alice", { status: "DECLINED", by: BOB });
    expectUpdateTo("bob", { status: "DECLINED", by: BOB });
  });

  it("gives a link visitor nothing to decline", async () => {
    const link = await createLink();

    await expect(invites.decline("carol", link.id)).rejects.toThrow(
      new NotFoundException("GameInviteNotFound"),
    );
  });

  it("lets the sender cancel, telling the friend", async () => {
    const invite = await inviteBob();

    await invites.cancel("alice", invite.id);

    expectUpdateTo("bob", { status: "CANCELLED", by: ALICE });
    expect((await invites.listIncoming("bob")).invites).toEqual([]);
  });

  it("lets only the sender cancel", async () => {
    const invite = await inviteBob();

    await expect(invites.cancel("bob", invite.id)).rejects.toThrow(
      new NotFoundException("GameInviteNotFound"),
    );
  });

  it("keeps an accepted invite accepted", async () => {
    const invite = await inviteBob();
    await invites.accept("bob", invite.id);

    await expect(invites.cancel("alice", invite.id)).rejects.toThrow(
      new ConflictException("GameInviteNotPending"),
    );
    await expect(invites.get("bob", invite.id)).resolves.toMatchObject({
      status: InviteStatus.ACCEPTED,
    });
  });
});

describe("GameInvitesService.listIncoming", () => {
  it("lists open invites, newest first", async () => {
    relate("carol", "bob", FriendshipStatus.ACCEPTED);
    const fromAlice = await inviteBob();
    const fromCarol = await invites.create(
      "carol",
      "bob",
      InviteSide.BLACK,
      null,
    );

    const { invites: open } = await invites.listIncoming("bob");

    expect(open.map((i) => i.id)).toEqual([fromCarol.id, fromAlice.id]);
  });

  it("leaves out declined and expired invites", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    relate("carol", "bob", FriendshipStatus.ACCEPTED);
    const declined = await inviteBob();
    await invites.decline("bob", declined.id);
    await invites.create("carol", "bob", InviteSide.BLACK, null);
    jest.setSystemTime(Date.now() + GAME_INVITE_TTL_MS + 1);

    expect((await invites.listIncoming("bob")).invites).toEqual([]);
  });

  it("drops invites from someone who blocked the recipient since", async () => {
    await inviteBob();
    await fake.prisma.friendship.updateMany({
      where: { pairKey: pairKey("alice", "bob") },
      data: {
        status: FriendshipStatus.BLOCKED,
        requesterId: "alice",
        addresseeId: "bob",
      },
    });

    expect((await invites.listIncoming("bob")).invites).toEqual([]);
  });
});
