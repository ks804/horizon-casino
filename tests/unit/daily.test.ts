import { describe, expect, it } from "vitest";
import { dailyLabel } from "@/lib/daily";

describe("dailyLabel", () => {
  it("before claiming", () => {
    expect(
      dailyLabel({ dailyClaimedToday: false, nextDailyAmount: 1100 }),
    ).toBe("출석하고 1,100칩 받기");
  });
  it("after claiming", () => {
    expect(dailyLabel({ dailyClaimedToday: true, nextDailyAmount: 1200 })).toBe(
      "오늘 출석 완료 · 내일 1,200칩",
    );
  });
});
