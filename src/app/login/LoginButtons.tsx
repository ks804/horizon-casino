"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const btn =
  "w-full rounded-lg border border-line px-4 py-3 text-fg transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";

export default function LoginButtons() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Coming back from Google with the back button restores this page from the
  // back-forward cache with the pending state frozen in.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setPending(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // Google only: Kakao's developer policy (Art. 3 and Art. 4 item 9) bars
  // casino-themed services from Kakao Login even with play money.
  async function signIn() {
    setPending(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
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
        onClick={signIn}
      >
        구글로 계속하기
      </button>
      {error ? (
        <p role="alert" className="text-center text-sm text-accent">
          {error}
        </p>
      ) : null}
    </div>
  );
}
