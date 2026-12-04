import type { MinesState } from "./types";

const SIZE = 5;

type Kind = "hidden" | "safe" | "mine" | "hit";

function Glyph({ kind }: { kind: Kind }) {
  if (kind === "safe") {
    return (
      <svg viewBox="0 0 24 24" className="size-5 text-accent" aria-hidden="true">
        <path d="M12 3l7 9-7 9-7-9z" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "mine" || kind === "hit") {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="5" fill="currentColor" />
        <path
          d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return null;
}

const SKIN: Record<Kind, string> = {
  hidden: "border-line bg-bg hover:border-accent",
  safe: "border-accent/60 bg-bg text-accent",
  mine: "border-line bg-bg text-muted",
  hit: "border-accent bg-accent text-bg",
};

const SUFFIX: Record<Kind, string> = {
  hidden: "",
  safe: " 안전",
  mine: " 지뢰",
  hit: " 터진 지뢰",
};

export default function MinesBoard({
  state,
  onReveal,
  disabled,
}: {
  state: MinesState | null;
  onReveal(cell: number): void;
  disabled: boolean;
}) {
  const revealed = new Set(state?.revealed ?? []);
  const mines = new Set(state?.mines ?? []);
  const live = state?.status === "active";

  return (
    <div className="mx-auto grid w-full max-w-sm grid-cols-5 gap-2">
      {Array.from({ length: SIZE * SIZE }, (_, cell) => {
        const kind: Kind =
          state?.hit === cell
            ? "hit"
            : revealed.has(cell)
              ? "safe"
              : mines.has(cell)
                ? "mine"
                : "hidden";
        const name = `${Math.floor(cell / SIZE) + 1}행 ${(cell % SIZE) + 1}열${SUFFIX[kind]}`;
        return (
          <button
            key={cell}
            type="button"
            aria-label={name}
            disabled={disabled || !live || kind !== "hidden"}
            onClick={() => onReveal(cell)}
            className={`flex aspect-square min-h-11 min-w-11 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed ${SKIN[kind]}`}
          >
            <Glyph kind={kind} />
          </button>
        );
      })}
    </div>
  );
}
