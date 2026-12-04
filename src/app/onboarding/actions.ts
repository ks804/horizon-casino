"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { messageFor, needsRefresh } from "@/lib/errors";

export async function completeOnboarding(
  _prev: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/login");
  const { error } = await supabase.rpc("complete_onboarding", {
    p_nickname: String(form.get("nickname") ?? "").trim(),
    p_age_confirmed: form.get("age") === "on",
    p_terms_agreed: form.get("terms") === "on",
  });
  if (error) {
    if (error.message === "already_onboarded") redirect("/lobby");
    // Session loss or an unexpected error: the page guard decides where to go.
    if (needsRefresh(error.message)) redirect("/login");
    return { error: messageFor(error.message) };
  }
  redirect("/lobby");
}
