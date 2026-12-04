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
  chipsDisabled?: boolean;
};

export default function BetBar({
  selected,
  onSelect,
  betLabel,
  actionLabel,
  onAction,
  busy,
  disabled,
  chipsDisabled = false,
}: Props) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:px-8 md:flex-row md:items-center md:justify-between md:gap-3">
      <div
        role="group"
        aria-label="칩 선택"
        className="flex items-center justify-center gap-2 md:justify-start"
      >
        {CHIP_VALUES.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={selected === v}
            disabled={chipsDisabled}
            onClick={() => onSelect(v)}
            className={`min-h-11 min-w-12 rounded-full border px-3 font-mono text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 ${
              selected === v
                ? "border-accent bg-accent font-bold text-bg"
                : "border-line text-muted hover:text-fg"
            }`}
          >
            {formatChips(v)}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 md:contents">
        <p className="font-mono text-xs text-muted md:text-sm">{betLabel}</p>
        <button
          type="button"
          disabled={disabled || busy}
          aria-busy={busy ? "true" : undefined}
          onClick={onAction}
          className="min-h-11 shrink-0 rounded-full border border-accent px-4 font-serif-ko text-base whitespace-nowrap text-accent transition-colors hover:bg-accent hover:text-bg focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent sm:px-6"
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
