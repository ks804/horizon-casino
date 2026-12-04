import { describe, expect, it } from "vitest";
import {
  WHEEL_ORDER,
  angleFor,
  nextRotation,
  wedgePath,
} from "@/games/roulette/wheel";

describe("roulette wheel", () => {
  it("wedgePath rounds every coordinate so server and browser render the same path", () => {
    // Math.sin/cos may differ in the last bit between Node and the browser,
    // which broke hydration of the SVG. At most 3 decimals hides that.
    for (let i = 0; i < WHEEL_ORDER.length; i++) {
      const numbers = wedgePath(i, 96, 60).match(/-?\d+(\.\d+)?/g) ?? [];
      expect(numbers.length).toBeGreaterThan(0);
      for (const n of numbers) expect(n).toMatch(/^-?\d+(\.\d{1,3})?$/);
    }
    // Pocket 0 is centred at the top: its outer edge starts left of centre.
    expect(wedgePath(0, 96, 60)).toMatch(/^M-8\.141 -95\.654A96 96 /);
  });

  it("WHEEL_ORDER has all 37 pockets once", () => {
    expect(WHEEL_ORDER).toHaveLength(37);
    expect([...WHEEL_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 37 }, (_, i) => i),
    );
  });

  it("angleFor", () => {
    expect(angleFor(0)).toBe(0);
    expect(angleFor(32)).toBeCloseTo(360 / 37, 6);
  });

  it("nextRotation always moves forward and lands the pocket under the pointer", () => {
    let rot = 0;
    for (const n of [0, 32, 32, 5, 36, 0]) {
      const next = nextRotation(rot, n);
      expect(next).toBeGreaterThan(rot + 360);
      const landed = (((-next % 360) + 360) % 360);
      expect(landed).toBeCloseTo(angleFor(n), 6);
      rot = next;
    }
  });
});
