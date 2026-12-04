import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDb, createUser, onboardDirect, type TestDb } from "./harness";

type MinesState = {
  round_id: string;
  bet: number;
  status: "active" | "settled";
  revealed: number[];
  multiplier: number | null;
  cashout: number;
  next_multiplier: number | null;
  outcome: "mine" | "cashout" | "cleared" | null;
  mines: number[] | null;
  hit: number | null;
  payout: number | null;
  balance: number;
};

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

async function player(balance = 10000): Promise<string> {
  const id = await createUser(t);
  await onboardDirect(t, id, `m${id.slice(0, 8)}`, balance);
  return id;
}
const balanceOf = async (id: string) =>
  Number((await t.query<{ balance: string }>("select balance from profiles where id = $1", [id]))[0].balance);
const roundCount = async (id: string) =>
  Number((await t.query<{ n: string }>("select count(*) as n from game_rounds where user_id = $1", [id]))[0].n);
const payoutRows = async (roundId: string) =>
  Number(
    (
      await t.query<{ n: string }>(
        "select count(*) as n from ledger where round_id = $1 and kind = 'payout'",
        [roundId],
      )
    )[0].n,
  );
const roundRow = async (roundId: string) =>
  (
    await t.query<{ status: string; payout: string | null; multiplier: string | null; detail: unknown }>(
      "select status, payout, multiplier, detail from game_rounds where id = $1",
      [roundId],
    )
  )[0];
// Superuser read: the only way to see the board while a round is active.
const boardOf = async (roundId: string) =>
  (
    await t.query<{ mines: number[]; revealed: number[] }>(
      "select mines, revealed from mines_boards where round_id = $1",
      [roundId],
    )
  )[0];
const safeCells = (mines: number[]) => [...Array(25).keys()].filter((c) => !mines.includes(c));

const rpc = async (uid: string | null, sql: string, params?: unknown[]) =>
  (await asUser<{ r: MinesState | null }>(t, uid, sql, params))[0].r;
const start = async (uid: string | null, amount = 100) =>
  (await rpc(uid, "select public.mines_start($1::bigint) as r", [amount])) as MinesState;
const reveal = async (uid: string | null, roundId: string | null, cell: number | null) =>
  (await rpc(uid, "select public.mines_reveal($1::uuid, $2::int) as r", [roundId, cell])) as MinesState;
const cashout = async (uid: string | null, roundId: string | null) =>
  (await rpc(uid, "select public.mines_cashout($1::uuid) as r", [roundId])) as MinesState;
const current = (uid: string | null) => rpc(uid, "select public.mines_current() as r");

describe("mines payout ladder", () => {
  it("multiplier ladder matches the spec", async () => {
    const mult = async (k: number) =>
      (await t.query<{ m: string | null }>("select public._mines_multiplier($1)::text as m", [k]))[0].m;
    expect(await mult(1)).toBe("1.1250");
    expect(await mult(2)).toBe("1.2857");
    expect(await mult(3)).toBe("1.4786");
    expect(await mult(22)).toBe("2277.0000");
    expect(await mult(0)).toBeNull();

    const pay = async (bet: number, k: number) =>
      Number((await t.query<{ p: string }>("select public._mines_payout($1::bigint, $2) as p", [bet, k]))[0].p);
    expect(await pay(100, 1)).toBe(112);
    expect(await pay(100, 22)).toBe(227700);
    expect(await pay(5000, 22)).toBe(11385000);
    expect(await pay(100, 0)).toBe(0);
  });
});

