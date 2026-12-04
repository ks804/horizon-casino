"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type BalanceContextValue = {
  balance: number;
  setBalance: (n: number) => void;
};

const BalanceContext = createContext<BalanceContextValue | null>(null);

export function BalanceProvider({
  initial,
  version,
  children,
}: {
  initial: number;
  version: number;
  children: ReactNode;
}) {
  const [balance, setBalance] = useState(initial);
  // Adopt the server value only when its ledger version changes (for example
  // after router.refresh()); the same number under a new version still counts.
  const [seenVersion, setSeenVersion] = useState(version);
  if (version !== seenVersion) {
    setSeenVersion(version);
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
