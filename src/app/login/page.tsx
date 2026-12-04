import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import LoginButtons from "./LoginButtons";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await enforceAccess("/login");
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col items-center justify-center gap-6 bg-[#050505] px-6 text-[#ece6dc]">
      <h1 className="text-2xl font-semibold text-[#e9c27a]">HORIZON</h1>
      <p className="text-sm text-[#a59c8e]">
        가상 칩으로 즐기는 놀이예요. 실제 돈은 오가지 않아요.
      </p>
      {error === "oauth" && (
        <p role="alert" className="text-sm text-[#e9c27a]">
          로그인에 실패했어요. 다시 시도해 주세요.
        </p>
      )}
      <LoginButtons />
    </main>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-bg" aria-busy="true" />}
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
