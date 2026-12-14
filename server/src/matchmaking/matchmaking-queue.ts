import { Injectable } from "@nestjs/common";

/**
 * Players searching for a random opponent, longest waiting first. A player
 * stays queued while any of their tabs searches. In memory only: a restart
 * empties it, and searching clients re-join when they reconnect.
 */
@Injectable()
export class MatchmakingQueue {
  // Map keeps insertion order, which is the FIFO order.
  private readonly socketsByUser = new Map<string, Set<string>>();
  private readonly userBySocket = new Map<string, string>();

  /** Records a searching socket. Returns whether the user just joined. */
  add(userId: string, socketId: string): boolean {
    this.userBySocket.set(socketId, userId);
    const sockets = this.socketsByUser.get(userId);
    if (sockets) {
      sockets.add(socketId);
      return false;
    }
    this.socketsByUser.set(userId, new Set([socketId]));
    return true;
  }

  /** Forgets a socket; its user leaves the queue with their last one. */
  removeSocket(socketId: string): void {
    const userId = this.userBySocket.get(socketId);
    if (userId === undefined) return;
    this.userBySocket.delete(socketId);
    const sockets = this.socketsByUser.get(userId);
    sockets?.delete(socketId);
    if (!sockets?.size) this.socketsByUser.delete(userId);
  }

  /** Takes the user out of the queue, from every tab. */
  remove(userId: string): void {
    for (const socketId of this.socketsByUser.get(userId) ?? []) {
      this.userBySocket.delete(socketId);
    }
    this.socketsByUser.delete(userId);
  }

  has(userId: string): boolean {
    return this.socketsByUser.has(userId);
  }

  /** Queued users, longest waiting first. */
  waiting(): string[] {
    return [...this.socketsByUser.keys()];
  }
}
