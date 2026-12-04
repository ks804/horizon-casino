import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

// Column grants count: has_any_column_privilege is true for table-level or any column grant.
function privilegeViolations(db: TestDb) {
  return db.query<{ tbl: string; role: string; priv: string }>(
    `select c.relname as tbl, r.rolname as role, p.priv
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     cross join (values ('anon'), ('authenticated')) as r(rolname)
     cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('SELECT')) as p(priv)
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and (p.priv <> 'SELECT' or r.rolname = 'anon')
       and case when p.priv in ('SELECT', 'INSERT', 'UPDATE')
                then has_any_column_privilege(r.rolname, c.oid, p.priv)
                else has_table_privilege(r.rolname, c.oid, p.priv) end`,
  );
}

describe("catalog invariants (guard every migration)", () => {
  it("every public table has RLS enabled", async () => {
    const rows = await t.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("clients have no write privileges on public tables, anon cannot select", async () => {
    expect(await privilegeViolations(t)).toEqual([]);
  });

  it("privilege check also flags column-level grants (fixture db, isolated)", async () => {
    const f = await createTestDb();
    try {
      await f.query("create table public.fixture_cols (id int, note text)");
      await f.query("alter table public.fixture_cols enable row level security");
      await f.query("revoke all on public.fixture_cols from anon, authenticated");
      expect(await privilegeViolations(f)).toEqual([]);
      await f.query("grant update (note) on public.fixture_cols to authenticated");
      await f.query("grant select (note) on public.fixture_cols to anon");
      const v = await privilegeViolations(f);
      expect(v).toEqual(
        expect.arrayContaining([
          { tbl: "fixture_cols", role: "authenticated", priv: "UPDATE" },
          { tbl: "fixture_cols", role: "anon", priv: "SELECT" },
        ]),
      );
    } finally {
      await f.close();
    }
  }, 20_000);

  it("new functions in public are not executable by clients by default", async () => {
    await t.query("create function public.tmp_default_acl_probe() returns int language sql as 'select 1'");
    try {
      const [r] = await t.query<{ anon: boolean; authed: boolean }>(
        `select has_function_privilege('anon', 'public.tmp_default_acl_probe()', 'EXECUTE') as anon,
                has_function_privilege('authenticated', 'public.tmp_default_acl_probe()', 'EXECUTE') as authed`,
      );
      expect(r).toEqual({ anon: false, authed: false });
    } finally {
      await t.query("drop function public.tmp_default_acl_probe()");
    }
  });

  it("underscore functions are SECURITY DEFINER and not executable by clients", async () => {
    const fns = await t.query<{
      proname: string;
      secdef: boolean;
      anon: boolean;
      authed: boolean;
    }>(
      `select p.proname, p.prosecdef as secdef,
              has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') as authed
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname like '\\_%'`,
    );
    expect(fns.length).toBeGreaterThan(0);
    for (const f of fns) {
      expect(f, f.proname).toMatchObject({ secdef: true, anon: false, authed: false });
    }
  });

  it("no function in public is executable by anon", async () => {
    const rows = await t.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`,
    );
    expect(rows.map((r) => r.proname)).toEqual([]);
  });

  it("every SECURITY DEFINER function in public has a fixed search_path", async () => {
    const rows = await t.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=""')`,
    );
    expect(rows.map((r) => r.proname)).toEqual([]);
  });

  it("privilege check covers views (fixture db, isolated)", async () => {
    const f = await createTestDb();
    try {
      await f.query("create view public.fixture_view as select 1 as x");
      await f.query("grant select on public.fixture_view to anon");
      expect(await privilegeViolations(f)).toEqual(
        expect.arrayContaining([{ tbl: "fixture_view", role: "anon", priv: "SELECT" }]),
      );
    } finally {
      await f.close();
    }
  }, 20_000);

  it("every public view runs as the invoker", async () => {
    const q = `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'v'
         and not coalesce('security_invoker=true' = any (c.reloptions), false)`;
    expect((await t.query<{ relname: string }>(q)).map((r) => r.relname)).toEqual([]);
    const f = await createTestDb();
    try {
      await f.query("create view public.fixture_definer as select 1 as x");
      expect((await f.query<{ relname: string }>(q)).map((r) => r.relname)).toEqual(["fixture_definer"]);
    } finally {
      await f.close();
    }
  }, 20_000);

  it("clients hold no privileges on public sequences (M6)", async () => {
    const rows = await t.query<{ seq: string; role: string; priv: string }>(
      `select c.relname as seq, r.rolname as role, p.priv
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       cross join (values ('anon'), ('authenticated')) as r(rolname)
       cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) as p(priv)
       where n.nspname = 'public' and c.relkind = 'S'
         and has_sequence_privilege(r.rolname, c.oid, p.priv)`,
    );
    expect(rows).toEqual([]);
    // Also for sequences created by future migrations.
    await t.query("create sequence public.tmp_seq_probe");
    try {
      const [r] = await t.query<{ ok: boolean }>(
        `select has_sequence_privilege('authenticated', 'public.tmp_seq_probe', 'USAGE')
             or has_sequence_privilege('anon', 'public.tmp_seq_probe', 'USAGE') as ok`,
      );
      expect(r.ok).toBe(false);
    } finally {
      await t.query("drop sequence public.tmp_seq_probe");
    }
  });

  it("the functions executable by authenticated are exactly the public RPCs (M7)", async () => {
    const rows = await t.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE')
       order by p.proname`,
    );
    expect(rows.map((r) => r.proname)).toEqual([
      "change_nickname",
      "claim_daily",
      "claim_rescue",
      "complete_onboarding",
      "delete_my_account",
      "get_my_game_stats",
      "get_my_status",
      "get_weekly_ranking",
      "mines_cashout",
      "mines_current",
      "mines_reveal",
      "mines_start",
      "play_plinko",
      "play_roulette",
      "play_slots",
    ]);
  });
});
