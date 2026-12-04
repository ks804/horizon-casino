import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, onboardDirect, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

// Each test that touches shared state uses its own past week (offset in weeks
// before the current KST week). Offsets are spaced apart because a test may
// also write into the neighbouring week.
const weekOf = async (db: TestDb, weeksAgo: number) =>
  (
    await db.query<{ w: string }>(
      "select (public._kst_week_start(now()) - $1::int * 7)::text as w",
      [weeksAgo],
    )
  )[0].w;

// A moment inside week w: the KST Monday 00:00 of w plus an interval.
const at = async (db: TestDb, w: string, plus: string) =>
  (
    await db.query<{ ts: string }>(
      "select (($1::date)::timestamp at time zone 'Asia/Seoul' + $2::interval)::text as ts",
      [w, plus],
    )
  )[0].ts;

const ago = async (db: TestDb, interval: string) =>
  (await db.query<{ ts: string }>("select (now() - $1::interval)::text as ts", [interval]))[0].ts;

async function player(db: TestDb, nickname?: string): Promise<string> {
  const id = await createUser(db);
  await onboardDirect(db, id, nickname ?? `r${id.slice(0, 8)}`, 10000);
  return id;
}

async function settled(db: TestDb, uid: string, bet: number, payout: number, ts: string, createdAt = ts) {
  await db.query(
    `insert into public.game_rounds (user_id, game, bet, payout, multiplier, status, created_at, settled_at)
     values ($1, 'slots', $2::bigint, $3::bigint, round($3::numeric / $2::numeric, 4), 'settled', $4::timestamptz, $5::timestamptz)`,
    [uid, bet, payout, createdAt, ts],
  );
}

const standings = (db: TestDb, w: string) =>
  db.query<{ rank: string; user_id: string; net: string }>(
    "select rank, user_id, net from public._weekly_standings($1::date) order by rank",
    [w],
  );
const snapshot = async (db: TestDb, w: string) =>
  (await db.query<{ r: boolean }>("select public._snapshot_weekly_ranking($1::date) as r", [w]))[0].r;
const entryCount = async (db: TestDb, w: string) =>
  Number(
    (await db.query<{ n: string }>("select count(*) as n from public.ranking_entries where week_start = $1::date", [w]))[0].n,
  );
type RankingRow = { rank: number; nickname: string | null; net: number; me: boolean };
type Ranking = {
  week_start: string;
  top: RankingRow[];
  me: { rank: number; net: number } | null;
  last_week: { week_start: string; top: RankingRow[] };
};
const ranking = async (db: TestDb, uid: string | null, limit?: number | null) =>
  (
    await asUser<{ r: Ranking }>(
      db,
      uid,
      limit === undefined
        ? "select public.get_weekly_ranking() as r"
        : "select public.get_weekly_ranking($1::int) as r",
      limit === undefined ? [] : [limit],
    )
  )[0].r;

describe("kst week", () => {
  it("weeks start at Monday 00:00 KST", async () => {
    const [r] = await t.query<{ a: string; b: string; c: string }>(
      `select public._kst_week_start('2026-12-06 14:59:59+00')::text as a,
              public._kst_week_start('2026-12-06 15:00:00+00')::text as b,
              public._kst_week_start('2026-11-29 15:00:00+00')::text as c`,
    );
    expect(r).toEqual({ a: "2026-11-30", b: "2026-12-07", c: "2026-11-30" });
  });
});

