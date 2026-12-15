import { Prisma } from "generated/prisma/client";
import type { GameInvite, User } from "generated/prisma/client";
import { GameInviteStatus, InviteSide } from "generated/prisma/enums";
import type { PrismaService } from "src/prisma/prisma.service";
import { createFakeFriendsPrisma } from "src/friends/fake-friends-prisma";

/**
 * In-memory stand-in for the Prisma the game-invite service uses: the
 * friends fake for users and friendships, plus game invites and the games
 * created through them. Supports equality and `{ gt: Date }` filters, and
 * throws P2025 when a conditional `update` matches nothing. Test-only.
 */

type Where = Record<string, unknown>;
type CreatedGame = {
  id: string;
  whitePlayerId: string;
  blackPlayerId: string;
  boardStateJson: string;
  clockInitialMs?: number | null;
  clockIncrementMs?: number | null;
};
type InviteData = Partial<GameInvite> & {
  game?: { create: Omit<CreatedGame, "id"> };
};
type Args = {
  where?: Where;
  data?: InviteData;
  include?: Record<string, unknown>;
};

export function createFakeGameInvitesPrisma(initialUsers: User[]) {
  const friends = createFakeFriendsPrisma(initialUsers);
  const users = new Map(initialUsers.map((u) => [u.id, u]));
  const invites: GameInvite[] = [];
  const games: CreatedGame[] = [];
  let nextId = 0;
  let clock = 0;

  const matches = (row: Record<string, unknown>, where: Where = {}) =>
    Object.entries(where).every(([key, cond]) => {
      if (cond instanceof Object && "gt" in cond) {
        return (row[key] as Date) > (cond as { gt: Date }).gt;
      }
      return row[key] === cond;
    });

  const publicUser = (id: string | null) => {
    const u = id === null ? undefined : users.get(id);
    return u ? { id: u.id, username: u.username } : null;
  };

  const withIncludes = (
    row: GameInvite,
    include?: Record<string, unknown>,
  ) => ({
    ...row,
    ...(include?.sender ? { sender: publicUser(row.senderId) } : {}),
    ...(include?.recipient ? { recipient: publicUser(row.recipientId) } : {}),
  });

  const notFound = () =>
    new Prisma.PrismaClientKnownRequestError("Record to update not found", {
      code: "P2025",
      clientVersion: "test",
    });

  // A tick per write, so createdAt orders rows like the database would.
  const stamp = () => new Date(Date.now() + ++clock);

  const patch = (row: GameInvite, { game, ...data }: InviteData) => {
    if (game) {
      const created = { id: `game-${nextId++}`, ...game.create };
      games.push(created);
      row.gameId = created.id;
    }
    return Object.assign(row, data, { updatedAt: stamp() });
  };

  const gameInvite = {
    create: ({ data, include }: Args) => {
      const now = stamp();
      const row: GameInvite = {
        id: `invite-${nextId++}`,
        recipientId: null,
        senderSide: InviteSide.RANDOM,
        clockInitialMs: null,
        clockIncrementMs: null,
        status: GameInviteStatus.PENDING,
        gameId: null,
        createdAt: now,
        updatedAt: now,
        ...(data as Pick<GameInvite, "senderId" | "expiresAt">),
      };
      invites.push(row);
      return Promise.resolve(withIncludes(row, include));
    },
    findUnique: ({ where, include }: Args) => {
      const row = invites.find((r) => matches(r, where));
      return Promise.resolve(row ? withIncludes(row, include) : null);
    },
    findMany: ({ where, include }: Args) =>
      Promise.resolve(
        invites
          .filter((r) => matches(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => withIncludes(r, include)),
      ),
    update: ({ where, data, include }: Args) => {
      const row = invites.find((r) => matches(r, where));
      if (!row) return Promise.reject(notFound());
      return Promise.resolve(withIncludes(patch(row, data ?? {}), include));
    },
    updateMany: ({ where, data }: Args) => {
      const hits = invites.filter((r) => matches(r, where));
      hits.forEach((r) => patch(r, data ?? {}));
      return Promise.resolve({ count: hits.length });
    },
  };

  const prisma = {
    ...(friends.prisma as unknown as object),
    gameInvite,
  } as unknown as PrismaService;

  return {
    prisma,
    friends,
    games: (): CreatedGame[] => games.map((g) => ({ ...g })),
  };
}
