import type { MyStatus } from "@/lib/types";
import { formatChips } from "@/lib/format";

export function dailyLabel(
  s: Pick<MyStatus, "dailyClaimedToday" | "nextDailyAmount">,
): string {
  const amount = formatChips(s.nextDailyAmount);
  return s.dailyClaimedToday
    ? `오늘 출석 완료 · 내일 ${amount}칩`
    : `출석하고 ${amount}칩 받기`;
}
