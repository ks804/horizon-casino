import { formatMultiplier } from "@/lib/format";
import SlotSymbolIcon from "./SlotSymbolIcon";
import {
  SLOT_THREE_OF_A_KIND,
  SLOT_TWO_STARS,
  type SlotSymbol,
} from "./rules";

const ORDER = (Object.keys(SLOT_THREE_OF_A_KIND) as SlotSymbol[]).sort(
  (a, b) => SLOT_THREE_OF_A_KIND[b] - SLOT_THREE_OF_A_KIND[a],
);

const ICON = "h-6 w-6";

export default function SlotPaytable() {
  return (
    <ul aria-label="배당표" className="grid gap-2 sm:grid-cols-2">
      {ORDER.map((s) => (
        <li
          key={s}
          className="flex items-center justify-between rounded-md border border-line px-3 py-2"
        >
          <span className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <SlotSymbolIcon key={i} symbol={s} className={ICON} />
            ))}
          </span>
          <span className="font-mono text-sm text-fg">
            {formatMultiplier(SLOT_THREE_OF_A_KIND[s])}
          </span>
        </li>
      ))}
      <li className="flex items-center justify-between rounded-md border border-line px-3 py-2">
        <span className="flex items-center gap-2">
          <span className="flex gap-1">
            {[0, 1].map((i) => (
              <SlotSymbolIcon key={i} symbol="star" className={ICON} />
            ))}
          </span>
          <span className="font-serif-ko text-sm text-muted">별 2개</span>
        </span>
        <span className="font-mono text-sm text-fg">
          {formatMultiplier(SLOT_TWO_STARS)}
        </span>
      </li>
    </ul>
  );
}
