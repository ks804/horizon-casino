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
const setBalance = (id: string, b: number) =>
  t.query("update profiles set balance = $2 where id = $1", [id, b]);
const status = async (id: string) =>
  (await asUser<{ s: Record<string, unknown> }>(t, id, "select public.get_my_status() as s"))[0].s;

describe("_daily_amount", () => {
  const d = "2026-12-10";
  it.each([
    [null, 0, 1000, 1],
    ["2026-12-09", 1, 1100, 2],
    ["2026-12-09", 10, 2000, 11],
    ["2026-12-09", 11, 2000, 12],
    ["2026-12-08", 5, 1000, 1],
  ])("last=%s streak=%s -> (%s, %s)", async (last, streak, amount, newStreak) => {
    const [r] = await t.query<{ amount: number; streak: number }>(
      "select * from public._daily_amount($1::date, $2::int, $3::date)",
      [last, streak, d],
    );
    expect(r).toEqual({ amount, streak: newStreak });
  });

  it("same day -> already_claimed", async () => {
    await expect(
      t.query("select * from public._daily_amount($1::date, 3, $1::date)", [d]),
    ).rejects.toMatchObject({ message: "already_claimed" });
  });
});

describe("claim_daily", () => {
  it("claim daily once per day", async () => {
    const u = await player();
    const [r] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_daily() as r");
    expect(r.r).toEqual({ amount: 1000, streak: 1, balance: 11000 });
    await expect(asUser(t, u, "select public.claim_daily()")).rejects.toMatchObject({
      message: "already_claimed",
    });
    expect(await balanceOf(u)).toBe(11000);
    const led = await t.query<{ amount: string; balance_after: string }>(
      "select amount, balance_after from ledger where user_id = $1 and kind = 'daily'",
      [u],
    );
    expect(led).toEqual([{ amount: 1000, balance_after: 11000 }]);
    const [p] = await t.query<{ daily_streak: number; same: boolean }>(
      "select daily_streak, last_daily_date = public._kst_date(now()) as same from profiles where id = $1",
      [u],
    );
    expect(p).toEqual({ daily_streak: 1, same: true });
  });

  it("continues streak from yesterday", async () => {
    const u = await player();
    await t.query(
      "update profiles set last_daily_date = public._kst_date(now()) - 1, daily_streak = 1 where id = $1",
      [u],
    );
    const [r] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_daily() as r");
    expect(r.r).toEqual({ amount: 1100, streak: 2, balance: 11100 });
  });

  it("requires onboarded, non-banned, authenticated user", async () => {
    const fresh = await createUser(t);
    await expect(asUser(t, fresh, "select public.claim_daily()")).rejects.toMatchObject({
      message: "not_onboarded",
    });
    const banned = await player();
    await t.query("update profiles set is_banned = true where id = $1", [banned]);
    await expect(asUser(t, banned, "select public.claim_daily()")).rejects.toMatchObject({
      message: "banned",
    });
    await expect(asUser(t, banned, "select public.claim_rescue()")).rejects.toMatchObject({
      message: "banned",
    });
    await expect(asUser(t, fresh, "select public.claim_rescue()")).rejects.toMatchObject({
      message: "not_onboarded",
    });
  });

  it("anon cannot claim", async () => {
    await expect(asUser(t, null, "select claim_daily()")).rejects.toThrow();
    await expect(asUser(t, null, "select claim_rescue()")).rejects.toThrow();
    await expect(asUser(t, null, "select get_my_status()")).rejects.toThrow();
  });
});

