import { SLOT_STRIP } from "./rules";

// Reel i stops this many ms after the spin starts; the last one ends the spin.
export const REEL_STOP_MS = [1400, 1800, 2200] as const;
export const SPIN_MS = 2200;

export const STRIP_LENGTH = SLOT_STRIP.length;

// Smallest position >= prev + turns * strip length whose cell is `stop`.
// Positions count cells and only ever grow, so a reel always spins forward.
export function nextReelPosition(prev: number, stop: number, turns: number): number {
  const min = prev + turns * STRIP_LENGTH;
  const delta = (((stop - min) % STRIP_LENGTH) + STRIP_LENGTH) % STRIP_LENGTH;
  return min + delta;
}
