"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GameFrame from "@/components/game/GameFrame";
import BetBar from "@/components/game/BetBar";
import ResultPop from "@/components/game/ResultPop";
import RecentResults from "@/components/game/RecentResults";
import { useBalance } from "@/components/BalanceProvider";
import { describeError, messageFor, needsRefresh } from "@/lib/errors";
import { formatChips, formatMultiplier } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { GameInfo } from "@/games/catalog";
import MinesBoard from "@/games/mines/MinesBoard";
import type { MinesState } from "@/games/mines/types";

type Recent = { label: string; highlight: boolean };

// The bet label may wrap on a narrow screen; the no-break space keeps ◆ on
// the same line as its amount.
const stake = (n: number) => `◆ ${formatChips(n)}`;

// The server already knows the real state; these two mean ours is stale.
const RESYNC_CODES = ["mines_in_progress", "round_not_active"];

export default function MinesGame({
  game,
  minBet,
  maxBet,
  initial,
}: {
  game: GameInfo;
  minBet: number;
  maxBet: number;
  initial: MinesState | null;
}) {
  const router = useRouter();
  const { balance, setBalance } = useBalance();
  const [state, setState] = useState<MinesState | null>(initial);
  const [selectedChip, setSelectedChip] = useState(100);
  const [busy, setBusy] = useState(false);
  const [pendingPayout, setPendingPayout] = useState<number | null>(null);
  const [popKey, setPopKey] = useState("none");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const active = state?.status === "active";
  const overMax = selectedChip > maxBet;
  const insufficient = selectedChip > balance;
  const hint =
    error ??
    (active
      ? null
      : overMax
        ? messageFor("bet_above_max")
        : insufficient
          ? messageFor("insufficient_balance")
          : null);

  function adopt(next: MinesState) {
    setState(next);
    setBalance(next.balance);
    if (next.status === "settled") {
      setPopKey(next.round_id);
      setPendingPayout(next.payout ?? 0);
      setRecent((prev) =>
        [
          {
            label:
              next.outcome === "mine"
                ? "지뢰"
                : formatMultiplier(next.multiplier ?? 0),
            highlight: (next.payout ?? 0) > 0,
          },
          ...prev,
        ].slice(0, 10),
      );
    }
  }

  async function resync(
    supabase: ReturnType<typeof createClient>,
  ): Promise<boolean> {
    const { data, error: rpcError } = await supabase.rpc("mines_current");
    if (rpcError) return false;
    const current = data as MinesState | null;
    setState(current);
    if (current) {
      setBalance(current.balance);
    } else {
      // No round on the server: ours ended elsewhere, so the balance we show
      // may be stale too. A refresh brings the server's balance and version.
      setError(messageFor("round_not_active"));
      router.refresh();
    }
    return true;
  }

  async function call(name: string, args?: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc(name, args);
      if (rpcError) {
        if (RESYNC_CODES.includes(rpcError.message) && (await resync(supabase))) {
          return;
        }
        setError(describeError(rpcError));
        if (needsRefresh(rpcError)) router.refresh();
        return;
      }
      adopt(data as MinesState);
    } catch {
      const offline = navigator.onLine === false;
      setError(offline ? describeError({ message: "", code: "" }) : messageFor(""));
      if (!offline) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const revealedCount = state?.revealed.length ?? 0;
  const start = () => {
    if (insufficient || overMax) return;
    void call("mines_start", { p_amount: selectedChip });
  };
  const cashOut = () => {
    if (state) void call("mines_cashout", { p_round_id: state.round_id });
  };

  return (
    <GameFrame
      game={game}
      board={
        <div className="flex flex-col gap-6">
          <MinesBoard
            state={state}
            busy={busy}
            onReveal={(cell) => {
              if (state) {
                void call("mines_reveal", { p_round_id: state.round_id, p_cell: cell });
              }
            }}
          />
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
          {!active && balance < minBet ? (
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
            betLabel={
              active && state
                ? `베팅 ${stake(state.bet)}${
                    state.next_multiplier !== null
                      ? ` · 다음 ${formatMultiplier(state.next_multiplier)}`
                      : ""
                  }`
                : `베팅 ${stake(selectedChip)}`
            }
            actionLabel={
              !active
                ? "시작하기"
                : revealedCount === 0
                  ? "멈추기"
                  : `멈추기 ◆ ${formatChips(state?.cashout ?? 0)}`
            }
            onAction={active ? cashOut : start}
            busy={busy}
            disabled={active ? revealedCount === 0 : insufficient || overMax}
            chipsDisabled={busy || active}
          />
        </div>
      }
    />
  );
}
