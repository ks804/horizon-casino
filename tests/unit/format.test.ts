import { describe, expect, it } from "vitest";
import { formatChips, formatMultiplier, formatSigned } from "@/lib/format";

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
