import { describe, expect, it } from "vitest";
import { plinkoWaypoints } from "@/games/plinko/board";

describe("plinkoWaypoints", () => {
  it("walks the path column by column", () => {
    const pts = plinkoWaypoints([1, 1, 0, 1, 0, 0, 1, 1]);
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual({ row: 0, col: 0 });
    expect(pts.map((p) => p.col)).toEqual([0, 1, 2, 2, 3, 3, 3, 4, 5]);
  });

  it("ends in column 0 when the ball always goes left", () => {
    const pts = plinkoWaypoints([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(pts[pts.length - 1].col).toBe(0);
  });
});
