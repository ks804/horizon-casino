import { Suspense } from "react";
import RankingTable from "@/components/ranking/RankingTable";
import { enforceAccess } from "@/lib/guard";
import { formatSigned, formatWeekRange } from "@/lib/format";
import { getWeeklyRanking } from "@/lib/queries";

async function Ranking() {
  const status = await enforceAccess("/ranking");
  if (!status) return null; // enforceAccess redirects signed-out users
  const ranking = await getWeeklyRanking(100);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif-ko text-3xl text-fg">주간 랭킹</h1>
        <p className="text-sm text-accent">
          이번 주 · {formatWeekRange(ranking.weekStart)}
        </p>
        <p className="text-sm text-muted">
          이번 주에 끝난 판의 받은 칩 − 건 칩으로 순위를 매겨요. 출석·구제 칩은
          세지 않고, 월요일 0시(한국 시간)에 새로 시작해요.
        </p>
      </header>
      <section
        aria-label="내 순위"
        className="rounded-xl border border-line p-4 text-sm text-fg"
      >
        {ranking.me
          ? `내 순위 ${ranking.me.rank}위 · ◆ ${formatSigned(ranking.me.net)}`
          : "이번 주에 끝난 판이 아직 없어요."}
      </section>
      <RankingTable
        rows={ranking.top}
        label="이번 주 순위"
        emptyText="이번 주 기록이 아직 없어요."
      />
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">
          지난주 상위 10명 · {formatWeekRange(ranking.lastWeek.weekStart)}
        </h2>
        <RankingTable
          rows={ranking.lastWeek.top}
          label="지난주 순위"
          emptyText="지난주 기록이 없어요."
        />
      </section>
    </main>
  );
}

export default function RankingPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Ranking />
    </Suspense>
  );
}
