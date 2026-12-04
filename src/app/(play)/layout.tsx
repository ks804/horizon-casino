import { Suspense, type ReactNode } from "react";
import { enforceAccess } from "@/lib/guard";
import { BalanceProvider } from "@/components/BalanceProvider";
import TopBar from "@/components/TopBar";

// Every route under (play) needs a signed-in, onboarded player. The guard runs
// here, but layouts do not re-run on client navigation, so each page also calls
// enforceAccess(<path>). The status lookup is request-cached, so that is free.
async function PlayShell({ children }: { children: ReactNode }) {
  const status = await enforceAccess("/lobby");
  if (!status) return null; // unreachable: enforceAccess redirects signed-out users
  return (
    <BalanceProvider initial={status.balance} version={status.balanceVersion}>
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
