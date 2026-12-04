export type BetTarget =
  | { type: "red" | "black" | "odd" | "even" | "low" | "high" }
  | { type: "number"; number: number };

export type RouletteBet = BetTarget & { amount: number };

// Same 18 numbers as the server's play_roulette.
export const RED_NUMBERS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function colorOf(n: number): "red" | "black" | "green" {
  if (n === 0) return "green";
  return RED_NUMBERS.has(n) ? "red" : "black";
}

export function sameTarget(a: BetTarget, b: BetTarget): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "number" && b.type === "number") return a.number === b.number;
  return true;
}

export function addChip(
  bets: RouletteBet[],
  target: BetTarget,
  chip: number,
): RouletteBet[] {
  const i = bets.findIndex((b) => sameTarget(b, target));
  if (i === -1) return [...bets, { ...target, amount: chip }];
  return bets.map((b, j) => (j === i ? { ...b, amount: b.amount + chip } : b));
}

export function totalBet(bets: RouletteBet[]): number {
  return bets.reduce((sum, b) => sum + b.amount, 0);
}
