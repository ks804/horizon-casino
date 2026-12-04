"use client";

import { formatChips } from "@/lib/format";
import { colorOf, sameTarget, type BetTarget, type RouletteBet } from "./table";
import { POCKET_COLORS } from "./wheel";

type Props = {
  bets: RouletteBet[];
  onPlace(target: BetTarget): void;
  disabled: boolean;
};

const OUTSIDE: { label: string; target: BetTarget }[] = [
  { label: "1–18", target: { type: "low" } },
  { label: "짝", target: { type: "even" } },
  { label: "빨강", target: { type: "red" } },
  { label: "검정", target: { type: "black" } },
  { label: "홀", target: { type: "odd" } },
  { label: "19–36", target: { type: "high" } },
];

const NUMBERS = Array.from({ length: 36 }, (_, i) => i + 1);

const CELL =
  "relative flex min-h-11 items-center justify-center border border-line font-mono text-sm text-fg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60";

export default function RouletteTable({ bets, onPlace, disabled }: Props) {
  function cell(label: string, target: BetTarget, extra = "", bg?: string) {
    const bet = bets.find((b) => sameTarget(b, target));
    return (
      <button
        key={label}
        type="button"
        disabled={disabled}
        onClick={() => onPlace(target)}
        style={bg ? { backgroundColor: bg } : undefined}
        className={`${CELL} ${extra}`}
      >
        {label}
        {bet ? (
          <span className="absolute -top-1 -right-1 rounded-full bg-accent px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-bg">
            <span className="sr-only">베팅 </span>
            {formatChips(bet.amount)}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Phone: 12 rows x 3 columns. md and up: 3 rows x 12 columns, 3 on top. */}
      <div className="grid grid-cols-3 gap-1 md:grid-cols-12">
        {cell(
          "0",
          { type: "number", number: 0 },
          "col-span-3 md:col-span-12",
          POCKET_COLORS.green,
        )}
        {NUMBERS.map((n) => {
          const col = Math.floor((n - 1) / 3) + 1;
          const row = 3 - ((n - 1) % 3);
          return (
            <div
              key={n}
              className="contents md:[&>button]:[grid-column:var(--c)] md:[&>button]:[grid-row:var(--r)]"
              style={{ "--c": col, "--r": row + 1 } as React.CSSProperties}
            >
              {cell(
                String(n),
                { type: "number", number: n },
                "",
                POCKET_COLORS[colorOf(n)],
              )}
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-1 md:grid-cols-6">
        {OUTSIDE.map((o) =>
          cell(
            o.label,
            o.target,
            "font-serif-ko",
            o.target.type === "red"
              ? POCKET_COLORS.red
              : o.target.type === "black"
                ? POCKET_COLORS.black
                : undefined,
          ),
        )}
      </div>
    </div>
  );
}
