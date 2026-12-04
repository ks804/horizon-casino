import { describe, expect, it } from "vitest";
import {
  RED_NUMBERS,
  addChip,
  colorOf,
  sameTarget,
  totalBet,
  type RouletteBet,
} from "@/games/roulette/table";

const SERVER_RED = [
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
];

describe("roulette table", () => {
  it("colorOf", () => {
    expect(colorOf(0)).toBe("green");
    expect(colorOf(1)).toBe("red");
    expect(colorOf(2)).toBe("black");
    expect(colorOf(36)).toBe("red");
  });

  it("RED_NUMBERS equals the server's 18 numbers", () => {
    expect(RED_NUMBERS.size).toBe(18);
    expect([...RED_NUMBERS].sort((a, b) => a - b)).toEqual(SERVER_RED);
  });

  it("addChip merges same target without mutating", () => {
    const start: RouletteBet[] = [];
    const one = addChip(start, { type: "red" }, 100);
    const two = addChip(one, { type: "red" }, 100);
    expect(two).toEqual([{ type: "red", amount: 200 }]);
    expect(one).toEqual([{ type: "red", amount: 100 }]);
    expect(start).toEqual([]);
  });

  it("addChip keeps numbers separate", () => {
    let bets: RouletteBet[] = [];
    bets = addChip(bets, { type: "number", number: 7 }, 100);
    bets = addChip(bets, { type: "number", number: 8 }, 100);
    expect(bets).toHaveLength(2);
    expect(sameTarget(bets[0], bets[1])).toBe(false);
  });

  it("totalBet sums amounts", () => {
    let bets: RouletteBet[] = [];
    bets = addChip(bets, { type: "red" }, 100);
    bets = addChip(bets, { type: "red" }, 100);
    expect(totalBet(bets)).toBe(200);
    expect(totalBet([])).toBe(0);
  });
});