describe("mines rounds", () => {
  it("start charges the bet and hides the mines", async () => {
    const u = await player();
    const s = await start(u);
    expect(await balanceOf(u)).toBe(9900);
    expect(s).toEqual({
      round_id: s.round_id,
      bet: 100,
      status: "active",
      revealed: [],
      multiplier: null,
      cashout: 0,
      next_multiplier: 1.125,
      outcome: null,
      mines: null,
      hit: null,
      payout: null,
      balance: 9900,
    });

    const b = await boardOf(s.round_id);
    expect(b.mines).toHaveLength(3);
    expect(new Set(b.mines).size).toBe(3);
    for (const c of b.mines) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(24);
    }
    expect(b.revealed).toEqual([]);
    expect((await roundRow(s.round_id)).detail).toEqual({ revealed: [] });
  });

  it("players cannot read the board", async () => {
    const u = await player();
    await start(u);
    await expect(asUser(t, u, "select * from mines_boards")).rejects.toThrow(/permission denied/);
    const [r] = await t.query<{ authed: boolean; anon: boolean }>(
      `select has_table_privilege('authenticated', 'public.mines_boards', 'SELECT') as authed,
              has_table_privilege('anon', 'public.mines_boards', 'SELECT') as anon`,
    );
    expect(r).toEqual({ authed: false, anon: false });
  });

  it("one active round at a time", async () => {
    const u = await player();
    await start(u);
    await expect(start(u)).rejects.toMatchObject({ message: "mines_in_progress" });
    expect(await balanceOf(u)).toBe(9900);
    expect(await roundCount(u)).toBe(1);
  });

  it("revealing safe cells raises the cash-out", async () => {
    const u = await player();
    const s = await start(u);
    const safe = safeCells((await boardOf(s.round_id)).mines);
    // Larger cell first, so the order shown is reveal order, not sorted order.
    const a = safe[safe.length - 1];
    const b = safe[0];
    await reveal(u, s.round_id, a);
    const r = await reveal(u, s.round_id, b);
    expect(r).toEqual({
      round_id: s.round_id,
      bet: 100,
      status: "active",
      revealed: [a, b],
      multiplier: 1.2857,
      cashout: 128,
      next_multiplier: 1.4786,
      outcome: null,
      mines: null,
      hit: null,
      payout: null,
      balance: 9900,
    });
    expect((await roundRow(s.round_id)).detail).toEqual({ revealed: [a, b] });
  });

  it("the same cell twice is rejected", async () => {
    const u = await player();
    const s = await start(u);
    const [a] = safeCells((await boardOf(s.round_id)).mines);
    const first = await reveal(u, s.round_id, a);
    await expect(reveal(u, s.round_id, a)).rejects.toMatchObject({ message: "mines_already_revealed" });
    expect(await current(u)).toEqual(first);
    expect((await boardOf(s.round_id)).revealed).toEqual([a]);
    expect((await roundRow(s.round_id)).detail).toEqual({ revealed: [a] });
    expect(await balanceOf(u)).toBe(9900);
  });

  it("hitting a mine loses the bet and reveals the board", async () => {
    const u = await player();
    const s = await start(u);
    const { mines } = await boardOf(s.round_id);
    const safe = safeCells(mines);
    const hit = mines[1];
    await reveal(u, s.round_id, safe[0]);
    const r = await reveal(u, s.round_id, hit);
    expect(r).toEqual({
      round_id: s.round_id,
      bet: 100,
      status: "settled",
      revealed: [safe[0], hit],
      multiplier: 0,
      cashout: 0,
      next_multiplier: null,
      outcome: "mine",
      mines,
      hit,
      payout: 0,
      balance: 9900,
    });
    expect(await balanceOf(u)).toBe(9900);
    expect(await payoutRows(s.round_id)).toBe(0);
    const g = await roundRow(s.round_id);
    expect(g.status).toBe("settled");
    expect(Number(g.payout)).toBe(0);
    expect(Number(g.multiplier)).toBe(0);
    expect(g.detail).toEqual({ mines, revealed: [safe[0], hit], hit, outcome: "mine" });

    await expect(reveal(u, s.round_id, safe[1])).rejects.toMatchObject({ message: "round_not_active" });
    await expect(cashout(u, s.round_id)).rejects.toMatchObject({ message: "round_not_active" });
    expect(await balanceOf(u)).toBe(9900);
  });

  it("cash-out pays once", async () => {
    const u = await player();
    const s = await start(u);
    const { mines } = await boardOf(s.round_id);
    const [a] = safeCells(mines);
    await reveal(u, s.round_id, a);
    const r = await cashout(u, s.round_id);
    expect(r).toEqual({
      round_id: s.round_id,
      bet: 100,
      status: "settled",
      revealed: [a],
      multiplier: 1.125,
      cashout: 112,
      next_multiplier: null,
      outcome: "cashout",
      mines,
      hit: null,
      payout: 112,
      balance: 10012,
    });
    expect(await balanceOf(u)).toBe(10012);
    await expect(cashout(u, s.round_id)).rejects.toMatchObject({ message: "round_not_active" });
    expect(await balanceOf(u)).toBe(10012);
    expect(await payoutRows(s.round_id)).toBe(1);
    const g = await roundRow(s.round_id);
    expect(Number(g.payout)).toBe(112);
    expect(g.multiplier).toBe("1.1250");
    expect(g.detail).toEqual({ mines, revealed: [a], hit: null, outcome: "cashout" });
  });

  it("cash-out needs at least one revealed cell", async () => {
    const u = await player();
    const s = await start(u);
    await expect(cashout(u, s.round_id)).rejects.toMatchObject({ message: "mines_nothing_revealed" });
    expect(await balanceOf(u)).toBe(9900);
    expect((await roundRow(s.round_id)).status).toBe("active");
  });

  it("clearing all 22 safe cells pays out automatically", async () => {
    const u = await player();
    const s = await start(u);
    const { mines } = await boardOf(s.round_id);
    const safe = safeCells(mines);
    expect(safe).toHaveLength(22);
    let r: MinesState = s;
    for (const [i, c] of safe.entries()) {
      r = await reveal(u, s.round_id, c);
      if (i < 21) expect(r.status).toBe("active");
      if (i === 20) expect(r.next_multiplier).toBe(2277);
    }
    expect(r).toEqual({
      round_id: s.round_id,
      bet: 100,
      status: "settled",
      revealed: safe,
      multiplier: 2277,
      cashout: 227700,
      next_multiplier: null,
      outcome: "cleared",
      mines,
      hit: null,
      payout: 227700,
      balance: 9900 + 227700,
    });
    expect(await balanceOf(u)).toBe(9900 + 227700);
    expect(await payoutRows(s.round_id)).toBe(1);
    expect((await roundRow(s.round_id)).detail).toEqual({ mines, revealed: safe, hit: null, outcome: "cleared" });
  });

  it("cannot touch another player's round", async () => {
    const owner = await player();
    const other = await player();
    const s = await start(owner);
    const before = await boardOf(s.round_id);
    const safe = safeCells(before.mines);
    await reveal(owner, s.round_id, safe[0]);

    for (const call of [
      () => reveal(other, s.round_id, safe[1]),
      () => reveal(other, s.round_id, before.mines[0]),
      () => reveal(other, s.round_id, 25), // ownership is checked before the cell
      () => cashout(other, s.round_id),
      // An unknown or missing round id answers the same way.
      () => reveal(owner, randomUUID(), safe[1]),
      () => reveal(owner, null, safe[1]),
      () => cashout(owner, randomUUID()),
      () => cashout(owner, null),
    ]) {
      await expect(call()).rejects.toMatchObject({ message: "round_not_active" });
    }

    expect(await boardOf(s.round_id)).toEqual({ mines: before.mines, revealed: [safe[0]] });
    expect((await roundRow(s.round_id)).status).toBe("active");
    expect(await balanceOf(owner)).toBe(9900);
    expect(await balanceOf(other)).toBe(10000);
    expect(await roundCount(other)).toBe(0);
  });

  it("bad cells are rejected", async () => {
    const u = await player();
    const s = await start(u);
    for (const cell of [-1, 25, null]) {
      await expect(reveal(u, s.round_id, cell)).rejects.toMatchObject({ message: "mines_invalid_cell" });
    }
    expect((await boardOf(s.round_id)).revealed).toEqual([]);
    expect((await roundRow(s.round_id)).status).toBe("active");
    expect(await balanceOf(u)).toBe(9900);
  });

  it.each([
    [0, "bet_below_min"],
    [-100, "bet_below_min"],
    [99, "bet_below_min"],
    [5001, "bet_above_max"],
  ])("rejects bad amounts before charging (%i)", async (amount, message) => {
    const u = await player();
    await expect(start(u, amount)).rejects.toMatchObject({ message });
    expect(await balanceOf(u)).toBe(10000);
    expect(await roundCount(u)).toBe(0);
  });

  it("mines_current resumes the active round", async () => {
    const u = await player();
    expect(await current(u)).toBeNull();
    const s = await start(u);
    const [a] = safeCells((await boardOf(s.round_id)).mines);
    const r = await reveal(u, s.round_id, a);
    const c = await current(u);
    expect(c).toEqual(r);
    expect(c).toMatchObject({ round_id: s.round_id, status: "active", revealed: [a], mines: null, hit: null });
    await cashout(u, s.round_id);
    expect(await current(u)).toBeNull();
    await expect(current(null)).rejects.toThrow(/permission denied/);
  });

  it("no rescue chips while a mines round is open", async () => {
    const u = await player(150);
    const s = await start(u);
    expect(await balanceOf(u)).toBe(50); // under min_bet, but 100 chips are still in play
    const ledgerRows = async () =>
      Number((await t.query<{ n: string }>("select count(*) as n from ledger where user_id = $1", [u]))[0].n);
    const rowsBefore = await ledgerRows();
    await expect(asUser(t, u, "select public.claim_rescue()")).rejects.toMatchObject({
      message: "mines_in_progress",
    });
    expect(await balanceOf(u)).toBe(50);
    expect(await ledgerRows()).toBe(rowsBefore);
    const [p] = await t.query<{ last_rescue_at: unknown }>("select last_rescue_at from profiles where id = $1", [u]);
    expect(p.last_rescue_at).toBeNull();

    const { mines } = await boardOf(s.round_id);
    await reveal(u, s.round_id, mines[0]);
    expect(await balanceOf(u)).toBe(50);
    const [r] = await asUser<{ r: Record<string, number> }>(t, u, "select public.claim_rescue() as r");
    expect(r.r).toEqual({ amount: 500, balance: 550 });
  });

  it("ledger stays consistent", async () => {
    const u = await player();
    let s = await start(u, 500);
    let { mines } = await boardOf(s.round_id);
    await reveal(u, s.round_id, safeCells(mines)[0]);
    await cashout(u, s.round_id);
    s = await start(u, 1000);
    ({ mines } = await boardOf(s.round_id));
    await reveal(u, s.round_id, mines[0]);

    // Every player in this file, including the flows above.
    const drift = await t.query<{ id: string }>(
      `select p.id from profiles p
         left join ledger l on l.user_id = p.id
        group by p.id, p.balance
       having coalesce(sum(l.amount), 0) <> p.balance`,
    );
    expect(drift).toEqual([]);
    expect(await balanceOf(u)).toBe(10000 - 500 + 562 - 1000);
  });
});
