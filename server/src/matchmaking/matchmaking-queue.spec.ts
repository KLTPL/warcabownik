import { MatchmakingQueue } from "./matchmaking-queue";

let queue: MatchmakingQueue;

beforeEach(() => {
  queue = new MatchmakingQueue();
});

describe("MatchmakingQueue", () => {
  it("lists players longest waiting first", () => {
    queue.add("alice", "s1");
    queue.add("bob", "s2");
    queue.add("carol", "s3");

    expect(queue.waiting()).toEqual(["alice", "bob", "carol"]);
  });

  it("keeps a player's place when another tab joins", () => {
    expect(queue.add("alice", "s1")).toBe(true);
    queue.add("bob", "s2");
    expect(queue.add("alice", "s3")).toBe(false);

    expect(queue.waiting()).toEqual(["alice", "bob"]);
  });

  it("keeps a player queued until their last tab leaves", () => {
    queue.add("alice", "s1");
    queue.add("alice", "s2");

    queue.removeSocket("s1");
    expect(queue.has("alice")).toBe(true);
    queue.removeSocket("s2");
    expect(queue.has("alice")).toBe(false);
  });

  it("removes a player from every tab at once", () => {
    queue.add("alice", "s1");
    queue.add("alice", "s2");

    queue.remove("alice");

    expect(queue.waiting()).toEqual([]);
    // A tab leaving afterwards is a no-op, not a re-add.
    queue.removeSocket("s1");
    expect(queue.has("alice")).toBe(false);
  });

  it("ignores a socket it never saw", () => {
    queue.add("alice", "s1");

    queue.removeSocket("unknown");

    expect(queue.waiting()).toEqual(["alice"]);
  });
});
