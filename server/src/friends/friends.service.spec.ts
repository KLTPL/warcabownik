import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { FriendshipStatus } from "generated/prisma/enums";
import { createFakeFriendsPrisma, user } from "./fake-friends-prisma";
import { FriendsService } from "./friends.service";
import { FriendBlocksService } from "./friend-blocks.service";
import { RelationStatus } from "./dto/friends-responses.dto";
import { pairKey } from "./friendship.utils";
import type { FriendsGateway } from "./friends.gateway";

const ALICE = { id: "alice", username: "Alice" };
const BOB = { id: "bob", username: "Bob" };

let fake: ReturnType<typeof createFakeFriendsPrisma>;
let friends: FriendsService;
let blocks: FriendBlocksService;
let notify: {
  requestReceived: jest.Mock;
  requestAccepted: jest.Mock;
  changed: jest.Mock;
};

beforeEach(() => {
  fake = createFakeFriendsPrisma([user("alice", "Alice"), user("bob", "Bob")]);
  notify = {
    requestReceived: jest.fn(),
    requestAccepted: jest.fn(),
    changed: jest.fn(),
  };
  const gateway = notify as unknown as FriendsGateway;
  friends = new FriendsService(fake.prisma, gateway);
  blocks = new FriendBlocksService(fake.prisma, gateway);
});

const incomingId = async (me: string) =>
  (await friends.listRequests(me)).incoming[0].id;

describe("FriendsService.sendRequest", () => {
  it("creates a pending request both sides can see", async () => {
    await expect(friends.sendRequest("alice", "Bob")).resolves.toEqual({
      user: BOB,
      status: RelationStatus.OUTGOING,
    });

    const aliceView = await friends.listRequests("alice");
    const bobView = await friends.listRequests("bob");
    expect(aliceView.outgoing.map((r) => r.user)).toEqual([BOB]);
    expect(aliceView.incoming).toEqual([]);
    expect(bobView.incoming.map((r) => r.user)).toEqual([ALICE]);
  });

  it("matches the username case-insensitively", async () => {
    await expect(friends.sendRequest("alice", "bob")).resolves.toMatchObject({
      user: BOB,
    });
  });

  it("rejects an unknown username", async () => {
    await expect(friends.sendRequest("alice", "nobody")).rejects.toThrow(
      new NotFoundException("UserNotFound"),
    );
  });

  it("rejects befriending yourself", async () => {
    await expect(friends.sendRequest("alice", "Alice")).rejects.toThrow(
      new BadRequestException("CannotFriendSelf"),
    );
  });

  it("rejects a second request to the same user", async () => {
    await friends.sendRequest("alice", "Bob");
    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow(
      new ConflictException("FriendRequestAlreadySent"),
    );
  });

  it("accepts the other user's pending request instead of sending one", async () => {
    await friends.sendRequest("bob", "Alice");

    await expect(friends.sendRequest("alice", "Bob")).resolves.toEqual({
      user: BOB,
      status: RelationStatus.FRIENDS,
    });
    expect(
      (await friends.listFriends("bob")).friends.map((f) => f.user),
    ).toEqual([ALICE]);
  });

  it("rejects a request to an existing friend", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.acceptRequest("bob", await incomingId("bob"));

    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow(
      new ConflictException("AlreadyFriends"),
    );
  });

  it("maps a concurrent request from the other side to a conflict", async () => {
    const prisma = fake.prisma as unknown as {
      friendship: { findUnique: (args: unknown) => Promise<unknown> };
    };
    // Bob's request lands between Alice's lookup and her insert.
    const findUnique = prisma.friendship.findUnique;
    prisma.friendship.findUnique = async (args) => {
      const result = await findUnique(args);
      fake.insertRow({
        pairKey: pairKey("alice", "bob"),
        requesterId: "bob",
        addresseeId: "alice",
      });
      return result;
    };

    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow(
      new ConflictException("FriendRequestAlreadySent"),
    );
  });
});

describe("FriendsService.acceptRequest", () => {
  it("makes both users friends", async () => {
    await friends.sendRequest("alice", "Bob");

    await expect(
      friends.acceptRequest("bob", await incomingId("bob")),
    ).resolves.toMatchObject({ user: ALICE });
    expect(
      (await friends.listFriends("alice")).friends.map((f) => f.user),
    ).toEqual([BOB]);
    expect(await friends.listRequests("bob")).toEqual({
      incoming: [],
      outgoing: [],
    });
  });

  it("does not let the sender accept their own request", async () => {
    await friends.sendRequest("alice", "Bob");
    const id = (await friends.listRequests("alice")).outgoing[0].id;

    await expect(friends.acceptRequest("alice", id)).rejects.toThrow(
      new NotFoundException("FriendRequestNotFound"),
    );
  });
});

describe("FriendsService.deleteRequest", () => {
  it("lets the recipient decline, after which a new request is possible", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.deleteRequest("bob", await incomingId("bob"));

    expect(fake.rows()).toEqual([]);
    await expect(friends.sendRequest("alice", "Bob")).resolves.toMatchObject({
      status: RelationStatus.OUTGOING,
    });
  });

  it("lets the sender cancel", async () => {
    await friends.sendRequest("alice", "Bob");
    const id = (await friends.listRequests("alice")).outgoing[0].id;

    await friends.deleteRequest("alice", id);
    expect(fake.rows()).toEqual([]);
  });

  it("cannot delete an accepted friendship", async () => {
    await friends.sendRequest("alice", "Bob");
    const id = await incomingId("bob");
    await friends.acceptRequest("bob", id);

    await expect(friends.deleteRequest("bob", id)).rejects.toThrow(
      new NotFoundException("FriendRequestNotFound"),
    );
  });
});

