import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import OnboardingForm from "./OnboardingForm";

async function OnboardingContent() {
  await enforceAccess("/onboarding");
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col items-center justify-center gap-6 bg-[#050505] px-6 text-[#ece6dc]">
      <h1 className="text-2xl font-semibold text-[#e9c27a]">환영해요</h1>
      <OnboardingForm />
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
