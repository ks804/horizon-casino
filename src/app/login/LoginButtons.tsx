"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const btn =
  "w-full rounded-lg border border-line px-4 py-3 text-fg transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";

export default function LoginButtons() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(provider: "google" | "kakao") {
    setPending(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${location.origin}/auth/callback` },
      });
      // On success the browser navigates away, so stay disabled.
      if (oauthError) throw oauthError;
    } catch {
      setPending(false);
      setError("로그인에 실패했어요. 다시 시도해 주세요.");
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <button
        type="button"
        className={btn}
        disabled={pending}
        onClick={() => signIn("google")}
      >
        구글로 계속하기
      </button>
      <button
        type="button"
        className={btn}
        disabled={pending}
        onClick={() => signIn("kakao")}
      >
        카카오로 계속하기
      </button>
      {error ? (
        <p role="alert" className="text-center text-sm text-accent">
          {error}
        </p>
      ) : null}
    </div>
  );
}
