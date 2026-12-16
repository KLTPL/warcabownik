import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateGameInviteDto, timeControlOf } from "./game-invite-requests.dto";

const errorsOf = async (body: object) => {
  const errors = await validate(plainToInstance(CreateGameInviteDto, body));
  return errors.flatMap((e) => Object.values(e.constraints ?? {}));
};

describe("CreateGameInviteDto clock", () => {
  it("accepts no clock, or both fields in bounds", async () => {
    await expect(errorsOf({})).resolves.toEqual([]);
    await expect(
      errorsOf({ clockInitialMs: 180_000, clockIncrementMs: 2_000 }),
    ).resolves.toEqual([]);
  });

  it.each([
    ["only the time", { clockInitialMs: 180_000 }],
    ["only the increment", { clockIncrementMs: 2_000 }],
    ["too little time", { clockInitialMs: 59_999, clockIncrementMs: 0 }],
    ["too much time", { clockInitialMs: 3_600_001, clockIncrementMs: 0 }],
    ["a negative increment", { clockInitialMs: 60_000, clockIncrementMs: -1 }],
    ["a fraction", { clockInitialMs: 60_000.5, clockIncrementMs: 0 }],
  ])("refuses %s", async (_, body) => {
    const errors = await errorsOf(body);

    expect(errors.length).toBeGreaterThan(0);
    expect(new Set(errors)).toEqual(new Set(["InvalidTimeControl"]));
  });

  it("maps the fields to a time control", () => {
    expect(
      timeControlOf({ clockInitialMs: 60_000, clockIncrementMs: 0 }),
    ).toEqual({ initialMs: 60_000, incrementMs: 0 });
    expect(timeControlOf({})).toBeNull();
  });
});
