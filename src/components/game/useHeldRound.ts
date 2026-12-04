"use client";

import { useCallback, useEffect, useRef } from "react";
import { useBalance } from "@/components/BalanceProvider";

/**
 * Holds a settled round until its animation ends, so the balance never leaks
 * early. The provider outlives the page: if the player leaves mid-animation the
 * round is already settled on the server, so the held balance is committed on
 * unmount, and a round that arrives after unmount is committed immediately.
 */
export function useHeldRound<T extends { balance: number }>(): {
  hold(round: T): void;
  release(): T | null;
} {
  const { setBalance } = useBalance();
  const heldRef = useRef<T | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const held = heldRef.current;
      if (held) {
        heldRef.current = null;
        setBalance(held.balance);
      }
    };
  }, [setBalance]);

  const hold = useCallback(
    (round: T) => {
      if (!mountedRef.current) {
        setBalance(round.balance);
        return;
      }
      heldRef.current = round;
    },
    [setBalance],
  );

  const release = useCallback(() => {
    const held = heldRef.current;
    heldRef.current = null;
    return held;
  }, []);

  return { hold, release };
}
