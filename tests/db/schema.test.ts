import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

describe("core schema", () => {
  it("new auth user gets a profile with zero balance", async () => {
    const id = await createUser(t);
    const [p] = await t.query<{ balance: string | number; nickname: string | null }>(
      "select balance, nickname from profiles where id = $1",
      [id],
    );
    expect(Number(p.balance)).toBe(0);
    expect(p.nickname).toBeNull();
  });

  it("user reads only own profile", async () => {
    const a = await createUser(t);
    await createUser(t);
    const rows = await asUser<{ id: string }>(t, a, "select id from profiles");
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(a);
  });

  it("user cannot update own balance", async () => {
    const a = await createUser(t);
    await expect(
      asUser(t, a, "update profiles set balance = 999999 where id = $1", [a]),
    ).rejects.toThrow(/permission denied/);
  });

  it("user cannot insert ledger rows", async () => {
    const a = await createUser(t);
    await expect(
      asUser(
        t,
        a,
        "insert into ledger (user_id, kind, amount, balance_after) values ($1, 'daily', 1000, 1000)",
        [a],
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("anon cannot read profiles", async () => {
    await expect(asUser(t, null, "select * from profiles")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("authenticated reads app_settings", async () => {
    const a = await createUser(t);
    const [s] = await asUser<{ max_bet: number; signup_bonus: number }>(
      t,
      a,
      "select max_bet, signup_bonus from app_settings",
    );
    expect(s.max_bet).toBe(5000);
    expect(s.signup_bonus).toBe(10000);
  });

  it("harness resets role after asUser", async () => {
    const a = await createUser(t);
    await asUser(t, a, "select 1");
    await expect(asUser(t, a, "update profiles set balance = 1")).rejects.toThrow();
    const [r] = await t.query<{ current_user: string }>("select current_user");
    expect(r.current_user).toBe("postgres");
  });

  it("overlapping asUser calls do not interleave", async () => {
    const a = await createUser(t);
    const b = await createUser(t);
    for (let i = 0; i < 5; i++) {
      const [ra, rb, rc, rd] = await Promise.all([
        asUser<{ uid: string }>(t, a, "select auth.uid() as uid"),
        asUser<{ uid: string }>(t, b, "select auth.uid() as uid"),
        t.query<{ current_user: string }>("select current_user"),
        asUser<{ uid: string | null }>(t, null, "select auth.uid() as uid"),
      ]);
      expect(ra[0].uid).toBe(a);
      expect(rb[0].uid).toBe(b);
      expect(rc[0].current_user).toBe("postgres");
      expect(rd[0].uid).toBeNull();
    }
  });
});
