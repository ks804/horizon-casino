import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const onboard = (uid: string, nick: string, age = true, terms = true) =>
  asUser<{ r: string }>(t, uid, "select public.complete_onboarding($1, $2, $3) as r", [nick, age, terms]);

describe("complete_onboarding", () => {
  it("onboarding grants signup bonus", async () => {
    const u = await createUser(t);
    const [row] = await onboard(u, "별빛");
    expect(Number(row.r)).toBe(10000);
    const [p] = await t.query<{ balance: string; onboarded_at: string | null }>(
      "select balance, onboarded_at from profiles where id = $1",
      [u],
    );
    expect(Number(p.balance)).toBe(10000);
    expect(p.onboarded_at).not.toBeNull();
    const led = await t.query<{ kind: string; amount: string; balance_after: string }>(
      "select kind, amount, balance_after from ledger where user_id = $1",
      [u],
    );
    expect(led).toEqual([{ kind: "signup_bonus", amount: 10000, balance_after: 10000 }]);
  });

  it("bonus adds to an existing balance and the ledger matches (T4)", async () => {
    const u = await createUser(t);
    await t.query("update profiles set balance = 250 where id = $1", [u]);
    const [row] = await onboard(u, "누적");
    expect(Number(row.r)).toBe(10250);
    const [p] = await t.query<{ balance: string }>("select balance from profiles where id = $1", [u]);
    expect(Number(p.balance)).toBe(10250);
    const led = await t.query<{ kind: string; amount: string; balance_after: string }>(
      "select kind, amount, balance_after from ledger where user_id = $1",
      [u],
    );
    expect(led).toEqual([{ kind: "signup_bonus", amount: 10000, balance_after: 10250 }]);
  });

  it("allows nicknames containing gm-like words (M3)", async () => {
    const u = await createUser(t);
    await expect(onboard(u, "Sigma9")).resolves.toBeDefined();
  });

  it.each([
    [" a ", "nickname_length"],
    ["abcdefghijklm", "nickname_length"],
    ["nova🌟", "nickname_chars"],
    ["나는운영자다", "nickname_banned"],
    ["ADMIN1", "nickname_banned"],
  ])("nickname rules: %j -> %s", async (nick, code) => {
    const u = await createUser(t);
    await expect(onboard(u, nick)).rejects.toMatchObject({ message: code });
    const [p] = await t.query<{ onboarded_at: string | null }>(
      "select onboarded_at from profiles where id = $1",
      [u],
    );
    expect(p.onboarded_at).toBeNull();
  });

  it("nickname uniqueness ignores case", async () => {
    const a = await createUser(t);
    const b = await createUser(t);
    await onboard(a, "Nova");
    await expect(onboard(b, "nova")).rejects.toMatchObject({ message: "nickname_taken" });
  });

  it("trims surrounding spaces", async () => {
    const u = await createUser(t);
    await onboard(u, "  별먼지  ");
    const [p] = await t.query<{ nickname: string }>("select nickname from profiles where id = $1", [u]);
    expect(p.nickname).toBe("별먼지");
  });

  it("consent required", async () => {
    const u = await createUser(t);
    await expect(onboard(u, "동의안함", true, false)).rejects.toMatchObject({
      message: "consent_required",
    });
    await expect(onboard(u, "동의안함", false, true)).rejects.toMatchObject({
      message: "consent_required",
    });
  });

  it("cannot onboard twice", async () => {
    const u = await createUser(t);
    await onboard(u, "한번만");
    await expect(onboard(u, "두번째")).rejects.toMatchObject({ message: "already_onboarded" });
    const led = await t.query("select 1 from ledger where user_id = $1", [u]);
    expect(led).toHaveLength(1);
  });

  it("requires authentication", async () => {
    await expect(
      asUser(t, null, "select public.complete_onboarding('익명', true, true)"),
    ).rejects.toThrow();
  });

  it("rejoin with deleted identity gets no bonus", async () => {
    const u = await createUser(t, { provider: "google", providerId: "rejoin-123" });
    await t.query("insert into public.deleted_identities (identity_hash) values ((select h from public._identity_hashes($1) h limit 1))", [u]);
    const [row] = await onboard(u, "재가입");
    expect(Number(row.r)).toBe(0);
    const [p] = await t.query<{ balance: string; onboarded_at: string | null }>(
      "select balance, onboarded_at from profiles where id = $1",
      [u],
    );
    expect(Number(p.balance)).toBe(0);
    expect(p.onboarded_at).not.toBeNull();
    const led = await t.query("select 1 from ledger where user_id = $1 and kind = 'signup_bonus'", [u]);
    expect(led).toHaveLength(0);
  });

  it("identity hash is sha256 of provider:provider_id", async () => {
    const u = await createUser(t, { provider: "kakao", providerId: "k-1" });
    const [r] = await t.query<{ h: string; e: string }>(
      "select (select h from public._identity_hashes($1) h limit 1) as h, encode(extensions.digest('kakao:k-1', 'sha256'), 'hex') as e",
      [u],
    );
    expect(r.h).toBe(r.e);
  });
});
