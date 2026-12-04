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
