import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { GameInvite } from "generated/prisma/client";
import {
  FriendshipStatus,
  GameInviteStatus,
  InviteSide,
} from "generated/prisma/enums";
import { PrismaService } from "src/prisma/prisma.service";
import { isRecordNotFound } from "src/prisma/prisma-errors";
import { FriendsGateway } from "src/friends/friends.gateway";
import {
  PublicUserDto,
  RelationStatus,
} from "src/friends/dto/friends-responses.dto";
import {
  pairKey,
  PUBLIC_USER_SELECT,
  relationOf,
} from "src/friends/friendship.utils";
import { PvpGameService } from "src/game/pvp-game.service";
import { GAME_INVITE_TTL_MS } from "src/game/game.constants";
import type { TimeControl } from "@warcabownik/shared";
import {
  GameInviteDto,
  GameInviteListDto,
  InviteStatus,
} from "./dto/game-invite-responses.dto";

const WITH_PLAYERS = {
  sender: { select: PUBLIC_USER_SELECT },
  recipient: { select: PUBLIC_USER_SELECT },
} as const;

type InviteWithPlayers = GameInvite & {
  sender: PublicUserDto;
  recipient: PublicUserDto | null;
};

const notFound = () => new NotFoundException("GameInviteNotFound");

/**
 * Invites to PvP games: to a friend, delivered live, or as a link anyone
 * signed in can open. Accepting creates the game.
 */
