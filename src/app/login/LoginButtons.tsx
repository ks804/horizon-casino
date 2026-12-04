"use client";

import { createClient } from "@/lib/supabase/client";

const btn =
  "w-full rounded-lg border border-[#1c1915] px-4 py-3 text-[#ece6dc] transition-colors hover:border-[#e9c27a] hover:text-[#e9c27a]";

export default function LoginButtons() {
  async function signIn(provider: "google" | "kakao") {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <button type="button" className={btn} onClick={() => signIn("google")}>
        구글로 계속하기
      </button>
      <button type="button" className={btn} onClick={() => signIn("kakao")}>
        카카오로 계속하기
      </button>
    </div>
  );
}
