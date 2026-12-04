"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { messageFor } from "@/lib/errors";

export type OnboardingState = {
  error?: string;
  values?: { nickname: string; age: boolean; terms: boolean };
};

export async function completeOnboarding(
  _prev: OnboardingState,
  form: FormData,
): Promise<OnboardingState> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/login");
  const nickname = String(form.get("nickname") ?? "");
  const age = form.get("age") === "on";
  const terms = form.get("terms") === "on";
  const { error } = await supabase.rpc("complete_onboarding", {
    p_nickname: nickname.trim(),
    p_age_confirmed: age,
    p_terms_agreed: terms,
  });
  if (error) {
    if (error.message === "already_onboarded") redirect("/lobby");
    if (error.message === "not_authenticated") redirect("/login");
    // Claims were verified above, so other unknown errors are most likely
    // transient: show the fallback message and keep the user on the form.
    // React resets the form after an action, so hand the input back.
    return { error: messageFor(error.message), values: { nickname, age, terms } };
  }
  redirect("/lobby");
}
