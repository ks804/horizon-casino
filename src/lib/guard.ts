import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveAccess } from "@/lib/routing";
import { toMyStatus, type MyStatus, type MyStatusRow } from "@/lib/types";

/** Looks up the user and status, redirects per `resolveAccess`, returns status when signed in. */
export async function enforceAccess(path: string): Promise<MyStatus | null> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const signedIn = !!claimsData?.claims;

  let status: MyStatus | null = null;
  if (signedIn) {
    const { data, error } = await supabase.rpc("get_my_status");
    if (error) {
      if (error.message !== "not_authenticated") throw new Error(error.message);
    } else {
      status = toMyStatus(data as MyStatusRow);
    }
  }

  const target = resolveAccess({
    path,
    signedIn: status !== null,
    onboarded: status?.onboarded ?? false,
  });
  if (target) redirect(target);
  return status;
}
