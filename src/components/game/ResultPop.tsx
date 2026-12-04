"use client";

import { useEffect, useState } from "react";
import { formatSigned } from "@/lib/format";

const SHOW_MS = 1600;

/**
 * Render with `key={roundId}` so every round remounts and shows, even when
 * two consecutive results are identical.
 */
export default function ResultPop({ payout }: { payout: number | null }) {
  const [dismissed, setDismissed] = useState<number | null>(null);

  useEffect(() => {
    if (payout === null) return;
    const t = setTimeout(() => setDismissed(payout), SHOW_MS);
    return () => clearTimeout(t);
  }, [payout]);

  if (payout === null || dismissed === payout) return null;

  return (
    <div
      role="status"
      className="result-pop pointer-events-none text-center"
    >
      {payout > 0 ? (
        <span className="font-serif-en text-6xl font-bold text-accent md:text-7xl">
          {formatSigned(payout)}
        </span>
      ) : (
        <span className="font-serif-ko text-2xl text-muted">다음 기회에</span>
      )}
    </div>
  );
}
