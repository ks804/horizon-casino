import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import { createClient } from "@/lib/supabase/server";
import { gameBySlug } from "@/games/catalog";
import type { MinesState } from "@/games/mines/types";
import MinesGame from "./MinesGame";

// Layout checks do not re-run on client navigation, so the page guards itself.
async function Mines() {
  const status = await enforceAccess("/games/mines");
  if (!status) return null; // enforceAccess redirects signed-out users
  // An unfinished round survives a reload; hand it to the client to resume.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mines_current");
  if (error) throw new Error(`mines_current failed: ${error.message}`);
  return (
    <MinesGame
      game={gameBySlug("mines")}
      minBet={status.minBet}
      maxBet={status.maxBet}
      initial={data as MinesState | null}
    />
  );
}

export default function MinesPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Mines />
    </Suspense>
  );
}
