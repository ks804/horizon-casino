"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GameFrame from "@/components/game/GameFrame";
import BetBar from "@/components/game/BetBar";
import ResultPop from "@/components/game/ResultPop";
import RecentResults from "@/components/game/RecentResults";
import { useHeldRound } from "@/components/game/useHeldRound";
import { useBalance } from "@/components/BalanceProvider";
import { describeError, messageFor, needsRefresh } from "@/lib/errors";
import { formatChips, formatMultiplier } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { GameInfo } from "@/games/catalog";
import PlinkoBoard from "@/games/plinko/PlinkoBoard";

type Round = {
  round_id: string | number;
  path: number[];
  slot: number;
  payout: number;
  multiplier: number;
  balance: number;
};

// `bet` is the chip sent with this round, kept so the highlight never reads
// the chip selected at landing time.
type HeldRound = Round & { bet: number };

type Recent = { label: string; highlight: boolean };

export default function PlinkoGame({
  game,
  minBet,
  maxBet,
}: {
  game: GameInfo;
  minBet: number;
  maxBet: number;
}) {
  const router = useRouter();
  const { balance, setBalance } = useBalance();
  const [selectedChip, setSelectedChip] = useState(100);
  const [busy, setBusy] = useState(false);
  const [dropKey, setDropKey] = useState(0);
  const [path, setPath] = useState<number[] | null>(null);
  const [pendingPayout, setPendingPayout] = useState<number | null>(null);
  const [popKey, setPopKey] = useState("none");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The outcome is held until the ball lands, so nothing leaks early.
  const { hold, release } = useHeldRound<HeldRound>();

  const overMax = selectedChip > maxBet;
  const insufficient = selectedChip > balance;
  const hint =
    error ??
    (overMax
      ? messageFor("bet_above_max")
      : insufficient
        ? messageFor("insufficient_balance")
        : null);
  const disabled = insufficient || overMax;

  async function drop() {
    if (busy || disabled) return;
    setBusy(true);
    setError(null);
    const bet = selectedChip;
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("play_plinko", {
        p_amount: bet,
      });
      if (rpcError) {
        setBusy(false);
        setError(describeError(rpcError));
        // Session loss / unknown errors: let the server guard redirect or resync.
        if (needsRefresh(rpcError)) router.refresh();
        return;
      }
      const round = data as Round;
      // Hidden or gone by now: committed already, nothing left to animate.
      if (!hold({ ...round, bet })) {
        setBusy(false);
        return;
      }
      setPath(round.path);
      setDropKey((k) => k + 1);
    } catch {
      setBusy(false);
      const offline = navigator.onLine === false;
      setError(offline ? describeError({ message: "", code: "" }) : messageFor(""));
      if (!offline) router.refresh();
    }
  }

  function onLanded() {
    // Always unlock: a round cut short by leaving was committed on hide.
    setBusy(false);
    const round = release();
    if (!round) return;
    setBalance(round.balance);
    setPopKey(String(round.round_id));
    setPendingPayout(round.payout);
    setRecent((prev) =>
      [
        {
          label: formatMultiplier(round.multiplier),
          highlight: round.payout > round.bet,
        },
        ...prev,
      ].slice(0, 10),
    );
  }

  return (
    <GameFrame
      game={game}
      board={
        <div className="flex flex-col gap-6">
          <PlinkoBoard path={path} dropKey={dropKey} onLanded={onLanded} />
          <p className="font-mono text-xs text-muted">
            한 판 베팅 ◆ {formatChips(minBet)} ~ {formatChips(maxBet)}
          </p>
        </div>
      }
      recent={<RecentResults items={recent} />}
      pop={<ResultPop key={popKey} payout={pendingPayout} />}
      betBar={
        <div>
          {hint ? (
            <p
              role="alert"
              className="px-4 pt-2 text-center font-serif-ko text-sm text-accent sm:px-8"
            >
              {hint}
            </p>
          ) : null}
          {balance < minBet ? (
            <p className="px-4 pt-1 text-center font-serif-ko text-sm sm:px-8">
              <Link
                href="/lobby"
                className="text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
              >
                로비에서 구제 칩 받기
              </Link>
            </p>
          ) : null}
          <BetBar
            selected={selectedChip}
            onSelect={setSelectedChip}
            betLabel={`베팅 ◆ ${formatChips(selectedChip)}`}
            actionLabel="떨어뜨리기"
            onAction={drop}
            busy={busy}
            disabled={disabled}
            chipsDisabled={busy}
          />
        </div>
      }
    />
  );
}
