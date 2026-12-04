import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { enforceAccess } from "@/lib/guard";
import OnboardingForm from "./OnboardingForm";

async function OnboardingContent() {
  await enforceAccess("/onboarding");
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col items-center justify-center gap-6 bg-bg px-6 text-fg">
      <h1 className="text-2xl font-semibold text-accent">환영해요</h1>
      <OnboardingForm />
      <form action={signOut}>
        <button
          type="submit"
          className="min-h-11 rounded-full border border-line px-5 text-sm text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          다른 계정으로 로그인
        </button>
      </form>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-bg" aria-busy="true" />}
    >
      <OnboardingContent />
    </Suspense>
  );
}