describe("claim_rescue", () => {
  it("rescue only when broke, then cooldown", async () => {
    const u = await player(10000);
    await expect(asUser(t, u, "select public.claim_rescue()")).rejects.toMatchObject({
      message: "rescue_not_needed",
    });
    await setBalance(u, 50);
    const [r] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_rescue() as r");
    expect(r.r).toEqual({ amount: 500, balance: 550 });
    const led = await t.query<{ amount: string; balance_after: string }>(
      "select amount, balance_after from ledger where user_id = $1 and kind = 'rescue'",
      [u],
    );
    expect(led).toEqual([{ amount: 500, balance_after: 550 }]);

    await setBalance(u, 50);
    let err: { message?: string; detail?: string } = {};
    try {
      await asUser(t, u, "select public.claim_rescue()");
    } catch (e) {
      err = e as typeof err;
    }
    expect(err.message).toBe("rescue_cooldown");
    expect(err.detail).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(Number.isNaN(Date.parse(err.detail ?? ""))).toBe(false);
    expect(Date.parse(err.detail!)).toBeGreaterThan(Date.now());

    await t.query("update profiles set last_rescue_at = now() - interval '61 minutes' where id = $1", [u]);
    const [r2] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_rescue() as r");
    expect(r2.r).toEqual({ amount: 500, balance: 550 });
  });
});

describe("get_my_status", () => {
  it("status reflects state", async () => {
    const u = await player();
    let s = await status(u);
    expect(s).toMatchObject({
      balance: 10000,
      onboarded: true,
      daily_claimed_today: false,
      daily_streak: 0,
      next_daily_amount: 1000,
      rescue_available: false,
      rescue_available_at: null,
      min_bet: 100,
      max_bet: 5000,
      rescue_amount: 500,
    });
    await asUser(t, u, "select public.claim_daily()");
    s = await status(u);
    expect(s).toMatchObject({ daily_claimed_today: true, daily_streak: 1, next_daily_amount: 1100 });
  });

  it("rescue availability and cooldown time", async () => {
    const u = await player(50);
    expect(await status(u)).toMatchObject({ rescue_available: true, rescue_available_at: null });
    await asUser(t, u, "select public.claim_rescue()");
    await setBalance(u, 50);
    const s = await status(u);
    expect(s.rescue_available).toBe(false);
    expect(Date.parse(String(s.rescue_available_at))).toBeGreaterThan(Date.now());
  });

  it("get_my_status reports the latest ledger id as balance_version", async () => {
    const u = await player();
    const other = await player();
    const maxId = async (id: string) =>
      Number((await t.query<{ m: string }>("select coalesce(max(id), 0) as m from ledger where user_id = $1", [id]))[0].m);
    const v0 = Number((await status(u)).balance_version);
    expect(v0).toBe(await maxId(u));
    await asUser(t, u, "select public.claim_daily()");
    const v1 = Number((await status(u)).balance_version);
    expect(v1).toBeGreaterThan(v0);
    expect(v1).toBe(await maxId(u));
    await asUser(t, other, "select public.claim_daily()");
    expect(Number((await status(u)).balance_version)).toBe(v1);
  });

  it("balance_version is 0 for a user without ledger rows", async () => {
    const u = await createUser(t);
    expect((await status(u)).balance_version).toBe(0);
  });

  it("works before onboarding (R4)", async () => {
    const u = await createUser(t);
    expect(await status(u)).toMatchObject({
      onboarded: false,
      balance: 0,
      nickname: null,
      daily_claimed_today: false,
      daily_streak: 0,
      min_bet: 100,
      max_bet: 5000,
    });
  });
});

describe("streak shown on screen", () => {
  it("streak shows 0 after a missed day", async () => {
    const u = await player();
    const cases: [number, number][] = [
      [0, 5],
      [1, 5],
      [2, 0],
    ];
    for (const [daysAgo, shown] of cases) {
      await t.query(
        "update profiles set daily_streak = 5, last_daily_date = public._kst_date(now()) - $2::int where id = $1",
        [u, daysAgo],
      );
      expect((await status(u)).daily_streak).toBe(shown);
    }
    // the stored streak is untouched; claiming after a missed day restarts at 1
    const [r] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_daily() as r");
    expect(r.r.streak).toBe(1);
  });
});
