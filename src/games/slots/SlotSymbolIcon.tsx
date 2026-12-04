import { SLOT_NAMES, type SlotSymbol } from "./rules";

// Hand-drawn 40x40 glyphs; theme colours only.
function Glyph({ symbol }: { symbol: SlotSymbol }) {
  switch (symbol) {
    case "star":
      return (
        <polygon
          points="20,4 24.7,14.5 36,15.7 27.5,23.3 30,34.5 20,28.7 10,34.5 12.5,23.3 4,15.7 15.3,14.5"
          className="fill-accent"
        />
      );
    case "planet":
      return (
        <>
          <circle cx={20} cy={20} r={9} className="fill-fg" />
          <ellipse
            cx={20}
            cy={20}
            rx={16}
            ry={5}
            transform="rotate(-20 20 20)"
            className="fill-none stroke-accent"
            strokeWidth={2}
          />
        </>
      );
    case "moon":
      return (
        <path
          d="M26 5 A15 15 0 1 0 35 26 A12 12 0 0 1 26 5 Z"
          className="fill-fg"
        />
      );
    case "comet":
      return (
        <>
          <path d="M6 34 L24 16 L28 20 Z" className="fill-muted" />
          <path d="M4 26 L22 14 L26 18 Z" className="fill-line" />
          <circle cx={28} cy={14} r={7} className="fill-accent" />
        </>
      );
    case "galaxy":
      return (
        <>
          <path
            d="M20 20 m0 -3 a3 3 0 0 1 3 3 a8 8 0 0 1 -8 8 a13 13 0 0 1 -13 -13 a17 17 0 0 1 17 -17"
            className="fill-none stroke-accent"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <path
            d="M20 20 m0 3 a3 3 0 0 1 -3 -3 a8 8 0 0 1 8 -8 a13 13 0 0 1 13 13 a17 17 0 0 1 -17 17"
            className="fill-none stroke-fg"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </>
      );
    case "blackhole":
      return (
        <>
          <circle
            cx={20}
            cy={20}
            r={15}
            className="fill-none stroke-accent"
            strokeWidth={2}
            strokeDasharray="6 3"
          />
          <circle cx={20} cy={20} r={9} className="fill-bg stroke-fg" strokeWidth={2} />
          <circle cx={20} cy={20} r={4} className="fill-line" />
        </>
      );
  }
}

export default function SlotSymbolIcon({
  symbol,
  className = "h-full w-full",
}: {
  symbol: SlotSymbol;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      role="img"
      aria-label={SLOT_NAMES[symbol]}
      className={className}
    >
      <Glyph symbol={symbol} />
    </svg>
  );
}
