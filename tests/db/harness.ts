import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type TestDb = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
};

const here = __dirname;
const migrationsDir = join(here, "..", "..", "supabase", "migrations");

// PGlite handle per TestDb, so asUser can hold the transaction mutex end to end.
const pgOf = new WeakMap<TestDb, PGlite>();

export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite({ extensions: { pgcrypto } });
  await pg.exec(readFileSync(join(here, "bootstrap.sql"), "utf8"));
  await pg.exec(readFileSync(join(here, "supabase-grants.sql"), "utf8"));
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    await pg.exec(readFileSync(join(migrationsDir, f), "utf8"));
  }
  // Tests fire bets back to back; disable the rate limit.
  await pg.exec("update public.app_settings set min_bet_interval = '0'");
  const db: TestDb = {
    async query<T>(sql: string, params?: unknown[]) {
      const res = await pg.query<T>(sql, params);
      return res.rows;
    },
    close: () => pg.close(),
  };
  pgOf.set(db, pg);
  return db;
}

export async function createUser(
  t: TestDb,
  opts: { provider?: string; providerId?: string } = {},
): Promise<string> {
  const id = randomUUID();
  await t.query("insert into auth.users (id, email) values ($1, $2)", [
    id,
    `${id}@example.test`,
  ]);
  await t.query(
    "insert into auth.identities (user_id, provider, provider_id) values ($1, $2, $3)",
    [id, opts.provider ?? "google", opts.providerId ?? id],
  );
  return id;
}

export async function asUser<T = Record<string, unknown>>(
  t: TestDb,
  uid: string | null,
  sql: string,
  params?: unknown[],
): Promise<T[]> {
  const pg = pgOf.get(t);
  if (!pg) throw new Error("asUser needs a TestDb from createTestDb");
  // transaction() holds PGlite's mutex from BEGIN to COMMIT, so concurrent
  // asUser/query calls cannot interleave. It rolls back and rethrows on error;
  // ending the transaction also resets the local role.
  return pg.transaction(async (tx) => {
    await tx.query(`set local role ${uid === null ? "anon" : "authenticated"}`);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
    const res = await tx.query<T>(sql, params);
    return res.rows;
  });
}

export async function onboardDirect(
  t: TestDb,
  uid: string,
  nickname: string,
  balance: number,
): Promise<void> {
  await t.query(
    "update public.profiles set nickname = $2, onboarded_at = now(), balance = $3 where id = $1",
    [uid, nickname, balance],
  );
  if (balance > 0) {
    await t.query(
      "insert into public.ledger (user_id, kind, amount, balance_after) values ($1, 'signup_bonus', $2, $2)",
      [uid, balance],
    );
  }
}
