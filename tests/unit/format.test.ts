import { describe, expect, it } from "vitest";
import {
  formatChips,
  formatMultiplier,
  formatSigned,
  formatKstDateTime,
  formatWeekRange,
} from "@/lib/format";

describe("formatChips", () => {
  it("adds thousands separators", () => {
    expect(formatChips(12400)).toBe("12,400");
    expect(formatChips(0)).toBe("0");
  });
});

describe("formatSigned", () => {
  it("prefixes + for positives", () =>
    expect(formatSigned(1500)).toBe("+1,500"));
  it("keeps - for negatives", () => expect(formatSigned(-300)).toBe("-300"));
  it("shows zero bare", () => expect(formatSigned(0)).toBe("0"));
});

describe("formatMultiplier", () => {
  it("rounds to two decimals, trims zeros and adds separators", () => {
    expect(formatMultiplier(9)).toBe("9×");
    expect(formatMultiplier(1.2)).toBe("1.2×");
    expect(formatMultiplier(0.5)).toBe("0.5×");
    expect(formatMultiplier(1.125)).toBe("1.13×");
    expect(formatMultiplier(1.2857)).toBe("1.29×");
    expect(formatMultiplier(2277)).toBe("2,277×");
  });
});

describe("formatWeekRange", () => {
  it("spans Monday to Sunday", () =>
    expect(formatWeekRange("2026-11-30")).toBe("11월 30일 ~ 12월 6일"));
  it("crosses the year end", () =>
    expect(formatWeekRange("2026-12-28")).toBe("12월 28일 ~ 1월 3일"));
});

describe("formatKstDateTime", () => {
  it("renders Korea time with a 24-hour clock", () =>
    expect(formatKstDateTime("2026-12-04T07:05:00Z")).toBe("12월 4일 16:05"));
  it("renders midnight as 00:00", () =>
    expect(formatKstDateTime("2026-12-06T15:00:00Z")).toBe("12월 7일 00:00"));
});
