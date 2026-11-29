import { Prisma } from "generated/prisma/client";
import type { Friendship, User } from "generated/prisma/client";
import { FriendshipStatus } from "generated/prisma/enums";
import type { PrismaService } from "src/prisma/prisma.service";
import { buildUser } from "src/auth/mfa/fake-mfa-prisma";

/**
 * In-memory stand-in for the slice of Prisma the friends services use, so
 * specs assert on behaviour (who is friends with whom) rather than on query
 * shapes. Supports equality, `OR`, and `{ equals, mode: "insensitive" }`
 * filters, plus `pairKey` uniqueness. Test-only.
 */

type Where = Record<string, unknown>;
type Args = {
  where?: Where;
  data?: Partial<Friendship>;
  include?: Record<string, unknown>;
  create?: Partial<Friendship>;
  update?: Partial<Friendship>;
};

export const user = (id: string, username = id): User =>
  buildUser({ id, username, email: `${id}@example.com` });

export function createFakeFriendsPrisma(initialUsers: User[]) {
  const users = new Map(initialUsers.map((u) => [u.id, u]));
  let rows: Friendship[] = [];
  let nextId = 0;
  let clock = 0;

  const matches = (row: Record<string, unknown>, where: Where = {}): boolean =>
    Object.entries(where).every(([key, cond]) => {
      if (key === "OR") return (cond as Where[]).some((c) => matches(row, c));
      if (cond !== null && typeof cond === "object" && "equals" in cond) {
        const { equals, mode } = cond as { equals: string; mode?: string };
        return mode === "insensitive"
          ? String(row[key]).toLowerCase() === equals.toLowerCase()
          : row[key] === equals;
      }
      return row[key] === cond;
    });

  const publicUser = (id: string) => {
    const u = users.get(id)!;
    return { id: u.id, username: u.username };
  };

  const withIncludes = (
    row: Friendship,
    include?: Record<string, unknown>,
  ) => ({
    ...row,
    ...(include?.requester ? { requester: publicUser(row.requesterId) } : {}),
    ...(include?.addressee ? { addressee: publicUser(row.addresseeId) } : {}),
  });

  const pairKeyTaken = () =>
    new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: {
        modelName: "Friendship",
        driverAdapterError: {
          cause: {
            kind: "UniqueConstraintViolation",
            constraint: { fields: ["pairKey"] },
          },
        },
      },
    });

  const insert = (data: Partial<Friendship>): Friendship => {
    if (rows.some((r) => r.pairKey === data.pairKey)) throw pairKeyTaken();
    const now = new Date(++clock);
    const row: Friendship = {
      id: `friendship-${nextId++}`,
      status: FriendshipStatus.PENDING,
      createdAt: now,
      updatedAt: now,
      ...(data as Pick<Friendship, "pairKey" | "requesterId" | "addresseeId">),
    };
    rows.push(row);
    return row;
  };

  const patch = (row: Friendship, data: Partial<Friendship> = {}) =>
    Object.assign(row, data, { updatedAt: new Date(++clock) });

  const findUser = ({ where, select }: Args & { select?: Where }) => {
    const u = [...users.values()].find((row) => matches(row, where));
    if (!u || !select) return Promise.resolve(u ?? null);
    const picked = Object.keys(select).map((k) => [k, u[k as keyof User]]);
    return Promise.resolve(Object.fromEntries(picked) as Partial<User>);
  };

  const userDelegate = {
    findUnique: findUser,
    findFirst: findUser,
    findUniqueOrThrow: async (args: Args & { select?: Where }) => {
      const found = await findUser(args);
      if (!found) throw new Error("Fake: no such user");
      return found;
    },
  };

  const friendshipDelegate = {
    findUnique: ({ where, include }: Args) => {
      const row = rows.find((r) => matches(r, where));
      return Promise.resolve(row ? withIncludes(row, include) : null);
    },
    findFirst: ({ where, include }: Args) => {
      const row = rows.find((r) => matches(r, where));
      return Promise.resolve(row ? withIncludes(row, include) : null);
    },
    findMany: ({ where, include }: Args) =>
      Promise.resolve(
        rows
          .filter((r) => matches(r, where))
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((r) => withIncludes(r, include)),
      ),
    create: ({ data }: Args) => Promise.resolve({ ...insert(data!) }),
    update: ({ where, data }: Args) => {
      const row = rows.find((r) => matches(r, where));
      if (!row) throw new Error("Fake: update of a missing row");
      return Promise.resolve({ ...patch(row, data) });
    },
    updateMany: ({ where, data }: Args) => {
      const hits = rows.filter((r) => matches(r, where));
      hits.forEach((r) => patch(r, data));
      return Promise.resolve({ count: hits.length });
    },
    deleteMany: ({ where }: Args) => {
      const before = rows.length;
      rows = rows.filter((r) => !matches(r, where));
      return Promise.resolve({ count: before - rows.length });
    },
    upsert: ({ where, create, update }: Args) => {
      const row = rows.find((r) => matches(r, where));
      return Promise.resolve({
        ...(row ? patch(row, update) : insert(create!)),
      });
    },
  };

  return {
    prisma: {
      user: userDelegate,
      friendship: friendshipDelegate,
    } as unknown as PrismaService,
    rows: (): Friendship[] => rows.map((r) => ({ ...r })),
    /** Inserts a row that skips the service, as another request would. */
    insertRow: (data: Partial<Friendship>): Friendship => ({ ...insert(data) }),
  };
}
