import { describe, expect, it } from "vitest";
import { WHEEL_ORDER, angleFor, nextRotation } from "@/games/roulette/wheel";

describe("roulette wheel", () => {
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
