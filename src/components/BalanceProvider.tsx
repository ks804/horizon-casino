"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type BalanceContextValue = {
  balance: number;
  setBalance: (n: number) => void;
};

const BalanceContext = createContext<BalanceContextValue | null>(null);

export function BalanceProvider({
  initial,
  children,
}: {
  initial: number;
  children: ReactNode;
}) {
  const [balance, setBalance] = useState(initial);
  // Adopt a new server value (for example after router.refresh()).
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setBalance(initial);
  }

  return (
    <BalanceContext.Provider value={{ balance, setBalance }}>
      {children}
    </BalanceContext.Provider>
  );
}

export function useBalance(): BalanceContextValue {
  const ctx = useContext(BalanceContext);
  if (!ctx) throw new Error("useBalance must be used inside BalanceProvider");
  return ctx;
}