describe("weekly standings", () => {
  it("standings rank by net, earlier finisher first on ties", async () => {
    const w = await weekOf(t, 10);
    const [a, b, c] = [await player(t), await player(t), await player(t)];
    await settled(t, a, 100, 600, await at(t, w, "1 day"));
    await settled(t, b, 100, 600, await at(t, w, "1 day 1 minute"));
    await settled(t, c, 100, 0, await at(t, w, "1 day"));
    const rows = await standings(t, w);
    expect(rows.map((r) => [Number(r.rank), r.user_id, Number(r.net)])).toEqual([
      [1, a, 500],
      [2, b, 500],
      [3, c, -100],
    ]);
  });

  it("only rounds settled in that week count", async () => {
    const w = await weekOf(t, 20);
    const u = await player(t);
    await settled(t, u, 100, 200, await at(t, w, "-1 second")); // previous week
    await settled(t, u, 100, 300, await at(t, w, "7 days")); // next week starts
    await settled(t, u, 100, 150, await at(t, w, "3 days"));
    await settled(t, u, 100, 400, await at(t, w, "1 hour"), await at(t, w, "-2 days")); // began before the week
    await t.query(
      "insert into public.game_rounds (user_id, game, bet, status, created_at) values ($1, 'mines', 500, 'active', $2::timestamptz)",
      [u, await at(t, w, "2 days")],
    );
    const rows = await standings(t, w);
    expect(rows.map((r) => [r.user_id, Number(r.net)])).toEqual([[u, 350]]);
  });

  it("banned players are left out", async () => {
    const w = await weekOf(t, 30);
    const [top, other] = [await player(t), await player(t)];
    await settled(t, top, 100, 900, await at(t, w, "1 day"));
    await settled(t, other, 100, 200, await at(t, w, "1 day"));
    await t.query("update public.profiles set is_banned = true where id = $1", [top]);
    expect((await standings(t, w)).map((r) => r.user_id)).toEqual([other]);
    expect(await snapshot(t, w)).toBe(true);
    const saved = await t.query<{ user_id: string }>(
      "select user_id from public.ranking_entries where week_start = $1::date",
      [w],
    );
    expect(saved.map((r) => r.user_id)).toEqual([other]);
  });
});

describe("snapshots", () => {
  it("snapshot is taken once per week", async () => {
    const w = await weekOf(t, 40);
    for (let i = 0; i < 12; i++) {
      await settled(t, await player(t), 100, 100 + i * 10, await at(t, w, "1 day"));
    }
    expect(await snapshot(t, w)).toBe(true);
    expect(await entryCount(t, w)).toBe(10);
    expect(await snapshot(t, w)).toBe(false);
    expect(await entryCount(t, w)).toBe(10);

    const empty = await weekOf(t, 50);
    expect(await snapshot(t, empty)).toBe(true);
    expect(await entryCount(t, empty)).toBe(0);
    const weeks = await t.query("select 1 from public.ranking_weeks where week_start = $1::date", [empty]);
    expect(weeks).toHaveLength(1);
  });

  it("snapshot refuses a week that is not over", async () => {
    await expect(
      t.query("select public._snapshot_weekly_ranking(public._kst_week_start(now()))"),
    ).rejects.toMatchObject({ message: "week_not_over" });
  });
});

