import { formatChips, formatKstDateTime, formatSigned } from "@/lib/format";
import { ledgerLabel } from "@/lib/ledger";
import type { ChipHistoryRow } from "@/lib/queries";

export default function ChipHistory({ rows }: { rows: ChipHistoryRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">아직 칩 변동이 없어요.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <ul
        aria-label="칩 변동 내역"
        className="flex flex-col divide-y divide-line"
      >
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm"
          >
            <span className="min-w-0 text-fg">
              {ledgerLabel(r.kind, r.game)}
            </span>
            <span className="tabular-nums text-fg">
              ◆ {formatSigned(r.amount)}
            </span>
            <span className="text-xs text-muted">
              {formatKstDateTime(r.createdAt)}
            </span>
            <span className="text-xs tabular-nums text-muted">
              잔액 ◆ {formatChips(r.balanceAfter)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">최근 50건까지 보여요.</p>
    </div>
  );
}
