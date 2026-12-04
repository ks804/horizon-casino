import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLINKO_MULTIPLIERS, PLINKO_ROWS } from "@/games/plinko/rules";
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
const play = (uid: string | null, amount: number) =>
  asUser<{ r: Record<string, unknown> }>(t, uid, "select public.play_plinko($1::bigint) as r", [amount]);
const payoutOf = async (bet: number, slot: number) =>
  Number((await t.query<{ p: string }>("select public._plinko_payout($1::bigint, $2) as p", [bet, slot]))[0].p);

describe("plinko payout table", () => {
  it("multipliers match the client table", async () => {
    expect(PLINKO_MULTIPLIERS).toHaveLength(PLINKO_ROWS + 1);
    for (let slot = 0; slot <= PLINKO_ROWS; slot++) {
      const [r] = await t.query<{ m: string }>("select public._plinko_multiplier($1) as m", [slot]);
      expect(Number(r.m)).toBe(PLINKO_MULTIPLIERS[slot]);
    }
  });

  it("expected return is 253/256", async () => {
    let total = 0;
    for (let path = 0; path < 256; path++) {
      let slot = 0;
      for (let b = 0; b < 8; b++) slot += (path >> b) & 1;
      total += await payoutOf(100, slot);
    }
    expect(total).toBe(25300);
  });

  it("floors fractional payouts", async () => {
    expect(await payoutOf(101, 3)).toBe(90);
    expect(await payoutOf(100, 4)).toBe(50);
  });
});

describe("play_plinko", () => {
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
    const path = r.path as number[];
    const slot = Number(r.slot);
    expect(path).toHaveLength(8);
    expect(path.every((d) => d === 0 || d === 1)).toBe(true);
    expect(slot).toBe(path.reduce((a, b) => a + b, 0));
    const payout = Number(r.payout);
    expect(payout).toBe(await payoutOf(500, slot));
    expect(Number(r.multiplier)).toBe(payout / 500);
    expect(Number(r.balance)).toBe(10000 - 500 + payout);
    expect(await balanceOf(u)).toBe(Number(r.balance));
    const [g] = await t.query<{ status: string; payout: string; detail: { path: number[]; slot: number } }>(
      "select status, payout, detail from game_rounds where id = $1",
      [r.round_id],
    );
    expect(g.status).toBe("settled");
    expect(Number(g.payout)).toBe(payout);
    expect(g.detail.path).toEqual(path);
    expect(g.detail.slot).toBe(slot);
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
