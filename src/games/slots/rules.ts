// Same strip and paytable as the server's public._slots_strip / _slots_payout.
export type SlotSymbol = "star" | "planet" | "moon" | "comet" | "galaxy" | "blackhole";

export const SLOT_NAMES: Record<SlotSymbol, string> = {
  star: "별",
  planet: "행성",
  moon: "달",
  comet: "혜성",
  galaxy: "은하",
  blackhole: "블랙홀",
};

// The 21 cells every reel stops on. Counts: star 7, planet 5, moon 4, comet 3, galaxy 1, blackhole 1.
export const SLOT_STRIP: readonly SlotSymbol[] = [
  "star", "planet", "star", "moon", "star", "comet", "planet",
  "star", "moon", "galaxy", "star", "planet", "comet", "star",
  "moon", "planet", "blackhole", "star", "comet", "moon", "planet",
];

// Payout multiplier when all three reels show the same symbol.
export const SLOT_THREE_OF_A_KIND: Record<SlotSymbol, number> = {
  star: 4,
  planet: 11,
  moon: 20,
  comet: 40,
  galaxy: 200,
  blackhole: 500,
};

// Exactly two stars (third reel anything else) pays this.
export const SLOT_TWO_STARS = 1.5;
