import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import { gameBySlug } from "@/games/catalog";
import PlinkoGame from "./PlinkoGame";

// Layout checks do not re-run on client navigation, so the page guards itself.
// getMyStatus is request-cached, so this adds no extra RPC.
async function Plinko() {
  const status = await enforceAccess("/games/plinko");
  if (!status) return null; // enforceAccess redirects signed-out users
  return (
    <PlinkoGame
      game={gameBySlug("plinko")}
      minBet={status.minBet}
      maxBet={status.maxBet}
    />
  );
}

export default function PlinkoPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Plinko />
    </Suspense>
  );
}
