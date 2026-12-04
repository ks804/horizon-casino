"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBalance } from "@/components/BalanceProvider";
import { dailyLabel } from "@/lib/daily";
import { messageFor, needsRefresh } from "@/lib/errors";
import { formatSigned } from "@/lib/format";

type ClaimResult = { amount: number; streak: number; balance: number };

export default function DailyCard({
  dailyClaimedToday,
  nextDailyAmount,
}: {
  dailyClaimedToday: boolean;
  nextDailyAmount: number;
}) {
  const router = useRouter();
  const { setBalance } = useBalance();
  const [busy, setBusy] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [pop, setPop] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const done = dailyClaimedToday || claimed;
  // Until the refreshed status arrives the "tomorrow" amount is not known yet.
  const label =
    claimed && !dailyClaimedToday
      ? "오늘 출석 완료"
      : dailyLabel({ dailyClaimedToday, nextDailyAmount });

  async function claim() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("claim_daily");
    setBusy(false);
    if (rpcError) {
      setError(messageFor(rpcError.message));
      if (needsRefresh(rpcError.message)) router.refresh();
      return;
    }
    const result = data as ClaimResult;
    setBalance(result.balance);
    setPop(formatSigned(result.amount));
    setClaimed(true);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-4 rounded-xl border border-line px-5 py-4">
      <button
        type="button"
        onClick={claim}
        disabled={done || busy}
        className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-bg transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
      >
        {label}
      </button>
      {pop && (
        <span
          key={pop}
          role="status"
          className="chip-pop font-mono text-sm text-accent"
        >
          {pop}
        </span>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