@Injectable()
export class GameInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pvpGames: PvpGameService,
    private readonly notify: FriendsGateway,
  ) {}

  /**
   * Invites a friend, replacing an invite to them still pending; with no
   * friend, creates a link invite. A null clock makes the game untimed.
   */
  async create(
    me: string,
    friendId: string | undefined,
    side: InviteSide,
    timeControl: TimeControl | null,
  ): Promise<GameInviteDto> {
    if (friendId !== undefined) {
      await this.assertFriends(me, friendId);
      await this.cancelPendingTo(me, friendId);
    }
    const invite = await this.prisma.gameInvite.create({
      data: {
        senderId: me,
        recipientId: friendId ?? null,
        senderSide: side,
        clockInitialMs: timeControl?.initialMs ?? null,
        clockIncrementMs: timeControl?.incrementMs ?? null,
        expiresAt: new Date(Date.now() + GAME_INVITE_TTL_MS),
      },
      include: WITH_PLAYERS,
    });
    if (invite.recipientId) {
      this.notify.gameInviteReceived(invite.recipientId, {
        inviteId: invite.id,
        from: invite.sender,
        expiresAt: invite.expiresAt.toISOString(),
      });
    }
    return toDto(invite);
  }

  /** Invites to `me` that can still be accepted, newest first. */
  async listIncoming(me: string): Promise<GameInviteListDto> {
    const [rows, blocks] = await Promise.all([
      this.prisma.gameInvite.findMany({
        where: {
          recipientId: me,
          status: GameInviteStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        include: WITH_PLAYERS,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.friendship.findMany({
        where: {
          status: FriendshipStatus.BLOCKED,
          OR: [{ requesterId: me }, { addresseeId: me }],
        },
      }),
    ]);
    const blocked = new Set(blocks.map((row) => row.pairKey));
    return {
      invites: rows
        .filter((row) => !blocked.has(pairKey(me, row.senderId)))
        .map(toDto),
    };
  }

  async get(me: string, id: string): Promise<GameInviteDto> {
    return toDto(await this.findVisible(me, id));
  }

  /** Starts the game. Of two people accepting a link at once, one wins. */
  async accept(me: string, id: string): Promise<GameInviteDto> {
    const invite = await this.findVisible(me, id);
    if (invite.senderId === me) {
      throw new BadRequestException("CannotAcceptOwnInvite");
    }
    assertPending(invite);

    let accepted: InviteWithPlayers;
    try {
      accepted = await this.prisma.gameInvite.update({
        where: {
          id,
          status: GameInviteStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        data: {
          status: GameInviteStatus.ACCEPTED,
          game: {
            create: this.pvpGames.pvpGameData(
              invite.senderId,
              me,
              invite.senderSide,
              timeControlOfInvite(invite),
            ),
          },
        },
        include: WITH_PLAYERS,
      });
    } catch (error) {
      // Accepted, declined, cancelled or expired since it was read.
      if (isRecordNotFound(error)) {
        throw new ConflictException("GameInviteNotPending");
      }
      throw error;
    }
    this.notifyUpdated(accepted, await this.publicUser(me));
    return toDto(accepted);
  }

  /** Only the invited friend declines; a link visitor just doesn't accept. */
  async decline(me: string, id: string): Promise<void> {
    const invite = await this.findVisible(me, id);
    if (invite.recipientId !== me) throw notFound();
    await this.close(invite, GameInviteStatus.DECLINED, invite.recipient!);
  }

  async cancel(me: string, id: string): Promise<void> {
    const invite = await this.findVisible(me, id);
    if (invite.senderId !== me) throw notFound();
    await this.close(invite, GameInviteStatus.CANCELLED, invite.sender);
  }

  /**
   * The invite, if `me` may see it: as its sender or invited friend, or for
   * a link, as anyone with no block between them and the sender. Anything
   * else looks as if it didn't exist.
   */
  private async findVisible(
    me: string,
    id: string,
  ): Promise<InviteWithPlayers> {
    const invite = await this.prisma.gameInvite.findUnique({
      where: { id },
      include: WITH_PLAYERS,
    });
    if (!invite) throw notFound();
    if (invite.senderId === me) return invite;
    const isLink = invite.recipientId === null;
    if (!isLink && invite.recipientId !== me) throw notFound();
    if (await this.isBlockedPair(me, invite.senderId)) throw notFound();
    return invite;
  }

  private async assertFriends(me: string, friendId: string): Promise<void> {
    const row = await this.prisma.friendship.findUnique({
      where: { pairKey: pairKey(me, friendId) },
    });
    switch (relationOf(row, me)) {
      case RelationStatus.FRIENDS:
        return;
      case "BLOCKED_BY_THEM":
        throw new NotFoundException("UserNotFound");
      case RelationStatus.BLOCKED:
        throw new ConflictException("UserBlocked");
      default:
        throw new ForbiddenException("NotFriends");
    }
  }

  private async cancelPendingTo(me: string, friendId: string): Promise<void> {
    const pending = {
      senderId: me,
      recipientId: friendId,
      status: GameInviteStatus.PENDING,
    };
    const stale = await this.prisma.gameInvite.findMany({
      where: pending,
      include: WITH_PLAYERS,
    });
    if (stale.length === 0) return;
    await this.prisma.gameInvite.updateMany({
      where: pending,
      data: { status: GameInviteStatus.CANCELLED },
    });
    for (const invite of stale) {
      this.notifyUpdated(
        { ...invite, status: GameInviteStatus.CANCELLED },
        invite.sender,
      );
    }
  }

  /** Conditional, so an invite accepted meanwhile stays accepted. */
  private async close(
    invite: InviteWithPlayers,
    status: GameInviteStatus,
    by: PublicUserDto,
  ): Promise<void> {
    const { count } = await this.prisma.gameInvite.updateMany({
      where: { id: invite.id, status: GameInviteStatus.PENDING },
      data: { status },
    });
    if (count === 0) throw new ConflictException("GameInviteNotPending");
    this.notifyUpdated({ ...invite, status }, by);
  }

  /** Tells the sender and the other party; for a link, whoever acted. */
  private notifyUpdated(invite: InviteWithPlayers, by: PublicUserDto): void {
    const payload = {
      inviteId: invite.id,
      status: effectiveStatus(invite),
      gameId: invite.gameId,
      by,
    };
    const parties = new Set([invite.senderId, invite.recipientId ?? by.id]);
    for (const userId of parties) {
      this.notify.gameInviteUpdated(userId, payload);
    }
  }

  private async isBlockedPair(a: string, b: string): Promise<boolean> {
    const row = await this.prisma.friendship.findUnique({
      where: { pairKey: pairKey(a, b) },
    });
    return row?.status === FriendshipStatus.BLOCKED;
  }

  private publicUser(id: string): Promise<PublicUserDto> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
  }
}

function effectiveStatus(invite: GameInvite): InviteStatus {
  const expired =
    invite.status === GameInviteStatus.PENDING &&
    invite.expiresAt.getTime() <= Date.now();
  return expired ? InviteStatus.EXPIRED : InviteStatus[invite.status];
}

function assertPending(invite: GameInvite): void {
  const status = effectiveStatus(invite);
  if (status === InviteStatus.EXPIRED) {
    throw new GoneException("GameInviteExpired");
  }
  if (status !== InviteStatus.PENDING) {
    throw new ConflictException("GameInviteNotPending");
  }
}

function timeControlOfInvite(invite: GameInvite): TimeControl | null {
  const { clockInitialMs, clockIncrementMs } = invite;
  if (clockInitialMs === null || clockIncrementMs === null) return null;
  return { initialMs: clockInitialMs, incrementMs: clockIncrementMs };
}

function toDto(invite: InviteWithPlayers): GameInviteDto {
  return {
    id: invite.id,
    sender: invite.sender,
    recipient: invite.recipient,
    senderSide: invite.senderSide,
    timeControl: timeControlOfInvite(invite),
    status: effectiveStatus(invite),
    gameId: invite.gameId,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
  };
}
