"use client";

import { useEffect, useRef, useState } from "react";
import SlotSymbolIcon from "./SlotSymbolIcon";
import { REEL_STOP_MS, STRIP_LENGTH, nextReelPosition } from "./reel";
import { SLOT_NAMES, SLOT_STRIP } from "./rules";

const TURNS = 3;
const CELL_REM = 4;
// Longest forward travel is TURNS strips + 20 cells, started from the first
// strip's worth of headroom, so 6 strips always cover it plus the row below.
const REPEATS = 6;
const CELLS = Array.from({ length: STRIP_LENGTH * REPEATS }, (_, i) => SLOT_STRIP[i % STRIP_LENGTH]);
// Before the first spin the payline shows planet, moon, comet: no win.
const START = [1, 3, 5];

type Props = {
  stops: number[] | null;
  spinKey: number;
  onDone(): void;
};

// Cell 0 of the first strip is drawn one strip down, so the row above it exists.
const offsetFor = (cell: number) => `translateY(${-(cell + STRIP_LENGTH - 1) * CELL_REM}rem)`;

export default function SlotReels({ stops, spinKey, onDone }: Props) {
  const reelRefs = useRef<(HTMLDivElement | null)[]>([null, null, null]);
  const positions = useRef([...START]);
  const appliedKey = useRef(spinKey);
  const doneKey = useRef(spinKey);
  const onDoneRef = useRef(onDone);
  const [shown, setShown] = useState<number[] | null>(null);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    // First render, or a re-run with nothing new to play.
    if (stops === null || spinKey === doneKey.current) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finish = () => {
      if (doneKey.current === spinKey) return;
      doneKey.current = spinKey;
      setShown(stops);
      onDoneRef.current();
    };

    if (appliedKey.current !== spinKey) {
      appliedKey.current = spinKey;
      stops.forEach((stop, i) => {
        const el = reelRefs.current[i];
        const prev = positions.current[i];
        const next = nextReelPosition(prev, stop, TURNS);
        positions.current[i] = next;
        if (!el) return;
        const from = prev % STRIP_LENGTH;
        const to = from + (next - prev);
        el.style.transition = "none";
        el.style.transform = offsetFor(from);
        void el.offsetHeight; // commit the start position before easing to the end
        el.style.transition = reduced
          ? "none"
          : `transform ${REEL_STOP_MS[i]}ms cubic-bezier(0.2, 0.7, 0.2, 1)`;
        el.style.transform = offsetFor(to);
      });
    }

    if (reduced) {
      finish();
      return;
    }
    // Motion is cosmetic: the timer guarantees completion without transitions.
    const t = setTimeout(finish, REEL_STOP_MS[REEL_STOP_MS.length - 1]);
    // Hidden (navigation keeps the page under <Activity>) or unmounted mid-spin:
    // stop now, so onDone fires once per spin and showing again never replays.
    return () => {
      clearTimeout(t);
      finish();
    };
  }, [stops, spinKey]);

  return (
    <div
      role="group"
      aria-label="슬롯 릴"
      className="mx-auto flex w-full max-w-sm justify-center gap-3 rounded-lg border border-line bg-bg p-3"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          aria-hidden="true"
          className="relative h-48 flex-1 overflow-hidden rounded-md border border-line"
        >
          <div
            ref={(el) => {
              reelRefs.current[i] = el;
            }}
            className="flex flex-col"
            style={{ transform: offsetFor(START[i]) }}
          >
            {CELLS.map((s, c) => (
              <div key={c} className="flex h-16 items-center justify-center p-2">
                <SlotSymbolIcon symbol={s} />
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-16 h-16 border-y border-accent" />
        </div>
      ))}
      <p className="sr-only" aria-live="polite">
        {shown ? shown.map((s) => SLOT_NAMES[SLOT_STRIP[s]]).join(", ") : ""}
      </p>
    </div>
  );
}
