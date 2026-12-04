export type MyStatus = {
  balance: number;
  nickname: string | null;
  onboarded: boolean;
  dailyClaimedToday: boolean;
  dailyStreak: number;
  nextDailyAmount: number;
  rescueAvailable: boolean;
  rescueAvailableAt: string | null;
  minBet: number;
  maxBet: number;
  rescueAmount: number;
  balanceVersion: number;
  nicknameChangeableAt: string | null;
};

/** Raw jsonb shape returned by the `get_my_status` RPC. */
export type MyStatusRow = {
  balance: number;
  nickname: string | null;
  onboarded: boolean;
  daily_claimed_today: boolean;
  daily_streak: number;
  next_daily_amount: number;
  rescue_available: boolean;
  rescue_available_at: string | null;
  min_bet: number;
  max_bet: number;
  rescue_amount: number;
  balance_version: number;
  nickname_changeable_at: string | null;
};

export function toMyStatus(r: MyStatusRow): MyStatus {
  return {
    balance: r.balance,
    nickname: r.nickname,
    onboarded: r.onboarded,
    dailyClaimedToday: r.daily_claimed_today,
    dailyStreak: r.daily_streak,
    nextDailyAmount: r.next_daily_amount,
    rescueAvailable: r.rescue_available,
    rescueAvailableAt: r.rescue_available_at,
    minBet: r.min_bet,
    maxBet: r.max_bet,
    rescueAmount: r.rescue_amount,
    balanceVersion: r.balance_version,
    nicknameChangeableAt: r.nickname_changeable_at,
  };
}
