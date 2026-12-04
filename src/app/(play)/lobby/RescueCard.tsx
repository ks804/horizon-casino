"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBalance } from "@/components/BalanceProvider";
import { formatChips } from "@/lib/format";
import { messageFor, needsRefresh } from "@/lib/errors";

const TICK_MS = 15_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, TICK_MS);
  return () => clearInterval(id);
}
// Coarse, stable-between-calls clock. null on the server avoids hydration mismatch.
const getNow = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const getServerNow = () => null;

export default function RescueCard({
  minBet,
  rescueAmount,
  rescueAvailableAt,
}: {
  minBet: number;
  rescueAmount: number;
  rescueAvailableAt: string | null;
}) {
  const router = useRouter();
  const { balance, setBalance } = useBalance();
  const now = useSyncExternalStore(subscribe, getNow, getServerNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Hides the button after a claim until the refreshed cooldown arrives.
  const [claimedFor, setClaimedFor] = useState<string | null | undefined>(
    undefined,
  );

  if (balance >= minBet) return null;

  // The server's rescueAvailable flag is computed at load time with the old
  // balance, so cooldown (from rescueAvailableAt) plus live balance decides.
  const until = rescueAvailableAt ? Date.parse(rescueAvailableAt) : null;
  const minutesLeft =
    until !== null && now !== null ? Math.ceil((until - now) / 60_000) : null;
  const cooling = minutesLeft !== null && minutesLeft > 0;
  const afterClaim =
    claimedFor !== undefined && claimedFor === rescueAvailableAt;

  async function claim() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("claim_rescue");
    setBusy(false);
    if (rpcError) {
      setError(messageFor(rpcError.message));
      if (needsRefresh(rpcError.message)) router.refresh();
      return;
    }
    setBalance((data as { amount: number; balance: number }).balance);
    setClaimedFor(rescueAvailableAt);
    router.refresh();
  }

  // Cooldown is only known after mount (client clock), so render nothing until then.
  if (until !== null && now === null) return null;
  if (afterClaim && !cooling) return null;

  return (
    <div className="flex items-center gap-4 rounded-xl border border-line px-5 py-4">
      {cooling ? (
        <p className="text-sm text-muted">
          {minutesLeft}분 뒤에 받을 수 있어요
        </p>
      ) : (
        <button
          type="button"
          onClick={claim}
          disabled={busy}
          className="rounded-full border border-accent px-6 py-2.5 text-sm text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          구제 칩 {formatChips(rescueAmount)} 받기
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
