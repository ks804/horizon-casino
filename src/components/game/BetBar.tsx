import { formatChips } from "@/lib/format";

export const CHIP_VALUES = [100, 500, 1000, 5000] as const;

type Props = {
  selected: number;
  onSelect(v: number): void;
  betLabel: string;
  actionLabel: string;
  onAction(): void;
  busy: boolean;
  disabled: boolean;
};

export default function BetBar({
  selected,
  onSelect,
  betLabel,
  actionLabel,
  onAction,
  busy,
  disabled,
}: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-8">
      <div className="flex items-center gap-2">
        {CHIP_VALUES.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={selected === v}
            onClick={() => onSelect(v)}
            className={`min-h-11 min-w-12 rounded-full border px-3 font-mono text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
              selected === v
                ? "border-accent bg-accent font-bold text-bg"
                : "border-line text-muted hover:text-fg"
            }`}
          >
            {formatChips(v)}
          </button>
        ))}
      </div>
      <p className="order-last w-full text-center font-mono text-xs text-muted md:order-none md:w-auto md:text-sm">
        {betLabel}
      </p>
      <button
        type="button"
        disabled={disabled || busy}
        aria-busy={busy ? "true" : undefined}
        onClick={onAction}
        className="min-h-11 rounded-full border border-accent px-6 font-serif-ko text-base text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent"
      >
        {actionLabel}
      </button>
    </div>
  );
}
