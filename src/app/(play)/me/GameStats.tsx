import { gameBySlug } from "@/games/catalog";
import { formatChips, formatMultiplier, formatSigned } from "@/lib/format";
import type { GameStat } from "@/lib/queries";

export default function GameStats({ stats }: { stats: GameStat[] }) {
  return (
    <ul aria-label="게임 전적" className="flex flex-col divide-y divide-line">
      {stats.map((s) => (
        <li
          key={s.game}
          className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-sm text-fg sm:flex-nowrap"
        >
          <span className="w-16 shrink-0 font-semibold">
            {gameBySlug(s.game).titleKo}
          </span>
          <span className="w-14 shrink-0 tabular-nums">{s.rounds}판</span>
          <span className="tabular-nums text-muted">
            건 칩 ◆ {formatChips(s.wagered)}
          </span>
          <span className="tabular-nums text-muted">
            받은 칩 ◆ {formatChips(s.returned)}
          </span>
          <span className="tabular-nums">순수익 ◆ {formatSigned(s.net)}</span>
          <span className="tabular-nums text-accent sm:ml-auto">
            {s.bestMultiplier === null
              ? "–"
              : `최고 ${formatMultiplier(s.bestMultiplier)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
