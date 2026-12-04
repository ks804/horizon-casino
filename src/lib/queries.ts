import type { GameInfo } from "@/games/catalog";
import type { LedgerKind } from "@/lib/ledger";
import { createClient } from "@/lib/supabase/server";
import {
  toWeeklyRanking,
  type WeeklyRanking,
  type WeeklyRankingRow,
} from "@/lib/ranking";

/** Server components only. Errors propagate to the error boundary. */
export async function getWeeklyRanking(limit: number): Promise<WeeklyRanking> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_weekly_ranking", {
    p_limit: limit,
  });
  if (error) throw new Error(error.message);
  return toWeeklyRanking(data as WeeklyRankingRow);
}

export type GameStat = {
  game: GameInfo["slug"];
  rounds: number;
  wagered: number;
  returned: number;
  net: number;
  bestMultiplier: number | null;
};

type GameStatRow = {
  game: GameInfo["slug"];
  rounds: number;
  wagered: number;
  returned: number;
  net: number;
  best_multiplier: number | null;
};

export async function getGameStats(): Promise<GameStat[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_game_stats");
  if (error) throw new Error(error.message);
  return (data as GameStatRow[]).map((r) => ({
    game: r.game,
    rounds: r.rounds,
    wagered: r.wagered,
    returned: r.returned,
    net: r.net,
    bestMultiplier: r.best_multiplier,
  }));
}

export type ChipHistoryRow = {
  id: number;
  kind: LedgerKind;
  amount: number;
  balanceAfter: number;
  game: GameInfo["slug"] | null;
  createdAt: string;
};

/** Newest first. `ledger.round_id` has no FK, so games come from a second query. */
export async function getChipHistory(limit = 50): Promise<ChipHistoryRow[]> {
  const supabase = await createClient();
  const { data: ledger, error } = await supabase
    .from("ledger")
    .select("id, kind, amount, balance_after, round_id, created_at")
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);

  const roundIds = [
    ...new Set(
      ledger.flatMap((l) => (l.round_id === null ? [] : [l.round_id])),
    ),
  ];
  const gameByRound = new Map<string, GameInfo["slug"]>();
  if (roundIds.length > 0) {
    const { data: rounds, error: roundsError } = await supabase
      .from("game_rounds")
      .select("id, game")
      .in("id", roundIds);
    if (roundsError) throw new Error(roundsError.message);
    for (const r of rounds) gameByRound.set(r.id, r.game as GameInfo["slug"]);
  }

  return ledger.map((l) => ({
    id: l.id,
    kind: l.kind as LedgerKind,
    amount: l.amount,
    balanceAfter: l.balance_after,
    game: l.round_id === null ? null : (gameByRound.get(l.round_id) ?? null),
    createdAt: l.created_at,
  }));
}
