"use client";

import { catchError, type ErrorInfo } from "next/error";

// A failing ranking must not replace the whole lobby with the page-level
// error screen; only the ranking card shows the fallback.
function RankingFallback(_props: object, { retry }: ErrorInfo) {
  return (
    <>
      <p className="text-sm text-muted">랭킹을 불러오지 못했어요.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="self-start rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        다시 시도
      </button>
    </>
  );
}

export default catchError(RankingFallback);
