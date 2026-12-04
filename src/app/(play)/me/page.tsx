import { Suspense } from "react";
import { enforceAccess } from "@/lib/guard";
import { getChipHistory, getGameStats } from "@/lib/queries";
import AttendanceSummary from "./AttendanceSummary";
import ChipHistory from "./ChipHistory";
import DeleteAccount from "./DeleteAccount";
import GameStats from "./GameStats";
import NicknameForm from "./NicknameForm";

async function Me() {
  const status = await enforceAccess("/me");
  if (!status) return null; // enforceAccess redirects signed-out users
  const nickname = status.nickname;
  if (!nickname) return null; // enforceAccess redirects users not onboarded yet
  const [stats, history] = await Promise.all([
    getGameStats(),
    getChipHistory(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif-ko text-3xl text-fg">내 정보</h1>
        <p className="text-sm text-accent">{status.nickname}</p>
      </header>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">출석 현황</h2>
        <AttendanceSummary
          dailyStreak={status.dailyStreak}
          dailyClaimedToday={status.dailyClaimedToday}
          nextDailyAmount={status.nextDailyAmount}
        />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">게임 전적</h2>
        <GameStats stats={stats} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">칩 변동 내역</h2>
        <ChipHistory rows={history} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">닉네임 변경</h2>
        <NicknameForm
          nickname={nickname}
          changeableAt={status.nicknameChangeableAt}
        />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-accent">회원 탈퇴</h2>
        <DeleteAccount nickname={nickname} />
      </section>
    </main>
  );
}

export default function MePage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen flex-1 bg-bg" aria-busy="true" />}
    >
      <Me />
    </Suspense>
  );
}
