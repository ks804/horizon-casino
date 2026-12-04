import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  SLOT_STRIP,
  SLOT_THREE_OF_A_KIND,
  SLOT_TWO_STARS,
  type SlotSymbol,
} from "@/games/slots/rules";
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
  await onboardDirect(t, id, `s${id.slice(0, 8)}`, balance);
  return id;
}
const balanceOf = async (id: string) =>
  Number((await t.query<{ balance: string }>("select balance from profiles where id = $1", [id]))[0].balance);
const roundCount = async (id: string) =>
  Number((await t.query<{ n: string }>("select count(*) as n from game_rounds where user_id = $1", [id]))[0].n);
const play = (uid: string | null, amount: number) =>
  asUser<{ r: Record<string, unknown> }>(t, uid, "select public.play_slots($1::bigint) as r", [amount]);
const payoutOf = async (bet: number, reels: string[]) =>
  Number(
    (await t.query<{ p: string }>("select public._slots_payout($1::bigint, $2::text[]) as p", [bet, reels]))[0].p,
  );

describe("slots paytable", () => {
  it("strip has the planned order", () => {
    expect([...SLOT_STRIP]).toEqual([
      "star", "planet", "star", "moon", "star", "comet", "planet", "star", "moon", "galaxy", "star", "planet", "comet", "star", "moon", "planet", "blackhole", "star", "comet", "moon", "planet",
    ]);
  });

  it("strip matches the client", async () => {
    const [r] = await t.query<{ s: string[] }>("select public._slots_strip() as s");
    expect(r.s).toEqual([...SLOT_STRIP]);
    const counts: Record<string, number> = {};
    for (const s of SLOT_STRIP) counts[s] = (counts[s] ?? 0) + 1;
    expect(counts).toEqual({ star: 7, planet: 5, moon: 4, comet: 3, galaxy: 1, blackhole: 1 });
  });

  it.each([
    [["star", "star", "star"], 100, 400],
    [["star", "star", "planet"], 100, 150],
    [["planet", "star", "star"], 100, 150],
    [["star", "star", "comet"], 101, 151],
    [["star", "planet", "moon"], 100, 0],
    [["planet", "planet", "moon"], 100, 0],
    [["planet", "planet", "planet"], 100, 1100],
    [["moon", "moon", "moon"], 100, 2000],
    [["comet", "comet", "comet"], 100, 4000],
    [["galaxy", "galaxy", "galaxy"], 100, 20000],
    [["blackhole", "blackhole", "blackhole"], 5000, 2500000],
  ])("pays %j at bet %i -> %i", async (reels, bet, expected) => {
    expect(await payoutOf(bet, reels)).toBe(expected);
  });

  // The paytable on screen is drawn from these constants, so they must match SQL.
  it.each(Object.entries(SLOT_THREE_OF_A_KIND) as [SlotSymbol, number][])(
    "three %s pay the on-screen %d×",
    async (symbol, multiplier) => {
      expect(await payoutOf(100, [symbol, symbol, symbol])).toBe(100 * multiplier);
    },
  );

  it("two stars pay the on-screen multiplier", async () => {
    expect(await payoutOf(100, ["star", "star", "planet"])).toBe(100 * SLOT_TWO_STARS);
  });

  it("expected return and hit rate", async () => {
    const [r] = await t.query<{ total: string; hits: string }>(
      `select sum(public._slots_payout(100, array[a.s, b.s, c.s])) as total,
              count(*) filter (where public._slots_payout(100, array[a.s, b.s, c.s]) > 0) as hits
         from unnest(public._slots_strip()) as a(s)
         cross join unnest(public._slots_strip()) as b(s)
         cross join unnest(public._slots_strip()) as c(s)`,
    );
    expect(Number(r.total)).toBe(889400);
    expect(Number(r.hits)).toBe(2619);
  });
});

describe("play_slots", () => {
  it.each([
    [0, "bet_below_min"],
    [-100, "bet_below_min"],
    [99, "bet_below_min"],
    [5001, "bet_above_max"],
  ])("rejects amount %i before charging", async (amount, message) => {
    const u = await player();
    await expect(play(u, amount)).rejects.toMatchObject({ message });
    expect(await balanceOf(u)).toBe(10000);
    expect(await roundCount(u)).toBe(0);
  });

  it("settles consistently", async () => {
    const u = await player();
    const [{ r }] = await play(u, 500);
    const stops = r.stops as number[];
    const reels = r.reels as string[];
    expect(stops).toHaveLength(3);
    expect(reels).toHaveLength(3);
    stops.forEach((s, i) => {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(20);
      expect(reels[i]).toBe(SLOT_STRIP[s]);
    });
    const payout = Number(r.payout);
    expect(payout).toBe(await payoutOf(500, reels));
    expect(Number(r.multiplier)).toBe(payout / 500);
    expect(Number(r.balance)).toBe(10000 - 500 + payout);
    expect(await balanceOf(u)).toBe(Number(r.balance));
    const [g] = await t.query<{ status: string; payout: string; detail: { stops: number[]; reels: string[] } }>(
      "select status, payout, detail from game_rounds where id = $1",
      [r.round_id],
    );
    expect(g.status).toBe("settled");
    expect(Number(g.payout)).toBe(payout);
    expect(g.detail).toEqual({ stops, reels });
    const [s] = await t.query<{ s: string }>("select sum(amount) as s from ledger where user_id = $1", [u]);
    expect(Number(s.s)).toBe(await balanceOf(u));
  });

  it("anon cannot play", async () => {
    const before = Number((await t.query<{ n: string }>("select count(*) as n from game_rounds"))[0].n);
    await expect(play(null, 100)).rejects.toThrow(/permission denied/);
    const after = Number((await t.query<{ n: string }>("select count(*) as n from game_rounds"))[0].n);
    expect(after).toBe(before);
  });
});
