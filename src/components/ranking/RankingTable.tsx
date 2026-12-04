import { formatSigned } from "@/lib/format";
import { DELETED_NAME, type RankRow } from "@/lib/ranking";

export default function RankingTable({
  rows,
  label,
  emptyText,
}: {
  rows: RankRow[];
  label: string;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">{emptyText}</p>;
  }
  return (
    <ol aria-label={label} className="flex flex-col divide-y divide-line">
      {rows.map((r) => (
        <li
          key={r.rank}
          aria-current={r.me ? "true" : undefined}
          className={`flex items-baseline gap-3 py-2 text-sm ${
            r.me ? "text-accent" : "text-fg"
          }`}
        >
          <span className="w-10 shrink-0 tabular-nums">{r.rank}위</span>
          <span className="min-w-0 flex-1 truncate">
            {r.nickname ?? DELETED_NAME}
          </span>
          {r.me ? <span className="shrink-0">(나)</span> : null}
          <span className="shrink-0 tabular-nums">◆ {formatSigned(r.net)}</span>
        </li>
      ))}
    </ol>
  );
}
