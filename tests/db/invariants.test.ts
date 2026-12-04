import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

describe("catalog invariants (guard every migration)", () => {
  it("every public table has RLS enabled", async () => {
    const rows = await t.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("clients have no write privileges on public tables, anon cannot select", async () => {
    const rows = await t.query<{ tbl: string; role: string; priv: string }>(
      `select c.relname as tbl, r.rolname as role, p.priv
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (values ('anon'), ('authenticated')) as r(rolname)
       cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('SELECT')) as p(priv)
       where n.nspname = 'public' and c.relkind in ('r', 'p')
         and has_table_privilege(r.rolname, c.oid, p.priv)
         and (p.priv <> 'SELECT' or r.rolname = 'anon')`,
    );
    expect(rows).toEqual([]);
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
});
