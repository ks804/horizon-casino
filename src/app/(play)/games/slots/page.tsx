import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import { gameBySlug } from "@/games/catalog";
import SlotsGame from "./SlotsGame";

// Layout checks do not re-run on client navigation, so the page guards itself.
// getMyStatus is request-cached, so this adds no extra RPC.
async function Slots() {
  const status = await enforceAccess("/games/slots");
  if (!status) return null; // enforceAccess redirects signed-out users
  return (
    <SlotsGame
      game={gameBySlug("slots")}
      minBet={status.minBet}
      maxBet={status.maxBet}
    />
  );
}

export default function SlotsPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Slots />
    </Suspense>
  );
}
