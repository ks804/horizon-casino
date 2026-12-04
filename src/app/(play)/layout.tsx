import { Suspense, type ReactNode } from "react";
import { enforceAccess } from "@/lib/guard";
import { BalanceProvider } from "@/components/BalanceProvider";
import TopBar from "@/components/TopBar";

// Every route under (play) needs a signed-in, onboarded player. The guard runs
// here once, so pages below must not call enforceAccess again.
async function PlayShell({ children }: { children: ReactNode }) {
  const status = await enforceAccess("/lobby");
  if (!status) return null; // unreachable: enforceAccess redirects signed-out users
  return (
    <BalanceProvider initial={status.balance}>
      <TopBar />
      {children}
    </BalanceProvider>
  );
}

export default function PlayLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-bg" aria-busy="true" />}
    >
      <PlayShell>{children}</PlayShell>
    </Suspense>
  );
}
