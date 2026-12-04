"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyStatus } from "@/lib/guard";
import { messageFor } from "@/lib/errors";

export type NicknameState = { error?: string; done?: boolean; value?: string };
export type DeleteState = { error?: string };

export async function changeNickname(
  _prev: NicknameState,
  form: FormData,
): Promise<NicknameState> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/login");
  const raw = String(form.get("nickname") ?? "");
  const { error } = await supabase.rpc("change_nickname", {
    p_nickname: raw.trim(),
  });
  if (error) {
    if (error.message === "not_authenticated") redirect("/login");
    // React resets the form after an action, so hand the input back.
    return { error: messageFor(error.message), value: raw };
  }
  refresh();
  return { done: true };
}

export async function deleteAccount(
  _prev: DeleteState,
  form: FormData,
): Promise<DeleteState> {
  const status = await getMyStatus();
  if (!status) redirect("/login");
  if (form.get("confirm") !== status.nickname) {
    return { error: "닉네임을 정확히 입력해 주세요." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    if (error.message === "not_authenticated") redirect("/login");
    return { error: messageFor(error.message) };
  }
  // The DB deletion already removed server sessions; this clears our cookies.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
