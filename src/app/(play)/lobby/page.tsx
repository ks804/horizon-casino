import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import DailyCard from "./DailyCard";
import RescueCard from "./RescueCard";
import GameTiles from "./GameTiles";
import LobbyRanking from "./LobbyRanking";
import RankingBoundary from "./RankingBoundary";

// Layout checks do not re-run on client navigation, so each page guards itself.
// getMyStatus is request-cached, so this adds no extra RPC.
async function Lobby() {
  const status = await enforceAccess("/lobby");
  if (!status) return null; // enforceAccess redirects signed-out users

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
              rescueAmount={status.rescueAmount}
              rescueAvailableAt={status.rescueAvailableAt}
            />
          </div>
          <GameTiles />
        </div>
        <aside
          aria-label="주간 랭킹"
          className="flex min-h-40 flex-col gap-3 rounded-xl border border-line p-5"
        >
          <h2 className="text-sm font-semibold text-accent">주간 랭킹</h2>
          <Suspense
            fallback={
              <p className="text-sm text-muted">랭킹을 불러오는 중이에요.</p>
            }
          >
            <RankingBoundary>
              <LobbyRanking />
            </RankingBoundary>
          </Suspense>
        </aside>
      </div>
    </main>
  );
}

export default function LobbyPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Lobby />
    </Suspense>
  );
}
