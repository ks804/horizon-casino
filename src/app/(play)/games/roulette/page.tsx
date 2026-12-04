import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import { GAMES } from "@/games/catalog";
import RouletteGame from "./RouletteGame";

// Layout checks do not re-run on client navigation, so the page guards itself.
// getMyStatus is request-cached, so this adds no extra RPC.
async function Roulette() {
  const status = await enforceAccess("/games/roulette");
  if (!status) return null; // enforceAccess redirects signed-out users
  return (
    <RouletteGame
      game={GAMES[0]}
      minBet={status.minBet}
      maxBet={status.maxBet}
    />
  );
}

export default function RoulettePage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Roulette />
    </Suspense>
  );
}
