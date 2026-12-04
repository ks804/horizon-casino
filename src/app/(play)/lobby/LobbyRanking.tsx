import Link from "next/link";
import RankingTable from "@/components/ranking/RankingTable";
import { formatSigned } from "@/lib/format";
import { getWeeklyRanking } from "@/lib/queries";

export default async function LobbyRanking() {
  const ranking = await getWeeklyRanking(5);
  return (
    <>
      <RankingTable
        rows={ranking.top}
        label="이번 주 순위"
        emptyText="이번 주 기록이 아직 없어요."
      />
      {ranking.me && ranking.me.rank > 5 ? (
        <p className="text-sm text-accent">
          내 순위 {ranking.me.rank}위 · ◆ {formatSigned(ranking.me.net)}
        </p>
      ) : null}
      <Link
        href="/ranking"
        className="text-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        전체 랭킹 보기
      </Link>
    </>
  );
}
