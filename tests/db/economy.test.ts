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
const begin = async (id: string, bet: number) =>
  (await t.query<{ r: string }>("select public._begin_round($1, 'roulette', $2) as r", [id, bet]))[0].r;
const settle = async (rid: string, payout: number, mult = 1) =>
  Number(
    (
      await t.query<{ r: string }>(
        "select public._settle_round($1, $2, $3, '{\"k\":1}'::jsonb) as r",
        [rid, payout, mult],
      )
    )[0].r,
  );

describe("economy primitives", () => {
  it("kst date rolls over at 15:00 UTC", async () => {
    const [a] = await t.query<{ d: string }>(
      "select public._kst_date('2026-12-04 14:59:59+00')::text as d",
    );
    const [b] = await t.query<{ d: string }>(
      "select public._kst_date('2026-12-04 15:00:00+00')::text as d",
    );
    expect(a.d).toBe("2026-12-04");
    expect(b.d).toBe("2026-12-05");
  });

  it("random int stays in range and covers it", async () => {
    const rows = await t.query<{ v: number }>(
      "select public._random_int(37) as v from generate_series(1, 5000)",
    );
    const seen = new Set(rows.map((r) => r.v));
    expect(rows.every((r) => r.v >= 0 && r.v <= 36)).toBe(true);
    expect(seen.size).toBe(37);
  });

  it("begin round deducts bet and logs it", async () => {
    const u = await player();
    const rid = await begin(u, 500);
    expect(await balanceOf(u)).toBe(9500);
    const [l] = await t.query<{ amount: string; balance_after: string }>(
      "select amount, balance_after from ledger where user_id = $1 and kind = 'bet'",
      [u],
    );
    expect(Number(l.amount)).toBe(-500);
    expect(Number(l.balance_after)).toBe(9500);
    const [r] = await t.query<{ status: string; bet: string }>(
      "select status, bet from game_rounds where id = $1",
      [rid],
    );
    expect(r.status).toBe("active");
    expect(Number(r.bet)).toBe(500);
  });

  it("begin round rejects invalid bets without touching balance", async () => {
    const u = await player();
    const poor = await player(300);
    const banned = await player();
    await t.query("update profiles set is_banned = true where id = $1", [banned]);
    const fresh = await createUser(t);
    const cases: [string, number, string][] = [
      [u, 50, "bet_below_min"],
      [u, 5100, "bet_above_max"],
      [poor, 500, "insufficient_balance"],
      [banned, 500, "banned"],
      [fresh, 500, "not_onboarded"],
    ];
    for (const [id, bet, code] of cases) {
      const before = await balanceOf(id);
      await expect(begin(id, bet)).rejects.toThrow(code);
      expect(await balanceOf(id)).toBe(before);
    }
    await expect(
      t.query("select public._begin_round(null, 'roulette', 500)"),
    ).rejects.toThrow("not_authenticated");
    const [n] = await t.query<{ n: string }>(
      "select count(*) as n from game_rounds where user_id = any($1)",
      [[u, poor, banned, fresh]],
    );
    expect(Number(n.n)).toBe(0);
  });

  it("begin round rejects non-positive bets even if min_bet is zero", async () => {
    const u = await player();
    await t.query("update app_settings set min_bet = 0");
    try {
      for (const bet of [0, -100]) {
        await expect(begin(u, bet)).rejects.toThrow("bet_below_min");
      }
      await expect(
        t.query("select public._begin_round($1, 'roulette', null)", [u]),
      ).rejects.toThrow("bet_below_min");
      expect(await balanceOf(u)).toBe(10000);
    } finally {
      await t.query("update app_settings set min_bet = 100");
    }
  });

  it("settle rejects negative or null payout and leaves the round active", async () => {
    const u = await player();
    const rid = await begin(u, 500);
    await expect(settle(rid, -1)).rejects.toThrow("invalid_payout");
    await expect(
      t.query("select public._settle_round($1, null, 1, '{}'::jsonb)", [rid]),
    ).rejects.toThrow("invalid_payout");
    const [r] = await t.query<{ status: string }>("select status from game_rounds where id = $1", [rid]);
    expect(r.status).toBe("active");
    expect(await balanceOf(u)).toBe(9500);
  });

  it("rejects second bet inside min_bet_interval", async () => {
    const u = await player();
    await t.query("update app_settings set min_bet_interval = '1 hour'");
    try {
      await begin(u, 500);
      await expect(begin(u, 500)).rejects.toThrow("too_fast");
      expect(await balanceOf(u)).toBe(9500);
    } finally {
      await t.query("update app_settings set min_bet_interval = '0'");
    }
  });

  it("settle credits payout once", async () => {
    const u = await player();
    const rid = await begin(u, 500);
    expect(await settle(rid, 1000, 2)).toBe(10500);
    expect(await balanceOf(u)).toBe(10500);
    const pay = await t.query<{ amount: string }>(
      "select amount from ledger where user_id = $1 and kind = 'payout'",
      [u],
    );
    expect(pay.map((p) => Number(p.amount))).toEqual([1000]);
    const [r] = await t.query<{ status: string; payout: string; multiplier: string; detail: { k: number }; settled_at: string | null }>(
      "select status, payout, multiplier, detail, settled_at from game_rounds where id = $1",
      [rid],
    );
    expect(r.status).toBe("settled");
    expect(Number(r.payout)).toBe(1000);
    expect(Number(r.multiplier)).toBe(2);
    expect(r.detail).toEqual({ k: 1 });
    expect(r.settled_at).not.toBeNull();
    await expect(settle(rid, 1000, 2)).rejects.toThrow("round_not_active");
    expect(await balanceOf(u)).toBe(10500);
  });

  it("zero payout writes no payout row", async () => {
    const u = await player();
    const rid = await begin(u, 500);
    expect(await settle(rid, 0, 0)).toBe(9500);
    const [n] = await t.query<{ n: string }>(
      "select count(*) as n from ledger where user_id = $1 and kind = 'payout'",
      [u],
    );
    expect(Number(n.n)).toBe(0);
  });

  it("ledger sum equals balance", async () => {
    const u = await player();
    for (const [bet, pay] of [[500, 0], [1000, 2000], [100, 150], [2500, 0]]) {
      await settle(await begin(u, bet), pay);
    }
    const [s] = await t.query<{ s: string }>(
      "select sum(amount) as s from ledger where user_id = $1",
      [u],
    );
    expect(Number(s.s)).toBe(await balanceOf(u));
  });

  it("_lock_player rejects missing, unonboarded and banned players", async () => {
    const ok = await player();
    const banned = await player();
    await t.query("update profiles set is_banned = true where id = $1", [banned]);
    const fresh = await createUser(t);
    await expect(t.query("select * from public._lock_player(null)")).rejects.toThrow("not_authenticated");
    await expect(t.query("select * from public._lock_player($1)", [fresh])).rejects.toThrow("not_onboarded");
    await expect(
      t.query("select * from public._lock_player($1)", [crypto.randomUUID()]),
    ).rejects.toThrow("not_onboarded");
    await expect(t.query("select * from public._lock_player($1)", [banned])).rejects.toThrow("banned");
    const [row] = await t.query<{ id: string }>("select * from public._lock_player($1)", [ok]);
    expect(row.id).toBe(ok);
  });

  it("authenticated cannot call internal functions", async () => {
    const a = await player();
    await expect(
      asUser(t, a, "select public._begin_round($1, 'roulette', 500)", [a]),
    ).rejects.toThrow(/permission denied/);
  });
});
