import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, onboardDirect, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

async function player(balance = 10000): Promise<string> {
  const id = await createUser(t);
  await onboardDirect(t, id, `p${id.slice(0, 8)}`, balance);
  return id;
}
const balanceOf = async (id: string) =>
  Number((await t.query<{ balance: string }>("select balance from profiles where id = $1", [id]))[0].balance);
const roundCount = async (id: string) =>
  Number((await t.query<{ n: string }>("select count(*) as n from game_rounds where user_id = $1", [id]))[0].n);
const play = (uid: string | null, bets: unknown) =>
  asUser<{ r: Record<string, unknown> }>(t, uid, "select public.play_roulette($1::jsonb) as r", [
    JSON.stringify(bets),
  ]);

describe("roulette payout table", () => {
  const rows: [string, unknown[], number, number][] = [
    ["red 100 on 1", [{ type: "red", amount: 100 }], 1, 200],
    ["red 100 on 2", [{ type: "red", amount: 100 }], 2, 0],
    ["red 100 on 0", [{ type: "red", amount: 100 }], 0, 0],
    ["black 100 on 2", [{ type: "black", amount: 100 }], 2, 200],
    ["number 17 on 17", [{ type: "number", number: 17, amount: 100 }], 17, 3600],
    ["even 100 on 0", [{ type: "even", amount: 100 }], 0, 0],
    ["odd 100 on 3", [{ type: "odd", amount: 100 }], 3, 200],
    ["low 100 on 18", [{ type: "low", amount: 100 }], 18, 200],
    ["low 100 on 19", [{ type: "low", amount: 100 }], 19, 0],
    ["high 100 on 19", [{ type: "high", amount: 100 }], 19, 200],
    ["number 0 on 0", [{ type: "number", number: 0, amount: 100 }], 0, 3600],
    [
      "red + number 32 on 32",
      [
        { type: "red", amount: 100 },
        { type: "number", number: 32, amount: 100 },
      ],
      32,
      3800,
    ],
  ];
  it.each(rows)("%s", async (_n, bets, result, expected) => {
    const [r] = await t.query<{ p: string }>("select public._roulette_payout($1::jsonb, $2) as p", [
      JSON.stringify(bets),
      result,
    ]);
    expect(Number(r.p)).toBe(expected);
  });
});

describe("roulette validation", () => {
  const ok = { type: "red", amount: 100 };
  const bad: [string, unknown][] = [
    ["empty array", []],
    ["21 bets", Array.from({ length: 21 }, () => ok)],
    ["not an array", { type: "red", amount: 100 }],
    ["unknown type", [{ type: "blue", amount: 100 }]],
    ["number out of range", [{ type: "number", number: 37, amount: 100 }]],
    ["number missing", [{ type: "number", amount: 100 }]],
    ["number fractional", [{ type: "number", number: 17.5, amount: 100 }]],
    ["negative amount", [{ type: "red", amount: -100 }]],
    ["zero amount", [{ type: "red", amount: 0 }]],
    ["fractional amount", [{ type: "red", amount: 100.5 }]],
    ["string amount", [{ type: "red", amount: "100" }]],
    ["huge amount", [{ type: "red", amount: 1e30 }]],
    ["non-object element", [42]],
    ["null element", [null]],
  ];
  it.each(bad)("rejects %s before charging", async (_n, bets) => {
    const u = await player();
    await expect(play(u, bets)).rejects.toMatchObject({ message: "invalid_bets" });
    expect(await balanceOf(u)).toBe(10000);
    expect(await roundCount(u)).toBe(0);
  });

  it("accepts exactly 20 bets and ignores extra keys", async () => {
    const u = await player();
    const bets = Array.from({ length: 20 }, () => ({ ...ok, note: "x" }));
    const [{ r }] = await play(u, bets);
    expect(Number(r.balance)).toBe(10000 - 2000 + Number(r.payout));
  });

  it("rejects total over max", async () => {
    const u = await player();
    await expect(
      play(u, [
        { type: "red", amount: 3000 },
        { type: "black", amount: 3000 },
      ]),
    ).rejects.toMatchObject({ message: "bet_above_max" });
    expect(await balanceOf(u)).toBe(10000);
    expect(await roundCount(u)).toBe(0);
  });
});

describe("play_roulette", () => {
  it("settles consistently", async () => {
    const u = await player();
    const [{ r }] = await play(u, [{ type: "red", amount: 500 }]);
    const result = Number(r.result);
    const payout = Number(r.payout);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(36);
    const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    expect(r.color).toBe(result === 0 ? "green" : red.includes(result) ? "red" : "black");
    expect(payout).toBe(red.includes(result) ? 1000 : 0);
    expect(Number(r.multiplier)).toBe(payout / 500);
    expect(Number(r.balance)).toBe(10000 - 500 + payout);
    expect(await balanceOf(u)).toBe(Number(r.balance));
    const [g] = await t.query<{ status: string; payout: string; detail: { result: number; bets: unknown } }>(
      "select status, payout, detail from game_rounds where id = $1",
      [r.round_id],
    );
    expect(g.status).toBe("settled");
    expect(Number(g.payout)).toBe(payout);
    expect(g.detail.result).toBe(result);
    expect(g.detail.bets).toEqual([{ type: "red", amount: 500 }]);
    const [s] = await t.query<{ s: string }>("select sum(amount) as s from ledger where user_id = $1", [u]);
    expect(Number(s.s)).toBe(await balanceOf(u));
  });

  it("covers every outcome across many spins", async () => {
    const u = await player(1_000_000);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const [{ r }] = await play(u, [{ type: "number", number: 7, amount: 100 }]);
      seen.add(String(r.color));
      expect(Number(r.payout)).toBe(Number(r.result) === 7 ? 3600 : 0);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("raises not_authenticated for an authenticated role with no subject", async () => {
    await expect(play("", [{ type: "red", amount: 100 }])).rejects.toMatchObject({
      message: "not_authenticated",
    });
  });

  it("denies anon with a permission error", async () => {
    await expect(play(null, [{ type: "red", amount: 100 }])).rejects.toMatchObject({
      message: expect.stringMatching(/permission denied/),
    });
  });

  it("authenticated cannot call the internal helpers", async () => {
    const u = await player();
    for (const sql of [
      "select public._validate_roulette_bets('[]'::jsonb)",
      "select public._roulette_payout('[]'::jsonb, 1)",
    ]) {
      await expect(asUser(t, u, sql)).rejects.toThrow(/permission denied/);
    }
  });
});

describe("roulette stored detail (I3)", () => {
  it("stores only normalized bet fields", async () => {
    const u = await player();
    await play(u, [
      { type: "red", amount: 100, junk: "x".repeat(1000) },
      { type: "odd", amount: 100, number: 5 },
      { type: "number", number: 7, amount: 100, extra: { a: 1 } },
    ]);
    const [row] = await t.query<{ bets: Record<string, unknown>[] }>(
      "select detail->'bets' as bets from game_rounds where user_id = $1",
      [u],
    );
    expect(row.bets).toEqual([
      { type: "red", amount: 100 },
      { type: "odd", amount: 100 },
      { type: "number", amount: 100, number: 7 },
    ]);
  });
});
