"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="ko">
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-bg px-6 text-center text-fg">
          <p className="font-serif-ko text-lg">
            문제가 생겼어요. 잠시 후 다시 시도해 주세요.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="min-h-11 rounded-full border border-accent px-8 text-sm text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            다시 시도
          </button>
          {/* No root layout here, so a plain anchor does a full reload. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="text-sm text-muted underline underline-offset-4 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            처음으로
          </a>
        </main>
      </body>
    </html>
  );
}
