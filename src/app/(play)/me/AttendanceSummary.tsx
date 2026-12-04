import Link from "next/link";
import { formatChips } from "@/lib/format";

export default function AttendanceSummary({
  dailyStreak,
  dailyClaimedToday,
  nextDailyAmount,
}: {
  dailyStreak: number;
  dailyClaimedToday: boolean;
  nextDailyAmount: number;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="text-fg">
        {dailyStreak > 0
          ? `연속 ${dailyStreak}일 출석 중`
          : "연속 출석 기록이 없어요."}
      </p>
      {dailyClaimedToday ? (
        <p className="text-muted">
          {`오늘 출석 완료 · 내일 ◆ ${formatChips(nextDailyAmount)}`}
        </p>
      ) : (
        <p className="text-muted">
          {`오늘 출석하면 ◆ ${formatChips(nextDailyAmount)}`}{" "}
          <Link href="/lobby" className="text-accent underline">
            로비에서 받기
          </Link>
        </p>
      )}
    </div>
  );
}
