import type { ReactNode } from "react";
import type { GameInfo } from "@/games/catalog";

type Props = {
  game: GameInfo;
  board: ReactNode;
  recent: ReactNode;
  betBar: ReactNode;
  pop: ReactNode;
};

export default function GameFrame({ game, board, recent, betBar, pop }: Props) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(12rem+env(safe-area-inset-bottom))] sm:px-8 md:pb-32">
      <header className="mb-6">
        <h1 className="font-serif-en text-4xl text-fg md:text-6xl">
          {game.titleEn}
        </h1>
        <p className="mt-1 font-mono text-sm text-muted">
          {game.titleKo}
          {game.maxMultiplier ? ` · 최대 ${game.maxMultiplier}` : ""}
        </p>
        <p className="mt-2 font-serif-ko text-sm text-muted">{game.rule}</p>
      </header>
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <div className="relative min-w-0 flex-1">
          {board}
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            {/* Persistent live region: stays mounted so announcements are reliable. */}
            <div role="status" aria-live="polite">
              {pop}
            </div>
          </div>
        </div>
        <aside className="md:w-48 md:shrink-0">{recent}</aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {betBar}
      </div>
    </div>
  );
}