describe("FriendsService.removeFriend", () => {
  it("ends the friendship for both users", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.acceptRequest("bob", await incomingId("bob"));

    await friends.removeFriend("bob", "alice");
    expect((await friends.listFriends("alice")).friends).toEqual([]);
  });

  it("rejects removing someone who isn't a friend", async () => {
    await friends.sendRequest("alice", "Bob");

    await expect(friends.removeFriend("alice", "bob")).rejects.toThrow(
      new NotFoundException("FriendNotFound"),
    );
  });
});

describe("FriendsService.lookup", () => {
  it.each([
    ["no relation", async () => {}, RelationStatus.NONE],
    [
      "a sent request",
      () => friends.sendRequest("alice", "Bob"),
      RelationStatus.OUTGOING,
    ],
    [
      "a received request",
      () => friends.sendRequest("bob", "Alice"),
      RelationStatus.INCOMING,
    ],
    [
      "a block by me",
      () => blocks.block("alice", "bob"),
      RelationStatus.BLOCKED,
    ],
  ])("reports %s", async (_, arrange, status) => {
    await arrange();
    await expect(friends.lookup("alice", "Bob")).resolves.toEqual({
      user: BOB,
      status,
    });
  });

  it("reports your own link as SELF", async () => {
    await expect(friends.lookup("alice", "Alice")).resolves.toEqual({
      user: ALICE,
      status: RelationStatus.SELF,
    });
  });
});

describe("blocking", () => {
  it("hides the blocker from the blocked user", async () => {
    await blocks.block("bob", "alice");

    await expect(friends.lookup("alice", "Bob")).rejects.toThrow(
      new NotFoundException("UserNotFound"),
    );
    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow(
      new NotFoundException("UserNotFound"),
    );
  });

  it("asks the blocker to unblock before sending a request", async () => {
    await blocks.block("alice", "bob");

    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow(
      new ConflictException("UserBlocked"),
    );
  });

  it("replaces a friendship", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.acceptRequest("bob", await incomingId("bob"));

    await blocks.block("bob", "alice");

    expect((await friends.listFriends("alice")).friends).toEqual([]);
    expect((await blocks.list("bob")).users.map((b) => b.user)).toEqual([
      ALICE,
    ]);
  });

  it("keeps an existing block by the other user", async () => {
    await blocks.block("bob", "alice");
    await blocks.block("alice", "bob");

    expect(fake.rows()).toMatchObject([
      { requesterId: "bob", status: FriendshipStatus.BLOCKED },
    ]);
  });

  it("rejects blocking yourself or an unknown user", async () => {
    await expect(blocks.block("alice", "alice")).rejects.toThrow(
      new BadRequestException("CannotBlockSelf"),
    );
    await expect(blocks.block("alice", "nobody")).rejects.toThrow(
      new NotFoundException("UserNotFound"),
    );
  });

  it("unblocking clears the pair, but only the blocker can do it", async () => {
    await blocks.block("alice", "bob");

    await expect(blocks.unblock("bob", "alice")).rejects.toThrow(
      new NotFoundException("BlockNotFound"),
    );
    await blocks.unblock("alice", "bob");
    await expect(friends.lookup("bob", "Alice")).resolves.toMatchObject({
      status: RelationStatus.NONE,
    });
  });
});

describe("live notifications", () => {
  it("tells the recipient about a new request, with the sender's public data", async () => {
    await friends.sendRequest("alice", "Bob");

    expect(notify.requestReceived).toHaveBeenCalledWith("bob", {
      requestId: await incomingId("bob"),
      from: ALICE,
    });
  });

  it("tells the sender when their request is accepted", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.acceptRequest("bob", await incomingId("bob"));

    expect(notify.requestAccepted).toHaveBeenCalledWith("alice", {
      friend: BOB,
    });
  });

  it("tells the original sender when a reverse request auto-accepts", async () => {
    await friends.sendRequest("bob", "Alice");
    await friends.sendRequest("alice", "Bob");

    expect(notify.requestAccepted).toHaveBeenCalledWith("bob", {
      friend: ALICE,
    });
  });

  it("tells the other party about a decline, cancel, removal, block and unblock", async () => {
    await friends.sendRequest("alice", "Bob");
    await friends.deleteRequest("bob", await incomingId("bob"));
    expect(notify.changed).toHaveBeenLastCalledWith("alice");

    await friends.sendRequest("alice", "Bob");
    const sentId = (await friends.listRequests("alice")).outgoing[0].id;
    await friends.deleteRequest("alice", sentId);
    expect(notify.changed).toHaveBeenLastCalledWith("bob");

    await friends.sendRequest("alice", "Bob");
    await friends.acceptRequest("bob", await incomingId("bob"));
    await friends.removeFriend("alice", "bob");
    expect(notify.changed).toHaveBeenLastCalledWith("bob");

    await blocks.block("alice", "bob");
    expect(notify.changed).toHaveBeenLastCalledWith("bob");
    await blocks.unblock("alice", "bob");
    expect(notify.changed).toHaveBeenLastCalledWith("bob");
    expect(notify.changed).toHaveBeenCalledTimes(5);
  });

  it("sends nothing when the change is refused", async () => {
    await friends.sendRequest("alice", "Bob");
    notify.requestReceived.mockClear();

    await expect(friends.sendRequest("alice", "Bob")).rejects.toThrow();
    await expect(friends.removeFriend("alice", "bob")).rejects.toThrow();
    await expect(blocks.unblock("alice", "bob")).rejects.toThrow();

    expect(notify.requestReceived).not.toHaveBeenCalled();
    expect(notify.changed).not.toHaveBeenCalled();
  });
});
