export const DELETED_NAME = "탈퇴한 사용자";

export type RankRow = {
  rank: number;
  nickname: string | null;
  net: number;
  me: boolean;
};

export type WeeklyRanking = {
  weekStart: string;
  top: RankRow[];
  me: { rank: number; net: number } | null;
  lastWeek: { weekStart: string; top: RankRow[] };
};

/** Shape of the get_weekly_ranking RPC response. */
export type WeeklyRankingRow = {
  week_start: string;
  top: RankRow[];
  me: { rank: number; net: number } | null;
  last_week: { week_start: string; top: RankRow[] };
};

export function toWeeklyRanking(r: WeeklyRankingRow): WeeklyRanking {
  return {
    weekStart: r.week_start,
    top: r.top,
    me: r.me,
    lastWeek: { weekStart: r.last_week.week_start, top: r.last_week.top },
  };
}
