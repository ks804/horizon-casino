"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GameFrame from "@/components/game/GameFrame";
import BetBar from "@/components/game/BetBar";
import ResultPop from "@/components/game/ResultPop";
import RecentResults from "@/components/game/RecentResults";
import { useBalance } from "@/components/BalanceProvider";
import { messageFor, needsRefresh } from "@/lib/errors";
import { formatChips } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { GameInfo } from "@/games/catalog";
import RouletteTable from "@/games/roulette/RouletteTable";
import RouletteWheel from "@/games/roulette/RouletteWheel";
import {
  addChip,
  sameTarget,
  totalBet,
  type BetTarget,
  type RouletteBet,
} from "@/games/roulette/table";

const MAX_BETS = 20;

type Round = {
  round_id: string | number;
  result: number;
  payout: number;
  balance: number;
};

type Recent = { label: string; highlight: boolean };

export default function RouletteGame({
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
  const [bets, setBets] = useState<RouletteBet[]>([]);
  const [selectedChip, setSelectedChip] = useState(100);
  const [busy, setBusy] = useState(false);
  const [spinKey, setSpinKey] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const [pendingPayout, setPendingPayout] = useState<number | null>(null);
  const [popKey, setPopKey] = useState("none");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The outcome stays here until the wheel stops, so nothing leaks early.
  const roundRef = useRef<Round | null>(null);
  const mountedRef = useRef(false);

  // The provider outlives this page. If the player leaves mid-spin the round is
  // already settled on the server, so commit the held balance on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const held = roundRef.current;
      if (held) {
        roundRef.current = null;
        setBalance(held.balance);
      }
    };
  }, [setBalance]);

  const total = totalBet(bets);
  const overMax = total > maxBet;
  const insufficient = total > balance;
  const hint =
    error ??
    (overMax
      ? messageFor("bet_above_max")
      : insufficient
        ? messageFor("insufficient_balance")
        : null);
  const disabled = total === 0 || insufficient || overMax;

  function place(target: BetTarget) {
    if (busy) return;
    if (bets.length >= MAX_BETS && !bets.some((b) => sameTarget(b, target))) {
      setError(messageFor("invalid_bets"));
      return;
    }
    setError(null);
    setBets((prev) => addChip(prev, target, selectedChip));
  }

  function clear() {
    setError(null);
    setBets([]);
  }

  async function spin() {
    if (busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("play_roulette", {
        p_bets: bets,
      });
      if (rpcError) {
        setBusy(false);
        setError(messageFor(rpcError.message));
        // Session loss / unknown errors: let the server guard redirect or resync.
        if (needsRefresh(rpcError.message)) router.refresh();
        return;
      }
      const round = data as Round;
      if (!mountedRef.current) {
        setBalance(round.balance);
        return;
      }
      roundRef.current = round;
      setResult(round.result);
      setSpinKey((k) => k + 1);
    } catch {
      setBusy(false);
      setError(messageFor(""));
      router.refresh();
    }
  }

  function onWheelDone() {
    const round = roundRef.current;
    if (!round) return;
    roundRef.current = null;
    setBalance(round.balance);
    setPopKey(String(round.round_id));
    setPendingPayout(round.payout);
    setRecent((prev) =>
      [
        { label: String(round.result), highlight: round.payout > 0 },
        ...prev,
      ].slice(0, 10),
    );
    setBusy(false);
  }

  return (
    <GameFrame
      game={game}
      board={
        <div className="flex flex-col gap-6">
          <RouletteWheel
            result={result}
            spinKey={spinKey}
            onDone={onWheelDone}
          />
          <RouletteTable bets={bets} onPlace={place} disabled={busy} />
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-xs text-muted">
              한 판 베팅 ◆ {formatChips(minBet)} ~ {formatChips(maxBet)}
            </p>
            <button
              type="button"
              onClick={clear}
              disabled={busy || bets.length === 0}
              className="min-h-11 rounded-full border border-line px-5 font-serif-ko text-sm text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              지우기
            </button>
          </div>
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
            betLabel={`베팅 ◆ ${formatChips(total)}`}
            actionLabel="돌리기"
            onAction={spin}
            busy={busy}
            disabled={disabled}
          />
        </div>
      }
    />
  );
}
