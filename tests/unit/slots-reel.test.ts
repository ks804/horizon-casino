import { describe, expect, it } from "vitest";
import { nextReelPosition, REEL_STOP_MS, SPIN_MS } from "@/games/slots/reel";

describe("nextReelPosition", () => {
  it("matches the worked examples", () => {
    expect(nextReelPosition(0, 5, 3)).toBe(68);
    expect(nextReelPosition(68, 5, 3)).toBe(131);
  });

  it("always turns at least `turns` times and lands on the stop", () => {
    for (const prev of [0, 1, 20, 21, 68, 131, 1000]) {
      for (let stop = 0; stop < 21; stop++) {
        const next = nextReelPosition(prev, stop, 3);
        expect(next).toBeGreaterThanOrEqual(prev + 63);
        expect(next % 21).toBe(stop);
        expect(next).toBeLessThan(prev + 63 + 21);
      }
    }
  });

  it("stops the reels in order, the last at SPIN_MS", () => {
    expect([...REEL_STOP_MS]).toEqual([1400, 1800, 2200]);
    expect(SPIN_MS).toBe(2200);
  });
});
