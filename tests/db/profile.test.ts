import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, onboardDirect, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

async function player(nick?: string): Promise<string> {
  const id = await createUser(t);
  await onboardDirect(t, id, nick ?? `p${id.slice(0, 8)}`, 10000);
  return id;
}
const change = async (id: string, nick: string | null) =>
  (
    await asUser<{ r: { nickname: string; changeable_at: string } }>(
      t,
      id,
      "select public.change_nickname($1::text) as r",
      [nick],
    )
  )[0].r;
const row = async (id: string) =>
  (
    await t.query<{ nickname: string; nickname_changed_at: Date | null }>(
      "select nickname, nickname_changed_at from profiles where id = $1",
      [id],
    )
  )[0];
const status = async (id: string) =>
  (await asUser<{ s: Record<string, unknown> }>(t, id, "select public.get_my_status() as s"))[0].s;

describe("change_nickname", () => {
  it("applies the onboarding rules", async () => {
    const u = await player("Before1");
    const before = await row(u);
    for (const [nick, code] of [
      ["a", "nickname_length"],
      ["별 하나", "nickname_chars"],
      ["운영자123", "nickname_banned"],
    ]) {
      await expect(change(u, nick)).rejects.toMatchObject({ message: code });
    }
    expect(await row(u)).toEqual(before);
    expect(before.nickname_changed_at).toBeNull();
  });

  it("rejects a taken name ignoring case", async () => {
    const u = await player();
    await player("Nova");
    await expect(change(u, "nova")).rejects.toMatchObject({ message: "nickname_taken" });
    expect((await row(u)).nickname_changed_at).toBeNull();
  });

  it("same name is refused without using the cooldown", async () => {
    const u = await player("Same1");
    await expect(change(u, "Same1")).rejects.toMatchObject({ message: "nickname_unchanged" });
    expect((await change(u, "Other1")).nickname).toBe("Other1");
  });

  it("one change per cooldown", async () => {
    const u = await player("Cool1");
    const first = await change(u, "Cool2");
    const diff = new Date(first.changeable_at).getTime() - Date.now() - 7 * 86400_000;
    expect(Math.abs(diff)).toBeLessThan(60_000);

    const err = await change(u, "Cool3").catch((e: unknown) => e as { message: string; detail: string });
    expect(err).toMatchObject({ message: "nickname_cooldown", detail: first.changeable_at });
    expect((await row(u)).nickname).toBe("Cool2");

    await t.query("update profiles set nickname_changed_at = now() - interval '8 days' where id = $1", [u]);
    expect((await change(u, "Cool3")).nickname).toBe("Cool3");
  });

  it("trims and returns the new nickname", async () => {
    const u = await player();
    expect(await change(u, "  Orbit  ")).toMatchObject({ nickname: "Orbit" });
    expect((await row(u)).nickname).toBe("Orbit");
  });

  it("banned players cannot change nickname", async () => {
    const u = await player();
    await t.query("update profiles set is_banned = true where id = $1", [u]);
    await expect(change(u, "Fresh1")).rejects.toMatchObject({ message: "banned" });
  });
});

describe("get_my_status nickname_changeable_at", () => {
  it("reports when the nickname can change next", async () => {
    const u = await player();
    expect((await status(u)).nickname_changeable_at).toBeNull();
    const r = await change(u, "Later1");
    expect(new Date(String((await status(u)).nickname_changeable_at)).getTime()).toBe(
      new Date(r.changeable_at).getTime(),
    );
  });
});

describe("get_my_status for a deleted account", () => {
  it("raises not_authenticated when the profile is gone", async () => {
    const id = await player();
    await t.query("delete from auth.users where id = $1", [id]);
    await expect(status(id)).rejects.toThrow("not_authenticated");
  });
});

describe("get_my_game_stats", () => {
  it("game stats count only the caller's settled rounds", async () => {
    const me = await player();
    const other = await player();
    const ins = (u: string, game: string, bet: number, payout: number | null, mult: number | null) =>
      t.query(
        `insert into game_rounds (user_id, game, bet, payout, multiplier, status, settled_at)
         values ($1, $2, $3, $4, $5, $6, case when $4::bigint is null then null else now() end)`,
        [u, game, bet, payout, mult, payout === null ? "active" : "settled"],
      );
    await ins(me, "slots", 100, 0, 0);
    await ins(me, "slots", 100, 600, 6);
    await ins(me, "mines", 100, null, null);
    await ins(other, "roulette", 500, 1000, 2);

    const [{ s }] = await asUser<{ s: Record<string, unknown>[] }>(
      t,
      me,
      "select public.get_my_game_stats() as s",
    );
    expect(s).toHaveLength(4);
    expect(s.map((g) => g.game)).toEqual(["roulette", "plinko", "slots", "mines"]);
    expect(s[2]).toEqual({
      game: "slots", rounds: 2, wagered: 200, returned: 600, net: 400, best_multiplier: 6,
    });
    for (const i of [0, 1, 3]) {
      expect(s[i]).toMatchObject({ rounds: 0, wagered: 0, returned: 0, net: 0, best_multiplier: null });
    }
  });

  it("requires a login", async () => {
    await expect(asUser(t, null, "select public.get_my_game_stats()")).rejects.toThrow();
  });
});
