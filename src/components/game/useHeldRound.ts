"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import { useBalance } from "@/components/BalanceProvider";

/**
 * Holds a settled round until its animation ends, so the balance never leaks
 * early. The provider outlives the page, and with cacheComponents a page is
 * hidden (not unmounted) on navigation, then shown again or evicted. If the
 * player leaves mid-animation the round is already settled on the server, so
 * the held balance is committed on hide or unmount, and a round that arrives
 * while hidden or after unmount is committed immediately: `hold` then returns
 * false, meaning there is nothing left to animate.
 */
export function useHeldRound<T extends { balance: number }>(): {
  hold(round: T): boolean;
  release(): T | null;
} {
  const { setBalance } = useBalance();
  const heldRef = useRef<T | null>(null);
  // True while mounted and shown; effects are torn down on hide as on unmount.
  // A layout effect flips it inside the commit that hides or shows the page,
  // so a round landing before passive effects run is never held while hidden
  // (to replay on return) or committed unanimated while visible.
  const shownRef = useRef(false);

  useLayoutEffect(() => {
    shownRef.current = true;
    return () => {
      shownRef.current = false;
      const held = heldRef.current;
      if (held) {
        heldRef.current = null;
        setBalance(held.balance);
      }
    };
  }, [setBalance]);

  const hold = useCallback(
    (round: T) => {
      if (!shownRef.current) {
        setBalance(round.balance);
        return false;
      }
      heldRef.current = round;
      return true;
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