describe("get_weekly_ranking", () => {
  it("shows this week, my rank and last week", async () => {
    const db = await createTestDb();
    try {
      const [a, b, c, idle] = [
        await player(db, "Nova"),
        await player(db, "Orion"),
        await player(db, "Pavo"),
        await player(db, "Idle"),
      ];
      await settled(db, a, 100, 600, await ago(db, "0 seconds"));
      await settled(db, b, 100, 300, await ago(db, "0 seconds"));
      await settled(db, c, 100, 0, await ago(db, "0 seconds"));
      const thisWeek = (await db.query<{ w: string }>("select public._kst_week_start(now())::text as w"))[0].w;

      const asB = await ranking(db, b);
      expect(asB.week_start).toBe(thisWeek);
      expect(asB.top).toEqual([
        { rank: 1, nickname: "Nova", net: 500, me: false },
        { rank: 2, nickname: "Orion", net: 200, me: true },
        { rank: 3, nickname: "Pavo", net: -100, me: false },
      ]);
      expect(asB.me).toEqual({ rank: 2, net: 200 });

      const limited = await ranking(db, b, 1);
      expect(limited.top).toHaveLength(1);
      expect(limited.me).toEqual({ rank: 2, net: 200 });

      expect((await ranking(db, idle)).me).toBeNull();
    } finally {
      await db.close();
    }
  }, 20_000);

  it("get_weekly_ranking fills in a missed snapshot", async () => {
    const db = await createTestDb();
    try {
      const u = await player(db, "Lunar");
      await settled(db, u, 100, 1100, await ago(db, "7 days"));
      const lastWeek = (await db.query<{ w: string }>("select (public._kst_week_start(now()) - 7)::text as w"))[0].w;
      expect(await db.query("select 1 from public.ranking_weeks")).toHaveLength(0);
      const r = await ranking(db, u);
      expect(await db.query("select 1 from public.ranking_weeks where week_start = $1::date", [lastWeek])).toHaveLength(1);
      expect(r.last_week.week_start).toBe(lastWeek);
      expect(r.last_week.top).toEqual([{ rank: 1, nickname: "Lunar", net: 1000, me: true }]);
    } finally {
      await db.close();
    }
  }, 20_000);

  it("ranking rows carry only rank, nickname, net and me", async () => {
    const db = await createTestDb();
    try {
      const [a, b] = [await player(db), await player(db)];
      await settled(db, a, 100, 500, await ago(db, "0 seconds"));
      await settled(db, b, 100, 200, await ago(db, "7 days"));
      const r = await ranking(db, a);
      expect(Object.keys(r).sort()).toEqual(["last_week", "me", "top", "week_start"]);
      expect(r.top.length).toBeGreaterThan(0);
      expect(r.last_week.top.length).toBeGreaterThan(0);
      for (const row of [...r.top, ...r.last_week.top]) {
        expect(Object.keys(row).sort()).toEqual(["me", "net", "nickname", "rank"]);
      }
    } finally {
      await db.close();
    }
  }, 20_000);

  it("limit is clamped to 1..100", async () => {
    const db = await createTestDb();
    try {
      let first = "";
      for (let i = 0; i < 101; i++) {
        const u = await player(db);
        first ||= u;
        await settled(db, u, 100, 100 + i, await ago(db, "0 seconds"));
      }
      expect((await ranking(db, first, 0)).top).toHaveLength(1);
      expect((await ranking(db, first, 1000)).top).toHaveLength(100);
      expect((await ranking(db, first, null)).top).toHaveLength(100);
      expect((await ranking(db, first)).top).toHaveLength(100);
    } finally {
      await db.close();
    }
  }, 60_000);

  it("a player banned after the snapshot drops out of last week", async () => {
    const db = await createTestDb();
    try {
      const [a, b, c] = [await player(db, "Quasar"), await player(db, "Rigel"), await player(db, "Sirius")];
      await settled(db, a, 100, 900, await ago(db, "7 days"));
      await settled(db, b, 100, 500, await ago(db, "7 days"));
      await settled(db, c, 100, 300, await ago(db, "7 days"));
      const before = await ranking(db, b);
      expect(before.last_week.top.map((r) => r.nickname)).toEqual(["Quasar", "Rigel", "Sirius"]);

      await db.query("update public.profiles set is_banned = true where id = $1", [a]);
      const after = await ranking(db, b);
      expect(after.last_week.top).toEqual([
        { rank: 2, nickname: "Rigel", net: 400, me: true },
        { rank: 3, nickname: "Sirius", net: 200, me: false },
      ]);
    } finally {
      await db.close();
    }
  }, 20_000);

  it("requires an onboarded caller", async () => {
    const fresh = await createUser(t);
    await expect(ranking(t, fresh)).rejects.toThrow("not_onboarded");
  });

  it("clients cannot read the snapshot tables", async () => {
    const u = await player(t);
    await expect(asUser(t, u, "select * from public.ranking_entries")).rejects.toThrow(/permission denied/);
    await expect(asUser(t, u, "select * from public.ranking_weeks")).rejects.toThrow(/permission denied/);
  });

  it("requires a signed-in caller", async () => {
    await expect(ranking(t, null)).rejects.toThrow(/permission denied/);
  });
});
