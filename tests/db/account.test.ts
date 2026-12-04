import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, onboardDirect, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const count = async (sql: string, params: unknown[]) =>
  Number((await t.query<{ n: string }>(`select count(*) as n from ${sql}`, params))[0].n);
const onboard = (uid: string, nick: string) =>
  asUser<{ r: string }>(t, uid, "select public.complete_onboarding($1, true, true) as r", [nick]);
const remove = (uid: string) => asUser(t, uid, "select public.delete_my_account()");
const slotRound = (uid: string) =>
  t.query(
    `insert into public.game_rounds (user_id, game, bet, payout, multiplier, status, settled_at)
     values ($1, 'slots', 100, 0, 0, 'settled', now())`,
    [uid],
  );

async function player(nick: string, opts: { provider?: string; providerId?: string } = {}) {
  const id = await createUser(t, opts);
  await onboardDirect(t, id, nick, 10000);
  return id;
}

describe("delete_my_account", () => {
  it("deleting removes the account and its records", async () => {
    const u = await player("떠날사람");
    await slotRound(u);
    await asUser(t, u, "select public.mines_start($1::bigint)", [100]);
    const [{ id: roundId }] = await t.query<{ id: string }>(
      "select id from public.game_rounds where user_id = $1 and game = 'mines'",
      [u],
    );
    expect(await count("public.mines_boards where round_id = $1", [roundId])).toBe(1);

    await remove(u);

    expect(await count("auth.users where id = $1", [u])).toBe(0);
    expect(await count("public.profiles where id = $1", [u])).toBe(0);
    expect(await count("public.ledger where user_id = $1", [u])).toBe(0);
    expect(await count("public.game_rounds where user_id = $1", [u])).toBe(0);
    expect(await count("public.mines_boards where round_id = $1", [roundId])).toBe(0);
  });

  it("only the caller is deleted", async () => {
    const gone = await player("지워짐");
    const kept = await player("남음");
    await slotRound(gone);
    await slotRound(kept);
    await remove(gone);
    expect(await count("public.profiles where id = $1", [kept])).toBe(1);
    expect(await count("public.ledger where user_id = $1", [kept])).toBe(1);
    expect(await count("public.game_rounds where user_id = $1", [kept])).toBe(1);
  });

  it("rejoining with the same Google account gets no signup bonus", async () => {
    const first = await createUser(t, { provider: "google", providerId: "g-1" });
    const [b] = await onboard(first, "첫가입");
    expect(Number(b.r)).toBe(10000);
    await remove(first);

    const again = await createUser(t, { provider: "google", providerId: "g-1" });
    const [r] = await onboard(again, "재가입자");
    expect(Number(r.r)).toBe(0);
    const [p] = await t.query<{ balance: string }>("select balance from profiles where id = $1", [again]);
    expect(Number(p.balance)).toBe(0);
    expect(await count("public.ledger where user_id = $1 and kind = 'signup_bonus'", [again])).toBe(0);

    const [rescue] = await asUser<{ r: { amount: number; balance: number } }>(
      t,
      again,
      "select public.claim_rescue() as r",
    );
    const [s] = await t.query<{ rescue_amount: number }>("select rescue_amount from public.app_settings where id = 1");
    expect(rescue.r.balance).toBe(Number(s.rescue_amount));
  });

  it("every linked identity is remembered", async () => {
    const first = await createUser(t, { provider: "google", providerId: "g-multi" });
    await t.query("insert into auth.identities (user_id, provider, provider_id) values ($1, 'kakao', 'k-9')", [first]);
    await onboardDirect(t, first, "여러계정", 100);
    await remove(first);

    const other = await createUser(t, { provider: "kakao", providerId: "k-9" });
    const [r] = await onboard(other, "카카오로");
    expect(Number(r.r)).toBe(0);
    expect(await count("public.ledger where user_id = $1 and kind = 'signup_bonus'", [other])).toBe(0);
  });

  it("a banned player who deletes and rejoins starts banned", async () => {
    const banned = await player("정지됨", { provider: "google", providerId: "g-ban" });
    await t.query("update public.profiles set is_banned = true where id = $1", [banned]);
    await remove(banned);
    const again = await createUser(t, { provider: "google", providerId: "g-ban" });
    await onboard(again, "정지재가입");
    const [p] = await t.query<{ is_banned: boolean }>("select is_banned from profiles where id = $1", [again]);
    expect(p.is_banned).toBe(true);

    const clean = await player("멀쩡함", { provider: "google", providerId: "g-clean" });
    await remove(clean);
    const back = await createUser(t, { provider: "google", providerId: "g-clean" });
    await onboard(back, "멀쩡재가입");
    const [q] = await t.query<{ is_banned: boolean }>("select is_banned from profiles where id = $1", [back]);
    expect(q.is_banned).toBe(false);
  });

  it("an unban is remembered across delete and rejoin", async () => {
    const first = await player("정지후탈퇴", { provider: "google", providerId: "g-unban" });
    await t.query("update public.profiles set is_banned = true where id = $1", [first]);
    await remove(first);
    const second = await createUser(t, { provider: "google", providerId: "g-unban" });
    await onboard(second, "정지재가입2");
    const banned = (id: string) =>
      t.query<{ is_banned: boolean }>("select is_banned from profiles where id = $1", [id]).then((r) => r[0].is_banned);
    expect(await banned(second)).toBe(true);

    await t.query("update public.profiles set is_banned = false where id = $1", [second]);
    await remove(second);
    const third = await createUser(t, { provider: "google", providerId: "g-unban" });
    await onboard(third, "정지해제됨");
    expect(await banned(third)).toBe(false);
  });

  it("a ban follows any of the identities", async () => {
    const first = await createUser(t, { provider: "google", providerId: "g-two" });
    await t.query("insert into auth.identities (user_id, provider, provider_id) values ($1, 'kakao', 'k-two')", [first]);
    await onboardDirect(t, first, "두계정정지", 100);
    await t.query("update public.profiles set is_banned = true where id = $1", [first]);
    await remove(first);

    const other = await createUser(t, { provider: "kakao", providerId: "k-two" });
    await onboard(other, "카카오정지");
    const [p] = await t.query<{ is_banned: boolean }>("select is_banned from profiles where id = $1", [other]);
    expect(p.is_banned).toBe(true);
  });

  it("a never-onboarded user leaves nothing behind", async () => {
    const ghost = await createUser(t, { provider: "google", providerId: "g-ghost" });
    await remove(ghost);
    expect(await count("auth.users where id = $1", [ghost])).toBe(0);
    const [{ n }] = await t.query<{ n: string }>("select count(*) as n from public.deleted_identities");
    const again = await createUser(t, { provider: "google", providerId: "g-ghost" });
    const [r] = await onboard(again, "유령재가입");
    expect(Number(r.r)).toBe(10000);
    expect(Number(n)).toBe(
      Number((await t.query<{ n: string }>("select count(*) as n from public.deleted_identities"))[0].n),
    );
  });

  it("deleted players appear without a name in last week", async () => {
    const a = await player("남는이");
    const b = await player("탈퇴이");
    for (const [u, payout] of [[a, 500], [b, 300]] as const) {
      await t.query(
        `insert into public.game_rounds (user_id, game, bet, payout, multiplier, status, created_at, settled_at)
         values ($1, 'slots', 100::bigint, $2::bigint, 1, 'settled', now() - interval '7 days', now() - interval '7 days')`,
        [u, payout],
      );
    }
    type Rank = { r: { last_week: { top: { rank: number; nickname: string | null; net: number }[] } } };
    const before = (await asUser<Rank>(t, a, "select public.get_weekly_ranking() as r"))[0].r.last_week.top;
    const mine = before.filter((x) => x.nickname === "남는이" || x.nickname === "탈퇴이");
    expect(mine).toHaveLength(2);
    const goneRow = before.find((x) => x.nickname === "탈퇴이")!;

    await remove(b);

    const after = (await asUser<Rank>(t, a, "select public.get_weekly_ranking() as r"))[0].r.last_week.top;
    const row = after.find((x) => x.rank === goneRow.rank)!;
    expect(row.nickname).toBeNull();
    expect(row.net).toBe(goneRow.net);
    expect(after).toHaveLength(before.length);
  });

  it("signed-out callers cannot delete", async () => {
    await expect(asUser(t, null, "select public.delete_my_account()")).rejects.toThrow();
  });
});
