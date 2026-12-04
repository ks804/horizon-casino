import { redirect } from "next/navigation";
import { getMyStatus } from "@/lib/guard";
import DailyCard from "./DailyCard";
import RescueCard from "./RescueCard";
import GameTiles from "./GameTiles";

// The (play) layout already enforces access; this reads the same deduplicated status.
export default async function LobbyPage() {
  const status = await getMyStatus();
  if (!status) redirect("/login"); // unreachable behind the layout guard

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <DailyCard
              dailyClaimedToday={status.dailyClaimedToday}
              nextDailyAmount={status.nextDailyAmount}
            />
            <RescueCard
              minBet={status.minBet}
              rescueAvailableAt={status.rescueAvailableAt}
            />
          </div>
          <GameTiles />
        </div>
        <aside
          aria-label="주간 랭킹"
          className="flex min-h-40 flex-col gap-3 rounded-xl border border-line p-5"
        >
          <h2 className="font-mono text-xs tracking-[0.2em] text-accent">
            WEEKLY RANKING
          </h2>
          <p className="text-sm text-muted">주간 랭킹은 곧 열려요</p>
        </aside>
      </div>
    </main>
  );
}
