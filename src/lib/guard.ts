import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveAccess } from "@/lib/routing";
import { toMyStatus, type MyStatus, type MyStatusRow } from "@/lib/types";

/**
 * Status of the signed-in user, or null when signed out.
 * Deduplicated per request, so the layout guard and a page can both call it
 * without a second `get_my_status` round trip.
 */
export const getMyStatus = cache(async (): Promise<MyStatus | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) return null;

  const { data, error } = await supabase.rpc("get_my_status");
  if (error) {
    if (error.message === "not_authenticated") return null;
    throw new Error(error.message);
  }
  return toMyStatus(data as MyStatusRow);
});

/** Looks up the user and status, redirects per `resolveAccess`, returns status when signed in. */
export async function enforceAccess(path: string): Promise<MyStatus | null> {
  const status = await getMyStatus();
  const target = resolveAccess({
    path,
    signedIn: status !== null,
    onboarded: status?.onboarded ?? false,
  });
  if (target) redirect(target);
  return status;
}
