"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { messageFor } from "@/lib/errors";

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
    if (error.message === "not_authenticated") redirect("/login");
    // Claims were verified above, so other unknown errors are most likely
    // transient: show the fallback message and keep the user on the form.
    return { error: messageFor(error.message) };
  }
  redirect("/lobby");
}
